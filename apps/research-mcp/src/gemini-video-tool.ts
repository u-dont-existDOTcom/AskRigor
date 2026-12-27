import { textOnlyToolFailure } from "./research-error-log-attempts.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  GEMINI_VIDEO_REQUEST_TIMEOUT_MS,
  GEMINI_VIDEO_BOUNDARY_CODES,
  advanceGeminiVideoPass,
  deleteGeminiVideoInteraction,
  formatVideoTime,
  geminiVideoWatchUrl,
  geminiVideoClaimsReportSchema,
  geminiVideoRelationshipSchema,
  geminiVideoCaveatSchema,
  getYoutubeVideo,
  parseVideoTime,
  type GeminiVideoAdvance,
  type GeminiVideoBoundaryCode,
  type GeminiVideoClaimsReport,
  type GeminiVideoMomentReport,
  type GeminiVideoRequest,
  GEMINI_MODEL_TRIAL_ARMS,
  geminiModelTrialSetting,
  geminiUsageNanoUsd
} from "@askrigor/sources";
import { z } from "zod";

import { productionGeminiVideoLedger, type GeminiVideoLedger } from "./gemini-video-ledger.js";
import {
  decodeVideoContinuation,
  encodeVideoContinuation,
  VIDEO_CONTINUATION_TTL_MS,
  VideoContinuationError,
  type VideoContinuationState
} from "./gemini-video-continuation.js";
import { bracketWords, SOURCE_RESULT_WHEN, sourceResultNote } from "./source-reading.js";
import { guidancePart, successfulToolResult } from "./tool-result.js";
import { VIDEO_CLAIM_ID, videoClaimId } from "./claim-coverage.js";

/**
 * extract_youtube_video_claims: Gemini reads one public YouTube video and
 * reports its claims (health by default), each tied to a time ("check this video",
 * AskRigor#248). Gemini gets only the video's public URL and a fixed prompt
 * (packages/sources/src/gemini-video-claims.ts). Its report is a list of
 * claims to check with AskRigor's other tools, never evidence for them.
 */

export const EXTRACT_YOUTUBE_VIDEO_CLAIMS = "extract_youtube_video_claims";
/** Longer videos are refused: one would use much of the shared daily limit. */
export const GEMINI_VIDEO_MAX_SECONDS = 2 * 60 * 60;
// Claude clients abandon a tool call after 60 seconds: polling ends by 40,
// and a poll starts only while its whole timeout still fits.
const POLL_WINDOW_MS = 40_000;
const POLL_DELAY_MS = 3_000;
const RETRY_AFTER_SECONDS = 10;
const MAX_OUTPUT_BYTES = 120_000;
// A time this far past the end is not in the video.
const END_TOLERANCE_SECONDS = 5;

export const EXTRACT_YOUTUBE_VIDEO_CLAIMS_DESCRIPTION =
  "When the person gives a YouTube video, have Gemini read it and list its health claims, each with its time, the " +
  "speaker's words, who says it and the evidence the video gives, plus sponsorships and studies shown on screen. " +
  "Gemini gets only the video's public URL, never the person's words. The result is what the video says, not " +
  "evidence: check each material claim with the other tools, and link each claim to its time. For one unclear claim, " +
  "call again with the video and at (MM:SS): Gemini quotes what is said there and describes what is shown. Reading " +
  "takes about a minute, so the result may be pending with a continuation_token; call again with only that token. " +
  "Each reading counts the whole video against a shared daily limit.";

export const extractYoutubeVideoClaimsInputSchema = z.object({
  video: z.string().trim().min(1).max(2_048).optional()
    .describe("The video's 11-character ID or its YouTube URL."),
  at: z.string().trim().min(1).max(10).optional()
    .describe("Only to follow up one unclear claim: its time, as MM:SS (H:MM:SS from one hour on)."),
  continuation_token: z.string().min(1).max(4_000).optional()
    .describe("Returned while Gemini is still reading; call again with only this token."),
  // Owner answer 146b: the owner's Gemini 4 trial, for the dev accounts the server's settings list.
  model_trial: z.enum(GEMINI_MODEL_TRIAL_ARMS).optional()
    .describe("Dev accounts only, for the owner's model trial: current, gemini-4-low or gemini-4-high. Leave it out " +
      "otherwise.")
}).strict().superRefine((value, context) => {
  if ((value.video === undefined) === (value.continuation_token === undefined)) {
    context.addIssue({ code: "custom", message: "Provide video, or a continuation_token." });
  }
  // The runtime extends this schema with the caller's later inputs. The token fixes the original domain.
  if ("claim_domain" in value && value.claim_domain !== undefined && (value.video === undefined || value.at !== undefined)) {
    context.addIssue({ code: "custom", path: ["claim_domain"],
      message: "Choose a claim domain only on a new whole-video reading. Leave it out for a token or a single moment." });
  }
  if (value.model_trial !== undefined && value.video === undefined) {
    context.addIssue({ code: "custom", message: "The continuation_token already carries the model trial; send only the token." });
  }
  if (value.at !== undefined && value.video === undefined) {
    context.addIssue({ code: "custom", message: "The continuation_token already carries the time; send only the token." });
  }
});
export type ExtractYoutubeVideoClaimsInput = z.output<typeof extractYoutubeVideoClaimsInputSchema> & {
  claim_domain?: "health" | "other";
};

const speakerSchema = z.enum(["creator", "guest", "other", "unclear"]);
const publishedVideoClaimsOutputSchema = z.object({
  // Owner answer 146b: a dev account's trial arm, its model and thinking level, and, once complete, its real cost.
  model_trial: z.object({
    arm: z.enum(GEMINI_MODEL_TRIAL_ARMS),
    model: z.string(),
    thinking: z.string(),
    cost_usd: z.number().nonnegative().optional()
  }).strict().optional(),
  status: z.enum(["pending", "complete"]),
  mode: z.enum(["claims", "moment"]),
  video: z.object({
    video_id: z.string(),
    url: z.string(),
    title: z.string(),
    channel: z.string(),
    duration: z.string()
  }).strict(),
  at: z.string().optional(),
  continuation_token: z.string().optional(),
  retry_after_seconds: z.number().int().positive().optional(),
  spoken_language: z.string().optional(),
  claims: z.array(z.object({
    start: z.string(),
    link: z.string(),
    speaker: speakerSchema,
    quote: z.string(),
    claim: z.string(),
    evidence: z.enum(["named_study", "personal_experience", "expert_opinion", "none"]),
    evidence_detail: z.string(),
    specifics: z.array(z.string()),
    time_outside_video: z.literal(true).optional()
  }).strict()).optional(),
  more_claims_not_listed: z.boolean().optional(),
  sponsorships: z.array(z.object({
    start: z.string(),
    link: z.string().optional(),
    what: z.string()
  }).strict()).optional(),
  on_screen_citations: z.array(z.object({
    start: z.string(),
    link: z.string(),
    citation: z.string()
  }).strict()).optional(),
  moment: z.object({
    start: z.string(),
    end: z.string(),
    link: z.string(),
    speaker: speakerSchema,
    said: z.string(),
    shown: z.string()
  }).strict().optional(),
  source_note: z.string().optional(),
  research_receipt: z.string().optional()
}).strict();
// AskRigor#431: the signed video, domain and count fix the list of ids for later_inputs.claim_coverage.
const publishedVideoClaimSchema = publishedVideoClaimsOutputSchema.shape.claims.unwrap().element;
/**
 * Server fix 8, C2 (Codex's red team of 17 Nov 2026: a 3 min 36 s video read whole came back complete with no claim and
 * n=0): why a whole-video reading listed nothing. no_speech, Gemini heard nobody speak (spoken_language zxx, given
 * explicitly); no_claims_listed, Gemini listed no health claim, which is not a reading of what the video says: it lists
 * health claims only, and may have missed some. An empty spoken_language is no_claims_listed in a language not known,
 * never no speech (Codex's review of 17 Nov 2026, finding 6).
 */
export const VIDEO_EMPTY_REASONS = ["no_speech", "no_claims_listed"] as const;
// Owner answer 189a: the published output stays open for these later fields, without changing tools/list.
export const extractYoutubeVideoClaimsOutputSchema = publishedVideoClaimsOutputSchema.extend({
  // Server fix 8: an empty whole-video reading is "empty", never "complete" (C2).
  status: z.enum(["pending", "complete", "empty"]),
  claims: z.array(publishedVideoClaimSchema.extend({ id: z.string().regex(VIDEO_CLAIM_ID) })).optional(),
  sponsorships: z.array(geminiVideoRelationshipSchema.extend({ link: z.string().optional() })).optional(),
  caveats: z.array(geminiVideoCaveatSchema.extend({ link: z.string(), time_outside_video: z.literal(true).optional() })).optional(),
  // Server fix 8: how much of the video a finished reading covers: the whole video, or one moment's window (C3).
  coverage: z.enum(["whole_video", "partial"]).optional(),
  claim_domain: z.literal("other").optional(),
  empty_reason: z.enum(VIDEO_EMPTY_REASONS).optional(),
  // C2: a video in which Gemini heard nobody speak says so.
  speech: z.literal("none").optional()
}).meta(z.toJSONSchema(publishedVideoClaimsOutputSchema, { target: "draft-7" }));
type Output = z.output<typeof extractYoutubeVideoClaimsOutputSchema>;

// Gemini reads the video only. Products a creator sells are often in the
// description alone (live acceptance, 2026-10-03), so the note points there.
const SOURCE_NOTE =
  "Gemini's transcription and description of the video, not checked by AskRigor: Gemini can mishear words and " +
  "misplace times, so give each quote with its link for the person to check. Nothing here is evidence for or " +
  "against a claim. Gemini read the video only: read its description with get_youtube_video for affiliate links " +
  "and products the creator sells. Commercial relationships stay distinct: own offerings, advisory roles and study " +
  "conflicts do not establish outside video sponsorship, and declined offers do not show payment. Older reports may " +
  "lack relationship types, scopes, quotes or caveats; missing fields do not establish their absence. " +
  "For an affirmative financial relationship claim, give finalize_research later_inputs.documentary_evidence: " +
  "the source words and kind and scope, plus the exact answer quote and its relationship word, kind and scope.";
const SPEND_GUIDANCE =
  "The zero-spend policy allows Gemini only with a key that has no billing (ASKRIGOR_GEMINI_BILLING=none). Check " +
  "the claims the person reports from the video with the other tools, and say the video itself was not read.";
const CAPTION_GUIDANCE =
  "If the same video has captions in its normal public player, or the person supplies its time-coded transcript, " +
  "read the needed passage if you can. Say in your own words which video and times you read, the caption language " +
  "(and whether translated or automatic, if known), and that you read captions, not the pictures or the rest of " +
  "the video. This is your own reading, not AskRigor's. If you could not read the captions, say so. Do not infer " +
  "who spoke or what was shown from captions alone. For a named target from captions, give described_from: source_text, not video_read.";
// No fallback advice to bypass the public-video boundary or to retry a refused input.
const CAPTION_REFUSALS = new Set<string>([
  ...GEMINI_VIDEO_BOUNDARY_CODES, "youtube_video_too_long", "gemini_video_daily_limit_reached",
  "gemini_video_spend_not_authorized", "gemini_provider_not_configured", "youtube_provider_not_configured",
  "gemini_video_capacity_unavailable", "gemini_video_continuation_expired", "gemini_video_unclassified_failure",
  "gemini_video_report_too_large"
]);
const DELETION_RETRY =
  "Its stored reading could not be deleted yet; call again later with the same continuation_token to delete it.";

/** What the MCP tool hands back: its result, and the claims to sign when it completed or ended without reading. */
export interface VideoClaimsToolOutcome {
  result: CallToolResult;
  /** Coverage is the scope of the report, not proof that Gemini heard every word or saw every frame. */
  receipt?: { video: string; duration_seconds: number } & (
    | { mode: "claims"; coverage: "whole_video"; n: number; claim_domain: "health" | "other";
        more_claims_not_listed: boolean; empty?: typeof VIDEO_EMPTY_REASONS[number] }
    | { mode: "moment"; coverage: "partial"; n: 0; moment_start: string; moment_end: string }
  );
  // AskRigor#359: a call that ended without reading a video whose ID it had, with its refusal's code, so the final
  // check can tell a video that was read from one whose title and description were all the answer had.
  unread?: { video: string; code: string };
  // A reading still in progress, so that one the AI abandons still reaches the final check.
  pending?: { video: string };
}

// An ending as this file builds it: a refusal also names its code, which extractYoutubeVideoClaims signs as unread.
type ToolEnding = VideoClaimsToolOutcome & { code?: string };

export interface VideoClaimsToolDependencies {
  secret: string | undefined;
  geminiKeyUnbilled: boolean;
  geminiApiKey?: string;
  youtubeApiKey?: string;
  getVideo?: typeof getYoutubeVideo;
  advance?: typeof advanceGeminiVideoPass;
  deleteInteraction?: typeof deleteGeminiVideoInteraction;
  ledger?: () => GeminiVideoLedger;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  /** Whether the caller is a dev account the server's settings list, who may name a trial arm (owner answer 146b). */
  devAccount?: () => Promise<boolean>;
}

export async function extractYoutubeVideoClaims(
  input: ExtractYoutubeVideoClaimsInput,
  dependencies: VideoClaimsToolDependencies
): Promise<VideoClaimsToolOutcome> {
  // The video's ID once it is known: from the call, or from a continuation token whose signature verified.
  const known: { video?: string } = {};
  const { code, ...outcome } = await readVideoClaims(input, dependencies, known);
  // AskRigor#359: a call that ends without reading a video it identified says so in a receipt of its own. YouTube
  // showing no public video under the ID (deleted, private or mistyped) leaves no title or description either, and its
  // refusal says so.
  return code === undefined || known.video === undefined || code === "youtube_video_not_visible"
    ? outcome
    : { ...outcome, unread: { video: known.video, code } };
}

async function readVideoClaims(
  input: ExtractYoutubeVideoClaimsInput,
  dependencies: VideoClaimsToolDependencies,
  known: { video?: string }
): Promise<ToolEnding> {
  const now = dependencies.now ?? Date.now;
  const started = now();
  const secret = dependencies.secret;
  if (secret === undefined) return refusal("gemini_video_continuation_unavailable", false);
  const geminiApiKey = (dependencies.geminiApiKey ?? process.env.ASKRIGOR_GEMINI_API_KEY ?? "").trim();
  const deleteInteraction = dependencies.deleteInteraction ?? deleteGeminiVideoInteraction;

  let pass: Omit<VideoContinuationState, "checkpoint" | "expires_at_ms">;
  let checkpoint: VideoContinuationState["checkpoint"] | undefined;
  if (input.continuation_token !== undefined) {
    let state: VideoContinuationState;
    try {
      state = decodeVideoContinuation(input.continuation_token, secret, started);
    } catch (error) {
      if (error instanceof VideoContinuationError && error.expiredState !== undefined) {
        known.video = error.expiredState.request.video_id;
      }
      // An expired token still names the stored reading: delete it first.
      if (error instanceof VideoContinuationError && error.expiredState !== undefined && geminiApiKey !== "") {
        const deleted = await deleteInteraction({ apiKey: geminiApiKey }, error.expiredState.checkpoint.interaction_id);
        return refusal(error.code, !deleted, deleted ? undefined : DELETION_RETRY);
      }
      return refusal(error instanceof VideoContinuationError ? error.code : "gemini_video_continuation_invalid", false);
    }
    known.video = state.request.video_id;
    if (geminiApiKey === "") return refusal("gemini_provider_not_configured", false);
    // The zero-spend gate holds for a resumed reading too; its stored copy is deleted.
    if (!dependencies.geminiKeyUnbilled) {
      const deleted = await deleteInteraction({ apiKey: geminiApiKey }, state.checkpoint.interaction_id);
      return refusal("gemini_video_spend_not_authorized", !deleted,
        SPEND_GUIDANCE + (deleted ? "" : ` ${DELETION_RETRY}`));
    }
    checkpoint = state.checkpoint;
    pass = {
      request: state.request,
      video: state.video,
      charged_seconds: state.charged_seconds,
      ...(state.model_trial === undefined ? {} : { model_trial: state.model_trial })
    };
  } else {
    const videoId = parseVideoReference(input.video!);
    if (videoId === undefined) {
      return refusal("youtube_video_id_invalid", false, "Give the video's 11-character ID or its YouTube URL.");
    }
    known.video = videoId;
    const atSeconds = input.at === undefined ? undefined : parseVideoTime(input.at);
    if (input.at !== undefined && atSeconds === undefined) {
      return refusal("video_time_invalid", false, "Give at as MM:SS, or H:MM:SS from one hour on.");
    }
    if (!dependencies.geminiKeyUnbilled) return refusal("gemini_video_spend_not_authorized", false, SPEND_GUIDANCE);
    if (geminiApiKey === "") return refusal("gemini_provider_not_configured", false);
    // Owner answer 146b: only a dev account the server's settings list may name a trial arm.
    // switch: gemini-model-trial
    if (input.model_trial !== undefined && !await (dependencies.devAccount ?? (async () => false))()) {
      return refusal("gemini_model_trial_dev_only", false,
        "model_trial is for the dev accounts AskRigor's owner lists in the server's settings; call again without it.");
    }
    const youtubeApiKey = (dependencies.youtubeApiKey ?? process.env.YOUTUBE_API_KEY ?? "").trim();
    if (youtubeApiKey === "") return refusal("youtube_provider_not_configured", false);

    const looked = await lookUpVideo(videoId, youtubeApiKey, dependencies.getVideo ?? getYoutubeVideo,
      atSeconds ?? videoAddressTime(input.video!));
    if ("refused" in looked) return looked.refused;
    if (atSeconds !== undefined && atSeconds >= looked.duration_seconds) {
      return refusal("video_time_outside_video", false,
        `at is past the end of the video, which runs ${formatVideoTime(looked.duration_seconds)}.`);
    }
    let ledger: GeminiVideoLedger;
    let charge;
    try {
      ledger = (dependencies.ledger ?? productionGeminiVideoLedger)();
      charge = await ledger.charge(looked.duration_seconds);
    } catch {
      return refusal("gemini_video_capacity_unavailable", true,
        "AskRigor could not check its daily video limit, so the video was not read.");
    }
    if (!charge.charged) return refusal("gemini_video_daily_limit_reached", false, dailyLimitGuidance(charge.remaining_seconds));
    const request: GeminiVideoRequest = atSeconds === undefined
      ? { mode: "claims", video_id: videoId, ...(input.claim_domain === "other" ? { claim_domain: "other" as const } : {}) }
      : { mode: "moment", video_id: videoId, at_seconds: atSeconds };
    pass = {
      request,
      video: { title: looked.title, channel: looked.channel, duration_seconds: looked.duration_seconds },
      charged_seconds: looked.duration_seconds,
      ...(input.model_trial === undefined ? {} : { model_trial: input.model_trial })
    };
  }

  const advance = dependencies.advance ?? advanceGeminiVideoPass;
  const sleep = dependencies.sleep ?? ((milliseconds: number) => new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  }));
  const trial = pass.model_trial === undefined ? undefined : geminiModelTrialSetting(pass.model_trial);
  const config = {
    apiKey: geminiApiKey,
    ...(trial === undefined ? {} : { model: trial.model, thinkingLevel: trial.thinking })
  };
  let step: GeminiVideoAdvance;
  try {
    step = await advance(pass.request, config, checkpoint);
    while (
      step.kind === "progress" &&
      now() + POLL_DELAY_MS + GEMINI_VIDEO_REQUEST_TIMEOUT_MS <= started + POLL_WINDOW_MS
    ) {
      await sleep(POLL_DELAY_MS);
      step = await advance(pass.request, config, step.checkpoint);
    }
  } catch {
    return refusal("gemini_video_unclassified_failure", false);
  }

  if (step.kind === "boundary") {
    const guidance = [geminiEndingSentence(step), boundaryGuidance(step)]
      .filter((part): part is string => part !== undefined).join(" ");
    return refusal(step.code, step.retryable, guidance === "" ? undefined : guidance);
  }
  if (step.kind === "progress") {
    const token = encodeVideoContinuation({
      ...pass,
      checkpoint: step.checkpoint,
      expires_at_ms: now() + VIDEO_CONTINUATION_TTL_MS
    }, secret);
    return {
      result: successfulToolResult(
        (pass.request.mode === "claims" && pass.request.claim_domain === "other" ? OTHER_READING : "") +
        guidancePart(`Gemini is still reading the video. Call ${EXTRACT_YOUTUBE_VIDEO_CLAIMS} again with only this ` +
          `continuation_token in about ${RETRY_AFTER_SECONDS} seconds.`),
        extractYoutubeVideoClaimsOutputSchema.parse({
          status: "pending",
          ...passFields(pass),
          continuation_token: token,
          retry_after_seconds: RETRY_AFTER_SECONDS
        })
      ),
      pending: { video: pass.request.video_id }
    };
  }
  return completedResult(pass, step.report, step.usage);
}

/**
 * The 11-character ID from an ID or a YouTube link: watch, youtu.be, Shorts,
 * live and embed links, on www, m and music hosts, with any other
 * parameters. Only the ID goes on; the rest of the link (a share code, say)
 * is dropped.
 */
export function parseVideoReference(text: string): string | undefined {
  const trimmed = text.trim();
  if (/^[A-Za-z0-9_-]{11}$/u.test(trimmed)) return trimmed;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//iu.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return undefined;
  }
  const host = url.hostname.toLowerCase().replace(/^(?:www|m|music)\./u, "");
  let id: string | null | undefined;
  if (host === "youtu.be") id = url.pathname.split("/")[1];
  else if (host === "youtube.com") {
    id = url.pathname === "/watch"
      ? url.searchParams.get("v")
      : /^\/(?:shorts|live|embed)\/([^/]+)\/?$/u.exec(url.pathname)?.[1];
  }
  return typeof id === "string" && /^[A-Za-z0-9_-]{11}$/u.test(id) ? id : undefined;
}

/** A time in a pasted address is a hint for refusal guidance only, never a request to read a moment. */
function videoAddressTime(reference: string): number | undefined {
  try {
    const url = new URL(/^https?:\/\//iu.test(reference.trim()) ? reference.trim() : `https://${reference.trim()}`);
    const time = url.searchParams.get("t");
    if (time === null || !/^\d+s?$/u.test(time)) return undefined;
    const seconds = Number(time.replace(/s$/u, ""));
    return Number.isSafeInteger(seconds) ? seconds : undefined;
  } catch {
    return undefined;
  }
}

/** Seconds in an ISO 8601 duration as YouTube gives it (P1DT2H3M4S), or undefined. */
export function isoDurationSeconds(duration: string): number | undefined {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)(?:\.\d+)?S)?)?$/u.exec(duration);
  if (match === null) return undefined;
  const [, days, hours, minutes, seconds] = match;
  const total = Number(days ?? 0) * 86_400 + Number(hours ?? 0) * 3_600 + Number(minutes ?? 0) * 60 + Number(seconds ?? 0);
  return Number.isSafeInteger(total) ? total : undefined;
}

async function lookUpVideo(
  videoId: string,
  apiKey: string,
  getVideo: typeof getYoutubeVideo,
  timeHint?: number
): Promise<{ title: string; channel: string; duration_seconds: number } | { refused: ToolEnding }> {
  let found;
  try {
    found = await getVideo(videoId, { apiKey });
  } catch {
    return { refused: refusal("youtube_video_lookup_failed", true) };
  }
  if (found.error?.code === "youtube_video_not_visible" || found.error?.code === "youtube_video_not_found") {
    return { refused: refusal("youtube_video_not_visible", false,
      "YouTube shows no public video with this ID: it may be deleted, private or mistyped.") };
  }
  if (found.access_status !== "api_visible_complete" || !("video_id" in found.data)) {
    return { refused: refusal("youtube_video_lookup_failed", found.error?.retryable === true) };
  }
  const video = found.data;
  if (video.privacy_status !== "public") {
    return { refused: refusal("youtube_video_not_public", false,
      "Gemini reads only public videos; this one is not public, so it was not read.") };
  }
  if (video.live_broadcast_content !== undefined && video.live_broadcast_content !== "none") {
    return { refused: refusal("youtube_video_live", false,
      "This is a live or upcoming stream; it can be read once it has ended and is published.") };
  }
  const durationSeconds = video.duration === undefined ? undefined : isoDurationSeconds(video.duration);
  if (durationSeconds === undefined || durationSeconds < 1) {
    return { refused: refusal("youtube_video_duration_unknown", false,
      "YouTube gives no length for this video, so it was not read.") };
  }
  if (durationSeconds > GEMINI_VIDEO_MAX_SECONDS) {
    return { refused: refusal("youtube_video_too_long", false,
      `This video is ${formatVideoTime(durationSeconds)} long; AskRigor reads videos of up to 2 hours. No part of it was read. ` +
        (timeHint !== undefined && timeHint < durationSeconds
          ? `For what is said around ${formatVideoTime(timeHint)}, open the video's transcript there and paste that passage, `
          : "For what is said in the video, open its transcript and paste the passage you want checked, ") +
        "or let your AI read the captions if it can.") };
  }
  return {
    title: (video.title ?? "").slice(0, 300),
    channel: (video.channel_title ?? "").slice(0, 200),
    duration_seconds: durationSeconds
  };
}

export const VIDEO_OTHER_DOMAIN_GUIDANCE = 'For a question outside health, call extract_youtube_video_claims with the video and later_inputs.claim_domain: "other"; each reading counts the whole video against the shared daily limit.';

const OTHER_READING = "Gemini looked for claims of any kind, not health claims only. ";

function completedResult(
  pass: Omit<VideoContinuationState, "checkpoint" | "expires_at_ms">,
  report: Extract<GeminiVideoAdvance, { kind: "complete" }>["report"],
  usage: Extract<GeminiVideoAdvance, { kind: "complete" }>["usage"]
): ToolEnding {
  const videoId = pass.request.video_id;
  const duration = pass.video.duration_seconds;
  // Server fix 8, C2: a whole-video reading that listed no claim is empty, with its reason, never complete.
  const empty = report.mode === "claims" && report.claims.claims.length === 0
    ? emptyReason(report.claims.spoken_language) : undefined;
  const output: Output = report.mode === "claims"
    ? extractYoutubeVideoClaimsOutputSchema.parse({
        status: empty === undefined ? "complete" : "empty",
        ...passFields(pass, usage),
        coverage: "whole_video",
        ...(empty === undefined ? {} : { empty_reason: empty, ...(empty === "no_speech" ? { speech: "none" } : {}) }),
        ...claimsFields(report.claims, videoId, duration, pass.request.mode === "claims" ? pass.request.claim_domain : undefined),
        source_note: SOURCE_NOTE
      })
    : extractYoutubeVideoClaimsOutputSchema.parse({
        status: "complete",
        ...passFields(pass, usage),
        // C3: a moment is part of the video, never the whole: its window, with the video's duration beside it.
        coverage: "partial",
        moment: momentFields(report.moment, videoId, duration),
        source_note: SOURCE_NOTE
      });
  if (Buffer.byteLength(JSON.stringify(output), "utf8") > MAX_OUTPUT_BYTES) {
    return refusal("gemini_video_report_too_large", false);
  }
  const claims = output.claims?.length ?? 0;
  const broad = output.claim_domain === "other";
  const omitted = output.more_claims_not_listed === true;
  const omissionLimit = "A check of the listed claims does not cover every claim in the video.";
  return {
    result: successfulToolResult(
      report.mode === "moment"
        ? `Gemini reported what was said and shown from ${output.moment!.start} to ${output.moment!.end} ` +
          `of a ${output.video.duration} video. Only that moment was read for this answer, not the whole video. ${guidancePart("Give the quote with its link.")}` +
          ` ${sourceResultNote(SOURCE_RESULT_WHEN.video, bracketWords("video_moment"))}`
        : empty !== undefined ? emptyReadingText(empty, output, duration) +
          (omitted ? ` Gemini reported more claims than it listed. ${omissionLimit}` : "") +
          (empty === "no_claims_listed" ? " " + guidancePart(CAPTION_GUIDANCE) : "") + (!broad && empty === "no_claims_listed" ? " " + guidancePart(VIDEO_OTHER_DOMAIN_GUIDANCE) : "")
        : (broad ? OTHER_READING + `Gemini listed ${claims} claim${claims === 1 ? "" : "s"}`
          : `Gemini listed ${claims} health claim${claims === 1 ? "" : "s"}`) +
          (omitted ? ` and reported more it did not list. ${omissionLimit}` : " in the video.") +
          " These are what the video says, as Gemini heard it: check each material claim with the other tools, " +
          guidancePart("and give each one's quote with its link.", "Check each material claim with the other tools and give each one's quote with its link.") + guidancePart(claimCoverageGuidance(videoId, claims, output.claim_domain)) + (broad ? "" : " " + guidancePart(VIDEO_OTHER_DOMAIN_GUIDANCE)) +
          // W55 point 3 (owner answer 493): the whole-video reading's own bracket words, distinct from a moment.
          ` ${sourceResultNote(SOURCE_RESULT_WHEN.video, bracketWords("video_read"))}`,
      output
    ),
    receipt: report.mode === "claims"
      ? { video: videoId, mode: "claims", coverage: "whole_video", duration_seconds: duration, n: claims,
          claim_domain: broad ? "other" : "health", more_claims_not_listed: report.claims.more_claims_not_listed,
          ...(empty === undefined ? {} : { empty }) }
      : { video: videoId, mode: "moment", coverage: "partial", duration_seconds: duration, n: 0,
          moment_start: report.moment.start, moment_end: report.moment.end }
  };
}

/**
 * Why a whole-video reading listed no claim (server fix 8, C2): nobody spoke, or no claim listed. Only an explicit zxx
 * says nobody spoke (Codex's review of 17 Nov 2026, finding 6): an empty language is a missing answer, not silence, so
 * it reads as no claim listed, in a language not known.
 */
function emptyReason(spokenLanguage: string): typeof VIDEO_EMPTY_REASONS[number] {
  return spokenLanguage.trim().toLowerCase() === "zxx" ? "no_speech" : "no_claims_listed";
}

/** What an empty whole-video reading says first: what was tried, what came back, and what it is not. */
function emptyReadingText(reason: typeof VIDEO_EMPTY_REASONS[number], output: Output, duration: number): string {
  const covered = `the whole video (${formatVideoTime(0)} to ${formatVideoTime(duration)})`;
  if (output.claim_domain === "other") {
    return OTHER_READING + (reason === "no_speech"
      ? `Gemini read ${covered} and heard nobody speak (status empty, speech none). Check on_screen_citations and ` +
        "sponsorships for anything shown."
      : `Gemini read ${covered} and listed no claim (status empty). ` +
        ((output.spoken_language ?? "").trim() === "" ? "The spoken language is unknown. " :
          `It heard speech in ${output.spoken_language}. `) +
        "It may have missed claims. Never infer that the video makes none. For one moment, call " +
        `${EXTRACT_YOUTUBE_VIDEO_CLAIMS} again with the video and at (MM:SS).`);
  }
  return reason === "no_speech"
    ? `Gemini read ${covered} and heard nobody speak, so it listed no health claim (status empty, speech none). ` +
      "Say the video was read and held no spoken claim; what is shown on screen is in on_screen_citations and " +
      "sponsorships, when there is any."
    : `Gemini read ${covered} and listed no health claim (status empty: an empty reading, not a reading of what the ` +
      `video says). ${(output.spoken_language ?? "").trim() === ""
        ? "Gemini gave no spoken language, so the video's language is unknown. It"
        : `It heard speech in ${output.spoken_language}, so it`} lists health claims only and may have missed ` +
      "some: never say the video makes no claim, or what it says, from this result. For what a moment says, call " +
      `${EXTRACT_YOUTUBE_VIDEO_CLAIMS} again with the video and at (MM:SS); its description, from get_youtube_video, ` +
      "may say what the video covers.";
}

/**
 * AskRigor#431: a fact-check of a video with 22 claims answered a few and never ran the final check. The answer accounts
 * for every claim listed, and finalize_research checks the ids exactly against this reading's receipt.
 */
function claimCoverageGuidance(videoId: string, claims: number, domain?: "other"): string {
  if (claims === 0) return "";
  const first = videoClaimId(videoId, 1, domain);
  const ids = claims === 1 ? first : `${first} to ${videoClaimId(videoId, claims, domain)}`;
  return ` The answer accounts for every claim listed (${ids}): each one assessed, limited with its reason, or ` +
    "unresolved, and says it is partial when any is not addressed. Give finalize_research each id's status in " +
    "later_inputs.claim_coverage. Until finalize_research checks the answer, it is unchecked.";
}

function passFields(
  pass: Omit<VideoContinuationState, "checkpoint" | "expires_at_ms">,
  usage?: Extract<GeminiVideoAdvance, { kind: "complete" }>["usage"]
): Pick<Output, "mode" | "video" | "at" | "model_trial" | "claim_domain"> {
  const trial = pass.model_trial === undefined ? undefined : geminiModelTrialSetting(pass.model_trial);
  const costNanoUsd = trial === undefined || usage === undefined ? undefined : geminiUsageNanoUsd(trial.model, new Date(), {
    ...(usage.total_input_tokens === undefined ? {} : { inputTokens: usage.total_input_tokens }),
    ...(usage.total_output_tokens === undefined ? {} : { outputTokens: usage.total_output_tokens }),
    ...(usage.total_thought_tokens === undefined ? {} : { thoughtTokens: usage.total_thought_tokens })
  });
  return {
    ...(trial === undefined || pass.model_trial === undefined ? {} : {
      model_trial: {
        arm: pass.model_trial,
        model: trial.model,
        thinking: trial.thinking,
        ...(costNanoUsd === undefined ? {} : { cost_usd: costNanoUsd / 1_000_000_000 })
      }
    }),
    mode: pass.request.mode,
    ...(pass.request.mode === "claims" && pass.request.claim_domain === "other" ? { claim_domain: "other" as const } : {}),
    video: {
      video_id: pass.request.video_id,
      url: geminiVideoWatchUrl(pass.request.video_id),
      title: pass.video.title,
      channel: pass.video.channel,
      duration: formatVideoTime(pass.video.duration_seconds)
    },
    ...(pass.request.mode === "moment" ? { at: formatVideoTime(pass.request.at_seconds) } : {})
  };
}

function claimsFields(report: GeminiVideoClaimsReport, videoId: string, duration: number, domain?: "other"): Partial<Output> {
  report = geminiVideoClaimsReportSchema.parse(report);
  return {
    spoken_language: report.spoken_language,
    claims: report.claims.map((claim, index) => {
      const time = timeLink(claim.start, videoId, duration);
      return {
        id: videoClaimId(videoId, index + 1, domain),
        start: claim.start,
        link: time.link,
        speaker: claim.speaker,
        quote: claim.quote,
        claim: claim.claim,
        evidence: claim.evidence,
        evidence_detail: claim.evidence_detail,
        specifics: claim.specifics,
        ...(time.outside ? { time_outside_video: true as const } : {})
      };
    }),
    more_claims_not_listed: report.more_claims_not_listed,
    sponsorships: report.sponsorships.map((entry) => {
      const { start } = entry;
      const time = start === "" ? undefined : timeLink(start, videoId, duration);
      return { ...entry, ...(time === undefined || time.outside ? {} : { link: time.link }) };
    }),
    ...(report.caveats === undefined ? {} : { caveats: report.caveats.map((entry) => {
      const time = timeLink(entry.start, videoId, duration);
      return { ...entry, link: time.link, ...(time.outside ? { time_outside_video: true as const } : {}) };
    }) }),
    on_screen_citations: report.on_screen_citations.map(({ start, citation }) => ({
      start,
      link: timeLink(start, videoId, duration).link,
      citation
    }))
  };
}

function momentFields(moment: GeminiVideoMomentReport, videoId: string, duration: number): Output["moment"] {
  return {
    start: moment.start,
    end: moment.end,
    link: timeLink(moment.start, videoId, duration).link,
    speaker: moment.speaker,
    said: moment.said,
    shown: moment.shown
  };
}

/**
 * A link to the moment (&t=<seconds>s). A time past the video's end is
 * Gemini's mistake: it links to the start and is flagged, never moved.
 */
function timeLink(start: string, videoId: string, duration: number): { link: string; outside: boolean } {
  const seconds = parseVideoTime(start);
  const url = geminiVideoWatchUrl(videoId);
  return seconds === undefined || seconds > duration + END_TOLERANCE_SECONDS
    ? { link: url, outside: true }
    : { link: `${url}&t=${seconds}s`, outside: false };
}

function dailyLimitGuidance(remainingSeconds: number): string {
  return "AskRigor shares a daily limit of 8 hours of video read by Gemini, and each reading counts the whole video; " +
    (remainingSeconds <= 0
      ? "it is used up for today."
      : `${formatVideoTime(remainingSeconds)} is left today, less than this video.`) +
    " It resets at midnight Pacific time. Check the claims the person reports from the video with the other tools, " +
    "and say the video itself could not be read today.";
}

/**
 * How Gemini ended a reading it did not finish, from its own status and error code (identifiers only), or that it no
 * longer had the reading when AskRigor polled it (AskRigor#359).
 */
function geminiEndingSentence(
  step: { gemini_status?: string; gemini_error_code?: string; gemini_ending?: "interaction_missing" }
): string | undefined {
  if (step.gemini_ending === "interaction_missing") return "Gemini no longer had the reading when AskRigor checked on it.";
  if (step.gemini_status === undefined) return undefined;
  return `Gemini ended the reading with status ${step.gemini_status}` +
    (step.gemini_error_code === undefined ? "." : ` (${step.gemini_error_code}).`);
}

function boundaryGuidance(
  step: { code: GeminiVideoBoundaryCode; gemini_ending?: "interaction_missing" }
): string | undefined {
  switch (step.code) {
    case "gemini_video_credits_depleted":
      return "AskRigor's Gemini key has used up its prepaid credits, so no video can be read until its billing is " +
        "fixed. Check the claims the person reports from the video with the other tools, and say the video itself " +
        "could not be read.";
    case "gemini_video_not_completed":
    case "gemini_video_request_rejected":
      // A reading Gemini no longer had says nothing about whether it could read the video (AskRigor#359).
      return (step.gemini_ending === "interaction_missing" ? "The video was not read" : "Gemini could not read this video") +
        "; check the claims the person reports from it with the other tools.";
    case "gemini_video_invalid_report":
    case "gemini_video_missing_output":
      return "Gemini's report did not have the required form, so none of it is used.";
    case "gemini_video_rate_limited":
    case "gemini_video_upstream_unavailable":
    case "gemini_video_timed_out":
      return "A new reading counts the whole video against the daily limit again; try once more later at most.";
    default:
      return undefined;
  }
}

function refusal(code: string, retryable: boolean, guidance?: string): ToolEnding {
  return {
    result: textOnlyToolFailure(code,
      `extract youtube video claims could not complete: ${code}${retryable ? " (retryable)" : ""}.` +
      (guidance === undefined ? "" : ` ${guidancePart(guidance)}`) +
      (CAPTION_REFUSALS.has(code) ? ` ${guidancePart(CAPTION_GUIDANCE)}` : "")),
    code
  };
}

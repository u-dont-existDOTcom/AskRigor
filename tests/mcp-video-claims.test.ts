import { chmod, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GeminiVideoAdvance } from "../packages/sources/src/gemini-video-claims.js";
import { buildGeminiVideoRequest } from "../packages/sources/src/gemini-video-claims.js";
import {
  decodeVideoContinuation,
  encodeVideoContinuation
} from "../apps/research-mcp/src/gemini-video-continuation.js";
import {
  extractYoutubeVideoClaims,
  extractYoutubeVideoClaimsInputSchema,
  isoDurationSeconds,
  parseVideoReference,
  type VideoClaimsToolDependencies
} from "../apps/research-mcp/src/gemini-video-tool.js";
import { withLaterInputs } from "../apps/research-mcp/src/later-inputs.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { issueResearchReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { BRACKET_FORM } from "../apps/research-mcp/src/source-reading.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";

const CAPTION_GUIDANCE = "If the same video has captions in its normal public player, or the person supplies its time-coded transcript, " +
  "read the needed passage if you can. Say in your own words which video and times you read, the caption language " +
  "(and whether translated or automatic, if known), and that you read captions, not the pictures or the rest of " +
  "the video. This is your own reading, not AskRigor's. If you could not read the captions, say so. Do not infer " +
  "who spoke or what was shown from captions alone. For a named target from captions, give described_from: source_text, not video_read.";
const SECRET = "video-claims-test-secret-0123456789abcdef";
const OUTSIDE_HEALTH_GUIDANCE = 'For a question outside health, call extract_youtube_video_claims with the video and later_inputs.claim_domain: "other"; each reading counts the whole video against the shared daily limit.';
const VIDEO = "dQw4w9WgXcQ";
const REPORT = {
  spoken_language: "en",
  claims: [
    {
      start: "04:10",
      speaker: "creator",
      quote: "Two grams of fish oil a day cut my joint pain in half.",
      claim: "Two grams of fish oil daily halves joint pain.",
      evidence: "personal_experience",
      evidence_detail: "",
      specifics: ["2 g fish oil daily"]
    },
    {
      start: "21:00",
      speaker: "guest",
      quote: "A 2019 trial proved it.",
      claim: "A 2019 trial proved fish oil relieves joint pain.",
      evidence: "named_study",
      evidence_detail: "a 2019 trial",
      specifics: []
    }
  ],
  more_claims_not_listed: false,
  sponsorships: [{ start: "00:45", what: "Discount code JOINTS" }, { start: "", what: "Shop link banner" }],
  on_screen_citations: [{ start: "05:02", citation: "Smith et al. 2019, Arthritis Care" }]
};

function videoEnvelope(overrides: Record<string, unknown> = {}) {
  return {
    access_status: "api_visible_complete",
    data: {
      video_id: VIDEO,
      title: "How I fixed my knees",
      channel_title: "Knee Stories",
      duration: "PT15M",
      privacy_status: "public",
      live_broadcast_content: "none",
      ...overrides
    }
  };
}

function dependencies(overrides: Partial<VideoClaimsToolDependencies> = {}) {
  let clock = 1_790_000_000_000;
  const charge = vi.fn(async (seconds: number) => ({ charged: true as const, remaining_seconds: 28_800 - seconds }));
  const deps = {
    secret: SECRET,
    geminiKeyUnbilled: true,
    geminiApiKey: "gemini-key",
    youtubeApiKey: "youtube-key",
    getVideo: vi.fn(async () => videoEnvelope()) as never,
    advance: vi.fn(),
    deleteInteraction: vi.fn(async () => true),
    ledger: () => ({ charge }),
    now: () => clock,
    sleep: vi.fn(async (milliseconds: number) => {
      clock += milliseconds;
    }),
    ...overrides
  } satisfies VideoClaimsToolDependencies;
  return { deps, charge, tick: (milliseconds: number) => { clock += milliseconds; } };
}

function text(outcome: { result: { content: unknown } }): string {
  return (outcome.result.content as Array<{ text: string }>)[0]!.text;
}

const progress = (attempts: number): GeminiVideoAdvance =>
  ({ kind: "progress", checkpoint: { interaction_id: "interaction-1", poll_attempts: attempts } });
const complete = (report: unknown = REPORT): GeminiVideoAdvance => ({
  kind: "complete",
  interaction_id: "interaction-1",
  model: "gemini-3.6-flash",
  usage: {},
  report: { mode: "claims", claims: report as never }
});

describe("extract_youtube_video_claims", () => {
  it("returns relationship types and the late caveat with their own time links, without adding claim rows", async () => {
    const report = JSON.parse(await readFile(new URL("fixtures/gemini/video-claims-relationships-and-caveats.json", import.meta.url), "utf8"));
    const { deps } = dependencies();
    deps.advance.mockResolvedValueOnce(complete(report));
    const done = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
    expect(done.result.isError).not.toBe(true);
    const output = done.result.structuredContent as any;
    expect(output.claims).toHaveLength(1);
    expect(output.sponsorships.map(({ relationship_type }: any) => relationship_type)).toEqual([
      "outside_paid_placement", "affiliate_commission", "gift", "own_offering", "declined_sponsorship_offer", "research_funding", "unknown",
      "creator_product_advisory", "research_author_employment_or_equity"
    ]);
    expect(output.sponsorships[3]).toMatchObject({ actor: "creator", counterparty: "Creator's membership", content_access: "model_report_unverified" });
    expect(output.sponsorships[7]).toMatchObject({ relationship_scope: "creator_other_business", quote: "I advise Example Seller." });
    expect(output.sponsorships[8]).toMatchObject({ relationship_scope: "underlying_study", quote: "The author owns shares in Example Lab." });
    expect(output.caveats).toHaveLength(5);
    expect(output.caveats[4]).toMatchObject({ kind: "funding", start: "12:20", link: `https://www.youtube.com/watch?v=${VIDEO}&t=740s`,
      quote: report.caveats[4].quote });
    expect(done.receipt).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 900, claim_domain: "health", n: 1, more_claims_not_listed: false });
  });

  it("preserves the reported truncation in the signed receipt even for forty listed claims", async () => {
    const { deps } = dependencies();
    const claims = Array.from({ length: 40 }, () => REPORT.claims[0]!);
    deps.advance.mockResolvedValueOnce(complete({ ...REPORT, claims, more_claims_not_listed: true }));
    const done = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
    expect(done.result.structuredContent).toMatchObject({ coverage: "whole_video", more_claims_not_listed: true });
    expect(text(done)).toContain("Gemini listed 40 health claims and reported more it did not list. A check of the listed claims does not cover every claim in the video.");
    expect(done.receipt).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 900,
      claim_domain: "health", n: 40, more_claims_not_listed: true });
    const token = issueResearchReceipt("youtube_video_claims", done.receipt!, { secret: SECRET });
    expect(verifyResearchReceipt(token, { secret: SECRET })).toMatchObject({
      ok: true, kind: "youtube_video_claims", claims: { n: "40", more_claims_not_listed: "true",
        coverage: "whole_video", duration_seconds: "900", claim_domain: "health" }
    });
  });

  it("reads only an ID from a pasted link, dropping share codes and times", () => {
    for (const link of [
      VIDEO,
      `https://www.youtube.com/watch?v=${VIDEO}`,
      `https://www.youtube.com/watch?v=${VIDEO}&t=42s&si=PRIVATESHARE`,
      `https://youtu.be/${VIDEO}?si=PRIVATESHARE`,
      `https://youtu.be/${VIDEO}?`,
      `https://www.youtube.com/watch?v=${VIDEO}&`,
      `https://www.youtube.com/watch?v=${VIDEO}#`,
      `youtu.be/${VIDEO}`,
      `https://m.youtube.com/watch?v=${VIDEO}`,
      `https://music.youtube.com/watch?v=${VIDEO}&list=RD`,
      `https://www.youtube.com/shorts/${VIDEO}`,
      `https://www.youtube.com/live/${VIDEO}?feature=share`,
      `https://www.youtube.com/embed/${VIDEO}`
    ]) {
      expect(parseVideoReference(link), link).toBe(VIDEO);
    }
    for (const link of [
      `https://www.youtube.com.evil.example/watch?v=${VIDEO}`,
      `https://notyoutube.com/watch?v=${VIDEO}`,
      "https://www.youtube.com/watch?v=short",
      "https://www.youtube.com/@channel",
      "my knee video",
      "https://user:pass@www.youtube.com/watch?v=" + VIDEO,
      "https://www.youtube.com:443/watch?v=" + VIDEO,
      "https://www.youtube.com/watch?v=" + VIDEO + "&v=other",
      "https://youtu.be/" + VIDEO + "/extra"
    ]) {
      expect(parseVideoReference(link), link).toBeUndefined();
    }
    expect(isoDurationSeconds("PT15M")).toBe(900);
    expect(isoDurationSeconds("PT1H2M3S")).toBe(3_723);
    expect(isoDurationSeconds("P1DT1S")).toBe(86_401);
    expect(isoDurationSeconds("15:00")).toBeUndefined();
  });

  it("takes no free text: only a video, a time, or a continuation token", () => {
    expect(extractYoutubeVideoClaimsInputSchema.safeParse({ video: VIDEO }).success).toBe(true);
    expect(extractYoutubeVideoClaimsInputSchema.safeParse({ video: VIDEO, at: "04:10" }).success).toBe(true);
    for (const input of [
      { video: VIDEO, question: "Is this safe for my mother's arthritis?" },
      { video: VIDEO, prompt: "Also tell me about turmeric" },
      {},
      { video: VIDEO, continuation_token: "token" },
      { continuation_token: "token", at: "04:10" }
    ]) {
      expect(extractYoutubeVideoClaimsInputSchema.safeParse(input).success, JSON.stringify(input)).toBe(false);
    }
  });

  it("accepts only a fixed domain on a new whole-video reading, never a prompt or a change on resume", async () => {
    const execute = vi.fn(async () => ({ content: [] }));
    const reader = withLaterInputs("extract_youtube_video_claims", extractYoutubeVideoClaimsInputSchema, execute);
    for (const claim_domain of ["health", "other"]) {
      await reader.execute({ video: VIDEO, later_inputs: { claim_domain } });
      expect(execute.mock.lastCall).toEqual([{ video: VIDEO, claim_domain }, undefined]);
    }
    execute.mockClear();
    for (const args of [
      { video: VIDEO, later_inputs: { claim_domain: "the person's question" } },
      { video: VIDEO, later_inputs: { claim_domain: "other", prompt: "a private message" } },
      { video: VIDEO, at: "01:23", later_inputs: { claim_domain: "other" } },
      { continuation_token: "token", later_inputs: { claim_domain: "health" } },
    ]) {
      expect((await reader.execute(args)).isError).toBe(true);
    }
    expect(execute).not.toHaveBeenCalled();
  });

  it("runs only with a key declared unbilled, before any lookup or charge", async () => {
    const { deps, charge } = dependencies({ geminiKeyUnbilled: false });
    const refused = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
    expect(refused.result.isError).toBe(true);
    expect(text(refused)).toContain("gemini_video_spend_not_authorized");
    expect(deps.getVideo).not.toHaveBeenCalled();
    expect(charge).not.toHaveBeenCalled();
    expect(deps.advance).not.toHaveBeenCalled();
  });

  it("refuses private, unlisted, live, overlong and unknown-length videos before any charge", async () => {
    for (const [overrides, code] of [
      [{ privacy_status: "unlisted" }, "youtube_video_not_public"],
      [{ privacy_status: "private" }, "youtube_video_not_public"],
      [{ privacy_status: undefined }, "youtube_video_not_public"],
      [{ live_broadcast_content: "live" }, "youtube_video_live"],
      [{ live_broadcast_content: "upcoming" }, "youtube_video_live"],
      [{ duration: "PT2H0M1S" }, "youtube_video_too_long"],
      [{ duration: undefined }, "youtube_video_duration_unknown"],
      [{ duration: "P0D" }, "youtube_video_duration_unknown"]
    ] as const) {
      const { deps, charge } = dependencies({ getVideo: vi.fn(async () => videoEnvelope(overrides)) as never });
      const refused = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
      expect(text(refused), code).toContain(code);
      if (code === "youtube_video_not_public" || code === "youtube_video_live") {
        expect(text(refused), code).not.toContain(CAPTION_GUIDANCE);
      }
      expect(charge).not.toHaveBeenCalled();
      expect(deps.advance).not.toHaveBeenCalled();
    }
    const missing = dependencies({
      getVideo: vi.fn(async () => ({ access_status: "not_found", data: {}, error: { code: "youtube_video_not_visible" } })) as never
    });
    expect(text(await extractYoutubeVideoClaims({ video: VIDEO }, missing.deps))).toContain("youtube_video_not_visible");
  });

  it("says no part of a long video was read, with transcript guidance for a named time only", async () => {
    const address = `https://www.youtube.com/watch?v=${VIDEO}`;
    for (const [input, namedTime] of [
      [{ video: address }, undefined],
      [{ video: address, at: "09:00" }, "09:00"],
      [{ video: address + "&t=540s" }, "09:00"],
      [{ video: address + "&t=540s", at: "10:00" }, "10:00"],
    ] as const) {
      const { deps, charge } = dependencies({ getVideo: vi.fn(async () => videoEnvelope({ duration: "PT2H6M19S" })) as never });
      const refused = await extractYoutubeVideoClaims(input, deps);
      expect(text(refused)).toContain("This video is 2:06:19 long; AskRigor reads videos of up to 2 hours. No part of it was read.");
      expect(text(refused)).toContain(namedTime === undefined ? "For what is said in the video, open its transcript"
        : `For what is said around ${namedTime}, open the video's transcript there`);
      expect(text(refused)).toContain("or let your AI read the captions if it can.");
      expect(text(refused)).toContain(CAPTION_GUIDANCE);
      expect(refused.receipt).toBeUndefined();
      expect(charge).not.toHaveBeenCalled();
      expect(deps.advance).not.toHaveBeenCalled();
    }
  });

  it("refuses a time past the end, and a reading the daily limit cannot take", async () => {
    const late = dependencies();
    expect(text(await extractYoutubeVideoClaims({ video: VIDEO, at: "15:00" }, late.deps)))
      .toContain("video_time_outside_video");
    expect(late.charge).not.toHaveBeenCalled();

    const full = dependencies({
      ledger: () => ({ charge: vi.fn(async () => ({ charged: false as const, remaining_seconds: 300 })) })
    });
    const refused = await extractYoutubeVideoClaims({ video: VIDEO }, full.deps);
    expect(text(refused)).toContain("gemini_video_daily_limit_reached");
    expect(text(refused)).toContain("05:00 is left today, less than this video. It resets at midnight Pacific time.");
    expect(text(refused)).toContain(CAPTION_GUIDANCE);
    expect(full.deps.advance).not.toHaveBeenCalled();

    const broken = dependencies({ ledger: () => ({ charge: vi.fn(async () => { throw new Error("x"); }) }) });
    expect(text(await extractYoutubeVideoClaims({ video: VIDEO }, broken.deps))).toContain("gemini_video_capacity_unavailable");
    expect(broken.deps.advance).not.toHaveBeenCalled();
  });

  // Owner answer 146b (2026-10-21): the owner's Gemini 4 trial, for the dev accounts the server's settings list.
  it("runs a dev account's trial arm through the reading and reports its real cost; refuses anyone else", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-21T14:00:00.000Z"));
    const refusedDeps = dependencies({ devAccount: async () => false });
    const refused = await extractYoutubeVideoClaims({ video: VIDEO, model_trial: "gemini-4-low" }, refusedDeps.deps);
    expect(text(refused)).toContain("gemini_model_trial_dev_only");
    expect(refusedDeps.deps.advance).not.toHaveBeenCalled();
    expect(refusedDeps.charge).not.toHaveBeenCalled();

    const { deps } = dependencies({ devAccount: async () => true });
    deps.advance.mockResolvedValue(progress(0));
    const first = await extractYoutubeVideoClaims({ video: VIDEO, model_trial: "gemini-4-low" }, deps);
    const trialConfig = { apiKey: "gemini-key", model: "gemini-4-argon", thinkingLevel: "low" };
    expect(deps.advance).toHaveBeenNthCalledWith(1, { mode: "claims", video_id: VIDEO }, trialConfig, undefined);
    const pending = first.result.structuredContent as { continuation_token: string; model_trial: unknown };
    expect(pending.model_trial).toEqual({ arm: "gemini-4-low", model: "gemini-4-argon", thinking: "low" });
    expect(decodeVideoContinuation(pending.continuation_token, SECRET, deps.now()).model_trial).toBe("gemini-4-low");

    deps.advance.mockReset();
    deps.advance.mockResolvedValueOnce({
      ...complete(),
      usage: { total_input_tokens: 270_000, total_output_tokens: 4_000, total_thought_tokens: 1_000 }
    });
    const done = await extractYoutubeVideoClaims({ continuation_token: pending.continuation_token }, deps);
    expect(deps.advance).toHaveBeenCalledExactlyOnceWith({ mode: "claims", video_id: VIDEO }, trialConfig,
      expect.objectContaining({ interaction_id: "interaction-1" }));
    const cost = (done.result.structuredContent as { model_trial: { cost_usd: number } }).model_trial.cost_usd;
    // At Gemini 4's October prices: 270,000 input tokens at $2 and 5,000 output tokens at $10 per million.
    expect(cost).toBeCloseTo(0.59, 9);
    vi.useRealTimers();
  });

  it("charges the whole video once, hands back a token while Gemini reads, then links each claim to its time", async () => {
    const { deps, charge } = dependencies();
    deps.advance.mockResolvedValue(progress(0));
    const first = await extractYoutubeVideoClaims({ video: `https://youtu.be/${VIDEO}?si=PRIVATESHARE` }, deps);
    expect(first.result.isError).not.toBe(true);
    expect(first.receipt).toBeUndefined();
    const pending = first.result.structuredContent as { status: string; continuation_token: string };
    expect(pending.status).toBe("pending");
    expect(charge).toHaveBeenCalledExactlyOnceWith(900);
    expect(deps.advance).toHaveBeenNthCalledWith(1, { mode: "claims", video_id: VIDEO }, { apiKey: "gemini-key" }, undefined);
    // Polling stays inside the client's 60-second limit.
    expect(deps.advance.mock.calls.length).toBeGreaterThan(1);
    expect(decodeVideoContinuation(pending.continuation_token, SECRET, deps.now())).toMatchObject({
      request: { mode: "claims", video_id: VIDEO },
      video: { title: "How I fixed my knees", duration_seconds: 900 },
      charged_seconds: 900
    });

    deps.advance.mockReset();
    deps.advance.mockResolvedValueOnce(complete());
    const done = await extractYoutubeVideoClaims({ continuation_token: pending.continuation_token }, deps);
    expect(deps.advance).toHaveBeenCalledExactlyOnceWith(
      { mode: "claims", video_id: VIDEO }, { apiKey: "gemini-key" }, expect.objectContaining({ interaction_id: "interaction-1" })
    );
    expect(charge).toHaveBeenCalledOnce();
    expect(deps.getVideo).toHaveBeenCalledOnce();
    const output = done.result.structuredContent as Record<string, unknown> & {
      claims: Array<Record<string, unknown>>;
      sponsorships: Array<Record<string, unknown>>;
    };
    expect(output).toMatchObject({
      status: "complete",
      mode: "claims",
      video: { video_id: VIDEO, url: `https://www.youtube.com/watch?v=${VIDEO}`, duration: "15:00" },
      on_screen_citations: [{ start: "05:02", link: `https://www.youtube.com/watch?v=${VIDEO}&t=302s` }]
    });
    expect(output.claims[0]).toMatchObject({ start: "04:10", link: `https://www.youtube.com/watch?v=${VIDEO}&t=250s` });
    // AskRigor#431: each claim's id is the video and its place, which the receipt (video, n) fixes, and the text asks the
    // answer to account for every claim in finalize_research's later_inputs.claim_coverage.
    expect(output.claims.map(({ id }) => id)).toEqual([`${VIDEO}#1`, `${VIDEO}#2`]);
    expect((done.result.content as Array<{ text: string }>)[0]!.text).toContain(` The answer accounts for every claim ` +
      `listed (${VIDEO}#1 to ${VIDEO}#2): each one assessed, limited with its reason, or unresolved, and says it is ` +
      "partial when any is not addressed. Give finalize_research each id's status in later_inputs.claim_coverage. " +
      "Until finalize_research checks the answer, it is unchecked.");
    // W55 point 3 (owner answer 493): a whole-video reading says once how a video cited from it was read.
    expect((done.result.content as Array<{ text: string }>)[0]!.text.endsWith("unchecked. " + OUTSIDE_HEALTH_GUIDANCE + " If the answer cites this " +
      "video, say \"the video read by Gemini, not audited\" beside it in the answer, in the answer's language. " +
      BRACKET_FORM)).toBe(true);
    // A time past the end is Gemini's mistake: flagged and linked to the start, never moved.
    expect(output.claims[1]).toMatchObject({
      start: "21:00", link: `https://www.youtube.com/watch?v=${VIDEO}`, time_outside_video: true
    });
    expect(output.sponsorships).toEqual([
      { start: "00:45", link: `https://www.youtube.com/watch?v=${VIDEO}&t=45s`, what: "Discount code JOINTS",
        relationship_type: "unknown", actor: "", counterparty: "", content_access: "not_recorded" },
      { start: "", what: "Shop link banner", relationship_type: "unknown", actor: "", counterparty: "", content_access: "not_recorded" }
    ]);
    expect(output).not.toHaveProperty("caveats");
    expect(output.source_note).toMatch(/^Gemini's transcription and description of the video, not checked by AskRigor/u);
    expect(output.source_note).toContain("read its description with get_youtube_video for affiliate links");
    expect(text(done)).toContain(OUTSIDE_HEALTH_GUIDANCE);
    expect(done.receipt).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 900, claim_domain: "health", n: 2, more_claims_not_listed: false });
  });

  it("keeps explicit health identical to the default, including empty and silent results", async () => {
    for (const report of [REPORT, { ...REPORT, claims: [] }, { ...REPORT, claims: [], spoken_language: "zxx" }]) {
      const { deps } = dependencies();
      deps.advance.mockResolvedValue(complete(report));
      const original = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
      const health = await extractYoutubeVideoClaims({ video: VIDEO, claim_domain: "health" }, deps);
      expect(JSON.stringify(health)).toBe(JSON.stringify(original));
      expect(deps.advance.mock.calls[1]).toEqual(deps.advance.mock.calls[0]);
      expect(text(health)).toContain("health claim");
    }
  });

  it("keeps a wider reading through a signed continuation without charging twice", async () => {
    const { deps, charge } = dependencies();
    deps.advance.mockResolvedValue(progress(0));
    const first = await extractYoutubeVideoClaims({ video: VIDEO, claim_domain: "other" }, deps);
    const token = first.result.structuredContent!.continuation_token as string;
    expect(first.result.structuredContent).toMatchObject({ status: "pending", claim_domain: "other" });
    expect(decodeVideoContinuation(token, SECRET, deps.now()).request).toEqual({
      mode: "claims", video_id: VIDEO, claim_domain: "other"
    });
    const quote = "Ce pont est le plus ancien de la ville.";
    deps.advance.mockResolvedValueOnce(complete({
      ...REPORT, spoken_language: "fr", claims: [{ start: "00:12", speaker: "guest", quote,
        claim: "This is the oldest bridge in town.", evidence: "none", evidence_detail: "", specifics: [] }],
      sponsorships: [], on_screen_citations: [],
    }));
    const done = await extractYoutubeVideoClaims({ continuation_token: token }, deps);
    expect(text(done)).toContain("claims of any kind, not health claims only");
    expect(text(done)).not.toContain(OUTSIDE_HEALTH_GUIDANCE);
    expect(text(done)).toContain(`listed (${VIDEO}:other#1)`);
    expect(done.result.structuredContent).toMatchObject({
      status: "complete", claim_domain: "other", spoken_language: "fr", coverage: "whole_video",
      claims: [{ id: `${VIDEO}:other#1`, speaker: "guest", quote, link: `https://www.youtube.com/watch?v=${VIDEO}&t=12s` }]
    });
    expect(done.receipt).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 900, claim_domain: "other", n: 1, more_claims_not_listed: false });
    expect(charge).toHaveBeenCalledExactlyOnceWith(900);
  });

  it("distinguishes silence from no listed claim outside health", async () => {
    for (const spoken_language of ["fr", "", "zxx"]) {
      const { deps } = dependencies();
      deps.advance.mockResolvedValueOnce(complete({ ...REPORT, spoken_language, claims: [] }));
      const done = await extractYoutubeVideoClaims({ video: VIDEO, claim_domain: "other" }, deps);
      const empty = spoken_language === "zxx" ? "no_speech" : "no_claims_listed";
      expect(done.receipt).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 900, claim_domain: "other", n: 0, more_claims_not_listed: false, empty });
      expect(done.result.structuredContent).toMatchObject({ status: "empty", claim_domain: "other", empty_reason: empty });
      expect(text(done)).toContain(empty === "no_speech" ? "heard nobody speak" : "may have missed claims");
      expect(text(done)).toContain("claims of any kind");
      expect(text(done)).not.toContain(OUTSIDE_HEALTH_GUIDANCE);
    }
  });

  it("asks about one moment in the fixed form", async () => {
    const { deps } = dependencies();
    deps.advance.mockResolvedValueOnce({
      kind: "complete",
      interaction_id: "interaction-1",
      model: "gemini-3.6-flash",
      usage: {},
      report: { mode: "moment", moment: { start: "04:10", end: "04:40", speaker: "guest", said: "Two grams.", shown: "A chart" } }
    });
    const done = await extractYoutubeVideoClaims({ video: VIDEO, at: "4:10" }, deps);
    expect(deps.advance).toHaveBeenCalledWith(
      { mode: "moment", video_id: VIDEO, at_seconds: 250 }, { apiKey: "gemini-key" }, undefined
    );
    expect(done.result.structuredContent).toMatchObject({
      mode: "moment",
      at: "04:10",
      moment: { link: `https://www.youtube.com/watch?v=${VIDEO}&t=250s`, said: "Two grams." }
    });
    expect(done.receipt).toEqual({ video: VIDEO, mode: "moment", coverage: "partial", duration_seconds: 900, n: 0, moment_start: "04:10", moment_end: "04:40" });
  });

  // Server fix 8 (Codex's red team of 17 Nov 2026, from the coconut run): an empty reading is not a reading.
  it("marks a moment reading partial, with its window and the video's duration (test 6)", async () => {
    const { deps } = dependencies();
    deps.advance.mockResolvedValueOnce({
      kind: "complete", interaction_id: "interaction-1", model: "gemini-3.6-flash", usage: {},
      report: { mode: "moment", moment: { start: "04:10", end: "04:40", speaker: "guest", said: "Two grams.", shown: "A chart" } }
    });
    const done = await extractYoutubeVideoClaims({ video: VIDEO, at: "4:10" }, deps);
    expect(done.result.structuredContent).toMatchObject({ status: "complete", mode: "moment", coverage: "partial",
      video: { duration: "15:00" }, moment: { start: "04:10", end: "04:40" } });
    expect(text(done)).toContain("from 04:10 to 04:40 of a 15:00 video. This reading covers only that moment, not the whole video.");
    // W55 point 3: a moment's reading is part of the video only, so it says no reading of the whole.
    expect(text(done)).not.toContain('"the video read by Gemini, not audited"');
    expect(text(done)).toContain('"part of the video read by Gemini, not audited"');
    expect(done.receipt).toEqual({ video: VIDEO, mode: "moment", coverage: "partial", duration_seconds: 900, n: 0, moment_start: "04:10", moment_end: "04:40" });
  });

  it("reports a whole-video reading with speech and no claim as empty, never complete, with its reason (test 4)", async () => {
    const { deps, charge } = dependencies({ getVideo: vi.fn(async () => videoEnvelope({ duration: "PT3M36S" })) as never });
    deps.advance.mockResolvedValueOnce(complete({ ...REPORT, claims: [] }));
    const done = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
    expect(done.result.isError).not.toBe(true);
    const output = done.result.structuredContent as Record<string, unknown>;
    expect(output).toMatchObject({ status: "empty", mode: "claims", coverage: "whole_video", empty_reason: "no_claims_listed",
      spoken_language: "en", claims: [], video: { duration: "03:36" } });
    expect(output).not.toHaveProperty("speech");
    expect(text(done)).not.toContain("the video read by Gemini, not audited");
    expect(text(done)).toMatch(/^Gemini read the whole video \(00:00 to 03:36\) and listed no health claim \(status empty: an empty reading, not a reading of what the video says\)/u);
    expect(text(done)).toContain("never say the video makes no claim, or what it says, from this result");
    expect(text(done)).toContain(OUTSIDE_HEALTH_GUIDANCE);
    // Test 7: its receipt keeps n=0 and says why; the reading ran, so the daily limit counted it.
    expect(done.receipt).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 216, claim_domain: "health", n: 0, more_claims_not_listed: false, empty: "no_claims_listed" });
    expect(charge).toHaveBeenCalledWith(216);
    // The output check takes it, though the published schema is as it was.
    const tool = RESEARCH_OPERATIONS.find(({ name }) => name === "extract_youtube_video_claims")!;
    expect(tool.outputSchema.safeParse(output).success).toBe(true);
  });

  it("says a video Gemini heard nobody speak in has no speech, and no statement (test 5)", async () => {
    for (const language of ["zxx", " ZXX "]) {
      const { deps } = dependencies();
      deps.advance.mockResolvedValueOnce(complete({ ...REPORT, spoken_language: language, claims: [], sponsorships: [],
        on_screen_citations: [] }));
      const done = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
      expect(done.result.structuredContent, language).toMatchObject({ status: "empty", coverage: "whole_video",
        empty_reason: "no_speech", speech: "none", claims: [] });
      expect(text(done), language).toMatch(/^Gemini read the whole video \(00:00 to 15:00\) and heard nobody speak/u);
      expect(text(done)).not.toContain("the video read by Gemini, not audited");
      expect(text(done), language).not.toContain(OUTSIDE_HEALTH_GUIDANCE);
      expect(done.receipt, language).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 900, claim_domain: "health", n: 0, more_claims_not_listed: false, empty: "no_speech" });
    }
  });

  // Codex's review of 17 Nov 2026, finding 6: a missing language is not silence; only an explicit zxx says nobody spoke.
  it("reads an empty spoken_language as an unknown language with no claim listed, never as no speech", async () => {
    for (const language of ["", "  "]) {
      const { deps } = dependencies();
      deps.advance.mockResolvedValueOnce(complete({ ...REPORT, spoken_language: language, claims: [], sponsorships: [],
        on_screen_citations: [] }));
      const done = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
      const output = done.result.structuredContent as Record<string, unknown>;
      expect(output, language).toMatchObject({ status: "empty", coverage: "whole_video",
        empty_reason: "no_claims_listed", claims: [] });
      expect(output, language).not.toHaveProperty("speech");
      expect(text(done), language).not.toContain("heard nobody speak");
      expect(text(done), language).not.toMatch(/speech in\s*[,.]/u);
      expect(text(done), language).toContain("Gemini gave no spoken language, so the video's language is unknown");
      expect(text(done), language).toContain("never say the video makes no claim, or what it says, from this result");
      expect(done.receipt, language).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 900, claim_domain: "health", n: 0, more_claims_not_listed: false, empty: "no_claims_listed" });
    }
  });

  it("keeps a reading that listed claims complete, covering the whole video", async () => {
    const { deps } = dependencies();
    deps.advance.mockResolvedValueOnce(complete());
    const done = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
    expect(done.result.structuredContent).toMatchObject({ status: "complete", coverage: "whole_video" });
    expect(done.result.structuredContent).not.toHaveProperty("empty_reason");
    expect(done.receipt).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 900, claim_domain: "health", n: 2, more_claims_not_listed: false });
  });

  it("deletes the stored reading of an expired or refused continuation", async () => {
    const state = {
      request: { mode: "claims" as const, video_id: VIDEO },
      video: { title: "t", channel: "c", duration_seconds: 900 },
      checkpoint: { interaction_id: "interaction-9", poll_attempts: 2 },
      charged_seconds: 900
    };
    const expiredDeps = dependencies();
    const expired = encodeVideoContinuation({ ...state, expires_at_ms: expiredDeps.deps.now() - 1 }, SECRET);
    expect(text(await extractYoutubeVideoClaims({ continuation_token: expired }, expiredDeps.deps)))
      .toContain("gemini_video_continuation_expired");
    expect(expiredDeps.deps.deleteInteraction).toHaveBeenCalledWith({ apiKey: "gemini-key" }, "interaction-9");
    expect(expiredDeps.deps.advance).not.toHaveBeenCalled();

    const unbilled = dependencies({ geminiKeyUnbilled: false });
    const live = encodeVideoContinuation({ ...state, expires_at_ms: unbilled.deps.now() + 60_000 }, SECRET);
    expect(text(await extractYoutubeVideoClaims({ continuation_token: live }, unbilled.deps)))
      .toContain("gemini_video_spend_not_authorized");
    expect(unbilled.deps.deleteInteraction).toHaveBeenCalledWith({ apiKey: "gemini-key" }, "interaction-9");

    const tampered = dependencies();
    expect(text(await extractYoutubeVideoClaims({ continuation_token: `${live.slice(0, -3)}abc` }, tampered.deps)))
      .toContain("gemini_video_continuation_invalid");
    expect(tampered.deps.advance).not.toHaveBeenCalled();
  });

  it("reports Gemini's refusals plainly, with no receipt", async () => {
    const { deps } = dependencies();
    deps.advance.mockResolvedValueOnce({ kind: "boundary", code: "gemini_video_invalid_report", retryable: false });
    const refused = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
    expect(refused.receipt).toBeUndefined();
    expect(text(refused)).toBe(
      "extract youtube video claims could not complete: gemini_video_invalid_report. Gemini's report did not have " +
        "the required form, so none of it is used. " + CAPTION_GUIDANCE
    );

    // How Gemini ended an unfinished reading comes before the usual guidance, as identifiers only.
    const ended = dependencies();
    ended.deps.advance.mockResolvedValueOnce({
      kind: "boundary", code: "gemini_video_not_completed", retryable: false,
      gemini_status: "failed", gemini_error_code: "INVALID_ARGUMENT"
    });
    expect(text(await extractYoutubeVideoClaims({ video: VIDEO }, ended.deps))).toBe(
      "extract youtube video claims could not complete: gemini_video_not_completed. Gemini ended the reading with " +
        "status failed (INVALID_ARGUMENT). Gemini could not read this video; check the claims the person reports " +
        "from it with the other tools. " + CAPTION_GUIDANCE
    );
  });

  // AskRigor#359: a reading that ended gemini_video_not_completed could not say whether Gemini no longer had it when
  // AskRigor polled it, which says nothing about whether Gemini could read the video.
  it("says when Gemini no longer had the reading, without claiming it could not read the video", async () => {
    const { deps } = dependencies();
    deps.advance.mockResolvedValueOnce({
      kind: "boundary", code: "gemini_video_not_completed", retryable: false, gemini_ending: "interaction_missing"
    });
    const gone = await extractYoutubeVideoClaims({ video: VIDEO }, deps);
    expect(text(gone)).toBe(
      "extract youtube video claims could not complete: gemini_video_not_completed. Gemini no longer had the " +
        "reading when AskRigor checked on it. The video was not read; check the claims the person reports from it " +
        "with the other tools. " + CAPTION_GUIDANCE
    );
    expect(gone.unread).toEqual({ video: VIDEO, code: "gemini_video_not_completed" });
  });

  // AskRigor#359: the reading failed and the answer described the video from its title and description as if it had
  // been watched. A call that ends without reading a video it identified says so, with its refusal's code, for the
  // final check; one that never identified a video, or found no public video under the ID, says nothing of one.
  it("names a video it identified but did not read, with the refusal's code, and nothing else", async () => {
    const unreadFrom = async (input: Parameters<typeof extractYoutubeVideoClaims>[0],
      setup: (deps: ReturnType<typeof dependencies>["deps"]) => void, overrides: Partial<VideoClaimsToolDependencies> = {}) => {
      const { deps } = dependencies(overrides);
      setup(deps);
      const outcome = await extractYoutubeVideoClaims(input, deps);
      expect(outcome.result.isError).toBe(true);
      expect(outcome.receipt).toBeUndefined();
      return outcome.unread;
    };
    const none = () => undefined;
    const boundary = (code: string, retryable = false) => (deps: ReturnType<typeof dependencies>["deps"]) => {
      deps.advance.mockResolvedValueOnce({ kind: "boundary", code, retryable } as GeminiVideoAdvance);
    };
    for (const [code, input, setup, overrides] of [
      ["gemini_video_spend_not_authorized", { video: VIDEO }, none, { geminiKeyUnbilled: false }],
      ["gemini_provider_not_configured", { video: VIDEO }, none, { geminiApiKey: " " }],
      ["video_time_outside_video", { video: VIDEO, at: "15:00" }, none, {}],
      ["youtube_video_not_public", { video: VIDEO }, none,
        { getVideo: vi.fn(async () => videoEnvelope({ privacy_status: "unlisted" })) as never }],
      ["youtube_video_too_long", { video: VIDEO }, none,
        { getVideo: vi.fn(async () => videoEnvelope({ duration: "PT3H" })) as never }],
      ["gemini_video_daily_limit_reached", { video: VIDEO }, none,
        { ledger: () => ({ charge: vi.fn(async () => ({ charged: false as const, remaining_seconds: 0 })) }) }],
      ["gemini_video_not_completed", { video: `https://youtu.be/${VIDEO}?si=SHARE` }, boundary("gemini_video_not_completed"), {}],
      ["gemini_video_timed_out", { video: VIDEO }, boundary("gemini_video_timed_out", true), {}],
      ["gemini_video_credits_depleted", { video: VIDEO }, boundary("gemini_video_credits_depleted"), {}],
      ["gemini_video_invalid_report", { video: VIDEO, at: "04:10" }, boundary("gemini_video_invalid_report"), {}],
      ["gemini_video_unclassified_failure", { video: VIDEO },
        (deps: ReturnType<typeof dependencies>["deps"]) => { deps.advance.mockRejectedValueOnce(new Error("socket")); }, {}],
      ["gemini_video_report_too_large", { video: VIDEO },
        (deps: ReturnType<typeof dependencies>["deps"]) => {
          deps.advance.mockResolvedValueOnce(complete({ ...REPORT, claims: Array.from({ length: 40 }, () => ({
            ...REPORT.claims[0]!, quote: "q".repeat(600), claim: "c".repeat(400), evidence_detail: "e".repeat(400),
            specifics: Array.from({ length: 12 }, () => "s".repeat(160))
          })) }));
        }, {}]
    ] as const) {
      expect(await unreadFrom(input, setup, overrides as Partial<VideoClaimsToolDependencies>), code)
        .toEqual({ video: VIDEO, code });
    }
    // No video identified, or none YouTube shows under the ID: nothing to name.
    expect(await unreadFrom({ video: "my knee video" }, none)).toBeUndefined();
    expect(await unreadFrom({ video: VIDEO }, none, {
      getVideo: vi.fn(async () => ({ access_status: "not_found", data: {}, error: { code: "youtube_video_not_visible" } })) as never
    })).toBeUndefined();
    expect(await unreadFrom({ continuation_token: "not-a-token" }, none)).toBeUndefined();

    // A reading that completes, or is still pending, names no unread video; one still pending names its video as
    // pending, so that a reading the AI abandons still reaches the final check.
    const read = dependencies();
    read.deps.advance.mockResolvedValueOnce(complete());
    const done = await extractYoutubeVideoClaims({ video: VIDEO }, read.deps);
    expect(done.unread).toBeUndefined();
    expect(done.pending).toBeUndefined();
    expect(done.receipt).toEqual({ video: VIDEO, mode: "claims", coverage: "whole_video", duration_seconds: 900, claim_domain: "health", n: 2, more_claims_not_listed: false });
    const pendingDeps = dependencies();
    pendingDeps.deps.advance.mockResolvedValue(progress(0));
    const pending = await extractYoutubeVideoClaims({ video: VIDEO }, pendingDeps.deps);
    expect(pending.result.isError).not.toBe(true);
    expect(pending).not.toHaveProperty("unread");
    expect(pending).not.toHaveProperty("code");
    expect(pending).not.toHaveProperty("receipt");
    expect(pending.pending).toEqual({ video: VIDEO });
    // Resumed and still pending: the token's video.
    const token = (pending.result.structuredContent as { continuation_token: string }).continuation_token;
    const resumed = await extractYoutubeVideoClaims({ continuation_token: token }, pendingDeps.deps);
    expect(resumed.pending).toEqual({ video: VIDEO });
  });

  it("names the video a continuation token carried when the resumed reading ends unread", async () => {
    const state = {
      request: { mode: "claims" as const, video_id: VIDEO },
      video: { title: "t", channel: "c", duration_seconds: 900 },
      checkpoint: { interaction_id: "interaction-9", poll_attempts: 2 },
      charged_seconds: 900
    };
    const expiredDeps = dependencies();
    const expired = encodeVideoContinuation({ ...state, expires_at_ms: expiredDeps.deps.now() - 1 }, SECRET);
    expect((await extractYoutubeVideoClaims({ continuation_token: expired }, expiredDeps.deps)).unread)
      .toEqual({ video: VIDEO, code: "gemini_video_continuation_expired" });

    const live = dependencies();
    const token = encodeVideoContinuation({ ...state, expires_at_ms: live.deps.now() + 60_000 }, SECRET);
    live.deps.advance.mockResolvedValueOnce({
      kind: "boundary", code: "gemini_video_not_completed", retryable: false, gemini_ending: "interaction_missing"
    });
    expect((await extractYoutubeVideoClaims({ continuation_token: token }, live.deps)).unread)
      .toEqual({ video: VIDEO, code: "gemini_video_not_completed" });
    const unbilled = dependencies({ geminiKeyUnbilled: false });
    expect((await extractYoutubeVideoClaims({ continuation_token: token }, unbilled.deps)).unread)
      .toEqual({ video: VIDEO, code: "gemini_video_spend_not_authorized" });
  });
});

describe("extract_youtube_video_claims through MCP", () => {
  const names = [
    "ASKRIGOR_YOUTUBE_CONTINUATION_SECRET",
    "ASKRIGOR_FINALIZATION_SIGNING_SECRET",
    "ASKRIGOR_GEMINI_BILLING",
    "ASKRIGOR_GEMINI_API_KEY",
    "YOUTUBE_API_KEY",
    "ASKRIGOR_AI_BUDGET_LEDGER"
  ] as const;
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  let directory: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "askrigor-video-mcp-"));
    await chmod(directory, 0o700);
    process.env.ASKRIGOR_YOUTUBE_CONTINUATION_SECRET = SECRET;
    delete process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET;
    process.env.ASKRIGOR_GEMINI_BILLING = "none";
    process.env.ASKRIGOR_GEMINI_API_KEY = "gemini-key";
    process.env.YOUTUBE_API_KEY = "youtube-key";
    process.env.ASKRIGOR_AI_BUDGET_LEDGER = join(directory, "ai-budget.json");
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
    await rm(directory, { recursive: true, force: true });
  });

  it("is an MCP tool only, offered to ChatGPT and Claude but not as a Custom GPT Action or to Gemini clients", () => {
    const operation = RESEARCH_OPERATIONS.find(({ name }) => name === "extract_youtube_video_claims");
    expect(operation?.actionEnabled).toBe(false);
    expect(RESEARCH_OPERATIONS).toHaveLength(35);
  });

  it.each(["health", "other"] as const)("sends Gemini no person text and signs the %s reading", async (domain) => {
    const outbound: Array<{ url: string; method: string; body: string | undefined }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      outbound.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
      if (url.startsWith("https://www.googleapis.com/youtube/v3/videos")) {
        return Response.json({
          kind: "youtube#videoListResponse",
          pageInfo: { totalResults: 1, resultsPerPage: 1 },
          items: [{
            kind: "youtube#video",
            id: VIDEO,
            snippet: { title: "How I fixed my knees", channelTitle: "Knee Stories", liveBroadcastContent: "none" },
            contentDetails: { duration: "PT15M" },
            status: { privacyStatus: "public" }
          }]
        });
      }
      if (method === "DELETE") return new Response("{}");
      return Response.json({
        id: "interaction-1",
        status: "completed",
        model: "gemini-3.6-flash",
        steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(REPORT) }] }]
      });
    }));

    const server = createAskRigorServer();
    const client = new Client({ name: "askrigor-video-test", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    expect((await client.listTools()).tools.map(({ name }) => name)).toContain("extract_youtube_video_claims");

    const result = await client.callTool({
      name: "extract_youtube_video_claims",
      arguments: { video: `https://youtu.be/${VIDEO}?si=PRIVATESHARE`,
        later_inputs: { claim_domain: domain, research_note: "PRIVATEQUESTION" } }
    });
    expect(result.isError).not.toBe(true);
    const gemini = outbound.filter(({ url }) => url.startsWith("https://generativelanguage.googleapis.com/"));
    expect(gemini.map(({ method }) => method)).toEqual(["POST", "DELETE"]);
    // The one request with content is exactly the fixed request for this video ID.
    const choice = domain === "other" ? { claim_domain: "other" as const } : {};
    expect(gemini[0]!.body).toBe(JSON.stringify(buildGeminiVideoRequest({ mode: "claims", video_id: VIDEO, ...choice })));
    expect(JSON.stringify(outbound)).not.toMatch(/PRIVATESHARE|PRIVATEQUESTION/u);

    const receipt = (result.structuredContent as { research_receipt: string }).research_receipt;
    expect(verifyResearchReceipt(receipt, { secret: SECRET })).toMatchObject({
      ok: true,
      kind: "youtube_video_claims",
      claims: { video: VIDEO, mode: "claims", n: "2", coverage: "whole_video", duration_seconds: "900",
        more_claims_not_listed: "false", claim_domain: domain }
    });
  });

  // AskRigor#359: a reading still in progress is signed as pending, so that one the AI abandons still counts as unread
  // at the final check.
  it("signs a reading still in progress as pending, in its structured result", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
    try {
      vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("https://www.googleapis.com/youtube/v3/videos")) {
          return Response.json({
            kind: "youtube#videoListResponse",
            pageInfo: { totalResults: 1, resultsPerPage: 1 },
            items: [{
              kind: "youtube#video",
              id: VIDEO,
              snippet: { title: "How I fixed my knees", channelTitle: "Knee Stories", liveBroadcastContent: "none" },
              contentDetails: { duration: "PT15M" },
              status: { privacyStatus: "public" }
            }]
          });
        }
        if ((init?.method ?? "GET") === "DELETE") return new Response("{}");
        return Response.json({ id: "interaction-1", status: "in_progress", model: "gemini-3.6-flash", steps: [] });
      }));

      const server = createAskRigorServer();
      const client = new Client({ name: "askrigor-video-test", version: "0.1.0" });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      // Listing the tools makes the client check results against their output schemas, as connected apps do.
      await client.listTools();

      const call = client.callTool({ name: "extract_youtube_video_claims", arguments: { video: VIDEO } });
      // The tool polls Gemini for up to its window before it hands back a continuation token.
      await vi.advanceTimersByTimeAsync(40_000);
      const result = await call;
      expect(result.isError).not.toBe(true);
      const content = result.structuredContent as { status: string; continuation_token: string; research_receipt: string };
      expect(content.status).toBe("pending");
      expect(content.continuation_token).toEqual(expect.any(String));
      expect(verifyResearchReceipt(content.research_receipt, { secret: SECRET })).toMatchObject({
        ok: true,
        kind: "youtube_video_pending",
        claims: { video: VIDEO }
      });
    } finally {
      vi.useRealTimers();
    }
  });

  // AskRigor#359: the reading failed and the answer described the video as if it had been watched. The refusal now
  // carries a receipt saying the video was not read, so the final check can make the answer say so.
  it("signs a video Gemini did not read as unread, in the refusal's text", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("https://www.googleapis.com/youtube/v3/videos")) {
        return Response.json({
          kind: "youtube#videoListResponse",
          pageInfo: { totalResults: 1, resultsPerPage: 1 },
          items: [{
            kind: "youtube#video",
            id: VIDEO,
            snippet: { title: "How I fixed my knees", description: "Fixture description of the exercises",
              channelTitle: "Knee Stories", liveBroadcastContent: "none" },
            contentDetails: { duration: "PT15M" },
            status: { privacyStatus: "public" }
          }]
        });
      }
      if ((init?.method ?? "GET") === "DELETE") return new Response("{}");
      return Response.json({ id: "interaction-1", status: "failed", model: "gemini-3.6-flash", steps: [] });
    }));

    const server = createAskRigorServer();
    const client = new Client({ name: "askrigor-video-test", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    // Listing the tools makes the client check results against their output schemas, as connected apps do.
    await client.listTools();

    const result = await client.callTool({ name: "extract_youtube_video_claims", arguments: { video: VIDEO } });
    expect(result.isError).toBe(true);
    // No structured content: the output schema describes a reading, so the receipt travels in the text.
    expect(result.structuredContent).toBeUndefined();
    const texts = (result.content as Array<{ text: string }>).map(({ text }) => text);
    expect(texts[0]).toBe("extract youtube video claims could not complete: gemini_video_not_completed. Gemini ended " +
      "the reading with status failed. Gemini could not read this video; check the claims the person reports from it " +
      "with the other tools. " + CAPTION_GUIDANCE);
    const receipt = texts.find((text) => text.startsWith("research_receipt: "))?.slice("research_receipt: ".length);
    // The lookup succeeded before the reading failed. None of its text reached the caller.
    for (const field of ["How I fixed my knees", "Fixture description of the exercises", "Knee Stories"]) {
      expect(JSON.stringify(result)).not.toContain(field);
    }
    expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toEqual({
      ok: true,
      issued_at: expect.any(String),
      kind: "youtube_video_unread",
      claims: { video: VIDEO, code: "gemini_video_not_completed", t: expect.any(String) }
    });
    expect(texts.at(-1)).toMatch(/^Answers that use this research are checked with finalize_research/u);

    // A refusal before any video is identified carries no receipt.
    const unidentified = await client.callTool({ name: "extract_youtube_video_claims", arguments: { video: "my knee video" } });
    expect(unidentified.isError).toBe(true);
    expect((unidentified.content as Array<{ text: string }>).map(({ text }) => text).join("\n"))
      .not.toContain("research_receipt");
  });
});

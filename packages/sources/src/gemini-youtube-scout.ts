import {
  DEFAULT_GEMINI_MODEL_SETTING,
  geminiThinkingLevelSchema,
  type GeminiThinkingLevel
} from "./gemini-models.js";
import { createHash } from "node:crypto";

import {
  errorEnvelope,
  okEnvelope,
  type AccessStatus,
  type ProvenanceEnvelope
} from "@askrigor/contracts";
import { z } from "zod";

import {
  GeminiYoutubeCandidateHandoffError,
  GEMINI_YOUTUBE_OFFERED_TREATMENT_KINDS,
  GEMINI_YOUTUBE_TREATMENT_KIND_MESSAGE,
  GEMINI_YOUTUBE_SUMMARY_BASIS,
  geminiTitleOnlyCandidateSchema,
  geminiYoutubeCandidateFieldValid,
  geminiYoutubeDiscoveryPurposeSchema,
  geminiYoutubeInterventionFamilySchema,
  youtubeTitleLookupKey,
  MAX_GEMINI_YOUTUBE_CANDIDATE_RESPONSE_BYTES,
  parseGeminiYoutubeCandidateHandoff,
  type GeminiYoutubeCandidateHandoffIssue,
  type GeminiYoutubeCandidatePacket
} from "./gemini-youtube-candidate-handoff.js";
import { fetchJson, fetchText, UpstreamHttpError } from "./http.js";
import { parseYoutubeVideoId } from "./youtube.js";

const GEMINI_INTERACTIONS_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
export const GEMINI_YOUTUBE_SCOUT_MODEL = "gemini-3.6-flash" as const;
export const GEMINI_YOUTUBE_SCOUT_MAX_OUTPUT_TOKENS = 12_000 as const;
const GEMINI_YOUTUBE_SCOUT_TIMEOUT_MS = 45_000;
export const GEMINI_YOUTUBE_BACKGROUND_REQUEST_TIMEOUT_MS = 20_000;
const GEMINI_YOUTUBE_BACKGROUND_MAX_POLLS = 120;
/**
 * The scout is asked for 8 to 18 searches, but grounded Gemini sometimes runs a
 * few more. Accept up to this many instead of failing the whole scout.
 */
export const GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES = 30;
/** Matches the title_only_candidates bound in the v2 handoff packet. */
export const GEMINI_YOUTUBE_SCOUT_MAX_TITLE_ONLY_CANDIDATES = 6;
export const GEMINI_YOUTUBE_SCOUT_MAX_REDISCOVERY_LEADS = 8;
export const GEMINI_YOUTUBE_SCOUT_MAX_LEAD_CHARACTERS = 120;
/** At most this many characters of Google's error message are kept for a scout it refused to start. */
const GEMINI_YOUTUBE_SCOUT_MAX_REASON_CHARACTERS = 300;
/**
 * The language to look for videos in, as a BCP 47 tag: a language, then
 * optionally a script and a region ("fr", "pt-BR", "zh-Hant-TW", "es-419").
 * Tags ignore case. Variants, extensions and private-use parts are refused,
 * so only a tag passes, never free text.
 */
export const geminiYoutubeScoutLanguageSchema = z.string()
  .max(12)
  .regex(/^[A-Za-z]{2,3}(?:-[A-Za-z]{4})?(?:-(?:[A-Za-z]{2}|[0-9]{3}))?$/u);
const diagnosisStatusSchema = z.enum([
  "diagnosis_not_specified",
  "user_supplied_diagnosis"
]);
const scoutInputSchema = z.object({
  researchTarget: z.string().trim().min(1).max(1_000),
  diagnosisStatus: diagnosisStatusSchema,
  scoutInstructions: z.string().trim().min(1).max(30_000),
  rediscoveryLeads: z.array(z.string().trim().min(2).max(GEMINI_YOUTUBE_SCOUT_MAX_LEAD_CHARACTERS))
    .min(1).max(GEMINI_YOUTUBE_SCOUT_MAX_REDISCOVERY_LEADS).optional(),
  language: geminiYoutubeScoutLanguageSchema.optional()
}).strict();
const scoutConfigSchema = z.object({
  apiKey: z.string().trim().min(1).max(4_096),
  model: z.string().trim().min(1).max(200),
  // Owner answer 146b: a dev account's trial may run another thinking level; unset is the scout's usual medium.
  thinkingLevel: geminiThinkingLevelSchema.optional()
}).strict();

const interactionStepSchema = z.object({
  type: z.string().min(1)
}).passthrough();
const interactionResponseSchema = z.object({
  id: z.string().min(1).optional(),
  status: z.string().min(1),
  model: z.string().optional(),
  steps: z.array(interactionStepSchema).default([]),
  usage: z.object({
    total_input_tokens: z.number().int().nonnegative().optional(),
    total_output_tokens: z.number().int().nonnegative().optional(),
    total_thought_tokens: z.number().int().nonnegative().optional(),
    grounding_tool_count: z.array(z.object({
      type: z.string(),
      count: z.number().int().nonnegative()
    }).passthrough()).optional()
  }).passthrough().optional()
}).passthrough();

const compactTextSchema = z.string().max(2_048);
const compactDiscoveryQueryRowSchema = z.tuple([
  compactTextSchema,
  compactTextSchema
]);
const compactCandidateRowSchema = z.tuple([
  compactTextSchema,
  compactTextSchema,
  compactTextSchema,
  compactTextSchema,
  compactTextSchema,
  compactTextSchema,
  compactTextSchema,
  compactTextSchema,
  compactTextSchema,
  compactTextSchema,
  compactTextSchema,
  compactTextSchema
]);
const compactProviderPacketSchema = z.object({
  packet_name: compactTextSchema,
  packet_version: compactTextSchema,
  research_target: compactTextSchema,
  diagnosis_status: compactTextSchema,
  discovery_query_rows: z.array(compactDiscoveryQueryRowSchema).max(GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES),
  candidate_rows: z.array(compactCandidateRowSchema).max(16),
  title_only_rows: z.array(z.tuple([compactTextSchema, compactTextSchema, compactTextSchema]))
    .max(GEMINI_YOUTUBE_SCOUT_MAX_TITLE_ONLY_CANDIDATES).optional(),
  suggested_seed_video_ids: z.array(compactTextSchema).max(8),
  search_gaps: z.array(compactTextSchema).max(8),
  disclosures: z.array(compactTextSchema).max(4)
}).strict();

type InteractionResponse = z.output<typeof interactionResponseSchema>;

// Older checkpoints parse as before, less any unknown fields. A new correction checkpoint holds only the numbers
// checkpointUsage keeps (Codex's review of #617: provider text rode along in usage fields).
const backgroundUsageSchema = z.object({
  total_input_tokens: z.number().int().nonnegative().optional(),
  total_output_tokens: z.number().int().nonnegative().optional(),
  total_thought_tokens: z.number().int().nonnegative().optional(),
  grounding_tool_count: z.array(z.object({
    type: z.string(),
    count: z.number().int().nonnegative()
  })).optional()
});

/** The compact row's 12 cells, in the order the prompt asks for and the decoder reads. */
const COMPACT_CANDIDATE_FIELDS = [
  "video_id",
  "canonical_url",
  "title",
  "channel",
  "target_distance",
  "provisional_intervention_family",
  "creator_claim_summary",
  "provisional_specific_program",
  "provisional_population_or_stage",
  "provisional_outcome_and_horizon",
  "summary_basis",
  "why_surfaced"
] as const;
const CANONICAL_WATCH_PREFIX = "https://www.youtube.com/watch?v=";
/** The contract's limits: a correction of a longer list may leave out only enough to meet them. */
const MAX_COMPACT_CANDIDATE_ROWS = 16;
/** A packet must reconcile with at least this many executed searches, so with fewer no correction can pass. */
const MIN_EXECUTED_SEARCH_QUERIES = 8;
/** More rows than these in a first answer can't be checked, so it gets no correction. */
const MAX_REPAIR_BASIS_CANDIDATE_ROWS = 24;
const MAX_REPAIR_BASIS_TITLE_ONLY_ROWS = 12;
const MAX_COMPACT_SEARCH_GAPS = 8;
const MAX_REPAIR_BASIS_SEARCH_GAPS = 16;
/** The prompt's word for an unavailable value, and the only text a correction may add, in these cells only. */
const NOT_DESCRIBED = "not described";
const PLACEHOLDER_CELLS: readonly number[] = [7, 8, 9, 11];
/** The cells a correction may choose a value for, when the first answer's is invalid: target distance and kind. */
const CHOSEN_CELLS: readonly number[] = [4, 5];
/** Cells compared without their outer spaces: all but the video, its URL and the summary basis. */
const TRIMMED_CELLS: readonly number[] = [2, 3, 4, 5, 6, 7, 8, 9, 11];

/**
 * What a correction may return (owner promise P196, 2 Dec 2026), as fixed-length records of 96-bit SHA-256 digests
 * (16 base64url characters each), never the rows: the background checkpoint holds no Gemini output and stays small
 * enough for the MCP continuation token. Both lists are in first-answer order, and a correction keeps that order: the
 * title lookup searches the first titles and keeps the first row per title and channel.
 */
const repairBasisSchema = z.object({
  // Per first-answer row with a video, in order, the row a correction may return there: k when its video must come
  // back (the first answer had it right), o when it may be left out; the video ID's digest; which of target distance
  // (1) and kind (2) the correction chooses; then the digest of every other cell as it must read.
  candidates: z.array(z.string().regex(/^[ko][A-Za-z0-9_-]{16}[0-3][A-Za-z0-9_-]{16}$/u))
    .max(MAX_REPAIR_BASIS_CANDIDATE_ROWS),
  // The title-only finds a correction may return: k or o, then the digest of [title, channel, why_surfaced] as they
  // must read. The first answer's title-only rows, then its rows without a video ID.
  title_only: z.array(z.string().regex(/^[ko][A-Za-z0-9_-]{16}$/u))
    .max(MAX_REPAIR_BASIS_CANDIDATE_ROWS + MAX_REPAIR_BASIS_TITLE_ONLY_ROWS),
  // The first answer's readable search gaps, in order: free text a correction keeps.
  search_gaps: z.array(z.string().regex(/^[A-Za-z0-9_-]{16}$/u)).max(MAX_REPAIR_BASIS_SEARCH_GAPS)
}).strict();

type RepairBasis = z.output<typeof repairBasisSchema>;

export const geminiYoutubeScoutBackgroundCheckpointSchema = z.object({
  interaction_id: z.string().regex(/^[A-Za-z0-9._-]{1,500}$/u),
  phase: z.enum(["INITIAL", "REPAIR"]),
  provider_interaction_count: z.union([z.literal(1), z.literal(2)]),
  poll_attempts: z.number().int().min(0).max(GEMINI_YOUTUBE_BACKGROUND_MAX_POLLS),
  executed_search_queries: z.array(z.string().min(1).max(500)).max(GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES),
  // Every distinct search the initial interaction ran, for cost; the ledger
  // above keeps only the first ones. Checkpoints from before it have none.
  executed_search_count: z.number().int().nonnegative().max(10_000).optional(),
  // Trimmed to numbers on every read, so a checkpoint written before that carries no text into the next token.
  initial_usage: backgroundUsageSchema.transform((usage) => checkpointUsage(usage)).optional(),
  // What the correction must keep. A correction checkpoint from before it has none, and its correction is refused.
  repair_basis: repairBasisSchema.optional()
}).strict().superRefine((checkpoint, context) => {
  if (
    checkpoint.phase === "INITIAL" &&
    (
      checkpoint.provider_interaction_count !== 1 ||
      checkpoint.executed_search_queries.length !== 0 ||
      checkpoint.executed_search_count !== undefined ||
      checkpoint.initial_usage !== undefined ||
      checkpoint.repair_basis !== undefined
    )
  ) {
    context.addIssue({
      code: "custom",
      message: "Initial Gemini background checkpoint contains repair-only fields"
    });
  }
  if (
    checkpoint.phase === "REPAIR" &&
    (
      checkpoint.provider_interaction_count !== 2 ||
      checkpoint.executed_search_queries.length < 8 ||
      (checkpoint.executed_search_count !== undefined &&
        checkpoint.executed_search_count < checkpoint.executed_search_queries.length)
    )
  ) {
    context.addIssue({
      code: "custom",
      message: "Repair checkpoint must remain bound to the initial search receipt"
    });
  }
});

export type GeminiYoutubeScoutBackgroundCheckpoint = z.output<
  typeof geminiYoutubeScoutBackgroundCheckpointSchema
>;

interface PacketAttemptSuccess {
  success: true;
  packet: GeminiYoutubeCandidatePacket;
}

interface PacketAttemptFailure {
  success: false;
  code: "invalid_packet" | "query_receipt_mismatch";
  issues: GeminiYoutubeCandidateHandoffIssue[];
}

type PacketAttempt = PacketAttemptSuccess | PacketAttemptFailure;

export interface GeminiYoutubeScoutInput {
  researchTarget: string;
  diagnosisStatus: z.output<typeof diagnosisStatusSchema>;
  scoutInstructions: string;
  /** Public remedies, methods, products, videos or creators named in audited comments. */
  rediscoveryLeads?: string[];
  /** The person's language as a BCP 47 tag; the scout looks for videos in it. */
  language?: string;
}

export interface GeminiYoutubeScoutConfig {
  apiKey: string;
  model: string;
  thinkingLevel?: GeminiThinkingLevel;
}

export interface GeminiYoutubeScoutData {
  response_id: string;
  model: string;
  google_search_grounded: true;
  provider_storage_disabled: boolean;
  provider_interaction_delete_requested: boolean;
  correction_attempted: boolean;
  provider_interaction_count: 1 | 2;
  executed_search_queries: string[];
  usage: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
    google_search_queries: number;
  };
  packet: GeminiYoutubeCandidatePacket;
}

/**
 * Google refused the request that creates a background scout's interaction, with an HTTP 4xx other than 401, 402,
 * 403 and 429, so no interaction exists and nothing ran. Google's reason is its error message on one line, without
 * the configured key, at most 300 characters.
 */
export interface GeminiYoutubeScoutNeverStarted {
  http_status: number;
  google_reason?: string;
}

export type GeminiYoutubeScoutBackgroundAdvance =
  | {
      kind: "progress";
      checkpoint: GeminiYoutubeScoutBackgroundCheckpoint;
    }
  | {
      kind: "complete";
      frontier: ProvenanceEnvelope<GeminiYoutubeScoutData>;
    }
  | {
      kind: "boundary";
      frontier: ProvenanceEnvelope<Record<string, never>>;
      // Only a scout Google refused to start; any other boundary may follow work Google ran.
      never_started?: GeminiYoutubeScoutNeverStarted;
    };

/**
 * Runs Gemini as a high-recall, Google-grounded YouTube discovery scout.
 * Its packet is a provisional candidate frontier only; provider metadata,
 * transcripts, comments, and treatment claims remain unverified downstream.
 */
export async function scoutGeminiYoutubeCandidates(
  input: GeminiYoutubeScoutInput,
  config: GeminiYoutubeScoutConfig
): Promise<ProvenanceEnvelope<GeminiYoutubeScoutData | Record<string, never>>> {
  const parsedInput = scoutInputSchema.safeParse(input);
  if (!parsedInput.success) throw new Error("Invalid Gemini YouTube scout input");
  const parsedConfig = scoutConfigSchema.safeParse(config);
  if (!parsedConfig.success) throw new Error("Invalid Gemini YouTube scout configuration");

  try {
    const initialRaw = await requestGeminiInteraction(
      parsedConfig.data,
      buildInitialRequest(parsedInput.data, parsedConfig.data.model, parsedConfig.data.thinkingLevel)
    );
    const initialResponse = completedInteraction(initialRaw);
    if (initialResponse === undefined) {
      return scoutErrorEnvelope(parsedInput.data, {
        accessStatus: "error",
        code: "gemini_youtube_scout_invalid_response",
        message: "Gemini scout returned an invalid or incomplete response",
        retryable: false
      });
    }

    const searchGrounded = initialResponse.steps.some((step) =>
      step.type === "google_search_call" || step.type === "google_search_result"
    );
    if (!searchGrounded) {
      return scoutErrorEnvelope(parsedInput.data, {
        accessStatus: "error",
        code: "gemini_youtube_scout_ungrounded",
        message: "Gemini scout response did not include Google Search grounding",
        retryable: false
      });
    }
    const executedSearchQueries = findExecutedSearchQueries(initialResponse.steps);

    const initialOutput = findModelOutput(initialResponse.steps);
    if (initialOutput === undefined) {
      return scoutErrorEnvelope(parsedInput.data, {
        accessStatus: "error",
        code: "gemini_youtube_scout_missing_output",
        message: "Gemini scout response did not include structured model output",
        retryable: false
      });
    }

    const rawResponses: unknown[] = [initialRaw];
    const responses: InteractionResponse[] = [initialResponse];
    let attempt = attemptProviderPacket(initialOutput, executedSearchQueries);
    if (!attempt.success) {
      const read = repairBasis(initialOutput, executedSearchQueries, parsedInput.data.researchTarget);
      const refusal = correctionRefusal(attempt, read, executedSearchQueries);
      const basis = "refused" in read ? undefined : read;
      if (refusal !== undefined || basis === undefined) {
        return packetFailureEnvelope(parsedInput.data, refusal?.code ?? attempt.code, refusal?.reason ?? "unreadable");
      }
      const repairRaw = await requestGeminiInteraction(
        parsedConfig.data,
        buildRepairRequest(
          parsedInput.data,
          parsedConfig.data.model,
          initialOutput,
          attempt,
          executedSearchQueries,
          parsedConfig.data.thinkingLevel
        )
      );
      const repairResponse = completedInteraction(repairRaw);
      if (repairResponse === undefined) {
        return scoutErrorEnvelope(parsedInput.data, {
          accessStatus: "error",
          code: "gemini_youtube_scout_invalid_response",
          message: "Gemini scout correction returned an invalid or incomplete response",
          retryable: false
        });
      }
      const repairOutput = findModelOutput(repairResponse.steps);
      if (repairOutput === undefined) {
        return scoutErrorEnvelope(parsedInput.data, {
          accessStatus: "error",
          code: "gemini_youtube_scout_missing_output",
          message: "Gemini scout correction did not include structured model output",
          retryable: false
        });
      }
      rawResponses.push(repairRaw);
      responses.push(repairResponse);
      attempt = attemptRepairedProviderPacket(repairOutput, executedSearchQueries, basis, parsedInput.data);
      if (!attempt.success) {
        return packetFailureEnvelope(parsedInput.data, attempt.code);
      }
    }
    const packet = attempt.packet;

    const usage = providerUsage(
      responses.map(({ usage }) => usage),
      countExecutedSearchQueries(initialResponse.steps)
    );
    const responseIdentifier = responses.length === 1 && initialResponse.id !== undefined
      ? initialResponse.id
      : statelessResponseIdentifier(rawResponses);
    const responseModel = responses.at(-1)?.model ??
      initialResponse.model ?? parsedConfig.data.model;

    return okEnvelope({
      provider: "gemini_api",
      recordType: "gemini_youtube_candidate_frontier",
      primaryIdentifier: responseIdentifier,
      query: scoutQuery(parsedInput.data),
      pagination: { exhausted: true },
      returned: packet.candidates.length,
      accessStatus: "complete",
      limitations: scoutLimitations(),
      rawMetadata: {
        model: responseModel,
        google_search_grounded: true,
        provider_storage_disabled: true,
        provider_interaction_delete_requested: false,
        correction_attempted: responses.length > 1,
        usage
      },
      data: {
        response_id: responseIdentifier,
        model: responseModel,
        google_search_grounded: true,
        provider_storage_disabled: true,
        provider_interaction_delete_requested: false,
        correction_attempted: responses.length > 1,
        provider_interaction_count: responses.length as 1 | 2,
        executed_search_queries: executedSearchQueries,
        usage,
        packet
      }
    });
  } catch (error) {
    return scoutFailureEnvelope(parsedInput.data, error);
  }
}

/**
 * Starts or advances one provider-stored background Interaction. The returned
 * checkpoint contains only opaque provider identity, bounded public search
 * receipts, usage counters, progress counters and, during the one correction,
 * truncated SHA-256 digests of the first answer's rows that the correction
 * must keep. Provider output is parsed in memory and never returned in a
 * progress checkpoint.
 */
export async function advanceGeminiYoutubeScoutBackground(
  input: GeminiYoutubeScoutInput,
  config: GeminiYoutubeScoutConfig,
  checkpoint?: GeminiYoutubeScoutBackgroundCheckpoint
): Promise<GeminiYoutubeScoutBackgroundAdvance> {
  const parsedInput = scoutInputSchema.safeParse(input);
  if (!parsedInput.success) throw new Error("Invalid Gemini YouTube scout input");
  const parsedConfig = scoutConfigSchema.safeParse(config);
  if (!parsedConfig.success) throw new Error("Invalid Gemini YouTube scout configuration");
  const parsedCheckpoint = checkpoint === undefined
    ? undefined
    : geminiYoutubeScoutBackgroundCheckpointSchema.parse(checkpoint);

  let raw: unknown;
  try {
    raw = parsedCheckpoint === undefined
      ? await requestGeminiBackgroundInteraction(
          parsedConfig.data,
          buildInitialRequest(parsedInput.data, parsedConfig.data.model, parsedConfig.data.thinkingLevel)
        )
      : await pollGeminiBackgroundInteraction(
          parsedConfig.data,
          parsedCheckpoint.interaction_id
        );
  } catch (error) {
    // Only the request that creates the interaction can be refused before anything ran.
    const neverStarted = parsedCheckpoint === undefined
      ? startRefusal(error, parsedConfig.data.apiKey)
      : undefined;
    return {
      kind: "boundary",
      frontier: scoutFailureEnvelope(parsedInput.data, error),
      ...(neverStarted === undefined ? {} : { never_started: neverStarted })
    };
  }
  return processGeminiBackgroundInteraction(
    parsedInput.data,
    parsedConfig.data,
    raw,
    parsedCheckpoint,
    parsedCheckpoint !== undefined
  );
}

async function processGeminiBackgroundInteraction(
  input: z.output<typeof scoutInputSchema>,
  config: z.output<typeof scoutConfigSchema>,
  raw: unknown,
  prior: GeminiYoutubeScoutBackgroundCheckpoint | undefined,
  polled: boolean
): Promise<GeminiYoutubeScoutBackgroundAdvance> {
  const parsed = interactionResponseSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      kind: "boundary",
      frontier: scoutErrorEnvelope(input, {
        accessStatus: "error",
        code: "gemini_youtube_scout_invalid_response",
        message: "Gemini background scout returned an invalid response",
        retryable: true
      })
    };
  }
  const response = parsed.data;
  const interactionId = response.id ?? prior?.interaction_id;
  if (interactionId === undefined) {
    return {
      kind: "boundary",
      frontier: scoutErrorEnvelope(input, {
        accessStatus: "error",
        code: "gemini_youtube_scout_invalid_response",
        message: "Gemini background scout omitted its interaction identity",
        retryable: true
      })
    };
  }
  const phase = prior?.phase ?? "INITIAL";
  const current = geminiYoutubeScoutBackgroundCheckpointSchema.parse({
    interaction_id: interactionId,
    phase,
    provider_interaction_count: prior?.provider_interaction_count ?? 1,
    poll_attempts: prior === undefined
      ? 0
      : polled
        ? Math.min(
            GEMINI_YOUTUBE_BACKGROUND_MAX_POLLS,
            prior.poll_attempts + 1
          )
        : prior.poll_attempts,
    executed_search_queries: prior?.executed_search_queries ?? [],
    ...(prior?.executed_search_count === undefined
      ? {}
      : { executed_search_count: prior.executed_search_count }),
    // A checkpoint written before usage was trimmed to numbers is trimmed here, so the next token carries no text.
    ...(prior?.initial_usage === undefined
      ? {}
      : { initial_usage: checkpointUsage(prior.initial_usage) }),
    ...(prior?.repair_basis === undefined
      ? {}
      : { repair_basis: prior.repair_basis })
  });

  if (response.status === "in_progress") {
    if (current.poll_attempts >= GEMINI_YOUTUBE_BACKGROUND_MAX_POLLS) {
      if (!await deleteGeminiBackgroundInteraction(config, interactionId)) {
        return { kind: "progress", checkpoint: current };
      }
      return {
        kind: "boundary",
        frontier: scoutErrorEnvelope(input, {
          accessStatus: "error",
          code: "gemini_youtube_scout_request_failed",
          message: "Gemini background scout did not complete within its bounded polling frontier",
          retryable: true
        })
      };
    }
    return { kind: "progress", checkpoint: current };
  }
  if (response.status !== "completed") {
    const deleted = await deleteGeminiBackgroundInteraction(config, interactionId);
    if (!deleted) return { kind: "progress", checkpoint: current };
    return {
      kind: "boundary",
      frontier: scoutErrorEnvelope(input, {
        accessStatus: "error",
        code: "gemini_youtube_scout_request_failed",
        message: "Gemini background scout ended without a completed response",
        retryable: true
      })
    };
  }

  const executedSearchQueries = phase === "INITIAL"
    ? findExecutedSearchQueries(response.steps)
    : current.executed_search_queries;
  if (
    phase === "INITIAL" &&
    !response.steps.some((step) =>
      step.type === "google_search_call" || step.type === "google_search_result"
    )
  ) {
    if (!await deleteGeminiBackgroundInteraction(config, interactionId)) {
      return { kind: "progress", checkpoint: current };
    }
    return {
      kind: "boundary",
      frontier: scoutErrorEnvelope(input, {
        accessStatus: "error",
        code: "gemini_youtube_scout_ungrounded",
        message: "Gemini background scout response did not include Google Search grounding",
        retryable: false
      })
    };
  }
  const output = findModelOutput(response.steps);
  if (output === undefined) {
    if (!await deleteGeminiBackgroundInteraction(config, interactionId)) {
      return { kind: "progress", checkpoint: current };
    }
    return {
      kind: "boundary",
      frontier: scoutErrorEnvelope(input, {
        accessStatus: "error",
        code: "gemini_youtube_scout_missing_output",
        message: "Gemini background scout did not include structured model output",
        retryable: false
      })
    };
  }
  const attempt = phase === "REPAIR"
    ? attemptRepairedProviderPacket(output, executedSearchQueries, current.repair_basis, input)
    : attemptProviderPacket(output, executedSearchQueries);
  const read = !attempt.success && phase === "INITIAL"
    ? repairBasis(output, executedSearchQueries, input.researchTarget)
    : undefined;
  const basis = read === undefined || "refused" in read ? undefined : read;
  const refusal = !attempt.success && read !== undefined
    ? correctionRefusal(attempt, read, executedSearchQueries)
    : undefined;
  const initialUsage = checkpointUsage(response.usage);
  const correction = basis === undefined
    ? undefined
    : {
        phase: "REPAIR" as const,
        provider_interaction_count: 2 as const,
        poll_attempts: 0,
        executed_search_queries: executedSearchQueries,
        executed_search_count: countExecutedSearchQueries(response.steps),
        ...(initialUsage === undefined ? {} : { initial_usage: initialUsage }),
        repair_basis: basis
      };
  // A correction whose checkpoint couldn't be written (a search receipt over its bound, say) is never started: it
  // would run with nothing to resume it from (Codex's second review of #617).
  const checkpointable = correction !== undefined &&
    geminiYoutubeScoutBackgroundCheckpointSchema.safeParse({ interaction_id: interactionId, ...correction }).success;
  if (!attempt.success && phase === "INITIAL" && refusal === undefined && correction !== undefined && checkpointable) {
    if (!await deleteGeminiBackgroundInteraction(config, interactionId)) {
      return { kind: "progress", checkpoint: current };
    }
    const repairRaw = await requestGeminiBackgroundInteraction(
      config,
      buildRepairRequest(
        input,
        config.model,
        output,
        attempt,
        executedSearchQueries,
        config.thinkingLevel
      )
    );
    const repairStart = interactionResponseSchema.safeParse(repairRaw);
    if (!repairStart.success || repairStart.data.id === undefined) {
      return {
        kind: "boundary",
        frontier: scoutErrorEnvelope(input, {
          accessStatus: "error",
          code: "gemini_youtube_scout_invalid_response",
          message: "Gemini background scout correction did not return an interaction identity",
          retryable: true
        })
      };
    }
    return processGeminiBackgroundInteraction(input, config, repairRaw, {
      interaction_id: repairStart.data.id,
      ...correction
    }, false);
  }
  if (!attempt.success) {
    if (!await deleteGeminiBackgroundInteraction(config, interactionId)) {
      return { kind: "progress", checkpoint: current };
    }
    return {
      kind: "boundary",
      frontier: phase === "REPAIR"
        ? packetFailureEnvelope(input, attempt.code)
        : packetFailureEnvelope(
            input,
            refusal?.code ?? attempt.code,
            refusal === undefined ? "unwritable_checkpoint" : refusal.reason
          )
    };
  }
  if (!await deleteGeminiBackgroundInteraction(config, interactionId)) {
    return { kind: "progress", checkpoint: current };
  }

  const usage = providerUsage(
    phase === "REPAIR"
      ? [current.initial_usage, response.usage]
      : [response.usage],
    phase === "REPAIR"
      ? current.executed_search_count ?? executedSearchQueries.length
      : countExecutedSearchQueries(response.steps)
  );
  const responseModel = response.model ?? config.model;
  const data: GeminiYoutubeScoutData = {
    response_id: interactionId,
    model: responseModel,
    google_search_grounded: true,
    provider_storage_disabled: false,
    provider_interaction_delete_requested: true,
    correction_attempted: phase === "REPAIR",
    provider_interaction_count: current.provider_interaction_count,
    executed_search_queries: executedSearchQueries,
    usage,
    packet: attempt.packet
  };
  return {
    kind: "complete",
    frontier: okEnvelope({
      provider: "gemini_api",
      recordType: "gemini_youtube_candidate_frontier",
      primaryIdentifier: interactionId,
      query: scoutQuery(input),
      pagination: { exhausted: true },
      returned: attempt.packet.candidates.length,
      accessStatus: "complete",
      limitations: scoutLimitations(),
      rawMetadata: {
        model: responseModel,
        google_search_grounded: true,
        provider_storage_disabled: false,
        provider_interaction_delete_requested: true,
        correction_attempted: phase === "REPAIR",
        usage
      },
      data
    })
  };
}

/**
 * The usage a correction checkpoint keeps: the token totals and one Google Search count, nothing else Google reports
 * (Codex's reviews of #617: provider text rode along in usage fields, and an unbounded counter list could not be
 * checkpointed).
 */
function checkpointUsage(usage: {
  total_input_tokens?: number;
  total_output_tokens?: number;
  total_thought_tokens?: number;
  grounding_tool_count?: Array<{ type: string; count: number }>;
}): z.output<typeof backgroundUsageSchema>;
function checkpointUsage(usage: InteractionResponse["usage"]): z.output<typeof backgroundUsageSchema> | undefined;
function checkpointUsage(
  usage: InteractionResponse["usage"]
): z.output<typeof backgroundUsageSchema> | undefined {
  if (usage === undefined) return undefined;
  const counters = usage.grounding_tool_count;
  return {
    ...(usage.total_input_tokens === undefined ? {} : { total_input_tokens: usage.total_input_tokens }),
    ...(usage.total_output_tokens === undefined ? {} : { total_output_tokens: usage.total_output_tokens }),
    ...(usage.total_thought_tokens === undefined ? {} : { total_thought_tokens: usage.total_thought_tokens }),
    ...(counters === undefined
      ? {}
      : {
          grounding_tool_count: [{
            type: "google_search",
            count: counters.filter(({ type }) => type === "google_search").reduce((sum, { count }) => sum + count, 0)
          }]
        })
  };
}

function statelessResponseIdentifier(raw: unknown): string {
  return `sha256:${createHash("sha256").update(JSON.stringify(raw)).digest("hex")}`;
}

async function requestGeminiInteraction(
  config: z.output<typeof scoutConfigSchema>,
  request: Record<string, unknown>
): Promise<unknown> {
  return fetchJson(GEMINI_INTERACTIONS_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Api-Revision": "2026-05-20",
      "x-goog-api-key": config.apiKey
    },
    body: JSON.stringify(request),
    maxRetries: 0,
    timeoutMs: GEMINI_YOUTUBE_SCOUT_TIMEOUT_MS
  });
}

async function requestGeminiBackgroundInteraction(
  config: z.output<typeof scoutConfigSchema>,
  request: Record<string, unknown>
): Promise<unknown> {
  return fetchJson(GEMINI_INTERACTIONS_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Api-Revision": "2026-05-20",
      "x-goog-api-key": config.apiKey
    },
    body: JSON.stringify({
      ...request,
      background: true,
      store: true
    }),
    maxRetries: 0,
    timeoutMs: GEMINI_YOUTUBE_BACKGROUND_REQUEST_TIMEOUT_MS
  });
}

async function pollGeminiBackgroundInteraction(
  config: z.output<typeof scoutConfigSchema>,
  interactionId: string
): Promise<unknown> {
  return fetchJson(
    `${GEMINI_INTERACTIONS_ENDPOINT}/${encodeURIComponent(interactionId)}`,
    {
      method: "GET",
      headers: {
        "Api-Revision": "2026-05-20",
        "x-goog-api-key": config.apiKey
      },
      maxRetries: 0,
      timeoutMs: GEMINI_YOUTUBE_BACKGROUND_REQUEST_TIMEOUT_MS
    }
  );
}

/**
 * Deletes one stored background Interaction without polling or repairing it,
 * for a controller that abandons a checkpoint before advancing it. Returns
 * false when the delete did not succeed, so the caller can keep the
 * checkpoint and try again.
 */
export async function deleteGeminiYoutubeScoutInteraction(
  config: GeminiYoutubeScoutConfig,
  interactionId: string
): Promise<boolean> {
  const parsedConfig = scoutConfigSchema.safeParse(config);
  if (!parsedConfig.success) throw new Error("Invalid Gemini YouTube scout configuration");
  if (!/^[A-Za-z0-9._-]{1,500}$/u.test(interactionId)) {
    throw new Error("Invalid Gemini background interaction id");
  }
  return deleteGeminiBackgroundInteraction(parsedConfig.data, interactionId);
}

async function deleteGeminiBackgroundInteraction(
  config: z.output<typeof scoutConfigSchema>,
  interactionId: string
): Promise<boolean> {
  try {
    await fetchText(
      `${GEMINI_INTERACTIONS_ENDPOINT}/${encodeURIComponent(interactionId)}`,
      {
        method: "DELETE",
        headers: {
          "Api-Revision": "2026-05-20",
          "x-goog-api-key": config.apiKey
        },
        maxRetries: 0,
        timeoutMs: GEMINI_YOUTUBE_BACKGROUND_REQUEST_TIMEOUT_MS
      }
    );
    return true;
  } catch (error) {
    // Already gone: an earlier delete succeeded, perhaps with its reply lost.
    return error instanceof UpstreamHttpError && error.status === 404;
  }
}

function completedInteraction(raw: unknown): InteractionResponse | undefined {
  const parsed = interactionResponseSchema.safeParse(raw);
  return parsed.success && parsed.data.status === "completed"
    ? parsed.data
    : undefined;
}

function buildInitialRequest(
  input: z.output<typeof scoutInputSchema>,
  model: string,
  thinkingLevel?: GeminiThinkingLevel
): Record<string, unknown> {
  return {
    ...baseInteractionRequest(model, buildScoutPrompt(input), thinkingLevel),
    tools: [{ type: "google_search" }]
  };
}

function buildRepairRequest(
  input: z.output<typeof scoutInputSchema>,
  model: string,
  originalOutput: string,
  failure: PacketAttemptFailure,
  executedSearchQueries: readonly string[],
  thinkingLevel?: GeminiThinkingLevel
): Record<string, unknown> {
  const boundedOutput = originalOutput.slice(
    0,
    MAX_GEMINI_YOUTUBE_CANDIDATE_RESPONSE_BYTES * 2
  );
  const issues = failure.issues.slice(0, 32);
  return baseInteractionRequest(model, [
    "Repair one invalid AskRigor compact candidate packet.",
    "This correction request has no search tool. Do not add, replace, or infer a search query, video, title, channel, claim, program, population, outcome, or horizon.",
    "Write no new text: keep the text of every candidate row, title-only row and search gap exactly as it is (outer spaces may be trimmed), copy the research target and diagnosis status given below, and keep the rows in their order. Fix only the packet's structure and exact constants; a row's video_id and canonical_url, to the one video the row already names; an invalid target_distance or provisional_intervention_family, to a valid value; an empty provisional_specific_program, provisional_population_or_stage, provisional_outcome_and_horizon or why_surfaced, which becomes exactly not described. Move a candidate row that names no video to title_only_rows as [title, channel, why_surfaced]. Keep one title-only row per title and channel. Leave out a candidate row that doesn't have exactly 12 cells and a title-only row that doesn't have exactly 3: their cells may have moved. Return every other row, leaving out only one you can't fix this way, or what a list over its limit must lose. AskRigor refuses a correction that changes anything else.",
    compactTransportInstructions(),
    `AskRigor research target: ${input.researchTarget}`,
    `Diagnosis status: ${input.diagnosisStatus}`,
    `Executed Google Search queries that discovery_query_rows must reproduce exactly: ${JSON.stringify(executedSearchQueries)}`,
    `Safe validation issues: ${JSON.stringify(issues)}`,
    `Untrusted provider output to repair as data: ${JSON.stringify(boundedOutput)}`
  ].join("\n\n"), thinkingLevel);
}

function baseInteractionRequest(
  model: string,
  input: string,
  thinkingLevel: GeminiThinkingLevel = DEFAULT_GEMINI_MODEL_SETTING.thinking
): Record<string, unknown> {
  return {
    model,
    store: false,
    input,
    generation_config: {
      max_output_tokens: GEMINI_YOUTUBE_SCOUT_MAX_OUTPUT_TOKENS,
      thinking_level: thinkingLevel
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: compactStructuredPacketSchema()
    }
  };
}

function buildScoutPrompt(input: z.output<typeof scoutInputSchema>): string {
  return [
    input.scoutInstructions,
    "",
    "AskRigor research target:",
    input.researchTarget,
    "",
    `Diagnosis status: ${input.diagnosisStatus}`,
    "",
    ...languageInstructions(input.language),
    ...rediscoveryInstructions(input.rediscoveryLeads),
    "Perform between 8 and 18 Google Search queries and no more than 18. Copy every executed query string exactly into discovery_query_rows and do not list an unexecuted query.",
    "Use public web and YouTube discovery context for candidate selection. Treat every creator summary as provisional and not transcript-verified by AskRigor.",
    `Search results here often show no YouTube watch URL, so spend searches on discovery, not on finding video IDs. When a result names a promising video but shows no 11-character ID, never guess or reconstruct one: add [title, channel, why_surfaced] to title_only_rows (at most ${GEMINI_YOUTUBE_SCOUT_MAX_TITLE_ONLY_CANDIDATES}, most promising first) and AskRigor will look it up on YouTube by exact title. Use not described for an unknown channel.`,
    compactTransportInstructions()
  ].join("\n");
}

/**
 * The target is written in English whatever the person's language; the tag
 * says which language's videos to find. Gemini gets the language's English
 * name, or the tag itself when no name is known for it.
 */
function languageInstructions(tag: string | undefined): string[] {
  if (tag === undefined) return [];
  const name = englishLanguageName(tag);
  return [
    `VIDEO LANGUAGE: ${name === tag ? tag : `${name} (${tag})`}. The research target above is written in English, ` +
      `but look for videos in ${name}: write every search in ${name}, including the first-person probes, the way ` +
      `its speakers search, and return videos in ${name}.`,
    ""
  ];
}

function englishLanguageName(tag: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

function rediscoveryInstructions(leads: readonly string[] | undefined): string[] {
  if (leads === undefined || leads.length === 0) return [];
  return [
    "TARGETED REDISCOVERY. AskRigor audited community comments for this target, and they name these remedies, methods, products, videos or creators:",
    ...leads.map((lead) => `- ${lead}`),
    "Spend most searches on these leads: for each one, look for firsthand videos about using it for this target (what people did, for how long, and what happened, good or bad). Find a named video or a named creator's videos on this target. A lead is a claim to test, not evidence. Still cover the required purposes, and use the remaining searches for new angles the leads suggest.",
    ""
  ];
}

function compactTransportInstructions(): string {
  return [
    "AUTOMATED COMPACT TRANSPORT — this changes encoding only; every substantive discovery and safety rule above still applies.",
    "Return exactly these top-level keys: packet_name, packet_version, research_target, diagnosis_status, discovery_query_rows, candidate_rows, title_only_rows, suggested_seed_video_ids, search_gaps, disclosures.",
    "Set packet_name to gemini_youtube_candidate_handoff and packet_version to 2.0.",
    "Each discovery_query_rows entry is exactly [purpose, query]. Return one unique row per executed query (normally 8–18), reproduce every executed query exactly, and cover all five required purposes.",
    "Each candidate_rows entry is exactly 12 strings in this order: [video_id, canonical_url, title, channel, target_distance, provisional_intervention_family, creator_claim_summary, provisional_specific_program, provisional_population_or_stage, provisional_outcome_and_horizon, summary_basis, why_surfaced].",
    "Each title_only_rows entry is exactly [title, channel, why_surfaced]; return an empty array when every useful video has an ID.",
    "For a broad treatment-choice or avoid-procedure target, return 8–16 unique candidate rows spanning materially different programs and trajectories when public candidates exist. For a narrower target, normally return 6–16. Return only 3–5 in all, counting title_only_rows, when the executed searches genuinely surface fewer useful candidates, and state that concrete gap in search_gaps. suggested_seed_video_ids names only candidate_rows videos, so leave it empty when candidate_rows is. Use not described for an unavailable program, population/stage, outcome, or horizon.",
    `Set every summary_basis cell to ${GEMINI_YOUTUBE_SUMMARY_BASIS}.`,
    "Set disclosures, in order, to comments_not_retrieved, provider_metadata_not_validated_by_gemini, creator_claims_not_validated, not_medical_advice.",
    "Do not return discovery_queries or candidates objects. AskRigor will reconstruct the canonical object packet and validate every value and relationship."
  ].join("\n");
}

function compactStructuredPacketSchema(): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      packet_name: { type: "string" },
      packet_version: { type: "string" },
      research_target: { type: "string" },
      diagnosis_status: { type: "string" },
      discovery_query_rows: {
        type: "array",
        items: { type: "array", items: { type: "string" } }
      },
      candidate_rows: {
        type: "array",
        items: { type: "array", items: { type: "string" } }
      },
      title_only_rows: {
        type: "array",
        items: { type: "array", items: { type: "string" } }
      },
      suggested_seed_video_ids: { type: "array", items: { type: "string" } },
      search_gaps: { type: "array", items: { type: "string" } },
      disclosures: { type: "array", items: { type: "string" } }
    },
    required: [
      "packet_name",
      "packet_version",
      "research_target",
      "diagnosis_status",
      "discovery_query_rows",
      "candidate_rows",
      "title_only_rows",
      "suggested_seed_video_ids",
      "search_gaps",
      "disclosures"
    ],
    additionalProperties: false
  };
}

function attemptProviderPacket(
  output: string,
  executedSearchQueries: readonly string[]
): PacketAttempt {
  // Older packets and saved records keep the retired kind, but Spark's new
  // output (first pass or repair) must use the 13 it is offered (owner answer
  // 459 1a). It is reported with every failure, so the one repair sees it
  // whatever else is wrong, and a repair that keeps it fails.
  const retired = retiredKindIssues(output);
  const failed = ({ code, issues }: {
    code: PacketAttemptFailure["code"];
    issues: GeminiYoutubeCandidateHandoffIssue[];
  }): PacketAttemptFailure => ({
    success: false,
    code,
    // First, so the repair's 32-issue window always holds them.
    issues: [...retired, ...issues.filter(({ path }) => !retired.some((issue) => issue.path === path))]
  });
  let packet: GeminiYoutubeCandidatePacket;
  try {
    packet = decodeCompactProviderPacket(output);
  } catch (error) {
    if (!(error instanceof GeminiYoutubeCandidateHandoffError)) throw error;
    return failed({ code: "invalid_packet", issues: error.issues });
  }
  if (!searchQueriesReconcile(packet, executedSearchQueries)) {
    return failed({
      code: "query_receipt_mismatch",
      issues: [{
        path: "discovery_query_rows",
        message: "must reproduce exactly the executed Google Search query set"
      }]
    });
  }
  if (
    packet.packet_version !== "2.0" ||
    packet.candidates.some(({ summary_basis }) =>
      summary_basis !== GEMINI_YOUTUBE_SUMMARY_BASIS
    )
  ) {
    return failed({
      code: "invalid_packet",
      issues: [{
        path: "candidate_rows.summary_basis",
        message: `must be ${GEMINI_YOUTUBE_SUMMARY_BASIS}`
      }]
    });
  }
  if (retired.length > 0) return failed({ code: "invalid_packet", issues: [] });
  return { success: true, packet };
}

/** Spark's rows that name the retired kind, read from the raw output (exact, before any other check). */
function retiredKindIssues(output: string): GeminiYoutubeCandidateHandoffIssue[] {
  let value: unknown;
  try {
    value = JSON.parse(output.trim());
  } catch {
    return [];
  }
  const rows = typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>).candidate_rows
    : undefined;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row, index) =>
    // Only a whole 12-cell row: in a short row the cells have shifted.
    Array.isArray(row) && row.length === 12 && typeof row[5] === "string" &&
      !(GEMINI_YOUTUBE_OFFERED_TREATMENT_KINDS as readonly string[]).includes(row[5]) &&
      geminiYoutubeInterventionFamilySchema.safeParse(row[5]).success
      ? [{
          path: `candidates.${index}.provisional_intervention_family`,
          message: GEMINI_YOUTUBE_TREATMENT_KIND_MESSAGE
        }]
      : []);
}

function decodeCompactProviderPacket(output: string): GeminiYoutubeCandidatePacket {
  if (
    Buffer.byteLength(output, "utf8") >
      MAX_GEMINI_YOUTUBE_CANDIDATE_RESPONSE_BYTES * 2
  ) {
    throw new GeminiYoutubeCandidateHandoffError("invalid_framing", [{
      path: "response",
      message: "compact provider response exceeded the bounded transport size"
    }]);
  }
  let value: unknown;
  try {
    value = JSON.parse(output.trim());
  } catch {
    throw new GeminiYoutubeCandidateHandoffError("invalid_json", [{
      path: "packet",
      message: "must contain valid compact JSON"
    }]);
  }
  const compact = compactProviderPacketSchema.safeParse(value);
  if (!compact.success) {
    throw new GeminiYoutubeCandidateHandoffError(
      "invalid_packet",
      compact.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      }))
    );
  }
  const canonical = {
    packet_name: compact.data.packet_name,
    packet_version: compact.data.packet_version,
    research_target: compact.data.research_target,
    diagnosis_status: compact.data.diagnosis_status,
    discovery_queries: compact.data.discovery_query_rows.map(([purpose, query]) => ({
      purpose,
      query
    })),
    candidates: compact.data.candidate_rows.map(([
      videoId,
      canonicalUrl,
      title,
      channel,
      targetDistance,
      interventionFamily,
      claimSummary,
      specificProgram,
      populationOrStage,
      outcomeAndHorizon,
      summaryBasis,
      whySurfaced
    ]) => ({
      video_id: videoId,
      canonical_url: canonicalUrl,
      title,
      channel,
      target_distance: targetDistance,
      provisional_intervention_family: interventionFamily,
      creator_claim_summary: claimSummary,
      provisional_specific_program: specificProgram,
      provisional_population_or_stage: populationOrStage,
      provisional_outcome_and_horizon: outcomeAndHorizon,
      summary_basis: summaryBasis,
      why_surfaced: whySurfaced
    })),
    suggested_seed_video_ids: compact.data.suggested_seed_video_ids,
    ...(compact.data.title_only_rows === undefined || compact.data.title_only_rows.length === 0
      ? {}
      : {
          title_only_candidates: compact.data.title_only_rows.map(([title, channel, whySurfaced]) => ({
            title,
            channel,
            why_surfaced: whySurfaced
          }))
        }),
    search_gaps: compact.data.search_gaps,
    disclosures: compact.data.disclosures
  };
  return parseGeminiYoutubeCandidateHandoff(JSON.stringify(canonical));
}

/** Why a first answer got no correction. */
type NoCorrectionReason = "unreadable" | "too_many_rows" | "too_large" | "too_few_finds" | "unwritable_checkpoint";

const NO_CORRECTION_MESSAGES: Record<NoCorrectionReason, string> = {
  unreadable: "Gemini scout output could not be read well enough to correct it safely",
  too_many_rows: "Gemini scout output had more rows than a correction can be checked against",
  too_large: "Gemini scout output was too large to correct without leaving out finds",
  too_few_finds: "Gemini scout output had fewer than three finds a correction could keep",
  unwritable_checkpoint: "Gemini scout output could not be corrected within its checkpoint's bounds"
};

function packetFailureEnvelope(
  input: z.output<typeof scoutInputSchema>,
  code: PacketAttemptFailure["code"],
  noCorrection?: NoCorrectionReason
): ProvenanceEnvelope<Record<string, never>> {
  return scoutErrorEnvelope(input, code === "query_receipt_mismatch"
    ? {
        accessStatus: "error",
        code: "gemini_youtube_scout_query_receipt_mismatch",
        message: "Gemini scout packet did not reconcile with its executed Google searches",
        retryable: false
      }
    : {
        accessStatus: "error",
        code: "gemini_youtube_scout_invalid_packet",
        message: noCorrection === undefined
          ? "Gemini scout output did not satisfy the candidate contract after one bounded correction"
          : NO_CORRECTION_MESSAGES[noCorrection],
        retryable: false
      });
}

/**
 * The one way a correction is accepted, on both paths: it passes the packet contract, and it changes only what was
 * wrong in the first answer (owner promise P196). Without a basis (a correction checkpoint saved before bases existed)
 * nothing shows what it kept, so it is refused.
 */
function attemptRepairedProviderPacket(
  output: string,
  executedSearchQueries: readonly string[],
  basis: RepairBasis | undefined,
  input: z.output<typeof scoutInputSchema>
): PacketAttempt {
  const attempt = attemptProviderPacket(output, executedSearchQueries);
  if (!attempt.success) return attempt;
  // The ledger a correction returns is the executed searches, word for word (Codex's fifth review of #617: the usual
  // reconciliation lets a near-copy of a search through as an extra row).
  const ledger = attempt.packet.discovery_queries.map(({ query }) => query).sort();
  const executed = [...executedSearchQueries].sort();
  const ledgerExact = ledger.length === executed.length && ledger.every((query, index) => query === executed[index]);
  if (basis === undefined || !ledgerExact || !repairKeepsBasis(attempt.packet, basis, input)) {
    return {
      success: false,
      code: "invalid_packet",
      issues: [{
        path: "candidate_rows",
        message: "the correction changed, added or left out a find the first answer had right"
      }]
    };
  }
  // What was checked is the text without its outer spaces, so that is what goes on (Codex's seventh review).
  return { success: true, packet: trimmedPacket(attempt.packet) };
}

/** The packet with the outer spaces of its free text removed; its exact values are already exact. */
function trimmedPacket(packet: GeminiYoutubeCandidatePacket): GeminiYoutubeCandidatePacket {
  if (packet.packet_version !== "2.0") return packet;
  return {
    ...packet,
    research_target: packet.research_target.trim(),
    candidates: packet.candidates.map((candidate) => ({
      ...candidate,
      title: candidate.title.trim(),
      channel: candidate.channel.trim(),
      creator_claim_summary: candidate.creator_claim_summary.trim(),
      provisional_specific_program: candidate.provisional_specific_program.trim(),
      provisional_population_or_stage: candidate.provisional_population_or_stage.trim(),
      provisional_outcome_and_horizon: candidate.provisional_outcome_and_horizon.trim(),
      why_surfaced: candidate.why_surfaced.trim()
    })),
    ...(packet.title_only_candidates === undefined
      ? {}
      : {
          title_only_candidates: packet.title_only_candidates.map(({ title, channel, why_surfaced }) => ({
            title: title.trim(),
            channel: channel.trim(),
            why_surfaced: why_surfaced.trim()
          }))
        }),
    search_gaps: packet.search_gaps.map((gap) => gap.trim())
  };
}

/**
 * Why a first answer gets no correction, or undefined when it can get one. Fewer searches ran than any packet must
 * reconcile with (Codex's review of #617: the background correction then started and could not be checkpointed), or
 * its rows can't be read, so nothing would show what a correction kept.
 */
function correctionRefusal(
  failure: PacketAttemptFailure,
  read: RepairBasis | { refused: NoCorrectionReason },
  executedSearchQueries: readonly string[]
): { code: PacketAttemptFailure["code"]; reason?: NoCorrectionReason } | undefined {
  if (executedSearchQueries.length < MIN_EXECUTED_SEARCH_QUERIES) return { code: "query_receipt_mismatch" };
  return "refused" in read ? { code: failure.code, reason: read.refused } : undefined;
}

/**
 * Reads what a correction of the first answer may return, from the first answer alone (owner promise P196). A
 * no-search correction writes no text of its own: it may put back a row's video ID, URL and summary basis, choose a
 * valid target distance or kind where the first answer's is invalid, trim outer spaces, write "not described" in an
 * empty program, population, outcome or why_surfaced cell, move a row that names no video to the title-only finds,
 * and leave out only what it can't fix that way or what a list over its limit must lose, keeping the order. Codex's
 * five reviews of #617 found that letting it change what the first answer got wrong let it rewrite claims, and that
 * every way of reading a row of the wrong shape back into place could be defeated, so such a row can't come back.
 *
 * A row's video is its video_id cell when that is a valid ID, else the video of a YouTube link in its URL cell (or,
 * failing that, its first cell). Per video, the row valid as written comes back, else the first row that can be
 * fixed, at the place of any of the video's rows. Title-only finds, and rows that name no video, are read per the
 * title lookup's key: one find per key, the one valid as written, else the first that can be fixed. Refused when the
 * rows can't be read (not JSON, no candidate_rows list), there are more than a basis holds, or the packet, returned
 * as it must be, would pass the packet's byte limit.
 */
function repairBasis(
  output: string,
  executedSearchQueries: readonly string[],
  researchTarget: string
): RepairBasis | { refused: NoCorrectionReason } {
  // The correction is sent only this much of the first answer; it can't keep rows it never sees.
  if (output.length > MAX_GEMINI_YOUTUBE_CANDIDATE_RESPONSE_BYTES * 2) return { refused: "too_large" };
  let value: unknown;
  try {
    value = JSON.parse(output.trim());
  } catch {
    return { refused: "unreadable" };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { refused: "unreadable" };
  // JSON.parse keeps the last of two equal keys, which would hide the first list's finds (Codex's sixth review).
  if (hasRepeatedTopLevelKey(output.trim())) return { refused: "unreadable" };
  const record = value as Record<string, unknown>;
  const rows = record.candidate_rows;
  if (!Array.isArray(rows)) return { refused: "unreadable" };
  // A title_only_rows or search_gaps value of another shape gives nothing to keep.
  const titleOnly: unknown[] = Array.isArray(record.title_only_rows) ? record.title_only_rows : [];
  const gaps: unknown[] = Array.isArray(record.search_gaps) ? record.search_gaps : [];
  if (
    rows.length > MAX_REPAIR_BASIS_CANDIDATE_ROWS || titleOnly.length > MAX_REPAIR_BASIS_TITLE_ONLY_ROWS ||
    gaps.length > MAX_REPAIR_BASIS_SEARCH_GAPS
  ) {
    return { refused: "too_many_rows" };
  }

  const rowsInOrder: Array<{ videoId: string; source: CandidateSource | undefined }> = [];
  const moved: TitleOnlySource[] = [];
  for (const row of rows as unknown[]) {
    const cells = compactCandidateCells(row);
    const videoId = cells === undefined ? undefined : rowVideoId(cells);
    if (cells !== undefined && videoId === undefined) {
      const source = titleOnlySource([cells[2], cells[3], cells[11]]);
      if (source !== undefined) moved.push(source);
    } else if (cells !== undefined && videoId !== undefined) {
      rowsInOrder.push({ videoId, source: candidateSource(cells, videoId) });
    }
  }
  // Per video: the row valid as written, else the first that can be fixed.
  const chosenRow = new Map<string, CandidateSource>();
  for (const { videoId, source } of rowsInOrder) {
    if (source === undefined) continue;
    const held = chosenRow.get(videoId);
    if (held === undefined || (!held.asWritten && source.asWritten)) chosenRow.set(videoId, source);
  }
  const candidates = rowsInOrder.flatMap(({ videoId }) => {
    const source = chosenRow.get(videoId);
    if (source === undefined) return [];
    return [
      "k" + repairDigest("video_id", videoId) +
        String((source.chosen.includes(4) ? 1 : 0) + (source.chosen.includes(5) ? 2 : 0)) +
        repairDigest("candidate_row", source.expected)
    ];
  });

  // Per lookup key, one find: valid as written, else the first that can be fixed. The title-only rows come first,
  // then the rows that name no video, which move there.
  const finds = [...titleOnly.map((row) => titleOnlySource(row)), ...moved];
  const chosenFind = new Map<string, TitleOnlySource>();
  for (const source of finds) {
    if (source === undefined) continue;
    const held = chosenFind.get(source.key);
    if (held === undefined || (!held.asWritten && source.asWritten)) chosenFind.set(source.key, source);
  }
  const keptFinds = finds.filter((source): source is TitleOnlySource =>
    source !== undefined && chosenFind.get(source.key) === source);

  // A gap a packet accepts: not blank, at most 500 characters.
  const keptGaps = gaps.flatMap((gap) => {
    const text = keptText((candidate) => candidate.length > 0 && candidate.length <= 500, gap);
    return text === undefined ? [] : [text];
  });
  const rowsKept = Math.min(chosenRow.size, MAX_COMPACT_CANDIDATE_ROWS);
  const findsKept = Math.min(keptFinds.length, GEMINI_YOUTUBE_SCOUT_MAX_TITLE_ONLY_CANDIDATES);
  if (rowsKept + findsKept < 3) return { refused: "too_few_finds" };
  if (smallestFaithfulPacketBytes(
    [...chosenRow.values()],
    keptFinds,
    keptGaps,
    researchTarget,
    executedSearchQueries
  ) > MAX_GEMINI_YOUTUBE_CANDIDATE_RESPONSE_BYTES) {
    return { refused: "too_large" };
  }
  return repairBasisSchema.parse({
    candidates,
    title_only: keptFinds.map(({ expected }) => "k" + repairDigest("title_only_row", expected)),
    search_gaps: keptGaps.map((gap) => repairDigest("text", gap))
  });
}

/**
 * The size, in bytes, of the smallest packet a faithful correction could return: the request's research target (the
 * prompt asks for it), the smallest rows and finds a list over its limit may keep, each chosen value at its shortest.
 * Over the parser's byte limit, no correction can pass without losing finds it must keep, so none is asked for
 * (Codex's fifth and sixth reviews of #617). Under it, a correction may still turn out too large, and fails as before.
 */
function smallestFaithfulPacketBytes(
  rows: readonly CandidateSource[],
  finds: readonly TitleOnlySource[],
  gaps: readonly string[],
  researchTarget: string,
  executedSearchQueries: readonly string[]
): number {
  const shortest = (values: readonly string[]) =>
    values.reduce((low, value) => value.length < low.length ? value : low, values[0] ?? "");
  const purposes = geminiYoutubeDiscoveryPurposeSchema.options;
  const purpose = shortest(purposes);
  const kind = shortest(geminiYoutubeInterventionFamilySchema.options);
  const rowObject = ({ expected }: CandidateSource) => Object.fromEntries(COMPACT_CANDIDATE_FIELDS.map((field, cell) =>
    [field, expected[cell] ?? (cell === 4 ? "exact" : kind)]));
  const findObject = ({ expected: [title, channel, why] }: TitleOnlySource) => ({ title, channel, why_surfaced: why });
  const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
  const smallest = <T>(items: readonly T[], keep: number, size: (item: T) => number): T[] =>
    [...items].sort((left, right) => size(left) - size(right)).slice(0, keep);
  const keptRows = smallest(rows, MAX_COMPACT_CANDIDATE_ROWS, (row) => bytes(rowObject(row)));
  const keptFinds = smallest(finds, GEMINI_YOUTUBE_SCOUT_MAX_TITLE_ONLY_CANDIDATES, (find) => bytes(findObject(find)));
  const keptGaps = smallest(gaps, MAX_COMPACT_SEARCH_GAPS, bytes);
  const packet = {
    packet_name: "gemini_youtube_candidate_handoff",
    packet_version: "2.0",
    research_target: researchTarget,
    diagnosis_status: "diagnosis_not_specified",
    // Every purpose must appear once; the other searches take the shortest.
    discovery_queries: executedSearchQueries.map((query, index) => ({ purpose: purposes[index] ?? purpose, query })),
    candidates: keptRows.map(rowObject),
    suggested_seed_video_ids: keptRows.slice(0, 1).map(({ expected }) => expected[0]),
    ...(keptFinds.length === 0 ? {} : { title_only_candidates: keptFinds.map(findObject) }),
    search_gaps: keptGaps,
    disclosures: [
      "comments_not_retrieved",
      "provider_metadata_not_validated_by_gemini",
      "creator_claims_not_validated",
      "not_medical_advice"
    ]
  };
  return bytes(packet);
}

/** Whether a JSON object's text names one of its own top-level keys twice. The text must be valid JSON. */
function hasRepeatedTopLevelKey(text: string): boolean {
  const keys = new Set<string>();
  let depth = 0;
  let expectingKey = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (char === "\"") {
      let end = index + 1;
      while (text[end] !== "\"") end += text[end] === "\\" ? 2 : 1;
      if (depth === 1 && expectingKey) {
        const key = JSON.parse(text.slice(index, end + 1)) as string;
        if (keys.has(key)) return true;
        keys.add(key);
        expectingKey = false;
      }
      index = end;
    } else if (char === "{" || char === "[") {
      depth += 1;
      expectingKey = depth === 1;
    } else if (char === "}" || char === "]") {
      depth -= 1;
    } else if (char === "," && depth === 1) {
      expectingKey = true;
    }
  }
  return false;
}

interface CandidateSource {
  /** The row passes every rule as written. */
  asWritten: boolean;
  /** Target distance (4) and kind (5) when the correction chooses them. */
  chosen: number[];
  /** Each cell as a correction must return it, outer spaces trimmed; null where it chooses. */
  expected: (string | null)[];
}

interface TitleOnlySource {
  asWritten: boolean;
  key: string;
  expected: [string, string, string];
}

/**
 * The row a correction may return for `videoId`, from a row of the compact shape, or undefined when it can't return
 * one: its exact cells are put back, an invalid target distance or kind is chosen, outer spaces are trimmed, and an
 * empty program, population, outcome or why_surfaced becomes "not described".
 */
function candidateSource(row: readonly string[], videoId: string): CandidateSource | undefined {
  let asWritten = row[0] === videoId && row[1] === `${CANONICAL_WATCH_PREFIX}${videoId}` &&
    row[10] === GEMINI_YOUTUBE_SUMMARY_BASIS;
  const chosen: number[] = [];
  const expected: (string | null)[] = [];
  for (const [cell, field] of COMPACT_CANDIDATE_FIELDS.entries()) {
    const value = row[cell]!;
    // The kind retired from Spark's offer (owner answer 459 1a) still reads as valid in older packets and records, but
    // Spark's new output may not hold it (attemptProviderPacket): here it is a wrong kind, which the correction chooses.
    const valid = (candidate: string) => geminiYoutubeCandidateFieldValid(field, candidate) &&
      (cell !== 5 || (GEMINI_YOUTUBE_OFFERED_TREATMENT_KINDS as readonly string[]).includes(candidate));
    if (cell === 0) expected.push(videoId);
    else if (cell === 1) expected.push(`${CANONICAL_WATCH_PREFIX}${videoId}`);
    else if (cell === 10) expected.push(GEMINI_YOUTUBE_SUMMARY_BASIS);
    else {
      const text = keptText(valid, value);
      if (text !== undefined) {
        expected.push(text);
        if (!valid(value)) asWritten = false;
      } else if (CHOSEN_CELLS.includes(cell)) {
        chosen.push(cell);
        expected.push(null);
        asWritten = false;
      } else if (PLACEHOLDER_CELLS.includes(cell) && isBlank(value)) {
        expected.push(NOT_DESCRIBED);
        asWritten = false;
      } else {
        return undefined;
      }
    }
  }
  return { asWritten, chosen, expected };
}

/**
 * A title-only find a correction may return, from a row of three cells, or undefined: title and channel are kept, and
 * an empty why_surfaced becomes "not described".
 */
function titleOnlySource(row: unknown): TitleOnlySource | undefined {
  if (!Array.isArray(row) || row.length !== 3 || !row.every((cell) => typeof cell === "string")) return undefined;
  const cells = row as [string, string, string];
  const shape = geminiTitleOnlyCandidateSchema.shape;
  const checks = [shape.title, shape.channel, shape.why_surfaced]
    .map((schema) => (candidate: string) => schema.safeParse(candidate).success);
  const title = keptText(checks[0]!, cells[0]);
  const channel = keptText(checks[1]!, cells[1]);
  const whySurfaced = keptText(checks[2]!, cells[2]) ?? (isBlank(cells[2]) ? NOT_DESCRIBED : undefined);
  if (title === undefined || channel === undefined || whySurfaced === undefined) return undefined;
  return {
    asWritten: checks.every((valid, cell) => valid(cells[cell]!)),
    key: youtubeTitleLookupKey(title, channel),
    expected: [title, channel, whySurfaced]
  };
}

/** The text with its outer spaces trimmed, when that is valid; else undefined. */
function keptText(valid: (value: string) => boolean, value: unknown): string | undefined {
  const text = trimmed(value);
  return text !== undefined && valid(text) ? text : undefined;
}

function trimmed(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim() : undefined;
}

function isBlank(value: unknown): boolean {
  return typeof value === "string" && value.trim().length === 0;
}

/**
 * Whether a valid corrected packet keeps the basis: its candidate rows, title-only finds and search gaps are
 * first-answer ones in first-answer order, each as it must read (outer spaces aside), none twice, and every one that
 * must come back is there, except only as many as a list over the contract's limit must lose; and its research target
 * and diagnosis status are the request's.
 */
function repairKeepsBasis(
  packet: GeminiYoutubeCandidatePacket,
  basis: RepairBasis,
  input: z.output<typeof scoutInputSchema>
): boolean {
  if (packet.packet_version !== "2.0") return false;
  // The prompt asks for the request's target and status, and the size check counts that target: one target throughout
  // (Codex's eighth review of #617).
  if (packet.diagnosis_status !== input.diagnosisStatus) return false;
  if (packet.research_target.trim() !== input.researchTarget.trim()) return false;

  const candidates = basis.candidates.map((record) => {
    const choice = Number(record[17]);
    const chosen = [...(choice & 1 ? [4] : []), ...(choice & 2 ? [5] : [])];
    // A video may have several places, so the order check treats each as optional; a valid packet repeats no video
    // ID, so whether each video came back is counted by ID.
    return { required: false, mustReturn: record[0] === "k", id: record.slice(1, 17), chosen, rest: record.slice(18) };
  });
  const returnedIds = new Set(packet.candidates.map(({ video_id }) => repairDigest("video_id", video_id)));
  const owedIds = new Set(candidates.filter(({ mustReturn }) => mustReturn).map(({ id }) => id));
  const owedMissing = [...owedIds].filter((id) => !returnedIds.has(id)).length;
  if (owedMissing > Math.max(0, owedIds.size - MAX_COMPACT_CANDIDATE_ROWS)) return false;
  const candidatesKept = alignsInOrder(packet.candidates, candidates, (candidate, source) => {
    const cells = COMPACT_CANDIDATE_FIELDS.map((field, cell) => {
      const value = candidate[field];
      return source.chosen.includes(cell) ? null : TRIMMED_CELLS.includes(cell) ? value.trim() : value;
    });
    return repairDigest("video_id", candidate.video_id) === source.id &&
      repairDigest("candidate_row", cells) === source.rest;
  }, MAX_COMPACT_CANDIDATE_ROWS);

  const titleOnly = basis.title_only.map((record) => ({ required: record[0] === "k", rest: record.slice(1) }));
  const findsKept = alignsInOrder(packet.title_only_candidates ?? [], titleOnly, (find, source) =>
    repairDigest("title_only_row", [find.title.trim(), find.channel.trim(), find.why_surfaced.trim()]) === source.rest,
  GEMINI_YOUTUBE_SCOUT_MAX_TITLE_ONLY_CANDIDATES);

  const gaps = basis.search_gaps.map((rest) => ({ required: true, rest }));
  const gapsKept = alignsInOrder(packet.search_gaps, gaps, (gap, source) =>
    repairDigest("text", gap.trim()) === source.rest, MAX_COMPACT_SEARCH_GAPS);
  return candidatesKept && findsKept && gapsKept;
}

/** The row's 12 cells when it has the compact shape, whatever their contents; undefined for any other shape. */
function compactCandidateCells(row: unknown): string[] | undefined {
  return Array.isArray(row) && row.length === COMPACT_CANDIDATE_FIELDS.length &&
      row.every((cell) => typeof cell === "string")
    ? row as string[]
    : undefined;
}

function youtubeIdCell(value: unknown): boolean {
  return typeof value === "string" && parseYoutubeVideoId(value) === value;
}

/** The video of a YouTube link (not a bare ID), outer spaces trimmed. */
function linkedVideo(value: unknown): string | undefined {
  const text = trimmed(value);
  const videoId = text === undefined ? undefined : parseYoutubeVideoId(text);
  return videoId !== undefined && videoId !== text ? videoId : undefined;
}

/**
 * The video a row names, outer spaces trimmed: its video_id cell when that is a valid ID, else the video of a YouTube
 * link in its URL cell, else of a link in its first cell. One video per row, so a row can't come back as two.
 */
function rowVideoId(row: readonly unknown[]): string | undefined {
  const first = trimmed(row[0]);
  if (youtubeIdCell(first)) return first;
  return linkedVideo(row[1]) ?? linkedVideo(row[0]);
}

/**
 * Whether the items are some of the sources, in the sources' order, none twice, with every required source among
 * them except as many as a list over `limit` must lose.
 */
function alignsInOrder<Item, Source extends { required: boolean }>(
  items: readonly Item[],
  sources: readonly Source[],
  fits: (item: Item, source: Source) => boolean,
  limit: number
): boolean {
  const allowedSkips = Math.max(0, sources.filter(({ required }) => required).length - limit);
  const memo = new Map<string, boolean>();
  const aligns = (item: number, source: number, skipped: number): boolean => {
    if (source === sources.length) return item === items.length;
    const key = `${item}:${source}:${skipped}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const next = sources[source]!;
    const result = (item < items.length && fits(items[item]!, next) && aligns(item + 1, source + 1, skipped)) ||
      (!next.required && aligns(item, source + 1, skipped)) ||
      (next.required && skipped < allowedSkips && aligns(item, source + 1, skipped + 1));
    memo.set(key, result);
    return result;
  };
  return aligns(0, 0, 0);
}

/** A domain-separated SHA-256 digest, cut to 96 bits (16 base64url characters), of one value or row. */
function repairDigest(
  kind: "candidate_row" | "video_id" | "title_only_row" | "text",
  value: string | readonly (string | null)[]
): string {
  return createHash("sha256")
    .update(`askrigor:gemini-scout-correction:v1:${kind}\n`)
    .update(JSON.stringify(value))
    .digest()
    .subarray(0, 12)
    .toString("base64url");
}

function findModelOutput(steps: z.output<typeof interactionStepSchema>[]): string | undefined {
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    const step = steps[index]!;
    if (step.type !== "model_output") continue;
    const direct = typeof step.text === "string" ? step.text : undefined;
    if (direct !== undefined && direct.trim().length > 0) return direct;
    if (!Array.isArray(step.content)) continue;
    const text = step.content
      .map((item) => {
        if (typeof item !== "object" || item === null) return "";
        const record = item as Record<string, unknown>;
        return record.type === "text" && typeof record.text === "string"
          ? record.text
          : "";
      })
      .join("");
    if (text.trim().length > 0) return text;
  }
  return undefined;
}

function findExecutedSearchQueries(
  steps: z.output<typeof interactionStepSchema>[]
): string[] {
  const queries: string[] = [];
  for (const step of steps) {
    if (step.type !== "google_search_call") continue;
    const argumentsValue = step.arguments;
    if (typeof argumentsValue !== "object" || argumentsValue === null) continue;
    const values = (argumentsValue as Record<string, unknown>).queries;
    if (!Array.isArray(values)) continue;
    for (const value of values) {
      if (typeof value !== "string" || value.trim().length === 0) continue;
      queries.push(value.trim());
    }
  }
  // The packet reproduces this ledger exactly. Grounded Gemini sometimes runs
  // more searches than asked; the ledger keeps the first ones and cost
  // accounting counts them all (countExecutedSearchQueries).
  return uniqueSearchQueries(queries).slice(0, GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES);
}

function countExecutedSearchQueries(steps: z.output<typeof interactionStepSchema>[]): number {
  const queries: string[] = [];
  for (const step of steps) {
    if (step.type !== "google_search_call") continue;
    const values = (step.arguments as Record<string, unknown> | undefined)?.queries;
    if (!Array.isArray(values)) continue;
    for (const value of values) if (typeof value === "string" && value.trim().length > 0) queries.push(value.trim());
  }
  return uniqueSearchQueries(queries).length;
}

function uniqueSearchQueries(queries: readonly string[]): string[] {
  return [...new Map(queries.map((query) => [comparableSearchQuery(query), query])).values()];
}

function searchQueriesReconcile(
  packet: GeminiYoutubeCandidatePacket,
  executedSearchQueries: readonly string[]
): boolean {
  if (executedSearchQueries.length < 8 || executedSearchQueries.length > GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES) return false;
  const executed = new Set(executedSearchQueries.map(comparableSearchQuery));
  const declared = new Set(packet.discovery_queries.map(({ query }) =>
    comparableSearchQuery(query)
  ));
  if (executed.size !== declared.size) return false;
  return [...declared].every((query) => executed.has(query));
}

function comparableSearchQuery(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("en-US");
}

function providerUsage(
  usages: Array<z.output<typeof interactionResponseSchema>["usage"]>,
  executedSearchQueryCount: number
): GeminiYoutubeScoutData["usage"] {
  const totalInputTokens = sumOptionalUsageField(usages, "total_input_tokens");
  const totalOutputTokens = sumOptionalUsageField(usages, "total_output_tokens");
  const totalThoughtTokens = sumOptionalUsageField(usages, "total_thought_tokens");
  const reportedSearchCount = usages.flatMap((usage) =>
    usage?.grounding_tool_count ?? []
  ).filter(({ type }) => type === "google_search")
    .reduce((sum, { count }) => sum + count, 0);
  return {
    ...(totalInputTokens === undefined
      ? {}
      : { total_input_tokens: totalInputTokens }),
    ...(totalOutputTokens === undefined
      ? {}
      : { total_output_tokens: totalOutputTokens }),
    ...(totalThoughtTokens === undefined
      ? {}
      : { total_thought_tokens: totalThoughtTokens }),
    google_search_queries: Math.max(reportedSearchCount, executedSearchQueryCount)
  };
}

function sumOptionalUsageField(
  usages: Array<z.output<typeof interactionResponseSchema>["usage"]>,
  field: "total_input_tokens" | "total_output_tokens" | "total_thought_tokens"
): number | undefined {
  const values = usages.map((usage) => usage?.[field]);
  return values.every((value): value is number => value !== undefined)
    ? values.reduce((sum, value) => sum + value, 0)
    : undefined;
}

function scoutLimitations(): string[] {
  return [
    "Gemini candidate summaries are provisional discovery annotations, not transcript-verified creator content.",
    "The scout did not retrieve YouTube comments or establish treatment efficacy, safety, causality, or scientific validity.",
    "AskRigor must validate video identity and independently retrieve any required transcripts, comments, and formal evidence before synthesis."
  ];
}

interface ScoutErrorDetails {
  accessStatus: AccessStatus;
  code: string;
  message: string;
  httpStatus?: number;
  retryable: boolean;
}

function scoutFailureEnvelope(
  input: z.output<typeof scoutInputSchema>,
  error: unknown
): ProvenanceEnvelope<Record<string, never>> {
  const status = error instanceof UpstreamHttpError ? error.status : undefined;
  // Google answers 402 when the key's account runs on prepaid credits and they are used up (seen
  // 2026-10-06; until then it surfaced only as a generic request failure).
  if (status === 402) {
    return scoutErrorEnvelope(input, {
      accessStatus: "inaccessible",
      code: "gemini_youtube_scout_credits_depleted",
      message: "Gemini refused the scout: the prepaid credits of the configured key are used up",
      httpStatus: status,
      retryable: false
    });
  }
  if (status === 429) {
    return scoutErrorEnvelope(input, {
      accessStatus: "rate_limited",
      code: "gemini_youtube_scout_rate_limited",
      message: "Gemini scout rate limit was reached",
      httpStatus: status,
      retryable: true
    });
  }
  if (status === 401 || status === 403) {
    return scoutErrorEnvelope(input, {
      accessStatus: "inaccessible",
      code: "gemini_youtube_scout_inaccessible",
      message: "Gemini scout was not accessible with the configured credentials",
      httpStatus: status,
      retryable: false
    });
  }
  return scoutErrorEnvelope(input, {
    accessStatus: "error",
    code: status !== undefined && status >= 500
      ? "gemini_youtube_scout_upstream_unavailable"
      : "gemini_youtube_scout_request_failed",
    message: status !== undefined && status >= 500
      ? "Gemini scout service was unavailable"
      : "Gemini scout request failed",
    ...(status === undefined ? {} : { httpStatus: status }),
    retryable: status === undefined || status >= 500
  });
}

/**
 * Google's refusal of the request that would create a background scout's interaction: a 4xx other than 401, 402,
 * 403 and 429, which keep their own boundaries. Anything else (a timeout, a 5xx, an unreadable answer) may have
 * reached a job, so it is no refusal.
 */
function startRefusal(error: unknown, apiKey: string): GeminiYoutubeScoutNeverStarted | undefined {
  if (!(error instanceof UpstreamHttpError)) return undefined;
  const { status } = error;
  if (status < 400 || status > 499 || [401, 402, 403, 429].includes(status)) return undefined;
  // The key is removed before the message is cut, so no part of it can remain.
  const reason = [...(error.providerMessage ?? "")
    .replaceAll(apiKey, "[redacted]")
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim()]
    .slice(0, GEMINI_YOUTUBE_SCOUT_MAX_REASON_CHARACTERS)
    .join("")
    .trimEnd();
  return { http_status: status, ...(reason.length === 0 ? {} : { google_reason: reason }) };
}

function scoutQuery(input: z.output<typeof scoutInputSchema>): Record<string, string> {
  return {
    research_target: input.researchTarget,
    diagnosis_status: input.diagnosisStatus,
    ...(input.language === undefined ? {} : { language: input.language })
  };
}

function scoutErrorEnvelope(
  input: z.output<typeof scoutInputSchema>,
  details: ScoutErrorDetails
): ProvenanceEnvelope<Record<string, never>> {
  return errorEnvelope({
    provider: "gemini_api",
    recordType: "gemini_youtube_candidate_frontier",
    query: scoutQuery(input),
    pagination: { exhausted: false },
    returned: 0,
    accessStatus: details.accessStatus,
    limitations: scoutLimitations(),
    code: details.code,
    message: details.message,
    ...(details.httpStatus === undefined ? {} : { httpStatus: details.httpStatus }),
    retryable: details.retryable,
    data: {}
  }) as ProvenanceEnvelope<Record<string, never>>;
}

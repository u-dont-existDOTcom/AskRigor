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
  GEMINI_YOUTUBE_SUMMARY_BASIS,
  geminiTitleOnlyCandidateSchema,
  geminiYoutubeCandidateFieldIssues,
  MAX_GEMINI_YOUTUBE_CANDIDATE_RESPONSE_BYTES,
  parseGeminiYoutubeCandidateHandoff,
  type GeminiYoutubeCandidateHandoffIssue,
  type GeminiYoutubeCandidatePacket
} from "./gemini-youtube-candidate-handoff.js";
import { fetchJson, fetchText, UpstreamHttpError } from "./http.js";
import { youtubeVideoIdSchema } from "./youtube.js";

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

const backgroundUsageSchema = z.object({
  total_input_tokens: z.number().int().nonnegative().optional(),
  total_output_tokens: z.number().int().nonnegative().optional(),
  total_thought_tokens: z.number().int().nonnegative().optional(),
  grounding_tool_count: z.array(z.object({
    type: z.string(),
    count: z.number().int().nonnegative()
  }).passthrough()).optional()
}).passthrough();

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
/** More rows than this in a first answer cannot be checked, so the scout fails instead of correcting it. */
const MAX_REPAIR_BASIS_CANDIDATE_ROWS = 24;
const MAX_REPAIR_BASIS_TITLE_ONLY_ROWS = 12;
const repairDigestSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/u);

/**
 * What a correction must keep (owner promise P196, 2 Dec 2026): digests of the first answer's rows, never the rows,
 * so the background checkpoint holds no Gemini output. The correction may change only what validation named.
 */
const repairBasisSchema = z.object({
  // Rows validation did not name: each comes back cell for cell, unless may_drop_rows.
  kept_rows: z.array(repairDigestSchema).max(MAX_REPAIR_BASIS_CANDIDATE_ROWS),
  // Rows validation named: the video IDs the row gave, and, when it named only some cells, those cells and a digest
  // of the rest. A row named whole (its shape, or a duplicate) has no rest and may change whole.
  named_rows: z.array(z.object({
    video_ids: z.array(repairDigestSchema).max(2),
    open_cells: z.array(z.number().int().min(0).max(COMPACT_CANDIDATE_FIELDS.length - 1))
      .min(1).max(COMPACT_CANDIDATE_FIELDS.length).optional(),
    rest: repairDigestSchema.optional()
  }).strict().refine(
    (row) => (row.open_cells === undefined) === (row.rest === undefined),
    "A partly named row has both its open cells and the digest of the rest"
  )).max(MAX_REPAIR_BASIS_CANDIDATE_ROWS),
  // Too many rows: the correction may leave rows out, but still changes none it keeps.
  may_drop_rows: z.boolean(),
  // Title-only finds the correction may return: an exact first-answer row (a title-only row, or a named candidate
  // row moved there), or any row with the title of a malformed title-only row.
  title_only_rows: z.array(repairDigestSchema)
    .max(MAX_REPAIR_BASIS_CANDIDATE_ROWS + MAX_REPAIR_BASIS_TITLE_ONLY_ROWS),
  title_only_titles: z.array(repairDigestSchema).max(MAX_REPAIR_BASIS_TITLE_ONLY_ROWS)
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
  initial_usage: backgroundUsageSchema.optional(),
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
      const basis = repairBasis(initialOutput, attempt);
      // A first answer too broken to read can't be corrected safely: nothing would show what the correction kept.
      if (basis === undefined) return packetFailureEnvelope(parsedInput.data, attempt.code, false);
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
      attempt = attemptRepairedProviderPacket(repairOutput, executedSearchQueries, basis);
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
    ...(prior?.initial_usage === undefined
      ? {}
      : { initial_usage: prior.initial_usage }),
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
    ? attemptRepairedProviderPacket(output, executedSearchQueries, current.repair_basis)
    : attemptProviderPacket(output, executedSearchQueries);
  // A first answer too broken to read gets no correction: nothing would show what the correction kept.
  const basis = !attempt.success && phase === "INITIAL"
    ? repairBasis(output, attempt)
    : undefined;
  if (!attempt.success && basis !== undefined) {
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
      phase: "REPAIR",
      provider_interaction_count: 2,
      poll_attempts: 0,
      executed_search_queries: executedSearchQueries,
      executed_search_count: countExecutedSearchQueries(response.steps),
      ...(response.usage === undefined ? {} : { initial_usage: response.usage }),
      repair_basis: basis
    }, false);
  }
  if (!attempt.success) {
    if (!await deleteGeminiBackgroundInteraction(config, interactionId)) {
      return { kind: "progress", checkpoint: current };
    }
    return { kind: "boundary", frontier: packetFailureEnvelope(input, attempt.code, phase === "REPAIR") };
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
    "Preserve the public candidate values already present. Change only structure, exact constants, row placement, and fields identified by the validation issues.",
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
  let packet: GeminiYoutubeCandidatePacket;
  try {
    packet = decodeCompactProviderPacket(output);
  } catch (error) {
    if (!(error instanceof GeminiYoutubeCandidateHandoffError)) throw error;
    return {
      success: false,
      code: "invalid_packet",
      issues: error.issues
    };
  }
  if (!searchQueriesReconcile(packet, executedSearchQueries)) {
    return {
      success: false,
      code: "query_receipt_mismatch",
      issues: [{
        path: "discovery_query_rows",
        message: "must reproduce exactly the executed Google Search query set"
      }]
    };
  }
  if (
    packet.packet_version !== "2.0" ||
    packet.candidates.some(({ summary_basis }) =>
      summary_basis !== GEMINI_YOUTUBE_SUMMARY_BASIS
    )
  ) {
    return {
      success: false,
      code: "invalid_packet",
      issues: [{
        path: "candidate_rows.summary_basis",
        message: `must be ${GEMINI_YOUTUBE_SUMMARY_BASIS}`
      }]
    };
  }
  return { success: true, packet };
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

function packetFailureEnvelope(
  input: z.output<typeof scoutInputSchema>,
  code: PacketAttemptFailure["code"],
  corrected = true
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
        message: corrected
          ? "Gemini scout output did not satisfy the candidate contract after one bounded correction"
          : "Gemini scout output could not be read well enough to correct it safely",
        retryable: false
      });
}

/**
 * The one way a correction is accepted, on both paths: it passes the packet contract, and it changes only what the
 * first answer's validation named (owner promise P196). Without a basis (a correction checkpoint saved before bases
 * existed) nothing shows what it kept, so it is refused.
 */
function attemptRepairedProviderPacket(
  output: string,
  executedSearchQueries: readonly string[],
  basis: RepairBasis | undefined
): PacketAttempt {
  const attempt = attemptProviderPacket(output, executedSearchQueries);
  if (!attempt.success) return attempt;
  if (basis === undefined || !repairKeepsBasis(attempt.packet, basis)) {
    return {
      success: false,
      code: "invalid_packet",
      issues: [{
        path: "candidate_rows",
        message: "the correction changed, added or left out a row that no validation issue named"
      }]
    };
  }
  return attempt;
}

/**
 * Reads the first answer's rows and what its validation issues let a correction change. A row is named when an issue
 * names it (candidate_rows.N, or candidates.N with or without a field), when its own schema refuses a field, or when it
 * repeats an earlier row's video ID; a row whose shape is wrong may change whole. Undefined when the rows can't be
 * read: not JSON, no candidate_rows list, or more rows than a basis holds.
 */
function repairBasis(output: string, failure: PacketAttemptFailure): RepairBasis | undefined {
  let value: unknown;
  try {
    value = JSON.parse(output.trim());
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const rows = record.candidate_rows;
  // A title_only_rows value of another shape gives no title-only find a correction could keep.
  const titleOnly: unknown[] = Array.isArray(record.title_only_rows) ? record.title_only_rows : [];
  if (
    !Array.isArray(rows) || rows.length > MAX_REPAIR_BASIS_CANDIDATE_ROWS ||
    titleOnly.length > MAX_REPAIR_BASIS_TITLE_ONLY_ROWS
  ) {
    return undefined;
  }

  const wholeRows = new Set<number>();
  const openCells = new Map<number, Set<number>>();
  let mayDropRows = false;
  for (const { path } of failure.issues) {
    const parts = path.split(".");
    if (parts[0] !== "candidate_rows" && parts[0] !== "candidates") continue;
    if (parts.length === 1) {
      mayDropRows ||= parts[0] === "candidate_rows";
      continue;
    }
    if (!/^\d+$/u.test(parts[1]!)) continue;
    const index = Number(parts[1]);
    const cell = parts[0] === "candidates" && parts.length > 2
      ? COMPACT_CANDIDATE_FIELDS.indexOf(parts[2] as typeof COMPACT_CANDIDATE_FIELDS[number])
      : -1;
    if (cell === -1) wholeRows.add(index);
    else openCells.set(index, (openCells.get(index) ?? new Set()).add(cell));
  }

  const keptRows: string[] = [];
  const namedRows: RepairBasis["named_rows"] = [];
  const titleOnlyRows: string[] = [];
  const titleOnlyTitles: string[] = [];
  const seenVideoIds = new Set<string>();
  rows.forEach((row, index) => {
    const cells = compactCandidateCells(row);
    const videoIds = Array.isArray(row) ? rowVideoIdDigests(row) : [];
    if (cells === undefined || wholeRows.has(index) || seenVideoIds.has(cells[0])) {
      if (cells !== undefined) seenVideoIds.add(cells[0]);
      namedRows.push({ video_ids: videoIds });
      return;
    }
    seenVideoIds.add(cells[0]);
    const open = new Set(openCells.get(index));
    const candidate = Object.fromEntries(COMPACT_CANDIDATE_FIELDS.map((field, cell) => [field, cells[cell]]));
    for (const field of geminiYoutubeCandidateFieldIssues(candidate)) {
      const cell = COMPACT_CANDIDATE_FIELDS.indexOf(field as typeof COMPACT_CANDIDATE_FIELDS[number]);
      if (cell === -1) {
        namedRows.push({ video_ids: videoIds });
        return;
      }
      open.add(cell);
    }
    if (cells[10] !== GEMINI_YOUTUBE_SUMMARY_BASIS) open.add(10);
    if (open.size === 0) {
      keptRows.push(repairDigest("candidate_row", cells));
      return;
    }
    const openList = [...open].sort((left, right) => left - right);
    namedRows.push({
      video_ids: videoIds,
      open_cells: openList,
      rest: repairDigest("candidate_rest", maskedCells(cells, openList))
    });
    // A named row may move to title_only_rows, exactly as it was.
    titleOnlyRows.push(repairDigest("title_only_row", [cells[2], cells[3], cells[11]]));
  });
  for (const row of titleOnly) {
    if (geminiTitleOnlyCandidateSchema.safeParse(titleOnlyObject(row)).success) {
      titleOnlyRows.push(repairDigest("title_only_row", row as string[]));
    } else if (Array.isArray(row) && typeof row[0] === "string") {
      titleOnlyTitles.push(repairDigest("title_only_title", row[0]));
    }
  }
  return repairBasisSchema.parse({
    kept_rows: keptRows,
    named_rows: namedRows,
    may_drop_rows: mayDropRows,
    title_only_rows: titleOnlyRows,
    title_only_titles: titleOnlyTitles
  });
}

/** Whether a valid corrected packet keeps every row the basis holds, and adds no video the first answer lacked. */
function repairKeepsBasis(packet: GeminiYoutubeCandidatePacket, basis: RepairBasis): boolean {
  if (packet.packet_version !== "2.0") return false;
  const unmatchedKept = new Map<string, number>();
  for (const digest of basis.kept_rows) unmatchedKept.set(digest, (unmatchedKept.get(digest) ?? 0) + 1);
  for (const candidate of packet.candidates) {
    const cells = COMPACT_CANDIDATE_FIELDS.map((field) => candidate[field]);
    const digest = repairDigest("candidate_row", cells);
    const left = unmatchedKept.get(digest) ?? 0;
    if (left > 0) {
      unmatchedKept.set(digest, left - 1);
      continue;
    }
    const videoId = repairDigest("video_id", candidate.video_id);
    const fits = basis.named_rows.some((row) =>
      row.video_ids.includes(videoId) &&
      (row.open_cells === undefined ||
        repairDigest("candidate_rest", maskedCells(cells, row.open_cells)) === row.rest)
    );
    if (!fits) return false;
  }
  if (!basis.may_drop_rows && [...unmatchedKept.values()].some((left) => left > 0)) return false;
  return (packet.title_only_candidates ?? []).every(({ title, channel, why_surfaced }) =>
    basis.title_only_rows.includes(repairDigest("title_only_row", [title, channel, why_surfaced])) ||
    basis.title_only_titles.includes(repairDigest("title_only_title", title))
  );
}

/** The row's 12 cells when it has the compact shape; undefined for any other shape. */
function compactCandidateCells(row: unknown): string[] | undefined {
  return compactCandidateRowSchema.safeParse(row).success ? row as string[] : undefined;
}

/** Digests of the video IDs a row gives: its video_id cell, and the ID in an exact canonical watch URL. */
function rowVideoIdDigests(row: readonly unknown[]): string[] {
  const ids = new Set<string>();
  const [videoId, url] = row;
  if (typeof videoId === "string" && youtubeVideoIdSchema.safeParse(videoId).success) ids.add(videoId);
  if (typeof url === "string" && url.startsWith(CANONICAL_WATCH_PREFIX)) {
    const fromUrl = url.slice(CANONICAL_WATCH_PREFIX.length);
    if (youtubeVideoIdSchema.safeParse(fromUrl).success) ids.add(fromUrl);
  }
  return [...ids].map((id) => repairDigest("video_id", id));
}

const CANONICAL_WATCH_PREFIX = "https://www.youtube.com/watch?v=";

function maskedCells(cells: readonly string[], open: readonly number[]): (string | null)[] {
  return cells.map((cell, index) => open.includes(index) ? null : cell);
}

function titleOnlyObject(row: unknown): unknown {
  return Array.isArray(row) && row.length === 3
    ? { title: row[0], channel: row[1], why_surfaced: row[2] }
    : undefined;
}

/** A domain-separated SHA-256 digest, cut to 128 bits, of one row, part of a row, or one value. */
function repairDigest(
  kind: "candidate_row" | "candidate_rest" | "video_id" | "title_only_row" | "title_only_title",
  value: string | readonly (string | null)[]
): string {
  return createHash("sha256")
    .update(`askrigor:gemini-scout-correction:v1:${kind}\n`)
    .update(JSON.stringify(value))
    .digest()
    .subarray(0, 16)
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

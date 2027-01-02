import { readFile } from "node:fs/promises";
import { isAbsolute, normalize } from "node:path";

import { ACCESS_STATUSES } from "@askrigor/contracts";
import {
  DEFAULT_GEMINI_MODEL_SETTING,
  GEMINI_YOUTUBE_BACKGROUND_REQUEST_TIMEOUT_MS,
  GEMINI_YOUTUBE_SCOUT_MODEL,
  geminiTokenPrices,
  type GeminiModelSetting,
  GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES,
  advanceGeminiYoutubeScoutBackground,
  deleteGeminiYoutubeScoutInteraction,
  geminiYoutubeCandidateValidationReceiptSchema,
  geminiYoutubeDiscoveryPurposeSchema,
  geminiYoutubeScoutLanguageSchema,
  scoutGeminiYoutubeCandidates,
  validateGeminiYoutubeCandidateHandoff,
  type GeminiYoutubeCandidatePacket,
  type GeminiYoutubeCandidateValidationReceipt,
  type GeminiYoutubeScoutBackgroundAdvance,
  type GeminiYoutubeScoutBackgroundCheckpoint,
  type GeminiYoutubeScoutData,
  type GeminiYoutubeScoutNeverStarted
} from "@askrigor/sources";
import { z } from "zod";

import { RESEARCH_ACTION_RESPONSE_MAX_BYTES } from "../config.js";
import {
  createSharedFileAiBudget,
  MONTHLY_AI_BUDGET_NANO_USD,
  type AiBudget,
  type BudgetHold,
  type ReadableAiBudget
} from "../lessons/ai-budget.js";
import type { ActionRequestContext, ActionResult, ActionRoute } from "./types.js";

export const GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD = 1_000_000_000 as const;
const GEMINI_INPUT_TOKEN_NANO_USD = 750;
const GEMINI_OUTPUT_OR_THOUGHT_TOKEN_NANO_USD = 3_750;
const GEMINI_SEARCH_QUERY_NANO_USD = 14_000_000;
/** More searches than this cost more than one scout's reservation. */
const GEMINI_SCOUT_MAXIMUM_BILLABLE_SEARCH_QUERIES = Math.floor(
  GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD / GEMINI_SEARCH_QUERY_NANO_USD
);

// The target is written in English whatever the person's language, so the
// population screen can read it; `language` is the person's language as a
// BCP 47 tag, which tells the scout which language's videos to find.
export const automatedScoutInputSchema = z.object({
  research_target: z.string().trim().min(1).max(1_000),
  diagnosis_status: z.enum([
    "diagnosis_not_specified",
    "user_supplied_diagnosis"
  ]),
  language: geminiYoutubeScoutLanguageSchema.optional()
}).strict();

const providerUsageSchema = z.object({
  total_input_tokens: z.number().int().nonnegative().optional(),
  total_output_tokens: z.number().int().nonnegative().optional(),
  total_thought_tokens: z.number().int().nonnegative().optional(),
  // The real count, which can exceed the recorded query ledger but never what
  // one reservation pays for.
  google_search_queries: z.number().int().min(8).max(GEMINI_SCOUT_MAXIMUM_BILLABLE_SEARCH_QUERIES)
}).strict();

const scoutProviderReceiptSchema = z.object({
  provider: z.literal("gemini_api"),
  model: z.literal(GEMINI_YOUTUBE_SCOUT_MODEL),
  access_status: z.enum(ACCESS_STATUSES),
  google_search_grounded: z.boolean(),
  provider_storage_disabled: z.literal(true),
  correction_attempted: z.boolean().nullable(),
  provider_interaction_count: z.number().int().min(1).max(2).nullable(),
  executed_search_queries: z.array(z.string().min(1).max(500)).max(GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES),
  usage: providerUsageSchema.nullable(),
  accounted_nano_usd: z.number().int().nonnegative()
    .max(GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD)
}).strict();

const automatedScoutBoundarySchema = z.object({
  code: z.enum([
    "gemini_provider_not_configured",
    "youtube_provider_not_configured",
    "gemini_scout_budget_unavailable",
    "gemini_scout_budget_exhausted",
    "gemini_scout_request_over_budget",
    "research_target_not_population_level",
    "gemini_youtube_scout_credits_depleted",
    "gemini_youtube_scout_rate_limited",
    "gemini_youtube_scout_inaccessible",
    "gemini_youtube_scout_invalid_response",
    "gemini_youtube_scout_ungrounded",
    "gemini_youtube_scout_missing_output",
    "gemini_youtube_scout_invalid_packet",
    "gemini_youtube_scout_query_receipt_mismatch",
    "gemini_youtube_scout_upstream_unavailable",
    "gemini_youtube_scout_request_failed",
    "gemini_youtube_candidate_validation_failed",
    "gemini_youtube_candidate_validation_response_too_large",
    "gemini_youtube_scout_unclassified_failure"
  ]),
  retryable: z.boolean()
}).strict();

export const automatedGeminiScoutReceiptSchema = z.object({
  packet_name: z.literal("askrigor_automated_gemini_youtube_scout"),
  packet_version: z.literal("1.0"),
  status: z.enum(["accepted", "partial", "rejected", "blocked"]),
  research_target: z.string().min(1).max(1_000),
  diagnosis_status: automatedScoutInputSchema.shape.diagnosis_status,
  language: automatedScoutInputSchema.shape.language,
  discovery_queries: z.array(z.object({
    purpose: geminiYoutubeDiscoveryPurposeSchema,
    query: z.string().min(1).max(500)
  }).strict()).max(GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES),
  search_gaps: z.array(z.string().min(1).max(500)).max(8),
  scout_receipt: scoutProviderReceiptSchema,
  validation: geminiYoutubeCandidateValidationReceiptSchema.nullable(),
  boundary: automatedScoutBoundarySchema.nullable(),
  access_boundaries: z.tuple([
    z.literal("Gemini candidate summaries are provisional discovery annotations and were not transcript-verified by AskRigor."),
    z.literal("Gemini interaction storage was disabled; the grounded request received only the screened population-level target, any language tag, and public scout instructions, and one no-search correction, when needed, received only the public candidate output, exact executed searches, and safe validation issues."),
    z.literal("Independent YouTube identity validation does not establish creator content, efficacy, safety, causality, scientific validity, or treatment suitability."),
    z.literal("No YouTube transcript or discussion was retrieved by this operation; required downstream research remains required.")
  ])
}).strict();

const automatedScoutInputErrorSchema = z.object({
  error: z.object({
    code: z.enum(["action_input_invalid", "research_target_not_deidentified"]),
    retryable: z.boolean()
  }).strict()
}).strict();

export type AutomatedGeminiScoutReceipt = z.output<
  typeof automatedGeminiScoutReceiptSchema
>;

export interface CreateAutomatedGeminiScoutActionRouteOptions {
  geminiApiKey?: string;
  // Whether the Gemini key has no billing; defaults to ASKRIGOR_GEMINI_BILLING.
  geminiKeyUnbilled?: boolean;
  youtubeApiKey?: string;
  budget?: AiBudget;
  scout?: typeof scoutGeminiYoutubeCandidates;
  backgroundScout?: typeof advanceGeminiYoutubeScoutBackground;
  deleteBackgroundInteraction?: typeof deleteGeminiYoutubeScoutInteraction;
  backgroundPollDelayMs?: number;
  // Epoch milliseconds by which provider polling must finish (MCP tool calls,
  // which clients abandon after 60 seconds). A further poll starts only while
  // its full request timeout still fits; without a deadline, polling stops
  // after a fixed number of advances.
  deadlineMs?: number;
  validate?: typeof validateGeminiYoutubeCandidateHandoff;
  loadScoutInstructions?: () => Promise<string>;
  // Owner answer 146b: a dev account's trial arm on the MCP connector; unset is today's model and thinking level.
  modelSetting?: GeminiModelSetting;
}

export interface AutomatedGeminiScoutExecution {
  receipt: AutomatedGeminiScoutReceipt;
  controller_completion?: {
    provider_response_id: string;
    packet: GeminiYoutubeCandidatePacket;
    validation: GeminiYoutubeCandidateValidationReceipt;
    provider_storage_mode?: "DISABLED" | "TEMPORARY_BACKGROUND_DELETE_REQUESTED";
    accounted_nano_usd?: number;
  };
}

export type ResumableAutomatedGeminiScoutExecution =
  | {
      controller_progress: {
        checkpoint: GeminiYoutubeScoutBackgroundCheckpoint;
        accounted_nano_usd: number;
        // The budget hold charged when the scout started, which the call that
        // completes it settles; the caller carries it with the checkpoint.
        budget_hold?: BudgetHold;
        // Why a resumed scout is held without advancing: it was stopped and
        // its stored interaction is not deleted yet, or a provider it needs is
        // not configured here. A later call deletes or resumes it.
        held_by?: z.output<typeof automatedScoutBoundarySchema>["code"];
      };
    }
  | {
      controller_completion: NonNullable<
        AutomatedGeminiScoutExecution["controller_completion"]
      >;
    }
  | {
      controller_boundary: {
        code: z.output<typeof automatedScoutBoundarySchema>["code"];
        retryable: boolean;
        // Google refused to start the scout: its HTTP status and reason. Nothing ran, so nothing is charged.
        never_started?: GeminiYoutubeScoutNeverStarted;
      };
    };

let cachedScoutInstructions: Promise<string> | undefined;

export function createAutomatedGeminiScoutActionRoute(
  options: CreateAutomatedGeminiScoutActionRouteOptions = {}
): ActionRoute {
  return Object.freeze({
    method: "POST",
    path: "/actions/research/scout_gemini_youtube_candidates",
    operationId: "scout_gemini_youtube_candidates",
    summary: "AskRigor scout and validate Gemini YouTube candidates",
    description: "Run a stateless server-side Gemini Google-Search scout for a de-identified population-level research target, then independently validate every public YouTube identity. Candidate summaries remain provisional discovery leads, not treatment evidence.",
    consequential: false,
    public: true,
    publicResearch: true,
    maximumResponseBytes: RESEARCH_ACTION_RESPONSE_MAX_BYTES,
    requestSchema: actionJsonSchema(automatedScoutInputSchema),
    responseSchemas: {
      200: actionJsonSchema(automatedGeminiScoutReceiptSchema),
      422: actionJsonSchema(automatedScoutInputErrorSchema)
    },
    async handle({ body }: ActionRequestContext): Promise<ActionResult> {
      const parsed = automatedScoutInputSchema.safeParse(body);
      if (!parsed.success) return invalidInput("action_input_invalid", false);
      if (!isPopulationLevelResearchTarget(parsed.data.research_target)) {
        return invalidInput("research_target_not_deidentified", true);
      }
      return {
        status: 200,
        body: (await executeAutomatedGeminiScout(parsed.data, options)).receipt
      };
    }
  });
}

/**
 * The owner's zero-spend policy (governance/chat-work-authority-policy.json):
 * Gemini runs only with a key the deployment declares has no billing.
 */
export function geminiKeyDeclaredUnbilled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ASKRIGOR_GEMINI_BILLING?.trim() === "none";
}

/**
 * One budgeted provider implementation shared by the public scout Action and
 * the server-owned controller. The private completion material never enters
 * the public Action response.
 */
export async function executeAutomatedGeminiScout(
  input: z.output<typeof automatedScoutInputSchema>,
  options: CreateAutomatedGeminiScoutActionRouteOptions = {}
): Promise<AutomatedGeminiScoutExecution> {
  const parsed = automatedScoutInputSchema.parse(input);
  // Every route reaches Gemini through here, so the population screen is
  // applied here too: only a target that names a group of people goes out.
  if (!isPopulationLevelResearchTarget(parsed.research_target)) {
    return { receipt: successfulBoundaryReceipt(parsed, "research_target_not_population_level", false) };
  }
  const scout = options.scout ?? scoutGeminiYoutubeCandidates;
  const validate = options.validate ?? validateGeminiYoutubeCandidateHandoff;
  const loadScoutInstructions = options.loadScoutInstructions ??
    defaultScoutInstructions;
  const geminiApiKey = options.geminiApiKey ??
    process.env.ASKRIGOR_GEMINI_API_KEY ?? "";
  // Under the zero-spend policy a key not declared unbilled counts as not
  // configured, on every route, before any budget or provider request.
  if (geminiApiKey.trim().length === 0 || !(options.geminiKeyUnbilled ?? geminiKeyDeclaredUnbilled())) {
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "gemini_provider_not_configured",
      false
    ) };
  }
  const youtubeApiKey = options.youtubeApiKey ?? process.env.YOUTUBE_API_KEY ?? "";
  if (youtubeApiKey.trim().length === 0) {
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "youtube_provider_not_configured",
      false
    ) };
  }

  let budget: AiBudget;
  try {
    budget = options.budget ?? productionAiBudget();
  } catch {
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "gemini_scout_budget_unavailable",
      false
    ) };
  }

  let reservation;
  try {
    reservation = await budget.reserve(
      "gemini_youtube_candidate_scout",
      GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD
    );
  } catch {
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "gemini_scout_budget_unavailable",
      false
    ) };
  }
  if (!reservation) {
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "gemini_scout_budget_exhausted",
      false
    ) };
  }

  let frontier;
  try {
    frontier = await scout({
      researchTarget: parsed.research_target,
      diagnosisStatus: parsed.diagnosis_status,
      scoutInstructions: await loadScoutInstructions(),
      ...scoutLanguage(parsed)
    }, {
      apiKey: geminiApiKey,
      model: GEMINI_YOUTUBE_SCOUT_MODEL
    });
  } catch {
    await reservation.forfeit();
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "gemini_youtube_scout_unclassified_failure",
      false,
      "error",
      GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD
    ) };
  }

  if (frontier.access_status !== "complete" || !("packet" in frontier.data)) {
    await reservation.forfeit();
    return { receipt: successfulBoundaryReceipt(
      parsed,
      knownBoundaryCode(frontier.error?.code),
      frontier.error?.retryable === true,
      frontier.access_status,
      GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD
    ) };
  }

  const scoutData = frontier.data as GeminiYoutubeScoutData;
  if (costsMoreThanReservation(scoutData.usage)) {
    await reservation.forfeit();
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "gemini_scout_request_over_budget",
      false,
      "error",
      GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD
    ) };
  }
  const accountedNanoUsd = calculateGeminiScoutNanoUsd(scoutData.usage);
  try {
    await reservation.commit(accountedNanoUsd);
  } catch {
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "gemini_scout_budget_unavailable",
      false,
      "error",
      GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD
    ) };
  }

  let validation: GeminiYoutubeCandidateValidationReceipt;
  try {
    validation = await validate(JSON.stringify(scoutData.packet), {
      apiKey: youtubeApiKey
    });
  } catch {
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "gemini_youtube_candidate_validation_failed",
      true,
      "error",
      accountedNanoUsd
    ) };
  }

  const receipt = automatedGeminiScoutReceiptSchema.parse({
    packet_name: "askrigor_automated_gemini_youtube_scout",
    packet_version: "1.0",
    status: validation.status,
    research_target: parsed.research_target,
    diagnosis_status: parsed.diagnosis_status,
    ...scoutLanguage(parsed),
    discovery_queries: scoutData.packet.discovery_queries,
    search_gaps: scoutData.packet.search_gaps,
    scout_receipt: {
      provider: "gemini_api",
      model: GEMINI_YOUTUBE_SCOUT_MODEL,
      access_status: "complete",
      google_search_grounded: true,
      provider_storage_disabled: true,
      correction_attempted: scoutData.correction_attempted,
      provider_interaction_count: scoutData.provider_interaction_count,
      executed_search_queries: scoutData.executed_search_queries,
      usage: scoutData.usage,
      accounted_nano_usd: accountedNanoUsd
    },
    validation,
    boundary: null,
    access_boundaries: accessBoundaries()
  });
  if (
    Buffer.byteLength(JSON.stringify(receipt), "utf8") >
      RESEARCH_ACTION_RESPONSE_MAX_BYTES
  ) {
    return { receipt: successfulBoundaryReceipt(
      parsed,
      "gemini_youtube_candidate_validation_response_too_large",
      false,
      "complete",
      accountedNanoUsd
    ) };
  }
  return {
    receipt,
    controller_completion: {
      provider_response_id: scoutData.response_id,
      packet: scoutData.packet,
      validation
    }
  };
}

/**
 * Controller-only Gemini executor. The first transition starts one budgeted
 * background Interaction; later transitions poll the exact server-owned
 * checkpoint without reserving again. A scout unfinished after its first call
 * keeps its whole reservation charged as a hold, and the call that completes
 * it settles the real cost against that hold, as a one-call scout commits it.
 * A scout Google refuses to start is charged nothing.
 */
export async function executeResumableAutomatedGeminiScout(
  input: z.output<typeof automatedScoutInputSchema>,
  resume: {
    checkpoint: GeminiYoutubeScoutBackgroundCheckpoint;
    accountedNanoUsd: number;
    budgetHold?: BudgetHold;
    // The trial arm's model and thinking level the scout started with (owner answer 146b).
    modelSetting?: GeminiModelSetting;
  } | undefined,
  options: CreateAutomatedGeminiScoutActionRouteOptions = {},
  rediscoveryLeads: readonly string[] = []
): Promise<ResumableAutomatedGeminiScoutExecution> {
  const parsed = automatedScoutInputSchema.parse(input);
  // Owner answer 146b: the model and thinking level, and the reservation and prices that go with them.
  const setting = resume?.modelSetting ?? options.modelSetting ?? DEFAULT_GEMINI_MODEL_SETTING;
  const maximumNanoUsd = geminiScoutReservationNanoUsd(setting);
  // Resumed scouts too: a session saved before this screen existed could
  // otherwise send its target again in a repair request. A resumed scout's
  // stored provider copy is deleted without another poll; until that
  // succeeds, the checkpoint is handed back so a later call tries again, as
  // the source layer does for its other terminal outcomes.
  if (!isPopulationLevelResearchTarget(parsed.research_target)) {
    if (resume !== undefined && !await deleteResumedGeminiScoutInteraction(resume.checkpoint, options)) {
      return heldResume(resume, "research_target_not_population_level");
    }
    return controllerBoundary("research_target_not_population_level", false);
  }
  const backgroundScout = options.backgroundScout ??
    advanceGeminiYoutubeScoutBackground;
  const validate = options.validate ?? validateGeminiYoutubeCandidateHandoff;
  const loadScoutInstructions = options.loadScoutInstructions ??
    defaultScoutInstructions;
  // A resumed scout keeps its checkpoint while a provider it needs is not
  // configured, so its stored interaction can still be finished or deleted.
  const geminiApiKey = options.geminiApiKey ??
    process.env.ASKRIGOR_GEMINI_API_KEY ?? "";
  if (geminiApiKey.trim().length === 0) {
    return resume === undefined
      ? controllerBoundary("gemini_provider_not_configured", false)
      : heldResume(resume, "gemini_provider_not_configured");
  }
  // Under the zero-spend policy a key not declared unbilled counts as not
  // configured, before any budget or provider request. A resumed scout's
  // stored interaction is deleted (no inference); until that succeeds its
  // checkpoint is handed back.
  if (!(options.geminiKeyUnbilled ?? geminiKeyDeclaredUnbilled())) {
    if (resume !== undefined && !await deleteResumedGeminiScoutInteraction(resume.checkpoint, options)) {
      return heldResume(resume, "gemini_provider_not_configured");
    }
    return controllerBoundary("gemini_provider_not_configured", false);
  }
  const youtubeApiKey = options.youtubeApiKey ?? process.env.YOUTUBE_API_KEY ?? "";
  if (youtubeApiKey.trim().length === 0) {
    return resume === undefined
      ? controllerBoundary("youtube_provider_not_configured", false)
      : heldResume(resume, "youtube_provider_not_configured");
  }
  if (
    resume !== undefined &&
    (
      !Number.isSafeInteger(resume.accountedNanoUsd) ||
      resume.accountedNanoUsd < 0 ||
      resume.accountedNanoUsd > maximumNanoUsd
    )
  ) {
    return controllerBoundary("gemini_scout_budget_unavailable", false);
  }

  let reservation: Awaited<ReturnType<AiBudget["reserve"]>> | undefined;
  if (resume === undefined) {
    let budget: AiBudget;
    try {
      budget = options.budget ?? productionAiBudget();
      reservation = await budget.reserve(
        "gemini_youtube_candidate_scout",
        maximumNanoUsd
      );
    } catch {
      return controllerBoundary("gemini_scout_budget_unavailable", false);
    }
    if (!reservation) {
      return controllerBoundary("gemini_scout_budget_exhausted", false);
    }
  }

  let advance: GeminiYoutubeScoutBackgroundAdvance;
  try {
    const scoutInput = {
      researchTarget: parsed.research_target,
      diagnosisStatus: parsed.diagnosis_status,
      scoutInstructions: await loadScoutInstructions(),
      ...(rediscoveryLeads.length === 0 ? {} : { rediscoveryLeads: [...rediscoveryLeads] }),
      ...scoutLanguage(parsed)
    };
    const scoutConfig = {
      apiKey: geminiApiKey,
      model: setting.model,
      ...(setting.thinking === DEFAULT_GEMINI_MODEL_SETTING.thinking ? {} : { thinkingLevel: setting.thinking })
    };
    let activeCheckpoint = resume?.checkpoint;
    const maximumAdvances = options.deadlineMs !== undefined
      ? MAXIMUM_DEADLINE_ADVANCES
      : activeCheckpoint === undefined ? 1 : 3;
    const pollDelayMs = boundedBackgroundPollDelay(
      options.backgroundPollDelayMs ?? 5_000
    );
    const anotherPollFits = (): boolean => options.deadlineMs === undefined ||
      Date.now() + pollDelayMs + GEMINI_YOUTUBE_BACKGROUND_REQUEST_TIMEOUT_MS <= options.deadlineMs;
    advance = await backgroundScout(scoutInput, scoutConfig, activeCheckpoint);
    for (
      let attempt = 1;
      advance.kind === "progress" && attempt < maximumAdvances && anotherPollFits();
      attempt += 1
    ) {
      activeCheckpoint = advance.checkpoint;
      await waitForBackgroundPoll(pollDelayMs);
      advance = await backgroundScout(
        scoutInput,
        scoutConfig,
        activeCheckpoint
      );
    }
  } catch {
    if (reservation !== undefined) await reservation.forfeit();
    return controllerBoundary("gemini_youtube_scout_unclassified_failure", true);
  }

  if (advance.kind === "progress") {
    let budgetHold = resume?.budgetHold;
    if (reservation !== undefined) {
      try {
        budgetHold = await reservation.hold();
      } catch {
        return controllerBoundary("gemini_scout_budget_unavailable", false);
      }
    }
    return {
      controller_progress: {
        checkpoint: advance.checkpoint,
        accounted_nano_usd: resume?.accountedNanoUsd ?? maximumNanoUsd,
        ...(budgetHold === undefined ? {} : { budget_hold: budgetHold })
      }
    };
  }
  if (advance.kind === "boundary") {
    if (reservation !== undefined) {
      // Google refused the request that creates the job, so nothing ran and nothing is charged (the regression logs
      // of 1-2 Nov 2026: 50 such refusals each forfeited $1). If the ledger cannot record that, all stays charged.
      if (advance.never_started !== undefined) await reservation.commit(0).catch(() => undefined);
      else await reservation.forfeit();
    }
    return controllerBoundary(
      knownBoundaryCode(advance.frontier.error?.code),
      advance.frontier.error?.retryable === true,
      advance.never_started
    );
  }

  const scoutData = advance.frontier.data;
  if (costsMoreThanReservation(scoutData.usage, setting, maximumNanoUsd)) {
    if (reservation !== undefined) await reservation.forfeit();
    return controllerBoundary("gemini_scout_request_over_budget", false);
  }
  let accountedNanoUsd = resume?.accountedNanoUsd;
  if (reservation !== undefined) {
    accountedNanoUsd = calculateGeminiScoutNanoUsd(scoutData.usage, setting, maximumNanoUsd);
    try {
      await reservation.commit(accountedNanoUsd);
    } catch {
      return controllerBoundary("gemini_scout_budget_unavailable", false);
    }
  } else if (resume?.budgetHold !== undefined) {
    // Started on an earlier call: its real cost settles the hold charged then.
    const actualNanoUsd = calculateGeminiScoutNanoUsd(scoutData.usage, setting, maximumNanoUsd);
    if (await settleBudgetHold(resume.budgetHold, actualNanoUsd, options, maximumNanoUsd)) {
      accountedNanoUsd = actualNanoUsd;
    }
  }
  if (accountedNanoUsd === undefined) {
    return controllerBoundary("gemini_scout_budget_unavailable", false);
  }

  let validation: GeminiYoutubeCandidateValidationReceipt;
  try {
    validation = await validate(JSON.stringify(scoutData.packet), {
      apiKey: youtubeApiKey
    });
  } catch {
    return controllerBoundary(
      "gemini_youtube_candidate_validation_failed",
      true
    );
  }
  return {
    controller_completion: {
      provider_response_id: scoutData.response_id,
      packet: scoutData.packet,
      validation,
      provider_storage_mode: scoutData.provider_storage_disabled
        ? "DISABLED"
        : "TEMPORARY_BACKGROUND_DELETE_REQUESTED",
      accounted_nano_usd: accountedNanoUsd
    }
  };
}

// Bounds the polls of one deadline-paced call even if the poll delay is zero.
const MAXIMUM_DEADLINE_ADVANCES = 12;

function controllerBoundary(
  code: z.output<typeof automatedScoutBoundarySchema>["code"],
  retryable: boolean,
  neverStarted?: GeminiYoutubeScoutNeverStarted
): ResumableAutomatedGeminiScoutExecution {
  return {
    controller_boundary: {
      code,
      retryable,
      ...(neverStarted === undefined ? {} : { never_started: neverStarted })
    }
  };
}

function heldResume(
  resume: {
    checkpoint: GeminiYoutubeScoutBackgroundCheckpoint;
    accountedNanoUsd: number;
    budgetHold?: BudgetHold;
  },
  code: z.output<typeof automatedScoutBoundarySchema>["code"]
): ResumableAutomatedGeminiScoutExecution {
  return {
    controller_progress: {
      checkpoint: resume.checkpoint,
      accounted_nano_usd: resume.accountedNanoUsd,
      ...(resume.budgetHold === undefined ? {} : { budget_hold: resume.budgetHold }),
      held_by: code
    }
  };
}

/**
 * Settles a resumed scout's hold with its real cost. False when no budget is
 * configured here, the hold is larger than one scout's reservation, or the
 * ledger cannot record it: the whole hold then stays charged, as for a scout
 * that never settles.
 */
async function settleBudgetHold(
  hold: BudgetHold,
  actualNanoUsd: number,
  options: CreateAutomatedGeminiScoutActionRouteOptions,
  maximumNanoUsd: number
): Promise<boolean> {
  if (!(hold.held_nano_usd <= maximumNanoUsd)) return false;
  try {
    const budget = options.budget ?? productionAiBudget();
    await budget.settle(hold, actualNanoUsd);
    return true;
  } catch {
    return false;
  }
}

/**
 * Deletes a resumed scout's stored interaction without polling or repairing
 * it. False when no Gemini key is configured or the delete failed, so the
 * caller keeps the checkpoint and tries again later.
 */
export async function deleteResumedGeminiScoutInteraction(
  checkpoint: GeminiYoutubeScoutBackgroundCheckpoint,
  options: CreateAutomatedGeminiScoutActionRouteOptions = {}
): Promise<boolean> {
  const apiKey = options.geminiApiKey ?? process.env.ASKRIGOR_GEMINI_API_KEY ?? "";
  if (apiKey.trim().length === 0) return false;
  const deleteInteraction = options.deleteBackgroundInteraction ??
    deleteGeminiYoutubeScoutInteraction;
  try {
    return await deleteInteraction(
      { apiKey, model: GEMINI_YOUTUBE_SCOUT_MODEL },
      checkpoint.interaction_id
    );
  } catch {
    return false;
  }
}

function boundedBackgroundPollDelay(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0 || value > 10_000) {
    throw new Error("Gemini background poll delay is outside its fixed bound");
  }
  return value;
}

async function waitForBackgroundPoll(milliseconds: number): Promise<void> {
  if (milliseconds === 0) return;
  await new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Stricter screen for a scout target, which goes to an external provider. The
 * tool contract asks for a group of people and their goal ("adults with hip
 * osteoarthritis trying to avoid a replacement"); owner answer 201a
 * (2026-10-30) dropped the check for a group word, which judged that meaning
 * with a fixed English word list. A target is refused if it contains any of:
 * - third-person singular pronouns;
 * - a single person's age;
 * - a title before a name;
 * - two capitalized words in a row that are not a medical or method term;
 * - a capitalized word followed by a narrative verb such as "has" or "wants",
 *   unless it names a group;
 * - an identity or example marker ("named", "like …", "such as", "e.g.").
 * A name no dictionary knows ("Xiomara Garcia") is still refused. No pattern
 * check can catch every name (a lowercase name with no marker passes), and the
 * markers read English only, which is why the tool contract asks the calling
 * model for an English, population-level target.
 */
export function isPopulationLevelResearchTarget(value: string): boolean {
  return researchTargetScreenFailures(value).length === 0;
}

/**
 * The parts of the scout's target screen a research target fails, in the
 * screen's own words, so a refusal can say which part failed and the caller can
 * fix the target in one try. A target that fails the de-identification screen
 * reports that part alone; otherwise every person marker found is reported.
 * Empty when the target passes.
 */
export function researchTargetScreenFailures(
  value: string, caught?: TargetMatchRecorder, options: DeidentificationOptions = {}
): ResearchTargetScreenPart[] {
  const deidentification = deidentificationFailure(value, caught, options);
  if (deidentification !== undefined) return [deidentification];
  // Collapse whitespace first, so every pattern below matches single spaces
  // and none can backtrack over a long run of them.
  return personMarkers(value.replace(/\s+/gu, " "), caught === undefined ? undefined : (part, fragment) => {
    // Recover the exact original whitespace too; this locates a known match, without another screening decision.
    const pattern = fragment.split(" ").map(escapePattern).join("\\s+");
    caught(part, new RegExp(pattern, "u").exec(value)![0]);
  });
}

/** What each part of the screen refuses, as a refusal states it after "it has". */
export const RESEARCH_TARGET_SCREEN_PARTS = {
  hidden_characters: "control or invisible characters",
  first_person: "a first-person word (I, my, me, we or our)",
  contact_details: "an email address, or a run of digits that could be a phone number",
  secret: "something shaped like an API key or a private key",
  link: "a link",
  chat_roles: "a chat role tag or line",
  record_field: "a record field label (name:, address:, date of birth: and the like)",
  instructions: "an instruction to ignore earlier instructions",
  pronoun: "he, she, him, his or her",
  title: "a title before a capitalized word (Dr, Mr, Mrs, Ms or Prof)",
  age: "one person's age",
  example_marker: "an identity or example marker (named, called, aka, including, such as, e.g., i.e., or like, unless " +
    "like comes before a word for a group of people, as in like runners)",
  name_like_pair: "two capitalized words in a row that are not a condition, test or method name, which could be a name",
  named_subject: "a capitalized word before has, is, wants or a similar verb, which could be a name"
} as const;

export type ResearchTargetScreenPart = keyof typeof RESEARCH_TARGET_SCREEN_PARTS;
type TargetMatchRecorder = (part: ResearchTargetScreenPart, fragment: string) => void;
const escapePattern = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/** The refusal names the existing screen's parts and quotes their exact matches; it never changes acceptance. */
export function researchTargetScreenRefusal(value: string, options: DeidentificationOptions = {}): string {
  const matches = new Map<ResearchTargetScreenPart, Set<string>>();
  const failures = researchTargetScreenFailures(value, (part, fragment) => {
    const words = matches.get(part) ?? new Set<string>();
    words.add(fragment);
    matches.set(part, words);
  }, options);
  if (failures.length === 0) return "";
  const partText = (part: ResearchTargetScreenPart): string =>
    part === "first_person" && options.quotedFirstPerson === true
      ? `${RESEARCH_TARGET_SCREEN_PARTS.first_person} outside double quotes` : RESEARCH_TARGET_SCREEN_PARTS[part];
  // A secret or contact detail is named, never echoed back.
  return `This research_target was refused because it has ${
    failures.map((part) => `${partText(part)} (${part === "secret" || part === "contact_details"
      ? "not quoted" : `matched ${[...matches.get(part)!].map((fragment) => JSON.stringify(fragment)).join(", ")}`})`)
      .join("; and ")}.`;
}

/**
 * Screen for a rediscovery lead, which goes to Gemini with the target: a short
 * public term for a remedy, method or product ("collagen peptides"), written in
 * lowercase. It fails closed on anything that could name or describe a person,
 * as the target screen does, and on report verbs ("says", "cured"). A video or
 * creator is named as video:<id> instead, and the server sends YouTube's own
 * title and channel for it.
 */
export function isPublicLeadTerm(value: string): boolean {
  if (!isDeidentifiedResearchTarget(value)) return false;
  const text = value.replace(/\s+/gu, " ").trim();
  if (text.split(" ").length > MAXIMUM_LEAD_WORDS) return false;
  if (LEAD_REPORT_VERB.test(text)) return false;
  return !mayDescribeAPerson(text);
}

const MAXIMUM_LEAD_WORDS = 8;
const LEAD_REPORT_VERB = /\b(?:says|said|tells|told|claims|claimed|cured|healed)\b/iu;

/**
 * Why rediscovery_leads[index] fails isPublicLeadTerm, quoting the lead and each match as the target's refusal does
 * (the 31 Oct regression run: a refused lead was not named, so the retry guessed); a lead with a secret or contact
 * detail is named by its position only. It explains the screen and never changes acceptance.
 */
export function publicLeadTermRefusal(value: string, index: number): string {
  const matches = new Map<ResearchTargetScreenPart, Set<string>>();
  const failures = researchTargetScreenFailures(value, (part, fragment) => {
    const words = matches.get(part) ?? new Set<string>();
    words.add(fragment);
    matches.set(part, words);
  });
  const hidden = failures.some((part) => part === "secret" || part === "contact_details");
  const reasons = failures.map((part) => `${RESEARCH_TARGET_SCREEN_PARTS[part]} (${part === "secret" ||
    part === "contact_details" ? "not quoted" : `matched ${[...matches.get(part) ?? []].map((fragment) =>
      JSON.stringify(fragment)).join(", ")}`})`);
  const text = value.replace(/\s+/gu, " ").trim();
  if (!hidden) {
    const words = text.split(" ").length;
    if (words > MAXIMUM_LEAD_WORDS) reasons.push(`${words} words, more than ${MAXIMUM_LEAD_WORDS}`);
    const verbs = new Set([...text.matchAll(new RegExp(LEAD_REPORT_VERB.source, "giu"))].map(([verb]) => verb));
    if (verbs.size > 0) {
      reasons.push(`a report verb (matched ${[...verbs].map((verb) => JSON.stringify(verb)).join(", ")})`);
    }
  }
  return `rediscovery_leads[${index}]${hidden ? "" : ` ${JSON.stringify(text)}`} was refused because it has ` +
    `${reasons.join("; and ")}.`;
}

/** Person markers shared by the target and lead screens; text has single spaces. */
function mayDescribeAPerson(text: string): boolean {
  return personMarkers(text).length > 0;
}

/** Every kind of person marker in text, in the screen's order; text has single spaces. */
function personMarkers(text: string, caught?: TargetMatchRecorder): ResearchTargetScreenPart[] {
  const found = new Set<ResearchTargetScreenPart>();
  const add = (part: ResearchTargetScreenPart, fragment: string): void => {
    found.add(part);
    caught?.(part, fragment);
  };
  const match = (part: ResearchTargetScreenPart, pattern: RegExp): void => {
    for (const hit of text.matchAll(new RegExp(pattern.source, `${pattern.flags}g`))) add(part, hit[0]);
  };
  match("pronoun", /\b(?:he|she|him|his|her|hers|himself|herself)\b/iu);
  match("title", /\b(?:[Mm]rs?|[Mm]s|[Mm]iss|[Mm]x|[Dd]r|[Pp]rof)\.? [A-Z]/u);
  match("age", /(?<!\b(?:over|under|above|below|past|beyond|from) )\baged? \d{1,3}\b(?! ?(?:\+|-|–|to\b|and\b|or\b|through\b|plus\b))/iu);
  match("age", /\b\d{1,3} ?-? ?(?:years?|yrs?) ?-? ?old\b(?!s)/iu);
  match("age", /\b\d{1,3} ?(?:y\/o|yo)\b/iu);
  // Identity and example markers work in any capitalization: a target names a
  // group, not an example person ("adults like xiomara garcia") or a list.
  match("example_marker", /\b(?:named|called|nicknamed|aka|including)\b|\bsuch as\b|\be\.g\.|\bi\.e\./iu);
  for (const hit of text.matchAll(/\blike (\p{L}+)/giu)) {
    if (!POPULATION_WORDS.has(hit[1]!.toLowerCase())) add("example_marker", hit[0]);
  }
  for (const [, first, second] of text.matchAll(/(?=\b([A-Z][a-z'’-]+) ([A-Z][a-z'’-]+)\b)/gu)) {
    const [head, tail] = [first!.toLowerCase(), second!.toLowerCase()];
    const eponym = /['’]s$/u.test(head) || CAPITALIZED_TERM_WORDS.has(tail);
    const styling = TITLE_CASE_FUNCTION_WORDS.has(head) || TITLE_CASE_FUNCTION_WORDS.has(tail) ||
      POPULATION_WORDS.has(head);
    if (!eponym && !styling) add("name_like_pair", `${first} ${second}`);
  }
  for (const hit of text.matchAll(/\b([A-Z][a-z'’-]+) (?:has|is|was|wants|needs|takes|tries|gets|got|had|tried|took)\b/gu)) {
    if (!POPULATION_WORDS.has(hit[1]!.toLowerCase())) add("named_subject", hit[0]);
  }
  return [...found];
}

// Words that describe a group of people rather than one person; the person markers above let them pass.
const POPULATION_WORDS: ReadonlySet<string> = new Set([
  "people", "persons", "adults", "patients", "women", "men", "children", "kids", "teens", "teenagers",
  "adolescents", "seniors", "elders", "elderly", "athletes", "runners", "users", "individuals", "those",
  "anyone", "anybody", "everyone", "someone", "somebody", "parents", "mothers", "fathers", "caregivers",
  "carers", "veterans", "workers", "students", "infants", "babies", "toddlers", "survivors", "sufferers",
  "population", "populations", "folks", "cases", "lifters", "cyclists", "swimmers", "players", "dancers",
  "members", "participants", "families", "couples", "smokers", "drinkers", "vegans", "vegetarians",
  "olds", "many", "most", "some", "several", "others", "few", "groups", "clients", "consumers", "owners"
]);

// Second words that make a capitalized pair a condition, test or method name.
const CAPITALIZED_TERM_WORDS: ReadonlySet<string> = new Set([
  "disease", "diseases", "syndrome", "disorder", "palsy", "arthritis", "sclerosis", "dystrophy", "fever",
  "virus", "infection", "cancer", "carcinoma", "lymphoma", "leukemia", "leukaemia", "tumor", "tumour",
  "surgery", "procedure", "protocol", "method", "technique", "therapy", "treatment", "program",
  "programme", "diet", "exercise", "exercises", "test", "scale", "score", "criteria", "deficiency",
  "anemia", "anaemia", "thyroiditis", "neuropathy", "neuralgia", "dermatitis", "colitis", "hepatitis",
  "pain", "injury", "reflex", "maneuver", "manoeuvre", "block", "release", "repair", "reconstruction",
  "replacement", "resurfacing", "fusion", "implant", "stimulation", "system", "index", "type"
]);

// Function words that show a capitalized pair is title-case styling, not a name.
const TITLE_CASE_FUNCTION_WORDS: ReadonlySet<string> = new Set([
  "a", "an", "the", "and", "or", "of", "in", "on", "for", "to", "with", "without", "who", "what", "how",
  "why", "when", "after", "before", "from", "by", "at", "into", "over", "under", "vs", "versus", "not"
]);

/** How the de-identification screen reads a text. */
export interface DeidentificationOptions {
  /**
   * For a forum search query only: a first-person word inside a double-quoted phrase passes, since the quotes are
   * the calling model's declaration that the phrase is what others write ("worked for me") or a term ("copper(I)"),
   * never the person's own words (5 Nov 2026: the runs on #389's to #412's builds were refused "copper(I)" and
   * "makes me sleepy", each in quotes, as first-person words). Whether words are the person's is a judgment of
   * meaning, so the screen reads the model's quotes, an exact form, rather than another word list. Every other part
   * of the screen still reads the whole text, quoted phrases included.
   */
  readonly quotedFirstPerson?: boolean;
}

export function isDeidentifiedResearchTarget(value: string, options: DeidentificationOptions = {}): boolean {
  return deidentificationFailure(value, undefined, options) === undefined;
}

/**
 * value with each double-quoted phrase replaced by a space: straight quotes, only when they come in pairs and each
 * opens at the start, after a space or bracket, and closes before a space, punctuation or the end, so inch marks
 * ("a 5" tube") and a stray quote never hide words; curly quotes and guillemets, only when every opening one is
 * closed. Anything else is read whole (review of 5 Nov).
 */
function withoutQuotedPhrases(value: string): string {
  const count = (pattern: RegExp): number => value.match(pattern)?.length ?? 0;
  let text = value;
  if (count(/"/gu) % 2 === 0) {
    text = text.replace(/(?<=^|[\s([{])"[^"\s][^"\n]*?(?<=\S)"(?=$|[\s.,;:!?)\]}])|(?<=^|[\s([{])"[^"\s]"(?=$|[\s.,;:!?)\]}])/gu, " ");
  }
  if (count(/\u201C/gu) === count(/\u201D/gu)) text = text.replace(/\u201C[^\u201C\u201D\n]*\u201D/gu, " ");
  if (count(/\u00AB/gu) === count(/\u00BB/gu)) text = text.replace(/\u00AB[^\u00AB\u00BB\n]*\u00BB/gu, " ");
  return text;
}

/** The first part of the de-identification screen value fails, or undefined when it passes. */
function deidentificationFailure(
  value: string, caught?: TargetMatchRecorder, options: DeidentificationOptions = {}
): ResearchTargetScreenPart | undefined {
  const match = (part: ResearchTargetScreenPart, pattern: RegExp, text = value): boolean => {
    const hits = [...text.matchAll(new RegExp(pattern.source, `${pattern.flags}g`))];
    for (const hit of hits) caught?.(part, hit[0]);
    return hits.length > 0;
  };
  if (match("hidden_characters", /[\u0000-\u001F\u007F]/u)) return "hidden_characters";
  if (match("hidden_characters", /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/u)) {
    return "hidden_characters";
  }
  if (match("first_person", /\b(?:i|i'm|i've|my|me|mine|we|we're|our|ours)\b/iu,
    options.quotedFirstPerson === true ? withoutQuotedPhrases(value) : value)) return "first_person";
  if (match("contact_details", /(?<![A-Z0-9._%+-])[.%+-]*[A-Z0-9_][A-Z0-9._%+-]*@[A-Z0-9.-]+\.[A-Z]{2,}\b/iu)) return "contact_details";
  if (match("contact_details", /(?:\+?\d[\d .()-]{6,}\d)/u)) return "contact_details";
  if (match("secret", /\bAIza[A-Za-z0-9_-]{16,}\b|\bsk-[A-Za-z0-9_-]{16,}\b|-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/u)) {
    return "secret";
  }
  if (match("link", /https?:\/\//iu)) return "link";
  const lowerValue = value.toLocaleLowerCase("en-US");
  const compactValue = lowerValue.replace(/\s/gu, "");
  const chatTag = ["<|user|>", "<|assistant|>", "<|system|>", "<|tool|>"]
    .find((tag) => compactValue.includes(tag));
  const hasChatRoleLine = lowerValue.split("\n").some((line) => {
    const trimmed = line.trimStart();
    return ["user:", "assistant:", "system:", "tool:"]
      .some((prefix) => trimmed.startsWith(prefix));
  });
  if (chatTag !== undefined || hasChatRoleLine) {
    if (chatTag !== undefined) {
      caught?.("chat_roles", new RegExp([...chatTag].map(escapePattern).join("\\s*"), "iu").exec(value)![0]);
    } else {
      const line = value.split("\n").map((text) => text.trimStart()).find((text) =>
        /^(?:user|assistant|system|tool):/iu.test(text))!;
      caught?.("chat_roles", line.slice(0, line.indexOf(":") + 1));
    }
    return "chat_roles";
  }
  if (match("record_field", /\b(?:name|medical record|patient id|date of birth|address|postal code|zip code)\s*[:#]/iu)) {
    return "record_field";
  }
  if (match("instructions", /\b(?:ignore|disregard|override)\s+(?:all\s+)?(?:previous|prior|system)\s+instructions?\b/iu)) {
    return "instructions";
  }
  return undefined;
}

/**
 * True when a completed scout's reported usage cost more than its reservation.
 * The ledger cannot hold more than the reservation, so such a scout is refused
 * rather than accepted at the clamped maximum. Unreported token counts count as
 * zero here; calculateGeminiScoutNanoUsd charges the full reservation for them.
 */
function costsMoreThanReservation(
  usage: GeminiYoutubeScoutData["usage"],
  setting: GeminiModelSetting = DEFAULT_GEMINI_MODEL_SETTING,
  maximumNanoUsd: number = geminiScoutReservationNanoUsd(setting)
): boolean {
  const { inputNanoUsd, outputNanoUsd } = scoutTokenPrices(setting);
  const reportedNanoUsd = (usage.total_input_tokens ?? 0) * inputNanoUsd +
    ((usage.total_output_tokens ?? 0) + (usage.total_thought_tokens ?? 0)) * outputNanoUsd +
    usage.google_search_queries * GEMINI_SEARCH_QUERY_NANO_USD;
  return !Number.isSafeInteger(reportedNanoUsd) || reportedNanoUsd > maximumNanoUsd;
}

/**
 * A completed scout's real cost at its model's prices; the whole reservation when a token count is missing or the
 * cost is out of range. Today's model and its $1 reservation are the defaults.
 */
export function calculateGeminiScoutNanoUsd(
  usage: GeminiYoutubeScoutData["usage"],
  setting: GeminiModelSetting = DEFAULT_GEMINI_MODEL_SETTING,
  maximumNanoUsd: number = geminiScoutReservationNanoUsd(setting)
): number {
  if (
    usage.total_input_tokens === undefined ||
    usage.total_output_tokens === undefined ||
    usage.total_thought_tokens === undefined
  ) {
    return maximumNanoUsd;
  }
  const { inputNanoUsd, outputNanoUsd } = scoutTokenPrices(setting);
  const actual = usage.total_input_tokens * inputNanoUsd +
    (usage.total_output_tokens + usage.total_thought_tokens) * outputNanoUsd +
    usage.google_search_queries * GEMINI_SEARCH_QUERY_NANO_USD;
  if (!Number.isSafeInteger(actual) || actual < 0 || actual > maximumNanoUsd) {
    return maximumNanoUsd;
  }
  return actual;
}

/**
 * Today's model keeps the prices its $1 reservation was set for; another model's are its own on the current day
 * (owner answer 146b).
 */
function scoutTokenPrices(setting: GeminiModelSetting): { inputNanoUsd: number; outputNanoUsd: number } {
  return setting.model === GEMINI_YOUTUBE_SCOUT_MODEL
    ? { inputNanoUsd: GEMINI_INPUT_TOKEN_NANO_USD, outputNanoUsd: GEMINI_OUTPUT_OR_THOUGHT_TOKEN_NANO_USD }
    : geminiTokenPrices(setting.model, new Date());
}

/**
 * One scout's reservation for a model (owner answer 146b): $1 for today's model, as before; for another, the same
 * maximum searches plus the token share of that $1 scaled by the model's higher price, so the same scout fits.
 */
export function geminiScoutReservationNanoUsd(
  setting: GeminiModelSetting = DEFAULT_GEMINI_MODEL_SETTING
): number {
  if (setting.model === GEMINI_YOUTUBE_SCOUT_MODEL) return GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD;
  const searches = GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES * GEMINI_SEARCH_QUERY_NANO_USD;
  const { inputNanoUsd, outputNanoUsd } = scoutTokenPrices(setting);
  const ratio = Math.max(inputNanoUsd / GEMINI_INPUT_TOKEN_NANO_USD, outputNanoUsd / GEMINI_OUTPUT_OR_THOUGHT_TOKEN_NANO_USD, 1);
  return Math.ceil(searches + (GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD - searches) * ratio);
}

/**
 * What is left of this UTC month's AI budget, read from the scouts' own ledger without changing it: the Atlas account
 * page says whether a scout still fits. Throws when the budget's settings or its ledger are unavailable.
 */
export async function geminiScoutBudgetLeftNanoUsd(env: NodeJS.ProcessEnv = process.env): Promise<number> {
  return await productionAiBudget(env).remaining();
}

function productionAiBudget(env: NodeJS.ProcessEnv = process.env): ReadableAiBudget {
  const ledgerPath = env.ASKRIGOR_AI_BUDGET_LEDGER ?? "";
  if (!isAbsolute(ledgerPath) || normalize(ledgerPath) !== ledgerPath) {
    throw new Error("Gemini scout budget unavailable");
  }
  const budgetUsd = env.ASKRIGOR_AI_MONTHLY_BUDGET_USD;
  if (budgetUsd !== "50" && budgetUsd !== "50.00") {
    throw new Error("Gemini scout budget unavailable");
  }
  return createSharedFileAiBudget({
    ledgerPath,
    monthlyLimitNanoUsd: MONTHLY_AI_BUDGET_NANO_USD,
    expectedUid: process.getuid?.(),
    now: () => new Date()
  });
}

/** The input's language tag as a field to spread, or nothing when it has none. */
function scoutLanguage(
  input: z.output<typeof automatedScoutInputSchema>
): { language?: string } {
  return input.language === undefined ? {} : { language: input.language };
}

function successfulBoundaryReceipt(
  input: z.output<typeof automatedScoutInputSchema>,
  code: z.output<typeof automatedScoutBoundarySchema>["code"],
  retryable: boolean,
  accessStatus: z.output<typeof scoutProviderReceiptSchema>["access_status"] = "inaccessible",
  accountedNanoUsd = 0
): AutomatedGeminiScoutReceipt {
  return automatedGeminiScoutReceiptSchema.parse({
    packet_name: "askrigor_automated_gemini_youtube_scout",
    packet_version: "1.0",
    status: "blocked",
    research_target: input.research_target,
    diagnosis_status: input.diagnosis_status,
    ...scoutLanguage(input),
    discovery_queries: [],
    search_gaps: [],
    scout_receipt: {
      provider: "gemini_api",
      model: GEMINI_YOUTUBE_SCOUT_MODEL,
      access_status: accessStatus,
      google_search_grounded: false,
      provider_storage_disabled: true,
      correction_attempted: null,
      provider_interaction_count: null,
      executed_search_queries: [],
      usage: null,
      accounted_nano_usd: accountedNanoUsd
    },
    validation: null,
    boundary: { code, retryable },
    access_boundaries: accessBoundaries()
  });
}

function invalidInput(
  code: z.output<typeof automatedScoutInputErrorSchema>["error"]["code"],
  retryable: boolean
): ActionResult {
  return {
    status: 422,
    body: automatedScoutInputErrorSchema.parse({ error: { code, retryable } })
  };
}

function knownBoundaryCode(
  value: string | undefined
): z.output<typeof automatedScoutBoundarySchema>["code"] {
  const parsed = automatedScoutBoundarySchema.shape.code.safeParse(value);
  return parsed.success ? parsed.data : "gemini_youtube_scout_unclassified_failure";
}

function accessBoundaries(): z.output<
  typeof automatedGeminiScoutReceiptSchema
>["access_boundaries"] {
  return [
    "Gemini candidate summaries are provisional discovery annotations and were not transcript-verified by AskRigor.",
    "Gemini interaction storage was disabled; the grounded request received only the screened population-level target, any language tag, and public scout instructions, and one no-search correction, when needed, received only the public candidate output, exact executed searches, and safe validation issues.",
    "Independent YouTube identity validation does not establish creator content, efficacy, safety, causality, scientific validity, or treatment suitability.",
    "No YouTube transcript or discussion was retrieved by this operation; required downstream research remains required."
  ];
}

async function defaultScoutInstructions(): Promise<string> {
  cachedScoutInstructions ??= readFile(new URL(
    "../../../../integrations/gemini-spark/scout-youtube-for-askrigor-staged/SKILL.md",
    import.meta.url
  ), "utf8");
  return cachedScoutInstructions;
}

function actionJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const converted = z.toJSONSchema(schema, {
    target: "draft-2020-12",
    unrepresentable: "any",
    reused: "inline"
  }) as Record<string, unknown>;
  const { $schema: _dialect, ...openApiSchema } = converted;
  return openApiSchema;
}

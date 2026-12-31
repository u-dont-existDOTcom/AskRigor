import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import type { NextStepKind } from "./next-step-kinds.js";
import type { CheckRule } from "./check-rules.js";
import { maskedRule } from "./check-rules.js";
import { fullResearchStateSchema, type FullResearchState } from "./full-research.js";

/**
 * The final check's rounds within one turn (owner answer 172a, 2026-10-24): at most ten calls, and a step that comes
 * back unchanged three rounds running is stuck, so the check stops asking for it and counts it as a reason. When the
 * limit is reached, or every step left is stuck, the check stops and gives a final result, which says why it did not
 * pass. A passing or not-ready result gives a signed round token that the next call in the same turn passes back, so the server
 * keeps no state. The v2 token binds only the research target and carries a random turn id, independent of carried
 * state; a later turn passes no round token and starts at round 1 with a new turn id.
 * It lapses two hours after the round that issued it.
 *
 * "Unchanged" is exact: a step is the same step when its kind and text are the same.
 */
export const CHECK_ROUND_LIMIT = 10;
export const STUCK_AFTER_ROUNDS = 3;
export const ROUND_TOKEN_LIFETIME_MS = 2 * 60 * 60 * 1000;
export const ROUND_TOKEN_MAX_CHARACTERS = 8_000;
const MAX_TRACKED_STEPS = 120;
// Several servers sign with the same secret; a token issued a moment "later" by another one's clock still counts.
const CLOCK_SKEW_MS = 60_000;

const digestSchema = z.string().regex(/^[0-9a-f]{16}$/u);

const deltaInputs = ["draft", "research_records", "declarations"] as const;
const comparisonSchema = z.object({
  scope: digestSchema,
  draft: digestSchema,
  research_records: digestSchema,
  declarations: digestSchema,
  limits: digestSchema,
  access: digestSchema
}).strict();

export const checkDeltaSchema = z.object({
  inputs_changed: z.array(z.enum(deltaInputs)),
  checks: z.object({
    added: z.number().int().nonnegative(),
    resolved: z.number().int().nonnegative(),
    unchanged: z.number().int().nonnegative()
  }).strict(),
  limits_changed: z.boolean(),
  recorded_access_limits: z.number().int().nonnegative(),
  access_changed: z.boolean()
}).strict();
type RoundComparison = z.output<typeof comparisonSchema>;
type CheckDelta = z.output<typeof checkDeltaSchema>;
const roundStateSchema = z.object({
  v: z.literal(2),
  n: z.number().int().min(1).max(CHECK_ROUND_LIMIT),
  bind: z.string().regex(/^[0-9a-f]{32}$/u),
  turn: z.string().regex(/^[0-9a-f]{16}$/u),
  at: z.iso.datetime(),
  steps: z.array(z.tuple([digestSchema, z.number().int().min(1).max(CHECK_ROUND_LIMIT)])).max(MAX_TRACKED_STEPS),
  stuck: z.array(digestSchema).max(MAX_TRACKED_STEPS),
  // 12 Nov 2026 (the review): whether a check of this turn has passed, kept through the turn's later calls that don't,
  // so a pass after a pass, an edited draft that failed and its fix is still known as the turn's repeat pass. A new turn
  // starts without a round token, so without it.
  passed: z.literal(true).optional(),
  skipFollowUp: z.literal(true).optional(),
  // C only: a verified turn carried a passing panel-answer result; never stores draft text.
  panel_answer: z.literal(true).optional(),
  comparison: comparisonSchema.optional(),
  fullResearch: fullResearchStateSchema.optional(),
  // One offered findings-only correction, bound to the exact other inputs and returned carried state.
  card_retry: digestSchema.optional(),
  // The last look at the answer's warning signs (warning-sign-look.ts) is settled for this turn: a check asked for it
  // or a call declared it, so no later check of the turn asks. Kept through the turn, as passed is.
  look: z.literal(true).optional()
}).strict();
type RoundState = z.output<typeof roundStateSchema>;
// An invalid first request can lack even a usable research target. It may carry a refusal,
// but it has no check, prior result, turn id or research state to carry into the next call.
const tokenStateSchema = z.union([roundStateSchema, z.strictObject({
  v: z.literal(2), at: z.iso.datetime(), skipFollowUp: z.literal(true),
})]);
type TokenState = z.output<typeof tokenStateSchema>;

export interface CheckStep {
  kind: NextStepKind;
  text: string;
  rule?: CheckRule;
  consecutive?: number;
  /** The generating tool's limit cannot reset during this turn. Never inferred from the step's prose. */
  deferUntilNextTurn?: boolean;
  /** Fixed user-facing boundary, supplied with a deferred step by its source. */
  deferredCaveat?: string;
}

export type RoundOutcome<T extends CheckStep = CheckStep> =
  | { status: "open"; round: number; token: string; open: T[]; stuck: T[] }
  | { status: "stopped"; round: number; reason: "limit" | "stuck"; couldNot: T[]; nextTurn: T[] };

/** What a round token is bound to: the research target only. */
export function roundBinding(researchTarget: string | undefined): string {
  return createHash("sha256").update(researchTarget ?? "", "utf8")
    .digest("hex").slice(0, 32);
}

function digestOf(kind: NextStepKind, text: string): string {
  return createHash("sha256").update(`${kind}\u0000${text}`, "utf8").digest("hex").slice(0, 16);
}

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_, part: unknown) => {
    if (part === null || typeof part !== "object" || Array.isArray(part)) return part;
    const fields = part as Record<string, unknown>;
    return Object.fromEntries(Object.keys(fields).sort().map((name) => [name, fields[name]]));
  }) ?? "undefined";
}

/** The signed token retains keyed comparisons without draft or source text. */
export function compareCheckRound(call: CheckRound, secret: string, steps: readonly CheckStep[], values: {
  account?: string;
  draft: string | undefined;
  research_records: unknown;
  declarations: unknown;
  limits: readonly string[];
  access: readonly unknown[];
}): { comparison: RoundComparison; delta?: CheckDelta } {
  const digest = (label: string, value: unknown) => createHmac("sha256", secret)
    .update(stableJson(["askrigor round comparison", call.turn, values.account, label, value]), "utf8")
    .digest("hex").slice(0, 16);
  const access = [...new Set(values.access.map(stableJson))].sort();
  const comparison = {
    scope: digest("scope", null),
    draft: digest("draft", values.draft),
    research_records: digest("research_records", values.research_records),
    declarations: digest("declarations", values.declarations),
    limits: digest("limits", [...new Set(values.limits)].sort()),
    access: digest("access", access)
  };
  const previous = call.previous;
  if (previous?.comparison?.scope !== comparison.scope) return { comparison };
  const former = previous.comparison;
  const before = new Set(previous.steps.map(([entry]) => entry));
  const after = new Set(steps.filter(({ deferUntilNextTurn }) => !deferUntilNextTurn)
    .map(({ kind, text }) => digestOf(kind, text)));
  return { comparison, delta: {
    inputs_changed: deltaInputs.filter((key) => comparison[key] !== former[key]),
    checks: {
      added: [...after].filter((entry) => !before.has(entry)).length,
      resolved: [...before].filter((entry) => !after.has(entry)).length,
      unchanged: [...after].filter((entry) => before.has(entry)).length
    },
    limits_changed: comparison.limits !== former.limits,
    recorded_access_limits: access.length,
    access_changed: comparison.access !== former.access
  } };
}

export function checkDeltaText(delta: CheckDelta, state: {
  stopped: boolean;
  stillChecking: boolean;
  researchPending: boolean;
}): string {
  const changed = { draft: "answer draft", research_records: "research records", declarations: "declared inputs" };
  const inputs = delta.inputs_changed.map((key) => changed[key]).join(", ");
  const { added, resolved, unchanged } = delta.checks;
  const same = added === 0 && resolved === 0 && !delta.limits_changed && !delta.access_changed;
  const unchangedChecks = state.stopped ? " unchanged at the stop." : " unchanged.";
  const retryGuidance = inputs !== "" || !same || state.stopped ? ""
    : state.stillChecking ? " Use an available alternative or report the unresolved gap before another check."
    : state.researchPending ? "" : " This draft needs no further check.";
  return (inputs === "" ? "The submitted research inputs are unchanged." : "Changed since the previous check: " + inputs + ".") +
    (same ? " The required fixes and limits are unchanged." : " The required fixes or limits changed.") +
    " Required fixes: " + added + " new, " + resolved + " resolved, " + unchanged + unchangedChecks +
    (delta.recorded_access_limits === 0 ? "" : " Research records showing an access limit: " + delta.recorded_access_limits + ".") +
    retryGuidance;
}

function mac(body: string, secret: string): Buffer {
  const key = createHmac("sha256", secret).update("askrigor check round v2").digest();
  return createHmac("sha256", key).update(body).digest().subarray(0, 16);
}

function issueRoundToken(state: TokenState, secret: string): string {
  const body = `cr2~${Buffer.from(JSON.stringify(tokenStateSchema.parse(state))).toString("base64url")}`;
  return `${body}~${mac(body, secret).toString("base64url")}`;
}

/** Authenticate and check expiry. Only readCheckRound may admit prior research state, after checking its target. */
function verifyRoundToken(token: unknown, secret: string, now: Date): TokenState | undefined {
  if (typeof token !== "string" || token.length > ROUND_TOKEN_MAX_CHARACTERS) return undefined;
  const parts = token.split("~");
  if (parts.length !== 3 || parts[0] !== "cr2" || !/^[A-Za-z0-9_-]+$/u.test(parts[1]!) ||
      !/^[A-Za-z0-9_-]{22}$/u.test(parts[2]!)) return undefined;
  const body = `${parts[0]}~${parts[1]}`;
  const signature = Buffer.from(parts[2]!, "base64url");
  if (signature.length !== 16 || signature.toString("base64url") !== parts[2] ||
      !timingSafeEqual(mac(body, secret), signature)) return undefined;
  try {
    const parsed = tokenStateSchema.safeParse(JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")));
    if (!parsed.success) return undefined;
    const age = now.getTime() - Date.parse(parsed.data.at);
    return age >= -CLOCK_SKEW_MS && age <= ROUND_TOKEN_LIFETIME_MS ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** A refused input consumes no round. Preserve any signed state and original expiry, changing only the refusal. */
export function skipFollowUpOnRetry(token: unknown, options: {
  secret: string; now: Date; skipFollowUp?: boolean;
}): string | undefined {
  const prior = verifyRoundToken(token, options.secret, options.now);
  if (!options.skipFollowUp && !prior?.skipFollowUp) return;
  return issueRoundToken(prior ? { ...prior, skipFollowUp: true }
    : { v: 2, at: options.now.toISOString(), skipFollowUp: true }, options.secret);
}

export interface CheckRound {
  turn: string;
  previous?: RoundState;
  skipFollowUp?: true;
}

/** Whether an earlier check of this call's turn asked for the last look at the warning signs, or a call declared it. */
export function warningSignLookSettledBefore(call: CheckRound): boolean {
  return call.previous?.look === true;
}

/** Whether a check of this call's turn passed before it, as the turn's round token carries it. */
export function turnPassedBefore(call: CheckRound): boolean {
  return call.previous?.passed === true;
}

/** Read every call's turn, including a check that passes; only a verified round token continues a turn. */
export function readCheckRound(token: string | undefined, options: {
  secret: string; bind: string; now: Date;
}): CheckRound {
  const previous = verifyRoundToken(token, options.secret, options.now);
  if (previous && "bind" in previous && previous.bind === options.bind) return { turn: previous.turn, previous };
  // A corrected target starts a new check. Only the privacy restriction can follow it.
  return { turn: randomBytes(8).toString("hex"), ...(previous?.skipFollowUp ? { skipFollowUp: true as const } : {}) };
}

/**
 * One round of a check, including a pass with no steps. `wholeList` counts the steps as one unit, for the invalid-input result,
 * whose first line is a heading that repeats while the problems under it change. Every issued token keeps the
 * call's turn, whether or not the call passed carried state.
 */
export function advanceCheckRound<T extends CheckStep>(steps: readonly T[], options: {
  call: CheckRound;
  secret: string;
  bind: string;
  now: Date;
  wholeList?: boolean;
  countRound?: boolean;
  skipFollowUp?: boolean;
  panelAnswer?: boolean;
  /** This call settles the turn's last look at the warning signs: the check asks for it now, or the call declares it. */
  lookSettled?: boolean;
  comparison?: RoundComparison;
  fullResearch?: FullResearchState;
}): RoundOutcome<T> {
  // Tool-state limits become caveats at their source in the gate, never work for this turn's round tracker.
  steps = steps.filter(({ deferUntilNextTurn }) => deferUntilNextTurn !== true);
  const previous = options.call.previous;
  const round = Math.min(Math.max(1, (previous?.n ?? 0) + (options.countRound === false ? 0 : 1)), CHECK_ROUND_LIMIT);
  const counts = new Map(previous?.steps ?? []);
  const stuckBefore = new Set(previous?.stuck ?? []);
  const units = options.wholeList === true && steps.length > 0
    ? [{ digest: digestOf(steps[0]!.kind, steps.map(({ text }) => text).join("\n")), steps: [...steps] }]
    : steps.map((step) => ({ digest: digestOf(step.kind, step.text), steps: [step] }));
  const stuckDigests = new Set(stuckBefore);
  const nextCounts = new Map<string, number>();
  const open: T[] = [];
  const stuck: T[] = [];
  for (const { digest, steps: unitSteps } of units) {
    const count = nextCounts.get(digest) ?? Math.min((counts.get(digest) ?? 0) + 1, CHECK_ROUND_LIMIT);
    nextCounts.set(digest, count);
    if (stuckBefore.has(digest) || count >= STUCK_AFTER_ROUNDS) {
      stuckDigests.add(digest);
      stuck.push(...unitSteps.map((step) => ({ ...step, consecutive: count })));
    } else {
      open.push(...unitSteps.map((step) => ({ ...step, consecutive: count })));
    }
  }
  if ((steps.length > 0 && (open.length === 0 || round >= CHECK_ROUND_LIMIT)) ||
      (steps.length > 0 && (previous?.n ?? 0) >= CHECK_ROUND_LIMIT)) {
    const reason = steps.length > 0 && open.length === 0 ? "stuck" : "limit";
    // What the next turn can do: research the check still asks for, and the app's tool list, which the user
    // refreshes. Everything else is what AskRigor could not do this turn: a step that kept coming back, or, at the
    // limit, a declaration, draft or record the AI and the check could not settle in ten rounds.
    const nextTurn = (step: CheckStep, wasStuck: boolean) =>
      step.kind === "tool_list" || (step.kind === "research" && !wasStuck);
    return {
      status: "stopped",
      round,
      reason,
      couldNot: [...stuck.filter((step) => !nextTurn(step, true)), ...open.filter((step) => !nextTurn(step, false))],
      nextTurn: [...stuck.filter((step) => nextTurn(step, true)), ...open.filter((step) => nextTurn(step, false))]
    };
  }
  // A call with no step left is a pass; once one passed, the turn keeps it.
  const passed = previous?.passed === true || steps.length === 0;
  const state: RoundState = {
    v: 2,
    n: round,
    bind: options.bind,
    turn: options.call.turn,
    at: options.now.toISOString(),
    steps: [...nextCounts].slice(0, MAX_TRACKED_STEPS),
    stuck: [...stuckDigests].slice(-MAX_TRACKED_STEPS),
    ...(passed ? { passed: true as const } : {}),
    ...(previous?.skipFollowUp || options.call.skipFollowUp || options.skipFollowUp ? { skipFollowUp: true as const } : {}),
    ...(previous?.panel_answer === true || (options.panelAnswer === true && steps.length === 0)
      ? { panel_answer: true as const } : {}),
    ...(options.comparison === undefined ? {} : { comparison: options.comparison }),
    ...(options.fullResearch === undefined ? {} : { fullResearch: options.fullResearch }),
    ...(previous?.look === true || options.lookSettled === true ? { look: true as const } : {})
  };
  return {
    status: "open", round, open, stuck, token: issueRoundToken(state, options.secret)
  };
}

/** The card-only scope includes every other raw input, the account and the exact latest carried state.
 * The card and separately verified transport tokens may change; nothing else may.
 * Only a keyed digest goes in the round token, never the user's text. */
export function findingsCardRetryScope(raw: unknown, account: string, carry: string, secret: string): string {
  const omit = (value: unknown): Record<string, unknown> => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return {};
    const copy = { ...value as Record<string, unknown> };
    for (const field of ["findings_card", "round_token", "carried_state", "findings_ledger"]) delete copy[field];
    return copy;
  };
  const copy = omit(raw);
  if (copy.later_inputs !== null && typeof copy.later_inputs === "object" && !Array.isArray(copy.later_inputs)) {
    const later = omit(copy.later_inputs);
    if (Object.keys(later).length) copy.later_inputs = later;
    else delete copy.later_inputs;
  }
  return createHmac("sha256", secret).update(stableJson(["findings card retry v1", account, carry, copy]))
    .digest("hex").slice(0, 16);
}

export function markFindingsCardRetry(token: string, scope: string, options: {
  secret: string; bind: string; now: Date;
}): string {
  const prior = readCheckRound(token, options).previous;
  return prior?.passed === true ? issueRoundToken({ ...prior, card_retry: scope }, options.secret) : token;
}

/** The first unmet rule, with every inserted value independently masked. */
export function stoppedCheckBugReport(outcome: Extract<RoundOutcome, { status: "stopped" }>,
  allowed: (value: unknown) => boolean = () => false): string | undefined {
  const first = outcome.couldNot[0];
  if (first === undefined) return undefined;
  const masked = maskedRule(first.rule, allowed);
  // The short offer quotes only the first sentence; the signed report keeps the full masked rule.
  const sentence = masked.split(/(?<=[.!?])\s/u, 1)[0]!;
  const wording = sentence.length > 450 ? sentence.slice(0, 448) + "…." :
    /[.!?]$/u.test(sentence) ? sentence : sentence + ".";
  const more = outcome.couldNot.length - 1;
  return `AskRigor's final check stopped at round ${outcome.round} with this rule still unmet: ${wording}` +
    (more === 0 ? "" : ` There ${more === 1 ? "is" : "are"} ${more} more unmet ${more === 1 ? "step" : "steps"}.`);
}

// The question that follows that report (owner answer 172a, in the words of question 172).
export const STOPPED_CHECK_REPORT_OFFER = "May AskRigor send a bug report about this?";

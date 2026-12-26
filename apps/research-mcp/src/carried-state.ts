import { createHmac, timingSafeEqual } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { z } from "zod";

import { NEXT_STEP_KINDS } from "./next-step-kinds.js";

export const CARRIED_STATE_MAX_CHARACTERS = 48_000;
export const CARRIED_STATE_TOO_LARGE = "This conversation's state is too large to carry to the next final check.";
/** How many note digests a carried state keeps for its turn, the latest ones. */
export const TURN_NOTES_KEPT = 80;
export const openLeadsSchema = z.array(z.object({
  direction: z.enum(["studies", "community"]).default("community"),
  topic: z.string().trim().min(1).max(200),
  why: z.string().trim().min(1).max(500)
}).strict()).max(12);
export const researchPlanSchema = z.object({
  research_target: z.string().trim().min(1).max(5_000),
  open_leads: openLeadsSchema.optional(),
  another_pass_estimate: z.string().trim().min(1).max(200).optional()
}).strict();
export const userObservationSchema = z.object({
  observation: z.string().trim().min(1).max(200).describe("What was used, how and when, and what happened, as a short noun phrase in the user's terms, such as \"a friend's drowsiness after the same product\"."),
  response: z.enum(["effect", "no_effect", "uncertain", "withdrawn"]).describe("effect: something happened; no_effect: an attempt or comparison where nothing happened; uncertain: whoever reported it is no longer sure; withdrawn: whoever reported it took it back."),
  source: z.enum(["user", "someone_else"]).describe("The user's own observation, or one the user reports about someone else.")
}).strict();

/**
 * user_observations' newer form (later_inputs, owner answer 189a): not_tried for a report whose writer never tried
 * what it describes, such as a review of a book whose exercises the reviewer didn't do (5 Nov 2026: runs on #393's to
 * #412's builds marked those uncertain, which says their source is no longer sure).
 */
export const laterUserObservationSchema = userObservationSchema.extend({
  response: z.enum(["effect", "no_effect", "uncertain", "withdrawn", "not_tried"]).describe("effect: something " +
    "happened; no_effect: an attempt or comparison where nothing happened; uncertain: whoever reported it is no " +
    "longer sure; withdrawn: whoever reported it took it back; not_tried: its writer never tried what it describes.")
});

export const carriedStateSchema = z.object({
  v: z.literal(2),
  issued_at: z.iso.datetime(),
  observations: z.array(laterUserObservationSchema).max(30),
  retracted: z.array(z.string().max(200)).max(12),
  primary_outcome: z.string().trim().min(1).max(300).optional(),
  research_plan: researchPlanSchema.optional(),
  rejected: z.array(z.string().trim().min(1).max(120)).max(12),
  named_communities: z.array(z.string().trim().min(1).max(120)).max(8),
  current_turn_named_communities: z.array(z.string().trim().min(1).max(120)).max(8),
  // The last final check's status and the kinds of step it left open (AskRigor#354), so the next check in this
  // conversation knows that an answer given after an earlier turn's check that did not pass went out unchecked.
  // The round token identifies the call's turn; state returned within it preserves its first-turn flag and the
  // earlier turn's open kinds. Tokens without turn fields are read as coming from an earlier turn.
  last_status: z.enum(["ready", "ready_with_limits", "not_ready"]).optional(),
  open_kinds: z.array(z.enum(NEXT_STEP_KINDS)).max(NEXT_STEP_KINDS.length).optional(),
  turn: z.string().regex(/^[0-9a-f]{16}$/u).optional(),
  first_turn: z.boolean().optional(),
  previous_open: z.array(z.enum(NEXT_STEP_KINDS)).max(NEXT_STEP_KINDS.length).optional(),
  // 5 Nov 2026. The places in observations of those a check of turn first declared, which a later check of that turn
  // may reword or drop; the others came from earlier turns. Absent: all came from earlier turns.
  turn_observations: z.array(z.number().int().min(0).max(29)).max(30).optional(),
  // Development trial only: scoped keyed fingerprints and normalized quote lengths, never findings or words.
  work_findings: z.object({
    scope: z.string().regex(/^[0-9a-f]{24}$/u),
    prior: z.array(z.string().regex(/^(?:[0-9a-f]{24}|[0-9]{1,4}:[0-9a-f]{24}:[0-9a-f]{24},[0-9]{1,4}:[0-9a-f]{24}:[0-9a-f]{24})$/u)).max(20),
    current: z.array(z.string().regex(/^(?:[0-9a-f]{24}|[0-9]{1,4}:[0-9a-f]{24}:[0-9a-f]{24},[0-9]{1,4}:[0-9a-f]{24}:[0-9a-f]{24})$/u)).max(5)
  }).strict().optional(),
  // 5 Nov 2026. A digest of each note the checks of turn gave, so a later check of that turn gives each only once.
  turn_notes: z.array(z.string().regex(/^[0-9a-f]{12}$/u)).max(TURN_NOTES_KEPT).optional()
}).strict();
/**
 * The carried state as finalize_research's published output shows it, fixed with the tool list (owner answer 189a):
 * the four responses' description and none of the turn fields of 5 Nov 2026, which the runtime output carries.
 */
export const publishedCarriedStateSchema = carriedStateSchema.omit({ turn_observations: true, turn_notes: true, work_findings: true })
  .extend({ observations: z.array(userObservationSchema).max(30) });
const previousCarriedStateSchema = carriedStateSchema.omit({ current_turn_named_communities: true, work_findings: true })
  .extend({ v: z.literal(1) });
export type CarriedState = z.output<typeof carriedStateSchema>;
type Options = { secret: string };
type Verification = { ok: true; state: CarriedState } |
  { ok: false; reason: "malformed" | "bad_signature" | "unsupported_version" };

function mac(body: string, secret: string, version: 1 | 2): Buffer {
  const key = createHmac("sha256", secret).update(`askrigor carried state v${version}`).digest();
  return createHmac("sha256", key).update(body).digest().subarray(0, 16);
}

/** Stateless conversation state, domain-separated from research receipts. No expiry. */
export function issueCarriedState(state: CarriedState, { secret }: Options): string | undefined {
  const checked = carriedStateSchema.parse(state);
  const retracted = [...checked.retracted];
  for (;;) {
    // Deliberately fixed key order, independent of the caller's object order.
    const ordered: CarriedState = {
      v: 2, issued_at: checked.issued_at, observations: checked.observations, retracted,
      ...(checked.primary_outcome === undefined ? {} : { primary_outcome: checked.primary_outcome }),
      ...(checked.research_plan === undefined ? {} : { research_plan: checked.research_plan }),
      rejected: checked.rejected, named_communities: checked.named_communities,
      current_turn_named_communities: checked.current_turn_named_communities,
      ...(checked.last_status === undefined ? {} : { last_status: checked.last_status }),
      ...(checked.open_kinds === undefined ? {} : { open_kinds: checked.open_kinds }),
      ...(checked.turn === undefined ? {} : { turn: checked.turn }),
      ...(checked.first_turn === undefined ? {} : { first_turn: checked.first_turn }),
      ...(checked.previous_open === undefined ? {} : { previous_open: checked.previous_open }),
      ...(checked.turn_observations === undefined ? {} : { turn_observations: checked.turn_observations }),
      ...(checked.work_findings === undefined ? {} : { work_findings: checked.work_findings }),
      ...(checked.turn_notes === undefined ? {} : { turn_notes: checked.turn_notes })
    };
    const payload = deflateRawSync(Buffer.from(JSON.stringify(ordered))).toString("base64url");
    const body = `cs2~${payload}`;
    const token = `${body}~${mac(body, secret, 2).toString("base64url")}`;
    if (token.length <= CARRIED_STATE_MAX_CHARACTERS) return token;
    // The trial must never displace a retraction.
    if (checked.work_findings !== undefined) {
      delete checked.work_findings;
      continue;
    }
    if (retracted.length === 0) return undefined;
    retracted.shift();
  }
}

export function verifyCarriedState(token: string, { secret }: Options): Verification {
  if (token.length > CARRIED_STATE_MAX_CHARACTERS) return { ok: false, reason: "malformed" };
  const parts = token.split("~");
  if (parts.length !== 3 || !/^cs\d+$/u.test(parts[0]!) ||
      !/^[A-Za-z0-9_-]+$/u.test(parts[1]!) || !/^[A-Za-z0-9_-]{22}$/u.test(parts[2]!)) {
    return { ok: false, reason: "malformed" };
  }
  if (parts[0] !== "cs1" && parts[0] !== "cs2") return { ok: false, reason: "unsupported_version" };
  const version = parts[0] === "cs1" ? 1 : 2;
  const body = `${parts[0]}~${parts[1]}`;
  const signature = Buffer.from(parts[2]!, "base64url");
  if (signature.length !== 16 || signature.toString("base64url") !== parts[2] ||
      !timingSafeEqual(mac(body, secret, version), signature)) return { ok: false, reason: "bad_signature" };
  try {
    const payload = Buffer.from(parts[1]!, "base64url");
    if (payload.toString("base64url") !== parts[1]) return { ok: false, reason: "malformed" };
    const raw: unknown = JSON.parse(inflateRawSync(payload, { maxOutputLength: 256 * 1024 }).toString("utf8"));
    if (typeof raw === "object" && raw !== null && "v" in raw && raw.v !== version) {
      return { ok: false, reason: "unsupported_version" };
    }
    if (version === 1) {
      const parsed = previousCarriedStateSchema.safeParse(raw);
      return parsed.success ? { ok: true, state: { ...parsed.data, v: 2, current_turn_named_communities: [] } }
        : { ok: false, reason: "malformed" };
    }
    const parsed = carriedStateSchema.safeParse(raw);
    return parsed.success ? { ok: true, state: parsed.data } : { ok: false, reason: "malformed" };
  } catch {
    return { ok: false, reason: "malformed" };
  }
}

import { withinDeadline } from "./deadline.js";
import {
  FOLLOW_UP_EFFECTS, FOLLOW_UP_GAPS, type FollowUpSignalStore, type ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { z } from "zod";

export const LEARNING_SETTINGS = "https://askrigor.com/atlas/account#conversation-learning";
export const LEARNING_GUIDANCE = "Automatic follow-up learning is on. " +
  "If a follow-up exposed a gap in this research, recheck it. Ask what was knowable from the opening question or " +
  "evidence available then. Distinguish a real gap from a new request, a personal preference or an unsupported objection. " +
  "In finalize_research send only later_inputs.follow_up = {gap, effect} for the most consequential gap. " +
  "gap: " + Object.keys(FOLLOW_UP_GAPS).join("|") + ". effect: " + Object.keys(FOLLOW_UP_EFFECTS).join("|") + ". " +
  "Omit when nothing changed. No text, identifiers, transcripts or details. For a person declining this turn send " +
  "follow_up: 'off'. Account choice: " + LEARNING_SETTINGS + ".";

/** The flag requests this guide only. No chat content is needed for this operation. */
export const MANUAL_LESSON_GUIDE =
  "Use only the conversation the person selected, in their chat. No example or lesson has been sent. " +
  "Find the turn that most improved the answer to the original question. Check whether the reasoning holds, " +
  "even if the person liked the result. If a new fact, preference or changed goal explains it, say so. " +
  "If the person was mistaken, check whether the explanation could still have prevented confusion. " +
  "Do not invent a lesson. A single verified exception can be valuable. Find the earliest clue, " +
  "the check it suggests and a case where using that check would hurt. Consult the current protocols. " +
  "For a chat without AskRigor, describe what happened as an external observation, never an AskRigor failure. " +
  "Distinguish an untested suggestion from a reproduced failure. Show one general lesson and an invented " +
  "cross-domain example with its negative control, including all fields to be sent. Exclude chat text, quotes, " +
  "identities, personal details, uploads and private facts. Ask if the person wants this exact draft sent for " +
  "private review. Only after explicit approval use submit_lesson_candidate with consent_scope once. " +
  "Never send a transcript, duplicate a bug report or claim a protocol was changed. Report the actual receipt.";

const followUp = z.strictObject({
  gap: z.enum(Object.keys(FOLLOW_UP_GAPS) as (keyof typeof FOLLOW_UP_GAPS)[]),
  effect: z.enum(Object.keys(FOLLOW_UP_EFFECTS) as (keyof typeof FOLLOW_UP_EFFECTS)[]),
});

/** Optional input stays outside research validation. Bad feedback can never block an answer. */
export function splitFollowUp<T extends Record<string, unknown>>(raw: T): { ordinary: T; declaration?: unknown } {
  const envelope = raw.later_inputs;
  // A misplaced off also wins over a conflicting positive pair. Never accept a top-level positive.
  if (Object.hasOwn(raw, "follow_up")) {
    const { follow_up: top, ...rest } = raw;
    const inner = splitFollowUp(rest);
    return { ordinary: inner.ordinary as T, declaration: top === "off" || inner.declaration === "off" ? "off" : null };
  }
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope) || !Object.hasOwn(envelope, "follow_up")) {
    return { ordinary: raw };
  }
  const { follow_up: declaration, ...rest } = envelope as Record<string, unknown>;
  const { later_inputs: _later, ...fields } = raw;
  return { ordinary: (Object.keys(rest).length ? { ...fields, later_inputs: rest } : fields) as T, declaration };
}

/** Keep even rejected feedback out of both optional history projections. Never alter the dispatched call. */
export function withoutFollowUpForLogs(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const { ordinary } = splitFollowUp(value as Record<string, unknown>);
  if (typeof ordinary.later_inputs !== "string") return ordinary;
  // Invalid envelopes are not a supported way of sending feedback.
  const { later_inputs: _malformed, ...rest } = ordinary;
  return rest;
}

const PROPOSE = " A single well-founded exception deserves review. If the check could help in another field, " +
  "show a short general lesson with a fictional example and a case where it should be skipped. " +
  "Only after the person approves that exact wording, submit one screened lesson with submit_lesson_candidate. " +
  "Do not duplicate an existing report.";

export async function noteFollowUp(input: {
  store: FollowUpSignalStore | undefined;
  access: Pick<ResearchContributorAccessService, "conversationLearningEnabled"> | undefined;
  account: { accountKey: string; mode: string } | undefined;
  declaration: unknown;
  reportOffered: boolean;
}): Promise<string | undefined> {
  const { store, access, account, declaration, reportOffered } = input;
  if (!store || !access || account?.mode !== "FREE_CONTRIBUTOR" || declaration === "off" || declaration === undefined) return;
  // Require an explicit pair from the caller on a passing check. A correction or a
  // second message alone is not consent or a claim about the nature of the gap.
  const parsed = followUp.safeParse(declaration);
  const enabled = await withinDeadline(access.conversationLearningEnabled(account.accountKey)
    .catch(() => false), 350, false);
  if (!enabled) return;
  if (!parsed.success) return "No follow-up counted. Only the two named categories are accepted. No retry needed.";
  const { gap, effect } = parsed.data;
  const recorded = await withinDeadline(store.record(account.accountKey, { gap, effect })
    .catch(() => undefined), 400, undefined);
  if (recorded === false) return;
  const status = recorded ? "Follow-up counted by category only. No lesson was submitted or rule changed."
    : "Could not confirm the optional follow-up count. Do not retry or delay the answer.";
  return status + (reportOffered ? "" : PROPOSE);
}

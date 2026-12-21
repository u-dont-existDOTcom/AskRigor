import { FOLLOW_UP_EXAMPLE, screenFollowUpLesson } from "./lessons/follow-up-screen.js";
import { withinDeadline } from "./deadline.js";
import {
  FOLLOW_UP_EFFECTS, FOLLOW_UP_GAPS, type FollowUpSignalStore, type ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { z } from "zod";

export const LEARNING_SETTINGS = "https://askrigor.com/atlas/account#conversation-learning";
export const LEARNING_GUIDANCE = "Automatic follow-up learning is on. " +
  "If a follow-up exposed a gap in this research, recheck it. Ask what was knowable from the opening question or " +
  "evidence available then. Distinguish a real gap from a new request, a personal preference or an unsupported objection. " +
  "First distinguish a missing rule from an existing rule that was not selected, was not delivered, or was not applied. " +
  "In finalize_research send only later_inputs.follow_up = {gap, effect} for the most consequential gap. " +
  "gap: " + Object.keys(FOLLOW_UP_GAPS).join("|") + ". effect: " + Object.keys(FOLLOW_UP_EFFECTS).join("|") + ". " +
  "Omit when nothing changed. Never send chat text, identifiers, transcripts or private facts. If the person declines for this turn, " +
  "send later_inputs.follow_up = 'off' on every attempt, including retries after invalid input. " +
  "Use the latest round_token on each retry. Account choice: " + LEARNING_SETTINGS + ".";

export const SUGGESTION_GUIDANCE =
  " If the gap is useful beyond this question, also include candidate inside follow_up, even for a single exception. " +
  "If an existing rule already covers the gap, prefer fixing its selection or application over adding another rule. " +
  "Write a general check that the opening question could have triggered, a wholly invented example in a different " +
  "field, and a case to skip. Only common English method words, no names, numbers, quotes or specifics. " +
  "One short sentence per field, up to 180 characters. Start with Check, Compare or Verify and Skip when. " +
  "Prefer simple words about counts, samples, records, visits, sales, trips or items. Example form only, never copy it: " +
  JSON.stringify(FOLLOW_UP_EXAMPLE) + ". Begin the example with A fictional library, garden, shop, bus, school, " +
  "park, factory or warehouse. If unsure send only the categories. Never submit the same lesson twice.";

export const COUNTS_GUIDANCE = " Categories only. Do not send a candidate or any wording.";

/** The flag requests this guide only. No chat content is needed for this operation. */
export const MANUAL_LESSON_GUIDE =
  "Use only the conversation the person selected, in their chat. No example or lesson has been sent. " +
  "Find the turn that most improved the answer to the original question. Check whether the reasoning holds, " +
  "even if the person liked the result. If a new fact, preference or changed goal explains it, say so. " +
  "If the person was mistaken, check whether the explanation could still have prevented confusion. " +
  "Do not invent a lesson. A single verified exception can be valuable. Find the earliest clue, " +
  "the check it suggests and a case where using that check would hurt. Consult the current protocols. " +
  "Distinguish a missing rule from one that was not selected, was not delivered, or was not applied. Prefer fixing selection or application if the rule already exists. " +
  "For a chat without AskRigor, describe what happened as an external observation, never an AskRigor failure. " +
  "Distinguish an untested suggestion from a reproduced failure. Show one general lesson and an invented " +
  "cross-domain example with its negative control, including all fields to be sent. Exclude chat text, quotes, " +
  "identities, personal details, uploads and private facts. Ask if the person wants this exact draft sent for " +
  "private review. Only after explicit approval use submit_lesson_candidate with consent_scope once. " +
  "Never send a transcript, duplicate a bug report or claim a protocol was changed. Report the actual receipt.";

const followUp = z.strictObject({
  candidate: z.unknown().optional(),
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

function withoutLearningFields(fields: Record<string, unknown>): Record<string, unknown> {
  if (!Object.hasOwn(fields, "follow_up") && !Object.hasOwn(fields, "learn_from_conversation")) return fields;
  const { follow_up: _signal, learn_from_conversation: _manual, ...ordinary } = fields;
  return ordinary;
}

/** Keep even rejected feedback out of both optional histories, including on a wrong tool.
 * Only the argument envelope and later_inputs reserve these names. A study's follow_up is its duration. */
export function withoutFollowUpForLogs(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const ordinary = withoutLearningFields(value as Record<string, unknown>);
  const later = ordinary.later_inputs;
  if (typeof later !== "string" && (!later || typeof later !== "object")) return ordinary;
  const { later_inputs: _envelope, ...rest } = ordinary;
  if (typeof later === "string" || Array.isArray(later)) return rest;
  // A second envelope is invalid. Drop it whole, without inspecting or copying any of its contents.
  const clean = withoutLearningFields(later as Record<string, unknown>);
  if (clean === later && !Object.hasOwn(clean, "later_inputs")) return ordinary;
  const { later_inputs: _malformed, ...fields } = clean;
  return Object.keys(fields).length ? { ...rest, later_inputs: fields } : rest;
}

const PROPOSE = " A single well-founded exception deserves review. If the check could help in another field, " +
  "show a short general lesson with a fictional example and a case where it should be skipped. " +
  "Only after the person approves that exact wording, submit one screened lesson with submit_lesson_candidate. " +
  "Do not duplicate an existing report.";

export async function noteFollowUp(input: {
  store: FollowUpSignalStore | undefined;
  access: Pick<ResearchContributorAccessService, "conversationLearningEnabled"> &
    Partial<Pick<ResearchContributorAccessService, "storedResearchPrivacy">> | undefined;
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
  // The caller can be out of date. Keep rejected words away from the database, including its query parameters.
  const level = parsed.data.candidate === undefined || reportOffered || !access.storedResearchPrivacy
    ? undefined : await withinDeadline(access.storedResearchPrivacy(account.accountKey).catch(() => undefined), 250, undefined);
  const candidate = level === "balanced" || level === "personalized"
    ? screenFollowUpLesson(parsed.data.candidate) : undefined;
  const recorded = await withinDeadline(store.record(account.accountKey, { gap, effect, ...(candidate ? { candidate } : {}) })
    .catch(() => undefined), 400, undefined);
  if (recorded === false) return;
  if (recorded === undefined) return "Could not confirm the optional follow-up count. Do not retry or delay the answer.";
  if (recorded === "lesson") return "A screened follow-up suggestion was saved privately for review. No rule changed. Do not submit it again.";
  const status = "Follow-up counted by category only. No lesson was submitted or rule changed.";
  return status + (reportOffered || candidate ? "" : PROPOSE);
}

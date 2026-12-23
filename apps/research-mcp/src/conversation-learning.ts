import { FOLLOW_UP_EXAMPLE, screenFollowUpLesson } from "./lessons/follow-up-screen.js";
import { withinDeadline } from "./deadline.js";
import { PASSING_NOTES_HEADING, REPEAT_PASS_NOTES_HEADING } from "./final-check-messages.js";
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
  "Omit when nothing changed. Never send chat text, identifiers, transcripts or private facts. If the person declines for this turn, " +
  "send later_inputs.follow_up = 'off' on every attempt, including retries after invalid input. " +
  "Use the latest round_token on each retry. Account choice: " + LEARNING_SETTINGS + ".";

export const SUGGESTION_GUIDANCE =
  " If the gap is useful beyond this question, also include candidate inside follow_up, even for a single exception. " +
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

const INVALID_SIGNAL = "No follow-up counted. Only the two named categories are accepted. No retry needed.";
const UNCONFIRMED_SIGNAL = "Could not confirm the optional follow-up count. Do not retry or delay the answer.";
const SAVED_SUGGESTION = "A screened follow-up suggestion was saved privately for review. No rule changed. Do not submit it again.";
const COUNTED_SIGNAL = "Follow-up counted by category only. No lesson was submitted or rule changed.";
const privateNotes = new Set([INVALID_SIGNAL, UNCONFIRMED_SIGNAL, SAVED_SUGGESTION, COUNTED_SIGNAL, COUNTED_SIGNAL + PROPOSE]);
const notesHeadings = new Set(["Notes about the call:", PASSING_NOTES_HEADING, REPEAT_PASS_NOTES_HEADING]);

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Project the account-linked logging copy only. Match our own generated receipts exactly, not the meaning of arbitrary notes.
 * Keep ordinary notes, the result, and the text client's JSON mirror consistent. The original response must still acknowledge
 * the contribution to its caller, while neither history retains an account-linked indication of a contribution. */
export function withoutFollowUpNotesForLogs(value: unknown): unknown {
  if (!object(value) || !object(value.structuredContent)) return value;
  const structured = value.structuredContent;
  if (!Array.isArray(structured.notes)) return value;
  const removed = new Set(structured.notes.filter((note): note is string => typeof note === "string" && privateNotes.has(note)));
  if (removed.size === 0) return value;
  const ordinary = structured.notes.filter(note => !removed.has(note));
  const { notes: _notes, ...rest } = structured;
  const clean = ordinary.length ? { ...rest, notes: ordinary } : rest;
  const mirror = JSON.stringify(structured);
  const content = Array.isArray(value.content) ? value.content.map(block => {
    if (!object(block) || block.type !== "text" || typeof block.text !== "string") return block;
    if (block.text === mirror) return { ...block, text: JSON.stringify(clean) };
    const lines = block.text.split("\n");
    const text = lines.filter(line => ![...removed].some(note => line === "- " + note) &&
      (ordinary.length > 0 || !notesHeadings.has(line))).join("\n");
    return { ...block, text };
  }) : value.content;
  return { ...value, structuredContent: clean, content };
}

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
  if (!parsed.success) return INVALID_SIGNAL;
  const { gap, effect } = parsed.data;
  // The caller can be out of date. Keep rejected words away from the database, including its query parameters.
  const suggestionEnabled = async () => {
    const level = access.storedResearchPrivacy === undefined ? undefined
      : await withinDeadline(access.storedResearchPrivacy(account.accountKey).catch(() => undefined), 250, undefined);
    return level === "balanced" || level === "personalized";
  };
  const candidate = parsed.data.candidate !== undefined && !reportOffered && await suggestionEnabled()
    ? screenFollowUpLesson(parsed.data.candidate) : undefined;
  const recorded = await withinDeadline(store.record(account.accountKey, { gap, effect, ...(candidate ? { candidate } : {}) })
    .catch(() => undefined), 400, undefined);
  if (recorded === false) return;
  if (recorded === undefined) return UNCONFIRMED_SIGNAL;
  if (recorded === "lesson") return SAVED_SUGGESTION;
  // The count can complete after the privacy preference changes. Ask for wording only after a fresh
  // suggestion-enabled read; an unavailable level never licenses a prompt.
  return COUNTED_SIGNAL + (reportOffered || candidate || !await suggestionEnabled() ? "" : PROPOSE);
}

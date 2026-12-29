import { loadProtocol, protocolRuleMenu } from "@askrigor/protocol";
import { withinDeadline } from "./deadline.js";
import { PASSING_NOTES_HEADING, REPEAT_PASS_NOTES_HEADING } from "./final-check-messages.js";
import {
  FOLLOW_UP_EFFECTS, FOLLOW_UP_GAPS, FOLLOW_UP_REASONS, validFollowUpRule, type FollowUpSignalStore, type ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { z } from "zod";

export const LEARNING_SETTINGS = "https://askrigor.com/atlas/account#conversation-learning";
export const LEARNING_GUIDANCE = "Automatic follow-up learning is on. " +
  "If a follow-up exposed a gap in this research, recheck it. Ask what was knowable from the opening question or " +
  "evidence available then. Distinguish a real gap from a new request, a personal preference or an unsupported objection. " +
  "Using only available receipts and the applicable protocol, distinguish no relevant rule, a rule not selected, selected but not received, received but not followed, and unknown when the receipts or answer cannot establish this. Do not infer delivery from selection. " +
  "In finalize_research send only later_inputs.follow_up = {gap, effect} for the most consequential gap. " +
  "gap: " + Object.keys(FOLLOW_UP_GAPS).join("|") + ". effect: " + Object.keys(FOLLOW_UP_EFFECTS).join("|") + ". " +
  "Omit when nothing changed. Never send chat text, identifiers, transcripts or private facts. If the person declines for this turn, " +
  "send later_inputs.follow_up = 'off' on every attempt, including retries after invalid input. " +
  "Use the latest round_token on each retry. Account choice: " + LEARNING_SETTINGS + ".";

export const RULE_DETAILS_GUIDANCE =
  ' Only after giving the original answer and finding that a follow-up really changed it, load the complete names-only lists with load_protocol(section: "rules") for hrp and universal; send rule and reason inside follow_up only if both full lists are in this chat, otherwise send just gap and effect, which is a complete contribution. ' +
  "rule is the exact name of an existing rule from the live protocol, or no_rule. " +
  "reason: " + Object.keys(FOLLOW_UP_REASONS).join("|") + ". Use no_rule with no_rule or unknown; if a relevant rule is known, name it. " +
  "Do not send any wording, example or proposed rule. A new general lesson requires the person's approval of its exact words on the separate manual route.";

export const COUNTS_GUIDANCE = " Categories only. Do not send rule details or any wording.";

/** Read the exact current menu names, not a separately maintained word list. */
export async function liveFollowUpRuleNames(): Promise<ReadonlySet<string>> {
  const texts = await Promise.all([loadProtocol("hrp"), loadProtocol("universal")]);
  return new Set(texts.flatMap(text => [...protocolRuleMenu(text).values()].flat()));
}

/** The flag requests this guide only. No chat content is needed for this operation. */
export const MANUAL_LESSON_GUIDE =
  "Use only the conversation the person selected, in their chat. No example or lesson has been sent. " +
  "Find the turn that most improved the answer to the original question. Check whether the reasoning holds, " +
  "even if the person liked the result. If a new fact, preference or changed goal explains it, say so. " +
  "If the person was mistaken, check whether the explanation could still have prevented confusion. " +
  "Do not invent a lesson. A single verified exception can be valuable. Find the earliest clue, " +
  "the check it suggests and a case where using that check would hurt. Consult the current protocols. Distinguish no relevant rule, a rule not selected, selected but not received, received but not followed, and unknown when evidence is missing. Do not infer delivery from selection. " +
  "For a chat without AskRigor, describe what happened as an external observation, never an AskRigor failure. " +
  "Distinguish an untested suggestion from a reproduced failure. Show one general lesson and an invented " +
  "cross-domain example with its negative control, including all fields to be sent. Exclude chat text, quotes, " +
  "identities, personal details, uploads and private facts. Ask if the person wants this exact draft sent for " +
  "private review. Only after explicit approval use submit_lesson_candidate with consent_scope once. " +
  "Never send a transcript, duplicate a bug report or claim a protocol was changed. Report the actual receipt.";

const followUp = z.strictObject({
  rule: z.unknown().optional(),
  reason: z.unknown().optional(),
  candidate: z.unknown().optional(), // discard an obsolete draft declaration, never store it
  gap: z.enum(Object.keys(FOLLOW_UP_GAPS) as (keyof typeof FOLLOW_UP_GAPS)[]),
  effect: z.enum(Object.keys(FOLLOW_UP_EFFECTS) as (keyof typeof FOLLOW_UP_EFFECTS)[]),
});

/** Optional input stays outside research validation. Bad feedback can never block an answer. */
export function splitFollowUp<T extends Record<string, unknown>>(raw: T): { ordinary: T; declaration?: unknown } {
  let envelope = raw.later_inputs;
  if (typeof envelope === "string") {
    try { envelope = JSON.parse(envelope); } catch { return { ordinary: raw }; }
  }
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


const INVALID_SIGNAL = "No follow-up counted. The gap and effect must use the named categories. No retry needed.";
const UNCONFIRMED_SIGNAL = "Could not confirm the optional follow-up count. Do not retry or delay the answer.";
const SAVED_RULE_DETAIL = "Follow-up counted with the rule and reason privately for review. No rule changed.";
const COUNTED_SIGNAL = "Follow-up counted by category only. No rule changed.";
const INVALID_DETAIL = COUNTED_SIGNAL + " Rule details were incomplete, unavailable or not from the closed lists.";
const privateNotes = new Set([INVALID_SIGNAL, UNCONFIRMED_SIGNAL, SAVED_RULE_DETAIL, COUNTED_SIGNAL, INVALID_DETAIL]);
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
}): Promise<string | undefined> {
  const { store, access, account, declaration } = input;
  if (!store || !access || account?.mode !== "FREE_CONTRIBUTOR" || declaration === "off" || declaration === undefined) return;
  // Require an explicit pair from the caller on a passing check. A correction or a
  // second message alone is not consent or a claim about the nature of the gap.
  const parsed = followUp.safeParse(declaration);
  const enabled = await withinDeadline(access.conversationLearningEnabled(account.accountKey)
    .catch(() => false), 350, false);
  if (!enabled) return;
  if (!parsed.success) return INVALID_SIGNAL;
  const { gap, effect } = parsed.data;
  const { rule, reason } = parsed.data;
  const level = access.storedResearchPrivacy === undefined ? undefined
    : await withinDeadline(access.storedResearchPrivacy(account.accountKey).catch(() => undefined), 250, undefined);
  const detailed = level === "balanced" || level === "personalized";
  const names = detailed && (rule !== undefined || reason !== undefined)
    ? await withinDeadline(liveFollowUpRuleNames().catch(() => undefined), 250, undefined) : undefined;
  const detail = names ? validFollowUpRule(rule, reason, names) : undefined;
  const recorded = await withinDeadline(store.record(account.accountKey, { gap, effect, ...(detail ?? {}) })
    .catch(() => undefined), 400, undefined);
  if (recorded === false) return;
  if (recorded === undefined) return UNCONFIRMED_SIGNAL;
  if (recorded === "rule_detail") return SAVED_RULE_DETAIL;
  return detailed && (rule !== undefined || reason !== undefined) && !detail ? INVALID_DETAIL : COUNTED_SIGNAL;
}

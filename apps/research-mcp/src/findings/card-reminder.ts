import { officialWarningsEnabledFromEnv } from "../config.js";
import { containsSecretLikeData } from "../lessons/privacy-screen.js";
import { ambiguousCountOnly, terminalFindingsPrivacyReason } from "./text-screen.js";
import { cardTexts, OFFICIAL_WARNINGS_REQUEST, screenFindingsText, type FindingsCard, type FindingsPrivacyProblem } from "./card.js";

/**
 * AskRigor#475 (the owner's report, 15 Nov 2026): a serious-adverse-event imbalance from a randomized trial and a forum
 * safety report reached the Atlas only after the owner asked "did you put this in the Atlas?". The save path worked; the
 * card was never sent. The final check asks a free contributor's research for its card only in a note (the "Give
 * findings_card with answer_draft" declaration), and under a passing check the notes' heading says a note asking for an
 * input "is for a later answer and needs no new check in this turn"; a passing check with no card then said nothing
 * more (register-tools.ts gave an absent card no words). So the card was put off to a later answer that never came.
 *
 * This reminder is the contained fix, outside the final check's own rules: when a free contributor's check passes for
 * the first time in the turn, card saving is on, no card came with the call, and the check asked for one,
 * the result says, in its text and in findings_card.problems (which an app reading only the structured content shows
 * too), that the card belongs to this answer, and that harms and safety signals count. It changes nothing a person is
 * asked to agree to: the free notice already says a free contributor's findings cards are saved and published. A paid
 * private answer, a call marked findings_save "off", a dev account with card saving off and a repeat pass get none.
 *
 * Whether the check asked is its own fact (findingsCardRequested), not read from the notes shown (Codex's review of
 * 17 Nov 2026, finding 5): a check that did not pass gave the request, so the turn's first pass left it out of its
 * notes as already given, and a reminder reading the notes said nothing.
 */

/** How the final check's note asking a free contributor's research for its card starts (research-finalization-gate.ts). */
export const FINDINGS_CARD_REQUEST_START = "Give findings_card with answer_draft: this account's research is saved";

export const FILE_ONLY_FINDINGS_GUIDANCE = "Leave out any finding that rests only on the file the person gave you, even if it decides the answer.";

export const FINDINGS_CARD_REMINDER = "This check passed with no findings_card, though this account's research is " +
  "saved to AskRigor's findings library: the card belongs to this answer, not a later one. Before giving the answer, " +
  "call finalize_research once more in this turn with the same answer_draft, carried_state and round_token, and " +
  "later_inputs.findings_card holding the answer's findings that a plain web search of the problem wouldn't give. " +
  "Harms and safety signals the research found count, even outside the question asked (an adverse-event imbalance " +
  "in a trial, say), and so does a finding resting on forum reports alone, given in forum_signal with its certainty " +
  "and each person counted once. Within the card's five-finding limit, keep the answer's decision-changing primary " +
  "result as well as distinct secondary results, including uncertain unintended effects, with their actual comparator, " +
  "certainty and reading depth. Send no card only when no finding qualifies, or when the person asked not to save " +
  "their findings.";

export const FINDINGS_CARD_RETRY = "The answer passed, but the findings card did not. Before giving the answer, " +
  "call finalize_research once more in this turn, with the same answer_draft, receipts and other inputs, the latest " +
  "carried_state and round_token, and the corrected whole card in later_inputs.findings_card. This is a card-only retry, " +
  "not a new answer-check round. Use the field-specific problems; never invent evidence, change the checked answer " +
  "to fit the card, or disguise private material. Leave private material out. If the card still fails, stop: do not call again for the card. " +
  "These are internal library instructions, not words for the person's answer.";

export const LIBRARY_HOUSEKEEPING_GUIDANCE = "AskRigor's library housekeeping is for the caller, not the person's answer or its limits. " +
  "Do not report a missing research map, card-shape refusal or the mechanics of filing. " +
  "If the person explicitly asked for or agreed to a save that did not succeed, tell them truthfully what was not saved. " +
  "Never claim a save succeeded without confirmation.";

export const FINDINGS_CARD_RETRY_END = "No further findings-card retry in this turn. Give the checked answer. " +
  LIBRARY_HOUSEKEEPING_GUIDANCE;

/** A URL mistakenly placed in identifier is a field-location problem, not a license to file private links.
 * The exact public read, URL and receipt still have to pass the record's ordinary checks. */
export function recordIdentifierLinkProblem(card: FindingsCard, problem: FindingsPrivacyProblem): boolean {
  if (problem.reasonCode !== "unsafe_url") return false;
  const at = /^findings\[(\d+)\]\.record_citations\[(\d+)\]\.identifier$/u.exec(problem.field);
  if (!at) return false;
  const record = card.findings[Number(at[1])]?.record_citations?.[Number(at[2])];
  return record !== undefined && publicPageShape(record.identifier);
}

function publicPageShape(value: string): boolean {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash &&
      !containsSecretLikeData(value) && !/@/u.test(value);
  } catch { return false; }
}

export function invalidSourceIsPrivate(value: string): boolean {
  return !publicPageShape(value) && screenFindingsText(value) !== undefined;
}

export const PRIVACY_OMISSION_GUIDANCE = "If a correction is invited, leave that detail out, or leave out the field if it isn't required; " +
  "don't spell the detail in another way. Never reword an exact quotation: choose another exact supporting sentence, or omit the quotation or the finding.";

export const TERMINAL_PRIVACY_GUIDANCE = "Do not resubmit this card in this turn.";

// Advice only: never an exception to the screen or permission to re-express a contact.
export const STUDY_FIGURE_GUIDANCE = "Only for study figures checked against their public source, preserve meaning, value, units and precision. " +
  "Group counts as usual for the answer's language; if refused, use apostrophes as thousands separators or exact place-value words. " +
  "Write range separators as words. Resubmit the whole field. Omit contacts and private details; never rewrite them. " +
  "Keep quotations verbatim and identifier digits unchanged. If still refused, hold.";

export const COUNT_FORM_GUIDANCE = "For a verified rounded count, write its own exact value in place-value words. " + STUDY_FIGURE_GUIDANCE;

export function cardAmbiguousCountProblem(card: FindingsCard, problem: FindingsPrivacyProblem): boolean {
  if (problem.reasonCode !== "direct_identifier" || problem.field.includes(".record_citations[")) return false;
  const value = cardTexts(card).find(([field]) => field === problem.field)?.[1];
  return value !== undefined && ambiguousCountOnly(value, problem.field);
}

/**
 * A privacy refusal gets the same removal-only retry as a shape refusal, except a key or explicit instruction-override
 * text. Check all strings even if a field's first diagnostic was different, and even in a malformed card.
 * Nothing from this walk is retained or returned.
 */
export function cardHasTerminalPrivacyRefusal(raw: unknown): boolean {
  const pending: unknown[] = [raw];
  while (pending.length > 0) {
    const value = pending.pop();
    if (typeof value === "string" && terminalFindingsPrivacyReason(value) !== undefined) return true;
    if (value !== null && typeof value === "object") for (const child of Object.values(value)) pending.push(child);
  }
  return false;
}

export interface FindingsCardReminderInput {
  /** The final check's findings mode for the account: "save" for a free contributor whose library is open. */
  findings: "closed" | "private" | "save" | "offer";
  /** Card saving is on for the account (a dev account can switch it off) and the call didn't mark findings_save off. */
  savingOn: boolean;
  status: string;
  cardStatus: string;
  turnAlreadyPassed: boolean;
  /** The check asked for a card and none came (findingsCardRequested), whether or not its notes show the request. */
  cardRequested: boolean;
  fileReadingDeclared?: boolean;
  /** A rejected card can be corrected once unless a key or explicit instruction-override text makes it terminal. */
  repairableRefusal?: boolean;
}

/** The reminder for a first pass that a free contributor's card should have come with, or undefined. */
export function findingsCardReminder(input: FindingsCardReminderInput): string | undefined {
  const passed = input.status === "ready" || input.status === "ready_with_limits";
  if (input.findings !== "save" || !input.savingOn || !passed || input.turnAlreadyPassed) return undefined;
  if (input.cardStatus === "absent" && input.cardRequested) return FINDINGS_CARD_REMINDER +
    (officialWarningsEnabledFromEnv() ? " " + OFFICIAL_WARNINGS_REQUEST : "") +
    (input.fileReadingDeclared ? " " + FILE_ONLY_FINDINGS_GUIDANCE : "");
  if (input.cardStatus === "rejected" && input.repairableRefusal) return FINDINGS_CARD_RETRY;
  return undefined;
}

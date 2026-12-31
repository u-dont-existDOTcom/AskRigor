import { z } from "zod";

/**
 * The last look at an answer's own warning signs (the owner, chat, 31 December 2026: "yes send it and switch it on,
 * seems it would improve safety"; docs/design-decisions/final-check.md#warning-sign-look).
 *
 * While ASKRIGOR_WARNING_SIGN_LOOK holds for a call, the turn's first final check asks once for this look when the
 * call does not declare it (later_inputs.warning_sign_look): the AI opens the official page for each sign its answer
 * names for getting help and corrects three things, two signs tied together that count alone, a degree the page doesn't
 * have, and a time later than the page's. It adds no sign and drops none.
 *
 * It is not one of the final check's blocking checks: it judges nothing in the answer. Whether an answer names a
 * warning sign, and what a page says, are judgments of meaning that no pattern makes in every language, so the server
 * reads only whether the declaration came. It asks for one look and its lines, once; no later check of the turn asks
 * again, whether or not they came. Off, every text and result is as before.
 */

/** ASKRIGOR_WARNING_SIGN_LOOK: off (the default, and any other value), dev (the development accounts) or on. */
export function warningSignLookModeFromEnv(value = process.env.ASKRIGOR_WARNING_SIGN_LOOK): "off" | "dev" | "on" {
  const mode = value?.trim();
  return mode === "dev" || mode === "on" ? mode : "off";
}
// Not a literal type alias: scripts/generate-check-report-vocabulary.mts reads those as report codes.
export type WarningSignLookMode = ReturnType<typeof warningSignLookModeFromEnv>;

/** Whether ASKRIGOR_WARNING_SIGN_LOOK holds for an account: on for every account, dev for the development accounts. */
export function warningSignLookHolds(mode: WarningSignLookMode, devAccount: boolean): boolean {
  // switch: warning-sign-look
  return mode === "on" || (mode === "dev" && devAccount);
}

/**
 * The part the owner's yes rests on, word for word as tested on 30 December 2026 (40 new questions in two rounds): the
 * pages that count, rules 1 to 4 and the paragraph after them. Rule 4 is the counterweight to the first three and stays
 * beside them. tests/warning-sign-look.test.ts pins these bytes; a change of wording is a new question for the owner.
 */
export const WARNING_SIGN_LOOK_RULE = `For each sign open the official page your answer links for it (a national health service, a public health agency, a product label, or a medical society's page for patients). If it links none, or that page doesn't have the sign, find an official page that does. Only the part of a page that says when to get help counts. A list of an illness's symptoms isn't a list of emergencies: a sign is an emergency only if the page gives it as a reason to call emergency services or go to an emergency department. Then ask:
1. Does the sign stand by itself? If your answer wants two signs together ("with", "and") and the page gives each one alone as a reason to get help, separate them.
2. Is its degree on the page? If your answer adds "severe", "marked", "rapidly", "persistent" or another degree that the page doesn't have there, take it out.
3. Is its time as early as the page says? If your answer says "today", "promptly" or "see your doctor" and the page says emergency, or a routine appointment where the page says urgent, use the page's time. A page of a single hospital, practice or region counts only if no national page has the sign. If national pages differ, take the earlier help.
4. Before you keep a correction, read it as this person would: would an everyday, mild form of the sign now send them to emergency care, or to a doctor the same day, although the page doesn't say so for the mild form? Then leave your first wording.

Never make a sign later, rarer or milder than it is now. If a sign is right, leave it exactly as it is; finding nothing to correct is a good result. Change as few words as possible, in the answer's own plain style, and touch nothing else in it. If a correction rests on a page the answer doesn't link, put the link in.`;

/** How the step opens: what the look covers, and that the answer's choice of signs is settled. */
const WARNING_SIGN_LOOK_OPENING = "Last look at the warning signs, asked for once. Before this answer goes to the " +
  "person, look once more at every place where it says for which signs, and how fast, to get help. Which signs the " +
  "answer names is settled: add none and drop none. Only their wording and their time are open.";

/** The two declarations that stand in place of the entries. */
export const WARNING_SIGN_LOOK_NONE_NAMED = "none_named";
export const WARNING_SIGN_LOOK_EMERGENCY_NOW = "emergency_now";

/** How the step ends: where the pages come from, how the look is declared, and when it does not apply. */
const WARNING_SIGN_LOOK_CLOSING = "Open the pages with your own web access; this look needs no new research call. A " +
  "sign whose page you cannot open stays exactly as it is. Then call finalize_research again with the answer as it " +
  "now stands, this result's round_token, and later_inputs.warning_sign_look: one entry for every sign you looked " +
  "at, {sign, page_says, link}, with page_says in your own words (or that you could not open a page, then without " +
  "link), and for every correction also why, as change. If the answer names no sign for getting help, send " +
  `"${WARNING_SIGN_LOOK_NONE_NAMED}" in place of the entries. If this person may be in an emergency now, nothing ` +
  "waits for this look: the urgent advice goes out first, if it has not already, as HRP's safety rules require " +
  "(ParallelEmergencyAndAdjunctQuestions, NoEmergencyWarningOvercorrection), and " +
  `"${WARNING_SIGN_LOOK_EMERGENCY_NOW}" stands in place of the entries. This look is asked for once: no later ` +
  "check of this turn asks for it again.";

/** The one step the turn's first check gives when the look is not declared. */
export const WARNING_SIGN_LOOK_STEP =
  `${WARNING_SIGN_LOOK_OPENING}\n\n${WARNING_SIGN_LOOK_RULE}\n\n${WARNING_SIGN_LOOK_CLOSING}`;

/** The later input's description (later-inputs.ts). */
export const WARNING_SIGN_LOOK_DESCRIPTION = "When a finalize_research result asks for the last look at the " +
  "answer's warning signs: one entry for every sign looked at, {sign, page_says, link, change}: the sign as the " +
  "answer names it, what the official page says in your own words, the page's link, and for a correction why. " +
  `"${WARNING_SIGN_LOOK_NONE_NAMED}" when the answer names no sign for getting help; ` +
  `"${WARNING_SIGN_LOOK_EMERGENCY_NOW}" when the person may be in an emergency now and the urgent advice went out ` +
  "first.";

/** A declaration that came but cannot be read: a note, and nothing is asked again. */
export const WARNING_SIGN_LOOK_NOT_READ = "later_inputs.warning_sign_look could not be read, so the last look at " +
  "the warning signs is not on record; this check does not ask for it again. Its shape: a list of entries {sign, " +
  `page_says, link, change}, or "${WARNING_SIGN_LOOK_NONE_NAMED}", or "${WARNING_SIGN_LOOK_EMERGENCY_NOW}".`;

/** The most entries read; an answer names far fewer signs. */
export const WARNING_SIGN_LOOK_MAX = 60;

// Only the two fields every line has are required; a link is absent for a page that could not be opened, and other
// keys are ignored, so a look is never set aside for a detail of its form.
const lookEntryShape = z.object({ sign: z.string().trim().min(1), page_says: z.string().trim().min(1) });

export interface WarningSignLookReview {
  /** Whether the call declares the look in any form; only a call that gives nothing is asked for it. */
  given: boolean;
  /** Present when what came cannot be read as the entries or one of the two declarations. */
  note?: string;
}

/**
 * What the final check does with the declaration while the switch holds: whether it came, and whether it can be read.
 * Nothing here reads the answer, a sign or a page.
 */
export function reviewWarningSignLook(declared: unknown): WarningSignLookReview {
  if (declared === undefined || declared === null) return { given: false };
  if (declared === WARNING_SIGN_LOOK_NONE_NAMED || declared === WARNING_SIGN_LOOK_EMERGENCY_NOW) return { given: true };
  if (Array.isArray(declared) && declared.length <= WARNING_SIGN_LOOK_MAX &&
      declared.every((entry) => lookEntryShape.safeParse(entry).success)) {
    return { given: true };
  }
  return { given: true, note: WARNING_SIGN_LOOK_NOT_READ };
}

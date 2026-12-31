import { z } from "zod";

import { OWN_READING_LIST } from "./source-reading.js";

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
 * again, whether or not they came. Where the switch does not hold for a call, the field is taken out before anything
 * reads the call (withoutWarningSignLook), so every text and result is as before.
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

/**
 * How the step opens: that it is no eighth check and is asked once of every answer, that an emergency comes first,
 * what the look covers, and that the answer's choice of signs is settled (the last two sentences are the tested
 * message's own). The reviews of 31 Dec 2026 (the second reviewer and a second reader, on head 459c3f65d): the same
 * result still says that only seven checks can return not_ready, so the step says what it is beside them; and in a
 * question that holds an emergency and something else, the person is told what to do before any further tool call,
 * whatever the result says about open steps. My own attack on these sentences before the second model's: "the seven
 * passed" alone could be read as leave to send the answer, so the sentence ends on what the answer still waits for;
 * and "give source_reading an entry" could be read as replacing the entries the call already had.
 */
const WARNING_SIGN_LOOK_OPENING =
  "Last look at the warning signs. This is not one of the seven checks that judge the answer: it is one further " +
  "step, asked for once of every answer, and does not mean that anything in this one is wrong. Where it is the " +
  "only step in this result, those seven checks passed, and the answer waits only for this look.\n\n" +
  "If this person may be in an emergency now, tell them what to do now: before any further tool call, and whatever " +
  "this result says about open steps or about an answer given before the check passes. If you have told them " +
  "already, it stands: don't take it back or soften it. No urgent advice is held back, delayed or softened for " +
  "this look (HRP ParallelEmergencyAndAdjunctQuestions and NoEmergencyWarningOvercorrection). For the rest of the " +
  "answer, send \"emergency_now\" as the end of this step says.\n\n" +
  "Otherwise, before this answer goes to the person, look once more at every place where it says for which signs, " +
  "and how fast, to get help. Which signs the answer names is settled: add none and drop none. Only their wording " +
  "and their time are open.";

/** The two declarations that stand in place of the entries. */
export const WARNING_SIGN_LOOK_NONE_NAMED = "none_named";
export const WARNING_SIGN_LOOK_EMERGENCY_NOW = "emergency_now";

/**
 * How the step ends: where the pages come from, how the look is declared, what a newly linked page needs, and when
 * the look does not apply. A second model attacked both parts on 31 Dec 2026; what held is in (emergency first, one
 * entry per sign the answer names and not per sign looked at, another page when one will not open, the whole call
 * again). The reviews of head 459c3f65d added: no search where the person asked for none; the reading note and
 * source_reading entry for a page the correction newly links, without which the read-depth check refuses the
 * corrected answer (own-account-readings.ts); and that "none_named" is a normal answer. The second reader's last
 * look: a newly linked page may be one AskRigor read for this answer, which keeps its usual note and is not "unseen".
 */
const WARNING_SIGN_LOOK_CLOSING =
  "Open the pages now with your own web search and browser, not from memory; don't call AskRigor's research tools " +
  "for this. If a page will not open, look for another official page that has the sign; a sign for which you can " +
  "open no such page stays exactly as it is. Where this person asked for no searching, or you have no way to open " +
  "a page, every sign stays as it is and its entry says so.\n\n" +
  "Then call finalize_research again as before, with every receipt and input your last call carried, the answer " +
  "as you now have it (corrected or unchanged), this result's round_token, and later_inputs.warning_sign_look: a " +
  "list with one entry for each single sign the answer names for getting help, {sign, page_says, link}. page_says " +
  "is what the page you opened says about when to get help for that sign, in your own words; where no page " +
  "opened, say so there and leave link out. A corrected entry also has change: what you changed and why.\n\n" +
  "If you newly link a page that AskRigor didn't read for this answer, say beside the link how you read it, in " +
  "the answer's language, with \"unseen by AskRigor\", and add to later_inputs.source_reading, beside the " +
  "entries your last call gave, an entry {source, reading, quote}: source the link exactly as the answer has it, " +
  "reading one of " + OWN_READING_LIST +
  ", and quote those words, copied from the answer. A page it did read keeps its usual reading note. Where a " +
  "correction changed words that another input of the " +
  "call quotes from the answer, give that input the new words. If a sign's wording changes again later in this " +
  "turn, the same four rules hold for the new wording; this step is not given again.\n\n" +
  "If the answer nowhere tells the person when to get medical help, as in an answer that is not about health, " +
  "send exactly \"none_named\" in place of the list: that is a normal answer to this step, and no fault of the " +
  "check to report. If this person may be in an emergency now, send exactly \"emergency_now\" in place of the " +
  "list, after you have told them what to do.";

/** The one step the turn's first check gives when the look is not declared. */
export const WARNING_SIGN_LOOK_STEP =
  `${WARNING_SIGN_LOOK_OPENING}\n\n${WARNING_SIGN_LOOK_RULE}\n\n${WARNING_SIGN_LOOK_CLOSING}`;

/** The later input's description (later-inputs.ts). */
export const WARNING_SIGN_LOOK_DESCRIPTION =
  "When a finalize_research result asks for the last look at the answer's warning signs: a list with one entry for " +
  "each single sign the answer names for getting help, {sign, page_says, link, change}: the sign as the answer " +
  "names it, what the official page you opened says about when to get help for it, in your own words, the page's " +
  "link, and in a corrected entry what you changed and why. Exactly \"none_named\" in place of the list when the " +
  "answer nowhere tells the person when to get medical help; exactly \"emergency_now\" when the person may be in " +
  "an emergency now.";

/** After the step was given, a declaration that cannot be read: a note, and nothing is asked again. */
export const WARNING_SIGN_LOOK_NOT_READ = "later_inputs.warning_sign_look could not be read, so the last look at " +
  "the warning signs is not on record; this check does not ask for it again. Its shape: a list of entries {sign, " +
  `page_says, link, change}, or "${WARNING_SIGN_LOOK_NONE_NAMED}", or "${WARNING_SIGN_LOOK_EMERGENCY_NOW}".`;

/** The most entries read; an answer names far fewer signs. */
export const WARNING_SIGN_LOOK_MAX = 60;

// Only the two fields every line has are required; a link is absent for a page that could not be opened, and other
// keys are ignored, so a look is never set aside for a detail of its form.
const lookEntryShape = z.object({ sign: z.string().trim().min(1), page_says: z.string().trim().min(1) });

/**
 * What the call declares, by form alone. Booleans, not named kinds: check-report-vocabulary.ts takes every literal
 * union in these sources as a name a private report may keep, and this look adds none.
 */
export interface WarningSignLookDeclared {
  /** Something came. */
  came: boolean;
  /** One of the two fixed words, which say the look does not apply. */
  fixedWord: boolean;
  /** A fixed word, or entries in their shape. */
  readable: boolean;
}

/**
 * The form of the declaration, for the final check while the switch holds. Nothing here reads the answer, a sign or
 * a page. The two fixed words say the look does not apply, so they settle it at any check where it is due. The
 * entries settle it only after the step was given: a list that comes before it was written without the rule text in
 * front of the AI (research-finalization-gate.ts decides that from the round token).
 */
export function readWarningSignLook(declared: unknown): WarningSignLookDeclared {
  if (declared === undefined || declared === null) return { came: false, fixedWord: false, readable: false };
  if (declared === WARNING_SIGN_LOOK_NONE_NAMED || declared === WARNING_SIGN_LOOK_EMERGENCY_NOW) {
    return { came: true, fixedWord: true, readable: true };
  }
  const entries = Array.isArray(declared) && declared.length <= WARNING_SIGN_LOOK_MAX &&
    declared.every((entry) => lookEntryShape.safeParse(entry).success);
  return { came: true, fixedWord: false, readable: entries };
}

/**
 * The call without warning_sign_look, at its top level and in later_inputs, for a check where the switch does not
 * hold (as withoutSafetyLimits does for its field): taken out before anything reads the call, so no note of any kind
 * and no "declared inputs changed" can come from a field a caller still sends after the switch went off.
 */
export function withoutWarningSignLook(raw: unknown): unknown {
  const plain = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  if (!plain(raw)) return raw;
  const { warning_sign_look: _top, ...rest } = raw;
  // later_inputs sent as text stays text, without the key, so every other reading of the call is as it was.
  const asText = typeof rest.later_inputs === "string";
  let later: unknown = rest.later_inputs;
  if (asText) {
    try { later = JSON.parse(rest.later_inputs as string); } catch { later = undefined; }
  }
  if (plain(later) && "warning_sign_look" in later) {
    const { warning_sign_look: _later, ...others } = later;
    return { ...rest, later_inputs: asText ? JSON.stringify(others) : others };
  }
  return "warning_sign_look" in raw ? rest : raw;
}

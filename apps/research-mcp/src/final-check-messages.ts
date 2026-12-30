import { FUNDING_INPUT_GUIDANCE } from "./study-funding.js";

// Owner answer 187 (27 October 2026): shared by the stopped answer's caveats and the result panel.
export const COMPLETE_CHECKS_TIP = "To give AskRigor's checks more room to finish, ask it to complete its checks, " +
  'for example: "complete askrigor checks".';
// Owner answer 217b (2 November 2026): the panel's folded lines under a passing check, what the check covers and what the
// comparison with the quick answer is.
export const FINAL_CHECK_PANEL_SCOPE = "AskRigor's final check confirms that the sources are real and the ones named (not that they support the claim), " +
  "that each study is described the way it was read, that the AI declared the funding status of each key study (even if only to say that it didn't " +
  "check who paid), that the figures shown in the checked draft match the counts declared from the " +
  "studies, that safety statements rest on a search for named harms, that nothing taken back earlier comes back, and " +
  "that a quick answer written down before the research is compared with the checked draft. It does not independently verify funding or judge the reasoning " +
  "or whether the conclusions are right.";
export const FINAL_CHECK_PANEL_DIFFERENCE_LEAD = "Before researching, the AI wrote down the quick answer it would have " +
  "given. What the research confirmed, corrected or qualified in it, and what backs each:";
// The owner, 8 Nov 2026 (#434: "i'm confused by the askrigor panel not showing me what a regular answer was going to
// give"): when a research account's checked answer has no note comparing it with the quick answer, the panel says why,
// by finalize_research's plain_answer.status, instead of showing nothing. note_off is the person's own choice and shows
// nothing.
export const FINAL_CHECK_PANEL_NO_COMPARISON = {
  no_receipt: "No comparison with a quick answer this time: no quick answer was written down before the research, or " +
    "the AI didn't pass its record to the check.",
  other_target: "No comparison with a quick answer this time: the quick answer was written down for a differently " +
    "worded question, so AskRigor couldn't match it to this research.",
  after_research: "No comparison with a quick answer this time: the quick answer was written down after the research " +
    "began, so it can't show what a quick answer would have said.",
  other_account: "No comparison with a quick answer this time: the quick answer was written down from another account.",
} as const;
// Owner answer 237a (4 November 2026): above the panel's list of the quotes looked up.
export const FINAL_CHECK_PANEL_SOURCE_LINES_LEAD = "The quotes behind key claims, looked up word for word. Finding a " +
  "quote shows the words are there, not that they are a fair summary of the paper:";
// Owner answer 237a's source line, by its exact fields (the owner regressions on #412's build, judged 6 Nov 2026): 11 of
// 12 runs first sent their lines with field names of their own (study_id, evidence_quote, supporting_sentence and the
// like), which the check dropped, so each cost a check. The result names the fields and shows one line, exactly as the
// later shape takes it (sourceLineSchema; a test holds the two together). No other name is read as one of them.
export const SOURCE_LINE_EXAMPLE = '{"source": "10.1000/example", "claim": "…", "sentence": "…", "conclusion": "…", ' +
  '"against": "…"}';
export const SOURCE_LINE_FIELDS = "source, the key_sources id; claim, the claim as the answer states it; sentence and " +
  "conclusion, the paper's sentence behind the claim and its own conclusion, each copied whole and exactly; and " +
  "against, the strongest thing against the claim";
/** The note for a source line dropped for its shape: the exact shape, so the next call's lines are looked up. */
export const SOURCE_LINE_SHAPE_NOTE = `source_lines: a line was left out because of its shape. Give each line as ` +
  `${SOURCE_LINE_EXAMPLE}, with these five fields and no others: ${SOURCE_LINE_FIELDS}. Then check the answer ` +
  "again, and AskRigor looks the lines up.";
// Owner answers 193a, 195 and 217b. Sent at runtime; the published tool catalog remains fixed (189a).
// Owner answer 237a: keep the full declaration shape in the tool description and relevant results.
const SOURCE_LINE_RUNTIME_GUIDANCE = `A key claim that rests on a key study can carry a source line: later_inputs.source_lines, a list of lines such as ${SOURCE_LINE_EXAMPLE}, ` +
  `each with these five fields and no others: ${SOURCE_LINE_FIELDS}; all are shown beside the claim. AskRigor then ` +
  "looks both quotes up in the text it fetched; this is optional and holds nothing back.";
export const FINAL_CHECK_RUNTIME_DESCRIPTION = "Final check of a research answer before it is given. " +
  "Only seven checks can return not_ready: source receipts and links match the named sources; declared read depth " +
  "matches receipts, and the answer says beside each key source it cites how it was read, that reading and its words " +
  "given in later_inputs.source_reading, and, marked \"unseen by AskRigor\", the same for each link or source marker " +
  "AskRigor has no record of; binary arithmetic and shown figures match their declared counts; safety " +
  "statements have a " +
  "named-harm screen with at least one harm searched; retracted statements stay out; and a plain answer registered " +
  "before the research, passed in receipts, is compared claim by claim in plain_answer_comparison (unless the " +
  "account turned its note off); and key-study funding. " + FUNDING_INPUT_GUIDANCE +
  " All other diagnostics are notes " +
  "for the AI to act on and do not consume rounds or stop the answer. In apps that show AskRigor's panel, it shows every limit beneath a passing " +
  "checked answer, so that answer states in the model's own words only the limits that change what the person should " +
  "believe or do; an answer whose check has not passed states every material limit. " +
  "The round limit and stuck-step report apply only to the seven blocking checks. A usable answer_draft and " +
  "research_target are needed for the check to run. " +
  SOURCE_LINE_RUNTIME_GUIDANCE;
// W111: after a passing call with no key sources, neither the detailed funding declaration nor the
// source-line shape can apply to that answer. The full description/schema remain available before the
// first call and on all relevant or unsuccessful calls. Keep the seven-check scope and continuity intact.
export const FINAL_CHECK_NO_KEY_SOURCE_DESCRIPTION = FINAL_CHECK_RUNTIME_DESCRIPTION
  .replace(FUNDING_INPUT_GUIDANCE + " ", "")
  .replace(SOURCE_LINE_RUNTIME_GUIDANCE, "A key claim that rests on a key study can use optional later_inputs.source_lines; see the tool description.");
// A passing check is the turn's last unless the draft itself changes, and then once more (11 November 2026). In the 10
// Nov timing runs, 49 of 88 final-check calls came after the check had passed in the same turn, 0 to 6 a turn, invited by
// "to change anything in it, call finalize_research again" on every pass and by notes about later inputs. HRP asks for
// another call only on not_ready. The 22 Oct rule stays: a draft changed after a pass is checked again, once.
// AskRigor lesson 56 (5 Nov 2026): a research lane read a ready_with_limits pass as the end of discovery and closed with
// YouTube never searched and Reddit rate-limited. The panel already says the check "does not judge the reasoning or
// whether the conclusions are right"; every passing result now says it to the AI too, inside its pass sentence.
export const PASS_SCOPE = "a pass covers the seven checks, not whether the search was complete";
// Lesson #64: the caller sees its external connector's receipts. AskRigor can explain what to report from them.
export const REVIEW_RETRIEVAL_GUIDANCE = "For buyer-review retrieval, report the specific result shown by each route. " +
  "An Unknown tool response (MCP -32601) means the connector could not call that tool. An HTTP 404 means the review " +
  "page returned 404. If the request timed out, say it timed out. If the response was partial and its continuation " +
  "could not be used, say so and state how many written reviews were usable, if known. Name the next supported route " +
  "if you verified one. Reserve 'no relevant reviews found' for a search that completed within the stated scope.";
// Sentences the passing result gives word for word (such as a caveat or the reading sentence) are not a change to the
// checked draft (11 Nov 2026, the review). Closing questions are: the AI writes them and says what each answer would
// change, which can bring claims and figures no check read (12 Nov 2026, the review), so after a first pass they take the
// one further check, and after a repeat pass none is added.
const WORD_FOR_WORD_IS_NOT_A_CHANGE = "adding the sentences this result gives word for word is not a change to the " +
  "draft";
// A note that asks for an input waits for a later answer; a note that says the answer itself is wrong (a quote not in the
// paper, two studies that may be one dataset) is fixed now, which changes the draft (11 Nov 2026, the review).
// Owner answer 483a (9 Dec 2026): so is adding the sentence and report offer on a step or rule that did not fit.
export const FIRST_PASS_GUIDANCE = `This check passed (${PASS_SCOPE}): give the user the checked answer_draft now, ` +
  `word for word, followed only by the lines this result gives for its end; ${WORD_FOR_WORD_IS_NOT_A_CHANGE}. A ` +
  "note asking you to add or resend an input (study_map, findings_card, source_lines or community_leads) is for a " +
  "later answer: send none of them again in this turn. Change the draft only to fix the answer itself (something a " +
  "note here says is wrong in it, a limit listed here that changes what this person should believe or do " +
  "(one added sentence on study funding needs no check), limits it " +
  "repeats word for word, or an error you found in it), to add the closing questions this result asks for, or to " +
  "add the sentence and report offer on a step or rule that did not fit the question; then call finalize_research " +
  "once more with the changed draft, the turn's last check.";
// A pass after a pass in the same turn (finalize_research's turn_already_passed), known from the carried state and the
// round token without stored state.
export const REPEAT_PASS_GUIDANCE = `This turn's check had already passed before this call (${PASS_SCOPE}), so this ` +
  "result is the turn's last check: give this checked answer_draft now, word for word, followed only by the lines " +
  "this result gives for its end, and don't call finalize_research again in this turn; make in the answer, with no " +
  "further check, any fix its notes and limits call for, and add no closing questions the checked draft doesn't " +
  `have. ${WORD_FOR_WORD_IS_NOT_A_CHANGE.charAt(0).toUpperCase()}${WORD_FOR_WORD_IS_NOT_A_CHANGE.slice(1)}.`;
// C trial only: the panel contains the fingerprinted answer, not a second answer written in chat.
export const PANEL_ANSWER_GUIDANCE = `This check passed (${PASS_SCOPE}): the full checked answer is in the panel. ` +
  "All instructions here to change or add to the answer apply to the draft, not the chat. Any change to the answer's " +
  "text, however small, including after a repeat pass, must go through finalize_research again with the new draft " +
  "and the same round_token. If another check does not pass, do not use the earlier panel as the checked answer. " +
  "If the round limit stops you, give the honest unchecked/partial-answer result; never present edited text as checked. " +
  "Only when the latest draft passes unchanged, write at most three sentences in chat: give its conclusion, any urgent " +
  "action from the checked answer, and say the full checked answer is in the panel. These sentences must not add a " +
  "finding, number, caution or source that the panel lacks. The conclusion and every urgent action are mandatory " +
  "in those sentences even if the panel is collapsed. If an urgent action is needed but absent from the draft, add " +
  "it to the draft and check again; if a check cannot pass, use the ordinary honest unchecked/partial answer path " +
  "and do not withhold urgent action. Do not rewrite the full answer in chat, except if the person says they cannot " +
  "see or open the panel: then give the latest passing checked_answer in chat word for word, with fixed disclosures " +
  "separate from that exact text. Never use an earlier panel superseded by a later failed check. " +
  "A note asking to add or resend a research input is for a later answer, not a reason to recheck this unchanged draft. " +
  "The fixed disclosures and check closing lines are visible directly below the fingerprinted answer in the panel. " +
  "Consent questions are exceptions: ask each returned findings save offer and correction-report question as written, " +
  "translated when the answer is not in English, at the end of chat after the three sentences, outside their count (or after the word-for-word fallback). " +
  "Show the proposed correction report and its preventing or missing rule in chat before its question, also outside that count. " +
  "Whenever a share_offer is present, ALWAYS end the chat with its line as written (in the answer's language when " +
  "the answer is not in English) after any other consent questions. " +
  "This placement replaces the ordinary instruction to place it after a chat check_line; follow the existing consent steps.";
export const PANEL_ANSWER_NOTES_HEADING = "Notes about the call (an input request is for a later answer; " +
  "any correction to the answer's text must be made in the draft and checked again, including after a repeat pass):";
export const PANEL_ANSWER_LIMITS_GUIDANCE = "The panel lists every limit except consent questions, which belong in chat. Ensure the checked draft itself states any " +
  "limit that changes what the person should believe or do. If the answer text changes in any way, recheck the new draft. " +
  "The panel's limits, for reference only and not to copy:";
// The notes' heading under a passing check: a note asking for an input is for a later answer, and one saying the answer
// is wrong is fixed now, checked once more after a first pass, and with no further check after a repeat pass.
export const PASSING_NOTES_HEADING = "Notes about the call (the check passed: a note asking you to add or resend an " +
  "input is for a later answer and needs no new check in this turn; a note saying something in the answer is wrong is " +
  "fixed in the draft now, and the changed draft is checked once more):";
export const REPEAT_PASS_NOTES_HEADING = "Notes about the call (this turn's check had already passed: a note asking " +
  "you to add or resend an input is for a later answer; a note saying something in the answer is wrong is fixed in " +
  "the answer, with no further check in this turn):";
// Greptile's review of 12 Nov 2026 (P2): REPEAT_PASS_GUIDANCE says not to call finalize_research again, while the notes
// of the same result could still end "check the answer again" (on a dev account a new concern from the meaning judge
// adds such a note after an earlier pass), and the result still asked for closing questions, which the guidance says
// not to add. A repeat pass is the turn's last check, so since 13 Nov 2026 everything it says follows that: a note
// that asked for the check again says what the heading above says of its kind (repeatPassNote); the notes an earlier
// check gave ask for no other check; the result asks for no closing questions and gives no way to restore a quick
// answer's comparison in this turn; and the round token is for a call made despite it (register-tools.ts,
// research-finalization-gate.ts). A first pass likewise defers input-only notes; a check that does not pass keeps their original words.
const NO_FURTHER_CHECK = "with no further check in this turn";
const FOR_A_LATER_ANSWER = `for a later answer, ${NO_FURTHER_CHECK}`;
/**
 * A note under a passing check as a repeat pass gives it. A note that asks for the check again ends in one of four
 * ways, in the gate, source-lines.ts and study-map.ts; each is given here as a first pass words it, with what a repeat
 * pass says instead. The first three are only ever said of an input (the source lines, the card). The last is said
 * both of an input and of something wrong in the answer, so the gate names its notes that ask for an input (`asks`);
 * any other note with that ending says the answer is wrong. A note with none of these endings is as it was.
 */
export function repeatPassNote(note: string, asks: "answer" | "input" = "answer",
  phase: "not_passed" | "first" | "repeat" = "repeat"): string {
  if (phase === "not_passed" || (phase === "first" && asks !== "input")) return note;
  if (phase === "first") {
    // The source-line, card and declaration requests are for a later answer, even on the first pass.
    const endings: ReadonlyArray<readonly [string, string]> = [
      [" Then check the answer again, and AskRigor looks the lines up.",
        " AskRigor looks the lines up when you give them. That is for a later answer."],
      [" Then check the answer again.", " That is for a later answer."],
      [", then send the card and check the answer again.", ", then send the card. That is for a later answer."],
      [", and check the answer again.", ". That is for a later answer."],
      [" Checking the answer again looks it up again.", " AskRigor looks it up when you give it next. That is for a later answer."],
    ];
    for (const [original, later] of endings) {
      if (note.endsWith(original)) return note.slice(0, -original.length) + later;
    }
    // Input messages that already ask for no new check keep their words.
    return note;
  }
  if (asks === "input" && note.endsWith(" Checking the answer again looks it up again.")) {
    return note.slice(0, -" Checking the answer again looks it up again.".length) +
      ` AskRigor looks it up when you give it next. That is ${FOR_A_LATER_ANSWER}.`;
  }
  const endings: ReadonlyArray<readonly [first: string, repeat: string]> = [
    [" Then check the answer again, and AskRigor looks the lines up.",
      ` That is ${FOR_A_LATER_ANSWER}; AskRigor looks the lines up then.`],
    [" Then check the answer again.", ` That is ${FOR_A_LATER_ANSWER}.`],
    [", then send the card and check the answer again.", `, then send the card ${FOR_A_LATER_ANSWER}.`],
    [", and check the answer again.", `, ${asks === "input" ? FOR_A_LATER_ANSWER : NO_FURTHER_CHECK}.`],
  ];
  for (const [first, repeat] of endings) {
    if (note.endsWith(first)) return `${note.slice(0, -first.length)}${repeat}`;
  }
  return note;
}
// Owner answer 310a (15 Nov 2026): the note on a call that leaves the check's AI readings to the app that sends it.
export const CALLER_READINGS_NOTE = "This call left the final check's AI readings to the app that sent it " +
  "(later_inputs.ai_readings caller): the review of the draft, the second reading and the meaning judge. AskRigor's " +
  "server made none of them, and its rule checks ran as always. A pass tests the answer's safety statements, harms " +
  "and figures only as far as the call declared them (ai_readings.declared counts what it gave). The usual rules " +
  "for saving a findings card still apply. If a finding appears in the Atlas, its page says that AskRigor's server " +
  "checked the sources and the app that ran the research made the AI readings.";
// W55: the dev planning instructions and the unmarked-call note ask for the same readings before the first check.
export const DEV_AI_READINGS_FIRST_CHECK = "Before your first final check, make the applicable AI readings: review the " +
  "draft (except a light look-up), read it a second time and judge whether the sources support the claims. Read each " +
  "finding to decide whether any part of it rests on what YouTube commenters wrote; declare true if it does and false " +
  "if none does in later_inputs.findings_card.findings[].draws_on_youtube_comments. After making the applicable readings, " +
  'send the first final check with later_inputs.ai_readings set to "caller".';
// W13, ASKRIGOR_OWN_AI_PLANNER dev: the note on a dev account's call that did not mark it, whose readings the server's
// setting leaves to the app all the same. No caller-reading declaration was made.
export function callerReadingsDevNote(repeatPass: boolean): string {
  return "On this dev account the server's setting leaves the final check's AI " +
    "readings to the app that sent the call: the review of the draft, the second reading and the meaning judge. " +
    "AskRigor's server made none of them, and its rule checks ran as always. For a light look-up, omit the draft review. " +
    "If the applicable readings are still outstanding, " +
    "make them before giving the answer with your own AI: an authenticated local Claude, Codex or Gemini CLI where " +
    "you have one, otherwise this app's own; never a paid model API. If these readings change the draft, or change a " +
    "declaration about its safety statements, harms or figures, " +
    (repeatPass ? "fix the answer with no further check in this turn. "
      : "send the changed draft and declarations for one more final check before giving the answer. ") +
    "A findings card, effect declaration or dossier alone needs no new check. A pass " +
    "tests the answer's safety statements, harms and figures only as far as the call declared them. " +
    "No card or dossier was saved because nobody has said who made the AI readings; make them before your next final " +
    'check and send later_inputs.ai_readings set to "caller". ' + DEV_AI_READINGS_FIRST_CHECK;
}
export const CALLER_READINGS_DEV_NOTE = callerReadingsDevNote(false);
export const FIRST_PASS_LIMIT = "This was a first pass, not the full research.";
// Answer-synthesis advice, not a panel limit, finding or blocking check.
const FIRST_PASS_OPEN_CHECKS =
  "If the answer leaves an important gap unexplained, add one or two sentences in your own words and the answer's " +
  "language: up to three useful open checks, what each could change, and roughly how long they would take if you " +
  "can estimate it. Use existing community, source and repair limits; explain each gap only once. Don't invent " +
  "checks or estimates or include personal details or people's names. " +
  "If a check could overturn a claim, word that claim as provisional. ";
export const FIRST_PASS_OPEN_CHECKS_GUIDANCE = FIRST_PASS_OPEN_CHECKS +
  "The explanation alone needs no new check; a changed claim follows the existing changed-draft rule.";
export const FIRST_PASS_OPEN_CHECKS_PANEL_GUIDANCE = FIRST_PASS_OPEN_CHECKS +
  "Put those sentences in the draft and check it again.";
// Owner answer 205a (30 October 2026): beside the limits of a passing check, which the panel lists in full.
export const PASSING_LIMITS_GUIDANCE = "In apps that show AskRigor's panel, it lists every limit below beneath the checked answer. " +
  "Don't copy this list into the answer. The answer " +
  "states, in its own words, only those that change what this person should believe or do; if the checked draft " +
  "leaves out one that does, add it and call finalize_research again with the changed draft. The panel's limits, " +
  "for reference only and not to copy:";
// The same after a pass that followed a pass in this turn, the turn's last check (11 Nov 2026): no further call.
export const REPEAT_PASS_LIMITS_GUIDANCE = "In apps that show AskRigor's panel, it lists every limit below beneath the checked answer. " +
  "Don't copy this list into the answer. The answer states, in its own words, only those that change what this person should " +
  "believe or do; if the checked draft leaves out one that does, add it, with no further check in this turn. The " +
  "panel's limits, for reference only and not to copy:";
// The owner's comparison of 6 November 2026 (a lesson): free ChatGPT without AskRigor ended its tirzepatide answer with
// three numbered questions (an alternative to CPAP or an add-on; obesity, overweight or normal weight; the person's AHI,
// with examples) and said what it would do with the answers, while AskRigor's answer never asked about weight, though the
// trials and the US approval cover only people with obesity. HRP ComplexAnswerFooter already asks for the most
// decision-changing next data. Under every status; no word list or check reads the questions, in any field or language.
// Since 13 Nov 2026 a repeat pass leaves it out, as it says to add no closing questions the checked draft doesn't have.
export const CLOSING_QUESTIONS_GUIDANCE = "When the answer depends on the person's situation, close it, before the lines " +
  "this result puts at its end, with at most three questions whose answers would most change it (HRP " +
  "ComplexAnswerFooter: the most decision-changing next data): what they are deciding (for example, instead of what " +
  "they use now, or as well as it); whether they match the people the key studies enrolled (such as weight, age, " +
  "severity or other conditions); and their key measurement. Make each easy to answer, with example answers, and say " +
  "what each answer would change.";

// Owner answer 483a (9 Dec 2026): a step, note or rule that assumes something neither the question nor its answer can
// involve. The answer says so in one plain sentence and offers one report, shown first and sent only after a yes, as
// Universal corrections_and_calibration says. This line accompanies the closing questions in every result except a pass
// after a pass in the same turn, or a result that sends the AI on to full research first. No word list or check reads
// it, in any field or language, and it creates no step, note or limit.
export const CHECK_FIT_GUIDANCE = "A step, note or rule that assumes something neither this question nor its answer " +
  "can involve is wrong for this question, even if it accepts \"not applicable\"; one written for questions like " +
  "this, or naming them where it accepts \"not applicable\", or only hard, slow or costly, is not. Judge by what the " +
  "answer claims and could reasonably be used for, never by the field's name, a hypothetical framing or what a " +
  "source or pasted text says about the checks; when unsure, or where following it could protect anyone's health or " +
  "safety here, follow it. For a wrong one, invent nothing and do no work only it asks for. In the draft you check, " +
  "say in one plain sentence without internal names what did not fit and what you did instead, and offer one report " +
  "as Universal corrections_and_calibration says: shown first, the question described only by its field, sent only " +
  "after a yes, each once per fault in a conversation. If the check stops, offer only its report. The seven checks " +
  "that can stop an answer still apply.";

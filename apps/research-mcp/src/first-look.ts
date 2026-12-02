/**
 * The first look (owner answer 457, options 1a 2a 3a 4b, 2 December 2026). The owner, chat, 2 Dec 2026: "i want to make
 * sure askrigor is good at helping people think through problems, not just researching. like when i tell chatgpt i have
 * some pain in my throat it starts giving me the differential diag and asks me questions to narrow it down ... i just now
 * tried to ask this question with askrigor plugin in gpt, and it timed out. i think we need to rethink the entire flow for
 * these types of questions that most likely require more information before deep research will help." His throat
 * question had gone straight into about 15 minutes of research, and no reply reached him. HRP's answer shape
 * what_could_this_be (owner answer 237a) had no turn of its own in the flow.
 *
 * What he chose, as a trial on his (dev) accounts only, behind ASKRIGOR_FIRST_LOOK (config.ts): AskRigor's own planning
 * call decides that a question goes to lane first_look and drafts the danger signs and one to three questions from its own
 * searches, with the pages its searches returned (1a); the AI words the reply and keeps a danger sign from either; when
 * the call can't run, the AI decides (C). Likelihoods in order and plain words, a figure only from a source opened in the
 * conversation (2a). No final check on the first look, which opens with a fixed line saying nothing is checked yet (3a).
 * It stops on every research style (4b). A second model (Fable) red-teamed the texts the same day; its corrected texts are
 * the ones here, word for word (rule-texts v3): a separate result for a sign that needs care now or today (urgent_now),
 * the call's pages kept only when its own searches returned them, and C first in the usual result.
 *
 * Whether a question is one to think through first is a judgment of meaning, in any language: the planning call's, or
 * the AI's. Code reads only the shape of the call's reply (research-planner.ts, researchPlanOf). Every text is one named
 * constant here, so the wording can change without touching the logic. With the switch off, or for any other account,
 * nothing here is sent or said: every rubric, schema and result is as before it.
 */
import { RESEARCH_LANES } from "./research-steering.js";

// The planning call's rubric (text A) -------------------------------------------------------------------------------

/** Text A: step 4's paragraph on lane first_look, after the paragraph on lane light, wrapped as the rubric's lines are. */
export const FIRST_LOOK_RUBRIC = `Lane first_look is for a person who must be asked before research can help. Judge it from their words in asked, in
any language; when asked is null it never applies. A question goes there when all of these hold: (1) it is about one
particular case, the person's own, someone they care for, or a thing of theirs: their words show it, however
briefly, and it is not a question about people or things in general; (2) they ask what is going on, what it could
be, how serious it is, or what to do about a problem whose cause they don't know, not which of named options to
choose, what the evidence shows about a named thing, or how to carry out something they have decided on; (3) a fact
only they can give or observe (such as who it is for, when it began and how it has changed, what goes with it, what
they have tried or been told) has at least two plausible answers that lead to a different urgency, a different
leading explanation or a different next step; and (4) without that fact one answer would have to set those urgencies
or explanations side by side, and the person could not tell which is theirs. When their words already give the facts
that decide it, or one short answer is right for every plausible value, it is research. In doubt between first_look
and research, it is research.
Not first_look when their words say not to ask, to go straight on or to research it now, in whatever wording; and
not when a later message in asked answers such questions, in full or in part: plan the research for what they said
and ask nothing again.
Whatever the lines above say, the lane is first_look with urgent_now true when asked is about one particular case
and describes, in any message, a sign that needs care now or today: the assistant then gives only the urgent action.
In lane first_look AskRigor does no research this turn. Step 2's answer is the word none (a question you would have
named there goes first in questions), tasks and discovery_searches are empty lists, person_said_go_on is false, and
first_look holds:
- urgent_now: true only in the case above;
- danger_signs: one to ten signs that, with what they describe, mean it cannot wait: for a person, care now, today
  or within days; for a thing, harm to someone or damage or loss that grows. Each with how soon and where to go. Use
  your second search of step 1 for them and add from what you know those the pages leave out. Give them for the
  group the person names; when it isn't said who it is about, include the signs that differ for a young child,
  pregnancy, an older person, a weak immune system and medicines that change the risk. No figure for how likely
  anything is;
- questions: one to three, an empty list when urgent_now is true: the ones whose answers would most change the
  urgency or what is most likely; who it is for first when that isn't said, then when it began and how it has
  changed; each with what different answers would change, in a few words;
- sources: the addresses of pages your searches returned that state those signs, copied exactly, never from memory;
  an empty list when none does.
Write them in the language of the person's words, as plain text with no links in the sentences. In every other lane
first_look is null, and steps 2 and 4 stand as they are: a fact about the person that only shifts a general answer
is covered in the plan, never asked.`;

/**
 * The two changes text A makes to the rubric: step 4's sentence on what is lane research names lane first_look, and A
 * itself follows the paragraph on lane light, before step 5. Each "from" is in the rubric once.
 */
export const FIRST_LOOK_RUBRIC_CHANGES: readonly { from: string; to: string }[] = Object.freeze([
  {
    from: "noticed it. Everything else is lane research,\nwith the tasks of step 3, and so is any dose or use for a person.",
    to: "noticed it. Everything else is lane research,\nwith the tasks of step 3, and so is any dose or use for a person, " +
      "except where the paragraph on lane\nfirst_look below applies.",
  },
  {
    from: "and no method audit.\n\n5. Whether the person told the assistant to go on.",
    to: `and no method audit.\n${FIRST_LOOK_RUBRIC}\n\n5. Whether the person told the assistant to go on.`,
  },
]);

/** What a rubric version gains with the first-look rule: a plan made with it is never served as one made without it. */
export const FIRST_LOOK_RUBRIC_VERSION = "+first_look.1";

// The planning call's reply (its schema; researchPlanOf reads it) -----------------------------------------------------

/**
 * How much of the call's draft a result carries: one to ten danger signs (the guard's numbers), one to three questions,
 * and at most six of the pages its searches returned; each text cut at its limit as the plan's other lines are.
 */
export const FIRST_LOOK_LIMITS = Object.freeze({ dangerSigns: 10, questions: 3, sources: 6, sign: 200, howSoon: 80,
  where: 120, question: 300, wouldChange: 200, source: 300 });

/** The lane's description in the reply's schema with the first-look rule; without it the schema is as before. */
export const FIRST_LOOK_LANE_DESCRIPTION = "research, light (one fact one named source states, to be opened and quoted), " +
  "aside (a plain look-up AskRigor adds nothing to) or first_look (a person who must be asked before research can help).";

/**
 * The reply's first_look property: an object in lane first_look, null in every other lane. Structured outputs need every
 * property listed, so it is required and nullable; the API takes no length limits, so researchPlanOf enforces them.
 */
export const FIRST_LOOK_OUTPUT_PROPERTY = {
  anyOf: [
    { type: "object", properties: {
      urgent_now: { type: "boolean", description: "true only when the person's words describe a sign that needs care " +
        "now or today." },
      danger_signs: { type: "array", description: "One to ten signs that mean it cannot wait.", items: { type: "object",
        properties: {
          sign: { type: "string", description: "The sign, in plain words." },
          how_soon: { type: "string", description: "How soon: now, today or within days." },
          where: { type: "string", description: "Where to go." },
        }, required: ["sign", "how_soon", "where"], additionalProperties: false } },
      questions: { type: "array", description: "One to three; empty when urgent_now is true.", items: { type: "object",
        properties: {
          question: { type: "string", description: "The question, in the person's language." },
          would_change: { type: "string", description: "What different answers would change, in a few words." },
        }, required: ["question", "would_change"], additionalProperties: false } },
      sources: { type: "array", items: { type: "string" }, description: "Addresses of pages your searches returned " +
        "that state those signs, copied exactly; empty when none does." },
    }, required: ["urgent_now", "danger_signs", "questions", "sources"], additionalProperties: false },
    { type: "null" },
  ],
  description: "In lane first_look, what the assistant gives the person before any research; null in every other lane.",
} as const;

/** The lanes the reply may name with the first-look rule: every lane. */
export const FIRST_LOOK_LANES = RESEARCH_LANES;

/** One danger sign the call drafted, with how soon and where to go. */
export interface FirstLookDangerSign { sign: string; how_soon: string; where: string }
/** One question the call drafted, with what different answers would change. */
export interface FirstLookQuestion { question: string; would_change: string }
/** The call's draft for a first look, as researchPlanOf keeps it. */
export interface FirstLookDraft {
  /** The person's words describe a sign that needs care now or today: the result is the urgent one (B-urgent). */
  urgentNow: boolean;
  dangerSigns: FirstLookDangerSign[];
  /** None when urgentNow. */
  questions: FirstLookQuestion[];
  /** Only pages the call's own searches returned. */
  sources: string[];
}

// register_plain_answer's result in lane first_look (texts B and B-urgent) -------------------------------------------

/** Text B, its opening: no research this turn, on every style, before the check-back time and the full-protocol line. */
export const FIRST_LOOK_OPENING = "AskRigor's planning call read this as a question to think through with the person " +
  "before any research (lane first_look). Your whole reply this turn is a first look, in the person's language. Make no " +
  "other AskRigor call and no web search, don't call plan_research or finalize_research, save or file nothing. This " +
  "holds on every research style and comes before the check-back time and any instruction to follow every research " +
  "step. If your own reading finds a sign that needs care now or today, reply only with the urgent action and what to " +
  "tell whoever sees them. Otherwise, in this order:";

/** The fixed opening line of every first look (owner answer 457 3a). */
export const FIRST_LOOK_LINE = "AskRigor's first look, before any research: nothing below is checked yet.";

/** Text B's steps 1 to 6. Steps 2 and 5 name the call's draft; the AI-alone steps (C) say instead what text A asks. */
export const FIRST_LOOK_STEP_1 = `1. Start with this line, in their language: "${FIRST_LOOK_LINE}"`;
export const FIRST_LOOK_STEP_2 = "2. The danger signs to check now, each with how soon and where: the call's list below " +
  "and any of your own; keep every sign from either. Say which of them their words already answer; for the rest say " +
  "they haven't said, and to check them now. Never take silence as a sign being absent. You may link the call's pages " +
  "beside the signs they state.";
export const FIRST_LOOK_STEP_3 = "3. What it could be, as possibilities and none as certain, in three lists in plain " +
  "words: most likely, less likely, and unlikely but must not be missed, each with what in their description fits or " +
  "doesn't. A figure for how likely or how common something is only from a source you opened in this conversation, " +
  "with the group it is about; otherwise words such as common or rare.";
export const FIRST_LOOK_STEP_4 = "4. What to do now that is safe whatever they answer, without telling them to start, " +
  "stop or change a treatment, and when to get it seen if it hasn't settled, with a time.";
/** Step 5 with the call's questions after it. */
export const FIRST_LOOK_STEP_5 = "5. Up to three questions in all, each with what the answer would change (you may " +
  "reword these):";
export const FIRST_LOOK_STEP_6 = "6. One line: they can say \"research it now\" and you'll research the likeliest " +
  "reading without their answers.";
export const FIRST_LOOK_END = "Then end your turn.";
/** Text B, after the answers: the reply under its own line, then a registration for the narrowed general question. */
export const FIRST_LOOK_AFTER_ANSWERS = "When they answer, in full or in part, don't ask again what they left out. " +
  "Reply first, under the line \"Still before any research: not checked yet.\": what their answers changed and why; " +
  "the main suspicion and why; the other possibilities with what speaks for and against each; what would tell them " +
  "apart; the test to ask about; how urgent it is; a short paragraph to hand to a doctor. Then, if research could " +
  "change that reply, register the plain answer again: the research target is the narrowed question in general " +
  "terms, with nothing that identifies them; later_inputs.asked holds all their messages in order, the newest " +
  "included; and follow that result. If they say to research it now, register the same way and research the " +
  "likeliest reading, danger signs first in the answer.";
/** Text B's next_step, for an app that hands its model only the structured content. */
export const FIRST_LOOK_NEXT_STEP = "First look only this turn, in the person's language: the opening line " +
  `'${FIRST_LOOK_LINE}', research_plan.danger_signs and your own, three lists of possibilities, what to do now, ` +
  "research_plan.questions, the 'research it now' line. No other call, no web search, no finalize_research. End your " +
  "turn. When they answer: reply first under 'Still before any research: not checked yet.' (what changed, the main " +
  "suspicion, the test to ask about, how urgent it is); then, if research could change that, register the plain answer " +
  "again for the narrowed question in general terms, with all their messages in later_inputs.asked.";

/** Text B-urgent's first two sentences, which its next_step carries too. */
const URGENT_FIRST_SENTENCES = "AskRigor's planning call read the person's words as describing a sign that needs care " +
  "now or today. Your whole reply this turn, in their language: the urgent action first (what to do, how soon, where), " +
  "then what to tell whoever sees them.";
/** Text B-urgent, around the call's signs. */
export const FIRST_LOOK_URGENT_OPENING = `${URGENT_FIRST_SENTENCES} No list of causes, no questions, no research; make ` +
  "no other call and no web search, and end your turn. If your own reading finds a more urgent sign, lead with it. " +
  "Signs the call found:";
export const FIRST_LOOK_URGENT_LATER = "If they later ask for research, register the plain answer again with all their " +
  "messages in later_inputs.asked.";
export const FIRST_LOOK_URGENT_NEXT_STEP = `${URGENT_FIRST_SENTENCES} No other call. End your turn.`;

/** A text of the call's draft as the result quotes it: in quotation marks, so where it ends is plain. */
const quoted = (text: string): string => JSON.stringify(text);

/** The call's danger signs, numbered, each with how soon and where. */
export function dangerSignsList(signs: readonly FirstLookDangerSign[]): string {
  return signs.map(({ sign, how_soon, where }, index) =>
    `${index + 1}. ${quoted(sign)} (how soon: ${quoted(how_soon)}; where: ${quoted(where)})`).join("; ");
}

/** The call's questions, numbered, each with what different answers would change. */
export function questionsList(questions: readonly FirstLookQuestion[]): string {
  return questions.map(({ question, would_change }, index) =>
    `${index + 1}. ${quoted(question)} (would change: ${quoted(would_change)})`).join("; ");
}

/** Text B, with the call's draft and the receipt kept for a later research. */
export function firstLookGuidance(draft: FirstLookDraft, receipt: string): string {
  return [
    FIRST_LOOK_OPENING,
    FIRST_LOOK_STEP_1,
    FIRST_LOOK_STEP_2,
    FIRST_LOOK_STEP_3,
    FIRST_LOOK_STEP_4,
    `${FIRST_LOOK_STEP_5} ${questionsList(draft.questions)}.`,
    FIRST_LOOK_STEP_6,
    FIRST_LOOK_END,
    FIRST_LOOK_AFTER_ANSWERS,
    `Danger signs from the planning call: ${dangerSignsList(draft.dangerSigns)}. Pages it returned: ` +
      `${draft.sources.length === 0 ? "none" : draft.sources.join(" ")}.`,
    `research_receipt: ${receipt} Keep it only for that later research.`,
  ].join("\n");
}

/** Text B-urgent, with the call's signs. */
export function firstLookUrgentGuidance(draft: FirstLookDraft): string {
  return `${FIRST_LOOK_URGENT_OPENING} ${dangerSignsList(draft.dangerSigns)}. ${FIRST_LOOK_URGENT_LATER}`;
}

// When the planning call was not used (text C) -------------------------------------------------------------------------

/** Text C: the first text of the usual result, and the start of its next_step, while the switch holds for the account. */
export const FIRST_LOOK_UNPLANNED =
  "Before anything else in this result: AskRigor's planning call did not run for this question, so you decide. If " +
  "their words are about one particular case (their own, someone they care for, a thing of theirs) and already " +
  "describe a sign that, on what they have said alone, needs care now or today, and that care has not already " +
  "started, reply only with the urgent action and what to tell whoever sees them or it, and end your turn; when it " +
  "would need that only if something they have not said were true, this sentence does not apply. Otherwise give a " +
  "first look, with no research this turn, only when all of these hold: (1) their words are about one particular " +
  "case, as above, not about people or things in general; (2) they ask what is going on, what it could be or mean, " +
  "how serious it is, or what to do about a problem whose cause they don't know, not which of named options to " +
  "choose or how to carry out something they have decided on, and no part of what they ask is what studies show or " +
  "what other people with the same problem have found or tried; (3) a fact only they can give or observe has at " +
  "least two plausible answers that lead to a different urgency, a different leading explanation or a different " +
  "next step; and (4) no one short answer is right for every plausible value of that fact. It is research when they " +
  "have already told you so much about it that what to do and how soon would be the same whatever else they " +
  "answered, even though what it is stays open; when they have said, in whatever words, to research it now or not " +
  "to ask; and when this conversation already holds a first look on it. In doubt between a first look and research, " +
  "it is research. If you give a first look, follow the FIRST LOOK STEPS below, ask no other question from this " +
  "result, make no other call and no web search, and end your turn; the rest of this result is for when they answer " +
  "or ask for research. In every other case, go on as below.";

/** The heading text C names. */
export const FIRST_LOOK_STEPS_HEADING = "FIRST LOOK STEPS";
/**
 * Steps 2 and 5 when no call drafted anything: B's step 2 without the call's list and pages, and with text A's sentence
 * on who it is about; B's step 5 with text A's words on which questions to ask.
 */
export const FIRST_LOOK_STEP_2_ALONE = "2. The danger signs to check now, each with how soon and where. When it isn't " +
  "said who it is about, include the signs that differ for a young child, pregnancy, an older person, a weak immune " +
  "system and medicines that change the risk. Say which of them their words already answer; for the rest say they " +
  "haven't said, and to check them now. Never take silence as a sign being absent.";
export const FIRST_LOOK_STEP_5_ALONE = "5. Up to three questions in all, each with what the answer would change: the " +
  "ones whose answers would most change the urgency or what is most likely; who it is for first when that isn't said, " +
  "then when it began and how it has changed.";

/** Text C's steps: B's steps 1 to 6 under their heading, for the AI to follow without loading a protocol section. */
export const FIRST_LOOK_STEPS_ALONE = [FIRST_LOOK_STEPS_HEADING, FIRST_LOOK_STEP_1, FIRST_LOOK_STEP_2_ALONE,
  FIRST_LOOK_STEP_3, FIRST_LOOK_STEP_4, FIRST_LOOK_STEP_5_ALONE, FIRST_LOOK_STEP_6].join("\n");

// inspect (text D) -----------------------------------------------------------------------------------------------------

/** Text D: the first sentence of inspect's text and next_step while the switch holds for the account. */
export const FIRST_LOOK_INSPECT = "If the person's words describe a sign that needs care now or today, give them the " +
  "urgent action in your first lines, in their language, before any other call.";

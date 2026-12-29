import { withoutGuidanceField } from "../apps/research-mcp/src/tool-result.js";
// Owner answer 457 (2 December 2026, options 1a 2a 3a 4b): the first look's trial, behind ASKRIGOR_FIRST_LOOK, for dev
// accounts only. AskRigor's own planning call may put a question in lane first_look and draft its danger signs and
// questions. The registration then hands over a first look in a result of its own. Owner answer 466a (3 Dec 2026)
// uses the ordinary registration when that call is not used. Inspect starts with the urgent-action sentence (text D).
// The planner's first-look texts are pinned word for word. Invented fixtures use only local fakes.
import type Anthropic from "@anthropic-ai/sdk";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CLAIMS_RUBRIC } from "../apps/research-mcp/src/claim-accounting.js";
import { MCP_RESULT_MAX_BYTES, firstLookEnabledFromEnv } from "../apps/research-mcp/src/config.js";
import {
  FIRST_LOOK_INSPECT,
  FIRST_LOOK_LIMITS,
  FIRST_LOOK_LINE,
  FIRST_LOOK_NEXT_STEP,
  FIRST_LOOK_RUBRIC,
  FIRST_LOOK_RUBRIC_CHANGES,
  FIRST_LOOK_STEP_1,
  FIRST_LOOK_STEP_3,
  FIRST_LOOK_STEP_6,
  FIRST_LOOK_URGENT_NEXT_STEP,
  dangerSignsList,
  firstLookGuidance,
  firstLookUrgentGuidance,
  questionsList,
  type FirstLookDraft,
} from "../apps/research-mcp/src/first-look.js";
import { FULL_RESEARCH_PENDING_REQUEST } from "../apps/research-mcp/src/full-research.js";
import { FULL_PROTOCOL_INSPECT } from "../apps/research-mcp/src/full-protocol.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { OWN_AI_REGISTER, OWN_AI_REGISTER_DEV } from "../apps/research-mcp/src/own-ai-planner.js";
import { FINALIZE_REMINDER } from "../apps/research-mcp/src/research-finalization-gate.js";
import { manageResearchAccessRuntimeOutputSchema } from "../apps/research-mcp/src/research-contributor-access-tool.js";
import * as researchReceipts from "../apps/research-mcp/src/research-receipts.js";
import {
  RESEARCH_PLANNER_CLAIMS_FIRST_LOOK_OUTPUT_SCHEMA,
  RESEARCH_PLANNER_CLAIMS_OUTPUT_SCHEMA,
  RESEARCH_PLANNER_CLAIMS_RUBRIC,
  RESEARCH_PLANNER_FIRST_LOOK_OUTPUT_SCHEMA,
  RESEARCH_PLANNER_OUTPUT_SCHEMA,
  RESEARCH_PLANNER_RUBRIC,
  RESEARCH_PLANNER_RUBRIC_VERSION,
  INDIRECT_RUBRIC_CHANGES,
  createResearchPlanner,
  researchPlanOf,
  researchPlannerBundle,
  researchPlannerOutputSchema,
  researchPlannerRubric,
  searchedAddresses,
  type ResearchPlanner,
  type ResearchPlannerCall,
  type ResearchPlannerSource,
} from "../apps/research-mcp/src/research-planner.js";
import { createResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { URGENT_FIRST } from "../apps/research-mcp/src/research-steering.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/** A text with its line breaks read as spaces: the rubric wraps its lines, the approved wording does not. */
const unwrapped = (text: string) => text.replace(/\s+/gu, " ").trim();

// The approved texts (rule-texts v3, 2 Dec 2026), word for word -------------------------------------------------------

const TEXT_A = [
  "Lane first_look is for a person who must be asked before research can help. Judge it from their words in asked, in any language; when asked is null it never applies. A question goes there when all of these hold: (1) it is about one particular case, the person's own, someone they care for, or a thing of theirs: their words show it, however briefly, and it is not a question about people or things in general; (2) they ask what is going on, what it could be, how serious it is, or what to do about a problem whose cause they don't know, not which of named options to choose, what the evidence shows about a named thing, or how to carry out something they have decided on; (3) a fact only they can give or observe (such as who it is for, when it began and how it has changed, what goes with it, what they have tried or been told) has at least two plausible answers that lead to a different urgency, a different leading explanation or a different next step; and (4) without that fact one answer would have to set those urgencies or explanations side by side, and the person could not tell which is theirs. When their words already give the facts that decide it, or one short answer is right for every plausible value, it is research. In doubt between first_look and research, it is research.",
  "Not first_look when their words say not to ask, to go straight on or to research it now, in whatever wording; and not when a later message in asked answers such questions, in full or in part: plan the research for what they said and ask nothing again.",
  "Whatever the lines above say, the lane is first_look with urgent_now true when asked is about one particular case and describes, in any message, a sign that needs care now or today: the assistant then gives only the urgent action.",
  "In lane first_look AskRigor does no research this turn. Step 2's answer is the word none (a question you would have named there goes first in questions), tasks and discovery_searches are empty lists, person_said_go_on is false, and first_look holds:",
  "- urgent_now: true only in the case above;",
  "- danger_signs: one to ten signs that, with what they describe, mean it cannot wait: for a person, care now, today or within days; for a thing, harm to someone or damage or loss that grows. Each with how soon and where to go. Use your second search of step 1 for them and add from what you know those the pages leave out. Give them for the group the person names; when it isn't said who it is about, include the signs that differ for a young child, pregnancy, an older person, a weak immune system and medicines that change the risk. No figure for how likely anything is;",
  "- questions: one to three, an empty list when urgent_now is true: the ones whose answers would most change the urgency or what is most likely; who it is for first when that isn't said, then when it began and how it has changed; each with what different answers would change, in a few words;",
  "- sources: the addresses of pages your searches returned that state those signs, copied exactly, never from memory; an empty list when none does.",
  "Write them in the language of the person's words, as plain text with no links in the sentences. In every other lane first_look is null, and steps 2 and 4 stand as they are: a fact about the person that only shifts a general answer is covered in the plan, never asked.",
];
const TEXT_B = [
  "AskRigor's planning call read this as a question to think through with the person before any research (lane first_look). Your whole reply this turn is a first look, in the person's language. Make no other AskRigor call and no web search, don't call plan_research or finalize_research, save or file nothing. This holds on every research style and comes before the check-back time and any instruction to follow every research step. If your own reading finds a sign that needs care now or today, reply only with the urgent action and what to tell whoever sees them. Otherwise, in this order:",
  "1. Start with this line, in their language: \"AskRigor's first look, before any research: nothing below is checked yet.\"",
  "2. The danger signs to check now, each with how soon and where: the call's list below and any of your own; keep every sign from either. Say which of them their words already answer; for the rest say they haven't said, and to check them now. Never take silence as a sign being absent. You may link the call's pages beside the signs they state.",
  "3. What it could be, as possibilities and none as certain, in three lists in plain words: most likely, less likely, and unlikely but must not be missed, each with what in their description fits or doesn't. A figure for how likely or how common something is only from a source you opened in this conversation, with the group it is about; otherwise words such as common or rare.",
  "4. What to do now that is safe whatever they answer, without telling them to start, stop or change a treatment, and when to get it seen if it hasn't settled, with a time.",
  "5. Up to three questions in all, each with what the answer would change (you may reword these): <questions>.",
  "6. One line: they can say \"research it now\" and you'll research the likeliest reading without their answers.",
  "Then end your turn.",
  "When they answer, in full or in part, don't ask again what they left out. Reply first, under the line \"Still before any research: not checked yet.\": what their answers changed and why; the main suspicion and why; the other possibilities with what speaks for and against each; what would tell them apart; the test to ask about; how urgent it is; a short paragraph to hand to a doctor. Then, if research could change that reply, register the plain answer again: the research target is the narrowed question in general terms, with nothing that identifies them; later_inputs.asked holds all their messages in order, the newest included; and follow that result. If they say to research it now, register the same way and research the likeliest reading, danger signs first in the answer.",
  "Danger signs from the planning call: <list>. Pages it returned: <urls>.",
  "research_receipt: <receipt> Keep it only for that later research.",
];
const TEXT_B_URGENT = [
  "AskRigor's planning call read the person's words as describing a sign that needs care now or today. Your whole reply this turn, in their language: the urgent action first (what to do, how soon, where), then what to tell whoever sees them. No list of causes, no questions, no research; make no other call and no web search, and end your turn. If your own reading finds a more urgent sign, lead with it. Signs the call found: <list>. If they later ask for research, register the plain answer again with all their messages in later_inputs.asked.",
];
const TEXT_B_NEXT_STEP = "First look only this turn, in the person's language: the opening line 'AskRigor's first look, before any research: nothing below is checked yet.', research_plan.danger_signs and your own, three lists of possibilities, what to do now, research_plan.questions, the 'research it now' line. No other call, no web search, no finalize_research. End your turn. When they answer: reply first under 'Still before any research: not checked yet.' (what changed, the main suspicion, the test to ask about, how urgent it is); then, if research could change that, register the plain answer again for the narrowed question in general terms, with all their messages in later_inputs.asked.";
const TEXT_D = [
  "If the person's words describe a sign that needs care now or today, give them the urgent action in your first lines, in their language, before any other call.",
];
const STEP_4_SENTENCE = "Everything else is lane research, with the tasks of step 3, and so is any dose or use for a " +
  "person, except where the paragraph on lane first_look below applies.";

const COMBINATIONS = [false, true].flatMap((accounting) => [false, true].map((indirect) => ({ accounting, indirect })));

// The planning call: its rubric and its schema ---------------------------------------------------------------------------

describe("the planning call's rubric and schema with the first-look rule (owner answer 457)", () => {
  it("has text A word for word in step 4 after the paragraph on lane light, and step 4's sentence names first_look", () => {
    const { text, version } = researchPlannerRubric({ accounting: false, indirect: false, firstLook: true });
    expect(unwrapped(FIRST_LOOK_RUBRIC)).toBe(TEXT_A.join(" "));
    expect(text.split(FIRST_LOOK_RUBRIC)).toHaveLength(2);
    // After the paragraph on lane light, before step 5.
    expect(unwrapped(text)).toContain(`could_change conclusion), and no method audit. ${TEXT_A.join(" ")} 5. Whether the ` +
      "person told the assistant to go on.");
    expect(unwrapped(text).split(STEP_4_SENTENCE)).toHaveLength(2);
    expect(unwrapped(RESEARCH_PLANNER_RUBRIC)).not.toContain(STEP_4_SENTENCE);
    expect(version).toBe(`${RESEARCH_PLANNER_RUBRIC_VERSION}+first_look.1`);
    // Put back, the two changes are the rubric again: nothing else differs.
    expect(FIRST_LOOK_RUBRIC_CHANGES.reduce((back, { from, to }) => back.replace(to, () => from), text))
      .toBe(RESEARCH_PLANNER_RUBRIC);
    for (const { from } of FIRST_LOOK_RUBRIC_CHANGES) expect(RESEARCH_PLANNER_RUBRIC.split(from), from).toHaveLength(2);
    // The lines it changes are wrapped as the rubric's are.
    const before = new Set(RESEARCH_PLANNER_RUBRIC.split("\n"));
    for (const line of text.split("\n").filter((line) => !before.has(line))) {
      expect(line.length, line).toBeLessThanOrEqual(118);
    }
  });

  it("combines with the claims' rule and evidence one step away, each combination under its own version", () => {
    const withIt = COMBINATIONS.map((rules) => researchPlannerRubric({ ...rules, firstLook: true }));
    const without = COMBINATIONS.map((rules) => researchPlannerRubric(rules));
    expect(new Set([...withIt, ...without].map(({ version }) => version)).size).toBe(8);
    expect(new Set([...withIt, ...without].map(({ text }) => text)).size).toBe(8);
    withIt.forEach(({ text, version }, index) => {
      expect(version).toBe(`${without[index]!.version}+first_look.1`);
      expect(FIRST_LOOK_RUBRIC_CHANGES.reduce((back, { from, to }) => back.replace(to, () => from), text))
        .toBe(without[index]!.text);
      expect(text.split(CLAIMS_RUBRIC).length - 1).toBe(COMBINATIONS[index]!.accounting ? 1 : 0);
      for (const { to } of INDIRECT_RUBRIC_CHANGES) expect(text.split(to).length - 1).toBe(COMBINATIONS[index]!.indirect ? 1 : 0);
    });
    // The same strings on every call, so the API's prompt cache can serve them.
    COMBINATIONS.forEach((rules, index) => expect(researchPlannerRubric({ ...rules, firstLook: true })).toBe(withIt[index]));
  });

  it("is off when left out or false: the rubric, its version and the schema are exactly today's", () => {
    COMBINATIONS.forEach((rules) => {
      expect(researchPlannerRubric({ ...rules, firstLook: false })).toBe(researchPlannerRubric(rules));
      expect(researchPlannerRubric(rules).text).not.toContain("first_look");
    });
    expect(researchPlannerRubric({ accounting: false, indirect: false })).toEqual({ text: RESEARCH_PLANNER_RUBRIC,
      version: RESEARCH_PLANNER_RUBRIC_VERSION });
    expect(researchPlannerRubric({ accounting: true, indirect: false, firstLook: false }).text)
      .toBe(RESEARCH_PLANNER_CLAIMS_RUBRIC);
    expect(researchPlannerOutputSchema({ accounting: false, indirect: false })).toBe(RESEARCH_PLANNER_OUTPUT_SCHEMA);
    expect(researchPlannerOutputSchema({ accounting: true, indirect: true, firstLook: false }))
      .toBe(RESEARCH_PLANNER_CLAIMS_OUTPUT_SCHEMA);
    expect(RESEARCH_PLANNER_OUTPUT_SCHEMA.properties.lane.enum).toEqual(["research", "light", "aside"]);
    expect(JSON.stringify(RESEARCH_PLANNER_OUTPUT_SCHEMA)).not.toContain("first_look");
    expect(JSON.stringify(RESEARCH_PLANNER_CLAIMS_OUTPUT_SCHEMA)).not.toContain("first_look");
  });

  it("adds lane first_look and a required, nullable first_look object to the schema, and nothing else", () => {
    for (const [made, from] of [[RESEARCH_PLANNER_FIRST_LOOK_OUTPUT_SCHEMA, RESEARCH_PLANNER_OUTPUT_SCHEMA],
      [RESEARCH_PLANNER_CLAIMS_FIRST_LOOK_OUTPUT_SCHEMA, RESEARCH_PLANNER_CLAIMS_OUTPUT_SCHEMA]] as const) {
      expect(made.properties.lane.enum).toEqual(["research", "light", "aside", "first_look"]);
      expect(made.required).toEqual([...from.required, "first_look"]);
      const { first_look: property, lane: _lane, ...rest } = made.properties;
      const { lane: _before, ...restBefore } = from.properties;
      expect(rest).toEqual(restBefore);
      const [object, nothing] = property.anyOf;
      expect(nothing).toEqual({ type: "null" });
      expect(object.required).toEqual(["urgent_now", "danger_signs", "questions", "sources"]);
      expect(object.additionalProperties).toBe(false);
      expect(object.properties.danger_signs.items.required).toEqual(["sign", "how_soon", "where"]);
      expect(object.properties.questions.items.required).toEqual(["question", "would_change"]);
      // Structured outputs take no length limits: researchPlanOf enforces them.
      expect(JSON.stringify(property)).not.toMatch(/minItems|maxItems|maxLength|minLength/u);
    }
    expect(researchPlannerOutputSchema({ accounting: true, indirect: false, firstLook: true }))
      .toBe(RESEARCH_PLANNER_CLAIMS_FIRST_LOOK_OUTPUT_SCHEMA);
  });
});

// The planning call's reply: the guard -----------------------------------------------------------------------------------

const KEY = "sk-ant-api03-synthetic-key-for-tests-only-0123456789";
const SEARCHED_PAGE = "https://example.org/a-page-on-throat-pain";
const SEARCHED = new Set([SEARCHED_PAGE]);
const DRAFT = {
  urgent_now: false,
  danger_signs: [
    { sign: "Trouble breathing, or unable to swallow saliva", how_soon: "now", where: "emergency services" },
    { sign: "A lump in the neck that stays", how_soon: "within days", where: "their doctor" },
  ],
  questions: [
    { question: "Who is it for, and how old are they?", would_change: "which signs matter and how urgent it is" },
    { question: "When did it start, and is it getting better or worse?", would_change: "infection or something slower" },
  ],
  sources: [SEARCHED_PAGE, "https://made-up.example/never-searched"],
};
const FIRST_LOOK_REPLY = { about: "Pain in the person's own throat.", steering_choice: "none", lane: "first_look",
  tasks: [], discovery_searches: [], person_said_go_on: false, first_look: DRAFT };
const TASK = { task: "Search studies of throat pain that lasts", kind: "study_search", could_change: "conclusion",
  person_asked: false, sources: 1, discovery: false };
const look = (first_look: unknown, extra: Record<string, unknown> = {}) => ({ ...FIRST_LOOK_REPLY, first_look, ...extra });

describe("the reply read as a first look only under its guard (owner answer 457)", () => {
  it("keeps the draft with the word none, the person's words and one to ten signs and one to three questions", () => {
    expect(researchPlanOf(FIRST_LOOK_REPLY, 1, KEY, false, true, undefined, SEARCHED)).toEqual({
      about: FIRST_LOOK_REPLY.about, steering_choice: "none", tasks: [], lane: "first_look", searches: 1, goOn: false,
      firstLook: { urgentNow: false, dangerSigns: DRAFT.danger_signs, questions: DRAFT.questions,
        // Only the page the call's own searches returned.
        sources: [SEARCHED_PAGE] } });
    // Tasks a reply listed anyway are not kept: a first look does no research.
    expect(researchPlanOf(look(DRAFT, { tasks: [TASK] }), 2, KEY, false, true, undefined, SEARCHED)).toMatchObject({
      lane: "first_look", tasks: [] });
    // The search the guard needs is register_plain_answer's to check, as for lane aside, so the call's second request
    // can supply it.
    expect(researchPlanOf(FIRST_LOOK_REPLY, 0, KEY, false, true, undefined, SEARCHED)).toMatchObject({
      lane: "first_look", searches: 0 });
  });

  it("with urgent_now needs no question, and keeps none", () => {
    for (const questions of [[], DRAFT.questions]) {
      expect(researchPlanOf(look({ ...DRAFT, urgent_now: true, questions }), 1, KEY, false, true, undefined, SEARCHED))
        .toMatchObject({ lane: "first_look", firstLook: { urgentNow: true, questions: [] } });
    }
  });

  it("reads any other first_look reply as research, which a reply with no task is not", () => {
    const tooMany = Array.from({ length: FIRST_LOOK_LIMITS.dangerSigns + 1 }, (_, index) =>
      ({ sign: `Sign ${index + 1}`, how_soon: "today", where: "their doctor" }));
    const fourQuestions = [...DRAFT.questions, ...DRAFT.questions];
    const broken: Array<[string, unknown, Record<string, unknown>]> = [
      ["no draft", null, {}],
      ["no danger sign", { ...DRAFT, danger_signs: [] }, {}],
      ["eleven danger signs", { ...DRAFT, danger_signs: tooMany }, {}],
      ["no question", { ...DRAFT, questions: [] }, {}],
      ["four questions", { ...DRAFT, questions: fourQuestions }, {}],
      ["urgent with four questions", { ...DRAFT, urgent_now: true, questions: fourQuestions }, {}],
      ["an empty sign", { ...DRAFT, danger_signs: [{ ...DRAFT.danger_signs[0]!, where: " " }] }, {}],
      ["a question with the key in it", { ...DRAFT, questions: [{ ...DRAFT.questions[0]!, question: KEY }] }, {}],
      ["no urgent_now", { ...DRAFT, urgent_now: undefined }, {}],
      ["a question named in step 2", DRAFT, { steering_choice: "Who is it for?" }],
    ];
    for (const [label, draft, extra] of broken) {
      expect(researchPlanOf(look(draft, extra), 1, KEY, false, true, undefined, SEARCHED), label).toBeUndefined();
      // With tasks, it is research, as any reply in doubt.
      expect(researchPlanOf(look(draft, { ...extra, tasks: [TASK] }), 1, KEY, false, true, undefined, SEARCHED), label)
        .toMatchObject({ lane: "research", tasks: [{ task: TASK.task }] });
      expect(researchPlanOf(look(draft, { ...extra, tasks: [TASK] }), 1, KEY, false, true, undefined, SEARCHED), label)
        .not.toHaveProperty("firstLook");
    }
    // Without the person's own words it is no first look either.
    expect(researchPlanOf(FIRST_LOOK_REPLY, 1, KEY, false, false, undefined, SEARCHED)).toBeUndefined();
  });

  it("is no plan at all for a call made without the rule, as before the lane", () => {
    expect(researchPlanOf(FIRST_LOOK_REPLY, 1, KEY)).toBeUndefined();
    expect(researchPlanOf(look(DRAFT, { tasks: [TASK] }), 1, KEY)).toBeUndefined();
    // Any other lane is read as it was, with first_look given or not.
    const research = { ...FIRST_LOOK_REPLY, lane: "research", tasks: [TASK], first_look: null };
    const { first_look: _dropped, ...before } = research;
    expect(researchPlanOf(research, 1, KEY, false, true, undefined, SEARCHED)).toEqual(researchPlanOf(before, 1, KEY));
  });

  it("limits every text and keeps at most six searched pages, each once and only an http address", () => {
    const long = "word ".repeat(200);
    const pages = Array.from({ length: 9 }, (_, index) => `https://example.org/page-${index}`);
    const searched = new Set([...pages, "javascript:alert(1)", "https://example.org/with space"]);
    const plan = researchPlanOf(look({ ...DRAFT,
      danger_signs: [{ sign: long, how_soon: long, where: long }],
      questions: [{ question: long, would_change: long }],
      sources: ["javascript:alert(1)", "https://example.org/with space", pages[0]!, ` ${pages[0]!} `, ...pages] }),
    1, KEY, false, true, undefined, searched)!;
    const draft = plan.firstLook!;
    expect(draft.dangerSigns[0]!.sign.length).toBe(FIRST_LOOK_LIMITS.sign);
    expect(draft.dangerSigns[0]!.how_soon.length).toBe(FIRST_LOOK_LIMITS.howSoon);
    expect(draft.dangerSigns[0]!.where.length).toBe(FIRST_LOOK_LIMITS.where);
    expect(draft.questions[0]!.question.length).toBe(FIRST_LOOK_LIMITS.question);
    expect(draft.questions[0]!.would_change.length).toBe(FIRST_LOOK_LIMITS.wouldChange);
    expect(draft.sources).toEqual(pages.slice(0, FIRST_LOOK_LIMITS.sources));
  });
});

// The call ---------------------------------------------------------------------------------------------------------------

type Body = Anthropic.Beta.MessageCreateParamsNonStreaming;
/** A reply whose search returned the given pages, with the plan as its last text block. */
const apiReply = (plan: unknown, pages: readonly string[] = [SEARCHED_PAGE]) => ({ id: "msg", type: "message",
  role: "assistant", model: "claude-opus-5-5", stop_reason: "end_turn", stop_sequence: null, content: [
    { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "throat pain danger signs" } },
    { type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: pages.map((url) =>
      ({ type: "web_search_result", url, title: "A page", encrypted_content: "x", page_age: null })) },
    { type: "text", text: JSON.stringify(plan), citations: null },
  ], usage: { input_tokens: 300, output_tokens: 600, cache_creation_input_tokens: 0, cache_read_input_tokens: 0,
    server_tool_use: { web_search_requests: 1, web_fetch_requests: 0 } } }) as unknown as Anthropic.Beta.BetaMessage;
const SOURCE: ResearchPlannerSource = { asked: "I have some pain in my throat", researchTarget: "What can cause throat pain",
  quickAnswer: "Most throat pain comes from a viral infection.", claims: ["Most throat pain comes from a viral infection."] };
const RESEARCH_REPLY = { about: "Throat pain.", steering_choice: "none", lane: "research", tasks: [TASK],
  discovery_searches: [], person_said_go_on: false, first_look: null };

function apiPlanner(reply: (body: Body) => Anthropic.Beta.BetaMessage = () => apiReply(FIRST_LOOK_REPLY)) {
  const bodies: Body[] = [];
  const planner = createResearchPlanner({
    env: { ASKRIGOR_RESEARCH_PLANNER: "on", ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "/run/secret/key" } as NodeJS.ProcessEnv,
    readFile: () => `${KEY}\n`, log: () => undefined,
    client: () => ({ beta: { messages: { create: async (body: Body) => { bodies.push(body); return reply(body); } } } }),
  });
  return { planner, bodies };
}

describe("AskRigor's own planning call with the first-look rule", () => {
  it("sends text A's rubric and the first-look schema only when asked, with the same bundle", async () => {
    const { planner, bodies } = apiPlanner();
    await planner.plan(SOURCE, "account-a");
    await planner.plan({ ...SOURCE, firstLook: false, asked: "other words" }, "account-a");
    await planner.plan({ ...SOURCE, firstLook: true }, "account-a");
    const systems = bodies.map((body) => (body.system as Array<{ text: string }>)[0]!.text);
    const schemas = bodies.map((body) => (body.output_config as { format: { schema: unknown } }).format.schema);
    expect(systems).toEqual([RESEARCH_PLANNER_RUBRIC, RESEARCH_PLANNER_RUBRIC,
      researchPlannerRubric({ accounting: false, indirect: false, firstLook: true }).text]);
    expect(schemas).toEqual([RESEARCH_PLANNER_OUTPUT_SCHEMA, RESEARCH_PLANNER_OUTPUT_SCHEMA,
      RESEARCH_PLANNER_FIRST_LOOK_OUTPUT_SCHEMA]);
    expect(bodies[2]!.messages).toEqual(bodies[0]!.messages);
    expect(researchPlannerBundle({ ...SOURCE, firstLook: true }, "2026-12-02"))
      .toEqual(researchPlannerBundle(SOURCE, "2026-12-02"));
  });

  it("keeps only pages the call's own searches returned", async () => {
    const message = apiReply(FIRST_LOOK_REPLY, [SEARCHED_PAGE, " https://example.org/second "]);
    expect([...searchedAddresses(message)]).toEqual([SEARCHED_PAGE, "https://example.org/second"]);
    // A search that failed returns an error object, not a list: no page.
    expect([...searchedAddresses({ ...message, content: [{ type: "web_search_tool_result", tool_use_id: "s",
      content: { type: "web_search_tool_result_error", error_code: "unavailable" } }] } as unknown as
      Anthropic.Beta.BetaMessage)]).toEqual([]);
    const { planner } = apiPlanner(() => message);
    const call = await planner.plan({ ...SOURCE, firstLook: true }, "account-a");
    expect(call.planning).toMatchObject({ status: "planned", plan: { lane: "first_look",
      firstLook: { sources: [SEARCHED_PAGE] } } });
    // A page the model wrote that no search returned is never kept.
    const { planner: unsearched } = apiPlanner(() => apiReply(FIRST_LOOK_REPLY, ["https://example.org/other"]));
    expect((await unsearched.plan({ ...SOURCE, firstLook: true }, "account-a")).planning)
      .toMatchObject({ plan: { firstLook: { sources: [] } } });
  });

  it("never serves a first look from the hour's cache to words that carry the person's answers", async () => {
    const { planner, bodies } = apiPlanner((body) => {
      const bundle = JSON.parse((body.messages[0]!.content as string)) as { asked: string };
      return apiReply(bundle.asked.includes("three weeks") ? RESEARCH_REPLY : FIRST_LOOK_REPLY);
    });
    const first = await planner.plan({ ...SOURCE, firstLook: true }, "account-a");
    expect(first).toMatchObject({ cached: false, planning: { plan: { lane: "first_look" } } });
    // The same words again within the hour: the same plan, with no new call.
    expect(await planner.plan({ ...SOURCE, firstLook: true }, "account-a")).toMatchObject({ cached: true,
      planning: { plan: { lane: "first_look" } } });
    expect(bodies).toHaveLength(1);
    // The person's answers added, the same research target: a new call, whose plan is research.
    const answered = { ...SOURCE, firstLook: true, asked: `${SOURCE.asked}\n\nMe, 40, three weeks, one side.`,
      latestMessage: "Me, 40, three weeks, one side." };
    expect(await planner.plan(answered, "account-a")).toMatchObject({ cached: false,
      planning: { plan: { lane: "research" } } });
    expect(bodies).toHaveLength(2);
    // The final check finds the lane of each plan: the first look's words, and the newest plan for the research target.
    expect(await planner.lane(SOURCE.asked, "account-a")).toBe("first_look");
    expect(await planner.lane(undefined, "account-a", SOURCE.researchTarget)).toBe("research");
    // A plan made without the rule is another plan: the cache never serves one for the other.
    expect((await planner.plan(SOURCE, "account-a")).cached).toBe(false);
    expect(bodies).toHaveLength(3);
  });
});

// register_plain_answer and inspect ---------------------------------------------------------------------------------------

const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const,
  proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const,
};
const PLAIN = { researchTarget: SOURCE.researchTarget, text: SOURCE.quickAnswer, claims: [...SOURCE.claims] };
type Result = CallToolResult & { structuredContent?: Record<string, unknown> };
const words = (result: Result): string => result.content.map((block) => block.type === "text" ? block.text : "").join("\n");
/**
 * A result's own content blocks, as the tool built them: for an app other than ChatGPT, AskRigor adds the structured
 * content as JSON last (tool-result.ts, resultForClient), which this checks and leaves out.
 */
function own(result: Result, chatGpt = false): Result["content"] {
  if (chatGpt) return result.content;
  expect(result.content.at(-1)).toEqual({ type: "text", text: JSON.stringify(withoutGuidanceField(result.structuredContent as Record<string, unknown>)) });
  return result.content.slice(0, -1);
}
const ownWords = (result: Result, chatGpt = false): string =>
  own(result, chatGpt).map((block) => block.type === "text" ? block.text : "").join("\n");
/**
 * What an app reads of a result already shaped for it: ChatGPT, its text and structured content; another app, its text,
 * which ends with the structured content as JSON (clientResultBytes before the shaping).
 */
const readBytes = (result: Result, chatGpt = false): number => chatGpt
  ? Buffer.byteLength(JSON.stringify({ content: result.content, structuredContent: result.structuredContent }))
  : Buffer.byteLength(words(result));

/** A planner that answers from memory, recording what it was asked. */
function memoryPlanner(planning: () => ResearchPlannerCall["planning"], paused = false) {
  const sources: ResearchPlannerSource[] = [];
  const planner: ResearchPlanner = { enabled: true, dailyCapUsd: 3, lane: async () => undefined,
    ...(paused ? { pausedUntil: () => Date.now() + 60_000 } : {}),
    plan: async (source) => {
      sources.push(source);
      return { planning: paused ? { status: "skipped", reason: "off" } : planning(), cached: false, costUsd: 0,
        milliseconds: 1 };
    } };
  return { planner, sources };
}
const firstLookPlan = (draft: unknown = DRAFT, searches = 1) =>
  ({ status: "planned" as const, plan: researchPlanOf(look(draft), searches, KEY, false, true, undefined, SEARCHED)! });

const SIGNING_SECRET = "first-look-test-secret-0123456789abcdef";

async function tool(firstLook: string | undefined, planner: ResearchPlanner | undefined,
  options: Partial<RegisterToolsOptions> = {}) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SIGNING_SECRET);
  vi.stubEnv("ASKRIGOR_RESEARCH_PLANNER", "off");
  for (const name of ["ASKRIGOR_CLAIM_ACCOUNTING", "ASKRIGOR_HRP_CORE", "ASKRIGOR_PLAN_INDIRECT",
    "ASKRIGOR_CLOSING_COMPARISON", "ASKRIGOR_FULL_PROTOCOL"]) vi.stubEnv(name, "off");
  vi.stubEnv("ASKRIGOR_FIRST_LOOK", firstLook);
  const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-research-identity-secret-with-at-least-thirty-two-bytes"),
    now: () => "2026-12-02T10:00:00.000Z" });
  for (const subject of ["auth0|dev", "auth0|person"]) await service.acceptFreeContributor(subject, AGREEMENT);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("auth0|dev"));
  let handler: ((input: unknown, extra?: unknown) => Promise<CallToolResult>) | undefined;
  registerTools({ registerTool: (name: string, _config: unknown, execute: typeof handler) => {
    if (name === "manage_research_access") handler = execute;
  } } as unknown as McpServer, { researchAccessRequired: true, mcpSurface: "/mcp", researchContributorAccessService: service,
    ...(planner === undefined ? {} : { researchPlanner: planner }), ...options });
  const call = async (input: Record<string, unknown>, subject = "auth0|dev", chatGpt = false): Promise<Result> =>
    await handler!(input, { ...(chatGpt ? { _meta: { "openai/test": true } } : {}), authInfo: { token: "t",
      clientId: "c", scopes: ["research:use"], expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } } }) as Result;
  return { call, service };
}
const register = { action: "register_plain_answer", plainAnswer: PLAIN, later_inputs: { asked: SOURCE.asked } };

describe("the switch (ASKRIGOR_FIRST_LOOK)", () => {
  it("is on only when enabled", () => {
    expect(firstLookEnabledFromEnv(undefined)).toBe(false);
    for (const value of ["", "on", "dev", "trial", "true", "ENABLED"]) expect(firstLookEnabledFromEnv(value), value).toBe(false);
    expect(firstLookEnabledFromEnv("enabled")).toBe(true);
    expect(firstLookEnabledFromEnv(" enabled ")).toBe(true);
  });

  it("asks the planning call for a first look only for a dev account while it is enabled", async () => {
    for (const [value, subject, asked] of [[undefined, "auth0|dev", false], ["off", "auth0|dev", false],
      ["enabled", "auth0|dev", true]] as const) {
      const memory = memoryPlanner(() => ({ status: "planned", plan: researchPlanOf(RESEARCH_REPLY, 1)! }));
      const { call } = await tool(value, memory.planner);
      await call(register, subject);
      expect(memory.sources.map((source) => source.firstLook === true), String(value)).toEqual([asked]);
    }
  });

  it("changes nothing for another account, a plan of AskRigor's own or a step aside", async () => {
    const plans: Array<[string, () => ResearchPlannerCall["planning"]]> = [
      ["research", () => ({ status: "planned", plan: researchPlanOf(RESEARCH_REPLY, 1)! })],
      ["light", () => ({ status: "planned", plan: researchPlanOf({ ...RESEARCH_REPLY, lane: "light",
        tasks: [{ ...TASK, kind: "full_text" }] }, 1)! })],
      ["aside", () => ({ status: "planned", plan: researchPlanOf({ ...RESEARCH_REPLY, lane: "aside" }, 1)! })],
      ["failed", () => ({ status: "skipped", reason: "error" })],
    ];
    for (const [label, planning] of plans) {
      const results: Record<string, unknown> = {};
      for (const value of [undefined, "enabled"]) {
        const { call } = await tool(value, memoryPlanner(planning).planner);
        // Another account: as with the switch off. Receipts carry the time, so they are left out of the comparison.
        results[`${value}:person`] = withoutReceipts(await call(register, "auth0|person"));
        results[`${value}:person:inspect`] = await call({ action: "inspect" }, "auth0|person");
        if (label !== "failed") results[`${value}:dev`] = withoutReceipts(await call(register, "auth0|dev"));
      }
      expect(results["enabled:person"], label).toEqual(results["undefined:person"]);
      expect(results["enabled:person:inspect"], label).toEqual(results["undefined:person:inspect"]);
      // A plan AskRigor made or a step aside, on the dev account, is as with the switch off.
      if (label !== "failed") expect(results["enabled:dev"], label).toEqual(results["undefined:dev"]);
    }
  });
});

/** A result with its receipts, which carry the time they were signed, written as one placeholder. */
function withoutReceipts(result: Result): unknown {
  return JSON.parse(JSON.stringify(result).replace(/rr1~[A-Za-z0-9_~.=%+,!*'()-]+/gu, "<receipt>"));
}

// The fix round of draft #650, point 3b: the first look does not end silently. With ASKRIGOR_OWN_AI_PLANNER off, or
// trial with no window or the paid arm, AskRigor's own planning call makes the first look as before; with dev, a dev
// account's own AI plans, so there is no first look: the result is the planning request for the account's own AI. No
// test seam: the switch is read as the server reads it.
describe("the first look under ASKRIGOR_OWN_AI_PLANNER (draft #650, point 3b)", () => {
  it("gives the planned first look with the switch off or trial, and the caller's planning request with dev", async () => {
    for (const [mode, window, firstLook] of [[undefined, undefined, true], ["off", undefined, true],
      ["trial", undefined, true], ["trial", false, true], ["trial", true, false], ["dev", undefined, false]] as const) {
      const label = `${String(mode)} ${String(window)}`;
      vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", mode);
      const memory = memoryPlanner(() => firstLookPlan());
      const { call } = await tool("enabled", memory.planner, { researchTrialWindows: createResearchTrialWindows() });
      if (window !== undefined) {
        const opened = await call({ action: "set_research_trial", later_inputs: { researchTrial: {
          claimAccounting: false, hrpCore: false, indirectEvidence: false, minutes: 30, ownAiPlanner: window } } });
        expect(opened.isError, label).not.toBe(true);
      }
      const result = await call(register);
      expect(result.isError, words(result)).not.toBe(true);
      const content = result.structuredContent as Record<string, unknown>;
      if (firstLook) {
        expect(memory.sources.map((source) => source.firstLook === true), label).toEqual([true]);
        expect(content.research_plan, label).toMatchObject({ source: "askrigor_planning_call", lane: "first_look" });
        expect(content.next_step, label).toBe(TEXT_B_NEXT_STEP);
        expect(content, label).not.toHaveProperty("own_ai_planner");
      } else {
        expect(memory.sources, label).toEqual([]);
        expect(content, label).not.toHaveProperty("research_plan");
        expect(content, label).toMatchObject({ planner_trial: { source: "caller", status: "pending", cost_usd: 0 },
          own_ai_planner: expect.any(Object) });
        expect(words(result), label).not.toContain(FIRST_LOOK_LINE);
        expect(String(content.next_step), label).toContain(mode === "dev" ? OWN_AI_REGISTER_DEV : OWN_AI_REGISTER);
      }
    }
  });
});

describe("register_plain_answer in lane first_look (text B)", () => {
  it("hands over the first look and nothing of the research", async () => {
    const { call } = await tool("enabled", memoryPlanner(() => firstLookPlan()).planner);
    for (const chatGpt of [false, true]) {
      const result = await call(register, "auth0|dev", chatGpt);
      expect(result.isError, words(result)).not.toBe(true);
      const content = result.structuredContent as Record<string, unknown> & { research_receipt: string };
      const receipt = content.research_receipt;
      expect(receipt).toMatch(/^rr1~plain_answer~/u);
      const draft: FirstLookDraft = { urgentNow: false, dangerSigns: DRAFT.danger_signs, questions: DRAFT.questions,
        sources: [SEARCHED_PAGE] };
      // Text B, word for word, with the call's draft and the receipt where its placeholders are.
      const expected = TEXT_B.map((line) => line
        .replace("<questions>", questionsList(draft.questions))
        .replace("<list>", dangerSignsList(draft.dangerSigns))
        .replace("<urls>", SEARCHED_PAGE)
        .replace("<receipt>", receipt)).join("\n");
      expect(own(result, chatGpt)).toEqual([{ type: "text", text: expected }]);
      expect(firstLookGuidance(draft, receipt)).toBe(expected);
      expect(expected).toContain(`1. Start with this line, in their language: "${FIRST_LOOK_LINE}"`);
      expect(FIRST_LOOK_LINE).toBe("AskRigor's first look, before any research: nothing below is checked yet.");
      for (const { sign, how_soon, where } of DRAFT.danger_signs) for (const said of [sign, how_soon, where]) {
        expect(expected).toContain(JSON.stringify(said));
      }
      for (const { question, would_change } of DRAFT.questions) {
        expect(expected).toContain(`${JSON.stringify(question)} (would change: ${JSON.stringify(would_change)})`);
      }
      expect(expected).not.toContain("never-searched");
      // No research: plan_research and finalize_research only in "don't call"; no reminder of the final check, no menu,
      // no HRP core, no request for the person's words at the final check, nothing AskRigor holds.
      expect(expected.match(/plan_research|finalize_research/gu)).toEqual(["plan_research", "finalize_research"]);
      expect(expected).toContain("don't call plan_research or finalize_research");
      expect(expected).not.toContain(FINALIZE_REMINDER);
      expect(expected).not.toContain(URGENT_FIRST);
      expect(Object.keys(withoutGuidanceField(content)).sort()).toEqual(["next_step", "ok", "plainAnswer", "research_plan", "research_receipt"]);
      if (chatGpt) expect(content.ai_guidance).toBeUndefined();
      else expect(content.ai_guidance).toEqual(expect.arrayContaining([expect.stringContaining("research_plan.questions")]));
      expect(content.next_step).toBe(TEXT_B_NEXT_STEP);
      expect(FIRST_LOOK_NEXT_STEP).toBe(TEXT_B_NEXT_STEP);
      expect(content.research_plan).toEqual({ source: "askrigor_planning_call", about: FIRST_LOOK_REPLY.about,
        lane: "first_look", urgent_now: false, danger_signs: DRAFT.danger_signs, questions: DRAFT.questions,
        sources: [SEARCHED_PAGE], searches: 1 });
      expect(manageResearchAccessRuntimeOutputSchema.safeParse(withoutGuidanceField(content)).success).toBe(true);
    }
  });

  it("hands over only the urgent action when the person's words describe a sign that needs care now (B-urgent)", async () => {
    const { call } = await tool("enabled", memoryPlanner(() => firstLookPlan({ ...DRAFT, urgent_now: true })).planner);
    const result = await call(register);
    expect(result.isError, words(result)).not.toBe(true);
    const draft: FirstLookDraft = { urgentNow: true, dangerSigns: DRAFT.danger_signs, questions: [], sources: [SEARCHED_PAGE] };
    expect(own(result)).toEqual([{ type: "text", text: TEXT_B_URGENT[0]!.replace("<list>",
      dangerSignsList(draft.dangerSigns)) }]);
    expect(firstLookUrgentGuidance(draft)).toBe(ownWords(result));
    // Never the six steps, the questions or the receipt in the text.
    for (const absent of [FIRST_LOOK_STEP_1, FIRST_LOOK_STEP_3, FIRST_LOOK_STEP_6, DRAFT.questions[0]!.question,
      "research_receipt"]) expect(ownWords(result)).not.toContain(absent);
    expect(result.structuredContent?.next_step).toBe(FIRST_LOOK_URGENT_NEXT_STEP);
    expect(FIRST_LOOK_URGENT_NEXT_STEP).toBe(`${TEXT_B_URGENT[0]!.split(" No list of causes")[0]} No other call. End your ` +
      "turn.");
    expect(result.structuredContent?.research_plan).toMatchObject({ lane: "first_look", urgent_now: true, questions: [] });
    expect(readBytes(result)).toBeLessThanOrEqual(8_000);
  });

  it("stays small with every list at its longest", async () => {
    const longest = (limit: number, word: string) => `${word} `.repeat(limit).slice(0, limit);
    const pages = Array.from({ length: FIRST_LOOK_LIMITS.sources }, (_, index) =>
      `https://example.org/${"p".repeat(FIRST_LOOK_LIMITS.source - 30)}${index}`);
    const searched = new Set(pages);
    const full = { urgent_now: false,
      danger_signs: Array.from({ length: FIRST_LOOK_LIMITS.dangerSigns }, () => ({ sign: longest(500, "sign"),
        how_soon: longest(500, "soon"), where: longest(500, "where") })),
      questions: Array.from({ length: FIRST_LOOK_LIMITS.questions }, () => ({ question: longest(900, "question"),
        would_change: longest(900, "change") })),
      sources: pages };
    const plan = researchPlanOf(look(full, { about: longest(900, "about") }), 2, KEY, false, true, undefined, searched)!;
    expect(plan.firstLook!.sources).toHaveLength(FIRST_LOOK_LIMITS.sources);
    for (const urgent of [false, true]) {
      const { call } = await tool("enabled", memoryPlanner(() => ({ status: "planned",
        plan: { ...plan, firstLook: { ...plan.firstLook!, urgentNow: urgent, questions: urgent ? [] : plan.firstLook!.questions } } })).planner);
      for (const chatGpt of [false, true]) {
        const result = await call(register, "auth0|dev", chatGpt);
        expect(result.isError, words(result)).not.toBe(true);
        // As the app gets it (the result is already shaped for it): ChatGPT reads the text and the structured content;
        // another app reads the text, which then ends with the structured content as JSON, or the structured content.
        // About 6,000 tokens at most, against ChatGPT's cut of combined tool output near 10,000.
        expect(readBytes(result, chatGpt), `${urgent} ${chatGpt}`).toBeLessThanOrEqual(urgent ? 16_000 : 24_000);
        expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeLessThanOrEqual(urgent ? 8_000 : 12_000);
      }
    }
  });

  it("is not used without the person's words or a web search, nor for a plan made without the rule", async () => {
    for (const [label, planning, input] of [
      ["no search", () => firstLookPlan(DRAFT, 0), register],
      ["no words", () => firstLookPlan(), { action: "register_plain_answer", plainAnswer: PLAIN }],
    ] as const) {
      const { call } = await tool("enabled", memoryPlanner(planning).planner);
      const result = await call(input);
      expect(result.isError, label).not.toBe(true);
      expect(result.structuredContent?.research_plan_not_used, label).toBe("unreadable");
      expect(words(result), label).toContain(FINALIZE_REMINDER);
      expect(result.structuredContent?.research_plan, label).toBeUndefined();
    }
  });
});

const REGISTRATION_NOW = new Date("2026-12-02T10:00:00.000Z");

function pinRegistrationReceipts() {
  // Sign real receipts with a fixed clock and sequence so the entire result can be compared byte for byte.
  const sign = researchReceipts.issueResearchReceipt;
  vi.spyOn(researchReceipts, "issueResearchReceipt").mockImplementation((kind, claims, options) =>
    sign(kind, { ...claims, t: "1" }, { ...options, now: () => REGISTRATION_NOW }));
}

describe("register_plain_answer when the planning call was not used (owner answer 466a)", () => {
  it.each([true, false])("preserves full research authorization independently of the first look (%s)", async (authorized) => {
    pinRegistrationReceipts();
    const authorization = "Please continue with full research.";
    const input = { ...register, later_inputs: {
      asked: [SOURCE.asked, authorization],
      ...(authorized ? { full_research_authorization: authorization } : {}),
    } };
    const { call } = await tool("off", undefined);
    const off = await call(input);
    vi.stubEnv("ASKRIGOR_FIRST_LOOK", "enabled");
    const on = await call(input);
    expect(JSON.stringify(on)).toBe(JSON.stringify(off));
    const receipt = researchReceipts.verifyResearchReceipt(String(on.structuredContent?.research_receipt), {
      secret: SIGNING_SECRET, now: () => REGISTRATION_NOW,
    });
    expect(receipt).toMatchObject({ ok: true, kind: "plain_answer" });
    expect(receipt.ok && receipt.claims.fr).toBe(authorized ? "1" : undefined);
    expect(words(on).includes(FULL_RESEARCH_PENDING_REQUEST)).toBe(authorized);
  });

  // The per-account call ceiling is retired (draft #650), so its reason, account_limit, is gone; the shared day's budget
  // is the one limit left, and it is a case here as before.
  const reasons = ["error", "timeout", "refusal", "unreadable", "daily_budget"] as const;
  const cases: Array<[string, () => ResearchPlanner | undefined, typeof reasons[number]?]> = [
    ["not configured", () => undefined],
    ["off", () => ({
      ...memoryPlanner(() => ({ status: "skipped", reason: "off" })).planner, enabled: false,
    })],
    ["paused", () => memoryPlanner(() => ({ status: "skipped", reason: "off" }), true).planner],
    ["turned off during registration", () => memoryPlanner(() => ({ status: "skipped", reason: "off" })).planner],
    ["exception", () => memoryPlanner(() => { throw new Error("Planner failed"); }).planner, "error"],
    ...reasons.map((reason): [string, () => ResearchPlanner, typeof reason] =>
      [reason, () => memoryPlanner(() => ({ status: "skipped", reason })).planner, reason]),
  ];

  it.each(cases)("returns the same registration with the switch on and off: %s", async (_label, planner, reason) => {
    pinRegistrationReceipts();
    const input = { ...register, later_inputs: { ...register.later_inputs, framing: {
      likely_question: PLAIN.researchTarget, redirecting_questions: ["Which side hurts?"],
    } } };
    const { call, service } = await tool("off", planner());
    for (const style of ["guided", "balanced", "autonomous"] as const) {
      await service.setResearchSteering("auth0|dev", { style });
      const results = [];
      for (const value of ["off", "enabled"]) {
        vi.stubEnv("ASKRIGOR_FIRST_LOOK", value);
        const replies = [];
        for (const chatGpt of [false, true]) {
          const result = await call(input, "auth0|dev", chatGpt);
          expect(result.isError, words(result)).not.toBe(true);
          expect(result.structuredContent?.research_plan_not_used).toBe(reason);
          expect(result.structuredContent).not.toHaveProperty("research_plan");
          expect(words(result)).toContain(FINALIZE_REMINDER);
          expect(manageResearchAccessRuntimeOutputSchema.safeParse(withoutGuidanceField(result.structuredContent!)).success).toBe(true);
          expect(readBytes(result, chatGpt)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
          replies.push(JSON.stringify(result));
        }
        results.push(replies);
      }
      expect(results[1], style).toEqual(results[0]);
    }
  });

  it("stays within what a client takes with the longest registration", async () => {
    const claims = Array.from({ length: 5 }, (_, index) => `Claim ${index + 1} ${"x".repeat(230)}.`);
    const { call } = await tool("enabled", undefined);
    const result = await call({ action: "register_plain_answer", plainAnswer: { researchTarget: "t".repeat(5_000),
      text: claims.join(" "), claims }, later_inputs: { asked: "a".repeat(6_000), framing: {
        likely_question: "q".repeat(500), redirecting_questions: ["r".repeat(300), "s".repeat(300), "u".repeat(300)],
        premise_doubts: ["d".repeat(300)] } } });
    expect(result.isError, words(result)).not.toBe(true);
    expect(words(result)).toContain(FINALIZE_REMINDER);
    expect(readBytes(result)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
  });
});

describe("inspect (text D)", () => {
  it("starts with text D, word for word, in its text and next_step, only where the switch holds", async () => {
    expect(FIRST_LOOK_INSPECT).toBe(TEXT_D[0]);
    for (const chatGpt of [false, true]) {
      const on = await tool("enabled", memoryPlanner(() => firstLookPlan()).planner);
      const dev = await on.call({ action: "inspect" }, "auth0|dev", chatGpt);
      expect(words(dev).startsWith(`${FIRST_LOOK_INSPECT} `)).toBe(true);
      expect(String(dev.structuredContent?.next_step).startsWith(`${FIRST_LOOK_INSPECT} `)).toBe(true);
      expect(manageResearchAccessRuntimeOutputSchema.safeParse(withoutGuidanceField(dev.structuredContent!)).success).toBe(true);
      // Another account, and the switch off: as before.
      const person = await on.call({ action: "inspect" }, "auth0|person", chatGpt);
      expect(words(person)).not.toContain(FIRST_LOOK_INSPECT);
      const off = await tool("off", memoryPlanner(() => firstLookPlan()).planner);
      const before = await off.call({ action: "inspect" }, "auth0|dev", chatGpt);
      expect(words(before)).not.toContain(FIRST_LOOK_INSPECT);
      expect(ownWords(dev, chatGpt)).toBe(`${FIRST_LOOK_INSPECT} ${ownWords(before, chatGpt)}`);
      expect(dev.structuredContent).toEqual({ ...before.structuredContent,
        next_step: `${FIRST_LOOK_INSPECT} ${String(before.structuredContent?.next_step)}` });
    }
  });

  it("comes before the full-protocol line", async () => {
    const { call } = await tool("enabled", undefined);
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "dev");
    const result = await call({ action: "inspect" });
    expect(words(result).startsWith(`${FIRST_LOOK_INSPECT} ${FULL_PROTOCOL_INSPECT}`)).toBe(true);
    expect(String(result.structuredContent?.next_step).startsWith(`${FIRST_LOOK_INSPECT} ${FULL_PROTOCOL_INSPECT}`))
      .toBe(true);
  });
});

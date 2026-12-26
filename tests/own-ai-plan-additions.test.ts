// Owner answer 497b (10 December 2026): a third way in the own-AI planner trial. The person's AI plans, AskRigor checks
// the plan, the paid planner reads it with the same planning rules and names only what is missing or wrong, and the
// research runs on the AI's plan plus those additions, each marked and kept apart. Off by default, and only for a dev
// account's own test window. No test reaches the network: the planner's client is a fake, and the tool's planner answers
// from memory.
import Anthropic from "@anthropic-ai/sdk";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  DEFAULT_RESEARCH_STEERING,
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OWN_AI_ADDITIONS_NOT_RECOGNISED, OWN_AI_NOTHING_ADDED, addedTask, planWithAdditions }
  from "../apps/research-mcp/src/own-ai-planner.js";
import {
  PLAN_ADDITIONS_CLAIMS_OUTPUT_SCHEMA,
  PLAN_ADDITIONS_INSTRUCTION,
  PLAN_ADDITIONS_LIMITS,
  PLAN_ADDITIONS_OUTPUT_SCHEMA,
  PLAN_ADDITIONS_SKIP_REASONS,
  PLAN_ADDITION_MARK,
  additionMenuBinding,
  additionTaskNumbers,
  additionsWithin,
  ownPlanForAdditions,
  planAdditionsOf,
  recognisedAdditions,
  skippedAdditions,
  type PlanAddition,
  type PlanAdditionsCall,
} from "../apps/research-mcp/src/plan-additions.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import {
  RESEARCH_PLANNER_OUTPUT_SCHEMA,
  RESEARCH_PLANNER_RUBRIC,
  createResearchPlanner,
  researchPlanOf,
  researchPlannerBundle,
  type ResearchPlan,
  type ResearchPlanner,
  type ResearchPlannerClient,
  type ResearchPlannerSource,
} from "../apps/research-mcp/src/research-planner.js";
import {
  createResearchTrialWindows,
  ownAiPlanAdditionsTrial,
  researchTrialInputSchema,
  researchTrialState,
  researchTrialText,
  type ResearchSwitchModes,
} from "../apps/research-mcp/src/research-trial.js";
import {
  PLAN_LIMITS,
  planResearch,
  type PlanTask,
  type ResearchMenuInput,
} from "../apps/research-mcp/src/research-steering.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

const SECRET = "plan-additions-test-secret-0123456789abcdef";
const KEY = "sk-ant-api03-synthetic-key-for-tests-only-0123456789";
const IDENTITY_SECRET = new TextEncoder().encode("synthetic-research-identity-secret-with-at-least-thirty-two-bytes");
const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const,
  proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const,
};

const SOURCE: ResearchPlannerSource = {
  asked: "What might help with this persistent symptom?",
  researchTarget: "What might help with a persistent symptom",
  quickAnswer: "Several options may help. Rest helps some people.",
  claims: ["Rest helps some people."],
};
const PLAIN = { researchTarget: SOURCE.researchTarget, text: SOURCE.quickAnswer, claims: [...SOURCE.claims] };

/** The AI's plan, as the own-AI arm's tests submit it: open discovery, people's reports, a checklist and a reading. */
const SUBMITTED = {
  status: "submitted",
  screen_searches: 1,
  requirements: {
    open_discovery: true,
    open_discovery_not_applicable_reason: null,
    community_discovery: true,
    family_follow_up_task: 3,
    options_checklist: { status: "required", module: "TreatmentLandscapeAndVideoSelectionGate", task: 3 },
    reading_depth: "full_text",
  },
  reply: {
    about: "This question asks what else could help with a persistent symptom.",
    steering_choice: "none",
    lane: "research",
    person_said_go_on: false,
    tasks: [
      { task: "Find recent options by symptom and outcome; read past page one.", kind: "study_search", discovery: true },
      { task: "See what people tried by searching the symptom in their words; read past page one.",
        kind: "forum_thread", discovery: true },
      { task: "Use the treatment-options checklist and search newly found families by name.",
        kind: "study_search", discovery: false },
      { task: "Read the key comparative study in full to check outcomes and harms.", kind: "full_text", discovery: false },
    ].map((task) => ({ ...task, could_change: "conclusion", person_asked: false, sources: 1 })),
    discovery_searches: [
      { source: "pubmed", query: "persistent symptom recovery", sort: "relevance" },
      { source: "europe_pmc", query: "persistent symptom function", sort: "relevance" },
      { source: "clinical_trials", query: "persistent symptom", sort: "date" },
      { source: "reddit", query: "persistent symptom what finally worked", sort: "relevance" },
      { source: "youtube", query: "persistent symptom get back to daily life", sort: "relevance" },
    ],
  },
};
const LOOKUP_REGISTRATION = {
  action: "register_plain_answer",
  plainAnswer: {
    researchTarget: "Outcome score reported in the Example Trial article",
    text: "The article reports a score of two.",
    claims: ["The article reports a score of two."],
  },
  later_inputs: { asked: ["What outcome score does the Example Trial article report?"] },
};
const LOOKUP = {
  ...SUBMITTED,
  requirements: {
    open_discovery: false,
    open_discovery_not_applicable_reason: "The question asks for one result in a named source.",
    community_discovery: false,
    family_follow_up_task: null,
    options_checklist: { status: "not_applicable", reason: "The question asks for a reported result in the article." },
    reading_depth: "full_text",
  },
  reply: { ...SUBMITTED.reply, about: "A result in one named article.", lane: "light",
    tasks: [{ ...SUBMITTED.reply.tasks[3]!, task: "Open the Example Trial article and quote the reported score." }],
    discovery_searches: [] },
};

/** The AI's plan as AskRigor reads it once checked: the plan the additions are made to. */
const AI_PLAN: ResearchPlan = researchPlanOf(SUBMITTED.reply, 1, KEY, false, true)!;

const ADDITIONS: PlanAddition[] = [
  { task: "Check reported harms of the options found, in trial safety tables.", kind: "abstract_screen",
    could_change: "conclusion", why: "The plan reads benefit but not harms across options.", corrects_task: null },
  { task: "Read the comparative study's harms table in full, not only its outcomes.", kind: "full_text",
    could_change: "confidence", why: "Task 4 reads outcomes; harms decide whether an option is safe.", corrects_task: 4 },
];
const added = (additions: PlanAddition[] = ADDITIONS, costUsd = 0.07): PlanAdditionsCall =>
  ({ adding: { status: "added", additions }, cached: false, costUsd, milliseconds: 21 });

type Body = Anthropic.Beta.MessageCreateParamsNonStreaming;
function message(reply: unknown, overrides: Record<string, unknown> = {}): Anthropic.Beta.BetaMessage {
  return {
    id: "msg_synthetic", type: "message", role: "assistant", model: "claude-opus-5-5", stop_reason: "end_turn",
    stop_sequence: null,
    content: [
      { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "persistent symptom" } },
      { type: "text", text: typeof reply === "string" ? reply : JSON.stringify(reply), citations: null },
    ],
    usage: { input_tokens: 300, output_tokens: 600, cache_creation_input_tokens: 0, cache_read_input_tokens: 15_000,
      server_tool_use: { web_search_requests: 1, web_fetch_requests: 0 } },
    ...overrides,
  } as unknown as Anthropic.Beta.BetaMessage;
}
const REPLY = { additions: ADDITIONS.map(({ task, kind, could_change, why, corrects_task }) =>
  ({ task, kind, could_change, why, corrects_task, person_asked: false, sources: 1 })) };

function realPlanner(options: { env?: Record<string, string>; reply?: (body: Body) => Anthropic.Beta.BetaMessage | Promise<never> } = {}) {
  const bodies: Body[] = [];
  const logs: string[] = [];
  const client = (): ResearchPlannerClient => ({ beta: { messages: { create: async (body) => {
    bodies.push(body);
    return await (options.reply ?? (() => message(REPLY)))(body);
  } } } });
  const made = createResearchPlanner({
    env: { ASKRIGOR_RESEARCH_PLANNER: "on", ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "/run/secret/claude-key", ...options.env },
    readFile: () => `${KEY}\n`, client, log: (line) => logs.push(line),
  });
  return { planner: made, bodies, logs };
}

describe("reading the paid planner's additions (owner answer 497b)", () => {
  const line = (text: string, limit: number) => {
    const plain = text.replace(/\s+/gu, " ").trim();
    return plain === "" ? undefined : plain.length <= limit ? plain : `${plain.slice(0, limit - 1)}…`;
  };

  it("keeps each addition apart from the AI's tasks, with why and what it corrects", () => {
    expect(planAdditionsOf(REPLY, AI_PLAN, line, true)).toEqual(ADDITIONS);
  });

  it("leaves out a repeat of the AI's own line, an unreadable line and a correction of no task of the AI's", () => {
    const additions = planAdditionsOf({ additions: [
      { ...REPLY.additions[0], task: `  ${AI_PLAN.tasks[3]!.task.toUpperCase()} ` },
      { ...REPLY.additions[0], task: "  " },
      { ...REPLY.additions[1], corrects_task: 9 },
      { ...REPLY.additions[1], task: "Another task", corrects_task: 0, person_asked: true, sources: 40 },
    ] }, AI_PLAN, line, false);
    expect(additions).toEqual([
      { ...ADDITIONS[1], corrects_task: null },
      { task: "Another task", kind: "full_text", could_change: "confidence", why: ADDITIONS[1]!.why, sources: 10,
        corrects_task: null },
    ]);
  });

  it("compares a long repeated task before shortening its menu line", () => {
    const task = "Find studies ".repeat(14).trim();
    expect(task.length).toBeGreaterThan(PLAN_ADDITIONS_LIMITS.line);
    const plan = { ...AI_PLAN, tasks: [{ ...AI_PLAN.tasks[0]!, task }, ...AI_PLAN.tasks.slice(1)] };
    const proposals = [{ ...REPLY.additions[0], task: task.toUpperCase() }, REPLY.additions[1]];
    expect(planAdditionsOf({ additions: proposals }, plan, line, true)).toEqual([ADDITIONS[1]]);
  });

  it("takes no more than the menu has room for after the AI's tasks, and cuts a line so the mark fits", () => {
    const many = { additions: Array.from({ length: 6 }, (_, index) => ({ ...REPLY.additions[0], task: `Task ${index} ` +
      "x".repeat(300) })) };
    const four = planAdditionsOf(many, AI_PLAN, line, true)!;
    expect(four).toHaveLength(PLAN_ADDITIONS_LIMITS.additions);
    for (const addition of four) {
      expect(addition.task.length).toBeLessThanOrEqual(PLAN_ADDITIONS_LIMITS.line);
      expect(addedTask(addition).task.length).toBeLessThanOrEqual(PLAN_LIMITS.task);
    }
    const full: ResearchPlan = { ...AI_PLAN, tasks: Array.from({ length: 10 }, (_, index) =>
      ({ ...AI_PLAN.tasks[3]!, task: `AI task ${index}` })) };
    expect(planAdditionsOf(many, full, line, true)).toHaveLength(PLAN_LIMITS.tasks - 10);
  });

  it("reads the claims an addition covers only with the claims' accounting, each once and within the claims", () => {
    const reply = { additions: [{ ...REPLY.additions[0], claims: [2, 1, 2, 0, 7, "x"] },
      { ...REPLY.additions[1], claims: [] }] };
    expect(planAdditionsOf(reply, AI_PLAN, line, true, 3)).toEqual([{ ...ADDITIONS[0], claims: [1, 2] }, ADDITIONS[1]]);
    expect(planAdditionsOf(reply, AI_PLAN, line, true)).toEqual(ADDITIONS);
    expect(addedTask({ ...ADDITIONS[0]!, claims: [1, 2] }).claims).toEqual([1, 2]);
    expect(addedTask(ADDITIONS[0]!)).not.toHaveProperty("claims");
  });

  it("reads a reply in any other shape as no addition", () => {
    for (const reply of [null, "text", {}, { additions: [{ task: "A task", kind: "unknown", could_change: "conclusion",
      why: "x" }] }, { additions: "none" }]) {
      expect(planAdditionsOf(reply, AI_PLAN, line, true), JSON.stringify(reply)).toBeUndefined();
    }
    expect(planAdditionsOf({ additions: [] }, AI_PLAN, line, true)).toEqual([]);
  });

  // The review of 12 Dec 2026, finding 2: proposals that only repeat the plan found nothing to add, as an empty reply;
  // a blank proposal among them still makes the reply unreadable.
  it("reads a reply whose proposals all repeat the plan as none, and one with a blank proposal as unreadable", () => {
    const repeats = { additions: [{ ...REPLY.additions[0], task: AI_PLAN.tasks[0]!.task },
      { ...REPLY.additions[1], task: ` ${AI_PLAN.tasks[2]!.task.toLowerCase()}` }] };
    expect(planAdditionsOf(repeats, AI_PLAN, line, true)).toEqual([]);
    const withBlank = { additions: [...repeats.additions, { ...REPLY.additions[0], why: " " }] };
    expect(planAdditionsOf(withBlank, AI_PLAN, line, true)).toBeUndefined();
  });
});

describe("the plan the research runs on (owner answer 497b)", () => {
  it("keeps the AI's plan whole and first, and marks each addition after it", () => {
    const before = structuredClone(AI_PLAN);
    const improved = planWithAdditions(AI_PLAN, ADDITIONS);
    expect(AI_PLAN).toEqual(before);
    expect(improved.tasks.slice(0, AI_PLAN.tasks.length)).toEqual(AI_PLAN.tasks);
    for (let index = 0; index < AI_PLAN.tasks.length; index++) expect(improved.tasks[index]).toBe(AI_PLAN.tasks[index]);
    const { tasks: _tasks, ...rest } = improved;
    const { tasks: _aiTasks, ...aiRest } = AI_PLAN;
    expect(rest).toEqual(aiRest);
    expect(improved.tasks.slice(AI_PLAN.tasks.length)).toEqual([
      { task: PLAN_ADDITION_MARK + ADDITIONS[0]!.task, kind: "abstract_screen", could_change: "conclusion" },
      { task: PLAN_ADDITION_MARK + ADDITIONS[1]!.task, kind: "full_text", could_change: "confidence" },
    ]);
    for (const task of improved.tasks.slice(AI_PLAN.tasks.length)) {
      expect(task).not.toHaveProperty("discovery");
      expect(task).not.toHaveProperty("claims");
    }
  });
});

describe("what plan_research recommends on the improved plan (owner answer 497b)", () => {
  // The reviewer's case of 11 Dec 2026: an addition that could change the conclusion met an AI task that could change how
  // sure the answer is, and took its place within the check-back allowance.
  const aiTasks: PlanTask[] = [
    { task: "Search studies on the options", kind: "study_search", could_change: "conclusion", sources: 3 },
    { task: "Read the key comparative study in full", kind: "full_text", could_change: "confidence", sources: 2 },
  ];
  const harms: PlanAddition = { task: "Screen abstracts of harms trials", kind: "abstract_screen",
    could_change: "conclusion", sources: 5, why: "The plan reads no harms.", corrects_task: null };
  const menu = (tasks: readonly PlanTask[], extra: Partial<ResearchMenuInput> = {}): ResearchMenuInput =>
    ({ research_target: "t", plain_answer_receipt: "r", steering_choice: "none", tasks: [...tasks], ...extra });
  const steering = { ...DEFAULT_RESEARCH_STEERING };
  const tasksOf = (result: ReturnType<typeof planResearch>) => result.recommended.map(({ task }) => task);
  const improvedTasks = (additions: PlanAddition[], tasks: PlanTask[] = aiTasks) =>
    planWithAdditions({ ...AI_PLAN, tasks }, additions).tasks;

  it("gives the AI's own tasks the recommendation they get without additions, and the additions on top", () => {
    const alone = planResearch(menu(aiTasks), steering);
    expect(tasksOf(alone)).toEqual([1, 2]);
    const improved = menu(improvedTasks([harms]));
    const added = new Set([aiTasks.length + 1]);
    expect([...added]).toEqual([3]);
    const result = planResearch(improved, steering, undefined, undefined, undefined, added);
    expect(tasksOf(result)).toEqual([1, 2, 3]);
    expect(result.recommended.slice(0, 2)).toEqual(alone.recommended);
    // Without the third arm's receipt the marked line is a task like any other: plan_research is as it was, and the
    // addition takes the AI's task 2's place, which is what the third arm must never do.
    expect(tasksOf(planResearch(improved, steering))).toEqual([1, 3]);
  });

  it("never changes the AI's own recommendation, whatever the additions could change and however long they are", () => {
    const changes = ["conclusion", "confidence", "detail"] as const;
    for (const first of changes) {
      for (const second of changes) {
        for (const addedChange of changes) {
          for (const sources of [1, 4, 10]) {
            const tasks = [{ ...aiTasks[0]!, could_change: first }, { ...aiTasks[1]!, could_change: second },
              { task: "Search the trial registry for ongoing trials", kind: "trial_registry" as const,
                could_change: "confidence" as const, sources: 6 }];
            const additions = [{ ...harms, could_change: addedChange, sources },
              { ...harms, task: "Read the largest harms trial in full", kind: "full_text" as const, sources: 2 }];
            const improved = menu(improvedTasks(additions, tasks));
            const label = JSON.stringify([first, second, addedChange, sources]);
            const own = tasksOf(planResearch(menu(tasks), steering));
            const result = tasksOf(planResearch(improved, steering, undefined, undefined, undefined,
              new Set(additions.map((_, i) => tasks.length + i + 1))));
            expect(result.filter((task) => task <= tasks.length), label).toEqual(own);
            // Each addition the menu's own judgments would take is recommended on top; one that adds detail only is not.
            expect(result.filter((task) => task > tasks.length), label).toEqual(
              additions.flatMap(({ could_change }, index) => could_change === "detail" ? [] : [tasks.length + index + 1]));
          }
        }
      }
    }
  });

  it("takes an otherwise unrequested detail addition when the person gives a go-ahead for everything", () => {
    const detail = { ...harms, could_change: "detail" as const };
    const improved = menu(improvedTasks([detail]));
    const added = new Set([aiTasks.length + 1]);
    expect(tasksOf(planResearch(improved, steering, undefined, undefined, undefined, added))).toEqual([1, 2]);
    const all = menu(improved.tasks, { person_go_ahead: "all", person_reason: "Do everything on it." });
    expect(tasksOf(planResearch(all, steering, undefined, undefined, undefined, added))).toEqual([1, 2, 3]);
  });

  it("recommends detail additions requested by the person or covering an accounted claim", () => {
    const detail = { ...harms, could_change: "detail" as const };
    const improved = menu(improvedTasks([{ ...detail, person_asked: true }, { ...detail, task: "Check the claim" }]));
    const planned = planResearch(improved, steering, undefined, undefined, [{ claim: 1, tasks: [4] }], new Set([3, 4]));
    expect(tasksOf(planned)).toEqual([1, 2, 3, 4]);
    expect(planned.tasks[3]?.could_change).toBe("confidence");
  });

  it("leaves the person's own allocation as they gave it", () => {
    const improved = menu(improvedTasks([harms]), { allocation: [{ task: 2, minutes: 4 }], person_answered: true });
    expect(planResearch(improved, steering, undefined, undefined, undefined, new Set([3]))
      .recommended).toEqual([{ task: 2, minutes: 4 }]);
  });

  it("binds the addition numbers to the accepted tasks even when a caller uses the display mark", () => {
    const tasks = improvedTasks([harms], aiTasks.map(t => ({ ...t, task: PLAN_ADDITION_MARK + t.task })));
    const binding = additionMenuBinding(tasks, aiTasks.length);
    expect([...additionTaskNumbers(tasks, binding)!]).toEqual([3]);
    expect(additionTaskNumbers([...tasks].reverse(), binding)).toBeUndefined();
    expect(additionTaskNumbers(tasks, "1")).toBeUndefined();
  });

  // The review of 12 Dec 2026, finding 1: the receipt signs each addition's own line, with what a menu may write out or
  // leave out filled in, and how many tasks are the AI's; the AI's own tasks are not signed.
  it("recognises each addition by its own line after the AI's tasks, whatever the AI's own tasks now say", () => {
    const tasks = improvedTasks([harms, { ...harms, task: "Read the largest harms trial in full", kind: "full_text" }]);
    const binding = additionMenuBinding(tasks, aiTasks.length);
    expect(recognisedAdditions(tasks, binding)).toEqual({ signed: 2, tasks: [3, 4] });
    const written = tasks.map((task) => ({ ...task, sources: task.sources ?? 1, person_asked: false, discovery: false,
      task: `  ${task.task.replace(" ", "   ")} ` }));
    expect(recognisedAdditions(written, binding)).toEqual({ signed: 2, tasks: [3, 4] });
    const retyped = [{ ...tasks[0]!, task: "Other words", minutes: [1, 9] as [number, number] }, ...tasks.slice(1)];
    expect(recognisedAdditions(retyped, binding)).toEqual({ signed: 2, tasks: [3, 4] });
    for (const changed of [{ sources: 6 }, { minutes: [1, 2] as [number, number] }, { could_change: "detail" as const },
      { person_asked: true }, { discovery: true }, { claims: [1] }, { loop: "people_to_studies" as const }]) {
      expect(recognisedAdditions([...tasks.slice(0, 3), { ...tasks[3]!, ...changed }], binding), JSON.stringify(changed))
        .toEqual({ signed: 2, tasks: [3] });
    }
    // Each signed line is one task; a line before the AI's tasks' count is not an addition; a binding that is not one is
    // read as none.
    expect(recognisedAdditions([...tasks, tasks[3]!], binding)).toEqual({ signed: 2, tasks: [3, 4] });
    expect(recognisedAdditions([tasks[2]!, tasks[0]!, tasks[3]!], binding)).toEqual({ signed: 2, tasks: [3] });
    for (const bad of ["2", "0.abcdefghijklmnop", "2.short", `2.${"a".repeat(16)}.${"b".repeat(16)}.${"c".repeat(16)}.` +
      `${"d".repeat(16)}.${"e".repeat(16)}`, `x.${"a".repeat(16)}`]) {
      expect(recognisedAdditions(tasks, bad), bad).toBeUndefined();
    }
  });
});

describe("the paid planner's addition request (owner answer 497b)", () => {
  it("sends the AI's plan with the same rubric and inputs, and asks only for what is missing or wrong", async () => {
    const { planner, bodies } = realPlanner();
    const result = await planner.addToPlan!(SOURCE, AI_PLAN, "account-a");
    expect(result).toMatchObject({ adding: { status: "added", additions: ADDITIONS }, cached: false });
    expect(result.costUsd).toBeGreaterThan(0);
    expect(bodies).toHaveLength(1);
    const body = bodies[0]!;
    expect(body.system).toEqual([{ type: "text", text: RESEARCH_PLANNER_RUBRIC, cache_control: { type: "ephemeral" } }]);
    expect(body.tools).toEqual([{ type: "web_search_20260209", name: "web_search", max_uses: 2 }]);
    expect(body.output_config).toMatchObject({ effort: "low", format: { type: "json_schema",
      schema: PLAN_ADDITIONS_OUTPUT_SCHEMA } });
    expect(body.messages).toHaveLength(2);
    const sent = JSON.parse(body.messages[0]!.content as string) as Record<string, unknown>;
    const { today, ...bundle } = researchPlannerBundle(SOURCE, "2000-01-01");
    expect(sent).toMatchObject({ ...bundle, today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/u) });
    expect(today).toBe("2000-01-01");
    expect(sent.own_ai_plan).toEqual(ownPlanForAdditions(AI_PLAN));
    expect(body.messages[1]).toEqual({ role: "system", content: PLAN_ADDITIONS_INSTRUCTION });
  });

  it("gives the same plan's additions again within the hour with no new call, and calls anew for another plan", async () => {
    const { planner, bodies } = realPlanner();
    await planner.addToPlan!(SOURCE, AI_PLAN, "account-a");
    expect(await planner.addToPlan!(SOURCE, AI_PLAN, "account-a"))
      .toMatchObject({ adding: { status: "added" }, cached: true, costUsd: 0 });
    expect(bodies).toHaveLength(1);
    await planner.addToPlan!(SOURCE, { ...AI_PLAN, tasks: AI_PLAN.tasks.slice(0, 3) }, "account-a");
    await planner.addToPlan!(SOURCE, AI_PLAN, "account-b");
    expect(bodies).toHaveLength(3);
  });

  it("sends the excluded claim numbers and reasons and caches each review separately", async () => {
    const { planner, bodies } = realPlanner();
    for (const why of ["Outside the question.", "No outcome data.", "No outcome data."]) {
      const claims = { of: SOURCE.claims.slice(), leftOut: [{ claim: 1, why }] };
      await planner.addToPlan!({ ...SOURCE, accounting: true }, { ...AI_PLAN, claims }, "account-a");
    }
    expect(bodies.map(body => JSON.parse(body.messages[0]!.content as string).own_ai_plan.left_out))
      .toEqual([[{ claim: 1, why: "Outside the question." }], [{ claim: 1, why: "No outcome data." }]]);
  });

  it("cancels the addition-result expiry timer when the account pauses", async () => {
    vi.useFakeTimers();
    try {
      const { planner } = realPlanner();
      await planner.addToPlan!(SOURCE, AI_PLAN, "account-a");
      expect(vi.getTimerCount()).toBe(1);
      planner.pause!("account-a", 1);
      // Only the pause record's own expiry is still scheduled.
      expect(vi.getTimerCount()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("accepts further additions from the same account after a plan even with a legacy daily limit", async () => {
    const { planner, bodies } = realPlanner({
      env: { ASKRIGOR_RESEARCH_PLANNER_ACCOUNT_DAILY_CALLS: "1" },
      reply: (body) => message(body.messages.length === 1 ? SUBMITTED.reply : REPLY),
    });
    expect(PLAN_ADDITIONS_SKIP_REASONS).not.toContain("account_limit");
    expect((await planner.plan(SOURCE, "account-a")).planning.status).toBe("planned");
    for (let i = 0; i < 21; i += 1) {
      const source = { ...SOURCE, asked: `Distinct question ${i}` };
      expect(await planner.addToPlan!(source, AI_PLAN, "account-a"))
        .toMatchObject({ adding: { status: "added", additions: ADDITIONS }, cached: false });
    }
    expect(bodies).toHaveLength(22);
  });

  it("makes no call when the account is paused or the planner is off", async () => {
    const paused = realPlanner();
    paused.planner.pause!("account-a", 30);
    expect((await paused.planner.addToPlan!(SOURCE, AI_PLAN, "account-a")).adding)
      .toEqual({ status: "skipped", reason: "off" });
    expect(paused.bodies).toHaveLength(0);

    const off = realPlanner({ env: { ASKRIGOR_RESEARCH_PLANNER: "off" } });
    expect(off.planner.enabled).toBe(false);
    expect(off.planner.addToPlan).toBeUndefined();
  });

  it("makes no call when the day's cap cannot hold one more call", async () => {
    const capped = realPlanner({ env: { ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD: "0.1" } });
    expect(capped.planner.enabled).toBe(true);
    expect(await capped.planner.addToPlan!(SOURCE, AI_PLAN, "account-a"))
      .toEqual({ adding: { status: "skipped", reason: "daily_budget" }, cached: false, costUsd: 0, milliseconds: 0 });
    expect(capped.bodies).toHaveLength(0);
  });

  it("asks for the claims each addition covers when the claims are accounted for, as the AI's plan names them", async () => {
    const accounted: ResearchPlannerSource = { ...SOURCE, accounting: true };
    const plan = researchPlanOf({ ...SUBMITTED.reply, tasks: SUBMITTED.reply.tasks.map((task) => ({ ...task, claims: [] })),
      left_out: [{ claim: 1, why: "No task reads a study of rest." }] }, 1, KEY, false, true, SOURCE.claims)!;
    expect(plan.claims).toMatchObject({ leftOut: [{ claim: 1 }] });
    const { planner, bodies } = realPlanner({ reply: () => message({ additions: [{ ...REPLY.additions[0], claims: [1, 4] }] }) });
    const result = await planner.addToPlan!(accounted, plan, "account-a");
    expect(result.adding).toEqual({ status: "added", additions: [{ ...ADDITIONS[0], claims: [1] }] });
    expect(bodies[0]!.output_config).toMatchObject({ format: { type: "json_schema",
      schema: PLAN_ADDITIONS_CLAIMS_OUTPUT_SCHEMA } });
    const items = PLAN_ADDITIONS_CLAIMS_OUTPUT_SCHEMA.properties.additions.items;
    expect(items.required).toContain("claims");
    expect(PLAN_ADDITIONS_OUTPUT_SCHEMA.properties.additions.items.properties).not.toHaveProperty("claims");
  });

  it("never throws: a refusal, an unreadable reply and a failure are no additions", async () => {
    for (const [reply, reason] of [
      [() => message(REPLY, { stop_reason: "refusal" }), "refusal"],
      [() => message("not json"), "unreadable"],
      [() => message({ additions: "none" }), "unreadable"],
      [() => Promise.reject(new Error("connection lost")), "error"],
    ] as const) {
      const { planner, logs } = realPlanner({ reply });
      const result = await planner.addToPlan!(SOURCE, AI_PLAN, "account-a");
      expect(result.adding, reason).toEqual({ status: "skipped", reason });
      expect(logs, reason).toContain(`additions_${reason}`);
      expect(JSON.stringify(logs), reason).not.toContain("persistent");
    }
  });
});

describe("waiting for the addition request (owner answer 497b)", () => {
  const plannerWith = (addToPlan: ResearchPlanner["addToPlan"]): ResearchPlanner =>
    ({ enabled: true, dailyCapUsd: 3, lane: async () => undefined,
      plan: async () => { throw new Error("unused"); }, addToPlan });

  it("goes on without additions whatever the planner does, and passes on what it gives", async () => {
    expect(await additionsWithin(undefined, SOURCE, AI_PLAN, "account-a", 1_000)).toEqual(skippedAdditions("off"));
    expect(await additionsWithin(plannerWith(undefined), SOURCE, AI_PLAN, "account-a", 1_000))
      .toEqual(skippedAdditions("off"));
    const thrown = plannerWith(() => { throw new Error("thrown before any promise"); });
    expect((await additionsWithin(thrown, SOURCE, AI_PLAN, "account-a", 1_000)).adding).toEqual(skippedAdditions("error").adding);
    const rejected = plannerWith(async () => { throw new Error("rejected"); });
    expect((await additionsWithin(rejected, SOURCE, AI_PLAN, "account-a", 1_000)).adding).toEqual(skippedAdditions("error").adding);
    expect(await additionsWithin(plannerWith(async () => added()), SOURCE, AI_PLAN, "account-a", 1_000)).toEqual(added());
  });

  it("reports the outer timeout with elapsed time and unknown cost", async () => {
    const never = plannerWith(() => new Promise<PlanAdditionsCall>(() => undefined));
    vi.useFakeTimers();
    try {
      const waiting = additionsWithin(never, SOURCE, AI_PLAN, "account-a", 30);
      await vi.advanceTimersByTimeAsync(30);
      const timedOut = await waiting;
      expect(timedOut).toMatchObject({ adding: { status: "skipped", reason: "timeout" }, milliseconds: 30 });
      expect(timedOut.costUsd).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the third arm's switch (owner answer 497b)", () => {
  const TRIAL: ResearchSwitchModes = { claimAccounting: "off", hrpCore: "off", indirectEvidence: "off", fullProtocol: "off",
    closingComparison: "off", geminiFinalCheck: "off", healthDeclaration: "off", tableFacts: "off",
    evidenceMatch: "off", ownAiPlanner: "trial" };
  const base = { claimAccounting: false, hrpCore: false, indirectEvidence: false, minutes: 30 };

  it("is off when a window leaves it out, and holds only with the own-AI arm on a server in trial mode", () => {
    let at = Date.parse("2026-12-10T21:00:00Z");
    const windows = createResearchTrialWindows(() => at);
    expect(researchTrialInputSchema.safeParse({ ...base, ownAiPlanAdditions: true }).success).toBe(true);
    const twoArms = windows.set("account", { ...base, ownAiPlanner: true });
    expect(twoArms).not.toHaveProperty("ownAiPlanAdditions");
    expect(ownAiPlanAdditionsTrial(TRIAL, twoArms)).toBe(false);
    expect(researchTrialState(TRIAL, twoArms)).not.toHaveProperty("ownAiPlanAdditions");
    for (const key of ["evidenceMatch", "tableFacts"]) {
      expect(researchTrialState(TRIAL, twoArms)).not.toHaveProperty(key);
    }
    expect(researchTrialText(TRIAL, twoArms)).not.toContain("adding to your own AI's plan");

    const third = windows.set("account", { ...base, ownAiPlanner: true, ownAiPlanAdditions: true });
    expect(ownAiPlanAdditionsTrial(TRIAL, third)).toBe(true);
    expect(researchTrialState(TRIAL, third)).toMatchObject({ ownAiPlanner: true, ownAiPlanAdditions: true });
    expect(researchTrialText(TRIAL, third)).toContain("AskRigor's planner adding to your own AI's plan is on");
    expect(ownAiPlanAdditionsTrial({ ...TRIAL, ownAiPlanner: "off" }, third)).toBe(false);
    expect(ownAiPlanAdditionsTrial({ ...TRIAL, ownAiPlanner: "dev" }, third)).toBe(false);
    expect(ownAiPlanAdditionsTrial(TRIAL, windows.window("another account"))).toBe(false);
    at += base.minutes * 60_000;
    expect(ownAiPlanAdditionsTrial(TRIAL, windows.window("account"))).toBe(false);
    expect(ownAiPlanAdditionsTrial(TRIAL, windows.set("account", { ...base, ownAiPlanner: false,
      ownAiPlanAdditions: true }))).toBe(false);
  });
});

type Result = CallToolResult & { structuredContent?: Record<string, unknown> };
const words = (result: Result): string => result.content.map((block) => block.type === "text" ? block.text : "").join("\n");

function memoryPlanner(additions: (source: ResearchPlannerSource, plan: ResearchPlan) => PlanAdditionsCall
  | Promise<PlanAdditionsCall> = () => added(), extra: Partial<ResearchPlanner> = {}) {
  const plans: ResearchPlannerSource[] = [];
  const adds: Array<{ source: ResearchPlannerSource; plan: ResearchPlan; accountKey: string }> = [];
  const planner: ResearchPlanner = {
    enabled: true, dailyCapUsd: 3, lane: async () => undefined,
    plan: async (source) => {
      plans.push(source);
      return { planning: { status: "planned", plan: researchPlanOf({ ...SUBMITTED.reply }, 1)! }, cached: false,
        costUsd: 0.05, milliseconds: 12 };
    },
    addToPlan: async (source, plan, accountKey) => {
      adds.push({ source, plan: structuredClone(plan), accountKey });
      return await additions(source, plan);
    },
    ...extra,
  };
  return { planner, plans, adds };
}

async function fixture(mode: string | undefined, researchPlanner: ResearchPlanner, chatGpt = false) {
  vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", mode);
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  const store = new InMemoryResearchContributorAccessStore();
  const service = new ResearchContributorAccessService({ store, identitySecret: IDENTITY_SECRET });
  for (const subject of ["auth0|dev", "auth0|other-dev", "auth0|person"]) {
    await service.acceptFreeContributor(subject, AGREEMENT);
  }
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", ["auth0|dev", "auth0|other-dev"]
    .map((subject) => service.accountKeyForSubject(subject)).join(","));
  type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
  const handlers = new Map<string, Handler>();
  const options: RegisterToolsOptions = { researchAccessRequired: true, mcpSurface: "/mcp",
    researchContributorAccessService: service, researchPlanner,
    researchTrialWindows: createResearchTrialWindows() };
  registerTools({
    registerTool: (registered: string, _config: unknown, execute: Handler) => { handlers.set(registered, execute); },
  } as unknown as McpServer, options);
  return async (input: Record<string, unknown>, subject = "auth0|dev"): Promise<Result> =>
    await handlers.get("manage_research_access")!(input, { ...(chatGpt ? { _meta: { "openai/locale": "en" } } : {}), authInfo: { token: "synthetic-token",
      clientId: "synthetic-client", scopes: ["research:use"], expiresAt: Math.floor(Date.now() / 1_000) + 60,
      extra: { subject } } }) as Result;
}

describe("the third way in the planner trial (owner answer 497b)", () => {
  const registration = { action: "register_plain_answer", plainAnswer: PLAIN, later_inputs: { asked: [SOURCE.asked] } };
  const window = { claimAccounting: false, hrpCore: false, indirectEvidence: false, minutes: 30 };
  const open = (settings: Record<string, boolean>) =>
    ({ action: "set_research_trial", later_inputs: { researchTrial: { ...window, ...settings } } });
  const receiptOf = (result: Result): string => {
    expect(typeof result.structuredContent?.research_receipt, words(result)).toBe("string");
    return result.structuredContent!.research_receipt as string;
  };
  const submit = (receipt: string, plan: object = SUBMITTED, original: object = registration) => ({
    ...original, later_inputs: { ...(original as typeof registration).later_inputs, own_ai_plan: { ...plan, receipt } },
  });
  type Menu = { tasks: Array<{ task: string }>; steering_choice?: string; lane?: string; discovery_searches?: unknown };
  const menuOf = (result: Result): Menu =>
    (result.structuredContent?.planned_later_inputs as { researchMenu: Menu }).researchMenu;
  /** The menu without its receipt, which each registration signs anew. */
  const unsigned = (result: Result) => {
    const { plain_answer_receipt: receipt, ...menu } = menuOf(result) as Menu & { plain_answer_receipt?: string };
    expect(receipt).toEqual(expect.any(String));
    return menu;
  };
  /** The planning request without the receipt it carries. */
  const request = (result: Result) => {
    const { submission, ...rest } = result.structuredContent?.own_ai_planner as { submission: { receipt: string } };
    const { receipt, ...form } = submission;
    expect(receipt).toBe(result.structuredContent?.research_receipt);
    return { ...rest, submission: form };
  };

  /** The own-AI arm's accepted plan, the second way, as the comparison's baseline. */
  async function secondWay(plan: object = SUBMITTED) {
    const memory = memoryPlanner();
    const call = await fixture("trial", memory.planner);
    await call(open({ ownAiPlanner: true }));
    const accepted = await call(submit(receiptOf(await call(registration)), plan));
    expect(accepted.structuredContent, words(accepted)).toMatchObject({ ok: true });
    return { accepted, memory, call };
  }
  type Planned = { recommended: Array<{ task: number; minutes: number }>; tasks: Array<{ task: string }> };
  /** plan_research on the menu a registration handed over, as given or with other tasks. */
  const planOn = async (call: Awaited<ReturnType<typeof fixture>>, accepted: Result,
    tasks?: Array<{ task: string }>): Promise<Planned> => {
    const later = accepted.structuredContent?.planned_later_inputs as { researchMenu: Menu };
    const planned = await call({ action: "plan_research", later_inputs: { ...later,
      researchMenu: { ...later.researchMenu, ...(tasks === undefined ? {} : { tasks }) }, findings_save: "off" } });
    expect(planned.isError, words(planned)).not.toBe(true);
    return planned.structuredContent?.researchMenu as Planned;
  };
  const recommendedTasks = (planned: Planned) => planned.recommended.map(({ task }) => task);
  /** The AI's plan with its last task, a full reading, said to change only how sure the answer is. */
  const SUBMITTED_CONFIDENCE = { ...SUBMITTED, reply: { ...SUBMITTED.reply, tasks: SUBMITTED.reply.tasks.map((task, index) =>
    index === 3 ? { ...task, could_change: "confidence", sources: 2 } : task) } };
  /** An addition that could change the conclusion and fits the check-back allowance where the AI's task 4 would. */
  const LONG_HARMS: PlanAddition = { task: "Screen the abstracts of trials that report harms of each option.",
    kind: "abstract_screen", could_change: "conclusion", sources: 10, why: "The plan reads no harms.", corrects_task: null };

  it("is off by default: a window of the own-AI arm makes no addition call and its result is as before", async () => {
    const { accepted, memory } = await secondWay();
    expect(memory.adds).toHaveLength(0);
    expect(memory.plans).toHaveLength(0);
    expect(accepted.structuredContent?.planner_trial).toEqual({ source: "caller", status: "accepted", cost_usd: 0 });
    expect(accepted.structuredContent).not.toHaveProperty("plan_additions");
    expect(words(accepted)).not.toContain("paid planner");
    expect(menuOf(accepted).tasks.map(({ task }) => task)).toEqual(SUBMITTED.reply.tasks.map(({ task }) => task));
  });

  it.each([undefined, "off", "on", "dev"])("cannot be switched on while the server's own-AI switch is %s", async (mode) => {
    const memory = memoryPlanner();
    const call = await fixture(mode, memory.planner);
    const refused = await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    expect(refused.isError).toBe(true);
    const plain = await call(registration);
    if (mode === "dev") {
      expect(plain.structuredContent).toMatchObject({ planner_trial: { source: "caller", status: "pending", cost_usd: 0 } });
    } else {
      expect(plain.structuredContent).not.toHaveProperty("planner_trial");
    }
    expect(memory.adds).toHaveLength(0);
  });

  it("goes only with the own-AI arm, on a dev account's own window", async () => {
    const memory = memoryPlanner();
    const call = await fixture("trial", memory.planner);
    const alone = await call(open({ ownAiPlanAdditions: true }));
    expect(alone.isError).toBe(true);
    expect(words(alone)).toContain("ownAiPlanAdditions goes only with ownAiPlanner true");
    expect((await call(open({ ownAiPlanner: false, ownAiPlanAdditions: true }))).isError).toBe(true);
    expect((await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }), "auth0|person")).isError).toBe(true);

    const on = await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    expect(on.structuredContent?.researchTrial).toMatchObject({ ownAiPlanner: true, ownAiPlanAdditions: true });
    // Another dev account with no window, and an ordinary account, plan as before.
    const other = await call(registration, "auth0|other-dev");
    expect(other.structuredContent?.research_plan).toMatchObject({ source: "askrigor_planning_call" });
    expect(other.structuredContent).not.toHaveProperty("planner_trial");
    const ordinary = await call(registration, "auth0|person");
    expect(ordinary.structuredContent).not.toHaveProperty("planner_trial");
    expect(ordinary.structuredContent).not.toHaveProperty("own_ai_planner");
    expect(memory.adds).toHaveLength(0);
  });

  it("asks the person's AI for its plan exactly as the own-AI arm does, and adds only after the plan is accepted",
    async () => {
      const memory = memoryPlanner();
      const call = await fixture("trial", memory.planner);
      await call(open({ ownAiPlanner: true }));
      const second = await call(registration);
      await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
      const third = await call(registration);
      expect(request(third)).toEqual(request(second));
      expect(words(third).replaceAll(receiptOf(third), "")).toBe(words(second).replaceAll(receiptOf(second), ""));
      expect(third.structuredContent?.planner_trial).toEqual({ source: "caller", status: "pending", cost_usd: 0 });
      expect(third.structuredContent?.own_ai_planner).toMatchObject({ rubric: RESEARCH_PLANNER_RUBRIC,
        reply_schema: RESEARCH_PLANNER_OUTPUT_SCHEMA });
      expect(memory.adds).toHaveLength(0);

      const repair = await call(submit(receiptOf(third), { ...SUBMITTED, screen_searches: 0 }));
      expect(repair.structuredContent).toMatchObject({ ok: false, planner_trial: { status: "not_ready", cost_usd: 0 } });
      const fallback = await call(submit(receiptOf(third), { status: "unavailable" }));
      expect(fallback.structuredContent).toMatchObject({ ok: true,
        planner_trial: { status: "unavailable", cost_usd: 0 } });
      expect(memory.adds).toHaveLength(0);
      expect(memory.plans).toHaveLength(0);
    });

  it("runs the research on the AI's plan plus the additions, each marked and listed apart", async () => {
    const { accepted: baseline } = await secondWay();
    const memory = memoryPlanner();
    const call = await fixture("trial", memory.planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration))));
    expect(accepted.structuredContent, words(accepted)).toMatchObject({ ok: true });

    // The paid planner read the AI's checked plan, with the registration's own inputs.
    expect(memory.adds).toHaveLength(1);
    expect(memory.adds[0]!.plan).toEqual(AI_PLAN);
    expect(memory.adds[0]!.source).toMatchObject({ asked: SOURCE.asked, researchTarget: SOURCE.researchTarget,
      quickAnswer: SOURCE.quickAnswer, claims: SOURCE.claims });
    expect(memory.plans).toHaveLength(0);

    // The AI's plan stands as in the second way: what it is about, its question, lane, searches and tasks.
    expect(accepted.structuredContent?.research_plan).toEqual(baseline.structuredContent?.research_plan);
    const menu = menuOf(accepted);
    const before = menuOf(baseline);
    const count = before.tasks.length;
    expect(menu.tasks.slice(0, count)).toEqual(before.tasks);
    expect(menu.steering_choice).toBe(before.steering_choice);
    expect(menu.lane).toBe(before.lane);
    expect(menu.discovery_searches).toEqual(before.discovery_searches);

    // The additions come after, marked, and are listed apart with why.
    expect(menu.tasks.slice(count)).toEqual(ADDITIONS.map(addedTask));
    for (const task of menu.tasks.slice(count)) expect(task.task.startsWith(PLAN_ADDITION_MARK)).toBe(true);
    for (const task of menu.tasks.slice(0, count)) expect(task.task.startsWith(PLAN_ADDITION_MARK)).toBe(false);
    expect(accepted.structuredContent?.plan_additions).toEqual({ source: "askrigor_planning_call", tasks: [
      { task: count + 1, line: PLAN_ADDITION_MARK + ADDITIONS[0]!.task, kind: "abstract_screen",
        could_change: "conclusion", why: ADDITIONS[0]!.why, corrects_task: null },
      { task: count + 2, line: PLAN_ADDITION_MARK + ADDITIONS[1]!.task, kind: "full_text",
        could_change: "confidence", why: ADDITIONS[1]!.why, corrects_task: 4 },
    ] });
    expect(accepted.structuredContent?.planner_trial).toEqual({ source: "caller", status: "accepted", cost_usd: 0.07,
      planner_milliseconds: 21, cached: false, additions: { status: "added", tasks: [count + 1, count + 2] } });
    expect(words(accepted)).toContain(`added tasks ${count + 1} to ${count + 2} after your own tasks`);
    expect(String(accepted.structuredContent?.next_step)).toContain("Your own tasks are as you wrote them.");

    // plan_research takes the menu as handed over: the research runs on both, the AI's recommended tasks as in the
    // second way and the additions on top.
    const planned = await planOn(call, accepted);
    expect(planned.tasks.map(({ task }) => task)).toEqual(menu.tasks.map(({ task }) => task));
    const own = recommendedTasks(await planOn((await secondWay()).call, baseline));
    expect(recommendedTasks(planned)).toEqual([...own, count + 1, count + 2]);
  });

  it("never lets an addition take the place of the AI's own task in what plan_research recommends", async () => {
    const { accepted: baseline, call: baselineCall } = await secondWay(SUBMITTED_CONFIDENCE);
    const own = await planOn(baselineCall, baseline);
    expect(recommendedTasks(own)).toEqual([1, 2, 3, 4]);
    const memory = memoryPlanner(() => added([LONG_HARMS]));
    const call = await fixture("trial", memory.planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration)), SUBMITTED_CONFIDENCE));
    expect(menuOf(accepted).tasks).toHaveLength(5);
    const planned = await planOn(call, accepted);
    expect(recommendedTasks(planned)).toEqual([1, 2, 3, 4, 5]);
    expect(planned.recommended.slice(0, 4)).toEqual(own.recommended);
    // The same menu on a receipt the third arm did not sign is planned as any menu is, so no other account changes: there
    // the marked line is an ordinary task, which within the allowance would take task 4's place.
    const ordinary = await planOn(baselineCall, baseline, menuOf(accepted).tasks);
    expect(recommendedTasks(ordinary)).toEqual([1, 2, 3, 5]);
  });

  it("gives no extra time for a caller-written mark when the addition was skipped", async () => {
    const call = await fixture("trial", memoryPlanner(() => skippedAdditions("off")).planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const caller = { ...SUBMITTED_CONFIDENCE, reply: { ...SUBMITTED_CONFIDENCE.reply,
      tasks: [...SUBMITTED_CONFIDENCE.reply.tasks, { ...addedTask(LONG_HARMS), discovery: false, person_asked: false }] } };
    const accepted = await call(submit(receiptOf(await call(registration)), caller));
    expect(recommendedTasks(await planOn(call, accepted))).toEqual([1, 2, 3, 5]);
    expect(receiptOf(accepted)).not.toContain("own_add=");
  });

  it.each(["revised", "closed"])("uses ordinary time for a %s third-arm menu", async (change) => {
    const call = await fixture("trial", memoryPlanner(() => added([LONG_HARMS])).planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration)), SUBMITTED_CONFIDENCE));
    expect(recommendedTasks(await planOn(call, accepted))).toEqual([1, 2, 3, 4, 5]);
    const tasks = structuredClone(menuOf(accepted).tasks);
    if (change === "revised") tasks[4]!.task += " Revised.";
    else await call({ action: "set_research_trial", later_inputs: { researchTrial: { ...window, minutes: 0 } } });
    expect(recommendedTasks(await planOn(call, accepted, tasks))).toEqual([1, 2, 3, 5]);
  });

  // The review of 12 Dec 2026, finding 4: the receipt's additions count only for the research target it registered.
  it("uses ordinary time for the accepted task list under another research target", async () => {
    const call = await fixture("trial", memoryPlanner(() => added([LONG_HARMS])).planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration)), SUBMITTED_CONFIDENCE));
    expect(recommendedTasks(await planOn(call, accepted))).toEqual([1, 2, 3, 4, 5]);
    const later = accepted.structuredContent?.planned_later_inputs as { researchMenu: Menu };
    const other = await call({ action: "plan_research", later_inputs: { ...later,
      researchMenu: { ...later.researchMenu, research_target: "Another research target" }, findings_save: "off" } });
    const planned = other.structuredContent?.researchMenu as Planned & { target_matches_plain_answer?: boolean };
    expect(planned.tasks.map(({ task }) => task)).toEqual(menuOf(accepted).tasks.map(({ task }) => task));
    expect(planned.target_matches_plain_answer).toBe(false);
    expect(recommendedTasks(planned)).toEqual([1, 2, 3, 5]);
  });

  // The review of 12 Dec 2026, finding 1: the AI types the menu again when it calls plan_research, so its own tasks may
  // come back with a default written out, in other words or with a time range. The additions keep their place on top of
  // its tasks all the same, as decision 1b has it, and the result says they were recognised.
  type Task = { task: string; sources?: number; person_asked?: boolean; minutes?: [number, number] };
  it.each<[string, (tasks: Task[]) => void]>([
    ["sources: 1 written out on every task that left it out", (tasks) => {
      for (const task of tasks) task.sources ??= 1;
    }],
    ["person_asked: false written out on every task that left it out", (tasks) => {
      for (const task of tasks) task.person_asked ??= false;
    }],
    ["the AI's own task 1 reworded", (tasks) => { tasks[0]!.task = "Search recent options by symptom and outcome."; }],
    ["a time range added to the AI's own task 1", (tasks) => { tasks[0]!.minutes = [2, 4]; }],
  ])("keeps the additions on top of the AI's own tasks with %s", async (_label, retype) => {
    const call = await fixture("trial", memoryPlanner(() => added([LONG_HARMS])).planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration)), SUBMITTED_CONFIDENCE));
    const tasks = structuredClone(menuOf(accepted).tasks) as Task[];
    retype(tasks);
    expect(tasks).not.toEqual(menuOf(accepted).tasks);
    const later = accepted.structuredContent?.planned_later_inputs as { researchMenu: Menu };
    const planned = await call({ action: "plan_research", later_inputs: { ...later,
      researchMenu: { ...later.researchMenu, tasks }, findings_save: "off" } });
    expect(recommendedTasks(planned.structuredContent?.researchMenu as Planned)).toEqual([1, 2, 3, 4, 5]);
    expect(planned.structuredContent?.additions_recognised).toEqual({ status: "recognised", signed: 1, tasks: [5] });
    expect(words(planned)).not.toContain(OWN_AI_ADDITIONS_NOT_RECOGNISED);
  });

  it("says in plan_research's result when the receipt's additions were not recognised, and why", async () => {
    const call = await fixture("trial", memoryPlanner(() => added([ADDITIONS[0]!, LONG_HARMS])).planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration)), SUBMITTED_CONFIDENCE));
    const later = accepted.structuredContent?.planned_later_inputs as { researchMenu: Menu & { research_target: string } };
    const planWith = async (researchMenu: object) => await call({ action: "plan_research",
      later_inputs: { ...later, researchMenu: { ...later.researchMenu, ...researchMenu }, findings_save: "off" } });
    expect((await planWith({})).structuredContent?.additions_recognised)
      .toEqual({ status: "recognised", signed: 2, tasks: [5, 6] });
    // A revised addition is no longer the one the receipt signed, and a copy of an addition counts once.
    const revised = structuredClone(later.researchMenu.tasks);
    revised[4]!.task += " Revised.";
    const partly = await planWith({ tasks: [...revised, later.researchMenu.tasks[5]!] });
    expect(partly.structuredContent?.additions_recognised)
      .toEqual({ status: "partly", signed: 2, tasks: [6], reason: "menu_changed" });
    expect(words(partly)).toContain(OWN_AI_ADDITIONS_NOT_RECOGNISED);
    // An addition moved in among the AI's own tasks is not after them.
    const moved = [later.researchMenu.tasks[4]!, ...later.researchMenu.tasks.slice(0, 4), later.researchMenu.tasks[5]!];
    expect((await planWith({ tasks: moved })).structuredContent?.additions_recognised)
      .toEqual({ status: "partly", signed: 2, tasks: [6], reason: "menu_changed" });
    const otherTarget = await planWith({ research_target: "Another research target" });
    expect(otherTarget.structuredContent?.additions_recognised)
      .toEqual({ status: "not_recognised", signed: 2, tasks: [], reason: "research_target" });
    await call({ action: "set_research_trial", later_inputs: { researchTrial: { ...window, minutes: 0 } } });
    const closed = await planWith({});
    expect(closed.structuredContent?.additions_recognised)
      .toEqual({ status: "not_recognised", signed: 2, tasks: [], reason: "third_arm_off" });
    expect(words(closed)).toContain(OWN_AI_ADDITIONS_NOT_RECOGNISED);
    // A menu whose receipt signed no addition, the second way's, says nothing of them.
    const { accepted: second, call: secondCall } = await secondWay(SUBMITTED_CONFIDENCE);
    const plain = await secondCall({ action: "plan_research", later_inputs: {
      ...second.structuredContent?.planned_later_inputs as object, findings_save: "off" } });
    expect(plain.structuredContent).not.toHaveProperty("additions_recognised");
    expect(words(plain)).not.toContain(OWN_AI_ADDITIONS_NOT_RECOGNISED);
  });

  // GPT's case of the fix round: four additions that, with the menu written out in the text, exceed ChatGPT's byte limit.
  // Since the review of 12 Dec 2026 (finding 5) the compact text, which refers to planned_later_inputs, is tried with
  // the additions before they are given up, and here it carries them within the limit.
  it("keeps four additions with the compact text when the menu written out with them exceeds ChatGPT's byte limit",
    async () => {
      const extra = Array.from({ length: 4 }, (_, i) => ({ ...ADDITIONS[0]!, task: i + "検".repeat(168),
        why: "由".repeat(300) }));
      const memory = memoryPlanner(() => added(extra));
      const call = await fixture("trial", memory.planner, true);
      const original = { ...registration, plainAnswer: { ...PLAIN, researchTarget: "標".repeat(5000) } };
      await call(open({ ownAiPlanner: true }));
      const caller = await call(submit(receiptOf(await call(original)), SUBMITTED, original));
      expect(caller.structuredContent?.planner_trial).toMatchObject({ status: "accepted" });
      expect(Buffer.byteLength(JSON.stringify(caller))).toBeLessThanOrEqual(60_000);
      await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
      const accepted = await call(submit(receiptOf(await call(original)), SUBMITTED, original));
      expect(Buffer.byteLength(JSON.stringify(accepted))).toBeLessThanOrEqual(60_000);
      expect(accepted.structuredContent?.planner_trial).toMatchObject({ status: "accepted", cost_usd: 0.07,
        additions: { status: "added", tasks: [5, 6, 7, 8] } });
      // The full text was tried first and did not fit: the result's text refers to planned_later_inputs.
      expect(words(accepted)).not.toContain("these later_inputs, which carry the plan");
      expect(words(accepted)).toContain("planned_later_inputs as given");
      const { tasks, ...menu } = unsigned(accepted);
      const { tasks: callerTasks, ...callerMenu } = unsigned(caller);
      expect(menu).toEqual(callerMenu);
      expect(tasks.slice(0, callerTasks.length)).toEqual(callerTasks);
      expect(tasks.slice(callerTasks.length)).toEqual(extra.map(addedTask));
      expect((accepted.structuredContent?.plan_additions as { tasks: unknown[] }).tasks).toHaveLength(4);
      expect(memory.adds).toHaveLength(1);
    });

  it("requests repair before calling the planner if even the caller menu exceeds the client limit", async () => {
    const claims = Array.from({ length: 5 }, (_, i) => i + "問".repeat(240) + ".");
    const original = { ...registration, plainAnswer: { text: claims.join(" "), claims, researchTarget: "標".repeat(5000) } };
    const tasks = [...SUBMITTED.reply.tasks, ...Array.from({ length: 4 }, () => SUBMITTED.reply.tasks[3]!)]
      .map((task, i) => ({ ...task, task: i + "検".repeat(178) }));
    const large = { ...SUBMITTED, reply: { ...SUBMITTED.reply, about: "説".repeat(580), tasks } };
    const memory = memoryPlanner();
    const call = await fixture("trial", memory.planner, true);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const result = await call(submit(receiptOf(await call(original)), large, original));
    expect(memory.adds).toHaveLength(0);
    expect(result.structuredContent?.planner_trial).toMatchObject({ status: "not_ready", cost_usd: 0 });
    expect(result.structuredContent?.problems).toContainEqual(expect.stringContaining("response limit"));
    expect(Buffer.byteLength(JSON.stringify(result))).toBeLessThanOrEqual(60_000);
  });

  // The review of 12 Dec 2026, finding 3: the size check holds in the second way too, where the AI plans alone, since a
  // result too large for ChatGPT fails in the app; another app, whose limit is larger, still gets the plan.
  it("sends a plan too large for ChatGPT back for shortening in the second way too", async () => {
    const claims = Array.from({ length: 5 }, (_, i) => i + "問".repeat(240) + ".");
    const original = { ...registration, plainAnswer: { text: claims.join(" "), claims, researchTarget: "標".repeat(5000) } };
    const tasks = [...SUBMITTED.reply.tasks, ...Array.from({ length: 4 }, () => SUBMITTED.reply.tasks[3]!)]
      .map((task, i) => ({ ...task, task: i + "検".repeat(178) }));
    const large = { ...SUBMITTED, reply: { ...SUBMITTED.reply, about: "説".repeat(580), tasks } };
    for (const chatGpt of [true, false]) {
      const memory = memoryPlanner();
      const call = await fixture("trial", memory.planner, chatGpt);
      await call(open({ ownAiPlanner: true }));
      const result = await call(submit(receiptOf(await call(original)), large, original));
      if (chatGpt) {
        expect(result.structuredContent, words(result)).toMatchObject({ ok: false,
          planner_trial: { source: "caller", status: "not_ready", cost_usd: 0 } });
        expect(result.structuredContent?.problems).toContainEqual(expect.stringContaining("response limit"));
        expect(Buffer.byteLength(JSON.stringify(result))).toBeLessThanOrEqual(60_000);
      } else {
        expect(result.structuredContent, words(result)).toMatchObject({ ok: true,
          planner_trial: { source: "caller", status: "accepted", cost_usd: 0 } });
      }
      expect(memory.adds).toHaveLength(0);
      expect(memory.plans).toHaveLength(0);
    }
  });

  // GPT's case of the fix round: a caller menu just below ChatGPT's limit, which the third arm's record must not push
  // over. Since the review of 12 Dec 2026 (finding 5) the compact text carries the additions too, before they are given up.
  it("keeps a caller menu just below the limit, and its additions, with the compact text", async () => {
    const tasks = [...SUBMITTED.reply.tasks, ...Array.from({ length: 4 }, () => SUBMITTED.reply.tasks[3]!)]
      .map((task, i) => ({ ...task, task: i + "検".repeat(178) }));
    const large = { ...SUBMITTED, reply: { ...SUBMITTED.reply, about: "説".repeat(580), tasks } };
    const call = await fixture("trial", memoryPlanner().planner, true);
    const register = async (length: number) => {
      const original = { ...registration, plainAnswer: { ...PLAIN, researchTarget: "標".repeat(length) } };
      return await call(submit(receiptOf(await call(original)), large, original));
    };
    await call(open({ ownAiPlanner: true }));
    // Find the largest fitting caller plan, including when the server has dropped all optional material.
    const size = (r: Result) => Buffer.byteLength(JSON.stringify(r));
    let length = 1;
    let tooLong = 5001;
    while (tooLong - length > 1) {
      const at = Math.floor((length + tooLong) / 2);
      if ((await register(at)).structuredContent?.ok === true) length = at;
      else tooLong = at;
    }
    const caller = await register(length);
    expect(size(caller)).toBeGreaterThan(59_970);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await register(length);
    expect(accepted.structuredContent?.planner_trial).toMatchObject({ status: "accepted",
      additions: { status: "added", tasks: [9, 10] } });
    expect(words(accepted)).toContain("planned_later_inputs as given");
    const { tasks: acceptedTasks, ...menu } = unsigned(accepted);
    const { tasks: callerTasks, ...callerMenu } = unsigned(caller);
    expect(menu).toEqual(callerMenu);
    expect(acceptedTasks.slice(0, callerTasks.length)).toEqual(callerTasks);
    expect(acceptedTasks.slice(callerTasks.length)).toEqual(ADDITIONS.map(addedTask));
    expect(size(accepted)).toBeLessThanOrEqual(60_000);
  });

  it("preserves an unknown timeout cost in the registration", async () => {
    const call = await fixture("trial", memoryPlanner(() => ({
      adding: { status: "skipped", reason: "timeout" }, cached: false, milliseconds: 30,
    })).planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const result = await call(submit(receiptOf(await call(registration))));
    expect(result.structuredContent?.planner_trial).toMatchObject({ status: "accepted", planner_milliseconds: 30,
      additions: { status: "skipped", reason: "timeout" } });
    expect(result.structuredContent?.planner_trial).not.toHaveProperty("cost_usd");
  });

  it.each([0, 1])("records the observed %i searches and flags an unscreened comparison", async searches => {
    const { planner } = realPlanner({ reply: () => message(REPLY, {
      content: [{ type: "text", text: JSON.stringify(REPLY) }],
      usage: { server_tool_use: { web_search_requests: searches } },
    }) });
    const call = await fixture("trial", planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration))));
    const trial = accepted.structuredContent?.planner_trial as { additions: unknown };
    expect(trial.additions).toMatchObject({ status: "added", searches });
    if (searches === 0) expect(trial.additions).toMatchObject({ comparison_gap: "no_web_search" });
    else expect(trial.additions).not.toHaveProperty("comparison_gap");
  });

  it("discloses the third-arm transfer before inspect requests the person's words", async () => {
    const call = await fixture("trial", memoryPlanner().planner);
    await call(open({ ownAiPlanner: true }));
    const own = await call({ action: "inspect" });
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const third = await call({ action: "inspect" });
    expect(String(own.structuredContent?.next_step)).not.toContain("Anthropic");
    for (const notice of [words(third), String(third.structuredContent?.next_step), String(third.structuredContent?.plain_answer_request)]) {
      expect(notice).toContain("Anthropic");
      expect(notice.indexOf("Anthropic")).toBeLessThan(notice.indexOf("later_inputs.asked"));
      for (const part of ["quick answer", "checked plan", "this conversation", "this question"]) expect(notice).toContain(part);
    }
  });

  it.each(["task", "why"])("reports a nonempty proposal with blank %s as skipped", async field => {
    const { planner } = realPlanner({ reply: () => message({ additions: [{ ...REPLY.additions[0], [field]: " " }] }) });
    const call = await fixture("trial", planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration))));
    expect(accepted.structuredContent?.planner_trial).toMatchObject({ status: "accepted",
      additions: { status: "skipped", reason: "unreadable", tasks: [] } });
  });

  // The review of 12 Dec 2026, finding 2: a reply that only repeats the plan's own tasks is recorded as none, and the
  // same registration again is answered from the hour's memory, as an empty reply is, with no second paid request.
  it("records a reply that only repeats the plan as none, and makes one provider request for a repeated registration",
    async () => {
      const { planner, bodies } = realPlanner({ reply: () => message({ additions: [{ ...REPLY.additions[0],
        task: SUBMITTED.reply.tasks[0]!.task }] }) });
      const call = await fixture("trial", planner);
      await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
      const first = await call(submit(receiptOf(await call(registration))));
      const again = await call(submit(receiptOf(await call(registration))));
      expect(bodies).toHaveLength(1);
      expect(first.structuredContent?.planner_trial).toMatchObject({ status: "accepted", cached: false,
        additions: { status: "none", tasks: [] } });
      expect((first.structuredContent?.planner_trial as { cost_usd: number }).cost_usd).toBeGreaterThan(0);
      expect(again.structuredContent?.planner_trial).toMatchObject({ status: "accepted", cached: true, cost_usd: 0,
        additions: { status: "none", tasks: [] } });
      expect(words(again)).toContain(OWN_AI_NOTHING_ADDED);
    });

  it("lets an addition cover a claim the AI's plan left out, with the claims accounted for", async () => {
    const accounted = { ...SUBMITTED, reply: { ...SUBMITTED.reply,
      tasks: SUBMITTED.reply.tasks.map((task) => ({ ...task, claims: [] })),
      left_out: [{ claim: 1, why: "No task reads a study of rest." }] } };
    const register = async (answer: () => PlanAdditionsCall) => {
      const memory = memoryPlanner(answer);
      const call = await fixture("trial", memory.planner);
      vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", "dev");
      await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
      const accepted = await call(submit(receiptOf(await call(registration)), accounted));
      expect(accepted.structuredContent, words(accepted)).toMatchObject({ ok: true });
      expect(memory.adds[0]!.source.accounting).toBe(true);
      return menuOf(accepted) as Menu & { left_out?: unknown; tasks: Array<{ task: string; claims?: unknown }> };
    };
    const without = await register(() => added([ADDITIONS[0]!]));
    expect(without.left_out).toEqual([{ claim: PLAIN.claims[0], why: "No task reads a study of rest." }]);
    const covering = await register(() => added([{ ...ADDITIONS[0]!, claims: [1] }]));
    expect(covering).not.toHaveProperty("left_out");
    expect(covering.tasks[4]).toMatchObject({ task: PLAN_ADDITION_MARK + ADDITIONS[0]!.task, claims: [1] });
    expect(covering.tasks.slice(0, 4)).toEqual(without.tasks.slice(0, 4));
  });

  it("never lets an addition overwrite the AI's plan: an unusable menu falls back to the AI's plan alone", async () => {
    const { accepted: baseline } = await secondWay();
    const tooLong = added([{ ...ADDITIONS[0]!, task: "x".repeat(PLAN_LIMITS.task) }]);
    const memory = memoryPlanner(() => tooLong);
    const call = await fixture("trial", memory.planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration))));
    expect(memory.adds).toHaveLength(1);
    expect(unsigned(accepted)).toEqual(unsigned(baseline));
    expect(accepted.structuredContent).not.toHaveProperty("plan_additions");
    expect(accepted.structuredContent?.planner_trial).toMatchObject({ status: "accepted", cost_usd: 0.07,
      additions: { status: "skipped", reason: "unreadable", tasks: [] } });
    expect(words(accepted)).toContain(OWN_AI_NOTHING_ADDED);
  });

  it.each([
    ["the call timed out", () => ({ ...added(), adding: { status: "skipped" as const, reason: "timeout" as const } }),
      { status: "skipped", reason: "timeout", tasks: [] }, {}],
    ["the call found nothing missing", () => added([], 0.05), { status: "none", tasks: [] }, {}],
    ["the call failed", () => Promise.reject(new Error("boom")), { status: "skipped", reason: "error", tasks: [] }, {}],
    ["the planner threw before any promise", () => added(), { status: "skipped", reason: "error", tasks: [] },
      { addToPlan: () => { throw new Error("thrown"); } }],
  ])("runs on the AI's plan alone when %s", async (_label, answer, report, extra) => {
    const { accepted: baseline } = await secondWay();
    const memory = memoryPlanner(answer, extra as Partial<ResearchPlanner>);
    const call = await fixture("trial", memory.planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const accepted = await call(submit(receiptOf(await call(registration))));
    expect(unsigned(accepted)).toEqual(unsigned(baseline));
    expect(accepted.structuredContent).not.toHaveProperty("plan_additions");
    expect((accepted.structuredContent?.planner_trial as { additions: unknown }).additions).toEqual(report);
    expect(words(accepted)).toContain(OWN_AI_NOTHING_ADDED);
  });

  it("makes no addition call for a light look-up, or while the paid planner is off or paused", async () => {
    const memory = memoryPlanner();
    const call = await fixture("trial", memory.planner);
    await call(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
    const light = await call(submit(receiptOf(await call(LOOKUP_REGISTRATION)), LOOKUP, LOOKUP_REGISTRATION));
    expect(light.structuredContent).toMatchObject({ research_plan: { source: "caller", lane: "light" },
      planner_trial: { status: "accepted", cost_usd: 0, additions: { status: "skipped", reason: "light", tasks: [] } } });
    expect(memory.adds).toHaveLength(0);

    for (const extra of [{ enabled: false }, { pausedUntil: () => Date.now() + 60_000 }, { addToPlan: undefined }]) {
      const quiet = memoryPlanner(undefined, extra as Partial<ResearchPlanner>);
      const quietCall = await fixture("trial", quiet.planner);
      await quietCall(open({ ownAiPlanner: true, ownAiPlanAdditions: true }));
      const accepted = await quietCall(submit(receiptOf(await quietCall(registration))));
      expect(accepted.structuredContent?.planner_trial, JSON.stringify(Object.keys(extra))).toMatchObject({
        status: "accepted", cost_usd: 0, additions: { status: "skipped", reason: "off", tasks: [] } });
      expect(quiet.adds).toHaveLength(0);
      expect(quiet.plans).toHaveLength(0);
    }
  });
});

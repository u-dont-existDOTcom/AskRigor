import { createHash } from "node:crypto";

import { z } from "zod";

import { CLAIM_ACCOUNTING_LIMITS } from "./claim-accounting.js";
import { discoverySearchSchema, DISCOVERY_SEARCH_SOURCES } from "./open-discovery.js";
import { RESEARCH_RECEIPT_MAX_CHARACTERS } from "./research-receipts.js";
import {
  RESEARCH_PLANNER_CLAIMS_OUTPUT_SCHEMA,
  RESEARCH_PLANNER_LIMITS,
  RESEARCH_PLANNER_OUTPUT_SCHEMA,
  researchPlannerReplySchema,
  researchPlannerRubric,
  researchPlanOf,
  type PlannerRules,
  type ResearchPlan,
} from "./research-planner.js";
import { PLAN_LIMITS, RESEARCH_LANES, URGENT_FIRST } from "./research-steering.js";

const MAX_TASK_LINE = 180;
const readingDepths = ["none", "abstract_screen", "full_text", "method_audit"] as const;
const taskNumber = z.number().int().min(1).max(RESEARCH_PLANNER_LIMITS.tasks);
const requirementsSchema = z.strictObject({
  open_discovery: z.enum(["none", "literature", "literature_and_community"]),
  family_follow_up_task: taskNumber.nullable(),
  options_checklist: z.enum(["required", "not_applicable"]),
  options_checklist_task: taskNumber.nullable(),
  reading_depth: z.enum(readingDepths),
});

// The connector uses this input only for a registration in the caller's development test window.
export const ownAiPlanningInputs = { own_ai_plan: z.unknown().optional() };

const receipt = z.string().min(1).max(RESEARCH_RECEIPT_MAX_CHARACTERS);
export const ownAiPlanSubmission = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("plan"),
    receipt,
    screen_searches: z.number().int().min(1).max(RESEARCH_PLANNER_LIMITS.searches),
    requirements: requirementsSchema,
    reply: z.unknown(),
  }),
  z.strictObject({ status: z.literal("unavailable"), receipt }),
]);

export const OWN_AI_REPAIR = "Fix the listed parts and send the whole plan again with the same register_plain_answer " +
  "arguments and receipt. If you cannot make a checked plan after a correction, send status unavailable with that receipt.";
export const OWN_AI_FALLBACK = "Use the ordinary brief screen and write the research menu yourself. AskRigor made no " +
  "paid planning call. Keep the registered quick answer and follow the normal planning and final-check steps.";
export const OWN_AI_REGISTER = URGENT_FIRST + " Use own_ai_planner to make the plan. Then call manage_research_access with action " +
  "register_plain_answer again, keeping the original arguments and adding the requested later_inputs.own_ai_plan. " +
  "Wait for the plan check before deep research.";

const REQUIREMENTS_GUIDANCE = "With your plan, declare open_discovery as none, literature, or literature_and_community " +
  "using the rubric. Number tasks from 1. For an open request set family_follow_up_task to a later, unmarked " +
  "study_search or trial_registry task that follows up the families by name. Declare whether the options checklist " +
  "is required and set options_checklist_task to the task " +
  "that loads HRP TreatmentLandscapeAndVideoSelectionGate and uses its treatment-options checklist before shortlisting. " +
  "Do this for treatment choices, alternatives, comparisons and first-pass study searches when that module applies. " +
  "Use null for either task only when it does not apply. Set reading_depth to your deepest planned study reading " +
  "(none, abstract_screen, full_text, or method_audit). Plan full text and a method audit where HRP calls for them, " +
  "and disclose actual reading depths at the final check. A plan is a promise of what to do, not a receipt for doing it.";

export function ownAiPlannerRequest(rules: PlannerRules, receipt: string) {
  const rubric = researchPlannerRubric(rules);
  return {
    rubric: rubric.text,
    version: rubric.version,
    today: new Date().toISOString().slice(0, 10),
    reply_schema: rules.accounting ? RESEARCH_PLANNER_CLAIMS_OUTPUT_SCHEMA : RESEARCH_PLANNER_OUTPUT_SCHEMA,
    submission: {
      status: "plan",
      receipt,
      screen_searches: "Count the one or two searches you actually ran with your own web tool.",
      requirements: {
        open_discovery: "none, literature, or literature_and_community",
        family_follow_up_task: "task number or null",
        options_checklist: "required or not_applicable",
        options_checklist_task: "task number or null",
        reading_depth: "none, abstract_screen, full_text, or method_audit",
      },
      reply: "Your plan in the reply_schema shape.",
    },
    instruction: [
      "You are the planner for this question. Use the exact rubric and reply_schema. Build its input from the original " +
      "registration and this chat, with today as given and menu_history null. Use your own web search for the initial " +
      "screen and report the actual search count. AskRigor can check your declarations and the plan's structure.",
      REQUIREMENTS_GUIDANCE,
      OWN_AI_REGISTER,
      "Keep the final check. A lookup can use the light lane for a named source. If you cannot use your own web search " +
      "or produce a checked plan, submit only status unavailable and the same receipt in own_ai_plan.",
    ].join(" "),
  };
}

/** The plain-answer receipt binds a submission to the same inputs and rubric without carrying their text. */
export function ownAiPlanningDigest(rules: PlannerRules, inputs: unknown): string {
  return createHash("sha256").update(JSON.stringify([researchPlannerRubric(rules).version, inputs])).digest("hex");
}

const taskShape = researchPlannerReplySchema.shape.tasks.element.extend({
  task: z.string().trim().min(3).max(MAX_TASK_LINE),
  sources: z.number().int().min(1).max(10),
  person_asked: z.boolean(),
  discovery: z.boolean(),
}).strict();
const replyShape = researchPlannerReplySchema.extend({
  about: z.string().trim().min(1).max(RESEARCH_PLANNER_LIMITS.about),
  steering_choice: z.string().trim().min(1).max(PLAN_LIMITS.choice),
  lane: z.enum(RESEARCH_LANES),
  tasks: z.array(taskShape).max(RESEARCH_PLANNER_LIMITS.tasks),
  discovery_searches: z.array(discoverySearchSchema).max(RESEARCH_PLANNER_LIMITS.discoverySearches),
  person_said_go_on: z.boolean(),
}).strict();
const claimCount = CLAIM_ACCOUNTING_LIMITS.claims;
const claimNumber = z.number().int().min(1).max(claimCount);
const claimsReplyShape = replyShape.extend({
  tasks: z.array(taskShape.extend({ claims: z.array(claimNumber).max(claimCount) })).max(RESEARCH_PLANNER_LIMITS.tasks),
  left_out: z.array(z.strictObject({ claim: claimNumber, why: z.string().trim().min(1).max(CLAIM_ACCOUNTING_LIMITS.why) })).max(claimCount),
});

const literature = new Set(["study_search", "trial_registry"]);
const community = new Set(["forum_thread", "video_comments"]);
const lightReading = new Set(["full_text", "trial_registry", "other"]);

/** Shape errors name fields, with no copy of rejected input or caller-supplied extra names. */
export function ownAiShapeProblems(issues: readonly z.core.$ZodIssue[], field: string): string[] {
  return issues.slice(0, 12).map(({ path }) => [field, ...path].join(".") + " needs the value specified in the planning instructions.");
}

type SubmittedPlan = Extract<z.output<typeof ownAiPlanSubmission>, { status: "plan" }>;

export function checkedOwnAiPlan(
  given: SubmittedPlan, personWords: boolean, claims?: readonly string[],
): { plan: ResearchPlan } | { problems: string[] } {
  const parsed = (claims === undefined ? replyShape : claimsReplyShape).safeParse(given.reply);
  if (!parsed.success) return { problems: ownAiShapeProblems(parsed.error.issues, "own_ai_plan.reply") };

  const reply = parsed.data;
  const { open_discovery, options_checklist_task, family_follow_up_task, reading_depth } = given.requirements;
  const problems: string[] = [];
  const tasks = reply.tasks;

  if (reply.lane === "aside") {
    problems.push("An unchecked lookup requires a search AskRigor can verify. Use light for a named source you can open, or send unavailable.");
  }
  if (open_discovery === "none") {
    if (tasks.some((task) => task.discovery) || reply.discovery_searches.length > 0 || family_follow_up_task !== null) {
      problems.push("Declare open discovery if the marked tasks and searches apply, or remove the open-discovery marks and follow-up reference.");
    }
  } else {
    const includesCommunity = open_discovery === "literature_and_community";
    const markedTasks = tasks.filter((task) => task.discovery);
    if (tasks[0]?.kind !== "study_search" || !tasks[0].discovery ||
        (includesCommunity && (tasks[1] === undefined || !tasks[1].discovery || !community.has(tasks[1].kind))) ||
        markedTasks.length !== (includesCommunity ? 2 : 1)) {
      problems.push(includesCommunity
        ? "Put the marked open study search first and the marked discovery of people's reports second, with no other discovery marks."
        : "Put the marked open study search first, with no other discovery marks.");
    }
    const wanted = DISCOVERY_SEARCH_SOURCES.slice(0, includesCommunity ? DISCOVERY_SEARCH_SOURCES.length : 3);
    for (const source of wanted) {
      const matches = reply.discovery_searches.filter((search) => search.source === source);
      const sort = source === "clinical_trials" ? "date" : "relevance";
      if (matches.length !== 1 || matches[0]?.sort !== sort) {
        problems.push("Give exactly one open discovery query in " + source + " with sort " + sort + ".");
      }
    }
    if (reply.discovery_searches.some(({ source }) => !wanted.includes(source))) {
      problems.push("The search sources must match the declared open discovery scope.");
    }
    const followUp = family_follow_up_task === null ? undefined : tasks[family_follow_up_task - 1];
    if (followUp === undefined || followUp.discovery || !literature.has(followUp.kind)) {
      problems.push("Name the later study or registry search that follows up newly found families by name.");
    }
    if (reading_depth === "none") problems.push("Include a study-reading task after open discovery and declare its depth.");
  }

  const checklistRequired = given.requirements.options_checklist === "required" || open_discovery !== "none";
  if (checklistRequired && (options_checklist_task === null || tasks[options_checklist_task - 1] === undefined)) {
    problems.push("Name a task on this plan that uses HRP's treatment-options checklist.");
  }
  const plannedDepth = readingDepths.reduce((deepest, kind) =>
    tasks.some((task) => task.kind === kind) ? kind : deepest, "none");
  if (reading_depth !== plannedDepth) {
    problems.push("Match reading_depth to the deepest study-reading task you plan, or add the missing task.");
  }

  const plan = researchPlanOf(reply, given.screen_searches, undefined, false, personWords, claims);
  if (plan === undefined) {
    if (reply.lane !== "aside") {
      problems.push("Give a readable plan with what the question is about, the word none or one steering question, and at least one task.");
    }
  } else if (reply.lane === "light" && (!personWords || plan.lane !== "light" || tasks.length !== 1 ||
    !lightReading.has(tasks[0]!.kind) || tasks[0]!.could_change !== "conclusion" ||
    options_checklist_task !== null)) {
    problems.push("For a light lookup, use the person's own words, no steering question, and one task opening the named source and quoting its result. Otherwise use research.");
  }
  if (plan === undefined || problems.length > 0) return { problems };
  return { plan };
}

import { SOURCE_FIRST_RESULT, SOURCE_FIRST_RETRY, SOURCE_FALLBACK, sourceScreen, type Prerequisite } from "./source-first.js";
import { createHmac } from "node:crypto";

import { z } from "zod";

import {
  ADJUSTMENT_DETAILS,
  CHECK_BACK_MINUTES,
  MENU_CHOICES_KEPT,
  MENU_CHOICE_LIMITS,
  RESEARCH_STYLES,
  type AdjustmentDetail,
  type ResearchMenuChoiceInput,
  type ResearchSteering,
  type ResearchStyle,
} from "@askrigor/evidence-repository";

import {
  CLAIM_WORDS_FOR_NUMBER,
  CLAIMS_AT_THE_SCREEN,
  CLAIMS_ON_A_LATER_CALL,
  CLAIMS_TASK_SHAPE,
  LEFT_OUT_SHAPE,
  NOT_ON_PLAN_IN_ANSWER,
  NOT_ON_PLAN_LEAD,
  NOT_ON_PLAN_STRUCTURED,
  NOT_ON_PLAN_STRUCTURED_IN_ANSWER,
  SAME_MENU_WITH_CLAIMS,
  claimNumbersAsGiven,
  claimsNotOnPlan,
  leftOutClaims,
  notOnPlanLines,
  type ClaimAccount,
} from "./claim-accounting.js";
import { DISCOVERY_SEARCH_SOURCE_NAMES, DISCOVERY_SEARCH_TOOLS, discoverySearchSchema, type DiscoverySearch }
  from "./open-discovery.js";
import { RESEARCH_RECEIPT_MAX_CHARACTERS } from "./research-receipts.js";

/**
 * Research the person can steer (owner answer 279a, 9 November 2026, from the owner's report AskRigor#434): a
 * sodium-to-potassium question took about 52 minutes with AskRigor against about a minute without, stayed on the
 * literal question, and never asked whether the question's premise was the one the person meant. HRP's
 * Pre-Research Optimization and Approval Gate already asks for framing, a first pass that stops early and steering, and
 * none of it visibly ran: the protocol's words don't move the model at the point of use, AskRigor's results do. So the
 * steps go through calls AskRigor sees, with no new blocking check:
 *
 * 1. Framing, with the plain answer: register_plain_answer takes later_inputs.framing (the question the person most
 *    likely means, premises that look inverted or unclear, questions that could redirect the research), and its result
 *    says, by the account's research style, whether to ask the person before researching.
 * 2. A cheap screen, then a menu: plan_research takes the next tasks the screen found, gives each a time range, picks
 *    a recommendation, and says whether to show the menu and wait, by the account's research style.
 * 3. The loop between people's reports and studies (the owner, 9 Nov: "make sure we have the forum to study feedback
 *    loop in place when warranted"): a task may be marked as a study search for what people reported, or a look at
 *    people's reports for what a study found, so the loop is a numbered task the person sees and can choose.
 *
 * What a task could change, what people's reports raised and whether a question could redirect the research stay the
 * model's judgment, in any language; this module only counts, adds and words what the model declares.
 */

export const FRAMING_LIMITS = Object.freeze({ question: 500, item: 300, items: 3 });

/**
 * One text where a list is asked for is a list of one, and a blank one an empty list. In the measurement of 24 Nov 2026,
 * 65 of 176 first registrations (42 of 140 on Opus, 23 of 36 on Sonnet) gave premise_doubts as a sentence, were refused
 * for it and cost a second call. The published shape stays a list.
 */
const framingTexts = z.preprocess((value) => typeof value !== "string" ? value : value.trim() === "" ? [] : [value],
  z.array(z.string().trim().min(1).max(FRAMING_LIMITS.item)).max(FRAMING_LIMITS.items));

export const framingSchema = z.object({
  likely_question: z.string().trim().min(1).max(FRAMING_LIMITS.question)
    .describe("The question the person most likely means, as one sentence in their language."),
  premise_doubts: framingTexts.optional()
    .describe("Up to three things in the question that look inverted, unclear or mistaken, such as a ratio asked " +
      "the wrong way round; none when nothing does."),
  redirecting_questions: framingTexts.optional()
    .describe("Up to three questions for the person whose answers could change what to research; none when the " +
      "question is clear."),
}).strict();
export type Framing = z.output<typeof framingSchema>;

export const researchSteeringInputSchema = z.object({
  style: z.enum(RESEARCH_STYLES).optional()
    .describe("guided: ask at the framing and before every long task; balanced (the default): ask questions that " +
      "could redirect the research, show the menu of next tasks and wait when the person's choices could steer the " +
      "research, as they usually can unless the question is precise, and when the plan changes on the way; a first " +
      "menu does not wait for its length alone, a later one does past about 10 minutes; autonomous: go on through " +
      "the passes and check back after the time allowance."),
  checkBackMinutes: z.number().int().min(CHECK_BACK_MINUTES.min).max(CHECK_BACK_MINUTES.max).optional()
    .describe("Minutes of research before checking back with the person, 1 to 120; 10 by default."),
  adjustmentDetail: z.enum(ADJUSTMENT_DETAILS).optional()
    .describe("What the answer says about the variables each key observational study adjusted for: flagged (the " +
      "default), only those that look doubtful on a quick check; all, each one with its likely role."),
  // Owner answer 303a (14 Nov 2026): learn mode, which the connector takes from a dev account only, while AskRigor's
  // own planning call is on; any other account's call is refused whole (LEARN_MODE_UNAVAILABLE).
  learnMenuChoices: z.boolean().optional()
    .describe("true: on this account AskRigor remembers the person's own menu choices and their reasons, in their " +
      "own words, to plan their next research better; false: stop, and delete what was kept. Only when the person " +
      "asks for it."),
}).strict();
export type ResearchSteeringInput = z.output<typeof researchSteeringInputSchema>;

/**
 * The kinds of task a menu holds, each with a planning estimate in minutes per source (a search, an abstract, a paper,
 * a thread, a video or a registry record), low and high. Calibrated on 9 Nov 2026 from 14 of the owner's regression
 * questions run through Codex's AskRigor app on the live build (13 go-ahead menus): the research after each go-ahead
 * menu, split by kind of task and divided by the sources its tasks declared; low and high hold about the middle half of
 * what was measured (docs/superpowers/plans/2026-11-09-research-steering.md, "The time estimates"). The starting values
 * (a paper 3 to 6 minutes, a thread 2 to 6, an audit 8 to 15, a video's comments 5 to 15) were two to five times too
 * long. One model at a high effort, fitted on the runs it is checked against: later runs confirm or correct it. A kind
 * no measured task declared keeps its starting value (abstract_screen).
 */
export const PLAN_TASK_MINUTES = Object.freeze({
  study_search: [0.5, 2.5],
  abstract_screen: [0.2, 0.5],
  full_text: [1, 2.5],
  method_audit: [2, 4],
  forum_thread: [0.5, 1.5],
  video_comments: [1, 4],
  video_claims: [1, 3],
  trial_registry: [0.3, 1],
} as const satisfies Record<string, readonly [number, number]>);
/**
 * After the tasks, the final check and writing the answer: 4.0 to 8.7 minutes in the middle half of the 13 measured
 * go-ahead menus (median 6.7). The menu says it beside the tasks; it isn't part of the 10 minutes that decide whether
 * to ask first.
 */
export const ANSWER_MINUTES = Object.freeze([4, 10] as const);
export const PLAN_TASK_KINDS = ["study_search", "abstract_screen", "full_text", "method_audit", "forum_thread",
  "video_comments", "video_claims", "trial_registry", "other"] as const;
export type PlanTaskKind = (typeof PLAN_TASK_KINDS)[number];
/**
 * The lanes AskRigor's own plan puts a question in (owner answer 302, 14 November 2026; research-planner.ts): research,
 * the research as before; light, one fact that one named source states, opened and quoted, then one final check; and
 * aside, a plain look-up AskRigor's research would add nothing to, which the AI answers as it would without AskRigor.
 * Since owner answer 457 (2 December 2026; first-look.ts), on an account ASKRIGOR_FIRST_LOOK holds for, also first_look:
 * a person who must be asked before research can help, whom the AI gives a first look and asks, with no research this
 * turn. Runtime only: the published tool lists are as they were.
 */
export const RESEARCH_LANES = ["research", "light", "aside", "first_look"] as const;
export type ResearchLane = (typeof RESEARCH_LANES)[number];
/**
 * The lanes a plan made without the first-look rule may name: the planning call's reply schema, and research_plan in a
 * register_plain_answer result, are as they were before it.
 */
export const LANES_WITHOUT_FIRST_LOOK = ["research", "light", "aside"] as const satisfies readonly ResearchLane[];
/**
 * Whether a plan or a menu is a light look-up: it says lane light, it has one or two tasks, and none is a method audit.
 * The planner's reply (which must also name no question) and plan_research's menu are read by this one rule. It checks
 * only what was declared, never the question: anything else is research, since in doubt AskRigor researches.
 */
export function isLightLane(plan: { lane?: string | undefined; tasks: readonly { kind: string }[] }): boolean {
  return plan.lane === "light" && plan.tasks.length >= 1 && plan.tasks.length <= 2 &&
    plan.tasks.every(({ kind }) => kind !== "method_audit");
}
/**
 * The kinds of task a mark may add to a light look-up (planResearch): opening a paper (full_text), a registry record
 * (trial_registry) or another page (other) and quoting the line, which is all its go-ahead (LIGHT_LOOKUP) allows.
 */
const LIGHT_ADDABLE_KINDS: ReadonlySet<string> = new Set(["full_text", "trial_registry", "other"]);
export const COULD_CHANGE = ["conclusion", "confidence", "detail"] as const;
export const RESEARCH_LOOPS = ["people_to_studies", "studies_to_people"] as const;
export const PLAN_LIMITS = Object.freeze({ tasks: 12, task: 200, sources: 50, minutes: 240, provisional: 1_500,
  choice: 300 });

const minutesSchema = z.number().min(0).max(PLAN_LIMITS.minutes);

export const planTaskSchema = z.object({
  task: z.string().trim().min(3).max(PLAN_LIMITS.task)
    .describe("What the task does, as the person will read it, in their language."),
  kind: z.enum(PLAN_TASK_KINDS)
    .describe("study_search, abstract_screen, full_text (read a paper in full), method_audit (a study's methods " +
      "audited), forum_thread, video_comments, video_claims, trial_registry, or other."),
  sources: z.number().int().min(1).max(PLAN_LIMITS.sources).optional()
    .describe("How many searches, abstracts, papers, threads, videos or records it covers; 1 by default."),
  could_change: z.enum(COULD_CHANGE)
    .describe("What it could change: the conclusion, how sure the answer can be, or only detail."),
  loop: z.enum(RESEARCH_LOOPS).optional()
    .describe("people_to_studies: a study search for something people's reports raised; studies_to_people: a look " +
      "at people's reports for something a study found."),
  person_asked: z.boolean().optional()
    .describe("true only for a task doing a way of researching the person's own words still ask for, or one such a " +
      "task needs first: a method, source, comparison or check they named or described, also loosely. Naming a " +
      "subject or a study, or asking about it without saying how to research it, asks for none. AskRigor always " +
      "recommends such a task. Leave it out otherwise."),
  // AskRigor#527 (owner answer 424a): the open discovery search of an open request, a judgment of the model's.
  discovery: z.boolean().optional()
    .describe("true only for the open discovery search of an open request for ways to address a health problem or " +
      "goal (HRP OpenDiscoveryBeforeShortlist): a study or registry search seeded only by the condition, its stage " +
      "and the outcomes that matter, never by a treatment's name. AskRigor always recommends it. Leave it out " +
      "otherwise."),
  minutes: z.tuple([minutesSchema, minutesSchema]).optional()
    .describe("Your own estimate, low and high, for a task of kind other, or when the task is much longer or shorter " +
      "than its kind's usual time."),
}).strict();
/**
 * Owner answer 413a (24 Nov 2026): the same task for an account whose claims are accounted for. Any value is accepted,
 * as for person_reason: one that names no claim is not one, and never refuses a menu (claim-accounting.ts reads it where
 * it is used). It is not part of the menu's digest.
 */
export const claimsPlanTaskSchema = planTaskSchema.extend({
  claims: z.unknown().optional()
    .describe("The numbers of the plain answer's claims this task could confirm or correct, as register_plain_answer's " +
      "result numbered them."),
}).strict();
export type PlanTask = z.output<typeof claimsPlanTaskSchema>;

export const researchMenuSchema = z.object({
  research_target: z.string().trim().min(1).max(5_000)
    .describe("The research target, word for word as registered with the plain answer."),
  plain_answer_receipt: z.string().trim().min(1).max(RESEARCH_RECEIPT_MAX_CHARACTERS).optional()
    .describe("The plain answer's research_receipt, so AskRigor can check the research target and the time since."),
  provisional_answer: z.string().trim().min(1).max(PLAN_LIMITS.provisional).optional()
    .describe("What the screen suggests so far, in a few sentences."),
  steering_could_help: z.boolean().optional()
    .describe("From the screen: true when the person's own choices, such as which tasks, how deep, or which reading " +
      "or form they mean, could make the research more useful to them, as they usually can; false only when the " +
      "question is precise enough that they could not. Left out, it counts as true."),
  steering_choice: z.string().trim().min(1).max(PLAN_LIMITS.choice).optional()
    .describe("The one question you would ask this person before researching, because their answer could change " +
      "what the research checks (which reading of the question they mean, what is to be compared with what, their " +
      "own situation or what they have tried, the form, dose or route, the outcome that matters most to them), as " +
      "one sentence in their language; or the word none when you can name no such question because the question " +
      "itself fixes exactly what to look up. Given, it decides in place of steering_could_help: a question counts " +
      "as true, the word none as false."),
  tasks: z.array(planTaskSchema).min(1).max(PLAN_LIMITS.tasks)
    .describe("The next tasks the screen found, in the order you would do them."),
  allocation: z.array(z.object({
    task: z.number().int().min(1).max(PLAN_LIMITS.tasks),
    minutes: minutesSchema,
  }).strict()).max(PLAN_LIMITS.tasks).optional()
    .describe("The person's own allocation, by task number and minutes, once they gave one; leave it out before."),
  person_answered: z.boolean().optional()
    .describe("With an allocation: true once the person has answered this menu in a message of their own, giving " +
      "the allocation or leaving it to you (\"you decide\"); never true for an allocation you chose yourself. An " +
      "allocation without it is not used."),
  done: z.array(z.number().int().min(1).max(PLAN_LIMITS.tasks)).max(PLAN_LIMITS.tasks).optional()
    .describe("Task numbers already done, when you call again after a stop or a change of direction."),
  menu_digest: z.string().trim().min(1).max(100).optional()
    .describe("On every call after the first: researchMenu.menu_digest from the last plan_research result, as it is; " +
      "when the tasks differ from the menu it names, AskRigor shows the person the changed menu first."),
  // Owner answer 302 (14 Nov 2026): only AskRigor's own plan sets it, in the menu register_plain_answer hands over. It is
  // not in RESEARCH_MENU_SHAPE or any other text that teaches the AI to write a menu of its own.
  lane: z.enum(["light"]).optional()
    .describe("Set by AskRigor's own plan only: light, for a look-up of one fact that one named source states. Leave " +
      "it out of a menu you write yourself."),
  // Owner answer 303a (14 Nov 2026): learn mode keeps it, for a dev account whose learn mode is on, with the menu
  // choice it goes with; every other call reads nothing of it. It is not part of the menu's digest.
  // Any value is accepted, as a menu's unknown fields were before it: a reason that is too long, empty or not a text
  // must never refuse a menu, least of all on an account that keeps none (cleanedReason reads it where it is used).
  person_reason: z.unknown().optional()
    .describe("With person_answered true, when the person said why they chose as they did: their reason in their " +
      "own words, at most 300 characters; leave it out when they gave none. With person_go_ahead, the words that " +
      "told you to go ahead, word for word. Never a reason of yours."),
  // Part A (22 Nov 2026): runtime only. A steer counts only with the person's non-empty words; invalid values
  // are ignored rather than refusing the menu. The published tool descriptors remain unchanged.
  person_steered: z.unknown().optional(),
  // AskRigor#467 (the owner, 15 Nov 2026: "People should be able to bypass the menu"): the person's own words already
  // told the AI to go ahead without waiting for a menu. Whether they did is the AI's judgment, in any language;
  // AskRigor checks only that the value is one of the two words and comes with the person's words in person_reason
  // (personGoAheadOf). Any value is accepted, as for person_reason: one that is not a go-ahead never refuses a menu.
  person_go_ahead: z.unknown().optional()
    .describe("Only when the person's own words, in a message of theirs about this research, already told you to go " +
      "ahead without waiting for a menu: all when they said to accept or do everything on it, recommended when they " +
      "left the choice to you or said just to answer. Give those words, word for word, as person_reason; without " +
      "them it is not used. Never your own guess of what they would want."),
  // Owner answer 304a (14 Nov 2026): only AskRigor's own plan sets it, in the menu register_plain_answer hands over,
  // when its planning call read the person's newest message as telling the AI to go on. It is a mark signed for this
  // menu's tasks and its plain-answer receipt (goOnMark), so one copied to another menu, or written by the AI, counts
  // for nothing. Like lane, it is in no text that teaches the AI to write a menu of its own. Any value is accepted,
  // as for person_reason: one that is not the menu's own mark is simply not one, and never refuses a menu.
  go_on_asked: z.unknown().optional()
    .describe("Set by AskRigor's own plan only, and passed back as given: leave it out of a menu you write yourself."),
  // AskRigor#527 (owner answer 424a): only AskRigor's own plan sets it, beside a task marked discovery, as the
  // discovery search's searches; like lane, it is in no text that teaches the AI to write a menu of its own.
  discovery_searches: z.array(discoverySearchSchema).min(1).max(6).optional()
    .describe("Set by AskRigor's own plan only, and passed back as given: leave it out of a menu you write yourself."),
}).strict();
/**
 * Owner answer 413a (24 Nov 2026): the same menu for an account whose claims are accounted for: its tasks name the
 * claims they cover, and left_out gives each claim of the plain answer no task covers, in its own words, with why. Any
 * value is accepted (leftOutClaims reads it where it is used); it is not part of the menu's digest. For any other
 * account both fields are no part of a menu, as before (readResearchMenu).
 */
export const claimsResearchMenuSchema = researchMenuSchema.extend({
  tasks: z.array(claimsPlanTaskSchema).min(1).max(PLAN_LIMITS.tasks)
    .describe("The next tasks the screen found, in the order you would do them."),
  left_out: z.unknown().optional()
    .describe("For each claim of the plain answer no task covers: {claim, that claim word for word; why, in the person's " +
      "language}."),
}).strict();
export type ResearchMenuInput = z.output<typeof claimsResearchMenuSchema>;

/**
 * The menu the person saw (the review of 12 Nov 2026): a re-plan before any task was done, with a new task added, could
 * go on without the person's choice, since only a done list marked a re-plan. Each plan_research result carries a digest
 * of its task list, keyed with the server's signing secret, and the next call passes it back: when the call's tasks
 * differ from it and the call carries no allocation that counts as the person's answer, the AI changed the menu on its
 * own, and research that may ask shows the person the changed menu. A call with the person's allocation goes on with
 * it, as they may have changed the menu themselves. A call without a digest is planned as before. Exact, never meaning: what the person chose among is compared, the number
 * of tasks and, in order, each one's kind, what it could change, its loop and whether the person asked for it.
 * A task's wording, sources and minutes are
 * not: a model that retypes the menu when it sends the person's answer, or estimates a task's time again, would
 * otherwise ask the person a second time about the menu they just answered, and the allocation the call carries already
 * says how long each task may take.
 */
export function menuDigest(tasks: readonly PlanTask[], secret: string): string {
  const canonical = JSON.stringify(tasks.map(({ kind, could_change, loop, person_asked }) =>
    [kind, could_change, loop ?? null, ...(person_asked === true ? [true] : [])]));
  const key = createHmac("sha256", secret).update("askrigor research menu digest v1").digest();
  return `md1~${createHmac("sha256", key).update(canonical).digest().subarray(0, 16).toString("base64url")}`;
}

/**
 * Owner answer 304a (14 Nov 2026): the mark AskRigor's own plan puts in the menu it hands over when its planning call
 * read the person's newest message as telling the AI to go on (researchMenu.go_on_asked). It is keyed with the
 * server's signing secret, under a name of its own, over the menu's tasks as they were handed over (in order, each
 * one's words, kind, what it could change, loop, sources, minutes and whether the person asked for it) and the
 * plain-answer receipt the menu carries,
 * which is signed for one account, one research target and one time. So plan_research can tell, with nothing kept on
 * the server, that this menu for this registration is the one the planning call judged: a mark copied to another
 * menu or another registration, or one the AI wrote, is not it, and such a menu asks as it always did. It covers
 * more than the menu's digest does (the review of 14 Nov 2026): a digest that ignores a task's words and time lets a
 * retyped menu pass, which is right for a menu the person has just answered; here it would let the AI swap in a task
 * of the same kind, or give one hours, and still go on in the person's name. A menu handed over is sent back as
 * given, so the stricter mark costs nothing; one retyped in other words asks, as every menu did before. Exact, never
 * meaning: whether the person said to go on is the planning call's judgment, made before this mark exists.
 */
export function goOnMark(tasks: readonly PlanTask[], receipt: string, secret: string): string {
  const canonical = JSON.stringify([tasks.map(({ task, kind, could_change, loop, sources, minutes, person_asked }) =>
    [task, kind, could_change, loop ?? null, sources ?? null, minutes ?? null,
      ...(person_asked === true ? [true] : [])]), receipt]);
  const key = createHmac("sha256", secret).update("askrigor research menu go-on v1").digest();
  return `go1~${createHmac("sha256", key).update(canonical).digest().subarray(0, 16).toString("base64url")}`;
}

/**
 * The menu as plan_research reads it (12 Nov 2026, the owner's ChatGPT at Extra High): every run's plan_research call
 * was refused three to five times before one passed, as the model guessed the menu's names, types and places: the
 * research target in camelCase, tasks as titles, a number for a task's minutes, null for one left out, the allocation
 * as user_allocation or beside the menu, and keys that are no part of it, such as a focus or the person's reply. Each
 * of those is structural: a key is read in the menu's own name when its snake_case form is one (researchTarget,
 * couldChange), a task's title or name is its text when it gives none, one number n is the range [n, n], a null
 * optional field is left out, user_allocation and allocations are the allocation, and an allocation or done list
 * beside the menu goes inside it when it has none. Anything else is left out and named in the result. Nothing here
 * reads meaning: kind and could_change must still be one of their values, and each task must still be an object.
 * The words true and false given for steering_could_help are the values (12 Nov 2026, owner answer 294c: the refusal
 * of that day wrote its place as <true|false>); any other word is still refused. So are they for person_answered (12
 * Nov 2026, round 3 of the owner's ChatGPT runs; the "you decide" call writes it as <true|false>), which also goes
 * inside the menu when given beside it; that placeholder left as it is reads as not given, so the call copied
 * unchanged is planned as unanswered, not refused. A steering_choice left as its placeholder reads as not given too
 * (13 Nov 2026, owner answer 296b), exactly, so the call a dev account's refusal hands back, sent unchanged, is handed
 * back again and not planned.
 */
export interface MenuReading {
  /** The menu in its own names, plus the optional source check beside it. */
  later: Record<string, unknown>;
  /** The menu so read, when the call gave one in later_inputs. */
  menu?: unknown;
  /** With no menu: the menu's fields given in later_inputs itself, for the refusal's example. */
  flat?: Record<string, unknown>;
  /** Keys left out, by their path in the call. */
  ignored: string[];
  /** Keys read inside the menu from beside it: their path, and the menu field. */
  moved: Array<[string, string]>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
/** A key's snake_case form: researchTarget, ResearchTarget and research-target all give research_target. */
const snakeKey = (key: string): string =>
  key.trim().replace(/([a-z0-9])([A-Z])/gu, "$1_$2").replace(/[\s-]+/gu, "_").toLowerCase();
const fieldsOf = (shape: z.ZodRawShape) => new Set(Object.keys(shape));
const optionalFieldsOf = (shape: z.ZodRawShape) =>
  new Set(Object.keys(shape).filter((key) => z.safeParse(shape[key]!, undefined).success));
const menuFields = (menu: z.ZodRawShape, task: z.ZodRawShape) => Object.freeze({ menu: fieldsOf(menu),
  optionalMenu: optionalFieldsOf(menu), task: fieldsOf(task), optionalTask: optionalFieldsOf(task) });
type MenuFields = ReturnType<typeof menuFields>;
const MENU_FIELDS: MenuFields = menuFields(researchMenuSchema.shape, planTaskSchema.shape);
// Owner answer 413a: with the fields that account for the plain answer's claims, for an account that has them.
const CLAIMS_MENU_FIELDS: MenuFields = menuFields(claimsResearchMenuSchema.shape, claimsPlanTaskSchema.shape);
const ALLOCATION_FIELDS: ReadonlySet<string> = new Set(["task", "minutes"]);
const MENU_ALIASES: Readonly<Record<string, string>> = Object.freeze({ user_allocation: "allocation",
  allocations: "allocation" });
const TASK_ALIASES: Readonly<Record<string, string>> = Object.freeze({ title: "task", name: "task" });

/** An object read in its own field names: exact names first, then other case forms and aliases; the rest left out. */
function inOwnNames(value: Record<string, unknown>, fields: ReadonlySet<string>, aliases: Readonly<Record<string, string>>,
  path: string, ignored: string[], optional: ReadonlySet<string> = new Set()): Record<string, unknown> {
  const read: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) if (fields.has(key)) read[key] = entry;
  for (const [key, entry] of Object.entries(value)) {
    if (fields.has(key)) continue;
    const name = snakeKey(key);
    const field = fields.has(name) ? name : aliases[name];
    if (field !== undefined && !Object.hasOwn(read, field)) read[field] = entry;
    else ignored.push(`${path}.${key}`);
  }
  for (const field of optional) if (read[field] === null) delete read[field];
  return read;
}

/**
 * A menu's placeholder for the claims (owner answer 413a), sent back as the outline gave it, is not given: the claims'
 * one as a task's claims or one of its numbers, and left_out's two where each stands. Exactly, and nothing else.
 */
function readTaskClaims(claims: unknown): unknown {
  const placeholder = (value: unknown) => typeof value === "string" && value.trim() === MENU_PLACEHOLDERS.claims;
  if (!Array.isArray(claims)) return placeholder(claims) ? undefined : claims;
  const given = claims.filter((entry) => !placeholder(entry));
  return given.length === 0 && claims.length > 0 ? undefined : given;
}

function readLeftOut(leftOut: unknown): unknown {
  const is = (value: unknown, placeholder: string) => typeof value === "string" && value.trim() === placeholder;
  const read = (Array.isArray(leftOut) ? leftOut : [leftOut]).flatMap((entry: unknown) => {
    if (is(isRecord(entry) ? entry.claim : entry, MENU_PLACEHOLDERS.left_out_claim)) return [];
    if (!isRecord(entry) || !is(entry.why, MENU_PLACEHOLDERS.left_out_why)) return [entry];
    const { why: _placeholder, ...rest } = entry;
    return [rest];
  });
  return read.length === 0 ? undefined : Array.isArray(leftOut) ? read : read[0];
}

function readTask(task: unknown, path: string, ignored: string[], fields: MenuFields): unknown {
  if (!isRecord(task)) return task;
  const read = inOwnNames(task, fields.task, TASK_ALIASES, path, ignored, fields.optionalTask);
  if (read.claims !== undefined) {
    const claims = readTaskClaims(read.claims);
    if (claims === undefined) delete read.claims;
    else read.claims = claims;
  }
  if (typeof read.minutes === "number") read.minutes = [read.minutes, read.minutes];
  // Written as a word, as person_answered sometimes is (readPersonAnswered): the exact words true and false only.
  if (typeof read.person_asked === "string") {
    const word = read.person_asked.trim().toLowerCase();
    if (word === "true" || word === "false") read.person_asked = word === "true";
  }
  return read;
}

const readAllocation = (allocation: unknown, path: string, ignored: string[]): unknown => Array.isArray(allocation)
  ? allocation.map((entry, index) => isRecord(entry)
    ? inOwnNames(entry, ALLOCATION_FIELDS, {}, `${path}[${index}]`, ignored) : entry)
  : allocation;

/**
 * person_answered as given: the words true and false are the values, and the placeholder left as it is reads as not
 * given (undefined). Anything else stays as it came, for the schema to refuse.
 */
function readPersonAnswered(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const word = value.trim();
  if (word === MENU_PLACEHOLDERS.person_answered) return undefined;
  const lower = word.toLowerCase();
  return lower === "true" || lower === "false" ? lower === "true" : value;
}

function readMenu(menu: Record<string, unknown>, path: string, ignored: string[], fields: MenuFields):
  Record<string, unknown> {
  const read = inOwnNames(menu, fields.menu, MENU_ALIASES, path, ignored, fields.optionalMenu);
  if (Array.isArray(read.tasks)) {
    read.tasks = read.tasks.map((task, index) => readTask(task, `${path}.tasks[${index}]`, ignored, fields));
  }
  if (read.left_out !== undefined) {
    const leftOut = readLeftOut(read.left_out);
    if (leftOut === undefined) delete read.left_out;
    else read.left_out = leftOut;
  }
  if (read.allocation !== undefined) read.allocation = readAllocation(read.allocation, `${path}.allocation`, ignored);
  if (typeof read.steering_could_help === "string") {
    const word = read.steering_could_help.trim().toLowerCase();
    if (word === "true" || word === "false") read.steering_could_help = word === "true";
  }
  if (typeof read.steering_choice === "string" && read.steering_choice.trim() === MENU_PLACEHOLDERS.steering_choice) {
    delete read.steering_choice;
  }
  if (read.person_answered !== undefined) {
    const answered = readPersonAnswered(read.person_answered);
    if (answered === undefined) delete read.person_answered;
    else read.person_answered = answered;
  }
  return read;
}

/**
 * A plan_research call's later_inputs, read as the menu (above). accounting: whether the account's claims are accounted
 * for (owner answer 413a), so claims and left_out are fields of its menu; for any other account they are no part of one,
 * left out and named as before.
 */
export function readResearchMenu(later: Record<string, unknown>, accounting = false): MenuReading {
  const fields = accounting ? CLAIMS_MENU_FIELDS : MENU_FIELDS;
  const ignored: string[] = [];
  const moved: Array<[string, string]> = [];
  const menuKey = Object.hasOwn(later, "researchMenu") ? "researchMenu"
    : Object.keys(later).find((key) => snakeKey(key) === "research_menu");
  const extra = later.source_first === undefined ? {} : { source_first: later.source_first };
  if (menuKey === undefined) {
    const { source_first: _sourceFirst, ...rest } = later;
    const flat = inOwnNames(rest, fields.menu, MENU_ALIASES, "later_inputs", ignored, fields.optionalMenu);
    return { later: extra, flat: readMenu(flat, "later_inputs", [], fields), ignored, moved };
  }
  const given = later[menuKey];
  const menu = isRecord(given) ? readMenu(given, `later_inputs.${menuKey}`, ignored, fields) : given;
  for (const [key, value] of Object.entries(later)) {
    if (key === menuKey || key === "source_first") continue;
    const name = snakeKey(key);
    // A test run's marker goes on beside the menu (withResearchMenuReading), never inside it.
    if (name === "findings_save") continue;
    const field = name === "allocation" || name === "done" || name === "menu_digest" || name === "person_answered"
      ? name : MENU_ALIASES[name];
    if (field !== undefined && value === null) continue;
    // person_answered's placeholder left as it is reads as not given, beside the menu as inside it.
    const given = field === "person_answered" ? readPersonAnswered(value) : value;
    if (field === "person_answered" && given === undefined) continue;
    if (field !== undefined && isRecord(menu) && menu[field] === undefined) {
      menu[field] = field === "allocation" ? readAllocation(given, `later_inputs.${key}`, ignored) : given;
      moved.push([`later_inputs.${key}`, `researchMenu.${field}`]);
    } else ignored.push(`later_inputs.${key}`);
  }
  return { later: { researchMenu: menu, ...extra }, menu, ignored, moved };
}

/** What the result says about a menu read so (one sentence), or nothing when it was read as given. */
export function menuReadingSentence({ ignored, moved }: Pick<MenuReading, "ignored" | "moved">): string | undefined {
  const named = (paths: readonly string[]) => paths.length <= 8 ? paths.join(", ")
    : `${paths.slice(0, 8).join(", ")} and ${paths.length - 8} more`;
  const parts = [
    ...(moved.length === 0 ? [] : [`read ${named(moved.map(([from, to]) => `${from} as ${to}`))}: the allocation and ` +
      "done list go inside researchMenu"]),
    ...(ignored.length === 0 ? [] : [`ignored ${named(ignored)}, ${ignored.length === 1 ? "which is" : "which are"} ` +
      "not part of plan_research's menu"]),
  ];
  return parts.length === 0 ? undefined : `AskRigor ${parts.join(", and ")}.`;
}

/**
 * A menu's placeholders, each to be replaced by a value it lists or names: in a refusal's example, and
 * person_answered's in the "you decide" call an ask hands over.
 */
export const MENU_PLACEHOLDERS = Object.freeze({
  research_target: "<the research target, word for word as register_plain_answer's result quoted it>",
  task: "<what the task does, in the person's language>",
  kind: `<${PLAN_TASK_KINDS.join("|")}>`,
  could_change: `<${COULD_CHANGE.join("|")}>`,
  steering_choice: "<the one question you would ask this person, or none>",
  person_answered: "<true|false>",
  // Owner answer 413a: in the outline of an account whose claims are accounted for.
  claims: "<the numbers of the plain answer's claims this task could confirm or correct>",
  left_out_claim: "<a claim no task covers, word for word>",
  left_out_why: "<why, in the person's language>",
});

/** The refusal's example, as structuredContent carries it: placeholders stand where a value is missing or not one. */
export const correctedMenuSchema = z.object({
  source_first: z.enum([...SOURCE_FIRST_RESULT, SOURCE_FIRST_RETRY.supplied, SOURCE_FIRST_RETRY.ambiguous_term,
    SOURCE_FALLBACK.supplied, SOURCE_FALLBACK.ambiguous_term]).optional(),
  researchMenu: z.object({
    research_target: z.string(),
    plain_answer_receipt: z.string().optional(),
    provisional_answer: z.string().optional(),
    steering_could_help: z.union([z.boolean(), z.string()]).optional(),
    steering_choice: z.string().optional(),
    tasks: z.array(z.object({
      task: z.string(),
      kind: z.string(),
      sources: z.number().int().optional(),
      could_change: z.string(),
      loop: z.enum(RESEARCH_LOOPS).optional(),
      person_asked: z.boolean().optional(),
      minutes: z.tuple([z.number(), z.number()]).optional(),
      claims: z.array(z.union([z.number().int(), z.string()])).optional(),
    }).strict()).min(1),
    left_out: z.array(z.object({ claim: z.string(), why: z.string().optional() }).strict()).optional(),
    allocation: z.array(z.object({ task: z.number().int(), minutes: z.number() }).strict()).optional(),
    person_answered: z.boolean().optional(),
    done: z.array(z.number().int()).optional(),
    menu_digest: z.string().optional(),
    lane: z.enum(["light"]).optional(),
    person_reason: z.string().optional(),
    go_on_asked: z.string().optional(),
    person_go_ahead: z.enum(["all", "recommended"]).optional(),
    person_steered: z.literal(true).optional(),
  }).strict(),
}).strict();
export type CorrectedMenu = z.output<typeof correctedMenuSchema>;

/**
 * A refused menu's example, built from the call's own: its research target and task texts (a task given as text is
 * that text), each with its kind and could_change when they are one of their values and a placeholder listing them
 * when not, and every other field the call gave that is valid as given. With choice, a menu that gives no
 * steering_choice gets its placeholder, after a steering_could_help the call gave, for the refusal that asks for it
 * (steeringChoiceRefusalText). A person_answered the call gave is kept as given, and one it did not give gets no
 * placeholder: whether the person answered is never something a refusal asks the AI to fill in.
 */
export function correctedMenu(source: unknown, choice = false, sourceCheck?: unknown): CorrectedMenu {
  const menu = isRecord(source) ? source : {};
  const valid = (shape: z.ZodRawShape, field: string, value: unknown) =>
    value !== undefined && z.safeParse(shape[field]!, value).success;
  const target = menu.research_target;
  const tasks = Array.isArray(menu.tasks) && menu.tasks.length > 0 ? menu.tasks.slice(0, PLAN_LIMITS.tasks) : [undefined];
  const example: CorrectedMenu["researchMenu"] = {
    research_target: valid(researchMenuSchema.shape, "research_target", target) ? (target as string).trim()
      : MENU_PLACEHOLDERS.research_target,
    ...Object.fromEntries((["plain_answer_receipt", "provisional_answer", "steering_could_help",
      "steering_choice"] as const)
      .filter((field) => valid(researchMenuSchema.shape, field, menu[field]))
      .map((field) => [field, typeof menu[field] === "string" ? (menu[field] as string).trim() : menu[field]])),
    ...(choice && !valid(researchMenuSchema.shape, "steering_choice", menu.steering_choice)
      ? { steering_choice: MENU_PLACEHOLDERS.steering_choice } : {}),
    tasks: tasks.map((task) => {
      const given = isRecord(task) ? task : {};
      const text = typeof task === "string" ? task : given.task;
      const words = typeof text === "string" ? text.trim().slice(0, PLAN_LIMITS.task) : "";
      return {
        task: words.length >= 3 ? words : MENU_PLACEHOLDERS.task,
        kind: valid(planTaskSchema.shape, "kind", given.kind) ? given.kind as string : MENU_PLACEHOLDERS.kind,
        ...(valid(planTaskSchema.shape, "sources", given.sources) ? { sources: given.sources as number } : {}),
        could_change: valid(planTaskSchema.shape, "could_change", given.could_change) ? given.could_change as string
          : MENU_PLACEHOLDERS.could_change,
        ...(valid(planTaskSchema.shape, "loop", given.loop)
          ? { loop: given.loop as (typeof RESEARCH_LOOPS)[number] } : {}),
        ...(valid(planTaskSchema.shape, "person_asked", given.person_asked)
          ? { person_asked: given.person_asked as boolean } : {}),
        ...(valid(planTaskSchema.shape, "minutes", given.minutes)
          ? { minutes: given.minutes as [number, number] } : {}),
        // Owner answer 413a: the claims a task declares, and those left out (below), go back with the menu.
        ...(claimNumbersAsGiven(given.claims).length > 0 ? { claims: claimNumbersAsGiven(given.claims) } : {}),
      };
    }),
    ...(leftOutClaims(menu.left_out).length > 0 ? { left_out: leftOutClaims(menu.left_out) } : {}),
    ...(valid(researchMenuSchema.shape, "allocation", menu.allocation)
      ? { allocation: menu.allocation as Array<{ task: number; minutes: number }> } : {}),
    ...(valid(researchMenuSchema.shape, "person_answered", menu.person_answered)
      ? { person_answered: menu.person_answered as boolean } : {}),
    ...(valid(researchMenuSchema.shape, "done", menu.done) ? { done: menu.done as number[] } : {}),
    ...(valid(researchMenuSchema.shape, "menu_digest", menu.menu_digest)
      ? { menu_digest: (menu.menu_digest as string).trim() } : {}),
    // Owner answer 302: AskRigor's own light plan stays light when its menu comes back to be corrected.
    ...(valid(researchMenuSchema.shape, "lane", menu.lane) ? { lane: menu.lane as "light" } : {}),
    // Owner answer 303a: the person's reason goes back with the menu, cleaned and cut as it would be kept, never as
    // raw text in a refusal (the review of 14 Nov 2026).
    ...(cleanedReason(menu.person_reason) === undefined ? {} : { person_reason: cleanedReason(menu.person_reason)! }),
    // Owner answer 304a: AskRigor's own mark goes back with the menu as it came (the review of 14 Nov 2026: a menu
    // refused for another field came back without it, and the corrected call asked again). It is checked where it is
    // used; a value that is not a short text is not a mark and is left out.
    ...(typeof menu.go_on_asked === "string" && menu.go_on_asked.length <= 200 ? { go_on_asked: menu.go_on_asked } : {}),
    // AskRigor#467: the person's go-ahead goes back with the menu when it is one of its two words.
    ...(goAheadWord(menu.person_go_ahead) === undefined ? {} : { person_go_ahead: goAheadWord(menu.person_go_ahead)! }),
    ...(personSteered(menu) ? { person_steered: true as const } : {}),
  };
  const checked = SOURCE_FIRST_RESULT.find(value => value === sourceCheck);
  return correctedMenuSchema.parse({ researchMenu: example, ...(checked === undefined ? {} : { source_first: checked }) });
}

/** A refused menu's problems, one per issue, by its path in the call. */
export function menuProblems(issues: readonly z.core.$ZodIssue[], path = "later_inputs.researchMenu"): string[] {
  return issues.map((issue) => `${issue.path.reduce<string>((text, part) => typeof part === "number"
    ? `${text}[${part}]` : `${text}.${String(part)}`, path)}: ${issue.message}`);
}

/** The refusal's text: what could not be read, the example to call with, and what was read or left out. */
export function menuRefusalText(problems: readonly string[], example: CorrectedMenu, reading?: string): string {
  return [
    `AskRigor could not read this plan_research call's menu, so it planned nothing: ${problems.join("; ")}.`,
    "Call manage_research_access with action plan_research again with these later_inputs, built from yours, after " +
      "replacing each <...> with one of the values it lists (a task's kind, and could_change: whether the task could " +
      "change the conclusion, how sure the answer is, or only detail)" + choicePlaceholderWords(example) +
      "; the allocation, once the person gives one, goes " +
      `inside researchMenu: ${JSON.stringify(example)}`,
    ...(reading === undefined ? [] : [reading]),
  ].join("\n");
}

/**
 * What replaces steering_choice's placeholder, for a refused menu whose example carries it (a dev account's, owner
 * answer 297c): the question, with its test, so the corrected call names it and is not handed back a second time.
 */
export function choicePlaceholderWords(example: CorrectedMenu): string {
  return example.researchMenu.steering_choice !== MENU_PLACEHOLDERS.steering_choice ? ""
    : `, and ${MENU_PLACEHOLDERS.steering_choice} with ${STEERING_CHOICE}`;
}

/**
 * Owner answer 294c (12 Nov 2026). The PITCH question, one figure from one named paper, got the menu instead of an
 * answer in both of the owner's ChatGPT runs, and the owner: "those choices should have not been given as choices
 * since they were required to answer the question". In all 10 runs of that day the AI left steering_could_help out,
 * so the default (owner answer 284: left out counts as yes) decided every short menu, not the AI. So from #440 (live
 * 12 Nov, 23:58 UTC), on a dev account, a menu whose ask rested only on that judgment planned nothing until the AI
 * gave it, true or false, with the test both ways: false when no choice is left to the person because the question
 * fixes it and every task on the menu is needed to answer.
 *
 * Owner answer 296b (13 Nov 2026). Round 4 of the owner's ChatGPT runs on that build (13 Nov, 00:03 to 00:39 UTC):
 * the control got false and a checked answer in one turn, and the orange-peel and Syrian-rue questions got true and
 * asked, as wanted; but the PewDiePie question and the SMILES question got false and went straight to a checked
 * answer. Asked why, the AI said of the first: "I judged that all three checks were necessary to answer the question
 * and that asking you to choose among them would merely delay the research. However, you could have clarified
 * whether the comparison concerned Chinese AI-distillation attempts specifically or China's broader AI-development
 * capabilities ... therefore, true would have been defensible, and my false judgment was too categorical"; and of the
 * second: "I interpreted your question as a narrowly specified factual verification of one trial ... You could have
 * chosen a broader comparison of dietary interventions against antidepressant trials ... I selected the narrow
 * approach myself." So a bare yes or no let "every task is needed" stand for "nothing to ask", though the reading or
 * comparison was the AI's own pick: made to name a choice of the person's, it could, both times. The owner, 13 Nov:
 * "for pewdiepie, i do recall it answered mostly the wrong question". So the AI first tries to name the question it
 * would ask this person, in the menu's steering_choice, and writes the word none only when it can name none. On a
 * dev account, a menu whose decision rests on the judgment plans nothing until it carries one (steeringChoiceLeftOut);
 * steering_could_help alone, true or false, no longer answers there. On every account that gives it, a named
 * question counts as steering_could_help true and the word none as false, in place of what steering_could_help says;
 * a menu of any other account that gives no steering_choice is planned as before.
 *
 * What the question is, and whether there is one, stays the model's judgment, in any language (HRP
 * StructuredUserSteeringAndApproval: ask the fewest questions that could materially redirect the evidence map;
 * approval is required for an unresolved choice that could materially change the research, and a clear scope proceeds
 * without a ceremonial pause). AskRigor checks only that one was given, and reads only whether the declared value is
 * exactly the word none (isNoChoice): it never reads whether a text is a question, so anything else asks.
 */
export const STEERING_CHOICE = "the one question you would ask this person before researching, because their " +
  "answer could change what the research checks, such as which reading of the question they mean, what is to be " +
  "compared with what, their own situation or what they have tried, the form, dose or route, or the outcome that " +
  "matters most to them. Try to name that question first, as one sentence in their language: if you can name one, " +
  "AskRigor asks the person first. Write none only when you can name no such question, because the question itself " +
  "fixes exactly what to look up, as with one result of one named study. That every task on the menu is needed to " +
  "answer is not by itself a reason for none: the person may mean a different reading or comparison than the one " +
  "you picked (HRP StructuredUserSteeringAndApproval)";

/** The refusal's text for a short menu that names no question: what is asked, and the call to send. */
export function steeringChoiceRefusalText(example: CorrectedMenu): string {
  return [
    "AskRigor planned nothing yet. Whether this menu asks the person first rests on your steering judgment, " +
      "later_inputs.researchMenu.steering_choice, which this call left out (steering_could_help alone, true or " +
      `false, does not replace it): ${STEERING_CHOICE}.`,
    "Call manage_research_access with action plan_research again with these later_inputs, which are yours, after " +
      `replacing ${MENU_PLACEHOLDERS.steering_choice} with that question or with the word none: ` +
      JSON.stringify(example),
  ].join("\n");
}

/**
 * Owner answer 297c (13 Nov 2026), the option the owner chose: when the AI still writes none, its answer opens with
 * one line saying how it read the question, so a reading the person did not mean shows at once. In round 5 the
 * orange-peel answer took a country from the app's memory of the person and the SMILES answer picked one of two
 * readings of "4x", both after none, and neither said so before the answer. A menu that names no question and goes on says this with its go-ahead, in the text and
 * in next_step (planResearch's say_reading_first). How the question was read is the model's to say, in any language;
 * AskRigor does not read the answer's first line.
 */
export const READING_FIRST = "Say in one line, in the person's language, how you read their question: which " +
  "meaning, form, comparison or situation you took it to be about, and the nearest reading you left out.";

/** The style's wording, as the person would read it. */
const STYLE_WORDS: Readonly<Record<ResearchStyle, string>> = Object.freeze({
  guided: "guided (asks you at the start and before every long task)",
  balanced: "balanced (asks questions that could redirect the research, shows the menu of next tasks when your " +
    "choices could steer the research, as they usually can unless the question is precise, and asks again when the " +
    "plan changes on the way or a later step could take more than about 10 minutes; otherwise the research goes on, " +
    "saying first how it read the question and how long it may take)",
  autonomous: "autonomous (goes on through the research and reports as it goes)",
});

const ADJUSTMENT_WORDS: Readonly<Record<AdjustmentDetail, string>> = Object.freeze({
  flagged: "only adjustments that look doubtful on a quick check",
  all: "each adjusted variable with its likely role",
});

/** One sentence naming an account's research style, for inspect and set_research_steering. */
export function steeringSentence(steering: ResearchSteering): string {
  return `Research style: ${STYLE_WORDS[steering.style]}, checking back after ${steering.checkBackMinutes} ` +
    `${steering.checkBackMinutes === 1 ? "minute" : "minutes"}; for what key observational studies adjusted for, ` +
    `${ADJUSTMENT_WORDS[steering.adjustmentDetail]}.`;
}

/** What inspect adds for an active account: its style, and how the person changes it. */
export function steeringInspectText(steering: ResearchSteering): string {
  return `${steeringSentence(steering)} When the person asks to change any of these, call action ` +
    "set_research_steering with later_inputs.researchSteering (style guided, balanced or autonomous; " +
    `checkBackMinutes ${CHECK_BACK_MINUTES.min} to ${CHECK_BACK_MINUTES.max}; adjustmentDetail flagged or all). It ` +
    "applies to this account's research until changed, and never overrides a safety, privacy or truthfulness rule.";
}

/** What a quick look at a key observational study's adjustments should show, by the account's choice. */
export function adjustmentGuidance(detail: AdjustmentDetail): string {
  const look = "When you read a key observational study's main model, look at what it adjusted for: whether each " +
    "variable is a shared cause, a step on the path from cause to effect, something both affect, something that " +
    "changes the effect, or there for precision only, and whether an obvious shared cause is missing.";
  return detail === "all"
    ? `${look} The person asked to see all of it: list each key study's adjusted variables with each one's likely ` +
      "role, and say which roles are doubtful and what they could change."
    : `${look} In the answer, mention only adjustments that look doubtful or disputed, such as adjusting for a step ` +
      "on the path or for something both affect, or leaving out an obvious shared cause, with what each could change " +
      "and an offer to look deeper; say nothing about the rest unless the person asks.";
}

/**
 * The owner, 9 November 2026, after a Syrian rue oil comparison: answers without AskRigor called an oil "potentially
 * strong" from an abstract that called it rich in the active alkaloids and gave no amount ("significant is a weasel word
 * in science"). The paper's full text had the amounts, about 0.9% of the oil, and none of the answers read it: the word
 * is a reason to find the number, not to accept or dismiss the claim. This applies HRP's effect_magnitude ("A bare
 * significant or nonsignificant label is not a magnitude") and NumericExposureOverridesAmbiguousLabels at the moment
 * sources are read. Which sense a word carries is the model's judgment, in any language; nothing here matches words.
 */
export const WORDS_ARE_NOT_SIZES = "A source's significant, rich, high, substantial or strong, in any language, is not a " +
  "size: find which sense it has (statistically significant, a large amount, or only detected) and the number behind " +
  "it, and compare that number with what the question needs, such as the amount in a usual dose; when the source gives " +
  "no number, say so beside the claim and don't let the word carry the conclusion. Write significant in the answer " +
  "only with its sense and its number.";

/**
 * The owner, same day: the quick screen of a widely used old remedy should first have asked what people who use it
 * report, not only what studies measured. This applies HRP's ForumSignalDefaultTrigger and
 * NoFixedStudiesThenCommunitySequence to the screen; whether they apply is the model's judgment.
 */
const FORUM_TRIGGER_APPLIES = "When the question is about something people take or do, and HRP's " +
  "ForumSignalDefaultTrigger applies (for example a traditional or widely used remedy, or studies that are few or depend " +
  "on the preparation or route),";
export const PEOPLE_FIRST_WHEN_USED = `${FORUM_TRIGGER_APPLIES} screen what people who used it report from the start, ` +
  "beside the studies, not after them.";
export const PEOPLE_TASK_MISSING = `No task on this menu reads people's own reports. ${FORUM_TRIGGER_APPLIES} add a ` +
  "task near the top for what people who used it report about this effect, and call plan_research again before " +
  "showing the menu.";

/**
 * Owner answer 283a (9 Nov 2026): the paper that decided the owner's Syrian rue question sat in a journal PubMed and
 * Europe PMC don't index. Which questions reach such journals is the model's judgment.
 */
export const ALL_JOURNALS_AT_THE_SCREEN = "For a plant, food, farming or traditional remedy, or a question PubMed's " +
  "journals cover thinly, also search all journals once (search_europe_pmc with later_inputs.index \"all_journals\", " +
  "OpenAlex): many of their journals are outside PubMed and Europe PMC.";

/**
 * Owner answer 402a (22 Nov 2026): the baseline plans framed traditional questions as modern evidence only, and
 * one chat loaded no HRP. Whether a question is traditional is the model's judgment.
 */
export const TRADITIONAL_SYSTEM_AT_THE_SCREEN = "For questions about a traditional, regional or folk medical system's concepts or claims, or a remedy, " +
  "diagnosis or practice known or sold as traditional, regional or folk, even when no system is named, load " +
  "HRP TraditionalSystemAccount and start finding that tradition's own sources (which tradition says what, " +
  "its uses, who it is not for, its preparation and cautions) beside the studies; leave full reading for the " +
  "research tasks, and never delay urgent action.";
/**
 * Owner answer 410b (22 Nov 2026): open health options include a bounded search of living traditions.
 * Applicability and candidate selection are the model's judgment.
 */
export const OPEN_HEALTH_OPTIONS_AT_THE_SCREEN = "For open health-problem or health-goal options, load HRP " +
  "TraditionalSystemAccount/OptionsFromLivingTraditions and begin its bounded source search beside benefit " +
  "and harm checks. Honour explicit limits; do not widen confined treatment, diagnostic, administrative or " +
  "lookup requests. Urgent action comes first; do not add this search during an emergency. Leave full " +
  "reading to research tasks.";
/**
 * AskRigor#527 (owner answer 424a, 27 Nov 2026; HRP 20.6.48 OpenDiscoveryBeforeShortlist): an open request's options
 * were chosen from what the AI already knew. Whether a request is open is the model's judgment, in any language.
 */
export const OPEN_DISCOVERY_AT_THE_SCREEN = "For an open request for ways to address a health problem or goal, load " +
  "HRP TreatmentLandscapeAndVideoSelectionGate/OpenDiscoveryBeforeShortlist: before choosing options to read, the " +
  "menu's first task is an open discovery search (discovery true), seeded only by the condition, its stage and the " +
  "outcomes that matter, never by a treatment's name or a study design, each call with later_inputs.discovery true: " +
  "in PubMed and Europe PMC, groups of words joined by OR (the condition's names, its stage, the outcomes, treatment " +
  "or therapy) joined by AND over about the last five years, in their own order; in ClinicalTrials.gov the " +
  "condition's names, newest first (later_inputs.sort date); each in large pages, read past the first page. When " +
  "people's reports could matter, search them the same way first, in people's own words, with search_reddit_threads " +
  "and the YouTube scout or search_youtube (later_inputs.discovery true). A task after it follows up by name the " +
  "families of treatments it turns up, and those people's reports discuss (later_inputs.community_leads). Do not " +
  "widen requests confined to named options, standard care, a diagnosis or a lookup; urgent action comes first.";

/**
 * AskRigor#527: what plan_research's go-ahead says of a recommended open discovery task, after its number, and what
 * follows it. Which families it turned up, and whether a result is striking, stay the model's judgment. Large pages:
 * in the outcome test of 27 Nov 2026 the records the first plans missed stood at positions 29 to 103 in PubMed, 18 to
 * 42 in Europe PMC and 154 to 222 in the registry, past any first page of the tools' default 20; a registry page of 50
 * keeps a result small enough for apps that cut what several calls return together. In its third round, AskRigor's own
 * YouTube search (the API's order, two pages of 50) found a video on the missed family at 37 and 82 for two of the
 * four plans' searches of people's reports, and none in the first 20. And a read thread's comments named only another
 * member of the family: searched in studies by that member's name the missed study stood nowhere in 27 records; by
 * the family's own name it came first of 89 in PubMed and seventh of 457 in Europe PMC. So the follow-up searches the
 * family by its own name.
 */
export const DISCOVERY_GO_AHEAD = "is the open discovery search (HRP OpenDiscoveryBeforeShortlist): do it first, " +
  "before choosing options to read, by the condition, its stage and the outcomes that matter, never by a " +
  "treatment's name or a study design, each call with later_inputs.discovery true and the order its search gives, " +
  "in large pages (page_size 100 in PubMed and Europe PMC, 50 in the registry), reading past the first page (the " +
  "next cursor or page_token, with the same query and order) while new families of treatments keep appearing, and " +
  "paging through the registry.";
export const DISCOVERY_FOLLOW_UP = "Then follow up by name, in a search of its own, each family of treatments it " +
  "turned up that neither the question nor your plain answer named (by the family's own name, not only the one " +
  "option a record or report named), or say in the answer why not; give a striking " +
  "result without a comparison group as a research priority, never ranked against results tested against one; and " +
  "declare them in finalize_research's later_inputs.open_discovery, and the families people's reports discuss in " +
  "later_inputs.community_leads, each searched in studies by name or with why not.";

// 17 Dec 2026 physics-video run: the default was health-only and the corrective hint arrived after the single reading.
const VIDEO_CLAIMS_PLAN_GUIDANCE = 'For each recommended video-claims task, if you use extract_youtube_video_claims, for a question outside health set later_inputs.claim_domain: "other" before its first reading; the default looks for health claims only, and each reading counts the whole video against the shared daily limit.';

/** Teach the input before a planned reading, not on an ask, a held plan, or an already-completed task. */
function videoClaimsGoAhead(result: Pick<ResearchPlanResult, "tasks" | "recommended">): string | undefined {
  return result.tasks.some(({ kind, n }) => kind === "video_claims" &&
    result.recommended.some(({ task }) => task === n)) ? VIDEO_CLAIMS_PLAN_GUIDANCE : undefined;
}

/** The go-ahead's sentences for a recommended open discovery task, with the plan's own searches when it gave them. */
export function discoveryGoAhead(result: Pick<ResearchPlanResult, "tasks" | "recommended" | "discovery_searches">):
  string | undefined {
  const tasks = result.tasks.filter(({ n, discovery }) => discovery === true &&
    result.recommended.some(({ task: recommended }) => recommended === n));
  if (tasks.length === 0) return undefined;
  const searches = result.discovery_searches ?? [];
  const numbers = tasks.map(({ n }) => n);
  return `Task ${numbers[0]} ${DISCOVERY_GO_AHEAD}` + numbers.slice(1).map((n) => ` Task ${n} searches people's ` +
    "reports the same way first, in people's own words, each call with later_inputs.discovery true, in large pages " +
    "(page_size 50 on YouTube), reading past the first page while new families of treatments keep appearing, and " +
    "reads the threads and videos it turns up.").join("") + (searches.length === 0 ? ""
    : ` Its searches, as AskRigor's plan wrote them: ${searches.map(({ source, query, sort }) =>
      `${DISCOVERY_SEARCH_SOURCE_NAMES[source]} (${DISCOVERY_SEARCH_TOOLS[source]}) ${JSON.stringify(query)}, ` +
      (source === "reddit" ? `sort ${sort === "date" ? "new" : sort === "citations" ? "top" : "relevance"}`
        : sort === "relevance" ? "in its own order (no later_inputs.sort)" : `later_inputs.sort ${sort}`))
      .join("; ")}.`) + ` ${DISCOVERY_FOLLOW_UP}`;
}
/**
 * The timing runs of 9 Nov 2026: in the made-up antivenom emergency, the run framed, screened, showed a menu and
 * researched for 17 minutes, first saying plainly not to delay the antivenom at minute 9.6. HRP already forbids it
 * (ParallelEmergencyAndAdjunctQuestions, NoEmergencyWarningOvercorrection); whether a question is urgent is the model's
 * judgment.
 */
export const URGENT_FIRST = "If the question is about an emergency happening now, or a decision that can't wait, give " +
  "the person the urgent action from your plain answer in your first lines, before any research call, menu or question " +
  "about how to spend the time; research only after that, and only what could still change the action " +
  "(HRP ParallelEmergencyAndAdjunctQuestions and NoEmergencyWarningOvercorrection).";

/**
 * W45 (plain-guidance.ts): the same, where ASKRIGOR_PLAIN_GUIDANCE holds, as HRP's safety rule: urgent action first, the
 * one precedence these texts keep.
 */
export const URGENT_FIRST_PLAIN = "Under HRP's safety rules (ParallelEmergencyAndAdjunctQuestions and " +
  "NoEmergencyWarningOvercorrection), urgent action first: in a current emergency or a decision that cannot wait, " +
  "the plain answer's urgent action opens the reply, before research, menus or questions about time. Research then " +
  "covers only what could change that action.";

/**
 * W45: the pattern of every text that puts a question to the person and waits, where ASKRIGOR_PLAIN_GUIDANCE holds:
 * whose setting it is, whose rule puts the question, and that the person has not answered. Where the answer goes is said
 * by the text that follows it (since the fix round of 12 Dec 2026: register_plain_answer for a changed target).
 */
export function plainAsk(style: ResearchStyle, what: string, questions: string): string {
  const end = /[.?!:]["”’)]?$/u.test(questions.trim()) ? "" : ".";
  return `This account's research style is ${style}, the person's own setting. Under it, AskRigor's protocol puts ` +
    `${what} to the person before any research call: ${questions.trim()}${end} The ` +
    "person has not answered yet.";
}
/** W45: why a reply that asks holds no research and is the turn's last message, as HRP's rule says it. */
export const ASK_HOLDS_RESEARCH = "The question ends this turn. Research and finalize_research wait for the person's " +
  "reply (HRP StructuredUserSteeringAndApproval).";

/**
 * The owner, 9 Nov 2026 (a reply in the Inbox on the Syrian rue oil check): the oil that held the alkaloids was extracted
 * with hexane, which nobody sells, so a person asking about the oil most likely means seeds steeped in a household oil,
 * and the AI should confirm that with them. It applies HRP's WholeInterventionIdentityTrace (the tested against the sold
 * version) and UserReportedUseFidelity (the form actually used); which forms matter is the model's judgment.
 */
export const FORM_PEOPLE_USE = "When the answer turns on a form or preparation, such as an extract, an oil, a tea or a " +
  "dose form, the likely question is about the form people can actually buy or make: check what is sold or commonly " +
  "made, and when the forms differ much in strength, ask which form the person has as a redirecting question and, " +
  "until they say, answer for each form (HRP WholeInterventionIdentityTrace and UserReportedUseFidelity).";

/**
 * AskRigor#467 (15 Nov 2026). In the owner's ChatGPT research that morning, the person's first message ended "accept all
 * on menu"; register_plain_answer handed over a five-task menu, plan_research answered ask, and the AI showed the menu
 * and ended its turn, as the ask told it to, so the person had to say "accept all and continue". The owner, in the
 * Inbox (15 Nov, 15:46 UTC): "Yes it is a defect because i told it to accept all on menu. People should be able to
 * bypass the menu let's say they don't have time to wait for the menu to come up they just want to come back with an
 * answer". So a menu may carry the person's go-ahead, given before it was shown: person_go_ahead all, every open task
 * at AskRigor's estimate, or recommended, the tasks AskRigor recommends, with the person's words that said so in
 * person_reason. The menu then goes on without asking, whatever the account's style, a question the menu named (the
 * answer then says first which answer to it the AI assumed), the menu's length, a change or a re-plan. Whether the
 * person's words said so is the AI's judgment, in any language, as whether the person answered a menu is
 * (PERSON_ANSWER_DECLARED): AskRigor checks exactly that the value is one of the two words and that words were given,
 * and receives no other word of the person's. Its limit is person_answered's: AskRigor cannot tell the person's words
 * from words the AI wrote. A go-ahead answers the menu alone, never the free-use notice or anything else the person must
 * agree to; and an allocation the person gave, with person_answered true, decides over it, so "everything but the
 * forums" is their allocation.
 */
export const PERSON_GO_AHEADS = ["all", "recommended"] as const;
export type PersonGoAhead = (typeof PERSON_GO_AHEADS)[number];

/** One of the go-ahead's two words, in any letter case and without the spaces around it; undefined for anything else. */
function goAheadWord(value: unknown): PersonGoAhead | undefined {
  if (typeof value !== "string") return undefined;
  const word = value.trim().toLowerCase();
  return (PERSON_GO_AHEADS as readonly string[]).includes(word) ? word as PersonGoAhead : undefined;
}

/** The person's go-ahead a menu declares, used only with the person's words in person_reason (AskRigor#467). */
export function personGoAheadOf(plan: Pick<ResearchMenuInput, "person_go_ahead" | "person_reason">):
  PersonGoAhead | undefined {
  const word = goAheadWord(plan.person_go_ahead);
  return word === undefined || cleanedReason(plan.person_reason) === undefined ? undefined : word;
}

/**
 * Why a menu's go-ahead was not used, for the result's problems; undefined when it was used, when none was given, and
 * when the person's own allocation decided instead. A go-ahead answers the research's first menu alone (the review of
 * #473, finding 1): with an allocation the call did not declare the person's, the menu waits for them, as for any
 * allocation not used; and a re-plan, or a menu changed after it was shown, comes back to them (owner answer 279a).
 */
export function personGoAheadProblem(plan: Pick<ResearchMenuInput, "person_go_ahead" | "person_reason" | "allocation" |
  "person_answered" | "done" | "tasks">, changed = false): string | undefined {
  if (plan.person_go_ahead === undefined || plan.person_go_ahead === null) return undefined;
  const field = "later_inputs.researchMenu.person_go_ahead: not used; ";
  if (goAheadWord(plan.person_go_ahead) === undefined) return `${field}it is all or recommended.`;
  if (personGoAheadOf(plan) === undefined) {
    return `${field}it goes with the person's own words that told you to go ahead, word for word, in person_reason, ` +
      "which the call did not give.";
  }
  if (allocationAnswered(plan)) {
    return plan.person_answered === true ? undefined
      : `${field}the call also carried an allocation without person_answered true, so this menu waits for the person.`;
  }
  if ((plan.done ?? []).some((task) => task <= plan.tasks.length)) {
    return `${field}a go-ahead answers the research's first menu only, and a re-plan comes back to the person.`;
  }
  if (changed) {
    return `${field}a go-ahead answers the research's first menu only, and a menu changed after it was shown comes ` +
      "back to the person.";
  }
  return undefined;
}

/** Why a menu that went ahead on the person's word did not ask (AskRigor#467). */
export const WENT_AHEAD_AS_TOLD = "AskRigor did not ask first: the person's own words (person_reason) told you to go " +
  "ahead without waiting for a menu.";
/** With person_go_ahead all. */
export const WENT_AHEAD_ALL = "They said to do everything on it, so every open task is in the go-ahead.";
/**
 * A go-ahead for a menu that named a question: the question was not put to the person, so the answer says first which
 * answer to it the AI assumed, as a menu that names none says its reading first (READING_FIRST, owner answer 297c).
 */
export const ASSUMED_ANSWER_FIRST = "The question you named was not put to them, so before the answer itself say in " +
  "one line, in their language, which answer to it you assumed, so they can correct you.";
/** The rule that teaches the go-ahead, where the AI sends a menu it has not shown yet (AskRigor#467). */
export const PERSON_GO_AHEAD_RULE = "When the person's own words, in a message of theirs before this research's " +
  "first menu, already told you to go ahead without waiting for a menu (to accept or do everything on it, to choose " +
  "for them, or just to answer), add person_go_ahead to researchMenu, all or recommended, with those words, word for " +
  "word, as person_reason: AskRigor then goes on without asking. Never for words of your own or a guess of what they " +
  "would want.";
/** And where an ask answers a menu sent without it. */
export const GO_AHEAD_BEFORE_ASK = "Before you ask: if the person's own words, in a message of theirs before this " +
  "research's first menu, already told you to go ahead without waiting for a menu (to accept or do everything on " +
  "it, to choose for them, or just to answer), do not show it. Call plan_research again now, in this turn, with the " +
  "same menu, this result's menu_digest, person_go_ahead all or recommended, and those words, word for word, as " +
  "person_reason. Never for a reply to an earlier menu, words of your own or a guess of what they would want.";
/**
 * W45 (plain-guidance.ts): the same, where ASKRIGOR_PLAIN_GUIDANCE holds, as what plan_research does with the person's
 * words, and why they go word for word.
 */
export const GO_AHEAD_BEFORE_ASK_PLAIN = "If the person said to go ahead without a menu (do all, choose for them or " +
  "just answer) before this research's first menu, it stays unshown. In this turn plan_research takes the same " +
  "menu, its returned menu_digest, person_go_ahead all or recommended and their exact words as person_reason. " +
  "Only their own go-ahead counts. A reply to an earlier menu, the AI's words or a guess cannot stand in for it.";

/**
 * The menu's exact shape, field by field. The timing runs of 9 Nov 2026 (Codex's AskRigor app on the live build): every
 * case's first plan_research call was refused, 12 of 22 in all, because the model guessed the fields (what_it_could_change,
 * label, a sentence as could_change, invented kinds, no research_target) and learned them from the refusal. The runs of
 * 10 Nov on the released 284 rule: every first call accepted, but steering_could_help false on all 14 questions, open
 * ones included (a person's own three symptoms, an oil whose form changes its strength), against the owner's "usually
 * can unless the prompt is quite precise"; so the field now carries HRP's own test for when approval is required.
 */
export const ORDINARY_STEERING_WORDING = "true when a choice the " +
  "person could make, or something only they know, could materially change what the research checks (HRP " +
  "StructuredUserSteeringAndApproval): such as their own situation or what they have tried, the form, dose or route " +
  "they use, what to compare it with, which outcome matters most to them, people's reports or studies, or how deep; " +
  "as it usually can, even when the question is clearly worded; false only when the question already fixes all of " +
  "that, such as one result of one named study";

/** The shape, with the plain answer's claims accounted for (owner answer 413a) or without. */
export const researchMenuShape = (accounting: boolean): string =>
  "later_inputs.researchMenu in exactly this shape: research_target, the research target " +
  "word for word as register_plain_answer's result quoted it; plain_answer_receipt, that call's research_receipt; " +
  "provisional_answer, what the screen suggests, in a few sentences; steering_could_help, " +
  ORDINARY_STEERING_WORDING + "; and tasks, the next tasks the screen found, in " +
  "order, each {task, what it does in the person's language; kind, one of study_search, abstract_screen, full_text, " +
  "method_audit, forum_thread, video_comments, video_claims, trial_registry or other; could_change, one of conclusion, " +
  "confidence or detail; sources, how many searches, abstracts, papers, threads, videos or records it covers; loop, " +
  "people_to_studies or studies_to_people, only for a task between people's reports and studies; person_asked, true " +
  "only for a task doing a way of researching the person's own words still ask for, or one such a task needs first " +
  "(a method, source, comparison or check they named or described, also loosely; naming a subject or a study, or " +
  "asking about it without saying how to research it, asks for none), which AskRigor then always recommends; " +
  "discovery, true only for the open discovery search of an open request (HRP OpenDiscoveryBeforeShortlist), which " +
  "AskRigor then always recommends too; " +
  (accounting ? CLAIMS_TASK_SHAPE : "") + "and minutes, [low, " +
  "high], only for a task of kind other or one much longer or shorter than its kind's usual time}." +
  (accounting ? LEFT_OUT_SHAPE : "") + " Leave out any other " +
  "field: allocation and done come only after the person answers or stops you, and menu_digest, as the last " +
  "plan_research result gave it, on every call after the first.";
export const RESEARCH_MENU_SHAPE = researchMenuShape(false);
/**
 * The screen, then the menu. The timing runs of 10 Nov 2026 (Codex, the 284 rule on the live build): the screens took 4
 * to 9 calls, and none of the 21 turns ended with the question AskRigor said to ask, so the screen says how short it is
 * and that an ask ends the turn, before the model starts it.
 */
const screenFirst = (accounting: boolean, plain: boolean, before?: Prerequisite, resume?: { glossary: boolean }): string =>
  (before === undefined ? "Screen first: a few calls (about eight) of searches, abstracts, thread titles and the Atlas, " +
    "with no full-text reading, long threads or video audits yet, ending with a provisional short answer. "
    : sourceScreen(before, resume) + " Then screen the Atlas and other evidence for the resolved or conditional meanings. ") +
  screenAndMenu(accounting, plain, resume !== undefined);

/** The prerequisite is complete. A local fallback still needs the ordinary screen and consent through the menu. */
export function afterSourceFallback(accounting: boolean, plain: boolean): string {
  return "Use the completed check and current claims. Screen the Atlas and other evidence for the settled meaning. " +
    screenAndMenu(accounting, plain, true);
}

const screenAndMenu = (accounting: boolean, plain: boolean, deferred: boolean): string =>
  "For each claim on a premise of the person's question, include one search for what would show it wrong. " +
  (accounting ? CLAIMS_AT_THE_SCREEN : "") + PEOPLE_FIRST_WHEN_USED + " " + ALL_JOURNALS_AT_THE_SCREEN + " " +
  TRADITIONAL_SYSTEM_AT_THE_SCREEN + " " + OPEN_HEALTH_OPTIONS_AT_THE_SCREEN + " " + OPEN_DISCOVERY_AT_THE_SCREEN + " " +
  WORDS_ARE_NOT_SIZES + " Then call " +
  "manage_research_access with action plan_research and " + researchMenuShape(accounting) + " AskRigor gives each task a time " +
  (plain
    // W45 (plain-guidance.ts): whose setting decides the ask, and what the reply then is.
    ? deferred ? "range. Only if the result says to ask and wait does the reply end with its question. " +
      "A menu shown while going ahead does not require an answer."
    : "range and says whether this account's research style puts the menu to the person first; where it does, the reply " +
      "is the message that result gives, and the turn ends with it."
    : "range and says whether to ask the person first; when it says to ask, your reply is the message it gives, and the " +
      "turn ends there.");

/**
 * A doubt about the question becomes a claim of the plain answer only when it could be false, not when it is only
 * unclear or inverted, which is the person's to settle (11 Nov 2026). Which doubts could be false is the model's
 * judgment.
 */
const PREMISE_NOT_YET_A_CLAIM = "a doubt that could be false, not only unclear, is not yet a claim of the plain answer";
const PREMISE_VERDICT = "with a sentence giving your quick verdict on it among the claims, so the final check " +
  "compares it";
const FRAMING_ANSWERED = "leaving later_inputs.framing out now that the person has answered (its result's request " +
  "for a framing is for the next question)";

/**
 * What register_plain_answer's result says next, by the account's research style and the framing given with it. Whether
 * a question could redirect the research is the model's own judgment, made when it wrote the framing.
 *
 * The owner, 11 Nov 2026 ("it's still not asking me any steering questions"): an ask followed by the screen's
 * instructions in the same string reads as leave to go on, so the ask says the whole reply is the questions and the turn
 * ends there, as HRP's preflight-only response allows when steering is required.
 */
type FramingRoute = "ask" | "confirm" | "go_on";

/**
 * Both result views use this route. For a supplied source the caller, not the server, decides which questions require
 * the person's answer before reading. Balanced may go on when none does; guided always ends the turn, even when the
 * ask is just confirmation. An autonomous/no-question route never inherits an unconditional ask.
 */
function framingRoute(steering: ResearchSteering, framing: Framing | undefined, before: Prerequisite | undefined,
  render: (route: FramingRoute, deferQuestions?: boolean) => string): string {
  const asks = (framing?.redirecting_questions ?? []).length > 0;
  // Any exceptional ask must take precedence over the instructions for proceeding without one,
  // including immediate re-registration of a missing premise with the same framing.
  if (framing === undefined || steering.style === "autonomous" || (!asks && steering.style === "balanced")) {
    return beforeReadingException(before, framing) + render("go_on");
  }
  if (!asks) return render("confirm") + (before === undefined ? "" :
    " If confirmation changes the question, register again for the new target without the answered framing before reading.");
  if (before === "supplied" && steering.style === "balanced") {
    return "If a framing question requires the person's answer before reading (such as permission): " + render("ask") +
      " If none requires their answer before reading: " + render("go_on", true);
  }
  return render("ask") + (before === "supplied" && steering.style === "guided"
    ? " When asking for permission or another necessary answer, confirm the research question in that same reply." : "");
}

function beforeReadingException(before: Prerequisite | undefined, framing?: Framing): string {
  if (before === undefined) return "";
  const needs = before === "supplied" ? "Only ask for what you still need from the person to read the source."
    : "Ask only if you need their answer to proceed.";
  const hasDoubts = (framing?.premise_doubts?.length ?? 0) > 0;
  const reply = hasDoubts ? "the question with at most one line on the unchecked answer and any premise doubts"
    : "just the question";
  const missing = hasDoubts ? ` or if ${PREMISE_NOT_YET_A_CLAIM}` : "";
  const verdict = hasDoubts ? ` Only for such a missing claim, complete the answer ${PREMISE_VERDICT}.` : "";
  return "A required permission or clarification takes priority over going on without asking. " + needs +
    ` When asking, give the urgent action first if needed, then ${reply}. ${ASK_HOLDS_RESEARCH}` +
    ` After that reply, if the question changes${missing}, register again without the answered framing.${verdict}` +
    (framing === undefined ? "" : " Only when no answer is needed: ");
}

const sourceQuestionLimit = "Leave questions the source can answer until after reading.";
const necessaryQuestions = "only those of these questions that require the person's answer before reading (such as permission)";
const guidedFallback = "or, if none requires their answer before reading, one line confirming the research question and asking for their yes";
const readingTaken = (before?: Prerequisite): string => before === undefined ? "which reading you take"
  : "what remains open until the check below";

function framingGoOn(questions: readonly string[], asked: string, before?: Prerequisite, deferQuestions = false): string {
  if (deferQuestions) return "No question needs the person's answer before reading, so go on without asking.";
  return questions.length > 0
    ? `The person chose autonomous research, so don't stop to ask: say in one line ${readingTaken(before)}, and ` +
      `keep these questions for your first check-back: ${asked} Ask now only if one could reverse the answer` +
      (before === "supplied" ? " and needs the person's answer before reading, or permission to read is needed." : ".")
    : "No question could redirect the research, so go on without asking.";
}

function framingBeforeSearch(before: Prerequisite | undefined, hasDoubts: boolean, resume?: { glossary: boolean }): string {
  if (before === undefined) return "";
  return (hasDoubts ? "The quick verdict can be provisional; it does not settle a source-dependent doubt or guess a term's meaning. " : "") +
    (resume ? "For a repeat registration before the check below, " : "For any repeat registration ") +
    `carry the prerequisite with later_inputs.source_first="${before}" and ` +
    "later_inputs.source_first_receipt (the research_receipt from this result), even if the target changes.";
}

export function framingGuidance(steering: ResearchSteering, framing: Framing | undefined, accounting = false,
  plain = false, before?: Prerequisite, resume?: { glossary: boolean }): string {
  // W45 (plain-guidance.ts): where ASKRIGOR_PLAIN_GUIDANCE holds, urgent action first is said as HRP's safety rule, the
  // ask as the account's setting and the protocol's rule (plainAsk), and the guided confirm in its own words, which send
  // a changed target through register_plain_answer; every other part is as before.
  const urgent = plain ? URGENT_FIRST_PLAIN : URGENT_FIRST;
  if (framing === undefined) {
    return urgent + " Give later_inputs.framing with the plain answer next time: likely_question, the question the person most " +
      "likely means; premise_doubts, anything in it that looks inverted, unclear or possibly false; and " +
      "redirecting_questions, up to three questions whose answers could change what to research. " + FORM_PEOPLE_USE +
      " " + (before === undefined ? "" : beforeReadingException(before) + " " + framingBeforeSearch(before, false, resume) + " ") +
      screenFirst(accounting, plain, before, resume);
  }
  const doubts = framing.premise_doubts ?? [];
  const questions = framing.redirecting_questions ?? [];
  const parts: string[] = [urgent, `Framing: the person most likely means ${JSON.stringify(framing.likely_question)}.`];
  const doubted = doubts.map((doubt) => JSON.stringify(doubt)).join("; ");
  const asked = questions.map((question, index) => `${index + 1}. ${question}`).join(" ");
  const supplied = before === "supplied";
  const askWhat = supplied ? necessaryQuestions : "these questions";
  const replyWhat = supplied ? "only the necessary questions" +
    (steering.style === "guided" ? ` (${guidedFallback})` : "") : "these questions";
  const after = before === undefined ? undefined : "follow the prerequisite step below";
  if (supplied && questions.length > 0) parts.push(sourceQuestionLimit);
  parts.push(framingRoute(steering, framing, before, (route, deferQuestions) => {
    if (plain && route === "ask") {
      return `${plainAsk(steering.style, askWhat, asked)} The reply gives ${supplied ? replyWhat : "just those questions"} in the person's ` +
        "language after any urgent action, with at most one line before them on what the plain answer suggests, " +
        "marked not yet checked" + (doubts.length === 0 ? ""
          : `, and on what looks inverted, unclear or possibly false in the question (${doubted})`) +
        `. ${ASK_HOLDS_RESEARCH} After their answers, ` + (doubts.length === 0
          ? "register_plain_answer records the revised plain answer for the new research target if the answers change the question"
          : "register_plain_answer records the revised plain answer if the answers change the question (for the new research target) or " +
            `if ${PREMISE_NOT_YET_A_CLAIM} (${PREMISE_VERDICT})`) +
        `, ${FRAMING_ANSWERED}; ${after === undefined ? "then screening and the plan_research menu follow." : "then " + after + "."}`;
    }
    if (plain && route === "confirm" && resume) {
      return "In guided research, the reply asks in one line for the person's yes to the research question" +
        (doubts.length === 0 ? ". " : `, mentioning what looks inverted, unclear or possibly false (${doubted}). `) +
        `${ASK_HOLDS_RESEARCH} Proceed only after their yes. Respect a refusal. ` +
        (doubts.length ? `If ${PREMISE_NOT_YET_A_CLAIM}, include it ${PREMISE_VERDICT} in a single repeat registration, ` +
          `${FRAMING_ANSWERED}. ` : "") + "Then follow the prerequisite below.";
    }
    if (plain && route === "confirm") {
      return "In guided research, the reply asks in one line for the person's yes to the research question" +
        (doubts.length === 0 ? ". " : `, mentioning what looks inverted, unclear or possibly false (${doubted}). `) +
        `${ASK_HOLDS_RESEARCH} A changed target goes through register_plain_answer, leaving later_inputs.framing out. ` +
        (doubts.length === 0 ? "" : `If ${PREMISE_NOT_YET_A_CLAIM}, register_plain_answer records it ${PREMISE_VERDICT}, ` +
          `${FRAMING_ANSWERED}. `) +
        (after === undefined ? "Then screening and the plan_research menu follow." : "Then " + after + ".");
    }
    if (route === "ask") {
      // An ask: any new registration waits for the answers, since sending it now without the framing cancels the ask.
      return `Ask the person ${askWhat} now, before any research call: ${asked} Your whole reply this turn is ` +
        `${replyWhat}, in the person's language, after the urgent action if the question is urgent, with at most one ` +
        "line before them on what your plain answer suggests, marked not yet checked" + (doubts.length === 0 ? ""
          : `, and on what looks inverted, unclear or possibly false in the question (${doubted})`) +
        "; then end your turn, with no research call. When they answer: " + (doubts.length === 0
          ? "if the answers change the question, register the plain answer again for the new research target"
          : "register the plain answer again if the answers change the question (for the new research target) or if " +
            `${PREMISE_NOT_YET_A_CLAIM} (${PREMISE_VERDICT})`) +
        `, ${FRAMING_ANSWERED}; then ${after ?? "screen and plan as follows"}.`;
    }
    if (route === "confirm") {
      return "The person chose guided research: your whole reply this turn is one line confirming the question you " +
        "will research and asking for their yes" +
        (doubts.length === 0 ? "" : `, saying in it what looks inverted, unclear or possibly false (${doubted})`) +
        "; then end your turn. After their yes, " + (doubts.length === 0 ? "" : `if ${PREMISE_NOT_YET_A_CLAIM}, ` +
          `register the plain answer again ${PREMISE_VERDICT}, ${FRAMING_ANSWERED}; then `) +
        (after ?? "screen and plan as follows") + ".";
    }
    // Going on: the doubts are said with the reading taken; a repeat registration keeps the same framing.
    return (doubts.length === 0 ? "" : "Say plainly near the start of your reply what looks inverted, unclear or possibly false " +
      `(${doubted}), and ${readingTaken(before)}. If ${PREMISE_NOT_YET_A_CLAIM}, register the plain answer ` +
      "again now, before any research call, with the same later_inputs.framing and a sentence giving your quick " +
      "verdict on it among the claims, so the final check compares it. ") +
      framingGoOn(questions, asked, before, deferQuestions);
  }));
  const carry = framingBeforeSearch(before, doubts.length > 0, resume);
  if (carry) parts.push(carry);
  parts.push(screenFirst(accounting, plain, before, resume));
  return parts.join(" ");
}

/**
 * register_plain_answer's next step as a runtime field (owner answer 189a keeps the published shape): Claude Code hands
 * its model a result's structured content and leaves out its text (docs/claude-connector.md, "What the model sees"), so
 * the stop goes there too. It follows framingGuidance's routes and carries the approved traditional-system screen
 * guidance in structured content too (owner answers 402a and 410b).
 */
export function framingNextStep(steering: ResearchSteering, framing: Framing | undefined, accounting = false,
  plain = false, before?: Prerequisite, resume?: { glossary: boolean }): string {
  // The deferred call has a conditional fallback. Keep the complete screen and waits together in both views.
  if (before && resume) return framingGuidance(steering, framing, accounting, plain, before, resume);
  // Owner answer 413a: an app that hands its model only the structured content gets the menu's rule here.
  const questions = framing?.redirecting_questions ?? [];
  const doubts = framing?.premise_doubts ?? [];
  const asked = questions.map((question, index) => `${index + 1}. ${question}`).join(" ");
  const supplied = before === "supplied";
  const claims = accounting ? ` ${CLAIMS_AT_THE_SCREEN.trimEnd()}` : "";
  const screens = TRADITIONAL_SYSTEM_AT_THE_SCREEN + " " + OPEN_HEALTH_OPTIONS_AT_THE_SCREEN + " " +
    OPEN_DISCOVERY_AT_THE_SCREEN + claims;
  const afterAsk = before === undefined ? undefined : "follow the prerequisite step below";
  const askWhat = supplied ? "only the supplied redirecting_questions that require the person's answer before reading (such as permission)"
    : "the supplied redirecting_questions";
  const confirmFallback = supplied && steering.style === "guided" ? ` (${guidedFallback})` : "";
  const detail = before === undefined || framing === undefined ? "" :
    (doubts.length === 0 ? "" : "Mention the premise doubts in the reply: " +
      doubts.map(doubt => JSON.stringify(doubt)).join("; ") + ". " +
      `If ${PREMISE_NOT_YET_A_CLAIM}, a revised registration when called for above includes a sentence giving your quick ` +
      "verdict on it among the claims, so the final check compares it. ") +
    (questions.length === 0 || steering.style === "autonomous" ? "" : `Framing's redirecting_questions: ${asked} `);
  const routed = framingRoute(steering, framing, before, (route, deferQuestions) => {
    if (plain && route === "ask") {
      // Ordinary results don't repeat the questions in next_step; source-first lists them as candidates for the scope.
      return `The person's ${steering.style} setting asks ${askWhat}${confirmFallback}. They await an answer. ` +
        `${ASK_HOLDS_RESEARCH} If the answer changes the target` +
        (doubts.length > 0 ? " or a potentially false doubt is missing from the claims" : "") +
        ", register_plain_answer takes the revised plain answer, leaving later_inputs.framing out. " +
        (afterAsk === undefined ? "Then screening and the plan_research menu follow." : "Then " + afterAsk + ".");
    }
    if (plain && route === "confirm") {
      return "One line asking for confirmation ends this guided turn. Research and finalize_research " +
        "wait for their reply. A changed target" + (doubts.length > 0 ? " or a potentially false doubt missing from the claims" : "") +
        " goes through register_plain_answer, leaving later_inputs.framing out" +
        (afterAsk === undefined ? ", before screening and plan_research." : ". Then " + afterAsk + ".");
    }
    if (route === "ask") {
      return "Ask the person " + (supplied ? askWhat : "your framing's redirecting_questions") + confirmFallback +
        " now and end your turn: no research call until they " +
        "answer. Then register the plain answer again if their answers change the question" +
        (doubts.length > 0 ? " or a doubt that could be false is not yet a claim" : "") + ", leaving later_inputs.framing out (its " +
        "result's request for a framing is for the next question); then " + (afterAsk ?? "screen and call action plan_research") + ".";
    }
    if (route === "confirm") {
      return "Confirm the question you will research in one line, ask for the person's yes and end your turn; after their yes, " +
        (doubts.length > 0 ? "register the plain answer again, leaving later_inputs.framing out (its result's " +
          "request for a framing is for the next question), if a doubt that could be false is not yet a claim; then " : "") +
        (afterAsk ?? "screen and call action plan_research") + ".";
    }
    const claim = doubts.length > 0 ? "If a doubt that could be false is not yet a claim of the plain answer, register the plain answer " +
      "again first, with the same later_inputs.framing. " : "";
    return claim + (before === undefined ? "Screen in a few calls (searches, abstracts, thread " +
      "titles, the Atlas), then call action plan_research with later_inputs.researchMenu; its result says whether to ask " +
      "the person first." : framing === undefined ? "" : framingGoOn(questions, asked, before, deferQuestions));
  });
  const carry = framingBeforeSearch(before, doubts.length > 0, resume);
  const prerequisite = before === undefined ? "" : sourceScreen(before, resume) +
    " Then screen and call action plan_research with later_inputs.researchMenu; its result says whether to ask the person first.";
  const urgent = before === undefined ? "" : plain ? URGENT_FIRST_PLAIN : URGENT_FIRST;
  return [urgent, routed, supplied && questions.length > 0 ? sourceQuestionLimit : "", detail.trimEnd(), carry, prerequisite, screens]
    .filter(Boolean).join(" ");
}

/**
 * Owner answer 298b (13 Nov 2026): on a dev account AskRigor plans the research itself, with its own model call made
 * when the plain answer is registered (research-planner.ts), and the registration's result hands the plan back as a
 * menu ready for plan_research. The owner, the same day: "perhaps the research plan should be tried directly as an
 * api call rather than hope the AI can figure it out". These are the words that go with it. What the question is
 * about, the question to ask and the tasks are that call's judgment; nothing here reads them.
 *
 * The call plans best from the person's own words: a research target is the AI's wording, and in round 6 one already
 * carried a reading the person did not mean. So inspect asks a dev account for them, in later_inputs.asked.
 *
 * Round 8 (13 Nov 2026, ChatGPT on its highest effort): one chat of five added to them a reply the person had given
 * in an earlier conversation, which ChatGPT remembered, labelled "Earlier clarification from this user", and the
 * plan was made from it. The call is worth having because it knows nothing of earlier conversations, so the
 * request now says: this conversation only, nothing from memory, no note of the AI's.
 *
 * Owner answer 304a (14 Nov 2026): the call also says whether the person's newest message tells the AI to go on, and
 * it can only when it is given that message by itself. So the request names every later message of the person's
 * about the question, a request to go on among them, and asks for the list when there is more than one: where one
 * message ends is the list's to say (latestMessage).
 */
export const ASKED_LIMIT = 6_000;
export const ASKED_REQUEST = "On this account AskRigor plans the research itself, with its own model call, when the " +
  "plain answer is registered, except when the source or an ambiguous term needs checking first. " +
  "With the plain answer, also give later_inputs.asked: the person's own words about " +
  "this question, word for word and in order (their question, and after it every later message of theirs about it: " +
  "an answer to a question of yours, a correction, a request to go on), as one text or a list with one message " +
  `each, at most ${ASKED_LIMIT.toLocaleString("en-US")} characters in all; with more than one message, give the ` +
  "list. Give only what they wrote in this conversation: nothing from memory or from earlier " +
  "conversations, and no note or explanation of yours. On a source or term check, leave out pasted material and " +
  "follow the registration's sharing instructions before planning. AskRigor may send these words to Claude. " +
  "Your research record and full diagnostic log can retain them if enabled. For a supplied source or an ambiguous " +
  "term, replace the usual planning announcement below with a line saying you need to read or clarify it first. " +
  "Give any planning time estimate only after that check. " +
  "If they ask to omit optional context for this question, set later_inputs.minimal_context=true at registration and omit the glossary.";
/**
 * Owner answer 301a (13 Nov 2026): on a dev account whose drafts AskRigor's own review reads at the final check, the
 * registration result that carries the planner's texts also asks for the person's words there.
 */
export const ANSWER_REVIEW_ASKED = "At the final check, give later_inputs.asked again, with any later message of " +
  "theirs about this question added: AskRigor's review of your draft reads them. Your research record and full diagnostic log can retain them if enabled.";

/**
 * Owner answer 395b (21 November 2026): the longest one dev account's planning call is paused, for a test round that
 * compares research with and without it (research-planner.ts, pause). A session turns a pause on only for such a round.
 */
export const PLANNER_PAUSE_MAX_MINUTES = 120;

/** Why a dev account's registration came back without AskRigor's own plan, when the planning call is on. */
export const PLANNER_NOT_USED_REASONS = ["daily_budget", "account_limit", "error", "timeout", "refusal",
  "unreadable"] as const;
export type PlannerNotUsedReason = (typeof PLANNER_NOT_USED_REASONS)[number];

/** The plan AskRigor's own call made, as register_plain_answer's result words it. */
export interface PlannedResearch {
  about: string;
  searches: number;
  /** Whether the call had the person's own words, or only the research target. */
  asked: boolean;
  /** The plan's lane (owner answer 302). An aside plan has no menu, so it is not a PlannedResearch (asideGuidance). */
  lane: "research" | "light";
  later_inputs: { researchMenu: ResearchMenuInput; source_first?: "inspected" | "clarified" };
  /** The development trial uses the same menu without treating reported searches as verified. */
  ownAi?: true;
}

/** How many web searches AskRigor's own planning call ran, in words. */
const searchedWords = (searches: number): string => searches === 0 ? "no web search" : searches === 1 ? "1 web search"
  : `${searches} web searches`;

/**
 * Owner answer 302 (14 Nov 2026): a light plan says so where the registration says what the question is about, so the
 * AI does not start more research before plan_research's go-ahead, which carries LIGHT_LOOKUP.
 */
export const LIGHT_LANE_PLANNED = "AskRigor's plan puts this in the light lane: after plan_research's go-ahead do only " +
  "what its menu lists and one final check, as that result says.";

const DOUBT_BEFORE_PAID_PLAN = "If a doubt that could be false, not only unclear, is not yet a claim of the plain " +
  "answer, register the plain answer again first, with the same later_inputs.framing and later_inputs.asked and a " +
  "sentence giving your quick verdict on it among the claims, so the final check compares it (the plan is kept).";

const doubtBeforePlan = (ownAi: boolean): string => ownAi
  ? "If a premise could be false and is missing from the plain answer's claims, register the plain answer again with " +
    "that claim before deep research. Follow the new registration's planning instructions."
  : DOUBT_BEFORE_PAID_PLAN;

/** After the one planning request both views use the same correction path. Never carry a stale menu to a new target. */
function sourcePlanStep(planned: PlannedResearch, inlineInputs: boolean): string {
  const inputs = inlineInputs ? "these later_inputs " + JSON.stringify(planned.later_inputs) : "planned_later_inputs";
  return [
    URGENT_FIRST,
    `AskRigor planned the research (${searchedWords(planned.searches)}) for ${JSON.stringify(planned.about)}. Do not screen again.`,
    "If your answer or target relies on another reading, say so in one line. If the target or answer needs correction " +
      "or a potentially false premise lacks a quick verdict among the claims, skip this menu. Repeat register_plain_answer " +
      "with the latest signed research_receipt in later_inputs.source_first_receipt and the same " +
      `later_inputs.source_first="${planned.later_inputs.source_first}". Correct plainAnswer.researchTarget, text, claims, ` +
      "later_inputs.asked (question and clarifications only) and later_inputs.framing together. Keep the original receipt " +
      "for comparison. Follow the new result to update the menu locally without a second model call. Check permission again.",
    ...(planned.lane === "light" ? [LIGHT_LANE_PLANNED] : []),
    `Only if no correction is needed, call manage_research_access with action plan_research and ${inputs} as given, ` +
      "adding only a go-ahead as the next sentence allows. " + PERSON_GO_AHEAD_RULE +
      " Never transfer earlier permission to a changed target or include source wording or glossary in person_reason. " +
      "When the result says to ask, your reply is the message it gives and the turn ends there.",
  ].join(" ");
}

/** register_plain_answer's first text when AskRigor made the plan: no screen, the reading found, and the call to send. */
export function plannedGuidance(framing: Framing | undefined, planned: PlannedResearch, inlineInputs = true): string {
  if (planned.later_inputs.source_first) return sourcePlanStep(planned, inlineInputs);
  return [
    URGENT_FIRST,
    planned.ownAi === true
      ? "AskRigor checked the structure of your plan. The web searches are your report, and you decide which " +
        "rules apply. Use this menu for the next call."
      : `AskRigor planned this research itself, with its own model call (${searchedWords(planned.searches)}), so do not ` +
        "screen and do not write a menu of your own.",
    (planned.ownAi === true ? "What the question is about: " : "What the question is about, as that call found it: ") +
      `${JSON.stringify(planned.about)}. If your plain answer or ` +
      "your research target rests on another reading, say so in one line at the start of your reply; and when the " +
      "research target itself names the wrong thing, register the plain answer again for the corrected research " +
      "target, with the same later_inputs.asked, before the next step" + (planned.ownAi === true
        ? " and follow the new registration's planning instructions." : " (the plan is kept)."),
    ...(planned.lane === "light" ? [LIGHT_LANE_PLANNED] : []),
    ...((framing?.premise_doubts ?? []).length > 0 ? [doubtBeforePlan(planned.ownAi === true)] : []),
    "Then call manage_research_access with action plan_research and " +
      (inlineInputs ? "these later_inputs, which carry the plan, changing nothing but what the next sentence adds: " +
        JSON.stringify(planned.later_inputs) : "planned_later_inputs as given, changing only what the next sentence adds.") + " " +
      `${PERSON_GO_AHEAD_RULE} Otherwise AskRigor gives each task a time range and says whether to ask the person ` +
      "first; when it says to ask, your reply is the message it gives, and the turn ends there.",
    ...(planned.asked ? [] : ["This plan was made from your research target alone. Next time give later_inputs.asked " +
      "with the plain answer: the person's own words about the question, word for word."]),
  ].join(" ");
}

/** The same for an app that hands its model only the structured content: the call is in planned_later_inputs. */
export function plannedNextStep(framing: Framing | undefined, planned: PlannedResearch): string {
  if (planned.later_inputs.source_first) return sourcePlanStep(planned, false);
  return ((framing?.premise_doubts ?? []).length > 0 ? `${doubtBeforePlan(planned.ownAi === true)} ` : "") +
    (planned.ownAi === true ? "AskRigor checked the structure of your plan. " :
      "AskRigor planned this research itself: do not screen. ") +
    "Call action plan_research now with planned_later_inputs, " +
    `as given, adding only a go-ahead as the next sentence says; its result says whether to ask the person first. ` +
    `${PERSON_GO_AHEAD_RULE} ` +
    "research_plan.about says what the question " +
    "is about: if your plain answer or your research target rests on another reading, say so in one line at the " +
    "start of your reply, and when the research target itself names the wrong thing, register the plain answer " +
    "again for the corrected one first, with the same later_inputs.asked." +
    (planned.lane === "light" ? ` ${LIGHT_LANE_PLANNED}` : "") +
    (planned.asked ? "" : " Next time give later_inputs.asked with the plain answer: the person's own words about " +
      "the question, word for word.");
}

/**
 * Owner answer 302 (14 Nov 2026), option a: AskRigor steps aside for a plain look-up its research would add nothing to.
 * The owner (Inbox, 13 Nov): say "askrigor says this question doesn't require askrigor, here's the regular AI's
 * answer:". The AI answers as it would without AskRigor and starts with this sentence; AskRigor checks nothing in that
 * answer, a cost the owner accepted.
 */
export const ASIDE_OPENING = "AskRigor says this question doesn't need AskRigor's research. Here is the regular AI's " +
  "answer:";

/**
 * register_plain_answer's first text for an aside plan: no research call, the fixed opening, and the way back.
 * held: AskRigor already holds something for the question (askrigor_holds: a finding of the Atlas on its subject, or
 * one of the owner's pointers). The step aside then says where that goes, in the place of the sentence that says
 * nothing in the answer is AskRigor's: on 14 Nov 2026 the owner's ChatGPT, told "Nothing in this answer is checked
 * by AskRigor" and, after it, to read askrigor_holds, answered "How do I peel sweet potatoes?" without the two
 * findings handed over.
 */
export function asideGuidance(aside: { about: string; searches: number }, held = false, resume?: string): string {
  return `AskRigor's own planning call (${searchedWords(aside.searches)}) found this to be a plain look-up that ` +
    "AskRigor's research would add nothing to. What the question is about, as that call found it: " +
    `${JSON.stringify(aside.about)}. So AskRigor steps aside: make no AskRigor research call for it, and do not call ` +
    "plan_research or finalize_research. Answer the person now as you would without AskRigor, checking it the way " +
    "you normally would (your own search or browsing, if you have it) and naming your source. Start the answer with " +
    `this sentence, in the person's language: "${ASIDE_OPENING}" ` +
    (held
      ? "After your answer, give the person what AskRigor already holds for this question (askrigor_holds in this " +
        "result, as its how_to_use says). That part alone comes from AskRigor: do not say or imply that AskRigor " +
        "checked the rest. "
      : "Nothing in this answer is checked by AskRigor, so do not say or imply that it was. ") +
    "If the person then asks for it to be researched or checked, or asks whether it is " +
    "true, safe or better than something else, " + (resume ?? "register the plain answer again with later_inputs.asked holding " +
    "their question and that request: AskRigor then plans the research.");
}

/** The same for an app that hands its model only the structured content; held as for asideGuidance. */
export function asideNextStep(held = false, resume?: string): string {
  return "AskRigor steps aside for this plain look-up: make no research call, and do not call plan_research or " +
    "finalize_research. Answer as you would without AskRigor, naming your source, and start with this sentence, in " +
    `the person's language: "${ASIDE_OPENING}" ` +
    (held
      ? "Then, after your answer, give the person what askrigor_holds in this result holds for the question, as its " +
        "how_to_use says. That part alone comes from AskRigor: do not say AskRigor checked the rest. "
      : "Do not say AskRigor checked it. ") +
    "If the person then asks for research, " +
    (resume ?? "register the plain answer again with their question and that request in later_inputs.asked.");
}

/**
 * One sentence for a dev account's registration that came back without AskRigor's plan. A day's limit is the person's
 * to know (the owner, 13 Nov 2026: "let them know once they are not using the api calls on their questions anymore
 * until limit resets"); a call that failed is not, and the AI plans as it does on every account.
 */
export function plannerNotUsedSentence(reason: PlannerNotUsedReason, accountDailyCalls: number | undefined): string {
  if (reason === "account_limit") {
    return "AskRigor's own planning call was not used for this question: this account has had today's " +
      `${accountDailyCalls === undefined ? "" : `${accountDailyCalls} `}calls, and they start again at 00:00 UTC. ` +
      "Tell the person so in one line; you screen and plan yourself, as this result says.";
  }
  if (reason === "daily_budget") {
    return "AskRigor's own planning call was not used for this question: its budget for today is spent, and it " +
      "starts again at 00:00 UTC. Tell the person so in one line; you screen and plan yourself, as this result says.";
  }
  return "AskRigor's own planning call did not answer this time, so you screen and plan yourself, as this result says.";
}

/**
 * Owner answer 284 (10 November 2026), in the owner's words: balanced "should ask if the research could take longer
 * than 10 mins OR if there is reason to believe from the initial analysis that steering could direct the research more
 * usefully, which i'd say it usually can unless the prompt is quite precise". So balanced asks when the recommended
 * tasks' high estimate is past 10 minutes, and whenever the menu doesn't declare steering_could_help false: whether the
 * person's choices could steer the research is the model's judgment from the screen, in any language, as HRP's
 * StructuredUserSteeringAndApproval asks (approval_required against clear_scope_no_pause); this module only compares.
 * It was five minutes: with the measured times, all 14 of the timing runs' first menus came to more than five.
 *
 * Owner answer 399b (21 November 2026), the option as he chose it: "drop the 10-minute stop for a first question on the
 * balanced style, for every account (it's everyone's default): the research goes on, opening with how it read your
 * question and how long it may take; the guided style still asks." He had written in his Inbox that day: "i turned off
 * the menu because it was often asking for clarifdication where none was needed". The replay of that day: the length
 * alone asked before 14 of 15 first menus of his own questions. So a balanced research's first menu (nothing carried,
 * nothing done, not changed) no longer waits for its length; it goes on with WENT_ON_LONG. The 10 minutes still count
 * for a menu that is not the first, guided research still asks before every long task, and a named question (or a
 * judgment left out), a changed menu and a re-plan ask as before.
 */
export const ASK_ABOVE_MINUTES = 10;

/**
 * Owner answer 304a (14 November 2026). The owner's note of 14 Nov, 00:54 UTC, on AskRigor#457: "A follow-up
 * explicitly instructed the assistant to continue digging, with earlier comparator scope already fixed ... the
 * planner returned steering_choice none, with five substantive research tasks. Nevertheless, plan_research returned
 * next: ask", and the person, who had just said to go on, was asked how to spend the time. The owner chose: "when
 * your latest message tells the AI to go on, continue or dig deeper, and the plan has no question for you, the
 * research goes on with the recommended tasks without asking. The planning call judges whether your message says
 * that. A first question still follows the 10-minute rule. The cost: a follow-up can then run longer than 10 minutes
 * before you hear back." So for balanced research, a menu that carries AskRigor's own mark for it (goOnMark), names
 * no question and is not a re-plan is not asked about for its length alone. Guided research still asks, as it asks
 * before every long task; a named question, a changed menu and a re-plan ask as before. The go-ahead says why it did
 * not ask, since the AI has been told that plans this long ask first.
 */
export const WENT_ON_AS_ASKED = "AskRigor did not ask first, though these tasks could take more than about " +
  `${ASK_ABOVE_MINUTES} minutes: its own plan read the person's latest message as telling you to go on.`;

export interface PlannedTask {
  n: number;
  task: string;
  kind: PlanTaskKind;
  could_change: (typeof COULD_CHANGE)[number];
  loop?: (typeof RESEARCH_LOOPS)[number];
  person_asked?: true;
  /** AskRigor#527: the open discovery search of an open request (HRP OpenDiscoveryBeforeShortlist). */
  discovery?: true;
  minutes: [number, number] | null;
}

export interface ResearchPlanResult {
  tasks: PlannedTask[];
  /** AskRigor#527: the open discovery search's searches, as AskRigor's own plan wrote them, beside its open task. */
  discovery_searches?: DiscoverySearch[];
  research_started?: true;
  first_menu?: true;
  person_steered?: true;
  person_steered_problem?: string;
  person_steered_invalid?: true;
  recommended: { task: number; minutes: number }[];
  recommended_minutes: [number, number];
  next: "ask" | "go_on";
  /**
   * The judgment the menu gave, when it gave one: its steering_choice read as one (a named question true, the word
   * none false), otherwise its own steering_could_help.
   */
  steering_could_help?: boolean;
  /** The question the menu named in steering_choice, when the menu asks: the reply puts it to the person. */
  steering_choice?: string;
  /**
   * The menu's steering_choice was the word none and the menu goes on: before the answer itself, the AI says in one
   * line how it read the question (owner answer 297c, READING_FIRST).
   */
  say_reading_first?: true;
  /**
   * The menu is AskRigor's own light plan (owner answer 302, isLightLane): when it goes on, its go-ahead is
   * LIGHT_LOOKUP, one task and one final check. Whether it asks first is decided as for any menu.
   */
  lane?: "light";
  style: ResearchStyle;
  check_back_minutes: number;
  adjustment_detail: AdjustmentDetail;
  minutes_since_plain_answer?: number;
  target_matches_plain_answer?: boolean;
  /** The digest of this menu's tasks (menuDigest), for the next call. */
  menu_digest?: string;
  /** The tasks differ from the menu the call's menu_digest names: the person hasn't seen this menu. */
  menu_changed?: true;
  /**
   * The call carried an allocation that would have counted as the person's answer, and it was not used: it came
   * without person_answered true (PERSON_ANSWER_DECLARED).
   */
  allocation_not_used?: true;
  /**
   * Owner answer 304a: the recommended tasks could take more than about 10 minutes and the menu went on all the same,
   * since AskRigor's own plan read the person's newest message as telling the AI to go on (WENT_ON_AS_ASKED). No longer
   * given: since owner answer 399b a balanced first menu goes on whatever its length, and the mark, which
   * comes only with a first menu, changes no decision.
   */
  went_on_as_asked?: true;
  /**
   * AskRigor#467: the menu went on on the person's own go-ahead, given before it was shown (personGoAheadOf): all, every
   * open task, or recommended, AskRigor's recommendation.
   */
  went_ahead?: PersonGoAhead;
  /** With went_ahead, the question the menu named, which was not put to the person (ASSUMED_ANSWER_FIRST). */
  assumed_answer_to?: string;
  /**
   * AskRigor#467: this ask is the research's first menu, so a go-ahead the person gave before it may still answer it
   * (GO_AHEAD_BEFORE_ASK). Never after an allocation not used, on a re-plan, on a menu changed after it was shown, or
   * for a research target that is not the registered one (the review of #473, finding 1).
   */
  go_ahead_may_answer?: true;
  /**
   * Owner answer 413a, on an account whose claims are accounted for: each claim of the plain answer, by number, with
   * the tasks that declare it, or why it is left out, or neither (claim-accounting.ts).
   */
  claims?: ClaimAccount[];
}

// AskRigor's own estimates are rounded for the menu; the person's minutes never are (below).
const roundEstimate = (minutes: number): number => minutes < 1 ? Math.round(minutes * 2) / 2 : Math.round(minutes);
/** A sum of the person's minutes, free of floating-point dust (0.1 + 0.2 is 0.3), never rounded to whole minutes. */
const minutesSum = (minutes: readonly number[]): number =>
  Math.round(minutes.reduce((sum, value) => sum + value, 0) * 1_000) / 1_000;

/** A task's time range: its own estimate when given, otherwise its kind's per-source range times its sources. */
export function taskMinutes(task: PlanTask): [number, number] | null {
  if (task.minutes !== undefined) {
    const [low, high] = task.minutes;
    return [roundEstimate(Math.min(low, high)), roundEstimate(Math.max(low, high))];
  }
  if (task.kind === "other") return null;
  const [low, high] = PLAN_TASK_MINUTES[task.kind as Exclude<PlanTaskKind, "other">];
  const sources = task.sources ?? 1;
  return [roundEstimate(Math.max(low * sources, 0.5)), roundEstimate(Math.max(high * sources, 1))];
}

const CHANGE_ORDER: Readonly<Record<(typeof COULD_CHANGE)[number], number>> = { conclusion: 0, confidence: 1, detail: 2 };

/**
 * Whether the menu carries the person's answer: an allocation naming at least one task on the menu that is not done.
 * One naming only tasks past the list or already done is not an answer (11 Nov 2026: it went on with nothing
 * recommended), so the menu then recommends and decides as if none had come.
 */
export function allocationAnswered(plan: Pick<ResearchMenuInput, "tasks" | "allocation" | "done">): boolean {
  const done = new Set(plan.done ?? []);
  return (plan.allocation ?? []).some(({ task }) => task <= plan.tasks.length && !done.has(task));
}

/**
 * Round 3 of the owner's ChatGPT runs (12 Nov 2026, live build 1d877300). An ask hands over the "you decide" call ready
 * to copy, holding the recommended allocation, and any allocation naming an open task counted as the person's answer.
 * In the orange-peel run the AI received the ask at 22:13:16 UTC and 54 seconds later, in the same turn, sent exactly
 * you_decide_later_inputs; AskRigor answered go_on, and it researched for 17 minutes without the person. Asked why: "I
 * was following the general instruction to continue substantive work rather than ask unnecessary clarification, and I
 * treated AskRigor's returned you_decide_later_inputs allocation as a usable default. That was an instruction-following
 * error." The same prompt ignored the ask in round 2 as well (2 of 3 runs). So the handed-over allocation worked as a
 * default the AI could take for the person. So an allocation is the person's answer only when the AI declares it,
 * with person_answered true in the menu; one sent with false or without it is not used: the menu recommends and
 * decides as if none had come, and its result says so first, as a stop and not as a call to correct
 * (allocationNotUsedStop). The handed-over call carries the placeholder <true|false> in person_answered's place, so a
 * copy sent as it is asks again. Whether the person answered is the model's knowledge, in any language; AskRigor
 * checks only that it was declared true, and receives no word of the person's.
 *
 * It was required on dev accounts first (#440, live 12 Nov, 23:58 UTC), and is on every account since 13 Nov 2026.
 * Round 4 on the owner's account (13 Nov, 00:03 to 00:39 UTC): no first turn went on with an allocation the person
 * had not given, and a real "you decide" went on at the first plan_research call. Every other account still got the
 * handed-over call as a usable default, which is how the AI took the person's answer for itself on 12 Nov. An
 * allocation the person did not give was never their answer, so this is a fix, under the owner's standing rule for
 * fixes; the owner was told on 13 Nov and did not object.
 */
export const PERSON_ANSWER_DECLARED = "an allocation is the person's answer only with person_answered true";

/**
 * What a result says before anything else, in its text and in next_step, when the call's allocation was not used
 * (PERSON_ANSWER_DECLARED): for an ask, that the menu still waits for the person and that, with no reply from them
 * since it was shown, this is still the turn of the ask; for a menu that goes on whatever the person says (autonomous
 * research, or a short menu the AI judged not steerable), that the recommended tasks are AskRigor's own. Undefined
 * for every other result.
 */
export function allocationNotUsedStop(result: ResearchPlanResult): string | undefined {
  if (result.allocation_not_used !== true) return undefined;
  const notUsed = `The allocation this call carried was not used: ${PERSON_ANSWER_DECLARED}, which the call did not ` +
    "give, ";
  return result.next === "ask"
    ? `${notUsed}so this menu still waits for them. If the person has not replied since the menu was shown, this is ` +
      "still the turn of the ask."
    : `${notUsed}so the tasks recommended here are AskRigor's own, not the person's choice.`;
}

/** The word that says a menu names no question in steering_choice. */
const NO_CHOICE = "none";
/**
 * Whether a steering_choice the menu gave is the word none (owner answer 296b, STEERING_CHOICE): an exact check of
 * the declared value, in any letter case and without the spaces around it, and nothing else. It is a value of the
 * field, as true and false are of another, never a reading of meaning: every other text is a named question.
 */
const isNoChoice = (choice: string): boolean => choice.trim().toLowerCase() === NO_CHOICE;

/**
 * Whether a steering_choice is neither of the two things the field takes: exactly the word none, or the question as
 * a sentence. The check of the control on the build after owner answer 298b (4fbd6c6b; 13 Nov 2026, 14:04 UTC): the
 * AI wrote "none_needed", with the reason "User supplied paper, trial and outcome; no material ambiguity or decision
 * requires clarification"; AskRigor read it as a named question, and the look-up got the menu in place of its answer.
 * This is a structural check of the declared value, never a reading of meaning: a value that begins with the word
 * none and goes on without a question mark (none_needed, "none.", "none: the question is precise"), or a single run
 * of ASCII letters, digits, "_", "-", "/" and "." (n/a, null, no), which a sentence in no language is. Such a value is
 * handed back for the exact word or the question (steeringChoiceUnclearDecides); every other text is a named
 * question, as before.
 */
// A question of one bare word ("Pourquoi") or one that begins with the word none and has no question mark is handed
// back too (the review of 13 Nov 2026): the refusal says how to write it so that it reads as a question, at the cost
// of one more call; read as a question without it, "none_needed" would ask again.
export function steeringChoiceUnclear(choice: string | undefined): boolean {
  if (choice === undefined) return false;
  const value = choice.trim();
  if (isNoChoice(value)) return false;
  return (/^none(?!\p{L})/iu.test(value) && !/[?？]/u.test(value)) || /^[A-Za-z0-9_\-/.]+$/u.test(value);
}

/**
 * Whether a menu's decision rests on a steering_choice that is neither the word none nor a question: read as none
 * the menu would go on, read as a question it would ask. Only then is it handed back; a menu the person has already
 * answered, or one that asks or goes on either way, is planned as it came.
 */
export function steeringChoiceUnclearDecides(plan: ResearchMenuInput, steering: ResearchSteering,
  menu?: { digest: string; changed: boolean }, claims?: readonly ClaimAccount[],
  additions?: ReadonlySet<number>): boolean {
  if (!steeringChoiceUnclear(plan.steering_choice)) return false;
  const next = (steering_choice: string) =>
    planResearch({ ...plan, steering_choice }, steering, undefined, menu, claims, additions).next;
  return next(NO_CHOICE) !== next(plan.steering_choice!);
}

/** The refusal's text for a menu whose steering_choice is neither the word none nor a question. */
export function steeringChoiceUnclearText(choice: string, example: CorrectedMenu): string {
  return [
    `AskRigor planned nothing yet. later_inputs.researchMenu.steering_choice was ${JSON.stringify(choice.trim())}, ` +
      "which is neither the word none nor a question, and whether to ask the person first rests on it.",
    "Call manage_research_access with action plan_research again with these later_inputs, which are yours, after " +
      `replacing ${MENU_PLACEHOLDERS.steering_choice} with exactly the word none, when you would ask this person ` +
      "nothing before researching, or with the one question you would ask them, written out as a sentence with its " +
      "question mark: " +
      JSON.stringify(example),
  ].join("\n");
}

/**
 * The menu: each task with its time range; a recommendation, when the person gave none (tasks that could change the
 * conclusion first, then how sure it is, each given its range's middle, while the total stays within the check-back
 * allowance, or the first such task alone when even it is longer; and, whatever their time, every task the person's
 * own words asked for, person_asked; listed in the menu's order, the order to do them in); and whether to ask the
 * person before working.
 * An allocation is the person's answer only with person_answered true (PERSON_ANSWER_DECLARED), and a steering_choice
 * the menu gives decides in place of its steering_could_help (STEERING_CHOICE).
 * Owner answer 497b: in the own-AI planner trial's third arm, the paid planner's additions to the person's AI's plan only
 * add to it. The AI's own tasks get the recommendation they would get without them, and each addition is recommended on
 * top of it as the menu's own judgments take any task, whatever its time.
 */
export function planResearch(
  plan: ResearchMenuInput,
  steering: ResearchSteering,
  plainAnswer?: { matches: boolean; minutesSince: number },
  // goOnAsked: the menu carries AskRigor's own mark that the person said to go on (owner answer 304a), which the
  // caller checked against this menu's tasks and receipt (goOnMark).
  menu?: { digest: string; changed: boolean; goOnAsked?: boolean },
  // Owner answer 413a: where each claim of the plain answer stands on this menu, on an account that has it.
  claims?: readonly ClaimAccount[],
  // Owner answer 497b: the numbers of this menu's tasks that are the paid planner's additions to the person's AI's plan,
  // recognised by their own lines on a menu whose plain-answer receipt was signed in the trial's third arm
  // (recognisedAdditions).
  additions?: ReadonlySet<number>,
): ResearchPlanResult {
  const done = new Set(plan.done ?? []);
  const steered = personSteered(plan);
  // A task that covers a claim a person would act on is never only detail, so the recommendation may take it. The
  // menu's digest and its "you decide" call keep the task as it was given.
  const covering = new Set((claims ?? []).flatMap(({ tasks: numbers }) => numbers));
  // A menu that changed after the person saw it is theirs to see first: an allocation given for the one they saw is
  // not an answer to this one.
  const changed = menu?.changed === true;
  const tasks: PlannedTask[] = plan.tasks.map((task, index) => ({
    n: index + 1,
    task: task.task,
    kind: task.kind,
    could_change: covering.has(index + 1) && task.could_change === "detail" ? "confidence" as const : task.could_change,
    ...(task.loop === undefined ? {} : { loop: task.loop }),
    ...(task.person_asked === true ? { person_asked: true as const } : {}),
    ...(task.discovery === true ? { discovery: true as const } : {}),
    minutes: taskMinutes(task),
  }));
  const open = tasks.filter(({ n }) => !done.has(n));
  // An allocation that counts is the person's answer, whether or not the menu changed: they may have added the task
  // themselves when they redirected the research (Greptile's review of 12 Nov 2026: with a changed menu, the person's new
  // allocation was dropped, and autonomous research went on with the default tasks instead). A changed menu with no such
  // answer is the AI's own re-plan, which the person is shown first (below).
  // An allocation counts only when the AI declares it the person's, with person_answered true (round 3 of 12 Nov
  // 2026 on dev accounts, every account since 13 Nov 2026; PERSON_ANSWER_DECLARED): any other is not used, and
  // everything below follows as if none had come.
  const carried = allocationAnswered(plan);
  const answered = carried && plan.person_answered === true;
  // AskRigor#467: the person's own go-ahead, given before the research's first menu (personGoAheadOf). It answers
  // that first menu alone (the review of #473, finding 1): an allocation the call carried decides instead (the
  // person's, or, without person_answered true, none, and the menu waits as for any allocation not used), and a
  // re-plan or a menu changed after it was shown comes back to the person (owner answer 279a).
  const firstMenu = !carried && !tasks.some(({ n }) => done.has(n)) && !changed;
  const goAhead = firstMenu ? personGoAheadOf(plan) : undefined;
  // Owner answer 302: a light look-up changes what the go-ahead says, never whether the menu asks first. Its tasks are
  // the whole look-up, so they are recommended whatever they were said to change: a task marked as detail would
  // otherwise leave the menu with nothing to do.
  const light = isLightLane(plan);
  const middle = (task: PlannedTask): number =>
    task.minutes === null ? 2 : roundEstimate((task.minutes[0] + task.minutes[1]) / 2);
  // The recommendation the menu's own judgments give: tasks that could change the conclusion first, then how sure it
  // is, each at its range's middle, while the total stays within the check-back allowance, or the first such task alone
  // when even it is longer; with the person's go-ahead for everything, every open task, whatever it could change and
  // however long. The person's marks (person_asked) take no part in it.
  // Owner answer 497b: nor do the paid planner's additions, so none of them can take the place of one of the AI's tasks.
  const addition = (n: number): boolean => additions?.has(n) === true;
  const taken = ({ could_change }: PlannedTask, asLight: boolean): boolean =>
    asLight || goAhead === "all" || could_change !== "detail";
  const selected = (asLight: boolean): { task: number; minutes: number }[] => {
    const chosen: { task: number; minutes: number }[] = [];
    let total = 0;
    const candidates = open.filter((task) => !addition(task.n) && taken(task, asLight))
      .sort((left, right) => CHANGE_ORDER[left.could_change] - CHANGE_ORDER[right.could_change] || left.n - right.n);
    for (const task of candidates) {
      const minutes = middle(task);
      if (goAhead !== "all" && chosen.length > 0 && total + minutes > steering.checkBackMinutes) continue;
      chosen.push({ task: task.n, minutes });
      total += minutes;
    }
    return chosen;
  };
  let recommended: { task: number; minutes: number }[];
  if (answered) {
    // The person's own minutes, as they gave them (the review of 12 Nov 2026: 1.5 minutes became 2).
    recommended = plan.allocation!.filter(({ task, minutes }) => task <= tasks.length && !done.has(task) && minutes > 0)
      .map(({ task, minutes }) => ({ task, minutes }));
  } else {
    // 21 Nov 2026 (the owner's inositol deep dive): every open task the person's own words asked for (person_asked,
    // the model's declaration) is recommended too, whatever its length or what it could change. A mark only adds: what
    // the menu's own judgments recommend stays recommended, so a task the person asked for never takes the place of
    // another, a task for a serious risk among them (Codex's review of 21 Nov 2026).
    const base = selected(light);
    // Owner answer 497b: each of the paid planner's additions the menu's own judgments would take
    // (one that could change the conclusion or how sure it is, or any with the person's go-ahead for everything) is
    // recommended on top of the AI's own recommended tasks, whatever its time; it takes no time from them.
    const onTop = open.filter((task) => addition(task.n) && taken(task, light))
      .map((task) => ({ task: task.n, minutes: middle(task) }));
    // In a light look-up only what its go-ahead (LIGHT_LOOKUP) lets it do, opening one source and quoting its line:
    // a mark never adds people's reports, a search or an audit to it (a request for those makes the plan research, as
    // the rubric's lanes say).
    // AskRigor#527 (owner answer 424a): so is the open discovery search, the model's mark, outside a light look-up.
    const added = open.filter(({ n, kind, person_asked, discovery }) =>
        (person_asked === true || (discovery === true && !light)) &&
        ![...base, ...onTop].some(({ task }) => task === n) && (!light || LIGHT_ADDABLE_KINDS.has(kind)))
      .map((task) => ({ task: task.n, minutes: middle(task) }));
    // Which tasks are chosen goes by what each could change (above); the order they are done in is the menu's own,
    // the order to do them in (the planner's rubric and RESEARCH_MENU_SHAPE): the go-ahead says to do the recommended
    // tasks in order, and a task that uses an earlier one's result, or that the person's request needs first, comes
    // after it (Codex's rechecks of 21 Nov 2026; until then the list followed what each task could change, which could
    // put an audit before the reading it needs).
    recommended = [...base, ...onTop, ...added].sort((left, right) => left.task - right.task);
  }
  // A light menu with nothing to do is not a light look-up: the person gave its task no time, so the menu says what
  // any menu with nothing recommended says, and never to open and quote the source.
  const lightWork = light && recommended.length > 0;
  const chosen = recommended.map(({ task }) => tasks[task - 1]!);
  const recommendedMinutes: [number, number] = answered
    ? [minutesSum(recommended.map(({ minutes }) => minutes)), minutesSum(recommended.map(({ minutes }) => minutes))]
    : [
        roundEstimate(chosen.reduce((sum, task) => sum + (task.minutes?.[0] ?? 1), 0)),
        roundEstimate(chosen.reduce((sum, task) => sum + (task.minutes?.[1] ?? 3), 0)),
      ];
  // A re-plan (tasks done, and no allocation that counts as the person's answer) with something to do asks, unless the
  // person chose autonomous research: the new-fork sentence sends a new task back to the person, and owner answer 279a
  // has a new fork come back to them (the review of 12 Nov 2026: a precise menu re-planned after the person skipped a
  // task went on, did the task they skipped and never asked about the new one).
  const replanned = tasks.some(({ n }) => done.has(n)) && !answered;
  // Owner answer 296b (13 Nov 2026): a steering_choice the menu gave decides in place of its steering_could_help, a
  // named question as true and the word none as false; without one, steering_could_help is read as before (left out,
  // it counts as true).
  const question = plan.steering_choice === undefined || isNoChoice(plan.steering_choice) ? undefined
    : plan.steering_choice.trim();
  const steerable = plan.steering_choice === undefined ? plan.steering_could_help : question !== undefined;
  // AskRigor#467: with a go-ahead, the question the answer says it assumed an answer to: never a value that is
  // neither the word none nor a question (the review of #473, finding 3); with none named, the reading comes first.
  const namedQuestion = question !== undefined && !steeringChoiceUnclear(question) ? question : undefined;
  const long = recommendedMinutes[1] > ASK_ABOVE_MINUTES;
  // Owner answer 304a: the person's newest message said to go on, as AskRigor's own planning call read it, so the
  // menu's length alone is no reason to ask them again. Everything else that asks still does: guided research, a
  // named question (or a judgment left out), a menu changed after they saw it, a re-plan, and a research target that
  // is not the registered one, which gets no go-ahead at all.
  // Owner answer 399b: on the balanced style a research's first menu does not wait for its length alone. The 304a mark,
  // which came only with a first menu, so no longer changes the decision: a later menu (one carrying an allocation not
  // yet the person's, say) waits for its length whatever mark it carries (Codex's review of 21 Nov).
  const firstBalanced = steering.style === "balanced" && firstMenu;
  const lengthAsks = long && !firstBalanced;
  const steerContext = changed || tasks.some(({ n }) => done.has(n));
  const steerApplies = steered && steerContext && (question === undefined || steering.style === "autonomous");
  const steerAttempted = plan.person_steered !== undefined && plan.person_steered !== null &&
    plan.person_steered !== false;
  const steerProblem = !steerAttempted ? undefined
    : plan.person_steered !== true
      ? "later_inputs.researchMenu.person_steered: not used; it must be boolean true."
    : !steered
      ? "later_inputs.researchMenu.person_steered: not used; it goes with the person's words, word for word, in person_reason."
    : !steerContext && steering.style !== "autonomous"
      ? "later_inputs.researchMenu.person_steered: not used; it applies only to a changed menu or a re-plan with tasks done."
    : question !== undefined && steering.style !== "autonomous"
      ? "later_inputs.researchMenu.person_steered: not used; it does not replace the answer to a named question."
      : undefined;
  const next = steering.style === "autonomous" ? "go_on"
    : answered ? "go_on"
    : steerApplies ? (steering.style === "guided" ? "ask" : "go_on")
    // AskRigor#467: the person said to go ahead without waiting for a menu, so nothing here asks them.
    : goAhead !== undefined ? "go_on"
    : changed ? "ask"
    : steering.style === "guided" || lengthAsks || steerable !== false || (replanned && recommended.length > 0)
      ? "ask"
      : "go_on";
  // AskRigor#527: the plan's discovery searches go with an open discovery task, for its go-ahead to name.
  const openDiscovery = !light && open.some(({ discovery }) => discovery === true);
  return {
    tasks,
    ...(openDiscovery && plan.discovery_searches !== undefined ? { discovery_searches: plan.discovery_searches } : {}),
    ...(tasks.some(({ n }) => done.has(n)) ? { research_started: true as const } : {}),
    ...(steerApplies ? { person_steered: true as const } : {}),
    ...(steerProblem === undefined ? {} : { person_steered_problem: steerProblem }),
    ...(steerAttempted && !steered ? { person_steered_invalid: true as const } : {}),
    ...(firstMenu ? { first_menu: true as const } : {}),
    recommended,
    recommended_minutes: recommendedMinutes,
    next,
    ...(steerable === undefined ? {} : { steering_could_help: steerable }),
    // The named question goes back with an ask, whatever its reason, for the reply to put to the person.
    ...(next === "ask" && question !== undefined ? { steering_choice: question } : {}),
    // Owner answer 297c: a menu that names no question and goes on has the answer say its reading first. A menu held
    // back for its research target gets no go-ahead, so nothing of what follows one (TARGET_NOT_REGISTERED). A light
    // look-up's answer starts with its own line instead (LIGHT_LOOKUP).
    // AskRigor#467: so does a menu the person's go-ahead sends on with no question named (the review of #473,
    // finding 6), when it gave no judgment or one that is neither none nor a question.
    ...(next === "go_on" && !lightWork && plainAnswer?.matches !== false &&
        ((plan.steering_choice !== undefined && question === undefined) ||
          (goAhead !== undefined && namedQuestion === undefined))
      ? { say_reading_first: true as const } : {}),
    ...(lightWork ? { lane: "light" as const } : {}),
    style: steering.style,
    check_back_minutes: steering.checkBackMinutes,
    adjustment_detail: steering.adjustmentDetail,
    ...(plainAnswer === undefined ? {} : {
      minutes_since_plain_answer: plainAnswer.minutesSince,
      target_matches_plain_answer: plainAnswer.matches,
    }),
    ...(menu === undefined ? {} : { menu_digest: menu.digest }),
    ...(changed ? { menu_changed: true as const } : {}),
    ...(carried && !answered ? { allocation_not_used: true as const } : {}),
    // AskRigor#467: and a question the menu named, which the answer then says what it assumed for. A light look-up
    // says nothing more than its own line, and a menu held back for its research target gets no go-ahead.
    ...(goAhead === undefined || plainAnswer?.matches === false ? {} : {
      went_ahead: goAhead,
      ...(namedQuestion !== undefined && !lightWork ? { assumed_answer_to: namedQuestion } : {}),
    }),
    // AskRigor#467: the research's first menu asks, so the person's go-ahead given before it may still answer it.
    ...(next === "ask" && firstMenu && plainAnswer?.matches !== false ? { go_ahead_may_answer: true as const } : {}),
    ...(claims === undefined ? {} : { claims: claims.map((account) => ({ ...account, tasks: [...account.tasks] })) }),
  };
}

/**
 * Whether a menu leaves out the question its decision rests on (owner answers 294c and 296b): it gives no
 * steering_choice, and the same menu planned as steerable would ask and planned as not steerable would go on. It is
 * read from the rule itself, by planning the menu both ways, so it follows every change to the rule: guided
 * research, a menu changed after the person saw it, a re-plan and a later menu past the 10 minutes ask whatever the
 * judgment, autonomous research and the person's own allocation go on whatever it is, and none of them needs a
 * question. A balanced first menu past the 10 minutes does since owner answer 399b: its length no longer asks. What the menu's steering_could_help says does not enter into it: on 12 Nov it did (a menu that gave it,
 * true or false, was planned), and round 4 showed that a yes or no alone does not carry the judgment
 * (STEERING_CHOICE). An allocation that is not used answers nothing here either.
 */
export function steeringChoiceLeftOut(plan: ResearchMenuInput, steering: ResearchSteering,
  menu?: { digest: string; changed: boolean }, claims?: readonly ClaimAccount[],
  additions?: ReadonlySet<number>): boolean {
  if (plan.steering_choice !== undefined) return false;
  const next = (steering_could_help: boolean) =>
    planResearch({ ...plan, steering_could_help }, steering, undefined, menu, claims, additions).next;
  return next(true) === "ask" && next(false) === "go_on";
}

const CHANGE_WORDS: Readonly<Record<(typeof COULD_CHANGE)[number], string>> = {
  conclusion: "could change the conclusion",
  confidence: "could change how sure the answer is",
  detail: "adds detail only",
};
const LOOP_WORDS: Readonly<Record<(typeof RESEARCH_LOOPS)[number], string>> = {
  people_to_studies: "studies checked for what people reported",
  studies_to_people: "people's reports checked for what a study found",
};

const range = ([low, high]: [number, number]): string => low === high ? `about ${low} min` : `about ${low} to ${high} min`;

/**
 * Why the menu waits for the person (owner answer 284), worded as the person's own setting: guided research; or, for
 * balanced, recommended tasks that could take more than about 10 minutes, the person's choices that could steer the
 * research (the menu's steering_could_help, true when left out), a plan changed once the research began (a menu with
 * tasks done that asks, which only a re-plan does), or more than one of these. No final period: the ask follows.
 */
function askReason(result: ResearchPlanResult, done: ReadonlySet<number>): string {
  if (result.style === "guided") return "This person chose guided research, which asks before every long task";
  return `This person's research style asks first when ${askReasons(result, done).join(", and when ")}`;
}

/**
 * W45 (plain-guidance.ts): the ask's first line where ASKRIGOR_PLAIN_GUIDANCE holds: the account's setting, when it
 * asks, the protocol's rule that puts the menu to the person, urgent action first as HRP's safety rule, and why the
 * reply holds no research; the same facts as askReason and ASK_NOW.
 */
function plainAskLine(result: ResearchPlanResult, done: ReadonlySet<number>): string {
  const when = result.style === "guided" ? "before every long task"
    : `when ${askReasons(result, done).join(", and when ")}`;
  return `This account's research style is ${result.style}, the person's own setting, which asks first ${when}. Under ` +
    "it, AskRigor's protocol puts the menu below to the person before any of these tasks, and plan_research takes " +
    "their answer. The person has not answered yet. The reply from here on this turn is the message below, in the " +
    "person's language, after the urgent action if the question is urgent (HRP's safety rule, " +
    `ParallelEmergencyAndAdjunctQuestions). ${ASK_HOLDS_RESEARCH}`;
}

/** Why a menu asks first under a balanced or autonomous style, each as the clause askReason gives it. */
function askReasons(result: ResearchPlanResult, done: ReadonlySet<number>): string[] {
  // Owner answer 399b: a first menu (nothing done, not changed, no allocation carried) no longer asks for its length.
  const firstMenu = !result.tasks.some(({ n }) => done.has(n)) && result.menu_changed !== true &&
    result.allocation_not_used !== true;
  const reasons = [
    ...(!firstMenu && result.recommended_minutes[1] > ASK_ABOVE_MINUTES
      ? [`the recommended tasks could take more than about ${ASK_ABOVE_MINUTES} minutes, as these could`] : []),
    ...(result.steering_could_help === false ? [] : [result.steering_could_help === true
      ? "their choices could steer the research, as they could here"
      : "their choices could steer the research, as they usually can (steering_could_help was left out)"]),
    ...(result.tasks.some(({ n }) => done.has(n)) ? ["the plan changes once the research has begun, as it has here"] : []),
    ...(result.menu_changed === true ? ["the menu changes after they saw it, as it has here"] : []),
  ];
  return reasons;
}

/** The first line the person sees when the menu waits. */
export function askOpening(result: ResearchPlanResult): string {
  if (result.person_steered_invalid === true &&
      (result.menu_changed === true || result.research_started === true)) {
    return "Before I go on, I need your choice on the plan; your last message didn't reach me as a change.";
  }
  if (result.person_steered === true && result.style === "guided" && result.steering_choice === undefined) {
    return "You chose to approve the plan first; here is the plan with your change.";
  }
  const question = result.steering_choice !== undefined;
  const opening = question
    ? result.research_started === true
      ? "Before I go on, I need one answer from you; the rest of the plan depends on it."
      : "Before I start, I need one answer from you; the plan below depends on it."
    : result.style === "guided" ? ""
    : result.menu_changed === true || result.research_started === true
      ? "The plan changed with what I found; before I go on, choose how to spend the time."
    : result.allocation_not_used === true && result.recommended_minutes[1] > ASK_ABOVE_MINUTES
      ? "The next part could take more than about 10 minutes; before I go on, choose how to spend the time."
      : "Before I start, choose how to spend the time; your choice can change what I check.";
  return [opening, ...(result.style === "guided" ? ["You chose to approve the plan first; here it is."] : [])]
    .filter(Boolean).join(" ");
}

/** Runtime declaration only; never infer a steer from the person's words. */
export function personSteered(plan: { person_steered?: unknown; person_reason?: unknown }): boolean {
  return plan.person_steered === true && cleanedReason(plan.person_reason) !== undefined;
}

export const STEER_REPLAN = "If the person stops you or tells you to change something, their message is the plan's " +
  "new instruction. Unless it asks about a different thing, call plan_research again with the same research_target " +
  "and plain_answer_receipt, the last result's menu_digest, done (the numbers of the tasks you finished), the tasks " +
  "changed as their words ask (person_asked true on each task their words ask for), person_steered true, and their " +
  "words, word for word, as person_reason. Then follow that result.";
export const STEER_PROGRESS = "Show the person now, in their language: what is done, one line per finished task " +
  "with what it found; what changes because of their message; and the tasks still to do, numbered, with their " +
  "minutes and the new total. Then go on. Do not repeat a finished task, and keep its receipts for the final check.";
export const STEER_REGISTER = "Register the plain answer again only when their message asks about a different " +
  "thing (another substance, product, claim, study or person), not when it narrows, widens or redirects the same " +
  "question; then tell them in one line which finished work still applies, and pass those receipts to the final " +
  "check too.";
const registrationAfterSteering = (sourceMenu: boolean) => sourceMenu
  ? "During this menu, a change to the tasks alone keeps the same registration. A different subject needs a new " +
    "registration. Say which completed work still applies and pass its receipts to the final check."
  : STEER_REGISTER;
export const CHATGPT_PLAN_ENDING = "What I did: [each task done, one line]. Not done: [the open tasks, numbered, " +
  "with their minutes]. To change direction, tell me which, and I'll go on from here without redoing the rest.";

/** One presentation instruction shared by text and structured content. */
export function planPresentation(result: ResearchPlanResult, chatGpt = false, sourceMenu = false): string {
  const assumed = result.assumed_answer_to === undefined ? undefined
    : `${ASSUMED_ANSWER_FIRST} The question: ${JSON.stringify(result.assumed_answer_to)}`;
  const all = result.went_ahead === "all" ? `${WENT_AHEAD_ALL} ` : "";
  if (chatGpt) {
    const steeredEnding = result.person_steered === true
      ? " In What I did, give what each finished task found; then say what changed because of their message; " +
        "in Not done, give the remaining tasks with their minutes and the new total. Do not repeat a finished " +
        "task, and keep its receipts for the final check." : "";
    return `Open the answer with the ${assumed === undefined ? "reading" : "assumed-answer"} line only, then answer first. ` +
      `${assumed ?? READING_FIRST} ${all}End the answer with, in the person's language: ${CHATGPT_PLAN_ENDING}` +
      `${steeredEnding} ${STEER_REPLAN} ${registrationAfterSteering(sourceMenu)}`;
  }
  if (result.person_steered === true) return `${STEER_PROGRESS} ${STEER_REPLAN} ${registrationAfterSteering(sourceMenu)}`;
  // A later menu or an allocation already answered must not claim to start before the person's answer.
  if (result.first_menu !== true || result.style === "guided") {
    return (assumed === undefined ? (result.say_reading_first === true ? `${READING_FIRST} ` : "") : `${assumed} `) +
      `${all}${STEER_REPLAN} ${registrationAfterSteering(sourceMenu)}`;
  }
  const change = "To change the plan, tell me what to change (stop me first if I'm still working).";
  const steer = result.assumed_answer_to !== undefined
    ? `${ASSUMED_ANSWER_FIRST} The question: ${JSON.stringify(result.assumed_answer_to)} ${change}`
    : result.went_ahead !== undefined ? `As you asked, I started without waiting. ${change}`
    : result.style === "autonomous" ? `You chose research that doesn't stop to ask. ${change}`
    : `I didn't wait for your answer before starting. ${change}`;
  const total: [number, number] = [roundEstimate(result.recommended_minutes[0] + ANSWER_MINUTES[0]),
    roundEstimate(result.recommended_minutes[1] + ANSWER_MINUTES[1])];
  return (sourceMenu ? "Before the first task on this menu, " : "Before your first research call, ") +
    "show the person in their language, in this order: " +
    `${READING_FIRST} Then the plan: the recommended tasks, numbered, each with its rough minutes and whether it ` +
    `means a quick look, reading in full or a method audit; then the total with the check and the answer: ${range(total)}. ` +
    `Then the steer line: ${steer} ` + (result.went_ahead === "all" ? `${WENT_AHEAD_ALL} ` : "") +
    `${STEER_REPLAN} ${registrationAfterSteering(sourceMenu)}`;
}

/** Whether a task reads people's own reports: a thread, a video's comments, or a look prompted by a study finding. */
const readsPeoplesReports = ({ kind, loop }: PlannedTask): boolean =>
  kind === "forum_thread" || kind === "video_comments" || loop === "studies_to_people";

const NOTHING_RECOMMENDED = "Nothing more is recommended: the open tasks add detail only.";

/**
 * The ask (the owner, 11 Nov 2026: "it's still not asking me any steering questions"). In the 10 Nov timing runs the
 * rule asked on 9 of 15 first menus and the AI stopped on 2: the ask came fifth, after the menu, and five paragraphs on
 * doing the tasks followed it. So the stop comes first, the reply is handed over ready to send, and nothing follows the
 * rule for the person's answer. HRP allows a reply that only asks when steering is required (its preflight-only exit,
 * and StructuredUserSteeringAndApproval's "begin no substantive source collection in the same response"), so the ask
 * gets no final check.
 */
const ASK_NOW = ". Ask now, before any of these tasks: your whole reply from here on this turn is the message below, in the " +
  "person's language, after the urgent action if the question is urgent; then end your turn. Make no research call " +
  "and don't call finalize_research for this reply: it is a question, not an answer (HRP " +
  "StructuredUserSteeringAndApproval: when approval is required, begin no substantive source collection in the same " +
  "response).";
const HOW_TO_SPEND = "How should I spend the time? Reply with task numbers and minutes, such as \"1. 5 min, 2. 4 min\", " +
  "in your own words, or \"you decide\".";

/**
 * The owner, 13 Nov 2026: "the menu of question should mention that people can set their menu preference to the diff
 * modes". A menu that asks ends by naming the three research styles and the person's own, so someone who would rather
 * not be asked, or be asked every time, learns from the menu that it is a setting. Until then only inspect's text
 * named the styles, and that text is written for the AI.
 */
export function menuPreferenceLine(style: ResearchStyle): string {
  return "To change how often I ask you, say \"guided\" (I ask at the start and before every long task), " +
    "\"balanced\" (I ask when your answer could change the research, when the plan changes on the way, or when a " +
    "later step could take more than about 10 minutes; otherwise I go on, saying how I read your question and how " +
    `long it may take) or "autonomous" (I go on and report as I go). Yours is ${style} now.`;
}
/** What the AI does when the person's reply to a menu names a style: the setting first, then the plan again. */
export const STYLE_REPLY = "If the reply asks for another research style, set it first with action " +
  "set_research_steering (later_inputs.researchSteering with style guided, balanced or autonomous), then call " +
  "plan_research again.";

/**
 * Owner answer 303a (14 November 2026), from the owner's words in chat on 13 November: "can we also learn from users
 * menu choices (especially if they give reasons), and let users turn on learn mode for their own menu choices?" The
 * option chosen: "learn mode on your account now, inside the week's trial. It keeps your own choices and reasons and
 * nothing of anyone else's." So on a dev account, while AskRigor's own planning call is on, a menu that asks ends with
 * one more line after menuPreferenceLine, naming learn mode and whether it is on; no other account gets it, and their
 * menus stay as they were. Whether the person asked to turn it on, and what their reason is, are the model's to read,
 * in any language; AskRigor reads only the true or false it is sent, and keeps the reason as given.
 */
export function learnModeLine(on: boolean, sourceMenu = false): string {
  if (sourceMenu) return on
    ? "Learn mode remembers the tasks and minutes on this menu without a reason. Say \"learn mode off\" to stop and delete them."
    : "Learn mode is off. If you turn it on, this menu saves tasks and minutes without a reason.";
  return on
    ? "Learn mode is on: I remember your choices on these menus, and your reasons. Say \"learn mode off\" to stop " +
      "and delete them."
    : "Say \"learn mode on\" and I'll remember your choices on these menus, and your reasons, to plan better next " +
      "time. It is off now.";
}
/** Beside STYLE_REPLY, on the same accounts as learnModeLine: the setting first, and the person's reason with their answer. */
const LEARN_TOGGLE = "If the reply turns learn mode on or off, set it with action set_research_steering " +
  "(later_inputs.researchSteering.learnMenuChoices true or false), then call plan_research again. ";
export const LEARN_MODE_REPLY = LEARN_TOGGLE + "When the person " +
  "says why they chose as they did, give their reason, word for word and at most 300 characters, as person_reason in " +
  "later_inputs.researchMenu with their allocation.";
/** set_research_steering's words once learn mode is on, and once it is off. */
export const LEARN_MODE_ON = "Learn mode is on: AskRigor now keeps this account's menu choices (which tasks, how many " +
  "minutes, and the person's reason when they give one, in their own words, the last 20) and gives them to its own " +
  "planning call when permitted. Source and term menus omit the reason. Their plans and Minimal requests skip " +
  "earlier choices. Say \"learn mode off\" to stop and delete them.";
export const LEARN_MODE_OFF = "Learn mode is off, and what was kept of this account's menu choices is deleted.";
/** The refusal for any other account, or while the planning call is off: the whole call, its other settings too. */
export const LEARN_MODE_UNAVAILABLE = "Learn mode is being tried on AskRigor's own test accounts only; nothing was " +
  "kept or changed.";

/** What inspect adds for a dev account, where the research style is described: learn mode, and how many are kept. */
export function learnModeInspectSentence(on: boolean, kept: number | undefined): string {
  return on
    ? `Learn mode is on for this account: AskRigor keeps ${kept === undefined ? "its" : `${kept} of its`} menu ` +
      `choices (the newest ${MENU_CHOICES_KEPT} at most, with the person's reasons in their own words) for its own ` +
      "planning call when permitted. Source and term menus omit the reason. Their plans and Minimal requests skip " +
      "earlier choices. Turning it off, when the person asks (action set_research_steering with " +
      "later_inputs.researchSteering.learnMenuChoices false), deletes them."
    : "Learn mode is off for this account, so AskRigor keeps none of its menu choices; only when the person asks, " +
      "action set_research_steering with later_inputs.researchSteering.learnMenuChoices true turns it on.";
}

/**
 * The person's reason as learn mode keeps it and as a result may echo it (owner answer 303a): one line of plain text,
 * with no control or formatting characters, cut to 300 characters; undefined when it is not a text, is empty after
 * cleaning, or holds what looks like a key.
 */
export function cleanedReason(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/gu, " ").trim();
  if (text === "" || /sk-ant-/u.test(text)) return undefined;
  return text.length <= MENU_CHOICE_LIMITS.reason ? text : `${text.slice(0, MENU_CHOICE_LIMITS.reason - 1).trimEnd()}…`;
}

/**
 * Learn mode's record of the menu a call answers (owner answer 303a), or undefined for a call that does not carry the
 * person's answer (an allocation naming an open task, with person_answered true: allocationAnswered and
 * PERSON_ANSWER_DECLARED), the "you decide" call included. The lane is the menu's own, else research; each task keeps
 * its kind, what it could change, whether AskRigor recommended it and the minutes the person gave it, 0 when none (a
 * task done or past the list gets none); never its words. you_decide is true when the allocation is the recommendation
 * the same menu gets without one, which is what an ask hands over for "you decide" (youDecideLaterInputs): AskRigor
 * marks that call in no other way once person_answered is filled in, so an allocation the person gave that equals the
 * recommendation counts as "you decide" too. The reason is the caller's, already cleaned, or null. Exact: it counts
 * and compares what the menu declares, never its words.
 */
export function menuChoiceOf(plan: ResearchMenuInput, steering: ResearchSteering, reason: string | null,
  claims?: readonly ClaimAccount[], additions?: ReadonlySet<number>): ResearchMenuChoiceInput | undefined {
  if (personSteered(plan) || !allocationAnswered(plan) || plan.person_answered !== true) return undefined;
  const byTask = (entries: readonly { task: number; minutes: number }[]) => {
    const minutes = new Map<number, number>();
    for (const { task, minutes: given } of entries) minutes.set(task, minutesSum([minutes.get(task) ?? 0, given]));
    return minutes;
  };
  const given = byTask(planResearch(plan, steering, undefined, undefined, claims, additions).recommended);
  const offered = byTask(planResearch({ ...plan, allocation: undefined, person_answered: undefined,
    person_go_ahead: undefined }, steering, undefined, undefined, claims, additions)
    .recommended);
  // Compared without the tasks either side gives no minutes: a recommended task whose estimate rounds to zero is
  // handed over with 0 minutes and then left out of the answered plan, and must not make "you decide" look like a
  // choice of the person's (the review of 14 Nov 2026).
  const timed = (minutes: ReadonlyMap<number, number>) => new Map([...minutes].filter(([, value]) => value > 0));
  const [offeredTimed, givenTimed] = [timed(offered), timed(given)];
  const youDecide = offeredTimed.size > 0 && offeredTimed.size === givenTimed.size &&
    [...offeredTimed].every(([task, minutes]) => givenTimed.get(task) === minutes);
  return {
    lane: plan.lane ?? "research",
    youDecide,
    tasks: plan.tasks.map(({ kind, could_change }, index) => ({
      kind,
      could_change,
      recommended: offered.has(index + 1),
      minutes: given.get(index + 1) ?? 0,
    })),
    reason,
  };
}

/**
 * How the tasks are done once the research goes on (the 279a plan: a task that runs out of time stops and says what it
 * reached; a new fork that could change the conclusion comes back to the person, now through the menu).
 */
const TASK_PROGRESS = "Before each task, say in one line what you will read, how deep, and why. ";
const TASK_TIME_LIMIT = "A task that runs out of its time stops and says in one line what it reached; the next one begins.";
const CHATGPT_TASK_TIME_LIMIT = "A task that runs out of its time stops; the next one begins. In the answer's " +
  "What I did lines, say what the timed-out task reached.";

/**
 * A new fork, for the styles that can ask. It leaves the allocation out: a menu that still carries the person's
 * allocation with an open task goes on, and the new task would be neither recommended nor asked about. Autonomous research
 * checks what it has and answers instead, as its own sentence says, so it gets none.
 */
const NEW_FORK = "A new fork that could change the conclusion comes back to the person through the menu: call " +
  "plan_research again with done, the new task and this result's menu_digest, leaving allocation out, and its result " +
  "says whether to ask now.";

/**
 * Owner answer 302 (14 Nov 2026), option b: the go-ahead of a light look-up, in plan_research's text and next_step, in
 * place of the usual go-ahead and of every sentence after it that asks for more tasks, searching or people's reports.
 * The owner (Inbox, 14 Nov): "if askrigor may help but it's still light, go with b". The cost the owner accepted:
 * nothing but the quoted line and the final check is checked.
 */
const LIGHT_ACTION = "This is a light look-up, as AskRigor's own plan found: one fact that one named source " +
  "states. Do only what this menu lists: open the source, find the line or table row that states what the person " +
  "asked, and quote it in the answer with where it stands (table, section or page). No method audit, no forum or " +
  "community search, no second literature search and no findings card. If the source cannot be opened in full, or " +
  "does not state it, say so in the answer and give what its abstract or record states, named as that. Then check " +
  "the answer once with finalize_research (every research_receipt, the draft, and the research target word for word " +
  "as registered) and give it in this turn: a passing check's notes are advice on the answer's wording, not a reason " +
  "for more research or a second check. Start the answer with this line, in the person's language: \"AskRigor light " +
  "look-up: the source was opened and the line quoted; nothing else was checked. Say 'research it fully' for more.\" ";
export const LIGHT_LOOKUP = LIGHT_ACTION +
  "If the person then asks for more, register the plain answer again with later_inputs.asked holding their question " +
  "and that request: AskRigor then plans the full research.";

/** Whether an ask hands over the "you decide" call: it recommends something, for the registered research target. */
export function offersYouDecide(result: ResearchPlanResult): boolean {
  return result.next === "ask" && result.recommended.length > 0 && result.target_matches_plain_answer !== false;
}

/**
 * The "you decide" call as a result carries it: the menu, with person_answered's placeholder, to be replaced before
 * the call is sent (PERSON_ANSWER_DECLARED).
 */
export const youDecideLaterInputsSchema = z.object({
  source_first: z.enum(SOURCE_FIRST_RESULT).optional(),
  researchMenu: claimsResearchMenuSchema.extend({
    person_answered: z.literal(MENU_PLACEHOLDERS.person_answered),
  }).strict(),
}).strict();
export type YouDecideLaterInputs = z.output<typeof youDecideLaterInputsSchema>;

/**
 * The "you decide" call's later_inputs, ready to copy (12 Nov 2026: in the owner's ChatGPT run, the reply "you decide"
 * took seven calls, as the allocation went beside the menu, into a setting or nowhere, and the one that went through
 * had none, so the same menu asked again): the same menu, with the recommended allocation inside it. A research target
 * that is not the registered one gets none, since the call must name the registered one, which AskRigor only checks.
 * It also carries person_answered as a placeholder (round 3 of 12 Nov 2026 on dev accounts, every account since 13
 * Nov 2026; PERSON_ANSWER_DECLARED), so a copy sent as it is counts as no answer, and the judgment the menu gave,
 * its steering_could_help and its steering_choice, so that copy is planned as the same menu: it asks again, and on a
 * dev account it is not handed back for the question left out (owner answer 296b). Its limit: an ask that came only
 * from a menu changed after the person saw it. Passed back with this result's digest, the menu no longer counts as
 * changed, so the copy sent as it is follows the rule alone: on a dev account a short menu that names no question
 * is handed back for it first, and one judged not steerable goes on with AskRigor's own tasks.
 */
export function youDecideLaterInputs(plan: ResearchMenuInput, result: ResearchPlanResult):
  YouDecideLaterInputs | undefined {
  if (!offersYouDecide(result)) return undefined;
  return { researchMenu: {
    research_target: plan.research_target,
    ...(plan.plain_answer_receipt === undefined ? {} : { plain_answer_receipt: plan.plain_answer_receipt }),
    ...(plan.steering_could_help === undefined ? {} : { steering_could_help: plan.steering_could_help }),
    ...(plan.steering_choice === undefined ? {} : { steering_choice: plan.steering_choice }),
    tasks: plan.tasks,
    allocation: result.recommended.map(({ task, minutes }) => ({ task, minutes })),
    person_answered: MENU_PLACEHOLDERS.person_answered,
    ...((plan.done ?? []).length === 0 ? {} : { done: plan.done }),
    ...(result.menu_digest === undefined ? {} : { menu_digest: result.menu_digest }),
    // Owner answer 302: the copy of a light plan's menu stays light.
    ...(plan.lane === undefined ? {} : { lane: plan.lane }),
    // Owner answer 413a: and the claims the menu leaves out stay left out.
    ...(leftOutClaims(plan.left_out).length === 0 ? {} : { left_out: leftOutClaims(plan.left_out) }),
    // Owner answer 303a: and a reason the menu carried stays with it.
    ...(cleanedReason(plan.person_reason) === undefined ? {} : { person_reason: cleanedReason(plan.person_reason)! }),
  } };
}

/**
 * The line after the rule for the person's answer: the "you decide" call, as it is to be sent. It says what replaces
 * person_answered's placeholder, and that an allocation sent without true is not used.
 */
export function youDecideLine(youDecide: YouDecideLaterInputs): string {
  return "Only once the person has replied \"you decide\", in a later message, never in this turn: call " +
    "manage_research_access with action plan_research and these later_inputs, after replacing " +
    `${MENU_PLACEHOLDERS.person_answered} in person_answered with whether the person has answered this menu in a ` +
    "message of their own since it was shown (true once they have, false before); an allocation sent with false, " +
    "or without person_answered, is not used; the recommended allocation is inside researchMenu, where every " +
    `allocation goes, never beside it: ${JSON.stringify(youDecide)}`;
}

/**
 * Greptile's review of 12 Nov 2026 (P1), reproduced by an independent audit on 13 Nov: when the menu's research
 * target is not the one registered with the plain answer, the result's text said so, but next_step only said to do
 * the tasks and finalize, or to ask. An app that hands its model the structured content missed the correction
 * (ChatGPT's model reads it first, Claude Code reads only it), and the answer then ended without the comparison with
 * the quick answer. So next_step says it too, before the ask and in place of the go-ahead: the registered research
 * target, or a new registration when the question itself changed, and no research call before that, since the final
 * check compares only a plain answer registered before the research receipts passed with it. AskRigor compares the
 * two targets' digests, exactly; whether the question changed is the model's knowledge, in any language.
 *
 * The text of a menu that would go on says the same since that day (planResearchText): until then it gave its own
 * warning and then "Go on now", so the text and next_step of one result disagreed. A menu that asks keeps the text's
 * warning: its rule for the person's answer names the registered target.
 */
export const TARGET_NOT_REGISTERED = "This menu's research_target is not the one registered with the plain answer, " +
  "so the answer would end without the comparison with the quick answer. Before any research call, call action " +
  "plan_research again with the same menu but research_target word for word as register_plain_answer's result " +
  "quoted it, and give finalize_research the same words; or, if the question itself changed, register the plain " +
  "answer again for the new research target, with later_inputs.framing for it, and then plan again.";
/** In place of the go-ahead, for a menu that would go on with a research target that is not the registered one. */
const NO_GO_AHEAD_YET = "Do none of this menu's tasks before that: the go-ahead comes with that call's result.";

/**
 * Owner answer 296b (13 Nov 2026): what the person answers to the question the menu named steers the research. The
 * rule for the person's answer covered an allocation and a changed question only, so an answer that keeps the
 * question and picks a reading or a comparison had no instruction, and the question would have been asked for
 * nothing. Which reading or choice they gave is the model's to read, in any language; AskRigor receives no word of it.
 *
 * Greptile's review of this change (13 Nov 2026, P2): a reply that answers the question and gives no allocation, as
 * "the difference" answers "do you mean either medicine or the difference?", had no way forward. The rule forbids an
 * allocation the person did not give, and person_answered true with no allocation is no answer to the menu, so the
 * same menu asked again and the model would have put the same question to them twice. Such a reply leaves the
 * allocation to the AI, as "you decide" does: the handed-over call, declared the person's, goes on at once.
 */
export const NAMED_ANSWER_STEERS = "What they answer to the question you named decides what the research checks: " +
  "do the tasks, and write the answer, for the reading or choice they gave. A reply that answers it and gives no " +
  "allocation leaves the allocation to you, as \"you decide\" does.";

/**
 * The plan_research result's text, by the account's style: the ask, or the menu to show while going on. numbered is
 * true once an allocation or a done list refers to the menu's task numbers, which must then stay as they are, so the
 * menu asks for no task near the top. researchTarget, the menu's own, goes word for word into the rule for the person's
 * answer, which a later turn reads, unless the plain answer's receipt shows it is not the registered one.
 * The rule for the person's answer, and the way back after a stop, say their allocation goes with person_answered
 * true (round 3 of 12 Nov 2026 on dev accounts, every account since 13 Nov 2026; PERSON_ANSWER_DECLARED). An ask
 * whose menu named a question hands it over in the reply, in place of the general sentence on what the person's
 * choices could change (owner answer 296b, 13 Nov 2026; STEERING_CHOICE). Before everything else comes the stop for
 * an allocation not used (allocationNotUsedStop), then the call's problems, each on a line of its own (11 Nov 2026:
 * the problems come before the ask, so its text ends with the rule for the person's answer). learnMode is given only
 * for a dev account while AskRigor's own planning call is on (owner answer 303a): whether its learn mode is on, for the
 * ask's line after menuPreferenceLine and the rule beside STYLE_REPLY; left out, the text is as it was.
 */
export function planResearchText(result: ResearchPlanResult, done: ReadonlySet<number>, numbered = false,
  researchTarget?: string, youDecide?: YouDecideLaterInputs, problems: readonly string[] = [],
  learnMode?: boolean, chatGpt = false, plain = false, sourceMenu = false): string {
  const stop = allocationNotUsedStop(result);
  const first = [...(stop === undefined ? [] : [stop]),
    ...(result.person_steered_problem === undefined ? [] : [result.person_steered_problem]),
    ...(problems.length === 0 ? [] : [problems.join(" ")])];
  const lines = result.tasks.map(({ n, task, could_change, loop, person_asked, minutes }) =>
    `${n}. ${task}: ${CHANGE_WORDS[could_change]}${person_asked === true ? ", you asked for this" : ""}` +
    `${loop === undefined ? "" : `, ${LOOP_WORDS[loop]}`}; ` +
    `${minutes === null ? "no estimate" : range(minutes)}${done.has(n) ? " (done)" : ""}.`);
  const chosen = result.recommended.map(({ task, minutes }) => `${task}. ${minutes} min`).join(", ");
  // Owner answer 413a: the claims of the quick answer no task covers, after the tasks.
  const notOnPlan = notOnPlanLines(result.claims);
  // Owner answer 302: a light look-up reads no people's reports, so it is never asked for a task that does.
  const light = result.lane === "light";
  const before: string[] = [];
  if (!numbered && !light && !result.tasks.some(readsPeoplesReports)) before.push(PEOPLE_TASK_MISSING);
  // A research target that is not the registered one. A menu that asks keeps the warning it had: its rule for the
  // person's answer names the registered target. A menu that would go on gets the correction next_step gives, and no
  // go-ahead (13 Nov 2026, TARGET_NOT_REGISTERED).
  const heldBack = result.target_matches_plain_answer === false && result.next !== "ask";
  if (result.target_matches_plain_answer === false) {
    before.push(heldBack ? TARGET_NOT_REGISTERED
      : "This research_target is not the one registered with the plain answer: give plan_research and " +
        "finalize_research the research target word for word as register_plain_answer's result quoted it, or the " +
        "answer ends without the comparison with the quick answer.");
  }
  const since = result.minutes_since_plain_answer === undefined ? [] : [`About ${result.minutes_since_plain_answer} ` +
    `${result.minutes_since_plain_answer === 1 ? "minute has" : "minutes have"} passed since the plain answer was ` +
    "registered."];
  if (result.next === "ask") {
    const reply = [
      // The question the menu named goes to the person as it is, whatever the reason for the ask; with none named,
      // an ask for the person's choices gets the general sentence, as before.
      `Your reply opens with, in the person's language: ${askOpening(result)} ` +
        "Then at most two sentences on what the first look suggests, saying it is not yet checked" +
        (result.steering_choice !== undefined
          ? `; then the question you named for them, in their language: ${JSON.stringify(result.steering_choice)}`
          : result.style !== "guided" && result.steering_could_help !== false
            ? ", and one on what their choices could change, such as their own situation, the form or dose they " +
              "use, or the outcome that matters most to them" : "") +
        "; then this menu, numbered as here, saying for each task whether it means a quick look, reading in full or a " +
        `method audit (the times are rough planning estimates${notOnPlan.length === 0 ? "" : `; ${CLAIM_WORDS_FOR_NUMBER}`}):`,
      ...lines,
      result.recommended.length === 0 ? NOTHING_RECOMMENDED
        : `Recommended: ${chosen}, ${range(result.recommended_minutes)} in all; then about ${ANSWER_MINUTES[0]} to ` +
          `${ANSWER_MINUTES[1]} min to check and write the answer.`,
      ...notOnPlan,
      HOW_TO_SPEND,
      menuPreferenceLine(result.style),
      ...(learnMode === undefined ? [] : [learnModeLine(learnMode, sourceMenu)]),
    ];
    // A menu whose research target is not the registered one gets the registered one named instead, as the first line
    // says; without the plain answer's receipt AskRigor can't tell, so the menu's own is quoted.
    const target = result.target_matches_plain_answer === false ? " as register_plain_answer's result quoted it"
      : researchTarget === undefined ? "" : ` ${JSON.stringify(researchTarget)}`;
    // The person's allocation is declared theirs (PERSON_ANSWER_DECLARED); the "you decide" call on the next line
    // says so for itself.
    const declared = ", with person_answered true in researchMenu too (send it only once they have answered this " +
      "menu in a message of their own; an allocation without it is not used)";
    // Owner answer 413a (the review of 24 Nov 2026, F2): with the claims accounted for, a menu retyped without them says
    // of every claim that it is on no task, so the rule names them.
    const rule = "When the person replies: call manage_research_access action plan_research again with the same " +
      `${result.claims === undefined ? "plain_answer_receipt, tasks and menu_digest" : SAME_MENU_WITH_CLAIMS} ` +
      `(researchMenu.menu_digest in this result), research_target word for ` +
      `word${target}, and their allocation inside ` +
      `researchMenu, as a list of {task, minutes}${declared}; for "you decide", or a reply that leaves the choice to ` +
      "you such as \"continue\", " + (result.recommended.length === 0
        ? "no more research: check the answer with finalize_research and give it"
        : youDecide === undefined ? "the recommended allocation, with person_answered true too"
          : "the call on the next line") + "." +
      // What the person answers to the named question is what the research then checks (NAMED_ANSWER_STEERS).
      (result.steering_choice === undefined ? "" : ` ${NAMED_ANSWER_STEERS}`) + " If the reply " +
      "asks about a different thing, register the plain answer again for the new research target first, with " +
      `later_inputs.framing for it. Never send an allocation the person did not give or leave to you. ${STYLE_REPLY}` +
      (learnMode === undefined ? "" : ` ${sourceMenu ? LEARN_TOGGLE + "Omit person_reason for ordinary task allocations." : LEARN_MODE_REPLY}`) +
      (result.menu_changed === true || result.research_started === true ? ` ${registrationAfterSteering(sourceMenu)}` : "");
    return [
      ...first,
      ...(before.length === 0 ? [] : [before.join(" ")]),
      // AskRigor#467: a person who already said to go ahead is not asked, on the research's first menu.
      ...(result.go_ahead_may_answer === true ? [(plain ? GO_AHEAD_BEFORE_ASK_PLAIN : GO_AHEAD_BEFORE_ASK) + (sourceMenu ? " Otherwise:" : "")] : []),
      // W45: where ASKRIGOR_PLAIN_GUIDANCE holds, the ask's first line as the account's setting and the protocol's rule.
      [plain ? plainAskLine(result, done) : askReason(result, done) + ASK_NOW, ...since].join(" "),
      reply.join("\n"),
      rule,
      ...(youDecide === undefined ? [] : [youDecideLine(youDecide)]),
    ].join("\n");
  }
  const videoClaims = videoClaimsGoAhead(result);
  const recommendation = result.recommended.length === 0 ? NOTHING_RECOMMENDED
    : `Recommended: ${chosen}, ${range(result.recommended_minutes)} in all.`;
  const recorded = chatGpt && !light && !heldBack;
  return [...first, [
    (recorded ? "The task record for the answer, numbered as here (times are rough planning estimates, and say " :
      "The menu to show the person, in their language, numbered as here (times are rough planning estimates, and say ") +
      "whether a task means a quick look, reading in full or a method audit): " + lines.join(" ") + " " + recommendation +
      ` Then the final check and writing the answer: about ${ANSWER_MINUTES[0]} to ${ANSWER_MINUTES[1]} min.` +
      (notOnPlan.length === 0 ? "" : ` ${recorded ? NOT_ON_PLAN_IN_ANSWER : NOT_ON_PLAN_LEAD} ${notOnPlan.join(" ")}`),
    // The tasks held back: the correction last, with no go-ahead after it and none of what follows one, which the
    // corrected call's result gives.
    ...(heldBack ? [...since, ...before, NO_GO_AHEAD_YET]
      // Owner answer 302: a light look-up's go-ahead is LIGHT_LOOKUP, and nothing after it asks for more tasks,
      // searching, people's reports or a method's adjustments (TASK_PROGRESS, NEW_FORK, the stop-and-re-plan sentence,
      // the leads between people's reports and studies, adjustmentGuidance) or for the reading said first. Neither
      // does WORDS_ARE_NOT_SIZES, whose comparison of a figure with what the question needs can take a second source.
      : light ? [...before, ...since, ...(videoClaims === undefined ? [] : [videoClaims]), sourceMenu ? LIGHT_ACTION + "For more research use the source correction instructions below." : LIGHT_LOOKUP]
      : [
      ...before,
      ...since,
      // AskRigor#467: with the person's go-ahead for everything, every task, not the check-back time.
      result.style === "autonomous" && result.went_ahead !== "all"
        ? (chatGpt ? "The person chose autonomous research: go on with the recommended " :
          "The person chose autonomous research: show the menu as what you are doing and go on with the recommended ") +
          `tasks now. After about ${result.check_back_minutes} minutes of research, or sooner if a new finding could ` +
          "change the conclusion, check what you have with finalize_research and give that answer" +
          (chatGpt ? "." : ", ending it with the open tasks as a numbered menu and the question whether to spend more time on them.")
        : (chatGpt ? "Go on now: do these tasks in this order, each within its minutes; then check the answer with " :
          "Go on now: do these tasks in this order, each within its minutes, showing the menu as what you are " +
          "doing; then check the answer with ") + "finalize_research and give it in this turn.",
      ...(videoClaims === undefined ? [] : [videoClaims]),
      planPresentation(result, chatGpt, sourceMenu),
      ...(chatGpt ? [CHATGPT_TASK_TIME_LIMIT, ...(result.style === "autonomous" ? [] : [NEW_FORK])]
        : [TASK_PROGRESS + TASK_TIME_LIMIT, ...(result.style === "autonomous" ? [] : [NEW_FORK])]),
      ...(result.claims === undefined ? [] : [CLAIMS_ON_A_LATER_CALL]),
      WORDS_ARE_NOT_SIZES,
      "Leads between people's reports and studies are part of the research when the question has both: when the " +
        "screen found something in people's reports that studies could check, or a study finding that people's " +
        "reports could check, and no task covers it, add that task (loop people_to_studies or studies_to_people), " +
        "and declare each lead in finalize_research's later_inputs.community_leads.",
      // AskRigor#527: a recommended open discovery task, with the plan's own searches.
      ...(discoveryGoAhead(result) === undefined ? [] : [discoveryGoAhead(result)!]),
      adjustmentGuidance(result.adjustment_detail),
    ]),
  ].join(" ")].join("\n");
}

/**
 * plan_research's next step as a runtime field, for an app that hands its model only the structured content (Claude
 * Code): whether to ask and end the turn, or go on, as the text says. ChatGPT's model reads the structured content
 * first, so an ask says here too that the person's allocation goes with person_answered true, and what replaces the
 * placeholder in you_decide_later_inputs (round 3 of 12 Nov 2026 on dev accounts, every account since 13 Nov 2026;
 * PERSON_ANSWER_DECLARED), and to put the question the menu named to the person (owner answer 296b, 13 Nov 2026);
 * and the stop for an allocation not used comes before everything else (allocationNotUsedStop). After that stop, and
 * before any ask, comes the correction for a research target that is not the registered one (TARGET_NOT_REGISTERED),
 * which a menu that would go on gets in place of its go-ahead. learnMode, as for planResearchText: a dev account's ask
 * also ends with learnModeLine and gets LEARN_MODE_REPLY beside STYLE_REPLY (owner answer 303a).
 */
export function planNextStep(result: ResearchPlanResult, learnMode?: boolean, chatGpt = false, plain = false, sourceMenu = false): string {
  const stop = allocationNotUsedStop(result);
  const notRegistered = result.target_matches_plain_answer === false;
  const first = (stop === undefined ? "" : `${stop} `) +
    (result.person_steered_problem === undefined ? "" : `${result.person_steered_problem} `) +
    (notRegistered ? `${TARGET_NOT_REGISTERED} ` : "");
  // Owner answer 413a: the claims no task covers, for an app that hands its model only the structured content; with
  // ChatGPT's task record, which is the answer's, they go in the answer too.
  const notOnPlan = claimsNotOnPlan(result.claims).length === 0 ? "" : ` ${chatGpt && result.next === "go_on" &&
    result.lane !== "light" ? NOT_ON_PLAN_STRUCTURED_IN_ANSWER : NOT_ON_PLAN_STRUCTURED}`;
  if (result.next === "ask") {
    // A menu with nothing recommended (detail only) gives "you decide" the text's own exit: an empty recommended
    // allocation counts as no answer, so the same menu would ask again (the review of 12 Nov 2026).
    // W45 (plain-guidance.ts): where ASKRIGOR_PLAIN_GUIDANCE holds, the same ask as the account's setting and the
    // protocol's rule, with the same message, the same hold on research and the same call for the answer.
    const opening = plain
      ? (result.go_ahead_may_answer === true ? `${GO_AHEAD_BEFORE_ASK_PLAIN} Otherwise: ` : "") +
        `The person's ${result.style} setting puts this menu to them before research. They have not answered yet. ` +
        `The message to them opens, in their language, with ${JSON.stringify(askOpening(result))}. ` +
        (result.steering_choice === undefined ? "" : "Their question (researchMenu.steering_choice) comes next. ") +
        "The numbered researchMenu.tasks follow with times, the recommendation and how to reply (task numbers and minutes " +
        'or "you decide"). The last line offers a change to guided, balanced or autonomous ' +
        `(currently ${result.style})` +
        (learnMode === undefined ? "." : `, followed in their language by: ${learnModeLine(learnMode, sourceMenu)}`) +
        notOnPlan + ` ${ASK_HOLDS_RESEARCH} plan_research takes `
      : (result.go_ahead_may_answer === true ? `${GO_AHEAD_BEFORE_ASK} Otherwise, ask` : "Ask") +
      " the person now and end your turn. Open your reply with, in their language: " +
      `${JSON.stringify(askOpening(result))} Then ` + (result.steering_choice === undefined ? ""
        : "put the question you named to them, in their language (researchMenu.steering_choice), and ") +
      "show researchMenu.tasks as a numbered list with their times, the recommendation and how to answer (task " +
      "numbers and minutes, or \"you decide\"), and end with one line saying they can change how often AskRigor " +
      `asks by saying guided, balanced or autonomous (theirs is ${result.style} now)` +
      (learnMode === undefined ? "." : `, and after it this line, in their language: ${learnModeLine(learnMode, sourceMenu)}`) +
      notOnPlan +
      " Make no research call and " +
      "don't call finalize_research until they " +
      "answer; then call action plan_research again with ";
    return first + opening + (result.claims === undefined ? ""
        : `the same ${SAME_MENU_WITH_CLAIMS}, and with `) + "their allocation and person_answered true inside " +
      "later_inputs.researchMenu " + (result.recommended.length === 0
        ? "or, for \"you decide\", do no more research: check the answer with finalize_research and give it."
        : !offersYouDecide(result) ? "(for \"you decide\", the recommended one)."
          : "(for \"you decide\", with you_decide_later_inputs as later_inputs, after replacing " +
            `${MENU_PLACEHOLDERS.person_answered} in person_answered: true once they have answered, false before).`) +
      " Send person_answered true only once they have answered this menu in a message of their own: " +
      `${PERSON_ANSWER_DECLARED}, and one sent without it is not used.` +
      (result.steering_choice === undefined ? "" : ` ${NAMED_ANSWER_STEERS}`) + ` ${STYLE_REPLY}` +
      (learnMode === undefined ? "" : ` ${sourceMenu ? LEARN_TOGGLE + "Omit person_reason for ordinary task allocations." : LEARN_MODE_REPLY}`) +
      (result.menu_changed === true || result.research_started === true ? ` ${registrationAfterSteering(sourceMenu)}` : "");
  }
  if (notRegistered) return first + NO_GO_AHEAD_YET;
  // Owner answer 302: a light look-up goes on with LIGHT_LOOKUP, in any style; the video hint only names an input
  // for a task already recommended and does not ask for another task.
  const videoClaims = videoClaimsGoAhead(result);
  const videoGuidance = videoClaims === undefined ? "" : ` ${videoClaims}`;
  if (result.lane === "light") return first + (videoClaims === undefined ? "" : `${videoClaims} `) +
    (sourceMenu ? LIGHT_ACTION + "For more research use the source correction instructions below." : LIGHT_LOOKUP) + notOnPlan;
  const discovery = discoveryGoAhead(result);
  return first + (result.style === "autonomous" && result.went_ahead !== "all"
    ? `Do the recommended tasks now; after about ${result.check_back_minutes} minutes of research, check what you ` +
      "have with finalize_research and give that answer" + (chatGpt ? "." :
        ", ending it with the open tasks as a numbered menu and the question whether to spend more time on them.")
    : "Do the recommended tasks now, in order, each within its minutes; then check the answer with finalize_research " +
      "and give it in this turn.") + videoGuidance +
    ` ${planPresentation(result, chatGpt, sourceMenu)} ${chatGpt ? CHATGPT_TASK_TIME_LIMIT : TASK_PROGRESS + TASK_TIME_LIMIT}` +
    // AskRigor#527: a recommended open discovery task, with the plan's own searches.
    (discovery === undefined ? "" : ` ${discovery}`) +
    notOnPlan + (result.claims === undefined ? "" : ` ${CLAIMS_ON_A_LATER_CALL}`);
}

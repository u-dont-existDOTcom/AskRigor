import { createHash } from "node:crypto";

import { z } from "zod";

/**
 * Changes to research, each behind a switch of its own (config.ts) and each tried on the owner's account before a release
 * (24 November 2026): the menu accounts for the plain answer's claims (owner answer 413a, claim-accounting.ts), HRP's core
 * handed over when the plain answer is registered (owner answer 412a, hrp-core.ts), and AskRigor's own plan reaching for
 * evidence one step away (promise P90, research-planner.ts); and since 28 November 2026 the full-protocol line, the
 * owner's "follow every step of AskRigor protocol precisely" said by AskRigor itself (the owner, 27 November 2026;
 * full-protocol.ts). A switch is off by default, trial for a dev account while its window has it on, dev for every dev
 * account, or on for every account. The indirect-evidence switch affects AskRigor's own planner, which runs for dev
 * accounts alone. Owner answer 416a also gates the closing comparison (closing-comparison.ts).
 *
 * The window is a test round's: the same question asked with the change and without it on one account, in whichever
 * order, with no other account and no setting changed. Like a pause of the planning call (owner answer 395b,
 * research-planner.ts), it is set through manage_research_access, ends by itself, is in this process's memory only, and
 * inspect says nothing of it, so the person's AI is not told of a test. It names its account by digest, never the key,
 * and holds the switch settings and two times; nothing of a question, and the window state is never persisted or restored.
 * Existing enabled account call/research records can retain the tool input and result, not a restorable window.
 * A missing optional setting is off.
 */
export const RESEARCH_SWITCH_MODES = ["off", "trial", "dev", "on"] as const;
export type ResearchSwitchMode = (typeof RESEARCH_SWITCH_MODES)[number];
export function researchSwitchMode(value: string | undefined): ResearchSwitchMode {
  const mode = value?.trim() ?? "";
  return (RESEARCH_SWITCH_MODES as readonly string[]).includes(mode) ? mode as ResearchSwitchMode : "off";
}

/** A dev-only feature reads its own switch only for an eligible account. */
export function devFeatureEnabled(eligible: boolean, enabled: () => boolean): boolean {
  return eligible && enabled();
}

/** Whether a switch holds for an account: its mode, whether it is a dev account, and whether its window has it on. */
export function switchHolds(mode: ResearchSwitchMode, devAccount: boolean, inTrial: boolean): boolean {
  // switch: claim-accounting, hrp-core, plan-indirect, full-protocol, closing-comparison, evidence-match, gemini-final-check, table-facts, health-declaration
  return mode === "on" || (devAccount && (mode === "dev" || (mode === "trial" && inTrial)));
}

/** The switches a window sets, with what each one does, as the window's own result names it. */
export const RESEARCH_TRIAL_SWITCHES = Object.freeze({
  claimAccounting: "the menu's accounting of the quick answer's claims",
  hrpCore: "HRP's core with the registration of the quick answer",
  indirectEvidence: "AskRigor's own plan reaching for evidence one step away",
  fullProtocol: "the full-protocol line in AskRigor's first result",
  closingComparison: "the closing comparison's count of what was read and the paper's sentence",
  geminiFinalCheck: "Gemini's final check",
  evidenceMatch: "the claim-level review of how the evidence fits",
  tableFacts: "checking printed percentages and calculating figures from AI-selected table cells",
  healthDeclaration: "the health-and-safety declaration with the planner's opening for any field",
});
export type ResearchTrialSwitch = keyof typeof RESEARCH_TRIAL_SWITCHES;
export type ResearchSwitchModes = Readonly<Record<ResearchTrialSwitch, ResearchSwitchMode> & {
  ownAiPlanner?: "off" | "trial" | "dev";
  panelAnswer?: "off" | "trial";
  pivotalReading?: "off" | "trial";
}>;
const SWITCH_NAMES = Object.keys(RESEARCH_TRIAL_SWITCHES) as ResearchTrialSwitch[];
/** One value for each switch, by its name. */
const eachSwitch = <T>(value: (name: ResearchTrialSwitch) => T): Record<ResearchTrialSwitch, T> =>
  Object.fromEntries(SWITCH_NAMES.map((name) => [name, value(name)])) as Record<ResearchTrialSwitch, T>;

/** The longest a window runs, from when it began, however often it is set again. */
export const RESEARCH_TRIAL_MAX_MINUTES = 120;

export const pivotalReadingPartsSchema = z.object({
  early: z.boolean().optional(),
  select: z.boolean().optional(),
  late: z.boolean().optional(),
}).strict();
export type PivotalReadingPart = keyof z.input<typeof pivotalReadingPartsSchema>;
export type PivotalReadingParts = z.input<typeof pivotalReadingPartsSchema>;
const pivotalParts = (parts?: PivotalReadingParts) => ({
  early: parts?.early === true, select: parts?.select === true, late: parts?.late === true,
});

export function pivotalReadingHolds(modes: ResearchSwitchModes, window: ResearchTrialWindow | undefined,
  devAccount: boolean, part: PivotalReadingPart): boolean {
  // switch: pivotal-reading
  return devAccount && modes.pivotalReading === "trial" && window?.pivotalReading?.[part] === true;
}

export const researchTrialInputSchema = z.object({
  claimAccounting: z.boolean(),
  hrpCore: z.boolean(),
  indirectEvidence: z.boolean(),
  fullProtocol: z.boolean().default(false),
  // Owner answer 416a: optional, so a window set as before it, with three settings, still opens; left out, it is off.
  closingComparison: z.boolean().optional(),
  // W185: an old client may still send this retired field; no window or result uses it.
  sameDepth: z.boolean().optional(),
  geminiFinalCheck: z.boolean().default(false),
  // Owner answer 482c: optional, so a window set without it still opens; left out, it is off.
  healthDeclaration: z.boolean().optional(),
  ownAiPlanner: z.boolean().optional(),
  evidenceMatch: z.boolean().default(false),
  // W48: optional, so a window set as before it still opens; left out, the table facts are off in the window.
  tableFacts: z.boolean().optional(),
  // Owner answer 497b (10 Dec 2026; plan-additions.ts): the own-AI arm with the paid planner's additions, the trial's third
  // arm. Optional, so every window set as before opens as before; left out, it is off.
  ownAiPlanAdditions: z.boolean().optional(),
  // Owner, 23 Dec 2026: the panel trial uses this same window, off when left out.
  panelAnswer: z.boolean().optional(),
  pivotalReading: pivotalReadingPartsSchema.optional(),
  minutes: z.number().int().min(0).max(RESEARCH_TRIAL_MAX_MINUTES),
}).strict();
export type ResearchTrialInput = z.input<typeof researchTrialInputSchema>;

/** An account's window while it runs: what it has on, and when it ends (milliseconds since the epoch). */
export type ResearchTrialWindow = Readonly<Record<ResearchTrialSwitch, boolean> & { until: number; ownAiPlanner?: boolean;
  ownAiPlanAdditions?: boolean; panelAnswer?: boolean; pivotalReading?: PivotalReadingParts }>;

export interface ResearchTrialWindows {
  /** Opens or changes an account's window, or ends it with 0 minutes; the window that then runs, if any. */
  set(accountKey: string, input: ResearchTrialInput): ResearchTrialWindow | undefined;
  /** The account's window while it runs. */
  window(accountKey: string): ResearchTrialWindow | undefined;
}

/** One process's windows. Setting one again while it runs keeps its start, so none passes two hours. */
export function createResearchTrialWindows(now: () => number = Date.now): ResearchTrialWindows {
  const windows = new Map<string, ResearchTrialWindow & { started: number }>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const digest = (accountKey: string): string => createHash("sha256").update(accountKey).digest("hex").slice(0, 16);
  const running = (account: string) => {
    const window = windows.get(account);
    return window !== undefined && window.until > now() ? window : undefined;
  };
  const shown = (window: ResearchTrialWindow): ResearchTrialWindow => {
    const switches = eachSwitch((name) => window[name] ?? false);
    return { ...switches, until: window.until,
      ...(window.ownAiPlanner === undefined ? {} : { ownAiPlanner: window.ownAiPlanner }),
      ...(window.ownAiPlanAdditions === undefined ? {} : { ownAiPlanAdditions: window.ownAiPlanAdditions }),
      ...(window.panelAnswer === undefined ? {} : { panelAnswer: window.panelAnswer }),
      ...(window.pivotalReading === undefined ? {} : { pivotalReading: pivotalParts(window.pivotalReading) }) };
  };
  return {
    set(accountKey, { minutes, ...settings }) {
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > RESEARCH_TRIAL_MAX_MINUTES) {
        throw new RangeError(`A test window is 0 to ${RESEARCH_TRIAL_MAX_MINUTES} whole minutes.`);
      }
      const account = digest(accountKey);
      const at = now();
      const kept = running(account);
      clearTimeout(timers.get(account));
      timers.delete(account);
      if (minutes === 0) {
        windows.delete(account);
        return undefined;
      }
      const started = kept?.started ?? at;
      const until = Math.min(at + minutes * 60_000, started + RESEARCH_TRIAL_MAX_MINUTES * 60_000);
      const switches = eachSwitch((name) => settings[name] ?? false);
      const window = { ...switches, until, started,
        ...(settings.ownAiPlanner === undefined ? {} : { ownAiPlanner: settings.ownAiPlanner }),
        ...(settings.ownAiPlanAdditions === undefined ? {} : { ownAiPlanAdditions: settings.ownAiPlanAdditions }),
        ...(settings.panelAnswer === undefined ? {} : { panelAnswer: settings.panelAnswer }),
        ...(settings.pivotalReading === undefined ? {} : { pivotalReading: pivotalParts(settings.pivotalReading) }) };
      windows.set(account, window);
      // It leaves memory when it ends, also when no later call comes to find it over.
      const forget = setTimeout(() => {
        if (windows.get(account) === window) { windows.delete(account); timers.delete(account); }
      }, Math.max(0, until - at) + 1);
      forget.unref?.();
      timers.set(account, forget);
      return shown(window);
    },
    window(accountKey) {
      const window = running(digest(accountKey));
      return window === undefined ? undefined : shown(window);
    },
  };
}

/** This process's windows: a restart clears them. */
export const researchTrialWindows: ResearchTrialWindows = createResearchTrialWindows();

/** Both the Gemini catalog and the signed-in account page use the account's current trial window. */
export function geminiFinalCheckForAccount(mode: ResearchSwitchMode, accountKey: string, devAccount: boolean): boolean {
  // switch: gemini-final-check
  return switchHolds(mode, devAccount, mode === "trial" && researchTrialWindows.window(accountKey)?.geminiFinalCheck === true);
}

/** A time as the window's texts give it: hours and minutes, UTC. */
const utcClock = (at: number): string => new Date(at).toISOString().slice(11, 16);

/** Whether the server lets a window decide anything: one of the switches is in mode trial. */
export const trialOffered = (modes: ResearchSwitchModes): boolean =>
  modes.ownAiPlanner === "trial" || modes.panelAnswer === "trial" || modes.pivotalReading === "trial" || SWITCH_NAMES.some((name) => modes[name] === "trial");

/**
 * Who plans for a dev account (W13; ASKRIGOR_OWN_AI_PLANNER, config.ts): in mode trial, the account's own window picks
 * one of the comparison's two arms, own_ai or paid, and with no window neither applies; in mode dev, the account's own
 * AI always plans, and no window changes that; in mode off, neither applies.
 */
export function ownAiPlannerTrial(
  modes: ResearchSwitchModes, window: ResearchTrialWindow | undefined,
): "paid" | "own_ai" | undefined {
  if (modes.ownAiPlanner === "dev") return "own_ai";
  if (modes.ownAiPlanner !== "trial" || window === undefined) return undefined;
  return window.ownAiPlanner === true ? "own_ai" : "paid";
}

/**
 * Owner answer 497b (plan-additions.ts): the trial's third arm, the own-AI arm with the paid planner's additions. It holds
 * only where the own-AI arm does and the account's own window also sets ownAiPlanAdditions; off by default.
 */
export function ownAiPlanAdditionsTrial(modes: ResearchSwitchModes, window: ResearchTrialWindow | undefined): boolean {
  // A window can outlive a mode change. Its paid additions never carry into dev.
  return modes.ownAiPlanner === "trial" && window?.ownAiPlanner === true && window.ownAiPlanAdditions === true;
}

/** What each switch comes to on this dev account now, in plain words: as the window has it, or as the server's setting does. */
function switchWords(modes: ResearchSwitchModes, window: ResearchTrialWindow | undefined): string {
  const shown = SWITCH_NAMES.filter((name) => (name !== "geminiFinalCheck" || modes[name] === "trial" ||
      // switch: checked-draft-panel-answer, gemini-final-check
      (modes.panelAnswer === "trial" && switchHolds(modes[name], true, false))) &&
      (name !== "evidenceMatch" || (modes[name] ?? "off") !== "off") &&
      (name !== "tableFacts" || (modes[name] ?? "off") !== "off"));
  const descriptions = shown.map((name) => {
    // switch: claim-accounting, hrp-core, plan-indirect, full-protocol, closing-comparison, evidence-match, gemini-final-check, table-facts, health-declaration
    const on = switchHolds(modes[name] ?? "off", true, window?.[name] === true);
    const why = modes[name] === "trial"
      ? window === undefined ? ", with no window" : ""
      : `, by this server's own setting (${modes[name]}), which a window does not change`;
    return `${RESEARCH_TRIAL_SWITCHES[name]} is ${on ? "on" : "off"}${why}`;
  });
  if (modes.ownAiPlanner === "trial") {
    descriptions.push("planning by your own AI is " + (ownAiPlannerTrial(modes, window) === "own_ai" ? "on" : "off"));
    // Said only when the window sets it, so a window of the first two arms reads as before.
    if (window?.ownAiPlanAdditions !== undefined) {
      descriptions.push("AskRigor's planner adding to your own AI's plan is " +
        (ownAiPlanAdditionsTrial(modes, window) ? "on" : "off"));
    }
  } else if (modes.ownAiPlanner === "dev") {
    descriptions.push("planning by your own AI is on, by this server's own setting (dev), which a window does not change");
  }
  if (modes.panelAnswer === "trial") {
    descriptions.push("giving the checked answer in the panel is " + (window?.panelAnswer === true ? "on" : "off"));
  }
  if (modes.pivotalReading === "trial") {
    const parts = pivotalParts(window?.pivotalReading);
    descriptions.push("pivotal study reading: " + Object.entries(parts).map(([part, on]) => part + " " + (on ? "on" : "off")).join(", "));
  }
  return descriptions.join("; ");
}

/** The result of set_research_trial, for the session that runs a test round. */
export function researchTrialText(modes: ResearchSwitchModes, window: ResearchTrialWindow | undefined): string {
  return window === undefined
    ? `No test window runs for this dev account now: ${switchWords(modes, undefined)}.`
    : `Test window for this dev account, for a test round, until ${utcClock(window.until)} UTC ` +
      `(${new Date(window.until).toISOString()}): ${switchWords(modes, window)}. The window ends by itself at that time; ` +
      "0 minutes ends it now, and a restart of AskRigor's server ends it too. Set again while it runs, it keeps its " +
      `start and ends at most ${RESEARCH_TRIAL_MAX_MINUTES} minutes after it. inspect says nothing of it. Each call goes ` +
      "by the window as it is when the call is made, so start each part of the round with inspect and a new registration." +
      (modes.panelAnswer === "trial" && window.panelAnswer === true
        ? " The checked-answer panel trial works only in ChatGPT with AskRigor's ordinary connector, whatever app opened " +
          "this window. Where no panel shows, ask for the full answer in chat. To turn just the panel trial off, ask in " +
          "chat and set the whole window again with panelAnswer false, or ask to end the window (0 minutes)."
        : "");
}

/** What set_research_trial's result carries: what holds on the account now, and until when the window runs. */
export function researchTrialState(modes: ResearchSwitchModes, window: ResearchTrialWindow | undefined) {
  const { geminiFinalCheck, evidenceMatch, tableFacts, ...switches } =
    // switch: claim-accounting, hrp-core, plan-indirect, full-protocol, closing-comparison, evidence-match, gemini-final-check, table-facts, health-declaration
    eachSwitch((name) => switchHolds(modes[name] ?? "off", true, window?.[name] === true));
  return {
    ...switches,
    ...(modes.geminiFinalCheck === "trial" || (modes.panelAnswer === "trial" && geminiFinalCheck) ? { geminiFinalCheck } : {}),
    // W48: the table facts are named only where the server has them in trial or dev.
    ...((modes.tableFacts ?? "off") !== "off" ? { tableFacts } : {}),
    ...(modes.ownAiPlanner === "trial" || modes.ownAiPlanner === "dev"
      ? { ownAiPlanner: ownAiPlannerTrial(modes, window) === "own_ai" } : {}),
    ...((modes.evidenceMatch ?? "off") !== "off" ? { evidenceMatch } : {}),
    ...(modes.ownAiPlanner === "trial" && window?.ownAiPlanAdditions !== undefined
      ? { ownAiPlanAdditions: ownAiPlanAdditionsTrial(modes, window) } : {}),
    ...(modes.panelAnswer === "trial" ? { panelAnswer: window?.panelAnswer === true } : {}),
    ...(modes.pivotalReading === "trial" ? { pivotalReading: pivotalParts(window?.pivotalReading) } : {}),
    until: window === undefined ? null : new Date(window.until).toISOString(),
  };
}

/** Why nothing was changed while no switch is in mode trial. */
export const TRIAL_OFF_NOTHING_CHANGED = "None of AskRigor's research switches is in trial mode on this server, " +
  "so a test window would change nothing; nothing was changed.";

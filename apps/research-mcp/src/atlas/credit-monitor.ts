import { readFileSync } from "node:fs";

import { GEMINI_VIDEO_DAILY_LIMIT_SECONDS } from "../gemini-video-ledger.js";
import { MONTHLY_AI_BUDGET_NANO_USD } from "../lessons/ai-budget.js";
import type { AtlasFeatureRow } from "./account-features.js";

/** Existing ledger's aggregate only; no account digests, paths, content or secrets escape the read. */
export type DailyLedgerReading = { state: "current"; usedUsd: number } | { state: "unknown" };

export function dailyLedgerReading(path: string | undefined, now: Date,
  read: (path: string) => string = (file) => readFileSync(file, "utf8")): DailyLedgerReading {
  if (!path?.trim()) return { state: "unknown" };
  let text: string;
  try { text = read(path.trim()); }
  catch (error) {
    // The planner and reviewer start at zero before their first state-file write.
    // A missing configured file is different from a read/permission failure.
    return error !== null && typeof error === "object" && "code" in error && error.code === "ENOENT"
      ? { state: "current", usedUsd: 0 } : { state: "unknown" };
  }
  try {
    // Read the fields common to the existing ledger and the account-ceiling-removal draft.
    // Account counts aren't needed for this monitor. Do not return or log them.
    const snapshot = JSON.parse(text) as { schema_version?: unknown; utc_day?: unknown; spent_usd?: unknown } | null;
    if (snapshot?.schema_version !== 1 || typeof snapshot.utc_day !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/u.test(snapshot.utc_day) ||
      new Date(snapshot.utc_day).toISOString().slice(0, 10) !== snapshot.utc_day ||
      snapshot.utc_day > now.toISOString().slice(0, 10) ||
      typeof snapshot.spent_usd !== "number" || !Number.isFinite(snapshot.spent_usd) || snapshot.spent_usd < 0) {
      return { state: "unknown" };
    }
    return { state: "current", usedUsd: snapshot.utc_day === now.toISOString().slice(0, 10) ? snapshot.spent_usd : 0 };
  } catch { return { state: "unknown" }; }
}

export type LocalAllowance = { state: "unknown" } |
  { state: "available" | "low" | "exhausted"; remaining: number; used: number };

/** Low means at least 80% of a local allowance used; no automatic action or provider-credit inference. */
export function localAllowance(cap: number, used: number | null): LocalAllowance {
  // All inputs are whole native units: nano-dollars or seconds. Compare the
  // integer remainder against one fifth of the cap, without a floating USD subtraction.
  if (!Number.isSafeInteger(cap) || cap < 0 || used === null || !Number.isSafeInteger(used) || used < 0) {
    return { state: "unknown" };
  }
  const remaining = Math.max(0, cap - used);
  return { state: remaining === 0 ? "exhausted" : remaining <= Math.floor(cap / 5) ? "low" : "available",
    remaining, used };
}

const nanoUsd = (amount: number) => Math.round(amount * 1e9);
function usd(amount: number): string {
  if (amount > 0 && amount < 10_000_000) return "less than $0.01";
  // Round only the displayed amount to the nearest cent, half up. The
  // allowance labels still use exact integer nano-dollars above.
  const cents = Math.floor(amount / 10_000_000) + (amount % 10_000_000 >= 5_000_000 ? 1 : 0);
  return "$" + Math.floor(cents / 100) + "." + String(cents % 100).padStart(2, "0");
}
function seconds(amount: number): string {
  const parts = [[Math.floor(amount / 3600), "hour"], [Math.floor(amount % 3600 / 60), "minute"],
    [amount % 60, "second"]] as const;
  return parts.filter(([n]) => n > 0).map(([n, label]) => n + " " + label + (n === 1 ? "" : "s")).join(" ") || "0 seconds";
}
const owner = "AskRigor’s owner, not individual research users.";
const unknown = "Provider balance unknown. Confirm the actual balance in the provider's account dashboard.";
const localUsd = "Today’s recorded spending, including money set aside for calls. Dollar amounts are rounded to cents. These numbers may be out of date. They are not a provider bill or credit balance.";

function row(id: string, name: string, forYou: string, whoPays: string, limit: string): AtlasFeatureRow {
  return { id: "credit-" + id, name, on: null, forYou, whoPays, limit };
}

type AllowanceWords = { text: string; hasAmounts: boolean };
const noAmounts = (text: string): AllowanceWords => ({ text, hasAmounts: false });

function allowanceWords(cap: number, used: number | null, unit: (n: number) => string): AllowanceWords {
  const status = localAllowance(cap, used);
  if (status.state === "unknown") return noAmounts("Unknown: AskRigor could not read its current usage.");
  const label = status.state[0]!.toUpperCase() + status.state.slice(1);
  return { text: label + ": " + unit(status.remaining) + " remaining; " + unit(status.used) + " used or reserved of " +
    unit(cap) + ".", hasAmounts: true };
}

function dailyWords(on: boolean, cap: number | null, reading: DailyLedgerReading): AllowanceWords {
  if (!on) return noAmounts("Off. No current spending allowance.");
  if (cap === 0) return noAmounts("No daily allowance configured; nothing can be spent.");
  if (cap === null || reading.state !== "current") return noAmounts("Unknown: AskRigor could not read today’s spending.");
  return allowanceWords(nanoUsd(cap), nanoUsd(reading.usedUsd), usd);
}

export interface CreditMonitorInputs {
  gemini: boolean;
  aiBudgetLeftNanoUsd: number | null;
  videoSecondsLeft: number | null;
  meaningJudge: { on: boolean; dailyCapUsd: number | null };
  researchPlanner: { on: boolean; dailyCapUsd: number | null };
  researchReviewer: { on: boolean; dailyCapUsd: number | null };
  youtube: boolean;
  ownerLibrary: boolean;
  redditReader: boolean;
}

/** Owner only, called on demand from the private account page. No network, payments, ledger mutations or new records. */
export function ownerCreditRowsFromEnv(input: CreditMonitorInputs, env: NodeJS.ProcessEnv, now: Date,
  read?: (path: string) => string): AtlasFeatureRow[] {
  const planner = input.researchPlanner;
  const plannerReading = planner.on ? dailyLedgerReading(env.ASKRIGOR_RESEARCH_PLANNER_STATE_FILE, now, read) :
    { state: "unknown" } as const;
  const reviewer = input.researchReviewer;
  const reviewerReading = reviewer.on && reviewer.dailyCapUsd !== 0
    ? dailyLedgerReading(env.ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE, now, read)
    : { state: "unknown" } as const;
  const withAmounts: AtlasFeatureRow[] = [];
  const withoutAmounts: AtlasFeatureRow[] = [];
  const localRow = (id: string, name: string, words: AllowanceWords, whoPays: string, limit: string) =>
    (words.hasAmounts ? withAmounts : withoutAmounts).push(row(id, name, words.text, whoPays, limit));
  localRow("planner", "Credits: research planner and dossier readings",
      dailyWords(planner.on, planner.dailyCapUsd, plannerReading), owner,
      localUsd + " Resets at midnight UTC. Extra planning and dossier privacy/conflict readings count toward the same limit.");
  localRow("reviewer", "Credits: independent draft review",
      !reviewer.on && env.ASKRIGOR_RESEARCH_REVIEWER === "on"
        ? noAmounts("The switch is on, but the reviewer is unavailable. Check its setup and the combined daily spending limits.")
        : dailyWords(reviewer.on, reviewer.dailyCapUsd, reviewerReading), owner,
      localUsd + " Resets at midnight UTC.");
  localRow("gemini-scout", "Quota: Gemini video scout",
      input.gemini ? allowanceWords(MONTHLY_AI_BUDGET_NANO_USD,
        input.aiBudgetLeftNanoUsd === null ? null : MONTHLY_AI_BUDGET_NANO_USD - input.aiBudgetLeftNanoUsd, usd) : noAmounts("Not set up with a Gemini key that has billing turned off."),
      "Free Gemini access shared by AskRigor users.",
      "AskRigor counts what these searches would cost if billed. Dollar amounts are rounded to cents. Its limit starts over at midnight UTC on the first of each month. Check Google AI Studio usage and limits.");
  localRow("gemini-video", "Quota: Gemini video reading",
      input.gemini ? allowanceWords(GEMINI_VIDEO_DAILY_LIMIT_SECONDS,
        input.videoSecondsLeft === null ? null : GEMINI_VIDEO_DAILY_LIMIT_SECONDS - input.videoSecondsLeft, seconds) : noAmounts("Not set up with a Gemini key that has billing turned off."),
      "Free Gemini access shared by AskRigor users.", "AskRigor’s daily video time limit starts over at midnight Pacific time. Check Google AI Studio usage and limits.");
  return [
    ...withAmounts, ...withoutAmounts,
    row("meaning-judge", "Credits: meaning judge",
      input.meaningJudge.on ? "Unknown: AskRigor cannot read the total spent today for this feature." : "Off.",
      owner, !input.meaningJudge.on ? "No current spending allowance while off." :
        input.meaningJudge.dailyCapUsd === null ? "Daily spending limit unknown." :
          "Daily spending limit: " + usd(nanoUsd(input.meaningJudge.dailyCapUsd)) +
          ". This is AskRigor’s configured limit, not the amount spent or a provider balance."),
    row("person-reader", "Credits: Atlas named-person reading",
      "Unknown: this page cannot read how much has been spent on named-person readings.", owner,
      "Money set aside for readings and final charges are recorded separately. This page cannot tell whether the feature is on or how much credit remains at the provider."),
    row("second-reader", "Credits: separate AI reader",
      env.ASKRIGOR_SECOND_READER === "on" ? "The switch is on, but this page cannot tell whether the reader can run or how much it has spent." : "Off.",
      owner, "Check billing and usage in the account of the configured AI provider; its daily limits are separate."),
    row("claude-provider", "Credits: Anthropic API provider", unknown, owner,
      "Check Billing and Usage in the Anthropic Console for the workspace that pays these bills. The credit at Anthropic is separate from AskRigor’s daily spending limits."),
    row("youtube", "Quota: YouTube API", input.youtube ? "Remaining YouTube quota unknown; check the YouTube Data API quotas in Google Cloud Console." : "Not set up here.", "Shared free quota.",
      "The YouTube search quota is separate from Gemini video time. It starts over at midnight Pacific time; check the Google Cloud Console quota page."),
    row("openalex", "Quota: OpenAlex", "Unknown: this page cannot read the OpenAlex credit allowance.", "Shared research access.",
      "Check usage and credits in the OpenAlex account; a refused request does not necessarily mean all credits are used."),
    row("infoaccess", "Quota: InfoAccess library", input.ownerLibrary ? "Unknown: this page cannot read the remaining free PDF allowance." : "Not configured here.",
      "Free PDF access only.", "Check your InfoAccess account or ask InfoAccess support for the remaining free retrieval allowance."),
    row("reddit", "Quota: Reddit reader", input.redditReader ? "Set up with request limits; this page cannot read how many requests are left." : "Not configured here.",
      "Shared Reddit access.", "Check the Reddit API account for access and rate limits; request limits are not paid credits."),
    row("venice", "Credits: Venice", "Provider balance unknown. AskRigor’s separate AI reader may use Venice.", "Owner of the Venice account.",
      "Check your Venice API account for daily credit and other ways you fund it. Venice and Anthropic credits are separate."),
  ];
}

import { readFileSync } from "node:fs";

import { GEMINI_VIDEO_DAILY_LIMIT_SECONDS } from "../gemini-video-ledger.js";
import { MONTHLY_AI_BUDGET_NANO_USD } from "../lessons/ai-budget.js";
import type { AtlasFeatureRow } from "./account-features.js";

/** Existing ledger's aggregate only; no account digests, paths, content or secrets escape the read. */
export type DailyLedgerReading = { state: "current"; usedUsd: number } | { state: "unknown" };

export function dailyLedgerReading(path: string | undefined, now: Date,
  read: (path: string) => string = (file) => readFileSync(file, "utf8")): DailyLedgerReading {
  if (!path?.trim()) return { state: "unknown" };
  try {
    // Read the fields common to the existing ledger and the account-ceiling-removal draft.
    // Account counts aren't needed for this monitor. Do not return or log them.
    const snapshot = JSON.parse(read(path.trim())) as { schema_version?: unknown; utc_day?: unknown; spent_usd?: unknown } | null;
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
  // Show fractional cents rather than round the used amount up to the cap.
  const whole = Math.floor(amount / 1e9);
  const fraction = String(amount % 1e9).padStart(9, "0").replace(/0+$/u, "").padEnd(2, "0");
  return "$" + whole + "." + fraction;
}
const seconds = (amount: number) => amount.toLocaleString("en-US") + " seconds";
const owner = "AskRigor owner; this is not a retail user balance.";
const unknown = "Provider balance unknown. Confirm the actual balance in the provider's account dashboard.";
const localUsd = "Current-day local accounting snapshot (including holds where recorded), which may lag; not a provider credit balance or bill.";

function row(id: string, name: string, forYou: string, whoPays: string, limit: string): AtlasFeatureRow {
  return { id: "credit-" + id, name, on: null, forYou, whoPays, limit };
}

type AllowanceWords = { text: string; hasAmounts: boolean };
const noAmounts = (text: string): AllowanceWords => ({ text, hasAmounts: false });

function allowanceWords(cap: number, used: number | null, unit: (n: number) => string): AllowanceWords {
  const status = localAllowance(cap, used);
  if (status.state === "unknown") return noAmounts("Unknown: no valid current local balance.");
  const label = status.state[0]!.toUpperCase() + status.state.slice(1);
  return { text: label + ": " + unit(status.remaining) + " remaining; " + unit(status.used) + " used or reserved of " +
    unit(cap) + ".", hasAmounts: true };
}

function dailyWords(on: boolean, cap: number | null, reading: DailyLedgerReading): AllowanceWords {
  if (!on) return noAmounts("Off according to current configuration; no current local allowance displayed.");
  if (cap === 0) return noAmounts("No daily allowance configured; nothing can be spent.");
  if (cap === null || reading.state !== "current") return noAmounts("Unknown: no valid current-day local aggregate.");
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
      localUsd + " Resets at 00:00 UTC; plan additions and dossier privacy/conflict readings share the same ledger.");
  localRow("reviewer", "Credits: independent draft review",
      dailyWords(reviewer.on, reviewer.dailyCapUsd, reviewerReading), owner,
      localUsd + " Resets at 00:00 UTC.");
  localRow("gemini-scout", "Quota: Gemini video scout",
      input.gemini ? allowanceWords(MONTHLY_AI_BUDGET_NANO_USD,
        input.aiBudgetLeftNanoUsd === null ? null : MONTHLY_AI_BUDGET_NANO_USD - input.aiBudgetLeftNanoUsd, usd) : noAmounts("Not configured for the unbilled route."),
      "Shared unbilled Gemini route, not purchased user dollars.",
      "Local priced-equivalent monthly allowance (00:00 UTC on the first day), not a provider invoice. Check Google AI Studio usage and limits.");
  localRow("gemini-video", "Quota: Gemini video reading",
      input.gemini ? allowanceWords(GEMINI_VIDEO_DAILY_LIMIT_SECONDS,
        input.videoSecondsLeft === null ? null : GEMINI_VIDEO_DAILY_LIMIT_SECONDS - input.videoSecondsLeft, seconds) : noAmounts("Not configured for the unbilled route."),
      "Shared unbilled Gemini route.", "Local daily video duration resets at midnight Pacific time. Check Google AI Studio usage and limits.");
  return [
    ...withAmounts, ...withoutAmounts,
    row("meaning-judge", "Credits: meaning judge",
      input.meaningJudge.on ? "Unknown: usage is process-local, so this page cannot read a cross-process balance." : "Off according to current configuration.",
      owner, (input.meaningJudge.dailyCapUsd === null ? "" : "Configured daily cap: " + usd(nanoUsd(input.meaningJudge.dailyCapUsd)) + ". ") +
      localUsd + " No reliable aggregate reader here."),
    row("person-reader", "Credits: Atlas named-person reading",
      "Unknown: the private database budget has no authorized balance reader on this page.", owner,
      "Reserved and settled costs are recorded separately. Do not infer the feature is active or its provider balance."),
    row("second-reader", "Credits: separate AI reader",
      env.ASKRIGOR_SECOND_READER === "on" ? "Switch on; effective configuration and usage unknown (usage is process-local)." : "Off according to current configuration.",
      owner, "Check billing and usage in the account of the configured AI provider; its daily limits are separate."),
    row("claude-provider", "Credits: Anthropic API provider", unknown, owner,
      "Check Billing and Usage in the Anthropic Console for the workspace that pays these bills. Monthly provider allowance is separate from daily feature limits."),
    row("youtube", "Quota: YouTube API", input.youtube ? "Remaining API units unknown; check the YouTube Data API quotas in Google Cloud Console." : "No key configured here.", "Shared free quota.",
      "Daily API units are distinct from Gemini video time. Reset at midnight Pacific time; check the Google Cloud Console quota page."),
    row("openalex", "Quota: OpenAlex", "Unknown: free keyed or IP-shared allowance is not read here.", "Shared research-source allowance.",
      "Check usage and credits in the OpenAlex account; a rate or quota refusal is not evidence of zero credits."),
    row("infoaccess", "Quota: InfoAccess library", input.ownerLibrary ? "Unknown: free PDF retrieval quota is not read here." : "Not configured here.",
      "Free PDF route only.", "Check your InfoAccess account or ask InfoAccess support for the remaining free retrieval allowance."),
    row("reddit", "Quota: Reddit reader", input.redditReader ? "Configured rate-limited access; no credit balance is read here." : "Not configured here.",
      "Shared rate-limited reader.", "Check the Reddit API account for access and rate limits; rate limits are not purchased USD credits."),
    row("venice", "Credits: Venice", "Provider balance unknown. Generic second reader may use Venice; the proposed dedicated route is separate.", "Account that owns the provider credit.",
      "Check your Venice API account for daily credit and other funding sources; don't pool them with Claude provider credit."),
  ];
}

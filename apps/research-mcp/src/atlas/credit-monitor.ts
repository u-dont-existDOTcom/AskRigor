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

function allowanceWords(cap: number, used: number | null, unit: (n: number) => string): string {
  const status = localAllowance(cap, used);
  if (status.state === "unknown") return "Unknown: no valid current local balance.";
  const label = status.state[0]!.toUpperCase() + status.state.slice(1);
  return label + ": " + unit(status.remaining) + " remaining; " + unit(status.used) + " used or reserved of " +
    unit(cap) + ".";
}

function dailyWords(on: boolean, cap: number | null, reading: DailyLedgerReading): string {
  if (!on) return "Off according to current configuration; no current local allowance displayed.";
  if (cap === null || reading.state !== "current") return "Unknown: no valid current-day local aggregate.";
  return allowanceWords(nanoUsd(cap), nanoUsd(reading.usedUsd), usd);
}

export interface CreditMonitorInputs {
  gemini: boolean;
  aiBudgetLeftNanoUsd: number | null;
  videoSecondsLeft: number | null;
  meaningJudge: { on: boolean; dailyCapUsd: number | null };
  researchPlanner: { on: boolean; dailyCapUsd: number | null };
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
  const reviewerOn = env.ASKRIGOR_RESEARCH_REVIEWER === "on";
  const reviewerConfiguredCap = Number(env.ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD ?? 3);
  const reviewerCap = Number.isFinite(reviewerConfiguredCap) && reviewerConfiguredCap >= 0 ? reviewerConfiguredCap : null;
  const reviewerReading = reviewerOn ? dailyLedgerReading(env.ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE, now, read) :
    { state: "unknown" } as const;
  return [
    row("claude-provider", "Credits: Anthropic API provider", unknown, owner,
      "Monthly provider allowance is separate from daily feature limits. Reconcile all charges to that workspace before topping up."),
    row("planner", "Credits: research planner and dossier readings",
      dailyWords(planner.on, planner.dailyCapUsd, plannerReading), owner,
      localUsd + " Resets at 00:00 UTC; plan additions and dossier privacy/conflict readings share the same ledger."),
    row("reviewer", "Credits: independent draft review",
      dailyWords(reviewerOn, reviewerCap, reviewerReading), owner,
      localUsd + " Resets at 00:00 UTC; The reviewer switch is on when a local reading is shown; its cap is not proof of effective route readiness."),
    row("meaning-judge", "Credits: meaning judge",
      input.meaningJudge.on ? "Unknown: usage is process-local, so this page cannot read a cross-process balance." : "Off according to current configuration.",
      owner, (input.meaningJudge.dailyCapUsd === null ? "" : "Configured daily cap: " + usd(nanoUsd(input.meaningJudge.dailyCapUsd)) + ". ") +
      localUsd + " No reliable aggregate reader here."),
    row("person-reader", "Credits: Atlas named-person reading",
      "Unknown: the private database budget has no authorized balance reader on this page.", owner,
      "Reserved and settled costs are recorded separately. Do not infer the feature is active or its provider balance."),
    row("second-reader", "Credits: separate AI reader",
      env.ASKRIGOR_SECOND_READER === "on" ? "Switch on; effective configuration and usage unknown (usage is process-local)." : "Off according to current configuration.",
      owner, "Its configured provider and daily limits are separate; check provider funding and invoices."),
    row("gemini-scout", "Quota: Gemini video scout",
      input.gemini ? allowanceWords(MONTHLY_AI_BUDGET_NANO_USD,
        input.aiBudgetLeftNanoUsd === null ? null : MONTHLY_AI_BUDGET_NANO_USD - input.aiBudgetLeftNanoUsd, usd) : "Not configured for the unbilled route.",
      "Shared unbilled Gemini route, not purchased user dollars.",
      "Local priced-equivalent monthly allowance (00:00 UTC on the first day), not a provider invoice. " + unknown),
    row("gemini-video", "Quota: Gemini video reading",
      input.gemini ? allowanceWords(GEMINI_VIDEO_DAILY_LIMIT_SECONDS,
        input.videoSecondsLeft === null ? null : GEMINI_VIDEO_DAILY_LIMIT_SECONDS - input.videoSecondsLeft, seconds) : "Not configured for the unbilled route.",
      "Shared unbilled Gemini route.", "Local daily video duration resets at midnight Pacific time. " + unknown),
    row("youtube", "Quota: YouTube API", input.youtube ? "Remaining API units unknown; consult the Google quota dashboard." : "No key configured here.", "Shared free quota.",
      "Daily API units are distinct from Gemini video time. Reset at midnight Pacific time; consult Google quota."),
    row("openalex", "Quota: OpenAlex", "Unknown: free keyed or IP-shared allowance is not read here.", "Shared research-source allowance.",
      "Track credits independently of model USD limits. A rate or quota refusal is not evidence of zero credits."),
    row("infoaccess", "Quota: InfoAccess library", input.ownerLibrary ? "Unknown: free PDF retrieval quota is not read here." : "Not configured here.",
      "Free PDF route only.", "Quota exhaustion does not authorize buying access or changing source-access rules."),
    row("reddit", "Quota: Reddit reader", input.redditReader ? "Configured rate-limited access; no credit balance is read here." : "Not configured here.",
      "Shared rate-limited reader.", "Rate limits are not purchased USD credits."),
    row("apify", "Credits: Apify", "External account; no AskRigor balance or execution route in this build.", "Account that owns the provider credit.",
      "The separate shadow advisory is decision-only. Check provider allowance before any independently approved sample."),
    row("venice", "Credits: Venice", "Provider balance unknown. Generic second reader may use Venice; the proposed dedicated route is separate.", "Account that owns the provider credit.",
      "Daily credit, DIEM and USD are different funding sources; don't pool them with Claude provider credit."),
    row("user-app", "Credits: AI apps and external research tools", "Unknown: these are separately owned subscriptions or tool allowances.",
      "The account owner of each app or integration.", "Check those apps' own billing/settings. AskRigor does not have their balances or authorize using their credentials."),
    row("development", "Credits: development and evaluation services", "Not measured by the product dashboard.",
      "Operator's development accounts, not research users.", "Runner subscriptions, evaluation API accounts, repository/review tools and hosting require separate operator inventory."),
    row("user-balance", "Credits: AskRigor user purchases", "Not available yet: no retail credit wallet or checkout on this build.",
      "Users would pay only for approved optional extras.", "Account-bound balance, receipts and website top-ups need separate payment and privacy review. Support donations are not research credits."),
  ];
}

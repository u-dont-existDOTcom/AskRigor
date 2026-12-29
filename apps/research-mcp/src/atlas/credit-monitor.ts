import { readOpenAlexCreditSnapshot } from "./openalex-credit-snapshot.js";
import { dossierPrivacyReadingFromEnv } from "../config.js";
import { GEMINI_VIDEO_DAILY_LIMIT_SECONDS } from "../gemini-video-ledger.js";
import { MONTHLY_AI_BUDGET_NANO_USD } from "../lessons/ai-budget.js";
import type { AtlasFeatureRow } from "./account-features.js";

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
const CENT_NANO_USD = 10_000_000;
const subCent = (amount: number) => amount > 0 && amount < CENT_NANO_USD;
const roundedCents = (amount: number) => Math.floor(amount / CENT_NANO_USD) +
  (amount % CENT_NANO_USD >= CENT_NANO_USD / 2 ? 1 : 0);
const formatCents = (cents: number) => "$" + Math.floor(cents / 100) + "." + String(cents % 100).padStart(2, "0");
function usd(amount: number): string {
  return subCent(amount) ? "less than $0.01" : formatCents(roundedCents(amount));
}
function usdRemaining(cap: number, used: number, remaining: number): string {
  // Keep true zero and positive sub-cent values distinct. Otherwise, use the
  // difference of the displayed cent values, not a second independent rounding.
  return remaining === 0 || subCent(remaining) || subCent(used)
    ? usd(remaining) : formatCents(roundedCents(cap) - roundedCents(used));
}
function seconds(amount: number): string {
  const parts = [[Math.floor(amount / 3600), "hour"], [Math.floor(amount % 3600 / 60), "minute"],
    [amount % 60, "second"]] as const;
  return parts.filter(([n]) => n > 0).map(([n, label]) => n + " " + label + (n === 1 ? "" : "s")).join(" ") || "0 seconds";
}
const owner = "AskRigor’s owner, not individual research users.";
const unknown = "Provider balance unknown. Confirm the actual balance in the provider’s account dashboard.";
const geminiUnavailable = "Gemini is unavailable here. Check the key, the no-billing declaration and the reading receipt setup.";
const localUsd = "Today’s spending recorded by the running feature, including money set aside for calls. Dollar amounts are rounded to cents; when all are shown as dollar figures, the displayed remainder is the limit minus the displayed usage (never below zero). A restart can lose unsaved counts. These are not a provider bill or credit balance.";

function row(id: string, name: string, forYou: string, whoPays: string, limit: string): AtlasFeatureRow {
  return { id: "credit-" + id, name, on: null, forYou, whoPays, limit };
}

type AllowanceWords = { text: string; hasAmounts: boolean };
const noAmounts = (text: string): AllowanceWords => ({ text, hasAmounts: false });

function allowanceWords(cap: number, used: number | null, unit: "usd" | "seconds"): AllowanceWords {
  const status = localAllowance(cap, used);
  if (status.state === "unknown") return noAmounts("Unknown: AskRigor could not read its current usage.");
  const label = status.state[0]!.toUpperCase() + status.state.slice(1);
  const format = unit === "usd" ? usd : seconds;
  const remaining = unit === "usd" ? usdRemaining(cap, status.used, status.remaining) : format(status.remaining);
  return { text: label + ": " + remaining + " remaining; " + format(status.used) + " used or reserved of " +
    format(cap) + ".", hasAmounts: true };
}

function dailyWords(feature: "planner" | "reviewer", switchOn: boolean, on: boolean,
  cap: number | null, usedUsd: number | null): AllowanceWords {
  if (!on) return noAmounts(switchOn
    ? "The switch is on, but the " + feature + " is unavailable. Check its setup and the combined daily spending limits."
    : "Off. No current spending allowance.");
  if (cap === 0) return noAmounts("No daily allowance configured; nothing can be spent.");
  if (cap === null || usedUsd === null) return noAmounts("Unknown: AskRigor could not read today’s spending.");
  return allowanceWords(nanoUsd(cap), nanoUsd(usedUsd), "usd");
}

export interface CreditMonitorInputs {
  gemini: boolean;
  aiBudgetLeftNanoUsd: number | null;
  videoSecondsLeft: number | null;
  meaningJudge: { on: boolean; dailyCapUsd: number | null };
  researchPlanner: { on: boolean; dailyCapUsd: number | null; usedUsd: number | null };
  researchReviewer: { on: boolean; dailyCapUsd: number | null; usedUsd: number | null };
  youtube: boolean;
  ownerLibrary: boolean;
  redditReader: boolean;
}

/** Owner only, called on demand from the private account page. No network, payments, ledger mutations or new records. */
export function ownerCreditRowsFromEnv(input: CreditMonitorInputs, env: NodeJS.ProcessEnv): AtlasFeatureRow[] {
  const openAlex = readOpenAlexCreditSnapshot(env.ASKRIGOR_OPENALEX_CREDIT_SNAPSHOT_PATH);
  const openAlexWords = openAlex
    ? usd(nanoUsd(openAlex.daily_remaining_usd)) + " remaining; " +
      usd(nanoUsd(openAlex.daily_used_usd)) + " used of " + usd(nanoUsd(openAlex.daily_limit_usd)) +
      " today. Prepaid remaining: " + (openAlex.prepaid_remaining_usd === null ? "unknown" : usd(nanoUsd(openAlex.prepaid_remaining_usd))) +
      ". Observed " + openAlex.observed_at + "; provider reset " + openAlex.reset_at + "."
    : "Unknown: no fresh, valid OpenAlex provider snapshot.";
  const planner = input.researchPlanner;
  const reviewer = input.researchReviewer;
  const withAmounts: AtlasFeatureRow[] = [];
  const withoutAmounts: AtlasFeatureRow[] = [];
  // One decision controls both the placement and descriptions of displayed amounts.
  const localRow = (id: string, name: string, words: AllowanceWords, whoPays: string, limit: string,
    amountNote = "") => {
    if (words.hasAmounts) withAmounts.push(row(id, name, words.text, whoPays,
      amountNote ? amountNote + " " + limit : limit));
    else withoutAmounts.push(row(id, name, words.text, whoPays, limit));
  };
  localRow("planner", "Credits: research planner and dossier readings",
      dailyWords("planner", env.ASKRIGOR_RESEARCH_PLANNER === "on" ||
        dossierPrivacyReadingFromEnv(env.ASKRIGOR_DOSSIER_PRIVACY_READING ?? ""), planner.on, planner.dailyCapUsd, planner.usedUsd), owner,
      "The daily limit resets at midnight UTC. Extra planning and dossier privacy/conflict readings count toward the same limit.", localUsd);
  localRow("reviewer", "Credits: independent draft review",
      dailyWords("reviewer", env.ASKRIGOR_RESEARCH_REVIEWER === "on", reviewer.on, reviewer.dailyCapUsd, reviewer.usedUsd), owner,
      "The daily limit resets at midnight UTC.", localUsd);
  localRow("gemini-scout", "Quota: Gemini video scout",
      input.gemini ? allowanceWords(MONTHLY_AI_BUDGET_NANO_USD,
        input.aiBudgetLeftNanoUsd === null ? null : MONTHLY_AI_BUDGET_NANO_USD - input.aiBudgetLeftNanoUsd, "usd") : noAmounts(geminiUnavailable),
      "Free Gemini access shared by AskRigor users.",
      "AskRigor’s local limit starts over at midnight UTC on the first of each month. Check Google AI Studio usage and limits.",
      "AskRigor counts what these searches would cost if billed. Dollar amounts are rounded to cents; when all are shown as dollar figures, the displayed remainder is the limit minus the displayed usage (never below zero).");
  localRow("gemini-video", "Quota: Gemini video reading",
      input.gemini ? allowanceWords(GEMINI_VIDEO_DAILY_LIMIT_SECONDS,
        input.videoSecondsLeft === null ? null : GEMINI_VIDEO_DAILY_LIMIT_SECONDS - input.videoSecondsLeft, "seconds") : noAmounts(geminiUnavailable),
      "Free Gemini access shared by AskRigor users.", "AskRigor’s daily video time limit starts over at midnight Pacific time. Check Google AI Studio usage and limits.");
  return [
    ...withAmounts, ...withoutAmounts,
    row("meaning-judge", "Credits: meaning judge",
      !input.meaningJudge.on ? "Off." : input.meaningJudge.dailyCapUsd === 0
        ? "No daily allowance configured; nothing can be spent."
        : "Unknown: AskRigor cannot read the total spent today for this feature.",
      owner, !input.meaningJudge.on ? "No current spending allowance while off." :
        input.meaningJudge.dailyCapUsd === 0 ? "No daily spending allowance configured." :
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
    row("openalex", "Quota: OpenAlex", openAlexWords, "Shared provider account; not an individual AskRigor credit balance.",
      "The provider allowance resets at the displayed UTC time. Linked free non-developer accounts are intended to receive five archive attempts per UTC day; the shared legacy credential cannot identify individual users yet. Developers have no AskRigor archive-attempt cap. Purchased-credit settlement is not active."),
    row("infoaccess", "Quota: InfoAccess library", input.ownerLibrary ? "Unknown: this page cannot read the remaining free PDF allowance." : "Not configured here.",
      "Free PDF access only.", "Check your InfoAccess account or ask InfoAccess support for the remaining free retrieval allowance."),
    row("reddit", "Quota: Reddit reader", input.redditReader ? "Set up with request limits; this page cannot read how many requests are left." : "Not configured here.",
      "Shared Reddit access.", "Check the Reddit API account for access and rate limits; request limits are not paid credits."),
    row("venice", "Credits: Venice", "Provider balance unknown. AskRigor’s separate AI reader may use Venice.", "Owner of the Venice account.",
      "Check your Venice API account for daily credit and other ways you fund it. Venice and Anthropic credits are separate."),
  ];
}

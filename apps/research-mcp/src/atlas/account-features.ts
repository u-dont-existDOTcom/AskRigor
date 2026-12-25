import { readFileSync } from "node:fs";
import { ownerCreditRowsFromEnv } from "./credit-monitor.js";

import type {
  ActiveResearchAccount,
  ResearchAccessView,
  ResearchContributorAccessService,
  ResearchUseNoticeAcceptance,
} from "@askrigor/evidence-repository";

import {
  GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD,
  geminiKeyDeclaredUnbilled,
  geminiScoutBudgetLeftNanoUsd,
} from "../actions/gemini-scout-route.js";
import { findingsLibraryEnabledFromEnv, ownAiPlannerModeFromEnv } from "../config.js";
import { GEMINI_VIDEO_DAILY_LIMIT_SECONDS, productionGeminiVideoLedger } from "../gemini-video-ledger.js";
import { GEMINI_VIDEO_MAX_SECONDS } from "../gemini-video-tool.js";
import { infoAccessClientFromEnv } from "../infoaccess-client.js";
import { MONTHLY_AI_BUDGET_NANO_USD } from "../lessons/ai-budget.js";
import { DAILY_ATTEMPT_LIMIT, HOURLY_ATTEMPT_LIMIT } from "../lessons/rate-limit.js";
import { createMeaningJudge, meaningJudgeFromEnv } from "../meaning-judge.js";
import { createResearchPlanner, researchPlannerFromEnv } from "../research-planner.js";
import { redditReaderFromEnv, SEARCH_PAGE_SIZE } from "../reddit-reader-client.js";
import { isDevAccount } from "../research-contributor-access-tool.js";
import { PLAIN_ANSWER_LIMITS } from "../research-finalization-gate.js";
import { researchReceiptSecretFromEnv } from "../research-receipts.js";
import { createResearchReviewer, researchReviewerFromEnv, OWNER_DAILY_CEILING_WITH_REVIEW_USD } from "../research-reviewer.js";
import { createSecondReader, secondReaderDailyCapUsd, secondReaderEnabled } from "../second-reader.js";
import { SHARED_ANSWER_DAILY_LIMIT, SHARED_ANSWER_RETENTION_DAYS, sharedAnswersFromEnv } from "../shared-answers.js";

/**
 * The signed-in person's AskRigor features on the Atlas account page (owner, 5 Nov 2026: "i should be able to see all
 * of the features i'm using on the askrigor accounts page"): for each feature, whether it is on for their account, who
 * pays for it and its limit. Their research account is read as manage_research_access's inspect reads it, by the
 * account key their session carries, through the access role the connector uses; the server's features come from its
 * settings, never a secret's value, and from its two usage ledgers, read without writing. Nothing is kept or logged,
 * and nothing about any other account is read.
 */

/** The server's features, as its settings and usage ledgers stand. */
export interface AtlasServerFeatures {
  /** AskRigor's Reddit reader is set up; public forum pages need nothing. */
  redditReader: boolean;
  /** The YouTube Data API key is set. */
  youtube: boolean;
  /** Gemini runs: its key is set and declared to have no billing, with the secret that signs its continuations. */
  gemini: boolean;
  /** What is left of this UTC month's AI budget, in nano-USD; null when it cannot be read. */
  aiBudgetLeftNanoUsd: number | null;
  /** The seconds of video Gemini may still read today, Pacific time; null when they cannot be read. */
  videoSecondsLeft: number | null;
  /**
   * ASKRIGOR_OWN_AI_PLANNER dev (config.ts): a dev account's own AI makes its research plan and its final check's AI
   * readings. Its rows then describe that, in place of the meaning judge and AskRigor's own plan.
   */
  callerOwnedAi: boolean;
  /** The meaning judge (owner answer 221), and its daily cap in USD while it is on. */
  meaningJudge: { on: boolean; dailyCapUsd: number | null };
  /** AskRigor's own planning call (owner answer 298b), with its daily cap in USD while on; no per-account ceiling. */
  researchPlanner: { on: boolean; dailyCapUsd: number | null };
  /** Remaining paid server readings, where configured. */
  researchReviewer?: { on: boolean; dailyCapUsd: number | null };
  secondReader?: { on: boolean; dailyCapUsd: number | null };
  /** The owner's library (InfoAccess) is set up. */
  ownerLibrary: boolean;
  /** Shared answers (owner answer 200a) are kept. */
  sharedAnswers: boolean;
  /** The findings library is open. */
  findingsLibrary: boolean;
  /**
   * What AskRigor has only for the owner's dev accounts: the gates sentence of each entry of the switch registry
   * (docs/switches.json) whose who is dev, in its order. Null or absent when the list is unavailable.
   */
  devOnlyFeatures?: readonly string[] | null;
  /** Owner-only read-only credit inventory; never included in ordinary-account results. */
  ownerCreditRows?: readonly AtlasFeatureRow[];
}

/** The signed-in person's research account, as inspect reports it, with its own switches. */
export interface AtlasResearchAccount {
  status: ResearchAccessView["status"];
  mode: ResearchAccessView["mode"];
  /** The current free-use notice, as inspect reports it. */
  noticeVersion: string;
  /** An active free account's yes, as inspect reports it: the notice it holds, and how it was accepted. */
  acceptance?: ResearchUseNoticeAcceptance;
  /** An active account's switches; null when it is not active, or its paid private entitlement lapsed. */
  settings: Pick<ActiveResearchAccount, "plainAnswerNote" | "detailedLessonReports" | "findingsSave"> | null;
  /** A paid private account whose entitlement is no longer active: inspect still says active, the research tools refuse. */
  entitlementLapsed: boolean;
  /** One of the dev accounts the server's settings list (ASKRIGOR_DEV_ACCOUNT_KEYS). */
  devAccount: boolean;
  /** AskRigor's owner, the subject the owner review admits (ASKRIGOR_OAUTH_ALLOWED_SUBJECT). */
  owner: boolean;
  /**
   * Owner answer 395b (21 Nov 2026): when a test round's pause of this account's planning call ends, while one runs.
   * The account page says so, as inspect does not (every AI reads inspect before research).
   */
  plannerPausedUntil?: number;
}

export interface AtlasFeatureRow {
  /** The feature's anchor on the page, after feature-. */
  id: string;
  name: string;
  /** Whether it is on for this account, or null for the eligibility list. */
  on: boolean | null;
  forYou: string;
  /** A list the For you line ends with, one item each; most rows have none. */
  items?: readonly string[];
  whoPays: string;
  limit: string;
}

export type AtlasAccountFeatures =
  | { state: "shown"; rows: AtlasFeatureRow[] }
  // A session sealed before sessions carried the account key: signing in again shows the features.
  | { state: "sign-in-again" }
  // The research account or the server's features could not be read just now.
  | { state: "unavailable" };

/** What the account page reads the features with. */
export interface AtlasFeaturesRuntime {
  /** The research access service's reads by account key: the connector's own, through the same access role. */
  research: Pick<ResearchContributorAccessService, "inspectByAccountKey" | "activeAccountByKey">;
  /** The server's features, read for each page. */
  server: (includeOwnerCredits?: boolean, now?: Date) => Promise<AtlasServerFeatures>;
  /** The research account keys of AskRigor's owner, derived once from the owner's subjects. */
  ownerAccountKeys: ReadonlySet<string>;
  /** The dev accounts' references, as the connector reads them. */
  devAccountKeys: () => ReadonlySet<string>;
  /** When a test round's pause of an account's planning call ends (owner answer 395b); the process's planner by default. */
  plannerPausedUntil?: (accountKey: string) => number | undefined;
}

/** When a test round's pause of this account's planning call ends (owner answer 395b): the process's own planner's. */
function plannerPausedUntilFromEnv(accountKey: string): number | undefined {
  if (ownAiPlannerModeFromEnv() === "dev") return undefined;
  const judge = meaningJudgeFromEnv();
  return researchPlannerFromEnv(judge.enabled ? judge.dailyCapUsd : undefined).pausedUntil?.(accountKey);
}

/**
 * The features of the account a session carries: none to show for a session without an account key, and a plain
 * refusal when its research account or the server's features cannot be read, so the page itself never fails.
 */
export async function loadAtlasAccountFeatures(runtime: AtlasFeaturesRuntime, accountKey: string | null, now: Date):
  Promise<AtlasAccountFeatures> {
  if (accountKey === null) return { state: "sign-in-again" };
  try {
    const [account, server] = await Promise.all([researchAccountOf(runtime, accountKey),
      runtime.server(runtime.ownerAccountKeys.has(accountKey), now)]);
    return { state: "shown", rows: atlasFeatureRows(account, server, now) };
  } catch {
    return { state: "unavailable" };
  }
}

async function researchAccountOf(runtime: AtlasFeaturesRuntime, accountKey: string): Promise<AtlasResearchAccount> {
  const access = await runtime.research.inspectByAccountKey(accountKey);
  let settings: AtlasResearchAccount["settings"] = null;
  let entitlementLapsed = false;
  // An active account's switches, read as inspect reads them; inspect does not check a paid entitlement, which the
  // research tools do, so a lapsed one shows here as off.
  if (access.status === "ACTIVE" && access.mode !== null) {
    try {
      const { plainAnswerNote, detailedLessonReports, findingsSave } = await runtime.research.activeAccountByKey(accountKey);
      settings = { plainAnswerNote, detailedLessonReports, findingsSave };
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code !== "PAID_PRIVATE_ENTITLEMENT_REQUIRED") throw error;
      entitlementLapsed = true;
    }
  }
  // switch: research-planner, meaning-judge, planner-pause, findings-save-off, own-ai-planner
  const devAccount = isDevAccount(accountKey, runtime.devAccountKeys());
  // A pause that cannot be read is none: the page never fails for it.
  let plannerPausedUntil: number | undefined;
  try {
    // switch: planner-pause
    plannerPausedUntil = devAccount ? (runtime.plannerPausedUntil ?? plannerPausedUntilFromEnv)(accountKey) : undefined;
  } catch { plannerPausedUntil = undefined; }
  return {
    status: access.status,
    mode: access.mode,
    noticeVersion: access.noticeVersion,
    ...(access.acceptance === undefined ? {} : { acceptance: access.acceptance }),
    settings,
    entitlementLapsed,
    devAccount,
    owner: runtime.ownerAccountKeys.has(accountKey),
    ...(plannerPausedUntil === undefined ? {} : { plannerPausedUntil }),
  };
}

// Words -----------------------------------------------------------------------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NEEDS_ACCESS = "It needs research access, above.";
/**
 * What caller-owned readings (ASKRIGOR_OWN_AI_PLANNER dev) mean inside the apps, in plain words (draft #650's fix round,
 * point 5). The same sentences are in docs/privacy-data-map.md.
 */
export const CALLER_READINGS_IN_APPS = "In ChatGPT or Claude with the plugin, the server cannot reach a command-line AI " +
  "on the owner's laptop. There, \"caller-owned readings\" means the AI that wrote the draft also reviews it, and " +
  "AskRigor's own reviewer, second reading and meaning judge no longer run on developer accounts. In Gemini, AskRigor's " +
  "own readings run as before.";
const NOT_SET_UP = "Not set up on this server.";
const GEMINI_OFF = "Not set up on this server: AskRigor runs Gemini only on a key with no billing.";
const GEMINI_PAYS = "No one: AskRigor runs Gemini only on a key with no billing.";
const PAID_PAYS = "Your paid private entitlement covers it. AskRigor doesn't sell one online yet.";
const DEV_ONLY = "These features are reserved for the owner's dev accounts; each runs only while its own server " +
  "setting is on, and several are off.";

/** A whole number with its thousands separated, as 1,500. */
const count = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/gu, ",");

/** An amount in USD, as $50 or $2.50. */
const dollars = (usd: number) => `$${Number.isInteger(usd) ? count(usd) : usd.toFixed(2)}`;
const nanoDollars = (nanoUsd: number) => dollars(nanoUsd / 1_000_000_000);

const hours = (seconds: number) => `${seconds / 3_600} hour${seconds === 3_600 ? "" : "s"}`;

/** The free-use notice as its version reads, free-contributor-v4-2026-10-25: "version 4, of 25 Oct 2026". */
export function noticeWords(version: string): string {
  const match = /^free-contributor-v(\d+)-(\d{4})-(\d{2})-(\d{2})$/u.exec(version);
  const month = match === null ? undefined : MONTHS[Number(match[3]) - 1];
  return match === null || month === undefined ? "the current version"
    : `version ${match[1]}, of ${Number(match[4])} ${month} ${match[2]}`;
}

/** The first day of the next UTC month, when the AI budget starts again. */
function nextMonth(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return `1 ${MONTHS[next.getUTCMonth()]} ${next.getUTCFullYear()}`;
}

/**
 * The notice an active free account holds, in words, exactly as it was accepted (the owner, 6 Nov 2026): by the person,
 * or for the owner's own login by the owner's standing instruction; and whether that yes carries forward to a newer
 * notice that changed only in wording.
 */
function acceptedNotice(account: AtlasResearchAccount): string {
  const acceptance = account.acceptance;
  if (acceptance === undefined) return `under the free-use notice you accepted: ${noticeWords(account.noticeVersion)}.`;
  const held = acceptance.acceptedBy === "OWNER_STANDING_INSTRUCTION_2026_11_06"
    ? `under the free-use notice ${noticeWords(acceptance.noticeVersion)}, accepted for you by your standing instruction ` +
      "of 6 Nov 2026."
    : acceptance.acceptedBy === null
      // A row a hold or restore script, or an image from before migration 0031, last wrote: how isn't known.
      ? `under the free-use notice ${noticeWords(acceptance.noticeVersion)}. How it was accepted wasn't recorded.`
      : `under the free-use notice you accepted: ${noticeWords(acceptance.noticeVersion)}.`;
  return acceptance.current === "carried_forward"
    ? `${held} The notice has changed only in wording since, so your yes carries forward to ` +
      `${noticeWords(account.noticeVersion)}.`
    : held;
}

function researchAccess(account: AtlasResearchAccount): Pick<AtlasFeatureRow, "on" | "forYou" | "whoPays"> {
  const notice = noticeWords(account.noticeVersion);
  if (account.settings !== null && account.mode === "FREE_CONTRIBUTOR") {
    return {
      on: true,
      forYou: `Free contributor use, ${acceptedNotice(account)}`,
      whoPays: "No one pays money: free use is reciprocal. What AskRigor learns from your research is saved for its " +
        "research library" +
        // switch: developer-findings-review
        (account.devAccount
          ? "; your developer findings stay in the private review queue until a supervisor accepts or edits them."
          : ", and your findings cards are published in the Atlas."),
    };
  }
  if (account.settings !== null) {
    return {
      on: true,
      forYou: "Paid private use: AskRigor saves research findings or lesson feedback only when you accept saving them, " +
        "answer by answer.",
      whoPays: PAID_PAYS,
    };
  }
  if (account.entitlementLapsed) {
    return {
      on: false,
      forYou: "Your paid private entitlement is no longer active, so AskRigor's research tools don't run for you. Your AI " +
        "app can offer you free contributor use instead.",
      whoPays: PAID_PAYS,
    };
  }
  return {
    on: false,
    forYou: account.status === "REVOKED"
      ? `You turned research access off. Before you research again, your AI app asks you to choose free contributor ` +
        `use, under the free-use notice (${notice}), or paid private use.`
      : `Not chosen yet, or AskRigor's free-use notice now collects or publishes more than the one you accepted. ` +
        "Before research, your AI app " +
        `shows you the current notice (${notice}) and asks you to choose free contributor use or paid private use.`,
    whoPays: "Free contributor use costs nothing: it is reciprocal. Paid private use needs a paid private entitlement, " +
      "which AskRigor doesn't sell online yet.",
  };
}

function findingsCards(account: AtlasResearchAccount, server: AtlasServerFeatures): Pick<AtlasFeatureRow, "on" | "forYou"> {
  const settings = account.settings;
  if (!server.findingsLibrary) {
    return { on: false, forYou: "AskRigor's findings library is closed on this server, so no findings card is saved." };
  }
  if (settings === null) return { on: false, forYou: NEEDS_ACCESS };
  if (account.mode === "PAID_PRIVATE") {
    return { on: true, forYou: "Only with your yes: after the final check, your AI asks you before an answer's findings " +
      "card is saved." };
  }
  return settings.findingsSave
    ? { on: true, forYou: "The final check saves the findings card of each finished answer whose findings would help " +
      "other people" +
        // switch: developer-findings-review
        (account.devAccount
        ? ". Your developer findings stay in the private review queue until a supervisor accepts or edits them. " +
          // switch: findings-save-off
          "As one of the owner's dev accounts, yours can have your AI turn this off, for regression runs."
        : ", and the Atlas publishes it as soon as it is saved, marked “Not checked by supervisors yet” until " +
          "AskRigor's owner reviews it. Only the owner's dev accounts can turn this off.") }
    : { on: false, forYou: "Turned off for your account, for regression runs: the final check still checks each " +
      // switch: findings-save-off
      "findings card, but saves none. " + (account.devAccount ? "Your AI can turn it back on."
        : "Ask AskRigor's owner to turn it back on.") };
}

/** On when the server has it and the account has research access; otherwise why not. */
function available(set: boolean, usable: boolean, on: string, off = NOT_SET_UP): Pick<AtlasFeatureRow, "on" | "forYou"> {
  return !set ? { on: false, forYou: off } : usable ? { on: true, forYou: on } : { on: false, forYou: NEEDS_ACCESS };
}

/** The account's features as they stand: its own switches first, then the server's features, each for this account. */
export function atlasFeatureRows(account: AtlasResearchAccount, server: AtlasServerFeatures, now: Date): AtlasFeatureRow[] {
  const settings = account.settings;
  const usable = settings !== null;
  const scoutLeft = server.aiBudgetLeftNanoUsd;
  const videoLeft = server.videoSecondsLeft;
  const cap = server.meaningJudge.dailyCapUsd;
  // switch: own-ai-planner
  const callerOwned = server.callerOwnedAi && account.devAccount;
  const remainingReadings = [
    ["meaning judge", server.meaningJudge],
    ["draft reviewer", server.researchReviewer],
    ["second reading", server.secondReader],
  ] as const;
  const readingSettings = "Gemini server readings (legacy full check only; the published read-only check does not run them): " +
    remainingReadings.map(([name, value]) => name + (value?.on ? " on" : " off")).join(", ") + ".";
  const readingLimits = remainingReadings.map(([name, value]) => name + (value?.on && value.dailyCapUsd !== null
    ? ` has a shared ${dollars(value.dailyCapUsd)} daily budget` : " is off")).join("; ") + ".";
  const callerLimits = "Provider-owned subscription and usage limits apply; no AskRigor per-account call cap.";
  const dossierLimit = server.researchPlanner.on && server.researchPlanner.dailyCapUsd !== null
    ? `Enabled dossier checks use the planner's shared ${dollars(server.researchPlanner.dailyCapUsd)} daily budget.`
    : "The planner's paid API path for dossier checks is off.";
  const perHourAndDay = (what: string) => `${HOURLY_ATTEMPT_LIMIT} ${what} an hour and ${DAILY_ATTEMPT_LIMIT} a day, ` +
    "from everyone together.";
  return [
    ...(account.owner ? server.ownerCreditRows ?? [] : []),
    {
      id: "research-access",
      name: "Research access",
      ...researchAccess(account),
      limit: "AskRigor sets no limit on your research; some features below have limits of their own.",
    },
    {
      id: "plain-answer-note",
      name: "The plain-answer note",
      on: settings?.plainAnswerNote === true,
      forYou: settings === null ? NEEDS_ACCESS : settings.plainAnswerNote
        ? "Before research, AskRigor's connector has your AI write the short answer it would give without " +
          "AskRigor's tools, and the checked answer ends with a note comparing the two."
        : "Before research, AskRigor's connector still has your AI write the short answer it would give without " +
          "AskRigor's tools, and it still guides the research, but the checked answer doesn't end with the note " +
          "comparing the two. Your AI can turn the note back on when you ask.",
      whoPays: "No one: AskRigor's own final check writes the note.",
      limit: `A plain answer holds at most ${count(PLAIN_ANSWER_LIMITS.textCharacters)} characters and ` +
        `${PLAIN_ANSWER_LIMITS.claims} claims, each at most ${PLAIN_ANSWER_LIMITS.claimCharacters} characters.`,
    },
    {
      id: "findings-cards",
      name: "Saving findings cards",
      ...findingsCards(account, server),
      whoPays: "No one.",
      limit: `AskRigor saves at most ${perHourAndDay("findings cards")}`,
    },
    {
      id: "detailed-lesson-reports",
      name: "Detailed lesson reports",
      on: settings?.detailedLessonReports === true,
      forYou: settings === null ? NEEDS_ACCESS : settings.detailedLessonReports
        ? "A lesson you send AskRigor about what went wrong may carry a detailed report, which your AI shows you " +
          "with the lesson before asking you to send it."
        : "Off, as by default: a lesson you send AskRigor about what went wrong carries no detailed report. Your AI " +
          "can turn them on when you ask.",
      whoPays: "No one.",
      limit: `AskRigor takes at most ${perHourAndDay("lessons")}`,
    },
    {
      id: "forums",
      name: "Reading forums",
      on: usable,
      forYou: !usable ? NEEDS_ACCESS : server.redditReader
        ? "Your AI can read public forum pages, and search and read Reddit threads through AskRigor's Reddit reader."
        : "Your AI can read public forum pages. AskRigor's Reddit reader isn't set up on this server, so Reddit stays " +
          "with your AI's own search.",
      whoPays: "No one: AskRigor reads the pages itself.",
      limit: server.redditReader
        ? `The Reddit reader takes one request at a time, and a Reddit search returns up to ${SEARCH_PAGE_SIZE} threads ` +
          "a page."
        : "No limit of its own.",
    },
    {
      id: "video-search",
      name: "Video search and comments",
      ...available(server.youtube, usable, "Your AI can search YouTube and read a video's details, its comments and " +
        "their replies."),
      whoPays: "No one: Google gives AskRigor a free daily quota.",
      limit: "YouTube's daily quota for AskRigor, shared by everyone; it starts again each day at midnight Pacific time.",
    },
    {
      id: "video-scout",
      name: "The video scout",
      ...available(server.gemini, usable, "Your AI can ask Gemini, Google's AI, to search the web for YouTube videos on " +
        "a question described in general terms, without personal details.", GEMINI_OFF),
      whoPays: GEMINI_PAYS,
      limit: `AskRigor's AI budget: ${nanoDollars(MONTHLY_AI_BUDGET_NANO_USD)} a month, for everyone together, and each ` +
        `search sets aside ${nanoDollars(GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD)} of it.` + (!server.gemini ? ""
          : scoutLeft === null ? " AskRigor couldn't read how much of it is used this month."
            : scoutLeft < GEMINI_SCOUT_MAXIMUM_REQUEST_NANO_USD
              ? ` Used up this month: no search can start until ${nextMonth(now)}.`
              : " Not used up this month."),
    },
    {
      id: "video-reading",
      name: "Video reading",
      ...available(server.gemini, usable, `Your AI can have Gemini watch a public YouTube video of up to ` +
        `${hours(GEMINI_VIDEO_MAX_SECONDS)} and list the health claims it makes, each with its time.`, GEMINI_OFF),
      whoPays: GEMINI_PAYS,
      limit: `${hours(GEMINI_VIDEO_DAILY_LIMIT_SECONDS)} of video a day, for everyone together; each reading counts ` +
        "the whole video, and the day starts again at midnight Pacific time." + (!server.gemini ? ""
          : videoLeft === null ? " AskRigor couldn't read how much is used today."
            : videoLeft <= 0 ? " Used up today." : " Not used up today."),
    },
    {
      id: "owner-library",
      name: "Papers from the owner's library",
      ...available(server.ownerLibrary, usable, account.owner
        ? "You are AskRigor's owner: when no open copy of a paper is found, AskRigor gets it from your library."
        : "When no open copy of a paper is found, AskRigor gets it from its owner's library, but only a paper that is " +
          "public in another way: a public page with the paper's own text beyond its abstract, or an open license."),
      whoPays: "No one: AskRigor uses only the library's free PDF route.",
      limit: "Only papers with a DOI (the identifier journals give papers). AskRigor asks the library last, one paper " +
        "at a time for everyone together.",
    },
    {
      id: "sharing",
      name: "Sharing an answer with AskRigor",
      ...available(server.sharedAnswers, usable, "When an answer ends with AskRigor's offer, you can send a " +
        "de-identified copy of your question and the answer to help improve AskRigor. Nothing is sent before you confirm."),
      whoPays: "No one.",
      limit: `${SHARED_ANSWER_DAILY_LIMIT} a day from your account. Each copy is kept apart from your account and never ` +
        `made public, for ${SHARED_ANSWER_RETENTION_DAYS} days; the code you get deletes it sooner.`,
    },
    {
      id: "meaning-judge",
      // switch: own-ai-planner
      name: callerOwned ? "Caller-owned final AI readings" : "The meaning judge",
      // switch: meaning-judge, own-ai-planner
      on: account.devAccount && usable && (callerOwned || server.meaningJudge.on),
      forYou: callerOwned
        // switch: own-ai-planner
        ? !usable ? NEEDS_ACCESS
          : `${CALLER_READINGS_IN_APPS} AskRigor's exact rule checks still run. ${readingSettings}`
        : !server.meaningJudge.on
          ? "Switched off on this server. When it is on, it runs only for the owner's dev accounts."
          // switch: meaning-judge
          : !account.devAccount ? "It runs only for the owner's dev accounts."
            : !usable ? NEEDS_ACCESS
              : "Your account is one of the owner's dev accounts: once a final check passes, Claude, Anthropic's AI, " +
                "reads the answer and its findings card for what exact checks can't judge, such as whether each limit " +
                "applies to the answer.",
      whoPays: callerOwned
        // switch: own-ai-planner
        ? "Your authenticated local CLI or app uses your subscription for caller readings. " +
          "Gemini's published read-only check runs rule and receipt checks, not model readings, so it has no model API cost. " +
          "For the hidden legacy full check's server readings, if enabled, AskRigor's owner pays the API costs."
        : "AskRigor's owner, from their monthly Claude API credits.",
      limit: callerOwned
        // switch: own-ai-planner
        ? callerLimits + " For remaining server readings: " + readingLimits
        : server.meaningJudge.on && cap !== null ? `At most ${dollars(cap)} a day.` : "Nothing is spent while it is off.",
    },
    {
      id: "research-planner",
      // switch: own-ai-planner
      name: callerOwned ? "Caller-owned research plan" : "AskRigor's own research plan",
      // switch: research-planner, own-ai-planner, planner-pause
      on: account.devAccount && usable && (callerOwned ||
        (server.researchPlanner.on && account.plannerPausedUntil === undefined)),
      forYou: callerOwned
        // switch: own-ai-planner
        ? !usable ? NEEDS_ACCESS
            : "Your authenticated local CLI makes the plan when available; otherwise the invoking app's own " +
              "subscription-backed AI does. AskRigor checks the submitted plan and makes no paid model API call for " +
              "it."
        : !server.researchPlanner.on
          ? "Switched off on this server. When it is on, it runs only for the owner's dev accounts."
          // switch: research-planner
          : !account.devAccount ? "It runs only for the owner's dev accounts."
            : !usable ? NEEDS_ACCESS
              : account.plannerPausedUntil !== undefined
                ? `Paused until ${new Date(account.plannerPausedUntil).toISOString().slice(11, 16)} UTC for a test round, ` +
                  "which compares research with and without it: until then your AI plans the research itself, as when " +
                  "it is off. It turns back on by itself."
              : "Your account is one of the owner's dev accounts: right after your AI's quick answer, Claude, " +
                "Anthropic's AI, looks up what your question is about with up to two web searches, then names the " +
                "one question to put to you before the research, or none, and the research tasks. Your question as " +
                "you wrote it, your AI's quick answer and the search words go to Anthropic for this; AskRigor keeps " +
                "none of them.",
      whoPays: callerOwned
        // switch: own-ai-planner
        ? "Your authenticated local CLI or invoking app uses your subscription for your plan. " +
          "AskRigor's owner pays the API costs for any enabled dossier checks."
        : "AskRigor's owner, from their monthly Claude API credits.",
      limit: callerOwned
        // switch: own-ai-planner
        ? callerLimits + " " + dossierLimit
        : server.researchPlanner.on && server.researchPlanner.dailyCapUsd !== null
          ? `At most ${dollars(server.researchPlanner.dailyCapUsd)} a day from everyone together; after that your AI ` +
            "plans the research itself until 00:00 UTC, and tells you so."
          : "Nothing is spent while it is off.",
    },
    // W51 (the owner, 29 Nov and 9 Dec 2026: nothing finished stays on only for his accounts unnoticed): every feature
    // the switch registry has only for the dev accounts, worded as the registry's gates say, for every account.
    {
      id: "dev-accounts-only",
      name: "Features reserved for dev accounts",
      on: null,
      forYou: server.devOnlyFeatures == null
        ? "AskRigor couldn't read which of its features are only for the owner's dev accounts just now."
        : server.devOnlyFeatures.length === 0 ? "No dev-only features."
        : DEV_ONLY,
      ...(server.devOnlyFeatures?.length ? { items: server.devOnlyFeatures } : {}),
      whoPays: "AskRigor's owner pays for those that call Claude, Anthropic's AI, from their monthly Claude API credits; " +
        "the others cost nothing.",
      limit: `The owner set a ceiling of ${dollars(OWNER_DAILY_CEILING_WITH_REVIEW_USD)} a day for the paid Claude ` +
        "features together; the draft reviewer starts only if all their configured daily caps fit within it.",
    },
  ];
}

/** docs/switches.json, the registry of every switch: from src/atlas, and from dist/atlas in the image. */
const SWITCH_REGISTRY = new URL("../../../../docs/switches.json", import.meta.url);

/**
 * What AskRigor has only for the owner's dev accounts (W51): the gates sentence of each entry of the switch registry
 * whose who is dev, in the registry's order. An empty list means none are dev-only.
 */
export function devOnlyFeaturesFromRegistry(read: () => string = () => readFileSync(SWITCH_REGISTRY, "utf8")):
  readonly string[] | null {
  try {
    const { switches } = JSON.parse(read()) as { switches?: unknown };
    if (!Array.isArray(switches)) return null;
    const gates: string[] = [];
    for (const entry of switches) {
      if (!["dev", "dev_default", "everyone_by_setting", "owner_tool"].includes(entry?.who) ||
        typeof entry.gates !== "string" || !entry.gates.trim()) return null;
      if (entry.who === "dev") gates.push(entry.gates);
    }
    return Object.freeze(gates);
  } catch {
    return null;
  }
}

// The server's settings -------------------------------------------------------------------------------------------------

/** Whether a settings reader finds its feature configured; one that throws on its settings counts as not. */
function configured(read: () => unknown): boolean {
  try {
    return read() !== undefined;
  } catch {
    return false;
  }
}

/**
 * The server's features from its settings, read by the readers the tools themselves use: the settings once, the AI
 * budget and the video ledger for each page (a ledger that cannot be read gives null), and the meaning judge and shared
 * answers from the process's own instances. No value of a secret leaves this function: only whether each is set.
 */
export function atlasServerFeaturesFromEnv(env: NodeJS.ProcessEnv = process.env):
  (includeOwnerCredits?: boolean, now?: Date) => Promise<AtlasServerFeatures> {
  const redditReader = configured(() => redditReaderFromEnv(env));
  const youtube = (env.YOUTUBE_API_KEY ?? "").trim() !== "";
  const ownerLibrary = configured(() => infoAccessClientFromEnv(env));
  const findingsLibrary = findingsLibraryEnabledFromEnv(env.ASKRIGOR_FINDINGS_LIBRARY);
  // The scout and the video reading each refuse without the key, its no-billing declaration or the receipt secret.
  const gemini = (env.ASKRIGOR_GEMINI_API_KEY ?? "").trim() !== "" && geminiKeyDeclaredUnbilled(env) &&
    researchReceiptSecretFromEnv(env) !== undefined;
  const devOnlyFeatures = devOnlyFeaturesFromRegistry();
  return async (includeOwnerCredits = false) => {
    const [aiBudgetLeftNanoUsd, videoSecondsLeft] = gemini
      ? await Promise.all([
        geminiScoutBudgetLeftNanoUsd(env).catch(() => null),
        Promise.resolve().then(() => productionGeminiVideoLedger(env).remaining()).catch(() => null),
      ])
      : [null, null];
    // switch: own-ai-planner
    const callerOwnedAi = ownAiPlannerModeFromEnv(env.ASKRIGOR_OWN_AI_PLANNER) === "dev";
    // The dev switch turns off paid plan/readings on the caller-owned path,
    // not the shared settings still used for Gemini and dossier checks.
    const liveEnv = env === process.env;
    const judge = liveEnv ? meaningJudgeFromEnv() : createMeaningJudge({ env });
    const judgeCap = judge.enabled ? judge.dailyCapUsd : undefined;
    const planner = liveEnv ? researchPlannerFromEnv(judgeCap) : createResearchPlanner({ env, otherDailyCapUsd: judgeCap });
    const combined = (judgeCap ?? 0) + (planner.enabled ? planner.dailyCapUsd ?? 0 : 0);
    const reviewer = liveEnv ? researchReviewerFromEnv(combined) : createResearchReviewer({ env, otherDailyCapUsd: combined });
    const second = liveEnv ? { enabled: secondReaderEnabled, dailyCapUsd: secondReaderDailyCapUsd } : createSecondReader({ env });
    const features: AtlasServerFeatures = {
      redditReader,
      youtube,
      gemini,
      aiBudgetLeftNanoUsd,
      videoSecondsLeft,
      callerOwnedAi,
      meaningJudge: { on: judge.enabled, dailyCapUsd: judge.enabled ? judge.dailyCapUsd ?? null : null },
      researchPlanner: { on: planner.enabled, dailyCapUsd: planner.enabled ? planner.dailyCapUsd ?? null : null },
      researchReviewer: { on: reviewer.enabled, dailyCapUsd: reviewer.enabled ? reviewer.dailyCapUsd ?? null : null },
      secondReader: { on: second.enabled, dailyCapUsd: second.enabled ? second.dailyCapUsd ?? null : null },
      ownerLibrary,
      sharedAnswers: configured(() => sharedAnswersFromEnv()),
      findingsLibrary,
      devOnlyFeatures,
    };
    if (!includeOwnerCredits) return features;
    // The planning call can be off while standalone dossier readings use the same allowance.
    return { ...features, ownerCreditRows: ownerCreditRowsFromEnv({
      ...features,
      researchPlanner: { on: planner.dailyCapUsd !== undefined, dailyCapUsd: planner.dailyCapUsd ?? null,
        usedUsd: planner.dailyCapUsd !== undefined && planner.dailyCapUsd !== 0 ? planner.spentTodayUsd?.() ?? null : null },
      researchReviewer: { on: reviewer.enabled, dailyCapUsd: reviewer.enabled ? reviewer.dailyCapUsd ?? null : null,
        usedUsd: reviewer.enabled && reviewer.dailyCapUsd !== 0 ? reviewer.spentTodayUsd?.() ?? null : null },
    }, env) };
  };
}

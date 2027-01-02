import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  EARLIER_RESEARCH_USE_NOTICE_VERSIONS,
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
  researchAccountKeyForSubject,
  researchAccountReference,
} from "@askrigor/evidence-repository";

import {
  CALLER_READINGS_IN_APPS,
  atlasFeatureRows,
  atlasServerFeaturesFromEnv,
  devOnlyFeaturesFromRegistry,
  noticeWords,
  type AtlasFeatureRow,
  type AtlasFeaturesRuntime,
  type AtlasResearchAccount,
  type AtlasServerFeatures,
} from "../apps/research-mcp/src/atlas/account-features.js";
import { createMeaningJudge } from "../apps/research-mcp/src/meaning-judge.js";
import * as plannerRuntime from "../apps/research-mcp/src/research-planner.js";
import * as reviewerRuntime from "../apps/research-mcp/src/research-reviewer.js";
import * as creditMonitor from "../apps/research-mcp/src/atlas/credit-monitor.js";
import * as judgeRuntime from "../apps/research-mcp/src/meaning-judge.js";
import { atlasParticipationFromEnv } from "../apps/research-mcp/src/atlas/pages-http.js";
import { PRIVATE_PAGES_PATH, atlasPageProblems } from "../apps/research-mcp/src/atlas/pages.js";
import {
  ATLAS_SESSION_COOKIE,
  newSession,
  participantKeyFor,
  sealSession,
} from "../apps/research-mcp/src/atlas/participation.js";
import {
  CLIENT_ID,
  CLIENT_SECRET,
  ISSUER,
  OTHER_SUBJECT,
  OWNER,
  SUBJECT,
  bytes,
  closeAtlasServers,
  expectPageHeaders,
  fixture,
} from "./helpers/atlas-participation-fixture.js";

// The owner, 5 Nov 2026: "i should be able to see all of the features i'm using on the askrigor accounts page". The
// signed-in reader's AskRigor features on /atlas/account: their research account, read by the key their session carries
// through the research access service, and the server's features from a fixed snapshot. Everything is synthetic.

afterEach(closeAtlasServers);

const NOW = "2026-11-05T09:00:00.000Z";
const IDS = ["research-access", "plain-answer-note", "findings-cards", "detailed-lesson-reports", "forums", "video-search",
  "video-scout", "video-reading", "owner-library", "sharing", "meaning-judge", "research-planner", "dev-accounts-only"];

/** W51: the gates sentence of each entry of docs/switches.json only for the dev accounts, read here on their own. */
const REGISTRY_DEV_ONLY = (JSON.parse(readFileSync(new URL("../docs/switches.json", import.meta.url), "utf8")) as {
  switches: { who: string; gates: string }[] }).switches.filter(({ who }) => who === "dev").map(({ gates }) => gates);
const DEV_ONLY = devOnlyFeaturesFromRegistry();

/** Every server feature set up, with room left in this month's AI budget and in today's video time. */
const SERVER: AtlasServerFeatures = {
  redditReader: true,
  youtube: true,
  gemini: true,
  aiBudgetLeftNanoUsd: 30_000_000_000,
  videoSecondsLeft: 20_000,
  meaningJudge: { on: true, dailyCapUsd: 3 }, callerOwnedAi: false, researchPlanner: { on: false, dailyCapUsd: null },
  ownerLibrary: true,
  sharedAnswers: true,
  findingsLibrary: true,
  devOnlyFeatures: DEV_ONLY,
};

const agreement = (noticeVersion: string = RESEARCH_USE_NOTICE_VERSION) => ({
  noticeVersion,
  eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true,
  paidPrivateAlternativeAcknowledged: true,
}) as const;

/** A page's text as a reader sees it: no markup, entities read back, blank lines dropped. */
function textOf(html: string): string {
  // Markup comes off until none is left, so a tag split by another can't survive one pass (CodeQL's
  // js/incomplete-multi-character-sanitization); entities are read back only after.
  let text = html;
  for (let before = ""; before !== text;) {
    before = text;
    text = text.replace(/<[^>]*>/gu, "");
  }
  return text.replace(/&#39;/gu, "'").replace(/&quot;/gu, "\"").replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">").replace(/&amp;/gu, "&").split("\n").map((line) => line.trim()).filter(Boolean).join("\n");
}

/** The features section of an account page: from its heading to the end of the page's main content. */
const section = (body: string) => body.includes('<h2 id="features">')
  ? body.slice(body.indexOf('<h2 id="features">'), body.indexOf("</main>")) : "";

/** One feature as the page writes it: its name, On or Off, and its three lines. */
function featureOf(body: string, id: string): { on: string; forYou: string; whoPays: string; limit: string } {
  const at = body.indexOf(`id="feature-${id}"`);
  expect(at, id).toBeGreaterThan(-1);
  // To the end of its three lines: a line may hold a list of its own (the features only for the dev accounts).
  const item = body.slice(at, body.indexOf("</dl>", at));
  const dd = [...item.matchAll(/<dd>([\s\S]*?)<\/dd>/gu)].map((match) => textOf(match[1]!));
  return { on: textOf(/<p class="badge[^"]*">([^<]*)<\/p>/u.exec(item)?.[1] ?? ""), forYou: dd[0]!, whoPays: dd[1]!, limit: dd[2]! };
}

/** The Atlas with the features runtime over an in-memory research access service, which records every account read. */
async function atlas(options: { server?: AtlasServerFeatures; serverRuntime?: AtlasFeaturesRuntime["server"]; dev?: string[]; failing?: boolean; creditRequests?: boolean[] } = {}) {
  const store = new InMemoryResearchContributorAccessStore();
  const clock = { now: NOW };
  // The fixture's identity secret, so the key a sign-in seals is the key the service derives.
  const service = new ResearchContributorAccessService({ store, identitySecret: bytes(11), now: () => clock.now });
  const reads: string[] = [];
  const features: AtlasFeaturesRuntime = {
    research: {
      inspectByAccountKey: async (accountKey) => {
        reads.push(accountKey);
        if (options.failing === true) throw new Error("synthetic database outage");
        return await service.inspectByAccountKey(accountKey);
      },
      activeAccountByKey: async (accountKey) => {
        reads.push(accountKey);
        return await service.activeAccountByKey(accountKey);
      },
    },
    server: async (includeOwnerCredits, now) => {
      options.creditRequests?.push(includeOwnerCredits === true);
      return options.serverRuntime ? options.serverRuntime(includeOwnerCredits, now) : options.server ?? SERVER;
    },
    ownerAccountKeys: new Set([service.accountKeyForSubject(OWNER)]),
    devAccountKeys: () => new Set((options.dev ?? []).map((subject) =>
      researchAccountReference(service.accountKeyForSubject(subject)))),
  };
  const f = await fixture({ features });
  expect(f.settings.identitySecret).toEqual(bytes(11));
  const grant = (subject: string, expiresAt: string) => store.grantPrivateEntitlement({
    entitlementId: "88888888-8888-4888-a888-888888888888", accountKey: service.accountKeyForSubject(subject),
    status: "ACTIVE", source: "OWNER_GRANTED", externalReferenceSha256: null, grantedAt: "2026-11-01T00:00:00.000Z",
    expiresAt, revokedAt: null,
  });
  return { f, store, service, reads, clock, grant };
}

describe("Your AskRigor features on the account page", () => {
  it("requests and displays the credit inventory only for the signed-in owner, even if a dev account is active", async () => {
    const creditRequests: boolean[] = [];
    const privateRow: AtlasFeatureRow = { id: "credit-synthetic", name: "Credits: synthetic owner",
      on: null, forYou: "Synthetic owner monitor", whoPays: "Owner", limit: "Synthetic local value" };
    const { f, service } = await atlas({ dev: [SUBJECT], creditRequests,
      server: { ...SERVER, ownerCreditRows: [privateRow] } });
    await service.acceptFreeContributor(SUBJECT, agreement());
    await service.acceptFreeContributor(OWNER, agreement());
    const signedOut = await f.get("/atlas/account");
    expect(signedOut.body).not.toContain("Synthetic owner monitor");
    expect(creditRequests).toEqual([]);
    const ordinary = await f.get("/atlas/account", await f.signIn(SUBJECT));
    expect(ordinary.body).not.toContain("Synthetic owner monitor");
    expect(creditRequests).toEqual([false]);
    const ownerPage = await f.get("/atlas/account", await f.signIn(OWNER));
    expect(ownerPage.response.status).toBe(200);
    expect(ownerPage.response.headers.get("cache-control")).toBe("private, no-store");
    expect(ownerPage.body).toContain("Synthetic owner monitor");
    expect(ownerPage.body).toContain("Provider balances are not visible here.");
    expect(ownerPage.body.indexOf("Provider balances are not visible here.")).toBeLessThan(ownerPage.body.indexOf("Synthetic owner monitor"));
    expect(ownerPage.body.indexOf("Synthetic owner monitor")).toBeLessThan(ownerPage.body.indexOf('id="feature-research-access"'));
    expect(ordinary.body).not.toContain("Provider balances are not visible here.");
    expect(signedOut.body).not.toContain("Provider balances are not visible here.");
    expect(creditRequests).toEqual([false, true]);
  });

  it.each([false, true])("runs the real server credit gate and reads the two aggregates only for the owner (readings alone: %s)", async (readingsAlone) => {
    const env = { ASKRIGOR_RESEARCH_PLANNER_STATE_FILE: "fixture-planner",
      ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE: "fixture-reviewer",
      ASKRIGOR_RESEARCH_PLANNER: readingsAlone ? "off" : "on",
      ASKRIGOR_DOSSIER_PRIVACY_READING: readingsAlone ? "on" : "off" };
    const client = () => ({ beta: { messages: { create: () => { throw Error("unexpected model call"); } } } });
    const read = vi.fn((path: string) => path === "fixture-key" ? "synthetic-credential-for-atlas" :
      JSON.stringify({ schema_version: 1, utc_day: "2026-09-03", spent_usd: path === env.ASKRIGOR_RESEARCH_PLANNER_STATE_FILE ? 2.4 : 0.01,
        account_calls: { ["1".repeat(16)]: 19 } }));
    const clock = () => Date.parse("2026-09-03T12:00:00Z");
    const planner = plannerRuntime.createResearchPlanner({
      env: { ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "fixture-key",
        ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD: "3", ...env },
      readFile: read, now: clock, client, log: () => {},
    });
    const reviewer = reviewerRuntime.createResearchReviewer({
      env: { ASKRIGOR_RESEARCH_REVIEWER: "on", ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE: "fixture-key", ...env },
      otherDailyCapUsd: 3, readFile: read, now: clock, client, log: () => {},
    });
    expect(planner.enabled).toBe(!readingsAlone);
    expect(reviewer.enabled).toBe(true);
    const judgeGetter = vi.spyOn(judgeRuntime, "meaningJudgeFromEnv").mockReturnValue(createMeaningJudge({ env: {} }));
    const plannerGetter = vi.spyOn(plannerRuntime, "researchPlannerFromEnv").mockReturnValue(planner);
    const reviewerGetter = vi.spyOn(reviewerRuntime, "researchReviewerFromEnv").mockReturnValue(reviewer);
    expect(read.mock.calls).toEqual([["fixture-key"], ["fixture-planner"], ["fixture-key"], ["fixture-reviewer"]]);
    read.mockClear();
    const plannerSpend = vi.spyOn(planner, "spentTodayUsd");
    const reviewerSpend = vi.spyOn(reviewer, "spentTodayUsd");
    const monitor = vi.spyOn(creditMonitor, "ownerCreditRowsFromEnv");
    try {
      for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
      // No replacement server features: the actual server construction executes in the route.
      const requests: boolean[] = [];
      const { f, service } = await atlas({ dev: [SUBJECT], creditRequests: requests,
        serverRuntime: atlasServerFeaturesFromEnv() });
      await service.acceptFreeContributor(SUBJECT, agreement());
      await service.acceptFreeContributor(OWNER, agreement());
      const signedOut = await f.get("/atlas/account");
      const ordinary = await f.get("/atlas/account", await f.signIn(SUBJECT));
      expect(requests).toEqual([false]);
      expect(monitor).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
      expect(plannerSpend).not.toHaveBeenCalled();
      expect(reviewerSpend).not.toHaveBeenCalled();
      for (const page of [signedOut, ordinary]) {
        expect(page.body).not.toContain("Provider balances are not visible here.");
        expect(page.body).not.toContain('id="feature-credit-');
      }
      const ownerPage = await f.get("/atlas/account", await f.signIn(OWNER));
      expect(requests).toEqual([false, true]);
      expect(monitor).toHaveBeenCalledTimes(1);
      expect(reviewerGetter).toHaveBeenCalledWith(3);
      expect(read).not.toHaveBeenCalled();
      expect(plannerSpend).toHaveBeenCalledTimes(1);
      expect(reviewerSpend).toHaveBeenCalledTimes(1);
      expect(ownerPage.response.headers.get("cache-control")).toBe("private, no-store");
      expect(ownerPage.body).toContain("Provider balances are not visible here.");
      expect(featureOf(ownerPage.body, "credit-planner").forYou).toBe("Low: $0.60 remaining; $2.40 used or reserved of $3.00.");
      expect(featureOf(ownerPage.body, "credit-reviewer").forYou).toBe("Available: $2.99 remaining; $0.01 used or reserved of $3.00.");
      expect(ownerPage.body).not.toMatch(/fixture-(?:planner|reviewer)|1111111111111111|account_calls|synthetic-credential/);
      // No aggregate requested where a running planner has a zero cap.
      const zeroPlanner = plannerRuntime.createResearchPlanner({
        env: { ASKRIGOR_RESEARCH_PLANNER: "on", ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "fixture-key",
          ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD: "0" },
        readFile: read, now: clock, client, log: () => {},
      });
      const zeroSpend = vi.spyOn(zeroPlanner, "spentTodayUsd");
      plannerGetter.mockReturnValue(zeroPlanner);
      read.mockClear();
      const zeroPage = await f.get("/atlas/account", await f.signIn(OWNER));
      expect(featureOf(zeroPage.body, "credit-planner").forYou).toBe("No daily allowance configured; nothing can be spent.");
      expect(zeroSpend).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();

    } finally {
      vi.unstubAllEnvs();
      plannerSpend.mockRestore();
      reviewerSpend.mockRestore();
      monitor.mockRestore();
      reviewerGetter.mockRestore();
      plannerGetter.mockRestore();
      judgeGetter.mockRestore();
    }
  });

  it.each([false, true])("counts the dossier-only budget before admitting the reviewer and shows it on the dev account page (owner: %s)", async (owner) => {
    const client = () => ({ beta: { messages: { create: () => { throw Error("unexpected model call"); } } } });
    const planner = plannerRuntime.createResearchPlanner({
      env: { ASKRIGOR_RESEARCH_PLANNER: "off", ASKRIGOR_DOSSIER_PRIVACY_READING: "on",
        ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "fixture-key", ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD: "1.5" },
      otherDailyCapUsd: 1.5, readFile: () => "synthetic-credential-for-atlas", client, log: () => {},
    });
    expect(planner.enabled).toBe(false);
    expect(planner.dailyCapUsd).toBe(1.5);
    const judgeGetter = vi.spyOn(judgeRuntime, "meaningJudgeFromEnv").mockReturnValue({
      ...createMeaningJudge({ env: {} }), enabled: true, dailyCapUsd: 1.5,
    });
    const plannerGetter = vi.spyOn(plannerRuntime, "researchPlannerFromEnv").mockReturnValue(planner);
    const reviewerGetter = vi.spyOn(reviewerRuntime, "researchReviewerFromEnv").mockImplementation(otherDailyCapUsd =>
      reviewerRuntime.createResearchReviewer({
        env: { ASKRIGOR_RESEARCH_REVIEWER: "on", ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE: "fixture-key",
          ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD: "4.5" },
        otherDailyCapUsd, readFile: () => "synthetic-credential-for-atlas", client, log: () => {},
      }));
    const subject = owner ? OWNER : SUBJECT;
    try {
      vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "dev");
      const { f, service } = await atlas({ dev: [subject], serverRuntime: atlasServerFeaturesFromEnv() });
      await service.acceptFreeContributor(subject, agreement());
      const page = await f.get("/atlas/account", await f.signIn(subject));
      expect(page.response.status).toBe(200);
      const readings = featureOf(page.body, "meaning-judge");
      const plan = featureOf(page.body, "research-planner");
      expect.soft(readings.limit).toContain("draft reviewer is off");
      expect.soft(plan.limit).toContain("Checks of saved research summaries use a shared $1.50 daily budget.");
    } finally {
      vi.unstubAllEnvs();
      reviewerGetter.mockRestore();
      plannerGetter.mockRestore();
      judgeGetter.mockRestore();
    }
  });

  it("keeps a developer account's findings in the private review queue in the research-access row", async () => {
    const { f, service } = await atlas({ dev: [SUBJECT] });
    await service.acceptFreeContributor(SUBJECT, agreement());
    const session = await f.signIn();
    const { response, body } = await f.get("/atlas/account", session);
    expect(response.status).toBe(200);
    expect(featureOf(body, "research-access").whoPays).toContain(
      "your developer findings stay in the private review queue until a supervisor accepts or edits them.");
    expect(featureOf(body, "research-access").whoPays).not.toContain("your findings cards are published in the Atlas");
    expect(featureOf(body, "findings-cards").forYou).toContain(
      "Your developer findings stay in the private review queue until a supervisor accepts or edits them.");
  });

  it("lists a free contributor's features, each on or off with who pays and its limit, to them alone", async () => {
    const { f, service, reads } = await atlas();
    await service.acceptFreeContributor(SUBJECT, agreement());
    const signedOut = await f.get("/atlas/account");
    expect(signedOut.body).not.toContain("Your AskRigor features");
    expect(signedOut.body).not.toContain("feature-");
    expect(reads).toEqual([]);

    const session = await f.signIn();
    const { response, body } = await f.get("/atlas/account", session);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toBe("Cookie");
    expectPageHeaders(response);
    expect(atlasPageProblems(body)).toEqual([]);
    // The account's own key is read, twice (inspect, then the active account's switches), and no other.
    const accountKey = service.accountKeyForSubject(SUBJECT);
    expect(reads).toEqual([accountKey, accountKey]);
    expect([...body.matchAll(/id="feature-([a-z-]+)"/gu)].map((match) => match[1])).toEqual(IDS);
    expect(textOf(section(body))).toContain("How AskRigor stands for the account you signed in with: whether each " +
      "feature is on for you, who pays\nfor it and its limit.");
    // Nothing that identifies the account is written on the page.
    for (const absent of [accountKey, researchAccountReference(accountKey), participantKeyFor(f.settings, SUBJECT), SUBJECT,
      RESEARCH_USE_NOTICE_VERSION]) {
      expect(body).not.toContain(absent);
    }

    expect(featureOf(body, "research-access")).toEqual({
      on: "On",
      forYou: "Free contributor use, under the free-use notice you accepted: version 7, of 27 Dec 2026.",
      whoPays: "No one pays money: free use is reciprocal. What AskRigor learns from your research is saved for its " +
        "research library, and your findings cards are published in the Atlas.",
      limit: "AskRigor sets no limit on your research; some features below have limits of their own.",
    });
    expect(featureOf(body, "plain-answer-note")).toMatchObject({ on: "On", forYou: expect.stringContaining(
      "the checked answer ends with a note comparing the two."), limit: "A plain answer holds at most 1,500 characters " +
      "and 5 claims, each at most 250 characters." });
    expect(featureOf(body, "findings-cards")).toMatchObject({ on: "On", forYou: expect.stringContaining(
      "Only the owner's dev accounts can turn this off."), whoPays: "No one.",
    limit: "AskRigor saves at most 20 findings cards an hour and 100 a day, from everyone together." });
    expect(featureOf(body, "detailed-lesson-reports")).toMatchObject({ on: "Off", forYou: "Off, as by default: a lesson " +
      "you send AskRigor about what went wrong carries no detailed report. Your AI can turn them on when you ask." });
    expect(featureOf(body, "forums")).toMatchObject({ on: "On", limit: "The Reddit reader takes one request at a time, " +
      "and a Reddit search returns up to 25 threads a page." });
    expect(featureOf(body, "video-search")).toMatchObject({ on: "On",
      whoPays: "No one: Google gives AskRigor a free daily quota." });
    expect(featureOf(body, "video-scout")).toEqual({
      on: "On",
      forYou: "Your AI can ask Gemini, Google's AI, to search the web for YouTube videos on a question described in " +
        "general terms, without personal details.",
      whoPays: "No one: AskRigor runs Gemini only on a key with no billing.",
      limit: "AskRigor's AI budget: $50 a month, for everyone together, and each search sets aside $1 of it. Not used up " +
        "this month.",
    });
    expect(featureOf(body, "video-reading")).toMatchObject({ on: "On", limit: "8 hours of video a day, for everyone " +
      "together; each reading counts the whole video, and the day starts again at midnight Pacific time. Not used up today." });
    expect(featureOf(body, "owner-library")).toMatchObject({ on: "On", forYou: expect.stringContaining(
      "but only a paper that is public in another way"), whoPays: "No one: AskRigor uses only the library's free PDF route." });
    expect(featureOf(body, "sharing")).toMatchObject({ on: "On",
      forYou: expect.stringContaining("Your AI is told to wait until you confirm."), limit: "20 a day from your account. Each copy is kept " +
      "apart from your account and never made public, for 90 days; the code you get deletes it sooner." });
    expect(featureOf(body, "meaning-judge")).toEqual({
      on: "Off",
      forYou: "It runs only for the owner's dev accounts.",
      whoPays: "AskRigor's owner, from their monthly Claude API credits.",
      limit: "At most $3 a day.",
    });
  });

  it("shows nothing about another account, and the other account its own", async () => {
    const { f, service, reads, grant } = await atlas({ dev: [OTHER_SUBJECT] });
    await service.acceptFreeContributor(SUBJECT, agreement());
    grant(OTHER_SUBJECT, "2026-12-01T00:00:00.000Z");
    await service.activatePaidPrivate(OTHER_SUBJECT);
    await service.setDetailedLessonReports(OTHER_SUBJECT, true);

    const mine = (await f.get("/atlas/account", await f.signIn(SUBJECT))).body;
    expect(new Set(reads)).toEqual(new Set([service.accountKeyForSubject(SUBJECT)]));
    expect(textOf(section(mine))).not.toMatch(/Paid private use:|Your account is one of the owner's dev accounts/u);
    expect(featureOf(mine, "detailed-lesson-reports").on).toBe("Off");
    expect(featureOf(mine, "meaning-judge").forYou).toBe("It runs only for the owner's dev accounts.");

    reads.length = 0;
    const theirs = (await f.get("/atlas/account", await f.signIn(OTHER_SUBJECT))).body;
    expect(new Set(reads)).toEqual(new Set([service.accountKeyForSubject(OTHER_SUBJECT)]));
    expect(featureOf(theirs, "research-access")).toMatchObject({ on: "On", forYou: "Paid private use: AskRigor saves " +
      "research findings or lesson feedback only when you accept saving them, answer by answer.",
    whoPays: "Your paid private entitlement covers it. AskRigor doesn't sell one online yet." });
    expect(featureOf(theirs, "findings-cards").forYou).toBe("Only with your yes: after the final check, your AI asks you " +
      "before an answer's findings card is saved.");
    expect(featureOf(theirs, "detailed-lesson-reports").on).toBe("On");
    expect(featureOf(theirs, "meaning-judge")).toMatchObject({ on: "On", forYou: expect.stringContaining(
      "Your account is one of the owner's dev accounts: once a final check passes, Claude") });
    expect(theirs).not.toContain("Free contributor use, under");
  });

  it("lists every feature only for the owner's dev accounts, as the switch registry words them, to a dev account and to " +
    "an ordinary account", async () => {
    // W51 (the owner, 29 Nov and 9 Dec 2026): the list reads docs/switches.json's entries whose who is dev, not only
    // the planner and the meaning judge.
    expect(DEV_ONLY).toEqual(REGISTRY_DEV_ONLY);
    expect(REGISTRY_DEV_ONLY.length).toBeGreaterThan(2);
    const { f, service } = await atlas({ dev: [OTHER_SUBJECT] });
    await service.acceptFreeContributor(SUBJECT, agreement());
    await service.acceptFreeContributor(OTHER_SUBJECT, agreement());
    const itemsOf = (body: string) => {
      const at = body.indexOf('id="feature-dev-accounts-only"');
      const forYou = /<dd>([\s\S]*?)<\/dd>/u.exec(body.slice(at, body.indexOf("</dl>", at)))![1]!;
      return [...forYou.matchAll(/<li>([\s\S]*?)<\/li>/gu)].map(([, item]) => textOf(item!));
    };
    const pays = "AskRigor's owner pays for those that call Claude, Anthropic's AI, from their monthly Claude API " +
      "credits; the others cost nothing.";
    const limit = "The owner set a ceiling of $7 a day for the paid Claude features together; the draft reviewer starts " +
      "only if all their configured daily caps fit within it.";

    const ordinary = (await f.get("/atlas/account", await f.signIn(SUBJECT))).body;
    expect(atlasPageProblems(ordinary)).toEqual([]);
    expect(itemsOf(ordinary)).toEqual(REGISTRY_DEV_ONLY);
    expect(featureOf(ordinary, "dev-accounts-only")).toEqual({
      on: "",
      forYou: ["These features are reserved for the owner's dev accounts; each runs only while its own server setting is on, and several are off.", ...REGISTRY_DEV_ONLY].join("\n"),
      whoPays: pays,
      limit,
    });

    const dev = (await f.get("/atlas/account", await f.signIn(OTHER_SUBJECT))).body;
    expect(atlasPageProblems(dev)).toEqual([]);
    expect(itemsOf(dev)).toEqual(REGISTRY_DEV_ONLY);
    expect(featureOf(dev, "dev-accounts-only")).toEqual({
      on: "",
      forYou: ["These features are reserved for the owner's dev accounts; each runs only while its own server setting is on, and several are off.", ...REGISTRY_DEV_ONLY].join("\n"),
      whoPays: pays,
      limit,
    });
    // Every other feature is written as before: no list, and the meaning judge's lines as they were.
    for (const body of [ordinary, dev]) {
      expect(body.match(/<ul>/gu)).toHaveLength(1);
    }
    expect(ordinary).toContain(("<dt>For you</dt><dd>It runs only for the owner's dev accounts.</dd>\n<dt>Who pays</dt>" +
      "<dd>AskRigor's owner, from their monthly Claude API credits.</dd>\n<dt>Limit</dt><dd>At most $3 a day.</dd>")
      .replace(/'/gu, "&#39;"));
  });

  it("gives the owner both their features and the link to their private pages, and no one else that link", async () => {
    // The owner's private page (#418) and this list share the account page: the owner gets both, a reader only the list.
    const { f } = await atlas();
    const ids = (body: string) => [...body.matchAll(/id="feature-([a-z-]+)"/gu)].map((match) => match[1]);
    const owners = (await f.get("/atlas/account", await f.signIn(OWNER))).body;
    expect(atlasPageProblems(owners)).toEqual([]);
    expect(ids(owners)).toEqual(IDS);
    expect(owners).toContain(`<p><a href="${PRIVATE_PAGES_PATH}">Your private pages</a>: your comment maps, and your pages on GitHub.`);
    const readers = (await f.get("/atlas/account", await f.signIn(SUBJECT))).body;
    expect(ids(readers)).toEqual(IDS);
    expect(readers).not.toContain(PRIVATE_PAGES_PATH);
  });

  it("words each state of research access as inspect reports it, and what needs it", async () => {
    const { f, service, store, clock, grant } = await atlas();
    const session = await f.signIn();
    const page = async () => (await f.get("/atlas/account", session)).body;
    // Every feature between research access and the meaning judge needs research access.
    const needsAccess = (body: string) => IDS.slice(1, -2).map((id) => featureOf(body, id))
      .filter((feature) => feature.forYou === "It needs research access, above.").length;

    let body = await page();
    expect(featureOf(body, "research-access")).toMatchObject({ on: "Off", forYou: "Not chosen yet, or you need to accept AskRigor's " +
      "current free-use notice. Before research, your AI app shows you the " +
      "current notice (version 7, of 27 Dec 2026) and asks you to choose free contributor use or paid private use." });
    expect(needsAccess(body)).toBe(9);
    expect(featureOf(body, "meaning-judge").forYou).toBe("It runs only for the owner's dev accounts.");

    // A free account under an earlier notice is unenrolled until it accepts the current one, as inspect says.
    const accountKey = service.accountKeyForSubject(SUBJECT);
    await store.saveAccount({ accountKey, status: "ACTIVE", mode: "FREE_CONTRIBUTOR",
      noticeVersion: EARLIER_RESEARCH_USE_NOTICE_VERSIONS[2], agreement: agreement(EARLIER_RESEARCH_USE_NOTICE_VERSIONS[2]),
      activatedAt: NOW, revokedAt: null, createdAt: NOW, updatedAt: NOW });
    expect(featureOf(await page(), "research-access").forYou).toMatch(/^Not chosen yet, or you need to accept AskRigor's current free-use notice/u);

    await service.revoke(SUBJECT);
    body = await page();
    expect(featureOf(body, "research-access")).toMatchObject({ on: "Off", forYou: "You turned research access off. " +
      "Before you research again, your AI app asks you to choose free contributor use, under the free-use notice " +
      "(version 7, of 27 Dec 2026), or paid private use." });
    expect(needsAccess(body)).toBe(9);

    grant(SUBJECT, "2026-11-06T00:00:00.000Z");
    await service.activatePaidPrivate(SUBJECT);
    expect(featureOf(await page(), "research-access").on).toBe("On");
    // Inspect still says active once the entitlement lapses; the research tools refuse, and so does this page.
    clock.now = "2026-11-07T00:00:00.000Z";
    body = await page();
    expect(featureOf(body, "research-access")).toMatchObject({ on: "Off", forYou: "Your paid private entitlement is no " +
      "longer active, so AskRigor's research tools don't run for you. Your AI app can offer you free contributor use " +
      "instead." });
    expect(needsAccess(body)).toBe(9);
  });

  it("asks a session from before sessions carried the account key to sign in again, and reads no account", async () => {
    const { f, service, reads } = await atlas();
    await service.acceptFreeContributor(SUBJECT, agreement());
    const older = `${ATLAS_SESSION_COOKIE}=${sealSession(f.settings, newSession(participantKeyFor(f.settings, SUBJECT),
      new Date()))}`;
    const { response, body } = await f.get("/atlas/account", older);
    expect(response.status).toBe(200);
    expect(body).toContain("You are signed in with your AskRigor account.");
    expect(textOf(section(body))).toBe("Your AskRigor features\nTo see your AskRigor features here, sign in again.\n" +
      "Sign in again");
    expect(section(body)).toContain(`<a href="${f.base}/atlas/auth/login?return=%2Fatlas%2Faccount">Sign in again</a>`);
    expect(reads).toEqual([]);
    expect(featureOf((await f.get("/atlas/account", await f.signIn())).body, "research-access").on).toBe("On");
  });

  it("keeps the account page when the research account can't be read", async () => {
    const { f, service } = await atlas({ failing: true });
    await service.acceptFreeContributor(SUBJECT, agreement());
    const { response, body } = await f.get("/atlas/account", await f.signIn());
    expect(response.status).toBe(200);
    expect(textOf(section(body))).toBe("Your AskRigor features\nAskRigor couldn't read your features just now. Reload the " +
      "page to try again.");
    expect(body).toContain('action="/atlas/account/delete"');
    expect(body).not.toContain("feature-");
  });
});

describe("the features' words", () => {
  const FREE: AtlasResearchAccount = {
    status: "ACTIVE", mode: "FREE_CONTRIBUTOR", noticeVersion: RESEARCH_USE_NOTICE_VERSION, entitlementLapsed: false,
    settings: { plainAnswerNote: true, detailedLessonReports: false, findingsSave: true }, devAccount: false, owner: false,
  };
  const rows = (account: Partial<AtlasResearchAccount>, server: Partial<AtlasServerFeatures> = {}) =>
    new Map(atlasFeatureRows({ ...FREE, ...account }, { ...SERVER, ...server }, new Date(NOW)).map((row) => [row.id, row]));
  const row = (map: Map<string, AtlasFeatureRow>, id: string) => map.get(id)!;

  it("reads the notice version as a date and a number", () => {
    expect(noticeWords(RESEARCH_USE_NOTICE_VERSION)).toBe("version 7, of 27 Dec 2026");
    expect(noticeWords("free-contributor-v12-2027-01-09")).toBe("version 12, of 9 Jan 2027");
    expect(noticeWords("free-contributor-v5-2027-13-01")).toBe("the current version");
    expect(noticeWords("another-notice")).toBe("the current version");
  });

  // ASKRIGOR_OWN_AI_PLANNER dev (the fix round of draft #650, point 5): the account page says plainly what caller-owned
  // readings mean inside the apps.
  it("shows caller costs and remaining shared server limits, with unchanged ordinary-account rows", () => {
    const server = { callerOwnedAi: true, meaningJudge: { on: true, dailyCapUsd: 1.25 },
      researchPlanner: { on: true, dailyCapUsd: 1.75 }, researchReviewer: { on: true, dailyCapUsd: 3 },
      secondReader: { on: true, dailyCapUsd: 4 } };
    const dev = rows({ devAccount: true }, server);
    const readings = row(dev, "meaning-judge"), plan = row(dev, "research-planner");
    expect(readings).toMatchObject({ on: true, name: "Your own AI double-checks the answer" });
    expect(readings.forYou).toContain(CALLER_READINGS_IN_APPS);
    expect(CALLER_READINGS_IN_APPS).toContain("In ChatGPT or Claude with the plugin, the AI that wrote your draft is asked to " +
      "review it. AskRigor does not run its own AI readings on your account there.");
    expect(CALLER_READINGS_IN_APPS).toContain("In Gemini, the read-only check uses rules and receipts, not AI readings.");
    expect(readings.forYou).toContain("Gemini server readings");
    expect(readings.forYou).toContain("if the full check is available");
    expect(readings.forYou).not.toContain("published read-only check");
    for (const amount of ["$1.25", "$3", "$4"]) expect(readings.limit).toContain(amount);
    expect(readings.whoPays).toContain("your subscription");
    expect(readings.whoPays).toContain("AskRigor's owner");
    expect(readings.whoPays).toContain("Gemini’s read-only check, when available, has no model API cost");
    expect(readings.whoPays).toContain("If Gemini’s full check runs server readings");
    expect(plan).toMatchObject({ on: true, name: "Your own AI plans the research" });
    expect(plan.whoPays).toContain("your subscription");
    expect(plan.whoPays).not.toContain("caller readings");
    expect(plan.limit).toContain("$1.75");
    expect(plan.limit).toContain("saved research summaries");
    expect(plan.limit).toContain("Your AI company's limits apply; AskRigor sets none for your account.");
    expect(plan.forYou).toContain("An AI on your own computer if you have one signed in, otherwise your chat app");
    for (const id of ["meaning-judge", "research-planner"]) {
      expect(row(rows({ devAccount: false }, server), id))
        .toEqual(row(rows({ devAccount: false }, { ...server, callerOwnedAi: false }), id));
    }
    const disabled = row(rows({ devAccount: true }, { ...server, meaningJudge: { on: false, dailyCapUsd: null },
      researchReviewer: { on: false, dailyCapUsd: null }, secondReader: { on: false, dailyCapUsd: null } }), "meaning-judge");
    expect(disabled.forYou).toContain("Gemini server readings");
    expect(disabled.forYou).toContain("off");
    expect(disabled.limit).not.toContain("$1.25");
  });

  it("says when a server feature is not set up, closed, used up or unreadable", () => {
    const off = rows({}, { redditReader: false, youtube: false, gemini: false, aiBudgetLeftNanoUsd: null,
      videoSecondsLeft: null, meaningJudge: { on: false, dailyCapUsd: null }, callerOwnedAi: false,
      researchPlanner: { on: false, dailyCapUsd: null }, ownerLibrary: false, sharedAnswers: false,
      findingsLibrary: false });
    expect(row(off, "forums")).toMatchObject({ on: true, forYou: "Your AI can read public forum pages. AskRigor's Reddit " +
      "reader isn't set up on this server, so Reddit stays with your AI's own search.", limit: "No limit of its own." });
    for (const id of ["video-search", "owner-library", "sharing"]) {
      expect(row(off, id), id).toMatchObject({ on: false, forYou: "Not set up on this server." });
    }
    for (const id of ["video-scout", "video-reading"]) {
      expect(row(off, id), id).toMatchObject({ on: false, forYou: "Not set up on this server: AskRigor runs Gemini only " +
        "on a key with no billing." });
      expect(row(off, id).limit, id).not.toMatch(/used up|couldn't read/u);
    }
    expect(row(off, "findings-cards")).toMatchObject({ on: false, forYou: "AskRigor's findings library is closed on this " +
      "server, so no findings card is saved." });
    expect(row(off, "meaning-judge")).toMatchObject({ on: false, forYou: "Switched off on this server. When it is on, it " +
      "runs only for the owner's dev accounts.", limit: "Nothing is spent while it is off." });

    // A scout sets aside $1: less than that left is the month used up, until the first of the next UTC month.
    const spent = rows({}, { aiBudgetLeftNanoUsd: 999_999_999, videoSecondsLeft: 0 });
    expect(row(spent, "video-scout").limit).toMatch(/ Used up this month: no search can start until 1 Dec 2026\.$/u);
    expect(row(spent, "video-reading").limit).toMatch(/ Used up today\.$/u);
    expect(row(rows({}, { aiBudgetLeftNanoUsd: 1_000_000_000 }), "video-scout").limit).toMatch(/ Not used up this month\.$/u);
    expect(atlasFeatureRows(FREE, { ...SERVER, aiBudgetLeftNanoUsd: 0 }, new Date("2026-12-31T23:59:59.000Z"))
      .find(({ id }) => id === "video-scout")!.limit).toMatch(/until 1 Jan 2027\.$/u);
    const unread = rows({}, { aiBudgetLeftNanoUsd: null, videoSecondsLeft: null });
    expect(row(unread, "video-scout").limit).toMatch(/ AskRigor couldn't read how much of it is used this month\.$/u);
    expect(row(unread, "video-reading").limit).toMatch(/ AskRigor couldn't read how much is used today\.$/u);
  });

  it("words the owner's library, a dev account's switches and the meaning judge for whom they serve", () => {
    expect(row(rows({ owner: true }), "owner-library").forYou).toBe("You are AskRigor's owner: when no open copy of a " +
      "paper is found, AskRigor gets it from your library.");
    const dev = rows({ devAccount: true }, { meaningJudge: { on: true, dailyCapUsd: 2.5 } });
    expect(row(dev, "meaning-judge")).toMatchObject({ on: true, limit: "At most $2.50 a day." });
    expect(row(dev, "findings-cards").forYou).toMatch(/As one of the owner's dev accounts, yours can have your AI turn this off, for regression runs\.$/u);
    const savingOff = { settings: { ...FREE.settings!, findingsSave: false } };
    expect(row(rows({ ...savingOff, devAccount: true }), "findings-cards")).toMatchObject({ on: false, forYou: "Turned off " +
      "for your account, for regression runs: the final check still checks each findings card, but saves none. Your AI " +
      "can turn it back on." });
    expect(row(rows(savingOff), "findings-cards").forYou).toMatch(/Ask AskRigor's owner to turn it back on\.$/u);
    const noteOff = rows({ settings: { ...FREE.settings!, plainAnswerNote: false, detailedLessonReports: true } });
    expect(row(noteOff, "plain-answer-note")).toMatchObject({ on: false, forYou: expect.stringContaining(
      "but the checked answer doesn't end with the note comparing the two.") });
    expect(row(noteOff, "detailed-lesson-reports")).toMatchObject({ on: true, forYou: "A lesson you send AskRigor about " +
      "what went wrong may carry a detailed report, which your AI shows you with the lesson before asking you to send it." });
    // A dev account without research access gets no judge: the final check needs research access.
    expect(row(rows({ devAccount: true, status: "REVOKED", mode: null, settings: null }), "meaning-judge"))
      .toMatchObject({ on: false, forYou: "It needs research access, above." });
  });

  it("shows individual On and Off states on an eligible account without a group badge", async () => {
    const { f, service } = await atlas({ dev: [SUBJECT] });
    await service.acceptFreeContributor(SUBJECT, agreement());
    const body = (await f.get("/atlas/account", await f.signIn(SUBJECT))).body;
    expect(featureOf(body, "meaning-judge").on).toBe("On");
    expect(featureOf(body, "research-planner").on).toBe("Off");
    expect(featureOf(body, "dev-accounts-only").on).toBe("");
  });

  it("distinguishes the owner's intended $7 daily ceiling from the judge's configured $10 cap", () => {
    const judge = createMeaningJudge({
      env: { ASKRIGOR_MEANING_JUDGE: "on", ASKRIGOR_MEANING_JUDGE_KEY_FILE: "/fixture",
        ASKRIGOR_MEANING_JUDGE_DAILY_CAP_USD: "10" },
      readFile: () => "synthetic-credential-for-atlas",
      client: () => ({ messages: { create: () => { throw new Error("unexpected model call"); } } }),
    });
    expect(judge.enabled).toBe(true);
    const dev = rows({ devAccount: true }, { meaningJudge: { on: judge.enabled, dailyCapUsd: judge.dailyCapUsd ?? null } });
    expect(row(dev, "meaning-judge").limit).toBe("At most $10 a day.");
    expect(row(dev, "dev-accounts-only").limit).toContain("a ceiling of $7 a day");
  });

  it("shows No dev-only features when the last dev-only feature has been promoted", () => {
    const promoted = devOnlyFeaturesFromRegistry(() => JSON.stringify({
      switches: [{ who: "everyone_by_setting", gates: "Available to everyone." }],
    }));
    expect(promoted).toEqual([]);
    expect(row(rows({}, { devOnlyFeatures: promoted }), "dev-accounts-only").forYou).toBe("No dev-only features.");
  });

  it("words the features only for the dev accounts for whom they serve, and says when their list can't be read", () => {
    const list = ["The first sentence.", "The second sentence."];
    for (const account of [{}, { devAccount: true }, { devAccount: true, status: "REVOKED" as const }]) {
      expect(row(rows(account, { devOnlyFeatures: list }), "dev-accounts-only")).toMatchObject({
        on: null, items: list, forYou: "These features are reserved for the owner's dev accounts; each runs only while its own server setting is on, and several are off.",
      });
    }
    const unread = row(rows({ devAccount: true }, { devOnlyFeatures: null }), "dev-accounts-only");
    expect(unread).toMatchObject({ on: null, forYou: "AskRigor couldn't read which of its features are only for the " +
      "owner's dev accounts just now." });
    expect(unread.items).toBeUndefined();
    // Only this row has a list.
    expect(atlasFeatureRows(FREE, SERVER, new Date(NOW)).filter(({ items }) => items !== undefined).map(({ id }) => id))
      .toEqual(["dev-accounts-only"]);
  });

  it("reads the list from the registry's entries only for the dev accounts, or none from a registry it can't read", () => {
    const registry = (switches: unknown) => () => JSON.stringify({ switches });
    expect(devOnlyFeaturesFromRegistry(registry([{ who: "dev", gates: "A." }, { who: "owner_tool", gates: "B." },
      { who: "dev_default", gates: "C." }, { who: "dev", gates: "D." }]))).toEqual(["A.", "D."]);
    expect(devOnlyFeaturesFromRegistry(registry([]))).toEqual([]);
    for (const unreadable of [() => "{", registry("none"), registry([null]), registry([{ who: "typo", gates: "A." }]), registry([{ who: "dev", gates: "" }]),
      registry([{ who: "dev" }]), () => { throw new Error("ENOENT"); }]) {
      expect(devOnlyFeaturesFromRegistry(unreadable)).toBeNull();
    }
    // The image carries the registry the page reads, beside the build it reads it from.
    const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf8");
    expect(dockerfile).toContain("\nCOPY docs/switches.json ./docs/switches.json\n");
    expect(dockerfile).toContain("\nCOPY --from=build /app/docs/switches.json ./docs/switches.json\n");
  });
});

describe("the features from the server's settings", () => {
  it("builds the runtime with the connector's service and the owner's account key, or makes its own service", () => {
    const secret = (fill: number) => Buffer.from(bytes(fill)).toString("base64url");
    const env = {
      ASKRIGOR_ATLAS_PARTICIPATION: "enabled",
      ASKRIGOR_ATLAS_SESSION_KEY_BASE64URL: secret(1),
      ASKRIGOR_ATLAS_PARTICIPANT_SECRET_BASE64URL: secret(2),
      ASKRIGOR_RESEARCH_ACCESS_ENABLED: "true",
      ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: "postgres://access@127.0.0.1:5432/askrigor_living_evidence",
      ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: secret(3),
      ASKRIGOR_ATLAS_AUTH0_CLIENT_ID: CLIENT_ID,
      ASKRIGOR_ATLAS_AUTH0_CLIENT_SECRET: CLIENT_SECRET,
      ASKRIGOR_OAUTH_ISSUER_URL: ISSUER,
      ASKRIGOR_OAUTH_JWKS_URL: `${ISSUER}.well-known/jwks.json`,
    };
    const research = { inspectByAccountKey: async () => { throw new Error("unused"); },
      activeAccountByKey: async () => { throw new Error("unused"); } };
    const shared = atlasParticipationFromEnv(env, { researchAccess: research, ownerSubjects: new Set([OWNER, " bad"]) });
    expect(shared?.features?.research).toBe(research);
    expect(shared?.features?.ownerAccountKeys).toEqual(new Set([researchAccountKeyForSubject(bytes(3), OWNER)]));
    const own = atlasParticipationFromEnv(env);
    expect(own?.features?.research).toBeInstanceOf(ResearchContributorAccessService);
    expect(own?.features?.ownerAccountKeys.size).toBe(0);
  });

  it("reads whether each feature is set up and what the ledgers leave, never a secret's value", async () => {
    const directory = await mkdtemp(join(tmpdir(), "askrigor-account-features-"));
    try {
      const secrets = {
        YOUTUBE_API_KEY: "synthetic-youtube-key-0123456789",
        ASKRIGOR_GEMINI_API_KEY: "synthetic-gemini-key-0123456789",
        ASKRIGOR_FINALIZATION_SIGNING_SECRET: "synthetic-finalization-secret-0123456789abcdef",
        ASKRIGOR_INFOACCESS_TOKEN: "synthetic-infoaccess-token-0123456789",
      };
      const env = {
        ...secrets,
        ASKRIGOR_GEMINI_BILLING: "none",
        ASKRIGOR_AI_BUDGET_LEDGER: join(directory, "ai-budget.json"),
        ASKRIGOR_AI_MONTHLY_BUDGET_USD: "50.00",
        ASKRIGOR_INFOACCESS_URL: "https://library.example/mcp",
        ASKRIGOR_REDDIT_READER_SSH_TARGET: "reader@reader.example",
        ASKRIGOR_REDDIT_READER_KEY_FILE: "/run/secrets/synthetic-reader-key",
        ASKRIGOR_REDDIT_READER_KNOWN_HOSTS_FILE: "/run/secrets/synthetic-known-hosts",
        ASKRIGOR_FINDINGS_LIBRARY: "enabled",
      };
      const month = new Date().toISOString().slice(0, 7);
      await writeFile(join(directory, "ai-budget.json"), `${JSON.stringify({ schema_version: 1, utc_month: month,
        monthly_limit_nano_usd: 50_000_000_000, charged_nano_usd: 49_250_000_000, updated_at: new Date().toISOString() })}\n`,
      { mode: 0o600 });
      const features = await atlasServerFeaturesFromEnv(env)();
      expect(features).toEqual({
        redditReader: true, youtube: true, gemini: true, aiBudgetLeftNanoUsd: 750_000_000,
        // No video ledger yet: the whole day is left.
        videoSecondsLeft: 28_800,
        // The process's own judge and shared answers, which these tests' environment leaves off.
        callerOwnedAi: false, meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: false, dailyCapUsd: null },
        researchReviewer: { on: false, dailyCapUsd: null }, secondReader: { on: false, dailyCapUsd: null },
        ownerLibrary: true, sharedAnswers: false, findingsLibrary: true, devOnlyFeatures: REGISTRY_DEV_ONLY,
      });
      for (const value of Object.values(secrets)) expect(JSON.stringify(features)).not.toContain(value);

      // Without the no-billing declaration Gemini is off, and its ledgers are not read.
      expect(await atlasServerFeaturesFromEnv({ ...env, ASKRIGOR_GEMINI_BILLING: "paid" })()).toMatchObject({
        gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null });
      expect(await atlasServerFeaturesFromEnv({})()).toEqual({ redditReader: false, youtube: false, gemini: false,
        aiBudgetLeftNanoUsd: null, videoSecondsLeft: null, callerOwnedAi: false, meaningJudge: { on: false, dailyCapUsd: null },
        researchPlanner: { on: false, dailyCapUsd: null }, researchReviewer: { on: false, dailyCapUsd: null },
        secondReader: { on: false, dailyCapUsd: null }, ownerLibrary: false, sharedAnswers: false, findingsLibrary: false,
        devOnlyFeatures: REGISTRY_DEV_ONLY });
      // The dev switch changes who makes the plan/readings, not the real server configuration.
      const keyFile = join(directory, "model-key");
      await writeFile(keyFile, "synthetic-credential-for-atlas", { mode: 0o600 });
      const paidSettings = {
        ASKRIGOR_MEANING_JUDGE: "on", ASKRIGOR_MEANING_JUDGE_KEY_FILE: keyFile,
        ASKRIGOR_MEANING_JUDGE_DAILY_CAP_USD: "1.25",
        ASKRIGOR_RESEARCH_PLANNER: "on", ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: keyFile,
        ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD: "1.75",
        ASKRIGOR_RESEARCH_REVIEWER: "on", ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD: "3",
        ASKRIGOR_SECOND_READER: "on", ASKRIGOR_SECOND_READER_BASE_URL: "https://fixture.invalid",
        ASKRIGOR_SECOND_READER_MODEL: "fixture", ASKRIGOR_SECOND_READER_KEY: "synthetic-credential-for-atlas",
        ASKRIGOR_SECOND_READER_PRICE_IN: "1", ASKRIGOR_SECOND_READER_PRICE_OUT: "2",
        ASKRIGOR_SECOND_READER_DAILY_CAP_USD: "4",
      };
      const actualSettings = {
        meaningJudge: { on: true, dailyCapUsd: 1.25 }, researchPlanner: { on: true, dailyCapUsd: 1.75 },
        researchReviewer: { on: true, dailyCapUsd: 3 }, secondReader: { on: true, dailyCapUsd: 4 },
      };
      for (const mode of ["dev", " dev ", "off", "trial", "on", ""]) {
        expect(await atlasServerFeaturesFromEnv({ ...paidSettings, ASKRIGOR_OWN_AI_PLANNER: mode })()).toMatchObject({
          callerOwnedAi: mode.trim() === "dev", ...actualSettings });
      }
      // Invalid combined server caps turn the planner off, even on the caller-owned path.
      expect(await atlasServerFeaturesFromEnv({ ...paidSettings, ASKRIGOR_OWN_AI_PLANNER: "dev",
        ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD: "100" })()).toMatchObject({
        callerOwnedAi: true, researchPlanner: { on: false, dailyCapUsd: null } });
      // A valid unbilled key without the receipt secret does not imply a problem with the key.
      const missingReceipt = await atlasServerFeaturesFromEnv({ ...env, ASKRIGOR_FINALIZATION_SIGNING_SECRET: undefined })(true);
      expect(missingReceipt.gemini).toBe(false);
      for (const id of ["credit-gemini-scout", "credit-gemini-video"]) {
        expect(missingReceipt.ownerCreditRows?.find(r => r.id === id)?.forYou)
          .toBe("Gemini is unavailable here. Check the key, the no-billing declaration and the reading receipt setup.");
      }
      // A ledger in an unsafe place cannot be read: null, and the page says so.
      expect(await atlasServerFeaturesFromEnv({ ...env, ASKRIGOR_AI_BUDGET_LEDGER: "relative/ai-budget.json" })())
        .toMatchObject({ gemini: true, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

import { readFileSync } from "node:fs";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService } from "@askrigor/evidence-repository";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { createResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import * as researchReceipts from "../apps/research-mcp/src/research-receipts.js";
import type { ResearchOperationHandler } from "../apps/research-mcp/src/research-operation.js";
import { comparisonCall, NOW, RECEIPTS, SECRET } from "./helpers/closing-comparison-cases.js";
import { FROZEN_FIXTURE_SURFACES, frozenSurfaceServer, frozenToolListPath, servedToolList }
  from "../scripts/freeze-tool-lists.mts";

vi.mock("node:crypto", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:crypto")>()),
  // Fix the random round ID so the test compares the whole result, including signed tokens.
  randomBytes: (length: number) => Buffer.alloc(length, 8),
}));

vi.mock("../apps/research-mcp/src/askrigor-holds.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../apps/research-mcp/src/askrigor-holds.js")>()),
  heldFor: async () => undefined,
}));

const SURFACES = ["/mcp", "/mcp/claude"] as const;
const signReceipt = researchReceipts.issueResearchReceipt;
const DEV = "test|trial-dev";
const OTHER = "test|trial-other";
const QUESTION = "How much does night-shift work contribute to insomnia?";
const REGISTRATION = { action: "register_plain_answer", plainAnswer: {
  researchTarget: QUESTION, text: "The contribution is uncertain.", claims: ["The contribution is uncertain."],
} };
const SELLER = "Example Meadow";
const SELLER_QUOTE = "Example Meadow: the Example Medicines Office listed a labeling recall and marked it closed.";
const RECORD = { seller: SELLER, check: {
  legal_name: "Meadow Products Ltd", other_names: ["Example Meadow", "Silver Meadow"],
  where_searched: ["Example Medicines Office, Exampleland"], answer_quote: SELLER_QUOTE,
  findings: [{ date: "2024-04-17", document_type: "recall", subject: "mislabeling",
    url: "https://regulator.example/recalls/meadow", reading: "first_hand", recall_started_by: "firm", closure: "closed" }],
} };
const FINAL_CALL = comparisonCall(["audited"], undefined, { receipts: [RECEIPTS.audited] });
const SELLER_CALL = { ...FINAL_CALL, answer_draft: FINAL_CALL.answer_draft + "\n\n" + SELLER_QUOTE,
  later_inputs: { ...FINAL_CALL.later_inputs as object, context_comparison: { status: "not_applicable" },
    seller_records: [RECORD] } };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type SeedWindow = "none" | "other" | "context";

async function connector(mode: string | undefined, surface: typeof SURFACES[number] = "/mcp/claude",
  seedWindow: SeedWindow = "none") {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  // The real receipt issuer uses a process-wide increasing order even when time is frozen. As in
  // first-look.test.ts, pin the order at the signing seam for each fresh arm; keep real signatures,
  // distinct increasing orders, all other claims/options, and every result byte.
  let nextOrder = NOW.getTime();
  vi.spyOn(researchReceipts, "issueResearchReceipt").mockImplementation((kind, claims, options) =>
    signReceipt(kind, claims.t === undefined ? claims : { ...claims, t: nextOrder++ }, options));
  vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", mode);
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_HRP_CORE", "trial");
  const blockedFetch = vi.fn(async () => { throw new Error("No network in the trial tests"); });
  vi.stubGlobal("fetch", blockedFetch);
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("context-seller-synthetic-identity-not-a-secret"),
  });
  for (const user of [DEV, OTHER]) await service.acceptFreeContributor(user, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION,
    eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true,
    proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  const devKey = service.accountKeyForSubject(DEV);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", devKey);
  // Isolate every arm's state; the process singleton captured real Date.now before fake time was installed.
  const fixedWindows = createResearchTrialWindows(() => NOW.getTime());
  if (seedWindow !== "none") {
    fixedWindows.set(devKey, {
      minutes: 10, claimAccounting: false, hrpCore: seedWindow === "other", indirectEvidence: false,
      ...(seedWindow === "context" ? { contextAndSeller: true } : {}),
    });
    expect(fixedWindows.window(devKey)).toMatchObject({
      hrpCore: seedWindow === "other", until: NOW.getTime() + 600_000,
    });
    expect(fixedWindows.window(devKey)?.contextAndSeller === true).toBe(seedWindow === "context");
  }
  const handlers = new Map<string, ResearchOperationHandler>();
  registerTools({ registerTool: (name: string, _config: unknown, handler: ResearchOperationHandler) => {
    handlers.set(name, handler);
  } } as unknown as McpServer, {
    mcpSurface: surface,
    researchAccessRequired: true,
    researchContributorAccessService: service,
    researchTrialWindows: fixedWindows,
    findingsLibrary: false,
    runningVersions: { hrp: "fixture-hrp", universal: "fixture-universal", build: "fixture-build" },
  });
  return async (name: string, input: Record<string, unknown>, user: string | null = DEV) => {
    const result = await handlers.get(name)!(structuredClone(input), { ...(surface === "/mcp" ? { _meta: { "openai/locale": "en-US" } } : {}),
      ...(user === null ? {} : { authInfo: {
      token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject: user },
    } }) });
    expect(blockedFetch).not.toHaveBeenCalled();
    return result;
  };
}

function plan(question = QUESTION, applies?: unknown, choice = "none") {
  return { action: "plan_research", later_inputs: {
    researchMenu: {
      research_target: question, steering_choice: choice,
      tasks: [{ task: "Read the evidence relevant to the question", kind: "study_search", could_change: "conclusion" }],
    },
    ...(applies === undefined ? {} : { context_applies: applies }),
  } };
}

const BASELINE_CALLS = [
  ["inspect", "manage_research_access", { action: "inspect" }],
  ["manifest", "get_protocol_manifest", { protocol: "hrp" }],
  ["manifest invalid", "get_protocol_manifest", {}],
  ["integrity", "verify_protocol_integrity", { protocol: "hrp" }],
  ["named existing rule", "load_protocol", { protocol: "hrp", section: "RiskContextualization" }],
  ["page", "load_protocol", { protocol: "hrp", page: 1 }],
  ["core", "load_protocol", { protocol: "hrp", section: "core" }],
  ["trial section", "load_protocol", { protocol: "hrp", section: "context_and_seller_trial" }],
  ["index", "load_protocol", { protocol: "hrp", section: "index" }],
  ["register", "manage_research_access", REGISTRATION],
  ["plan", "manage_research_access", plan()],
  ["plan with false declaration", "manage_research_access", plan(QUESTION, false)],
  ["plan with malformed declaration", "manage_research_access", plan(QUESTION, "yes")],
  ["plan with trial field", "manage_research_access", plan(QUESTION, true)],
  ["finalize", "finalize_research", FINAL_CALL],
  ["finalize with trial fields", "finalize_research", SELLER_CALL],
  ["finalize invalid", "finalize_research", { answer_draft: "No receipts." }],
] as const;

// Run each pair on this very checkout, not against a digest of a previous protocol version.
// Other users must stay unchanged even while the development account's context trial is actually open.
const INACTIVE_CASES = [
  ["development without a window", DEV, "none"],
  ["development with another switch", DEV, "other"],
  ["ordinary account", OTHER, "context"],
  ["no sign-in", null, "context"],
] as const;
const INACTIVE_SURFACES = SURFACES.flatMap(surface =>
  INACTIVE_CASES.map(([label, user, seedWindow]) => [surface, label, user, seedWindow] as const));

const WINDOW_CALLS = [
  ["window trial field", "manage_research_access", { action: "set_research_trial", later_inputs: {
    researchTrial: { minutes: 10, claimAccounting: false, hrpCore: true, indirectEvidence: false, contextAndSeller: true } } }],
  ["old window", "manage_research_access", { action: "set_research_trial", later_inputs: {
    researchTrial: { minutes: 10, claimAccounting: false, hrpCore: true, indirectEvidence: false } } }],
  ["inspect after old window", "manage_research_access", { action: "inspect" }],
] as const;

async function ordinaryResults(mode: string | undefined, surface: typeof SURFACES[number], user: string | null,
  seedWindow: SeedWindow) {
  const call = await connector(mode, surface, seedWindow);
  const results = new Map<string, Awaited<ReturnType<typeof call>>>();
  for (const [label, name, input] of BASELINE_CALLS) results.set(label, await call(name, input, user));
  const ask = plan(QUESTION, undefined, "Which age group matters?");
  const awaiting = await call("manage_research_access", ask, user);
  results.set("plan asks", awaiting);
  // A refusal (e.g. no sign-in) still gets tested for approval/replan, with a synthetic ordinary menu.
  const returned = awaiting.structuredContent?.you_decide_later_inputs as typeof ask.later_inputs | undefined;
  if (user !== null) expect(returned?.researchMenu, "signed-in plan asks").toBeDefined();
  const later = returned ?? ask.later_inputs;
  results.set("approved plan", await call("manage_research_access", { action: "plan_research", later_inputs: {
    ...later, researchMenu: { ...later.researchMenu, person_answered: true },
  } }, user));
  results.set("replan", await call("manage_research_access", { action: "plan_research", later_inputs: {
    ...later, researchMenu: { ...later.researchMenu, done: [1], steering_choice: "none", person_answered: true },
  } }, user));
  return results;
}

async function windowResults(mode: string | undefined, surface: typeof SURFACES[number], user: string | null,
  seedWindow: SeedWindow) {
  const call = await connector(mode, surface, seedWindow);
  const results = new Map<string, Awaited<ReturnType<typeof call>>>();
  for (const [label, name, input] of WINDOW_CALLS) {
    const result = await call(name, input, user);
    if (label === "old window" && user === DEV) {
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent?.researchTrial).toMatchObject({
        hrpCore: true, until: new Date(NOW.getTime() + 600_000).toISOString(),
      });
    }
    results.set(label, result);
  }
  return results;
}

function expectSameResults<T>(expected: Map<string, T>, actual: Map<string, T>, scenario: string) {
  expect([...actual.keys()]).toEqual([...expected.keys()]);
  for (const [label, result] of expected) {
    // A readable object diff first, then the full serialized bytes (no normalization).
    expect(actual.get(label), scenario + " / " + label).toEqual(result);
    expect(JSON.stringify(actual.get(label)), scenario + " / " + label + " serialized").toBe(JSON.stringify(result));
  }
}

describe("the context and seller trial", () => {
  it.each(INACTIVE_SURFACES)("matches absent and trial on %s / %s", async (surface, label, user, seedWindow) => {
    const absent = await ordinaryResults(undefined, surface, user, seedWindow);
    const trial = await ordinaryResults("trial", surface, user, seedWindow);
    expectSameResults(absent, trial, surface + " / " + label);
  });

  it.each(INACTIVE_SURFACES)("matches absent, off and an invalid setting for the window control on %s / %s",
    async (surface, label, user, seedWindow) => {
      // In trial mode set_research_trial legitimately names the extra switch; compare only equivalent off settings.
      const absent = await windowResults(undefined, surface, user, seedWindow);
      for (const mode of ["off", "on"]) {
        expectSameResults(absent, await windowResults(mode, surface, user, seedWindow), surface + " / " + label + " / " + mode);
      }
    });

  it("keeps every frozen public tool catalog unchanged during the trial", async () => {
    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "trial");
    for (const surface of FROZEN_FIXTURE_SURFACES) {
      expect(await servedToolList(frozenSurfaceServer(surface))).toEqual(
        JSON.parse(readFileSync(frozenToolListPath(surface), "utf8")));
    }
  });
});

describe("what the person's AI receives, before any paid run", () => {
  const cases = [
    ["risk-en", "How dangerous is night-shift work for insomnia?", true, true],
    ["benefit-en", "How much does the invented Evening Rest treatment help insomnia?", true, true],
    ["lookup-en", "What year was the invented Evening Rest trial published?", false, false],
    ["seller-en", "Which brand of the invented RestLeaf supplement should I buy: Meadow Rest or Harbor Rest?", false, true],
    ["risk-fr", "À quel point le travail de nuit est-il dangereux pour l'insomnie ?", true, true],
    ["benefit-fr", "Dans quelle mesure le traitement fictif Evening Rest aide-t-il contre l'insomnie ?", true, true],
    ["lookup-fr", "En quelle année l'essai fictif Evening Rest a-t-il été publié ?", false, false],
    ["seller-fr", "Quelle marque du complément fictif RestLeaf devrais-je acheter : Meadow Rest ou Harbor Rest ?", false, true],
  ] as const;
  it.each(SURFACES)("supplies the same complete rules and conditional instruction on %s", async (surface) => {
    const call = await connector("trial", surface);
    const window = await call("manage_research_access", { action: "set_research_trial", later_inputs: {
      researchTrial: { minutes: 15, claimAccounting: false, hrpCore: false, indirectEvidence: false, contextAndSeller: true },
    } });
    expect(window.isError).not.toBe(true);
    const load = (section: string) => call("load_protocol", { protocol: "hrp", section });
    const guide = await load("context_and_seller_trial");
    const guidance = guide.structuredContent?.context_and_seller_guidance as string;
    const { CONTEXT_AND_SELLER_GUIDANCE } = await import("../apps/research-mcp/src/context-and-seller-trial.js");
    expect(guidance).toBe(CONTEXT_AND_SELLER_GUIDANCE);
    expect(guide.content.some(block => block.type === "text" && block.text === guidance)).toBe(true);
    expect(guidance).toContain('name="SizeInContextOfAlternatives"');
    expect(guidance).toContain('name="NamedSellerRecordCheck"');
    expect(guidance).toContain("If no comparison turns up, record none found and move on.");
    expect(guidance).toContain("use your own available search and source-reading tools");
    expect(guidance).toContain("never another required round");
    expect(guide.structuredContent).not.toHaveProperty("manifest");
    expect(guide.structuredContent).not.toHaveProperty("scope_sha256");
    expect(Buffer.byteLength(JSON.stringify(guide))).toBeLessThan(surface === "/mcp" ? 60_000 : 150_000);
    expect(JSON.stringify(guide.structuredContent).length).toBeLessThan(49_000);
    const inspect = await call("manage_research_access", { action: "inspect" });
    expect(inspect.structuredContent?.next_step).toContain("context_and_seller_trial");
    const index = await load("index");
    const core = await load("core");
    expect(index.structuredContent?.context_and_seller_guidance).toContain("context_and_seller_trial");
    expect(core.structuredContent?.context_and_seller_guidance).toContain("context_and_seller_trial");
    const directPlan = await call("manage_research_access", plan(QUESTION));
    expect(directPlan.structuredContent?.next_step).toContain("context_and_seller_trial");
    expect(directPlan.structuredContent?.researchMenu).not.toHaveProperty("context_task");
    for (const [id, question, contextApplies] of cases) {
      expect((await load("context_and_seller_trial")).structuredContent?.context_and_seller_guidance).toBe(guidance);
      const registration = await call("manage_research_access", { action: "register_plain_answer", plainAnswer: {
        researchTarget: question, text: "Synthetic placeholder, not an answer.", claims: ["Synthetic placeholder, not an answer."],
      } });
      expect(registration.isError, id).not.toBe(true);
      expect(registration.structuredContent?.next_step).toContain("context_and_seller_trial");
      // A lookup needs no extra menu at all; check the false-declaration path separately without claiming the AI used it.
      const menu = await call("manage_research_access", plan(question, contextApplies));
      expect(menu.isError).not.toBe(true);
      if (contextApplies) {
        expect(menu.structuredContent?.researchMenu).toMatchObject({ context_task: expect.stringContaining("make one context search") });
      } else expect(menu.structuredContent?.researchMenu).not.toHaveProperty("context_task");
    }
    await call("manage_research_access", { action: "set_research_trial", later_inputs: {
      researchTrial: { minutes: 0, claimAccounting: false, hrpCore: false, indirectEvidence: false, contextAndSeller: true },
    } });
  });
});

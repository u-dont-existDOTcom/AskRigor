import { readFileSync } from "node:fs";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService } from "@askrigor/evidence-repository";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { createResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { SHORT_SELLER_GUIDANCE, SHORT_CONTEXT_GUIDANCE } from "../apps/research-mcp/src/context-and-seller-trial.js";
import { contextAndSellerModeFromEnv } from "../apps/research-mcp/src/config.js";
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

type SeedWindow = "none" | "other" | "context" | "expired";
type TestSurface = typeof SURFACES[number] | "/mcp/gemini";

async function connector(mode: string | undefined, surface: TestSurface = "/mcp/claude",
  seedWindow: SeedWindow = "none", action = false) {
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
  const fixedWindows = createResearchTrialWindows(() => Date.now());
  if (seedWindow !== "none") {
    fixedWindows.set(devKey, {
      minutes: 10, claimAccounting: false, hrpCore: seedWindow === "other", indirectEvidence: false,
      ...(seedWindow === "context" || seedWindow === "expired" ? { contextAndSeller: true } : {}),
    });
    expect(fixedWindows.window(devKey)).toMatchObject({
      hrpCore: seedWindow === "other", until: NOW.getTime() + 600_000,
    });
    expect(fixedWindows.window(devKey)?.contextAndSeller === true).toBe(seedWindow === "context" || seedWindow === "expired");
    if (seedWindow === "expired") vi.setSystemTime(NOW.getTime() + 600_001);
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
      ...(action ? { surface: "action" as const } : {}),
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
  it.each(INACTIVE_SURFACES)("matches absent, trial and short on %s / %s", async (surface, label, user, seedWindow) => {
    const absent = await ordinaryResults(undefined, surface, user, seedWindow);
    for (const mode of ["trial", "short"]) {
      const trial = await ordinaryResults(mode, surface, user, seedWindow);
      expectSameResults(absent, trial, surface + " / " + label + " / " + mode);
    }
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
    for (const mode of ["trial", "short"]) {
      vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", mode);
      for (const surface of FROZEN_FIXTURE_SURFACES) {
        expect(await servedToolList(frozenSurfaceServer(surface))).toEqual(
          JSON.parse(readFileSync(frozenToolListPath(surface), "utf8")));
      }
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


// W177 compares complete results, not just the added string. The only permitted change in a
// successful research go-ahead is the two exact spans (seller only in the light lane).
type Result = Awaited<ReturnType<Awaited<ReturnType<typeof connector>>>>;
const SHORT_SPANS = [SHORT_SELLER_GUIDANCE, SHORT_CONTEXT_GUIDANCE] as const;
function count(haystack: string, needle: string): number { return haystack.split(needle).length - 1; }
function textOf(result: Result): string {
  return result.content.filter(block => block.type === "text").map(block => block.text).join("\n");
}
function expectShort(result: Result, seller: boolean, context: boolean, surface: TestSurface) {
  const visible = textOf(result);
  const structured = JSON.stringify(result.structuredContent ?? {});
  for (const [index, span] of SHORT_SPANS.entries()) {
    const occurrences = (index === 0 ? seller : context) ? 1 : 0;
    expect(count(visible, span), surface + " text / " + span).toBe(occurrences);
    expect(count(structured, span), surface + " structured / " + span).toBe(occurrences);
  }
  if (seller) {
    expect(result.structuredContent?.next_step).toContain(SHORT_SELLER_GUIDANCE);
    if (surface === "/mcp/claude") {
      // The pinned base mirrors structuredContent as one final text block. Don't duplicate in free text.
      const last = result.content.at(-1);
      expect(last).toMatchObject({ type: "text", text: JSON.stringify(result.structuredContent) });
      expect(result.content.slice(0, -1).map(block => block.type === "text" ? block.text : "").join("\n"))
        .not.toContain(SHORT_SELLER_GUIDANCE);
    }
  }
}
function withoutShort(result: Result): string {
  // Exact removal only from these server-authored spans; the synthetic test inputs contain neither.
  return SHORT_SPANS.reduce((serialized, span) => serialized.replaceAll(" " + span, ""), JSON.stringify(result));
}
function expectOnlyShort(before: Result, after: Result, surface: TestSurface, seller: boolean, context: boolean) {
  expectShort(after, seller, context, surface);
  expect(withoutShort(after)).toBe(JSON.stringify(before));
}

describe("W177 — only the short directions in the existing window", () => {
  it("admits exactly off, trial and short for this switch", () => {
    for (const value of ["off", "trial", "short"] as const) expect(contextAndSellerModeFromEnv(value)).toBe(value);
    for (const value of ["", "on", "dev", "enabled", "SHORT"]) expect(contextAndSellerModeFromEnv(value)).toBe("off");
    expect(contextAndSellerModeFromEnv(" short ")).toBe("short");
  });

  it.each(SURFACES)("all ordinary active-account results are exact off parity except the approved directions on %s", async surface => {
    const before = await ordinaryResults("off", surface, DEV, "context");
    const after = await ordinaryResults("short", surface, DEV, "context");
    let goAheads = 0;
    for (const [label, result] of before) {
      const current = after.get(label)!;
      const menu = current.structuredContent?.researchMenu as { next?: string; lane?: string; target_matches_plain_answer?: boolean } | undefined;
      const applicable = current.isError !== true && menu?.next === "go_on" && menu.target_matches_plain_answer !== false;
      expectOnlyShort(result, current, surface, applicable, applicable && menu?.lane !== "light");
      if (applicable) goAheads++;
    }
    expect(goAheads).toBeGreaterThan(0);
    expectShort(after.get("plan asks")!, false, false, surface);
    expectShort(after.get("approved plan")!, true, true, surface);
    // The actual replan's ordinary result determines whether it goes on or waits, not the presence of a done list.
    expect(after.get("trial section")?.isError).toBe(true);
    expect(after.get("finalize with trial fields")).toEqual(before.get("finalize with trial fields"));
  });

  it.each(SURFACES)("admits the existing window, then refuses to send directions when closed, expired or unenrolled on %s", async surface => {
    const call = await connector("short", surface);
    expectShort(await call("manage_research_access", plan()), false, false, surface);
    const set = (minutes: number, user: string = DEV) => call("manage_research_access", { action: "set_research_trial", later_inputs: {
      researchTrial: { minutes, claimAccounting: false, hrpCore: false, indirectEvidence: false, contextAndSeller: true },
    } }, user);
    expect((await set(10, OTHER)).isError).toBe(true);
    expect((await set(10)).structuredContent?.researchTrial).toMatchObject({ contextAndSeller: true });
    expectShort(await call("manage_research_access", plan()), true, true, surface);
    expectShort(await call("manage_research_access", plan(), "test|unenrolled"), false, false, surface);
    await set(0);
    expectShort(await call("manage_research_access", plan()), false, false, surface);
    const expired = await connector("short", surface, "expired");
    expectShort(await expired("manage_research_access", plan()), false, false, surface);
  });

  it.each(SURFACES)("seller only in the light lane, none on a wrong target/refused menu on %s", async surface => {
    const light = { action: "plan_research", later_inputs: { researchMenu: {
      research_target: "Which line names the fictitious Fern Hill maker in the invented registry?",
      lane: "light", steering_choice: "none",
      tasks: [{ task: "Open the named registry page and quote its relevant line", kind: "other", could_change: "conclusion" }],
    } } };
    const off = await connector("off", surface, "context");
    const before = await off("manage_research_access", light);
    expect(before.structuredContent?.researchMenu).toMatchObject({ lane: "light", next: "go_on" });
    const short = await connector("short", surface, "context");
    expectOnlyShort(before, await short("manage_research_access", light), surface, true, false);
    const registration = await short("manage_research_access", REGISTRATION);
    const receipt = registration.structuredContent?.research_receipt;
    expect(typeof receipt).toBe("string");
    const mismatch = plan("A different invented research target");
    const wrong = await short("manage_research_access", { ...mismatch, later_inputs: {
      researchMenu: { ...mismatch.later_inputs.researchMenu, plain_answer_receipt: receipt },
    } });
    expect(wrong.structuredContent?.researchMenu).toMatchObject({ target_matches_plain_answer: false });
    expectShort(wrong, false, false, surface);
    const refused = await short("manage_research_access", { action: "plan_research", later_inputs: { researchMenu: {} } });
    expect(refused.isError).toBe(true);
    expectShort(refused, false, false, surface);
  });

  it.each([["/mcp", true], ["/mcp/gemini", false]] as const)("no short arm on excluded surface %s (Action=%s)", async (surface, action) => {
    const off = await connector("off", surface, "context", action);
    const before = await off("manage_research_access", plan());
    const short = await connector("short", surface, "context", action);
    const after = await short("manage_research_access", plan());
    expect(after).toEqual(before);
    expectShort(after, false, false, surface);
    expect((await short("manage_research_access", WINDOW_CALLS[0][2])).isError).toBe(true);
  });

  it.each(SURFACES)("captures whole synthetic seller and context plan results on %s, all three arms", async surface => {
    // These questions are invented for this proof; not the private model-trial questions.
    const cases = [
      ["seller", "Is the fictitious Linden Finch brand safe to buy if its invented regulator register shows no warning?", false],
      ["context", "How large is the risk of sleep disruption from an invented night-work schedule beside other causes?", true],
    ] as const;
    for (const [kind, question, applies] of cases) {
      let baseline: Result | undefined;
      for (const mode of ["off", "trial", "short"] as const) {
        const call = await connector(mode, surface, "context");
        const planned = plan(question, mode === "trial" ? applies : undefined);
        const result = await call("manage_research_access", { ...planned, later_inputs: { ...planned.later_inputs,
          researchMenu: { ...planned.later_inputs.researchMenu, tasks: [kind === "seller"
            ? { task: "Check the invented official register for the named brand and any warning", kind: "other", could_change: "conclusion" }
            : { task: "Read evidence of the sleep risk and compare the main causes if the evidence permits", kind: "study_search", could_change: "conclusion" }] },
        } });
        expect(result.isError).not.toBe(true);
        expect(result.structuredContent?.researchMenu).toMatchObject({ next: "go_on" });
        if (mode === "off") baseline = result;
        if (mode === "short") expectOnlyShort(baseline!, result, surface, true, true);
        if (mode === "trial") {
          expectShort(result, false, false, surface);
          if (applies) expect(result.structuredContent?.researchMenu).toHaveProperty("context_task");
        }
        // A single complete machine-readable line for every returned result in hosted CI, including
        // content block boundaries and the structured half. Byte counts are UTF-8, not character counts.
        const bytes = {
          text: result.content.reduce((sum, block) => sum + (block.type === "text" ? Buffer.byteLength(block.text) : 0), 0),
          structured: Buffer.byteLength(JSON.stringify(result.structuredContent ?? {})),
          wire: Buffer.byteLength(JSON.stringify(result)),
        };
        if (process.env.CI) console.log("W177_CAPTURE " + JSON.stringify({ kind, question, surface, mode, bytes, result }));
      }
    }
  });
});

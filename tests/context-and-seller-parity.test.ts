import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService } from "@askrigor/evidence-repository";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import type { ResearchOperationHandler } from "../apps/research-mcp/src/research-operation.js";
import { comparisonCall, NOW, RECEIPTS, SECRET } from "./helpers/closing-comparison-cases.js";
import { FROZEN_TOOL_LIST_SURFACES, frozenSurfaceServer, frozenToolListPath, servedToolList }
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

// Complete serialized MCP output digests from detached current line at 26cfd3b61783dda6f3c41ef3d11febf36183bf47, with the same fixed clock and entropy.
const FIXTURE = new URL("./fixtures/context-and-seller-current-line-off.json", import.meta.url);
const SURFACES = ["/mcp", "/mcp/claude"] as const;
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
});

async function connector(mode: string | undefined, surface: typeof SURFACES[number] = "/mcp/claude") {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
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
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(DEV));
  const handlers = new Map<string, ResearchOperationHandler>();
  registerTools({ registerTool: (name: string, _config: unknown, handler: ResearchOperationHandler) => {
    handlers.set(name, handler);
  } } as unknown as McpServer, {
    mcpSurface: surface,
    researchAccessRequired: true,
    researchContributorAccessService: service,
    findingsLibrary: false,
    runningVersions: { hrp: "fixture-hrp", universal: "fixture-universal", build: "fixture-build" },
  });
  return async (name: string, input: Record<string, unknown>, user: string | null = DEV) => {
    const result = await handlers.get(name)!(input, { ...(surface === "/mcp" ? { _meta: { "openai/locale": "en-US" } } : {}),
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
  ["window trial field", "manage_research_access", { action: "set_research_trial", later_inputs: {
    researchTrial: { minutes: 10, claimAccounting: false, hrpCore: true, indirectEvidence: false, contextAndSeller: true } } }],
  ["old window", "manage_research_access", { action: "set_research_trial", later_inputs: {
    researchTrial: { minutes: 10, claimAccounting: false, hrpCore: true, indirectEvidence: false } } }],
  ["inspect after old window", "manage_research_access", { action: "inspect" }],
] as const;

describe("the context and seller trial", () => {
  it("returns the pinned line's exact result bytes when disabled, including requests with trial fields", async () => {
    const digests: Record<string, Record<string, string>> = {};
    for (const surface of SURFACES) {
      const call = await connector("off", surface);
      const calls: Record<string, string> = {};
      for (const [label, name, input] of BASELINE_CALLS) {
        const result = await call(name, input);
        calls[label] = createHash("sha256").update(JSON.stringify(result)).digest("hex");
      }
      const awaiting = await call("manage_research_access", plan(QUESTION, undefined, "Which age group matters?"));
      calls["plan asks"] = createHash("sha256").update(JSON.stringify(awaiting)).digest("hex");
      const later = awaiting.structuredContent?.you_decide_later_inputs as { researchMenu: Record<string, unknown> };
      expect(later?.researchMenu).toBeDefined();
      const approval = await call("manage_research_access", { action: "plan_research", later_inputs: {
        ...later, researchMenu: { ...later.researchMenu, person_answered: true },
      } });
      calls["approved plan"] = createHash("sha256").update(JSON.stringify(approval)).digest("hex");
      const replan = await call("manage_research_access", { action: "plan_research", later_inputs: {
        ...later, researchMenu: { ...later.researchMenu, done: [1], steering_choice: "none", person_answered: true },
      } });
      calls["replan"] = createHash("sha256").update(JSON.stringify(replan)).digest("hex");
      for (const [label, user] of [["ordinary account", OTHER], ["anonymous", null]] as const) {
        for (const [name, input] of [["manage_research_access", { action: "inspect" }],
          ["load_protocol", { protocol: "hrp", section: "index" }]] as const) {
          const result = await call(name, input, user);
          calls[label + " " + name] = createHash("sha256").update(JSON.stringify(result)).digest("hex");
        }
      }
      digests[surface] = calls;
      vi.useRealTimers();
    }
    expect(digests).toEqual(JSON.parse(readFileSync(FIXTURE, "utf8")));
  });

  it("keeps every frozen public tool catalog unchanged during the trial", async () => {
    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "trial");
    for (const surface of FROZEN_TOOL_LIST_SURFACES) {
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
    // The two clients get the same instruction; one full actual Claude result is enough to print that shared text.
    if (surface === "/mcp/claude") console.log("W95_GUIDE=" + JSON.stringify({ guide,
      inspect_next_step: inspect.structuredContent?.next_step,
      index_trial_pointer: index.structuredContent?.context_and_seller_guidance,
      core_trial_pointer: core.structuredContent?.context_and_seller_guidance,
      direct_plan_next_step: directPlan.structuredContent?.next_step }));
    for (const [id, question, contextApplies, research] of cases) {
      expect((await load("context_and_seller_trial")).structuredContent?.context_and_seller_guidance).toBe(guidance);
      const registration = await call("manage_research_access", { action: "register_plain_answer", plainAnswer: {
        researchTarget: question, text: "Synthetic placeholder, not an answer.", claims: ["Synthetic placeholder, not an answer."],
      } });
      expect(registration.isError).not.toBe(true);
      expect(registration.structuredContent?.next_step).toContain("context_and_seller_trial");
      // A lookup needs no extra menu at all; check the false-declaration path separately without claiming the AI used it.
      const menu = await call("manage_research_access", plan(question, contextApplies));
      expect(menu.isError).not.toBe(true);
      if (contextApplies) {
        expect(menu.structuredContent?.researchMenu).toMatchObject({ context_task: expect.stringContaining("make one context search") });
      } else expect(menu.structuredContent?.researchMenu).not.toHaveProperty("context_task");
      if (surface === "/mcp/claude") console.log("W95_CASE=" + JSON.stringify({ id, question, contextApplies,
        registration, menu: research ? menu : undefined, lookup_no_extra_task: research ? undefined : true }));
    }
    await call("manage_research_access", { action: "set_research_trial", later_inputs: {
      researchTrial: { minutes: 0, claimAccounting: false, hrpCore: false, indirectEvidence: false, contextAndSeller: true },
    } });
  });
});

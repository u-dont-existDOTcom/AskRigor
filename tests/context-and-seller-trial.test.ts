import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService } from "@askrigor/evidence-repository";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HRP_CORE_RESULT_LIMITS } from "../apps/research-mcp/src/hrp-core.js";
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

// Complete serialized MCP output digests from detached main at 7c6aa895, with the same fixed clock and entropy.
const FIXTURE = new URL("./fixtures/context-and-seller-trial-off.json", import.meta.url);
const SURFACES = ["/mcp", "/mcp/claude"] as const;
const DEV = "test|trial-dev";
const OTHER = "test|trial-other";
const QUESTION = "How much does night-shift work contribute to insomnia?";
const GUIDANCE = "later_inputs.seller_records";
const REMINDER = "read the context and seller trial declarations in the HRP index";
const CONTEXT_LIMIT = "The AI did not declare whether it gave comparison context, found none, or judged it inapplicable.";
const SELLER_LIMIT = "The AI did not give a complete declaration of which sellers needed a regulator-record check.";
const UNCHECKED_LIMIT = "At least one declared seller lacks a complete regulator-record check reported beside its name.";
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

function resultText(result: CallToolResult): string {
  return result.content.map((block) => block.type === "text" ? block.text : "").join("\n");
}

const BASELINE_CALLS = [
  ["inspect", "manage_research_access", { action: "inspect" }],
  ["index", "load_protocol", { protocol: "hrp", section: "index" }],
  ["register", "manage_research_access", REGISTRATION],
  ["plan", "manage_research_access", plan()],
  ["plan with trial field", "manage_research_access", plan(QUESTION, true)],
  ["finalize", "finalize_research", FINAL_CALL],
  ["finalize with trial fields", "finalize_research", SELLER_CALL],
] as const;

describe("the context and seller trial", () => {
  it("returns main's exact result bytes when disabled, including requests with trial fields", async () => {
    const digests: Record<string, Record<string, string>> = {};
    for (const surface of SURFACES) {
      const call = await connector("off", surface);
      const calls: Record<string, string> = {};
      for (const [label, name, input] of BASELINE_CALLS) {
        const result = await call(name, input);
        calls[label] = createHash("sha256").update(JSON.stringify(result)).digest("hex");
      }
      digests[surface] = calls;
      vi.useRealTimers();
    }
    expect(digests).toEqual(JSON.parse(readFileSync(FIXTURE, "utf8")));
  });

  it.each(SURFACES)("fits guidance in the HRP index and restricts it to trial accounts on %s", async (surface) => {
    const call = await connector("enabled", surface);
    const index = { protocol: "hrp", section: "index" };
    const enabled = await call("load_protocol", index);
    expect(enabled.structuredContent?.context_and_seller_guidance).toContain(GUIDANCE);
    expect(resultText(enabled)).toContain("Follow HRP's SizeInContextOfAlternatives.");
    expect(resultText(enabled)).toContain("Follow HRP's NamedSellerRecordCheck.");
    const indexBytes = Buffer.byteLength(JSON.stringify(enabled), "utf8");
    if (surface === "/mcp") {
      expect(indexBytes).toBeLessThan(HRP_CORE_RESULT_LIMITS.chatGptBytes);
    } else {
      expect(indexBytes).toBeLessThan(HRP_CORE_RESULT_LIMITS.wholeBytes);
      expect(JSON.stringify(enabled.structuredContent).length).toBeLessThan(HRP_CORE_RESULT_LIMITS.structuredCharacters);
    }
    expect(resultText(await call("load_protocol", index, OTHER))).not.toContain(GUIDANCE);
    const registration = await call("manage_research_access", REGISTRATION);
    expect(registration.structuredContent?.context_and_seller_guidance).toContain(REMINDER);
    expect(resultText(registration)).not.toContain(GUIDANCE);
    expect(resultText(await call("manage_research_access", REGISTRATION, OTHER))).not.toContain(REMINDER);
    const inspect = { action: "inspect" };
    expect(resultText(await call("manage_research_access", inspect))).toContain(REMINDER);
    expect(resultText(await call("manage_research_access", inspect, OTHER))).not.toContain(REMINDER);
    expect(resultText(await call("load_protocol", index, null))).not.toContain(GUIDANCE);
    for (const disabledValue of [undefined, "ENABLED", " enabled "]) {
      vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", disabledValue);
      expect(resultText(await call("load_protocol", index))).not.toContain(GUIDANCE);
    }
  });

  it("keeps the published catalogs unchanged when enabled", async () => {
    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "enabled");
    for (const surface of FROZEN_TOOL_LIST_SURFACES) {
      expect(await servedToolList(frozenSurfaceServer(surface))).toEqual(
        JSON.parse(readFileSync(frozenToolListPath(surface), "utf8")));
    }
  });

  it("returns one context task when the AI declares applicability and carries it across steering", async () => {
    const call = await connector("enabled");
    const result = await call("manage_research_access", plan(QUESTION, true, "Which age group matters to you?"));
    expect(result.structuredContent).toMatchObject({
      researchMenu: { next: "ask", context_task: expect.stringContaining("one context search") },
      you_decide_later_inputs: { context_applies: true },
    });
    expect(resultText(result)).toContain("following HRP's SizeInContextOfAlternatives");

    const continuation = result.structuredContent!.you_decide_later_inputs as {
      researchMenu: { person_answered: unknown };
    };
    continuation.researchMenu.person_answered = true;
    const continued = await call("manage_research_access", { action: "plan_research", later_inputs: continuation });
    expect(continued.structuredContent?.researchMenu).toMatchObject({
      next: "go_on", context_task: expect.stringContaining("Reuse that result when replanning"),
    });

    for (const question of [
      "What year did the Example Health Agency publish its insomnia guide?",
      "What dose does the fictional Restwell label give?",
      "How does light reach the brain's circadian clock?",
    ]) {
      const excluded = await call("manage_research_access", plan(question, false));
      expect(excluded.structuredContent?.researchMenu, question).toBeDefined();
      expect(excluded.structuredContent?.researchMenu, question).not.toHaveProperty("context_task");
    }
    const unlisted = await call("manage_research_access", plan(QUESTION, true), OTHER);
    expect(unlisted.structuredContent?.researchMenu).not.toHaveProperty("context_task");
    // Identical wording has no special status. Only a boolean judgment can add work.
    for (const invalid of [undefined, false, "true"]) {
      const ordinary = await call("manage_research_access", plan(QUESTION, invalid));
      expect(ordinary.structuredContent?.researchMenu).toBeDefined();
      expect(ordinary.structuredContent?.researchMenu).not.toHaveProperty("context_task");
    }
  });

  it("accepts a seller check and a context result, and reports missing checks without a new round", async () => {
    const call = await connector("enabled");
    const accepted = await call("finalize_research", SELLER_CALL);
    expect(accepted.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [], next_step_kinds: [] });
    expect(accepted.structuredContent?.limits).not.toContain(CONTEXT_LIMIT);
    expect(accepted.structuredContent?.limits).not.toContain(SELLER_LIMIT);
    expect(accepted.structuredContent?.limits).not.toContain(UNCHECKED_LIMIT);

    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "off");
    const control = await call("finalize_research", FINAL_CALL);
    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "enabled");
    const omitted = await call("finalize_research", FINAL_CALL);
    expect(omitted.structuredContent).toMatchObject({
      status: "ready_with_limits", limits: [...control.structuredContent?.limits as string[], CONTEXT_LIMIT, SELLER_LIMIT],
      next_steps: [], next_step_kinds: [],
    });
    const partial = await call("finalize_research", { ...SELLER_CALL, later_inputs: {
      ...SELLER_CALL.later_inputs, context_comparison: { status: "none_found" },
      seller_records: [RECORD, { seller: "Example Harbor" }],
    } });
    expect(partial.structuredContent).toMatchObject({
      status: "ready_with_limits", limits: expect.arrayContaining([UNCHECKED_LIMIT]), next_steps: [], next_step_kinds: [],
    });
    expect(partial.structuredContent?.limits).not.toContain(CONTEXT_LIMIT);
    const mismatched = await call("finalize_research", { ...SELLER_CALL, later_inputs: {
      ...SELLER_CALL.later_inputs, seller_records: [{ ...RECORD, check: { ...RECORD.check, answer_quote: SELLER } }],
    }, answer_draft: FINAL_CALL.answer_draft });
    expect(mismatched.structuredContent?.limits).toEqual(expect.arrayContaining([UNCHECKED_LIMIT]));
    const compared = await call("finalize_research", { ...FINAL_CALL, later_inputs: {
      ...FINAL_CALL.later_inputs as object, context_comparison: { status: "given" }, seller_records: [],
    } });
    expect(compared.structuredContent?.limits).not.toContain(CONTEXT_LIMIT);
    expect(compared.structuredContent?.limits).not.toContain(SELLER_LIMIT);
    const ordinary = await call("finalize_research", FINAL_CALL, OTHER);
    expect(ordinary.structuredContent?.limits).not.toContain(CONTEXT_LIMIT);
    expect(ordinary.structuredContent?.limits).not.toContain(SELLER_LIMIT);
  });

  it("keeps existing blocking work identical with complete, missing and malformed trial declarations", async () => {
    const call = await connector("enabled");
    const blocked = { ...FINAL_CALL, receipts: ["synthetic-invalid-receipt"] };
    const control = await call("finalize_research", blocked, OTHER);
    expect(control.structuredContent?.status).toBe("not_ready");
    for (const declarations of [
      {},
      { context_comparison: { status: "not_applicable" }, seller_records: [] },
      { context_comparison: "given", seller_records: [{ unknown_field: true }] },
    ]) {
      const enabled = await call("finalize_research", { ...blocked, later_inputs: {
        ...blocked.later_inputs as object, ...declarations,
      } });
      expect(enabled.structuredContent?.status).toBe("not_ready");
      expect(enabled.structuredContent?.next_steps).toEqual(control.structuredContent?.next_steps);
      expect(enabled.structuredContent?.next_step_kinds).toEqual(control.structuredContent?.next_step_kinds);
    }
  });
});

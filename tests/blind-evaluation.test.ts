import {
  InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blindEvaluationEnabled, blindFinalInput, blindOperation,
} from "../apps/research-mcp/src/blind-evaluation.js";
import { findingsSaveOff } from "../apps/research-mcp/src/later-inputs.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import type { ResearchOperationHandler } from "../apps/research-mcp/src/research-operation.js";
import {
  issueResearchReceipt, researchTargetDigest, verifyResearchReceipt,
} from "../apps/research-mcp/src/research-receipts.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";

const secret = "blind-evaluation-synthetic-signing-key-0123456789";
const target = "Zentarine in Velmor syndrome";
const question = {
  receipts: [], research_target: target, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "researched", key_sources: [], answer_draft: "A synthetic research answer.",
  absence_claims: [], scale_results: [], binary_results: [], safety_claims: [], safety_question: false,
  key_terms: [], recommendations: [], mechanism_claims: [], user_observations: [], proposed_tests: [],
};
const subject = "auth0|synthetic-blind-evaluation";
const auth = { authInfo: {
  token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
  expiresAt: Math.floor(Date.now() / 1_000) + 300, extra: { subject },
} };
async function contributor() {
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 19),
  });
  await service.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  return service;
}

function toolsFor(options: RegisterToolsOptions = {}) {
  const tools = new Map<string, ResearchOperationHandler>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: ResearchOperationHandler) =>
    tools.set(name, execute) } as never, options);
  return tools;
}

describe("a dedicated blind evaluation process", () => {
  beforeEach(() => {
    vi.stubEnv("ASKRIGOR_BLIND_EVALUATION", "enabled");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("selects isolation on the server and preserves independent research", async () => {
    expect(blindEvaluationEnabled()).toBe(true);
    expect(blindEvaluationEnabled("off")).toBe(false);
    const discovery = vi.fn(async () => ({ content: [] }));
    await blindOperation("search_pubmed", discovery)({ query: "zentarine" });
    expect(discovery).toHaveBeenCalledOnce();
  });

  it.each(["/mcp", "/mcp/claude", "/mcp/gemini"] as const)(
    "blocks public lookup, fallback, review and publication before any store on %s", async (mcpSurface) => {
      const touched = vi.fn(() => { throw new Error("blind trial reached a repository"); });
      const tools = toolsFor({
        mcpSurface, researchContributorAccessService: await contributor(), findingsLibrary: true,
        atlasLookupSource: { search: touched } as never, atlasLookupReader: touched as never,
        atlasReviewEnabled: true, atlasReview: { store: { get: touched } } as never,
        researchDossiers: { append: touched } as never, findingsSave: touched, findingsKeep: touched,
      });
      for (const name of [
        "search_research_frontiers", "get_research_frontier", "save_research_findings",
        "submit_research_contribution", "review_research_contribution", "review_evidence_gap_submissions",
        "submit_lesson_candidate",
      ]) {
        const result = await tools.get(name)!({ query: "zentarine", research_target: target }, auth);
        expect(result.isError).toBe(true);
        expect(JSON.stringify(result.content)).toContain("Blind evaluation");
      }
      for (const action of ["inspect_own_dossier", "publish_own_dossier", "share_report", "set_findings_save"]) {
        const result = await tools.get("manage_research_access")!({ action }, auth);
        expect(result.isError).toBe(true);
        expect(JSON.stringify(result.content)).toContain("Blind evaluation");
      }
      expect(touched).not.toHaveBeenCalled();
    },
  );

  it("lets a contributor register independently without any cached finding or owner pointer", async () => {
    const tools = toolsFor({ researchContributorAccessService: await contributor() });
    const result = await tools.get("manage_research_access")!({ action: "register_plain_answer", plainAnswer: {
      researchTarget: "How do I peel sweet potatoes and get into a flow state?",
      text: "Peel the sweet potatoes with a peeler.", claims: ["Peel the sweet potatoes with a peeler."],
    } }, auth);
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ ok: true });
    expect(result.structuredContent).not.toHaveProperty("askrigor_holds");
  });

  it("overrides conflicting requests to save without changing unrelated declarations or caller inputs", () => {
    for (const later_inputs of [{ findings_save: "on", asked: target },
      JSON.stringify({ findings_save: true, asked: target })]) {
      const raw = { findings_save: true, later_inputs };
      const copy = structuredClone(raw);
      const isolated = blindFinalInput(raw);
      expect(findingsSaveOff(isolated)).toBe(true);
      expect(JSON.stringify(isolated.later_inputs)).toContain(target);
      expect(raw).toEqual(copy);
    }
  });

  it("keeps the ordinary evidence gate and signs a passing independent check as ineligible for saving", async () => {
    const touched = vi.fn(() => { throw new Error("blind trial reached a writer"); });
    const check = toolsFor({ findingsLibrary: true, findingsSave: touched, findingsKeep: touched,
      researchDossiers: { append: touched } as never }).get("finalize_research")!;
    const result = await check({ ...question, later_inputs: { findings_save: "on" } }, {});
    expect(result.structuredContent?.status).toBe("ready_with_limits");
    expect(JSON.stringify(result.structuredContent)).toContain("blind evaluation");
    expect(JSON.stringify(result.structuredContent)).not.toContain("Search the Atlas first");
    expect(result.structuredContent).not.toHaveProperty("saved_line");
    expect(result.structuredContent).not.toHaveProperty("research_dossier");
    const receipt = verifyResearchReceipt(String(result.structuredContent?.finalization_receipt), { secret });
    expect(receipt).toMatchObject({ ok: true, kind: "finalization", claims: { fs: "off" } });
    const incomplete = await check({ ...question, answer_draft: undefined }, {});
    expect(incomplete.structuredContent?.status).toBe("not_ready");
    expect(incomplete.structuredContent?.finalization_receipt).toBeUndefined();
    expect(touched).not.toHaveBeenCalled();
  });

  it("refuses to import a signed Atlas lookup or a reuse declaration from outside the trial", async () => {
    const check = toolsFor().get("finalize_research")!;
    const token = issueResearchReceipt("atlas_lookup", {
      words: ["zentarine"], target: researchTargetDigest(target), found: [], origin: "https://askrigor.com",
    }, { secret });
    for (const input of [{ receipts: [token] },
      { atlas_reuse: [{ number: "P-1001", relation: "not_relevant" }] }]) {
      const result = await check({ ...question, ...input }, {});
      expect(result.isError).toBe(true);
      expect(JSON.stringify(result.content)).toContain("Blind evaluation");
      expect(result.structuredContent?.finalization_receipt).toBeUndefined();
    }
  });

  it("does not dispatch public Atlas requests even to an injected handler", async () => {
    const touched = vi.fn();
    const server = createAskRigorHttpServer({ publicServerEnabled: true,
      atlasPagesHandler: { dispatch: touched, refuseTarget: touched } as never });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("missing loopback listener");
      const response = await fetch(`http://127.0.0.1:${address.port}/atlas/search?q=zentarine`);
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(touched).not.toHaveBeenCalled();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

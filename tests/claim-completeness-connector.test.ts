import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService,
  researchAccountReference } from "@askrigor/evidence-repository";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { CLAIM_COMPLETENESS_GUIDANCE, CLAIM_COMPLETENESS_PLAN_REMINDER } from "../apps/research-mcp/src/claim-completeness.js";

const DEV = "auth0|synthetic-claim-dev";
const OTHER = "auth0|synthetic-claim-other";
const UNENROLLED = "auth0|synthetic-claim-unenrolled";
const question = "Is the synthetic method practical?";
const input = { action: "plan_research", later_inputs: { researchMenu: {
  research_target: question, steering_choice: "none", steering_could_help: false,
  tasks: [{ task: "Read the original report", kind: "full_text", could_change: "conclusion" }],
} } };
async function connector() {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-claim-completeness-fixture-secret");
  vi.stubEnv("ASKRIGOR_SENSE_CHECK", "off");
  const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-claim-dev-identity-secret") });
  for (const subject of [DEV, OTHER]) await service.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", researchAccountReference(service.accountKeyForSubject(DEV)));
  type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
  const handlers = new Map<string, Handler>();
  registerTools({ registerTool: (name: string, _config: unknown, handler: Handler) => { handlers.set(name, handler); } } as unknown as McpServer, {
    mcpSurface: "/mcp/claude", researchAccessRequired: true, findingsLibrary: false,
    researchContributorAccessService: service,
    researchReviewer: { enabled: false, review: async () => { throw Error("No paid reader"); } },
    secondReader: { enabled: false, readAnswer: async () => { throw Error("No paid reader"); } },
    meaningJudge: { enabled: false, judge: async () => { throw Error("No paid judge"); } },
  });
  return (name: string, given: Record<string, unknown>, subject = DEV, action = false) =>
    handlers.get(name)!(given, { authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject } }, ...(action ? { surface: "action" } : {}) });
}
const rendered = (r: CallToolResult) => r.content.filter(b => b.type === "text").map(b => b.text).join("\n");
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("claim completeness through registered MCP handlers", () => {
  it("delivers the real instructions in both halves, only to an active dev account", async () => {
    const call = await connector();
    for (const [mode, subject, expected] of [["off", DEV, false], ["dev", DEV, true], ["dev", OTHER, false],
      ["dev", UNENROLLED, false], ["on", DEV, false]] as const) {
      vi.stubEnv("ASKRIGOR_CLAIM_COMPLETENESS", mode);
      const r = await call("manage_research_access", { action: "inspect" }, subject);
      expect(rendered(r).includes(CLAIM_COMPLETENESS_GUIDANCE)).toBe(expected);
      expect(String(r.structuredContent?.next_step).includes(CLAIM_COMPLETENESS_GUIDANCE)).toBe(expected);
    }
    vi.stubEnv("ASKRIGOR_CLAIM_COMPLETENESS", "dev");
    const r = await call("manage_research_access", { action: "inspect" }, DEV, true);
    expect(rendered(r)).not.toContain(CLAIM_COMPLETENESS_GUIDANCE);
  });
  it("reinforces the ledger on an accepted research plan but does not alter the plan decision", async () => {
    const call = await connector();
    vi.stubEnv("ASKRIGOR_CLAIM_COMPLETENESS", "off");
    const off = await call("manage_research_access", input);
    expect(off.structuredContent).toMatchObject({ ok: true, researchMenu: { next: "go_on" } });
    expect(rendered(off)).not.toContain(CLAIM_COMPLETENESS_PLAN_REMINDER);
    vi.stubEnv("ASKRIGOR_CLAIM_COMPLETENESS", "dev");
    const on = await call("manage_research_access", input);
    expect(on.structuredContent).toMatchObject({ ok: true, researchMenu: { next: "go_on" } });
    expect(rendered(on)).toContain(CLAIM_COMPLETENESS_PLAN_REMINDER);
    expect(String(on.structuredContent?.next_step)).toContain(CLAIM_COMPLETENESS_PLAN_REMINDER);
    expect(on.structuredContent?.researchMenu).toEqual(off.structuredContent?.researchMenu);
    const other = await call("manage_research_access", input, OTHER);
    expect(rendered(other)).not.toContain(CLAIM_COMPLETENESS_PLAN_REMINDER);
  });
  it("does not add a blocking check or claim that a draft was semantically verified", async () => {
    const call = await connector();
    const input = { research_target: question, answer_draft: "Evidence is insufficient.", receipts: [], key_sources: [],
      later_inputs: { findings_save: "off", ai_readings: "caller" } };
    vi.stubEnv("ASKRIGOR_CLAIM_COMPLETENESS", "off");
    const off = await call("finalize_research", input);
    vi.stubEnv("ASKRIGOR_CLAIM_COMPLETENESS", "dev");
    const on = await call("finalize_research", input);
    expect(on.structuredContent?.status).toEqual(off.structuredContent?.status);
    expect(on.structuredContent?.next_steps).toEqual(off.structuredContent?.next_steps);
    expect(on.structuredContent?.claim_completeness).toBeUndefined();
  });
});

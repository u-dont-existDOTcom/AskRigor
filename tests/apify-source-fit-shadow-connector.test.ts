import { withoutGuidanceField } from "../apps/research-mcp/src/tool-result.js";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { createJwtOAuthResourceServer, RESEARCH_USE_SCOPE } from "../apps/research-mcp/src/oauth-resource-server.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService,
  researchAccountReference } from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { APIFY_SOURCE_FIT_SHADOW, APIFY_SOURCE_FIT_SHADOW_PLAIN } from "../apps/research-mcp/src/apify-source-fit-shadow.js";
import { communitySkipCaveat } from "../apps/research-mcp/src/research-finalization-gate.js";
import { clientResultBytes } from "../apps/research-mcp/src/tool-result.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import type { ResearchPlanner } from "../apps/research-mcp/src/research-planner.js";

// Only this synthetic fixture fixes turn nonces and the clock. HMAC signing and all connector wrappers remain real,
// so two calls can be compared byte-for-byte rather than ignoring their ordinarily random carried state and tokens.
vi.mock("node:crypto", async (original) => {
  const actual = await original<typeof import("node:crypto")>();
  return { ...actual, randomBytes: (size: number) => Buffer.alloc(size, 0x5a) };
});

const SECRET = "synthetic-shadow-finalization-secret-for-tests";
const OWNER = "auth0|synthetic-trial-owner";
const OTHER = "auth0|synthetic-other";
const TARGET = "What are the office's weekend hours?";
const VERSION = "1a2b3c4d5e6f7a8b";
const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true,
  paidPrivateAlternativeAcknowledged: true,
} as const;
const input = {
  research_target: TARGET, answer_draft: "The office's weekend hours are not established.",
  receipts: [], key_sources: [], later_inputs: { findings_save: "off", ai_readings: "caller" },
};

afterEach(() => {
  vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks();
});

async function connector(params: { dev?: boolean; owner?: string; consent?: boolean;
  route?: RegisterToolsOptions["mcpSurface"]; plain?: boolean; toolListVersion?: string; lane?: "research" | "light" | "aside" } = {}) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-18T09:00:00Z"));
  // Fail closed if a fixture ever attempts to reach a provider. All ordinary readers here are local or disabled.
  const fetch = vi.fn(async () => { throw Error("No network in this synthetic trial"); });
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_OAUTH_ALLOWED_SUBJECT", params.owner ?? OWNER);
  vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", params.plain ? "dev" : "off");
  // Exercise the still-existing lane lookup; the retired reading trial no longer asks for it.
  vi.stubEnv("ASKRIGOR_HRP_CORE", params.lane === undefined ? "off" : "dev");
  const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-shadow-identity-secret-32-bytes") });
  if (params.consent !== false) await service.acceptFreeContributor(OWNER, AGREEMENT);
  await service.acceptFreeContributor(OTHER, AGREEMENT);
  if (params.consent !== false) await service.setPlainAnswerNote(OWNER, false);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", params.dev === false ? "" :
    [OWNER, OTHER].map(subject => researchAccountReference(service.accountKeyForSubject(subject))).join(","));
  const lane = vi.fn(async () => params.lane);
  const plan = vi.fn(async () => { throw Error("No new planning call in the trial"); });
  const planner: ResearchPlanner = { enabled: false, lane, plan };
  type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
  const handlers = new Map<string, Handler>();
  registerTools({ registerTool: (name: string, _config: unknown, handler: Handler) => { handlers.set(name, handler); } } as unknown as McpServer, {
    mcpSurface: params.route ?? "/mcp/claude", researchAccessRequired: true, findingsLibrary: false,
    researchContributorAccessService: service, researchPlanner: planner,
    researchReviewer: { enabled: false, review: async () => { throw Error("Disabled review"); } },
    secondReader: { enabled: false, readAnswer: async () => { throw Error("Disabled second reading"); } },
    meaningJudge: { enabled: false, judge: async () => { throw Error("Disabled judge"); } },
    ...(params.toolListVersion === undefined ? {} : { toolListVersion: params.toolListVersion }),
  });
  const finalize = (mode: string, given: Record<string, unknown> = input, subject: string | null = OWNER, action = false) => {
    vi.stubEnv("ASKRIGOR_APIFY_SOURCE_FIT_SHADOW", mode);
    return handlers.get("finalize_research")!(given, {
      ...(subject === null ? {} : { authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
        expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject } } }),
      ...(action ? { surface: "action" } : {}),
    });
  };
  const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
    issueResearchReceipt(kind, claims, { secret: SECRET });
  const registration = sign("plain_answer", { acct: plainAnswerAccountBinding(SECRET, service.accountKeyForSubject(OWNER)),
    target: researchTargetDigest(TARGET), claims: ["c".repeat(16)], t: 100, fr: "1" });
  const forum = (complete: boolean) => sign("forum_thread_read", complete
    ? { u: "d".repeat(16), v: "page", e: "1", t: 200 }
    : { u: "d".repeat(16), v: "page", e: "0", nx: "e".repeat(16), t: 200 });
  const research = { ...input, research_depth: "deep", community_evidence: "researched", receipts: [registration, forum(true)] };
  return { service, finalize, research, pending: { ...research, receipts: [registration, forum(false)],
    later_inputs: { ...input.later_inputs, full_research_pending: [{ kind: "forum_page", index: 1 }] } }, lane, plan, fetch };
}

function stripAdvisory(result: CallToolResult): CallToolResult {
  const { source_fit_advisory: _advisory, ...structuredContent } = result.structuredContent!;
  const json = result.content.at(-1);
  expect(json?.type).toBe("text");
  expect(JSON.parse((json as { text: string }).text)).toEqual(withoutGuidanceField(result.structuredContent!));
  return { ...result, structuredContent, content: [
    ...result.content.slice(0, -1), { type: "text", text: JSON.stringify(withoutGuidanceField(structuredContent)) },
  ] };
}

describe("source-fit advisory through the registered finalizer and real client adapter", () => {
  it.each([false, true])("delivers one structured reference and exact ordinary text/JSON when plain=%s", async plain => {
    const { finalize, research, plan, lane, fetch } = await connector({ plain });
    const off = await finalize("off", research);
    const on = await finalize("dev", research);
    expect(off.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [] });
    expect(off.structuredContent?.full_research_next).toBeUndefined();
    expect(on.structuredContent?.source_fit_advisory).toEqual({ reference: "source-fit-r2",
      text: plain ? APIFY_SOURCE_FIT_SHADOW_PLAIN : APIFY_SOURCE_FIT_SHADOW });
    expect(stripAdvisory(on)).toEqual(off);
    // The structured-only view and the ordinary text fallback each see one reference; none in the ordinary summary.
    expect(on.content.slice(0, -1)).toEqual(off.content.slice(0, -1));
    expect(clientResultBytes({ ...on, content: on.content.slice(0, -1) })).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
    expect(plan).not.toHaveBeenCalled(); expect(lane).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  });

  it("accepts the exact advisory literal through the real authenticated HTTP server and SDK runtime validation", async () => {
    const localFetch = globalThis.fetch;
    const { service, research } = await connector();
    for (const setting of ["ASKRIGOR_RESEARCH_PLANNER", "ASKRIGOR_RESEARCH_REVIEWER",
      "ASKRIGOR_MEANING_JUDGE", "ASKRIGOR_SECOND_READER", "ASKRIGOR_FINDINGS_LIBRARY"]) vi.stubEnv(setting, "off");
    const issuerUrl = new URL("https://identity.shadow.example/");
    const resourceUrl = new URL("https://mcp.shadow.example/mcp/claude");
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const jwk = { ...await exportJWK(publicKey), kid: "synthetic-shadow" };
    const server = createAskRigorHttpServer({
      publicServerEnabled: true, researchContributorAccessService: service,
      oauthResourceServer: createJwtOAuthResourceServer({
        issuerUrl, resourceUrl: new URL("https://mcp.shadow.example/mcp"),
        jwks: createLocalJWKSet({ keys: [jwk] }), allowedClientIds: ["synthetic-client"],
      }),
      claudeOAuthResourceServer: createJwtOAuthResourceServer({
        issuerUrl, resourceUrl, jwks: createLocalJWKSet({ keys: [jwk] }),
        allowedClientIds: ["synthetic-client"],
      }),
    });
    const client = new Client({ name: "synthetic-shadow-client", version: "1.0.0" });
    try {
      await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
      const base = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
      const outside = vi.fn(() => { throw Error("Outside request in synthetic shadow test"); });
      vi.stubGlobal("fetch", (value: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(value instanceof Request ? value.url : value.toString());
        return url.origin === base.origin ? localFetch(value, init) : outside();
      });
      const token = await new SignJWT({ iss: issuerUrl.href, aud: resourceUrl.href, sub: OWNER,
        exp: Math.floor(Date.now() / 1000) + 300, client_id: "synthetic-client", scope: RESEARCH_USE_SCOPE,
      }).setProtectedHeader({ alg: "RS256", kid: jwk.kid }).sign(privateKey);
      await client.connect(new StreamableHTTPClientTransport(new URL("/mcp/claude", base), {
        requestInit: { headers: { authorization: `Bearer ${token}` } },
      }));
      vi.stubEnv("ASKRIGOR_APIFY_SOURCE_FIT_SHADOW", "off");
      const off = await client.callTool({ name: "finalize_research", arguments: research }) as CallToolResult;
      vi.stubEnv("ASKRIGOR_APIFY_SOURCE_FIT_SHADOW", "dev");
      const on = await client.callTool({ name: "finalize_research", arguments: research }) as CallToolResult;
      expect(off.isError ?? false).toBe(false);
      expect(off.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [] });
      expect(on.isError ?? false).toBe(false);
      expect(on.structuredContent?.source_fit_advisory).toEqual({ reference: "source-fit-r2", text: APIFY_SOURCE_FIT_SHADOW });
      expect(stripAdvisory(on)).toEqual(off);
      expect(outside).not.toHaveBeenCalled();
    } finally {
      await client.close();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });

  it("leaves nonowner dev, unsigned, missing consent, nondev, wrong route, and Actions ordinary", async () => {
    const owner = await connector();
    for (const subject of [OTHER, null]) {
      expect(await owner.finalize("dev", input, subject)).toEqual(await owner.finalize("off", input, subject));
    }
    expect(await owner.finalize("dev", input, OWNER, true)).toEqual(await owner.finalize("off", input, OWNER, true));
    for (const params of [{ dev: false }, { consent: false }, { owner: OTHER }, { route: "/mcp" as const }]) {
      const guest = await connector(params);
      const off = await guest.finalize("off", input);
      expect(await guest.finalize("dev", input)).toEqual(off);
      expect(off.structuredContent?.source_fit_advisory).toBeUndefined();
    }
    expect(await owner.finalize("yes", input)).toEqual(await owner.finalize("off", input));
  });

  it("omits the reference on an actual pending pass, a declared short lookup and a check with omitted declarations", async () => {
    const { finalize, pending } = await connector();
    const waiting = await finalize("dev", pending);
    expect(waiting.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [], full_research_next: { work: [{ kind: "forum_page", index: 1 }] } });
    expect(waiting.structuredContent?.source_fit_advisory).toBeUndefined();
    expect(waiting).toEqual(await finalize("off", pending));
    const reason = "Synthetic arithmetic without a real-world outcome.";
    const short = { ...input, community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome",
      not_relevant_reason: reason, question_about: "other", treatment_choice: "not_compared",
      answer_draft: "Two plus two equals four.\n\n" + communitySkipCaveat(reason) };
    const shortResult = await finalize("dev", short);
    expect(["ready", "ready_with_limits"]).toContain(shortResult.structuredContent?.status);
    expect(shortResult.structuredContent?.source_fit_advisory).toBeUndefined();
    expect(shortResult).toEqual(await finalize("off", short));
    const blocked = { ...input, key_sources: [{ id: "10.5555/synthetic", status: "validated", read_depth: "partial_text", answer_marker: "office" }] };
    const refusal = await finalize("dev", blocked);
    expect(refusal.structuredContent?.status).toBe("not_ready");
    expect(refusal).toEqual(await finalize("off", blocked));
  });

  it("attaches on a passing completed check with no declared depth or known lane", async () => {
    const { finalize, lane, fetch } = await connector();
    const off = await finalize("off", input);
    const on = await finalize("dev", input);
    expect(off.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [] });
    expect(off.structuredContent?.full_research_next).toBeUndefined();
    expect(on.structuredContent?.source_fit_advisory).toEqual({ reference: "source-fit-r2", text: APIFY_SOURCE_FIT_SHADOW });
    expect(stripAdvisory(on)).toEqual(off);
    expect(lane).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(["light", "aside"] as const)("does not attach on an already requested %s lane", async laneName => {
    const { finalize, research, lane, plan } = await connector({ lane: laneName });
    const off = await finalize("off", research);
    const on = await finalize("dev", research);
    expect(on).toEqual(off);
    expect(on.structuredContent?.source_fit_advisory).toBeUndefined();
    expect(lane).toHaveBeenCalledTimes(2);
    expect(plan).not.toHaveBeenCalled();
  });

  it("keeps the tool-list diagnostic and only appends the advisory if the ordinary result is a completed pass", async () => {
    const { finalize, research } = await connector({ toolListVersion: VERSION });
    const stale = { ...research, tool_list_version: "0b1c2d3e4f5a6b7c" };
    const off = await finalize("off", stale);
    const on = await finalize("dev", stale);
    expect(JSON.stringify(off)).toContain("older than the tools AskRigor now serves");
    expect(off.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [] });
    expect(off.structuredContent?.full_research_next).toBeUndefined();
    expect(on.structuredContent?.source_fit_advisory).toEqual({ reference: "source-fit-r2", text: APIFY_SOURCE_FIT_SHADOW });
    expect(stripAdvisory(on)).toEqual(off);
  });
  it("keeps the entire ordinary result when a large diagnostic leaves no room for the optional field", async () => {
    const { finalize, research } = await connector();
    // The finalizer's ordinary unknown-later-input note echoes a field name, not its value.
    const diagnostic = (length: number) => ({ ...research,
      later_inputs: { ...research.later_inputs, ["synthetic_" + "x".repeat(length)]: true } });
    const size = (result: CallToolResult) => clientResultBytes({ ...result, content: result.content.slice(0, -1) });
    const small = size(await finalize("off", diagnostic(1)));
    const medium = size(await finalize("off", diagnostic(101)));
    const bytesPerChar = (medium - small) / 100;
    expect(bytesPerChar).toBeGreaterThan(0);
    const length = 1 + Math.floor((MCP_RESULT_MAX_BYTES - 1_000 - small) / bytesPerChar);
    const large = diagnostic(length);
    const off = await finalize("off", large);
    const on = await finalize("dev", large);
    const bytes = size(off);
    expect(off.structuredContent?.status).toBe("ready_with_limits");
    expect(bytes).toBeGreaterThan(MCP_RESULT_MAX_BYTES - Buffer.byteLength(APIFY_SOURCE_FIT_SHADOW));
    expect(bytes).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
    expect(on).toEqual(off);
  });
});

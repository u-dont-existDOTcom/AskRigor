import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, RESEARCH_USE_NOTICE_VERSION,
  type ResearchFullCallLogEntry, type ResearchRecordEntry, type ResearchErrorLogEntry } from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { AddressInfo } from "node:net";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { ResearchErrorLogTransport } from "../apps/research-mcp/src/research-error-log-transport.js";
import { followUpForLogs } from "../apps/research-mcp/src/follow-up-log-input.js";
import { ResearchRecordCapture } from "../apps/research-mcp/src/research-record-capture.js";

afterEach(() => vi.restoreAllMocks());

describe("follow-up input in the pre-learning rollback image", () => {
  it.each(["/mcp", "/mcp/claude", "/mcp/gemini"] as const)(
    "scrubs both histories, not the dispatched call, on %s", async route => {
      const service = new ResearchContributorAccessService({
        store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 37),
      });
      const subject = "synthetic-rollback-scrub";
      await service.acceptFreeContributor(subject, { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
        eligibleDeidentifiedResearchContributionRequired: true, prohibitedPrivateAndRawContentExcluded: true,
        proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true });
      const key = service.accountKeyForSubject(subject);
      expect(await service.setKeepFullCallLog(key, true)).toBe(true);
      const full: ResearchFullCallLogEntry[] = [];
      const rows: ResearchRecordEntry[] = [];
      const record = new ResearchRecordCapture({ preference: async () => true,
        append: async row => { rows.push(row); return true; }, noteFailure: vi.fn() });
      const transport = new ResearchErrorLogTransport(undefined, route, service, undefined,
        { record: async row => { full.push(row); return true; }, sweep: async () => 0 },
        { accountKey: key }, record);
      const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
      const server = new McpServer({ name: "synthetic-rollback", version: "1.0.0" });
      const observed = vi.fn((args: unknown) => { void args; return { content: [{ type: "text" as const, text: "fixture answer" }] }; });
      // A fixture tool avoids invoking any provider, while exercising real SDK admission/refusal and both history writers.
      server.registerTool("finalize_research", { inputSchema: z.object({ answer_draft: z.string() }).passthrough() }, observed);
      const secret = "invented candidate wording for rollback test";
      const ordinary = { answer_draft: "invented answer", binary_results: [{ follow_up: "12 weeks" }] };
      const cases = [
        { input: { ...ordinary, follow_up: "off", later_inputs: { asked: "ordinary question", follow_up: { candidate: secret },
          learn_from_conversation: secret, later_inputs: { follow_up: secret } } },
          expected: { ...ordinary, later_inputs: { asked: "ordinary question" } }, outcome: "answered" },
        { input: { ...ordinary, answer_draft: null, later_inputs: [{ follow_up: { candidate: secret } }] },
          expected: { ...ordinary, answer_draft: null }, outcome: "refused" },
        { input: { ...ordinary, later_inputs: secret }, expected: ordinary, outcome: "answered" },
        { input: { ...ordinary, later_inputs: JSON.stringify({ asked: "ordinary text-form question",
          follow_up: { candidate: secret }, learn_from_conversation: secret, later_inputs: { follow_up: secret },
          reading: { follow_up: "6 months" } }) },
          expected: { ...ordinary, later_inputs: JSON.stringify({ asked: "ordinary text-form question",
            reading: { follow_up: "6 months" } }) }, outcome: "answered" },
        { input: { ...ordinary, answer_draft: null,
          later_inputs: JSON.stringify({ asked: "ordinary refused question", follow_up: { candidate: secret } }) },
          expected: { ...ordinary, answer_draft: null, later_inputs: JSON.stringify({ asked: "ordinary refused question" }) },
          outcome: "refused" },
        { input: { ...ordinary, later_inputs: ' { "asked": "ordinary unchanged text" } ' },
          expected: { ...ordinary, later_inputs: ' { "asked": "ordinary unchanged text" } ' }, outcome: "answered" },
        { input: { ...ordinary, later_inputs: JSON.stringify([{ follow_up: secret }]) },
          expected: ordinary, outcome: "answered" },
      ];
      try {
        await server.connect(transport);
        for (const [index, entry] of cases.entries()) {
          const id = index + 1;
          const before = structuredClone(entry.input);
          transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id,
            params: { name: "finalize_research", arguments: entry.input } });
          await vi.waitFor(() => {
            expect(sent).toHaveBeenCalledTimes(id);
            expect(full).toHaveLength(id);
            expect(rows).toHaveLength(id);
          });
          expect(entry.input).toEqual(before);
          expect(full[index]).toMatchObject({ outcome: entry.outcome });
          expect(rows[index]).toMatchObject({ outcome: entry.outcome, arguments: entry.expected });
          expect(JSON.parse(full[index]!.payload).arguments).toEqual(entry.expected);
          expect(JSON.stringify([full[index], rows[index]])).not.toContain(secret);
        }
        expect(observed.mock.calls.map(call => call[0]))
          .toEqual(cases.filter(entry => entry.outcome === "answered").map(entry => entry.input));
      } finally {
        await server.close();
      }
    });
});

describe("private follow-up projection through HTTP", () => {
  it.each(["/mcp", "/mcp/claude", "/mcp/gemini"] as const)("keeps the four outcomes out of histories on %s", async route => {
    const secret = "The invented blue lantern belongs to a private follow-up.";
    const service = new ResearchContributorAccessService({
      store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 38),
    });
    const subject = "synthetic-http-scrub";
    await service.acceptFreeContributor(subject, { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      eligibleDeidentifiedResearchContributionRequired: true, prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true });
    const key = service.accountKeyForSubject(subject);
    expect(await service.setKeepFullCallLog(key, true)).toBe(true);
    const full: ResearchFullCallLogEntry[] = [];
    const rows: ResearchRecordEntry[] = [];
    const errors: ResearchErrorLogEntry[] = [];
    const output = [vi.spyOn(console, "info").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}), vi.spyOn(console, "error").mockImplementation(() => {}),
      vi.spyOn(console, "log").mockImplementation(() => {})];
    const lessonSubmission = vi.fn();
    const delivered: unknown[] = [];
    const resource = new URL("https://synthetic.invalid" + route);
    const oauth = { resourceUrl: resource, authorizationServerUrls: [resource], reviewerSubjects: new Set<string>(),
      verifier: { verifyAccessToken: async (token: string) => ({ token, clientId: "synthetic-client", resource,
        scopes: ["research:use"], expiresAt: Math.floor(Date.now() / 1_000) + 300, extra: { subject } }) } };
    const server = createAskRigorHttpServer({
      publicServerEnabled: true, oauthResourceServer: oauth, claudeOAuthResourceServer: oauth, geminiSignIn: null,
      mcpHandshakeDiagnosticsEnabled: true,
      researchContributorAccessService: service, researchRecordFailureDirectory: "", lessonSubmission,
      researchFullCallLog: { record: async row => { full.push(structuredClone(row)); return true; }, sweep: async () => 0 },
      researchRecord: { preference: async () => true, append: async row => { rows.push(structuredClone(row)); return true; },
        noteFailure: vi.fn(), setPreference: vi.fn(), list: vi.fn(), steps: vi.fn(), ungroupedTimelineIds: vi.fn(),
        exportIds: vi.fn(), stepsById: vi.fn(), deleteConfirmed: vi.fn(), deleteGroup: vi.fn(), deleteAll: vi.fn() },
      researchErrorLog: { record: async row => { errors.push(structuredClone(row)); }, sweep: async () => 0 },
      createMcpServer: () => {
        const mcp = new McpServer({ name: "synthetic-scrub", version: "1.0.0" });
        mcp.registerTool("search_pubmed", { inputSchema: z.object({ query: z.string(),
          scenario: z.enum(["success", "refusal", "throw"]) }).passthrough() }, args => {
          delivered.push(args);
          if (args.scenario === "throw") throw new Error("Fixture failure: " + secret);
          const refused = args.scenario === "refusal";
          const text = "Ordinary fixture reply." + (refused ? " " + secret : "");
          return { content: [{ type: "text" as const, text }],
            ...(route === "/mcp/gemini" ? {} : { structuredContent: { text } }),
            ...(refused ? { isError: true, _meta: { "askrigor/errorCode": "authorization_required" } } : {}) };
        });
        return mcp;
      },
    });
    await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
    const endpoint = "http://127.0.0.1:" + (server.address() as AddressInfo).port + route;
    const ordinary = { query: "ordinary public query", binary_results: [{ follow_up: "12 weeks" }] };
    const cases = [
      { ...ordinary, scenario: "success", follow_up: { candidate: secret } },
      { ...ordinary, scenario: "refusal", later_inputs: JSON.stringify({ asked: "ordinary question", learn_from_conversation: secret }) },
      { ...ordinary, scenario: "throw", later_inputs: { follow_up: { candidate: secret }, asked: "ordinary question" } },
      { ...ordinary, scenario: null, later_inputs: [{ follow_up: secret }] },
    ];
    try {
      for (const [i, args] of cases.entries()) {
        const response = await fetch(endpoint, { method: "POST", headers: { authorization: "Bearer synthetic-token",
          "content-type": "application/json", accept: "application/json, text/event-stream" },
          body: JSON.stringify({ jsonrpc: "2.0", id: i + 1, method: "tools/call", params: { name: "search_pubmed", arguments: args } }) });
        expect(response.status).toBe(200);
        const wire = await response.text();
        if (i === 1 || i === 2) expect(wire).toContain(secret);
        if (i === 0) expect(wire.includes("structuredContent")).toBe(route !== "/mcp/gemini");
        if (i > 0) expect(wire).toContain("isError");
        await vi.waitFor(() => {
          expect(full).toHaveLength(i + 1);
          expect(rows).toHaveLength(i + 1);
          expect(errors).toHaveLength(i);
        });
        const kept = JSON.parse(full[i]!.payload);
        expect(kept.arguments.query).toBe(ordinary.query);
        expect(kept.arguments.binary_results).toEqual(ordinary.binary_results);
        expect(rows[i]!.arguments).toMatchObject(ordinary);
        if (i === 1 || i === 2) expect(JSON.stringify(kept.arguments)).toContain("ordinary question");
      }
      expect(delivered).toHaveLength(3);
      expect(delivered[0]).toMatchObject({ follow_up: { candidate: secret } });
      expect(errors).toMatchObject([{ kind: "auth_refused" }, { kind: "internal_error" }, { kind: "validation_error" }]);
      if (route === "/mcp/claude") {
        const refusal = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json",
          accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 9,
          method: "tools/call", params: { name: "search_pubmed", arguments: { ...ordinary, follow_up: secret } } }) });
        expect(refusal.status).toBe(401);
        await refusal.text();
        await vi.waitFor(() => expect(errors).toHaveLength(4));
        expect(errors[3]).toMatchObject({ kind: "auth_refused" });
        expect(full).toHaveLength(4);
        expect(rows).toHaveLength(4);
      }
      expect(lessonSubmission).not.toHaveBeenCalled();
      expect(output[0]!.mock.calls.length).toBeGreaterThan(0);
      expect(JSON.stringify([full, rows, errors, ...output.map(spy => spy.mock.calls)])).not.toContain(secret);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });
});

it("omits an oversized reply copy, keeps ordinary arguments, and never manufactures a reply", () => {
  const args = { query: "ordinary query", follow_up: { candidate: "Z".repeat(65 * 1024) } };
  const projection = followUpForLogs(args);
  expect(projection.args).toEqual({ query: args.query });
  expect(projection.replyForLog(undefined)).toBeUndefined();
  expect(projection.replyForLog({ content: [{ type: "text", text: args.follow_up.candidate }] }, true))
    .toEqual({ omitted: "[private follow-up material omitted]" });
});

it("does not retain exact echoed private sentences including escaped text and malformed keys", () => {
  const phrase = 'An invented sentence with "quotation marks".';
  const key = "An invented private field name.";
  const args = { query: "ordinary query", later_inputs: { follow_up: { [key]: phrase },
    reading: { follow_up: "six weeks" } } };
  const projection = followUpForLogs(args);
  expect(projection.args).toEqual({ query: args.query, later_inputs: { reading: { follow_up: "six weeks" } } });
  const result = { text: JSON.stringify({ [key]: phrase }), structuredContent: { [key]: phrase, ordinary: "public text" } };
  const saved = projection.replyForLog(result, true);
  expect(JSON.stringify(saved)).not.toContain(key);
  expect(JSON.stringify(saved)).not.toContain("An invented sentence");
  expect(saved).toMatchObject({ structuredContent: { ordinary: "public text" } });
  expect(result.structuredContent[key]).toBe(phrase);
});

it("keeps a passing answer intact in both histories with a real closed-list declaration", async () => {
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 39),
  });
  const subject = "synthetic-common-word-scrub";
  await service.acceptFreeContributor(subject, { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
    eligibleDeidentifiedResearchContributionRequired: true, prohibitedPrivateAndRawContentExcluded: true,
    proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true });
  const key = service.accountKeyForSubject(subject);
  expect(await service.setKeepFullCallLog(key, true)).toBe(true);
  const full: ResearchFullCallLogEntry[] = [];
  const rows: ResearchRecordEntry[] = [];
  const record = new ResearchRecordCapture({ preference: async () => true,
    append: async row => { rows.push(structuredClone(row)); return true; }, noteFailure: vi.fn() });
  const transport = new ResearchErrorLogTransport(undefined, "/mcp", service, undefined,
    { record: async row => { full.push(structuredClone(row)); return true; }, sweep: async () => 0 }, { accountKey: key }, record);
  const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
  const mcp = new McpServer({ name: "synthetic-common-word", version: "1.0.0" });
  const text = "The evidence is weak. The comparison group was small.";
  mcp.registerTool("search_pubmed", { inputSchema: z.object({ query: z.string() }).passthrough() },
    () => ({ content: [{ type: "text" as const, text }], structuredContent: { status: "ready", community_evidence_note: "comparison", text } }));
  try {
    await mcp.connect(transport);
    transport.onmessage?.({ jsonrpc: "2.0", id: 1, method: "tools/call", params: {
      name: "search_pubmed", arguments: { query: "ordinary query", later_inputs: { follow_up: { gap: "comparison", effect: "evidence", rule: "NotFlatMerge", reason: "not_selected" } } },
    } });
    await vi.waitFor(() => {
      expect(sent).toHaveBeenCalledTimes(1);
      expect(full).toHaveLength(1);
      expect(rows).toHaveLength(1);
    });
    expect(sent.mock.calls[0]![0]).toMatchObject({ result: {
      content: expect.arrayContaining([{ type: "text", text }]), structuredContent: { status: "ready", community_evidence_note: "comparison", text },
    } });
    for (const saved of [JSON.parse(full[0]!.payload), rows[0]]) {
      expect(saved).toMatchObject({ arguments: { query: "ordinary query" } });
      expect(saved).toMatchObject({ result: {
        content: expect.arrayContaining([{ type: "text", text }]),
        structuredContent: { status: "ready", community_evidence_note: "comparison", text },
      } });
      expect(JSON.stringify(saved)).not.toContain("private follow-up material omitted");
      expect(JSON.stringify(saved)).not.toContain("NotFlatMerge");
    }
  } finally {
    await mcp.close();
  }
});

it("keeps closed-list values even in a refusal, and never removes matching words from a passing answer", () => {
  const args = { later_inputs: { follow_up: { gap: "comparison", effect: "evidence", rule: "NotFlatMerge", reason: "not_selected",
    candidate: "ordinary wording" } } };
  const projection = followUpForLogs(args);
  const result = { text: "comparison evidence NotFlatMerge not_selected ordinary wording", community_evidence_note: "comparison" };
  expect(projection.replyForLog(result)).toEqual(result);
  expect(projection.replyForLog(result, true, new Set(["NotFlatMerge"]))).toEqual({
    text: "comparison evidence NotFlatMerge not_selected [private follow-up material omitted]", community_evidence_note: "comparison",
  });
});

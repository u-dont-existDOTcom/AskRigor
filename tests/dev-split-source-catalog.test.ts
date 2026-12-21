import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createJwtOAuthResourceServer } from "../apps/research-mcp/src/oauth-resource-server.js";
import { createAskRigorHttpServer, createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { canonicalFinalizerSourceLanes, communitySkipCaveat, type FinalizeResearchOutput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { digestCanonicalJson } from "../apps/research-mcp/src/lessons/incident-contracts.js";
import { ANSWER_READINGS, OWN_READINGS } from "../apps/research-mcp/src/source-reading.js";
import { toolListVersionDescription } from "../apps/research-mcp/src/tool-list-currency.js";
import { frozenSurfaceServer, servedToolList } from "../scripts/freeze-tool-lists.mts";

afterEach(() => vi.unstubAllEnvs());
const SECRET = "dev-source-reading-catalog-test-secret-0123456789";
const REASON = "Synthetic fixture isolates source declaration visibility.";
const TARGET = "Fictional office closing rules";
const EXTERNAL = "https://example.org/rule";
const WORDS = "part read, not audited, unseen by AskRigor";
const reading = { source: EXTERNAL, reading: "own_read_in_part", quote: WORDS };
const NOT_APPLICABLE = { status: "not_applicable", reason: REASON };
const input = {
  receipts: [], research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: REASON, commercial_review_applicability: NOT_APPLICABLE, intervention_identity: NOT_APPLICABLE,
  full_text_search: { status: "not_needed", reason: REASON }, lab_preparation: NOT_APPLICABLE,
  key_sources: [], absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [],
  key_terms: [], safety_claims: [], safety_question: false, mechanism_claims: [], recommendations: [],
  answer_draft: [`A [fictional guide](${EXTERNAL}) (${WORDS}) advises calling ahead.`,
    "No study's methods were checked in full text for this answer.", communitySkipCaveat(REASON)].join("\n\n")
};

const baseline = () => servedToolList(frozenSurfaceServer("mcp"));
const candidate = () => servedToolList(createAskRigorServer("standard", {
  mcpSurface: "/mcp", relevantInstructions: true
}));

describe("separate native-source and outside-reading lanes, development catalog only", () => {
  it("changes only the existing finalizer's input schema; the old tool names, meanings and results stay", async () => {
    const [oldTools, newTools] = await Promise.all([baseline(), candidate()]);
    const oldFinal = oldTools.find(tool => tool.name === "finalize_research")!;
    const newFinal = newTools.find(tool => tool.name === "finalize_research")!;
    expect(newTools.filter(tool => tool.name !== "finalize_research"))
      .toStrictEqual(oldTools.filter(tool => tool.name !== "finalize_research"));
    const oldProps = oldFinal.inputSchema.properties!;
    const newProps = newFinal.inputSchema.properties!;
    expect(oldProps.source_reading).toBeUndefined();
    expect(newProps.source_reading).toBeUndefined();
    expect(newProps.key_sources).toBeUndefined();
    expect(newProps.outside_source_readings).toMatchObject({
      type: "array", description: expect.stringContaining("unseen by AskRigor"),
      items: { type: "object", properties: { source: { type: "string" },
        reading: { type: "string", enum: [...OWN_READINGS] }, quote: { type: "string" } },
        required: ["source", "reading", "quote"] }
    });
    expect(newProps.receipt_source_readings).toMatchObject({
      type: "array", items: { properties: { reading: { enum: [...ANSWER_READINGS] } },
        required: ["source", "reading", "quote"] }
    });
    expect(newProps.receipt_backed_sources.description).toContain("A plain-answer registration");
    expect({ ...newProps.receipt_backed_sources, description: oldProps.key_sources.description }).toEqual(oldProps.key_sources);
    expect(new Set(newFinal.inputSchema.required)).toEqual(new Set(
      [...(oldFinal.inputSchema.required ?? []).filter(name => name !== "key_sources"),
        "receipt_backed_sources", "receipt_source_readings", "outside_source_readings"]));
    const { receipt_backed_sources: _native, receipt_source_readings: _receiptReading,
      outside_source_readings: _outsideReading, ...otherProps } = newProps;
    expect(newFinal.description).toContain('"receipt_backed_sources":[],"receipt_source_readings":[]');
    expect(newFinal.description).toContain('"outcome":"not_checked"');
    expect({ ...newFinal, description: oldFinal.description, inputSchema: {
      ...newFinal.inputSchema, properties: { ...otherProps, key_sources: oldProps.key_sources },
      required: oldFinal.inputSchema.required
    } }).toStrictEqual(oldFinal);
    // No change to other surfaces, even if their rule-delivery mode is on.
    expect(await servedToolList(createAskRigorServer("standard", {
      mcpSurface: "/mcp/claude", relevantInstructions: true
    }))).toStrictEqual(await servedToolList(frozenSurfaceServer("claude")));
    expect(await servedToolList(createAskRigorServer("standard", {
      mcpSurface: "/mcp", leanCatalog: true, relevantInstructions: true
    }))).toStrictEqual(await servedToolList(frozenSurfaceServer("lean")));
  }, 30000);

  it("serves and versions the typed catalog only for a verified dev request, independent of first request and cached clients", async () => {
    vi.stubEnv("ASKRIGOR_RELEVANT_INSTRUCTIONS", "dev");
    const [oldTools, newTools] = await Promise.all([baseline(), candidate()]);
    const oldVersion = digestCanonicalJson(oldTools).slice(0, 16);
    const newVersion = digestCanonicalJson(newTools).slice(0, 16);
    expect(newVersion).not.toBe(oldVersion);
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const resourceUrl = new URL("https://mcp.example/mcp");
    const issuerUrl = new URL("https://issuer.example/");
    const service = new ResearchContributorAccessService({
      store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 42)
    });
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("dev"));
    const server = createAskRigorHttpServer({
      publicServerEnabled: true, researchContributorAccessService: service,
      oauthResourceServer: createJwtOAuthResourceServer({ resourceUrl, issuerUrl,
        allowedClientIds: ["client"], jwks: createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: "test" }] }) })
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const token = (sub: string) => new SignJWT({ iss: issuerUrl.href, aud: resourceUrl.href,
        client_id: "client", scope: "research:use", sub }).setExpirationTime("5m")
        .setProtectedHeader({ alg: "RS256", kid: "test" }).sign(privateKey);
      const other = await token("other"), dev = await token("dev");
      const post = async (bearer: string, params?: object) => {
        const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`, {
          method: "POST", headers: { accept: "application/json, text/event-stream",
            "content-type": "application/json", authorization: "Bearer " + bearer },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: params ? "tools/call" : "tools/list", params })
        });
        expect(response.status).toBe(200);
        const wire = await response.text();
        return JSON.parse(response.headers.get("content-type")?.includes("text/event-stream")
          ? wire.match(/^data: (.+)$/mu)![1]! : wire).result;
      };
      const expected = (tools: typeof oldTools, version: string) => {
        const copy = structuredClone(tools);
        for (const tool of copy) {
          const field = tool.inputSchema.properties?.tool_list_version;
          if (field) field.description = toolListVersionDescription(version);
        }
        return copy;
      };
      // A non-dev first request must not pin the later dev's version; a later non-dev is likewise still unchanged.
      expect((await post(other)).tools).toStrictEqual(expected(oldTools, oldVersion));
      expect((await post(dev)).tools).toStrictEqual(expected(newTools, newVersion));
      expect((await post(other)).tools).toStrictEqual(expected(oldTools, oldVersion));
      const manifest = (version: string) => ({ name: "get_protocol_manifest",
        arguments: { protocol: "hrp", tool_list_version: version } });
      expect(JSON.stringify(await post(dev, manifest(newVersion)))).not.toContain("older than");
      expect(JSON.stringify(await post(dev, manifest(oldVersion)))).toContain("older than");
      expect(JSON.stringify(await post(other, manifest(oldVersion)))).not.toContain("older than");
      vi.stubEnv("ASKRIGOR_RELEVANT_INSTRUCTIONS", "off");
      expect((await post(dev)).tools).toStrictEqual(expected(oldTools, oldVersion));
      vi.stubEnv("ASKRIGOR_RELEVANT_INSTRUCTIONS", "dev");
      vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
      expect((await post(dev)).tools).toStrictEqual(expected(oldTools, oldVersion));
    } finally { server.close(); await once(server, "close"); }
  }, 30000);

  it.each([true, false])("old envelope and flat source_reading pass the same unchanged gates (relevant=%s)", async relevantInstructions => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const server = createAskRigorServer("standard", { mcpSurface: "/mcp", relevantInstructions,
      researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "source-reading-catalog-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b); await client.connect(a);
      const call = async (args: Record<string, unknown>) => {
        const result = await client.callTool({ name: "finalize_research", arguments: args });
        expect(result.isError).not.toBe(true);
        return result.structuredContent as FinalizeResearchOutput;
      };
      for (const declarations of [{ source_reading: [reading] }, { later_inputs: { source_reading: [reading] } }]) {
        const passed = await call({ ...input, ...declarations });
        expect(passed).toMatchObject({ status: "ready_with_limits", receipts_verified: 0,
          own_reading: { linked: 1, read: 0, readings: [{ source: EXTERNAL, kind: "link", reading: "own_read_in_part" }] } });
        const falseValidation = await call({ ...input, ...declarations,
          key_sources: [{ id: EXTERNAL, status: "validated", read_depth: "full_text_read" }] });
        expect(falseValidation).toMatchObject({ status: "not_ready", receipts_verified: 0 });
      }
      for (const declarations of [{}, { source_reading: [] },
        { source_reading: [{ ...reading, quote: "Words the draft does not contain" }] },
        { source_reading: [{ ...reading, reading: "partial_text" }] }]) {
        expect(await call({ ...input, ...declarations })).toMatchObject({ status: "not_ready", receipts_verified: 0 });
      }
      // Compatibility with a cached client that sent both forms: the valid existing envelope is still the fallback.
      const fallback = await call({ ...input, source_reading: [reading],
        later_inputs: { source_reading: [{ ...reading, reading: "bad-value" }] } });
      expect(fallback).toMatchObject({ status: "ready_with_limits", receipts_verified: 0 });
    } finally { await client.close(); await server.close(); }
  }, 30000);

  it("keeps legacy and split native/external declarations canonically identical", () => {
    const { key_sources: _, ...common } = input;
    const nativeSources = [{ id: "10.1000/example", status: "validated", read_depth: "full_text_audited" }];
    const nativeReadings = [{ source: nativeSources[0]!.id, reading: "full_text_audited", quote: "full text audited" }];
    const wire = { ...common, receipts: ["unchanged fixture"], plain_answer_comparison: [{ claim: "Fixture", outcome: "not_checked" }],
      receipt_backed_sources: nativeSources, receipt_source_readings: nativeReadings, outside_source_readings: [reading] };
    expect(canonicalFinalizerSourceLanes(wire)).toStrictEqual({ split: true, input: {
      ...common, receipts: wire.receipts, plain_answer_comparison: wire.plain_answer_comparison,
      key_sources: nativeSources, source_reading: [...nativeReadings, reading]
    } });
    expect(canonicalFinalizerSourceLanes(input)).toStrictEqual({ split: false, input });
  });

  it("accepts split source declarations through the native SDK but does not mint validation or suppress missing evidence", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const server = createAskRigorServer("standard", { mcpSurface: "/mcp", relevantInstructions: true,
      researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "split-source-catalog-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b); await client.connect(a);
      const { key_sources: _, ...common } = input;
      const split = { ...common, receipt_backed_sources: [], receipt_source_readings: [], outside_source_readings: [reading] };
      const call = (args: Record<string, unknown>) => client.callTool({ name: "finalize_research", arguments: args });
      const check = async (args: Record<string, unknown>, status: "ready_with_limits" | "not_ready") => {
        const result = await call(args);
        expect(result.isError).not.toBe(true);
        expect(result.structuredContent).toMatchObject({ status, receipts_verified: 0 });
        return result.structuredContent as FinalizeResearchOutput;
      };
      const accepted = await check(split, "ready_with_limits");
      expect(accepted.own_reading).toMatchObject({ linked: 1, read: 0,
        readings: [{ source: EXTERNAL, kind: "link", reading: "own_read_in_part" }] });
      for (const invalid of [
        { ...split, receipt_backed_sources: [{ id: EXTERNAL, status: "validated", read_depth: "full_text_read" }] },
        { ...split, receipt_backed_sources: [{ id: "10.1000/example", status: "validated", read_depth: "full_text_audited" }],
          receipt_source_readings: [{ source: "10.1000/example", reading: "full_text_audited", quote: "methods audited" }] },
        { ...split, outside_source_readings: [] },
        { ...split, outside_source_readings: [{ ...reading, quote: "Missing quote" }] }
      ]) await check(invalid, "not_ready");
      for (const malformed of [
        { ...split, outside_source_readings: [{ ...reading, reading: "partial_text" }] },
        { ...split, receipt_source_readings: [reading] },
        { ...split, key_sources: [] },
        { ...split, source_reading: [reading] },
        { ...split, later_inputs: { source_reading: [reading] } },
        { ...split, later_inputs: { outside_source_readings: [reading] } },
        { ...common, receipt_backed_sources: [], receipt_source_readings: [] },
        { ...common, later_inputs: { outside_source_readings: [reading] } },
        { ...split, outside_source_readings: [{ ...reading, unknown: "not an accepted field" }] },
        { ...split, outside_source_readings: [{ source: EXTERNAL, reading: "own_read_in_part" }] },
        { ...split, outside_source_readings: Array.from({ length: 200 }, () => reading),
          receipt_source_readings: [{ ...reading, reading: "full_text_read" }] }
      ]) expect((await call(malformed)).isError).toBe(true);
    } finally { await client.close(); await server.close(); }
  }, 30000);

});

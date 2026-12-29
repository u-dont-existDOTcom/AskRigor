import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import type { Pool } from "pg";
import {
  FULL_CALL_LOG_PAYLOAD_BYTES, FULL_CALL_LOG_TRUNCATED, PROJECTED_FULL_CALL_LOG_TRUNCATED, storedFullCallPayload, safeOrdinaryFullCallFragment, InMemoryResearchContributorAccessStore, InMemoryResearchCallRecordStore,
  InMemoryAtlasParticipation, InMemoryAtlasReviewStore, InMemoryAtlasCanonicalStore,
  RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService, PostgresResearchFullCallLogStore, SIGN_IN_REFUSALS,
  type ResearchErrorLogEntry, type ResearchFullCallLogEntry, type ResearchRecordEntry, type ResearchRecordStore,
} from "@askrigor/evidence-repository";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createJwtOAuthResourceServer } from "../apps/research-mcp/src/oauth-resource-server.js";
import { fullCallLogPayload, fullCallLogPreference } from "../apps/research-mcp/src/research-full-call-log.js";
import { createAskRigorHttpServer, createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { AtlasReview } from "../apps/research-mcp/src/findings/atlas-review.js";
import { applyPersonClaims, personDigestOf, personEvidenceKey, personSentenceKey, personSentencesOf } from "../apps/research-mcp/src/atlas/person-claims.js";
import { personFinding } from "./helpers/atlas-person-fixtures.js";
import { publications } from "./helpers/atlas-participation-fixture.js";
import { errorLogReaderWindow, printResearchLogs } from "../scripts/read-research-error-log.mts";

const resource = new URL("https://mcp.synthetic.invalid/mcp");
const issuer = new URL("https://identity.synthetic.invalid/");
const subject = "auth0|synthetic-full-log-user";
const clientId = "synthetic-log-client";
const servers: Server[] = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
});

async function setup(toolChallenge = true, afterVerification?: () => void, record?: ResearchRecordStore,
  serverCreated?: (server: ReturnType<typeof createAskRigorServer>) => void, configureFullLog = record === undefined,
  atlasReview?: AtlasReview) {
  const signing = await generateKeyPair("RS256");
  const other = await generateKeyPair("RS256");
  const jwk = { ...await exportJWK(signing.publicKey), kid: "log-fixture" };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const signedIn = createJwtOAuthResourceServer({
    resourceUrl: resource, issuerUrl: issuer, allowedClientIds: [clientId], allowedSubjects: [subject],
    ...(atlasReview ? { reviewerSubjects: [subject] } : {}),
    jwks: async (header, flattened) => {
      if (header.kid === "unreachable") throw new Error("synthetic key-provider outage");
      return jwks(header, flattened);
    },
  });
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 37),
  });
  await service.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  const key = service.accountKeyForSubject(subject);
  const calls = new InMemoryResearchCallRecordStore();
  const errorRows: ResearchErrorLogEntry[] = [];
  const fullRows: ResearchFullCallLogEntry[] = [];
  const fullWrites = vi.fn(async (entry: ResearchFullCallLogEntry) => { fullRows.push(structuredClone(entry)); return true; });
  const http = createAskRigorHttpServer({
    publicServerEnabled: true, researchContributorAccessService: service, oauthResourceServer: signedIn, researchCallRecord: calls,
    claudeOAuthResourceServer: signedIn,
    ...(toolChallenge && !serverCreated ? {} : { createMcpServer: (_profile, signIn) => {
      afterVerification?.();
      const server = createAskRigorServer("standard", { researchContributorAccessService: service, signIn, researchAccessRequired: true });
      serverCreated?.(server);
      return server;
    } }),
    ...(record ? { researchRecord: record } : {}),
    ...(atlasReview ? { atlasReview, atlasReviewEnabled: true } : {}),
    ...(configureFullLog ? {
      researchErrorLog: { async record(entry: ResearchErrorLogEntry) { errorRows.push(structuredClone(entry)); }, async sweep() { return 0; } },
      researchFullCallLog: { record: fullWrites, async sweep() { return 0; } },
    } : {}),
  });
  servers.push(http);
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  const endpoint = "http://127.0.0.1:" + (http.address() as AddressInfo).port + "/mcp";
  const tokenFor = async (reason?: typeof SIGN_IN_REFUSALS[number] | "insufficient_scope", reviewer = false) => {
    if (reason === "not_a_signed_token") return "synthetic-opaque-access-token";
    const now = Math.floor(Date.now() / 1000);
    const token = new SignJWT({
      iss: reason === "wrong_issuer" ? "https://other.synthetic.invalid/" : issuer.href,
      aud: reason === "wrong_audience" ? "https://wrong.synthetic.invalid/mcp" : resource.href,
      sub: reason === "subject_not_allowed" ? "auth0|synthetic-refused-account" : subject,
      client_id: reason === "client_not_allowed" ? "synthetic-wrong-client" : clientId,
      scope: reason === "insufficient_scope" ? "offline_access" : "research:use offline_access" + (reviewer ? " cases:review" : ""),
      ...(reason === "invalid_claims" ? {} : { exp: reason === "expired" ? now - 135 : now + 300 }),
    }).setProtectedHeader({ alg: "RS256", kid: reason === "unverifiable" ? "unreachable" : "log-fixture" });
    return token.sign(reason === "bad_signature" ? other.privateKey : signing.privateKey);
  };
  const call = async (bearer?: string, name = "manage_research_access", args: object = { action: "inspect" }, signal?: AbortSignal, route = "/mcp") => {
    const response = await fetch(new URL(route, endpoint), {
      method: "POST", signal,
      headers: {
        "content-type": "application/json", accept: "application/json, text/event-stream",
        "user-agent": "openai-mcp/synthetic-private-agent",
        ...(bearer === undefined ? {} : { authorization: "Bearer " + bearer }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    });
    return await response.text();
  };
  return { http, service, key, endpoint, call, tokenFor, errorRows, fullRows, fullWrites, calls };
}

function privateRecordFixture(enabled = true) {
  const rows: ResearchRecordEntry[] = [];
  const preference = vi.fn(async (_account: string, _devDefault: boolean) => enabled);
  const append = vi.fn(async (entry: ResearchRecordEntry) => { rows.push(structuredClone(entry)); return true; });
  const noteFailure = vi.fn<ResearchRecordStore["noteFailure"]>(async () => {});
  const store: ResearchRecordStore = {
    preference, append, noteFailure, async setPreference() { return false; },
    async list() { return { groups: [], notices: [] }; }, async steps() { return []; },
    async exportIds() { return []; }, async stepsById() { return []; },
    async deleteGroup() {}, async deleteAll() {},
  };
  return { store, rows, preference, append, noteFailure };
}

it("keeps both owner review calls out of research content records, but still records the neighbouring search", async () => {
  const marker = "invented-private-review";
  const sentence = marker + "-sentence " + marker + "-part.";
  const place = marker + "-place";
  const words = marker + "-words";
  const part = marker + "-part";
  const link = "https://example.test/" + marker + "-link";
  const displayName = marker + "-name";
  const body = marker + "-comment";
  const at = "2026-12-25T12:00:00.000Z";
  const raw = personFinding({ claim: sentence });
  const finding = applyPersonClaims(raw, { since: "2026-11-19T10:00:00Z", now: new Date(at),
    removals: [], removedNames: [], inspectClaimSources: true, reading: {
      publicationNumber: raw.publicationNumber, digest: personDigestOf(raw), readAt: at, model: "synthetic",
      attemptDigest: null, attempts: 0, parked: false,
      sentences: personSentencesOf(raw).map(s => ({ key: s.key, evidence: personEvidenceKey(raw),
        label: s.key === personSentenceKey(sentence) ? "person" : "none", kind: s.key === personSentenceKey(sentence) ? "other" : null,
        origin: null, backing: null, support: "none", everyClaimSupported: false, favourable: false,
        privateIndividual: false, repeats: null, foldedNames: s.key === personSentenceKey(sentence) ? [marker + "-folded"] : [] })),
    } })!;
  const recordClaimSource = vi.fn(async () => "recorded");
  const participation = new InMemoryAtlasParticipation(await publications());
  await participation.postComment("a".repeat(64), "P-1001", body, at, displayName);
  const review = new AtlasReview({ store: new InMemoryAtlasReviewStore(), reader: new InMemoryAtlasCanonicalStore(),
    inbox: {} as never, version: "0.1.0", build: "0123abc", protocols: async () => [], now: () => new Date(at),
    participation, claimSources: { load: async () => ({ finding, siblings: [], participation: null }),
      store: { recordClaimSource, async removeClaimSource() { return false; }, async listClaimSources() { return []; } } } });
  const { rows, store, preference, noteFailure } = privateRecordFixture();
  const { call, tokenFor, fullRows, service, key } = await setup(true, undefined, store, undefined, true, review);
  await service.setKeepFullCallLog(key, true);
  const bearer = await tokenFor(undefined, true);
  const record = await call(bearer, "review_research_contribution", {
    action: "record_claim_source", later_inputs: { claimSource: { publicationNumber: raw.publicationNumber, sentence,
      sources: [{ name: "the paper", link, place, words, part }] }, research_note: marker + "-note" },
  });
  expect(record).toContain("Source record saved");
  expect(recordClaimSource).toHaveBeenCalledWith(expect.objectContaining({ details: [{place, words, part}], sources: [{name: "the paper", link}] }));
  const listed = await call(bearer, "review_research_contribution", { action: "list_comments", later_inputs: { research_note: marker + "-listing-note" } }, undefined, "/mcp/claude");
  expect(listed).toContain(displayName);
  expect(listed).toContain(body);
  // Unknown action, and a refused review sign-in, must not copy the arguments or error reply either.
  const invalid = await call(bearer, "review_research_contribution", { action: marker + "-unknown" });
  const refused = await call(await tokenFor(), "review_research_contribution", { action: "list_comments" });
  expect(refused).toContain("insufficient_scope");
  const localFetch = globalThis.fetch;
  vi.stubEnv("NCBI_EMAIL", "synthetic@example.test");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    if (url.hostname === "127.0.0.1") return localFetch(input, init);
    if (url.hostname === "eutils.ncbi.nlm.nih.gov" && url.pathname.endsWith("/esearch.fcgi")) return Response.json({
      esearchresult: {count: "0", retmax: "0", retstart: "0", idlist: []}
    });
    throw new Error("Unexpected fixture request");
  });
  const search = await call(bearer, "search_pubmed", { query: "invented public search" });
  expect(search).toContain("invented public search");
  await vi.waitFor(() => expect(fullRows).toHaveLength(5));
  expect(rows.map(row => row.tool)).toEqual(["search_pubmed"]);
  expect(preference).toHaveBeenCalledTimes(1);
  expect(noteFailure).not.toHaveBeenCalled();
  expect(rows[0]?.arguments).toMatchObject({ query: "invented public search" });
  expect(JSON.parse(fullRows.find(row => row.tool === "search_pubmed")!.payload).arguments).toMatchObject({query:"invented public search"});
  expect(fullRows.filter(row => row.tool === "review_research_contribution").map(row => JSON.parse(row.payload))).toEqual([
    { arguments: { action: "record_claim_source" }, result: null },
    { arguments: { action: "list_comments" }, result: null },
    { arguments: {}, result: null },
    { arguments: { action: "list_comments" }, result: null },
  ]);
  const reviewRows = fullRows.filter(row => row.tool === "review_research_contribution");
  expect(reviewRows.map(row => row.outcome)).toEqual(["answered", "answered", "refused", "refused"]);
  expect(reviewRows[3]).toMatchObject({error_code: "insufficient_scope"});
  for (const row of reviewRows) {
    expect(Number.isFinite(Date.parse(row.received_at))).toBe(true);
    expect(row.duration_ms).toBeGreaterThanOrEqual(0);
  }
  expect(JSON.stringify([rows, fullRows])).not.toContain(marker);
  for (const reply of [record, listed, invalid, refused]) expect(reply).not.toContain("research_record_guidance");
});

it("finds learned menu history in both default-on dev stores after registration and discloses their deletion controls", async () => {
  vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "dev");
  vi.stubEnv("ASKRIGOR_RESEARCH_PLANNER", "off");
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-menu-history-signing-secret-for-test");
  const { rows, store, preference } = privateRecordFixture();
  preference.mockImplementation(async (_account, devDefault) => devDefault);
  const { service, key, call, tokenFor, fullRows } = await setup(true, undefined, store, undefined, true);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", key);
  const token = await tokenFor();
  const set = (learnMenuChoices: boolean) => call(token, "manage_research_access", {
    action: "set_research_steering", later_inputs: { researchSteering: { learnMenuChoices } },
  });
  const on = await set(true);
  const reason = "Synthetic preference for blue square diagrams";
  expect(await service.recordMenuChoice(key, {
    lane: "research", youDecide: false, reason,
    tasks: [{ kind: "study_search", could_change: "conclusion", recommended: true, minutes: 4 }],
  })).toBe(true);
  const registration = { action: "register_plain_answer", plainAnswer: {
    researchTarget: "How many sides does a square have?", text: "A square has four sides.",
    claims: ["A square has four sides."],
  } };
  const registered = await call(token, "manage_research_access", registration);
  expect(registered).toContain(reason);
  await vi.waitFor(() => {
    const logged = fullRows.find(row => JSON.parse(row.payload).arguments?.action === "register_plain_answer");
    const recorded = rows.find(row => (row.arguments as typeof registration)?.action === "register_plain_answer");
    expect(logged?.payload).toContain(reason);
    expect(JSON.stringify(recorded?.result)).toContain(reason);
  });
  expect(preference).toHaveBeenCalledWith(key, true);
  expect(await fullCallLogPreference(service, key)).toBe(true);
  const off = await set(false);
  expect(await service.menuChoices(key)).toEqual([]);
  expect(fullRows.some(row => row.payload.includes(reason))).toBe(true);
  expect(rows.some(row => JSON.stringify(row.result).includes(reason))).toBe(true);
  const inspected = await call(token);
  for (const shown of [on, off, inspected]) {
    expect(shown).toContain("Keep my full call log");
    expect(shown).toContain("Delete my entire research record");
  }
});

it("captures a finished signed-in call when only the private research record is configured", async () => {
  const { rows, store } = privateRecordFixture();
  const { call, tokenFor, key } = await setup(true, undefined, store);
  await call(await tokenFor());
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    accountKey: key, tool: "manage_research_access", arguments: { action: "inspect" }, route: "/mcp",
    app: "chatgpt", outcome: "answered", result: { structuredContent: { ok: true } },
  });
});

it("keeps rich funding declarations only in the separately enabled private stores", async () => {
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-funding-log-receipt-secret-32-bytes");
  const record = privateRecordFixture(false);
  const { call, fullRows, fullWrites, key, service, tokenFor } = await setup(true, undefined, record.store, undefined, true);
  expect(await fullCallLogPreference(service, key)).toBe(false);
  const bearer = await tokenFor();
  const study = "10.1000/synthetic-private-funding";
  const quote = "A synthetic funder paid for this fictional paper.";
  const registryCount = { registry: "ctgov", search_query: "synthetic private funder registry query",
    party: "Synthetic Funding Party", found: 83, with_results: 31, ended_without_results: 11, set_aside: 41 };
  const keySources = [{ id: study, status: "validated", read_depth: "full_text_audited",
    funding: "interested_party", funding_quote: quote + " " + subject }];
  const recommendations = [{ recommendation: "the synthetic option", sources: [study],
    against_interest: [], independent_search: "none_found", registry_count: registryCount }];
  const argumentsFor = (target: string) => ({
    research_target: target, answer_draft: "An invented answer.", receipts: [],
    community_evidence: "researched", treatment_choice: "not_compared",
    key_sources: keySources.map(({ funding: _funding, funding_quote: _quote, ...source }) => source),
    later_inputs: { key_sources: keySources, funding_recommendations: recommendations,
      ai_readings: "caller", findings_save: "off" },
  });
  const recordTargets: string[] = [], logTargets: string[] = [];
  for (const [recordOn, logOn, target] of [
    [false, false, "Both private stores off"],
    [true, false, "Private research record only"],
    [false, true, "Private diagnostic log only"],
    [true, true, "Both private stores on"],
    [false, false, "Explicitly turned both stores off"],
  ] as const) {
    record.preference.mockResolvedValue(recordOn);
    expect(await service.setKeepFullCallLog(key, logOn)).toBe(true);
    const body = await call(bearer, "finalize_research", argumentsFor(target));
    expect(body).toContain('"status":"not_ready"');
    // Require an actual receipt decision about this declared study, not an input-schema refusal.
    expect(body).toContain("Key source " + study + " has no receipt");
    if (recordOn) recordTargets.push(target);
    if (logOn) logTargets.push(target);
    await vi.waitFor(() => {
      expect(record.rows.map(row => (row.arguments as ReturnType<typeof argumentsFor>).research_target)).toEqual(recordTargets);
      expect(fullRows.map(row => JSON.parse(row.payload).arguments.research_target)).toEqual(logTargets);
    });
  }
  expect(record.append).toHaveBeenCalledTimes(2);
  expect(fullWrites).toHaveBeenCalledTimes(2);
  for (const { arguments: args, result } of [
    ...record.rows, ...fullRows.map(row => JSON.parse(row.payload)),
  ]) {
    expect(args).toMatchObject({ later_inputs: {
      key_sources: [{ ...keySources[0], funding_quote: quote + " [auth omitted]" }],
      funding_recommendations: recommendations,
    } });
    expect(result).toMatchObject({ structuredContent: { status: "not_ready" } });
    for (const secret of [subject, bearer, clientId]) expect(JSON.stringify({ args, result })).not.toContain(secret);
  }
});

it("assigns each concurrent call one private ID shared by its research step and full log copy", async () => {
  const { rows, store } = privateRecordFixture();
  const { call, fullRows, key, service, tokenFor } = await setup(true, undefined, store, undefined, true);
  await service.setKeepFullCallLog(key, true);
  const bearer = await tokenFor();
  const responses = await Promise.all(["hrp", "universal"].map((protocol) =>
    call(bearer, "get_protocol_manifest", { protocol })));
  await vi.waitFor(() => expect(fullRows).toHaveLength(2));
  expect(rows).toHaveLength(2);
  expect(new Set(fullRows.map(row => row.call_id)).size).toBe(2);
  for (const row of fullRows) {
    expect(row.call_id).toMatch(/^[0-9a-f-]{36}$/u);
    const step = rows.find(entry => entry.callId === row.call_id);
    expect(step).toMatchObject({ accountKey: row.account_key, arguments: JSON.parse(row.payload).arguments });
    for (const response of responses) expect(response).not.toContain(row.call_id!);
  }
});

it("distinguishes lean from standard calls in every stored route and in list_calls", async () => {
  const { rows, store } = privateRecordFixture();
  const { call, calls, fullRows, errorRows, key, service, tokenFor } = await setup(true, undefined, store, undefined, true);
  await service.setKeepFullCallLog(key, true);
  vi.stubEnv("ASKRIGOR_LEAN_CHATGPT", "dev");
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", key);
  const bearer = await tokenFor();
  for (const route of ["/mcp", "/mcp/lean"]) {
    const result = await call(bearer, "get_protocol_manifest", { protocol: "invalid" }, undefined, route);
    expect(result).toContain('"isError":true');
  }
  await vi.waitFor(async () => {
    const routes = ["/mcp", "/mcp/lean"];
    expect(errorRows.map(row => row.route)).toEqual(routes);
    expect(fullRows.map(row => row.route)).toEqual(routes);
    expect(rows.map(row => row.route)).toEqual(routes);
    expect((await calls.list(key, new Date())).map(row => row.route).sort()).toEqual(routes);
  });
  const listed = await call(bearer, "manage_research_access", { action: "list_calls" });
  expect(listed).toContain('"/mcp/lean"');
  expect(listed).toContain('"/mcp"');
});

it("passes the event UUID to the linked full-log append and preserves the earlier 12-argument call", async () => {
  const query = vi.fn().mockResolvedValue({ rows: [{ saved: true }] });
  const store = new PostgresResearchFullCallLogStore({ query } as unknown as Pool);
  const entry: ResearchFullCallLogEntry = { account_key: "a".repeat(64), received_at: "2026-12-09T04:00:00Z",
    duration_ms: 4, route: "/mcp", app: "chatgpt", tool: "search_pubmed", outcome: "answered", payload: '{"arguments":null,"result":null}' };
  const id = "18535281-9ba3-4ced-9df3-b3c41cf86183";
  await store.record({ ...entry, call_id: id }, true);
  await store.record(entry, true);
  const args = [entry.account_key, true, entry.received_at, 4, "/mcp", "chatgpt", "search_pubmed",
    "answered", null, null, entry.payload, 2000];
  expect(query).toHaveBeenNthCalledWith(1, expect.stringContaining("$12,$13::uuid)"), [...args, id]);
  expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining("$11,$12)"), args);
});

describe("private research record when a reply cannot be delivered", () => {
  async function slowInspect(store: ResearchRecordStore, serverCreated?: (server: ReturnType<typeof createAskRigorServer>) => void) {
    const { service, key, call, tokenFor } = await setup(true, undefined, store, serverCreated);
    const entered = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const inspect = service.inspect.bind(service);
    vi.spyOn(service, "inspect").mockImplementationOnce(async (account) => {
      entered.resolve();
      await resume.promise;
      return inspect(account);
    });
    const token = await tokenFor();
    const controller = new AbortController();
    const note = "Continue from the previous result.";
    const response = call(token, "manage_research_access", {
      action: "inspect", later_inputs: { research_note: note + " " + subject },
    }, controller.signal).catch((error: unknown) => {
      if (!controller.signal.aborted) throw error;
      return "";
    });
    await Promise.race([entered.promise, response.then((body) => { throw new Error("Tool returned before inspect: " + body); })]);
    return { controller, resume, response, key, token, note };
  }

  it.each(["client disconnects", "per-request MCP server closes"])("keeps the open step and its eventual result when the %s", async (ending) => {
    const { rows, store, noteFailure } = privateRecordFixture();
    let server: ReturnType<typeof createAskRigorServer> | undefined;
    const blocked = await slowInspect(store, ending === "client disconnects" ? undefined : (created) => { server = created; });
    try {
      if (ending === "client disconnects") blocked.controller.abort();
      else await server!.close();
      await vi.waitFor(() => expect(rows).toHaveLength(1));
      const open = rows[0]!;
      expect(open).toMatchObject({
        accountKey: blocked.key, tool: "manage_research_access", app: "chatgpt", route: "/mcp",
        arguments: { action: "inspect", later_inputs: { research_note: blocked.note + " [auth omitted]" } },
        grouping: { replyState: "disconnected" }, result: null,
      });
      blocked.resume.resolve();
      await vi.waitFor(() => expect(rows).toHaveLength(2));
      expect(rows[1]).toMatchObject({
        accountKey: open.accountKey, receivedAt: open.receivedAt, callId: open.callId, arguments: open.arguments,
        grouping: { replyState: "completed_after_disconnect" }, outcome: "answered",
        result: { content: expect.any(Array), structuredContent: { ok: true } },
      });
      const stored = JSON.stringify(rows);
      for (const credential of [subject, clientId, blocked.token]) expect(stored).not.toContain(credential);
      expect(noteFailure).not.toHaveBeenCalled();
    } finally {
      blocked.resume.resolve();
      blocked.controller.abort();
      await blocked.response;
    }
  });

  it("marks a finished result undelivered when the connection closes during the record write", async () => {
    const { rows, store, append } = privateRecordFixture();
    const writing = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    append.mockImplementationOnce(async (entry) => {
      writing.resolve();
      await resume.promise;
      rows.push(structuredClone(entry));
      return true;
    });
    const { http, call, tokenFor } = await setup(true, undefined, store);
    const closed = Promise.withResolvers<void>();
    http.prependOnceListener("request", (_request, response) => response.once("close", closed.resolve));
    const controller = new AbortController();
    const request = call(await tokenFor(), "manage_research_access", { action: "inspect" }, controller.signal);
    const abandoned = expect(request).rejects.toMatchObject({ name: "AbortError" });
    try {
      await writing.promise;
      controller.abort();
      await closed.promise;
      resume.resolve();
      await abandoned;
      await vi.waitFor(() => expect(rows.some((row) => row.grouping?.replyState)).toBe(true));
      expect(new Set(rows.map((row) => row.callId)).size).toBe(1);
      expect(rows).toContainEqual(expect.objectContaining({ result: expect.objectContaining({
        structuredContent: expect.objectContaining({ ok: true }),
      }) }));
    } finally {
      controller.abort();
      resume.resolve();
    }
  });

  it.each([true, false])("counts an unwritable open step only when recording is on (on = %s)", async (enabled) => {
    const { store, append, preference, noteFailure } = privateRecordFixture(enabled);
    append.mockRejectedValue(new Error("synthetic record outage"));
    const blocked = await slowInspect(store);
    try {
      blocked.controller.abort();
      if (enabled) {
        await vi.waitFor(() => expect(noteFailure).toHaveBeenCalled());
        const entry = append.mock.calls[0]![0];
        expect(noteFailure.mock.calls[0]?.slice(0, 4)).toEqual([blocked.key, false, entry.receivedAt, entry.callId]);
      } else {
        await vi.waitFor(() => expect(preference).toHaveBeenCalled());
        expect(append).not.toHaveBeenCalled();
        expect(noteFailure).not.toHaveBeenCalled();
      }
    } finally {
      blocked.resume.resolve();
      await blocked.response;
    }
  });
});

describe("sign-in facts", () => {
  it("keeps every reason in the stored anonymous row and distinguishes signature verification", async () => {
    const fixture = await setup();
    for (const [index, reason] of [...SIGN_IN_REFUSALS, "absent", "insufficient_scope"].entries()) {
      const token = reason === "absent" ? undefined : await fixture.tokenFor(
        reason as typeof SIGN_IN_REFUSALS[number] | "insufficient_scope");
      const wire = await fixture.call(token);
      await vi.waitFor(() => expect(fixture.errorRows).toHaveLength(index + 1));
      const stored = fixture.errorRows[index]!;
      expect(stored).toMatchObject({ route: "/mcp", app: "chatgpt", kind: "auth_refused", sign_in: {
        reason: reason === "insufficient_scope" ? "scope_missing" : reason,
        challenge: reason === "insufficient_scope" ? "insufficient_scope" : "invalid_token",
      } });
      const encoded = JSON.stringify(stored);
      for (const privateValue of [token, subject, clientId, resource.hostname, "synthetic-private-agent",
        "auth0|synthetic-refused-account", "synthetic-wrong-client"]) {
        if (privateValue !== undefined) expect(encoded).not.toContain(privateValue);
      }
      if (reason === "expired") {
        expect(stored.sign_in?.verified).toEqual({ expired: true, expiredMinutes: 2, researchUse: true, offlineAccess: true });
      }
      if (reason === "insufficient_scope") {
        expect(wire).toContain("insufficient_scope");
        expect(wire).not.toContain("scope_missing");
        expect(stored.sign_in?.verified).toEqual({ expired: false, researchUse: false, offlineAccess: true });
      }
      if (["absent", "not_a_signed_token", "unverifiable", "bad_signature"].includes(reason)) {
        expect(stored.sign_in?.verified).toBeUndefined();
      }
      if (["wrong_audience", "wrong_issuer", "client_not_allowed", "subject_not_allowed"].includes(reason)) {
        expect(stored.sign_in?.verified).toEqual({ expired: false, researchUse: true, offlineAccess: true });
      }
    }
    expect(fixture.fullWrites).not.toHaveBeenCalled();
  });

  it("records a sign-in refusal even when the tool cannot advertise a challenge", async () => {
    const fixture = await setup(false);
    await fixture.call(undefined, "search_pubmed", { query: "synthetic" });
    await vi.waitFor(() => expect(fixture.errorRows).toHaveLength(1));
    expect(fixture.errorRows[0]?.sign_in).toEqual({ reason: "absent" });
  });

  it("logs expiry at the tool even when the transport already accepted the token", async () => {
    const realNow = Date.now.bind(Date);
    const clock = vi.spyOn(Date, "now");
    try {
      const fixture = await setup(false, () => clock.mockImplementation(() => realNow() + 301_000));
      const wire = await fixture.call(await fixture.tokenFor());
      expect(wire).toContain("This call carried no AskRigor sign-in.");
      await vi.waitFor(() => expect(fixture.errorRows).toHaveLength(1));
      expect(fixture.errorRows[0]?.sign_in).toEqual({
        reason: "expired", verified: { expired: true, expiredMinutes: 0, researchUse: true, offlineAccess: true },
      });
    } finally { clock.mockRestore(); }
  });

  it("labels a sign-in refusal for an unknown tool", async () => {
    const fixture = await setup();
    // Claude's transport challenges the signed-out request before the tool catalog is consulted.
    const { endpoint } = fixture;
    const response = await fetch(endpoint + "/claude", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "synthetic_unknown_tool" } }),
    });
    expect(response.status).toBe(401);
    await vi.waitFor(() => expect(fixture.errorRows).toHaveLength(1));
    expect(fixture.errorRows[0]).toMatchObject({ route: "/mcp/claude", tool: "unknown_tool",
      sign_in: { reason: "absent", challenge: "invalid_token" } });
  });

  it("removes the bearer, subject and client ID from the stored accepted and refused rows", async () => {
    vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", "synthetic-full-call-log-receipt-signing-secret");
    const { service, key, call, tokenFor, fullRows } = await setup();
    expect(await service.setKeepFullCallLog(key, true)).toBe(true);
    for (const [index, reason] of [undefined, "expired" as const].entries()) {
      const token = await tokenFor(reason);
      const text = `The synthetic client is ${clientId}.`;
      const plainAnswer = { researchTarget: `${subject} ${token}`, text, claims: [text] };
      await call(token, "manage_research_access", { action: "register_plain_answer", plainAnswer });
      await vi.waitFor(() => expect(fullRows).toHaveLength(index + 1));
      const stored = fullRows[index]!;
      expect(stored.outcome).toBe(reason === "expired" ? "refused" : "answered");
      const encoded = JSON.stringify(stored);
      for (const secret of [subject, clientId, token]) expect(encoded).not.toContain(secret);
      expect(JSON.parse(stored.payload).arguments.plainAnswer).toEqual({
        researchTarget: "[auth omitted] [auth omitted]", text: "The synthetic client is [auth omitted].",
        claims: ["The synthetic client is [auth omitted]."],
      });
    }
  });

  it("persists a completed tool call before its reply, with a scrubbed title, and records a trusted HTTP refusal", async () => {
    vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", "synthetic-full-call-log-receipt-signing-secret");
    let enabled = true;
    const entries: ResearchRecordEntry[] = [];
    const store: ResearchRecordStore = {
      preference: async () => enabled, append: async (entry) => { entries.push(entry); return true; }, noteFailure: async () => {},
      setPreference: vi.fn(), deleteAll: vi.fn(), deleteGroup: vi.fn(), list: vi.fn(), steps: vi.fn(),
      exportIds: vi.fn(), stepsById: vi.fn(),
    };
    const { call, tokenFor, endpoint } = await setup(true, undefined, store);
    const bearer = await tokenFor();
    const plainAnswer = { researchTarget: subject + " " + clientId, text: "A synthetic claim.", claims: ["A synthetic claim."] };
    const register = () => call(bearer, "manage_research_access", { action: "register_plain_answer", plainAnswer });
    const on = await register();
    expect(on).toMatch(/record is on/i);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tool: "manage_research_access", outcome: "answered",
      grouping: { question: "[auth omitted] [auth omitted]" }, arguments: { plainAnswer: { researchTarget: "[auth omitted] [auth omitted]" } } });
    const expired = await tokenFor("expired");
    const refusal = await fetch(endpoint + "/claude", {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream",
        authorization: "Bearer " + expired },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search_pubmed",
        arguments: { query: [subject, clientId, expired].join(" ") } } }),
    });
    expect(refusal.status).toBe(401);
    expect(entries[1]).toMatchObject({ route: "/mcp/claude", tool: "search_pubmed", outcome: "refused",
      arguments: { query: "[auth omitted] [auth omitted] [auth omitted]" }, result: { error: "invalid_token" } });
    expect(refusal.headers.get("x-askrigor-research-record")).toMatch(/kept|saved/i);
    const id = on.match(/ar-r1\.[a-f0-9]{64}\.[A-Za-z0-9_-]{43}/u)?.[0];
    expect(id).toBeDefined();
    await call(bearer, "get_protocol_manifest", { protocol: "hrp", later_inputs: { research_id: id } });
    expect(entries[2]).toMatchObject({ tool: "get_protocol_manifest", outcome: "answered",
      grouping: { registration: id!.split(".")[1] } });
    expect(entries[0]!.grouping?.receipts).toEqual(expect.arrayContaining([entries[0]!.grouping?.registration, id!.split(".")[1]]));
    const again = await register();
    const secondId = again.match(/ar-r1\.[a-f0-9]{64}\.[A-Za-z0-9_-]{43}/u)?.[0];
    expect(secondId).toBeDefined();
    expect(secondId).not.toBe(id);
    await call(bearer, "get_protocol_manifest", { protocol: "hrp", later_inputs: { research_id: secondId } });
    expect(entries[4]?.grouping?.registration).toBe(secondId!.split(".")[1]);
    expect(entries[3]?.grouping?.receipts).toContain(secondId!.split(".")[1]);
    expect(entries[0]?.grouping?.receipts).not.toContain(secondId!.split(".")[1]);
    enabled = false;
    expect(await register()).toMatch(/record is off/i);
    expect(entries).toHaveLength(5);
    for (const secret of [subject, clientId, bearer, expired]) expect(JSON.stringify(entries)).not.toContain(secret);
  });

  it("keeps opted-in content including expired trusted JWTs, and an explicit off overrides a dev default", async () => {
    const { service, key, call, tokenFor, fullRows, fullWrites } = await setup();
    expect(await fullCallLogPreference(service, key)).toBe(false);
    const token = await tokenFor();
    await call(token);
    expect(fullWrites).not.toHaveBeenCalled();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", key.slice(0, 12));
    expect(await fullCallLogPreference(service, key)).toBe(true);
    await call(token, "get_protocol_manifest", { protocol: "hrp" });
    await vi.waitFor(() => expect(fullRows).toHaveLength(1));
    const first = JSON.parse(fullRows[0]!.payload);
    expect(first.arguments).toEqual({ protocol: "hrp" });
    expect(first.result).toMatchObject({ content: expect.any(Array), structuredContent: expect.any(Object) });
    expect(fullRows[0]!.account_key).toBe(key);

    expect(await service.setKeepFullCallLog(key, false)).toBe(true);
    expect(await fullCallLogPreference(service, key)).toBe(false);
    await call(await tokenFor("expired"));
    expect(fullRows).toHaveLength(1);
    expect(await service.setKeepFullCallLog(key, true)).toBe(true);
    const expired = await tokenFor("expired");
    await call(expired);
    await vi.waitFor(() => expect(fullRows).toHaveLength(2));
    expect(fullRows[1]).toMatchObject({ account_key: key, outcome: "refused", error_code: "invalid_token",
      sign_in: { reason: "expired", challenge: "invalid_token" } });
    expect(JSON.stringify(fullRows[1])).not.toContain(expired);
    await call(await tokenFor("wrong_issuer"));
    expect(fullRows).toHaveLength(2);
  });
});

it("clips a multibyte payload at the byte cap and visibly marks the cut", () => {
  const secret = "synthetic-known-access-token";
  expect(fullCallLogPayload({ input: secret }, { content: ["plain"] }, [secret], { tool: "get_protocol_manifest" })).toBe(
    JSON.stringify({ arguments: { input: "[auth omitted]" }, result: { content: ["plain"] } }));
  const clipped = fullCallLogPayload({ input: "📖".repeat(FULL_CALL_LOG_PAYLOAD_BYTES) }, null, [], { tool: "get_protocol_manifest" });
  expect(Buffer.byteLength(clipped)).toBeLessThanOrEqual(FULL_CALL_LOG_PAYLOAD_BYTES);
  expect(clipped).toContain(FULL_CALL_LOG_TRUNCATED);
  expect(clipped).not.toContain("\uFFFD");
});

it("keeps structured content once when the final text block is its exact JSON copy", () => {
  const structuredContent = { words: "x".repeat(150 * 1024) };
  const summary = { type: "text", text: "Summary." };
  const copy = { type: "text", text: JSON.stringify(structuredContent) };
  const image = { type: "image", data: "Zml4dHVyZQ==", mimeType: "image/png" };
  const compact = fullCallLogPayload({}, { content: [summary, copy, image], structuredContent }, [], { tool: "get_protocol_manifest" });
  expect(JSON.parse(compact).result).toEqual({
    structuredContent, content: [summary, { ...copy, text: "[same as structuredContent]" }, image],
  });
  const other = { ...copy, text: "Different text." };
  expect(JSON.parse(fullCallLogPayload({}, { content: [other], structuredContent }, [], { tool: "get_protocol_manifest" })).result.content).toEqual([other]);
});

describe("operator reader", () => {
  const stamps = ["2026-12-05T00:00:00Z", "2026-12-06T00:00:00Z"];
  it("counts anonymous facts by UTC day, route and app", async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ day: "2026-12-05", route: "/mcp", app: "chatgpt",
      reason: "expired", challenge: "invalid_token", expired: true, researchUse: true, offlineAccess: false,
      calls: "2", expired_minutes_min: 2, expired_minutes_median: 5, expired_minutes_max: 8 }] })
      .mockResolvedValueOnce({ rows: [{ challenge_sent: true }] });
    const print = vi.fn();
    await printResearchLogs({ query }, "living_evidence", errorLogReaderWindow(stamps, false), print);
    expect(query.mock.calls[0]?.[0]).toContain("GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12");
    expect(JSON.parse(print.mock.calls[0]![0])).toMatchObject({
      counts: [{ route: "/mcp", app: "chatgpt", reason: "expired", calls: "2",
        expired_minutes_min: 2, expired_minutes_median: 5, expired_minutes_max: 8 }],
      entries: [{ challenge_sent: true }],
    });
  });

  it("prints the omission and excludes the mixed legacy fragment for a cut YouTube call", async () => {
    const planted = "invented-utterance-of-the-lilac-orchard";
    const payload = '{"arguments":{"query":"What about the orchard?"},"result":{"text":"' + planted + FULL_CALL_LOG_TRUNCATED;
    const query = vi.fn().mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [
      { tool: "search_youtube", payload, id: "1", cursor_time: stamps[0], utc_day: stamps[0]!.slice(0, 10) },
    ] }).mockResolvedValueOnce({ rows: [] });
    const print = vi.fn();
    await printResearchLogs({ query }, "living_evidence", errorLogReaderWindow(["full", "a".repeat(64), ...stamps], true), print);
    const output = print.mock.calls[0]![0];
    expect(output).toContain("What YouTube returned for this step is not kept.");
    expect(output).not.toContain(planted);
  });

  it("renders the omitted result for the person reading the full call log", async () => {
    const entry = { tool: "search_youtube_comments", error_code: "invented_refusal",
      payload: JSON.stringify({ arguments: { query: "Invented orchard" }, result: { omitted: "youtube_result" } }) };
    const query = vi.fn().mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [
      { ...entry, id: "1", cursor_time: stamps[0], utc_day: stamps[0]!.slice(0, 10) },
    ] }).mockResolvedValueOnce({ rows: [] });
    const print = vi.fn();
    await printResearchLogs({ query }, "living_evidence", errorLogReaderWindow(["full", "a".repeat(64), ...stamps], true), print);
    const printed = JSON.parse(print.mock.calls[0]![0]);
    expect(printed.error_code).toBe("invented_refusal");
    expect(JSON.parse(printed.payload)).toEqual({ arguments: { query: "Invented orchard" },
      result: "What YouTube returned for this step is not kept." });
  });

  it("scopes full output to one account and requires a terminal", async () => {
    const ref = "f123e456d789";
    const key = ref.padEnd(64, "a");
    expect(() => errorLogReaderWindow(["full", ref, ...stamps], false)).toThrow("interactive terminal");
    const cappedDay = "2026-12-05";
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ account_key: key }] })
      .mockResolvedValueOnce({ rows: [{ day: cappedDay }] }).mockResolvedValueOnce({
        rows: [{ id: "12", cursor_time: stamps[0], utc_day: cappedDay, payload: "synthetic row" }],
      }).mockResolvedValueOnce({
        rows: [{ id: "13", cursor_time: stamps[0], utc_day: cappedDay, payload: "synthetic row 2" }],
      }).mockResolvedValueOnce({ rows: [] });
    const print = vi.fn();
    await printResearchLogs({ query }, "living_evidence", errorLogReaderWindow(["full", ref, ...stamps], true), print);
    expect(query.mock.calls[1]?.[1][2]).toBe(key);
    expect(query.mock.calls[3]?.[1].slice(3)).toEqual([stamps[0], "12"]);
    expect(print.mock.calls.map(([line]) => line)).toEqual([
      "This day reached the daily cap; later calls were not kept.",
      '{"payload":"synthetic row"}',
      '{"payload":"synthetic row 2"}',
    ]);
  });
});

it("also omits a raw classified reply passed directly to the PostgreSQL full-log adapter", async () => {
  const query = vi.fn().mockResolvedValue({ rows: [{ saved: true }] });
  const store = new PostgresResearchFullCallLogStore({ query } as unknown as Pool);
  const payload = JSON.stringify({ arguments: { query: "synthetic iris" }, result: { text: "synthetic-iris-private" } });
  await store.record({ account_key: "a".repeat(64), received_at: "2026-12-08T00:00:00Z", duration_ms: 0,
    route: "/mcp", app: "chatgpt", tool: "search_youtube", outcome: "answered", payload }, false);
  expect(JSON.stringify(query.mock.calls)).not.toContain("synthetic-iris-private");
  expect(JSON.parse(query.mock.calls[0]![1][10])).toMatchObject({ result: { omitted: "youtube_result" },
    arguments: { query: "synthetic iris" } });
});

it("keeps the whole diagnostic budget for a new projected ordinary call and for an old safe fragment", async () => {
  const result = { content: [{ type: "text", text: "synthetic ordinary result ".repeat(30_000) }] };
  const payload = fullCallLogPayload({ query: "invented search" }, result, [], { tool: "search_pubmed" });
  expect(Buffer.byteLength(payload)).toBe(FULL_CALL_LOG_PAYLOAD_BYTES);
  expect(payload.endsWith(PROJECTED_FULL_CALL_LOG_TRUNCATED)).toBe(true);
  expect(storedFullCallPayload("search_pubmed", payload)).toBe(payload);
  const query = vi.fn().mockResolvedValue({ rows: [{ saved: true }] });
  const store = new PostgresResearchFullCallLogStore({ query } as unknown as Pool);
  await store.record({ account_key: "a".repeat(64), received_at: "2026-12-08T00:00:00Z", duration_ms: 0,
    route: "/mcp", app: "chatgpt", tool: "search_pubmed", outcome: "answered", payload }, false);
  expect(query.mock.calls[0]![1][10]).toBe(payload);
  const whole = JSON.stringify({ arguments: { query: "invented search" }, result });
  const old = whole.slice(0, FULL_CALL_LOG_PAYLOAD_BYTES - FULL_CALL_LOG_TRUNCATED.length) + FULL_CALL_LOG_TRUNCATED;
  expect(Buffer.byteLength(old)).toBe(FULL_CALL_LOG_PAYLOAD_BYTES);
  expect(storedFullCallPayload("search_pubmed", old)).toBe(old);
  for (const tail of ['"video_id":"half', '"receipts":["rr1~finalization~half', '"url":"https://youtube.com/half']) {
    const unsafe = '{"arguments":{"query":"invented search"},"result":{' + tail + FULL_CALL_LOG_TRUNCATED;
    expect(safeOrdinaryFullCallFragment("search_pubmed", unsafe)).toBe(false);
    const clean = storedFullCallPayload("search_pubmed", unsafe);
    expect(clean).not.toContain("half");
    expect(clean).toContain("invented search");
    expect(clean).toContain("incomplete_full_call_payload");
  }
});

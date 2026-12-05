import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import {
  FULL_CALL_LOG_PAYLOAD_BYTES, FULL_CALL_LOG_TRUNCATED, InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService, SIGN_IN_REFUSALS,
  type ResearchErrorLogEntry, type ResearchFullCallLogEntry,
} from "@askrigor/evidence-repository";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createJwtOAuthResourceServer } from "../apps/research-mcp/src/oauth-resource-server.js";
import { fullCallLogPayload, fullCallLogPreference } from "../apps/research-mcp/src/research-full-call-log.js";
import { createAskRigorHttpServer, createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { errorLogReaderWindow, printResearchLogs } from "../scripts/read-research-error-log.mts";

const resource = new URL("https://mcp.synthetic.invalid/mcp");
const issuer = new URL("https://identity.synthetic.invalid/");
const subject = "auth0|synthetic-full-log-user";
const clientId = "synthetic-log-client";
const servers: Server[] = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
});

async function setup(toolChallenge = true) {
  const signing = await generateKeyPair("RS256");
  const other = await generateKeyPair("RS256");
  const jwk = { ...await exportJWK(signing.publicKey), kid: "log-fixture" };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const signedIn = createJwtOAuthResourceServer({
    resourceUrl: resource, issuerUrl: issuer, allowedClientIds: [clientId], allowedSubjects: [subject],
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
  const errorRows: ResearchErrorLogEntry[] = [];
  const fullRows: ResearchFullCallLogEntry[] = [];
  const fullWrites = vi.fn(async (entry: ResearchFullCallLogEntry) => { fullRows.push(structuredClone(entry)); return true; });
  const http = createAskRigorHttpServer({
    publicServerEnabled: true, researchContributorAccessService: service, oauthResourceServer: signedIn,
    ...(toolChallenge ? {} : { createMcpServer: (_profile, signIn) => createAskRigorServer("standard", {
      researchContributorAccessService: service, signIn, researchAccessRequired: true,
    }) }),
    researchErrorLog: { async record(entry) { errorRows.push(structuredClone(entry)); }, async sweep() { return 0; } },
    researchFullCallLog: { record: fullWrites, async sweep() { return 0; } },
  });
  servers.push(http);
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  const endpoint = "http://127.0.0.1:" + (http.address() as AddressInfo).port + "/mcp";
  const tokenFor = async (reason?: typeof SIGN_IN_REFUSALS[number] | "insufficient_scope") => {
    if (reason === "not_a_signed_token") return "synthetic-opaque-access-token";
    const now = Math.floor(Date.now() / 1000);
    const token = new SignJWT({
      iss: reason === "wrong_issuer" ? "https://other.synthetic.invalid/" : issuer.href,
      aud: reason === "wrong_audience" ? "https://wrong.synthetic.invalid/mcp" : resource.href,
      sub: reason === "subject_not_allowed" ? "auth0|synthetic-refused-account" : subject,
      client_id: reason === "client_not_allowed" ? "synthetic-wrong-client" : clientId,
      scope: reason === "insufficient_scope" ? "offline_access" : "research:use offline_access",
      ...(reason === "invalid_claims" ? {} : { exp: reason === "expired" ? now - 135 : now + 300 }),
    }).setProtectedHeader({ alg: "RS256", kid: reason === "unverifiable" ? "unreachable" : "log-fixture" });
    return token.sign(reason === "bad_signature" ? other.privateKey : signing.privateKey);
  };
  const call = async (bearer?: string, name = "manage_research_access", args: object = { action: "inspect" }) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json", accept: "application/json, text/event-stream",
        "user-agent": "openai-mcp/synthetic-private-agent",
        ...(bearer === undefined ? {} : { authorization: "Bearer " + bearer }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    });
    return await response.text();
  };
  return { service, key, call, tokenFor, errorRows, fullRows, fullWrites };
}

describe("sign-in facts", () => {
  it("keeps every reason in the stored anonymous row and distinguishes signature verification", async () => {
    const fixture = await setup();
    for (const [index, reason] of [...SIGN_IN_REFUSALS, "absent", "insufficient_scope"].entries()) {
      const token = reason === "absent" ? undefined : await fixture.tokenFor(
        reason as typeof SIGN_IN_REFUSALS[number] | "insufficient_scope");
      await fixture.call(token);
      await vi.waitFor(() => expect(fixture.errorRows).toHaveLength(index + 1));
      const stored = fixture.errorRows[index]!;
      expect(stored).toMatchObject({ route: "/mcp", app: "chatgpt", kind: "auth_refused", sign_in: {
        reason: reason === "insufficient_scope" ? "invalid_claims" : reason,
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
  expect(fullCallLogPayload({ input: secret }, { content: ["plain"] }, [secret])).toBe(
    JSON.stringify({ arguments: { input: "[auth omitted]" }, result: { content: ["plain"] } }));
  const clipped = fullCallLogPayload({ input: "📖".repeat(FULL_CALL_LOG_PAYLOAD_BYTES) }, null, []);
  expect(Buffer.byteLength(clipped)).toBeLessThanOrEqual(FULL_CALL_LOG_PAYLOAD_BYTES);
  expect(clipped).toContain(FULL_CALL_LOG_TRUNCATED);
  expect(clipped).not.toContain("\uFFFD");
});

describe("operator reader", () => {
  const stamps = ["2026-12-05T00:00:00Z", "2026-12-06T00:00:00Z"];
  it("counts anonymous facts by UTC day, route and app", async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ day: "2026-12-05", route: "/mcp", app: "chatgpt",
      sign_in: { reason: "absent" }, calls: "1" }] }).mockResolvedValueOnce({ rows: [{ challenge_sent: false }] });
    const print = vi.fn();
    await printResearchLogs({ query }, "living_evidence", errorLogReaderWindow(stamps, false), print);
    expect(query.mock.calls[0]?.[0]).toMatch(/GROUP BY 1, route, tool, kind, source, app, outcome, sign_in/u);
    expect(JSON.parse(print.mock.calls[0]![0])).toMatchObject({
      counts: [{ route: "/mcp", app: "chatgpt", sign_in: { reason: "absent" } }],
      entries: [{ challenge_sent: false }],
    });
  });

  it("scopes full output to one account and requires a terminal", async () => {
    const ref = "f123e456d789";
    const key = ref.padEnd(64, "a");
    expect(() => errorLogReaderWindow(["full", ref, ...stamps], false)).toThrow("interactive terminal");
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ account_key: key }] }).mockResolvedValueOnce({
      rows: [{ id: "12", cursor_time: stamps[0], payload: "synthetic row" }],
    }).mockResolvedValueOnce({ rows: [] });
    const print = vi.fn();
    await printResearchLogs({ query }, "living_evidence", errorLogReaderWindow(["full", ref, ...stamps], true), print);
    expect(query.mock.calls[1]?.[1][2]).toBe(key);
    expect(query.mock.calls[2]?.[1].slice(3)).toEqual([stamps[0], "12"]);
    expect(print).toHaveBeenCalledExactlyOnceWith('{"payload":"synthetic row"}');
  });
});

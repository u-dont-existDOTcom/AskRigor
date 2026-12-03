import type { Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from
  "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  SignJWT,
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWK,
} from "jose";
import {
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CASE_REVIEW_SCOPE,
  RESEARCH_USE_SCOPE,
  claudeOAuthResourceServerFromEnv,
  createJwtOAuthResourceServer,
} from "../apps/research-mcp/src/oauth-resource-server.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { FINAL_CHECK_PANEL_URI } from "../apps/research-mcp/src/final-check-panel.js";

// The Claude custom connector gets its own resource (/mcp/claude): its own audience and
// OAuth client, the same functionality as /mcp (research, plus case review for the single
// owner subject), and a transport-level 401 so Claude starts OAuth. /mcp must be unchanged.
const primaryResource = new URL("https://mcp.askrigor.example/mcp");
const claudeResource = new URL("https://mcp.askrigor.example/mcp/claude");
const issuerUrl = new URL("https://identity.askrigor.example/");
const clients: Client[] = [];
const servers: HttpServer[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close().catch(() => undefined)));
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  vi.unstubAllEnvs();
});

async function keys() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk: JWK = await exportJWK(publicKey);
  jwk.kid = "claude-connector-test-key";
  const sign = (claims: Record<string, unknown>) => new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
    .sign(privateKey);
  return { jwks: createLocalJWKSet({ keys: [jwk] }), sign };
}

function token(sign: (claims: Record<string, unknown>) => Promise<string>, overrides: Record<string, unknown> = {}) {
  return sign({
    iss: issuerUrl.href,
    aud: claudeResource.href,
    exp: Math.floor(Date.now() / 1_000) + 300,
    client_id: "claude-client",
    scope: RESEARCH_USE_SCOPE,
    sub: "owner",
    ...overrides,
  });
}

async function start(options: { claude: boolean }) {
  const { jwks, sign } = await keys();
  const access = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(),
    identitySecret: Buffer.alloc(32, 7),
  });
  const server = createAskRigorHttpServer({
    publicServerEnabled: true,
    oauthResourceServer: createJwtOAuthResourceServer({
      resourceUrl: primaryResource, issuerUrl, jwks,
      allowedClientIds: ["chatgpt-client"], reviewerSubjects: ["owner"],
    }),
    claudeOAuthResourceServer: options.claude
      ? createJwtOAuthResourceServer({
        resourceUrl: claudeResource, issuerUrl, jwks,
        allowedClientIds: ["claude-client"], reviewerSubjects: ["owner"],
        scopesSupported: [RESEARCH_USE_SCOPE, CASE_REVIEW_SCOPE],
      })
      : null,
    researchContributorAccessService: access,
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  return { access, base, sign };
}

const initialize = {
  jsonrpc: "2.0", id: 1, method: "initialize",
  params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } },
};

function post(base: URL, path: string, bearer?: string) {
  return fetch(new URL(path, base), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(bearer === undefined ? {} : { authorization: `Bearer ${bearer}` }),
    },
    body: JSON.stringify(initialize),
  });
}

async function connect(base: URL, path: string, bearer?: string) {
  const client = new Client({ name: "claude-connector-test", version: "1.0.0" });
  clients.push(client);
  await client.connect(new StreamableHTTPClientTransport(
    new URL(path, base),
    bearer === undefined ? undefined : { requestInit: { headers: { authorization: `Bearer ${bearer}` } } },
  ));
  return client;
}

describe("Claude custom-connector surface", () => {
  it("does not exist unless configured", async () => {
    const { base } = await start({ claude: false });
    expect((await post(base, "/mcp/claude")).status).toBe(404);
    expect((await fetch(new URL("/.well-known/oauth-protected-resource/mcp/claude", base))).status).toBe(404);
  });

  it("publishes its own metadata: exact resource, both scopes", async () => {
    const { base } = await start({ claude: true });
    const response = await fetch(new URL("/.well-known/oauth-protected-resource/mcp/claude", base));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      resource: claudeResource.href,
      authorization_servers: [issuerUrl.href],
      scopes_supported: [RESEARCH_USE_SCOPE, CASE_REVIEW_SCOPE],
    });
  });

  it("challenges with HTTP 401 and a resource_metadata pointer when the bearer is missing or wrong", async () => {
    const { base, sign } = await start({ claude: true });
    const bad = [
      undefined,
      "not-a-jwt",
      await token(sign, { client_id: "chatgpt-client" }),
      await token(sign, { aud: primaryResource.href }),
      await token(sign, { exp: Math.floor(Date.now() / 1_000) - 30 }),
      await token(sign, { iss: "https://other-issuer.example/" }),
    ];
    for (const bearer of bad) {
      const response = await post(base, "/mcp/claude", bearer);
      expect(response.status, String(bearer)).toBe(401);
      const challenge = response.headers.get("www-authenticate") ?? "";
      expect(challenge).toContain('Bearer error="invalid_token"');
      expect(challenge).toContain('resource_metadata="https://mcp.askrigor.example/.well-known/oauth-protected-resource/mcp/claude"');
      expect(challenge).toContain(`scope="${RESEARCH_USE_SCOPE} ${CASE_REVIEW_SCOPE}"`);
    }
  });

  it("serves the standard catalog to a valid Claude token", async () => {
    const { base, sign } = await start({ claude: true });
    const client = await connect(base, "/mcp/claude", await token(sign));
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toContain("manage_research_access");
  });

  it("serves the same final-check explorer panel resource to ChatGPT and Claude", async () => {
    const { base, sign } = await start({ claude: true });
    const [chatgpt, claude] = await Promise.all([
      connect(base, "/mcp", await token(sign, { aud: primaryResource.href, client_id: "chatgpt-client" })),
      connect(base, "/mcp/claude", await token(sign)),
    ]);
    const [primary, other] = await Promise.all([chatgpt, claude].map(async (client) => {
      const { tools } = await client.listTools();
      expect(tools.find(({ name }) => name === "finalize_research")?._meta?.ui).toMatchObject({ resourceUri: FINAL_CHECK_PANEL_URI });
      return client.readResource({ uri: FINAL_CHECK_PANEL_URI });
    }));
    expect(other.contents).toEqual(primary.contents);
    expect(other.contents[0]?.text).toContain("What did AskRigor read?");
  });

  it("keeps the original round-token instruction after a failed check on /mcp/claude", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-claude-final-check-secret");
    const { access, base, sign } = await start({ claude: true });
    const subject = "auth0|claude-check-fixture";
    await access.acceptFreeContributor(subject, {
      noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true,
      paidPrivateAlternativeAcknowledged: true,
    });
    const client = await connect(base, "/mcp/claude", await token(sign, { sub: subject }));
    const doi = "10.1000/claude-check-fixture";
    const result = await client.callTool({ name: "finalize_research", arguments: {
      research_target: "Synthetic Claude check fixture", answer_draft: `[Study](https://doi.org/${doi}) reported a change.`,
      research_depth: "deep", receipts: [],
      key_sources: [{ id: doi, status: "validated", read_depth: "full_text_audited", answer_marker: "Study" }],
    } });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({
      status: "not_ready", round_token: expect.stringMatching(/^cr2~/u),
      next_steps: expect.arrayContaining([expect.stringContaining(`Key source ${doi} has no receipt`)]),
    });
    const text = (result.content as Array<{ text?: string }>).map(({ text }) => text ?? "").join("\n");
    expect(text).toContain("This was round 1 of 10 in this turn. Pass this as round_token in this turn's next " +
      `finalize_research call: ${result.structuredContent?.round_token}`);
    expect(text).not.toContain("Do your best to fix each listed problem");
    expect(text).not.toContain("Recheck after a correction or new evidence");
    expect(text).not.toContain("give the best supported partial answer now");
    expect(text).not.toContain("If a correction or new evidence warrants another check");
  });

  it("allows owner case review for the owner subject only", async () => {
    const { base, sign } = await start({ claude: true });
    const review = { name: "review_evidence_gap_submissions", arguments: { gap_slug: "prolactinoma-spontaneous-remission" } };
    const both = `${RESEARCH_USE_SCOPE} ${CASE_REVIEW_SCOPE}`;
    const owner = await connect(base, "/mcp/claude", await token(sign, { scope: both }));
    const ownerResult = JSON.stringify((await owner.callTool(review)).content);
    expect(ownerResult).not.toContain("not an allowed AskRigor case reviewer");
    expect(ownerResult).not.toContain("lacks the cases:review permission");
    expect(ownerResult).not.toContain("Connect the reviewer account");
    const other = await connect(base, "/mcp/claude", await token(sign, { scope: both, sub: "someone-else" }));
    expect(JSON.stringify((await other.callTool(review)).content)).toContain("not an allowed AskRigor case reviewer");
  });

  it("reports the research mode in the manifest, since /mcp/claude admits only a valid sign-in", async () => {
    const { base, sign } = await start({ claude: true });
    const client = await connect(base, "/mcp/claude", await token(sign));
    const result = await client.callTool({ name: "get_protocol_manifest", arguments: { protocol: "hrp" } });
    expect(result.structuredContent).toMatchObject({
      connection: { sign_in: "accepted", research_access: "mode_not_chosen" },
    });
  });

  it("leaves /mcp unchanged: anonymous initialize still works and a Claude token is not accepted there", async () => {
    const { base, sign } = await start({ claude: true });
    expect((await post(base, "/mcp")).status).toBe(200);
    const client = await connect(base, "/mcp", await token(sign, { aud: primaryResource.href }));
    const result = await client.callTool({ name: "manage_research_access", arguments: { action: "inspect" } });
    expect(result.isError).toBe(true);
    // The refusal names why: the token belongs to the Claude client, which /mcp does not accept.
    expect(JSON.stringify(result.content)).toContain("AskRigor refused this call's sign-in (client_not_allowed)");
  });
});

describe("primary /mcp surface with the Claude surface enabled", () => {
  it("still authenticates the primary client exactly as before", async () => {
    const { base, sign } = await start({ claude: true });
    const client = await connect(base, "/mcp", await token(sign, { aud: primaryResource.href, client_id: "chatgpt-client" }));
    const result = await client.callTool({ name: "manage_research_access", arguments: { action: "inspect" } });
    expect(result.isError).not.toBe(true);
    expect(JSON.stringify(result.content)).not.toContain("sign-in");
  });
});

describe("claudeOAuthResourceServerFromEnv", () => {
  const base = {
    ASKRIGOR_OAUTH_ENABLED: "true",
    ASKRIGOR_OAUTH_ISSUER_URL: issuerUrl.href,
    ASKRIGOR_OAUTH_JWKS_URL: "https://identity.askrigor.example/.well-known/jwks.json",
    ASKRIGOR_OAUTH_ALLOWED_SUBJECT: "owner",
  };

  it("is off unless the Claude client is configured", () => {
    expect(claudeOAuthResourceServerFromEnv(base)).toBeUndefined();
    expect(claudeOAuthResourceServerFromEnv({ ...base, ASKRIGOR_OAUTH_ENABLED: "false", ASKRIGOR_OAUTH_CLAUDE_CLIENT_ID: "c" })).toBeUndefined();
  });

  it("requires an https /mcp/claude resource and a well-formed client id", () => {
    const ok = claudeOAuthResourceServerFromEnv({
      ...base, ASKRIGOR_OAUTH_CLAUDE_CLIENT_ID: "claude-client", ASKRIGOR_OAUTH_CLAUDE_RESOURCE_URL: claudeResource.href,
    });
    expect(ok?.resourceUrl.href).toBe(claudeResource.href);
    expect(ok?.scopesSupported).toEqual([RESEARCH_USE_SCOPE, CASE_REVIEW_SCOPE]);
    expect([...(ok?.reviewerSubjects ?? [])]).toEqual(["owner"]);
    for (const resource of [primaryResource.href, "http://mcp.askrigor.example/mcp/claude", undefined]) {
      expect(() => claudeOAuthResourceServerFromEnv({
        ...base, ASKRIGOR_OAUTH_CLAUDE_CLIENT_ID: "claude-client", ASKRIGOR_OAUTH_CLAUDE_RESOURCE_URL: resource,
      })).toThrow(/ASKRIGOR_OAUTH_CLAUDE_RESOURCE_URL_INVALID/);
    }
    expect(() => claudeOAuthResourceServerFromEnv({
      ...base, ASKRIGOR_OAUTH_CLAUDE_CLIENT_ID: " bad", ASKRIGOR_OAUTH_CLAUDE_RESOURCE_URL: claudeResource.href,
    })).toThrow(/ASKRIGOR_OAUTH_CLAUDE_CLIENT_ID_INVALID/);
  });
});

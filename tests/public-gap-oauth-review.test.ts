import type { Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from
  "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { AuthInfo } from
  "@modelcontextprotocol/sdk/server/auth/types.js";
import {
  SignJWT,
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
} from "jose";
import {
  InMemoryResearchContributorAccessStore,
  InMemoryPublicGapIntakeStore,
  PUBLIC_PROLACTINOMA_GAP_SLUG,
  PublicEvidenceGapIntakeService,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it } from "vitest";

import {
  CASE_REVIEW_SCOPE,
  RESEARCH_USE_SCOPE,
  createJwtOAuthResourceServer,
  oauthResourceServerFromEnv,
  allowedChatGptClientIds,
  type AskRigorOAuthResourceServer,
} from "../apps/research-mcp/src/oauth-resource-server.js";
import { FINAL_CHECK_PANEL_URI } from "../apps/research-mcp/src/final-check-panel.js";
import { createAskRigorHttpServer } from
  "../apps/research-mcp/src/server.js";

const resourceUrl = new URL("https://mcp.askrigor.example/mcp");
const issuerUrl = new URL("https://identity.askrigor.example/");
const clients: Client[] = [];
const servers: HttpServer[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await Promise.all(servers.splice(0).map((server) => closeServer(server)));
});

describe("public plugin with OAuth-scoped evidence-gap review", () => {
  it("cryptographically enforces JWT issuer, audience, expiry, client, and scopes", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const publicJwk = await exportJWK(publicKey);
    publicJwk.kid = "askrigor-test-key";
    const config = createJwtOAuthResourceServer({
      resourceUrl,
      issuerUrl,
      jwks: createLocalJWKSet({ keys: [publicJwk] }),
      allowedClientIds: ["chatgpt-client"],
      allowedSubjects: ["owner"],
    });
    const sign = (claims: Record<string, unknown>) => new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: publicJwk.kid })
      .sign(privateKey);
    const valid = await sign({
      iss: issuerUrl.href,
      aud: resourceUrl.href,
      exp: Math.floor(Date.now() / 1_000) + 300,
      client_id: "chatgpt-client",
      scope: `${CASE_REVIEW_SCOPE} openid`,
      sub: "owner",
    });

    await expect(config.verifier.verifyAccessToken(valid)).resolves.toMatchObject({
      clientId: "chatgpt-client",
      scopes: [CASE_REVIEW_SCOPE, "openid"],
      resource: resourceUrl,
      extra: { subject: "owner" },
    });
    for (const claims of [
      {
        iss: "https://wrong-issuer.example/",
        aud: resourceUrl.href,
        exp: Math.floor(Date.now() / 1_000) + 300,
        client_id: "chatgpt-client",
      },
      {
        iss: issuerUrl.href,
        aud: "https://wrong-resource.example/mcp",
        exp: Math.floor(Date.now() / 1_000) + 300,
        client_id: "chatgpt-client",
      },
      {
        iss: issuerUrl.href,
        aud: resourceUrl.href,
        exp: Math.floor(Date.now() / 1_000) - 30,
        client_id: "chatgpt-client",
      },
      {
        iss: issuerUrl.href,
        aud: resourceUrl.href,
        client_id: "chatgpt-client",
      },
      {
        iss: issuerUrl.href,
        aud: resourceUrl.href,
        exp: Math.floor(Date.now() / 1_000) + 300,
      },
      {
        iss: issuerUrl.href,
        aud: resourceUrl.href,
        exp: Math.floor(Date.now() / 1_000) + 300,
        client_id: "other-client",
        sub: "owner",
      },
      {
        iss: issuerUrl.href,
        aud: resourceUrl.href,
        exp: Math.floor(Date.now() / 1_000) + 300,
        client_id: "chatgpt-client",
        sub: "other-user",
      },
      {
        iss: issuerUrl.href,
        aud: resourceUrl.href,
        exp: Math.floor(Date.now() / 1_000) + 300,
        client_id: "chatgpt-client",
      },
    ]) {
      await expect(config.verifier.verifyAccessToken(await sign(claims)))
        .rejects.toThrow();
    }
  });

  it("requires the exact client binding and keeps the configured owner subject only as reviewer authority", () => {
    const baseEnv = {
      ASKRIGOR_OAUTH_ENABLED: "true",
      ASKRIGOR_OAUTH_RESOURCE_URL: resourceUrl.href,
      ASKRIGOR_OAUTH_ISSUER_URL: issuerUrl.href,
      ASKRIGOR_OAUTH_JWKS_URL: "https://identity.askrigor.example/jwks.json",
      ASKRIGOR_OAUTH_ALLOWED_CLIENT_ID: "chatgpt-client",
      ASKRIGOR_OAUTH_ALLOWED_SUBJECT: "owner",
    } satisfies NodeJS.ProcessEnv;

    const configured = oauthResourceServerFromEnv(baseEnv);
    expect(configured).toBeDefined();
    expect(configured!.reviewerSubjects).toEqual(new Set(["owner"]));
    expect(configured!.additionalFindingsReviewerSubjects).toBeUndefined();
    const additional = oauthResourceServerFromEnv({
      ...baseEnv, ASKRIGOR_OAUTH_ADDITIONAL_FINDINGS_REVIEWER_SUBJECT: "synthetic-second-reviewer",
    });
    expect(additional!.reviewerSubjects).toEqual(new Set(["owner"]));
    expect(additional!.additionalFindingsReviewerSubjects).toEqual(new Set(["synthetic-second-reviewer"]));
    expect(() => oauthResourceServerFromEnv({
      ...baseEnv, ASKRIGOR_OAUTH_ADDITIONAL_FINDINGS_REVIEWER_SUBJECT: " ",
    })).toThrow("ASKRIGOR_OAUTH_ADDITIONAL_FINDINGS_REVIEWER_SUBJECT_INVALID");
    for (const missing of [
      "ASKRIGOR_OAUTH_ALLOWED_CLIENT_ID",
      "ASKRIGOR_OAUTH_ALLOWED_SUBJECT",
    ] as const) {
      const invalid = { ...baseEnv };
      delete invalid[missing];
      expect(() => oauthResourceServerFromEnv(invalid)).toThrow(
        `${missing}_INVALID`,
      );
    }
  });

  it("accepts ChatGPT's metadata-document client beside the static one, and only an exact https URL", async () => {
    // ChatGPT plugins created from October 2026 sign in with client_id
    // https://chatgpt.com/oauth/client.json, which Auth0 called an "Unknown
    // client" until the tenant imported it (owner report, 2026-10-04).
    const baseEnv = {
      ASKRIGOR_OAUTH_ALLOWED_CLIENT_ID: "chatgpt-client",
    } satisfies NodeJS.ProcessEnv;
    const metadataClientId = "https://chatgpt.com/oauth/client.json";
    expect(allowedChatGptClientIds(baseEnv)).toEqual(["chatgpt-client"]);
    expect(allowedChatGptClientIds({
      ...baseEnv,
      ASKRIGOR_OAUTH_CHATGPT_METADATA_CLIENT_ID: metadataClientId,
    })).toEqual(["chatgpt-client", metadataClientId]);
    for (const invalid of [
      "http://chatgpt.com/oauth/client.json",
      "https://chatgpt.com/",
      "https://chatgpt.com/oauth/client.json#x",
      "https://user@chatgpt.com/oauth/client.json",
      "HTTPS://CHATGPT.COM/oauth/client.json",
      "chatgpt-client-2",
      " https://chatgpt.com/oauth/client.json",
    ]) {
      expect(() => allowedChatGptClientIds({
        ...baseEnv,
        ASKRIGOR_OAUTH_CHATGPT_METADATA_CLIENT_ID: invalid,
      }), invalid).toThrow("ASKRIGOR_OAUTH_CHATGPT_METADATA_CLIENT_ID_INVALID");
    }

    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const publicJwk = await exportJWK(publicKey);
    publicJwk.kid = "askrigor-test-key";
    const config = createJwtOAuthResourceServer({
      resourceUrl,
      issuerUrl,
      jwks: createLocalJWKSet({ keys: [publicJwk] }),
      allowedClientIds: allowedChatGptClientIds({
        ...baseEnv,
        ASKRIGOR_OAUTH_CHATGPT_METADATA_CLIENT_ID: metadataClientId,
      }),
    });
    const token = (clientId: string) => new SignJWT({
      iss: issuerUrl.href,
      aud: resourceUrl.href,
      exp: Math.floor(Date.now() / 1_000) + 300,
      azp: clientId,
      scope: RESEARCH_USE_SCOPE,
      sub: "auth0|researcher",
    }).setProtectedHeader({ alg: "RS256", kid: publicJwk.kid }).sign(privateKey);
    for (const clientId of ["chatgpt-client", metadataClientId]) {
      await expect(config.verifier.verifyAccessToken(await token(clientId)), clientId)
        .resolves.toMatchObject({ clientId, scopes: [RESEARCH_USE_SCOPE] });
    }
    await expect(config.verifier.verifyAccessToken(await token("https://other.example/oauth/client.json")))
      .rejects.toThrow("OAUTH_ACCESS_TOKEN_CLIENT_NOT_ALLOWED");
  });

  it("requires research OAuth for ordinary tools and keeps case review separately scoped", async () => {
    const { baseUrl } = await startServer(await seededService());
    const client = await connectClient(baseUrl);

    const { tools } = await client.listTools();
    const ordinary = await client.callTool({
      name: "load_protocol",
      arguments: { protocol: "hrp" },
    });
    // The manifest is public protocol identity, as GET /version gives it, so
    // asking which version is loaded needs no sign-in or research mode.
    const manifest = await client.callTool({
      name: "get_protocol_manifest",
      arguments: { protocol: "hrp" },
    });
    const review = tools.find(({ name }) =>
      name === "review_evidence_gap_submissions"
    );
    const contributionReview = tools.find(({ name }) =>
      name === "review_research_contribution"
    );

    expect(ordinary.isError).toBe(true);
    expect(manifest.isError).not.toBe(true);
    expect(manifest.structuredContent).toMatchObject({ ok: true, protocol: "hrp" });
    // No sign-in needed, but a signed-in client sends its token so the manifest can report research access.
    expect(tools.find(({ name }) => name === "get_protocol_manifest")?._meta).toEqual({
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: [RESEARCH_USE_SCOPE] }],
    });
    expect(tools).toHaveLength(35);
    expect(review?._meta).toEqual({
      securitySchemes: [{ type: "oauth2", scopes: [CASE_REVIEW_SCOPE] }],
    });
    expect(contributionReview?._meta).toEqual({
      securitySchemes: [{ type: "oauth2", scopes: [CASE_REVIEW_SCOPE] }],
    });
    for (const { name, _meta } of tools.filter(({ name }) =>
      ![
        "review_evidence_gap_submissions",
        "review_research_contribution",
        "get_protocol_manifest", "search_research_frontiers",
      ].includes(name)
    )) {
      expect(_meta, name).toEqual({
        securitySchemes: [{ type: "oauth2", scopes: [RESEARCH_USE_SCOPE] }],
        // The final check alone declares its panel (owner question 100).
        ...(name === "finalize_research" ? {
          ui: { resourceUri: FINAL_CHECK_PANEL_URI },
          "ui/resourceUri": FINAL_CHECK_PANEL_URI,
          "openai/outputTemplate": FINAL_CHECK_PANEL_URI,
        } : {}),
      });
    }
  });

  it("publishes resource metadata and emits the tool-level linking challenge", async () => {
    const { baseUrl } = await startServer(await seededService());
    const metadata = await fetch(
      new URL("/.well-known/oauth-protected-resource/mcp", baseUrl),
    );
    const client = await connectClient(baseUrl);
    const result = await client.callTool({
      name: "review_evidence_gap_submissions",
      arguments: { gap_slug: PUBLIC_PROLACTINOMA_GAP_SLUG },
    });

    expect(metadata.status).toBe(200);
    expect(await metadata.json()).toEqual({
      resource: resourceUrl.href,
      authorization_servers: [issuerUrl.href],
      scopes_supported: [RESEARCH_USE_SCOPE, CASE_REVIEW_SCOPE],
    });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toEqual({
      ok: false,
      error: {
        code: "authorization_required",
        message: "Connect the reviewer account to inspect private evidence-gap submissions.",
      },
    });
    expect(result._meta?.["mcp/www_authenticate"]).toEqual([
      expect.stringContaining(
        'resource_metadata="https://mcp.askrigor.example/.well-known/oauth-protected-resource/mcp"',
      ),
    ]);
  });

  it("rejects stale, wrong-resource, and insufficient-scope tokens for both research and review", async () => {
    for (const token of ["expired", "wrong-resource", "unscoped", "invalid"]) {
      const { baseUrl } = await startServer(await seededService());
      const client = await connectClient(baseUrl, token);
      const research = await client.callTool({
        name: "load_protocol",
        arguments: { protocol: "universal", section: "index" },
      });
      const review = await client.callTool({
        name: "review_evidence_gap_submissions",
        arguments: { gap_slug: PUBLIC_PROLACTINOMA_GAP_SLUG },
      });

      expect(research.isError, token).toBe(true);
      expect(review.isError, token).toBe(true);
      expect(review.structuredContent, token).toMatchObject({
        ok: false,
        error: {
          code: token === "unscoped"
            ? "insufficient_scope"
            : "authorization_required",
        },
      });
    }
  });

  // Owner report (2026-10-03): a chat holding AskRigor's tools from before the
  // notice changed could send only the earlier version, which the server
  // refuses, so the user could not accept at all. The schema now takes any
  // well-formed version; the server still accepts only the current one and
  // names it.
  it("refuses an earlier notice version by naming the current one, so a stale tool copy cannot block consent", async () => {
    const { baseUrl } = await startServer(await seededService());
    const client = await connectClient(baseUrl, "researcher");
    const { tools } = await client.listTools();
    const access = tools.find(({ name }) => name === "manage_research_access")!;
    const noticeVersion = (access.inputSchema as {
      properties: { agreement: { properties: { noticeVersion: Record<string, unknown> } } };
    }).properties.agreement.properties.noticeVersion;
    expect(noticeVersion).not.toHaveProperty("const");
    expect(noticeVersion).toHaveProperty("pattern");

    const agreement = (version: string) => ({
      noticeVersion: version,
      eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true,
      paidPrivateAlternativeAcknowledged: true,
    });
    const stale = await client.callTool({
      name: "manage_research_access",
      arguments: { action: "accept_free_contributor", agreement: agreement("free-contributor-v1-2026-09-01") },
    });
    expect(stale.isError).toBe(true);
    expect(stale.structuredContent).toMatchObject({ ok: false, error: { code: "research_access_required" } });
    const message = (stale.content as Array<{ text: string }>)[0]!.text;
    expect(message).toContain(`The current free-use notice is ${RESEARCH_USE_NOTICE_VERSION}`);
    expect(message).toContain("start a new chat, or refresh or reconnect AskRigor");
    const unchanged = await client.callTool({ name: "manage_research_access", arguments: { action: "inspect" } });
    expect(unchanged.structuredContent).toMatchObject({
      ok: true,
      access: { status: "UNENROLLED", noticeVersion: RESEARCH_USE_NOTICE_VERSION },
    });

    const accepted = await client.callTool({
      name: "manage_research_access",
      arguments: { action: "accept_free_contributor", agreement: agreement(RESEARCH_USE_NOTICE_VERSION) },
    });
    expect(accepted.structuredContent).toMatchObject({ ok: true, access: { status: "ACTIVE", mode: "FREE_CONTRIBUTOR" } });
  });

  it("activates reciprocal free access explicitly and revocation blocks later research", async () => {
    const { baseUrl } = await startServer(await seededService());
    const client = await connectClient(baseUrl, "researcher");

    const before = await client.callTool({
      name: "manage_research_access",
      arguments: { action: "inspect" },
    });
    expect(before.structuredContent).toMatchObject({
      ok: true,
      access: { status: "UNENROLLED", paidCheckoutAvailable: false },
    });
    const blocked = await client.callTool({
      name: "load_protocol",
      arguments: { protocol: "universal", section: "index" },
    });
    expect(blocked.isError).toBe(true);

    const activated = await client.callTool({
      name: "manage_research_access",
      arguments: {
        action: "accept_free_contributor",
        agreement: {
          noticeVersion: RESEARCH_USE_NOTICE_VERSION,
          eligibleDeidentifiedResearchContributionRequired: true,
          prohibitedPrivateAndRawContentExcluded: true,
          proposalReviewAndNoAuthorityAcknowledged: true,
          paidPrivateAlternativeAcknowledged: true,
        },
      },
    });
    expect(activated.structuredContent).toMatchObject({
      ok: true,
      access: {
        status: "ACTIVE",
        mode: "FREE_CONTRIBUTOR",
        contributionRequired: true,
      },
    });
    const permitted = await client.callTool({
      name: "load_protocol",
      arguments: { protocol: "universal", section: "index" },
    });
    expect(permitted.isError).not.toBe(true);

    const preview = await client.callTool({ name: "manage_research_access", arguments: { action: "revoke" } });
    const code = (preview.structuredContent?.error as { message: string }).message.match(/"confirmRecordDeletion":"([a-f0-9]{32})"/u)?.[1];
    expect(code).toBeDefined();
    const revoked = await client.callTool({
      name: "manage_research_access",
      arguments: { action: "revoke", later_inputs: { confirmRecordDeletion: code } },
    });
    expect(revoked.structuredContent).toMatchObject({
      ok: true,
      access: { status: "REVOKED", mode: null },
    });
    const blockedAgain = await client.callTool({
      name: "load_protocol",
      arguments: { protocol: "universal", section: "index" },
    });
    expect(blockedAgain.isError).toBe(true);
  });

  it("returns only the existing redacted, partial-aware, noncausal review projection with cases:review", async () => {
    const { baseUrl } = await startServer(await seededService());
    const client = await connectClient(baseUrl, "reviewer");
    const result = await client.callTool({
      name: "review_evidence_gap_submissions",
      arguments: { gap_slug: PUBLIC_PROLACTINOMA_GAP_SLUG },
    });

    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({
      ok: true,
      counts: {
        total: 1,
        partial: 1,
        remissionOrRegression: 0,
        comparisonOrNonRemission: 1,
      },
      causalAnalysisPermitted: false,
      items: [{
        participantPseudonym: expect.stringMatching(/^ARCASE-/u),
        provenance: "SELF",
        evidenceLevel: "L1_STRUCTURED_CASE",
        verificationStatus: "PARTICIPANT_REPORTED_UNVERIFIED",
        completenessLabel: "PARTIAL",
        partial: true,
        narrativePrivacyTransform: "BASIC_CONTACT_REDACTION_APPLIED",
        narrativeForPrivateGptReview: expect.not.stringContaining(
          "participant@example.com",
        ),
      }],
    });
    expect(JSON.stringify(result.structuredContent)).not.toContain("recoveryKey");
    expect(JSON.stringify(result.structuredContent)).not.toContain(
      "participant@example.com",
    );
  });

  it("rejects a non-owner subject even when its token carries cases:review", async () => {
    const { baseUrl } = await startServer(await seededService());
    const client = await connectClient(baseUrl, "nonowner-reviewer");
    const result = await client.callTool({
      name: "review_evidence_gap_submissions",
      arguments: { gap_slug: PUBLIC_PROLACTINOMA_GAP_SLUG },
    });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({
      ok: false,
      error: { code: "insufficient_scope" },
    });
  });
});

async function seededService(): Promise<PublicEvidenceGapIntakeService> {
  let timestamp = 0;
  const service = new PublicEvidenceGapIntakeService(
    new InMemoryPublicGapIntakeStore(),
    {
      encryptionKey: Buffer.alloc(32, 7),
      encryptionKeyId: "oauth-review-test",
      now: () => `2026-08-31T17:00:${String(timestamp++).padStart(2, "0")}.000Z`,
      random: (size) => new Uint8Array(size).fill(9),
      randomUuid: () => "00000000-0000-4000-8000-000000000150",
    },
  );
  const started = await service.start({
    gapSlug: PUBLIC_PROLACTINOMA_GAP_SLUG,
    provenance: "SELF",
  });
  await service.saveNarrative(
    started.submissionId,
    started.recoveryKey,
    "My prolactinoma did not remit. Contact participant@example.com for details.",
  );
  await service.saveDetails(started.submissionId, started.recoveryKey, {
    outcome: "STABLE",
    exposure: "PREGNANCY_POSTPARTUM",
    treatmentContext: "UNKNOWN",
    transitionTiming: "Pregnancy occurred during follow-up.",
  });
  await service.submit(started.submissionId, started.recoveryKey, {
    privateGptAnalysis: true,
    deidentifiedAggregateUse: true,
    futureFollowup: false,
    noticeVersion: "public-gap-intake-v1",
    observationalAcknowledgement: true,
  });
  return service;
}

function oauthConfig(): AskRigorOAuthResourceServer {
  return {
    resourceUrl,
    authorizationServerUrls: [issuerUrl],
    reviewerSubjects: new Set(["owner-test"]),
    verifier: {
      async verifyAccessToken(token: string): Promise<AuthInfo> {
        if (token === "invalid") throw new Error("invalid token");
        return {
          token,
          clientId: "chatgpt-test-client",
          scopes: token === "unscoped"
            ? []
            : token === "researcher"
              ? [RESEARCH_USE_SCOPE]
              : [CASE_REVIEW_SCOPE],
          expiresAt: token === "expired"
            ? Math.floor(Date.now() / 1_000) - 60
            : Math.floor(Date.now() / 1_000) + 300,
          resource: token === "wrong-resource"
            ? new URL("https://other.example/mcp")
            : resourceUrl,
          extra: {
            subject: token === "nonowner-reviewer"
              ? "other-user"
              : token === "researcher"
                ? "research-user"
                : "owner-test",
          },
        };
      },
    },
  };
}

async function startServer(
  service: PublicEvidenceGapIntakeService,
): Promise<{ baseUrl: URL }> {
  const server = createAskRigorHttpServer({
    publicServerEnabled: true,
    publicEvidenceGapReviewService: service,
    oauthResourceServer: oauthConfig(),
    researchContributorAccessService: new ResearchContributorAccessService({
      store: new InMemoryResearchContributorAccessStore(),
      identitySecret: Buffer.alloc(32, 12),
    }),
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  return { baseUrl: new URL(`http://127.0.0.1:${address.port}`) };
}

async function connectClient(baseUrl: URL, token?: string): Promise<Client> {
  const client = new Client({ name: "oauth-review-test", version: "1.0.0" });
  clients.push(client);
  await client.connect(new StreamableHTTPClientTransport(
    new URL("/mcp", baseUrl),
    token === undefined
      ? undefined
      : { requestInit: { headers: { authorization: `Bearer ${token}` } } },
  ));
  return client;
}

async function closeServer(server: HttpServer): Promise<void> {
  if (!server.listening) return;
  await new Promise<void>((resolve, reject) => server.close((error) => {
    if (error === undefined) resolve();
    else reject(error);
  }));
}

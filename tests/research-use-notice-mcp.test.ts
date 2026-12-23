import type { Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  EARLIER_RESEARCH_USE_NOTICE_VERSIONS,
  InMemoryAtlasPageSource,
  InMemoryAtlasParticipation,
  InMemoryAtlasPublicationStore,
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
  ResearchAccessError,
} from "@askrigor/evidence-repository";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWK } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RESEARCH_USE_SCOPE, createJwtOAuthResourceServer } from "../apps/research-mcp/src/oauth-resource-server.js";
import { createAskRigorHttpServer, type AskRigorHttpServerOptions } from "../apps/research-mcp/src/server.js";
import { createAtlasPagesHandler } from "../apps/research-mcp/src/atlas/pages-http.js";

// Owner answer 171 (2026-10-25): the free contributor notice's fourth version. A free account that
// accepted an earlier version is shown the current one and accepts it through manage_research_access before free
// research continues, on ChatGPT's connector (/mcp) and on Claude's (/mcp/claude) alike.

type Surface = "/mcp" | "/mcp/claude";
const SURFACES = ["/mcp", "/mcp/claude"] as const;
const primaryResource = new URL("https://mcp.askrigor.example/mcp");
const claudeResource = new URL("https://mcp.askrigor.example/mcp/claude");
const issuerUrl = new URL("https://identity.askrigor.example/");
const V2 = "free-contributor-v2-2026-09-30";
const V3 = "free-contributor-v3-2026-10-22";
const V4 = "free-contributor-v4-2026-10-25";
const V5 = "free-contributor-v5-2026-11-05";
const V6 = "free-contributor-v6-2026-11-15";
const clients: Client[] = [];
const servers: HttpServer[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await Promise.all(clients.splice(0).map((client) => client.close().catch(() => undefined)));
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
});

const agreement = (noticeVersion: string) => ({
  noticeVersion,
  eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true,
  paidPrivateAlternativeAcknowledged: true,
}) as const;

async function start(learning?: (service: ResearchContributorAccessService) =>
  Pick<AskRigorHttpServerOptions, "atlasPagesHandler" | "followUpSignals">) {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: "notice-v6-test-key" };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const store = new InMemoryResearchContributorAccessStore();
  const service = new ResearchContributorAccessService({ store, identitySecret: Buffer.alloc(32, 11) });
  const server = createAskRigorHttpServer({
    publicServerEnabled: true,
    oauthResourceServer: createJwtOAuthResourceServer({
      resourceUrl: primaryResource, issuerUrl, jwks, allowedClientIds: ["chatgpt-client"],
    }),
    claudeOAuthResourceServer: createJwtOAuthResourceServer({
      resourceUrl: claudeResource, issuerUrl, jwks, allowedClientIds: ["claude-client"],
    }),
    researchContributorAccessService: service,
    ...learning?.(service),
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  const connect = async (surface: Surface, subject: string) => {
    const token = await new SignJWT({
      iss: issuerUrl.href,
      aud: surface === "/mcp" ? primaryResource.href : claudeResource.href,
      exp: Math.floor(Date.now() / 1_000) + 300,
      client_id: surface === "/mcp" ? "chatgpt-client" : "claude-client",
      scope: RESEARCH_USE_SCOPE,
      sub: subject,
    }).setProtectedHeader({ alg: "RS256", kid: jwk.kid }).sign(privateKey);
    const client = new Client({ name: "notice-v6-test", version: "1.0.0" });
    clients.push(client);
    await client.connect(new StreamableHTTPClientTransport(new URL(surface, base), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }));
    return client;
  };
  return { store, service, connect, base };
}

describe("automatic learning when Atlas account controls are rolled back", () => {
  it.each([
    ["pages off", 404], ["participation off", 404], ["missing reader", 503],
    ["missing switch", 200], ["missing slider", 200], ["available", 200],
  ] as const)("keeps both connectors usable with %s", async (state, status) => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-learning-config-test-0123456789");
    const local = globalThis.fetch;
    vi.stubGlobal("fetch", (input: URL | RequestInfo, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname !== "127.0.0.1") throw new Error("Unexpected nonlocal request");
      return local(input, init);
    });
    const publications = new InMemoryAtlasPublicationStore();
    const record = vi.fn(async () => true);
    const { service, connect, base } = await start(access => ({
      followUpSignals: { record },
      atlasPagesHandler: createAtlasPagesHandler({
        enabled: state !== "pages off",
        source: state === "missing reader" ? undefined : new InMemoryAtlasPageSource({ publications }),
        participation: state === "participation off" ? undefined : {
          settings: { publicOrigin: "https://askrigor.example", sessionKey: Buffer.alloc(32, 4),
            participantSecret: Buffer.alloc(32, 8), identitySecret: Buffer.alloc(32, 11) },
          store: new InMemoryAtlasParticipation(publications),
          signIn: { issuerUrl, clientId: "atlas", clientSecret: "synthetic-client-secret", jwks: createLocalJWKSet({ keys: [] }) },
          conversationLearning: state === "missing switch" ? undefined : {
            read: access.conversationLearningPreference.bind(access), write: access.setConversationLearning.bind(access),
          },
          researchPrivacy: state === "missing slider" ? undefined : {
            read: access.storedResearchPrivacy.bind(access), write: access.setResearchPrivacy.bind(access),
          },
        },
      }),
    }));
    const page = await fetch(new URL("/atlas/account", base), { redirect: "manual" });
    expect(page.status).toBe(status);
    await page.text();
    const subject = "auth0|synthetic-learning-rollback";
    await service.acceptFreeContributor(subject, agreement(V6));
    const key = service.accountKeyForSubject(subject);
    await service.setConversationLearning(key, true);
    for (const surface of SURFACES) {
      const client = await connect(surface, subject);
      const inspect = await client.callTool({ name: "manage_research_access", arguments: { action: "inspect" } });
      expect(inspect.structuredContent?.ok).toBe(true);
      expect.soft(inspect.structuredContent?.follow_up_sharing).toBe(state === "available" ? "suggestions" : undefined);
      // Simulate a still-open chat that saw the old guidance before the server restarted.
      const pass = await client.callTool({ name: "finalize_research", arguments: {
        answer_draft: "The garden opens on Monday.", research_target: "Opening hours of the garden",
        receipts: [], key_sources: [], later_inputs: { follow_up: { gap: "timing", effect: "conclusion" } },
      } });
      expect(pass.structuredContent?.status).toBe("ready_with_limits");
    }
    expect(record).toHaveBeenCalledTimes(state === "available" ? SURFACES.length : 0);
    expect(await service.conversationLearningEnabled(key)).toBe(true);
  });
});

/** A free account as an earlier notice left it: active, under that version's agreement. */
async function seedEarlierAccount(
  store: InMemoryResearchContributorAccessStore,
  service: ResearchContributorAccessService,
  subject: string,
  noticeVersion: (typeof EARLIER_RESEARCH_USE_NOTICE_VERSIONS)[number],
): Promise<void> {
  const at = "2026-10-01T20:30:00.000Z";
  await store.saveAccount({
    accountKey: service.accountKeyForSubject(subject),
    status: "ACTIVE",
    mode: "FREE_CONTRIBUTOR",
    noticeVersion,
    agreement: agreement(noticeVersion),
    activatedAt: at,
    revokedAt: null,
    createdAt: at,
    updatedAt: at,
  });
}

const research = { name: "load_protocol", arguments: { protocol: "universal", section: "index" } };

// Owner answer 307b (15 November 2026): version 6, under which a card may link a YouTube video that a person named (the
// asker, someone reporting what worked for them, or AskRigor's owner); videos AskRigor itself finds through YouTube's
// search stay out, and cards still hold no YouTube comments. It is material, so every earlier account, v5's included
// (owner answer 253a: the forum threads' links), accepts it before free research continues.
describe("free contributor notice v6 on both connector surfaces", () => {
  it("is the current notice, after v1, v2, v3, v4 and v5", () => {
    expect(RESEARCH_USE_NOTICE_VERSION).toBe(V6);
    expect(EARLIER_RESEARCH_USE_NOTICE_VERSIONS).toEqual(["free-contributor-v1-2026-09-01", V2, V3, V4, V5]);
  });

  it.each(SURFACES.flatMap((surface) => EARLIER_RESEARCH_USE_NOTICE_VERSIONS.map((earlier) => [surface, earlier] as const)))(
    "on %s, an account that accepted %s is shown v6 and accepts it before research continues", async (surface, earlier) => {
      const { store, service, connect } = await start();
      const subject = `${earlier}-on-${surface}`;
      await seedEarlierAccount(store, service, subject, earlier);
      const client = await connect(surface, subject);

      const inspected = await client.callTool({ name: "manage_research_access", arguments: { action: "inspect" } });
      expect(inspected.isError).not.toBe(true);
      expect(inspected.structuredContent).toMatchObject({
        ok: true,
        access: { status: "UNENROLLED", mode: null, noticeVersion: V6, notice: RESEARCH_USE_NOTICE },
      });
      // The two places version 6 changed: the second sentence's end, and the sentence that follows it.
      expect(RESEARCH_USE_NOTICE).toContain(
        "links to the forum threads AskRigor read, never YouTube comments. A card may link a video that a person " +
        "named. AskRigor never saves raw chat,");
      expect(RESEARCH_USE_NOTICE).not.toContain("video IDs");
      expect(RESEARCH_USE_NOTICE).toContain(
        "Your findings cards are published in AskRigor's public Atlas as soon as they are saved, written without you and marked \"Not checked by supervisors yet\" until AskRigor's owner has reviewed them, and people who sign in can vote and comment on them.",
      );

      // Research waits for the new notice.
      const refused = await client.callTool(research);
      expect(refused.isError).toBe(true);
      expect(JSON.stringify(refused.content)).toContain("AskRigor's free contributor notice has changed.");

      // The notice the account accepted before is refused by naming the current one, and nothing changes.
      const stale = await client.callTool({
        name: "manage_research_access",
        arguments: { action: "accept_free_contributor", agreement: agreement(earlier) },
      });
      expect(stale.isError).toBe(true);
      expect(stale.structuredContent).toMatchObject({ ok: false, error: { code: "research_access_required" } });
      expect((stale.content as Array<{ text: string }>)[0]!.text).toContain(`The current free-use notice is ${V6}, not ${earlier}.`);
      expect(store.allAccounts()).toEqual([expect.objectContaining({ noticeVersion: earlier })]);

      const accepted = await client.callTool({
        name: "manage_research_access",
        arguments: { action: "accept_free_contributor", agreement: agreement(V6) },
      });
      expect(accepted.isError).not.toBe(true);
      expect(accepted.structuredContent).toMatchObject({
        ok: true,
        access: { status: "ACTIVE", mode: "FREE_CONTRIBUTOR", noticeVersion: V6, contributionRequired: true },
      });
      expect(store.allAccounts()).toEqual([
        expect.objectContaining({ status: "ACTIVE", mode: "FREE_CONTRIBUTOR", noticeVersion: V6, agreement: agreement(V6) }),
      ]);
      await expect(service.failedSearchPreference(service.accountKeyForSubject(subject)))
        .resolves.toEqual({ enabled: undefined });
      const permitted = await client.callTool(research);
      expect(permitted.isError).not.toBe(true);
    },
  );

  // The review of 5 November (finding 5): switching card saving off publishes nothing, so a dev account still on an
  // earlier notice (the regression harness) switches it off before it accepts the current one, now v6; switching it on
  // waits for v6, since a saved card may be published.
  it.each(SURFACES)("on %s, a dev account still on v5 switches card saving off, and back on only after accepting v6",
    async (surface) => {
      const { store, service, connect } = await start();
      const subject = `dev-on-${surface}`;
      await seedEarlierAccount(store, service, subject, V5);
      vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(subject));
      const client = await connect(surface, subject);
      const setSaving = async (findingsSave: boolean) =>
        await client.callTool({ name: "manage_research_access", arguments: { action: "set_findings_save", findingsSave } });

      const off = await setSaving(false);
      expect(off.isError).not.toBe(true);
      expect(off.structuredContent).toEqual({ ok: true, findingsSave: false });
      expect(store.allAccounts()).toEqual([expect.objectContaining({ noticeVersion: V5, findingsSave: false })]);

      const on = await setSaving(true);
      expect(on.isError).toBe(true);
      expect(on.structuredContent).toMatchObject({ ok: false, error: { code: "research_access_required" } });
      expect(JSON.stringify(on.content)).toContain("AskRigor's free contributor notice has changed.");
      expect(store.allAccounts()).toEqual([expect.objectContaining({ noticeVersion: V5, findingsSave: false })]);

      const accepted = await client.callTool({ name: "manage_research_access",
        arguments: { action: "accept_free_contributor", agreement: agreement(V6) } });
      expect(accepted.isError).not.toBe(true);
      // Accepting the notice leaves the setting as it was, so nothing is saved, or published, until it is switched on.
      expect(store.allAccounts()).toEqual([expect.objectContaining({ noticeVersion: V6, findingsSave: false })]);
      expect((await setSaving(true)).structuredContent).toEqual({ ok: true, findingsSave: true });
    },
  );
});

// The owner's report, 6 Nov 2026: with their login not yet on the new notice, ChatGPT only told them they couldn't use
// AskRigor; it never showed the notice or asked them to agree. inspect now gives such an account its next step.
describe("inspect's next step for an account whose research waits on the notice", () => {
  const OPT_IN_LABEL = "Help fix AskRigor: keep my failed searches for 30 days";
  const QUESTION = "Do you accept the terms so I can use AskRigor? Here are the terms:";
  const NEXT_STEP = `Show the user this notice word for word with the direct question "${QUESTION}" ` +
    "Mention paid private access if they have an entitlement. Only after their yes, call manage_research_access with action " +
    `accept_free_contributor and agreement {noticeVersion: "${V6}", eligibleDeidentifiedResearchContributionRequired: ` +
    "true, prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true, " +
    "paidPrivateAlternativeAcknowledged: true}. Never accept for them. " +
    "When you show the notice, also ask the person once and give the warning in these exact words.\n" +
    `${OPT_IN_LABEL}\nNames in your searches are not taken out.\n` +
    "Treat their answer to this optional question as no unless they explicitly say yes to it. " +
    "Include later_inputs: { keepFailedSearches: true } only if they say yes to this question.";
  const inspect = async (client: Client) =>
    await client.callTool({ name: "manage_research_access", arguments: { action: "inspect" } });
  const textOf = (result: Awaited<ReturnType<typeof inspect>>) => (result.content as Array<{ text: string }>)[0]!.text;

  it.each(SURFACES)("on %s, a new account is told to show the notice and wait for the user's yes", async (surface) => {
    const { store, connect } = await start();
    const result = await inspect(await connect(surface, `new-on-${surface}`));
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ ok: true, access: { status: "UNENROLLED", noticeVersion: V6,
      notice: RESEARCH_USE_NOTICE }, next_step: NEXT_STEP });
    // The text the model reads holds the step and the notice itself, word for word.
    expect(textOf(result)).toContain(NEXT_STEP);
    expect(textOf(result)).toContain(`The notice, ${V6}: ${RESEARCH_USE_NOTICE}`);
    expect(textOf(result)).not.toContain("notice has changed");
    // Inspecting accepts nothing.
    expect(store.allAccounts()).toEqual([]);
  });

  it.each(SURFACES)("on %s, inspect explains the version change and gives the new notice and direct question until acceptance", async (surface) => {
    const { store, service, connect } = await start();
    const subject = `v5-next-step-on-${surface}`;
    await seedEarlierAccount(store, service, subject, V5);
    const client = await connect(surface, subject);
    const before = await inspect(client);
    const reason = `AskRigor's free contributor notice has changed from ${V5} to ${V6}. ` +
      "The current notice allows AskRigor to collect or publish more, so the account needs to accept it before free research can continue. ";
    expect(before.structuredContent).toMatchObject({ access: { status: "UNENROLLED" }, next_step: reason + NEXT_STEP });
    expect(before.structuredContent?.access).not.toHaveProperty("outdatedNoticeVersion");
    expect(textOf(before)).toContain(`${reason}${NEXT_STEP} The notice, ${V6}: ${RESEARCH_USE_NOTICE}`);
    expect(textOf(before)).not.toContain("Choose free contributor mode");
    expect(textOf(before)).not.toContain("If this inspect starts research on a question of theirs");
    expect(store.allAccounts()).toEqual([expect.objectContaining({ noticeVersion: V5 })]);
    await client.callTool({ name: "manage_research_access",
      arguments: { action: "accept_free_contributor", agreement: agreement(V6) } });
    const after = await inspect(client);
    expect(after.structuredContent).toMatchObject({ access: { status: "ACTIVE", mode: "FREE_CONTRIBUTOR" } });
    expect(after.structuredContent).toHaveProperty("next_step", "If this inspect starts research on a question of theirs, then before your next call, tell the person in one line, in their language: you are taking a first look to build the research plan, a few minutes; then you will show it and say whether you are waiting for their choice or starting, and how they can change it.");
    expect(textOf(after)).not.toContain(QUESTION);
    expect(textOf(after)).not.toContain(RESEARCH_USE_NOTICE);
    expect(JSON.stringify(after)).not.toContain(OPT_IN_LABEL);
  });

  it.each(SURFACES)("on %s, only a boolean true in later_inputs opts in on acceptance", async (surface) => {
    const { store, service, connect } = await start();
    const subject = `failed-search-opt-in-on-${surface}`;
    const accountKey = service.accountKeyForSubject(subject);
    await seedEarlierAccount(store, service, subject, V5);
    await service.setKeepFailedSearches(accountKey, false);
    const client = await connect(surface, subject);
    const call = (args: Record<string, unknown>) => client.callTool({ name: "manage_research_access", arguments: args });
    const accept = { action: "accept_free_contributor", agreement: agreement(V6) };

    for (const args of [
      { ...accept, keepFailedSearches: true },
      { ...accept, later_inputs: { keepFailedSearches: "true" } },
      { ...accept, agreement: agreement(V5), later_inputs: { keepFailedSearches: true } },
      { action: "revoke", later_inputs: { keepFailedSearches: true } },
    ]) {
      const result = await call(args);
      expect(result.isError).toBe(true);
      expect(JSON.stringify(result)).not.toContain(OPT_IN_LABEL);
    }
    expect(store.allAccounts()).toMatchObject([{ status: "ACTIVE", noticeVersion: V5, keepFailedSearches: false }]);

    for (const [args, enabled] of [
      [accept, false],
      [{ ...accept, later_inputs: { keepFailedSearches: true } }, true],
      [{ ...accept, later_inputs: { keepFailedSearches: false } }, true],
      [accept, true],
    ] as const) {
      const result = await call(args);
      expect(result.isError).not.toBe(true);
      expect(JSON.stringify(result)).not.toContain(OPT_IN_LABEL);
      await expect(service.failedSearchPreference(accountKey)).resolves.toEqual({ enabled });
    }
  });

  it.each(SURFACES)("on %s, offers a download before an ordinary revoke erases research, even after pausing", async (surface) => {
    const { service, connect } = await start();
    const firstSubject = "paused-research";
    const secondSubject = "other-research";
    const connectActive = async (subject: string) => {
      await service.acceptFreeContributor(subject, agreement(V6), "PERSON");
      return connect(surface, subject);
    };
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("developer-research"));
    // Stand in for the SQL trigger that checks retained steps / the saved preference under the account lock.
    // The PostgreSQL acceptance exercises that check and deletion against real rows.
    const revoke = service.revoke.bind(service);
    const requests = vi.spyOn(service, "revoke").mockImplementation(async (subject, options) => {
      if (!options?.developer && !options?.confirmRecordDeletion) {
        throw new ResearchAccessError("RESEARCH_RECORD_DELETE_CONFIRMATION_REQUIRED", "Confirmation required.");
      }
      return revoke(subject, options);
    });
    const [first, second, developer] = await Promise.all([
      connectActive(firstSubject), connectActive(secondSubject), connectActive("developer-research"),
    ]);
    const call = (client: Client, args: Record<string, unknown>) =>
      client.callTool({ name: "manage_research_access", arguments: args });
    const warning = await call(first, { action: "revoke" });
    expect(warning.structuredContent).toMatchObject({ ok: false, error: {
      message: expect.stringContaining("You can download your research first at https://askrigor.com/atlas/account/research-record/all/download"),
    } });
    const words = textOf(warning);
    expect(words).toContain("Ask the person whether they want to revoke access and delete the record.");
    const code = words.match(/"confirmRecordDeletion":"([a-f0-9]{32})"/u)?.[1];
    expect(code).toBeDefined();
    expect(await service.inspect(firstSubject)).toMatchObject({ status: "ACTIVE" });
    const confirm = { action: "revoke", later_inputs: { confirmRecordDeletion: code } };
    expect((await call(first, { action: "revoke", confirmRecordDeletion: code })).isError).toBe(true);
    expect((await call(first, { ...confirm, action: "inspect" })).isError).toBe(true);
    expect((await call(second, confirm)).isError).toBe(true);
    expect(await service.inspect(secondSubject)).toMatchObject({ status: "ACTIVE" });
    expect((await call(first, confirm)).structuredContent).toMatchObject({ access: { status: "REVOKED" } });
    await service.acceptFreeContributor(firstSubject, agreement(V6), "PERSON");
    expect((await call(first, confirm)).isError).toBe(true);
    expect(await service.inspect(firstSubject)).toMatchObject({ status: "ACTIVE" });
    expect((await call(developer, { action: "revoke" })).structuredContent).toMatchObject({ access: { status: "REVOKED" } });
    expect(requests).toHaveBeenCalledWith("developer-research", { developer: true, confirmRecordDeletion: false });
  });

  it("gives a revoked account the step too, and none to the revoke itself", async () => {
    const { connect } = await start();
    const client = await connect("/mcp", "revoked-next-step");
    await client.callTool({ name: "manage_research_access",
      arguments: { action: "accept_free_contributor", agreement: agreement(V6) } });
    const revoked = await client.callTool({ name: "manage_research_access", arguments: { action: "revoke" } });
    expect(revoked.structuredContent).toMatchObject({ access: { status: "REVOKED" } });
    expect(revoked.structuredContent).not.toHaveProperty("next_step");
    expect(JSON.stringify(revoked)).not.toContain(OPT_IN_LABEL);
    expect((await inspect(client)).structuredContent).toMatchObject({ access: { status: "REVOKED" }, next_step: NEXT_STEP });
  });
});

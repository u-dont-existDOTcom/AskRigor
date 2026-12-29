import type { AddressInfo } from "node:net";

import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  MCP_REQUEST_LIMITS,
  BEARER_MCP_CONCURRENCY_LIMIT,
  PUBLIC_MCP_CONCURRENCY_LIMIT,
  PUBLIC_RATE_LIMIT,
} from "../apps/research-mcp/src/config.js";
import {
  createJwtOAuthResourceServer,
  type AskRigorOAuthResourceServer,
} from "../apps/research-mcp/src/oauth-resource-server.js";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, researchAccountReference } from "../packages/evidence-repository/src/index.js";
import { createAccountRequestLimiter } from "../apps/research-mcp/src/account-request-limit.js";
import { createConcurrencyLimiter, createTokenBucketLimiter } from "../apps/research-mcp/src/rate-limit.js";
import {
  createAskRigorHttpServer,
  createAskRigorServer,
  type AskRigorHttpServerOptions,
} from "../apps/research-mcp/src/server.js";

const issuerUrl = new URL("https://issuer.example/");
const mainResource = new URL("https://mcp.example/mcp");
const claudeResource = new URL("https://mcp.example/mcp/claude");
const refusal = (code: string, message: string, retryAfterSeconds: number) =>
  JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message: code,
    data: { message, retryAfterSeconds } }, id: null });
const LIMITED = refusal("rate_limit_exceeded", "Too many requests from this address. Wait 60 seconds, then repeat this step. Nothing is lost.", 60);
const ACCOUNT_LIMITED = refusal("rate_limit_exceeded", "Too many requests from this account. Wait 1 second, then repeat this step. Nothing is lost.", 1);
const FREE_ADVICE = " With free AskRigor use, one AskRigor chat can run at a time. If another is running, tell the person to let it finish first.";
const FREE_LIMITED = refusal("rate_limit_exceeded", "Too many requests from this account. Wait 1 second, then repeat this step. Nothing is lost." + FREE_ADVICE, 1);
const FREE_FULL = refusal("concurrency_limit_exceeded", "Too many requests are running at once. Wait 2 seconds, then repeat this step. Nothing is lost." + FREE_ADVICE, 2);
const FULL = refusal("concurrency_limit_exceeded", "Too many requests are running at once. Wait 2 seconds, then repeat this step. Nothing is lost.", 2);

let resourceServer: (resourceUrl: URL) => AskRigorOAuthResourceServer;
let tokenFor: (sub: string, resourceUrl?: URL, expires?: string) => Promise<string>;

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: "account-limit" }] });
  resourceServer = (resourceUrl) => createJwtOAuthResourceServer({
    resourceUrl, issuerUrl, jwks, allowedClientIds: ["client"], reviewerSubjects: [],
  });
  tokenFor = (sub, resourceUrl = mainResource, expires = "5m") => new SignJWT({
    iss: issuerUrl.href, aud: resourceUrl.href, client_id: "client", scope: "research:use", sub,
  }).setExpirationTime(expires).setProtectedHeader({ alg: "RS256", kid: "account-limit" }).sign(privateKey);
});

const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

async function start(options: AskRigorHttpServerOptions = {}) {
  const server = createAskRigorHttpServer({
    publicServerEnabled: true,
    oauthResourceServer: resourceServer(mainResource),
    claudeOAuthResourceServer: resourceServer(claudeResource),
    ...options,
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  closers.push(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const { port } = server.address() as AddressInfo;
  // A GET that asks for no event stream: 406 shows that the request passed the limits and reached the MCP server.
  return (authorization?: string, path = "/mcp") => fetch(`http://127.0.0.1:${port}${path}`, {
    headers: authorization === undefined ? {} : { authorization },
  });
}

const fixedLimiter = (capacity: number) =>
  createTokenBucketLimiter({ capacity, refillTokensPerMinute: 0, maxKeys: 10, idleTtlMs: 60_000 });

const fixedAccountLimiter = (capacity: number) => createAccountRequestLimiter({
  now: () => 0,
  policies: { ...MCP_REQUEST_LIMITS, free: { ...MCP_REQUEST_LIMITS.free, capacity, refillTokensPerMinute: 60 } },
});

/** An address limiter that refuses everything: a request that passes wasn't counted by address. */
const closedLimiter = { size: 0, consume: () => false };

describe("signed-in requests are counted by account", () => {
  it("lets one account make 100 requests through one address", async () => {
    const send = await start();
    const bearer = "Bearer " + await tokenFor("person");
    const statuses: number[] = [];
    // Ten requests at a time, 100 requests in all; these are requests, not chats.
    for (let round = 0; round < 10; round += 1) {
      const responses = await Promise.all(Array.from({ length: 10 }, () => send(bearer)));
      for (const response of responses) {
        statuses.push(response.status);
        await response.arrayBuffer();
      }
    }
    expect(statuses).toHaveLength(100);
    expect(new Set(statuses)).toEqual(new Set([406]));
  }, 60_000);

  it("keeps two accounts behind one address apart, and leaves the address count alone", async () => {
    const rateLimiter = fixedLimiter(1);
    const send = await start({ rateLimiter, accountRequestLimiter: fixedAccountLimiter(2) });
    const first = "Bearer " + await tokenFor("first");
    const second = "Bearer " + await tokenFor("second");

    expect((await send(first)).status).toBe(406);
    expect((await send(first)).status).toBe(406);
    const over = await send(first);
    expect(over.status).toBe(429);
    expect(over.headers.get("retry-after")).toBe("1");
    expect(await over.text()).toBe(ACCOUNT_LIMITED);
    expect((await send(second)).status).toBe(406);

    expect(rateLimiter.size).toBe(0);
    expect((await send()).status).toBe(406);
    expect((await send()).status).toBe(429);
    expect((await send(second)).status).toBe(406);
  });

  it("sends the exact retry wait for both account buckets and admits at that time", async () => {
    let now = 0;
    const policy = { ...MCP_REQUEST_LIMITS.free, capacity: 1, refillTokensPerMinute: 60, dailyCapacity: 2 };
    const service = new ResearchContributorAccessService({
      store: new InMemoryResearchContributorAccessStore(),
      identitySecret: new TextEncoder().encode("synthetic-request-test-secret-at-least-32-bytes"),
    });
    const send = await start({ researchContributorAccessService: service, accountRequestLimiter: createAccountRequestLimiter({
      now: () => now, policies: { ...MCP_REQUEST_LIMITS, free: policy },
    }) });
    const token = "Bearer " + await tokenFor("wait");
    expect((await send(token)).status).toBe(406);
    const short = await send(token);
    expect(short.status).toBe(429);
    expect(short.headers.get("retry-after")).toBe("1");
    expect(await short.text()).toBe(FREE_LIMITED);
    now = 1000;
    expect((await send(token)).status).toBe(406);
    const daily = await send(token);
    expect(daily.status).toBe(429);
    expect(daily.headers.get("retry-after")).toBe("43199");
    expect(await daily.text()).toBe(refusal("rate_limit_exceeded",
      "This account has reached its daily request limit. Wait 43199 seconds, then repeat this step. Nothing is lost.", 43199));
    now += 43_199_000;
    expect((await send(token)).status).toBe(406);
  });

  it("adds one-chat advice only to confirmed free short or account-slot refusals", async () => {
    const service = new ResearchContributorAccessService({
      store: new InMemoryResearchContributorAccessStore(),
      identitySecret: new TextEncoder().encode("synthetic-request-test-secret-at-least-32-bytes"),
    });
    let resolveCold!: (paid: boolean) => void;
    const cold = new Promise<boolean>(resolve => { resolveCold = resolve; });
    const read = vi.spyOn(service, "hasActivePaidPrivateAccess").mockImplementation(async key => {
      if (key === service.accountKeyForSubject("paid")) return true;
      if (key === service.accountKeyForSubject("unreadable")) throw new Error("synthetic unavailable lookup");
      if (key === service.accountKeyForSubject("coldPaid")) return cold;
      return false;
    });
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", researchAccountReference(service.accountKeyForSubject("dev")));
    const policy = { capacity: 2, refillTokensPerMinute: 60, concurrency: 1, dailyCapacity: 10 };
    const limiter = createAccountRequestLimiter({ now: () => 0, policies: {
      free: policy, paid: policy, dev: { ...policy, dailyCapacity: null },
    } });
    try {
      const send = await start({ researchContributorAccessService: service, accountRequestLimiter: limiter });
      for (const subject of ["free", "paid", "dev", "unreadable", "coldPaid"]) {
        const token = "Bearer " + await tokenFor(subject);
        const held = limiter.admit(service.accountKeyForSubject(subject), "free");
        if (!("release" in held)) throw new Error("synthetic hold refused");
        try {
          const initial = await send(token);
          expect(initial.status).toBe(503);
          expect(await initial.text()).toBe(FULL);
          await new Promise<void>(resolve => setImmediate(resolve));
          const busy = await send(token);
          expect(busy.status).toBe(503);
          expect(busy.headers.get("retry-after")).toBe("2");
          expect(await busy.text()).toBe(subject === "free" ? FREE_FULL : FULL);
        } finally { held.release(); }
        expect((await send(token)).status).toBe(406);
        const short = await send(token);
        expect(short.status).toBe(429);
        expect(short.headers.get("retry-after")).toBe("1");
        expect(await short.text()).toBe(subject === "free" ? FREE_LIMITED : ACCOUNT_LIMITED);
      }
      expect(read).not.toHaveBeenCalledWith(service.accountKeyForSubject("dev"));
    } finally {
      resolveCold(true);
      read.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it("counts one account once across the ChatGPT and Claude addresses", async () => {
    const send = await start({ rateLimiter: closedLimiter, accountRequestLimiter: fixedAccountLimiter(2) });
    const main = "Bearer " + await tokenFor("person");
    const claude = "Bearer " + await tokenFor("person", claudeResource);

    expect((await send(main)).status).toBe(406);
    expect((await send(claude, "/mcp/claude")).status).toBe(406);
    expect((await send(main)).status).toBe(429);
    expect((await send(claude, "/mcp/claude")).status).toBe(429);
  });
});

describe("requests without an accepted sign-in stay limited by address", () => {
  it.each([
    ["no token", async () => undefined],
    ["a token that isn't one", async () => "Bearer not-a-token"],
    ["another scheme", async () => "Basic cGVyc29uOnNlY3JldA=="],
    ["an expired token", async () => "Bearer " + await tokenFor("person", mainResource, "-5m")],
    ["a token for another address", async () => "Bearer " + await tokenFor("person", claudeResource)],
  ])("%s", async (_name, authorization) => {
    const accountRequestLimiter = fixedAccountLimiter(10);
    const send = await start({ rateLimiter: fixedLimiter(1), accountRequestLimiter });
    const header = await authorization();

    expect((await send(header)).status).not.toBe(429);
    const over = await send(header);
    expect(over.status).toBe(429);
    expect(await over.text()).toBe(LIMITED);
    expect(accountRequestLimiter.size).toBe(0);
  });

  it("shares one count between requests with a refused token and with none", async () => {
    const send = await start({ rateLimiter: fixedLimiter(1) });
    expect((await send()).status).toBe(406);
    expect((await send("Bearer not-a-token")).status).toBe(429);
  });
});

describe("requests that carry a token have their own slots", () => {
  it("answers a signed-in request while the slots of the others are taken, and frees its slot after a refusal", async () => {
    const taken = createConcurrencyLimiter(1);
    taken.tryAcquire();
    const send = await start({
      rateLimiter: closedLimiter,
      accountRequestLimiter: fixedAccountLimiter(2),
      concurrencyLimiter: taken,
      bearerConcurrencyLimiter: createConcurrencyLimiter(1),
      createMcpServer: () => createAskRigorServer(),
    });
    const bearer = "Bearer " + await tokenFor("person");
    expect((await send(bearer)).status).toBe(406);
    expect((await send("Bearer not-a-token")).status).toBe(429);
    expect((await send(bearer)).status).toBe(406);
    expect((await send(bearer)).status).toBe(429);
    expect((await send(bearer)).status).toBe(429);
  });

  it("moves a refused sign-in to the public slots, retaining the 429 order and releasing both pools", async () => {
    const publicSlots = createConcurrencyLimiter(1);
    const bearerSlots = createConcurrencyLimiter(1);
    const seen: number[][] = [];
    const send = await start({
      rateLimiter: fixedLimiter(3), accountRequestLimiter: fixedAccountLimiter(10),
      concurrencyLimiter: publicSlots, bearerConcurrencyLimiter: bearerSlots,
      createMcpServer: () => {
        seen.push([publicSlots.inFlight, bearerSlots.inFlight]);
        if (seen.length === 2) throw new Error("synthetic server creation failure");
        return createAskRigorServer();
      },
    });
    const refused = "Bearer not-a-token";
    expect((await send(refused)).status).toBe(406);
    expect(seen).toEqual([[1, 0]]);
    expect([publicSlots.inFlight, bearerSlots.inFlight]).toEqual([0, 0]);
    expect((await send(refused)).status).toBe(500);
    expect(seen).toEqual([[1, 0], [1, 0]]);
    expect([publicSlots.inFlight, bearerSlots.inFlight]).toEqual([0, 0]);

    const held = publicSlots.tryAcquire()!;
    try {
      const busy = await send(refused);
      expect(busy.status).toBe(503);
      expect(busy.headers.get("retry-after")).toBe("2");
      expect(await busy.text()).toBe(FULL);
      expect([publicSlots.inFlight, bearerSlots.inFlight]).toEqual([1, 0]);
      const over = await send(refused);
      expect(over.status).toBe(429);
      expect(await over.text()).toBe(LIMITED);
      expect([publicSlots.inFlight, bearerSlots.inFlight]).toEqual([1, 0]);
      expect((await send("Bearer " + await tokenFor("accepted"))).status).toBe(406);
      expect(seen.at(-1)).toEqual([1, 1]);
      expect([publicSlots.inFlight, bearerSlots.inFlight]).toEqual([1, 0]);
    } finally { held(); }
    expect([publicSlots.inFlight, bearerSlots.inFlight]).toEqual([0, 0]);
  });

  it("refuses a request with a token when those slots are taken", async () => {
    const taken = createConcurrencyLimiter(1);
    taken.tryAcquire();
    const send = await start({ bearerConcurrencyLimiter: taken });
    const full = await send("Bearer " + await tokenFor("person"));
    expect(full.status).toBe(503);
    expect(await full.text()).toBe(FULL);
    expect((await send()).status).toBe(406);
  });

  it("caps a free account at twelve across both MCP surfaces and keeps the bearer pool bounded", async () => {
    const bearerSlots = createConcurrencyLimiter(32);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let hold = true;
    let waiting = 0;
    const send = await start({
      bearerConcurrencyLimiter: bearerSlots,
      createMcpServer: () => {
        const server = createAskRigorServer();
        if (hold) {
          const connect = server.connect.bind(server);
          server.connect = async transport => {
            waiting++;
            await gate;
            return connect(transport);
          };
        }
        return server;
      },
    });
    const a = "Bearer " + await tokenFor("account-a");
    const aClaude = "Bearer " + await tokenFor("account-a", claudeResource);
    const b = "Bearer " + await tokenFor("account-b");
    const c = "Bearer " + await tokenFor("account-c");
    const pending: Promise<Response>[] = [];
    try {
      for (let i = 0; i < 12; i++) pending.push(i % 2 === 0 ? send(a) : send(aClaude, "/mcp/claude"));
      await expect.poll(() => waiting, { timeout: 20_000 }).toBe(12);
      // If the cap is absent the extra request finishes instead of hanging the red run.
      hold = false;
      const over = await send(a);
      expect(over.status).toBe(503);
      expect(await over.text()).toBe(FULL);
      expect(bearerSlots.inFlight).toBe(12);
      hold = true;
      for (let i = 0; i < 12; i++) pending.push(send(b));
      for (let i = 0; i < 8; i++) pending.push(send(c));
      await expect.poll(() => waiting, { timeout: 20_000 }).toBe(32);
      expect(bearerSlots.inFlight).toBe(32);
      const full = await send(c);
      expect(full.status).toBe(503);
      expect(await full.text()).toBe(FULL);
    } finally {
      release();
      await Promise.all(pending);
    }
    await expect.poll(() => bearerSlots.inFlight).toBe(0);
    hold = false;
    expect((await send(a)).status).toBe(406);
    expect((await send(b)).status).toBe(406);
  }, 60_000);

  it("keeps the documented numbers", () => {
    expect(PUBLIC_RATE_LIMIT).toMatchObject({ capacity: 60, refillTokensPerMinute: 60 });
    expect(MCP_REQUEST_LIMITS).toEqual({
      anonymous: { capacity: 60, refillTokensPerMinute: 60, concurrency: 16, dailyCapacity: null },
      free: { capacity: 120, refillTokensPerMinute: 60, concurrency: 12, dailyCapacity: 5_000 },
      paid: { capacity: 480, refillTokensPerMinute: 240, concurrency: 24, dailyCapacity: 20_000 },
      dev: { capacity: 600, refillTokensPerMinute: 600, concurrency: 24, dailyCapacity: null },
    });
    expect([PUBLIC_MCP_CONCURRENCY_LIMIT, BEARER_MCP_CONCURRENCY_LIMIT]).toEqual([16, 32]);
  });
});

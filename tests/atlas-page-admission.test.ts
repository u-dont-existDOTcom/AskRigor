import { request as httpRequest } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { afterEach, describe, expect, it } from "vitest";
import { ATLAS_FORM_TIMEOUT_MS } from "../apps/research-mcp/src/atlas/participation.js";
import { MCP_REQUEST_LIMITS } from "../apps/research-mcp/src/config.js";
import { createTokenBucketLimiter } from "../apps/research-mcp/src/rate-limit.js";
import { createAccountRequestLimiter } from "../apps/research-mcp/src/account-request-limit.js";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService } from "../packages/evidence-repository/src/index.js";
import { bytes, closeAtlasServers, fixture } from "./helpers/atlas-participation-fixture.js";

const BUSY = "AskRigor is busy right now. Wait a few seconds, then reload this page.";
const FORM_NOT_SENT = "Nothing was sent. Go back in your browser; your text is usually still there.";
const SIGNED_IN = "Your account has reached its limit for now. AskRigor chats on the same account count too. Wait 1 second, then reload this page.";
const SIGNED_OUT = "Too many pages were opened from your connection in a short time. Wait 1 second, then reload this page.";

afterEach(closeAtlasServers);

function halfForm(base: string) {
  const url = new URL("/atlas/findings/P-1001/comments", base);
  let send!: ReturnType<typeof httpRequest>;
  const result = new Promise<{status: number; connection: string | undefined}>((resolve, reject) => {
    send = httpRequest(url, { method: "POST", agent: false, headers: {
      origin: base, "content-type": "application/x-www-form-urlencoded", "content-length": "2048",
    } }, response => {
      response.resume();
      response.once("end", () => resolve({status: response.statusCode ?? 0, connection: response.headers.connection}));
      response.once("error", reject);
    });
    send.once("error", reject);
    send.write("csrf=unfinished");
  });
  // A failed assertion must be able to close every unfinished client without an unhandled rejection.
  void result.catch(() => {});
  return { send, result };
}

describe("signed-out Atlas admission is independent of the connector", () => {
  it("releases all sixteen half-sent forms at the absolute ten-second deadline without blocking the connector", async () => {
    expect(ATLAS_FORM_TIMEOUT_MS).toBe(10_000);
    const f = await fixture({serverOptions: {publicServerEnabled: true}});
    const started = performance.now();
    const forms = Array.from({length: MCP_REQUEST_LIMITS.anonymous.concurrency}, () => halfForm(f.base));
    // Keep sending a little data in one form: an idle timeout would never free this slot.
    const trickle = setInterval(() => { if (!forms[0]!.send.destroyed) forms[0]!.send.write("x"); }, 250);
    try {
      let blocked = await f.get("/atlas");
      for (let i = 0; blocked.response.status !== 503 && i < 40; i++) {
        await delay(25);
        blocked = await f.get("/atlas");
      }
      expect(blocked.response.status).toBe(503);
      expect(blocked.response.headers.get("retry-after")).toBe("2");
      expect(blocked.body).toContain(BUSY);
      expect(blocked.body).not.toContain(FORM_NOT_SENT);
      const formRefusal = await f.post("/atlas/findings/P-1001/comments", {csrf:"unfinished"});
      expect(formRefusal.status).toBe(503);
      expect(await formRefusal.text()).toContain(BUSY + " " + FORM_NOT_SENT);
      // No event-stream Accept header: 406 means this reached MCP rather than its admission refusal.
      const connector = await fetch(f.base + "/mcp", {signal: AbortSignal.timeout(2_000)});
      expect(connector.status).toBe(406);
      await connector.arrayBuffer();
      const finished = await Promise.all(forms.map(form => form.result));
      expect(finished).toEqual(Array.from({length: 16}, () => ({status: 408, connection: "close"})));
      expect(performance.now() - started).toBeGreaterThanOrEqual(9_900);
      expect((await f.get("/atlas")).response.status).toBe(200);
    } finally {
      clearInterval(trickle);
      for (const form of forms) form.send.destroy();
      await Promise.allSettled(forms.map(form => form.result));
    }
  }, 25_000);

  it("does not charge Atlas pages to the connector's address bucket, or connector requests to the page bucket", async () => {
    // Exhaust a deterministic connector bucket without using a real provider or clock.
    const rateLimiter = createTokenBucketLimiter({capacity: 1, refillTokensPerMinute: 0, maxKeys: 10, idleTtlMs: 60_000});
    const f = await fixture({serverOptions: {publicServerEnabled: true, rateLimiter}});
    expect((await f.get("/atlas")).response.status).toBe(200);
    const first = await fetch(f.base + "/mcp");
    expect(first.status).toBe(406);
    await first.arrayBuffer();
    expect((await f.get("/atlas")).response.status).toBe(200);
    const limited = await fetch(f.base + "/mcp");
    expect(limited.status).toBe(429);
    await limited.arrayBuffer();
    expect((await f.get("/atlas")).response.status).toBe(200);

    // The independent Atlas bucket uses the real table, not the injected one-token connector limit.
    let page = await f.get("/atlas");
    for (let i = 0; page.response.status === 200 && i < 90; i++) page = await f.get("/atlas");
    expect(page.response.status).toBe(429);
    expect(page.response.headers.get("retry-after")).toBe("1");
    expect(page.body).toContain(SIGNED_OUT);
    expect(page.body).not.toContain(FORM_NOT_SENT);
  }, 20_000);

  it("uses the separate person-facing refusal for signed-in rate limits, including a refused form", async () => {
    const service = new ResearchContributorAccessService({store: new InMemoryResearchContributorAccessStore(), identitySecret: bytes(11)});
    const accountRequestLimiter = createAccountRequestLimiter({now: () => 0, policies: {
      ...MCP_REQUEST_LIMITS, free: {...MCP_REQUEST_LIMITS.free, capacity: 1},
    }});
    const f = await fixture({serverOptions: {publicServerEnabled: true, accountRequestLimiter, researchContributorAccessService: service}});
    const cookie = await f.signIn();
    expect((await f.get("/atlas/account", cookie)).response.status).toBe(200);
    const blocked = await f.get("/atlas/account", cookie);
    expect(blocked.response.status).toBe(429);
    expect(blocked.response.headers.get("retry-after")).toBe("1");
    expect(blocked.body).toContain(SIGNED_IN);
    expect(blocked.body).not.toContain(FORM_NOT_SENT);
    const form = await f.post("/atlas/findings/P-1001/comments", {csrf:"unfinished"}, {cookie});
    expect(form.status).toBe(429);
    expect(await form.text()).toContain(SIGNED_IN + " " + FORM_NOT_SENT);
    expect((await f.get("/atlas")).response.status).toBe(200);
  });

  it("uses the signed-out page message and form note with the standalone address limiter", async () => {
    const rateLimiter = createTokenBucketLimiter({capacity: 1, refillTokensPerMinute: 0, maxKeys: 10, idleTtlMs: 60_000});
    const f = await fixture({rateLimiter});
    expect((await f.get("/atlas")).response.status).toBe(200);
    const refused = await f.post("/atlas/findings/P-1001/comments", {csrf:"unfinished"});
    expect(refused.status).toBe(429);
    expect(await refused.text()).toContain("Too many pages were opened from your connection in a short time. Wait 60 seconds, then reload this page. " + FORM_NOT_SENT);
  });
});

import { expect, it } from "vitest";
import { createYoutubeMcpAuditHandleStore, isYoutubeMcpAuditHandle } from "../apps/research-mcp/src/youtube-mcp-audit-handle-store.js";

const a = { accountKey: "invented-a" }, b = { accountKey: "invented-b" };
const x = { addressBucket: "invented-x" }, y = { addressBucket: "invented-y" };
it("immutable account and bearer pointers; repeated reads do not renew the signed expiry", async () => {
  let time = 100;
  const store = createYoutubeMcpAuditHandleStore({ now: () => time });
  const token = "invented-exact-signed-token";
  const signed = store.remember(token, 200, a)!;
  const bearer = store.remember(token, 200, x)!;
  expect(signed).toMatch(/^ayh1_[A-Za-z0-9_-]{32}$/u);
  expect(bearer).not.toBe(signed);
  expect(isYoutubeMcpAuditHandle(signed)).toBe(true);
  expect(store.resolve(signed, b)).toBeUndefined();
  expect(store.resolve(signed, x)).toBeUndefined();
  expect(await Promise.all([a, a].map(async scope => store.resolve(signed, scope)))).toEqual([token, token]);
  expect(store.resolve(bearer, y)).toBe(token);
  expect(store.resolve(bearer, a)).toBe(token);
  time = 199;
  expect(store.resolve(signed, a)).toBe(token);
  time = 200;
  expect(store.resolve(signed, a)).toBeUndefined();
  expect(store.resolve(bearer, x)).toBeUndefined();
  expect(store.remember(token, 200, a)).toBeUndefined();
  expect(createYoutubeMcpAuditHandleStore().resolve(signed, a)).toBeUndefined();
  expect(store.resolve("ayh1_bad", a)).toBeUndefined();
});

it("charges real bytes and never evicts a different bucket", () => {
  const now = () => 100;
  const store = createYoutubeMcpAuditHandleStore({ now, maxTotalBytes: 420, maxAccountBytes: 300, maxAddressBytes: 150 });
  const token = "q".repeat(90);
  const first = store.remember(token, 500, a)!;
  const second = store.remember(token, 500, b)!;
  expect(first).toBeDefined(); expect(second).toBeDefined();
  expect(store.remember(token, 500, x)).toBeUndefined();
  const third = store.remember(token, 500, a)!;
  expect(third).toBeDefined();
  expect(store.resolve(first, a)).toBeUndefined();
  expect(store.resolve(second, b)).toBe(token);
  expect(store.resolve(third, a)).toBe(token);
  expect(store.remember("q".repeat(65_537), 500, a)).toBeUndefined();
  expect(store.remember("é".repeat(100), 500, x)).toBeUndefined();
});
it("same signed-out bucket may evict only its oldest entry, including when the caller changes addresses", () => {
  const store = createYoutubeMcpAuditHandleStore({ now: () => 100, maxTotalBytes: 400, maxAddressBytes: 220 });
  const token = "q".repeat(70);
  const first = store.remember(token, 500, x)!;
  const second = store.remember(token, 500, y)!;
  const third = store.remember(token, 500, x)!;
  expect(first).toBeDefined(); expect(second).toBeDefined(); expect(third).toBeDefined();
  expect(store.resolve(first, y)).toBeUndefined();
  expect(store.resolve(second, x)).toBe(token);
  expect(store.resolve(third, y)).toBe(token);
});

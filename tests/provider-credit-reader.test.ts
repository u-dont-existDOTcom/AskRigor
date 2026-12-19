import { describe, expect, it, vi } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { readProviderCredits } from "../scripts/read-provider-credits.mjs";

const token = "synthetic-provider-secret-DO-NOT-PRINT";
const env = { ASKRIGOR_CREDIT_READ_OPENALEX_KEY: token, ASKRIGOR_CREDIT_READ_VENICE_KEY: token };
const reset = "2026-12-20T10:20:00.000Z";
const openalex = () => ({ api_key: token, rate_limit: { daily_budget_usd: 1, daily_used_usd: 0.0001,
  daily_remaining_usd: 0.9999, prepaid_balance_usd: 0, resets_at: reset, extra: token } });
const venice = () => ({ data: { accessPermitted: false, balances: { USD: 0, DIEM: 0.125, internal: token },
  nextEpochBegins: reset, apiTier: { id: token }, extra: token } });
const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload),
  { status, headers: { "content-type": "application/json; charset=utf-8" } });
const fake = (payload: unknown, status = 200) => vi.fn(async () => json(payload, status));
const options = (fetcher: ReturnType<typeof fake>) => ({ read: true, env, fetcher });

describe("credential-local provider read", () => {
  it("defaults to no request, no implicit credential fallback, and not zero", async () => {
    const fetcher = fake(openalex());
    expect(await readProviderCredits("openalex", { env, fetcher })).toMatchObject({
      status: "unknown", reason: "read_not_requested", values: null, observedAt: null });
    expect(await readProviderCredits("openalex", { read: true, env: { OPENALEX_API_KEY: token }, fetcher }))
      .toMatchObject({ status: "unknown", reason: "credential_unavailable", values: null });
    expect(await readProviderCredits("venice", { read: true, env: { ASKRIGOR_CREDIT_READ_VENICE_KEY: "bad\nkey" }, fetcher }))
      .toMatchObject({ reason: "credential_invalid" });
    expect(fetcher).not.toHaveBeenCalled();
    await expect(readProviderCredits("__proto__", { read: true, env, fetcher })).rejects.toThrow("Unsupported provider");
  });
  it("makes one exact read, separates prepaid from daily, and excludes key and arbitrary fields", async () => {
    const fetcher = fake(openalex());
    const result = await readProviderCredits("openalex", options(fetcher));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("https://api.openalex.org/rate-limit", expect.objectContaining({
      method: "GET", redirect: "error", cache: "no-store",
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      signal: expect.any(AbortSignal),
    }));
    expect(result).toMatchObject({
      status: "observed", scope: "credential_only_not_runtime_verified", observedAt: expect.any(String),
      values: { dailyBudgetUsd: 1, dailyUsedUsd: 0.0001, dailyRemainingUsd: 0.9999,
        prepaidBalanceUsd: 0, resetsAt: reset },
    });
    expect(Object.keys(result.values!)).toHaveLength(5);
    expect(JSON.stringify(result)).not.toContain(token);
    expect(JSON.stringify(result)).not.toContain("api_key");
  });
  it("preserves the Venice USD and DIEM pools, actual zero, and false access", async () => {
    const fetcher = fake(venice());
    const result = await readProviderCredits("venice", options(fetcher));
    expect(fetcher).toHaveBeenCalledExactlyOnceWith("https://api.venice.ai/api/v1/api_keys/rate_limits",
      expect.objectContaining({ method: "GET", redirect: "error", headers: expect.objectContaining({ Authorization: "Bearer " + token }) }));
    expect(result).toMatchObject({ status: "observed", values: { accessPermitted: false, balanceUsd: 0,
      balanceDiem: 0.125, nextEpochBegins: reset } });
    expect(Object.keys(result.values!)).toHaveLength(4);
    expect(JSON.stringify(result)).not.toContain(token);
  });
  it("does not mistake an anonymous or unrecognized OpenAlex response for the account", async () => {
    for (const data of [{ ...openalex(), api_key: null }, { ...openalex(), api_key: "" }, { records: [] }]) {
      const result = await readProviderCredits("openalex", options(fake(data)));
      expect(result).toMatchObject({ status: "unknown", reason: "unrecognized_response", values: null });
    }
  });
  it("makes missing/invalid amounts unknown individually, does not coerce strings or roll dates", async () => {
    const response = { api_key: token, rate_limit: { daily_budget_usd: 1, daily_used_usd: -1,
      daily_remaining_usd: "0", resets_at: "2026-02-30T10:20:00.000Z" } };
    expect(await readProviderCredits("openalex", options(fake(response)))).toMatchObject({
      status: "partial", values: { dailyBudgetUsd: 1, dailyUsedUsd: null, dailyRemainingUsd: null,
        prepaidBalanceUsd: null, resetsAt: null } });
    expect(await readProviderCredits("venice", options(fake({ data: { balances: { USD: 0, DIEM: null } } }))))
      .toMatchObject({ status: "partial", values: { balanceUsd: 0, balanceDiem: null, accessPermitted: null, nextEpochBegins: null } });
  });
  it("keeps failures unknown, without retry or response/error detail", async () => {
    for (const status of [401, 403, 429, 503, 302]) {
      const fetcher = fake({ error: token }, status);
      const result = await readProviderCredits("venice", options(fetcher));
      expect(result).toMatchObject({ status: "unknown", reason: status === 401 || status === 403 ? "access_denied" : "provider_unavailable",
        observedAt: null, values: null });
      expect(JSON.stringify(result)).not.toContain(token);
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
    const fetcher = vi.fn(async () => { throw new Error(token); });
    const result = await readProviderCredits("openalex", { read: true, env, fetcher });
    expect(result).toMatchObject({ status: "unknown", reason: "read_failed" });
    expect(JSON.stringify(result)).not.toContain(token);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["invalid JSON", () => new Response("{ " + token, { headers: { "content-type": "application/json" } })],
    ["not JSON", () => new Response(token, { headers: { "content-type": "text/html" } })],
    ["too large", () => json({ ...openalex(), huge: "x".repeat(512 * 1024) })],
  ])("rejects %s without printing it", async (_name, response) => {
    const result = await readProviderCredits("openalex", { read: true, env, fetcher: async () => response() });
    expect(result).toMatchObject({ status: "unknown", reason: "read_failed", values: null });
    expect(JSON.stringify(result)).not.toContain(token);
  });
  it("executes the actual CLI dry and no-key paths with no network; invalid syntax cannot trigger a request", () => {
    const script = "scripts/read-provider-credits.mjs";
    const dry = execFileSync(process.execPath, [script, "--provider", "openalex"], { env: {}, encoding: "utf8", timeout: 4_000 });
    expect(JSON.parse(dry)).toMatchObject({ status: "unknown", reason: "read_not_requested" });
    const absent = spawnSync(process.execPath, [script, "--provider", "venice", "--read"], { env: {}, encoding: "utf8", timeout: 4_000 });
    expect(absent.status).toBe(1);
    expect(JSON.parse(absent.stdout)).toMatchObject({ status: "unknown", reason: "credential_unavailable" });
    const invalid = spawnSync(process.execPath, [script, "--provider", "openalex", "--read", token], {
      env: {}, encoding: "utf8", timeout: 4_000 });
    expect(invalid.status).toBe(2);
    expect(invalid.stdout + invalid.stderr).not.toContain(token);
  });
});

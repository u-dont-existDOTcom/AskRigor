import { describe, expect, it, vi } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { main, readProviderCredits } from "../scripts/read-provider-credits.mjs";

const token = "synthetic-provider-secret-DO-NOT-PRINT";
const secondToken = "dummy-venice-test-value";
const env = { ASKRIGOR_CREDIT_READ_OPENALEX_KEY: token, ASKRIGOR_CREDIT_READ_VENICE_KEY: secondToken };
const reset = "2026-12-20T10:20:00.000Z";
const openalex = () => ({ api_key: token, rate_limit: { daily_budget_usd: 1, daily_used_usd: 0.0001,
  daily_remaining_usd: 0.9999, prepaid_balance_usd: 0, resets_at: reset, extra: token } });
const venice = () => ({ data: { accessPermitted: false, balances: { USD: 0, DIEM: 0.125, internal: token },
  nextEpochBegins: reset, apiTier: { id: token }, extra: token } });
const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload),
  { status, headers: { "content-type": "application/json; charset=utf-8" } });
const fake = (payload: unknown, status = 200) => vi.fn(async (_url: string, _init: RequestInit) => json(payload, status));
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
  it("does not interpret strings, numbers or objects as read permission", async () => {
    const fetcher = fake(openalex());
    for (const read of ["false", "true", 1, {}, ["yes"]]) {
      const result = await readProviderCredits("openalex", { env, fetcher, read });
      expect(result).toMatchObject({ status: "unknown", reason: "read_not_requested" });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects non-string providers and never borrows the other provider's key", async () => {
    const fetcher = fake(openalex());
    await expect(readProviderCredits(["openalex"], options(fetcher))).rejects.toThrow("Unsupported provider");
    for (const [provider, only] of [["openalex", { ASKRIGOR_CREDIT_READ_VENICE_KEY: secondToken }],
                                    ["venice", { ASKRIGOR_CREDIT_READ_OPENALEX_KEY: token }]] as const) {
      expect(await readProviderCredits(provider, { read: true, env: only, fetcher })).toMatchObject({
        status: "unknown", reason: "credential_unavailable" });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("checks both visible ends of a masked OpenAlex key without returning them", async () => {
    const good = await readProviderCredits("openalex", options(fake({ ...openalex(), api_key: "syn...INT" })));
    expect(good.status).toBe("observed");
    expect(JSON.stringify(good)).not.toContain("syn...INT");
    for (const api_key of [secondToken, "bad...INT", "syn...bad", "...", "syn...", "syn...INT...junk", "...INT", "s...INT", "syn...T", token + "..." + token]) {
      const r = await readProviderCredits("openalex", options(fake({ ...openalex(), api_key })));
      expect(r).toMatchObject({ status: "unknown", values: null });
      expect(JSON.stringify(r)).not.toContain(api_key);
    }
  });
  it("cancels a non-JSON success body without reading it", async () => {
    const cancel = vi.fn();
    const body = new ReadableStream({ cancel });
    const result = await readProviderCredits("venice", { read: true, env,
      fetcher: async () => new Response(body, { headers: { "content-type": "text/plain" } }) });
    expect(result).toMatchObject({ status: "unknown", reason: "read_failed" });
    expect(cancel).toHaveBeenCalledTimes(1);
  });
  it("does not turn underflow or a rounded unsafe integer into a reported balance", async () => {
    for (const raw of ["1e-400", "-1e-400", "9007199254740993"]) {
      const payload = '{"data":{"balances":{"USD":' + raw + ',"DIEM":0.00}}}';
      const r = await readProviderCredits("venice", { read: true, env,
        fetcher: async () => new Response(payload, { headers: { "content-type": "application/json" } }) });
      expect(r).toMatchObject({ status: "partial", values: { balanceUsd: null, balanceDiem: 0 } });
    }
  });
  it("writes one redacted JSON line and reports success only for a complete read", async () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn()
      .mockResolvedValueOnce(json(venice()))
      .mockResolvedValueOnce(json({ data: { balances: { USD: 0 } } }))
      .mockRejectedValueOnce(new Error(secondToken));
    vi.stubGlobal("fetch", fetcher);
    vi.stubEnv("ASKRIGOR_CREDIT_READ_VENICE_KEY", secondToken);
    try {
      for (const [status, code] of [["observed", 0], ["partial", 1], ["unknown", 1]] as const) {
        out.mockClear();
        expect(await main(["--provider", "venice", "--read"])).toBe(code);
        expect(out).toHaveBeenCalledTimes(1);
        const line = out.mock.calls[0]![0] as string;
        expect(line).not.toContain("\n");
        expect(line).not.toContain(token);
        expect(line).not.toContain(secondToken);
        expect(JSON.parse(line).status).toBe(status);
      }
      expect(fetcher).toHaveBeenCalledTimes(3);
      expect(err).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
      out.mockRestore();
      err.mockRestore();
    }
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
      expect.objectContaining({ method: "GET", redirect: "error", headers: expect.objectContaining({ Authorization: "Bearer " + secondToken }) }));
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
  it.each([
    ["openalex", token],
    ["venice", secondToken],
  ])("keeps every %s HTTP failure unknown and excludes the sent key", async (provider, sentKey) => {
    for (const status of [401, 403, 429, 503, 302]) {
      const fetcher = fake({ error: sentKey }, status);
      const result = await readProviderCredits(provider, options(fetcher));
      expect(result).toMatchObject({ status: "unknown", reason: status === 401 || status === 403 ? "access_denied" : "provider_unavailable",
        observedAt: null, values: null });
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ headers: { Authorization: "Bearer " + sentKey } });
      expect(JSON.stringify(result)).not.toContain(sentKey);
    }
    const fetcher = vi.fn(async () => { throw new Error(sentKey); });
    const result = await readProviderCredits(provider, { read: true, env, fetcher });
    expect(result).toMatchObject({ status: "unknown", reason: "read_failed" });
    expect(JSON.stringify(result)).not.toContain(sentKey);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["openalex", token, { ...openalex(), rate_limit: { extra: token } }],
    ["venice", secondToken, { data: { extra: secondToken, balances: { internal: secondToken } } }],
  ] as const)("refuses an all-null %s projection without a time of observation", async (provider, sentKey, payload) => {
    const result = await readProviderCredits(provider, options(fake(payload)));
    expect(result).toMatchObject({ status: "unknown", reason: "unrecognized_response", observedAt: null, values: null });
    expect(JSON.stringify(result)).not.toContain(sentKey);
  });
  it.each([
    ["openalex", token, '{"api_key":"' + token + '","rate_limit":{"daily_budget_usd":1e400,"daily_used_usd":0e-5}}', { dailyBudgetUsd: null, dailyUsedUsd: 0 }],
    ["venice", secondToken, '{"data":{"balances":{"USD":1e400,"DIEM":0e-5}}}', { balanceUsd: null, balanceDiem: 0 }],
  ] as const)("rejects overflow but preserves an exponent-form zero for %s", async (provider, sentKey, body, values) => {
    const result = await readProviderCredits(provider, { read: true, env,
      fetcher: async () => new Response(body, { headers: { "content-type": "application/json" } }) });
    expect(result).toMatchObject({ status: "partial", values });
    expect(JSON.stringify(result)).not.toContain(sentKey);
  });
  it("requests exactly an eight-second abort deadline", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    try {
      for (const [provider, payload] of [["openalex", openalex()], ["venice", venice()]] as const) {
        timeout.mockClear();
        const fetcher = fake(payload);
        expect((await readProviderCredits(provider, options(fetcher))).status).toBe("observed");
        expect(timeout).toHaveBeenCalledExactlyOnceWith(8_000);
        expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ signal: timeout.mock.results[0]?.value });
      }
    } finally {
      timeout.mockRestore();
    }
  });
  it.each([
    ["openalex", token, openalex(), { api_key: token, rate_limit: { daily_budget_usd: 1, extra: token } }],
    ["venice", secondToken, venice(), { data: { balances: { USD: 0, extra: secondToken } } }],
  ] as const)("never emits the %s credential in complete, partial, malformed and refused results", async (provider, sentKey, complete, partial) => {
    for (const [response, status] of [
      [() => json(complete), "observed"], [() => json(partial), "partial"],
      [() => new Response("{" + sentKey, { headers: { "content-type": "application/json" } }), "unknown"],
      [() => new Response(sentKey, { headers: { "content-type": "text/plain" } }), "unknown"],
      [() => json({ extra: sentKey, huge: "x".repeat(512 * 1024) }), "unknown"],
      [() => json({ extra: sentKey }), "unknown"],
    ] as const) {
      const result = await readProviderCredits(provider, { read: true, env, fetcher: async () => response() });
      expect(result.status).toBe(status);
      expect(JSON.stringify(result)).not.toContain(sentKey);
    }
    for (const args of [
      { read: false, env }, { read: true, env: {} },
      { read: true, env: { ASKRIGOR_CREDIT_READ_OPENALEX_KEY: sentKey + "\n", ASKRIGOR_CREDIT_READ_VENICE_KEY: sentKey + "\n" } },
    ]) {
      const fetcher = vi.fn(async () => json(complete));
      const result = await readProviderCredits(provider, { ...args, fetcher });
      expect(result.status).toBe("unknown");
      expect(JSON.stringify(result)).not.toContain(sentKey);
      expect(fetcher).not.toHaveBeenCalled();
    }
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
  it("executes through a symlinked file and a symlinked folder without ever sending a request", () => {
    const temporary = mkdtempSync(join(tmpdir(), "credit-reader-link-"));
    try {
      const linkedFile = join(temporary, "reader.mjs");
      const linkedFolder = join(temporary, "scripts");
      symlinkSync(resolve("scripts/read-provider-credits.mjs"), linkedFile, "file");
      symlinkSync(resolve("scripts"), linkedFolder, "dir");
      for (const script of [linkedFile, join(linkedFolder, "read-provider-credits.mjs")]) {
        for (const args of [["--provider", "openalex"], ["--provider", "openalex", "--read"], ["--nonsense"]]) {
          const run = spawnSync(process.execPath, [script, ...args], { env: {}, encoding: "utf8", timeout: 4_000 });
          if (args[0] === "--nonsense") {
            expect(run.status).toBe(2);
            expect(run.stdout).toBe("");
            expect(run.stderr).toContain("Usage:");
          } else {
            const read = args.length === 3;
            expect(run.status).toBe(read ? 1 : 0);
            expect(run.stderr).toBe("");
            const lines = run.stdout.trim().split("\n");
            expect(lines).toHaveLength(1);
            expect(JSON.parse(lines[0]!)).toMatchObject({
              status: "unknown", reason: read ? "credential_unavailable" : "read_not_requested", values: null
            });
          }
        }
      }
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  });

});

import { describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { main, readProviderCredits } from "../scripts/read-provider-credits.mjs";

const secret = "synthetic-unread-credential";
const providers = ["openalex", "venice"] as const;
const unknown = { status: "unknown", reason: "read_not_requested",
  scope: "credential_only_not_runtime_verified", observedAt: null, values: null };

describe("provider balance reporting without a read", () => {
  it.each(providers)("keeps %s unknown, even with credentials present, without inspecting them", async provider => {
    const fetcher = vi.fn(() => { throw new Error("network forbidden"); });
    const env = new Proxy({}, { get() { throw new Error("credential access forbidden"); } });
    const options = { env, fetcher };
    const report = await readProviderCredits(provider, options);
    expect(report).toMatchObject({ provider, ...unknown });
    expect(Number.isNaN(Date.parse(report.checkedAt))).toBe(false);
    expect(JSON.stringify(report)).not.toContain(secret);
    for (const read of ["true", "false", 1, {}]) {
      expect(await readProviderCredits(provider, { ...options, read })).toMatchObject(unknown);
    }
    await expect(readProviderCredits(provider, { ...options, read: true })).rejects.toThrow("not enabled");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not coerce provider values or enable live command flags", async () => {
    for (const provider of ["__proto__", "constructor", ["openalex"], null]) {
      await expect(readProviderCredits(provider)).rejects.toThrow("Unsupported provider");
    }
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn(() => { throw new Error("network forbidden"); });
    vi.stubGlobal("fetch", fetcher);
    try {
      for (const provider of providers) {
        expect(await main(["--provider", provider, "--read"])).toBe(2);
        expect(await main(["--provider", provider])).toBe(0);
      }
      expect(await main(["--provider", "unknown"])).toBe(2);
      expect(out.mock.calls.map(([line]) => JSON.parse(line))).toMatchObject(providers.map(provider => ({ provider, ...unknown })));
      expect(err).toHaveBeenCalledTimes(3);
      expect(fetcher).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      out.mockRestore();
      err.mockRestore();
    }
  });

  it("the actual dry CLI works directly and through file and directory symlinks; --read is rejected", () => {
    const script = resolve("scripts/read-provider-credits.mjs");
    const directory = mkdtempSync(join(tmpdir(), "askrigor-offline-credit-"));
    try {
      const link = join(directory, "credit.mjs");
      const folder = join(directory, "repo");
      symlinkSync(script, link);
      symlinkSync(resolve("."), folder, "dir");
      for (const path of [script, link, join(folder, "scripts/read-provider-credits.mjs")]) {
        for (const provider of providers) {
          const env = { ASKRIGOR_CREDIT_READ_OPENALEX_KEY: secret, ASKRIGOR_CREDIT_READ_VENICE_KEY: secret };
          const dry = spawnSync(process.execPath, [path, "--provider", provider], { env, encoding: "utf8" });
          expect(dry.status).toBe(0);
          expect(dry.stderr).toBe("");
          expect(dry.stdout.trim().split("\n")).toHaveLength(1);
          expect(JSON.parse(dry.stdout)).toMatchObject({ provider, ...unknown });
          const denied = spawnSync(process.execPath, [path, "--provider", provider, "--read"], { env, encoding: "utf8" });
          expect(denied.status).toBe(2);
          expect(denied.stdout).toBe("");
          expect(denied.stderr).toContain("offline only");
          expect(dry.stdout + dry.stderr + denied.stderr).not.toContain(secret);
        }
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

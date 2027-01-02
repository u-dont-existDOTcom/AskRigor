import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { ownerCreditRowsFromEnv } from "../apps/research-mcp/src/atlas/credit-monitor.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseOpenAlexCreditSnapshot, readOpenAlexCreditSnapshot } from "../apps/research-mcp/src/atlas/openalex-credit-snapshot.js";

const now = Date.parse("2026-12-28T12:00:00Z");
const fixture = { schema_version: 1, provider: "openalex",
  observed_at: "2026-12-28T11:55:00Z", reset_at: "2026-12-29T00:00:00Z",
  daily_limit_usd: 1, daily_used_usd: 0.32, daily_remaining_usd: 0.68, prepaid_remaining_usd: 2,
  api_key: "never-return-this" };
describe("operator OpenAlex credit snapshot", () => {
  it("projects only the sanitized fresh provider amounts, not a customer balance", () => {
    const s = parseOpenAlexCreditSnapshot(JSON.stringify(fixture), now);
    expect(s?.daily_remaining_usd).toBe(0.68);
    expect(s?.prepaid_remaining_usd).toBe(2);
    expect(JSON.stringify(s)).not.toContain("never-return-this");
  });
  it("fails closed on invalid, old, future or reset snapshots and nonsensical amounts", () => {
    for (const x of [
      { provider: "other" }, { schema_version: 2 }, { daily_used_usd: -0.1 },
      { daily_remaining_usd: 1.2 }, { daily_remaining_usd: 0.05 },
      { prepaid_remaining_usd: "2" }, { observed_at: "2026-12-28T11:30:00Z" },
      { observed_at: "2026-12-28T12:01:00Z" }, { reset_at: "2026-12-28T11:59:59Z" },
    ]) expect(parseOpenAlexCreditSnapshot(JSON.stringify({ ...fixture, ...x }), now)).toBeNull();
    expect(parseOpenAlexCreditSnapshot("{", now)).toBeNull();
  });
  it("keeps a valid daily quota visible when the producer reports no prepaid amount", () => {
    const partial = { ...fixture, prepaid_remaining_usd: null };
    expect(parseOpenAlexCreditSnapshot(JSON.stringify(partial), now)?.prepaid_remaining_usd).toBeNull();
    const dir = mkdtempSync(join(tmpdir(), "meter-null-"));
    try {
      const path = join(dir, "openalex.json");
      const time = Date.now();
      writeFileSync(path, JSON.stringify({ ...partial, observed_at: new Date(time - 1_000).toISOString(),
        reset_at: new Date(time + 60_000).toISOString() }));
      const model = { on: false, dailyCapUsd: null, usedUsd: null };
      const row = ownerCreditRowsFromEnv({
        gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null, meaningJudge: model,
        researchPlanner: model, researchReviewer: model, youtube: false, ownerLibrary: false, redditReader: false,
      }, { ASKRIGOR_OPENALEX_CREDIT_SNAPSHOT_PATH: path }).find(r => r.id === "credit-openalex");
      expect(row?.forYou).toContain("$0.68 remaining");
      expect(row?.forYou).toContain("Prepaid remaining: unknown");
      expect(row?.forYou).not.toContain("never-return-this");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it("reads a bounded regular file, declines absent, oversized, relative and symlink inputs", () => {
    const dir = mkdtempSync(join(tmpdir(), "openalex-credit-test-"));
    try {
      const path = join(dir, "meter.json"), link = join(dir, "link.json");
      writeFileSync(path, JSON.stringify(fixture)); symlinkSync(path, link);
      expect(readOpenAlexCreditSnapshot(path, now)?.daily_used_usd).toBe(0.32);
      expect(readOpenAlexCreditSnapshot(link, now)).toBeNull();
      expect(readOpenAlexCreditSnapshot("meter.json", now)).toBeNull();
      expect(readOpenAlexCreditSnapshot(undefined, now)).toBeNull();
      writeFileSync(path, "x".repeat(4097));
      expect(readOpenAlexCreditSnapshot(path, now)).toBeNull();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

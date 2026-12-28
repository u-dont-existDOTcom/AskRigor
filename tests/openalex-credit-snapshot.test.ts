import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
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

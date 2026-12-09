import { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  PostgresAtlasPageSource, PostgresEvidenceRepository, PostgresHeldYouTubeFindingsStore, PostgresPublicGapIntakeStore,
  PostgresResearchContributionReviewStore, PostgresResearchContributorAccessStore, PostgresResearchDossierEraser,
} from "../packages/evidence-repository/src/index.js";

import { evidencePoolConfig } from "../packages/evidence-repository/src/postgres.js";

// 24 Nov 2026: PostgreSQL compiled the stored-plans catalog on every call, and the first call after a quiet hour passed
// the statement limit (nine timeouts in two days).
describe("the evidence repository's connections", () => {
  it("run without just-in-time compilation, with the limits they were given", () => {
    expect(evidencePoolConfig({ connectionString: "postgres://reader@db/askrigor", schema: "living_evidence", ssl: false,
      connectionTimeoutMillis: 1_500, queryTimeoutMillis: 1_600, statementTimeoutMillis: 1_700 })).toEqual({
      connectionString: "postgres://reader@db/askrigor", ssl: false, connectionTimeoutMillis: 1_500,
      query_timeout: 1_600, statement_timeout: 1_700, options: "-c jit=off",
    });
  });
});

describe("idle PostgreSQL errors in the HTTP server", () => {
  it("handles every runtime pool and reports only its fixed purpose, once a minute per purpose", async () => {
    // Observe each real Pool as its store creates it. No test connection or database is needed to emit an idle error.
    const subscribe = vi.spyOn(Pool.prototype, "on");
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const options = { connectionString: "postgres://private-user:private-password@private-host/database", schema: "test" };
    const stores = [
      ["atlas", PostgresAtlasPageSource], ["evidence", PostgresEvidenceRepository],
      ["held_youtube_findings", PostgresHeldYouTubeFindingsStore], ["public_gap_intake", PostgresPublicGapIntakeStore],
      ["research_access", PostgresResearchContributorAccessStore], ["contribution_review", PostgresResearchContributionReviewStore],
      ["dossier_erasure", PostgresResearchDossierEraser],
    ] as const;
    const error = Object.assign(new Error("private connection and research text"), {
      code: "57P01", detail: "private account", query: "private query",
    });
    const pools: Pool[] = [];
    const clock = vi.spyOn(performance, "now").mockReturnValue(100_000);
    try {
      for (const [purpose, Store] of stores) {
        subscribe.mockClear();
        new Store(options);
        const subscriptions = subscribe.mock.calls.flatMap(([name], index) => name === "error" ? [subscribe.mock.contexts[index]!] : []);
        expect(subscriptions, purpose).toHaveLength(1);
        const pool = subscriptions[0]!;
        pools.push(pool);
        pool.emit("error", error, options);
        pool.emit("error", error, options);
        expect(log.mock.lastCall).toEqual([JSON.stringify({ event: "askrigor_postgres_idle_connection_error", pool: purpose })]);
      }
      expect(log).toHaveBeenCalledTimes(stores.length);
      clock.mockReturnValue(160_001);
      pools[0]!.emit("error", error, options);
      expect(log).toHaveBeenCalledTimes(stores.length + 1);
      expect(log.mock.lastCall).toEqual([JSON.stringify({ event: "askrigor_postgres_idle_connection_error", pool: "atlas" })]);
    } finally {
      clock.mockRestore();
      subscribe.mockRestore();
      log.mockRestore();
      await Promise.all(pools.map(pool => pool.end()));
    }
  });
});

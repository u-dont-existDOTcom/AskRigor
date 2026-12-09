import { EventEmitter } from "node:events";
import { type Client, Pool, type PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  PostgresAtlasPageSource, PostgresEvidenceRepository, PostgresHeldYouTubeFindingsStore, PostgresPublicGapIntakeStore,
  PostgresResearchContributionReviewStore, PostgresResearchContributorAccessStore, PostgresResearchDossierEraser,
  PostgresResearchContributionPromotionRunner, PostgresSyntheticCommunityRepository,
} from "../packages/evidence-repository/src/index.js";

import { createRuntimePostgresPool } from "../packages/evidence-repository/src/runtime-postgres-pool.js";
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

describe("PostgreSQL connection errors", () => {
  it("handles every runtime pool and reports only its fixed purpose, once a minute per purpose", async () => {
    // Observe each real Pool as its store creates it. No test connection or database is needed to emit an idle error.
    const subscribe = vi.spyOn(Pool.prototype, "on");
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const options = { connectionString: "postgres://private-user:private-password@private-host/database", schema: "test" };
    const stores = [
      ["atlas", () => new PostgresAtlasPageSource(options)], ["evidence", () => new PostgresEvidenceRepository(options)],
      ["held_youtube_findings", () => new PostgresHeldYouTubeFindingsStore(options)],
      ["public_gap_intake", () => new PostgresPublicGapIntakeStore(options)],
      ["research_access", () => new PostgresResearchContributorAccessStore(options)],
      ["contribution_review", () => new PostgresResearchContributionReviewStore(options)],
      ["dossier_erasure", () => new PostgresResearchDossierEraser(options)],
      ["community", () => new PostgresSyntheticCommunityRepository(options)],
      ["contribution_promotion", () => new PostgresResearchContributionPromotionRunner(options, {
        contribute: vi.fn(), contributeFrontier: vi.fn(), contributeTopicLink: vi.fn(),
      })],
    ] as const;
    const error = Object.assign(new Error("private connection and research text"), {
      code: "57P01", detail: "private account", query: "private query",
    });
    const pools: Pool[] = [];
    const clock = vi.spyOn(performance, "now").mockReturnValue(100_000);
    try {
      for (const [purpose, create] of stores) {
        subscribe.mockClear();
        create();
        const subscriptions = subscribe.mock.calls.flatMap(([name], index) => name === "error" ? [subscribe.mock.contexts[index]!] : []);
        expect(subscriptions, purpose).toHaveLength(1);
        expect(subscribe.mock.calls.filter(([name]) => name === "connect"), purpose).toHaveLength(1);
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

  it("classifies checked-out and idle errors through pool reuse and preserves the caller's query failure", async () => {
    // Exercise pg-pool's real checkout and release events. Only the database socket is replaced.
    class LocalClient extends EventEmitter {
      _queryable = true;
      connect(ready: () => void) { ready(); }
      end(done: () => void) { done(); }
      query() { /* The test ends this connection before PostgreSQL replies. */ }
    }
    const pool = createRuntimePostgresPool({ max: 1, Client: LocalClient as unknown as typeof Client }, "evidence");
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const clock = vi.spyOn(performance, "now").mockReturnValue(250_000);
    const error = Object.assign(new Error("private connection and research text"), { code: "57P01", detail: "private account" });
    const checkedOut = JSON.stringify({ event: "askrigor_postgres_checked_out_connection_error", pool: "evidence" });
    const idle = JSON.stringify({ event: "askrigor_postgres_idle_connection_error", pool: "evidence" });
    let held: PoolClient | undefined;
    try {
      held = await pool.connect();
      const physical = held;
      const listenerCount = held.listenerCount("error");
      for (let i = 0; i < 12; i++) {
        held.release();
        held = await pool.connect();
        expect(held).toBe(physical);
        expect(held.listenerCount("error")).toBe(listenerCount);
      }
      held.emit("error", error);
      held.emit("error", error);
      expect(log.mock.calls).toEqual([[checkedOut]]);
      held.release();
      held = undefined;
      physical.emit("error", error);
      expect(pool.totalCount).toBe(0);
      expect(log.mock.calls).toEqual([[checkedOut], [idle]]);

      // pg-pool also listens for errors during pool.query. It must still release the client and reject this call.
      clock.mockReturnValue(310_001);
      pool.once("acquire", (client) => queueMicrotask(() => client.emit("error", error)));
      await expect(pool.query("SELECT 1")).rejects.toBe(error);
      expect(pool.totalCount).toBe(0);
      expect(log.mock.calls).toEqual([[checkedOut], [idle], [checkedOut]]);
    } finally {
      held?.release(true);
      await pool.end();
      log.mockRestore();
      clock.mockRestore();
    }
  });
});

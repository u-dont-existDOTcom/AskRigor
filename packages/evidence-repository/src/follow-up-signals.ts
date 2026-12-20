import type { Pool } from "pg";

import { RESEARCH_USE_NOTICE_CHANGES } from "./research-use-notice-changes.js";

// Stable wire names and database codes. A signal is an observation, never a vote for a rule.
// No topic, user key, timestamps, question, answer, example, or caller-selected string in the table.
export const FOLLOW_UP_GAPS = {
  measurement: 1, comparison: 2, denominator: 3, selection: 4, timing: 5, causality: 6,
  coverage: 7, interpretation: 8, conflicting_sources: 9, counterexample: 10, explanation: 11, other: 12,
} as const;
export const FOLLOW_UP_EFFECTS = {
  conclusion: 1, confidence: 2, evidence: 3, understanding: 4, correction: 5,
} as const;

export interface FollowUpSignal {
  gap: keyof typeof FOLLOW_UP_GAPS;
  effect: keyof typeof FOLLOW_UP_EFFECTS;
}

export interface FollowUpSignalStore {
  record(accountKey: string, signal: FollowUpSignal): Promise<boolean>;
}

export class PostgresFollowUpSignalStore implements FollowUpSignalStore {
  constructor(private readonly pool: Pick<Pool, "query">, private readonly schema = "living_evidence") {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_SCHEMA");
  }

  async record(accountKey: string, signal: FollowUpSignal): Promise<boolean> {
    if (!Object.hasOwn(FOLLOW_UP_GAPS, signal.gap) || !Object.hasOwn(FOLLOW_UP_EFFECTS, signal.effect)) return false;
    // Only the current notice and any predecessors connected by wording-only revisions.
    const notices = RESEARCH_USE_NOTICE_CHANGES.slice(RESEARCH_USE_NOTICE_CHANGES.findLastIndex(x => x.material))
      .map(x => x.version);
    // Serialize with opt-out or revocation. If either wins, the SELECT produces no row to upsert.
    const result = await this.pool.query(
      `WITH eligible AS (
         SELECT 1 FROM ${this.schema}.research_use_accounts
         WHERE account_key = $1 AND status = 'ACTIVE' AND mode = 'FREE_CONTRIBUTOR'
           AND conversation_learning IS TRUE AND notice_version = ANY($2::text[])
         FOR UPDATE
       )
       INSERT INTO ${this.schema}.follow_up_signals AS totals (gap, effect)
       SELECT $3::smallint, $4::smallint FROM eligible
       ON CONFLICT (gap, effect) DO UPDATE SET observations = totals.observations + 1`,
      [accountKey, notices, FOLLOW_UP_GAPS[signal.gap], FOLLOW_UP_EFFECTS[signal.effect]],
    );
    return result.rowCount === 1;
  }
}

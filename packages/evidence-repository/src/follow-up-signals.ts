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

export interface FollowUpLesson {
  lesson: string;
  example: string;
  skip: string;
}

export interface FollowUpSignal {
  gap: keyof typeof FOLLOW_UP_GAPS;
  effect: keyof typeof FOLLOW_UP_EFFECTS;
  candidate?: FollowUpLesson;
}

export interface FollowUpSignalStore {
  record(accountKey: string, signal: FollowUpSignal): Promise<boolean | "lesson">;
}

export class PostgresFollowUpSignalStore implements FollowUpSignalStore {
  constructor(private readonly pool: Pick<Pool, "query">, private readonly schema = "living_evidence") {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_SCHEMA");
  }

  async record(accountKey: string, signal: FollowUpSignal): Promise<boolean | "lesson"> {
    if (!Object.hasOwn(FOLLOW_UP_GAPS, signal.gap) || !Object.hasOwn(FOLLOW_UP_EFFECTS, signal.effect)) return false;
    // Only the current notice and any predecessors connected by wording-only revisions.
    const notices = RESEARCH_USE_NOTICE_CHANGES.slice(RESEARCH_USE_NOTICE_CHANGES.findLastIndex(x => x.material))
      .map(x => x.version);
    // Serialize with opt-out or revocation. If either wins, the SELECT produces no row to upsert.
    const candidate = signal.candidate;
    const result = await this.pool.query<{ saved: boolean }>(
      `WITH eligible AS (
         SELECT research_privacy FROM ${this.schema}.research_use_accounts
         WHERE account_key = $1 AND status = 'ACTIVE' AND mode = 'FREE_CONTRIBUTOR'
           AND conversation_learning IS TRUE AND notice_version = ANY($2::text[])
         FOR UPDATE
       ), counted AS (
         INSERT INTO ${this.schema}.follow_up_signals AS totals (gap, effect)
         SELECT $3::smallint, $4::smallint FROM eligible
         ON CONFLICT (gap, effect) DO UPDATE SET observations = totals.observations + 1
         RETURNING gap, effect
       ), saved AS (
         INSERT INTO ${this.schema}.follow_up_lessons AS suggestions (gap, effect, lesson, example, skip_case)
         SELECT gap, effect, $5::text, $6::text, $7::text FROM counted CROSS JOIN eligible
         WHERE $5::text IS NOT NULL AND research_privacy IN ('balanced', 'personalized')
         ON CONFLICT (gap, effect, lesson, example, skip_case) DO UPDATE SET observations = suggestions.observations + 1
         RETURNING 1
       )
       SELECT EXISTS (SELECT FROM saved) AS saved FROM counted`,
      [accountKey, notices, FOLLOW_UP_GAPS[signal.gap], FOLLOW_UP_EFFECTS[signal.effect],
        candidate?.lesson ?? null, candidate?.example ?? null, candidate?.skip ?? null],
    );
    if (result.rowCount !== 1) return false;
    return result.rows[0]?.saved ? "lesson" : true;
  }
}

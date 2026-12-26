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

export const FOLLOW_UP_REASONS = {
  no_rule: 1, not_selected: 2, not_received: 3, not_followed: 4, unknown: 5,
} as const;
export type FollowUpReason = keyof typeof FOLLOW_UP_REASONS;

export function validFollowUpRule(rule: unknown, reason: unknown, names: ReadonlySet<string>):
  { rule: string; reason: FollowUpReason } | undefined {
  if (typeof rule !== "string" || typeof reason !== "string" || !Object.hasOwn(FOLLOW_UP_REASONS, reason)) return;
  if (rule === "no_rule" ? reason !== "no_rule" && reason !== "unknown" : reason === "no_rule" || !names.has(rule)) return;
  return { rule, reason: reason as FollowUpReason };
}

export interface FollowUpSignal {
  gap: keyof typeof FOLLOW_UP_GAPS;
  effect: keyof typeof FOLLOW_UP_EFFECTS;
  rule?: string;
  reason?: FollowUpReason;
}

export interface FollowUpSignalStore {
  record(accountKey: string, signal: FollowUpSignal): Promise<boolean | "rule_detail">;
}

export class PostgresFollowUpSignalStore implements FollowUpSignalStore {
  constructor(private readonly pool: Pick<Pool, "query">, private readonly schema = "living_evidence",
    private readonly ruleNames?: () => Promise<ReadonlySet<string>>) {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_SCHEMA");
  }

  async record(accountKey: string, signal: FollowUpSignal): Promise<boolean | "rule_detail"> {
    if (!Object.hasOwn(FOLLOW_UP_GAPS, signal.gap) || !Object.hasOwn(FOLLOW_UP_EFFECTS, signal.effect)) return false;
    // Only the current notice and any predecessors connected by wording-only revisions.
    const notices = RESEARCH_USE_NOTICE_CHANGES.slice(RESEARCH_USE_NOTICE_CHANGES.findLastIndex(x => x.material))
      .map(x => x.version);
    // Serialize with opt-out or revocation. If either wins, the SELECT produces no row to upsert.
    // Validate again at the database boundary; only the server's live protocol can authorize a name.
    const names = signal.rule !== undefined && this.ruleNames
      ? await this.ruleNames().catch(() => undefined) : undefined;
    const detail = names ? validFollowUpRule(signal.rule, signal.reason, names) : undefined;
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
         INSERT INTO ${this.schema}.follow_up_rule_details AS details (gap, effect, rule_name, reason)
         SELECT gap, effect, $5::text, $6::smallint FROM counted CROSS JOIN eligible
         WHERE $5::text IS NOT NULL AND research_privacy IN ('balanced', 'personalized')
         ON CONFLICT (gap, effect, rule_name, reason) DO UPDATE SET observations = details.observations + 1
         RETURNING 1
       )
       SELECT EXISTS (SELECT FROM saved) AS saved FROM counted`,
      [accountKey, notices, FOLLOW_UP_GAPS[signal.gap], FOLLOW_UP_EFFECTS[signal.effect],
        detail?.rule ?? null, detail ? FOLLOW_UP_REASONS[detail.reason] : null],
    );
    if (result.rowCount !== 1) return false;
    return result.rows[0]?.saved ? "rule_detail" : true;
  }
}

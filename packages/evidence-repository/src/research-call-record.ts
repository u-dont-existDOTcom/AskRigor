import type { Pool } from "pg";
import type { ResearchLogRoute } from "./research-error-log.js";

export const RESEARCH_CALL_RECORD_RETENTION_DAYS = 7 as const;
export const RESEARCH_CALL_RECORD_RETENTION_MS = RESEARCH_CALL_RECORD_RETENTION_DAYS * 24 * 60 * 60 * 1_000;

export const RESEARCH_PLAN_DECISIONS = ["ask", "go_on"] as const;
export type ResearchPlanDecision = (typeof RESEARCH_PLAN_DECISIONS)[number];
/** The lanes AskRigor's own plan gives a question (owner answer 302), as register_plain_answer's result names them. */
export const RESEARCH_PLAN_LANES = ["research", "light", "aside"] as const;
export type ResearchPlanLane = (typeof RESEARCH_PLAN_LANES)[number];

export interface ResearchCallRecordEntry {
  accountKey: string;
  receivedAt: Date;
  tool: string;
  action: string | null;
  route: ResearchLogRoute;
  chatgpt: boolean;
  outcome: "answered" | "refused" | "failed";
  code: string | null;
  durationMs: number;
  /**
   * Owner answer 289a: for an answered manage_research_access call with action plan_research only, the decision
   * AskRigor's own result made (researchMenu.next), never anything the person or the AI wrote; absent otherwise.
   */
  planNext?: ResearchPlanDecision;
  /**
   * planNext's twin (migration 0035): for an answered manage_research_access call with action register_plain_answer
   * only, the lane AskRigor's own plan gave it (research_plan.lane), never anything the person or the AI wrote; absent
   * otherwise, and absent when AskRigor's own plan was not made.
   */
  planLane?: ResearchPlanLane;
}

const RECENT_INSPECT_MS = 60 * 60 * 1_000;

export interface ResearchCallRecordStore {
  record(entry: ResearchCallRecordEntry): Promise<void>;
  /**
   * The account's newest 500 calls of the last 7 days, newest first; with before, only those received before it, so a
   * listing can page by time while new calls, the listing's own included, are recorded (the review of 12 Nov 2026).
   */
  list(accountKey: string, now: Date, before?: Date): Promise<ResearchCallRecordEntry[]>;
  hasRecentInspect(accountKey: string, now: Date): Promise<boolean>;
  sweep(now: Date): Promise<number>;
}

const cutoff = (now: Date): Date => new Date(now.getTime() - RESEARCH_CALL_RECORD_RETENTION_MS);

/**
 * The decision kept only on a plan_research row, and only as one of its two fixed values (owner answer 289a); anything
 * else is dropped, as the table's check would refuse it.
 */
function planNextOf(entry: ResearchCallRecordEntry): ResearchPlanDecision | undefined {
  return entry.tool === "manage_research_access" && entry.action === "plan_research" &&
    RESEARCH_PLAN_DECISIONS.includes(entry.planNext as ResearchPlanDecision) ? entry.planNext : undefined;
}

/** The lane kept only on a register_plain_answer row, and only as one of its three fixed values, as planNextOf. */
function planLaneOf(entry: ResearchCallRecordEntry): ResearchPlanLane | undefined {
  return entry.tool === "manage_research_access" && entry.action === "register_plain_answer" &&
    RESEARCH_PLAN_LANES.includes(entry.planLane as ResearchPlanLane) ? entry.planLane : undefined;
}

/** Copy only the disclosed fields, including when a caller supplies an object with extra properties. */
function copy(entry: ResearchCallRecordEntry): ResearchCallRecordEntry {
  const planNext = planNextOf(entry);
  const planLane = planLaneOf(entry);
  return {
    accountKey: entry.accountKey, receivedAt: new Date(entry.receivedAt), tool: entry.tool,
    action: entry.action, route: entry.route, chatgpt: entry.chatgpt, outcome: entry.outcome,
    code: entry.code, durationMs: entry.durationMs, ...(planNext === undefined ? {} : { planNext }),
    ...(planLane === undefined ? {} : { planLane }),
  };
}

export class InMemoryResearchCallRecordStore implements ResearchCallRecordStore {
  private entries: ResearchCallRecordEntry[] = [];

  async record(entry: ResearchCallRecordEntry): Promise<void> {
    const before = cutoff(entry.receivedAt);
    this.entries = this.entries.filter((row) => row.accountKey !== entry.accountKey || row.receivedAt >= before);
    // Stable sorting by receivedAt then leaves equal timestamps in newest insertion order.
    this.entries.unshift(copy(entry));
  }

  async list(accountKey: string, now: Date, before?: Date): Promise<ResearchCallRecordEntry[]> {
    const oldest = cutoff(now);
    return this.entries.filter((row) => row.accountKey === accountKey && row.receivedAt > oldest &&
      (before === undefined || row.receivedAt < before))
      .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime()).slice(0, 500).map(copy);
  }

  async hasRecentInspect(accountKey: string, now: Date): Promise<boolean> {
    const since = new Date(now.getTime() - RECENT_INSPECT_MS);
    return this.entries.some((row) => row.accountKey === accountKey && row.receivedAt > since &&
      row.receivedAt <= now && row.tool === "manage_research_access" && row.action === "inspect");
  }

  async sweep(now: Date): Promise<number> {
    const count = this.entries.length;
    const before = cutoff(now);
    this.entries = this.entries.filter((row) => row.receivedAt >= before);
    return count - this.entries.length;
  }
}

/** Borrows the research-access pool; its owner remains responsible for closing it. */
export class PostgresResearchCallRecordStore implements ResearchCallRecordStore {
  private readonly table: string;

  constructor(private readonly pool: Pool, schema = "living_evidence",
    private readonly reads: Pool = pool) {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_SCHEMA");
    this.table = `${schema}.research_call_record`;
  }

  async record(entry: ResearchCallRecordEntry): Promise<void> {
    await this.pool.query(`DELETE FROM ${this.table} WHERE account_key = $1 AND received_at < $2`,
      [entry.accountKey, cutoff(entry.receivedAt)]);
    await this.pool.query(`INSERT INTO ${this.table}
      (account_key, received_at, tool, action, route, chatgpt, outcome, code, duration_ms, plan_next, plan_lane)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [entry.accountKey, entry.receivedAt, entry.tool, entry.action, entry.route, entry.chatgpt,
      entry.outcome, entry.code, entry.durationMs, planNextOf(entry) ?? null, planLaneOf(entry) ?? null]);
  }

  async list(accountKey: string, now: Date, before?: Date): Promise<ResearchCallRecordEntry[]> {
    const result = await this.reads.query<{
      account_key: string; received_at: Date; tool: string; action: string | null;
      route: ResearchCallRecordEntry["route"]; chatgpt: boolean; outcome: ResearchCallRecordEntry["outcome"];
      code: string | null; duration_ms: number; plan_next: ResearchPlanDecision | null;
      plan_lane: ResearchPlanLane | null;
    }>(`SELECT account_key, received_at, tool, action, route, chatgpt, outcome, code, duration_ms, plan_next, plan_lane
      FROM ${this.table} WHERE account_key = $1 AND received_at > $2 AND ($3::timestamptz IS NULL OR received_at < $3)
      ORDER BY received_at DESC, insertion_id DESC LIMIT 500`,
    [accountKey, cutoff(now), before ?? null]);
    return result.rows.map((row) => ({ accountKey: row.account_key, receivedAt: row.received_at,
      tool: row.tool, action: row.action, route: row.route, chatgpt: row.chatgpt, outcome: row.outcome,
      code: row.code, durationMs: row.duration_ms, ...(row.plan_next === null ? {} : { planNext: row.plan_next }),
      ...(row.plan_lane === null ? {} : { planLane: row.plan_lane }) }));
  }

  async hasRecentInspect(accountKey: string, now: Date): Promise<boolean> {
    const since = new Date(now.getTime() - RECENT_INSPECT_MS);
    const result = await this.reads.query<{ found: boolean }>(`SELECT EXISTS (SELECT 1 FROM ${this.table}
      WHERE account_key = $1 AND received_at > $2 AND received_at <= $3
        AND tool = 'manage_research_access' AND action = 'inspect') AS found`, [accountKey, since, now]);
    return result.rows[0]!.found;
  }

  async sweep(now: Date): Promise<number> {
    const result = await this.pool.query(`DELETE FROM ${this.table} WHERE received_at < $1`, [cutoff(now)]);
    return result.rowCount ?? 0;
  }
}

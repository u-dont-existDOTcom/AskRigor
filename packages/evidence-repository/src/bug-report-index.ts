import type { Pool, PoolClient } from "pg";
import { sha256 } from "./hash.js";

export interface PublicIssueMarker {
  issueNumber: number;
  titleDigest: string;
  declaredBug: boolean;
}

export interface BugIndexItem {
  issueNumber: number;
  checkedTitle: string | null;
  priority: number | null;
  fixFor: number | null;
  votes: number;
  voted: boolean;
}

export type BugIndexChange =
  | { kind: "vote"; issue: number; voter: string; voted: boolean }
  | { kind: "priority"; issue: number; priority: number | null }
  | { kind: "review"; issue: number; title: string | null; fixFor: number | null }
  | { kind: "withdraw"; issue: number };

export interface BugVoteSession {
  participantKey: string;
  signedInAt: string;
}

export interface BugReportIndexStore {
  checkedAt(): Promise<Date | null>;
  trackedIssueNumbers(): Promise<number[]>;
  refresh(issues: readonly PublicIssueMarker[], checkedAt: Date, removed: readonly number[]): Promise<void>;
  list(voter: string): Promise<BugIndexItem[]>;
  change(change: BugIndexChange, freshSince: Date, session?: BugVoteSession): Promise<"saved" | "not_found" | "stale" | "session_ended">;
}

const isReport = (alias: "issue" | "parent") => `${alias}.fix_for IS NULL AND
  (${alias}.declared_bug OR ${alias}.confirmed_bug)`;

/** Uses the research-access pool without exposing its other stores to the bug index. */
export class PostgresBugReportIndexStore implements BugReportIndexStore {
  private readonly issues: string;
  private readonly votes: string;
  private readonly snapshot: string;
  private readonly withdrawals: string;

  constructor(private readonly pool: Pool, private readonly schema: string) {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_SCHEMA");
    this.issues = `${schema}.bug_index_issues`;
    this.votes = `${schema}.bug_index_votes`;
    this.snapshot = `${schema}.bug_index_snapshot`;
    this.withdrawals = `${schema}.bug_index_withdrawals`;
  }

  async checkedAt(): Promise<Date | null> {
    const result = await this.pool.query<{ checked_at: Date | null }>(
      `SELECT checked_at FROM ${this.snapshot} WHERE singleton`,
    );
    return result.rows[0]!.checked_at;
  }

  private async withSnapshotLock<T>(work: (client: PoolClient, checkedAt: Date | null) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query<{ checked_at: Date | null }>(
        `SELECT checked_at FROM ${this.snapshot} WHERE singleton FOR UPDATE`,
      );
      const value = await work(client, result.rows[0]!.checked_at);
      await client.query("COMMIT");
      return value;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async trackedIssueNumbers(): Promise<number[]> {
    const { rows } = await this.pool.query<{ issue_number: number }>(`SELECT issue_number FROM ${this.issues}`);
    return rows.map(({ issue_number }) => issue_number);
  }

  async refresh(issues: readonly PublicIssueMarker[], checkedAt: Date, removed: readonly number[]): Promise<void> {
    await this.withSnapshotLock(async (client, previous) => {
      if (previous !== null && previous >= checkedAt) return;
      await client.query(`DELETE FROM ${this.issues} WHERE issue_number = ANY($1::int[])`, [removed]);
      const incoming = JSON.stringify(issues);
      const records = `jsonb_to_recordset($1::jsonb)
        AS incoming("issueNumber" integer, "titleDigest" text, "declaredBug" boolean)`;
      // An edited proposal needs another review and a fresh vote. A report's identity is the issue itself.
      await client.query(`DELETE FROM ${this.votes} AS vote USING ${this.issues} AS issue, ${records}
        WHERE vote.issue_number = issue.issue_number AND issue.fix_for IS NOT NULL
          AND issue.issue_number = incoming."issueNumber" AND issue.title_digest <> incoming."titleDigest"`, [incoming]);
      await client.query(`INSERT INTO ${this.issues} AS issue (issue_number, title_digest, declared_bug)
        SELECT "issueNumber", "titleDigest", "declaredBug" FROM ${records}
        WHERE NOT EXISTS (SELECT 1 FROM ${this.withdrawals} WHERE issue_number = incoming."issueNumber")
        ON CONFLICT (issue_number) DO UPDATE SET
          declared_bug = EXCLUDED.declared_bug,
          checked_title = CASE WHEN issue.title_digest = EXCLUDED.title_digest THEN issue.checked_title ELSE NULL END,
          title_digest = EXCLUDED.title_digest`, [incoming]);
      await client.query(`UPDATE ${this.snapshot} SET checked_at = $1 WHERE singleton`, [checkedAt]);
    });
  }

  private visible(): string {
    return `((${isReport("issue")}) OR (issue.checked_title IS NOT NULL AND EXISTS (
      SELECT 1 FROM ${this.issues} AS parent WHERE parent.issue_number = issue.fix_for AND ${isReport("parent")}
    )))`;
  }

  async list(voter: string): Promise<BugIndexItem[]> {
    const result = await this.pool.query<BugIndexItem>(`
      SELECT issue.issue_number AS "issueNumber", issue.checked_title AS "checkedTitle", issue.priority,
        issue.fix_for AS "fixFor", count(vote.voter_key)::int AS votes,
        coalesce(bool_or(vote.voter_key = $1), false) AS voted
      FROM ${this.issues} AS issue LEFT JOIN ${this.votes} AS vote USING (issue_number)
      WHERE ${this.visible()}
      GROUP BY issue.issue_number`, [voter]);
    return result.rows;
  }

  async change(change: BugIndexChange, freshSince: Date, session?: BugVoteSession): Promise<"saved" | "not_found" | "stale" | "session_ended"> {
    return this.withSnapshotLock(async (client, checkedAt) => {
      const { issue } = change;
      if (change.kind === "withdraw") {
        await client.query(`INSERT INTO ${this.withdrawals} (issue_number) VALUES ($1) ON CONFLICT DO NOTHING`, [issue]);
        await client.query(`DELETE FROM ${this.issues} WHERE issue_number = $1`, [issue]);
        return "saved";
      }
      if (change.kind === "vote" && !change.voted) {
        await client.query(`DELETE FROM ${this.votes} WHERE issue_number = $1 AND voter_key = $2`, [issue, change.voter]);
        return "saved";
      }
      if (checkedAt === null || checkedAt < freshSince) return "stale";
      switch (change.kind) {
        case "vote": {
          if (session !== undefined) {
            const { rows: [current] } = await client.query<{ session_current: boolean }>(
              `SELECT session_current FROM ${this.schema}.atlas_session_current($1::text, $2::timestamptz)`,
              [session.participantKey, session.signedInAt]);
            if (!current?.session_current) return "session_ended";
          }
          const item = await client.query(`SELECT 1 FROM ${this.issues} AS issue
            WHERE issue.issue_number = $1 AND ${this.visible()}`, [issue]);
          if (!item.rowCount) return "not_found";
          await client.query(`INSERT INTO ${this.votes} (issue_number, voter_key)
            VALUES ($1, $2) ON CONFLICT DO NOTHING`, [issue, change.voter]);
          return "saved";
        }
        case "priority": {
          const result = await client.query(`UPDATE ${this.issues} AS issue SET priority = $2
            WHERE issue.issue_number = $1 AND ${isReport("issue")}`, [issue, change.priority]);
          return result.rowCount ? "saved" : "not_found";
        }
        case "review": {
          const { title, fixFor } = change;
          const result = await client.query(`WITH review AS (
            SELECT $1::int AS issue_number, $2::text AS title, $3::int AS fix_for, $4::text AS title_digest
          ) UPDATE ${this.issues} AS issue
            SET checked_title = review.title, confirmed_bug = review.fix_for IS NULL, fix_for = review.fix_for
            FROM review
            WHERE issue.issue_number = review.issue_number
              AND (review.title_digest IS NULL OR issue.title_digest = review.title_digest)
              AND ((review.fix_for IS NULL AND issue.fix_for IS NULL) OR
                (review.fix_for <> issue.issue_number AND review.title IS NOT NULL
                  AND NOT (issue.confirmed_bug OR issue.declared_bug)
                  AND (issue.fix_for IS NULL OR issue.fix_for = review.fix_for) AND EXISTS (
                    SELECT 1 FROM ${this.issues} AS parent
                    WHERE parent.issue_number = review.fix_for AND ${isReport("parent")}
                  )))`, [issue, title, fixFor, title === null ? null : sha256(title)]);
          return result.rowCount ? "saved" : "not_found";
        }
      }
    });
  }
}

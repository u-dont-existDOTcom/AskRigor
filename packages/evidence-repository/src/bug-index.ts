import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";

import { assertSafeAtlasSchema, atlasPool, type PostgresAtlasStoreOptions } from "./atlas-findings.js";

export const BUG_INDEX_MAX_ISSUES = 2_000;
export const BUG_INDEX_MAX_WORDING = 240;
export const BUG_INDEX_MAX_FIXES = 20;

export interface BugIndexSourceIssue {
  number: number;
  declaredBug: boolean;
  titleDigest: string | null;
  updatedAt: string;
}

export interface BugIndexFixSource {
  updatedAt: string;
  digests: string[];
}

export interface BugVoteSession {
  participantKey: string;
  signedInAt: string;
}

export interface BugIndexTally {
  votes: number;
  voted: boolean;
}

export interface BugIndexFix extends BugIndexTally {
  digest: string;
  label: string;
}

export interface BugIndexPriority {
  number: number;
  ownerPosition: number | null;
  votes: number;
}

export interface BugIndexIssue extends BugIndexPriority, BugIndexTally {
  title: string | null;
  fixes: BugIndexFix[];
}

export interface BugIndexReviewIssue extends BugIndexIssue {
  declaredBug: boolean;
  disposition: "bug" | "exclude" | null;
  inIndex: boolean;
  needsFixReview: boolean;
}

export interface BugIndexAssessment {
  comparison: string;
  wording: string;
}

export interface BugIndexSnapshot {
  assessment: BugIndexAssessment | null;
  issues: BugIndexIssue[];
  review: BugIndexReviewIssue[];
}

export type BugIndexChange =
  | { kind: "vote"; number: number; choice: string; voterKey: string; selected: boolean; reviewedOnly?: boolean }
  | { kind: "clearVotes"; voterKey: string }
  | { kind: "approveAssessment"; assessment: BugIndexAssessment }
  | { kind: "removeAssessment" }
  | { kind: "hide"; number: number }
  | { kind: "classify"; number: number; disposition: BugIndexReviewIssue["disposition"] }
  | { kind: "pin"; number: number; position: number | null }
  | { kind: "title"; number: number; wording: string; digest: string }
  | { kind: "clearTitle"; number: number }
  | { kind: "fix"; number: number; wording: string; digest: string; source: BugIndexFixSource }
  | { kind: "recheckFixes"; number: number; source: BugIndexFixSource }
  | { kind: "removeFix"; number: number; digest: string };

export type BugIndexResult = "saved" | "stale" | "missing" | "mismatch" | "position_taken" | "session_ended";

export interface BugIndexStore {
  claimRefresh(): Promise<string | null>;
  trackedIssueNumbers(): Promise<number[]>;
  replaceSnapshot(lease: string, issues: readonly BugIndexSourceIssue[], removed: readonly number[]): Promise<void>;
  read(voterKey: string | null, review: boolean): Promise<BugIndexSnapshot | null>;
  readPrioritySignal(onlyReviewed?: boolean): Promise<{ current: boolean; issues: BugIndexPriority[] }>;
  change(change: BugIndexChange, session?: BugVoteSession): Promise<BugIndexResult>;
}

// The claim is independent of the last successful check. As soon as a check expires, stale rows cannot be read or voted on.
const CHECKED = "checked_at > clock_timestamp() - interval '5 minutes'";
const LISTED = "coalesce(disposition = 'bug', declared_bug)";
const EMPTY_TALLY: BugIndexTally = { votes: 0, voted: false };

/** The website's access role owns only these operations. GitHub reads are outside database transactions. */
export class PostgresBugIndexStore implements BugIndexStore {
  private readonly pool: Pool;
  private readonly schema: string;

  constructor(options: PostgresAtlasStoreOptions) {
    this.schema = assertSafeAtlasSchema(options.schema ?? "living_evidence");
    this.pool = atlasPool(options);
  }

  close(): Promise<void> {
    return this.pool.end();
  }

  async claimRefresh(): Promise<string | null> {
    const lease = randomUUID();
    const result = await this.pool.query(`UPDATE ${this.schema}.bug_index_source
      SET attempted_at = clock_timestamp(), refresh_lease = $1
      WHERE (${CHECKED}) IS NOT TRUE
        AND (attempted_at IS NULL OR attempted_at <= clock_timestamp() - interval '1 minute')
      RETURNING singleton`, [lease]);
    return result.rowCount === 1 ? lease : null;
  }

  async trackedIssueNumbers(): Promise<number[]> {
    const { rows } = await this.pool.query<{ number: number }>(`SELECT number FROM ${this.schema}.bug_index_issues`);
    return rows.map(({ number }) => number);
  }

  async replaceSnapshot(lease: string, issues: readonly BugIndexSourceIssue[], removed: readonly number[]): Promise<void> {
    const db = this.schema;
    await this.transaction("BEGIN", async (client) => {
      const held = await client.query(`SELECT singleton FROM ${db}.bug_index_source WHERE refresh_lease = $1 FOR UPDATE`, [lease]);
      if (held.rowCount !== 1) return;
      await client.query(`DELETE FROM ${db}.bug_index_issues WHERE number = ANY($1::integer[])`, [removed]);
      await client.query(`INSERT INTO ${db}.bug_index_issues AS indexed
        (number, declared_bug, title_digest, fix_digests, source_updated_at)
        SELECT incoming.number, incoming.declared_bug, incoming.title_digest, '{}', incoming.source_updated_at
        FROM jsonb_to_recordset($1::jsonb) AS incoming(number integer, declared_bug boolean, title_digest text, source_updated_at text)
        WHERE NOT EXISTS (SELECT 1 FROM ${db}.bug_index_withdrawals removed WHERE removed.number = incoming.number)
        ON CONFLICT (number) DO UPDATE SET
          declared_bug = excluded.declared_bug, title_digest = excluded.title_digest, source_updated_at = excluded.source_updated_at,
          title = CASE WHEN indexed.title_digest = excluded.title_digest THEN indexed.title END`,
      [JSON.stringify(issues.map(({ number, declaredBug, titleDigest, updatedAt }) => ({
        number, declared_bug: declaredBug, title_digest: titleDigest, source_updated_at: updatedAt,
      })))]);
      await client.query(`DELETE FROM ${db}.bug_index_fixes AS fix USING ${db}.bug_index_issues AS issue
        WHERE issue.number = fix.issue_number AND NOT (${LISTED})`);
      await client.query(`DELETE FROM ${db}.bug_index_votes AS vote USING ${db}.bug_index_issues AS issue
        WHERE issue.number = vote.issue_number AND (NOT (${LISTED}) OR (vote.choice <> 'report' AND NOT EXISTS (
          SELECT 1 FROM ${db}.bug_index_fixes fix WHERE fix.issue_number = vote.issue_number AND fix.digest = vote.choice)))`);
      await client.query(`UPDATE ${db}.bug_index_issues SET owner_position = NULL, title = NULL WHERE NOT (${LISTED})`);
      await client.query(`UPDATE ${db}.bug_index_source SET checked_at = clock_timestamp(), refresh_lease = NULL`);
    });
  }

  async read(voterKey: string | null, review: boolean): Promise<BugIndexSnapshot | null> {
    const db = this.schema;
    return this.transaction("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY", async (client) => {
      const { rows: [source] } = await client.query<{ assessment_comparison: string | null; assessment_wording: string | null }>(
        `SELECT assessment_comparison, assessment_wording FROM ${db}.bug_index_source WHERE ${CHECKED}`);
      if (source === undefined) return null;
      const { rows: issues } = await client.query<{
        number: number; declared_bug: boolean; disposition: BugIndexReviewIssue["disposition"];
        title: string | null; owner_position: number | null; in_index: boolean; fixes_current: boolean;
      }>(`SELECT number, declared_bug, disposition, title, owner_position,
          ${LISTED} AS in_index, coalesce(reviewed_fix_revision = source_updated_at, false) AS fixes_current
        FROM ${db}.bug_index_issues WHERE $1 OR ${LISTED} ORDER BY number`, [review]);
      const { rows: totals } = await client.query<{
        issue_number: number; choice: string; votes: number; voted: boolean;
      }>(`SELECT issue_number, choice, count(*)::integer AS votes, coalesce(bool_or(voter_key = $1), false) AS voted
        FROM ${db}.bug_index_votes GROUP BY issue_number, choice`, [voterKey]);
      const tallies = new Map(totals.map(({ issue_number, choice, votes, voted }) =>
        [`${issue_number}:${choice}`, { votes, voted }]));
      const { rows: fixes } = await client.query<{ issue_number: number; digest: string; label: string }>(
        `SELECT issue_number, digest, label FROM ${db}.bug_index_fixes ORDER BY issue_number, digest`);
      const fixesByIssue = new Map<number, BugIndexFix[]>();
      for (const { issue_number, digest, label } of fixes) {
        const list = fixesByIssue.get(issue_number) ?? [];
        list.push({ digest, label, ...(tallies.get(`${issue_number}:${digest}`) ?? EMPTY_TALLY) });
        fixesByIssue.set(issue_number, list);
      }
      const reports: BugIndexIssue[] = [];
      const candidates: BugIndexReviewIssue[] = [];
      for (const row of issues) {
        const item: BugIndexIssue = { number: row.number, title: row.title, ownerPosition: row.owner_position,
          fixes: fixesByIssue.get(row.number) ?? [], ...(tallies.get(`${row.number}:report`) ?? EMPTY_TALLY) };
        if (row.in_index) reports.push({ ...item, fixes: row.fixes_current ? item.fixes : [] });
        if (review) candidates.push({ ...item, declaredBug: row.declared_bug, disposition: row.disposition,
          inIndex: row.in_index, needsFixReview: !row.fixes_current && item.fixes.length > 0 });
      }
      const assessment = source.assessment_comparison !== null && source.assessment_wording !== null
        ? { comparison: source.assessment_comparison, wording: source.assessment_wording } : null;
      return { issues: reports, review: candidates, assessment };
    });
  }

  async readPrioritySignal(onlyReviewed = false): Promise<{ current: boolean; issues: BugIndexPriority[] }> {
    const db = this.schema;
    // Only the owner's reminder uses an expired snapshot, and it shows a generic notice with no issue text.
    const { rows } = await this.pool.query<{
      number: number; owner_position: number | null; votes: number; current: boolean;
    }>(`SELECT issue.number, issue.owner_position, count(vote.choice)::integer AS votes,
        coalesce(${CHECKED}, false) AS current
      FROM ${db}.bug_index_source CROSS JOIN ${db}.bug_index_issues issue
      LEFT JOIN ${db}.bug_index_votes vote ON vote.issue_number = issue.number AND vote.choice = 'report'
      WHERE ${LISTED} AND (NOT $1 OR issue.title IS NOT NULL) GROUP BY issue.number, checked_at`, [onlyReviewed]);
    return { current: rows[0]?.current === true,
      issues: rows.map(({ number, owner_position, votes }) => ({ number, ownerPosition: owner_position, votes })) };
  }

  async change(change: BugIndexChange, session?: BugVoteSession): Promise<BugIndexResult> {
    const db = this.schema;
    return this.transaction("BEGIN", async (client) => {
      // One shared lock orders the snapshot replacement and all mutations, including votes and withdrawals.
      const { rows: [source] } = await client.query<{ current: boolean | null }>(
        `SELECT (${CHECKED}) AS current FROM ${db}.bug_index_source FOR UPDATE`);
      if (change.kind === "clearVotes") {
        await client.query(`DELETE FROM ${db}.bug_index_votes WHERE voter_key = $1`, [change.voterKey]);
        return "saved";
      }
      if (change.kind === "hide") {
        await client.query(`INSERT INTO ${db}.bug_index_withdrawals (number) VALUES ($1) ON CONFLICT DO NOTHING`, [change.number]);
        await client.query(`DELETE FROM ${db}.bug_index_issues WHERE number = $1`, [change.number]);
        return "saved";
      }
      if (change.kind === "removeAssessment") {
        await client.query(`UPDATE ${db}.bug_index_source SET assessment_comparison = NULL, assessment_wording = NULL`);
        return "saved";
      }
      if (!source?.current) return "stale";
      if (change.kind === "approveAssessment") {
        await client.query(`UPDATE ${db}.bug_index_source SET assessment_comparison = $1, assessment_wording = $2`,
          [change.assessment.comparison, change.assessment.wording]);
        return "saved";
      }
      const { rows: [row] } = await client.query<{
        declared_bug: boolean; in_index: boolean; title: string | null; title_digest: string | null;
        source_updated_at: string | null; reviewed_fix_revision: string | null;
      }>(`SELECT declared_bug, ${LISTED} AS in_index, title, title_digest, source_updated_at, reviewed_fix_revision
        FROM ${db}.bug_index_issues WHERE number = $1`, [change.number]);
      if (row === undefined) return "missing";
      if (change.kind === "classify") {
        const keep = change.disposition === "bug" || (change.disposition === null && row.declared_bug);
        await client.query(`UPDATE ${db}.bug_index_issues SET disposition = $2,
          title = CASE WHEN $3 THEN title END, owner_position = CASE WHEN $3 THEN owner_position END WHERE number = $1`,
        [change.number, change.disposition, keep]);
        if (!keep) {
          await client.query(`DELETE FROM ${db}.bug_index_votes WHERE issue_number = $1`, [change.number]);
          await client.query(`DELETE FROM ${db}.bug_index_fixes WHERE issue_number = $1`, [change.number]);
        }
        return "saved";
      }
      if (!row.in_index) return "missing";
      switch (change.kind) {
        case "vote": {
          const params = [change.number, change.choice, change.voterKey];
          if (!change.selected) {
            await client.query(`DELETE FROM ${db}.bug_index_votes WHERE issue_number = $1 AND choice = $2 AND voter_key = $3`, params);
            break;
          }
          if (change.reviewedOnly && row.title === null) return "missing";
          if (session !== undefined) {
            const { rows: [current] } = await client.query<{ session_current: boolean }>(
              `SELECT session_current FROM ${db}.atlas_session_current($1::text, $2::timestamptz)`,
              [session.participantKey, session.signedInAt]);
            if (!current?.session_current) return "session_ended";
          }
          if (change.choice !== "report") {
            if (row.reviewed_fix_revision === null || row.reviewed_fix_revision !== row.source_updated_at) return "missing";
            const fix = await client.query(`SELECT 1 FROM ${db}.bug_index_fixes WHERE issue_number = $1 AND digest = $2`,
              [change.number, change.choice]);
            if (fix.rowCount !== 1) return "missing";
          }
          await client.query(`INSERT INTO ${db}.bug_index_votes (issue_number, choice, voter_key)
            VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, params);
          break;
        }
        case "pin": {
          if (change.position !== null) {
            const taken = await client.query(`SELECT 1 FROM ${db}.bug_index_issues WHERE owner_position = $2 AND number <> $1`,
              [change.number, change.position]);
            if (taken.rowCount !== 0) return "position_taken";
          }
          await client.query(`UPDATE ${db}.bug_index_issues SET owner_position = $2 WHERE number = $1`,
            [change.number, change.position]);
          break;
        }
        case "title":
          if (row.title_digest !== change.digest) return "mismatch";
          await client.query(`UPDATE ${db}.bug_index_issues SET title = $2 WHERE number = $1`, [change.number, change.wording]);
          break;
        case "clearTitle":
          await client.query(`UPDATE ${db}.bug_index_issues SET title = NULL WHERE number = $1`, [change.number]);
          break;
        case "fix":
        case "recheckFixes": {
          if (row.source_updated_at !== change.source.updatedAt) return "stale";
          if (change.kind === "fix" && !change.source.digests.includes(change.digest)) return "mismatch";
          await client.query(`UPDATE ${db}.bug_index_issues SET reviewed_fix_revision = $2 WHERE number = $1`,
            [change.number, change.source.updatedAt]);
          await client.query(`DELETE FROM ${db}.bug_index_fixes WHERE issue_number = $1 AND digest <> ALL($2::text[])`,
            [change.number, change.source.digests]);
          await client.query(`DELETE FROM ${db}.bug_index_votes
            WHERE issue_number = $1 AND choice <> 'report' AND choice <> ALL($2::text[])`, [change.number, change.source.digests]);
          if (change.kind === "fix") {
            await client.query(`INSERT INTO ${db}.bug_index_fixes (issue_number, digest, label)
              VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [change.number, change.digest, change.wording]);
          }
          break;
        }
        case "removeFix":
          await client.query(`DELETE FROM ${db}.bug_index_votes WHERE issue_number = $1 AND choice = $2`, [change.number, change.digest]);
          await client.query(`DELETE FROM ${db}.bug_index_fixes WHERE issue_number = $1 AND digest = $2`, [change.number, change.digest]);
          break;
      }
      return "saved";
    });
  }

  private async transaction<T>(begin: string, operation: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query(begin);
      const value = await operation(client);
      await client.query("COMMIT");
      return value;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
}

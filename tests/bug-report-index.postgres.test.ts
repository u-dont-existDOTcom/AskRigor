import { randomUUID } from "node:crypto";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { PostgresBugReportIndexStore, PostgresEvidenceRepository, sha256 } from "@askrigor/evidence-repository";

const database = process.env.ASKRIGOR_BUG_INDEX_PG_URL;
const time = (minutes: number) => new Date(Date.UTC(2026, 10, 30, 0, minutes));
const marker = (issueNumber: number, title: string, declaredBug = false) =>
  ({ issueNumber, titleDigest: sha256(title), declaredBug });

describe.skipIf(database === undefined)("bug index on PostgreSQL", () => {
  it("uses one store for checked reports, fixes, concurrent votes, priorities and withdrawals", async () => {
    const schema = `bug_index_${randomUUID().replaceAll("-", "")}`;
    const admin = new pg.Pool({ connectionString: database });
    const access = new pg.Pool({ connectionString: database, options: "-c role=askrigor_research_access" });
    const store = new PostgresBugReportIndexStore(access, schema);
    const repository = new PostgresEvidenceRepository({ connectionString: database, schema });
    const ada = sha256("preview voter A");
    const sam = sha256("preview voter B");
    const reports = [
      marker(71, "Bug: Sync stalls", true),
      marker(81, "A label is missing"),
      marker(91, "Process one page at a time"),
    ];
    try {
      await admin.query(`DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
          CREATE ROLE askrigor_reader NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
          CREATE ROLE askrigor_research_access NOLOGIN;
        END IF;
      END $$;
      CREATE SCHEMA ${schema};
      GRANT USAGE ON SCHEMA ${schema} TO askrigor_reader, askrigor_research_access;
      ALTER DEFAULT PRIVILEGES IN SCHEMA ${schema} GRANT SELECT ON TABLES TO askrigor_reader`);
      await repository.migrate();
      await repository.migrate();
      await admin.query(`GRANT EXECUTE ON FUNCTION
        ${schema}.forget_atlas_participant(text, timestamptz),
        ${schema}.atlas_session_current(text, timestamptz) TO askrigor_research_access`);
      for (const table of ["bug_index_snapshot", "bug_index_issues", "bug_index_votes", "bug_index_withdrawals"]) {
        const result = await admin.query(`SELECT has_table_privilege('askrigor_reader', $1, 'SELECT') AS allowed`, [`${schema}.${table}`]);
        expect(result.rows[0]).toEqual({ allowed: false });
      }

      expect(await store.change({ kind: "withdraw", issue: 101 }, time(10))).toBe("saved");
      await store.refresh([...reports, marker(101, "Bug: Withdrawn before the first refresh", true)], time(11), []);
      expect(await store.trackedIssueNumbers()).not.toContain(101);
      expect(await store.checkedAt()).toEqual(time(11));
      expect(await store.list(ada)).toEqual([{
        issueNumber: 71, checkedTitle: null, fixFor: null, priority: null, votes: 0, voted: false,
      }]);
      expect(await store.change({ kind: "review", issue: 71, title: "Different title", fixFor: null }, time(10))).toBe("not_found");
      expect(await store.change({ kind: "review", issue: 81, title: "A label is missing", fixFor: null }, time(10))).toBe("saved");
      expect(await store.change({ kind: "review", issue: 91, title: "Process one page at a time", fixFor: 81 }, time(10))).toBe("saved");
      expect(await store.change({ kind: "vote", issue: 91, voter: ada, voted: true }, time(12))).toBe("stale");

      const vote = { kind: "vote", issue: 81, voter: ada, voted: true } as const;
      expect(await Promise.all([store.change(vote, time(10)), store.change(vote, time(10))])).toEqual(["saved", "saved"]);
      await store.change({ ...vote, voter: sam }, time(10));
      await store.change({ ...vote, issue: 91 }, time(10));
      expect(await store.change({ kind: "priority", issue: 71, priority: 1 }, time(10))).toBe("saved");
      expect(await store.list(ada)).toEqual(expect.arrayContaining([
        expect.objectContaining({ issueNumber: 71, priority: 1, votes: 0, voted: false }),
        expect.objectContaining({ issueNumber: 81, votes: 2, voted: true }),
        expect.objectContaining({ issueNumber: 91, fixFor: 81, votes: 1, voted: true }),
      ]));
      expect(await store.list(sha256("preview voter C"))).toEqual(expect.arrayContaining([
        expect.objectContaining({ issueNumber: 81, votes: 2, voted: false }),
      ]));
      await store.change({ ...vote, voted: false }, time(10));
      expect(await store.list(ada)).toEqual(expect.arrayContaining([
        expect.objectContaining({ issueNumber: 81, votes: 1, voted: false }),
      ]));

      await store.refresh([reports[0]!], time(12), []);
      expect(await store.list(ada)).toEqual(expect.arrayContaining([
        expect.objectContaining({ issueNumber: 81, votes: 1 }),
        expect.objectContaining({ issueNumber: 91, votes: 1 }),
      ]));

      await store.refresh([
        marker(81, "New public title"),
        marker(91, "Process only one page"),
      ], time(14), [71]);
      await store.refresh(reports, time(12), []);
      expect(await store.list(ada)).toEqual([{
        issueNumber: 81, checkedTitle: null, fixFor: null, priority: null, votes: 1, voted: false,
      }]);
      expect(await store.change({ kind: "review", issue: 91, title: "Process only one page", fixFor: 81 }, time(13))).toBe("saved");
      expect(await store.list(ada)).toEqual(expect.arrayContaining([
        expect.objectContaining({ issueNumber: 91, votes: 0, voted: false }),
      ]));
      const session = { participantKey: sha256("synthetic participant"), signedInAt: new Date(Date.now() - 1_000).toISOString() };
      await store.change({ ...vote, issue: 91 }, time(13), session);
      await Promise.all([
        store.change(vote, time(13), session),
        access.query(`SELECT * FROM ${schema}.forget_atlas_participant_with_bug_votes($1::text, clock_timestamp(), $2::text)`,
          [session.participantKey, ada]),
      ]);
      expect(await store.change(vote, time(13), session)).toBe("session_ended");
      expect(await store.list(ada)).toEqual(expect.arrayContaining([
        expect.objectContaining({ issueNumber: 81, votes: 1, voted: false }),
        expect.objectContaining({ issueNumber: 91, votes: 0, voted: false }),
      ]));

      expect(await store.change({ kind: "withdraw", issue: 81 }, time(19))).toBe("saved");
      await store.refresh(reports.slice(1), time(20), []);
      expect(await store.list(ada)).toEqual([]);
      expect(await store.change(vote, time(19))).toBe("not_found");
      expect((await admin.query(`SELECT count(*)::int AS votes FROM ${schema}.bug_index_votes`)).rows[0]).toEqual({ votes: 0 });
    } finally {
      await repository.close();
      await access.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
    }
  });
});

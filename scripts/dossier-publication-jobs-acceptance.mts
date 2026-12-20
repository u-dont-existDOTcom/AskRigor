import { strict as assert } from "node:assert";
import type { Pool } from "pg";
import { PostgresDossierPublicationJobs } from "../packages/evidence-repository/src/dossier-publication-jobs.js";

// Called in the synthetic PostgreSQL acceptance after the first opted-in version commits, before its public
// write. Only the fixture administrator can advance time. No research record, consent or page is modified.
export async function checkDossierJobs(admin: Pool, access: Pool, schema: string, versionId: string): Promise<void> {
  const jobs = new PostgresDossierPublicationJobs(access, schema);
  const table = `${schema}.dossier_publication_jobs`;
  const controls = await admin.query(
    `SELECT stage, attempts, lease, has_table_privilege('askrigor_reader', $2, 'SELECT') AS reader
       FROM ${table} WHERE version_id = $1`, [versionId, table]);
  assert.deepEqual(controls.rows, [{ stage: "queued", attempts: 0, lease: null, reader: false }]);
  await assert.rejects(access.query(`SELECT 1 FROM ${table}`), { code: "42501" });
  await admin.query(`UPDATE ${table} SET due_at = '-infinity' WHERE version_id = $1`, [versionId]);
  const first = await jobs.claim();
  assert.equal(first?.versionId, versionId);
  assert.equal(first?.route, "contributor");
  assert(first && await jobs.confirm(first));
  assert.equal(await jobs.finish(first, "verified"), false, "a private version alone cannot complete publication");
  const competing = await jobs.claim();
  assert.notEqual(competing?.versionId, versionId, "a live lease cannot be taken by a second worker");
  await admin.query(`UPDATE ${table} SET lease_until = '-infinity' WHERE version_id = $1`, [versionId]);
  const restart = new PostgresDossierPublicationJobs(access, schema);
  const reclaimed = await restart.claim();
  assert(reclaimed);
  assert.equal(reclaimed.versionId, versionId);
  assert.equal(reclaimed.payloadSha256, first.payloadSha256);
  assert.notEqual(reclaimed.lease, first.lease);
  assert.equal(await jobs.finish(first, "held"), false, "a late reply from a lost worker cannot win");
  assert.equal(await restart.finish(reclaimed, "retry"), true);
  const deferred = await admin.query(
    `SELECT due_at > statement_timestamp() AS deferred, attempts, lease FROM ${table} WHERE version_id = $1`,
    [versionId]);
  assert.deepEqual(deferred.rows, [{ deferred: true, attempts: 1, lease: null }]);
  const summaries = await restart.summary();
  assert(summaries.some((row) => row.stage === "retry" && row.count > 0));
  assert(summaries.every((row) => Object.keys(row).sort().join() === "count,oldestSeconds,stage"));
}

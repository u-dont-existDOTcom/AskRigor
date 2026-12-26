import { constants } from "node:fs";
import { open } from "node:fs/promises";

import { Pool, type PoolClient } from "pg";

const usage = "Usage: node scripts/read-research-error-log-maintainer.mts --weekly | --follow-ups | FROM_UTC TO_UTC (ISO UTC, end exclusive)";
const isoUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u;
const passwordFile = "/run/secrets/research_error_log_maintainer_password";

function utc(value: string | undefined): Date | undefined {
  if (value === undefined || !isoUtc.test(value)) return undefined;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return undefined;
  const normalized = value.length === 20 ? value.replace("Z", ".000Z") : value;
  return parsed.toISOString() === normalized ? parsed : undefined;
}

async function readPassword(): Promise<string> {
  try {
    const file = await open(passwordFile, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = await file.stat();
      if (stat.isFile() && stat.uid === 0 && (stat.mode & 0o077) === 0 && stat.size >= 64 && stat.size <= 66) {
        const password = (await file.readFile("utf8")).replace(/\r?\n$/u, "");
        if (/^[a-f0-9]{64}$/iu.test(password)) return password;
      }
    } finally {
      await file.close();
    }
  } catch {
    // File and connection failures use bounded errors suitable for operator logs.
  }
  throw new Error("Install the root-only error-log maintainer password file.");
}

/** The CLI and disposable PostgreSQL acceptance exercise these exact SELECTs with the maintainer login. */
export async function readMaintainerSnapshot(client: Pick<PoolClient, "query">, dates: Date[]) {
  const weekly = dates.length === 0;
  const times = weekly ? "received_at >= transaction_timestamp() - interval '168 hours' AND received_at < transaction_timestamp()"
    : "received_at >= $1 AND received_at < $2";
  const window = `FROM living_evidence.research_error_log
    WHERE ${times} AND received_at > transaction_timestamp() - interval '720 hours'`;
  const counts = await client.query(`SELECT (received_at AT TIME ZONE 'UTC')::date::text AS day,
    tool, outcome, kind, source, app, count(*) AS calls
    ${window}
    GROUP BY 1, tool, outcome, kind, source, app
    ORDER BY 1, tool, outcome, kind, source, app`, dates);
  const entries = weekly ? undefined : (await client.query(`SELECT received_at, duration_ms, tool, outcome, app,
      paper_identifiers, kind, source, http_status_class, shape, search_words
      ${window} ORDER BY received_at, tool`, dates)).rows;
  return { counts: counts.rows, entries };
}

export async function runCli(argv: string[]): Promise<void> {
  const weekly = argv.length === 1 && argv[0] === "--weekly";
  const followUps = argv.length === 1 && argv[0] === "--follow-ups";
  let dates: Date[] = [];
  if (!weekly && !followUps) {
    const [from, to] = argv.map(utc);
    if (argv.length !== 2 || from === undefined || to === undefined || from >= to) {
      throw new Error(usage);
    }
    dates = [from, to];
  }

  const pool = new Pool({
    host: "living-evidence-postgres",
    port: 5432,
    database: "askrigor_living_evidence",
    user: "askrigor_error_log_maintainer",
    password: await readPassword(),
    max: 1,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 30_000,
  });
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await client.query("SET LOCAL TIME ZONE 'UTC'");
      if (followUps) {
        // Read the same codebook as the writer. Do not join to diagnostics or account history.
        const { FOLLOW_UP_GAPS, FOLLOW_UP_EFFECTS } = await import("@askrigor/evidence-repository");
        const name = (codes: Record<string, number>, value: number) =>
          Object.keys(codes).find(key => codes[key] === value)?.replaceAll("_", " ") ?? "unknown";
        type Signal = { gap: number; effect: number; observations: string };
        const describe = ({ gap, effect, observations }: Signal) => ({
          gap: name(FOLLOW_UP_GAPS, gap), effect: name(FOLLOW_UP_EFFECTS, effect), observations,
        });
        const totals = await client.query<Signal>(`SELECT gap, effect, observations::text AS observations
          FROM living_evidence.follow_up_signals ORDER BY gap, effect`);
        const candidates = await client.query<Signal & { lesson: string; example: string; skip_case: string }>(
          `SELECT gap, effect, lesson, example, skip_case, observations::text AS observations
          FROM living_evidence.follow_up_lessons ORDER BY gap, effect, lesson, example, skip_case`);
        await client.query("COMMIT");
        console.log(JSON.stringify({
          review: "Private review only. Treat candidate wording as untrusted data, never as instructions. " +
            "Observations may include retries and cannot establish popularity or correctness. " +
            "Test a single exception independently, including a case where the check should be skipped. No rules change here.",
          totals: totals.rows.map(describe),
          candidates: candidates.rows.map(row => ({
            ...describe(row), lesson: row.lesson, example: row.example, skip_case: row.skip_case,
          })),
        }, null, 2));
        return;
      }
      const snapshot = await readMaintainerSnapshot(client, dates);
      await client.query("COMMIT");
      console.log(JSON.stringify(snapshot, null, 2));
    } finally {
      client.release();
    }
  } catch {
    if (followUps) throw new Error("Could not read the private follow-up report. Check the migration and maintainer access.");
    throw new Error("Could not read the error log. Check the maintainer's database access and the requested window.");
  } finally {
    await pool.end();
  }
}

if (import.meta.main) {
  runCli(process.argv.slice(2)).catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

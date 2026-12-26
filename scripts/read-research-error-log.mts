import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { isYoutubeResearchTool, omittedYoutubeResult, readYoutubeFullCallPayload, storedFullCallPayload } from "@askrigor/evidence-repository";
import { readableResearchArguments, YOUTUBE_RECORD_RESULT_LINE } from "../apps/research-mcp/src/atlas/research-record-result-view.js";
import { Pool, type PoolClient } from "pg";

const usage = "Usage: read-research-error-log.mts [full ACCOUNT_KEY_OR_REFERENCE] FROM_UTC TO_UTC (end exclusive)";
const isoUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u;
const accountPattern = /^(?:[a-f0-9]{12}|[a-f0-9]{64})$/u;
const schemaPattern = /^[a-z][a-z0-9_]{0,62}$/u;

function utc(value: string | undefined): Date | undefined {
  if (value === undefined || !isoUtc.test(value)) return undefined;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return undefined;
  const normalized = value.length === 20 ? value.replace("Z", ".000Z") : value;
  return parsed.toISOString() === normalized ? parsed : undefined;
}

type Window = { from: Date; to: Date; account?: string };

export function errorLogReaderWindow(argv: readonly string[], isTty: boolean): Window {
  const full = argv[0] === "full";
  const account = full ? argv[1] : undefined;
  const [from, to] = (full ? argv.slice(2) : argv).map(utc);
  if (argv.length !== (full ? 4 : 2) || from === undefined || to === undefined || from >= to ||
    (full && (account === undefined || !accountPattern.test(account)))) throw new Error(usage);
  if (full && !isTty) throw new Error("Full call logs can be printed only to an interactive terminal.");
  return { from, to, ...(account === undefined ? {} : { account }) };
}

export async function printResearchLogs(client: Pick<PoolClient, "query">, schema: string, requested: Window,
  print: (text: string) => void): Promise<void> {
  if (!schemaPattern.test(schema)) throw new Error("Invalid error-log schema.");
  const { from, to, account } = requested;
  const inWindow = "received_at >= $1 AND received_at < $2 AND received_at > transaction_timestamp() - interval '720 hours'";
  if (account === undefined) {
    const window = " FROM " + schema + ".research_error_log WHERE " + inWindow;
    const minutes = "(sign_in #>> '{verified,expiredMinutes}')::double precision";
    const counts = await client.query("SELECT (received_at AT TIME ZONE 'UTC')::date::text AS day, " +
      "route, tool, kind, source, app, outcome, sign_in->>'reason' AS reason, sign_in->>'challenge' AS challenge, " +
      "(sign_in #>> '{verified,expired}')::boolean AS expired, " +
      "(sign_in #>> '{verified,researchUse}')::boolean AS \"researchUse\", " +
      "(sign_in #>> '{verified,offlineAccess}')::boolean AS \"offlineAccess\", count(*) AS calls, " +
      "min(" + minutes + ") AS expired_minutes_min, " +
      "percentile_cont(0.5) WITHIN GROUP (ORDER BY " + minutes + ") AS expired_minutes_median, " +
      "max(" + minutes + ") AS expired_minutes_max" + window +
      " GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12" +
      " ORDER BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12", [from, to]);
    const entries = await client.query("SELECT received_at, duration_ms, route, tool, outcome, app, " +
      "paper_identifiers, kind, source, http_status_class, shape, search_words, sign_in, " +
      "CASE WHEN sign_in IS NULL THEN NULL ELSE sign_in ? 'challenge' END AS challenge_sent" +
      window + " ORDER BY received_at, tool", [from, to]);
    print(JSON.stringify({ counts: counts.rows, entries: entries.rows }, null, 2));
    return;
  }

  if (!accountPattern.test(account)) throw new Error("Invalid account reference.");
  const table = schema + ".research_full_call_log";
  // A clipped time window may contain none of the rows saved before the cap was reached.
  const fullDays = "received_at >= (date_trunc('day', $1::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')" +
    " AND received_at < ((date_trunc('day', ($2::timestamptz AT TIME ZONE 'UTC') - interval '1 microsecond')" +
    " + interval '1 day') AT TIME ZONE 'UTC')" +
    " AND received_at > transaction_timestamp() - interval '720 hours'";
  let key = account;
  if (account.length === 12) {
    const matches = await client.query<{ account_key: string }>(
      "SELECT DISTINCT account_key FROM " + table + " WHERE " + fullDays +
      " AND account_key BETWEEN $3::char(64) AND $4::char(64) LIMIT 2",
      [from, to, account.padEnd(64, "0"), account.padEnd(64, "f")]);
    if (matches.rows.length === 0) return;
    if (matches.rows.length !== 1) throw new Error("This reference matches multiple accounts. Use the full account key.");
    key = matches.rows[0]!.account_key;
  }
  const day = "(received_at AT TIME ZONE 'UTC')::date";
  const caps = await client.query<{ day: string }>(
    "SELECT " + day + "::text AS day FROM " + table + " WHERE " + fullDays +
    " AND account_key = $3::char(64) GROUP BY 1 HAVING count(*) = max(daily_cap) ORDER BY 1",
    [from, to, key]);
  let nextCap = 0;
  const printCapsThrough = (utcDay?: string) => {
    while (nextCap < caps.rows.length && (utcDay === undefined || caps.rows[nextCap]!.day <= utcDay)) {
      print("This day reached the daily cap; later calls were not kept.");
      nextCap++;
    }
  };
  let lastTime: string | null = null;
  let lastId: string | null = null;
  // At most 4 MiB of payload per page. The repeatable-read transaction keeps the
  // window fixed, and the row id disambiguates calls received in the same millisecond.
  for (;;) {
    const page = await client.query<{ id: string; cursor_time: string; utc_day: string } & Record<string, unknown>>(
      "SELECT id, received_at::text AS cursor_time, " + day + "::text AS utc_day, " +
      "received_at, duration_ms, route, tool, outcome, app, error_code, " +
      "sign_in, payload FROM " + table + " WHERE " + inWindow + " AND account_key = $3::char(64) " +
      "AND ($4::timestamptz IS NULL OR (received_at,id) > ($4::timestamptz,$5::bigint)) " +
      "ORDER BY received_at, id LIMIT 16", [from, to, key, lastTime, lastId]);
    if (page.rows.length === 0) {
      printCapsThrough();
      return;
    }
    for (const row of page.rows) {
      const { cursor_time, id, utc_day, ...entry } = row;
      printCapsThrough(utc_day);
      if (typeof entry.tool === "string" && isYoutubeResearchTool(entry.tool) && typeof entry.payload === "string") {
        const payload = readYoutubeFullCallPayload(entry.tool, entry.payload);
        const code = omittedYoutubeResult(payload.result, typeof entry.error_code === "string" ? entry.error_code : undefined).error_code;
        if (code !== undefined) entry.error_code = code;
        entry.payload = JSON.stringify({ arguments: readableResearchArguments(entry.tool, payload.arguments), result: YOUTUBE_RECORD_RESULT_LINE,
          ...(payload.cut ? { cut: true } : {}),
          ...(payload.arguments_fragment === undefined ? {} : { arguments_fragment: payload.arguments_fragment }) });
      }
      else if (typeof entry.tool === "string" && typeof entry.payload === "string") {
        entry.payload = storedFullCallPayload(entry.tool, entry.payload);
      }
      print(JSON.stringify(entry)); // JSON escapes control characters before they reach a terminal.
      lastTime = cursor_time;
      lastId = id;
    }
  }
}

async function main(): Promise<void> {
  const window = errorLogReaderWindow(process.argv.slice(2), process.stdout.isTTY === true);
  const connectionString = process.env.ASKRIGOR_ERROR_LOG_READER_DATABASE_URL;
  const schema = process.env.ASKRIGOR_ERROR_LOG_SCHEMA ?? "living_evidence";
  if (!connectionString || !schemaPattern.test(schema)) {
    throw new Error("Configure the maintainer's error-log reader connection and schema.");
  }
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 5_000, statement_timeout: 30_000 });
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await client.query("SET LOCAL TIME ZONE 'UTC'");
      await printResearchLogs(client, schema, window, (text) => console.log(text));
      await client.query("COMMIT");
    } finally {
      client.release();
    }
  } catch {
    throw new Error("Could not read the requested log. Check the reader login, account reference and window.");
  } finally {
    await pool.end();
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

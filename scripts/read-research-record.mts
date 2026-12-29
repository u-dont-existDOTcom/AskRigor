import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { PostgresResearchRecordStore } from "@askrigor/evidence-repository";
import { Pool } from "pg";
import { readableResearchArguments, readableResearchStep } from "../apps/research-mcp/src/atlas/research-record-result-view.js";
import { errorLogReaderWindow } from "./read-research-error-log.mts";

const keyPattern = /^[a-f0-9]{64}$/u;
const ambiguousReference = "This reference matches multiple accounts. Use the full account key.";
const referencePattern = /^[a-f0-9]{12}$/u;
const usage = "Usage: read-research-record.mts list ACCOUNT_KEY_OR_REFERENCE | hints ACCOUNT_KEY_OR_REFERENCE FROM_UTC TO_UTC | steps ACCOUNT_KEY_OR_REFERENCE GROUP_ID|all|ungrouped FROM_UTC TO_UTC (end exclusive)";
type Request =
  | { mode: "list"; accountKey: string }
  | { mode: "hints"; accountKey: string; from: string; to: string }
  | { mode: "steps"; accountKey: string; groupId: string; from: string; to: string };

export function researchRecordReaderRequest(args: readonly string[], isTty: boolean): Request {
  if (!isTty) throw new Error("Research records can be printed only to an interactive terminal.");
  const [mode, accountKey, groupId = ""] = args;
  if (accountKey === undefined || (!keyPattern.test(accountKey) && !referencePattern.test(accountKey))) throw new Error(usage);
  if (mode === "list" && args.length === 2) return { mode, accountKey };
  const steps = mode === "steps" && args.length === 5 &&
    (groupId === "all" || groupId === "ungrouped" || keyPattern.test(groupId));
  if (!steps && (mode !== "hints" || args.length !== 4)) throw new Error(usage);
  try {
    const { from, to } = errorLogReaderWindow(args.slice(-2), isTty);
    const window = { accountKey, from: from.toISOString(), to: to.toISOString() };
    return mode === "hints" ? { mode, ...window } : { mode: "steps", groupId, ...window };
  } catch {
    throw new Error(usage);
  }
}

export async function printResearchRecord(store: Pick<PostgresResearchRecordStore, "list" | "steps" | "hintCounts">,
  request: Request, write: (line: string) => Promise<void>,
  resolveReference: (reference: string) => Promise<string[]>): Promise<void> {
  let accountKey = request.accountKey;
  if (referencePattern.test(accountKey)) {
    const matches = await resolveReference(accountKey);
    if (matches.length === 0) return;
    if (matches.length !== 1) throw new Error(ambiguousReference);
    if (!keyPattern.test(matches[0]!) || !matches[0]!.startsWith(accountKey)) throw new Error("Invalid account reference match.");
    accountKey = matches[0]!;
  }
  // Escape C1 terminal controls and display-direction overrides as well as JSON's C0 escapes.
  const print = (value: unknown) => write(JSON.stringify(value).replace(
    /[\u007f-\u009f\u2028-\u202e\u2066-\u2069]/gu, (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0")));
  if (request.mode === "hints") {
    for (const counts of await store.hintCounts(accountKey, request.from, request.to)) await print(counts);
    return;
  }
  if (request.mode === "list") {
    const { groups, notices } = await store.list(accountKey);
    for (const group of groups) await print({ group });
    for (const notice of notices) await print({ notice });
    return;
  }

  // Page over the snapshot, retaining the database's timestamp precision when calls share a time.
  const limit = 4;
  let after: { receivedAt: string; id: string } | undefined;
  for (;;) {
    const steps = await store.steps(accountKey, request.groupId, {
      from: request.from, to: request.to, limit, ...(after === undefined ? {} : { after }),
    });
    for (const step of steps) {
      const safe = readableResearchStep(step);
      await print({ ...safe, arguments: readableResearchArguments(safe.tool, safe.arguments) });
    }
    if (steps.length < limit) return;
    const last = steps[steps.length - 1]!;
    after = { receivedAt: last.receivedAt, id: last.id };
  }
}

async function main(): Promise<void> {
  const request = researchRecordReaderRequest(process.argv.slice(2), process.stdout.isTTY === true);
  const connectionString = process.env.ASKRIGOR_ERROR_LOG_READER_DATABASE_URL;
  const schema = process.env.ASKRIGOR_ERROR_LOG_SCHEMA ?? "living_evidence";
  if (!connectionString || !/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) {
    throw new Error("Configure the maintainer's error-log reader connection and schema.");
  }
  const { PostgresResearchRecordStore } = await import("@askrigor/evidence-repository");
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 5_000, statement_timeout: 30_000 });
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await client.query("SET LOCAL TIME ZONE 'UTC'");
      await printResearchRecord(new PostgresResearchRecordStore(client, schema), request, async (line) => {
        if (!process.stdout.write(line + "\n")) await once(process.stdout, "drain");
      }, async (reference) => {
        const { rows } = await client.query<{ account_key: string }>(
          "SELECT account_key FROM " + schema + ".resolve_research_record_account($1) AS account_key", [reference]);
        return rows.map((row) => row.account_key);
      });
      await client.query("COMMIT");
    } finally {
      client.release(true);
    }
  } catch (error) {
    if (error instanceof Error && error.message === ambiguousReference) throw new Error(ambiguousReference);
    throw new Error("Could not read the requested research record. Check the reader login and its grants.");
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

// Run from a built checkout with node --import tsx scripts/own-dossier-reader.mts check once.
// No prompt, server address, model options, file path or command comes from a dossier.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { READER_ACTION, READER_RUBRIC } from "../apps/research-mcp/src/findings/dossier.js";
import {
  DOSSIER_PRIVACY_READING_MODEL, DOSSIER_PRIVACY_READING_RUBRIC, DOSSIER_PRIVACY_READING_OUTPUT_SCHEMA,
  dossierPrivacyReadingOf, dossierPrivacyReadingRequest, type DossierText,
} from "../apps/research-mcp/src/findings/dossier-privacy-reading.js";

// Only these fixed messages may reach the terminal. Never print an event, exception or response.
const failure = {
  setup: new Error("Claude could not start. Check that Claude is installed and signed in."),
  api: new Error("Claude would use an API key. Sign in with your plan before trying again."),
  answer: new Error("Claude gave no usable answer. Check your sign-in and run the helper again."),
  service: new Error("AskRigor did not answer. Check your connection and try again."),
  version: new Error("The reading instructions have changed. Update this helper and run it again."),
  storage: new Error("Check that only you can read your local reader folder and file."),
  pairing: new Error("This laptop is not paired. Run check once in a terminal. If Atlas shows a paired reader, revoke it first."),
};
const notPaired = failure.pairing;
function checkStart(raw: unknown) {
  const source = (raw as { apiKeySource?: unknown } | null)?.apiKeySource;
  if (typeof source === "string" && source !== "none") throw failure.api;
  if (!start.safeParse(raw).success) throw failure.answer;
}
function checkEvent(raw: unknown) {
  if ((raw as { error?: unknown } | null)?.error === "authentication_failed") throw failure.setup;
}
const hex = z.string().regex(/^[0-9a-f]{64}$/u);
const start = z.object({
  type: z.literal("system"), subtype: z.literal("init"), apiKeySource: z.literal("none"),
  tools: z.array(z.literal("StructuredOutput")).max(1), mcp_servers: z.array(z.never()).length(0),
});
const stateSchema = z.object({ key: hex, ticket: hex.optional() }).strict();
type State = z.infer<typeof stateSchema>;
type Reply = Record<string, unknown>;
const storage = join(homedir(), ".askrigor-reader");
const file = join(storage, "reader.json");

async function load(): Promise<State | undefined> {
  if (!process.getuid) throw failure.storage;
  await mkdir(storage, { recursive: true, mode: 0o700 });
  const directory = await lstat(storage);
  if (!directory.isDirectory() || directory.uid !== process.getuid() || (directory.mode & 0o077)) throw failure.storage;
  const info = await lstat(file).catch(e => { if (e.code !== "ENOENT") throw e; });
  if (!info) return;
  if (!info.isFile() || info.uid !== process.getuid() || (info.mode & 0o077)) throw failure.storage;
  return stateSchema.parse(JSON.parse(await readFile(file, "utf8")));
}

async function save(state: State) {
  const temp = join(storage, randomUUID());
  await writeFile(temp, JSON.stringify(stateSchema.parse(state)), { flag: "wx", mode: 0o600 });
  await rename(temp, file);
}

async function post(route: "pair" | "check", message: Reply, key?: string) {
  try { return await request(route, message, key); } catch { throw failure.service; }
}

async function request(route: "pair" | "check", message: Reply, key?: string): Promise<Reply> {
  const response = await fetch(`https://askrigor.com/atlas/reader/${route}`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
    headers: { "content-type": "application/json", ...(key ? { authorization: "Bearer " + key } : {}) },
    body: JSON.stringify(message),
  });
  if (!response.ok) throw failure.service;
  return z.record(z.string(), z.unknown()).parse(await response.json());
}

async function pair(): Promise<State> {
  const response = await post("pair", { action: READER_ACTION.start });
  const code = z.string().regex(/^[A-F0-9]{10}$/u).parse(response.code);
  const proof = hex.parse(response.proof);
  console.log("Enter " + code + " on https://askrigor.com/atlas/account under Readings within ten minutes.");
  const stop = Date.now() + 600_000;
  while (Date.now() < stop) {
    await sleep(15_000); // Four polls per minute, inside the per-address pairing limit.
    const result = await post("pair", { action: READER_ACTION.exchange, proof });
    if (result.status === "pending") continue;
    if (result.status !== "paired") throw notPaired;
    const state = { key: hex.parse(result.key) };
    await save(state);
    console.log("Your reader is paired. Check your plan for any extra usage charges.");
    return state;
  }
  throw notPaired;
}

export const readerArgs = ["-p", "--model", DOSSIER_PRIVACY_READING_MODEL, "--tools", "",
  "--strict-mcp-config", "--safe-mode", "--no-session-persistence", "--output-format", "stream-json",
  "--verbose", "--system-prompt", DOSSIER_PRIVACY_READING_RUBRIC,
  "--json-schema", JSON.stringify(DOSSIER_PRIVACY_READING_OUTPUT_SCHEMA)];

export function checkedReply(events: unknown[], fields: DossierText[]) {
  try { return parseReply(events, fields); }
  catch (error) { throw error === failure.api || error === failure.setup ? error : failure.answer; }
}

function parseReply(events: unknown[], fields: DossierText[]) {
  checkStart(events[0]);
  for (const raw of events.slice(1, -1)) {
    checkEvent(raw);
    const event = z.object({ type: z.string(), subtype: z.string().optional() }).parse(raw);
    if (event.subtype === "init" || event.type === "result" || event.type === "tool_use") throw failure.answer;
    if (event.type === "assistant") {
      const { message } = z.object({ message: z.object({ content: z.array(z.object({
        type: z.string(), name: z.string().optional(),
      })) }) }).parse(raw);
      if (message.content.some(block => block.type === "tool_use" && block.name !== "StructuredOutput")) throw failure.answer;
    }
  }
  const result = z.object({ type: z.literal("result"), subtype: z.literal("success"), is_error: z.literal(false),
    structured_output: z.object({ decision: z.string(), reason: z.string(), path: z.string() }).strict(),
  }).parse(events.at(-1)).structured_output;
  const checked = dossierPrivacyReadingOf(result, new Set(fields.map(field => field.path)));
  if (!checked || (checked.status === "pass" ? result.path !== "" : checked.status !== "refuse" || !checked.path)) {
    throw failure.answer;
  }
  return result;
}

async function read(fields: DossierText[]) {
  const body = dossierPrivacyReadingRequest(fields);
  if (!body) throw failure.answer;
  const cwd = await mkdtemp(join(tmpdir(), "askrigor-reader-"));
  try {
    // Allowlist the environment. Never pass through API variables, hooks or the helper credential.
    const child = spawn("claude", readerArgs, { cwd, shell: false, timeout: 120_000, killSignal: "SIGKILL",
      env: { HOME: homedir(), LANG: "C.UTF-8", USER: process.env.USER,
        PATH: [dirname(process.execPath), join(homedir(), ".local", "bin"), "/opt/homebrew/bin",
          "/usr/local/bin", "/usr/bin", "/bin"].join(":") } });
    const events: unknown[] = [];
    let buffer = "";
    let bytes = 0;
    const complete = new Promise<void>((accept, reject) => {
      const stop = (problem = failure.answer) => { child.kill("SIGKILL"); reject(problem); };
      child.once("error", () => stop(failure.setup));
      child.stdin.once("error", () => stop());
      child.stderr.resume();
      child.stdout.setEncoding("utf8").on("data", (part: string) => {
        bytes += Buffer.byteLength(part);
        if (bytes > 256_000) return stop();
        buffer += part;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        try {
          for (const line of lines) {
            if (!line.trim()) continue;
            const event: unknown = JSON.parse(line);
            if (!events.length) checkStart(event);
            checkEvent(event);
            events.push(event);
          }
        } catch (error) { stop(error === failure.api ? failure.api : error === failure.setup ? failure.setup : failure.answer); }
      });
      child.once("close", code => code === 0 ? accept() : reject(code && !events.length ? failure.setup : failure.answer));
    });
    child.stdin.end(body);
    await complete;
    if (buffer.trim()) { try { events.push(JSON.parse(buffer)); } catch { throw failure.answer; } }
    return checkedReply(events, fields);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

export async function checkOnce(state: State, send: (data: Reply) => Promise<Reply>,
  run = read, remember = save): Promise<string> {
  const summary = (result: Reply) => {
    switch (result.status) {
      case "stored": case "duplicate": return "Stored privately. See Atlas → Readings.";
      case "refused": case "revoked": case "superseded": case "expired": case "saving_off": case "switched_off":
        return "Not stored as a dossier. See Atlas → Readings for the reason. Your call log or research record " +
          "still holds what was sent if you keep it.";
      default: throw failure.service;
    }
  };
  if (state.ticket) {
    const last = await send({ action: READER_ACTION.peek, ticket: state.ticket });
    if (last.status === "claimed") return "Still waiting for your reader.";
    if (last.status !== "stale") {
      const answer = summary(last);
      await remember({ key: state.key });
      return answer;
    }
    await remember({ key: state.key });
  }
  const peek = await send({ action: READER_ACTION.peek });
  if (peek.status === "empty") return "No dossier waiting.";
  if (peek.status !== "waiting") throw failure.service;
  // Check the isolated subscription session with invented text before taking a five-minute claim.
  await run([{ path: "question", text: "How many days are in a week?" }]);
  const job = await send({ action: READER_ACTION.claim, rubric: READER_RUBRIC });
  if (job.status === "empty") return "No dossier waiting.";
  if (job.status !== "claimed") throw failure.service;
  const fields = z.array(z.object({ path: z.string(), text: z.string() }).strict()).min(1).parse(job.fields);
  const ticket = hex.parse(job.ticket);
  const digest = hex.parse(job.digest);
  const verdict = await run(fields);
  // No text or verdict on disk. A lost response is recovered before the next claim.
  await remember({ key: state.key, ticket });
  const message = summary(await send({ action: READER_ACTION.verdict, rubric: READER_RUBRIC, ticket, digest, verdict }));
  await remember({ key: state.key });
  return message;
}

export async function runHelper(state: State | undefined, interactive: boolean, deps = {
  pair, forget: () => rm(file, { force: true }), send: (key: string, data: Reply) => post("check", data, key),
}) {
  const check = (current: State) => checkOnce(current, async data => {
    const reply = await deps.send(current.key, data).catch(() => { throw failure.service; });
    if (reply.status === "rubric_mismatch") throw failure.version;
    if (reply.status === "unavailable") throw failure.service;
    if (reply.status === "not_paired") throw notPaired;
    return reply;
  });
  if (state) {
    try { return await check(state); }
    catch (error) {
      // A network failure, trial restriction or service outage must never discard a valid credential.
      if (error !== notPaired || !interactive) throw error;
      await deps.forget();
    }
  }
  if (!interactive) throw notPaired;
  return check(await deps.pair());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.slice(2).join(" ") !== "check once") throw notPaired;
    console.log(await runHelper(await load(), !!process.stdin.isTTY && !!process.stdout.isTTY));
  } catch (error) {
    console.error(Object.values(failure).find(problem => problem === error)?.message ?? "Reader unavailable");
    process.exitCode = 1;
  }
}

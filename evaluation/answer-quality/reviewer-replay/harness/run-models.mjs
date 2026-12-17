// Runs the answering models on the replay prompts through `claude -p` on the owner's Claude plan (claude.ai login, never
// an API key): a clean environment (HOME and PATH only), restricted mode, no tools, no MCP servers, no slash commands,
// no saved session, from an empty directory outside the repository. At most three processes at once. Every run's init
// event must show apiKeySource "none"; any other value stops everything before another run starts.
//   node run-models.mjs --jobs <case>:<pass>:<arm>:<model>:<n>[,...] [--concurrency 3] [--seed 1]
// Token counts are not kept: a usage number once matched a private-map total by coincidence (the pre-push
// check), and the replay needs only the reply, its timing and the auth source.
// One file per run: ../raw/<case>/<pass>/<arm>/<model>/run-<NN>.json (the next free number).
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const HERE = import.meta.dirname;
const BASE = path.join(HERE, "..");
const PROMPTS = path.join(BASE, "inputs", "prompts");
const WORK = process.env.REPLAY_WORKDIR ?? "/tmp/claude-1000/s/718362176799/scratchpad/replay-work";
const sha = (text) => createHash("sha256").update(text).digest("hex");

const { values } = parseArgs({ options: {
  jobs: { type: "string" }, concurrency: { type: "string", default: "3" }, seed: { type: "string", default: "1" },
  "prompt-dir": { type: "string", default: PROMPTS },
} });
const concurrency = Math.min(3, Number(values.concurrency));
fs.mkdirSync(WORK, { recursive: true });
const mcpConfig = path.join(WORK, "mcp.json");
fs.writeFileSync(mcpConfig, JSON.stringify({ mcpServers: {} }));
const STOP = path.join(WORK, "STOP");
if (fs.existsSync(STOP)) throw new Error(`${STOP} exists: an earlier run did not use the plan login; investigate first`);

const system = fs.readFileSync(path.join(values["prompt-dir"], "system-prompt.txt"), "utf8");
const queue = [];
for (const spec of values.jobs.split(",")) {
  const [id, pass, arm, model, n] = spec.split(":");
  const prompt = fs.readFileSync(path.join(values["prompt-dir"], id, pass, `${arm}.txt`), "utf8");
  for (let i = 0; i < Number(n); i += 1) queue.push({ id, pass, arm, model, prompt });
}
// Interleave arms and models in a seeded shuffle, so time of day and plan load fall on every cell alike.
let state = createHash("sha256").update(values.seed).digest().readUInt32BE(0) || 1;
const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 2 ** 32; };
for (let i = queue.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }

function nextFile(job) {
  const dir = path.join(BASE, "raw", job.id, job.pass, job.arm, job.model);
  fs.mkdirSync(dir, { recursive: true });
  for (let n = 1; ; n += 1) {
    const file = path.join(dir, `run-${String(n).padStart(2, "0")}.json`);
    try { fs.writeFileSync(file, "{}\n", { flag: "wx" }); return file; } catch { /* taken */ }
  }
}

let stopped = false;
const children = new Set();
function runOne(job) {
  return new Promise((resolve) => {
    const file = nextFile(job);
    const args = ["-p", "--model", job.model, "--restricted", "--strict-mcp-config", "--mcp-config", mcpConfig,
      "--disable-slash-commands", "--tools", "", "--no-session-persistence", "--system-prompt", system,
      "--output-format", "stream-json", "--verbose"];
    const started = Date.now();
    const child = spawn("claude", args, { cwd: WORK, env: { HOME: process.env.HOME, PATH: process.env.PATH },
      stdio: ["pipe", "pipe", "pipe"] });
    children.add(child);
    let out = ""; let err = ""; let init;
    child.stdout.on("data", (chunk) => {
      out += chunk;
      if (init === undefined) {
        for (const line of out.split("\n")) {
          try {
            const event = JSON.parse(line);
            if (event.type === "system" && event.subtype === "init") {
              init = event;
              if (event.apiKeySource !== "none") {
                stopped = true;
                fs.writeFileSync(STOP, `apiKeySource ${event.apiKeySource} in ${file}\n`);
                for (const running of children) running.kill("SIGTERM");
              }
            }
          } catch { /* partial line */ }
        }
      }
    });
    child.stderr.on("data", (chunk) => { err += chunk; });
    child.stdin.end(job.prompt);
    child.on("close", (code) => {
      children.delete(child);
      const events = out.split("\n").flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
      const result = events.findLast((event) => event.type === "result");
      const record = {
        case: job.id, pass: job.pass, arm: job.arm, model_requested: job.model,
        prompt_sha256: sha(job.prompt), system_prompt_sha256: sha(system),
        started_at: new Date(started).toISOString(), wall_ms: Date.now() - started, exit_code: code,
        init: init === undefined ? null : { apiKeySource: init.apiKeySource, model: init.model,
          claude_code_version: init.claude_code_version, tools: init.tools, mcp_servers: init.mcp_servers },
        result: result === undefined ? null : { text: result.result, is_error: result.is_error, subtype: result.subtype,
          duration_ms: result.duration_ms, num_turns: result.num_turns,
          models_used: Object.keys(result.modelUsage ?? {}),
          notional_list_cost_usd: result.total_cost_usd },
        stderr_tail: err.slice(-1500),
      };
      fs.writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
      process.stdout.write(`${path.relative(BASE, file)} exit ${code} ${record.wall_ms} ms key ${init?.apiKeySource} ` +
        `${result?.is_error ? "ERROR " : ""}${(result?.result ?? "").length} chars\n`);
      resolve();
    });
  });
}

const workers = Array.from({ length: concurrency }, async () => {
  while (queue.length > 0 && !stopped) await runOne(queue.shift());
});
await Promise.all(workers);
if (stopped) { process.stderr.write(`STOPPED: ${fs.readFileSync(STOP, "utf8")}`); process.exit(2); }

// Evaluation only. No dependency on the live service, its account, lookups or stores.
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { protocolSections, type ProtocolName } from "@askrigor/protocol";
import { z } from "zod";

type Packet = {
  id: string; opening: string; instruction: string;
  conditions: { seconds: number; max_words: number; access: string; model: string };
};

export const isolationPolicy = "frozen-core-offline-v1";
const imageId = z.string().regex(/^sha256:[a-f0-9]{64}$/u);
const hash = (data: string) => createHash("sha256").update(data).digest("hex");
const boundary = "Use the supplied evidence only. There is no access to Atlas, web, tools, accounts, records, " +
  "memory or earlier answers. Skip retrieval instructions. Never claim to have searched or checked external sources. " +
  "If the evidence cannot settle the question, say so. Return only a JSON object with one string field, answer.";

function core(name: ProtocolName, file: string) {
  const bytes = readFileSync(new URL("../protocols/" + file, import.meta.url));
  return protocolSections(name, bytes.toString("utf8")).filter(section => section.core)
    .map(section => bytes.subarray(section.byte_start, section.byte_end_exclusive).toString("utf8")).join("\n");
}

// Only the shared, versioned rule text. Never load the skill, a case archive, Atlas or an MCP catalog.
function instructions() {
  return [core("universal", "Universal_Instructions.xml"), core("hrp", "HRP_Full.xml"), boundary].join("\n");
}

export class RetrievalReferenceError extends Error {}

// Scan keys and values before JSON escaping can hide a word boundary after a newline or tab.
// A reviewer still has to verify that the evidence was independently prepared.
export function rejectRetrieval(value: unknown) {
  const pending = [value];
  while (pending.length) {
    const item = pending.pop();
    if (item && typeof item === "object") {
      for (const [key, child] of Object.entries(item)) pending.push(key, child);
    } else if (typeof item === "string") {
      const content = item.normalize("NFKC").replaceAll("\\/", "/");
      if (/askrigor\s*\.\s*com\/|\/atlas(?:[/?#]|\b)|\b[PF]-\d{4,}\b|\batlas[ _-](?:lookup|checked|reuse|finding|receipt)|search_research_frontiers|\bresearch_receipt\b/iu.test(content)) {
        throw new RetrievalReferenceError("Atlas or saved research reference found. Exclude the whole trial and use independent cases.");
      }
    }
  }
}

type Observation = { id: string; answer: string; latency_ms: number; actual_cost_usd: null; conditions_matched: true };

export function binding(modelImage: string, packets: Packet[], results: Observation[]) {
  return {
    policy: isolationPolicy, image: imageId.parse(modelImage), core_sha256: hash(instructions()),
    packets_sha256: hash(JSON.stringify(packets)), answers_sha256: hash(JSON.stringify(results)),
  };
}

function docker(args: string[], seconds: number, input?: string) {
  // A Docker context can select a remote daemon, and the CLI can forward configured proxies.
  const home = mkdtempSync(join(tmpdir(), "askrigor-docker-"));
  try {
    return spawnSync("docker", args, { input, encoding: "utf8", timeout: seconds * 1000, maxBuffer: 512_000,
      stdio: ["pipe", "pipe", "ignore"], env: { PATH: process.env.PATH, HOME: home, DOCKER_CONFIG: home,
        DOCKER_HOST: "unix:///var/run/docker.sock" } });
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

function cleanImage(id: string) {
  const check = docker(["image", "inspect", "--format", "{{json .Config.Volumes}}", id], 10);
  if (check.error || check.status !== 0 || !["null", "{}"].includes(check.stdout.trim())) {
    throw new Error("Use a reviewed local model image with no volumes. No pull or fallback is permitted.");
  }
}

// One reviewed local weights-only image selected by the operator, not by the design or model.
// Its offline adapter reads one JSON object from stdin. A tool request is never dispatched.
export function isolatedAnswers(modelImage: string, packets: Packet[], blocked: (id: string, cause: string) => void) {
  const image = imageId.parse(modelImage);
  const protocol = instructions();
  rejectRetrieval(packets);
  rejectRetrieval(protocol);
  cleanImage(image);
  const answers: Observation[] = [];
  for (const packet of packets) {
    const { opening, instruction, conditions } = packet;
    const payload = JSON.stringify({ protocol, opening, instruction, max_words: conditions.max_words }) + "\n";
    const name = "askrigor-replay-" + randomUUID();
    const started = performance.now();
    const result = docker(["run", "--pull=never", "--rm", "--network=none", "--read-only", "--cap-drop=ALL",
      "--security-opt=no-new-privileges", "--user=65534:65534", "--pids-limit=128", "--no-healthcheck",
      "--log-driver=none", "--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=128m", "--env=HOME=/tmp",
      "--name=" + name, "--interactive", image], conditions.seconds, payload);
    const fail = (cause: string): never => {
      blocked(packet.id, cause);
      throw new Error("Isolated replay stopped. Discard all arms. No tool request was forwarded.");
    };
    if (result.error || result.status !== 0) {
      docker(["rm", "-f", name], 10);
      return fail("worker_failed");
    }
    let raw: unknown;
    try { raw = JSON.parse(result.stdout); } catch { return fail("invalid_output"); }
    const response = z.strictObject({ answer: z.string().trim().min(1) }).safeParse(raw);
    try { rejectRetrieval(raw); } catch { return fail("retrieval_reference"); }
    if (!response.success) return fail("tool_request_or_invalid_output");
    if (response.data.answer.split(/\s+/u).length > conditions.max_words) return fail("length_limit");
    answers.push({ id: packet.id, ...response.data, latency_ms: Math.round(performance.now() - started),
      actual_cost_usd: null, conditions_matched: true });
  }
  const receipt = binding(image, packets, answers);
  if (receipt.core_sha256 !== hash(protocol)) throw new Error("Protocol changed during replay. Discard this trial.");
  return { answers, receipt };
}

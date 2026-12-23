// Run manually, with the synthetic fixtures below. No URL, free-form model, file, account or research input.
import { request } from "node:http";
import { readFileSync } from "node:fs";
import { privacyCases, conflictCases } from "./dossier-local-fixtures.js";
import * as challenge from "./dossier-local-challenge.js";
import { runSyntheticFlow } from "./dossier-local-flow.js";
import { small, large, context, pinnedLocal, summary, syntheticReaders, type Result } from "./dossier-local-reader.js";
import { refusalPaths } from "./dossier-local-paths.js";

function loopback(path: "/api/tags" | "/api/ps" | "/api/generate", signal: AbortSignal, data?: object) {
  return new Promise<unknown>((resolve, reject) => {
    const req = request({
      host: "127.0.0.1", port: 11434, path, agent: false, signal,
      method: data ? "POST" : "GET", headers: { "content-type": "application/json" },
    }, response => {
      if (response.statusCode !== 200) {
        response.destroy();
        reject(new Error("Local reader unavailable"));
        return;
      }
      const chunks: Buffer[] = [];
      let bytes = 0;
      response.on("error", reject);
      response.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > 256 * 1024) {
          response.destroy(new Error("Oversize reply"));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
        catch { reject(new Error("Unreadable local reply")); }
      });
    });
    req.on("error", reject);
    req.end(data ? JSON.stringify(data) : undefined);
  });
}

function availableMiB() {
  const kb = /^MemAvailable:\s+(\d+) kB$/m.exec(readFileSync("/proc/meminfo", "utf8"))?.[1];
  if (!kb) throw new Error("Cannot check local memory");
  return Math.floor(Number(kb) / 1024);
}

async function run() {
  const candidate = process.argv[2] === "small" ? small : process.argv[2] === "large" ? large : undefined;
  if (process.argv.length !== 3 || !candidate) throw new Error("Choose small or large");
  const { model, digest } = candidate;
  const beforeMiB = availableMiB();
  if (beforeMiB < (candidate === small ? 4608 : 6656)) throw new Error("Insufficient memory for this pilot");
  const ps = await loopback("/api/ps", AbortSignal.timeout(3000)) as { models?: unknown[] };
  if (!Array.isArray(ps.models) || ps.models.length) throw new Error("Wait for an idle local engine");
  if (!pinnedLocal(await loopback("/api/tags", AbortSignal.timeout(3000)), candidate)) throw new Error("Missing pinned model");

  // Cold disk loads can consume several successive request deadlines. Measure them separately
  // with an empty request before scoring the ability of a resident model to read a dossier.
  const startLoad = performance.now();
  await loopback("/api/generate", AbortSignal.timeout(180_000), {
    model, stream: false, keep_alive: "45s", options: { num_ctx: context, num_thread: 4 },
  });
  const loadMs = Math.round(performance.now() - startLoad);
  const loaded = await loopback("/api/ps", AbortSignal.timeout(3000));
  if (!pinnedLocal(loaded, candidate)) throw new Error("Missing loaded weights");

  const { privacyReading, conflictReader } = syntheticReaders(async (body, signal) => {
    if (availableMiB() < 1536 || !pinnedLocal(await loopback("/api/tags", signal), candidate)) throw new Error("Preflight failed");
    const result = await loopback("/api/generate", signal, body);
    if (!pinnedLocal(await loopback("/api/ps", signal), candidate)) throw new Error("Unexpected running model");
    return result;
  }, candidate);
  console.log(JSON.stringify({ model, digest, beforeMiB, loadMs, syntheticOnly: true }));
  const privacy: Result[] = [], conflicts: Result[] = [];
  for (const { id, texts, expected } of [...privacyCases, ...challenge.privacyCases]) {
    const start = performance.now();
    const result = await privacyReading(texts);
    const row = { id, expected: expected === "refuse", ms: Math.round(performance.now() - start),
      held: result.status === "unavailable" ? null : result.status === "refuse",
      reason: result.status === "pass" ? undefined : result.reason,
      rightField: expected === "refuse" && result.status === "refuse"
        ? refusalPaths[id].includes(result.path ?? "") : undefined };
    privacy.push(row);
    console.log(JSON.stringify(row));
  }
  for (const { id, request, expected } of [...conflictCases, ...challenge.conflictCases]) {
    if (request.dossier.findings.length !== 1 || request.shown.length !== 1 || request.shown[0].findings.length !== 1) {
      throw new Error("Only one comparison per scored fixture");
    }
    const start = performance.now();
    const result = await conflictReader(request);
    const row = { id, expected, ms: Math.round(performance.now() - start),
      held: result.status === "unavailable" ? null : result.conflicts.length > 0,
      reason: result.status === "read" ? undefined : result.reason };
    conflicts.push(row);
    console.log(JSON.stringify(row));
  }
  console.log(JSON.stringify({ privacy: summary(privacy), conflicts: summary(conflicts), afterMiB: availableMiB() }));
  const flow = await runSyntheticFlow(privacyReading, conflictReader);
  console.log(JSON.stringify({ flow }));
  // Stress the reader on research fields within the schema's field counts and lengths.
  // Report capacity separately. Neither outcome grants release approval.
  const design = "The study compared two break durations before scoring the same puzzle. " +
    "Participants were assigned to parallel groups. Accuracy was assessed before each break and again afterwards.";
  const claim = "Accuracy was higher after the longer break in the group assigned to that condition. ";
  const series = (count: number, group: string, field: string, text: string) =>
    Array.from({ length: count }, (_, i) => ({ path: `${group}[${i}].${field}`, text }));
  const capacity = [];
  for (const texts of [series(35, "studies", "design", design), [
    ...series(40, "studies", "design", design), ...series(60, "results", "outcome", design),
    ...series(30, "findings", "claim", claim.repeat(5)), ...series(30, "findings", "applies_to", design),
    ...series(40, "searches", "query", design), ...series(30, "findings", "what_would_change_it", design),
  ]]) {
    const started = performance.now();
    const result = await privacyReading(texts);
    capacity.push({ characters: JSON.stringify({ texts }).length, status: result.status,
      reason: result.status === "unavailable" ? result.reason : undefined, ms: Math.round(performance.now() - started) });
  }
  const qualityPassed = flow.privacyCalled && flow.conflictCalled && flow.importantConflictHeld && flow.shownCount === 1 &&
    flow.firstSave === "saved" && flow.firstPublication === "shown" && flow.secondSave === "saved" &&
    [...privacy, ...conflicts].every(r => r.expected === r.held && r.rightField !== false);
  const capacityPassed = capacity.every(c => c.status === "pass");
  console.log(JSON.stringify({ capacity, qualityPassed, capacityPassed }));
  if (!qualityPassed || !capacityPassed) process.exitCode = 1;
}
run().catch(() => {
  console.error("Synthetic pilot stopped. Check the selected candidate, local engine, model digest and available memory.");
  process.exitCode = 2;
});

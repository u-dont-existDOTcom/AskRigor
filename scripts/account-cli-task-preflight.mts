import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

const taskSchema = z.object({
  schemaVersion: z.literal(1),
  taskId: z.literal("askrigor-account-ceilings-local-cli-v1"),
  status: z.enum(["active", "ready_for_protected_merge", "complete"]),
  exclusive: z.literal(true),
  requiredBranch: z.literal("task/askrigor-account-ceilings-local-cli-20261207"),
  baselineCommit: z.string().regex(/^[0-9a-f]{40}$/u),
  assuranceLane: z.enum(["iteration", "decision", "release"]),
  preflightCommand: z.literal("npm run account-cli:preflight"),
  completionCommand: z.literal("npm run account-cli:acceptance"),
  currentState: z.literal("docs/state/2026-12-07-account-ceilings-local-cli-CURRENT-STATE.md"),
  activeLessonContract: z.literal("docs/state/2026-12-07-account-ceilings-local-cli-ACTIVE-LESSON-CONTRACT.json"),
}).passthrough();

function git(root: string, args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

async function main(): Promise<void> {
  const root = git(process.cwd(), ["rev-parse", "--show-toplevel"]);
  const task = taskSchema.parse(JSON.parse(
    await readFile(join(root, "tasks", "ACTIVE-TASK.json"), "utf8"),
  ));
  const branch = process.env.GITHUB_HEAD_REF || git(root, ["branch", "--show-current"]);
  if (branch !== task.requiredBranch) {
    throw new Error(`ACTIVE_TASK_BRANCH_MISMATCH expected=${task.requiredBranch} actual=${branch || "detached"}`);
  }

  // GitHub's pull_request checkout is shallow. Fetch the full task branch history so the baseline ancestry
  // assertion is meaningful; fetching the baseline commit alone would leave the intervening graph unavailable.
  if (git(root, ["rev-parse", "--is-shallow-repository"]) === "true") {
    try {
      execFileSync("git", ["-C", root, "fetch", "--no-tags", "--unshallow", "origin", branch], {
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch {
      execFileSync("git", ["-C", root, "fetch", "--no-tags", "origin", branch], {
        stdio: ["ignore", "pipe", "pipe"],
      });
    }
  }
  execFileSync("git", ["-C", root, "merge-base", "--is-ancestor", task.baselineCommit, "HEAD"], {
    stdio: "ignore",
  });

  const currentState = await readFile(join(root, task.currentState), "utf8");
  for (const required of [
    task.taskId,
    task.requiredBranch,
    task.baselineCommit,
    "Hosted GitHub verification is the remaining gate",
    "No paid model API inference",
  ]) {
    if (!currentState.includes(required)) {
      throw new Error(`ACTIVE_TASK_CURRENT_STATE_MISMATCH missing=${required}`);
    }
  }

  const contract = JSON.parse(await readFile(join(root, task.activeLessonContract), "utf8")) as {
    hardInvariants?: string[];
    acceptance?: string[];
  };
  const invariants = contract.hardInvariants ?? [];
  const acceptance = contract.acceptance ?? [];
  for (const required of [
    "Paid model API inference is USD 0",
    "No per-account daily call ceilings",
    "All three final AI readings are caller-owned by default",
    "Learn mode remains available for caller-owned development-account planning",
  ]) {
    if (!invariants.some((item) => item.includes(required))) {
      throw new Error(`ACTIVE_LESSON_INVARIANT_MISSING ${required}`);
    }
  }
  for (const required of [
    "Planner permits more than 20 distinct calls per account/day",
    "Reviewer permits more than 20 distinct calls per account/day",
    "Test learn-mode activation in caller-owned mode",
  ]) {
    if (!acceptance.some((item) => item.includes(required))) {
      throw new Error(`ACTIVE_LESSON_ACCEPTANCE_MISSING ${required}`);
    }
  }

  process.stdout.write(`${JSON.stringify({
    status: "READY",
    task_id: task.taskId,
    task_status: task.status,
    branch,
    head: git(root, ["rev-parse", "HEAD"]),
    baseline: task.baselineCommit,
    lesson_invariants: invariants.length,
    acceptance_checks: acceptance.length,
  })}\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "unknown account-cli preflight failure";
  process.stderr.write(`Account-cli preflight failed: ${message}\n`);
  process.exitCode = 1;
});

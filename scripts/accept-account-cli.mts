import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const FOCUSED_TESTS = [
  "tests/research-planner.test.ts",
  "tests/first-look.test.ts",
  "tests/own-ai-plan-additions.test.ts",
  "tests/findings-save.test.ts",
  "tests/research-reviewer.test.ts",
  "tests/research-reviewer-final-check.test.ts",
  "tests/research-steering.test.ts",
  "tests/final-check-caller-readings.test.ts",
  "tests/atlas-account-features.test.ts",
  "tests/gemini-sign-in-server.test.ts",
  "tests/chat-work-authority-policy.test.ts",
] as const;

async function main(): Promise<void> {
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
    cwd: process.cwd(), encoding: "utf8",
  }).trim();

  // Build the workspace packages first: Vitest resolves @askrigor/evidence-repository through its dist entrypoint.
  // Typechecking is deterministic and uses no provider; the full verify job repeats it as part of its normal gate.
  execFileSync("timeout", ["1800", "npm", "run", "typecheck"], {
    cwd: root, stdio: "inherit",
  });

  // Fake clients only. This task never authorizes live or paid model inference.
  execFileSync("timeout", ["1800", "npm", "run", "test:run", "--", ...FOCUSED_TESTS], {
    cwd: root, stdio: "inherit",
  });

  // The focused tests assert behavior (including rollback and shared budget refusals). Do not present
  // text searches on source or comments as independent acceptance gates.
  const policy = await readFile(join(root, "governance/chat-work-authority-policy.json"), "utf8");
  const authority = JSON.parse(policy) as { ownerAuthority?: { paidModelInferenceAllowed?: boolean; maximumModelApiSpendUsd?: number } };
  if (authority.ownerAuthority?.paidModelInferenceAllowed !== false ||
      authority.ownerAuthority.maximumModelApiSpendUsd !== 0) {
    throw new Error("ZERO_SPEND_OWNER_AUTHORITY_NOT_PRESERVED");
  }

  process.stdout.write(`${JSON.stringify({
    status: "PASS",
    typecheck: "PASS",
    focused_tests: { status: "PASS", files: FOCUSED_TESTS },
    recorded_owner_zero_spend_authority: "PASS",
  })}\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "unknown account-cli acceptance failure";
  process.stderr.write(`Account-cli acceptance failed: ${message}\n`);
  process.exitCode = 1;
});

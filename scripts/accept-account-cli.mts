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

  const read = (path: string) => readFile(join(root, path), "utf8");
  const [planner, reviewer, steering, config, trial, ownAi, accessTool, registerTools, finalMessages,
    atlas, privacy, policy, vitestConfig] = await Promise.all([
    read("apps/research-mcp/src/research-planner.ts"),
    read("apps/research-mcp/src/research-reviewer.ts"),
    read("apps/research-mcp/src/research-steering.ts"),
    read("apps/research-mcp/src/config.ts"),
    read("apps/research-mcp/src/research-trial.ts"),
    read("apps/research-mcp/src/own-ai-planner.ts"),
    read("apps/research-mcp/src/research-contributor-access-tool.ts"),
    read("apps/research-mcp/src/register-tools.ts"),
    read("apps/research-mcp/src/final-check-messages.ts"),
    read("apps/research-mcp/src/atlas/account-features.ts"),
    read("docs/privacy-data-map.md"),
    read("governance/chat-work-authority-policy.json"),
    read("vitest.config.ts"),
  ]);

  if (/accountDailyCalls\s*:/u.test(planner) || planner.includes('"account_limit"') ||
      reviewer.includes('"account_limit"') || steering.includes('"account_limit"')) {
    throw new Error("ACCOUNT_CALL_LIMIT_ENFORCEMENT_REMAINS");
  }
  if (!planner.includes("account_calls: _retired") || !planner.includes("return current;")) {
    throw new Error("LEGACY_ACCOUNT_COUNTERS_NOT_STRIPPED");
  }
  const plannerSave = planner.slice(planner.indexOf("const save"), planner.indexOf("const turnDay"));
  const reviewerSave = reviewer.slice(reviewer.indexOf("const save"), reviewer.indexOf("const turnDay"));
  if (/account_calls|accountDailyCalls/u.test(plannerSave + reviewerSave)) {
    throw new Error("ACCOUNT_COUNTERS_STILL_PERSISTED");
  }
  // The fix round of draft #650, point 3: ASKRIGOR_OWN_AI_PLANNER is a real setting (off, trial, dev) with no test
  // seam, and mode trial keeps the comparison's two arms, AskRigor's paid planner among them (owner answer 494a).
  if (!config.includes('mode === "trial" || mode === "dev" ? mode : "off"') ||
      `${config}${registerTools}${accessTool}${vitestConfig}`.includes("ASKRIGOR_TEST_LEGACY_SERVER_PLANNER")) {
    throw new Error("OWN_AI_PLANNER_SWITCH_NOT_A_REAL_SETTING");
  }
  if (!trial.includes('window.ownAiPlanner === true ? "own_ai" : "paid"') ||
      !trial.includes('if (modes.ownAiPlanner === "dev") return "own_ai";')) {
    throw new Error("COMPARISON_ARMS_NOT_KEPT");
  }
  if (!ownAi.includes("menu_history: ") || !ownAi.includes("never call a paid model API or fall back to one")) {
    throw new Error("CALLER_OWNED_PLANNING_INSTRUCTION_INCOMPLETE");
  }
  if (!accessTool.includes("ownAiPlannerRequest(plannerRules, given, ownAiAlways ? { menuHistory } : undefined)") ||
      !accessTool.includes("...(ownAiAlways ? [historyBinding] : [])])")) {
    throw new Error("LEARN_MODE_HISTORY_NOT_BOUND_TO_CALLER_PLAN");
  }
  if (!/options\.mcpSurface !== "\/mcp\/gemini" &&\s+ownAiPlannerModeFromEnv\(\) === "dev"/u.test(registerTools)) {
    throw new Error("DEV_FINAL_READINGS_NOT_CALLER_OWNED_BY_DEFAULT");
  }
  if (!/never a paid model "\s*\+\s*"API/u.test(finalMessages)) {
    throw new Error("CALLER_READINGS_NOTE_MISSING_ZERO_SPEND_RULE");
  }
  if (!atlas.includes("callerOwnedAi") || !atlas.includes("CALLER_READINGS_IN_APPS") ||
      !privacy.toLowerCase().includes("caller-owned learn-mode history") ||
      !privacy.replace(/\s+/gu, " ").includes("the server cannot reach a command-line AI on the owner's laptop")) {
    throw new Error("ACCOUNT_OR_PRIVACY_DISCLOSURE_INCOMPLETE");
  }
  const authority = JSON.parse(policy) as { ownerAuthority?: { paidModelInferenceAllowed?: boolean; maximumModelApiSpendUsd?: number } };
  if (authority.ownerAuthority?.paidModelInferenceAllowed !== false ||
      authority.ownerAuthority.maximumModelApiSpendUsd !== 0) {
    throw new Error("ZERO_SPEND_OWNER_AUTHORITY_NOT_PRESERVED");
  }

  process.stdout.write(`${JSON.stringify({
    status: "PASS",
    typecheck: "PASS",
    focused_test_files: FOCUSED_TESTS.length,
    static_gates: [
      "no planner/reviewer per-account call ceiling",
      "legacy counter values stripped; empty rollback field only (focused writer tests)",
      "shared USD budgets preserved",
      "ASKRIGOR_OWN_AI_PLANNER off, trial and dev, with the comparison's paid arm kept",
      "caller-owned planning and learn-mode receipt binding (dev)",
      "three caller-owned final readings for dev accounts with dev, Gemini route excepted",
      "Atlas/privacy disclosures and owner zero-spend authority",
    ],
  })}\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "unknown account-cli acceptance failure";
  process.stderr.write(`Account-cli acceptance failed: ${message}\n`);
  process.exitCode = 1;
});

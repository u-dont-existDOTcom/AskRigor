import { access, readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

const rootFile = (path: string) => new URL(`../${path}`, import.meta.url);

describe("external evaluation current-slice contract", () => {
  it("preserves the suspended canonical parent program while the owner-prioritized draft task holds the active lock", async () => {
    const task = JSON.parse(
      await readFile(rootFile("tasks/ACTIVE-TASK.json"), "utf8"),
    ) as Record<string, unknown>;
    const suspended = JSON.parse(
      await readFile(rootFile("tasks/suspended/2026-09-01-askrigor-external-evaluation-contribution-v1.json"), "utf8"),
    ) as Record<string, unknown>;
    const checkpoint = await readFile(
      rootFile("docs/state/MAST-FOUR-ARM-BASE-BLINDED-EVALUATION-CURRENT-STATE.md"),
      "utf8",
    );

    expect(task).toMatchObject({
      taskId: "askrigor-analysis-decision-map-prototype-v1",
      status: "active",
      exclusive: true,
      requiredBranch: "task/analysis-decision-map-prototype-20261207",
      pullRequest: 651,
      baselineCommit: "578cc6fd6c15e4b57419dccd81bcf850622a7f76",
    });
    expect(suspended).toMatchObject({
      taskId: "askrigor-external-evaluation-contribution-v1",
      status: "suspended_by_owner_priority",
      exclusive: false,
      requiredBranch: "task/mast-four-arm-zero-spend-harness-20260901",
      baselineCommit: "88eb6d252d7b7547d3a2039872bddc96707fee9e",
      previousLock: {
        repository: "u-dont-existDOTcom/AskRigor",
        ref: "578cc6fd6c15e4b57419dccd81bcf850622a7f76",
        path: "tasks/ACTIVE-TASK.json",
        sha256: "b90af39f238488689100dabfcbaaa337992295dd4b70c436117cbed827a0cd18",
      },
      parentOutcomeStatus: "OPEN",
    });
    expect(suspended.suspensionReason).toContain("parent outcome remains open");
    expect(suspended.resumeCondition).toContain("owner explicitly reprioritizes");
    expect(checkpoint).toContain("Suspension note — 2026-12-08");
  });

  it("provides branch-bound preflight, authority, and fail-closed acceptance commands", async () => {
    const packageJson = JSON.parse(
      await readFile(rootFile("package.json"), "utf8"),
    ) as { scripts?: Record<string, string> };

    expect(packageJson.scripts?.["external-evaluation:preflight"]).toBe(
      "tsx scripts/external-evaluation-task-preflight.mts",
    );
    expect(packageJson.scripts?.["external-evaluation:acceptance"]).toBe(
      "tsx scripts/accept-external-evaluation.mts",
    );
    expect(packageJson.scripts?.["validate:chat-work-authority"]).toBe(
      "tsx scripts/validate-chat-work-authority-policy.mts",
    );
    for (const path of [
      "scripts/external-evaluation-task-preflight.mts",
      "scripts/accept-external-evaluation.mts",
      "scripts/validate-chat-work-authority-policy.mts",
      "scripts/accept-zero-spend-chatgpt-mast-smoke.mts",
      "scripts/prepare-zero-spend-mast-four-arm-base-pilot.mts",
      "scripts/accept-zero-spend-mast-four-arm-base-generation.mts",
      "scripts/zero-spend-mast-four-arm-base-evaluation.mts",
      "scripts/prepare-zero-spend-mast-four-arm-base-evaluation.mts",
      "scripts/validate-zero-spend-mast-evaluator-output.mts",
      "scripts/record-zero-spend-mast-evaluator-attempt.mts",
      "scripts/mast-blinded-evaluator-source-bridge.py",
      "scripts/zero-spend-mast-four-arm-base-evaluation-v2.mts",
      "scripts/prepare-zero-spend-mast-four-arm-base-evaluation-v2.mts",
      "scripts/validate-zero-spend-mast-evaluator-output-v2.mts",
      "scripts/record-zero-spend-mast-evaluator-attempt-v2.mts",
      "scripts/initialize-zero-spend-mast-j3-latest-restart-v2.mts",
      "scripts/verify-zero-spend-mast-j3-latest-pre-send-v2.mts",
      "scripts/capture-zero-spend-mast-j3-valid-v2.mts",
      "scripts/zero-spend-mast-four-arm-base-unblind-gate-v1.mts",
      "scripts/unblind-zero-spend-mast-four-arm-base-gate-v1.mts",
      "scripts/zero-spend-mast-four-arm-base-unblind-join-repair-v1.mts",
      "scripts/repair-zero-spend-mast-four-arm-base-unblind-join-v1.mts",
      "scripts/zero-spend-mast-post-gate-evidence-export-v1.mts",
      "scripts/export-zero-spend-mast-post-gate-evidence-v1.mts",
      "scripts/synthetic-consumer-transport-preflight.mts",
      "scripts/run-synthetic-consumer-transport-preflight.mts",
      "tests/synthetic-consumer-transport-preflight.test.ts",
      "docs/directives/2026-09-06-nonclinical-consumer-transport-preflight.json",
      "governance/chat-work-authority-policy.json",
      "docs/directives/2026-09-01-zero-spend-chatgpt-mast-operational-smoke.json",
      "docs/directives/2026-09-01-zero-spend-chatgpt-mast-consumer-tool-transport-amendment.json",
      "docs/directives/2026-09-02-mast-runtime-admission-recovery.json",
      "docs/directives/2026-09-02-mast-live-lineage-admission-narrow-port.json",
      "docs/directives/2026-09-02-mast-live-admission-credential-bootstrap.json",
      "docs/directives/2026-09-02-zero-spend-chatgpt-mast-blinded-evaluator-transport.json",
      "docs/directives/2026-09-02-zero-spend-chatgpt-mast-blinded-evaluator-transport-v2-recovery.json",
      "docs/directives/2026-09-05-zero-spend-chatgpt-mast-j3-latest-restart.json",
      "docs/state/CODEX-CHAT-WORK-HOTFIX-CURRENT-STATE.md",
      "docs/state/MAST-FOUR-ARM-BASE-PILOT-CURRENT-STATE.md",
      "docs/state/MAST-FOUR-ARM-BASE-PILOT-ACTIVE-LESSON-CONTRACT.json",
      "docs/state/MAST-FOUR-ARM-BASE-EVALUATION-ACTIVE-LESSON-CONTRACT.json",
      "docs/state/MAST-FOUR-ARM-BASE-BLINDED-EVALUATION-CURRENT-STATE.md",
      "docs/audits/2026-09-01-mast-noharm-pilot-freeze-protected-merge.json",
      "docs/audits/2026-09-02-mast-runtime-admission-unavailable.json",
      "docs/audits/2026-09-02-mast-live-runtime-admission-accepted.json",
      "docs/audits/2026-09-02-zero-spend-chatgpt-mast-four-arm-base-generation-accepted.json",
      "docs/audits/2026-09-02-mast-blinded-evaluator-live-runtime-admission-accepted.json",
      "docs/audits/2026-09-02-mast-blinded-evaluator-v1-transport-retired.json",
      "docs/audits/2026-09-02-mast-blinded-evaluator-v2-live-runtime-admission-accepted.json",
      "docs/audits/2026-09-05-mast-j3-latest-restart-source-receipt.json",
      "docs/audits/2026-09-06-mast-blinded-evaluation-v2-final-accepted.json",
      "docs/audits/2026-09-06-mast-post-gate-evidence-export-blocked.json",
      "docs/audits/2026-09-06-mast-preserved-archive-delivered.json",
      "docs/audits/2026-09-06-mast-source-access-provenance-collected.json",
      "docs/audits/2026-09-06-mast-source-reference-census-returned.json",
      "docs/superpowers/plans/2026-09-06-mast-four-arm-base-post-gate-closeout.md",
    ]) {
      await expect(access(rootFile(path))).resolves.toBeUndefined();
    }
  });

  it("requires public rights/provenance and private-fixture receipts without public latent answers", async () => {
    for (const path of [
      "contributions/terminal-bench-science/source-family-rights-scan.json",
      "contributions/terminal-bench-science/source-family-rights-scan.md",
      "evaluation/terminal-bench/private-miniature-verifier-receipt.json",
      "evaluation/mast/preflight-manifest.json",
    ]) {
      await expect(access(rootFile(path))).resolves.toBeUndefined();
    }

    await expect(
      access(rootFile("evaluation/terminal-bench/private-fixture.json")),
    ).rejects.toBeDefined();
    await expect(
      access(rootFile("evaluation/terminal-bench/latent-answers.json")),
    ).rejects.toBeDefined();
  });

  it("requires executable MAST and Terminal-Bench verifier surfaces", async () => {
    for (const path of [
      "evaluation/mast/src/paired-condition.ts",
      "evaluation/mast/src/openai-adapter.ts",
      "evaluation/mast/src/preflight.ts",
      "evaluation/terminal-bench/verifier-contract.ts",
      "tests/external-evaluation-mast.test.ts",
      "tests/terminal-bench-miniature-verifier.test.ts",
    ]) {
      await expect(access(rootFile(path))).resolves.toBeUndefined();
    }
  });
});

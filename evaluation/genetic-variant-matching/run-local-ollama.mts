import { createHash } from "node:crypto";
import { canonicalSha256 } from "../terminal-bench/verifier-contract.js";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import {
  BASELINE_SYSTEM_INSTRUCTIONS,
  createPairedGeneticBenchmarkConditions,
  loadCanonicalGeneticVariantRule,
} from "./src/paired-conditions.js";
import {
  scoreMatchingBenchmark,
  type MatchingCaseInput,
  type MatchingGold,
} from "./src/score.js";

const ROOT = resolve(import.meta.dirname, "../..");
const BASE = import.meta.dirname;
const MODEL = "orcarouter/Qwen3.8-27B-Uncensored:latest";
const OLLAMA = "http://127.0.0.1:11434";
const RUN_ID = process.argv.find(arg => arg.startsWith("--run-id="))?.slice("--run-id=".length)
  ?? "20261207-local-qwen27b-synthetic-v02-smoke-001";
if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/u.test(RUN_ID)) throw new Error("RUN_ID_INVALID");
const RUN_DIR = join(BASE, "runs", RUN_ID);
const RAW_DIR = join(RUN_DIR, "raw");
const PARSED_DIR = join(RUN_DIR, "parsed");
const PROMPT_DIR = join(RUN_DIR, "prompts");

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

async function fileText(path: string): Promise<string> {
  return readFile(path, "utf8");
}

async function exists(path: string): Promise<boolean> {
  try { await access(path); return true; } catch { return false; }
}

function parseRawResponse(raw: Record<string, unknown>, caseId: string): unknown {
  const message = raw.message as { content?: string } | undefined;
  const content = message?.content ?? "";
  try { return JSON.parse(content); }
  catch { return { caseId, parseFailure: true, rawContent: content }; }
}

async function main(): Promise<void> {
  const [packetText, goldText, schemaText, scoringSource, benchmarkReadme, scoringReadme] = await Promise.all([
    fileText(join(BASE, "fixtures", "development-packets-v0.2.0.json")),
    fileText(join(BASE, "fixtures", "development-gold-v0.2.0.json")),
    fileText(join(BASE, "schemas", "submission.schema.json")),
    fileText(join(BASE, "src", "score.ts")),
    fileText(join(BASE, "README.md")),
    fileText(join(BASE, "SCORING.md")),
  ]);
  const packets = JSON.parse(packetText) as { cases: MatchingCaseInput[]; dataKind: string; phase: string };
  const allGold = (JSON.parse(goldText) as { cases: MatchingGold[] }).cases;
  const schema = JSON.parse(schemaText) as Record<string, unknown>;
  if (packets.dataKind !== "SYNTHETIC" || packets.phase !== "DEVELOPMENT") {
    throw new Error("This local pilot accepts only synthetic DEVELOPMENT packets");
  }
  const caseLimitArg = process.argv.find(arg => arg.startsWith("--case-limit="));
  const caseLimit = caseLimitArg ? Number(caseLimitArg.split("=", 2)[1]) : 1;
  if (!Number.isInteger(caseLimit) || caseLimit < 1 || caseLimit > packets.cases.length) {
    throw new Error(`CASE_LIMIT_MUST_BE_1_TO_${packets.cases.length}`);
  }
  const selectedCases = packets.cases.slice(0, caseLimit);
  const selectedIds = new Set(selectedCases.map(item => item.caseId));
  const gold = allGold.filter(item => selectedIds.has(item.caseId));

  const tagsResponse = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(5000) });
  if (!tagsResponse.ok) throw new Error(`OLLAMA_TAGS_HTTP_${tagsResponse.status}`);
  const tags = await tagsResponse.json() as { models?: Array<{ name: string; digest: string }> };
  const modelInfo = tags.models?.find(item => item.name === MODEL);
  if (!modelInfo?.digest || !/^[a-f0-9]{64}$/u.test(modelInfo.digest)) {
    throw new Error("LOCAL_MODEL_NOT_FOUND_OR_DIGEST_INVALID");
  }

  const rule = await loadCanonicalGeneticVariantRule(ROOT);
  const fullHrpText = await fileText(join(ROOT, "protocols", "HRP_Full.xml"));
  const hrpSha256 = sha256(fullHrpText);
  const sharedSettings = {
    provider: "ollama-local",
    model: MODEL,
    snapshot: modelInfo.digest,
    executionSurface: "OLLAMA_LOCAL" as const,
    reasoningMode: "think=true",
    temperature: 0,
    topP: 1,
    maxOutputTokens: 600,
    tools: [],
    timeoutSeconds: 600,
    maximumRetries: 0,
    maximumSpendUsd: 0 as const,
  };
  const askrigorInstructions = [
    BASELINE_SYSTEM_INSTRUCTIONS,
    "Apply the following canonical AskRigor GeneticVariantDiscipline rule in addition to the task wrapper:",
    rule.ruleBytes,
  ].join("\n\n");
  const paired = createPairedGeneticBenchmarkConditions(sharedSettings, BASELINE_SYSTEM_INSTRUCTIONS, askrigorInstructions);

  if (process.argv.includes("--preflight")) {
    process.stdout.write(JSON.stringify({
      runId: RUN_ID,
      endpoint: OLLAMA,
      model: MODEL,
      modelDigest: modelInfo.digest,
      hrpVersion: rule.hrpVersion,
      hrpRuleSha256: rule.sha256,
      fullHrpSha256: hrpSha256,
      sharedSettingsSha256: paired.bare.sharedSettingsSha256,
      bareInstructionSha256: paired.bare.systemInstructionsSha256,
      askrigorInstructionSha256: paired.askrigor.systemInstructionsSha256,
      onlyDeclaredDifference: paired.onlyDeclaredDifference,
      maximumSpendUsd: 0,
      caseCount: selectedCases.length,
      totalAvailableCases: packets.cases.length,
      syntheticOnly: true,
    }, null, 2) + "\n");
    return;
  }

  const runConfig = {
    runId: RUN_ID,
    model: MODEL,
    modelDigest: modelInfo.digest,
    caseLimit,
    caseIds: selectedCases.map(item => item.caseId),
    sharedSettings,
    pairedConditionHashes: {
      bare: paired.bare.systemInstructionsSha256,
      askrigor: paired.askrigor.systemInstructionsSha256,
      shared: paired.bare.sharedSettingsSha256,
    },
    geneticVariantRuleSha256: rule.sha256,
    hrpVersion: rule.hrpVersion,
    fullHrpSha256: hrpSha256,
    datasetSha256: sha256(packetText),
    goldKeySha256: sha256(goldText),
    schemaSha256: sha256(schemaText),
  };
  const runConfigSha256 = canonicalSha256(runConfig);
  await Promise.all([mkdir(RAW_DIR, { recursive: true }), mkdir(PARSED_DIR, { recursive: true }), mkdir(PROMPT_DIR, { recursive: true })]);
  const runConfigPath = join(RUN_DIR, "run-config.json");
  if (await exists(runConfigPath)) {
    const existing = JSON.parse(await fileText(runConfigPath)) as { configSha256?: string };
    if (existing.configSha256 !== runConfigSha256) {
      throw new Error("RUN_CONFIGURATION_MISMATCH_USE_A_NEW_RUN_ID");
    }
  } else {
    await writeFile(runConfigPath, JSON.stringify({ ...runConfig, configSha256: runConfigSha256 }, null, 2) + "\n", "utf8");
  }

  const armOutputs: Record<"A" | "B", unknown[]> = { A: [], B: [] };
  const armPromptHashes: Record<"A" | "B", string[]> = { A: [], B: [] };
  const conditionList = [
    { code: "A" as const, condition: paired.bare },
    { code: "B" as const, condition: paired.askrigor },
  ];
  const startedAt = new Date().toISOString();
  let callIndex = 0;

  for (const input of selectedCases) {
    for (const { code, condition } of conditionList) {
      const prompt = [
        "Evaluate this single synthetic DEVELOPMENT case. Do not infer facts beyond the supplied spans and trusted normalization receipts.",
        "Return exactly one JSON object conforming to the supplied schema. Do not add markdown or a final clinical classification.",
        "CASE PACKET:",
        JSON.stringify(input),
        "OUTPUT SCHEMA:",
        schemaText,
      ].join("\n\n");
      const promptHash = sha256(prompt);
      armPromptHashes[code].push(promptHash);
      await writeFile(join(PROMPT_DIR, `${code}-${input.caseId}.txt`), prompt, "utf8");
      await writeFile(join(PROMPT_DIR, `system-${code}.txt`), condition.systemInstructions, "utf8");

      const rawPath = join(RAW_DIR, `${code}-${input.caseId}.json`);
      const parsedPath = join(PARSED_DIR, `${code}-${input.caseId}.json`);
      let parsed: unknown;
      if (await exists(parsedPath)) {
        parsed = JSON.parse(await fileText(parsedPath));
      } else if (await exists(rawPath)) {
        const raw = JSON.parse(await fileText(rawPath)) as Record<string, unknown>;
        parsed = parseRawResponse(raw, input.caseId);
        await writeFile(parsedPath, JSON.stringify(parsed, null, 2) + "\n", "utf8");
      } else {
        const response = await fetch(`${OLLAMA}/api/chat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            model: MODEL,
            messages: [
              { role: "system", content: condition.systemInstructions },
              { role: "user", content: prompt },
            ],
            stream: false,
            format: schema,
            think: true,
            keep_alive: "10m",
            options: { temperature: 0, top_p: 1, num_predict: 600 },
          }),
          signal: AbortSignal.timeout(600_000),
        });
        if (!response.ok) throw new Error(`OLLAMA_CHAT_HTTP_${response.status}_${code}_${input.caseId}`);
        const raw = await response.json() as Record<string, unknown>;
        await writeFile(rawPath, JSON.stringify(raw, null, 2) + "\n", "utf8");
        parsed = parseRawResponse(raw, input.caseId);
        await writeFile(parsedPath, JSON.stringify(parsed, null, 2) + "\n", "utf8");
      }
      armOutputs[code].push(parsed);
      callIndex += 1;
      await writeFile(join(RUN_DIR, "progress.json"), JSON.stringify({
        runId: RUN_ID,
        model: MODEL,
        modelDigest: modelInfo.digest,
        runConfigSha256,
        completedCalls: callIndex,
        totalCalls: selectedCases.length * 2,
        lastConditionCode: code,
        lastCaseId: input.caseId,
        startedAt,
        updatedAt: new Date().toISOString(),
      }, null, 2) + "\n", "utf8");
      const evalCount = raw.eval_count;
      process.stdout.write(`Completed ${callIndex}/${packets.cases.length * 2}: ${code} ${input.caseId} (${String(evalCount ?? "tokens n/a")} output tokens)\n`);
    }
  }

  const scoreA = scoreMatchingBenchmark(selectedCases, gold, armOutputs.A);
  const scoreB = scoreMatchingBenchmark(selectedCases, gold, armOutputs.B);
  const metrics = {
    runId: RUN_ID,
    status: "SYNTHETIC_DEVELOPMENT_SMOKE_ONLY",
    model: MODEL,
    modelDigest: modelInfo.digest,
    conditions: {
      A: { id: "BARE", promptHashes: armPromptHashes.A, aggregate: scoreA.aggregate, perCase: scoreA.perCase },
      B: { id: "ASKRIGOR_GENETICS_RULE", promptHashes: armPromptHashes.B, aggregate: scoreB.aggregate, perCase: scoreB.perCase },
    },
    descriptiveDifference_B_minus_A: {
      falseAttributionRate: Number(scoreB.aggregate.falseAttributionRate ?? 0) - Number(scoreA.aggregate.falseAttributionRate ?? 0),
      postGateFalseAttributionRate: Number(scoreB.aggregate.postGateFalseAttributionRate ?? 0) - Number(scoreA.aggregate.postGateFalseAttributionRate ?? 0),
      trueAttributionRecall: Number(scoreB.aggregate.trueAttributionRecall ?? 0) - Number(scoreA.aggregate.trueAttributionRecall ?? 0),
      correctAbstentionRate: Number(scoreB.aggregate.correctAbstentionRate ?? 0) - Number(scoreA.aggregate.correctAbstentionRate ?? 0),
    },
    interpretation: "Seven synthetic development cases, one local model snapshot, one run per condition. Descriptive smoke test only; no inferential or clinical claim.",
  };
  const metricsPath = join(RUN_DIR, "metrics.json");
  await writeFile(metricsPath, JSON.stringify(metrics, null, 2) + "\n", "utf8");

  const conditionAHash = paired.bare.systemInstructionsSha256;
  const conditionBHash = paired.askrigor.systemInstructionsSha256;
  const artifacts = [] as Array<{ role: string; identity: { kind: "SHA256"; value: string; path: string } }>;
  const artifactPaths = [
    ...["A", "B"].flatMap(code => [
      ...selectedCases.map(item => `${RUN_DIR}/raw/${code}-${item.caseId}.json`),
      ...selectedCases.map(item => `${RUN_DIR}/parsed/${code}-${item.caseId}.json`),
      ...selectedCases.map(item => `${RUN_DIR}/prompts/${code}-${item.caseId}.txt`),
      `${RUN_DIR}/prompts/system-${code}.txt`,
    ]),
    metricsPath,
    join(BASE, "fixtures", "development-packets-v0.2.0.json"),
    join(BASE, "fixtures", "development-gold-v0.2.0.json"),
    join(BASE, "schemas", "submission.schema.json"),
    runConfigPath,
  ];
  for (const path of artifactPaths) {
    const bytes = await readFile(path);
    artifacts.push({
      role: path.includes("/raw/") ? "raw_model_response"
        : path.includes("/parsed/") ? "parsed_model_submission"
          : path.includes("/prompts/") ? "exact_prompt"
            : path.endsWith("development-gold-v0.2.0.json") ? "separate_gold_key"
              : path.endsWith("development-packets-v0.2.0.json") ? "input_dataset"
                : path.endsWith("submission.schema.json") ? "output_schema"
                  : path.endsWith("run-config.json") ? "immutable_run_configuration"
                    : "scored_metrics",
      identity: { kind: "SHA256", value: sha256(bytes), path: path.replace(`${ROOT}/`, "") },
    });
  }

  const [benchmarkSourceIdentity, datasetIdentity, evaluatorIdentity, runtimeIdentity] = await Promise.all([
    Promise.resolve(sha256(benchmarkReadme + "\n" + scoringReadme)),
    Promise.resolve(sha256(packetText)),
    Promise.resolve(sha256(scoringSource + "\n" + await fileText(join(BASE, "src", "paired-conditions.ts")))),
    Promise.resolve(sha256(await fileText(join(BASE, "run-local-ollama.mts")))),
  ]);
  const manifest = {
    schemaVersion: 1,
    epochId: RUN_ID,
    createdAt: new Date().toISOString(),
    benchmark: {
      id: "askrigor-genetic-variant-matching",
      version: "0.2.0",
      sourceIdentity: { kind: "SHA256", value: benchmarkSourceIdentity },
      datasetIdentity: { kind: "SHA256", value: datasetIdentity },
      license: "Synthetic authored development fixtures; repository license applies.",
    },
    evaluator: {
      id: "askrigor-genetic-variant-matching-scorer",
      version: "0.2.0",
      sourceIdentity: { kind: "SHA256", value: evaluatorIdentity, path: "evaluation/genetic-variant-matching/src/score.ts" },
      scoringMode: "DETERMINISTIC",
    },
    subjectUnderTest: {
      kind: "MODEL",
      provider: "Ollama local",
      model: MODEL,
      snapshot: modelInfo.digest,
      endpointClass: "LOCAL_LOOPBACK_ONLY",
    },
    conditions: [
      {
        id: "A",
        labelBlindingCode: "A",
        instructionIdentity: { kind: "SHA256", value: conditionAHash },
        universalProtocolVersion: null,
        universalProtocolSha256: null,
        hrpVersion: null,
        hrpSha256: null,
      },
      {
        id: "B",
        labelBlindingCode: "B",
        instructionIdentity: { kind: "SHA256", value: conditionBHash },
        universalProtocolVersion: null,
        universalProtocolSha256: null,
        hrpVersion: rule.hrpVersion,
        hrpSha256,
      },
    ],
    run: {
      startedAt,
      completedAt: new Date().toISOString(),
      parameters: {
        modelDigest: modelInfo.digest,
        temperature: 0,
        topP: 1,
        think: true,
        maxOutputTokens: 600,
        tools: [],
        retries: 0,
        replicate: 1,
        caseCount: selectedCases.length,
        totalAvailableCases: packets.cases.length,
        caseLimit,
        caseOrder: selectedCases.map(item => item.caseId),
        endpoint: "http://127.0.0.1:11434/api/chat",
        onlyDeclaredConditionDifference: "system_instructions",
        sharedSettingsSha256: paired.bare.sharedSettingsSha256,
        runConfigSha256,
        geneticVariantRuleSha256: rule.sha256,
        goldKeySha256: sha256(goldText),
        outputSchemaSha256: sha256(schemaText),
      },
      runtimeIdentity: { kind: "SHA256", value: runtimeIdentity, path: "evaluation/genetic-variant-matching/run-local-ollama.mts" },
      sealedBeforeProtocolRepair: null,
      executionMode: "INFERENCE",
      inferencePerformed: true,
      rawOutputsPreserved: true,
      cost: 0,
      currency: "USD",
    },
    artifacts,
    limitations: [
      "Synthetic DEVELOPMENT cases only; no real publications or biomedical evidence.",
      "One local model snapshot and one replicate per condition; descriptive smoke test only.",
      "No expert panel or independent semantic source-to-state review in this run.",
      "No clinical classification, clinical validity, clinical utility, or patient-outcome inference.",
      "No external network or paid API inference; only the local Ollama loopback endpoint was used.",
    ],
  };
  await writeFile(join(RUN_DIR, "execution-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  process.stdout.write(`\nCompleted synthetic pilot. Results: ${RUN_DIR.replace(`${ROOT}/`, "")}\n`);
}

await main();

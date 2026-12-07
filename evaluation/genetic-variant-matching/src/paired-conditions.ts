import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { canonicalSha256 } from "../../terminal-bench/verifier-contract.js";

export const BASELINE_SYSTEM_INSTRUCTIONS = [
  "Assess whether the supplied publication contains evidence attributable to the exact target genetic variant.",
  "Distinguish identity, source relationship, evidence modality, and result attribution. A direct clinical observation or segregation result is not a functional assay. A mention is not a target-specific result; gene-level context is not variant-specific evidence.",
  "Use only the supplied source spans and trusted normalization receipts. If identity, source relationship, or result attribution is unresolved, abstain from target-specific attribution.",
  "Do not assign an ACMG/AMP classification. Return only the required JSON object."
].join("\n");

export interface GeneticBenchmarkSharedSettings {
  provider: string;
  model: string;
  snapshot: string | null;
  executionSurface: "OLLAMA_LOCAL" | "CLAUDE_SUBSCRIPTION" | "CODEX_SUBSCRIPTION";
  reasoningMode: string;
  temperature: number | null;
  topP: number | null;
  maxOutputTokens: number;
  tools: string[];
  timeoutSeconds: number;
  maximumRetries: number;
  maximumSpendUsd: 0;
}

export interface GeneticBenchmarkCondition {
  conditionId: "BARE" | "ASKRIGOR_GENETICS_RULE";
  systemInstructions: string;
  systemInstructionsSha256: string;
  sharedSettings: GeneticBenchmarkSharedSettings;
  sharedSettingsSha256: string;
}

export interface PairedGeneticBenchmarkConditions {
  bare: GeneticBenchmarkCondition;
  askrigor: GeneticBenchmarkCondition;
  onlyDeclaredDifference: "system_instructions";
}

export function createPairedGeneticBenchmarkConditions(
  sharedSettings: GeneticBenchmarkSharedSettings,
  baselineSystemInstructions: string,
  askrigorSystemInstructions: string,
): PairedGeneticBenchmarkConditions {
  if (sharedSettings.maximumSpendUsd !== 0) {
    throw new Error("GENETIC_BENCHMARK_NONZERO_SPEND_FORBIDDEN");
  }
  if (!baselineSystemInstructions.trim() || !askrigorSystemInstructions.trim()) {
    throw new Error("Both paired conditions require non-empty system instructions");
  }
  if (baselineSystemInstructions === askrigorSystemInstructions) {
    throw new Error("Paired conditions must differ in system instructions");
  }
  const sharedSettingsSha256 = canonicalSha256(sharedSettings);
  const make = (
    conditionId: GeneticBenchmarkCondition["conditionId"],
    systemInstructions: string,
  ): GeneticBenchmarkCondition => ({
    conditionId,
    systemInstructions,
    systemInstructionsSha256: canonicalSha256(systemInstructions),
    sharedSettings: structuredClone(sharedSettings),
    sharedSettingsSha256,
  });
  const paired = {
    bare: make("BARE", baselineSystemInstructions),
    askrigor: make("ASKRIGOR_GENETICS_RULE", askrigorSystemInstructions),
    onlyDeclaredDifference: "system_instructions" as const,
  };
  assertPairedGeneticBenchmarkConditions(paired);
  return paired;
}

export function assertPairedGeneticBenchmarkConditions(
  conditions: PairedGeneticBenchmarkConditions,
): void {
  const bareSettingsHash = canonicalSha256(conditions.bare.sharedSettings);
  const askrigorSettingsHash = canonicalSha256(conditions.askrigor.sharedSettings);
  if (
    conditions.onlyDeclaredDifference !== "system_instructions"
    || conditions.bare.conditionId !== "BARE"
    || conditions.askrigor.conditionId !== "ASKRIGOR_GENETICS_RULE"
    || conditions.bare.systemInstructions === conditions.askrigor.systemInstructions
    || bareSettingsHash !== askrigorSettingsHash
    || conditions.bare.sharedSettingsSha256 !== bareSettingsHash
    || conditions.askrigor.sharedSettingsSha256 !== askrigorSettingsHash
    || conditions.bare.systemInstructionsSha256 !== canonicalSha256(conditions.bare.systemInstructions)
    || conditions.askrigor.systemInstructionsSha256 !== canonicalSha256(conditions.askrigor.systemInstructions)
    || conditions.bare.sharedSettings.maximumSpendUsd !== 0
    || conditions.askrigor.sharedSettings.maximumSpendUsd !== 0
  ) {
    throw new Error("PAIRED_GENETIC_CONDITION_EQUALITY_FAILED");
  }
}

export async function loadCanonicalGeneticVariantRule(repositoryRoot: string): Promise<{
  ruleBytes: string;
  sha256: string;
  hrpVersion: string;
}> {
  const xml = await readFile(join(repositoryRoot, "protocols", "HRP_Full.xml"), "utf8");
  const marker = '<Rule name="GeneticVariantDiscipline" priority="Critical">';
  const first = xml.indexOf(marker);
  if (first < 0 || xml.indexOf(marker, first + marker.length) >= 0) {
    throw new Error("CANONICAL_GENETIC_VARIANT_RULE_NOT_UNIQUE");
  }
  const close = xml.indexOf("</Rule>", first);
  if (close < 0) throw new Error("CANONICAL_GENETIC_VARIANT_RULE_UNTERMINATED");
  const ruleBytes = xml.slice(first, close + "</Rule>".length);
  const root = xml.match(/<Protocol name="HRP" version="([^"]+)" revisionDate="([^"]+)"/u);
  if (!root) throw new Error("CANONICAL_HRP_MANIFEST_MISSING");
  return { ruleBytes, sha256: canonicalSha256(ruleBytes), hrpVersion: root[1] };
}

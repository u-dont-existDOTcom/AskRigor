import { createHash, type Hash } from "node:crypto";
import { FULL_CALL_LOG_TRUNCATED, type ResearchRecordStep } from "@askrigor/evidence-repository";

export const RESEARCH_RECORD_FORMAT = "askrigor-record-v1";

export interface ResearchRecordDownload {
  research: string;
  stepCount: number;
  steps: ResearchRecordStep[];
  integrity: { format: typeof RESEARCH_RECORD_FORMAT; sha256: string };
}

/** SHA-256 of UTF-8 lines: JSON.stringify([format, research, snapshot count]), then each complete JSON step.
 * Each line ends in LF. A missing tail, a changed scope, or an edited step changes the digest. */
export function createResearchRecordDigest(research: string, stepCount: number): Hash {
  return createHash("sha256").update(JSON.stringify([RESEARCH_RECORD_FORMAT, research, stepCount])).update("\n");
}

export function addResearchRecordStep(hash: Hash, step: ResearchRecordStep): string {
  const line = JSON.stringify(step);
  hash.update(line).update("\n");
  return line;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validStep(step: unknown): step is ResearchRecordStep {
  if (!object(step) || typeof step.id !== "string" || !/^[1-9][0-9]*$/u.test(step.id) ||
    !["receivedAt", "route", "app", "tool", "outcome"].every((key) => typeof step[key] === "string") ||
    !Object.hasOwn(step, "arguments") || !Object.hasOwn(step, "result") || typeof step.cut !== "boolean") return false;
  // The only source of a partial payload is the import of an old diagnostic row. It retains the literal fragment.
  const fragment = step.arguments === null && typeof step.result === "string" && step.result.endsWith(FULL_CALL_LOG_TRUNCATED);
  return step.cut === fragment;
}

export function verifyResearchRecordDownload(value: unknown): asserts value is ResearchRecordDownload {
  const invalid = "RESEARCH_RECORD_DOWNLOAD_INCOMPLETE_OR_CHANGED";
  if (!object(value) || typeof value.research !== "string" ||
    !Number.isSafeInteger(value.stepCount) || !Array.isArray(value.steps) || value.steps.length !== value.stepCount ||
    !object(value.integrity) || value.integrity.format !== RESEARCH_RECORD_FORMAT) throw new Error(invalid);
  const hash = createResearchRecordDigest(value.research, value.steps.length);
  const ids = new Set<string>();
  for (const step of value.steps) {
    if (!validStep(step) || ids.has(step.id)) throw new Error(invalid);
    ids.add(step.id);
    addResearchRecordStep(hash, step);
  }
  if (value.integrity.sha256 !== hash.digest("hex")) throw new Error(invalid);
}

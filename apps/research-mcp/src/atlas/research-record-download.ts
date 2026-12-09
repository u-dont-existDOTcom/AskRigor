import { createHash, type Hash } from "node:crypto";
import { FULL_CALL_LOG_TRUNCATED, type ResearchRecordStep } from "@askrigor/evidence-repository";

import { renderResearchRecordStep } from "./research-record-reconstruction.js";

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

export const RESEARCH_RECORD_DATA_HEADING = "\nComplete data (JSON)\n\n";
const attachmentTitle = "AskRigor research record\n";

/** Read the same snapshot twice, with one batch in memory. Do not close the attachment if either pass changes. */
export async function* researchRecordAttachment(research: string, stepCount: number, question: string | null,
  read: () => AsyncIterable<ResearchRecordStep>): AsyncGenerator<string> {
  const fileHash = createHash("sha256");
  const write = (text: string) => { fileHash.update(text); return text; };
  const scope = research === "all" ? "All saved steps in time order." : research === "ungrouped"
    ? "Ungrouped steps in time order." : question
      ? "Question: " + question.trim().replace(/[\s\p{Cc}\p{Cf}]+/gu, " ")
      : "No question was recorded.";
  yield write(`${attachmentTitle}\n${scope}\n${stepCount} saved ${stepCount === 1 ? "step" : "steps"}\n\n`);

  const readableDigest = createResearchRecordDigest(research, stepCount);
  let count = 0;
  for await (const step of read()) {
    addResearchRecordStep(readableDigest, step);
    yield write(renderResearchRecordStep(step, ++count));
  }
  if (count !== stepCount) throw new Error("RESEARCH_RECORD_DOWNLOAD_CHANGED");

  yield write(RESEARCH_RECORD_DATA_HEADING);
  let dataBytes = 0;
  const data = (text: string) => { dataBytes += Buffer.byteLength(text); return write(text); };
  yield data(`{"research":${JSON.stringify(research)},"stepCount":${stepCount},"steps":[`);
  const dataDigest = createResearchRecordDigest(research, stepCount);
  count = 0;
  for await (const step of read()) {
    yield data((count++ === 0 ? "" : ",\n") + addResearchRecordStep(dataDigest, step));
  }
  const sha256 = dataDigest.digest("hex");
  if (count !== stepCount || sha256 !== readableDigest.digest("hex")) throw new Error("RESEARCH_RECORD_DOWNLOAD_CHANGED");
  yield data(`],"integrity":${JSON.stringify({ format: RESEARCH_RECORD_FORMAT, sha256 })}}`);
  yield `\nASKRIGOR-RECORD-END v1 ${dataBytes} ${fileHash.digest("hex")}\n`;
}

/** Locate JSON by its UTF-8 byte length in the final footer, never by searching the private text for a delimiter. */
export function decodeResearchRecordAttachment(input: string | Uint8Array): ResearchRecordDownload {
  const bytes = Buffer.from(input);
  const invalid = "RESEARCH_RECORD_DOWNLOAD_INCOMPLETE_OR_CHANGED";
  let json = bytes;
  if (bytes[0] !== 0x7b) { // The earlier JSON-only download begins with '{'.
    const tail = bytes.subarray(-160).toString("latin1");
    const footer = /\nASKRIGOR-RECORD-END v1 ([1-9]\d{0,15}) ([0-9a-f]{64})\n(?![\s\S])/u.exec(tail);
    if (!footer || !bytes.subarray(0, attachmentTitle.length).equals(Buffer.from(attachmentTitle))) throw new Error(invalid);
    const bodyEnd = bytes.length - footer[0].length;
    const dataStart = bodyEnd - Number(footer[1]);
    const heading = Buffer.from(RESEARCH_RECORD_DATA_HEADING);
    if (dataStart < heading.length || !bytes.subarray(dataStart - heading.length, dataStart).equals(heading) ||
      createHash("sha256").update(bytes.subarray(0, bodyEnd)).digest("hex") !== footer[2]) throw new Error(invalid);
    json = bytes.subarray(dataStart, bodyEnd);
  }
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
  } catch {
    throw new Error(invalid);
  }
  verifyResearchRecordDownload(value);
  return value;
}

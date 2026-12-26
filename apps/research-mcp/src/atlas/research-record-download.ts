import { createHash, type Hash } from "node:crypto";
import { FULL_CALL_LOG_TRUNCATED, isYoutubeResearchTool, type ResearchRecordNotice, type ResearchRecordStep } from "@askrigor/evidence-repository";

import { recordReceiptCandidates } from "../research-record-receipts.js";
import { readableResearchStep, type ReadableResearchStep } from "./research-record-result-view.js";
import { REGISTRATION_TIME_ORDER, registrationQuestion, renderResearchRecordStep } from "./research-record-reconstruction.js";

export const RESEARCH_RECORD_FORMAT = "askrigor-record-v1";
const accountFormat = "askrigor-record-v2";
const timelineFormat = "askrigor-record-v3";

interface RegistrationDivider {
  id: string;
  receivedAt: string;
  app: string;
  question: string | null;
  afterStepCount: number;
}

function divider(step: ResearchRecordStep, afterStepCount: number): RegistrationDivider {
  return { id: step.id, receivedAt: step.receivedAt, app: step.app, question: registrationQuestion(step), afterStepCount };
}

export interface ResearchRecordDownload {
  research: string;
  stepCount: number;
  steps: ReadableResearchStep[];
  notices?: ResearchRecordNotice[];
  registrationDividers?: RegistrationDivider[];
  integrity: { format: typeof RESEARCH_RECORD_FORMAT | typeof accountFormat | typeof timelineFormat; sha256: string };
}

/** SHA-256 of UTF-8 JSON.stringify lines, each ending in LF. The first is [format, scope, step count]
 * or, for an account-wide file, [format, scope, step count, dated notices]. Each member step has its own line.
 * An ungrouped timeline ends with one extra JSON line of chronological registration markers. */
export function createResearchRecordDigest(research: string, stepCount: number, notices?: ResearchRecordNotice[], timeline = false): Hash {
  const header = notices === undefined ? [timeline ? timelineFormat : RESEARCH_RECORD_FORMAT, research, stepCount]
    : [accountFormat, research, stepCount, notices];
  return createHash("sha256").update(JSON.stringify(header)).update("\n");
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
  const omitted = step.resultOmitted === "youtube" && isYoutubeResearchTool(step.tool as string) && typeof step.result === "string";
  if (step.resultOmitted !== undefined && !omitted) return false;
  if ((step.replyDelivery !== undefined && step.replyDelivery !== "disconnected") ||
      (step.outcome === "interrupted" && (step.replyDelivery !== "disconnected" || (step.result !== null && !omitted)))) return false;
  // A cut YouTube row omits the result; ordinary historical or projected rows identify the omission.
  if (omitted) return step.errorCode === undefined || typeof step.errorCode === "string";
  const fragment = step.arguments === null && typeof step.result === "string" && step.result.endsWith(FULL_CALL_LOG_TRUNCATED);
  const projected = object(step.result) && Object.keys(step.result).length === 1 &&
    (step.result.omitted === "incomplete_full_call_payload" || step.result.omitted === "projected_payload_exceeds_limit");
  return step.cut === (fragment || projected);
}

function validNotice(notice: unknown): notice is ResearchRecordNotice {
  return object(notice) && typeof notice.day === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(notice.day) &&
    (notice.kind === "failed" || notice.kind === "cut") && typeof notice.count === "number" &&
    Number.isSafeInteger(notice.count) && notice.count > 0;
}

export function verifyResearchRecordDownload(value: unknown): asserts value is ResearchRecordDownload {
  const invalid = "RESEARCH_RECORD_DOWNLOAD_INCOMPLETE_OR_CHANGED";
  if (!object(value) || typeof value.research !== "string" ||
    !Number.isSafeInteger(value.stepCount) || !Array.isArray(value.steps) || value.steps.length !== value.stepCount ||
    !object(value.integrity)) throw new Error(invalid);
  let notices: ResearchRecordNotice[] | undefined;
  if (value.notices !== undefined) {
    if (value.research !== "all" || !Array.isArray(value.notices) || !value.notices.every(validNotice)) throw new Error(invalid);
    notices = value.notices;
  }
  const timeline = value.registrationDividers !== undefined;
  if (timeline && (value.research !== "ungrouped" || !Array.isArray(value.registrationDividers))) throw new Error(invalid);
  if (value.integrity.format !== (timeline ? timelineFormat : notices === undefined ? RESEARCH_RECORD_FORMAT : accountFormat)) throw new Error(invalid);
  const hash = createResearchRecordDigest(value.research, value.steps.length, notices, timeline);
  const ids = new Set<string>();
  for (const step of value.steps) {
    if (!validStep(step) || ids.has(step.id)) throw new Error(invalid);
    ids.add(step.id);
    addResearchRecordStep(hash, step);
  }
  if (Array.isArray(value.registrationDividers)) {
    let previous = 0;
    for (const marker of value.registrationDividers) {
      if (!object(marker) || typeof marker.id !== "string" || !/^[1-9][0-9]*$/u.test(marker.id) || ids.has(marker.id) ||
        typeof marker.receivedAt !== "string" || typeof marker.app !== "string" ||
        (marker.question !== null && typeof marker.question !== "string") || typeof marker.afterStepCount !== "number" ||
        !Number.isSafeInteger(marker.afterStepCount) || marker.afterStepCount < previous || marker.afterStepCount > value.steps.length) {
        throw new Error(invalid);
      }
      ids.add(marker.id);
      previous = marker.afterStepCount;
    }
    hash.update(JSON.stringify(value.registrationDividers)).update("\n");
  }
  if (value.integrity.sha256 !== hash.digest("hex")) throw new Error(invalid);
}

export const RESEARCH_RECORD_DATA_HEADING = "\nComplete data (JSON)\n\n";
const fingerprint = (s: string) => createHash("sha256").update(s).digest("hex");
const attachmentTitle = "AskRigor research record\n";

/** Read the same snapshot twice, with one batch in memory. Do not close the attachment if either pass changes. */
export async function* researchRecordAttachment(research: string, stepCount: number, question: string | null,
  read: () => AsyncIterable<ResearchRecordStep>, notices?: ResearchRecordNotice[],
  registrationIds?: ReadonlySet<string>): AsyncGenerator<string> {
  const timeline = research === "ungrouped" && registrationIds !== undefined;
  const dividers: RegistrationDivider[] = [];
  const fileHash = createHash("sha256");
  const write = (text: string) => { fileHash.update(text); return text; };
  const scope = research === "all" ? "All saved steps in time order." : research === "ungrouped"
    ? "Ungrouped steps in time order." : question
      ? "Question: " + question.trim().replace(/[\s\p{Cc}\p{Cf}]+/gu, " ")
      : "No question was recorded.";
  yield write(`${attachmentTitle}\n${scope}\n${stepCount} saved ${stepCount === 1 ? "step" : "steps"}\n\n`);

  if (notices?.length) {
    yield write("Incomplete steps by UTC day\n");
    for (const { day, count, kind } of notices) {
      yield write(`${day} · ${count} ${count === 1 ? "step" : "steps"} ${kind === "cut" ? "partly saved" : "not saved"}\n`);
    }
    yield write("\n");
  }
  // This download is already scoped by the account reader. Never associate calls across the
  // account timeline or an ungrouped export. Hold no result bodies or earlier drafts here.
  const single = research !== "all" && research !== "ungrouped";
  let pending: { at: number; open: number; submitted: Set<string> | undefined; later: number[] } | undefined;
  const readableDigest = createResearchRecordDigest(research, stepCount, notices, timeline);
  let count = 0;
  for await (const step of read()) {
    if (registrationIds?.has(step.id)) {
      const marker = divider(step, count);
      const label = (marker.question ?? "").replace(/[\s\p{Cc}\p{Cf}]+/gu, " ");
      yield write(`${REGISTRATION_TIME_ORDER}\n${marker.receivedAt} · ${marker.app}${label ? "\n    > " + label : ""}\n\n`);
      if (timeline) {
        dividers.push(marker);
        continue;
      }
    }
    const view = readableResearchStep(step);
    addResearchRecordStep(readableDigest, view);
    yield write(renderResearchRecordStep(step, ++count));
    if (!single) continue;
    const reply = view.result as { structuredContent?: { status?: unknown; next_steps?: unknown } } | null;
    const body = reply?.structuredContent;
    if (step.tool === "finalize_research") {
      // A cut, interrupted, stopped or superseding check cannot invite replaying the earlier one.
      pending = undefined;
      if (step.cut || step.outcome === "interrupted" || body?.status !== "not_ready" ||
          !Array.isArray(body.next_steps) || !body.next_steps.length) continue;
      const receipts = (step.arguments as { receipts?: unknown } | null)?.receipts;
      const submitted = Array.isArray(receipts) && receipts.length <= 300 && receipts.every(r => typeof r === "string")
        ? new Set(receipts.map(r => fingerprint(r.trim()))) : undefined;
      pending = { at: count, open: body.next_steps.length, later: [], submitted };
    } else if (pending && pending.later.length < 16 && !step.cut && step.outcome !== "interrupted" &&
        view.resultOmitted === undefined && step.tool !== "manage_research_access") {
      // Only an issued receipt field can give a candidate. Chronology cannot establish its relevance.
      const submitted = pending.submitted;
      if (submitted && recordReceiptCandidates(view.result).some(receipt => !submitted.has(fingerprint(receipt)))) {
        pending.later.push(count);
      }
    }
  }
  if (count !== stepCount || (timeline && dividers.length !== registrationIds.size)) {
    throw new Error("RESEARCH_RECORD_DOWNLOAD_CHANGED");
  }
  if (timeline) readableDigest.update(JSON.stringify(dividers)).update("\n");

  if (pending) {
    yield write("Resume a check from this record\n" +
      `Step ${pending.at} returned not_ready with ${pending.open} open ${pending.open === 1 ? "step" : "steps"}. ` +
      "See its arguments, next_steps and notes in the complete data. Check later corrections before using the draft.\n" +
      (pending.later.length ? `Later steps with a receipt absent from that submission: ${pending.later.join(", ")}. ` +
        "Up to 16 are shown. Check relevance and validity before including any of them.\n" : "") +
      "Respect saving-off choices. Never repeat an unconfirmed save. A new turn cannot reuse a previous turn’s round_token.\n\n");
  }
  yield write(RESEARCH_RECORD_DATA_HEADING);
  let dataBytes = 0;
  const data = (text: string) => { dataBytes += Buffer.byteLength(text); return write(text); };
  yield data(`{"research":${JSON.stringify(research)},"stepCount":${stepCount},"steps":[`);
  const dataDigest = createResearchRecordDigest(research, stepCount, notices, timeline);
  let seenDividers = 0;
  count = 0;
  for await (const step of read()) {
    if (timeline && registrationIds.has(step.id)) {
      if (JSON.stringify(divider(step, count)) !== JSON.stringify(dividers[seenDividers++])) {
        throw new Error("RESEARCH_RECORD_DOWNLOAD_CHANGED");
      }
      continue;
    }
    yield data((count++ === 0 ? "" : ",\n") + addResearchRecordStep(dataDigest, readableResearchStep(step)));
  }
  if (timeline) {
    if (seenDividers !== dividers.length) throw new Error("RESEARCH_RECORD_DOWNLOAD_CHANGED");
    dataDigest.update(JSON.stringify(dividers)).update("\n");
  }
  const sha256 = dataDigest.digest("hex");
  if (count !== stepCount || sha256 !== readableDigest.digest("hex")) throw new Error("RESEARCH_RECORD_DOWNLOAD_CHANGED");
  const metadata = timeline ? `,"registrationDividers":${JSON.stringify(dividers)}`
    : notices === undefined ? "" : `,"notices":${JSON.stringify(notices)}`;
  const format = timeline ? timelineFormat : notices === undefined ? RESEARCH_RECORD_FORMAT : accountFormat;
  yield data(`]${metadata},"integrity":${JSON.stringify({ format, sha256 })}}`);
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
  const steps = value.steps.map(readableResearchStep);
  if (steps.every((step, i) => step === value.steps[i])) return value;
  // Preserve the integrity contract for callers re-exporting a verified historical file with projected steps.
  const hash = createResearchRecordDigest(value.research, value.stepCount, value.notices, value.registrationDividers !== undefined);
  for (const step of steps) addResearchRecordStep(hash, step);
  if (value.registrationDividers) hash.update(JSON.stringify(value.registrationDividers)).update("\n");
  return { ...value, steps, integrity: { ...value.integrity, sha256: hash.digest("hex") } };
}

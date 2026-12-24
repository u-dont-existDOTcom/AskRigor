import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeResearchRecordAttachment } from "../apps/research-mcp/src/atlas/research-record-download.js";
import { readableResearchArguments } from "../apps/research-mcp/src/atlas/research-record-result-view.js";
import { reconstructResearchStep, type RecordedWords } from "../apps/research-mcp/src/atlas/research-record-reconstruction.js";

/** Takes the downloaded file alone. There is no account, database, network or model dependency. */
export function reconstructResearchRecord(bytes: string | Uint8Array) {
  const file = decodeResearchRecordAttachment(bytes);
  const questions = new Set<string>();
  const researchIds = new Set<string>();
  const notes: RecordedWords[] = [];
  const searches: ReturnType<typeof reconstructResearchStep>["searches"] = [];
  const sources: NonNullable<ReturnType<typeof reconstructResearchStep>["source"]>[] = [];
  const cutStepIds: string[] = [];
  let lastDraft: RecordedWords | null = null;
  const steps = file.steps;
  for (const step of steps) {
    const report = reconstructResearchStep(step);
    if (report.question !== null) questions.add(report.question);
    if (report.researchId !== null) researchIds.add(report.researchId);
    if (report.note !== null) notes.push(report.note);
    if (report.draft !== null) lastDraft = report.draft;
    if (report.source !== null) sources.push(report.source);
    searches.push(...report.searches);
    if (step.cut) cutStepIds.push(step.id);
  }
  const question = questions.size === 1 ? [...questions][0]! : null;
  return { research: file.research, question, steps, searches, sources, notes, lastDraft, cutStepIds,
    ...(researchIds.size === 1 ? { researchId: [...researchIds][0]! } : {}),
    ...(file.registrationDividers === undefined ? {} : { registrationDividers: file.registrationDividers }),
    ...(file.notices === undefined ? {} : { notices: file.notices }) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    if (process.argv.length !== 3) throw new Error("Usage: reconstruct-research-record.mts DOWNLOADED_FILE");
    const report = reconstructResearchRecord(await readFile(process.argv[2]!));
    // Private text is data, including terminal controls and display-direction overrides.
    const steps = process.stdout.isTTY ? report.steps.map(step => ({
      ...step, arguments: readableResearchArguments(step.tool, step.arguments),
    })) : report.steps;
    const output = JSON.stringify({ ...report, steps }, null, 2).replace(/[\u007f-\u009f\u2028-\u202e\u2066-\u2069]/gu,
      (ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"));
    process.stdout.write(output + "\n");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not reconstruct this file.");
    process.exitCode = 1;
  }
}

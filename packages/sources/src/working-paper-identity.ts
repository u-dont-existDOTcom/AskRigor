import { declaredArticleDoi, normalizedHeading, sectionKind } from "./full-text-admission.js";
import { nberOwnRecord, nberRecordFromDoi } from "./nber-working-paper.js";
import { ssrnRecordFromDoi, ssrnRecordFromUrl } from "./ssrn-working-paper.js";

export function ownWorkingPaperRecord(line: string): string | undefined {
  const ssrnUrl = /^(?:Electronic copy available at:\s*)?(https?:\/\/\S+)$/iu.exec(line.trim())?.[1];
  const ssrn = ssrnUrl === undefined ? undefined : ssrnRecordFromUrl(ssrnUrl);
  if (ssrn !== undefined) return "10.2139/ssrn." + ssrn;
  const nber = nberOwnRecord(line);
  return nber === undefined ? undefined : "10.3386/w" + nber;
}
export function workingPaperConflict(doi: string | undefined, text: string): string | undefined {
  if (doi === undefined) return undefined;
  const workingDoi = ssrnRecordFromDoi(doi) !== undefined || nberRecordFromDoi(doi) !== undefined;
  const lines = text.slice(0, 8_000).split(/\r?\n/u);
  const references = lines.findIndex((line) => workingDoi ? sectionKind(line) === "references" :
    sectionKind(line) !== undefined || normalizedHeading(line) === "introduction");
  const front = references < 0 ? lines : lines.slice(0, references);
  for (const line of front) {
    const record = ownWorkingPaperRecord(line);
    const declared = declaredArticleDoi(line);
    if (record !== undefined && record !== doi || workingDoi && declared !== undefined && declared !== doi) {
      return "Working-paper identity check: the copy declares a different DOI or a different own working-paper record (not the exact SSRN record or NBER number) from the requested version. Send a copy of the requested edition, not the other version.";
    }
  }
  return undefined;
}

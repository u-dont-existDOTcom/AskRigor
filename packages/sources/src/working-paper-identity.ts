import { declaredArticleDoi, normalizedHeading, sectionKind } from "./full-text-admission.js";
import { nberOwnRecord, nberRecordFromDoi } from "./nber-working-paper.js";
import { hasSequentialSsrnPageCounters, ssrnRecordFromDoi, ssrnRecordFromUrl } from "./ssrn-working-paper.js";

export function ownWorkingPaperRecord(line: string): string | undefined {
  const ssrnUrl = /^(?:Electronic copy available at:\s*)?(https?:\/\/\S+)$/iu.exec(line.trim())?.[1];
  const ssrn = ssrnUrl === undefined ? undefined : ssrnRecordFromUrl(ssrnUrl);
  if (ssrn !== undefined) return "10.2139/ssrn." + ssrn;
  const nber = nberOwnRecord(line);
  return nber === undefined ? undefined : "10.3386/w" + nber;
}
export function workingPaperConflict(doi: string | undefined, text: string, documentText = text): string | undefined {
  if (doi === undefined || !isWorkingPaperDoi(doi)) return undefined;
  const ssrn = ssrnRecordFromDoi(doi);
  const fusedCounters = ssrn !== undefined && hasSequentialSsrnPageCounters(ssrn, documentText);
  const lines = text.slice(0, 8_000).split(/\r?\n/u);
  const references = lines.findIndex((line) => sectionKind(line) === "references");
  const front = references < 0 ? lines : lines.slice(0, references);
  for (const line of front) {
    const record = ownWorkingPaperRecord(line);
    const declared = declaredArticleDoi(line);
    const fusedRecordLine = fusedCounters && record !== undefined && ssrnRecordFromDoi(record) !== undefined;
    if (record !== undefined && record !== doi && !fusedRecordLine || declared !== undefined && declared !== doi) {
      return "Working-paper identity check: the copy declares a different DOI or a different own working-paper record (not the exact SSRN record or NBER number) from the requested version. Send a copy of the requested edition, not the other version. If an SSRN page counter is joined to its record, send separate record lines or the complete ordered page-counter run.";
    }
  }
  return undefined;
}

const isWorkingPaperDoi = (doi: string): boolean =>
  ssrnRecordFromDoi(doi) !== undefined || nberRecordFromDoi(doi) !== undefined;

/**
 * Describes a journal search's already-admitted copy, not an additional identity test.
 * A printed journal DOI prevails over repository storage lines. A different journal
 * DOI, if printed, also keeps the ordinary pre-W144 treatment.
 */
export function workingPaperVersionForJournal(
  requestedDoi: string | undefined, text: string, citationDoi?: string
): string | undefined {
  if (requestedDoi === undefined || isWorkingPaperDoi(requestedDoi)) return undefined;
  const lines = text.slice(0, 8_000).split(/\r?\n/u);
  const end = lines.findIndex((line) => sectionKind(line) !== undefined || normalizedHeading(line) === "introduction");
  const front = end < 0 ? lines : lines.slice(0, end);
  const declarations = front.map((line) => declaredArticleDoi(line));
  if (citationDoi !== undefined) declarations.push(declaredArticleDoi("", { citation_doi: citationDoi }));
  const own = declarations.filter((doi): doi is string => doi !== undefined);
  if (own.some((doi) => !isWorkingPaperDoi(doi))) return undefined;
  const records = new Set([...own, ...front.map(ownWorkingPaperRecord).filter((record): record is string => record !== undefined)]);
  const names = [...records].map((doi) => {
    const ssrn = ssrnRecordFromDoi(doi);
    return ssrn === undefined ? "NBER " + nberRecordFromDoi(doi) : "SSRN " + ssrn;
  });
  if (names.length === 0) return undefined;
  return names.length === 1 ? "Working paper " + names[0] + "; not the journal article"
    : "Working paper records " + names.join(", ") + "; not verified as the journal article";
}

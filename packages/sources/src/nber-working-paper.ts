import { declaredArticleDoi, normalizedHeading, sectionKind } from "./full-text-admission.js";

export interface NberWorkingPaper {
  doi: string;
  record: string;
  title: string;
  author: { family: string; given?: string };
  date: string;
  registeredUrl: string;
}
export type NberLookup = () => Promise<{ paper: NberWorkingPaper } | { limitation: string }>;

export const nberRecordFromDoi = (doi: string) => /^10\.3386\/w([1-9]\d*)$/u.exec(doi)?.[1];
export function nberRecordFromUrl(value: string): string | undefined {
  const url = URL.parse(value);
  if (url === null || !["http:", "https:"].includes(url.protocol) ||
      !["nber.org", "www.nber.org"].includes(url.hostname) || url.username || url.password || url.port) return undefined;
  return /^\/papers\/w([1-9]\d*)\/?$/u.exec(url.pathname)?.[1] ??
    /^\/system\/files\/working_papers\/w([1-9]\d*)\/w\1\.pdf$/u.exec(url.pathname)?.[1];
}
const exact = (value: string): string => value.normalize("NFC").toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().replace(/\s+/gu, " ");
export const nberOwnRecord = (line: string): string | undefined =>
  /^(?:NBER\s+)?Working Paper(?:\s+No\.?)?\s+([1-9]\d*)$/iu.exec(line.trim())?.[1] ??
  nberRecordFromUrl(line.trim());

export async function matchNberWorkingPaper(
  doi: string, text: string, fetchedUrl: string | undefined, lookup: NberLookup
): Promise<{ title: string; version: string } | { limitation: string }> {
  const missing = (reason: string) => ({ limitation: "NBER working-paper version check: " + reason +
    " Try the numbered public copy of the same paper, with its registered title, byline, date and full body; it can be accepted without conventional Methods and Results headings if those checks pass." });
  const record = nberRecordFromDoi(doi);
  const lines = text.split(/\r?\n/u);
  const refs = lines.findIndex((line) => sectionKind(line) === "references");
  const beforeRefs = refs < 0 ? lines : lines.slice(0, refs);
  const front = beforeRefs.slice(0, 50).map((line) => line.trim()).filter(Boolean);
  const own = front.map(nberOwnRecord).filter((id): id is string => id !== undefined);
  if (record === undefined || own.length === 0 || own.some((id) => id !== record)) return missing("the exact own NBER paper number is missing or differs.");
  if (beforeRefs.some((line) => {
    const ownDoi = declaredArticleDoi(line);
    const ownRecord = nberOwnRecord(line);
    return ownDoi !== undefined && ownDoi !== doi || ownRecord !== undefined && ownRecord !== record;
  })) return missing("another own DOI or NBER number is printed in the copy.");
  const independent = await lookup();
  if ("limitation" in independent) return missing(independent.limitation);
  const paper = independent.paper;
  const abstract = front.findIndex((line) => sectionKind(line) === "abstract");
  const header = abstract < 0 ? front : front.slice(0, abstract);
  const title = exact(paper.title);
  const titleEnds = header.flatMap((_, i) => [1, 2, 3].filter((width) => i + width < header.length &&
    exact(header.slice(i, i + width).join(" ")) === title).map((width) => i + width));
  const family = exact(paper.author.family);
  const given = exact(paper.author.given ?? "");
  if (!titleEnds.some((end) => {
    const byline = exact(header[end]!);
    return [family, ...(given === "" ? [] : [given + " " + family, given.split(" ").map((part) => Array.from(part)[0]).join(" ") + " " + family])]
      .some((name) => (byline + " ").startsWith(name + " "));
  })) return missing("the whole title and first byline do not match the registry.");
  const date = new Date(paper.date.length === 7 ? paper.date + "-01T00:00:00Z" : paper.date + "T00:00:00Z");
  const options: Intl.DateTimeFormatOptions = paper.date.length === 7
    ? { month: "long", year: "numeric", timeZone: "UTC" } : { dateStyle: "long", timeZone: "UTC" };
  const dates = new Set([paper.date, ...["en-US", "en-GB"].map((locale) =>
    new Intl.DateTimeFormat(locale, options).format(date))].map(exact));
  const printedDates = header.filter((line) => /^(?:\d{4}-\d{2}(?:-\d{2})?|\p{L}+\s+\d{4}|\p{L}+\s+\d{1,2},\s+\d{4}|\d{1,2}\s+\p{L}+\s+\d{4})$/u.test(line));
  if (printedDates.length === 0 || printedDates.some((line) => !dates.has(exact(line)))) return missing(
    "the printed date does not confirm the registered date: the page says " +
    (printedDates.length === 0 ? "no recognized date" : printedDates.join("; ")) + ", the registry says " + paper.date +
    ". A different date can be a later revision.");
  // A fetched numbered PDF on the independently registered NBER host ties it
  // to the record. A client-supplied URL does not establish retrieval.
  const officialPdf = fetchedUrl !== undefined && nberRecordFromUrl(fetchedUrl) === paper.record &&
    URL.parse(fetchedUrl)?.pathname.endsWith(".pdf") === true && nberRecordFromUrl(paper.registeredUrl) === paper.record;
  if (!officialPdf) {
    const bodyStart = beforeRefs.findIndex((line) => normalizedHeading(line) === "introduction");
    let prose = 0;
    let records = 0;
    for (const line of bodyStart < 0 ? [] : beforeRefs.slice(bodyStart)) {
      if (nberOwnRecord(line) === record) {
        if (prose >= 1_000) records++;
        prose = 0;
      } else prose += line.trim().length;
    }
    // The last page footer may be immediately followed by references.
    if (records < 2) return missing("the number is not independently tied to the body; a cover number or a supplied URL alone is not enough.");
  }
  return { title: paper.title, version: "NBER working paper (" + paper.date + ")" };
}

import { declaredArticleDoi, normalizeIdentityText, normalizedHeading, sectionKind } from "./full-text-admission.js";

export interface SsrnWorkingPaper {
  doi: string;
  record: string;
  title: string;
  authors: readonly string[];
  date: string;
}

export type SsrnWorkingPaperLookup = { paper: SsrnWorkingPaper } | { limitation: string };

export const ssrnRecordFromDoi = (doi: string): string | undefined =>
  /^10\.2139\/ssrn\.([1-9]\d{0,15})$/u.exec(doi)?.[1];

export function ssrnRecordFromUrl(value: string): string | undefined {
  const url = URL.parse(value);
  if (url === null || !["https:", "http:"].includes(url.protocol) ||
      !["ssrn.com", "www.ssrn.com", "papers.ssrn.com"].includes(url.hostname) ||
      url.username || url.password || url.port) return undefined;
  const shorthand = /^\/abstract=([1-9]\d{0,15})$/u.exec(url.pathname)?.[1];
  if (shorthand !== undefined) return shorthand;
  if (url.pathname.toLowerCase() !== "/sol3/papers.cfm") return undefined;
  const [record, ...others] = url.searchParams.getAll("abstract_id");
  return record !== undefined && others.length === 0 && /^[1-9]\d{0,15}$/u.test(record) ? record : undefined;
}

/** A mirror can supply text. The public DOI registry supplies the independent bibliographic record. */
export function matchSsrnWorkingPaper(
  paper: SsrnWorkingPaper,
  pages: readonly string[]
): { version: string } | { limitation: string } {
  const frontLines = pages.slice(0, 2).join("\n").split("\n");
  const referenceStart = frontLines.findIndex((line) => sectionKind(line) === "references");
  const identityLines = referenceStart < 0 ? frontLines : frontLines.slice(0, referenceStart);
  const ownDoi = declaredArticleDoi(identityLines.join("\n"), { pdf: true });
  if (ownDoi !== undefined && ownDoi !== paper.doi) {
    return { limitation: "The PDF names a different DOI from the requested SSRN working paper." };
  }
  const repositoryRecords = new Set(identityLines.flatMap((line) => {
    const url = /^(?:Electronic copy available at:\s*)?(https?:\/\/\S+)$/iu.exec(line.trim())?.[1];
    const record = url === undefined ? undefined : ssrnRecordFromUrl(url);
    return record === undefined ? [] : [record];
  }));
  if (repositoryRecords.size !== 1 || !repositoryRecords.has(paper.record)) {
    return { limitation: "The PDF does not show the exact SSRN record in its own front pages." };
  }
  const title = normalizeIdentityText(paper.title);
  const bylines = pages.slice(0, 2).flatMap((page) => {
    const lines = page.slice(0, 8_000).split("\n").map((line) => line.trim()).filter(Boolean);
    const bodyStart = lines.findIndex((line) => sectionKind(line) !== undefined ||
      normalizedHeading(line) === "introduction");
    const header = (bodyStart < 0 ? lines : lines.slice(0, bodyStart)).slice(0, 20);
    const candidates: string[][] = [];
    for (let index = 0; index < header.length; index++) {
      for (let width = 1; width <= 3 && index + width < header.length; width++) {
        if (normalizeIdentityText(header.slice(index, index + width).join(" ")) === title) {
          candidates.push(header.slice(index + width));
        }
      }
    }
    return candidates;
  });
  if (bylines.length === 0) return { limitation: "The PDF's front-page title does not match the registered working-paper title." };
  const matchingAuthors = bylines.filter((lines) => {
    const text = " " + normalizeIdentityText(lines.join(" ")) + " ";
    return paper.authors.every((author) => text.includes(" " + normalizeIdentityText(author) + " "));
  });
  if (matchingAuthors.length === 0) return { limitation: "The PDF's front-page byline does not match the registered working-paper authors." };

  const date = new Date(paper.date + "T00:00:00Z");
  const options = { dateStyle: "long", timeZone: "UTC" } as const;
  const permittedDates = new Set([paper.date, ...["en-US", "en-GB"].map((locale) =>
    new Intl.DateTimeFormat(locale, options).format(date))].map(normalizeIdentityText));
  const dateLine = /^(?:\d{4}-\d{2}-\d{2}|\p{L}+\s+\d{1,2},\s+\d{4}|\d{1,2}\s+\p{L}+\s+\d{4})$/u;
  if (!matchingAuthors.some((lines) => {
    const dates = lines.filter((line) => dateLine.test(line));
    return dates.length > 0 && dates.every((line) => permittedDates.has(normalizeIdentityText(line)));
  })) return { limitation: "The date on the PDF does not confirm the working-paper version registered for this SSRN record." };

  return { version: "SSRN working paper (" + paper.date + ")" };
}

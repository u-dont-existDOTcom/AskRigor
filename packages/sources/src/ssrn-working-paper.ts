import { declaredArticleDoi, normalizedHeading, sectionKind } from "./full-text-admission.js";

export interface SsrnWorkingPaper {
  doi: string;
  record: string;
  title: string;
  authors: readonly string[];
  givenNames?: readonly (string | undefined)[];
  date: string;
  abstract?: string;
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
  pages: readonly string[],
  suppliedText = false
): { version: string } | { limitation: string } {
  const text = pages.join("\n");
  const lines = text.split(/\r?\n/u);
  const referenceStartInDocument = lines.findIndex((line) => sectionKind(line) === "references");
  const beforeReferences = referenceStartInDocument < 0 ? lines : lines.slice(0, referenceStartInDocument);
  const frontLines = (suppliedText ? text.slice(0, 8_000) : pages.slice(0, 2).join("\n")).split(/\r?\n/u);
  const medium = suppliedText ? "supplied text" : "PDF";
  const referenceStart = frontLines.findIndex((line) => sectionKind(line) === "references");
  const identityLines = referenceStart < 0 ? frontLines : frontLines.slice(0, referenceStart);
  const ownDoi = declaredArticleDoi(identityLines.join("\n"), { pdf: true });
  if (ownDoi !== undefined && ownDoi !== paper.doi) {
    return { limitation: "The " + medium + " names a different DOI from the requested SSRN working paper." };
  }
  const recordLine = (line: string): string | undefined => {
    const url = /^(?:Electronic copy available at:\s*)?(https?:\/\/\S+)$/iu.exec(line.trim())?.[1];
    return url === undefined ? undefined : ssrnRecordFromUrl(url);
  };
  const repositoryRecords = new Set((suppliedText ? beforeReferences : identityLines).flatMap((line) => {
    const record = recordLine(line);
    return record === undefined ? [] : [record];
  }));
  if (repositoryRecords.size !== 1 || !repositoryRecords.has(paper.record)) {
    return { limitation: "The " + medium + " does not show the exact SSRN record in its own front pages or body." };
  }
  // Exact words, including combining marks; only case, punctuation and layout are normalized.
  const normalizeIdentityText = (value: string): string =>
    value.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().replace(/\s+/gu, " ");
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
  if (bylines.length === 0) return { limitation: "The " + medium + "'s front title does not match the registered working-paper title." };
  const matchingAuthors = bylines.filter((lines) => {
    const text = " " + normalizeIdentityText(lines.join(" ")) + " ";
    let offset = 0;
    return paper.authors.every((author, i) => {
      const family = normalizeIdentityText(author);
      const given = normalizeIdentityText(paper.givenNames?.[i] ?? "");
      const names = given === "" ? [family] : [
        given + " " + family,
        given.split(" ").map((part) => Array.from(part)[0]).join(" ") + " " + family
      ];
      const matches = names.map((name) => {
        const token = " " + name + " ";
        return { token, found: text.indexOf(token, offset) };
      }).filter(({ found }) => found >= 0).sort((a, b) => a.found - b.found);
      const match = matches[0];
      if (match === undefined) return false;
      offset = match.found + match.token.length - 1;
      return true;
    });
  });
  if (matchingAuthors.length === 0) return { limitation: "The " + medium + "'s front byline does not match the registered working-paper authors." };

  const date = new Date(paper.date + "T00:00:00Z");
  const options = { dateStyle: "long", timeZone: "UTC" } as const;
  const permittedDates = new Set([paper.date, ...["en-US", "en-GB"].map((locale) =>
    new Intl.DateTimeFormat(locale, options).format(date))].map(normalizeIdentityText));
  const dateLine = /^(?:\d{4}-\d{2}-\d{2}|\p{L}+\s+\d{1,2}(?:st|nd|rd|th)?,\s+\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+\p{L}+\s+\d{4})$/iu;
  const withoutOrdinal = (line: string) => line.replace(/\b(\d{1,2})(st|nd|rd|th)\b/giu, (whole, digits: string, suffix: string) => {
    const ordinal = new Intl.PluralRules("en", { type: "ordinal" }).select(Number(digits));
    const expected = ({ one: "st", two: "nd", few: "rd", other: "th" } as Record<string, string>)[ordinal];
    return suffix.toLowerCase() === expected ? digits : whole;
  });
  const dates = [...new Set(matchingAuthors.flatMap((lines) => lines.filter((line) => dateLine.test(line))))];
  if (dates.length === 0 || dates.some((line) => !permittedDates.has(normalizeIdentityText(withoutOrdinal(line))))) {
    return { limitation: "The date on the " + medium + " does not confirm the registered working-paper version: the page says " +
      (dates.length === 0 ? "no recognized full date" : dates.join("; ")) + ", the registry says " + paper.date +
      ". A different date can be a later revision; send a public copy of the registered version." };
  }
  if (suppliedText && paper.abstract !== undefined) {
    const compact = (value: string) => value.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
    const expected = compact(paper.abstract.replace(/<[^>]+>/gu, " "));
    const start = beforeReferences.findIndex((line) => sectionKind(line) === "abstract");
    const end = beforeReferences.findIndex((line, i) => i > start &&
      (sectionKind(line) !== undefined || normalizedHeading(line) === "introduction"));
    if (expected.length >= 80 && (start < 0 || !compact(beforeReferences.slice(start + 1, end < 0 ? undefined : end).join(" ")).includes(expected.slice(0, 300)))) {
      return { limitation: "The supplied text's own abstract does not match the registered SSRN abstract." };
    }
  }
  if (suppliedText) {
    // No page marks are required. Two isolated own-record lines must be inside
    // substantial body prose, separated by prose, before the references.
    // A cover/footer alone or a list of copied citations cannot establish this.
    const bodyStart = beforeReferences.findIndex((line) => {
      const kind = sectionKind(line);
      return kind === "methods" || kind === "results" || kind === "discussion" || normalizedHeading(line) === "introduction";
    });
    const body = bodyStart < 0 ? [] : beforeReferences.slice(bodyStart);
    let sinceRecord = 0;
    let internalRecords = 0;
    for (const line of body) {
      if (recordLine(line) === paper.record) {
        if (sinceRecord >= 1_000) internalRecords++;
        sinceRecord = 0;
      } else if (sectionKind(line) === undefined) {
        sinceRecord += line.trim().length;
      }
    }
    // The last page footer may be immediately followed by references.
    if (referenceStartInDocument < 0 || internalRecords < 2 ||
        !lines.slice(referenceStartInDocument + 1).some((line) => line.trim().length > 0)) {
      return { limitation: "The supplied text does not show repeated exact SSRN record lines separated by substantive body paragraphs and followed by the end of the paper. Send the complete numbered-version text, including its own record lines and references." };
    }
  }

  return { version: "SSRN working paper (" + paper.date + ")" };
}

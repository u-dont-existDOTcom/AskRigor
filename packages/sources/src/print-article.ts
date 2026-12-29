import { declaredArticleDoi, sectionKind, normalizedHeading } from "./full-text-admission.js";

export interface PrintArticleRecord {
  doi: string;
  title: string;
  author: { family: string; given?: string };
  journal: string;
  volume: string;
  first: string;
  last: string;
  issue?: string;
  issns?: readonly string[];
  printYear?: string;
  onlineYear?: string;
}
export type PrintArticleLookup = () => Promise<{ article: PrintArticleRecord } | { limitation: string }>;

const exact = (value: string): string => value.normalize("NFC").toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().replace(/\s+/gu, " ");

interface PrintHeader {
  journal: string;
  year: string;
  volume: string;
  first: string;
  last: string;
  issue?: string;
  lines: string[];
}

/** A bounded original-print citation line, not a citation in the references. */
function printHeader(text: string): PrintHeader | undefined {
  const lines = text.slice(0, 8_000).split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const body = lines.findIndex((line) => sectionKind(line) !== undefined || normalizedHeading(line) === "introduction");
  const front = (body < 0 ? lines : lines.slice(0, body)).slice(0, 20);
  const headers = front.flatMap((line, i) => {
    const match = /^(.+?)(?<!\s)\s+\(?(\d{4})\)?,\s*(\d+)(?:\((\d+)\))?,\s*(\d+)\s*[-–—]\s*(\d+)$/u.exec(line);
    return match === null ? [] : [{ journal: match[1]!, year: match[2]!, volume: match[3]!,
      ...(match[4] === undefined ? {} : { issue: match[4] }), first: match[5]!, last: match[6]!, lines: front.slice(i + 1) }];
  });
  if (headers.length !== 1 || front.some((line) => declaredArticleDoi(line) !== undefined)) return undefined;
  return headers[0];
}

/** Independently registered fields are conjunctive; nothing is inferred from a later deposit date. */
export async function matchPrintArticle(
  text: string, pages: readonly string[] | undefined, lookup: PrintArticleLookup
): Promise<{ title: string; version: string } | { limitation: string } | undefined> {
  const header = printHeader(text);
  if (header === undefined) return undefined;
  const failure = (reason: string) => ({ limitation: "Original-print identity check: " + reason +
    " Send the matching public copy with its printed journal, year, volume, page range, title and byline." });
  const result = await lookup();
  if ("limitation" in result) return failure(result.limitation);
  const record = result.article;
  if (exact(header.journal) !== exact(record.journal)) return failure("the journal does not match Crossref.");
  if (header.volume !== record.volume || header.first !== record.first || header.last !== record.last) {
    return failure("the volume or complete page range does not match Crossref.");
  }
  if (header.issue !== undefined && header.issue !== record.issue) return failure("the printed issue does not match Crossref.");
  const declaredIssns = header.lines.flatMap((line) => {
    const issn = /^ISSN\s*(?::\s*)?(\d{4}-\d{3}[\dX])$/iu.exec(line);
    return issn === null ? [] : [issn[1]!.toUpperCase()];
  });
  if (declaredIssns.some((issn) => !record.issns?.includes(issn))) return failure("the printed ISSN does not match Crossref.");
  if (record.printYear !== undefined && header.year !== record.printYear) return failure("the printed year does not match Crossref's print year.");
  if (record.onlineYear === undefined || Number(header.year) >= Number(record.onlineYear)) return failure("Crossref does not confirm a later online year.");
  const title = exact(record.title);
  const titleEnds: number[] = [];
  for (let i = 0; i < Math.min(header.lines.length, 3); i++) {
    if (exact(header.lines.slice(0, i + 1).join(" ")) === title) titleEnds.push(i + 1);
  }
  if (titleEnds.length !== 1) return failure("the whole title does not match Crossref.");
  const firstLine = exact(header.lines[titleEnds[0]!] ?? "");
  const family = exact(record.author.family);
  const given = exact(record.author.given ?? "");
  const initials = given.split(" ").filter(Boolean).map((part) => Array.from(part)[0]).join(" ");
  // The first printed author must be first, not merely anywhere in the paper.
  const firstNames = given ? [family, given + " " + family, initials + " " + family]
    : [family];
  const familyOnlyWithInitials = given === "" && firstLine.split(" ").some((_, i, tokens) =>
    i > 0 && tokens.slice(0, i).every((token) => Array.from(token).length === 1) &&
    (tokens.slice(i).join(" ") + " ").startsWith(family + " "));
  if (!familyOnlyWithInitials && !firstNames.some((name) => (firstLine + " ").startsWith(name + " "))) {
    return failure("the first printed author does not match Crossref.");
  }

  const count = Number(header.last) - Number(header.first) + 1;
  if (!Number.isSafeInteger(count) || count <= 0) return failure("the printed extent is invalid.");
  // For an extracted PDF we have the actual page count. For supplied text, require
  // actual standalone, consecutive printed page numbers (never an asserted count).
  const documentPages = pages ?? text.split(/\f/u);
  if (documentPages.length !== count || documentPages.some((page) => page.trim().length === 0)) {
    return failure("the extracted pages do not cover the complete printed range.");
  }
  if (pages !== undefined && documentPages.some((page, i) => {
    const lines = page.trim().split(/\r?\n/u);
    const printed = [lines[0], lines.at(-1)].filter((line) => line !== undefined && /^\d+$/u.test(line.trim()));
    return printed.length > 0 && !printed.some((line) => line!.trim() === String(Number(header.first) + i));
  })) return failure("the extracted printed page numbers do not follow the registered range.");
  if (pages === undefined && !documentPages.every((page, i) => {
    const lines = page.trim().split(/\r?\n/u);
    const number = String(Number(header.first) + i);
    return lines[0]?.trim() === number || lines.at(-1)?.trim() === number;
  })) return failure("the supplied text does not contain consecutive printed page numbers.");
  // A contrary own DOI in any page's front is not the requested original print.
  if (documentPages.some((page) => {
    const declared = declaredArticleDoi(page);
    return declared !== undefined && declared !== record.doi;
  })) return failure("a page declares a different DOI.");
  return { title: record.title, version: "Original print (" + header.year + "); registered online publication (" + record.onlineYear + ")" };
}

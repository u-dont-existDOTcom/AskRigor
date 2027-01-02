import { z } from "zod";
import { ANSWER_READINGS, bracketWords, LINKED_READING_LABELS, sourceReadingRule, SHOWN_READING_LABELS,
  type ShownReading, type LinkedReading, type AnswerReading } from "./source-reading.js";
import { userFileReadingWords } from "./user-file-reading.js";
import type { ResolvedEvidencePaper, VerifiedQuoteMatch } from "./research-finalization-gate.js";

export const EVIDENCE_FILTERS = {
  all: "All", full_text: "Full text", abstract_only: "Abstract only", other: "Other",
} as const;
export const EVIDENCE_EXPLORER_TITLE = "What did AskRigor read?";
export const EVIDENCE_EXPLORER_BASIS = "Filters use AskRigor’s receipts and quote lookups for the sources listed here.";
export const EVIDENCE_EXPLORER_EMPTY = "No sources in this view.";
export const EVIDENCE_REPORT_ABSENT = "No reading statement recorded.";
export const EVIDENCE_AMBIGUOUS_PAGE = "Ambiguous landing page";

export const evidenceExplorerRowSchema = z.object({
  name: z.string(),
  depth: z.enum(["full_text", "abstract_only", "other"]),
  recorded: z.string(),
  reported: z.array(z.string()),
  quotes: z.array(z.string()),
  ambiguous: z.literal(true).optional(),
}).strict();
export type EvidenceExplorerRow = z.output<typeof evidenceExplorerRowSchema>;

export const evidenceExplorerPanelSchema = z.object({
  rows: z.array(evidenceExplorerRowSchema),
  plain_text: z.string(),
}).strict();

export function evidenceExplorerPanel(papers: readonly ResolvedEvidencePaper[]): z.output<typeof evidenceExplorerPanelSchema> {
  const rows = papers.map(evidenceExplorerRow);
  return { rows, plain_text: evidenceExplorerText(rows) };
}

function evidenceExplorerRow(paper: ResolvedEvidencePaper): EvidenceExplorerRow {
  const recorded: ShownReading | LinkedReading | undefined = paper.reading;
  const depth = recorded === "full_text_audited" || recorded === "full_text_read" ||
    recorded === "search_copy_audited" || recorded === "search_copy_read" ? "full_text"
    : recorded === "abstract_only" || recorded === "conference_abstract" ? "abstract_only" : "other";
  return {
    name: paper.name, depth,
    recorded: recorded === undefined ? "No reading shown by the receipts."
      : recorded === "not_looked_up" ? LINKED_READING_LABELS[recorded]
      : (ANSWER_READINGS as readonly string[]).includes(recorded) ? bracketWords(recorded as AnswerReading) : SHOWN_READING_LABELS[recorded],
    reported: [...paper.declarations.flatMap((reading) => reading === "other_tool" && paper.otherToolReadings?.length
      ? paper.otherToolReadings.map((depth) => sourceReadingRule(reading, depth).text)
      : [sourceReadingRule(reading, undefined, !paper.unseenReadings.includes(reading)).text]),
      ...(paper.userFiles ?? []).map(userFileReadingWords)],
    quotes: paper.matches.map(quoteLocation),
    ...(paper.ambiguous ? { ambiguous: true } : {}),
  };
}

const QUOTE_TEXT = {
  full_text: "the source’s full text",
  abstract: "the source’s abstract",
  search_copy: "the full-text copy supplied by the AI",
  library_copy: "the full-text library copy",
} as const;

function location(label: string, text: keyof typeof QUOTE_TEXT, section: string | undefined): string {
  return `${label} found in ${QUOTE_TEXT[text]}${section ? ` (${section})` : ""}.`;
}

function quoteLocation(match: VerifiedQuoteMatch): string {
  const origin = match.unidentifiedOrigin ? " Paper identity uncertain." : "";
  if (match.kind === "comparison") {
    return location(`Claim ${match.number} · Closing comparison sentence`, match.text, match.section) + origin;
  }
  const quotes = match.locations.map(({ kind, section }) =>
    location(kind === "sentence" ? "Sentence" : "Conclusion", match.text, section));
  return `Source line ${match.number}: ${quotes.join(" ")}${origin}`;
}

export function evidenceExplorerText(rows: readonly EvidenceExplorerRow[]): string {
  const counts = Object.entries(EVIDENCE_FILTERS).map(([depth, label]) =>
    `${label} (${depth === "all" ? rows.length : rows.filter((row) => row.depth === depth).length})`).join(" · ");
  return [
    EVIDENCE_EXPLORER_TITLE, EVIDENCE_EXPLORER_BASIS, counts,
    ...(rows.length === 0 ? [EVIDENCE_EXPLORER_EMPTY] : rows.map((row) => [
      `${row.name} · ${EVIDENCE_FILTERS[row.depth]}${row.ambiguous ? ` · ${EVIDENCE_AMBIGUOUS_PAGE}` : ""}`,
      `AskRigor recorded: ${row.recorded}`,
      `AI reported: ${row.reported.join(" · ") || EVIDENCE_REPORT_ABSENT}`,
      ...row.quotes,
    ].join("\n"))),
  ].join("\n\n");
}

import { z } from "zod";
import { ANSWER_READING_LABELS, deepestRead, LINKED_READING_LABELS, SHOWN_READING_LABELS,
  type AnswerReading, type LinkedReading, type ShownReading } from "./source-reading.js";
import type { SourceLineCheck } from "./source-lines.js";

export const EVIDENCE_FILTERS = {
  all: "All", full_text: "Full text", abstract_only: "Abstract only", other: "Other",
} as const;
export const EVIDENCE_EXPLORER_TITLE = "What did AskRigor read?";
export const EVIDENCE_EXPLORER_BASIS = "Filters use AskRigor’s receipts for the sources listed here.";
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

/** For the explorer, a checked Atlas finding is a fallback for reading from this run. */
export function explorerCurrentReading(shown: ReadonlySet<ShownReading>): AnswerReading | undefined {
  const current = new Set(shown);
  current.delete("atlas_checked");
  return deepestRead(current) ?? (current.has("partial_text") ? "partial_text" : undefined);
}

export function evidenceExplorerRow(name: string, recorded: ShownReading | LinkedReading | undefined,
  reported: readonly AnswerReading[] = [], ambiguous = false): EvidenceExplorerRow {
  const depth = recorded === "full_text_audited" || recorded === "full_text_read" ||
    recorded === "search_copy_audited" || recorded === "search_copy_read" ? "full_text"
    : recorded === "abstract_only" || recorded === "conference_abstract" ? "abstract_only" : "other";
  return {
    name, depth,
    recorded: recorded === undefined ? "No reading shown by the receipts."
      : recorded === "not_looked_up" ? LINKED_READING_LABELS[recorded] : SHOWN_READING_LABELS[recorded],
    reported: [...new Set(reported.map((value) => ANSWER_READING_LABELS[value]))],
    quotes: [],
    ...(ambiguous ? { ambiguous: true } : {}),
  };
}

const QUOTE_TEXT = {
  full_text: "the source’s full text",
  abstract: "the source’s abstract",
  search_copy: "the full-text copy supplied by the AI",
  library_copy: "the full-text library copy",
} as const;

export function evidenceQuoteLocation(label: string, text: keyof typeof QUOTE_TEXT, section: string | undefined): string {
  return `${label} found in ${QUOTE_TEXT[text]}${section ? ` (${section})` : ""}.`;
}

/** Locations already returned by the quote check. No passages or document handles go into the explorer. */
export function evidenceSourceLineLocations(line: SourceLineCheck, number: number): string | undefined {
  const { text } = line;
  if (text === undefined) return undefined;
  const quotes: string[] = [];
  if (line.sentence === "found") quotes.push(evidenceQuoteLocation("Sentence", text, line.sentence_section));
  if (line.conclusion === "found") quotes.push(evidenceQuoteLocation("Conclusion", text, line.conclusion_section));
  return quotes.length === 0 ? undefined : `Source line ${number}: ${quotes.join(" ")}`;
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

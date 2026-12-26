import { continuationMarker, hasStoredResearchInputMarker, type ResearchRecordStep } from "@askrigor/evidence-repository";
import { CONTINUATION_TOKEN_LINE, readableResearchStep, YOUTUBE_RECORD_RESULT_LINE } from "./research-record-result-view.js";
import { researchRecordNote } from "../research-record-note.js";

type Stamp = { stepId: string; date: string };
export type RecordedWords = Stamp & { text: string };
type Search = Stamp & { tool: string; query: string; found: number | null; returned: number | null };
type SourceRead = Stamp & { tool: string; source: unknown; read: unknown };

const sourceTools = new Set([
  "acquire_open_full_text", "continue_open_full_text", "fetch_pubmed_record", "fetch_clinical_trial",
  "resolve_doi", "check_retraction_status", "get_youtube_video", "get_youtube_comments", "read_forum_thread",
  "get_research_frontier", "audit_youtube_video_community", "extract_youtube_video_claims",
]);

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function count(...values: unknown[]): number | null {
  return values.find((v): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0) ?? null;
}

function words(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

/** A note may label an actual draft. Its unlabelled conclusions and plans are never treated as an answer draft. */
function noteDraft(note: string | undefined): string | null {
  if (!note) return null;
  let start: number | undefined;
  for (const label of note.matchAll(/^Draft:[ \t]*/gimu)) start = label.index + label[0].length;
  return start === undefined ? null : words(note.slice(start));
}

export function reconstructResearchStep(step: ResearchRecordStep) {
  const view = readableResearchStep(step);
  const omitted = view.resultOmitted === "youtube";
  const stamp = { stepId: step.id, date: step.receivedAt };
  const args = object(view.arguments);
  const body = object(object(view.result).structuredContent);
  const raw = object(body.raw_metadata);
  const searches: Search[] = [];

  if (step.tool.startsWith("search_") && typeof args.query === "string") {
    searches.push({
      ...stamp, tool: step.tool, query: args.query,
      found: count(raw.total_count, raw.hit_count, raw.total_results),
      returned: count(object(body.pagination).returned, Array.isArray(body.data) ? body.data.length : null),
    });
  } else if (["survey_youtube_community", "audit_youtube_community"].includes(step.tool) && Array.isArray(body.searches)) {
    for (const item of body.searches) {
      const reported = object(item);
      if (typeof reported.query === "string") searches.push({
        ...stamp, tool: step.tool, query: reported.query, found: null, returned: count(object(reported.pagination).returned),
      });
    }
  }

  let source: SourceRead | null = null;
  if (!omitted && sourceTools.has(step.tool) && step.outcome !== "interrupted") {
    // Preserve failed reads and partial pages as returned. An identifier alone says nothing about what was read.
    const identity = body.source ?? body.primary_identifier ?? body.canonical_url ?? args.pmcid ?? args.pmid ?? args.doi ??
      args.nct_id ?? args.url ?? args.video_id_or_url ?? args.doi_or_citation ?? args.identifier ?? args.document_handle ??
      args.video ?? args.frontier_id ?? args.question_id ?? args.topic_key ?? null;
    source = { ...stamp, tool: step.tool, source: identity, read: step.result };
  }

  const { note, previewEnd } = researchRecordNote(args);
  const registration = step.tool === "manage_research_access" && args.action === "register_plain_answer";
  const plain = registration ? object(args.plainAnswer) : {};
  const researchId = registration && body.ok === true ? words(body.research_record_id) : null;
  const final = step.tool === "finalize_research";
  const later = object(args.later_inputs);
  const submitted = final ? words(args.answer_draft) ?? words(later.answer_draft) : null;
  const draft = submitted ?? noteDraft(note) ?? words(plain.text);
  const question = words(plain.researchTarget) ?? (final ? words(args.research_target) ?? words(later.research_target) : null);
  return {
    searches, source, question, researchId, notePreviewEnd: previewEnd,
    ...(continuationMarker(step.tool, args) ? { tokenNotice: CONTINUATION_TOKEN_LINE } : {}),
    ...(hasStoredResearchInputMarker(args) ? { inputNotice: "Fingerprints in saved inputs cannot be used to repeat the original tool call." } : {}),
    ...(omitted ? { resultNotice: YOUTUBE_RECORD_RESULT_LINE, errorCode: view.errorCode } : {}),
    note: note === undefined ? null : { ...stamp, text: note },
    draft: draft === null ? null : { ...stamp, text: draft },
  };
}

// Keep control characters visible and quote every line of recorded prose, including lines imitating a heading.
function visible(value: string): string {
  return value.replace(/\r\n/gu, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/gu,
    (ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"));
}

function quoted(label: string, value: string): string {
  return label + "\n" + visible(value).split("\n").map((line) => "    > " + line).join("\n");
}

function excerpt(text: string): string {
  // Source pages are often large. The machine-readable section contains every returned block verbatim.
  const start = text.slice(0, 320);
  if (start.length === text.length) return start;
  return start.replace(/[\uD800-\uDBFF]$/u, "") + "…";
}

function sourceLines(read: SourceRead): string[] {
  const body = object(object(read.read).structuredContent);
  const data = object(body.data);
  const source = object(read.source);
  const identity = [words(source.title) ?? words(data.title) ?? words(body.title), words(read.source) ?? words(source.primary_identifier),
    words(source.canonical_url) ?? words(data.url)].filter((value): value is string => value !== null);
  const lines = [quoted("Source", [...new Set(identity)].join("\n") || "Identifier unavailable")];
  if (Array.isArray(body.blocks)) {
    const blocks = body.blocks;
    lines.push(blocks.length === 1 ? "1 text block returned" : blocks.length + " text blocks returned");
    const first = blocks.map(object).find((block) => words(block.text) !== null);
    if (first && typeof first.text === "string") {
      const path = Array.isArray(first.section_path) ? first.section_path.filter((part) => typeof part === "string").join(" / ") : "";
      if (path) lines.push(quoted("Section", path));
      lines.push(quoted("First passage", excerpt(first.text)));
    }
  } else {
    const sample = words(data.abstract) ?? words(data.post_text) ?? words(data.description) ?? words(data.page_text);
    if (sample !== null) lines.push(quoted("Passage", excerpt(sample)));
  }
  return lines;
}

export const DISCONNECTED_REPLY = "The reply did not reach the app.";

/** One paragraph at a time lets the private download present even long researches in call order. */
export function renderResearchRecordStep(step: ResearchRecordStep, ordinal: number): string {
  const report = reconstructResearchStep(step);
  const heading = [`Step ${ordinal}`, step.receivedAt, step.tool, step.app, step.outcome]
    .map((value) => visible(value).replaceAll("\n", "\\n")).join(" · ");
  const lines = [heading];
  if (step.replyDelivery === "disconnected") lines.push(DISCONNECTED_REPLY);
  if (report.resultNotice !== undefined) {
    if (step.cut) lines.push("Only part of this call was saved.");
    if (report.tokenNotice) lines.push(report.tokenNotice);
    if (report.inputNotice) lines.push(report.inputNotice);
    lines.push(report.resultNotice);
    if (report.errorCode !== undefined) lines.push(quoted("Error code", report.errorCode));
  } else if (step.cut) lines.push(typeof step.result === "string"
    ? "Only part of this call was saved. The complete-data section contains the saved fragment."
    : "Only part of this call was saved. Incomplete values are left out.");
  if (report.question !== null) lines.push(quoted("Question", report.question));
  if (report.researchId !== null) lines.push(quoted("To continue this research on this account, send this ID in later_inputs.research_id", report.researchId));
  for (const search of report.searches) {
    lines.push(quoted("Search", search.query));
    const counts = [search.returned === null ? null : search.returned + " returned", search.found === null ? null : search.found + " found"];
    if (report.resultNotice === undefined) lines.push(counts.filter((value) => value !== null).join(" · ") || "No count reported");
  }
  if (report.source !== null) lines.push(...sourceLines(report.source));
  if (report.note !== null) {
    const preview = report.note.text.slice(0, report.notePreviewEnd);
    lines.push(quoted("Note", preview));
    if (report.notePreviewEnd !== undefined) lines.push("[Note cut at 8,000 characters in this preview. The complete note is in the arguments below.]");
  }
  if (report.draft !== null && report.draft.text !== noteDraft(report.note?.text)) lines.push(quoted("Draft", report.draft.text));
  return lines.join("\n") + "\n\n";
}

export const REGISTRATION_TIME_ORDER = "Registration in time order only. Nearby steps may belong to other researches.";
export function registrationQuestion(step: ResearchRecordStep): string | null {
  const plain = object(object(step.arguments).plainAnswer);
  return words(plain.researchTarget);
}

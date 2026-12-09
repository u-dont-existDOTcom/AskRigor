import type { ResearchRecordStep } from "@askrigor/evidence-repository";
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
  const label = [...note.matchAll(/^Draft:[ \t]*/gimu)].at(-1);
  return label ? words(note.slice(label.index + label[0].length)) : null;
}

export function reconstructResearchStep(step: ResearchRecordStep) {
  const stamp = { stepId: step.id, date: step.receivedAt };
  const args = object(step.arguments);
  const body = object(object(step.result).structuredContent);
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
  if (sourceTools.has(step.tool)) {
    // Preserve failed reads and partial pages as returned. An identifier alone says nothing about what was read.
    const identity = body.source ?? body.primary_identifier ?? body.canonical_url ?? args.pmcid ?? args.pmid ?? args.doi ??
      args.nct_id ?? args.url ?? args.video_id_or_url ?? args.doi_or_citation ?? args.identifier ?? args.document_handle ??
      args.video ?? args.frontier_id ?? args.question_id ?? args.topic_key ?? null;
    source = { ...stamp, tool: step.tool, source: identity, read: step.result };
  }

  const { note } = researchRecordNote(args);
  const plain = step.tool === "manage_research_access" && args.action === "register_plain_answer" ? object(args.plainAnswer) : {};
  const final = step.tool === "finalize_research";
  const later = object(args.later_inputs);
  const submitted = final ? words(args.answer_draft) ?? words(later.answer_draft) : null;
  const draft = submitted ?? noteDraft(note) ?? words(plain.text);
  const question = words(plain.researchTarget) ?? (final ? words(args.research_target) ?? words(later.research_target) : null);
  return {
    searches, source, question,
    note: note === undefined ? null : { ...stamp, text: note },
    draft: draft === null ? null : { ...stamp, text: draft },
  };
}

import { z } from "zod";

type EvidenceSource = Readonly<{ id: string; text: string }>;
type EvidenceRef = Readonly<{ source_id: string; passage: string }>;
export type EvidenceResolution =
  | { status: "exact" | "remapped"; reference: EvidenceRef }
  | { status: "unresolved"; reason: "duplicate_source_ids" | "empty_passage" | "ambiguous_passage" | "passage_not_found" };

/** Resolve only verbatim evidence within this authorized packet. No fuzzy matching, external search or meaning inference. */
export function resolveEvidenceReference(sources: readonly EvidenceSource[], ref: EvidenceRef): EvidenceResolution {
  if (new Set(sources.map(s => s.id)).size !== sources.length) return { status: "unresolved", reason: "duplicate_source_ids" };
  if (!ref.passage.trim()) return { status: "unresolved", reason: "empty_passage" };
  if (sources.some(s => s.id === ref.source_id && s.text.includes(ref.passage)))
    return { status: "exact", reference: { ...ref } };
  const matches = sources.filter(s => s.text.includes(ref.passage));
  if (matches.length !== 1) return { status: "unresolved", reason: matches.length ? "ambiguous_passage" : "passage_not_found" };
  return { status: "remapped", reference: { source_id: matches[0]!.id, passage: ref.passage } };
}

const text = z.string().min(1);
const id = z.string().min(1).max(80);
const reference = z.strictObject({ source_id: id, passage: text });
const edit = z.strictObject({
  kind: z.enum(["insert_after", "replace"]),
  anchor: text.max(800), text: text.max(1400),
  evidence: z.array(reference).min(1).max(8), reason: text,
});
export const targetedReviewSchema = z.strictObject({
  coverage: z.enum(["complete", "partial"]),
  edits: z.array(edit).max(8), unresolved: z.array(text).max(20),
});
export const targetedPacketSchema = z.strictObject({
  question: text, sources: z.array(z.strictObject({ id, text })).min(1), answer: text, review: targetedReviewSchema,
});
type Issue = { edit_index: number; reason: string };
type Binding = { edit_index: number; reference_index: number; status: "exact" | "remapped" | "unresolved"; reason?: string };
/** Only mechanical binding of proposed corrections to frozen text; not a verdict on research completeness/meaning.
 * An invalid or conflicting correction is not applied. A caller must adjudicate proposed corrections against evidence.
 */
export function applyTargetedReview(raw: unknown) {
  const parsed = targetedPacketSchema.safeParse(raw);
  if (!parsed.success) return { status: "invalid_packet" as const, applied: 0, issues: [], bindings: [] };
  const { sources, answer, review } = parsed.data;
  if (new Set(sources.map(s => s.id)).size !== sources.length) return { status: "incomplete" as const, answer, applied: 0, applied_indices: [], issues: [{ edit_index: -1, reason: "duplicate_source_ids" }], bindings: [], review };
  const issues: Issue[] = [], bindings: Binding[] = [];
  const candidates: { index: number; start: number; end: number; replacement: string }[] = [];
  const normalizedEdits = review.edits.map((entry, index) => {
    const e = { ...entry, evidence: entry.evidence.map(r => ({ ...r })) };
    for (const [rindex, r] of entry.evidence.entries()) {
      const result = resolveEvidenceReference(sources, r);
      if (result.status === "unresolved") {
        bindings.push({ edit_index: index, reference_index: rindex, status: result.status, reason: result.reason });
        issues.push({ edit_index: index, reason: result.reason });
      } else {
        bindings.push({ edit_index: index, reference_index: rindex, status: result.status });
        e.evidence[rindex] = result.reference;
      }
    }
    const start = answer.indexOf(e.anchor);
    if (!e.anchor.trim() || start < 0 || answer.indexOf(e.anchor, start + 1) >= 0)
      issues.push({ edit_index: index, reason: "anchor_missing_or_ambiguous" });
    if (e.anchor === answer) issues.push({ edit_index: index, reason: "whole_answer_rewrite" });
    if (!e.text.trim() || !e.reason.trim() || (e.kind === "replace" && e.text === e.anchor))
      issues.push({ edit_index: index, reason: "empty_or_unchanged_edit" });
    if (!issues.some(i => i.edit_index === index)) candidates.push({ index, start, end: start + e.anchor.length,
      replacement: e.kind === "insert_after" ? e.anchor + e.text : e.text });
    return e;
  });
  for (const [i, a] of candidates.entries()) {
    for (const b of candidates.slice(i + 1)) if (a.start < b.end && b.start < a.end) {
      issues.push({ edit_index: a.index, reason: "overlapping_anchors" }, { edit_index: b.index, reason: "overlapping_anchors" });
    }
  }
  const accepted = candidates.filter(c => !issues.some(i => i.edit_index === c.index)).sort((a,b) => b.start - a.start);
  let revised = answer;
  for (const c of accepted) revised = revised.slice(0, c.start) + c.replacement + revised.slice(c.end);
  const incomplete = issues.length > 0 || review.coverage === "partial" || review.unresolved.length > 0;
  return { status: incomplete ? "incomplete" as const : "structurally_bound" as const,
    answer: revised, applied: accepted.length, applied_indices: accepted.map(c => c.index).sort((a,b)=>a-b),
    issues, bindings, review: { ...review, edits: normalizedEdits } };
}

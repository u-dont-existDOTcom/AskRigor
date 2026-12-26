import { createHash } from "node:crypto";
import { contactPatternKind, type ResearchRecordStep, type ResearchRecordStore } from "@askrigor/evidence-repository";
import { FINALIZE_RESEARCH_CONTRACT } from "../research-finalization-gate.js";
import { passesPageGuard } from "./page-guard.js";

type Passage = { id: string; title: string; text: string };
const GROUPS = 10;
const TAIL = 4;
const MAX_PASSAGES = 5;
const MAX_TEXT = 800;
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const words = new Intl.Segmenter("und", { granularity: "word" });
const sentences = new Intl.Segmenter("und", { granularity: "sentence" });

function fields(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

// A group's finalized flag also covers failed checks. Never fall back to the question, notes,
// registered plain answer, intermediate reasoning, or other tool inputs and outputs.
function checkedAnswer(step: ResearchRecordStep): string | undefined {
  const result = fields(step.result);
  if (step.outcome !== "answered" || step.cut !== false || step.replyDelivery || result.isError) return;
  const body = fields(result.structuredContent);
  if (step.app === "gemini") {
    // Gemini returns the digest instead of echoing the exact answer.
    const draft = fields(step.arguments).answer_draft;
    if (body.status === "passed" && typeof draft === "string" && draft.length <= 80_000 &&
        digest(draft) === body.draft_sha256) return draft;
    return;
  }
  if (body.contract === FINALIZE_RESEARCH_CONTRACT && body.answer_checked === true &&
      (body.status === "ready" || body.status === "ready_with_limits") && body.full_research_next === undefined &&
      typeof body.checked_answer === "string" && body.checked_answer.length <= 60_000) return body.checked_answer;
}

// Drop structured blocks as a unit before splitting, so their interior lines can't become candidates.
const structured = /[{}]|\x60\x60\x60|~~~|<\/?[\p{L}!?]|\[auth omitted\]/iu;
const transport = /(?:ar-[a-z]+\d+\.|[a-z]{2}\d+~|yes_to_this_save|(?:research|account|session)_id|(?:continuation|round|access)_token|Bearer\s+|[a-z0-9_-]{32,})/iu;
const controls = /[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u;

function* passages(answer: string) {
  if (structured.test(answer)) return;
  for (const line of answer.split(/\r\n?|\n/u)) {
    const text = line.trim();
    if (!text || controls.test(text) || transport.test(text.normalize("NFKC"))) continue;
    if (text.length <= MAX_TEXT) yield text;
    else for (const { segment } of sentences.segment(text)) {
      const sentence = segment.trim();
      if (sentence.length <= MAX_TEXT) yield sentence;
    }
  }
}

function terms(text: string): Set<string> {
  const result = new Set<string>();
  for (const { segment, isWordLike } of words.segment(text.normalize("NFKC").toLowerCase())) {
    if (isWordLike) result.add(segment);
  }
  return result;
}

/** Local word overlap only. The account holder decides which passages, if any, apply. */
export async function suggestPassages(store: Pick<ResearchRecordStore, "list" | "steps">, key: string,
  topic: string): Promise<Passage[]> {
  if (!key || topic.length > 320) return [];
  const query = [...terms(topic)];
  if (!query.length) return [];
  const matches = new Map<string, { score: number; passage: Passage }>();
  // list is newest first. steps is chronological, and a later failed check supersedes an earlier pass.
  const { groups } = await store.list(key);
  const recent = groups.filter(group => group.finalized && /^[a-f0-9]{64}$/u.test(group.id)).slice(0, GROUPS);
  for (const group of recent) {
    const tail = await store.steps(key, group.id, { offset: Math.max(0, group.stepCount - TAIL), limit: TAIL });
    const step = tail.findLast(row => row.tool === "finalize_research");
    if (!step) continue;
    const answer = checkedAnswer(step);
    if (!answer) continue;
    const date = /^\d{4}-\d{2}-\d{2}/u.exec(step.receivedAt)?.[0];
    const title = date ? "Checked answer · " + date : "Checked answer";
    const source = digest(JSON.stringify([key, topic, group.id, step.id, answer]));
    for (const text of passages(answer)) {
      if (matches.has(text)) continue;
      const found = terms(text);
      const score = query.filter(term => found.has(term)).length;
      if (score * 2 < query.length || contactPatternKind(text) || !passesPageGuard(text)) continue;
      matches.set(text, { score, passage: { id: digest(source + text), title, text } });
    }
  }
  return [...matches.values()].sort((a, b) => b.score - a.score).slice(0, MAX_PASSAGES).map(match => match.passage);
}

/** Always pass freshly recomputed suggestions from the authenticated account, never form text. */
export function selectedPassages(suggestions: Passage[], ids: string[]): string | undefined {
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_PASSAGES || new Set(ids).size !== ids.length) return;
  const selected: string[] = [];
  for (const id of ids) {
    if (typeof id !== "string" || !/^[a-f0-9]{64}$/u.test(id)) return;
    const matches = suggestions.filter(passage => passage.id === id);
    if (matches.length !== 1) return;
    selected.push(matches[0]!.text);
  }
  return selected.join("\n\n");
}

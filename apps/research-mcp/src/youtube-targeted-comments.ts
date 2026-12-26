import { createHash } from "node:crypto";
import { youtubeCommentContentReadable, type YoutubeComment } from "@askrigor/sources";
import { z } from "zod";
import { rankYoutubeCommentIdentifier } from "./youtube-audit-continuation.js";

export const TARGETED_WORDS_GUIDANCE =
  "When a particular experience matters, give comment_search_words (or later_inputs.comment_search_words on an older list that has later_inputs): a few literal words or phrases: first, words that mark the person's own situation or group, as commenters would write them, in the languages they use, not the video's own subject, which nearly every comment has; then words for benefit, harm and no change (examples only: 'helped', 'worse', 'no change'). Matches are deliberately sought leads, never a measure of how common an experience is. Repeat the words on every step.";
export const VIDEO_PEOPLE_GUIDANCE = "Count people, not comments; leave out promotion and jokes. One person's repeated reports count once within this video. A missing channel identity gives a separate key per comment, so different keys alone do not prove different people.";
export const TARGETED_GUIDANCE =
  "This list was searched for on purpose. Use it for individual leads, never a share, direction, or how common an experience is. Count people, not comments; leave out promotion and jokes. Group by the author key within this video; without a channel identity, independence is unknown. An excerpt does not show the rest of that comment.";
export const TARGET_NEXT_CALL_NOTE = " To continue, send the arguments in next_call with the continuation_token of this result.";
export const TARGET_NEXT_CALL_FALLBACK_NOTE = " To continue, send the words in targeted_comments.words with the continuation_token of this result, and the same product_identity if you gave one.";
export const TARGETED_MAX_BYTES = 8_000;
export const TARGETED_MAX_ROWS = 12;
export const targetCommentWordsSchema = z.array(z.string().trim().min(1).max(80))
  .min(1).max(8).describe(TARGETED_WORDS_GUIDANCE);

const targetRowSchema = z.object({
  id: z.string(), author: z.string(), reply_to: z.string().optional(),
  author_identity_unknown: z.literal(true).optional(), text: z.string(),
  excerpt: z.literal("The rest of this comment is not shown.").optional()
}).strict();
const searchedSchema = z.object({
  status: z.literal("searched_this_step"), readable_inspected: z.number().int().nonnegative(),
  matched: z.number().int().nonnegative(), shown: z.number().int().nonnegative(),
  not_shown: z.number().int().nonnegative(), words: targetCommentWordsSchema,
  note: z.string(), guidance: z.literal(TARGETED_GUIDANCE),
  matches: z.array(targetRowSchema).max(TARGETED_MAX_ROWS)
}).strict();
export const targetedCommentResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("not_searched"), note: z.enum(["The comments of this step were not searched for any words.", "This step failed before its comments could be searched."]), guidance: z.literal(TARGETED_WORDS_GUIDANCE) }).strict(),
  searchedSchema
]);
export type TargetedCommentResult = z.output<typeof targetedCommentResultSchema>;
type Searched = z.output<typeof searchedSchema>;
type Row = z.output<typeof targetRowSchema>;

export const unsearchedComments = (): TargetedCommentResult => ({
  status: "not_searched", note: "The comments of this step were not searched for any words.", guidance: TARGETED_WORDS_GUIDANCE
});

const normalize = (text: string) => text.normalize("NFKC").toLowerCase()
  .replace(/[‘’ʼ＇]/gu, "'")
  .replace(/[“”„‟]/gu, '"')
  .replace(/[\s\p{White_Space}]+/gu, " ");
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");

/** Same pseudonym as the blind sample. No channel identity/name is exposed here. */
export function youtubeCommentAuthorKey(videoId: string, comment: YoutubeComment): string {
  const identity = comment.author_channel_id ?? `comment:${comment.comment_id}`;
  return createHash("sha256").update(`askrigor-author-v1\n${videoId}\n${identity}`).digest("hex").slice(0, 8);
}

/** Map folded UTF-16 offsets back to original code-point positions. A run of
 * whitespace can collapse to one character, so use the first prefix strictly
 * past the offset, not the first prefix equal to it. Include the full original
 * match even when it contains expanded spacing. Verify the contiguous excerpt
 * against the same fold before showing it; never reconstruct its text.
 */
function excerpt(row: Row, terms: readonly string[], radius: number): Row | undefined {
  const normalized = normalize(row.text);
  const hit = terms.map(term => ({ term, pos: normalized.indexOf(term) }))
    .filter(({ pos }) => pos >= 0).sort((a, b) => a.pos - b.pos)[0];
  if (hit === undefined) return undefined;
  const chars = Array.from(row.text);
  const past = (offset: number) => {
    let lo = 0, hi = chars.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (normalize(chars.slice(0, mid).join("")).length <= offset) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const start = Math.max(0, past(hit.pos) - 1 - radius);
  const end = Math.min(chars.length, past(hit.pos + hit.term.length - 1) + radius);
  const text = chars.slice(start, end).join("");
  if (text === row.text || !terms.some(term => normalize(text).includes(term))) return undefined;
  return { ...row, text, excerpt: "The rest of this comment is not shown." };
}

export function targetView(result: Searched, rows: Row[]): Searched {
  return { ...result, matches: rows, shown: rows.length, not_shown: result.matched - rows.length };
}

/** Bound the actual serialized supplemental result; never imply an omitted hit was read. */
export function boundTargetedComments(result: Searched, maxBytes: number,
  measure: (candidate: Searched) => number = bytes): Searched {
  const cap = Math.min(maxBytes, TARGETED_MAX_BYTES);
  let view = targetView(result, []);
  const terms = result.words.map(normalize);
  for (const row of result.matches) {
    for (const candidate of [row, excerpt(row, terms, 250), excerpt(row, terms, 60)]) {
      if (!candidate) continue;
      const next = targetView(result, [...view.matches, candidate]);
      if (measure(next) <= cap && bytes(next) <= TARGETED_MAX_BYTES) {
        view = next;
        break;
      }
    }
  }
  return view;
}

/** Read only the current step's reconciled records, once. Keep at most 12
 * candidates per phrase while counting every matching readable record.
 */
export function matchTargetedComments(comments: readonly YoutubeComment[], words: string[]): Searched {
  const terms = [...new Set(words.map(normalize))];
  const buckets = terms.map(() => [] as { rank: string; comment: YoutubeComment }[]);
  let inspected = 0, matched = 0;
  for (const comment of comments) {
    if (!youtubeCommentContentReadable(comment)) continue;
    inspected++;
    const text = normalize(comment.text);
    const hits = terms.map(term => text.includes(term));
    if (!hits.some(Boolean)) continue;
    matched++;
    const rank = rankYoutubeCommentIdentifier(comment.comment_id);
    hits.forEach((hit, i) => {
      if (!hit) return;
      const bucket = buckets[i]!;
      bucket.push({ rank, comment });
      bucket.sort((a, b) => a.rank.localeCompare(b.rank) || a.comment.comment_id.localeCompare(b.comment.comment_id));
      if (bucket.length > TARGETED_MAX_ROWS) bucket.pop();
    });
  }
  const picked = new Map<string, YoutubeComment>();
  for (let depth = 0; depth < TARGETED_MAX_ROWS && picked.size < TARGETED_MAX_ROWS; depth++) {
    for (const bucket of buckets) {
      const comment = bucket[depth]?.comment;
      if (comment && !picked.has(comment.comment_id)) picked.set(comment.comment_id, comment);
      if (picked.size === TARGETED_MAX_ROWS) break;
    }
  }
  const rows: Row[] = [...picked.values()].map(comment => ({
    id: comment.comment_id, author: youtubeCommentAuthorKey(comment.video_id, comment),
    ...(comment.is_reply && comment.parent_id !== null ? { reply_to: comment.parent_id } : {}),
    ...(comment.author_channel_id === undefined ? { author_identity_unknown: true as const } : {}),
    text: comment.text
  }));
  return boundTargetedComments({
    status: "searched_this_step", readable_inspected: inspected, matched, shown: rows.length,
    not_shown: matched - rows.length, words, matches: rows,
    note: matched === 0 ? "None of these words stood in the readable comments of this step."
      : "Matches in the readable accepted comment records of this step only, as retrieved then; not a count of people's experiences.",
    guidance: TARGETED_GUIDANCE
  }, TARGETED_MAX_BYTES);
}

/** Compose an optional supplemental view without changing the blind selection.
 * Fixed metadata (including the distinction between unsearched and zero hits)
 * must fit; on a last step only, the entire supplemental list is bounded by
 * one fifth of the bytes the original blind rows would have occupied.
 */
export function addTargetedView<T extends {
  targeted_comments?: TargetedCommentResult; next_call?: unknown;
  continuation_recommended: boolean; sample?: { comments: readonly unknown[] };
}>(input: { target: TargetedCommentResult; nextCall?: T["next_call"]; maxBytes: number;
  blind: (limit: number) => T; measure: (view: T) => number }): T {
  const { target, maxBytes, blind, measure } = input;
  const old = blind(maxBytes);
  const oldBlindBytes = old.sample === undefined ? 0 : Math.max(0,
    measure(old) - measure({ ...old, sample: { ...old.sample, comments: [] } }));
  const allowance = old.continuation_recommended ? TARGETED_MAX_BYTES :
    Math.min(TARGETED_MAX_BYTES, Math.floor(oldBlindBytes / 5));
  const desired = target.status === "searched_this_step" ? boundTargetedComments(target, allowance, candidate =>
    measure({ ...old, targeted_comments: candidate }) - measure(old)) : target;
  // Reserve space for the compact next-call arguments, not a second token.
  const compose = (view: T, supplemental: TargetedCommentResult, nextCall: T["next_call"]): T => ({
    ...view, targeted_comments: supplemental, ...(nextCall === undefined ? {} : { next_call: nextCall })
  });
  const fit = (supplemental: TargetedCommentResult, nextCall: T["next_call"]): T | undefined => {
    const delta = Math.max(0, measure(compose(old, supplemental, nextCall)) - measure(old));
    let budget = maxBytes - delta;
    for (let attempt = 0; attempt < 4 && budget > 0; attempt++) {
      let base: T;
      try { base = blind(budget); } catch { return undefined; }
      const view = compose(base, supplemental, nextCall);
      const excess = measure(view) - maxBytes;
      if (excess <= 0) return view;
      budget -= excess;
    }
    return undefined;
  };
  let selected = fit(desired, input.nextCall);
  if (selected !== undefined) return selected;
  if (desired.status === "searched_this_step") {
    for (let n = desired.matches.length - 1; n >= 0; n--) {
      selected = fit(targetView(desired, desired.matches.slice(0, n)), input.nextCall);
      if (selected !== undefined) return selected;
    }
  }
  // At the physical envelope limit, the words and the one intact token still
  // remain separately available; explain how to continue without next_call.
  const fallback = desired.status === "searched_this_step" && input.nextCall !== undefined ?
    boundTargetedComments({ ...desired,
      note: desired.note.replace(TARGET_NEXT_CALL_NOTE, "") + TARGET_NEXT_CALL_FALLBACK_NOTE
    }, allowance, candidate => measure({ ...old, targeted_comments: candidate }) - measure(old)) : desired;
  selected = fit(fallback, undefined);
  if (fallback.status === "searched_this_step") {
    for (let n = fallback.matches.length - 1; selected === undefined && n >= 0; n--) {
      selected = fit(targetView(fallback, fallback.matches.slice(0, n)), undefined);
    }
  }
  if (selected !== undefined) return selected;
  // Let the caller's existing size-error path run, not a truncated result.
  return compose(old, fallback, undefined);
}

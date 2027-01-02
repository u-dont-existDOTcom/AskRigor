import { createHash } from "node:crypto";
import { youtubeCommentContentReadable, type YoutubeComment } from "@askrigor/sources";
import { z } from "zod";
import { MAX_TARGETED_IDENTIFIERS, rankYoutubeCommentIdentifier, type YoutubeTargetedCounts } from "./youtube-audit-continuation.js";

export const TARGETED_WORDS_GUIDANCE =
  "When a particular experience matters, give comment_search_words (or later_inputs.comment_search_words on an older list that has later_inputs): a few literal words or phrases: first, words that mark the person's own situation or group, as commenters would write them, in the languages they use, not the video's own subject, which nearly every comment has; then words for benefit, harm and no change (examples only: 'helped', 'worse', 'no change'). Matches are deliberately sought leads, never a measure of how common an experience is. Repeat the words on every step.";
export const VIDEO_PEOPLE_GUIDANCE = "Count people, not comments; leave out promotion and jokes. One person's repeated reports count once within this video. A missing channel identity gives a separate key per comment, so different keys alone do not prove different people.";
export const TARGETED_GUIDANCE =
  "This list was searched for on purpose. Use it for individual leads, never a share, direction, or how common an experience is. Count people, not comments; leave out promotion and jokes. Group by the author key within this video; without a channel identity, independence is unknown. An excerpt does not show the rest of that comment.";
export const TARGET_NEXT_CALL_NOTE = " To continue, send the arguments in next_call with the continuation_token of this result.";
export const TARGET_NEXT_CALL_FALLBACK_NOTE = " To continue, send the words in targeted_comments.words with the continuation_token of this result, and the same product_identity if you gave one.";
export const TARGETED_LITERAL_LIMITATION = "Words are matched as written: someone who used another word or wrote in another language can be missing from this list.";
export const TARGETED_OTHER_WORDS_DIRECTION = "Before you answer, look for them with search_youtube_comments: the word for the person's situation in a few other languages viewers may write in, and other words for the harms that would matter here.";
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
  note: z.string(), guidance: z.string(),
  matched_so_far: z.number().int().nonnegative().optional(),
  matched_by_word: z.array(z.object({
    word: z.string(), matched_this_step: z.number().int().nonnegative(),
    matched_so_far: z.number().int().nonnegative(), searched_steps: z.number().int().nonnegative()
  }).strict()).max(8).optional(),
  comments_still_unread: z.string().optional(),
  no_longer_there: z.number().int().nonnegative().optional(),
  refetch_unresolved: z.number().int().nonnegative().optional(),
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
  return { ...result, matches: rows, shown: rows.length, not_shown: (result.matched_so_far ?? result.matched) - rows.length };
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
function scanTargetedComments(comments: readonly YoutubeComment[], words: string[]) {
  const terms = [...new Set(words.map(normalize))];
  const buckets = terms.map(() => [] as { rank: string; comment: YoutubeComment }[]);
  const wordMatches = terms.map(() => 0);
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
      wordMatches[i]!++;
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
  return { inspected, matched, picked: [...picked.values()], terms, wordMatches };
}

const toRow = (comment: YoutubeComment): Row => ({
    id: comment.comment_id, author: youtubeCommentAuthorKey(comment.video_id, comment),
    ...(comment.is_reply && comment.parent_id !== null ? { reply_to: comment.parent_id } : {}),
    ...(comment.author_channel_id === undefined ? { author_identity_unknown: true as const } : {}),
    text: comment.text
});
export function matchTargetedComments(comments: readonly YoutubeComment[], words: string[]): Searched {
  const { inspected, matched, picked } = scanTargetedComments(comments, words);
  const rows = picked.map(toRow);
  return boundTargetedComments({
    status: "searched_this_step", readable_inspected: inspected, matched, shown: rows.length,
    not_shown: matched - rows.length, words, matches: rows,
    note: matched === 0 ? "None of these words stood in the readable comments of this step."
      : "Matches in the readable accepted comment records of this step only, as retrieved then; not a count of people's experiences.",
    guidance: TARGETED_GUIDANCE
  }, TARGETED_MAX_BYTES);
}

/** Interleave the prior selection and the current fair, word-round-robin selection.
 * The first step can use at most 12 of 24 places; each subsequent step can
 * displace earlier candidates rather than being starved by the first page.
 * IDs only: no comment text, authors or literal words enter the chain.
 */
export function carryTargetedComments(comments: readonly YoutubeComment[], words: string[],
  previousIds: readonly string[], previousCounts?: YoutubeTargetedCounts) {
  const scanned = scanTargetedComments(comments, words);
  const current = scanned.picked.map(c => c.comment_id);
  const ids = new Set<string>();
  for (let i = 0; i < Math.max(previousIds.length, current.length) && ids.size < MAX_TARGETED_IDENTIFIERS; i++) {
    if (previousIds[i] !== undefined) ids.add(previousIds[i]!);
    if (ids.size < MAX_TARGETED_IDENTIFIERS && current[i] !== undefined) ids.add(current[i]!);
  }
  const byWord = words.map(word => {
    const term = normalize(word);
    const sha256 = createHash("sha256").update(term).digest("hex");
    const earlier = previousCounts?.words.find(w => w.sha256 === sha256);
    const matched_this_step = scanned.wordMatches[scanned.terms.indexOf(term)]!;
    return { word, sha256, matched_this_step, matched_so_far: (earlier?.matched ?? 0) + matched_this_step,
      searched_steps: (earlier?.searched_steps ?? 0) + 1 };
  });
  const counts: YoutubeTargetedCounts = {
    matched: (previousCounts?.matched ?? 0) + scanned.matched,
    words: [...new Map(byWord.map(w => [w.sha256, { sha256: w.sha256, matched: w.matched_so_far, searched_steps: w.searched_steps }])).values()]
  };
  const result: Searched = {
    status: "searched_this_step", words, readable_inspected: scanned.inspected, matched: scanned.matched,
    matched_so_far: counts.matched, matched_by_word: byWord.map(({ sha256: _digest, ...word }) => word),
    shown: 0, not_shown: counts.matched, matches: [],
    note: "Counts per word accumulate while that word is tracked (see searched_steps); a removed and reintroduced word starts again. matched_so_far counts readable accepted records matching any words supplied on their own steps, not people.",
    guidance: TARGETED_GUIDANCE
  };
  return { ids: [...ids], counts, result };
}

export function deferredTargetedComments(result: Searched, providerCount: string | undefined,
  retrieved: number, canContinue: boolean): Searched {
  // The provider total is not a stable census. A zero/negative difference
  // while a cursor still exists cannot establish that nothing remains.
  const difference = providerCount === undefined ? undefined : BigInt(providerCount) - BigInt(retrieved);
  const unread = difference !== undefined && difference > 0n ? difference.toString() : "unknown";
  const first = unread === "unknown" ? "The number of comments still unread is unknown." : `${unread} comments are still unread.`;
  const next = canContinue ? " Go on with next_call; the matching comments come with the last step." :
    " The audit did not finish; matching comments are withheld. search_youtube_comments can look for single comments by one of these words, as leads only.";
  return { ...result, comments_still_unread: unread, guidance: first + next +
    " The number is based on the provider's reported total, not a proven census. If you stop here, say you read only part. These sought counts and eventual matches are individual leads, never a share, direction, or how common an experience is." };
}

/** Return only readable refetched leads. The last-step texts may have changed
 * since their original match; never pass off a missing refetch as a deletion.
 */
export function finishTargetedComments(result: Searched, ids: readonly string[],
  refetched: readonly YoutubeComment[], missingIds: readonly string[]): Searched {
  const selected = new Set(ids);
  const available = refetched.filter(c => selected.has(c.comment_id));
  const present = new Set(available.map(c => c.comment_id));
  const missing = new Set(missingIds.filter(id => selected.has(id) && !present.has(id)));
  const { picked } = scanTargetedComments(available, result.words);
  const ordered = [...new Map([...picked, ...available.filter(youtubeCommentContentReadable)].map(c => [c.comment_id, c])).values()];
  const rows = ordered.slice(0, TARGETED_MAX_ROWS).map(toRow);
  return boundTargetedComments({
    ...result, no_longer_there: missing.size, refetch_unresolved: ids.length - present.size - missing.size,
    note: result.note + " These texts were refetched at the last step; they may have changed or matched words supplied on earlier steps. No longer there counts IDs the provider no longer exposed; unresolved IDs could not be confirmed. " + TARGETED_LITERAL_LIMITATION,
    matches: rows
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
      note: desired.note.replace(TARGET_NEXT_CALL_NOTE, "") + TARGET_NEXT_CALL_FALLBACK_NOTE,
      guidance: desired.guidance.replace("Go on with next_call;", "Continue with the same words and continuation_token;")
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

import {
  checkYoutubeCandidateIdentities,
  geminiYoutubeDiscoveryPurposeSchema,
  searchYoutube,
  youtubeVideoIdSchema,
  type GeminiYoutubeCandidateValidationDependencies,
  type YoutubeConfig
} from "@askrigor/sources";
import { z } from "zod";

import { lookUpScoutTitles, SCOUT_TITLE_LOOKUP_LIMIT, type ScoutTitleLookupResult } from "./scout-title-lookup.js";

/**
 * A caller's own YouTube candidate list (owner answer 456 1a, 2 Dec 2026). In his test that day, the Gemini app's own
 * YouTube connector found more real videos, and more of people's own stories, than AskRigor's Spark scout; his laptop
 * runner's Gemini (agy) finds videos by title. So a caller that searched YouTube itself hands AskRigor the whole list in
 * one search_youtube call (later input candidate_list), and AskRigor does what it does for the scout's packet: checks
 * every ID against YouTube (a declared title equal to YouTube's confirms the ID), looks up by exact title the finds that
 * have no ID or whose ID YouTube doesn't have, and signs a discovery receipt that marks the searches as the caller's own,
 * declared and not run or checked by AskRigor: its own kind, youtube_candidate_check, which is no discovery round
 * (Codex's review of 2 Dec 2026: a round's angle, saturation and open-discovery credit would rest on searches AskRigor
 * never saw); only the videos YouTube confirmed count as found. Nothing the caller wrote about a video is evidence, and
 * none of it is kept: the receipt signs digests and IDs only.
 *
 * Its shape is Spark's packet (integrations/gemini-spark), so a caller copies Spark's method and returns what Spark
 * returns: discovery_queries and candidates as objects, or discovery_query_rows, candidate_rows and title_only_rows as
 * rows, as Spark's own scout and agy return them. It is the caller's list, not Spark's contract: only what AskRigor uses
 * is required (each candidate's video_id and title; a title-only find's title), and Spark's other fields are read when
 * given and otherwise ignored, so a list from another app, or one with fewer searches than Spark asks for, is checked
 * all the same. Up to 16 IDs and 10 title-only finds (the runner's cap, 454a) are checked a call, and any more are
 * returned unchecked by name; the first SCOUT_TITLE_LOOKUP_LIMIT titles are searched.
 */
export const CALLER_LIST_LIMITS = Object.freeze({
  candidates: 16,
  titleOnly: 10,
  queries: 30,
  bytes: 64 * 1_024,
  // Entries read before the first CALLER_LIST_LIMITS are checked and the rest returned unchecked.
  entries: 100,
});

export const CANDIDATE_LIST_DESCRIPTION = "A YouTube candidate list from searches you ran with your own YouTube tool, " +
  "in Spark's packet form: candidates [{video_id, title, channel, why_surfaced}] for videos whose ID a search result " +
  "showed (copy each ID exactly; up to 16 a call), title_only_candidates [{title, channel, why_surfaced}] for those it " +
  "didn't (up to 10), and discovery_queries [{purpose, query}] for the searches you ran; Spark's compact rows are " +
  "accepted too. AskRigor checks every ID against YouTube, looks the titles up, and records the searches as yours, " +
  "not run by AskRigor. query is then only a label and not searched; cursor and channel_id don't apply.";

const text = (maximum: number) => z.string().trim().min(1).max(maximum);
const optionalText = (maximum: number) => z.string().trim().max(maximum).optional()
  .transform((value) => value === undefined || value.length === 0 ? undefined : value);

const blank = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed.length === 0 || trimmed.toLowerCase() === "not described" ? undefined : trimmed;
};
// A title is what identifies a find, so Spark's placeholder is no title, in either form.
const titleText = text(500).refine((value) => blank(value) !== undefined, "needs the video's title");

// A search as {purpose, query}, or as its text alone (Gemini's catalog sends strings, gemini-tool-catalog.ts).
const queryObjectSchema = z.union([
  z.object({ purpose: optionalText(100), query: text(500) }),
  text(500).transform((query) => ({ purpose: undefined, query })),
]);
const candidateObjectSchema = z.object({
  video_id: youtubeVideoIdSchema,
  title: titleText,
  channel: optionalText(500),
  why_surfaced: optionalText(300),
});
const titleOnlyObjectSchema = z.object({
  title: titleText,
  channel: optionalText(500),
  why_surfaced: optionalText(300),
});
// Spark's compact rows: [purpose, query], the candidate's 12 strings (video_id, canonical_url, title, channel, ...,
// why_surfaced last), and [title, channel, why_surfaced].
const queryRowSchema = z.tuple([z.string().max(100), text(500)]);
const candidateRowSchema = z.array(z.string().max(1_000)).length(12);
const titleOnlyRowSchema = z.tuple([titleText, z.string().max(500), z.string().max(300)]);

const entries = <T extends z.ZodType>(schema: T) => z.array(schema).max(CALLER_LIST_LIMITS.entries).optional();
export const callerCandidateListSchema = z.object({
  research_target: optionalText(5_000),
  discovery_queries: z.array(queryObjectSchema).max(CALLER_LIST_LIMITS.queries).optional(),
  discovery_query_rows: z.array(queryRowSchema).max(CALLER_LIST_LIMITS.queries).optional(),
  candidates: entries(candidateObjectSchema),
  candidate_rows: entries(candidateRowSchema),
  title_only_candidates: entries(titleOnlyObjectSchema),
  title_only_rows: entries(titleOnlyRowSchema),
}).superRefine((list, context) => {
  for (const [objects, rows] of [["discovery_queries", "discovery_query_rows"], ["candidates", "candidate_rows"],
    ["title_only_candidates", "title_only_rows"]] as const) {
    if (list[objects] !== undefined && list[rows] !== undefined) {
      context.addIssue({ code: "custom", path: [rows], message: `give ${objects} or ${rows}, not both` });
    }
  }
});

type Candidate = { video_id: string; title: string; channel?: string; why_surfaced?: string };
type TitleOnly = { title: string; channel?: string; why_surfaced?: string };
type Numbered<T> = T & { position: number };

export interface CallerCandidateList {
  research_target?: string;
  queries: Array<{ purpose?: string; query: string }>;
  candidates: Candidate[];
  title_only: TitleOnly[];
  /**
   * Entries past a call's limits, by their 0-based place in the list as given, so the caller sends those rows again
   * whole, channel included (Codex's second review: an echoed title without its channel matched another channel).
   */
  left_out: { candidates: number[]; title_only: number[] };
}

export interface CallerListIssue { path: string; message: string }

export type CallerListParse =
  | { ok: true; list: CallerCandidateList }
  | { ok: false; issues: CallerListIssue[] };

const tooLarge = (): CallerListParse =>
  ({ ok: false, issues: [{ path: "candidate_list", message: `must be at most ${CALLER_LIST_LIMITS.bytes} bytes` }] });
const compact = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");

/**
 * The list as an object, or as JSON text of one. Text that isn't JSON is refused with a request to send an object: the
 * Gemini app's JSON written as text had unescaped quotes inside search strings (2 Dec 2026), which no parser can safely
 * guess at, while a tool call's own arguments arrive as structured JSON.
 */
export function parseCallerCandidateList(value: unknown): CallerListParse {
  let raw = value;
  if (typeof raw === "string") {
    if (Buffer.byteLength(raw, "utf8") > CALLER_LIST_LIMITS.bytes) return tooLarge();
    try {
      raw = JSON.parse(raw);
    } catch {
      return { ok: false, issues: [{ path: "candidate_list", message: "is text that isn't valid JSON; send the list " +
        "as an object (the tool call's own JSON), not as text" }] };
    }
  } else if (raw !== null && typeof raw === "object") {
    // Codex's review: a deeply nested value can overflow the serializer; it is refused like an oversized one.
    let bytes: number;
    try {
      bytes = Buffer.byteLength(JSON.stringify(raw), "utf8");
    } catch {
      return tooLarge();
    }
    if (bytes > CALLER_LIST_LIMITS.bytes) return tooLarge();
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, issues: [{ path: "candidate_list", message: "must be an object in Spark's packet form" }] };
  }
  const parsed = callerCandidateListSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.slice(0, 20).map((issue) => ({
      path: ["candidate_list", ...issue.path].map(String).join("."),
      message: issue.message,
    })) };
  }
  const data = parsed.data;
  const queries = data.discovery_queries ??
    (data.discovery_query_rows ?? []).map(([purpose, query]) => ({ purpose: blank(purpose), query }));
  const rows = (data.candidate_rows ?? []).map((row, index) => ({ row, index }));
  const badRows = rows.flatMap(({ row, index }) =>
    youtubeVideoIdSchema.safeParse(row[0]).success && blank(row[2]) !== undefined ? []
      : [{ path: `candidate_list.candidate_rows.${index}`, message: "needs the video's 11-character ID first and its " +
        "title third, as in Spark's rows" }]);
  if (badRows.length > 0) return { ok: false, issues: badRows.slice(0, 20) };
  const given: Array<Numbered<Candidate>> = (data.candidates?.map(({ video_id, title, channel, why_surfaced }) => ({
    video_id, title, channel: blank(channel), why_surfaced: blank(why_surfaced),
  })) ?? rows.map(({ row }) => ({
    video_id: row[0]!, title: row[2]!.trim(), channel: blank(row[3]), why_surfaced: blank(row[11]),
  }))).map((entry, position) => ({ ...withoutUndefined(entry), position }));
  const titleOnly: Array<Numbered<TitleOnly>> = (data.title_only_candidates?.map(({ title, channel, why_surfaced }) => ({
    title, channel: blank(channel), why_surfaced: blank(why_surfaced),
  })) ?? (data.title_only_rows ?? []).map(([title, channel, why]) => ({
    title, channel: blank(channel), why_surfaced: blank(why),
  }))).map((entry, position) => ({ ...withoutUndefined(entry), position }));
  if (given.length + titleOnly.length === 0) {
    return { ok: false, issues: [{ path: "candidate_list", message: "names no video: give candidates or " +
      "title_only_candidates" }] };
  }
  // The same ID with the same title is checked once; the same ID under different titles is checked with each, and a
  // confirmed one wins (checkCallerCandidateList).
  const candidates = given.filter((candidate, index) => given.findIndex((other) =>
    other.video_id === candidate.video_id && compact(other.title) === compact(candidate.title)) === index);
  return { ok: true, list: {
    ...(data.research_target === undefined ? {} : { research_target: data.research_target }),
    queries: queries.map(({ purpose, query }) => ({ ...(purpose === undefined ? {} : { purpose }), query })),
    candidates: candidates.slice(0, CALLER_LIST_LIMITS.candidates).map(({ position: _position, ...entry }) => entry),
    title_only: titleOnly.slice(0, CALLER_LIST_LIMITS.titleOnly).map(({ position: _position, ...entry }) => entry),
    left_out: {
      candidates: candidates.slice(CALLER_LIST_LIMITS.candidates).map(({ position }) => position),
      title_only: titleOnly.slice(CALLER_LIST_LIMITS.titleOnly).map(({ position }) => position),
    },
  } };
}

function withoutUndefined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

const closestSchema = z.array(z.object({ video_id: z.string(), title: z.string(), channel: z.string().optional() })
  .strict());
export const callerListOutputSchema = z.object({
  searches: z.object({
    // The searches the caller says it ran: never run or checked by AskRigor.
    run_by: z.literal("caller"),
    declared: z.number().int().nonnegative(),
    spark_purposes_covered: z.array(z.string()),
    spark_purposes_missing: z.array(z.string()),
  }).strict(),
  ids_checked: z.number().int().nonnegative(),
  confirmed: z.array(z.object({ video_id: z.string(), title: z.string(), channel: z.string() }).strict()),
  // YouTube has the ID, under another title: the same video worded differently, or another.
  retitled: z.array(z.object({ video_id: z.string(), provider_title: z.string().optional(),
    declared_title: z.string(), provider_channel: z.string().optional() }).strict()),
  // YouTube has no video with the ID: its title was looked up instead (title_lookup).
  not_found: z.array(z.object({ video_id: z.string(), declared_title: z.string() }).strict()),
  // The check could not finish (YouTube's error or quota): try the ID again later.
  unchecked: z.array(z.object({ video_id: z.string(), provider_error_code: z.string().optional(),
    retryable: z.boolean() }).strict()),
  title_lookup: z.object({
    // A found video's channel is YouTube's; empty when YouTube's result named none.
    found: z.array(z.object({ video_id: z.string(), title: z.string(), channel: z.string(),
      declared_title: z.string() }).strict()),
    unresolved: z.array(z.object({ title: z.string(), channel: z.string(),
      reason: z.enum(["no_matching_video", "search_quota_exhausted", "search_failed", "not_searched"]),
      closest: closestSchema.optional() }).strict()),
  }).strict(),
  // Past a call's limits (16 IDs, 10 titles): not checked. Their places in the list as given (0-based): send those
  // rows again, whole, in another call.
  left_out: z.object({
    candidates: z.array(z.number().int().nonnegative()),
    title_only: z.array(z.number().int().nonnegative()),
  }).strict().optional(),
}).strict();
export type CallerListOutput = z.output<typeof callerListOutputSchema>;

export interface CallerListCheck {
  output: CallerListOutput;
  /** The videos the list found: confirmed IDs, then titles found by exact title, with YouTube's metadata only. */
  records: Array<{ video_id: string; title: string; channel_title?: string; channel_id?: string }>;
  /** IDs left to the model's judgment: retitled IDs and YouTube's closest results for titles it didn't find. */
  judged: string[];
  /** Candidates not settled: IDs whose check did not finish, and titles not searched or whose search failed. */
  open: number;
  /** Checks that did not complete: IDs YouTube didn't answer for, and title searches that failed or hit the quota. */
  incomplete: number;
  /** Whether YouTube answered at least one check: an ID's metadata, or a title search. */
  checkedAny: boolean;
  /** Whether any declared search named its purpose. */
  purposesDeclared: boolean;
}

const OUTCOME_RANK = { confirmed: 0, unresolved: 1, rejected: 2 } as const;

/** Checks a parsed list against YouTube: one videos.list call per ID, then at most SCOUT_TITLE_LOOKUP_LIMIT searches. */
export async function checkCallerCandidateList(
  list: CallerCandidateList,
  config: YoutubeConfig,
  dependencies: GeminiYoutubeCandidateValidationDependencies & { search?: typeof searchYoutube } = {}
): Promise<CallerListCheck> {
  const checks = await checkYoutubeCandidateIdentities(list.candidates, config, dependencies);
  // One outcome per ID: an ID given under several titles is confirmed when any of them is YouTube's.
  const outcomes = new Map<string, { check: (typeof checks)[number]; declared: Candidate; titles: Candidate[] }>();
  checks.forEach((check, index) => {
    const declared = list.candidates[index]!;
    const previous = outcomes.get(declared.video_id);
    const rank = (entry: (typeof checks)[number]) => OUTCOME_RANK[entry.kind];
    const titles = [...(previous?.titles ?? []), declared];
    if (previous === undefined || rank(check) < rank(previous.check)) outcomes.set(declared.video_id, { check, declared, titles });
    else outcomes.set(declared.video_id, { ...previous, titles });
  });
  const confirmed: CallerListOutput["confirmed"] = [];
  const records: CallerListCheck["records"] = [];
  const retitled: CallerListOutput["retitled"] = [];
  const notFound: Array<{ video_id: string; declared_title: string; titles: Candidate[] }> = [];
  const unchecked: CallerListOutput["unchecked"] = [];
  for (const { check, declared, titles } of outcomes.values()) {
    if (check.kind === "confirmed") {
      const { provider_metadata: metadata } = check.candidate;
      confirmed.push({ video_id: declared.video_id, title: metadata.title, channel: metadata.channel_title });
      records.push({ video_id: declared.video_id, title: metadata.title, channel_title: metadata.channel_title,
        channel_id: metadata.channel_id });
    } else if (check.kind === "unresolved") {
      unchecked.push({ video_id: declared.video_id, retryable: check.candidate.retryable,
        ...(check.candidate.provider_error_code === undefined ? {} : { provider_error_code: check.candidate.provider_error_code }) });
    } else if (check.candidate.rejection_reasons.includes("metadata_not_api_visible_complete")) {
      // YouTube has no such ID: each title it was given under is looked up (Codex's second review).
      notFound.push({ video_id: declared.video_id, declared_title: declared.title, titles });
    } else {
      retitled.push({ video_id: declared.video_id, declared_title: declared.title,
        ...(check.candidate.provider_title === undefined ? {} : { provider_title: check.candidate.provider_title }),
        ...(check.candidate.provider_channel === undefined ? {} : { provider_channel: check.candidate.provider_channel }) });
    }
  }
  // A find without an ID, or with one YouTube doesn't have (a garbled ID), is looked up by its exact title, as the
  // scout's are. A retitled ID is not: it may well be the video, worded differently, which the model judges. A lead
  // with a declared channel matches only on that channel (strictChannel).
  const leads = [...list.title_only, ...notFound.flatMap(({ titles }) => titles)]
    .map(({ title, channel }) => ({ title, channel: channel ?? "not described" }));
  const lookup: ScoutTitleLookupResult = leads.length === 0 ? { found: [], unresolved: [] }
    : await lookUpScoutTitles(leads, {
      config,
      knownVideoIds: new Set(confirmed.map(({ video_id }) => video_id)),
      limit: SCOUT_TITLE_LOOKUP_LIMIT,
      strictChannel: true,
      ...(dependencies.search === undefined ? {} : { search: dependencies.search }),
    });
  const titleLookup = {
    found: lookup.found.map(({ video_id, title, channel, declared_title }) => ({ video_id, title, channel, declared_title })),
    unresolved: lookup.unresolved.map(({ title, channel, reason, closest }) =>
      ({ title, channel, reason, ...(closest === undefined ? {} : { closest }) })),
  };
  for (const found of titleLookup.found) {
    records.push({ video_id: found.video_id, title: found.title,
      ...(found.channel === "" ? {} : { channel_title: found.channel }) });
  }
  const videos = new Set(records.map(({ video_id }) => video_id));
  const judged = [...new Set([
    ...retitled.map(({ video_id }) => video_id),
    ...titleLookup.unresolved.flatMap(({ closest }) => (closest ?? []).map(({ video_id }) => video_id)),
  ])].filter((video) => !videos.has(video));
  // An ID the check couldn't reach but a title search found is settled.
  const stillUnchecked = unchecked.filter(({ video_id }) => !videos.has(video_id));
  const unsettledTitles = titleLookup.unresolved.filter(({ reason }) => reason !== "no_matching_video");
  // One search per distinct title, whatever its channels (lookUpScoutTitles).
  const failedSearches = new Set(titleLookup.unresolved.filter(({ reason }) =>
    reason === "search_failed" || reason === "search_quota_exhausted").map(({ title }) => compact(title))).size;
  const searchesAnswered = titleLookup.found.length +
    titleLookup.unresolved.filter(({ reason }) => reason === "no_matching_video").length;
  const purposes = new Set(list.queries.flatMap(({ purpose }) => purpose === undefined ? [] : [purpose]));
  const spark = geminiYoutubeDiscoveryPurposeSchema.options;
  const leftOut = list.left_out.candidates.length + list.left_out.title_only.length > 0;
  return {
    output: callerListOutputSchema.parse({
      searches: {
        run_by: "caller",
        declared: list.queries.length,
        spark_purposes_covered: spark.filter((purpose) => purposes.has(purpose)),
        spark_purposes_missing: spark.filter((purpose) => !purposes.has(purpose)),
      },
      ids_checked: outcomes.size,
      confirmed,
      retitled,
      not_found: notFound.map(({ video_id, declared_title }) => ({ video_id, declared_title })),
      unchecked: stillUnchecked,
      title_lookup: titleLookup,
      ...(leftOut ? { left_out: list.left_out } : {}),
    }),
    records,
    judged,
    open: stillUnchecked.length + unsettledTitles.length,
    incomplete: stillUnchecked.length + failedSearches,
    checkedAny: outcomes.size - unchecked.length > 0 || searchesAnswered > 0,
    purposesDeclared: purposes.size > 0,
  };
}

/** What the result's text says about a checked list, for the model reading it. */
export function callerListSummary(check: CallerListCheck): string {
  const { output } = check;
  const found = output.title_lookup.found.length;
  const unresolved = output.title_lookup.unresolved;
  const notSearched = unresolved.filter(({ reason }) => reason !== "no_matching_video").length;
  const leftOut = (output.left_out?.candidates.length ?? 0) + (output.left_out?.title_only.length ?? 0);
  // Only a list whose searches name their purposes can miss one (Gemini's catalog sends the searches alone).
  const missing = check.purposesDeclared ? output.searches.spark_purposes_missing : [];
  return `Checked your candidate list: ${output.confirmed.length} of ${output.ids_checked} ID(s) are the videos you ` +
    "named" + (found === 0 ? "" : `, and ${found} more were found by exact title (candidate_list.title_lookup.found)`) +
    "; data lists them. Your searches are recorded as yours (" +
    `${output.searches.declared} declared), not run or checked by AskRigor, so this check is no discovery round of ` +
    "AskRigor's; your notes on each video are leads, not evidence." +
    (output.retitled.length === 0 ? "" : ` ${output.retitled.length} ID(s) have a YouTube title other than yours ` +
      "(candidate_list.retitled gives both): audit one if YouTube's title shows it is the video meant or relevant " +
      "anyway.") +
    (unresolved.length - notSearched === 0 ? "" : ` ${unresolved.length - notSearched} title(s) matched no video ` +
      "exactly, on the channel given, among YouTube's first 10 results for it (candidate_list.title_lookup.unresolved, " +
      "with YouTube's closest results where shown): audit one of those if it is the video.") +
    (notSearched === 0 ? "" : ` ${notSearched} title(s) were not looked up (a limit of ${SCOUT_TITLE_LOOKUP_LIMIT} ` +
      "searches a call, or YouTube's quota or an error): search a promising one with search_youtube by its exact " +
      "title.") +
    (output.unchecked.length === 0 ? "" : ` ${output.unchecked.length} ID(s) could not be checked ` +
      "(candidate_list.unchecked): try them again with get_youtube_video.") +
    (leftOut === 0 ? "" : ` ${leftOut} more were past this call's limits (${CALLER_LIST_LIMITS.candidates} IDs, ` +
      `${CALLER_LIST_LIMITS.titleOnly} titles) and were not checked: candidate_list.left_out gives their places in ` +
      "your list (from 0); send those rows again, whole, in another call.") +
    (missing.length > 0 ? ` None of your declared searches is for Spark's ` +
      `${missing.join(", ")}: a search for each finds videos the others miss.` : "");
}

/**
 * The check with its echoes cut to fit a result (Codex's reviews of 2 Dec 2026): level 1 leaves out YouTube's closest
 * results, level 2 and up cut each title and channel the caller gave to fewer characters. The IDs left to judgment are
 * recomputed from what is returned, so the receipt signs no ID the result doesn't show.
 */
export function callerListAtLevel(check: CallerListCheck, level: number): CallerListCheck {
  if (level === 0) return check;
  const cut = (value: string) => level < 2 || value.length <= (level === 2 ? 120 : 60) ? value
    : `${value.slice(0, level === 2 ? 119 : 59)}…`;
  const { output } = check;
  const trimmed: CallerListOutput = {
    ...output,
    // YouTube's own titles and channels are cut too from level 2: data still carries them whole (Codex's third review).
    confirmed: output.confirmed.map((entry) => ({ ...entry, title: cut(entry.title), channel: cut(entry.channel) })),
    retitled: output.retitled.map((entry) => ({ ...entry, declared_title: cut(entry.declared_title),
      ...(entry.provider_title === undefined ? {} : { provider_title: cut(entry.provider_title) }),
      ...(entry.provider_channel === undefined ? {} : { provider_channel: cut(entry.provider_channel) }) })),
    not_found: output.not_found.map((entry) => ({ ...entry, declared_title: cut(entry.declared_title) })),
    title_lookup: {
      found: output.title_lookup.found.map((entry) => ({ ...entry, title: cut(entry.title), channel: cut(entry.channel),
        declared_title: cut(entry.declared_title) })),
      unresolved: output.title_lookup.unresolved.map(({ closest: _closest, title, channel, reason }) =>
        ({ title: cut(title), channel: cut(channel), reason })),
    },
  };
  const videos = new Set(check.records.map(({ video_id }) => video_id));
  return { ...check, output: trimmed, judged: trimmed.retitled.map(({ video_id }) => video_id)
    .filter((video, index, all) => !videos.has(video) && all.indexOf(video) === index) };
}

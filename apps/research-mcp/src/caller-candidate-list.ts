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
 * declared and not run or checked by AskRigor (claim cs). Nothing the caller wrote about a video is evidence, and none
 * of it is kept: the receipt signs digests and IDs only.
 *
 * Its shape is Spark's packet (integrations/gemini-spark), so a caller copies Spark's method and returns what Spark
 * returns: discovery_queries and candidates as objects, or discovery_query_rows, candidate_rows and title_only_rows as
 * rows, as Spark's own scout and agy return them. It is the caller's list, not Spark's contract: only what AskRigor uses
 * is required (each candidate's video_id and title; a title-only find's title), and Spark's other fields are read when
 * given and otherwise ignored, so a list from another app, or one with fewer searches than Spark asks for, is checked
 * all the same. Up to 10 title-only finds (the runner's cap, 454a); the first SCOUT_TITLE_LOOKUP_LIMIT are searched.
 */
export const CALLER_LIST_LIMITS = Object.freeze({
  candidates: 16,
  titleOnly: 10,
  queries: 30,
  bytes: 64 * 1_024,
});

export const CANDIDATE_LIST_DESCRIPTION = "A YouTube candidate list from searches you ran with your own YouTube tool, " +
  "in Spark's packet form: candidates [{video_id, title, channel, why_surfaced}] for videos whose ID a search result " +
  "showed (copy each ID exactly), title_only_candidates [{title, channel, why_surfaced}] for those it didn't (up to " +
  "10), and discovery_queries [{purpose, query}] for the searches you ran; Spark's compact rows are accepted too. " +
  "AskRigor checks every ID against YouTube, looks the titles up, and signs the searches as yours. query is then not " +
  "searched; give research_target as usual.";

const text = (maximum: number) => z.string().trim().min(1).max(maximum);
const optionalText = (maximum: number) => z.string().trim().max(maximum).optional()
  .transform((value) => value === undefined || value.length === 0 ? undefined : value);

const queryObjectSchema = z.object({ purpose: optionalText(100), query: text(500) });
const candidateObjectSchema = z.object({
  video_id: youtubeVideoIdSchema,
  title: text(500),
  channel: optionalText(500),
  why_surfaced: optionalText(300),
});
const titleOnlyObjectSchema = z.object({
  title: text(500),
  channel: optionalText(500),
  why_surfaced: optionalText(300),
});
// Spark's compact rows: [purpose, query], the candidate's 12 strings (video_id, canonical_url, title, channel, ...,
// why_surfaced last), and [title, channel, why_surfaced].
const queryRowSchema = z.tuple([z.string().max(100), text(500)]);
const candidateRowSchema = z.array(z.string().max(1_000)).length(12);
const titleOnlyRowSchema = z.tuple([text(500), z.string().max(500), z.string().max(300)]);

const listSchema = z.object({
  research_target: optionalText(5_000),
  discovery_queries: z.array(queryObjectSchema).max(CALLER_LIST_LIMITS.queries).optional(),
  discovery_query_rows: z.array(queryRowSchema).max(CALLER_LIST_LIMITS.queries).optional(),
  candidates: z.array(candidateObjectSchema).max(CALLER_LIST_LIMITS.candidates).optional(),
  candidate_rows: z.array(candidateRowSchema).max(CALLER_LIST_LIMITS.candidates).optional(),
  title_only_candidates: z.array(titleOnlyObjectSchema).max(CALLER_LIST_LIMITS.titleOnly).optional(),
  title_only_rows: z.array(titleOnlyRowSchema).max(CALLER_LIST_LIMITS.titleOnly).optional(),
}).superRefine((list, context) => {
  for (const [objects, rows] of [["discovery_queries", "discovery_query_rows"], ["candidates", "candidate_rows"],
    ["title_only_candidates", "title_only_rows"]] as const) {
    if (list[objects] !== undefined && list[rows] !== undefined) {
      context.addIssue({ code: "custom", path: [rows], message: `give ${objects} or ${rows}, not both` });
    }
  }
});

export interface CallerCandidateList {
  research_target?: string;
  queries: Array<{ purpose?: string; query: string }>;
  candidates: Array<{ video_id: string; title: string; channel?: string; why_surfaced?: string }>;
  title_only: Array<{ title: string; channel?: string; why_surfaced?: string }>;
}

export interface CallerListIssue { path: string; message: string }

export type CallerListParse =
  | { ok: true; list: CallerCandidateList }
  | { ok: false; issues: CallerListIssue[] };

const blank = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed.length === 0 || trimmed.toLowerCase() === "not described" ? undefined : trimmed;
};

/**
 * The list as an object, or as JSON text of one. Text that isn't JSON is refused with a request to send an object: the
 * Gemini app's JSON written as text had unescaped quotes inside search strings (2 Dec 2026), which no parser can safely
 * guess at, while a tool call's own arguments arrive as structured JSON.
 */
export function parseCallerCandidateList(value: unknown): CallerListParse {
  let raw = value;
  if (typeof raw === "string") {
    if (Buffer.byteLength(raw, "utf8") > CALLER_LIST_LIMITS.bytes) {
      return { ok: false, issues: [{ path: "candidate_list", message: `must be at most ${CALLER_LIST_LIMITS.bytes} bytes` }] };
    }
    try {
      raw = JSON.parse(raw);
    } catch {
      return { ok: false, issues: [{ path: "candidate_list", message: "is text that isn't valid JSON; send the list " +
        "as an object (the tool call's own JSON), not as text" }] };
    }
  } else if (raw !== null && typeof raw === "object" &&
      Buffer.byteLength(JSON.stringify(raw), "utf8") > CALLER_LIST_LIMITS.bytes) {
    return { ok: false, issues: [{ path: "candidate_list", message: `must be at most ${CALLER_LIST_LIMITS.bytes} bytes` }] };
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, issues: [{ path: "candidate_list", message: "must be an object in Spark's packet form" }] };
  }
  const parsed = listSchema.safeParse(raw);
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
  if (badRows.length > 0) return { ok: false, issues: badRows };
  const candidates = data.candidates?.map(({ video_id, title, channel, why_surfaced }) => ({
    video_id, title, channel: blank(channel), why_surfaced: blank(why_surfaced),
  })) ?? rows.map(({ row }) => ({
    video_id: row[0]!, title: row[2]!.trim(), channel: blank(row[3]), why_surfaced: blank(row[11]),
  }));
  const titleOnly = data.title_only_candidates?.map(({ title, channel, why_surfaced }) => ({
    title, channel: blank(channel), why_surfaced: blank(why_surfaced),
  })) ?? (data.title_only_rows ?? []).map(([title, channel, why]) => ({
    title, channel: blank(channel), why_surfaced: blank(why),
  }));
  if (candidates.length + titleOnly.length === 0) {
    return { ok: false, issues: [{ path: "candidate_list", message: "names no video: give candidates or " +
      "title_only_candidates" }] };
  }
  // The same ID twice is checked once, with its first title.
  const firsts = candidates.filter(({ video_id }, index) =>
    candidates.findIndex((other) => other.video_id === video_id) === index);
  return { ok: true, list: {
    ...(data.research_target === undefined ? {} : { research_target: data.research_target }),
    queries: queries.map(({ purpose, query }) => ({ ...(purpose === undefined ? {} : { purpose }), query })),
    candidates: firsts.map(({ channel, why_surfaced, ...candidate }) => ({ ...candidate,
        ...(channel === undefined ? {} : { channel }), ...(why_surfaced === undefined ? {} : { why_surfaced }) })),
    title_only: titleOnly.map(({ channel, why_surfaced, title }) => ({ title,
      ...(channel === undefined ? {} : { channel }), ...(why_surfaced === undefined ? {} : { why_surfaced }) })),
  } };
}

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
    found: z.array(z.object({ video_id: z.string(), title: z.string(), channel: z.string(),
      declared_title: z.string(), why_surfaced: z.string().optional() }).strict()),
    unresolved: z.array(z.object({ title: z.string(), channel: z.string(), why_surfaced: z.string().optional(),
      reason: z.enum(["no_matching_video", "search_quota_exhausted", "search_failed", "not_searched"]),
      closest: z.array(z.object({ video_id: z.string(), title: z.string(), channel: z.string().optional() }).strict())
        .optional() }).strict()),
  }).strict(),
}).strict();
export type CallerListOutput = z.output<typeof callerListOutputSchema>;

export interface CallerListCheck {
  output: CallerListOutput;
  /** The videos the list found: confirmed IDs, then titles found by exact title. */
  records: Array<{ video_id: string; title: string; channel_title: string; channel_id?: string }>;
  /** IDs left to the model's judgment: retitled IDs and YouTube's closest results for titles it didn't find. */
  judged: string[];
  /** Candidates not settled: IDs whose check did not finish, and titles not searched or whose search failed. */
  open: number;
  /** Title searches YouTube's quota stopped (rl), and all that did not complete with it (inc). */
  rl: number;
  inc: number;
  /** Whether any declared search named its purpose. */
  purposesDeclared: boolean;
}

/** Checks a parsed list against YouTube: one videos.list call per ID, then at most SCOUT_TITLE_LOOKUP_LIMIT searches. */
export async function checkCallerCandidateList(
  list: CallerCandidateList,
  config: YoutubeConfig,
  dependencies: GeminiYoutubeCandidateValidationDependencies & { search?: typeof searchYoutube } = {}
): Promise<CallerListCheck> {
  const checks = await checkYoutubeCandidateIdentities(list.candidates, config, dependencies);
  const confirmed: CallerListOutput["confirmed"] = [];
  const records: CallerListCheck["records"] = [];
  const retitled: CallerListOutput["retitled"] = [];
  const notFound: CallerListOutput["not_found"] = [];
  const unchecked: CallerListOutput["unchecked"] = [];
  checks.forEach((check, index) => {
    const declared = list.candidates[index]!;
    if (check.kind === "confirmed") {
      const { provider_metadata: metadata } = check.candidate;
      confirmed.push({ video_id: declared.video_id, title: metadata.title, channel: metadata.channel_title });
      records.push({ video_id: declared.video_id, title: metadata.title, channel_title: metadata.channel_title,
        channel_id: metadata.channel_id });
    } else if (check.kind === "unresolved") {
      unchecked.push({ video_id: declared.video_id, retryable: check.candidate.retryable,
        ...(check.candidate.provider_error_code === undefined ? {} : { provider_error_code: check.candidate.provider_error_code }) });
    } else if (check.candidate.rejection_reasons.includes("metadata_not_api_visible_complete")) {
      notFound.push({ video_id: declared.video_id, declared_title: declared.title });
    } else {
      retitled.push({ video_id: declared.video_id, declared_title: declared.title,
        ...(check.candidate.provider_title === undefined ? {} : { provider_title: check.candidate.provider_title }),
        ...(check.candidate.provider_channel === undefined ? {} : { provider_channel: check.candidate.provider_channel }) });
    }
  });
  // A find without an ID, or with one YouTube doesn't have (a garbled ID), is looked up by its exact title, as the
  // scout's are. A retitled ID is not: it may well be the video, worded differently, which the model judges.
  const leads = [
    ...list.title_only,
    ...notFound.map(({ video_id, declared_title }) => {
      const declared = list.candidates.find((candidate) => candidate.video_id === video_id)!;
      return { title: declared_title, channel: declared.channel, why_surfaced: declared.why_surfaced };
    }),
  ].map(({ title, channel, why_surfaced }) => ({ title, channel: channel ?? "not described",
    ...(why_surfaced === undefined ? {} : { why_surfaced }) }));
  const titleLookup: ScoutTitleLookupResult = leads.length === 0 ? { found: [], unresolved: [] }
    : await lookUpScoutTitles(leads, {
      config,
      knownVideoIds: new Set(confirmed.map(({ video_id }) => video_id)),
      limit: SCOUT_TITLE_LOOKUP_LIMIT,
      ...(dependencies.search === undefined ? {} : { search: dependencies.search }),
    });
  for (const found of titleLookup.found) {
    records.push({ video_id: found.video_id, title: found.title, channel_title: found.channel });
  }
  const videos = new Set(records.map(({ video_id }) => video_id));
  const judged = [...new Set([
    ...retitled.map(({ video_id }) => video_id),
    ...titleLookup.unresolved.flatMap(({ closest }) => (closest ?? []).map(({ video_id }) => video_id)),
  ])].filter((video) => !videos.has(video));
  const unsettledTitles = titleLookup.unresolved.filter(({ reason }) => reason !== "no_matching_video");
  const rl = titleLookup.unresolved.filter(({ reason }) => reason === "search_quota_exhausted").length;
  const purposes = new Set(list.queries.flatMap(({ purpose }) => purpose === undefined ? [] : [purpose]));
  const spark = geminiYoutubeDiscoveryPurposeSchema.options;
  return {
    output: callerListOutputSchema.parse({
      searches: {
        run_by: "caller",
        declared: list.queries.length,
        spark_purposes_covered: spark.filter((purpose) => purposes.has(purpose)),
        spark_purposes_missing: spark.filter((purpose) => !purposes.has(purpose)),
      },
      ids_checked: list.candidates.length,
      confirmed,
      retitled,
      not_found: notFound,
      unchecked,
      title_lookup: titleLookup,
    }),
    records,
    judged,
    open: unchecked.length + unsettledTitles.length,
    rl,
    inc: rl + titleLookup.unresolved.filter(({ reason }) => reason === "search_failed").length + unchecked.length,
    purposesDeclared: purposes.size > 0,
  };
}

/** What the result's text says about a checked list, for the model reading it. */
export function callerListSummary(check: CallerListCheck): string {
  const { output } = check;
  const found = output.title_lookup.found.length;
  const unresolved = output.title_lookup.unresolved;
  const notSearched = unresolved.filter(({ reason }) => reason !== "no_matching_video").length;
  // Only a list whose searches name their purposes can miss one (Gemini's catalog sends the searches alone).
  const missing = check.purposesDeclared ? output.searches.spark_purposes_missing : [];
  return `Checked your candidate list: ${output.confirmed.length} of ${output.ids_checked} ID(s) are the videos you ` +
    "named" + (found === 0 ? "" : `, and ${found} more were found by exact title (candidate_list.title_lookup.found)`) +
    "; data lists them. The searches are recorded as yours (" +
    `${output.searches.declared} declared), not run or checked by AskRigor, and your notes on each video are leads, ` +
    "not evidence." +
    (output.retitled.length === 0 ? "" : ` ${output.retitled.length} ID(s) have a YouTube title other than yours ` +
      "(candidate_list.retitled gives both): audit one if YouTube's title shows it is the video meant or relevant " +
      "anyway.") +
    (unresolved.length - notSearched === 0 ? "" : ` ${unresolved.length - notSearched} title(s) matched no video ` +
      "exactly (candidate_list.title_lookup.unresolved, with YouTube's closest results): audit one of those if it is " +
      "the video.") +
    (notSearched === 0 ? "" : ` ${notSearched} title(s) were not looked up (a limit of ${SCOUT_TITLE_LOOKUP_LIMIT} ` +
      "searches a call, or YouTube's quota): search a promising one with search_youtube by its exact title.") +
    (output.unchecked.length === 0 ? "" : ` ${output.unchecked.length} ID(s) could not be checked ` +
      "(candidate_list.unchecked): try them again with get_youtube_video.") +
    (missing.length > 0 ? ` None of your declared searches is for Spark's ` +
      `${missing.join(", ")}: a search for each finds videos the others miss.` : "");
}

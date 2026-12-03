import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CALLER_LIST_LIMITS,
  callerListAtLevel,
  checkCallerCandidateList,
  parseCallerCandidateList,
  type CallerCandidateList
} from "../apps/research-mcp/src/caller-candidate-list.js";
import { laterInputNames } from "../apps/research-mcp/src/later-inputs.js";
import { GEMINI_OWN_YOUTUBE_SEARCH, GEMINI_OWN_YOUTUBE_SEARCH_ONE_BY_ONE } from "../apps/research-mcp/src/register-tools.js";
import { discoveryQueryDigest, researchTargetDigest, verifyResearchReceipt }
  from "../apps/research-mcp/src/research-receipts.js";
import { SCOUT_TITLE_LOOKUP_LIMIT } from "../apps/research-mcp/src/scout-title-lookup.js";
import { geminiResultEvidence } from "../apps/research-mcp/src/gemini-result-evidence.js";
import { clientResultBytes } from "../apps/research-mcp/src/tool-result.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";

// Invented IDs, titles and channels: they match no real video.
const SECRET = "caller-candidate-list-test-secret-0123456789";
const CONFIG = { apiKey: "caller-list-youtube-key" };
const REAL = "AAAAAAAAAA1";
const RETITLED = "BBBBBBBBBB2";
const FAKE = "fakeFAKE000";
const FOUND_BY_TITLE = "CCCCCCCCCC3";
const TITLE_ROW_VIDEO = "DDDDDDDDDD4";
const TARGET = "adults with a stiff joint who want to avoid surgery";
const QUERIES = [
  { purpose: "firsthand_outcome", query: "stiff joint my recovery story" },
  { purpose: "radical_outcome", query: "stiff joint fully healed without surgery" },
];

const videos: Record<string, { title: string; channel: string }> = {
  [REAL]: { title: "My stiff joint recovery after a year", channel: "Joint Diary" },
  [RETITLED]: { title: "Another video entirely", channel: "Other Channel" },
  [FOUND_BY_TITLE]: { title: "Ninety days of mobility drills", channel: "Mover" },
  [TITLE_ROW_VIDEO]: { title: "Invented title number 1", channel: "Mover" },
};

function videoItem(id: string) {
  const { title, channel } = videos[id]!;
  return {
    kind: "youtube#video", id,
    snippet: { publishedAt: "2025-01-02T03:04:05Z", channelId: "UC0123456789abcdefghijkl", channelTitle: channel, title,
      description: "Invented description", liveBroadcastContent: "none" },
    contentDetails: { duration: "PT9M" },
    statistics: { viewCount: "100", likeCount: "5", commentCount: "12" },
    status: { embeddable: true, privacyStatus: "public" },
  };
}

function searchItem(id: string) {
  const { title, channel } = videos[id]!;
  return { kind: "youtube#searchResult", id: { kind: "youtube#video", videoId: id },
    snippet: { publishedAt: "2025-01-02T03:04:05Z", channelId: "UC0123456789abcdefghijkl", channelTitle: channel, title,
      description: "Invented description" } };
}

/** YouTube's API as these tests need it: videos.list by ID, search.list by exact title. */
function stubYoutube(options: { quota?: boolean; searchable?: Record<string, string> } = {}) {
  const searched: string[] = [];
  const fetch = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.pathname.endsWith("/videos")) {
      const ids = (url.searchParams.get("id") ?? "").split(",").filter((id) => Object.hasOwn(videos, id));
      return Response.json({ kind: "youtube#videoListResponse", pageInfo: { totalResults: ids.length, resultsPerPage: ids.length },
        items: ids.map(videoItem) });
    }
    if (url.pathname.endsWith("/search")) {
      const query = url.searchParams.get("q") ?? "";
      searched.push(query);
      if (options.quota === true) {
        return Response.json({ error: { code: 403, message: "quota", errors: [{ reason: "quotaExceeded",
          domain: "youtube.quota" }] } }, { status: 403 });
      }
      const id = options.searchable?.[query];
      const items = id === undefined ? [] : [searchItem(id)];
      return Response.json({ kind: "youtube#searchListResponse", pageInfo: { totalResults: items.length,
        resultsPerPage: items.length }, items });
    }
    throw new Error(`unexpected fetch ${url.href}`);
  });
  vi.stubGlobal("fetch", fetch);
  return { fetch, searched };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Spark's compact packet as agy returns it, kept rows only (the runner's 454a hand-over). */
function compactPacket(titleRows: number) {
  return {
    packet_name: "gemini_youtube_candidate_handoff",
    packet_version: "2.0",
    research_target: TARGET,
    diagnosis_status: "diagnosis_not_specified",
    discovery_query_rows: QUERIES.map(({ purpose, query }) => [purpose, query]),
    candidate_rows: [[REAL, `https://www.youtube.com/watch?v=${REAL}`, videos[REAL]!.title, "Joint Diary", "exact",
      "local_mechanical", "Says the drills helped", "Daily drills", "Adults", "Better at a year",
      "gemini_public_search_or_video_context_not_transcript_verified_by_askrigor", "First-person account"]],
    title_only_rows: Array.from({ length: titleRows }, (_, index) => [`Invented title number ${index + 1}`,
      "not described", "Named in a search result"]),
    suggested_seed_video_ids: [REAL],
    search_gaps: [],
    disclosures: ["comments_not_retrieved", "provider_metadata_not_validated_by_gemini", "creator_claims_not_validated",
      "not_medical_advice"],
  };
}

describe("a caller's own candidate list (owner answer 456 1a)", () => {
  it("is a later input of search_youtube", () => {
    expect(laterInputNames("search_youtube")).toEqual(["channel_id", "discovery", "candidate_list"]);
  });

  it("reads Spark's object form with only the fields AskRigor uses, and Spark's compact rows with 10 title-only finds", () => {
    const objects = parseCallerCandidateList({
      discovery_queries: QUERIES,
      candidates: [{ video_id: REAL, title: videos[REAL]!.title, channel: "Joint Diary" },
        // The same ID under another title is checked with each title; the same title twice, once.
        { video_id: REAL, title: "A second title for it" }, { video_id: REAL, title: videos[REAL]!.title }],
      title_only_candidates: [{ title: "Ninety days of mobility drills" }],
    });
    expect(objects).toEqual({ ok: true, list: {
      queries: QUERIES,
      candidates: [{ video_id: REAL, title: videos[REAL]!.title, channel: "Joint Diary" },
        { video_id: REAL, title: "A second title for it" }],
      title_only: [{ title: "Ninety days of mobility drills" }],
      left_out: { candidates: [], title_only: [] },
    } });

    const rows = parseCallerCandidateList(compactPacket(CALLER_LIST_LIMITS.titleOnly));
    expect(rows.ok).toBe(true);
    if (!rows.ok) return;
    expect(rows.list.research_target).toBe(TARGET);
    expect(rows.list.queries).toEqual(QUERIES);
    expect(rows.list.candidates).toEqual([{ video_id: REAL, title: videos[REAL]!.title, channel: "Joint Diary",
      why_surfaced: "First-person account" }]);
    // Spark's "not described" channel is no channel.
    expect(rows.list.title_only).toHaveLength(10);
    expect(rows.list.title_only[0]).toEqual({ title: "Invented title number 1", why_surfaced: "Named in a search result" });

    // The same list as JSON text reads the same.
    expect(parseCallerCandidateList(JSON.stringify(compactPacket(2)))).toEqual(parseCallerCandidateList(compactPacket(2)));
  });

  it("refuses a malformed list, naming each problem", () => {
    const issues = (value: unknown) => {
      const parsed = parseCallerCandidateList(value);
      expect(parsed.ok).toBe(false);
      return parsed.ok ? [] : parsed.issues.map(({ path, message }) => `${path} ${message}`);
    };
    // Gemini's JSON written as text had unescaped quotes inside a search (2 Dec 2026).
    expect(issues('{"discovery_queries": [{"query": "the "best" stretch"}]}').join(" "))
      .toContain("isn't valid JSON; send the list as an object");
    expect(issues([REAL]).join(" ")).toContain("must be an object");
    expect(issues({ candidates: [{ video_id: "short", title: "A title" }] }).join(" ")).toContain("candidate_list.candidates.0.video_id");
    expect(issues({ candidates: [{ video_id: REAL }] }).join(" ")).toContain("candidate_list.candidates.0.title");
    expect(issues({ discovery_queries: QUERIES })).toEqual(["candidate_list names no video: give candidates or title_only_candidates"]);
    expect(issues({ candidates: [], candidate_rows: [] }).join(" ")).toContain("give candidates or candidate_rows, not both");
    // Past the call's limits is not malformed: the rest comes back unchecked (left_out); past 100 entries is.
    const eleven = parseCallerCandidateList({ title_only_candidates: Array.from({ length: 11 },
      (_, index) => ({ title: `Title ${index}` })) });
    expect(eleven.ok && eleven.list.left_out.title_only).toEqual([10]);
    expect(issues({ title_only_candidates: Array.from({ length: CALLER_LIST_LIMITS.entries + 1 },
      (_, index) => ({ title: `Title ${index}` })) }).join(" ")).toContain("candidate_list.title_only_candidates");
    expect(issues({ candidate_rows: [[REAL, "", "A title"]] }).join(" ")).toContain("candidate_list.candidate_rows.0");
    expect(issues({ candidate_rows: [["not an id", ...Array(11).fill("x")]] }))
      .toEqual(["candidate_list.candidate_rows.0 needs the video's 11-character ID first and its title third, as in Spark's rows"]);
    expect(issues({ title_only_candidates: [{ title: "x".repeat(CALLER_LIST_LIMITS.bytes) }] }).join(" "))
      .toContain(`must be at most ${CALLER_LIST_LIMITS.bytes} bytes`);
  });

  it("checks every ID, looks a fake ID's title up, leaves a retitled ID to the model, and searches at most four titles", async () => {
    const { searched } = stubYoutube({ searchable: { "Ninety days of mobility drills": FOUND_BY_TITLE } });
    const list: CallerCandidateList = {
      left_out: { candidates: [], title_only: [] },
      queries: QUERIES,
      candidates: [
        { video_id: REAL, title: videos[REAL]!.title, channel: "Joint Diary" },
        { video_id: RETITLED, title: "Joint recovery with drills", channel: "Joint Diary" },
        // An ID YouTube doesn't have: its title is the find.
        { video_id: FAKE, title: "Ninety days of mobility drills", channel: "Mover" },
      ],
      title_only: Array.from({ length: 5 }, (_, index) => ({ title: `Invented title number ${index + 1}` })),
    };
    const check = await checkCallerCandidateList(list, CONFIG);

    expect(check.output.confirmed).toEqual([{ video_id: REAL, title: videos[REAL]!.title, channel: "Joint Diary" }]);
    expect(check.output.retitled).toEqual([{ video_id: RETITLED, declared_title: "Joint recovery with drills",
      provider_title: "Another video entirely", provider_channel: "Other Channel" }]);
    expect(check.output.not_found).toEqual([{ video_id: FAKE, declared_title: "Ninety days of mobility drills" }]);
    // Five title-only finds and the fake ID's title: the first four are searched, in order.
    expect(searched).toEqual(["Invented title number 1", "Invented title number 2", "Invented title number 3",
      "Invented title number 4"]);
    expect(searched).toHaveLength(SCOUT_TITLE_LOOKUP_LIMIT);
    const reasons = check.output.title_lookup.unresolved.map(({ title, reason }) => `${title}: ${reason}`);
    expect(reasons).toEqual([
      "Invented title number 1: no_matching_video", "Invented title number 2: no_matching_video",
      "Invented title number 3: no_matching_video", "Invented title number 4: no_matching_video",
      "Invented title number 5: not_searched", "Ninety days of mobility drills: not_searched",
    ]);
    expect(check.records.map(({ video_id }) => video_id)).toEqual([REAL]);
    expect(check.judged).toEqual([RETITLED]);
    // Two titles not searched keep the round open; a title searched without a match is settled.
    expect(check.open).toBe(2);
    expect(check.output.searches).toEqual({ run_by: "caller", declared: 2,
      spark_purposes_covered: ["firsthand_outcome", "radical_outcome"],
      spark_purposes_missing: ["overlooked_intervention", "conventional_benefit", "conventional_negative"] });
  });

  it("finds a fake ID's video by its title when the search limit leaves room", async () => {
    stubYoutube({ searchable: { "Ninety days of mobility drills": FOUND_BY_TITLE } });
    const check = await checkCallerCandidateList({ queries: [], left_out: { candidates: [], title_only: [] }, candidates: [
      { video_id: FAKE, title: "Ninety days of mobility drills", channel: "Mover" }], title_only: [] }, CONFIG);
    expect(check.output.title_lookup.found).toEqual([{ video_id: FOUND_BY_TITLE, title: "Ninety days of mobility drills",
      channel: "Mover", declared_title: "Ninety days of mobility drills" }]);
    expect(check.records.map(({ video_id }) => video_id)).toEqual([FOUND_BY_TITLE]);
    expect(check.open).toBe(0);
  });

  it("counts titles YouTube's quota stopped as open, and a list YouTube answered nothing for as unchecked", async () => {
    stubYoutube({ quota: true });
    const check = await checkCallerCandidateList({ queries: [], candidates: [], left_out: { candidates: [], title_only: [] },
      title_only: [{ title: "Invented title number 1" }, { title: "Invented title number 2" }] }, CONFIG);
    expect(check.output.title_lookup.unresolved.map(({ reason }) => reason))
      .toEqual(["search_quota_exhausted", "search_quota_exhausted"]);
    expect({ open: check.open, incomplete: check.incomplete, checkedAny: check.checkedAny })
      .toEqual({ open: 2, incomplete: 2, checkedAny: false });
  });

  async function callSearch(surface: "/mcp" | "/mcp/gemini", args: Record<string, unknown>) {
    vi.stubEnv("YOUTUBE_API_KEY", CONFIG.apiKey);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const server = createAskRigorServer(surface === "/mcp/gemini" ? "gemini" : "standard", { mcpSurface: surface });
    const client = new Client({ name: "caller-candidate-list", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const result = await client.callTool({ name: "search_youtube", arguments: args });
      const text = (result.content as Array<{ text?: string }>).map(({ text: line }) => line ?? "").join("\n");
      return { result, text, structured: result.structuredContent as Record<string, unknown> | undefined };
    } finally {
      await client.close();
      await server.close();
    }
  }

  it("signs a check of the caller's own list, no discovery round, and lists the found videos in data", async () => {
    const { searched } = stubYoutube({ searchable: { "Invented title number 1": TITLE_ROW_VIDEO } });
    const packet = compactPacket(1);
    packet.candidate_rows.push([RETITLED, `https://www.youtube.com/watch?v=${RETITLED}`, "Joint recovery with drills",
      "Joint Diary", "exact", "local_mechanical", "-", "-", "-", "-", "-", "-"]);
    const { result, text, structured } = await callSearch("/mcp", { query: "candidate list", research_target: TARGET,
      later_inputs: { candidate_list: packet, discovery: true } });

    expect(result.isError, text).not.toBe(true);
    expect(searched).toEqual(["Invented title number 1"]);
    expect((structured!.data as Array<{ video_id: string }>).map(({ video_id }) => video_id)).toEqual([REAL, TITLE_ROW_VIDEO]);
    expect(structured!.candidate_list).toMatchObject({ ids_checked: 2, searches: { run_by: "caller", declared: 2 } });
    expect(text).toContain("Your searches are recorded as yours (2 declared), not run or checked by AskRigor, so this " +
      "check is no discovery round of AskRigor's");
    // Codex's review: the caller's searches are never the open discovery search.
    expect(text).toContain("later_inputs.discovery was not recorded for this list");
    expect(text).toContain("1 ID(s) have a YouTube title other than yours");
    const receipt = verifyResearchReceipt(structured!.research_receipt as string, { secret: SECRET });
    expect(receipt).toMatchObject({ ok: true, kind: "youtube_candidate_check", claims: {
      videos: [REAL, TITLE_ROW_VIDEO], alt: [RETITLED], access: "complete", open: "0",
      dq: discoveryQueryDigest(QUERIES.map(({ query }) => query)), target: researchTargetDigest(TARGET),
    } });
    // No search round's claims: no angle (q), open-discovery mark (dv), pages or limits.
    for (const claim of ["q", "dv", "pg", "nx", "rl", "inc"]) expect(receipt.ok && receipt.claims).not.toHaveProperty(claim);
  });

  it("says a missing purpose only when the searches name purposes, and that a product filter wasn't applied", async () => {
    stubYoutube();
    const named = await callSearch("/mcp", { query: "candidate list", product_identity: { names: ["Invented brand"] },
      later_inputs: { candidate_list: compactPacket(0) } });
    expect(named.text).toContain("None of your declared searches is for Spark's overlooked_intervention, " +
      "conventional_benefit, conventional_negative");
    expect(named.text).toContain("product_identity was not applied to this list");
    const bare = await callSearch("/mcp", { query: "candidate list", later_inputs: { candidate_list: {
      candidates: [{ video_id: REAL, title: videos[REAL]!.title }], discovery_queries: [{ query: "stiff joint story" }] } } });
    expect(bare.result.isError, bare.text).not.toBe(true);
    expect(bare.text).not.toContain("None of your declared searches");
    expect(bare.text).not.toContain("product_identity");
  });

  it("leaves a title on another channel to judgment, and takes YouTube's channel only", async () => {
    stubYoutube({ searchable: { "Ninety days of mobility drills": FOUND_BY_TITLE } });
    const check = await checkCallerCandidateList({ queries: [], candidates: [], left_out: { candidates: [], title_only: [] },
      title_only: [{ title: "Ninety days of mobility drills", channel: "Joint Diary" }] }, CONFIG);
    expect(check.records).toEqual([]);
    expect(check.output.title_lookup.unresolved).toEqual([{ title: "Ninety days of mobility drills", channel: "Joint Diary",
      reason: "no_matching_video", closest: [{ video_id: FOUND_BY_TITLE, title: "Ninety days of mobility drills",
        channel: "Mover" }] }]);
    expect(check.judged).toEqual([FOUND_BY_TITLE]);
  });

  it("checks 16 IDs a call and returns the rest unchecked; an ID given twice is confirmed by its right title", () => {
    const many = Array.from({ length: 18 }, (_, index) => ({ video_id: `XXXXXXXXX${String(index).padStart(2, "0")}`,
      title: `Invented title ${index}` }));
    const parsed = parseCallerCandidateList({ candidates: many });
    expect(parsed.ok && parsed.list.candidates).toHaveLength(16);
    // Their places in the list as given, so the caller sends those rows again whole (channel included).
    expect(parsed.ok && parsed.list.left_out.candidates).toEqual([16, 17]);
    const twice = parseCallerCandidateList({ candidates: [{ video_id: REAL, title: "A wrong title" },
      { video_id: REAL, title: videos[REAL]!.title }, { video_id: REAL, title: "a wrong title!" }] });
    expect(twice.ok && twice.list.candidates.map(({ title }) => title)).toEqual(["A wrong title", videos[REAL]!.title]);
    expect(parseCallerCandidateList({ candidates: [{ video_id: REAL, title: "not described" }] }))
      .toEqual({ ok: false, issues: [{ path: "candidate_list.candidates.0.title", message: "needs the video's title" }] });
    // Gemini's catalog sends searches as strings.
    const strings = parseCallerCandidateList({ candidates: [{ video_id: REAL, title: "A title" }],
      discovery_queries: ["stiff joint story"] });
    expect(strings.ok && strings.list.queries).toEqual([{ query: "stiff joint story" }]);
  });

  it("confirms an ID given under a wrong title and then its right one", async () => {
    stubYoutube();
    const parsed = parseCallerCandidateList({ candidates: [{ video_id: REAL, title: "A wrong title" },
      { video_id: REAL, title: videos[REAL]!.title }] });
    if (!parsed.ok) throw new Error("not parsed");
    const check = await checkCallerCandidateList(parsed.list, CONFIG);
    expect(check.output.confirmed.map(({ video_id }) => video_id)).toEqual([REAL]);
    expect(check.output.retitled).toEqual([]);
    expect(check.output.ids_checked).toBe(1);
  });

  it("refuses a search's cursor or channel with a list, and fails without a receipt when YouTube answers nothing", async () => {
    const { fetch } = stubYoutube();
    const scoped = await callSearch("/mcp", { query: "candidate list", cursor: "next-page-token",
      later_inputs: { candidate_list: compactPacket(0) } });
    expect(scoped.result.isError).toBe(true);
    expect(scoped.structured!.candidate_list_issues).toEqual([{ path: "cursor",
      message: "applies to a search, not to a candidate list; send it in a call without candidate_list" }]);
    expect(fetch).not.toHaveBeenCalled();

    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { code: 500, message: "down" } }, { status: 500 })));
    const down = await callSearch("/mcp", { query: "candidate list", later_inputs: { candidate_list: compactPacket(1) } });
    expect(down.result.isError).toBe(true);
    expect(down.structured).toMatchObject({ access_status: "error", error: { code: "candidate_list_unchecked", retryable: true } });
    expect(down.structured).not.toHaveProperty("research_receipt");
  });

  it("looks up each title an ID YouTube doesn't have was given under", async () => {
    const { searched } = stubYoutube();
    const parsed = parseCallerCandidateList({ candidates: [{ video_id: FAKE, title: "First wording" },
      { video_id: FAKE, title: "Second wording" }] });
    if (!parsed.ok) throw new Error("not parsed");
    await checkCallerCandidateList(parsed.list, CONFIG);
    expect(searched).toEqual(["First wording", "Second wording"]);
  });

  it("cuts a long result to fit, and signs only the IDs it still shows", async () => {
    // 16 IDs YouTube doesn't have and 10 title-only finds, every title and channel 500 characters: their echoes, and
    // YouTube's closest results for each, would outgrow a result.
    const closest = Array.from({ length: 3 }, (_, index) => `EEEEEEEEEE${index}`);
    for (const id of closest) videos[id] = { title: `Closest ${id} ${"t".repeat(90)}`, channel: "Elsewhere" };
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      if (url.pathname.endsWith("/videos")) {
        return Response.json({ kind: "youtube#videoListResponse", pageInfo: { totalResults: 0, resultsPerPage: 0 }, items: [] });
      }
      return Response.json({ kind: "youtube#searchListResponse", pageInfo: { totalResults: 3, resultsPerPage: 3 },
        items: closest.map(searchItem) });
    });
    vi.stubGlobal("fetch", fetch);
    const long = (tag: string) => `${tag} ${"w".repeat(495)}`.slice(0, 500);
    const { result, structured } = await callSearch("/mcp", { query: "candidate list", research_target: TARGET,
      later_inputs: { candidate_list: {
        candidates: Array.from({ length: 16 }, (_, index) => ({ video_id: `fakeFAKE0${String(index).padStart(2, "0")}`,
          title: long(`Missing ${index}`), channel: long(`Channel ${index}`) })),
        title_only_candidates: Array.from({ length: 10 }, (_, index) => ({ title: long(`Title ${index}`),
          channel: long(`Channel ${index}`) })) } } });
    expect(result.isError).not.toBe(true);
    expect(clientResultBytes(result as Parameters<typeof clientResultBytes>[0])).toBeLessThanOrEqual(38_000);
    expect(JSON.stringify(structured!.candidate_list)).not.toContain("closest");
    expect((structured!.limitations as string[]).join(" ")).toContain("left out for size");
    const receipt = verifyResearchReceipt(structured!.research_receipt as string, { secret: SECRET });
    // The closest results it left out are not signed for judgment.
    expect(receipt.ok && receipt.claims).not.toHaveProperty("alt");
    for (const id of closest) delete videos[id];
  });

  it("recomputes what is left to judgment when it cuts the closest results", () => {
    const check = {
      output: { searches: { run_by: "caller" as const, declared: 0, spark_purposes_covered: [], spark_purposes_missing: [] },
        ids_checked: 1, confirmed: [], not_found: [], unchecked: [],
        retitled: [{ video_id: RETITLED, declared_title: "Joint recovery with drills" }],
        title_lookup: { found: [], unresolved: [{ title: "A title", channel: "not described", reason: "no_matching_video" as const,
          closest: [{ video_id: TITLE_ROW_VIDEO, title: "Invented title number 1" }] }] } },
      records: [], judged: [RETITLED, TITLE_ROW_VIDEO], open: 0, incomplete: 0, checkedAny: true, purposesDeclared: false,
    };
    expect(callerListAtLevel(check, 0).judged).toEqual([RETITLED, TITLE_ROW_VIDEO]);
    const cut = callerListAtLevel(check, 1);
    expect(cut.judged).toEqual([RETITLED]);
    expect(cut.output.title_lookup.unresolved[0]).not.toHaveProperty("closest");
    // From level 2, YouTube's own titles and channels in the echoes are cut too (data keeps them whole).
    const confirmedLong = { ...check, output: { ...check.output, confirmed: [{ video_id: REAL, title: "長".repeat(100),
      channel: "道".repeat(100) }] } };
    expect(callerListAtLevel(confirmedLong, 3).output.confirmed[0]!.title).toHaveLength(60);
  });

  it("marks a checked list in Gemini's run evidence, so the slim check gives its searches no discovery credit", () => {
    const listed = geminiResultEvidence("search_youtube", {}, { access_status: "complete", data: [{ video_id: REAL }],
      candidate_list: {} }, false);
    expect(listed).toMatchObject({ callerList: true });
    expect(geminiResultEvidence("search_youtube", {}, { access_status: "complete", data: [{ video_id: REAL }] }, false))
      .not.toHaveProperty("callerList");
  });

  it("says which research target the receipt is bound to when the call's and the list's differ", async () => {
    stubYoutube();
    const { text } = await callSearch("/mcp", { query: "candidate list", research_target: "adults asking another thing",
      later_inputs: { candidate_list: compactPacket(0) } });
    expect(text).toContain("The receipt is bound to this call's research_target, not the list's own research_target.");
  });

  it("takes the research target from the list when the call gives none", async () => {
    stubYoutube();
    const { structured } = await callSearch("/mcp", { query: "candidate list",
      later_inputs: { candidate_list: compactPacket(0) } });
    const receipt = verifyResearchReceipt(structured!.research_receipt as string, { secret: SECRET });
    expect(receipt).toMatchObject({ ok: true, kind: "youtube_candidate_check", claims: { target: researchTargetDigest(TARGET) } });
  });

  it("refuses a malformed list with its problems and signs nothing", async () => {
    const { fetch } = stubYoutube();
    const { result, text, structured } = await callSearch("/mcp", { query: "candidate list",
      later_inputs: { candidate_list: { candidates: [{ video_id: "short", title: "A title" }] } } });
    expect(result.isError).toBe(true);
    expect(text).toContain("Your candidate list was not checked: candidate_list.candidates.0.video_id");
    expect(structured).toMatchObject({ access_status: "error", error: { code: "candidate_list_invalid" } });
    expect(structured!.candidate_list_issues).toEqual([expect.objectContaining({ path: "candidate_list.candidates.0.video_id" })]);
    expect(structured).not.toHaveProperty("research_receipt");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("Gemini finds the videos itself (owner answer 456 1a)", () => {
  it("tells Gemini, and only Gemini, to search with its own YouTube tool first", async () => {
    const page = { kind: "youtube#searchListResponse", pageInfo: { totalResults: 1, resultsPerPage: 1 },
      items: [searchItem(REAL)] };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(page)));
    vi.stubEnv("YOUTUBE_API_KEY", CONFIG.apiKey);
    for (const surface of ["/mcp/gemini", "/mcp"] as const) {
      const server = createAskRigorServer(surface === "/mcp/gemini" ? "gemini" : "standard", { mcpSurface: surface });
      const client = new Client({ name: "gemini-own-search", version: "0.1.0" });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      try {
        const result = await client.callTool({ name: "search_youtube", arguments: { query: "stiff joint recovery" } });
        const text = (result.content as Array<{ text?: string }>).map(({ text: line }) => line ?? "").join("\n");
        // Without the slim final check, Gemini's catalog has no candidate_list, so the text doesn't name it.
        if (surface === "/mcp/gemini") expect(text).toContain(GEMINI_OWN_YOUTUBE_SEARCH_ONE_BY_ONE);
        else expect(text).not.toContain(GEMINI_OWN_YOUTUBE_SEARCH_ONE_BY_ONE);
      } finally {
        await client.close();
        await server.close();
      }
    }
    // Codex's red team: only when the question calls for more discovery, and no scout Gemini doesn't have.
    expect(GEMINI_OWN_YOUTUBE_SEARCH).toMatch(/^If this question calls for more YouTube discovery/u);
    expect(GEMINI_OWN_YOUTUBE_SEARCH_ONE_BY_ONE).not.toContain("candidate_list");
    expect(GEMINI_OWN_YOUTUBE_SEARCH).toContain("copied exactly from the results, never from memory");
    // Gemini's catalog publishes the list input (the Gemini part), so the guidance names it.
    expect(GEMINI_OWN_YOUTUBE_SEARCH).toContain("send your finds together to search_youtube as candidate_list");
    expect(GEMINI_OWN_YOUTUBE_SEARCH).not.toMatch(/Spark|scout/u);
  });

  it("leaves the guidance off a next page", async () => {
    const page = { kind: "youtube#searchListResponse", pageInfo: { totalResults: 1, resultsPerPage: 1 },
      items: [searchItem(REAL)] };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(page)));
    vi.stubEnv("YOUTUBE_API_KEY", CONFIG.apiKey);
    const server = createAskRigorServer("gemini", { mcpSurface: "/mcp/gemini" });
    const client = new Client({ name: "gemini-next-page", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const result = await client.callTool({ name: "search_youtube", arguments: { query: "stiff joint recovery",
        cursor: "next-page-token" } });
      const text = (result.content as Array<{ text?: string }>).map(({ text: line }) => line ?? "").join("\n");
      expect(result.isError, text).not.toBe(true);
      expect(text).not.toContain(GEMINI_OWN_YOUTUBE_SEARCH_ONE_BY_ONE);
    } finally {
      await client.close();
      await server.close();
    }
  });
});

describe("Gemini sends its own finds as one list (owner answer 456 1a, the Gemini part)", () => {
  it("publishes candidate_list on Gemini's search_youtube, which has no later_inputs, and reads it at the top level", async () => {
    const { searched } = stubYoutube({ searchable: { "Invented title number 1": TITLE_ROW_VIDEO } });
    vi.stubEnv("YOUTUBE_API_KEY", CONFIG.apiKey);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const server = createAskRigorServer("gemini", { mcpSurface: "/mcp/gemini", geminiFinalCheckMode: "on" });
    const client = new Client({ name: "gemini-candidate-list", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const { tools } = await client.listTools();
      const search = tools.find(({ name }) => name === "search_youtube")!;
      expect(search.inputSchema.properties).not.toHaveProperty("later_inputs");
      expect(Object.keys((search.inputSchema.properties as Record<string, { properties?: object }>).candidate_list!
        .properties!)).toEqual(["candidates", "title_only_candidates", "discovery_queries"]);
      // Only search_youtube gains an input.
      expect(tools.filter(({ inputSchema }) => Object.hasOwn(inputSchema.properties ?? {}, "candidate_list"))
        .map(({ name }) => name)).toEqual(["search_youtube"]);

      const result = await client.callTool({ name: "search_youtube", arguments: { query: "my finds",
        candidate_list: { candidates: [{ video_id: REAL, title: videos[REAL]!.title }],
          title_only_candidates: [{ title: "Invented title number 1", channel: "Mover" }],
          discovery_queries: [{ query: "stiff joint my recovery story" }] } } });
      const text = (result.content as Array<{ text?: string }>).map(({ text: line }) => line ?? "").join("\n");
      expect(result.isError, text).not.toBe(true);
      expect(searched).toEqual(["Invented title number 1"]);
      expect(((result.structuredContent as { data: Array<{ video_id: string }> }).data).map(({ video_id }) => video_id))
        .toEqual([REAL, TITLE_ROW_VIDEO]);
      expect(text).not.toContain(GEMINI_OWN_YOUTUBE_SEARCH);
      // An ordinary search's result there names the list input the catalog shows.
      const plain = await client.callTool({ name: "search_youtube", arguments: { query: "stiff joint recovery" } });
      expect((plain.content as Array<{ text?: string }>).map(({ text: line }) => line ?? "").join("\n"))
        .toContain(GEMINI_OWN_YOUTUBE_SEARCH);
    } finally {
      await client.close();
      await server.close();
    }
  });
});

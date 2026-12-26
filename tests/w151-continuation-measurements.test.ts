import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, expect, it, vi } from "vitest";
import { getYoutubeComments, searchYoutubeComments, searchYoutube } from "../packages/sources/src/youtube.js";
import { surveyYoutubeCommunity } from "../apps/research-mcp/src/youtube-community-survey.js";
import { auditYoutubeCommunity } from "../apps/research-mcp/src/youtube-community-audit.js";
import { createRedditReaderClient } from "../apps/research-mcp/src/reddit-reader-client.js";
import { encodeVideoContinuation, decodeVideoContinuation } from "../apps/research-mcp/src/gemini-video-continuation.js";
import { encodeScoutContinuation, decodeScoutContinuation } from "../apps/research-mcp/src/scout-continuation.js";
import { createProtocolActionChunk } from "../apps/research-mcp/src/actions/protocol-continuation.js";
import { createOpenFullTextHandleStore } from "../apps/research-mcp/src/actions/open-full-text-handle-store.js";
import { createYoutubeTranscriptContinuationHandleStore } from "../apps/research-mcp/src/actions/youtube-transcript-continuation-handle.js";
import { issueGeminiRun, openGeminiRun } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { finalizeResearch, type FinalizeResearchInput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";

const SECRET = "w151-invented-fixture-signing-secret-only";
const CLOCK = Date.parse("2026-12-26T12:00:00Z");
const VIDEO = "XpZHKGGCK-o";
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const fixture = (name: string) => readFile(new URL("fixtures/" + name, import.meta.url), "utf8");

// Record only lengths, never a signed value. The fixture is not a provider
// maximum or a tokenizer measurement. The accompanying table distinguishes
// actual fixture values, input ceilings and state the value carries.
function measure(label: string, value: unknown) {
  expect(typeof value, label).toMatch(/^(string|number)$/u);
  const text = String(value);
  expect(text.length, label).toBeGreaterThan(0);
  console.log("W151_MEASURE " + JSON.stringify({ label, characters: text.length, bytes: Buffer.byteLength(text, "utf8") }));
  return text;
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("measures YouTube survey, compound audit and comment page cursors with a fake provider", async () => {
  const search = JSON.parse(await fixture("youtube/search-page-1.json"));
  const video = await fixture("youtube/video-found.json");
  const threads = JSON.parse(await fixture("youtube/comment-threads-page-1.json"));
  // A page of top-level comments with no replies, a visible next page.
  threads.items[0].snippet.totalReplyCount = 0;
  delete threads.items[0].replies;
  const empty = await fixture("youtube/comment-threads-empty.json");
  vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    if (url.origin !== "https://www.googleapis.com") throw Error("Unexpected fixture origin");
    if (url.pathname.endsWith("/search")) return Response.json(search);
    if (url.pathname.endsWith("/videos")) return new Response(video);
    if (url.pathname.endsWith("/commentThreads")) return url.searchParams.has("pageToken")
      ? new Response(empty) : Response.json(threads);
    throw Error("Unexpected fixture route: " + url.pathname);
  }));
  const config = { apiKey: "invented-fixture-key" };
  const searches = [{ direction: "general" as const, query: "growing herbs indoors experience" },
    { direction: "benefit" as const, query: "containers improving indoor herb growth" }];
  const input = { research_question: "Which indoor herb containers work?", searches };
  const survey = await surveyYoutubeCommunity(input, config);
  expect(survey.searches).toHaveLength(2);
  measure("survey_youtube_community (largest next_cursor)", survey.searches.map(s => s.pagination.next_cursor!).sort((a, b) => b.length - a.length)[0]);
  const audit = await auditYoutubeCommunity({ ...input, max_videos: 1, sample_comments_per_video: 20 }, config);
  measure("audit_youtube_community (largest search next_cursor)", audit.searches.map(s => s.pagination.next_cursor!).sort((a, b) => b.length - a.length)[0]);
  measure("search_youtube", (await searchYoutube({ query: searches[0]!.query }, config)).pagination.next_cursor);
  const runtime = { budgets: { maxCommentThreadPages: 1 } };
  const commentInput = { video: VIDEO, includeReplies: false };
  for (const [label, result] of [
    ["get_youtube_comments", await getYoutubeComments(commentInput, config, runtime)],
    ["search_youtube_comments", await searchYoutubeComments({ ...commentInput, query: "watering" }, config, runtime)]
  ] as const) {
    expect(result.access_status).toBe("partial");
    expect(result.pagination.next_cursor).toBeUndefined();
    console.log("W151_MEASURE " + JSON.stringify({ label, characters: 0, bytes: 0, note: "no next_cursor returned on partial result" }));
  }
});

it("measures a real signed reader continuation on an invented 500-comment Reddit thread", async () => {
  const reader = createRedditReaderClient({ target: "synthetic@reader.invalid", keyFile: "/synthetic/key",
    knownHostsFile: "/synthetic/known-hosts", command: process.execPath,
    args: [fileURLToPath(new URL("./fixtures/w151-continuation-reader.mjs", import.meta.url))],
    continuationSecret: SECRET });
  try {
    const first = await reader.readThread("https://www.reddit.com/r/synthetic/comments/abc123/");
    expect(first).toMatchObject({ access_state: "read", thread_comment_count: 500, comments_read: 300, truncated: true });
    const more = measure("read_forum_thread (Reddit more, 300 of 500)", first.more);
    const last = await reader.readThread("https://www.reddit.com/r/synthetic/comments/abc123/", more);
    expect(last).toMatchObject({ access_state: "read", comments_read: 500, comments_read_this_call: 200, truncated: false });
    expect(last.more).toBeUndefined();
    const search = await reader.searchThreads({ query: "indoor herb growing" });
    expect(search.access_state).toBe("searched");
    measure("search_reddit_threads (after)", search.after);
  } finally {
    await reader.close();
  }
});

it("measures background video and scout checkpoint values from their actual signing functions", () => {
  const video = { request: { mode: "claims" as const, video_id: VIDEO },
    video: { title: "Growing herbs on a small windowsill", channel: "Invented garden channel", duration_seconds: 725 },
    checkpoint: { interaction_id: "v1." + sha("video-interaction"), poll_attempts: 2 },
    charged_seconds: 725, expires_at_ms: CLOCK + 1_800_000 };
  const token = encodeVideoContinuation(video, SECRET);
  measure("extract_youtube_video_claims", token);
  expect(decodeVideoContinuation(token, SECRET, CLOCK)).toEqual(video);
  const scout = { research_target: "Which containers and watering schedules work for indoor herbs?",
    diagnosis_status: "diagnosis_not_specified" as const,
    checkpoint: { interaction_id: "v1." + sha("scout-interaction"), phase: "INITIAL" as const,
      provider_interaction_count: 1 as const, poll_attempts: 2,
      executed_search_queries: ["growing herbs indoors container experience", "small windowsill herb gardening watering", "indoor basil overwatering experience"] },
    accounted_nano_usd: 1000, expires_at_ms: CLOCK + 1_800_000 };
  const scoutToken = encodeScoutContinuation(scout, SECRET);
  measure("Gemini YouTube scout", scoutToken);
  expect(decodeScoutContinuation(scoutToken, SECRET, CLOCK)).toEqual(scout);
});

it("measures both final-check continuation values from a normal second round", () => {
  const input: FinalizeResearchInput = {
    receipts: [], research_target: "Which indoor herb containers work in a small flat?",
    research_depth: "deep", treatment_choice: "not_compared",
    community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
    not_relevant_reason: "The check is about container sizes, not a claim about treatment experience.",
    key_sources: [], answer_draft: "A wider container can give roots more space. Keep track of watering and light.",
    absence_claims: [], scale_results: [], binary_results: [], safety_claims: [], safety_question: false, key_terms: [],
    mechanism_claims: [], recommendations: [], proposed_tests: [],
    user_observations: [
      { observation: "the basil in the clay pot dried faster on the sunny windowsill", response: "effect", source: "user" },
      { observation: "a friend's mint grew equally well in two differently shaped pots", response: "no_effect", source: "someone_else" }
    ],
    primary_outcome: "Keep herbs growing through the hot season without daily watering",
    rejected_options: ["A pot too heavy to move to the balcony"],
    principal_communities: [{ name: "r/IndoorGarden", platform: "reddit", named_by_user: true }]
  };
  const check = (overrides: Partial<FinalizeResearchInput>) => finalizeResearch({ ...input, ...overrides }, { secret: SECRET, now: () => new Date(CLOCK) });
  const first = check({});
  const second = check({ carried_state: first.carry_forward, round_token: first.round_token,
    answer_draft: input.answer_draft + " Compare the two containers under the same conditions." });
  expect(second.carry_forward_note).toContain("valid AskRigor signature");
  measure("finalize_research round_token (second round)", second.round_token);
  measure("finalize_research carry_forward (second round)", second.carry_forward);
  expect(second.carried?.observations).toEqual(input.user_observations);
});

it("measures the existing protocol pages, full-text and transcript handles, and Gemini run id", async () => {
  const server = createAskRigorServer("standard");
  const client = new Client({ name: "w151-fixture", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  // Only a local canonical protocol read; a surprise fetch must fail.
  vi.stubGlobal("fetch", vi.fn(async () => { throw Error("No network in W151 measurement"); }));
  try {
    await server.connect(b);
    await client.connect(a);
    const protocol = await client.callTool({ name: "load_protocol", arguments: { protocol: "hrp" } });
    measure("load_protocol MCP next_page", protocol.structuredContent?.next_page);
  } finally {
    await client.close();
    await server.close();
  }
  const text = "<Protocol>" + "Check the source's actual methods and findings. ".repeat(2500) + "</Protocol>";
  const chunk = await createProtocolActionChunk({ protocol: "hrp" }, { continuationSecret: SECRET, now: () => CLOCK,
    loadProtocol: async () => text, getProtocolManifest: async () => ({ name: "Synthetic protocol", version: "fixture",
      revisionDate: "2026-12-26", sha256: sha(text) }) });
  measure("load_protocol Action next_cursor", chunk.next_cursor);
  const body = "Invented document methods and findings. ".repeat(1500);
  const fullText = createOpenFullTextHandleStore({ now: () => CLOCK });
  measure("continue_open_full_text document_handle", fullText.issue({
    source: { provider: "unpaywall_open_location", primary_identifier: "10.1000/fixture", doi: "10.1000/fixture",
      canonical_url: "https://example.invalid/paper.pdf", title: "Invented paper", version: "acceptedVersion", format: "pdf_text",
      content_sha256: sha("pdf:" + body), document_completeness: "full_text_with_body", identity_verification: "doi_exact" },
    section_paths: [["Page 1"]],
    blocks: [{ block_id: "pdf_000001_" + sha(body).slice(0, 12), kind: "page_text", section_path: ["Page 1"],
      page_number: 1, text: body, text_sha256: sha(body) }]
  }, { block_index: 0, character_offset: 100, segments_retrieved: 1, exhausted: false }));
  const transcript = createYoutubeTranscriptContinuationHandleStore({ now: () => CLOCK });
  measure("YouTube transcript Action handle", transcript.issue({
    provider_cursor: "provider-cursor", source_video_id: VIDEO,
    selected_track: { language_code: "en", language_name: "English", is_auto_generated: false },
    snapshot_sha256: sha("caption fixture"), provider_reported_segments: 600,
    page_size: 100, page_count: 1, records_returned_cumulative: 100, next_expected_index: 100, timestamps_present: true
  }));
  const binding = { secret: SECRET, account: "fixture-account", route: "/mcp/gemini" };
  const run = issueGeminiRun(binding, CLOCK);
  measure("Gemini run token", run);
  expect(openGeminiRun(binding, run, CLOCK)).toBeDefined();
});

// Also inspect the pagination paths outside community reading, using the real
// adapters and locally recorded responses. For an opaque provider cursor the
// real-world upper bound isn't discoverable without a live provider call.
it("measures additional bibliographic and transcript pagination values", async () => {
  const { searchPubmed, searchEuropePmc, searchClinicalTrials, searchOpenAlex, getYoutubeTranscript } =
    await import("../packages/sources/src/index.js");
  const pubmedPage = await fixture("pubmed/esearch-page-1.json");
  const europePage = await fixture("europe-pmc/search-page-1.json");
  const trialsPage = await fixture("clinical-trials/search-page-1.json");
  const trialsVersion = await fixture("clinical-trials/version.json");
  const studies = ["40123456", "39876543"];
  vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    if (url.hostname === "eutils.ncbi.nlm.nih.gov" && url.pathname.endsWith("/esearch.fcgi")) return new Response(pubmedPage);
    if (url.hostname === "eutils.ncbi.nlm.nih.gov" && url.pathname.endsWith("/esummary.fcgi")) return Response.json({
      header: { type: "esummary", version: "0.3" }, result: { uids: studies, ...Object.fromEntries(studies.map(uid => [uid, { uid, title: "Invented study title", pubdate: "2025", source: "Example journal", authors: [], pubtype: ["Journal Article"] }])) }
    });
    if (url.hostname === "www.ebi.ac.uk") return new Response(europePage);
    if (url.hostname === "clinicaltrials.gov") return new Response(url.pathname.endsWith("/version") ? trialsVersion : trialsPage);
    if (url.hostname === "api.openalex.org") return Response.json({ meta: { count: 40, next_cursor: "next-page" }, results: [
      { id: "https://openalex.org/W1000000001", title: "Invented seed study", display_name: "Invented seed study", publication_year: 1999 }
    ] });
    throw Error("Unexpected fixture route: " + url.hostname + url.pathname);
  }));
  measure("search_pubmed", (await searchPubmed({ query: "example intervention", pageSize: 2 },
    { tool: "askrigor-fixture", email: "fixture@example.invalid", apiKey: "fixture-key" })).pagination.next_cursor);
  measure("search_europe_pmc", (await searchEuropePmc({ query: "example intervention", pageSize: 2 })).pagination.next_cursor);
  measure("search_clinical_trials", (await searchClinicalTrials({ query: "example intervention", pageSize: 1,
    pageToken: "previous+provider/token" })).pagination.next_cursor);
  measure("all_journals OpenAlex provider cursor", (await searchOpenAlex({ query: "seed oil", pageSize: 1 })).pagination.next_cursor);
  const result = await getYoutubeTranscript({ video_id_or_url: VIDEO, language_code: "en", page_size: 2 }, {
    now: () => new Date(CLOCK),
    provider: { listLanguages: async () => [{ languageCode: "en", languageName: "English", isAutoGenerated: false }],
      fetchTranscript: async () => ({ videoDetails: { videoId: VIDEO, title: "Invented transcript", author: "Invented creator",
        channelId: "UC0123456789abcdefghijkl", lengthSeconds: 240, viewCount: 123,
        description: "Fixture", keywords: [], thumbnails: [], isLiveContent: false },
        segments: [{ text: "First remark", offset: 0, duration: 1.25, lang: "en" },
          { text: "Second remark", offset: 61.75, duration: 2, lang: "en" },
          { text: "Third remark", offset: 125.1, duration: 3.4, lang: "en" }] })
    }
  });
  expect(result.pagination.exhausted).toBe(false);
  measure("YouTube transcript underlying provider cursor", result.pagination.next_cursor);
});

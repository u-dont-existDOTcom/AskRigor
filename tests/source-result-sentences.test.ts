import { createHash } from "node:crypto";

import { okEnvelope } from "@askrigor/contracts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { AuditableDocumentIndex, OpenFullTextAcquisitionData } from "@askrigor/sources";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  WHOLE_THREAD_WORDS, BRACKET_FORM, bracketWords, readingResultNote, SOURCE_RESULT_WHEN, sourceResultNote
} from "../apps/research-mcp/src/source-reading.js";
import { FUNDING_INPUT_GUIDANCE } from "../apps/research-mcp/src/study-funding.js";
import { FINAL_CHECK_RUNTIME_DESCRIPTION } from "../apps/research-mcp/src/final-check-messages.js";

// W55 point 3 (owner answer 493): the results about a source that said nothing of how it was read now say it, once per
// result, in the bracket's words AskRigor works out (source-reading.ts): a search, a DOI's record, part of a full text,
// a forum thread, and the video tools. Gemini's form of a study's sentence stops at the answer's words. The rest of
// each result is as it was: tests/mcp-tools.test.ts checks the search, trial, video and comment results' whole text,
// and tests/gemini-sign-in-server.test.ts the bytes of an all-journals search on Gemini. Every study, identifier and
// text here is invented.
const acquire = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async (importOriginal) => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(), acquireOpenFullText: acquire
}));
const { createAskRigorServer } = await import("../apps/research-mcp/src/server.js");

const SECRET = "source-result-sentences-test-secret-0123456789";
const DOI = "10.5555/invented.partial";
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const FUNDING_POINTER = "Declare who paid for key studies in later_inputs.key_sources (funding: not_checked if unchecked); finalize_research gives the other fields.";
const entry = (reading: string) => ", and give finalize_research, from its first call, an entry in " +
  "later_inputs.source_reading as {source, reading, quote}: source this study's id as key_sources gives it, reading " +
  `${reading}, and quote those words as answer_draft has them. The final check holds back an answer that cites this ` +
  `study as a key source without saying how it was read. ${BRACKET_FORM} ${FUNDING_POINTER}`;

describe("each result about a source says how it was read, in its bracket's words", () => {
  it("R9: gives the complete funding declaration in the final check, including the recommendation and registry fields", () => {
    expect(FINAL_CHECK_RUNTIME_DESCRIPTION).toContain(FUNDING_INPUT_GUIDANCE);
    // One funding field instruction, not a second request to declare "who paid" in the check list.
    // The adjacent StudyReadDepthDisclosure still requires the reader-facing disclosure beside the result.
    expect(FINAL_CHECK_RUNTIME_DESCRIPTION).not.toContain("each key source declares who paid");
    expect(FINAL_CHECK_RUNTIME_DESCRIPTION.split(FUNDING_INPUT_GUIDANCE)).toHaveLength(2);
    expect(FINAL_CHECK_RUNTIME_DESCRIPTION).toContain("and key-study funding. ");
    for (const field of ["funding_recommendations", "against_interest", "search_query: exact query", "ended_without_results"])
      expect(FINAL_CHECK_RUNTIME_DESCRIPTION).toContain(field);
  });

  it("words a search's sentence, once for all its records, with the entry a key source needs", () => {
    expect(readingResultNote(SOURCE_RESULT_WHEN.search, "found_in_search")).toBe("If the answer cites a study from " +
      "this search alone, say \"only a search result\" beside it in the answer, in the answer's language" +
      entry("found_in_search"));
  });

  it("words a DOI lookup's sentence and a partial full-text reading's", () => {
    expect(readingResultNote(SOURCE_RESULT_WHEN.doi, "metadata_only")).toBe("If the answer cites this study from this " +
      "DOI record alone, say \"only its title and record read, not audited\" beside it in the answer, in the answer's language" +
      entry("metadata_only"));
    expect(readingResultNote(SOURCE_RESULT_WHEN.partial, "partial_text")).toBe("If the answer cites this study with " +
      "only part of its text read, say \"part of the text read, not audited\" beside it in the answer, in the answer's language" +
      entry("partial_text"));
  });

  it("stops a study's sentence at the answer's words on Gemini", () => {
    for (const [when, reading] of [[SOURCE_RESULT_WHEN.search, "found_in_search"], [SOURCE_RESULT_WHEN.doi,
      "metadata_only"], [SOURCE_RESULT_WHEN.partial, "partial_text"]] as const) {
      const words = readingResultNote(when, reading, false);
      expect(words.endsWith(`beside it in the answer, in the answer's language. ${BRACKET_FORM}`)).toBe(true);
      expect(words).not.toContain("finalize_research");
      expect(words).not.toContain("source_reading");
    }
  });

  it("words a forum thread's, a trial's and each video tool's sentence as the answer's words alone", () => {
    const said = (when: string, words: string) => `${when}, say "${words}" beside it in the answer, in the answer's ` +
      `language. ${BRACKET_FORM}`;
    expect(sourceResultNote(SOURCE_RESULT_WHEN.thread, WHOLE_THREAD_WORDS))
      .toBe(said("If the answer cites this thread", "whole thread read, not audited"));
    expect(sourceResultNote(SOURCE_RESULT_WHEN.thread, bracketWords("partial_text")))
      .toBe(said("If the answer cites this thread", "part of the text read, not audited"));
    expect(sourceResultNote(SOURCE_RESULT_WHEN.threadSearch, bracketWords("found_in_search")))
      .toBe(said("If the answer cites a thread from this search alone", "only a search result"));
    expect(sourceResultNote(SOURCE_RESULT_WHEN.trialSearch, bracketWords("found_in_search")))
      .toBe(said("If the answer cites a trial from this search alone", "only a search result"));
    expect(sourceResultNote(SOURCE_RESULT_WHEN.videoSearch, bracketWords("found_in_search")))
      .toBe(said("If the answer cites a video from this search alone", "only a search result"));
    expect(sourceResultNote(SOURCE_RESULT_WHEN.video, bracketWords("video_record")))
      .toBe(said("If the answer cites this video", "only its title and description read, not audited"));
    expect(sourceResultNote(SOURCE_RESULT_WHEN.video, bracketWords("video_comments")))
      .toBe(said("If the answer cites this video", "its comments read, not audited"));
    expect(sourceResultNote(SOURCE_RESULT_WHEN.videos, bracketWords("video_some_comments")))
      .toBe(said("If the answer cites one of the videos whose comments are shown here", "some of its comments read, not audited"));
    // The review of W55's first build: a page of comments, a comment search's matches or a sample is some of them.
    expect(sourceResultNote(SOURCE_RESULT_WHEN.video, bracketWords("video_some_comments")))
      .toBe(said("If the answer cites this video", "some of its comments read, not audited"));
    expect(sourceResultNote(SOURCE_RESULT_WHEN.video, bracketWords("video_read_and_some_comments")))
      .toBe(said("If the answer cites this video", "the video read by Gemini and some of its comments read, not audited"));
    expect(sourceResultNote(SOURCE_RESULT_WHEN.video, bracketWords("video_read")))
      .toBe(said("If the answer cites this video", "the video read by Gemini, not audited"));
  });
});

function documentIndex(text: string): AuditableDocumentIndex {
  return {
    source: { provider: "unpaywall_open_location", primary_identifier: DOI, doi: DOI,
      canonical_url: "https://repository.example.org/invented-partial.pdf", title: "Invented partial reading study",
      version: "acceptedVersion", format: "pdf_text", content_sha256: hash(`pdf:${text}`),
      document_completeness: "full_text_with_body", identity_verification: "doi_exact" },
    section_paths: [["Page 1"]], blocks: [{ block_id: `pdf_000001_${hash(text).slice(0, 12)}`,
      kind: "page_text", section_path: ["Page 1"], page_number: 1, text, text_sha256: hash(text) }]
  };
}
function acquisition(index: AuditableDocumentIndex) {
  return okEnvelope({ provider: "open_full_text", recordType: "open_full_text_acquisition", primaryIdentifier: DOI,
    sourceIdentity: { canonical_url: index.source.canonical_url }, pagination: { exhausted: true }, returned: 1,
    accessStatus: "complete", limitations: ["Method audit required."], data: {
      requested_doi: DOI, outcome: "full_text_indexed", discovery_attempts: [{ route: "unpaywall", result: "indexed",
        identifier: DOI }], document_index: index
    } satisfies OpenFullTextAcquisitionData });
}
async function connected(surface: "/mcp" | "/mcp/gemini") {
  const server = createAskRigorServer(surface === "/mcp/gemini" ? "gemini" : "standard",
    { mcpSurface: surface, researchAccessRequired: false, findingsLibrary: false });
  const client = new Client({ name: "source-result-sentences-test", version: "1" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  const text = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).not.toBe(true);
    return { text: (result.content as Array<{ text: string }>)[0]!.text, structured: result.structuredContent as
      { coverage_receipt?: { exhausted: boolean; document_handle: string } } };
  };
  return { text, close: async () => { await client.close(); await server.close(); } };
}

describe("the results carry their sentence, and nothing else changes", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); acquire.mockReset(); });

  it("adds the partial reading's sentence to each page before the end, once, and none once read to the end", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const partial = readingResultNote(SOURCE_RESULT_WHEN.partial, "partial_text");
    const { text, close } = await connected("/mcp");
    try {
      acquire.mockResolvedValueOnce(acquisition(documentIndex("Invented method-rich paragraph. ".repeat(4_000))));
      const first = await text("acquire_open_full_text", { doi: DOI });
      expect(first.structured.coverage_receipt?.exhausted).toBe(false);
      expect(first.text.split(partial)).toHaveLength(2);
      // Without the sentence, the text is as it was.
      expect(first.text.replace(` ${partial}`, "")).not.toContain("part of the text read");
      let page = await text("continue_open_full_text", { document_handle: first.structured.coverage_receipt!.document_handle });
      for (let turn = 0; turn < 100 && page.structured.coverage_receipt?.exhausted === false; turn += 1) {
        expect(page.text.split(partial)).toHaveLength(2);
        page = await text("continue_open_full_text", { document_handle: first.structured.coverage_receipt!.document_handle });
      }
      expect(page.structured.coverage_receipt?.exhausted).toBe(true);
      expect(page.text).not.toContain(partial);
      expect(page.text).toContain("say \"full text read, not audited\" beside it");
      // A text read whole on its first page signs its reading and gives that sentence alone.
      acquire.mockResolvedValueOnce(acquisition(documentIndex("Invented methods, results and conclusions, read at once.")));
      expect((await text("acquire_open_full_text", { doi: DOI })).text).not.toContain(partial);
    } finally {
      await close();
    }
  });

  it("gives Gemini the partial reading's sentence up to the answer's words", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const { text, close } = await connected("/mcp/gemini");
    try {
      acquire.mockResolvedValueOnce(acquisition(documentIndex("Invented method-rich paragraph. ".repeat(4_000))));
      const first = await text("acquire_open_full_text", { doi: DOI });
      expect(first.text).toContain(` ${readingResultNote(SOURCE_RESULT_WHEN.partial, "partial_text", false)}`);
      expect(first.text).not.toContain("later_inputs.source_reading");
    } finally {
      await close();
    }
  });

  it("adds the DOI record's sentence when its lookup signs a receipt, and nothing when it signs none", async () => {
    const work = (resource?: Record<string, unknown>) => JSON.stringify({ status: "ok", "message-type": "work", message: {
      DOI: "10.5555/invented.record", title: ["Invented recorded work"], author: [{ family: "Example", given: "Ana" }],
      "published-online": { "date-parts": [[2023, 4, 5]] }, ...(resource === undefined ? {} : { resource }) } });
    vi.stubEnv("CROSSREF_MAILTO", "maintainer@example.test");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const sentence = readingResultNote(SOURCE_RESULT_WHEN.doi, "metadata_only");
    for (const [surface, words] of [["/mcp", sentence],
      ["/mcp/gemini", readingResultNote(SOURCE_RESULT_WHEN.doi, "metadata_only", false)]] as const) {
      const { text, close } = await connected(surface);
      try {
        vi.stubGlobal("fetch", vi.fn(async () => new Response(work({ primary: { URL: "https://journal.example.org/a/1" } }),
          { status: 200 })));
        expect((await text("resolve_doi", { doi_or_citation: "10.5555/invented.record" })).text)
          .toBe(`Crossref DOI resolution finished with access status metadata_only. ${words}` +
            (surface === "/mcp/gemini" ? "\nMissing AskRigor tools in this app: finalize_research. " +
              "Steps using them cannot be done here; say in the answer what was not checked." : ""));
        vi.stubGlobal("fetch", vi.fn(async () => new Response(work(), { status: 200 })));
        expect((await text("resolve_doi", { doi_or_citation: "10.5555/invented.record" })).text)
          .toBe("Crossref DOI resolution finished with access status metadata_only.");
      } finally {
        await close();
      }
    }
  });
});

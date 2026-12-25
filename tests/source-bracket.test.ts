import { describe, expect, it } from "vitest";

import {
  ANSWER_READING_LABELS, BRACKET_ANALYSIS_WORDS, OWN_READINGS, OWN_READING_LABELS, VIDEO_READING_LABELS, bracketWords,
  isOwnReading, ownBracketWords, receiptsShowSourceContent, sourceBracket
} from "../apps/research-mcp/src/source-reading.js";

// How each source was read, said beside the source (owner answer 493, 10 Dec 2026: 1c, 2b, 3b): one function gives a
// source's bracket from its verified receipts, with how much was read, who vouches for it and whether a method audit
// validated. The receipts are invented claims, as the final check reads them once verified; no study here is real.
const receipt = (kind: string, claims: Record<string, unknown> = {}) => ({ kind, claims });
const DOI = "10.1000/bracket-trial";

describe("a source's bracket, from its verified receipts", () => {
  it("says methods audited by AskRigor only from a validated audit, of AskRigor's copy or of one the AI found", () => {
    expect(sourceBracket([receipt("study_audit", { doi: DOI })])).toEqual({ reading: "full_text_audited",
      vouched: "askrigor", analysis: "methods_audited", words: "full text read, methods audited by AskRigor" });
    expect(sourceBracket([receipt("review_audit", { doi: DOI, retrieval_provider: "client_search_index" })]))
      .toEqual({ reading: "search_copy_audited", vouched: "askrigor", analysis: "methods_audited",
        words: "full text read from a copy the AI found, methods audited by AskRigor" });
  });

  it("says not audited for each reading AskRigor's records show without an audit", () => {
    const cases: Array<[ReturnType<typeof receipt>[], string, string]> = [
      [[receipt("full_text_read", { doi: DOI })], "full_text_read", "full text read, not audited"],
      [[receipt("full_text_read", { doi: DOI, retrieval_provider: "client_search_index" })], "search_copy_read",
        "full text read from a copy the AI found, not audited"],
      [[receipt("pubmed_record", { pmid: "123", abs: "1" })], "abstract_only", "abstract only, not audited"],
      [[receipt("pubmed_record", { pmid: "123", abs: "0" })], "metadata_only",
        "only its title and record read, not audited"],
      [[receipt("doi_resolution", { doi: DOI })], "metadata_only", "only its title and record read, not audited"]
    ];
    for (const [receipts, reading, words] of cases) {
      expect(sourceBracket(receipts), reading).toEqual({ reading, vouched: "askrigor", analysis: "not_audited", words });
    }
  });

  it("gives no analysis words where nothing was read: found in a search, no access, a failed fetch", () => {
    expect(sourceBracket([receipt("literature_search", { ids: [DOI] })]))
      .toEqual({ reading: "found_in_search", vouched: "askrigor", words: "only a search result" });
    expect(sourceBracket([receipt("full_text_lead", { doi: DOI, state: "PAYWALL_OR_LOGIN_REQUIRED" })]))
      .toEqual({ reading: "inaccessible", vouched: "askrigor", words: "not read, no access to it" });
    expect(sourceBracket([receipt("full_text_route_failure", { doi: DOI })]))
      .toEqual({ reading: "route_error", vouched: "askrigor", words: "not read, it could not be fetched" });
  });

  it("keeps a checked Atlas finding's own words", () => {
    expect(sourceBracket([], { atlasChecked: true }))
      .toEqual({ reading: "atlas_checked", vouched: "askrigor", words: "from a checked Atlas finding" });
  });

  it("reads a forum thread to its end only when nothing is before or after it, and otherwise in part", () => {
    const whole = receipt("forum_thread_read", { u: "t", v: "page", e: "1", pv: "0", pa: "0" });
    const paged = receipt("forum_thread_read", { u: "t", v: "page", e: "1", pv: "1", pa: "0" });
    const reddit = receipt("forum_thread_read", { u: "t", v: "reddit", e: "1" });
    const cut = receipt("forum_thread_read", { u: "t", v: "reddit", e: "0", nm: "next" });
    expect(sourceBracket([whole])?.words).toBe("whole thread read, not audited");
    expect(sourceBracket([reddit])?.words).toBe("whole thread read, not audited");
    expect(sourceBracket([paged])).toEqual({ reading: "partial_text", vouched: "askrigor", analysis: "not_audited",
      words: "part of the text read, not audited" });
    expect(sourceBracket([cut])?.reading).toBe("partial_text");
  });

  it("says what of a video was read: its record, its comments or some of them, the video itself, or both", () => {
    // A video audit's receipt that shows every comment it retrieved reached the AI: from the first page to the last,
    // replies reconciled, its lock passed and nothing left to continue.
    const whole = { video: "abcdefghijk", lock: "pass", f: 1, tx: 1, rr: 1, cr: 0, records: 4, shown: 4 };
    const cases: Array<[ReturnType<typeof receipt>[], string]> = [
      [[receipt("youtube_video_metadata", { video: "abcdefghijk" })], "video_record"],
      [[receipt("youtube_video_audit", whole)], "video_comments"],
      // The review of W55's first build: a page of comments, a comment search's matches, a sample or a chain still to
      // continue is some of its comments, never all of them.
      [[receipt("youtube_video_audit", { video: "abcdefghijk", shown: "4" })], "video_some_comments"],
      [[receipt("youtube_video_audit", { ...whole, shown: 3 })], "video_some_comments"],
      [[receipt("youtube_video_audit", { ...whole, cr: 1 })], "video_some_comments"],
      [[receipt("youtube_video_audit", { ...whole, rr: 0 })], "video_some_comments"],
      [[receipt("youtube_comments_read", { video: "abcdefghijk", records: 3 })], "video_some_comments"],
      [[receipt("youtube_community_audit", { videos: ["abcdefghijk"], read: ["abcdefghijk"] })], "video_some_comments"],
      [[receipt("youtube_video_claims", { video: "abcdefghijk" })], "video_read"],
      [[receipt("youtube_video_claims", { video: "abcdefghijk" }),
        receipt("youtube_video_audit", { ...whole, records: 2, shown: 2 })], "video_read_and_comments"],
      [[receipt("youtube_video_claims", { video: "abcdefghijk" }),
        receipt("youtube_video_audit", { video: "abcdefghijk", shown: "2" })], "video_read_and_some_comments"]
    ];
    for (const [receipts, reading] of cases) {
      expect(sourceBracket(receipts), reading).toEqual({ reading, vouched: "askrigor", analysis: "not_audited",
        words: `${VIDEO_READING_LABELS[reading as keyof typeof VIDEO_READING_LABELS]}, not audited` });
    }
    expect(sourceBracket([receipt("youtube_survey", { videos: ["abcdefghijk"] })])?.words)
      .toBe("only a search result");
    // A reading of one moment is part of the video only, never the video read (W55 point 3).
    expect(sourceBracket([receipt("youtube_video_claims", { video: "abcdefghijk", mode: "moment" }),
      receipt("youtube_video_metadata", { video: "abcdefghijk" })])?.words).toBe("part of the video read by Gemini, not audited");
    expect(sourceBracket([receipt("youtube_video_claims", { video: "abcdefghijk", mode: "moment" }),
      receipt("youtube_comments_read", { video: "abcdefghijk", records: 3 })])?.words)
      .toBe("part of the video read by Gemini and some of its comments read, not audited");
    // An audit that returned no comment read none of them.
    expect(sourceBracket([receipt("youtube_video_audit", { video: "abcdefghijk", shown: "0" })])).toBeUndefined();
  });

  it("only counts the community audit's shown comment videos, not every selected video", () => {
    const shown = "abcdefghijk";
    const unshown = "dQw4w9WgXcQ";
    const audit = receipt("youtube_community_audit", { videos: [shown, unshown], read: [shown], lock: "pass" });
    expect(sourceBracket([audit], { video: shown })?.words).toBe("some of its comments read, not audited");
    expect(sourceBracket([audit], { video: unshown })).toBeUndefined();
    expect(sourceBracket([audit, receipt("youtube_comments_read", { video: shown, records: 4 })], { video: unshown }))
      .toBeUndefined();
    expect(sourceBracket([audit, receipt("youtube_video_metadata", { video: unshown })], { video: unshown })?.reading)
      .toBe("video_record");
    expect(receiptsShowSourceContent([audit], shown)).toBe(true);
    expect(receiptsShowSourceContent([audit], unshown)).toBe(false);
    expect(sourceBracket([receipt("youtube_community_audit", { videos: [shown], read: [] })])).toBeUndefined();
    expect(sourceBracket([receipt("youtube_community_audit", { videos: [shown] })])).toBeUndefined();
  });

  it("says how much another tool read, as unseen by AskRigor, instead of hiding it", () => {
    for (const depth of ["full_text_read", "full_text_audited", "search_copy_read", "search_copy_audited"]) {
      expect(sourceBracket([], { otherTool: { depth } })?.words, depth).toBe(ANSWER_READING_LABELS.other_tool);
    }
    expect(sourceBracket([], { otherTool: { depth: "abstract_only" } })?.words)
      .toBe("abstract read through another tool, not audited, unseen by AskRigor");
    expect(sourceBracket([], { otherTool: { depth: "partial_text" } })?.words)
      .toBe("part of the text read through another tool, not audited, unseen by AskRigor");
    // With no depth declared, today's words stay.
    expect(sourceBracket([], { otherTool: {} })?.words).toBe(ANSWER_READING_LABELS.other_tool);
    // A validated audit outranks any tool's account.
    expect(sourceBracket([receipt("study_audit", { doi: DOI })], { otherTool: { depth: "abstract_only" } })?.vouched)
      .toBe("askrigor");
  });

  it("gives the declared readings only where AskRigor's records show nothing, marked as unseen by AskRigor", () => {
    expect(OWN_READINGS.map((reading) => OWN_READING_LABELS[reading])).toEqual([
      "not read for this answer", "only a search result", "only a summary of it", "part of it, not audited", "part of it, examined, not audited",
      "all of it, not audited",
      "all of it, examined, not audited"]);
    expect(sourceBracket([], { own: "own_search_result" })).toEqual({ reading: "own_search_result", vouched: "ai",
      words: "only a search result, unseen by AskRigor" });
    expect(sourceBracket([], { own: "own_read_in_part" })).toEqual({ reading: "own_read_in_part", vouched: "ai",
      analysis: "not_audited", words: "part of it, not audited, unseen by AskRigor" });
    expect(sourceBracket([], { own: "own_read_to_end" })?.words)
      .toBe("all of it, not audited, unseen by AskRigor");
    // A record AskRigor holds outranks the AI's account.
    expect(sourceBracket([receipt("pubmed_record", { pmid: "1", abs: "1" })], { own: "own_read_to_end" })?.vouched)
      .toBe("askrigor");
    expect(sourceBracket([])).toBeUndefined();
  });

  it("gives examined, not audited only as unseen by AskRigor (3b), never from AskRigor's records", () => {
    for (const reading of ["own_read_in_part_examined", "own_read_to_end_examined"] as const) {
      const bracket = sourceBracket([], { own: reading });
      expect(bracket?.vouched).toBe("ai");
      expect(bracket?.analysis).toBe("examined");
      expect(bracket?.words).toBe(`${OWN_READING_LABELS[reading]}, unseen by AskRigor`);
      expect(bracket?.words).toContain(BRACKET_ANALYSIS_WORDS.examined);
    }
    for (const kind of ["study_audit", "full_text_read", "pubmed_record", "doi_resolution", "literature_search",
      "forum_thread_read", "youtube_video_claims", "youtube_video_metadata"]) {
      expect(sourceBracket([receipt(kind, { doi: DOI, e: "1", pv: "0", v: "page", video: "abcdefghijk" })])?.words,
        kind).not.toContain("examined");
    }
  });

  it("words every reading AskRigor's records show without a semicolon, which separates sources in a list", () => {
    for (const reading of Object.keys(ANSWER_READING_LABELS) as Array<keyof typeof ANSWER_READING_LABELS>) {
      expect(bracketWords(reading)).not.toContain(";");
    }
    for (const reading of OWN_READINGS) {
      expect(ownBracketWords(reading)).not.toContain(";");
      expect(isOwnReading(reading)).toBe(true);
    }
    expect(isOwnReading("full_text_read")).toBe(false);
  });
});

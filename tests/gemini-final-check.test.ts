import { createHash } from "node:crypto";

import { loadProtocolSectionSnapshot, protocolNamedElements } from "@askrigor/protocol";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { describe, expect, it, vi } from "vitest";

import { finalizeGeminiResearch } from "../apps/research-mcp/src/gemini-final-check.js";
import { geminiResultEvidence } from "../apps/research-mcp/src/gemini-result-evidence.js";
import {
  GEMINI_RUN_LIFETIME_MS, GEMINI_RUN_ROUTE, issueGeminiRun, openGeminiRun, signGeminiResult,
  type GeminiRunTool, type RunBinding, type RunReceipt,
} from "../apps/research-mcp/src/gemini-run-receipts.js";

const binding: RunBinding = { secret: "synthetic-final-check-signing-secret", account: "person|sample", route: GEMINI_RUN_ROUTE };
const now = 1_800_000_000_000;
const pmid = "987654321987";
const doi = "10.88888/gemini-fixture";
const url = `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
const quote = "I read the abstract.";
const draft = `${quote} See [the study][1].\n\n[1]: ${url} "Study"`;
const abstract = geminiResultEvidence("fetch_pubmed_record", {}, {
  access_status: "complete", data: { pmid, doi, abstract: "A synthetic abstract." },
}, false);

function session(identity = binding, at = now) {
  const token = issueGeminiRun(identity, at);
  const run = openGeminiRun(identity, token, at)!;
  const sign = (tool: GeminiRunTool, result: Omit<RunReceipt, "tool" | "started" | "issued">, offset = 100) =>
    signGeminiResult(identity, run, { ...result, tool, started: at + offset, issued: at + offset + 1 })!;
  return { token, sign };
}

describe.each([false, true])("Gemini's two read-only final checks (relevant instructions: %s)", (relevantInstructions) => {
  function check(run: string, receipts: string[], input: Partial<Parameters<typeof finalizeGeminiResearch>[0]> = {}, at = now + 1_000, visualEvidence = false) {
    return finalizeGeminiResearch({
      answer_draft: draft, run, receipts, key_sources: [{ id: `PMID:${pmid}`, url, depth: "abstract", quote }], sections: [], ...input,
    }, binding, at, relevantInstructions, visualEvidence);
  }
  it("credits metadata only for community audit videos whose metadata was returned", () => {
    const available = "A1B2C3D4E5F";
    const unavailable = "G1H2I3J4K5L";
    const missing = "M1N2O3P4Q5R";
    const evidence = geminiResultEvidence("audit_youtube_community", {}, { videos: [
      { video_id: unavailable, metadata_access_status: "error", metadata_error: { code: "youtube_video_lookup_failed" } },
      { video_id: missing, metadata_access_status: "api_visible_complete" },
      { video_id: available, metadata_access_status: "api_visible_complete", metadata: { video_id: available, title: "Fixture" } },
    ] }, false);
    expect(evidence.sources).toEqual([{ ids: [`youtube:${available}`], urls: [], depth: "metadata" }]);
  });

  it("requires completed comment retrieval and reports the outcome of each community audit", async () => {
    const run = session();
    const audit = (state: string, lock: string) => run.sign("audit_youtube_community", geminiResultEvidence("audit_youtube_community", {}, {
      receipt: { comment_retrieval_state: state, youtube_comments_lock: lock },
    }, false));
    const sections = ["CommunityCorpusCompletionGate"];
    const noCandidates = audit("complete_no_candidates", "pass");
    const boundary = audit("completed_with_access_boundary", "pass");
    const legacy = run.sign("audit_youtube_community", { commentAudit: { complete: true } });
    const attempts = [noCandidates, boundary, legacy, audit("api_visible_complete", "block")];
    const notes = async (receipts: string[]) => (await check(run.token, receipts, { sections, key_sources: [] })).structuredContent?.notes;
    expect(await notes(attempts)).toMatchObject({ module_steps: [{ step: "youtube_community", status: "no_completed_comment_audit",
      audit_states: ["complete_no_candidates", "completed_with_access_boundary", "api_visible_complete"] }] });
    expect(await notes([...attempts, audit("api_visible_complete", "pass")])).toMatchObject({
      module_steps: [{ step: "youtube_community", status: "completed_comment_audit" }],
    });
  });

  it.each(["get_youtube_comments", "search_youtube_comments"] as const)("verifies links to comments returned by %s", async (tool) => {
    const run = session();
    const videoUrl = "https://www.youtube.com/watch?v=A1B2C3D4E5F";
    const commentId = "fixture-comment-123";
    const commentUrl = `${videoUrl}&lc=${commentId}`;
    const wording = "I read the returned comment.";
    const evidence = geminiResultEvidence(tool, {}, {
      access_status: "api_visible_complete", source_identity: { canonical_url: videoUrl },
      data: { comments: [{ comment_id: commentId, text: "Fixture comment." }, { comment_id: "comment-without-text" }] },
    }, false);
    expect(evidence.sources?.map(({ ids }) => ids)).toEqual([[`youtube-comment:${commentId}`]]);
    const result = await check(run.token, [run.sign(tool, evidence)], {
      answer_draft: `${wording} [Comment](${commentUrl})`,
      key_sources: [{ id: `youtube-comment:${commentId}`, url: commentUrl, depth: "partial", quote: wording }],
    });
    expect(result.structuredContent).toMatchObject({ status: "passed", matched_source_links: 1 });
  });

  it("passes the exact draft, follows reference links, and permits a corrected draft using the same evidence", async () => {
    const run = session();
    const receipt = run.sign("fetch_pubmed_record", abstract);
    const first = await check(run.token, [receipt]);
    expect(first.structuredContent).toMatchObject({
      status: "passed", matched_source_links: 1, unmatched_links: [], problems: [],
      draft_sha256: createHash("sha256").update(draft).digest("hex"),
      relay: expect.stringContaining("checked the declared reading depth"),
    });
    expect(JSON.stringify(first)).not.toContain(draft);
    expect((await check(run.token, [receipt], { answer_draft: `Edited. ${draft}` })).structuredContent).toMatchObject({ status: "passed" });
  });

  it("blocks a remembered key-source link and separately reports omitted unmatched links", async () => {
    const run = session();
    const unlisted = "https://example.test/undeclared";
    const result = await check(run.token, [], { answer_draft: `${draft}\n\nUnlisted <${unlisted}>.` });
    expect(result.structuredContent).toMatchObject({ status: "blocked", unmatched_links: [url, unlisted], problems: [
      { check: 1, source: 1, code: "source_receipt_missing" },
      { check: 2, source: 1, code: "reading_depth_unsupported" },
    ] });
    const other = await check(run.token, [run.sign("fetch_pubmed_record", abstract)], { answer_draft: `${draft}\n\n${unlisted}` });
    expect(other.structuredContent).toMatchObject({ status: "passed", unmatched_links: [unlisted],
      relay: expect.stringContaining("Other links lacked AskRigor receipts") });
  });

  it("does not turn image targets or non-web Markdown links into sources", async () => {
    const run = session();
    const receipt = run.sign("fetch_pubmed_record", abstract);
    const result = await check(run.token, [receipt], {
      answer_draft: draft + "\n\n![image](https://example.org/image.png) [bad](javascript:fixture) [encoded](java&#x73;cript:fixture)"
    });
    expect(result.structuredContent).toMatchObject({ status: "passed", matched_source_links: 1, unmatched_links: [] });
  });

  it("blocks a full-read claim backed only by an abstract", async () => {
    const run = session();
    const wording = "I read the entire paper.";
    const result = await check(run.token, [run.sign("fetch_pubmed_record", abstract)], {
      answer_draft: draft.replace(quote, wording), key_sources: [{ id: doi, url, depth: "full", quote: wording }],
    });
    expect(result.structuredContent).toMatchObject({ status: "blocked", problems: [{ check: 2, code: "reading_depth_unsupported" }] });
  });

  it("requires both the receipt-linked citation and the disclosure in visible Markdown", async () => {
    const run = session();
    const receipt = run.sign("fetch_pubmed_record", abstract);
    const result = await check(run.token, [receipt], { answer_draft: `\`${quote}\`\n\n\`[study](${url})\`` });
    expect(result.structuredContent).toMatchObject({ status: "blocked", unmatched_links: [], problems: [
      { check: 1, code: "draft_link_missing" }, { check: 2, code: "reading_disclosure_missing" },
    ] });
  });

  it("cannot combine an exact known ID with a different signed source's URL", async () => {
    const run = session();
    const other = "https://publisher.example/other-paper";
    const resolved = geminiResultEvidence("resolve_doi", {}, { access_status: "complete", data: {
      resolved_doi: "10.88888/another-paper", candidates: [{ doi: "10.88888/another-paper", landing_url: other }],
    } }, false);
    const result = await check(run.token, [run.sign("fetch_pubmed_record", abstract), run.sign("resolve_doi", resolved)], {
      answer_draft: `${quote} [Paper](${other})`, key_sources: [{ id: doi, url: other, depth: "abstract", quote }],
    });
    expect(result.structuredContent).toMatchObject({ status: "blocked", unmatched_links: [], problems: [{ check: 1, code: "source_receipt_missing" }] });
  });

  it("refuses forged, repeated, other-account, other-route, other-run, and legacy receipts", async () => {
    const run = session();
    const valid = run.sign("fetch_pubmed_record", abstract);
    const forged = valid.slice(0, -1) + (valid.endsWith("A") ? "B" : "A");
    const foreign = [session({ ...binding, account: "person|other" }), session({ ...binding, route: "/mcp" }), session()];
    const result = await check(run.token, [valid, forged, valid, ...foreign.map(({ sign }) => sign("fetch_pubmed_record", abstract)), "rr1~legacy"]);
    expect(result.structuredContent).toMatchObject({ status: "blocked", refused_receipts: [2, 3, 4, 5, 6, 7],
      problems: [{ check: 1, code: "receipts_refused" }] });
    expect(foreign[2]?.token).not.toBe(run.token);
  });

  it("refuses an expired, forged or foreign run and expired receipts replayed under a current run", async () => {
    const run = session();
    const receipt = run.sign("fetch_pubmed_record", abstract);
    const expiredAt = now + GEMINI_RUN_LIFETIME_MS;
    const forgedRun = run.token.slice(0, -1) + (run.token.endsWith("A") ? "B" : "A");
    for (const [token, at] of [[run.token, expiredAt], [forgedRun, now + 200],
      [session({ ...binding, account: "different" }).token, now + 200]] as const) {
      expect((await check(token, [receipt], {}, at)).structuredContent).toMatchObject({ status: "unavailable", code: "invalid_run" });
    }
    expect((await check(session(binding, expiredAt).token, [receipt], {}, expiredAt + 500)).structuredContent)
      .toMatchObject({ status: "blocked", refused_receipts: [1] });
  });

  it("requires contiguous pages in the same run for full depth and binds an audit to that document", async () => {
    const run = session();
    const firstArgs = { discovery_attempts: [], status: "full_text_available",
      source: { provider: "europe_pmc", primary_identifier: doi, pmid, content_sha256: "synthetic-page-hash", canonical_url: url },
      blocks: [{ text: "one" }], coverage_receipt: { document_handle: "test-doc", source_content_sha256: "synthetic-page-hash",
        source_segment_count: 3, source_segments_retrieved_cumulative: 1, exhausted: false } };
    const first = run.sign("acquire_open_full_text", geminiResultEvidence("acquire_open_full_text", {}, firstArgs, false), 50);
    const page = (end: number, exhausted = false) => geminiResultEvidence("continue_open_full_text", {}, {
      ...firstArgs, coverage_receipt: { ...firstArgs.coverage_receipt, source_segments_retrieved_cumulative: end, exhausted },
    }, false);
    const middle = run.sign("continue_open_full_text", page(2), 100);
    const terminal = run.sign("continue_open_full_text", page(3, true), 150);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET",binding.secret);
    const evidence = (handle:string) => geminiResultEvidence("validate_study_method_audit", {}, {
      research_receipt: issueResearchReceipt("study_audit",{id:doi,handle,vis:"discrepant",vlim:"3/B discrepant",vref:"c".repeat(64)},binding),
      status: "source_linked_study_audit_validated",
      coverage_receipt: { ...firstArgs.coverage_receipt, audit_validated: true, full_text_read_to_exhaustion: true },
    }, false, true);
    const audit = run.sign("validate_study_method_audit",evidence("test-doc"),200);
    const wrong = run.sign("validate_study_method_audit",evidence("other-doc"),200);
    vi.unstubAllEnvs();
    const full = { key_sources: [{ id: doi, url, depth: "full", quote }] } as const;
    const audited = { key_sources: [{ id: doi, url, depth: "audited", quote }] } as const;
    const validate = (tokens: string[], declaration: typeof full | typeof audited) => check(run.token, tokens, { key_sources: [...declaration.key_sources] }, now + 1_000, true);
    for (const tokens of [[terminal], [first, terminal], [first, terminal, audit], [audit]]) {
      expect((await validate(tokens, full)).structuredContent).toMatchObject({ status: "blocked", problems: expect.arrayContaining([
        { source: 1, check: 2, code: "reading_depth_unsupported" },
      ]) });
    }
    expect((await validate([terminal, first, middle], full)).structuredContent).toMatchObject({ status: "passed" });
    expect((await validate([terminal, first, middle], audited)).structuredContent).toMatchObject({ status: "blocked" });
    const old = run.sign("validate_study_method_audit",{fullText:{document:page(3,true).fullText!.document,audited:true}},200);
    expect((await check(run.token,[terminal,first,middle,old],{key_sources:[...audited.key_sources]})).structuredContent).toMatchObject({status:"passed"});
    for (const invalid of [wrong,old]) {
      expect((await validate([terminal,first,middle,invalid],audited)).structuredContent).toMatchObject({status:"blocked"});
    }
    expect((await validate([terminal, first, middle, audit], audited)).structuredContent).toMatchObject({
      status:"passed", notes:{visual_limits:[{limit:expect.stringContaining(`Study "the study" (${doi}): The graph and text disagreed in Figure 3, panel B.`)}]},
      instruction:expect.stringContaining("These visual limits alone require no new check.")
    });
  });

  it("distinguishes failed routes and an exhausted externally supplied copy", async () => {
    const run = session();
    const external = geminiResultEvidence("acquire_open_full_text", {}, {
      status: "full_text_available", blocks: [{ text: "admitted page" }],
      source: { provider: "client_supplied", doi, pmid, canonical_url: "https://example.test/copy", content_sha256: "hash" },
      coverage_receipt: { document_handle: "sample", source_content_sha256: "hash", source_segment_count: 1,
        source_segments_retrieved_cumulative: 1, exhausted: true },
      discovery_attempts: [{ route: "europe_pmc", result: "error" }],
    }, false);
    const result = await check(run.token, [run.sign("acquire_open_full_text", external)], {
      key_sources: [{ id: doi, url, depth: "full", quote }],
    });
    expect(result.structuredContent).toMatchObject({ status: "passed", notes: {
      failed_routes: ["acquire_open_full_text"], externally_supplied_full_text: true,
    } });
    expect(external.sources?.[0]?.urls).toEqual([]);
  });

  it("reports full-text protocol coverage relative to the first continuation when the acquisition receipt is absent", async () => {
    const run = session();
    const snapshot = await loadProtocolSectionSnapshot("hrp");
    const name = "UniversalFullTextAcquisitionProtocol";
    const section = snapshot.sections.find((candidate) => candidate.name === name)!;
    const continuation = run.sign("continue_open_full_text", {}, 100);
    for (const [offset, status] of [[50, "served"], [150, "served_late"]] as const) {
      const page = run.sign("load_protocol", { protocol: {
        protocol: "hrp", version: snapshot.manifest.version, sha256: snapshot.manifest.sha256,
        ranges: [[section.byte_start, section.byte_end_exclusive]],
      } }, offset);
      const result = await check(run.token, [page, continuation], { key_sources: [], sections: [name] });
      expect(result.structuredContent?.notes).toMatchObject({ sections: expect.arrayContaining([
        { protocol: "hrp", section: name, status },
      ]) });
    }
  });

  it("checks the signed span for an individual rule without crediting the entire section", async () => {
    const run = session();
    const { text, manifest } = await loadProtocolSectionSnapshot("hrp");
    const [part] = protocolNamedElements(text, "Multiplicity");
    const receipt = run.sign("load_protocol", { protocol: { protocol: "hrp", version: manifest.version, sha256: manifest.sha256,
      ranges: [[part!.byte_start, part!.byte_end_exclusive]] } }, 10);
    const result = await check(run.token, [run.sign("fetch_pubmed_record", abstract), receipt],
      { sections: ["Multiplicity,UnknownCheck", part!.section, "@safe", "@counts", "@ai", "@validation"] });
    if (!relevantInstructions) {
      // Legacy accepts canonical section names, not named rules or selection declarations.
      expect(result.structuredContent).toMatchObject({ notes: {
        unknown_sections: ["Multiplicity,UnknownCheck", "@safe", "@counts", "@ai", "@validation"],
        sections: expect.arrayContaining([
          { protocol: "hrp", section: part!.section, status: "missing" },
          { protocol: "hrp", section: "Purpose", status: "missing" },
        ]),
      } });
      expect(result.structuredContent?.notes).not.toMatchObject({ sections: expect.arrayContaining([
        expect.objectContaining({ section: "Multiplicity" }),
      ]) });
      return;
    }
    expect(result.structuredContent).toMatchObject({ notes: { unknown_sections: ["UnknownCheck"], sections: expect.arrayContaining([
      { protocol: "hrp", section: "Multiplicity", status: "served" },
      { protocol: "hrp", section: part!.section, status: "missing" },
      { protocol: "hrp", section: "SafetyAndScopeGate", status: "missing" },
      { protocol: "universal", section: "health_labs_supplements_environmental_health", status: "missing" },
      { protocol: "hrp", section: "CountsNeedTheirGroupSizes", status: "missing" },
      { protocol: "hrp", section: "RawCountsAndDenominators", status: "missing" },
      { protocol: "hrp", section: "AIPerformanceClaims", status: "missing" },
      { protocol: "universal", section: "epistemic_phase_router", status: "missing" },
      { protocol: "hrp", section: "NullEvidenceAndSafetyLanguage", status: "missing" },
      { protocol: "universal", section: "null_evidence_and_safety_language", status: "missing" },
    ]) } });
  });

  it("reports missed or late canonical protocol pages and distinguishes discovery from a completed comment audit", async () => {
    const run = session();
    const snapshot = await loadProtocolSectionSnapshot("hrp");
    const required = snapshot.sections.find(({ name }) => name === "CommunityCorpusCompletionGate")!;
    const { byte_start: start, byte_end_exclusive: end } = required;
    const middle = Math.floor((start + end) / 2);
    const page = (ranges: [number, number][], offset: number, version = snapshot.manifest.version) => run.sign("load_protocol", {
      protocol: { protocol: "hrp", version, sha256: snapshot.manifest.sha256, ranges },
    }, offset);
    const pubmed = run.sign("fetch_pubmed_record", abstract, 80);
    const search = run.sign("search_youtube", { sources: [] }, 100);
    const first = page([[start, middle]], 10);
    const late = page([[middle, end]], 120);
    const old = page([[middle, end]], 20, "old");
    const early = page([[middle, end]], 20);
    const options = { sections: [required.name, "UnknownModule"] };
    for (const [tokens, status] of [[[first, old], "missing"], [[first, late], "served_late"], [[first, early], "served"]] as const) {
      expect((await check(run.token, [pubmed, search, ...tokens], options)).structuredContent).toMatchObject({ status: "passed", notes: {
        sections: expect.arrayContaining([{ protocol: "hrp", section: required.name, status },
          { protocol: "hrp", section: relevantInstructions ? "NotFlatMerge" : "Purpose", status: "missing" }]),
        unknown_sections: ["UnknownModule"], module_steps: [{ step: "youtube_community", status: "discovery_only" }],
      } });
    }
    const initial = run.sign("audit_youtube_video_community", { commentAudit: { next: "signed-next", complete: false } }, 180);
    const terminal = run.sign("audit_youtube_video_community", { commentAudit: { from: "signed-next", complete: true } }, 230);
    expect((await check(run.token, [pubmed, search, terminal], options)).structuredContent).toMatchObject({ notes: {
      module_steps: [{ step: "youtube_community", status: "discovery_only" }],
    } });
    expect((await check(run.token, [pubmed, search, terminal, initial], options)).structuredContent).toMatchObject({ notes: {
      module_steps: [{ step: "youtube_community", status: "completed_comment_audit" }],
    } });
  });
});


it("W179 carries the optional notice to Gemini's distinct slim final check, from signed source identity only", async()=>{
  const {PublicationNotices}=await import("../apps/research-mcp/src/publication-notices.js");
  const {AtlasSourceCheckCache}=await import("../apps/research-mcp/src/findings/source-checks.js");
  const {checkCrossrefPublicationIntegrityBatch}=await import("@askrigor/sources");
  const run=session();
  const receipt=run.sign("fetch_pubmed_record",abstract);
  const input={answer_draft:draft,run:run.token,receipts:[receipt],
    key_sources:[{id:`PMID:${pmid}`,url,depth:"abstract" as const,quote}],sections:[]};
  const original=await finalizeGeminiResearch(input,binding,now+1000);
  const notice="10.88888/erratum-gemini";
  const requests:string[][]=[];
  vi.stubGlobal("fetch",vi.fn(async(input:URL)=>{
    const requested=new URL(input);expect(requested.hostname).toBe("api.crossref.org");
    const dois=requested.searchParams.get("filter")!.split(",").map(s=>s.slice(4));
    requests.push(dois);
    return new Response(JSON.stringify({status:"ok","message-type":"work-list",message:{items:[
      {DOI:doi,title:["Synthetic Gemini study"],"updated-by":[{DOI:notice,type:"correction",updated:{"date-parts":[[2026,12,1]]}}]}
    ]}}));
  }));
  try {
    const service=new PublicationNotices({one:async()=>{throw new Error("unexpected single request");},
      batch:(ids,ms)=>checkCrossrefPublicationIntegrityBatch(ids,{mailto:"notice-fixture@example.test"},ms)},new AtlasSourceCheckCache());
    const result=await finalizeGeminiResearch(input,binding,now+1000,false,false,service);
    expect(requests).toEqual([[doi]]);
    expect(result.structuredContent?.publication_notice_guidance).toContain(notice);
    expect(result.structuredContent?.publication_notice_guidance).toContain("not confirmed");
    expect(JSON.stringify(result.content)).toContain(notice);
    expect(result.structuredContent?.status).toEqual(original.structuredContent?.status);
    expect(result.structuredContent?.problems).toEqual(original.structuredContent?.problems);
    expect(result.structuredContent?.relay).toEqual(original.structuredContent?.relay);
  } finally {vi.unstubAllGlobals();}
});

it("W192 sends PubMed-only publication marks in Gemini's verified final check without repeating a record fetch",async()=>{
  const {PublicationNotices}=await import("../apps/research-mcp/src/publication-notices.js");
  const {PubmedNoticeIndex}=await import("@askrigor/sources");
  const run=session(), receipt=run.sign("fetch_pubmed_record",abstract);
  const input={answer_draft:draft,run:run.token,receipts:[receipt],
    key_sources:[{id:`PMID:${pmid}`,url,depth:"abstract" as const,quote}],sections:[]};
  const original=await finalizeGeminiResearch(input,binding,now+1000);
  const index=new PubmedNoticeIndex(), notice="10.88888/notice-gemini";
  index.remember({pmid,doi,publicationTypes:["Journal Article"],
    links:[{refType:"RetractedandRepublishedFrom",doi:notice}]});
  const lookup=vi.fn(async()=>new Map());
  const service=new PublicationNotices(undefined,undefined,2000,{record:key=>index.read(key),lookup});
  const result=await finalizeGeminiResearch(input,binding,now+1000,false,false,service);
  expect(lookup).not.toHaveBeenCalled();
  expect(result.structuredContent?.publication_notice_guidance).toContain(notice);
  expect(result.structuredContent?.publication_notice_guidance).toContain("free copies can still be the old text");
  expect(JSON.stringify(result.content)).toContain(notice);
  expect(result.structuredContent?.status).toEqual(original.structuredContent?.status);
  expect(result.structuredContent?.problems).toEqual(original.structuredContent?.problems);
  expect(result.structuredContent?.relay).toEqual(original.structuredContent?.relay);
});

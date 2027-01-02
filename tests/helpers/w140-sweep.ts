import { readFile } from "node:fs/promises";

const FIXTURES = new URL("../fixtures/", import.meta.url);
const fixture = (path: string) => readFile(new URL(path, FIXTURES), "utf8");
const HANDLE = `aft1_${"A".repeat(32)}`;
export const SWEEP_ARGUMENTS: Readonly<Record<string, Record<string, unknown>>> = {
  get_protocol_manifest: { protocol: "hrp" },
  load_protocol: { protocol: "universal", section: "core" },
  verify_protocol_integrity: { protocol: "universal" },
  search_pubmed: { query: "example intervention[Title/Abstract]", page_size: 2 },
  fetch_pubmed_record: { pmid: "40123456" },
  search_europe_pmc: { query: "example intervention" },
  acquire_open_full_text: { doi: "10.1234/recorded.example" },
  continue_open_full_text: { document_handle: HANDLE },
  validate_study_method_audit: { document_handle: HANDLE, audit: {} },
  validate_review_method_audit: { document_handle: HANDLE, audit: {} },
  search_clinical_trials: { query: "example" },
  fetch_clinical_trial: { nct_id: "NCT01234567" },
  resolve_doi: { doi_or_citation: "10.1234/recorded.example" },
  check_retraction_status: { doi: "10.1234/recorded.example" },
  search_youtube: { query: "example" },
  get_youtube_video: { video_id_or_url: "XpZHKGGCK-o" },
  get_youtube_comments: { video_id_or_url: "XpZHKGGCK-o" },
  search_youtube_comments: { video_id_or_url: "XpZHKGGCK-o", query: "worked" },
  audit_youtube_community: { research_question: "Synthetic question", searches: [{ direction: "general", query: "example" }] },
  survey_youtube_community: { research_question: "Synthetic question", searches: [{ direction: "general", query: "example" }] },
  audit_youtube_video_community: { video_id_or_url: "XpZHKGGCK-o" },
  get_research_frontier: { topic_key: "synthetic-topic" },
  search_research_frontiers: { query: "synthetic topic" },
  manage_research_access: { action: "inspect" },
  submit_research_contribution: { proposalKind: "RESEARCH_FRONTIER", privacyBoundary: {}, payload: {} },
  review_research_contribution: { action: "list_findings" },
  review_evidence_gap_submissions: { gap_slug: "prolactinoma-spontaneous-remission" },
  assess_treatment_landscape_coverage: {
    research_target: "Synthetic target", broad_treatment_choice: false, substantial_youtube_corpus: false,
    further_expansion_likely_to_improve_answer: false, receipts: [], treatment_classes: [], program_fingerprints: [],
    directional_searches: [],
  },
  scout_gemini_youtube_candidates: { research_target: "Adults with a synthetic condition", diagnosis_status: "confirmed" },
  extract_youtube_video_claims: { video: "XpZHKGGCK-o" },
  finalize_research: {
    receipts: [], community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome",
    not_relevant_reason: "Synthetic sweep.", treatment_choice: "not_compared", research_target: "Synthetic sweep",
    key_sources: [], answer_draft: "A synthetic answer.",
  },
  submit_lesson_candidate: { category: "missing_sources" },
  save_research_findings: { findings_card: {}, finalization_receipt: "synthetic", user_consent: "yes_to_this_save" },
  read_forum_thread: { url: "https://forum.example.test/t/synthetic-thread/1" },
  search_reddit_threads: { query: "synthetic remedy" },
};

export async function sweepFetch(input: RequestInfo | URL): Promise<Response> {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.pathname.endsWith("/esearch.fcgi")) return new Response(await fixture("pubmed/esearch-page-1.json"), { status: 200 });
  if (url.pathname.endsWith("/efetch.fcgi")) return new Response(await fixture("pubmed/efetch-record.xml"), { status: 200 });
  if (url.hostname === "www.ebi.ac.uk" && url.pathname.endsWith("/search")) {
    return new Response(await fixture("europe-pmc/search-page-1.json"), { status: 200 });
  }
  if (url.hostname === "clinicaltrials.gov") {
    const file = url.pathname.endsWith("/version") ? "version.json"
      : url.pathname.endsWith("/NCT01234567") ? "study-NCT01234567.json" : "search-page-1.json";
    return new Response(await fixture(`clinical-trials/${file}`), { status: 200 });
  }
  if (url.hostname === "api.crossref.org") {
    return new Response(await fixture(url.pathname === "/works" ? "crossref/citation-candidates.json" : "crossref/work-no-marker.json"),
      { status: 200 });
  }
  return new Response("Not found", { status: 404 });
}

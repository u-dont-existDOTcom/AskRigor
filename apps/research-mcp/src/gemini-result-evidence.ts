import { researchReceiptSecretFromEnv, verifyResearchReceipt } from "./research-receipts.js";
import { visualDepth } from "./actions/visual-audit.js";
import { evidenceDigest, type GeminiRunTool, type ResultEvidence, type SourceDepth, type SourceEvidence } from "./gemini-run-receipts.js";
import { sourceIdentifier, sourceUrl, sourceUrlDigest } from "./gemini-source-identity.js";
import { youtubeCommunityAuditOutputSchema } from "./youtube-community-audit.js";

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields => value !== null && typeof value === "object" && !Array.isArray(value)
  ? value as Fields : {};
const rows = (value: unknown): Fields[] => Array.isArray(value) ? value.map(fields) : [];
const text = (value: unknown): string | undefined => typeof value === "string" && value.trim() !== "" ? value : undefined;
const integer = (value: unknown): number | undefined => typeof value === "number" && Number.isSafeInteger(value) && value >= 0
  ? value : undefined;
const scopedId = (scheme: string, value: unknown): string | undefined => {
  const id = text(value);
  return id === undefined ? undefined : `${scheme}:${id}`;
};

function source(depth: SourceDepth, identities: unknown[], addresses: unknown[] = []): SourceEvidence[] {
  const ids = [...new Set(identities.map(sourceIdentifier).filter((id) => id !== undefined))];
  const urls = [...new Set(addresses.map(sourceUrl).filter((url) => url !== undefined).map(sourceUrlDigest))];
  return ids.length === 0 && urls.length === 0 ? [] : [{ ids, urls, depth }];
}

function paper(depth: SourceDepth, record: Fields, urls?: unknown[]): SourceEvidence[] {
  return source(depth, [record.doi, record.pmid, record.pmcid, scopedId("pii", record.pii), record.primary_identifier], urls);
}

function journalResult(record: Fields, openAlex: boolean): SourceEvidence[] {
  const depth = text(record.abstractText) === undefined ? "lead" : record.abstract_cut === true ? "metadata" : "abstract";
  const ids = openAlex ? [record.id] : [scopedId(String(record.source), record.id)];
  return source(depth, [record.doi, record.pmid, record.pmcid, scopedId("pii", record.pii), ...ids], openAlex ? [record.oa_url] : []);
}

function video(depth: SourceDepth, record: Fields): SourceEvidence[] {
  return source(depth, [scopedId("youtube", record.video_id)], [record.url]);
}

function comments(videoId: unknown, records: Fields[]): SourceEvidence[] {
  if (typeof videoId !== "string" || !/^[\w-]{11}$/u.test(videoId)) return [];
  return records.flatMap((record) => {
    const commentId = text(record.comment_id ?? record.id);
    if (commentId === undefined || text(record.text) === undefined) return [];
    const url = new URL("https://www.youtube.com/watch");
    url.searchParams.set("v", videoId);
    url.searchParams.set("lc", commentId);
    return source("partial", [`youtube-comment:${commentId}`], [url.href]);
  });
}

function fullTextResult(tool: GeminiRunTool, body: Fields, visualEvidence: boolean): ResultEvidence {
  const coverage = fields(body.coverage_receipt);
  const handle = text(coverage.document_handle);
  const hash = text(coverage.source_content_sha256);
  const failed = rows(body.discovery_attempts).some(({ result }) => result === "error" || result === "fetch_blocked");
  if (handle === undefined || hash === undefined) return { failed };
  const document = evidenceDigest(JSON.stringify([handle, hash]));
  if (tool === "validate_study_method_audit" || tool === "validate_review_method_audit") {
    if (!visualEvidence) return coverage.audit_validated === true && coverage.full_text_read_to_exhaustion === true &&
      (body.status === "source_linked_study_audit_validated" || body.status === "source_linked_review_audit_validated")
      ? { fullText: { document, audited: true } } : {};
    if (coverage.audit_validated !== true || coverage.full_text_read_to_exhaustion !== true) return {};
    if (tool === "validate_review_method_audit") return body.status === "source_linked_review_audit_validated"
      ? { fullText: { document, audited: true } } : {};
    const secret = researchReceiptSecretFromEnv();
    if (body.status !== "source_linked_study_audit_validated" || !secret || typeof body.research_receipt !== "string") return {};
    // Bind the slim receipt to the same server-issued audit before the ordinary token is removed.
    const proof = verifyResearchReceipt(body.research_receipt,{secret});
    if (!proof.ok || proof.kind !== "study_audit" || proof.claims.handle !== handle || visualDepth([proof]).missing) return {};
    const {vis,vref,vlim} = proof.claims;
    return { fullText: { document, audited:true, visual:{vis:String(vis),vref:String(vref),vlim:text(vlim) ?? ""} } };
  }
  const end = integer(coverage.source_segments_retrieved_cumulative);
  const total = integer(coverage.source_segment_count);
  const blocks = rows(body.blocks).length;
  const origin = fields(body.source);
  if (body.status !== "full_text_available" || end === undefined || total === undefined || blocks === 0 ||
      end < blocks || end > total || origin.content_sha256 !== hash ||
      (tool === "acquire_open_full_text" ? end !== blocks : end === blocks)) return {};
  const external = origin.provider === "client_supplied";
  return {
    sources: paper("partial", origin, external ? [] : [origin.canonical_url]),
    fullText: { document, range: [end - blocks, end], exhausted: coverage.exhausted === true && end === total, external },
    ...(failed ? { failed: true } : {}),
  };
}

const READ_ACCESS = new Set(["complete", "api_visible_complete", "partial", "metadata_only", "abstract_only"]);
const readResult = (value: unknown): boolean => typeof value === "string" && READ_ACCESS.has(value);

/** Project only provider-returned source facts and the server's own coverage fields, never request-supplied sources. */
export function geminiResultEvidence(tool: GeminiRunTool, input: Fields, body: Fields, refused: boolean, visualEvidence = false): ResultEvidence {
  if (refused) return { failed: true };
  const record = fields(body.data);
  switch (tool) {
    case "load_protocol": {
      // Retain only names in the server's resolved plan. Never copy the client
      // request into evidence. Only the page callback supplies actual ranges.
      const plannedSections = rows(body.loads).flatMap((load) => text(load.section)?.split(",") ?? []);
      return plannedSections.length ? { plannedSections } : {};
    }
    case "acquire_open_full_text":
    case "continue_open_full_text":
    case "validate_study_method_audit":
    case "validate_review_method_audit":
      return fullTextResult(tool, body, visualEvidence);
    case "audit_youtube_video_community": {
      const audit = fields(body.receipt);
      const previous = text(input.continuation_token);
      const next = text(body.continuation_token);
      return {
        sources: [
          ...(readResult(body.metadata_access_status) ? video("metadata", body) : []),
          ...comments(body.video_id, rows(fields(body.sample).comments)),
        ],
        commentAudit: {
          ...(previous === undefined ? {} : { from: evidenceDigest(previous) }),
          ...(next === undefined ? {} : { next: evidenceDigest(next) }),
          complete: next === undefined && audit.video_comments_lock === "pass" &&
            audit.chain_started_at_first_page === true && audit.top_level_pagination_exhausted === true &&
            audit.replies_reconciled === true,
        },
      };
    }
    case "audit_youtube_community": {
      const audit = fields(body.receipt);
      const state = youtubeCommunityAuditOutputSchema.shape.receipt.shape.completion_state.safeParse(audit.comment_retrieval_state);
      return {
        sources: rows(body.videos).flatMap((entry) => {
          const metadata = fields(entry.metadata);
          return [
            ...(entry.metadata_access_status === "api_visible_complete" && metadata.video_id === entry.video_id
              ? video("metadata", metadata) : []),
            ...comments(entry.video_id, rows(fields(entry.sample).comments)),
          ];
        }),
        commentAudit: {
          complete: state.data === "api_visible_complete" && audit.youtube_comments_lock === "pass",
          ...(state.success ? { state: state.data } : {}),
        },
      };
    }
    case "search_europe_pmc": {
      const fallback = fields(body.pubmed_search_instead);
      return {
        sources: readResult(body.access_status)
          ? rows(body.data).flatMap((entry) => journalResult(entry, body.provider === "openalex"))
          : readResult(fallback.access_status) ? rows(fallback.data).flatMap((entry) => paper("lead", entry)) : [],
        ...(!readResult(body.access_status) ? { failed: true } : {}),
      };
    }
    default:
      if (!readResult(body.access_status)) return { failed: true };
  }
  switch (tool) {
    case "search_pubmed": return { sources: rows(body.data).flatMap((entry) => paper("lead", entry)) };
    case "fetch_pubmed_record": return { sources: paper(text(record.abstract) === undefined ? "metadata" : "abstract", record) };
    case "search_clinical_trials": return { sources: rows(body.data).flatMap((entry) => source("lead", [entry.nct_id])) };
    case "fetch_clinical_trial": return { sources: source("metadata", [record.nct_id]) };
    case "resolve_doi": return { sources: rows(record.candidates).flatMap((entry) =>
      paper(entry.doi === record.resolved_doi ? "metadata" : "lead", entry, [entry.landing_url])) };
    // A checked caller's list (owner answer 456 1a) is marked: its videos are leads, but its searches are the caller's,
    // so the slim check gives it no discovery credit of its own (Codex's second review of 2 Dec 2026).
    case "search_youtube": return { sources: rows(body.data).flatMap((entry) => video("lead", entry)),
      ...(body.candidate_list !== undefined && body.candidate_list !== null ? { callerList: true } : {}) };
    case "get_youtube_video": return { sources: video("metadata", record) };
    case "get_youtube_comments":
    case "search_youtube_comments": {
      const url = sourceUrl(fields(body.source_identity).canonical_url);
      return { sources: comments(url?.searchParams.get("v"), rows(record.comments)) };
    }
    case "survey_youtube_community": return { sources: rows(body.candidates).flatMap((entry) => video("lead", entry)) };
  }
}

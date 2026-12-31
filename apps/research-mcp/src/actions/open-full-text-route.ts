import { createHash } from "node:crypto";

import {
  acquireOpenFullText,
  FULL_TEXT_PAGE_MS,
  requestTableFigures, tableFigureRequestsSchema, requestStudyChecks, studyCheckInput, studyCheckOutput,
  publicBasisSchema,
  type AcquireOpenFullTextRuntime,
  acquisitionStateSchema, candidateUrlsSchema, candidateTextsSchema, fullTextCandidateSchema, publicCopySearchSchema, publicCopySearchResultSchema,
  type AcquireOpenFullTextInput,
  type AuditableDocumentBlock,
  type AuditableDocumentIndex,
  type OpenFullTextAcquisitionData,
  type UnpaywallConfig
} from "@askrigor/sources";
import type { ProtocolManifest } from "@askrigor/protocol";
import { z } from "zod";

import { RESEARCH_ACTION_RESPONSE_MAX_BYTES, postedResultsModeFromEnv } from "../config.js";
import { postedTrialActionPage } from "../posted-trial-guidance.js";
import { noteAdmittedDocument } from "../research-error-log-attempts.js";
import {
  reviewMethodAuditReceiptSchema,
  reviewMethodAuditPublishedSubmissionSchema,
  reviewMethodAuditSubmissionSchema,
  validateReviewMethodAudit
} from "./review-method-audit.js";
import {
  studyMethodAuditExternalReceiptSchema,
  studyMethodAuditExternalSubmissionSchema,
  studyMethodAuditReceiptSchema,
  studyMethodAuditPublishedSubmissionSchema,
  studyMethodAuditSubmissionSchema,
  validateStudyMethodAudit,
  validateStudyMethodAuditWithExternalEvidence,
  type StudyMethodAuditExternalSubmission
} from "./study-method-audit.js";
import {
  studyExternalEvidenceAuditOutputSchema,
  studyExternalEvidenceProtocolTupleSchema,
  type StudyExternalEvidenceAuditOutput,
  type StudyExternalEvidenceProtocolTuple
} from "./study-external-evidence.js";
import {
  createOpenFullTextHandleStore,
  OpenFullTextHandleError,
  type OpenFullTextHandleState,
  type OpenFullTextHandleStore
} from "./open-full-text-handle-store.js";
import { verifyAuditSource } from "./audit-source.js";
import {
  tableHandleIndex, tableIndexPage, TABLE_FACTS_OUTPUT_SHAPE, type TableFactsHandleState
} from "./table-facts-delivery.js";
import {
  resolveStudyAuditReuse,
  studyAuditRepositoryReuseProjectionSchema,
  studyAuditReuseReasonSchema,
  type StudyAuditReuseReason,
  type StudyAuditReuseReader,
  type StudyAuditReuseResolution
} from "./study-audit-reuse.js";
import type { ActionRequestContext, ActionResult, ActionRoute } from "./types.js";

const SEGMENT_CHARACTERS = 10_000;
// Page budget in serialized characters: segment text plus each segment's
// metadata (ids, hashes, section path). Claude clients reject MCP results near
// 50,000 characters; a text-only 38,000 budget produced 52 KB pages on
// documents with many short blocks.
const RESPONSE_PAGE_CHARACTERS = 34_000;
const SEGMENT_METADATA_CHARACTERS = 200;
// The budget counts serialized UTF-8 bytes, which are never fewer than the characters, so a page stays inside both the
// clients' character limit and the action's 60,000-byte limit. Counting characters let a page of Chinese text reach
// 92 KB (Codex's review of #616): such a character takes three bytes.
function serializedSize(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), "utf8");
}
const handleSchema = z.string().regex(/^aft1_[A-Za-z0-9_-]{32}$/u);
// The published pattern takes "<" and ">" too since the research record's refresh (owner answer 484b, 10 Dec 2026), as
// runtimeActionDoiSchema does. An app that has not refreshed keeps the older pattern, so the runtime form, the
// percent-escaped reading and later_inputs.doi stay.
const actionDoiSchema = z.string().trim().max(2_048).regex(
  /^(?:[Hh][Tt][Tt][Pp][Ss]?:\/\/(?:[Dd][Xx]\.)?[Dd][Oo][Ii]\.[Oo][Rr][Gg]\/)?10\.\d{4,9}\/[!#$%&'*+\-._;()/:<>A-Za-z0-9]+$/u
);
export const acquireOpenFullTextActionInputSchema = z.object({
  doi: actionDoiSchema.optional(),
  pmcid: z.string().trim().regex(/^[Pp][Mm][Cc][1-9]\d{0,15}$/u).optional(),
  pmid: z.string().trim().regex(/^[1-9]\d{0,15}$/u).optional(),
  candidate_urls: candidateUrlsSchema.optional(),
  candidate_texts: candidateTextsSchema.optional(),
  public_copy_search: publicCopySearchSchema.optional()
}).strict();
/**
 * The doi a call may give at runtime: the older published pattern with "<" and ">" too, which older SICI-form DOIs carry
 * (the owner regressions on #412's build, judged 6 Nov 2026: a Wiley DOI was refused at the schema). The published
 * pattern is the same since the research record's refresh; an app holding the older list still sends such a DOI
 * percent-escaped ("%3C" for "<"), which is read as its characters, or in later_inputs (later-inputs.ts).
 */
export const runtimeActionDoiSchema = z.string().trim().max(2_048).regex(
  /^(?:[Hh][Tt][Tt][Pp][Ss]?:\/\/(?:[Dd][Xx]\.)?[Dd][Oo][Ii]\.[Oo][Rr][Gg]\/)?10\.\d{4,9}\/[!#$%&'*+\-._;()/:<>A-Za-z0-9]+$/u
);
/** acquire_open_full_text's input as it is checked when it runs: its published form, with runtimeActionDoiSchema. */
export const acquireOpenFullTextRuntimeInputSchema = acquireOpenFullTextActionInputSchema.extend({
  table_figures: tableFigureRequestsSchema,
  doi: runtimeActionDoiSchema.optional()
});
export const continueOpenFullTextActionInputSchema = z.object({
  document_handle: handleSchema
}).strict();
const continueOpenFullTextRuntimeInputSchema = continueOpenFullTextActionInputSchema.extend({
  table_figures: tableFigureRequestsSchema,
  study_checks: studyCheckInput.optional()
});
const blockSegmentSchema = z.object({
  block_id: z.string().regex(/^(?:jats|pdf|direct)_[0-9]{6}_[a-f0-9]{12}$/u),
  segment_number: z.number().int().positive(),
  segment_count: z.number().int().positive(),
  kind: z.string(),
  section_path: z.array(z.string()),
  page_number: z.number().int().positive().optional(),
  text: z.string().min(1).max(SEGMENT_CHARACTERS),
  source_block_text_sha256: z.string().regex(/^[a-f0-9]{64}$/u)
}).strict();
const sourceSchema = z.object({
  provider: z.enum(["europe_pmc", "ncbi_pmc", "unpaywall_open_location", "direct_candidate", "client_supplied", "owner_library"]),
  retrieval_provider: z.literal("owner_library").optional(),
  public_basis: publicBasisSchema.optional(),
  primary_identifier: z.string(),
  canonical_url: z.string().url(),
  pmcid: z.string().optional(),
  pmid: z.string().optional(),
  doi: z.string().optional(),
  title: z.string().optional(),
  version: z.string().optional(),
  format: z.enum(["jats_xml", "pdf_text", "html_text", "plain_text"]),
  content_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  document_completeness: z.literal("full_text_with_body"),
  identity_verification: z.enum(["pmcid_exact", "doi_exact", "pii_exact", "title_match"])
}).strict();
const discoveryAttemptSchema = z.object({
  route: z.enum(["europe_pmc", "ncbi_pmc", "unpaywall", "candidate", "owner_library"]),
  result: z.enum(["indexed", "not_found", "inaccessible", "fetch_blocked", "error", "partial_text", "abstract_only", "identity_mismatch", "not_public", "cancelled"]),
  identifier: z.string().optional(),
  http_status: z.number().int().optional(),
  failure_kind: z.enum(["timeout", "network"]).optional(),
  retryable: z.boolean().optional()
}).strict();
const coverageSchema = z.object({
  document_handle: handleSchema,
  source_content_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  source_block_count: z.number().int().positive(),
  source_segment_count: z.number().int().positive(),
  source_segments_retrieved_cumulative: z.number().int().nonnegative(),
  exhausted: z.boolean(),
  method_audit_required: z.literal(true),
  synthesis_lock: z.enum(["pass", "fail"])
}).strict();
export const availableOpenFullTextActionOutputSchema = z.object({
  status: z.literal("full_text_available"),
  requested_doi: z.string().optional(),
  requested_pmcid: z.string().optional(),
  requested_pmid: z.string().optional(),
  discovery_attempts: z.array(discoveryAttemptSchema),
  acquisition_state: acquisitionStateSchema.optional(),
  public_copy_search: publicCopySearchResultSchema.optional(),
  candidates: z.array(fullTextCandidateSchema).max(7).optional(),
  source: sourceSchema,
  blocks: z.array(blockSegmentSchema).min(1),
  coverage_receipt: coverageSchema,
  repository_study_audit: studyAuditRepositoryReuseProjectionSchema.optional()
}).strict();
export const openFullTextLeadActionOutputSchema = z.object({
  status: z.literal("possibly_useful_lead"),
  requested_doi: z.string().optional(),
  requested_pmcid: z.string().optional(),
  requested_pmid: z.string().optional(),
  discovery_attempts: z.array(discoveryAttemptSchema),
  acquisition_state: acquisitionStateSchema.optional(),
  public_copy_search: publicCopySearchResultSchema.optional(),
  candidates: z.array(fullTextCandidateSchema).max(7).optional(),
  access_boundary: z.string(),
  unseen_content_used_as_evidence: z.literal(false)
}).strict();
export const openFullTextActionOutputSchema = z.union([
  availableOpenFullTextActionOutputSchema.extend({ access_boundary: z.string().optional() }),
  openFullTextLeadActionOutputSchema
]);
// W48: what a call is checked against when it runs. The published schemas above stay as they are; only a handle
// acquired with the table-facts switch holding carries the runtime-only table_facts field (table-facts-delivery.ts).
export const availableOpenFullTextRuntimeOutputSchema = availableOpenFullTextActionOutputSchema.extend({ ...TABLE_FACTS_OUTPUT_SHAPE, trial_results_guidance: z.string().optional() });
const leadRuntimeOutputSchema = openFullTextLeadActionOutputSchema.extend({table_figures: TABLE_FACTS_OUTPUT_SHAPE.table_figures});
export const openFullTextRuntimeOutputSchema = z.union([
  availableOpenFullTextActionOutputSchema.extend({ access_boundary: z.string().optional(), ...TABLE_FACTS_OUTPUT_SHAPE, trial_results_guidance: z.string().optional() }),
  leadRuntimeOutputSchema
]);
export const openFullTextMcpOutputSchema = z.object({
  status: z.enum(["full_text_available", "possibly_useful_lead"]),
  requested_doi: z.string().optional(),
  requested_pmcid: z.string().optional(),
  requested_pmid: z.string().optional(),
  discovery_attempts: z.array(discoveryAttemptSchema),
  acquisition_state: acquisitionStateSchema.optional(),
  public_copy_search: publicCopySearchResultSchema.optional(),
  candidates: z.array(fullTextCandidateSchema).max(7).optional(),
  source: sourceSchema.optional(),
  blocks: z.array(blockSegmentSchema).optional(),
  coverage_receipt: coverageSchema.optional(),
  repository_study_audit: studyAuditRepositoryReuseProjectionSchema.optional(),
  access_boundary: z.string().optional(),
  unseen_content_used_as_evidence: z.literal(false).optional()
}).strict();
const auditCoverageSchema = z.object({
  document_handle: handleSchema,
  full_text_read_to_exhaustion: z.literal(true),
  source_content_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  audit_validated: z.literal(true),
  synthesis_use: z.literal("bounded_by_validated_claim_capabilities")
}).strict();
export const noticeMethodAuditSubmissionSchema = z.object({
  source_primary_identifier: z.string().trim().min(1).max(2_048),
  source_content_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  notice_type: z.enum([
    "retraction",
    "withdrawal",
    "expression_of_concern",
    "correction",
    "update",
    "reinstatement",
    "other"
  ]),
  affected_source_identity: z.string().trim().min(1).max(2_048),
  plain_language_finding: z.string().trim().min(1).max(2_000),
  evidence_block_ids: z.array(z.string().regex(/^(?:jats|pdf|direct)_[0-9]{6}_[a-f0-9]{12}$/u)).min(1).max(100),
  possible_decision_impact: z.enum([
    "detail_only",
    "confidence_changing",
    "ranking_changing",
    "potentially_conclusion_changing",
    "unknown"
  ]),
  unresolved_fields: z.array(z.string().trim().min(1).max(500)).max(30)
}).strict();
export const noticeMethodAuditReceiptSchema = noticeMethodAuditSubmissionSchema.extend({
  receipt_name: z.literal("askrigor_publication_notice_audit"),
  receipt_version: z.literal("1.0"),
  source_block_count: z.number().int().positive(),
  cited_source_block_count: z.number().int().positive(),
  audit_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  source_linkage_validated: z.literal(true),
  semantic_truth_not_certified: z.literal(true)
}).strict();
export const noticeMethodAuditOutputSchema = z.object({
  status: z.literal("source_linked_publication_notice_audit_validated"),
  audit_receipt: noticeMethodAuditReceiptSchema,
  coverage_receipt: auditCoverageSchema
}).strict();
export const studyMethodExternalAuditOutputSchema = z.object({
  status: z.literal("source_and_external_linked_study_audit_validated"),
  audit_receipt: studyMethodAuditExternalReceiptSchema,
  coverage_receipt: auditCoverageSchema
}).strict();
export const freshStudyMethodAuditActionInputSchema = z.object({
  document_handle: handleSchema,
  audit: studyMethodAuditSubmissionSchema
}).strict();
export const repositoryStudyMethodAuditActionInputSchema = z.object({
  document_handle: handleSchema,
  repository_analysis_version_id: z.uuid()
}).strict();
export const studyMethodAuditActionInputSchema = z.object({
  document_handle: handleSchema,
  audit: studyMethodAuditSubmissionSchema.optional(),
  repository_analysis_version_id: z.uuid().optional()
}).strict().superRefine((value, context) => {
  if ((value.audit === undefined) === (value.repository_analysis_version_id === undefined)) {
    context.addIssue({
      code: "custom",
      message: "supply exactly one of audit or repository_analysis_version_id"
    });
  }
});
export const reviewMethodAuditActionInputSchema = z.object({
  document_handle: handleSchema,
  audit: reviewMethodAuditSubmissionSchema
}).strict();
export const studyMethodAuditPublishedActionInputSchema = studyMethodAuditActionInputSchema.safeExtend({
  audit: studyMethodAuditPublishedSubmissionSchema.optional()
});
export const studyMethodAuditActionOutputSchema = z.object({
  status: z.literal("source_linked_study_audit_validated"),
  audit_receipt: studyMethodAuditReceiptSchema,
  coverage_receipt: auditCoverageSchema
}).strict();
const repositoryStudyAuditReuseReceiptSchema = z.object({
  repository_analysis_version_id: z.uuid(),
  source_content_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  audit_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  protocol_sha256s: z.array(z.string().regex(/^[a-f0-9]{64}$/u)).min(1),
  freshness_state: z.literal("current"),
  impact_state: z.literal("complete"),
  compatibility_revalidated: z.literal(true),
  semantic_truth_not_certified: z.literal(true)
}).strict();
export const reusedStudyMethodAuditActionOutputSchema = studyMethodAuditActionOutputSchema.extend({
  repository_reuse_receipt: repositoryStudyAuditReuseReceiptSchema
}).strict();
const freshStudyAuditCoverageSchema = z.object({
  document_handle: handleSchema,
  full_text_read_to_exhaustion: z.literal(true),
  source_content_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  audit_validated: z.literal(false),
  synthesis_use: z.literal("fresh_study_audit_required")
}).strict();
export const freshStudyMethodAuditRequiredOutputSchema = z.object({
  status: z.literal("fresh_study_audit_required"),
  reason: studyAuditReuseReasonSchema,
  next_capability: z.literal("validate_study_method_audit_with_fresh_audit"),
  coverage_receipt: freshStudyAuditCoverageSchema
}).strict();
export const studyMethodAuditRouteOutputSchema = z.object({
  status: z.enum([
    "source_linked_study_audit_validated",
    "fresh_study_audit_required"
  ]),
  audit_receipt: studyMethodAuditReceiptSchema.optional(),
  coverage_receipt: z.union([auditCoverageSchema, freshStudyAuditCoverageSchema]),
  repository_reuse_receipt: repositoryStudyAuditReuseReceiptSchema.optional(),
  reason: studyAuditReuseReasonSchema.optional(),
  next_capability: z.literal("validate_study_method_audit_with_fresh_audit").optional()
}).strict().superRefine((value, context) => {
  if (value.status === "source_linked_study_audit_validated") {
    if (value.audit_receipt === undefined || value.reason !== undefined || value.next_capability !== undefined) {
      context.addIssue({ code: "custom", message: "a validated audit requires its receipt and no fresh-audit boundary" });
    }
    return;
  }
  if (
    value.audit_receipt !== undefined || value.repository_reuse_receipt !== undefined ||
    value.reason === undefined || value.next_capability === undefined ||
    value.coverage_receipt.audit_validated !== false
  ) {
    context.addIssue({ code: "custom", message: "a fresh-audit boundary requires its reason and next capability" });
  }
});
const { publication_integrity_assessments: _runtimeIntegrityAssessments, analysis_decision_map: _runtimeMap,
  ...publishedAuditReceiptShape } =
  studyMethodAuditReceiptSchema.shape;
export const studyMethodAuditPublishedRouteOutputSchema = studyMethodAuditRouteOutputSchema.safeExtend({
  audit_receipt: z.object(publishedAuditReceiptShape).strict().extend({
    reported_figures: studyMethodAuditPublishedSubmissionSchema.shape.reported_figures
  }).optional()
});
export const reviewMethodAuditActionOutputSchema = z.object({
  status: z.literal("source_linked_review_audit_validated"),
  audit_receipt: reviewMethodAuditReceiptSchema,
  coverage_receipt: auditCoverageSchema
}).strict();
// Keep map fields out of the wire catalog, including nested receipt schemas.
export const reviewMethodAuditPublishedActionInputSchema = z.object({
  document_handle: handleSchema,
  audit: reviewMethodAuditPublishedSubmissionSchema
}).strict();
const { review_decision_map: _reviewMap, ...publishedReviewReceiptShape } = reviewMethodAuditReceiptSchema.shape;
export const reviewMethodAuditPublishedActionOutputSchema = reviewMethodAuditActionOutputSchema.extend({
  audit_receipt: z.object(publishedReviewReceiptShape).strict()
});
export const openFullTextActionErrorSchema = z.object({
  error: z.object({
    code: z.enum([
      "action_input_invalid",
      "open_full_text_handle_invalid_or_expired",
      "open_full_text_not_fully_read"
    ]),
    retryable: z.literal(false)
  }).strict()
}).strict();

export interface CreateOpenFullTextActionRoutesOptions {
  /** Internal MCP route leaves the pointer to its final delivery wrapper. */
  postedResultsPointer?: false;
  store?: OpenFullTextHandleStore;
  acquireRuntime?: AcquireOpenFullTextRuntime;
  acquire?: (
    input: AcquireOpenFullTextInput,
    config: UnpaywallConfig | undefined,
    runtime?: AcquireOpenFullTextRuntime
  ) => ReturnType<typeof acquireOpenFullText>;
  unpaywallConfig?: UnpaywallConfig;
  /**
   * W48: whether the table-facts switch is not off now. Continuation carries a handle's planned table facts only while
   * it is; otherwise the rest of the document is paged as today. Left out, it is off.
   */
  tableFactsSwitchOn?: () => boolean;
  // Server-only. Both the issuing and continuing calls must be eligible.
  studyChecksEnabled?: boolean;
  studyAuditReuse?: {
    reader: StudyAuditReuseReader;
    currentProtocolManifests: () => Promise<ProtocolManifest[]>;
  };
}

export interface OpenFullTextExecutor {
  readAuditMaterial?(documentHandle: string): AuditableDocumentIndex;
  acquire(
    input: z.output<typeof acquireOpenFullTextRuntimeInputSchema>,
    runtime?: AcquireOpenFullTextRuntime
  ): Promise<z.output<typeof openFullTextRuntimeOutputSchema>>;
  continue(
    input: z.output<typeof continueOpenFullTextRuntimeInputSchema>
  ): Promise<z.output<typeof availableOpenFullTextRuntimeOutputSchema>>;
  validateStudyAudit(
    input: z.output<typeof freshStudyMethodAuditActionInputSchema>
  ): Promise<z.output<typeof studyMethodAuditActionOutputSchema>>;
  reuseStudyAudit(
    input: z.output<typeof repositoryStudyMethodAuditActionInputSchema>
  ): Promise<z.output<typeof reusedStudyMethodAuditActionOutputSchema> |
    z.output<typeof freshStudyMethodAuditRequiredOutputSchema>>;
  validateReviewAudit(
    input: z.output<typeof reviewMethodAuditActionInputSchema>
  ): Promise<z.output<typeof reviewMethodAuditActionOutputSchema>>;
  validateNoticeAudit(input: {
    document_handle: string;
    audit: z.input<typeof noticeMethodAuditSubmissionSchema>;
  }): Promise<z.output<typeof noticeMethodAuditOutputSchema>>;
  validateExternalStudyAudit(input: {
    document_handle: string;
    audit: StudyMethodAuditExternalSubmission;
    external_audit: StudyExternalEvidenceAuditOutput;
    expected: {
      session_id: string;
      protocol_identities: StudyExternalEvidenceProtocolTuple;
    };
    receipt_secret: string;
  }): Promise<z.output<typeof studyMethodExternalAuditOutputSchema>>;
}

const DEFAULT_OPEN_FULL_TEXT_HANDLE_STORE = createOpenFullTextHandleStore();

/** MCP delivery records only the notice identities that actually fit on a page. */
export const openedDocumentNoticeKeys = (handle: string): ReadonlySet<string> =>
  DEFAULT_OPEN_FULL_TEXT_HANDLE_STORE.noticeKeys(handle);
export const markOpenedDocumentNotices = (handle: string, keys: readonly string[]): void =>
  DEFAULT_OPEN_FULL_TEXT_HANDLE_STORE.markNoticeKeys(handle, keys);

/**
 * Transport-independent implementation shared by the installed Action routes
 * and the server-owned research-session controller. Keeping one executor
 * prevents the controller from inventing a second pagination or audit path.
 */
export function createOpenFullTextExecutor(
  options: CreateOpenFullTextActionRoutesOptions = {}
): OpenFullTextExecutor {
  const store = options.store ?? DEFAULT_OPEN_FULL_TEXT_HANDLE_STORE;
  const acquire = options.acquire ?? acquireOpenFullText;
  const unpaywallConfig = options.unpaywallConfig ?? defaultUnpaywallConfig();

  const executor: OpenFullTextExecutor = {
    readAuditMaterial(documentHandle) {
      const parsedHandle = handleSchema.parse(documentHandle);
      const state = store.read(parsedHandle);
      if (!state.cursor.exhausted) throw new OpenFullTextNotReadError();
      return structuredClone(state.index);
    },
    async acquire(input, runtime) {
      const { table_figures: requests, ...parsed } = acquireOpenFullTextRuntimeInputSchema.parse(input);
      const result = await acquire(parsed, unpaywallConfig, runtime);
      const data = result.data as OpenFullTextAcquisitionData;
      const budget = runtime?.budget;
      const late = () => budget !== undefined && (budget.disconnected || budget.elapsed >= FULL_TEXT_PAGE_MS);
      const lateBoundary = () => {
        const pmcid = data.document_index?.source.pmcid ?? data.requested_pmcid;
        const beforePage = data.document_index === undefined ? "This call ended before a full text was delivered." :
          "A full text was found, but this call ended before the first reading page could be delivered.";
        if (data.document_index === undefined && data.access_boundary !== undefined) return beforePage + " " + data.access_boundary;
        return [beforePage, budget?.describe(), pmcid === undefined ? "" : "Read https://pmc.ncbi.nlm.nih.gov/articles/" +
          pmcid + "/ if accessible and pass public text as candidate_texts (retrieved_via client_search_index). AskRigor checks its identity and completeness; its server does not fetch that page.",
          data.public_copy_search?.status === "declared" ? "AskRigor did not run these queries: public_copy_search only records searches you report, so this result shows neither that a web search ran nor that no public copy exists." : ""].filter(Boolean).join(" ");
      };
      const lead = (timedOut = false) => leadRuntimeOutputSchema.parse({
          ...(requests ? {table_figures:requestTableFigures(undefined,requests)} : {}),
          status: "possibly_useful_lead",
          ...(data.requested_doi === undefined ? {} : { requested_doi: data.requested_doi }),
          ...(data.requested_pmcid === undefined
            ? {}
            : { requested_pmcid: data.requested_pmcid }),
          ...(data.requested_pmid === undefined ? {} : { requested_pmid: data.requested_pmid }),
          discovery_attempts: data.discovery_attempts,
          acquisition_state: timedOut ? "PROVIDER_UNAVAILABLE" : data.acquisition_state,
          public_copy_search: data.public_copy_search,
          candidates: data.candidates,
          access_boundary: timedOut ? lateBoundary() : data.access_boundary ??
            "No complete identity-verified open full text was available.",
          unseen_content_used_as_evidence: false
        });
      if (late() && data.document_index !== undefined) { budget!.pageNotDelivered = true; return lead(true); }
      if (result.access_status !== "complete" || data.document_index === undefined ||
          data.acquisition_state !== undefined && data.acquisition_state !== "FULL_TEXT_READABLE") return lead();
      const repositoryStudyAudit = parsed.doi === undefined || data.document_index.pdf_body_review === true ? undefined
        : budget === undefined ? await repositoryStudyAuditFor(data.document_index, parsed.doi)
          : await budget.run("Repository audit lookup", FULL_TEXT_PAGE_MS - 1_000, () => repositoryStudyAuditFor(data.document_index!, parsed.doi!)).catch(() => undefined);
      const bodyBoundary = data.document_index.pdf_body_review === true
        ? (data.access_boundary === undefined ? "" : data.access_boundary + " ") +
          (data.document_index.source.format === "pdf_text" ? "The verified PDF uses an unconventional section layout. Read the pages in order, then locate the authors’ " :
          "The verified client-supplied text uses an unconventional section layout. Read the text in order, then locate the authors’ ") +
          "own methods, findings, and interpretation in the Article body blocks. Cite those blocks for supported claims. " +
          "Report missing details in the audit and distinguish cited earlier work from this paper’s findings."
        : data.access_boundary;
      const version = data.document_index.source.version;
      // These are the exact version labels produced by the three paper-recovery paths.
      const journalWorkingCopy = version?.startsWith("Working paper ") === true;
      const namedVersion = version !== undefined && (version.startsWith("SSRN working paper (") ||
        version.startsWith("NBER working paper (") || version.startsWith("Original print (") || journalWorkingCopy);
      const versionBoundary = namedVersion
        ? "Version of the admitted copy: " + version + ". " +
          (data.document_index.source.provider === "client_supplied"
            ? "This is text supplied by the AI from its public search; AskRigor did not fetch this copy. "
            : "") +
          (journalWorkingCopy ? "Numbers can differ from the published article. " : "") +
          "Keep the audit tied to this version; do not describe it as a different edition."
        : undefined;
      const manuscriptBoundary = budget !== undefined && version !== undefined && /^(?:preprint|accepted manuscript|acceptedVersion|submittedVersion)$/iu.test(version)
        ? "Version of the admitted copy: " + version + ". Do not treat this as the published article; audit this version only." : undefined;
      const accessBoundary = [bodyBoundary, versionBoundary, manuscriptBoundary].filter(Boolean).join(" ") || undefined;
      const extraMetadataCharacters = serializedSize({
        source: data.document_index.source,
        discovery_attempts: data.discovery_attempts,
        candidates: data.candidates,
        public_copy_search: data.public_copy_search,
        repository_study_audit: repositoryStudyAudit?.projection,
        access_boundary: accessBoundary
      });
      const firstPageBudget = Math.max(1, RESPONSE_PAGE_CHARACTERS - extraMetadataCharacters);
      const tables = tableHandleIndex(data.table_facts, data.document_index.source.content_sha256);
      const { page, fields } = readingPage(data.document_index, initialCursor(), firstPageBudget, tables, requests, true);
      const advertisedVersionId = repositoryStudyAudit?.projection.status === "reusable"
        ? repositoryStudyAudit.projection.repository_analysis_version_id
        : undefined;
      if (late()) { budget!.pageNotDelivered = true; return lead(true); }
      const handle = store.issue(
        data.document_index,
        page.cursor,
        advertisedVersionId,
        tables,
        options.studyChecksEnabled
      );
      const output = availableOutput(data, data.document_index, handle, page, repositoryStudyAudit);
      noteAdmittedDocument(data.document_index);
      const withBoundary = accessBoundary === undefined ? output : { ...output, access_boundary: accessBoundary };
      return { ...withBoundary, ...fields };
    },
    async continue(input) {
      const { document_handle: parsedHandle, table_figures: requests, study_checks: checks } = continueOpenFullTextRuntimeInputSchema.parse(input);
      const state = store.claim(parsedHandle);
      try {
        const { table_facts: stored, ...source } = state;
        const tables = options.tableFactsSwitchOn?.() === true ? stored : undefined;
        if (checks) {
          // Do not expose handle state to a caller who is not currently eligible.
          if (!options.studyChecksEnabled) throw new OpenFullTextHandleError();
          if (!state.study_checks_enabled) throw new StudyChecksUnavailableForHandleError();
          if (!state.cursor.exhausted) throw new OpenFullTextNotReadError();
        }
        if (state.cursor.exhausted && !requests && !checks && !(tables && tables.table < tables.tables.length)) {
          throw new OpenFullTextAlreadyExhaustedError();
        }
        const { page, fields } = readingPage(state.index, state.cursor, RESPONSE_PAGE_CHARACTERS,
          tables, requests, false, checks ? requestStudyChecks(state.index, tables, checks) : undefined);
        store.replace(parsedHandle, { ...source, cursor: page.cursor, ...(tables ? { table_facts:tables } : {}) });
        const output = availableOutput({
          ...(state.index.source.doi === undefined ? {} : { requested_doi: state.index.source.doi }),
          ...(state.index.source.pmcid === undefined
            ? {}
            : { requested_pmcid: state.index.source.pmcid }),
          ...(state.index.source.pmid === undefined ? {} : { requested_pmid: state.index.source.pmid }),
          discovery_attempts: []
        }, state.index, parsedHandle, page);
        return { ...output, ...fields };
      } catch (error) {
        store.rollback(parsedHandle);
        throw error;
      }
    },
    async validateStudyAudit({ document_handle: handle, audit }) {
      const parsed = freshStudyMethodAuditActionInputSchema.parse({
        document_handle: handle,
        audit
      });
      const state = store.read(parsed.document_handle);
      if (!state.cursor.exhausted) throw new OpenFullTextNotReadError();
      const receipt = validateStudyMethodAudit(state.index, parsed.audit);
      return studyMethodAuditActionOutputSchema.parse({
        status: "source_linked_study_audit_validated",
        audit_receipt: receipt,
        coverage_receipt: auditCoverage(parsed.document_handle, state.index)
      });
    },
    async reuseStudyAudit({ document_handle: handle, repository_analysis_version_id: versionId }) {
      const parsed = repositoryStudyMethodAuditActionInputSchema.parse({
        document_handle: handle,
        repository_analysis_version_id: versionId
      });
      const state = store.read(parsed.document_handle);
      if (!state.cursor.exhausted) throw new OpenFullTextNotReadError();
      if (
        state.repository_analysis_version_id === undefined ||
        state.repository_analysis_version_id !== parsed.repository_analysis_version_id
      ) {
        return freshStudyMethodAuditRequiredOutputSchema.parse({
          status: "fresh_study_audit_required",
          reason: "candidate_missing",
          next_capability: "validate_study_method_audit_with_fresh_audit",
          coverage_receipt: freshAuditCoverage(parsed.document_handle, state.index)
        });
      }
      const resolution = state.index.source.doi === undefined
        ? unavailableStudyAuditReuse("source_incompatible")
        : await repositoryStudyAuditFor(
          state.index,
          state.index.source.doi,
          parsed.repository_analysis_version_id
        ) ?? unavailableStudyAuditReuse("repository_unavailable");
      if (resolution.projection.status !== "reusable" || resolution.audit === undefined) {
        return freshStudyMethodAuditRequiredOutputSchema.parse({
          status: "fresh_study_audit_required",
          reason: resolution.projection.status === "fresh_audit_required"
            ? resolution.projection.reason
            : "record_invalid",
          next_capability: "validate_study_method_audit_with_fresh_audit",
          coverage_receipt: freshAuditCoverage(parsed.document_handle, state.index)
        });
      }
      const receipt = validateStudyMethodAudit(state.index, resolution.audit);
      return reusedStudyMethodAuditActionOutputSchema.parse({
        status: "source_linked_study_audit_validated",
        audit_receipt: receipt,
        coverage_receipt: auditCoverage(parsed.document_handle, state.index),
        repository_reuse_receipt: {
          repository_analysis_version_id: resolution.projection.repository_analysis_version_id,
          source_content_sha256: resolution.projection.source_content_sha256,
          audit_sha256: receipt.audit_sha256,
          protocol_sha256s: resolution.projection.protocol_sha256s,
          freshness_state: "current",
          impact_state: "complete",
          compatibility_revalidated: true,
          semantic_truth_not_certified: true
        }
      });
    },
    async validateReviewAudit({ document_handle: handle, audit }) {
      const parsed = reviewMethodAuditActionInputSchema.parse({
        document_handle: handle,
        audit
      });
      const state = store.read(parsed.document_handle);
      if (!state.cursor.exhausted) throw new OpenFullTextNotReadError();
      const receipt = validateReviewMethodAudit(state.index, parsed.audit);
      return reviewMethodAuditActionOutputSchema.parse({
        status: "source_linked_review_audit_validated",
        audit_receipt: receipt,
        coverage_receipt: auditCoverage(parsed.document_handle, state.index)
      });
    },
    async validateNoticeAudit({ document_handle: documentHandle, audit }) {
      const parsedHandle = handleSchema.parse(documentHandle);
      const submission = noticeMethodAuditSubmissionSchema.parse(audit);
      const state = store.read(parsedHandle);
      if (!state.cursor.exhausted) throw new OpenFullTextNotReadError();
      // A notice is audited on any copy that names it, so completeness is not checked here.
      verifyAuditSource("Publication notice audit", state.index.source, submission, false);
      const knownBlocks = new Set(state.index.blocks.map(({ block_id }) => block_id));
      if (submission.evidence_block_ids.some((block) => !knownBlocks.has(block))) {
        throw new Error("Publication notice audit cited an unknown source block");
      }
      return noticeMethodAuditOutputSchema.parse({
        status: "source_linked_publication_notice_audit_validated",
        audit_receipt: {
          ...submission,
          receipt_name: "askrigor_publication_notice_audit",
          receipt_version: "1.0",
          source_block_count: state.index.blocks.length,
          cited_source_block_count: new Set(submission.evidence_block_ids).size,
          audit_sha256: createAuditHash(submission),
          source_linkage_validated: true,
          semantic_truth_not_certified: true
        },
        coverage_receipt: auditCoverage(parsedHandle, state.index)
      });
    },
    async validateExternalStudyAudit(input) {
      const parsedHandle = handleSchema.parse(input.document_handle);
      const submission = studyMethodAuditExternalSubmissionSchema.parse(input.audit);
      const externalAudit = studyExternalEvidenceAuditOutputSchema.parse(input.external_audit);
      const protocols = studyExternalEvidenceProtocolTupleSchema.parse(
        input.expected.protocol_identities
      );
      const state = store.read(parsedHandle);
      if (!state.cursor.exhausted) throw new OpenFullTextNotReadError();
      const receipt = validateStudyMethodAuditWithExternalEvidence(
        state.index,
        submission,
        externalAudit,
        {
          sessionId: input.expected.session_id,
          protocolIdentities: protocols
        },
        input.receipt_secret
      );
      return studyMethodExternalAuditOutputSchema.parse({
        status: "source_and_external_linked_study_audit_validated",
        audit_receipt: receipt,
        coverage_receipt: auditCoverage(parsedHandle, state.index)
      });
    }
  };
  return Object.freeze(executor);

  async function repositoryStudyAuditFor(
    index: AuditableDocumentIndex,
    requestedDoi: string,
    analysisVersionId?: string
  ): Promise<StudyAuditReuseResolution | undefined> {
    if (options.studyAuditReuse === undefined) return undefined;
    try {
      return await resolveStudyAuditReuse({
        reader: options.studyAuditReuse.reader,
        index,
        requestedDoi,
        protocolManifests: await options.studyAuditReuse.currentProtocolManifests(),
        ...(analysisVersionId === undefined ? {} : { analysisVersionId })
      });
    } catch {
      return unavailableStudyAuditReuse("repository_unavailable");
    }
  }
}

export function createOpenFullTextActionRoutes(
  options: CreateOpenFullTextActionRoutesOptions = {}
): readonly ActionRoute[] {
  const executor = createOpenFullTextExecutor(options);
  return Object.freeze([
    acquireRoute(),
    continueRoute(),
    studyAuditRoute(),
    reviewAuditRoute()
  ]);

  function acquireRoute(): ActionRoute {
    return route({
      operationId: "acquire_open_full_text",
      // Two 400,000-character copies plus bounded URLs/queries, including
      // JSON's worst-case six-byte character escaping; other routes keep 64 KiB.
      maximumRequestBytes: 5_000_000,
      description: "Acquires an identity-verified full text using at least one of doi, pmcid or pmid. Without a DOI, uses Europe PMC and NCBI PMC by PMCID, resolving a PMID through Europe PMC; Unpaywall and the owner library require a DOI. Also checks up to five public HTTPS candidate_urls and up to two AI-supplied candidate_texts from a client search index. Reports structural completeness, embedded-block extraction, copy provenance, abstract cross-check limitations, and access or provider failures; admitted copies have a document handle for method audit.",
      inputSchema: acquireOpenFullTextActionInputSchema,
      runtimeInputSchema: acquireOpenFullTextRuntimeInputSchema,
      outputSchema: openFullTextActionOutputSchema,
      runtimeOutputSchema: openFullTextRuntimeOutputSchema,
      async handle(input) {
        return postedTrialActionPage(await executor.acquire(input, options.acquireRuntime), options.postedResultsPointer !== false && postedResultsModeFromEnv() === "on");
      }
    });
  }

  function continueRoute(): ActionRoute {
    return route({
      operationId: "continue_open_full_text",
      description: "Continue the exact open full-text document from its server-owned cursor. Calls cannot skip or mix document blocks.",
      inputSchema: continueOpenFullTextActionInputSchema,
      runtimeInputSchema: continueOpenFullTextRuntimeInputSchema,
      outputSchema: availableOpenFullTextActionOutputSchema,
      runtimeOutputSchema: availableOpenFullTextRuntimeOutputSchema,
      async handle(input) {
        return postedTrialActionPage(await executor.continue(input), options.postedResultsPointer !== false && postedResultsModeFromEnv() === "on");
      }
    });
  }

  function studyAuditRoute(): ActionRoute {
    return route({
      operationId: "validate_study_method_audit",
      description: "Validates a source-linked study-method audit only after the exact full text was read to exhaustion. Randomization or publication labels are not reliability verdicts.",
      inputSchema: studyMethodAuditActionInputSchema,
      outputSchema: studyMethodAuditRouteOutputSchema,
      async handle(input) {
        return input.audit !== undefined
          ? executor.validateStudyAudit({
            document_handle: input.document_handle,
            audit: input.audit
          })
          : executor.reuseStudyAudit({
            document_handle: input.document_handle,
            repository_analysis_version_id: input.repository_analysis_version_id!
          });
      }
    });
  }

  function reviewAuditRoute(): ActionRoute {
    return route({
      operationId: "validate_review_method_audit",
      description: "Validates a source-linked systematic-review, meta-analysis, or guideline-method audit only after the exact full text was read to exhaustion. Review labels and pooled estimates are not authority verdicts.",
      inputSchema: reviewMethodAuditActionInputSchema,
      outputSchema: reviewMethodAuditActionOutputSchema,
      async handle(input) {
        return executor.validateReviewAudit(input);
      }
    });
  }
}

interface Page {
  blocks: z.output<typeof blockSegmentSchema>[];
  cursor: OpenFullTextHandleState["cursor"];
  totalSegments: number;
}

function pageFrom(
  index: AuditableDocumentIndex,
  start: OpenFullTextHandleState["cursor"],
  maximumCharacters = RESPONSE_PAGE_CHARACTERS,
  segmentLimit = Number.POSITIVE_INFINITY
): Page {
  const blocks: z.output<typeof blockSegmentSchema>[] = [];
  let usedCharacters = 0;
  let blockIndex = start.block_index;
  let characterOffset = start.character_offset;
  let retrieved = start.segments_retrieved;
  while (blockIndex < index.blocks.length && blocks.length < segmentLimit) {
    const block = index.blocks[blockIndex]!;
    const remaining = block.text.length - characterOffset;
    if (remaining <= 0) {
      blockIndex += 1;
      characterOffset = 0;
      continue;
    }
    const length = Math.min(SEGMENT_CHARACTERS, remaining);
    const text = block.text.slice(characterOffset, characterOffset + length);
    const cost = segmentCost(block, text);
    if (blocks.length > 0 && usedCharacters + cost > maximumCharacters) break;
    const segmentNumber = Math.floor(characterOffset / SEGMENT_CHARACTERS) + 1;
    const segmentCount = Math.ceil(block.text.length / SEGMENT_CHARACTERS);
    blocks.push({
      block_id: block.block_id,
      segment_number: segmentNumber,
      segment_count: segmentCount,
      kind: block.kind,
      section_path: block.section_path,
      ...(block.page_number === undefined ? {} : { page_number: block.page_number }),
      text,
      source_block_text_sha256: block.text_sha256
    });
    usedCharacters += cost;
    retrieved += 1;
    characterOffset += length;
    if (characterOffset >= block.text.length) {
      blockIndex += 1;
      characterOffset = 0;
    }
  }
  return {
    blocks,
    cursor: {
      block_index: blockIndex,
      character_offset: characterOffset,
      segments_retrieved: retrieved,
      exhausted: blockIndex >= index.blocks.length
    },
    totalSegments: countSegments(index)
  };
}

// Count the serialized text: JSON escaping doubles newline-heavy segments.
function segmentCost(block: AuditableDocumentBlock, text: string): number {
  return serializedSize(text) + SEGMENT_METADATA_CHARACTERS + serializedSize(block.section_path) + block.kind.length;
}

/** Table requests can refer back to an exhausted handle. The frozen result requires one real source segment.
 * On a table-only continuation, repeat a short source segment as context and keep the source receipt unchanged. */
function readingPage(
  index: AuditableDocumentIndex,
  cursor: OpenFullTextHandleState["cursor"],
  budget: number,
  tables: TableFactsHandleState | undefined,
  requests: z.output<typeof tableFigureRequestsSchema>,
  first: boolean,
  checked?: z.output<typeof studyCheckOutput>
) {
  if (!tables && !requests && !checked) return { page: pageFrom(index, cursor, budget), fields: {} };

  let start = cursor;
  if (cursor.exhausted) {
    let leastBytes = Infinity;
    for (const [blockIndex, block] of index.blocks.entries()) {
      // A block's last segment is generally shorter. Use its real offset and segment number.
      const offset = Math.floor((block.text.length - 1) / SEGMENT_CHARACTERS) * SEGMENT_CHARACTERS;
      const cost = segmentCost(block, block.text.slice(offset));
      if (cost < leastBytes) {
        leastBytes = cost;
        start = { ...initialCursor(), block_index: blockIndex, character_offset: offset };
      }
    }
  }
  const block = index.blocks[start.block_index]!;
  const nextCost = segmentCost(
    block,
    block.text.slice(start.character_offset, start.character_offset + SEGMENT_CHARACTERS)
  );
  // The continuation must include one real segment. Account for the actual
  // requested fields, with no reserve for unrequested figures. A refusal
  // rolls the handle back rather than dropping evidence or advancing a page.
  if (checked) budget -= serializedSize({ study_checks: checked }) + 1;
  const figures = requests ? requestTableFigures(tables, requests, budget - nextCost - 512) : undefined;
  const remaining = budget - (figures ? serializedSize({ table_figures: figures }) + 1 : 0);
  if (checked && remaining < nextCost) throw new StudyCheckSizeError();
  const payload = tableIndexPage(tables, remaining - nextCost, first, cursor.exhausted && !requests && !checked);
  const page = pageFrom(
    index,
    start,
    remaining - (payload ? serializedSize({ table_facts: payload }) + 1 : 0),
    cursor.exhausted ? 1 : Infinity
  );
  if (cursor.exhausted) page.cursor = cursor;
  return {
    page,
    fields: { ...(checked ? { study_checks: checked } : {}), ...(payload ? { table_facts: payload } : {}), ...(figures ? { table_figures: figures } : {}) }
  };
}

function availableOutput(
  data: Pick<OpenFullTextAcquisitionData, "requested_doi" | "requested_pmcid" | "requested_pmid" | "discovery_attempts" | "acquisition_state" | "candidates" | "public_copy_search">,
  index: AuditableDocumentIndex,
  handle: string,
  page: Page,
  repositoryStudyAudit?: StudyAuditReuseResolution
): z.output<typeof availableOpenFullTextActionOutputSchema> {
  if (page.blocks.length === 0) throw new Error("Open full-text page was empty");
  return availableOpenFullTextActionOutputSchema.parse({
    status: "full_text_available",
    ...(data.requested_doi === undefined ? {} : { requested_doi: data.requested_doi }),
    ...(data.requested_pmcid === undefined ? {} : { requested_pmcid: data.requested_pmcid }),
    ...(data.requested_pmid === undefined ? {} : { requested_pmid: data.requested_pmid }),
    discovery_attempts: data.discovery_attempts,
    acquisition_state: data.acquisition_state ?? "FULL_TEXT_READABLE",
    public_copy_search: data.public_copy_search,
    candidates: data.candidates,
    source: index.source,
    blocks: page.blocks,
    ...(repositoryStudyAudit === undefined
      ? {}
      : { repository_study_audit: repositoryStudyAudit.projection }),
    coverage_receipt: {
      document_handle: handle,
      source_content_sha256: index.source.content_sha256,
      source_block_count: index.blocks.length,
      source_segment_count: page.totalSegments,
      source_segments_retrieved_cumulative: page.cursor.segments_retrieved,
      exhausted: page.cursor.exhausted,
      method_audit_required: true,
      synthesis_lock: page.cursor.exhausted ? "pass" : "fail"
    }
  });
}

function initialCursor(): OpenFullTextHandleState["cursor"] {
  return {
    block_index: 0,
    character_offset: 0,
    segments_retrieved: 0,
    exhausted: false
  };
}

function countSegments(index: AuditableDocumentIndex): number {
  return index.blocks.reduce((total, block) =>
    total + Math.ceil(block.text.length / SEGMENT_CHARACTERS), 0);
}

function auditCoverage(handle: string, index: AuditableDocumentIndex) {
  return {
    document_handle: handle,
    full_text_read_to_exhaustion: true as const,
    source_content_sha256: index.source.content_sha256,
    audit_validated: true as const,
    synthesis_use: "bounded_by_validated_claim_capabilities" as const
  };
}

function freshAuditCoverage(handle: string, index: AuditableDocumentIndex) {
  return {
    document_handle: handle,
    full_text_read_to_exhaustion: true as const,
    source_content_sha256: index.source.content_sha256,
    audit_validated: false as const,
    synthesis_use: "fresh_study_audit_required" as const
  };
}

function unavailableStudyAuditReuse(
  reason: StudyAuditReuseReason
): StudyAuditReuseResolution {
  return {
    projection: studyAuditRepositoryReuseProjectionSchema.parse({
      status: "fresh_audit_required",
      reason,
      current_source_revalidation_required: true
    })
  };
}

interface RouteDefinition<I extends z.ZodType, O extends z.ZodType> {
  operationId: string;
  maximumRequestBytes?: number;
  description: string;
  inputSchema: I;
  /** What a call is checked against when it runs, when that differs from the published inputSchema. */
  runtimeInputSchema?: I;
  outputSchema: O;
  /** What a result is checked against when it runs, when that differs from the published outputSchema (W48). */
  runtimeOutputSchema?: z.ZodType;
  handle(input: z.output<I>): Promise<z.output<O>>;
}

function route<I extends z.ZodType, O extends z.ZodType>(
  definition: RouteDefinition<I, O>
): ActionRoute {
  return Object.freeze({
    method: "POST",
    path: `/actions/research/${definition.operationId}`,
    operationId: definition.operationId,
    summary: `AskRigor ${definition.operationId.replaceAll("_", " ")}`,
    description: definition.description,
    consequential: false,
    public: true,
    publicResearch: true,
    maximumRequestBytes: definition.maximumRequestBytes ?? 65_536,
    maximumResponseBytes: RESEARCH_ACTION_RESPONSE_MAX_BYTES,
    requestSchema: actionJsonSchema(definition.inputSchema),
    responseSchemas: {
      200: actionJsonSchema(definition.outputSchema),
      422: actionJsonSchema(openFullTextActionErrorSchema)
    },
    async handle({ body }: ActionRequestContext): Promise<ActionResult> {
      const input = (definition.runtimeInputSchema ?? definition.inputSchema).safeParse(body);
      if (!input.success) return actionError("action_input_invalid");
      try {
        return {
          status: 200,
          body: (definition.runtimeOutputSchema ?? definition.outputSchema).parse(await definition.handle(input.data))
        };
      } catch (error) {
        if (error instanceof OpenFullTextHandleError || error instanceof OpenFullTextAlreadyExhaustedError) {
          return actionError("open_full_text_handle_invalid_or_expired");
        }
        if (error instanceof OpenFullTextNotReadError) {
          return actionError("open_full_text_not_fully_read");
        }
        throw error;
      }
    }
  });
}

function actionJsonSchema(schema: z.ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema, { target: "draft-7", unrepresentable: "throw" }) as
    Record<string, unknown>;
}

function actionError(
  code: z.output<typeof openFullTextActionErrorSchema>["error"]["code"]
): ActionResult {
  return { status: 422, body: { error: { code, retryable: false } } };
}

function defaultUnpaywallConfig(): UnpaywallConfig {
  return {
    email: process.env.ASKRIGOR_UNPAYWALL_EMAIL?.trim() || "support@askrigor.com"
  };
}

function createAuditHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
}

// Like StudyCheckSizeError, this is an MCP-runtime refusal, not a new public
// action or tool-list field. The continuation catch rolls back the claim first.
export class StudyChecksUnavailableForHandleError extends Error {
  constructor() {
    super("This handle was acquired without study checks. Continue any remaining pages without study_checks. " +
      "If you still need a comparison, acquire the same source again while eligible for study checks, read all its text pages, " +
      "then request study_checks with the new handle and its matching source_content_sha256.");
  }
}
export class StudyCheckSizeError extends Error {
  constructor() {
    super("Not enough space beside a source segment for these checks. Request fewer figures or inspect the printed values directly.");
  }
}
class OpenFullTextNotReadError extends Error {}
class OpenFullTextAlreadyExhaustedError extends Error {}

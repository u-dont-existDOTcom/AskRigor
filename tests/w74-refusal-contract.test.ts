import { expect, it } from "vitest";
import { acquisitionStateSchema } from "@askrigor/sources";
import { openFullTextActionErrorSchema } from "../apps/research-mcp/src/actions/open-full-text-route.js";
import { manageResearchAccessOutputSchema } from "../apps/research-mcp/src/research-contributor-access-tool.js";
import { researchContributionReviewOutputSchema } from "../apps/research-mcp/src/research-contribution-review-tool.js";
import { finalizeResearchOutputSchema } from "../apps/research-mcp/src/research-finalization-gate.js";
import { findingsSaveResultSchema, type FindingsSaveResult } from "../apps/research-mcp/src/findings/contracts.js";
import { atlasRetrySchema } from "../apps/research-mcp/src/findings/atlas-review.js";
import { findingsSaveToolResult } from "../apps/research-mcp/src/findings/connector-tool.js";

// The replay tests live with the actual service / connector fixtures, not with a fake success
// response in this inventory. The inventory pins the cases, including the boundaries that W74
// deliberately does not change. New declared codes need an explicit decision and a test.
type Case = readonly [field: string, recovery: string];
const action: Record<string, Case> = {
  action_input_invalid: ["doi, pmcid or pmid", "repair input and acquire again"],
  open_full_text_handle_invalid_or_expired: ["document_handle", "new acquisition"],
  open_full_text_not_fully_read: ["document_handle", "continue reading, then audit"],
};
const acquisition: Record<string, Case> = {
  FULL_TEXT_READABLE: ["none", "success, continue to audit"],
  PARTIAL_TEXT_READABLE: ["none", "disclose partial reading"],
  ABSTRACT_ONLY: ["none", "disclose abstract-only reading"],
  CANDIDATE_FOUND_FETCH_BLOCKED: ["none", "use another accessible exact copy if permitted"],
  PAYWALL_OR_LOGIN_REQUIRED: ["none", "use an accessible copy, not a claim of full reading"],
  NO_COPY_FOUND_AFTER_EXPANDED_SEARCH: ["none", "disclose failed search"],
  PROVIDER_UNAVAILABLE: ["none", "disclose provider boundary"],
  IDENTITY_MISMATCH: ["identity checks", "supply matching copy or disclose not verified"],
  PRIMARY_OA_ROUTES_EXHAUSTED: ["none", "try permissible expanded search"],
};
const access: Record<string, Case> = {
  authorization_required: ["none", "connect the account"],
  insufficient_scope: ["none", "permission boundary"],
  research_access_service_unavailable: ["none", "account service boundary"],
  research_access_required: ["none", "inspect research access"],
  research_access_revoked: ["none", "revoked account boundary"],
  paid_private_entitlement_required: ["none", "entitlement boundary"],
  paid_private_does_not_contribute: ["none", "private account boundary"],
  free_contributor_required: ["none", "contribution account boundary"],
  contribution_privacy_rejected: ["contribution", "privacy boundary, not plan_research"],
  plain_answer_not_requested: ["none", "account not eligible for registration"],
  dev_account_required: ["none", "developer boundary"],
  receipts_unavailable: ["none", "receipt signing unavailable"],
  sharing_unavailable: ["none", "sharing boundary, not plan_research"],
  share_refused: ["none", "sharing boundary, not plan_research"],
  share_limit_reached: ["none", "sharing limit, not plan_research"],
  invalid_request: ["researchMenu or source_first or steering_choice; none for generic service failure",
    "correct menu; replace placeholders; bounded identical retry for transient generic failure"],
};
const review: Record<string, Case> = {
  authorization_required: ["none", "owner authorization boundary"],
  insufficient_scope: ["none", "do not retry authorization"],
  owner_reviewer_required: ["none", "ordinary public reading or normal saving; no owner data"],
  review_service_unavailable: ["none", "read status before repeating uncertain write"],
  proposal_not_found: ["proposalId", "silent missing proposal boundary"],
  payload_mismatch: ["expectedPayloadSha256", "inspect exact proposal again"],
  review_conflict: ["none", "read current proposal status"],
  promotion_intent_missing: ["none", "inspect status, no blind promotion"],
  invalid_request: ["failed input", "correct named field or page marker"],
  card_not_found: ["none", "silent missing card boundary"],
  card_changed: ["cardSha256", "inspect card again"],
  item_not_found: ["none", "silent missing item boundary"],
  finding_not_found: ["none", "silent missing finding boundary"],
  decision_conflict: ["none", "read current decision"],
  version_stale: ["version", "read current version"],
  card_unreadable: ["none", "erased or unreadable card boundary, nothing changes"],
  atlas_review_closed: ["none", "review not open"],
  publication_not_found: ["none", "silent missing publication boundary"],
  comment_not_found: ["none", "silent missing comment boundary"],
  commenter_not_found: ["none", "silent missing commenter boundary"],
  pick_not_published: ["none", "publication boundary"],
};
const reviewRetry: Record<string, Case> = {
  provider_unavailable: ["none", "provider unavailable; wait for the check"],
  github_unavailable: ["none", "inspect status before any repeated write; retry a read only when available"],
  writer_pending: ["none", "wait for the stored change to finish"],
};
const final: Record<string, Case> = {
  input_invalid: ["failed input fields", "correct only failed fields and finalize again"],
  research: ["key_sources for source provenance", "provide receipt or omit the unlookable source and disclose"],
  receipt_rejected: ["receipts", "existing receipt gate, unchanged"],
  declaration: ["declaration at issue", "existing declarations, unchanged in point 2"],
  answer_draft: ["answer_draft", "existing draft checks, unchanged"],
  carried_state: ["carried state", "existing carried state checks, unchanged"],
  second_reading: ["answer_draft", "existing second reading, unchanged"],
  tool_list: ["none", "existing connector refresh, unchanged"],
};

type SaveCase = { status: FindingsSaveResult["status"]; field: string; next: string; retryable?: boolean };
const saving: Record<NonNullable<FindingsSaveResult["reason_code"]>, SaveCase> = {
  invalid_request: { status: "card_not_checked", field: "findings_card", next: "finalize_research" },
  receipts_unavailable: { status: "card_not_checked", field: "field: none", next: "do not retry" },
  receipt_invalid: { status: "card_not_checked", field: "finalization_receipt", next: "finalize_research" },
  receipt_expired: { status: "card_not_checked", field: "finalization receipt", next: "check the same draft and card again with finalize_research now" },
  card_not_in_receipt: { status: "card_not_checked", field: "findings_card", next: "finalize_research" },
  card_changed: { status: "card_not_checked", field: "card", next: "Restore the exact checked card and its matching valid finalization_receipt" },
  public_value_missing: { status: "card_not_checked", field: "public_value", next: "check it again" },
  // #587: personal details in the caller’s own words can be removed, but a record quotation must remain exact.
  unsafe_card: { status: "privacy_rejected", field: "card", next: "Remove personal details from your own words. For a record " +
    "quotation that cannot be kept, choose a safe exact excerpt without the link or private details. " +
    "Check the whole card again with finalize_research and ask the user before saving." },
  hourly_limit: { status: "rate_limited", field: "findings library", next: "try again in about 120 seconds", retryable: true },
  daily_limit: { status: "rate_limited", field: "findings library", next: "try again in about 120 seconds", retryable: true },
  library_closed: { status: "queue_unavailable", field: "field: none", next: "do not retry" },
  research_account_required: { status: "queue_unavailable", field: "field: none", next: "manage_research_access" },
  queue_not_configured: { status: "queue_unavailable", field: "field: none", next: "do not retry" },
  queue_auth_unavailable: { status: "queue_unavailable", field: "field: none", next: "do not retry" },
  queue_service_unavailable: { status: "queue_unavailable", field: "field: none", next: "do not retry" },
};
const status: Record<FindingsSaveResult["status"], string> = {
  saved: "success",
  existing_card: "success",
  privacy_rejected: "unsafe_card",
  rate_limited: "hourly_limit",
  card_not_checked: "receipt_invalid",
  personal_only: "personal only",
  youtube_findings_only: "YouTube comments",
  call_saving_off: 'findings_save "off"',
  queue_unavailable: "queue_service_unavailable",
};

it("W74 refusal contract: every declared code has an explicit case; every save refusal names the boundary and recovery", () => {
  const declarations: readonly [readonly string[], Record<string, Case>][] = [
    [openFullTextActionErrorSchema.shape.error.shape.code.options, action],
    [acquisitionStateSchema.options, acquisition],
    [manageResearchAccessOutputSchema.shape.error.unwrap().shape.code.options, access],
    [researchContributionReviewOutputSchema.shape.error.unwrap().shape.code.options, review],
    [atlasRetrySchema.shape.reason.options, reviewRetry],
    [finalizeResearchOutputSchema.shape.next_step_kinds.element.options, final],
  ];
  for (const [codes, cases] of declarations) {
    expect(Object.keys(cases).sort()).toEqual([...codes].sort());
    for (const code of codes) {
      expect(cases[code]?.[0], code).toBeTruthy();
      expect(cases[code]?.[1], code).toBeTruthy();
    }
  }
  const reasonCodes = findingsSaveResultSchema.shape.reason_code.unwrap().options;
  expect(Object.keys(saving).sort()).toEqual([...reasonCodes].sort());
  for (const reason_code of reasonCodes) {
    const { status, field, next, retryable = false } = saving[reason_code];
    const result = findingsSaveToolResult({ status, reason_code, retryable,
      ...(status === "rate_limited" ? { retry_after_seconds: 120 } : {}) });
    expect(result.isError, reason_code).toBe(true);
    expect(result.structuredContent, reason_code).toMatchObject({ status, reason_code, retryable });
    const words = result.content.find(block => block.type === "text")?.text;
    expect(words, reason_code).toContain(field);
    expect(words, reason_code).toContain(next);
    if (reason_code === "unsafe_card") expect(words).not.toContain("Rewrite it in general terms");
  }
  expect(Object.keys(status).sort()).toEqual([...findingsSaveResultSchema.shape.status.options].sort());
  for (const refusal of ["personal_only", "youtube_findings_only", "call_saving_off"] as const) {
    const result = findingsSaveToolResult({ status: refusal, retryable: false });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ status: refusal, retryable: false });
    expect(result.content.find(block => block.type === "text")?.text).toContain(status[refusal]);
  }
});

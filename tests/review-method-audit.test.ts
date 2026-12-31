import { reviewDecisionMap, mapAtByteLimit } from "./helpers/audit-limits-fixtures.js";
import { createHash as mapHash } from "node:crypto";
import { clientResultBytes, resultForClient } from "../apps/research-mcp/src/tool-result.js";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";
import { withCostlyChoiceNote } from "../apps/research-mcp/src/costly-choice-note.js";
import { compactDecisionMapResult, decisionMapResultNote } from "../apps/research-mcp/src/decision-map-note.js";
import { withLaterInputs } from "../apps/research-mcp/src/later-inputs.js";
import { reviewMethodAuditPublishedActionInputSchema } from "../apps/research-mcp/src/actions/open-full-text-route.js";

import {
  REVIEW_METHOD_AUDIT_DOMAINS,
  reviewMethodAuditSubmissionSchema,
  validateReviewMethodAudit,
  type ReviewMethodAuditSubmission
} from "../apps/research-mcp/src/index.js";
import { reviewDecisionMapSchema } from "@askrigor/contracts";
import { createValidatedReviewAuditContribution } from "../apps/research-mcp/src/actions/review-audit-contribution.js";
import {
  indexJatsStudyDocument,
  toAuditableDocumentIndex,
  type EuropePmcFullTextArticle
} from "../packages/sources/src/index.js";

async function sourceIndex() {
  const xml = await readFile(
    new URL("fixtures/europe-pmc/full-text.xml", import.meta.url),
    "utf8"
  );
  const article: EuropePmcFullTextArticle = {
    pmcid: "PMC1234567",
    pmid: "40123456",
    doi: "10.1234/recorded.example",
    title: "Recorded full-text study",
    format: "jats_xml",
    document_completeness: "full_text_with_body",
    content_sha256: createHash("sha256").update(xml, "utf8").digest("hex"),
    content_bytes: Buffer.byteLength(xml, "utf8"),
    xml
  };
  return indexJatsStudyDocument(article);
}

async function submission(): Promise<ReviewMethodAuditSubmission> {
  const index = await sourceIndex();
  const methodsBlock = index.blocks.find(({ section_path }) =>
    section_path.includes("Methods")
  )!.block_id;
  const resultsBlock = index.blocks.find(({ section_path }) =>
    section_path.includes("Results")
  )!.block_id;
  return {
    source_primary_identifier: index.source.pmcid,
    source_content_sha256: index.source.content_sha256,
    review_type: "systematic_review",
    search_end_date: "2026-01-31",
    included_source_families: ["randomized trials", "prospective cohorts"],
    program_fingerprints: [{
      label: "supervised progressive resistance program",
      components: ["progressive lower-body resistance exercises"],
      dose_or_intensity: "as reported by each included source",
      frequency: "as reported by each included source",
      duration: "as reported by each included source",
      supervision: "mixed supervision",
      co_interventions: [],
      population_or_stage: "adults meeting each included source's criteria",
      outcome_and_horizon: "function at the reported follow-up horizons"
    }],
    domain_findings: REVIEW_METHOD_AUDIT_DOMAINS.map((domain, position) => ({
      domain,
      status: position === 9 ? "unclear" as const : "limitation_identified" as const,
      plain_language_finding: position === 9
        ? "The fixture did not establish whether missing results were fully assessed."
        : `The ${domain.replaceAll("_", " ")} domain was inspected and retains a stated limitation.`,
      evidence_block_ids: position === 9
        ? []
        : [position % 2 === 0 ? methodsBlock : resultsBlock],
      unresolved_fields: position === 9
        ? ["unreported and unpublished eligible results"]
        : []
    })),
    claim_capabilities: [
      {
        claim: "The review can describe the exact programs and outcomes it actually included.",
        capability: "can_support",
        reason: "The indexed methods and results identify those bounded inputs.",
        evidence_block_ids: [methodsBlock, resultsBlock]
      },
      {
        claim: "The review proves that every treatment bearing the same umbrella label works.",
        capability: "cannot_support",
        reason: "Program, population, outcome, and horizon heterogeneity limit that inference.",
        evidence_block_ids: []
      }
    ]
  };
}



describe("review-method audit receipts", () => {
  it("binds every review domain and claim capability to one exact full text", async () => {
    const index = await sourceIndex();
    const audit = await submission();

    const receipt = validateReviewMethodAudit(index, audit);

    expect(receipt).toMatchObject({
      receipt_name: "askrigor_review_method_audit",
      receipt_version: "1.0",
      audit_status: "complete_with_unresolved_fields",
      source_primary_identifier: "PMC1234567",
      source_content_sha256: index.source.content_sha256,
      review_label_is_not_authority_verdict: true,
      source_block_count: index.blocks.length,
      cited_source_block_count: 2
    });
    expect(receipt.domain_findings.map(({ domain }) => domain))
      .toEqual(REVIEW_METHOD_AUDIT_DOMAINS);
    expect(receipt.limitations.join(" ")).toContain(
      "not accepted as reliability verdicts"
    );
  });

  it("rejects missing or duplicated review domains", async () => {
    const audit = await submission();
    audit.domain_findings[11] = {
      ...audit.domain_findings[10]!,
      plain_language_finding: "Duplicate review-domain fixture."
    };

    expect(reviewMethodAuditSubmissionSchema.safeParse(audit).success).toBe(false);
  });

  it("rejects source blocks not present in the acquired document", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    audit.claim_capabilities[0]!.evidence_block_ids = [
      "jats_999999_aaaaaaaaaaaa"
    ];

    expect(() => validateReviewMethodAudit(index, audit)).toThrow(
      "Review audit cited an unknown source block"
    );
  });

  it("requires separate statements of review capability and non-capability", async () => {
    const audit = await submission();
    audit.claim_capabilities = audit.claim_capabilities.filter(({ capability }) =>
      capability !== "cannot_support"
    );

    const parsed = reviewMethodAuditSubmissionSchema.safeParse(audit);

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.map(({ message }) => message)).toContain(
        "must state at least one explicit review non-capability"
      );
    }
  });
});


describe("optional review decision map", () => {
  it("returns the validated review map hash and counts without echoing a map at the size limits", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const map = mapAtByteLimit(reviewDecisionMap(index.blocks[0]!.block_id, index.blocks[1]!.block_id));
    audit.review_decision_map = map;
    const receipt = validateReviewMethodAudit(index, audit);
    const result = { content: [{ type: "text" as const, text: "validated" }],
      structuredContent: { status: "source_linked_review_audit_validated", audit_receipt: receipt } };
    expect(Buffer.byteLength(JSON.stringify(map), "utf8")).toBe(9_500);
    const compact = compactDecisionMapResult(result);
    expect(compact.structuredContent?.decision_map_summary).toMatchObject({
      scope: "review_synthesis", sha256: mapHash("sha256").update(JSON.stringify(receipt.review_decision_map)).digest("hex"),
      targets: map.targets.length, decision_nodes: map.decision_nodes.length, constraints: map.constraints.length,
      pipelines: map.pipelines.length, results_matrix: map.results_matrix.length,
    });
    expect(compact.structuredContent?.audit_receipt).not.toHaveProperty("review_decision_map");
    expect(receipt.review_decision_map).toBeDefined();
    expect(clientResultBytes(resultForClient("validate_review_method_audit", compact, false))).toBeLessThan(40_000);
    expect(withCostlyChoiceNote(compact, undefined)).toBe(compact);
    for (const version of ["n1", "n2"] as const) {
      for (const chatGpt of [false, true]) {
        const enabled = withCostlyChoiceNote(compact, version);
        expect(clientResultBytes(resultForClient("validate_review_method_audit", enabled, chatGpt))).toBeLessThan(40_000);
      }
    }
  });

  it("accepts a complete review audit and map through the later input", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const map = reviewDecisionMap(index.blocks[0]!.block_id, index.blocks[1]!.block_id);
    audit.review_decision_map = map;
    let received: unknown;
    const operation = withLaterInputs("validate_review_method_audit", reviewMethodAuditPublishedActionInputSchema,
      async (input) => {
        received = input.audit;
        return { content: [] };
      });
    const result = await operation.execute({
      document_handle: "aft1_" + "a".repeat(32),
      later_inputs: { audit, findings_save: "off" },
    });
    expect(result.isError).not.toBe(true);
    expect(received).toMatchObject({ review_decision_map: map });
  });

  it("accepts the ordinary published review audit beside a later map and refuses duplicate/direct maps", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const map = reviewDecisionMap(index.blocks[0]!.block_id, index.blocks[1]!.block_id);
    let received: unknown;
    const operation = withLaterInputs("validate_review_method_audit", reviewMethodAuditPublishedActionInputSchema,
      async (input) => {
        received = input.audit;
        expect(input).not.toHaveProperty("review_decision_map");
        return { content: [] };
      });
    const document_handle = "aft1_" + "a".repeat(32);
    expect((await operation.execute({ document_handle, audit, later_inputs: { review_decision_map: map } })).isError).not.toBe(true);
    expect(received).toEqual({ ...audit, review_decision_map: map });
    const direct = await operation.execute({ document_handle, audit: { ...audit, review_decision_map: map } });
    expect(direct.isError).toBe(true);
    expect(JSON.stringify(direct.content)).toContain("send the map in later_inputs.review_decision_map with the ordinary audit.");
    expect(JSON.stringify(direct.content)).not.toContain("complete audit in later_inputs.audit");

    for (const supplied of [
      { document_handle, review_decision_map: map, audit },
      { document_handle, later_inputs: { audit: { ...audit, review_decision_map: map }, review_decision_map: map } },
      { document_handle, audit, later_inputs: { review_decision_map: {} } },
    ]) expect((await operation.execute(supplied)).isError).toBe(true);
  });

  it("keeps reported synthesis estimates for different review targets out of the comparison", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const block = index.blocks[0]!.block_id;
    const map = reviewDecisionMap(block, index.blocks[1]!.block_id);
    audit.review_decision_map = map;
    const alternative = map.pipelines[1]!;
    alternative.pipeline_kind = "reported";
    alternative.coverage_state = "reported_only";
    alternative.analyst_provenance = "review_authors";
    map.results_matrix.forEach((row, i) => {
      row.status = "reported";
      row.estimate_value = i === 0 ? 0.9 : 1.2;
      row.evidence_block_ids = [block];
      delete row.failure_reason;
    });
    const note = () => decisionMapResultNote(validateReviewMethodAudit(index, audit));
    expect(note()).toBe("");
    alternative.target_id = map.pipelines[0]!.target_id;
    map.results_matrix[1]!.target_id = alternative.target_id;
    map.targets.pop();
    map.decision_nodes[0]!.target_ids = [alternative.target_id];
    expect(note()).toContain("1.2 (reported, row 2)");
  });

  it("preserves separate estimand panels and source-links the map in the review receipt", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = reviewDecisionMap(methodsBlock, resultsBlock);

    expect(reviewDecisionMapSchema.safeParse(map).success).toBe(true);
    expect(map.targets[0]!.target_id).not.toBe(map.targets[1]!.target_id);
    expect(map.results_matrix[0]!.target_id).not.toBe(map.results_matrix[1]!.target_id);
    const baseline = validateReviewMethodAudit(index, audit);
    const extra = index.blocks.find(({ block_id }) => block_id !== methodsBlock && block_id !== resultsBlock)!;
    map.targets[0]!.evidence_block_ids = [extra.block_id];
    audit.review_decision_map = map;

    const receipt = validateReviewMethodAudit(index, audit);

    expect(receipt.review_decision_map).toEqual(map);
    expect(receipt.source_block_count).toBe(baseline.source_block_count);
    expect(receipt.cited_source_block_count).toBe(baseline.cited_source_block_count);
    expect(receipt.audit_status).toBe(baseline.audit_status);
    expect(receipt.cited_source_block_count).toBe(2);
    const changed = {
      ...audit,
      review_decision_map: {
        ...map,
        universe_coverage: {
          ...map.universe_coverage,
          rationale: "A materially different coverage declaration.",
        },
      },
    };
    expect(validateReviewMethodAudit(index, changed).audit_sha256).not.toBe(receipt.audit_sha256);
  });

  it("rejects review-map evidence blocks that are not in the acquired source", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = reviewDecisionMap(methodsBlock, resultsBlock);
    map.targets[0]!.evidence_block_ids = ["jats_999999_aaaaaaaaaaaa"];
    audit.review_decision_map = map;

    expect(() => validateReviewMethodAudit(index, audit)).toThrow(
      "Review audit cited an unknown source block"
    );
  });

  it("rejects a result row assigned to a different estimand than its pipeline", async () => {
    const index = await sourceIndex();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = reviewDecisionMap(methodsBlock, resultsBlock);
    map.results_matrix[0]!.target_id = map.targets[1]!.target_id;

    expect(reviewDecisionMapSchema.safeParse(map).success).toBe(false);
  });
  it("persists the review decision map inside the existing hash-bound contribution", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = reviewDecisionMap(methodsBlock, resultsBlock);
    audit.review_decision_map = map;
    const receipt = validateReviewMethodAudit(index, audit);
    const digest = createHash("sha256").update("bounded current-source checks").digest("hex");

    const contribution = createValidatedReviewAuditContribution({
      index: toAuditableDocumentIndex(index),
      auditReceipt: receipt,
      protocolManifests: [{
        name: "Universal",
        version: "20.5.48",
        revisionDate: "2026-12-02",
        sha256: "a".repeat(64),
      }, {
        name: "HRP",
        version: "20.6.54",
        revisionDate: "2026-12-03",
        sha256: "b".repeat(64),
      }],
      startedAt: "2026-12-07T20:00:00.000Z",
      completedAt: "2026-12-07T20:01:00.000Z",
      freshness: {
        checkedAt: "2026-12-07T20:01:00.000Z",
        nextDueAt: "2027-01-06T20:01:00.000Z",
        receiptSha256: digest,
      },
    });

    const auditSection = contribution.analysis.sections.find(
      ({ sectionKey }) => sectionKey === "000-validated-review-method-audit-v1",
    );
    expect(auditSection).toBeDefined();
    const envelope = JSON.parse(auditSection!.content) as {
      audit_receipt: { review_decision_map?: unknown };
    };
    expect(envelope.audit_receipt.review_decision_map).toEqual(map);
  });

});

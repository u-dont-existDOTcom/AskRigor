import { createHash } from "node:crypto";

import { STUDY_METHOD_AUDIT_DOMAINS } from "../../apps/research-mcp/src/index.js";
import type { AuditArea } from "../../apps/research-mcp/src/audit-limits.js";
import type { AuditableDocumentIndex } from "../../packages/sources/src/index.js";

// All study text, programs and findings below are invented test data. A fixture identifier can belong to a
// real paper (including PMC7000049). The fixture describes no findings from that paper.

export function inventedIndex({ pmcid = "PMC7000049", doi = "10.5555/invented.scent.2026",
  text = "Methods and results of an invented study, read to the end." }:
  { pmcid?: string; doi?: string; text?: string } = {}): AuditableDocumentIndex {
  const textHash = createHash("sha256").update(text, "utf8").digest("hex");
  return {
    source: {
      provider: "europe_pmc",
      primary_identifier: pmcid,
      canonical_url: `https://europepmc.org/article/PMC/${pmcid}`,
      doi,
      pmcid,
      title: "An invented study",
      version: "publishedVersion",
      format: "jats_xml",
      content_sha256: createHash("sha256").update(`jats:${text}`, "utf8").digest("hex"),
      document_completeness: "full_text_with_body",
      identity_verification: "pmcid_exact",
    },
    section_paths: [["Results"]],
    blocks: [{
      block_id: `jats_000001_${textHash.slice(0, 12)}`,
      kind: "paragraph",
      section_path: ["Results"],
      text,
      text_sha256: textHash,
    }],
  } as AuditableDocumentIndex;
}

export type AreaStatus = "adequate" | "limitation_identified" | "unclear" | "not_applicable";

/** An invented study's audit: every area adequate unless marked, with each program's name and components. */
export function inventedAudit(index: AuditableDocumentIndex, {
  marked = {}, intervention = ["a component the methods describe"], comparator = ["a component the methods describe"],
  interventionName = "an invented room-scent program", comparatorName = "an invented drink"
}: {
  marked?: Partial<Record<AuditArea, AreaStatus>>; intervention?: string[]; comparator?: string[];
  interventionName?: string; comparatorName?: string;
} = {}) {
  const blockId = index.blocks[0]!.block_id;
  const program = (name: string, components: string[]) => ({
    name, components, dose_or_intensity: "described in the source", frequency: "described in the source",
    duration: "described in the source", supervision: "described in the source",
    adherence: "measured as described in the source", co_interventions: [], care_stage: "other" as const,
  });
  return {
    source_primary_identifier: index.source.primary_identifier,
    source_content_sha256: index.source.content_sha256,
    design_label: "parallel group comparison",
    design_capability_statement: "The design label does not establish reliability; implementation and analysis remain separately audited.",
    population_and_stage: "The invented study's enrolled adults, as the full text describes them.",
    intervention_program: program(interventionName, intervention),
    comparator_program: program(comparatorName, comparator),
    outcome_and_horizon: "The invented outcome at the invented horizon.",
    domain_findings: STUDY_METHOD_AUDIT_DOMAINS.map((domain) => {
      const status = marked[domain] ?? "adequate";
      return {
        domain, status,
        plain_language_finding: `The ${domain.replaceAll("_", " ")} area was inspected.`,
        evidence_block_ids: status === "unclear" ? [] : [blockId],
        unresolved_fields: status === "unclear" ? ["what the paper does not report"] : [],
      };
    }),
    claim_capabilities: [
      { claim: "The invented groups can be compared at the invented horizon.", capability: "can_support" as const,
        reason: "The indexed source states them.", evidence_block_ids: [blockId] },
      { claim: "The invented program works for everyone.", capability: "cannot_support" as const,
        reason: "One invented study bounds it.", evidence_block_ids: [] },
    ],
    reported_figures: [],
    reported_figures_none_reason: "The invented source reports no numeric result.",
  };
}

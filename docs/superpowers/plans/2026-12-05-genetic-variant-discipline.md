# Plan: genetic variant discipline in HRP

## Owner outcome

Continue the existing DNA protocol review as general AskRigor research and protocol design, not personal-genome interpretation. Develop a conservative workflow for consumer SNP-array and related genetic data that separates individual genotype-call analytical validity, variant/score clinical validity, and clinical utility.

**Source context:** prior conversation attachment `turn186file0` (`Pasted text(8).txt`) plus the current continuation request. The attachment is the exact conversation source reference; its digest is not included in this checkpoint.

## Existing-work decision

HRP 20.6.54 already has general `AnalyticalValidity`, `ClinicalValidityAndUtility`, and `GeneticVariantDiscipline` rules. The genetics rule only distinguishes broad variant classes and says genotype does not guarantee phenotype. Extend that rule in `LabAndTestInterpretation`; do not create an overlapping top-level genetics module or duplicate the general analytical/clinical validity framework.

The standalone `askrigor_dna_protocol_v0_2.md` design covers broader privacy, data handling, PGx, PRS, validation and service boundaries. This slice promotes the well-supported genotype-call safeguards, PRS reporting/clinical-validity boundaries and scope-appropriate AI decision-support safeguards into the existing HRP rule. The software comparison is complete and recorded separately; no new parser or clinical service is built.

## Evidence baseline

- Weedon et al. 2021 BMJ n214, full text read and method-audited; audit: `docs/audits/2026-12-05-consumer-snp-array-accuracy-audit.md`.
- ACMG/AMP 2015 abstract and ClinGen 2025 RASopathy expert-panel paper support variant classification after call validation; AHA 2025 abstract supports corroboration of potentially actionable DTC monogenic findings.
- Paired sequencing is required to estimate platform-specific error rates; it is not required to implement conservative safeguards.
- PRS-RS main article read through PMC and all 22 reporting items extracted; ACMG 2023 clinical/laboratory points-to-consider tables reviewed.
- Read and method-audited eMERGE IV, the 2026 local-optimization biobank study, the Samoan lipid-score study, the Peruvian cardiometabolic cohort, and the 2021 rare-variant Axiom QC study. Their limits are recorded in `docs/audits/2026-12-05-prs-reporting-and-clinical-validity-audit.md` and `docs/audits/2026-12-05-consumer-snp-array-accuracy-audit.md`.
- Completed the input/capability/default comparison for platform array software, PLINK 2, Hail, bcftools, VEP, imputation services, pgsc_calc and PRSice-2; see `docs/audits/2026-12-05-genetic-analysis-software-matrix.md`.
- Read the 2018 DTC raw-genotype confirmation case series to exhaustion and passed its source-linked method audit; reviewed the 2023 patient-experience and genetic-counselor surveys at abstract level and read the 2016 ACMG DTC position statement from the official PDF.
- Reviewed FDA and Genome.gov clinician DTC guidance plus MedlinePlus; these are professional/consumer guidance, not current-vendor accuracy benchmarks or outcome trials.
- Read TRIPOD+AI, PROBAST+AI, DECIDE-AI and FUTURE-AI to exhaustion and passed source-linked guideline-development method audits. DECIDE-AI's Table 2 lists 17 AI-specific and 10 generic items; no aggregate subitem count is claimed. All six FUTURE-AI principles are included in the HRP rule and regression assertion. On 6 Dec, FUTURE-AI was reacquired through Europe PMC, read to exhaustion and passed a fresh 13-domain source-linked method audit (`complete_with_unresolved_fields`). The PROBAST+AI BMJ PDF was independently reread; the current AskRigor acquisition route was blocked, while the prior repository method audit remains recorded. The evidence, audit receipts, funding/conflict disclosures and access limitations are in `docs/audits/2026-12-05-consumer-genetics-and-clinical-ai-validation-audit.md`.
- Full verification passed with four workers: typecheck, 8,440 tests (436 files passed, 3 skipped, 0 failed) and build. A later repeat had one 10-second timeout in the Gemini HTTP test; isolated rerun passed 18/18. Historical HRP replay, core-preservation tests and the parent-task-lock regression test pass. See `docs/state/GENETIC-VARIANT-DISCIPLINE-CURRENT-STATE.md`.
- AskRigor's deeper evidence tasks remain unstarted pending owner selection: direct clinical validation of AI variant classification; methodological audit of leading models for leakage/labels/ancestry/variant-class coverage/calibration; and prospective clinical impact evidence. Remaining implementation work is publish the reviewed branch and provide a handoff; no personal genome analysis, vendor benchmark or deployment. On continuation: follow every step of AskRigor's protocol exactly and fix all problems it indicates.

## Implementation

1. Extend the existing `GeneticVariantDiscipline` rule with provenance, explicit call states, deterministic identity/normalization, assay-specific quality, ACMG/AMP/ClinGen classification after call validation, clinical confirmation, all 22 PRS-RS/ACMG-aligned score-reporting safeguards, and scope-appropriate AI reporting/appraisal/early-evaluation/lifecycle safeguards.
2. Add stress cases for rare consumer-array positives, no-call/unassayed loci, imputed calls, VUS, sparse PGx data, unvalidated PRS, unvalidated AI classification and model-version drift.
3. Add focused regression tests and preserve the historical protocol replay and one-page core invariants.
4. Record the design decision and source audit; update the HRP version and manifest digest.
5. Open a reviewable branch/PR. Do not deploy or claim current-vendor accuracy.

## Acceptance

- Exactly one existing `GeneticVariantDiscipline` rule is extended; no new overlapping runtime module.
- Missing, no-call, unassayed, unreliable and imputed states are not silently represented as measured reference.
- Actionable rare consumer-array positives require appropriate clinical confirmation before clinical action.
- Variant classification and PRS are separate from genotype-call validity; PRS-RS reporting, missing-data defaults, reference groups/time horizons, external validation and data transparency are explicit.
- AI/ML outputs remain traceable, independently validated decision support; TRIPOD+AI/PROBAST+AI, DECIDE-AI and FUTURE-AI are applied only within their reporting, appraisal, early-evaluation and lifecycle scopes, not as substitutes for clinical validity or utility.
- Focused protocol tests, historical replay, typecheck and full verification pass.
- Existing core section bytes and the one-page HRP core remain unchanged.
- The report states the limits: no personal DNA was analyzed, no current platform or AI model was benchmarked, no clinical utility was established, the 2023 patient-experience and 2026 CNV/AI sources were abstract-only, and no supplementary figures were read.

## Out of scope

Personal genetic interpretation; public upload or collection of genomes; clinical service deployment; new parser or QC software; PRS calculation; claims about any current vendor's performance; production deployment or protocol release.

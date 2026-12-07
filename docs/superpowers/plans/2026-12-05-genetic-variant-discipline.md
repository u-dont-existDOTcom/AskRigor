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

## Evidence-task completion note — 6 December 2026

The five bounded evidence tasks were reviewed against the tracked consumer-genetics, clinical-AI-validation, and PRS/clinical-validity audits: direct confirmation studies; rare-variant frequency and array dependence; no-call/missing-result handling; ACMG/AMP and ClinGen classification guidance; and CPIC/FDA pharmacogenomic limits. A more detailed local evidence review was not included in the GitHub change. The full-text method audits for Weedon et al. (2021) and Tandy-Connor et al. (2018) were recorded in AskRigor research receipts. Tandy-Connor's direct laboratory-employment conflict and referral-selection bias are explicitly retained.

The separate AI-model benchmark/calibration and prospective clinical-impact work remains deferred pending the owner's choice of research depth.

## Evidence-review continuation — 6 December 2026

The recommended additional evidence tasks have been completed as far as accessible sources permit. New full-text audits cover:
- Genome Biology 2026 variant literature summarization benchmark (40 variants, five platforms, six blinded expert reviewers);
- medRxiv 2026 reasoning-LLM PS4 evidence extraction benchmark (281 publication-variant pairs, five models);
- Precision Grounding submitted manuscript (50 variants, GPT-4o with curated database grounding versus web search);
- NEJM AI 2026 retrospective clinical reanalysis (376 cases, 18 new local diagnoses, seven rediscoveries);
- VUS.Life 2026 embedding/k-NN predictor (18,551 ClinVar training variants and 649 held-out ClinGen variants).

The missense-calibration paper (DOI 10.1016/j.gim.2026.102606) remains abstract-only after public-copy search. The final journal full text for Precision Grounding and its supplement were not retrieved. NEJM AI supplementary appendices and disclosures and the PS4 negative-control supplement remain open.

**Historical owner gate, superseded 7 December:** the new literature demonstrated a distinct failure mode in which a variant summary could attribute a different substitution's evidence to the target. The owner explicitly authorized the exact variant-to-publication gate, implemented in HRP 20.6.56.

The clinical-impact evidence is promising but retrospective and uncontrolled. Do not claim current-model superiority or prospective clinical utility.\n
## Implementation continuation — exact variant-to-publication identity gate (7 December 2026)

Owner instruction `implement` authorizes the previously identified exact-variant-to-publication matching requirement. Implement it inside the existing `GeneticVariantDiscipline` rule, not as a new module. The gate must accept deterministic normalized equivalents, reject a different substitution/transcript/nearby variant as variant-specific evidence, retain clearly labelled gene-level context, and abstain when identity is unresolved. Add discriminating regressions and preserve the historical protocol replay and one-page core.

Acceptance: HRP 20.6.57, byte-derived manifest hash updated in current-protocol tests, exact-replay fixture still reconstructs the 20.6.54 baseline, three new matching regressions, full deterministic verification, and no merge/deployment.

## Benchmark development continuation — 7 December 2026

The benchmark is a separate evaluation layer, not a new genetics runtime. Existing AskRigor evaluation components are reused: `evaluation/mast/src/paired-condition.ts` for hash-bound paired conditions, `evaluation/governance/benchmark-manifest.schema.json` for immutable run identity, and the epistemic-verifier's independent representation-review architecture for future source-to-state auditing. ClawBench and AcmGENTIC are external methodological references, not copied datasets or scorers.

The initial benchmark isolates variant-to-publication identity and evidence eligibility. It separates identity status (`EXACT`, `NORMALIZED_EQUIVALENT`, `MISMATCHED`, `UNRESOLVED`, `GENE_LEVEL_ONLY`) from evidence relationship (`DIRECT_VARIANT_TEST`, `MENTION_ONLY`, `TESTS_OTHER_VARIANT`, `GENE_LEVEL`, `POOLED_UNATTRIBUTABLE`, `NOT_DETERMINABLE`). The primary endpoint is false attribution among gold-ineligible pairs. Correct abstention and true-evidence recall are reported separately; no blended score is used.

A deterministic identity gate verifies trusted normalization receipt, cited-source-span linkage, and canonical allele equality. It does not prove that a paper directly tested the variant or that pooled evidence is attributable. Semantic source-to-state correctness remains a separate evaluation plane, to be audited with an independent representation reviewer.

The public fixtures are synthetic DEVELOPMENT cases only. The next real-source set requires two independent expert curators plus adjudication, immutable paper hashes and source locators, trusted normalization receipts, and publication- and gene-disjoint splits. No model inference or clinical validation claim has yet been made.

## Independent semantic representation review and local smoke adapter — 7 December 2026

The benchmark now adapts AskRigor's existing epistemic-verifier review pattern with a variant-publication-specific prompt and strict work-package/submission schemas. A fresh independent session receives the source packet and candidate assessment, bound by hashes, but not the gold key, condition label, producer model identity, or producer rationale. The receipt validator rejects stale source/assessment hashes, same-session reviews, unknown source spans, invalid JSON Pointer paths, and incomplete dimensions. Material missing/distorted findings block; material uncertainty makes the representation indeterminate. This reviews semantic source-to-state fidelity; expert-adjudicated gold remains separate.

A local Ollama runner was added with a zero-dollar ceiling, exact paired prompts, raw-output preservation, and immutable run-manifest generation. Its first 27B model load caused substantial memory/swap pressure and was terminated before any response was produced. No model inference result exists. The runner defaults to one case and supports explicit case limits.

## Real-source gold-set construction — 7 December 2026

Prior work was re-scanned before creating new data. AutoPM3/PM3-Bench already provides a public 195-pair evaluation split; VarLitBench already evaluates PS3/BS3 literature matching with exact/heuristic/single-variant-study statuses and abstention. Do not claim novelty for variant-paper matching. Reuse the PM3-Bench evaluation split only for development/replication, and use VarLitBench as a methodological baseline.

A metadata-only candidate index of the 195 PM3-Bench evaluation pairs was generated, preserving 100 PMIDs and 155 CAIDs while omitting raw curator comments, patient counts, in-trans lists, and full text. No real labels have been adjudicated.

Before any real model inference, extend the v0.1 schema: separate exact allele identity, source relationship (functional experiment vs clinical observation vs segregation vs mention-only etc.), evidence modality, and result attribution. Do not use the broad `DIRECT_VARIANT_TEST` field for real PM3/PS3/BS3 sources. Two independent qualified curators and a third adjudicator must create the gold labels. Split by publication and maintain a gene-disjoint stress split; temporal holdout is valid only when model training cutoff is documented.

## Benchmark schema v0.2 — evidence modality separation

The synthetic benchmark was upgraded from v0.1 to v0.2 before any real-source inference. The output now separates identity status, source relationship, evidence modality, result attribution, and target-specific attribution permission. New synthetic cases distinguish a direct clinical observation from a direct segregation record and a functional experiment. The independent representation reviewer now has separate source-relationship and evidence-modality dimensions. This avoids treating PM3 clinical phase/observation evidence as PS3/BS3 functional assay evidence.

## HRP 20.6.57 refinement — evidence relationship and modality (7 December 2026)

A follow-up review found that the first literature identity gate's wording centered on the paper's "tested variant," which could incorrectly narrow PM3 clinical observations and segregation/phase reports. HRP 20.6.57 now distinguishes exact variant identity from source relationship, evidence modality, and result attribution. Direct clinical observation and segregation can be variant-specific but are not functional assays and cannot be promoted to PS3/BS3. A single-variant-study or heuristic match is a retrieval lead only; pooled results remain unattributable unless separable. Five new regressions cover clinical observation, segregation, pooled results, single-variant-study ambiguity, and mention-only citations. Historical replay still reverses both 20.6.57 and 20.6.56 edits to the original 20.6.54 baseline.

## ClinGen ERepo candidate pool — 7 December 2026

The public ERepo summary API and linked SEPIO records were used to build a metadata-only PS3/BS3 citation candidate index. The live snapshot contained 14,054 interpretation records; 2,127 had PS3/BS3 met codes, three lacked CAIDs, and one of 2,124 selected SEPIO records was unavailable (HTTP 400). The retrieved records yielded 2,315 citation-linked pairs (2,011 PS3, 304 BS3), with 1,159 PMIDs, four DOIs and 1,703 CAIDs. The extractor distinguishes traceable-author-statement URLs from PMID/DOI references parsed from curator comments; it stores source IDs and hashes, not comments or article text. 418 criterion assessments had no citation. ClinGen curated content is CC0 1.0; linked article licenses remain separate.

A 120-case pilot intake was generated locally, balanced 60/60 PS3/BS3 with one pair per PMID. The reviewer payload omits criterion/outcome and uses opaque IDs; the admin mapping remains outside the payload. This is not secure blinding because the CAIDs/PMIDs and source pool are public. No reviewers have been assigned and no real gold labels exist. Keep this pilot in DEVELOPMENT/DISCOVERY and do not use it as independent validation.

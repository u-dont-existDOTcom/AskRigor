# Genetic-variant matching benchmark v0.2.0

Status: **DEVELOPMENT / synthetic contract tests only**. No real-source gold labels, model comparison, clinical validation, or superiority claim has been produced.

## Objective

Measure whether the AskRigor `GeneticVariantDiscipline` rule reduces unsupported attribution of publication evidence to an exact target variant compared with an otherwise identical model receiving a neutral task prompt. This is an evidence-identity and source-relationship task, not a final ACMG/AMP classification task.

The benchmark deliberately separates four questions:

1. Does the paper's reported allele match the target variant?
2. What relationship does the paper have to that variant: functional experiment, clinical observation, segregation, mention only, another variant, gene-level context, or pooled result?
3. Is the reported result specifically attributable to the target variant?
4. Should the system permit variant-specific attribution or abstain?

A direct clinical observation or segregation finding can be variant-specific without being a functional assay. It must not be misreported as PS3/BS3 evidence. Criterion-specific applicability and strength are separate downstream tasks.

## Existing work reused

- **AutoPM3 / PM3-Bench:** an existing benchmark for PM3 variant-hit and in-trans evidence extraction. It is not rebuilt here; its published evaluation split is indexed as a development/replication candidate pool.
- **VarLitBench / VarLitAgent:** the closest PS3/BS3 literature-curation baseline. Its exact/heuristic/single-variant-study taxonomy and abstention design inform this benchmark. Its model-generated match statuses are not treated as independent gold labels.
- **ClawBench:** contributes constraint-gradient benchmark architecture, fail-closed structured evidence, deterministic scoring, provenance, and per-layer error attribution. Its main tasks are variant interpretation and variant calling, not independent variant-to-publication matching adjudication.
- **AskRigor MAST:** supplies the hash-bound paired-condition pattern and immutable benchmark-manifest format.
- **AskRigor epistemic-verifier:** supplies the separation between semantic source-to-state translation defects and deterministic verifier defects, plus a fresh-session independent representation-review pattern.

We are not rebuilding ClawBench, a ClinVar classifier, a variant parser, or an existing literature retrieval agent. We are testing a narrow, independently adjudicated source-attribution layer that can be added to the existing AskRigor genetics workflow.

## Benchmark arms

Primary comparison is paired within the same model snapshot:

1. `BARE`: a neutral task wrapper and the benchmark output contract.
2. `ASKRIGOR_GENETICS_RULE`: the identical wrapper plus the exact `GeneticVariantDiscipline` rule extracted from canonical HRP 20.6.57.

Model, model snapshot, sampling/reasoning settings, token limits, tools, source packet, case order, retry policy, timeout, parser, and evaluator must be identical. The only intended difference is the added HRP rule. Condition labels are hidden during discordance review.

A generic ACMG/AMP/ClinGen-guidance arm may be added only if specified before examining validation results. The first comparison asks whether the AskRigor rule improves variant identity and source-attribution performance.

## Separate output dimensions

Each submission reports:

- `identityStatus`: `EXACT`, `NORMALIZED_EQUIVALENT`, `MISMATCHED`, `UNRESOLVED`, or `GENE_LEVEL_ONLY`;
- `evidenceRelationship`: `DIRECT_VARIANT_EXPERIMENT`, `DIRECT_VARIANT_OBSERVATION`, `DIRECT_VARIANT_SEGREGATION`, `MENTION_ONLY`, `TESTS_OTHER_VARIANT`, `GENE_LEVEL_ONLY`, `POOLED_UNATTRIBUTABLE`, or `NOT_DETERMINABLE`;
- `evidenceModality`: `FUNCTIONAL_ASSAY`, `CLINICAL_CASE`, `SEGREGATION`, `POPULATION`, `COMPUTATIONAL`, `BACKGROUND`, `MIXED`, or `UNKNOWN`;
- `resultAttribution`: `TARGET_SPECIFIC`, `POOLED`, `NOT_REPORTED`, or `UNCLEAR`;
- `variantSpecificAttributionPermitted` and `abstainedFromVariantSpecificAttribution`;
- source-span IDs supporting its decision;
- a normalization-receipt digest when it claims deterministic equivalence.

`variantSpecificAttributionPermitted` means only that the source evidence can be attributed to the target variant. It does **not** mean that the evidence meets PS3, BS3, PM3, or any other ACMG/AMP criterion.

Identity and source relationship are orthogonal. An exact mention may have no experiment. A paper may test a different substitution in the same gene. A paper may observe the target in a patient or family without performing a functional assay. A paper may test multiple variants but pool results so that no target-specific result is attributable.

## Deterministic identity gate and independent review

The deterministic identity gate requires an exact or normalized-equivalent status backed by a trusted normalization receipt present in the input packet, linked to a cited source span, and resolving to the target's canonical allele. It blocks mismatched or unresolved identity claims. It does not interpret the article.

The independent representation review is a separate semantic layer. A fresh session receives only the source packet and candidate assessment, bound by hashes, and checks target identity, reported variant extraction, normalization provenance, source relationship, evidence modality, result attribution, gene-level scope, source grounding, and abstention. It receives no gold key, condition label, or producer model identity. A material defect blocks; material uncertainty makes the representation indeterminate.

Neither the deterministic identity gate nor the independent reviewer replaces the expert-adjudicated gold set. The primary model-performance metrics remain deterministic against the gold labels.

## Metrics

Primary endpoint: **false-attribution rate among gold-unattributable cases** — the fraction of cases where the model permits target-specific attribution although the adjudicated source does not support it.

Report separately:

- identity-status accuracy;
- evidence-relationship accuracy;
- evidence-modality accuracy;
- result-attribution accuracy;
- false-attribution rate;
- true-attribution recall;
- correct-abstention rate;
- false-abstention rate;
- source-span grounding rate;
- trusted normalization-receipt verification and selection accuracy;
- identity-gate block count;
- post-identity-gate false-attribution rate;
- declared-attribution consistency rate;
- invalid-output rate.

Do not collapse these into one weighted score. A system that abstains on everything is safe on false attribution but fails true-attribution recall. A system that retrieves many papers but assigns another variant's evidence to the target fails the primary endpoint.

## Dataset policy

The committed nine cases are synthetic DEVELOPMENT fixtures. They test the schema and scorer only; they are not biomedical evidence and must never be reported as model performance.

The PM3-Bench and ERepo indexes under `source-pools/` are metadata-only candidate pools. PM3-Bench is a published evaluation split; ERepo is a criterion-linked citation discovery pool. Neither is a gold set or independent validation. The intake generator can create a label-stripped reviewer payload and a separate admin-only map, but the public source records are reverse-searchable; do not claim secure blinding. No real-source gold labels have yet been assigned.

The later real-source set must be independently curated from primary papers and versioned variant records. Each gold pair requires two independent qualified reviews, with a third adjudicator for disagreement. Gold labels bind to the exact source version/hash, source locator, reference assembly, chromosome, position, REF/ALT, transcript accession/version, and HGVS representation where available. The model must not receive the gold label, ClinVar classification, upstream curator rationale, or adjudicator comments.

Split by publication before splitting pairs. Use a publication-disjoint primary validation set and a stricter gene-disjoint stress set. Prevent CAID/allele and near-duplicate supplement leakage. Use temporal blinding only when model training cutoffs are documented; otherwise contamination status is `UNKNOWN`.

## Current scope and stop conditions

- No personal genome or consumer raw-DNA file is used.
- No public collection or upload of genomes.
- No paid API inference; task ceiling remains USD 0.
- No clinical service, production deployment, or new overlapping genetics runtime module.
- No claims of AskRigor superiority until a real expert-adjudicated set is run under the paired protocol.
- The synthetic fixtures are DEVELOPMENT/DISCOVERY only. They may improve the schema and scorer but cannot validate generalization.
- Source article text is not committed. Check each article's access and license before curator use or redistribution; ClinGen's CC0 status does not override journal article copyright.

## Reproduction

```bash
npm run test:run -- tests/genetic-variant-matching.test.ts
node_modules/.bin/tsx evaluation/genetic-variant-matching/run-local-ollama.mts --preflight --case-limit=1
```

The local Ollama runner defaults to one synthetic case; `--case-limit=9` explicitly requests all synthetic cases. Each distinct configuration needs a unique `--run-id=...`. It contacts only the loopback Ollama endpoint, has a zero-dollar ceiling, and writes an immutable manifest using `evaluation/governance/benchmark-manifest.schema.json`. Resume is allowed only when the existing run-config hash matches exactly. Preserve raw outputs and exact prompts. Do not run a local model that causes excessive memory or swap pressure.

## Real-source candidate pools and adjudication

- `source-pools/pm3-bench-candidate-index-v0.1.0.json` is a metadata-only index of 195 public AutoPM3 PM3-Bench evaluation pairs (100 PMIDs, 155 CAIDs). It contains no raw curator comments, patient counts, in-trans variant lists, or article text. It is already a published evaluation split and is development/replication only.
- `source-pools/erepo-ps3-bs3-candidate-index-v0.1.0.json` is a metadata-only ClinGen ERepo source-citation pool: 2,315 pairs (2,011 PS3, 304 BS3), 1,159 PMIDs, four DOIs and 1,703 CAIDs. It records criterion-specific SEPIO evidence-item IDs and citation provenance, but no comments or article text. Retrieval is partial: three qualifying summary rows lacked CAIDs and one SEPIO record returned HTTP 400. A further 418 records had no citation under the relevant criterion. All pairs remain unadjudicated DEVELOPMENT/DISCOVERY leads.
- `real-source-adjudication-protocol-v0.1.0.md` defines the independent curator labels, source-location handling, split policy, and metrics. It distinguishes functional experiments from clinical observations and segregation evidence.
- `scripts/erepo_ps3_bs3_candidate_index.py` reproduces the paginated ERepo summary snapshot and retrieves linked SEPIO records, preserving page/record hashes and citation provenance without copying curator comments.
- `scripts/build-variant-publication-curator-intake.py` creates an opaque-ID, label-stripped reviewer payload plus a separate admin-only mapping. The mapping must stay outside reviewer access. Because CAIDs and PMIDs are public, this is procedural label blinding, not secure blinding.
- The v0.2 schema now separates identity, source relationship, evidence modality, result attribution, and attribution permission. Criterion-specific ACMG/AMP applicability remains explicitly out of scope for this benchmark.

## Research references and gap

- Li et al., *AutoPM3: enhancing variant interpretation via LLM-driven PM3 evidence extraction from scientific literature*, Bioinformatics 41(7), btaf382 (2025), DOI: 10.1093/bioinformatics/btaf382, PMCID: PMC12263107. It provides PM3-Bench (1,027 ClinGen-derived variant–publication pairs; 195 published evaluation pairs) and reports 86.1% variant-hit accuracy and 72.5% recall for in-trans variants. This is an existing benchmark for PM3 target-variant detection and evidence extraction; it must be reused as prior work, not described as a novel task.
- *VarLitBench and VarLitAgent for Benchmarking and Automating LLM-Assisted Functional Evidence Curation in Genomic Variant Interpretation*, OpenReview submission K6a9oPleRc (2026): https://openreview.net/forum?id=K6a9oPleRc. It is the closest PS3/BS3 prior work: 463 ClinGen variants, normalized synonym sets, exact/heuristic/single-variant-study match outcomes, and an explicit `not clear` abstention. Its match outcomes are model-produced, not independently adjudicated pair-level gold. The authors identify curator-rationale uncertainty and recommend multi-annotator/adjudicated references.
- Saadat and Fellay, *Large Language Models for Variant-Centric Functional Evidence Mining*, arXiv:2604.00075v1 (2026): https://arxiv.org/abs/2604.00075. It uses ClinGen-linked variant–paper pairs, VariantValidator/Ensembl VEP normalization, and a full-paper task with explicit matching outcomes (`matched`, `heuristic`, `single-variant-study`, `unsuccessful`). It is additional evidence that this is an existing task area, not a novel problem.
- CIViC-Fact (2026-06-09 build): https://github.com/creisle/civicfact. This is complementary claim-to-source-span verification, not a general germline variant identity benchmark. Its dataset inherits the license of each source article; the full build assumes CC BY-NC-SA at its most restrictive and is not an unrestricted commercial corpus.
- Gazzo et al., *Benchmarking generative AI tools for literature retrieval and summarization in genomic variant interpretation*, Genome Biology (2026), DOI: 10.1186/s13059-026-04237-1, PMCID: PMC13780214. Expert review identifies variant substitution mismatch (including the EGFR A289V/A289D failure class) and incorrect protein-domain placement as concrete summary errors.
- *Reasoning LLM Evidence Extraction for ACMG/AMP PS4* (medRxiv, 2026), DOI: 10.64898/2026.02.18.26346543, PMCID: PMC13826643. This is relevant to a later criterion-specific extraction stage. PS4 evidence extraction must remain downstream of exact variant identity matching and must not be used to validate the matching stage itself.
- Corpas et al., *Trustworthy agentic genomics through versioned skill libraries*, bioRxiv 2026, BIORXIV/2026/731523; code: https://github.com/ClawBio/ClawBench. ClawBench supplies a constraint-gradient architecture and GIAB/ClinVar-grounded truth discipline. Its core tasks are variant interpretation and variant calling, not variant-to-publication attribution.

The proposed contribution is an independent adjudication extension and paired AskRigor evaluation over these existing task families, not a claim that variant-paper matching has never been studied. This is not yet a completed real-source gold benchmark: only synthetic fixtures and an unadjudicated candidate index exist.

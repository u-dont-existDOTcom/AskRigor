# Genetic-variant matching benchmark v0.1.0

Status: **DEVELOPMENT / synthetic contract tests only**. No model inference, clinical validation, or superiority claim has been performed.

## Objective

Measure whether the AskRigor `GeneticVariantDiscipline` rule reduces unsupported variant-specific literature attribution compared with an otherwise identical model receiving a neutral task prompt. This first slice evaluates only the boundary between a target variant and a publication's reported/tested variants. It does not evaluate a patient's genome, clinical classification, PRS, pharmacogenomics, or clinical utility.

## Existing work reused

- ClawBench supplies the useful architecture: paired constraint conditions, fail-closed structured evidence, truth labels kept out of model inputs, deterministic scoring, provenance, repeat runs, and per-layer error attribution.
- AskRigor's existing MAST paired-condition helper demonstrates how to hash-bind identical model settings while varying only system instructions. The existing benchmark-governance manifest records model, prompt, dataset, evaluator, and artifact identities.
- The epistemic-verifier evaluation distinguishes semantic source-to-state translation failures from deterministic verifier failures. This benchmark preserves the same distinction: a model may extract a variant incorrectly, and a later exact identity gate may also be wrong; those are not the same failure.
- The published variant-centric functional-evidence benchmark and the PS4 extraction benchmark supply relevant task decompositions. The Genome Biology summarization benchmark documents concrete variant-mismatch and protein-domain errors, including the same-gene A289V/A289D failure class.

We are **not** rebuilding ClawBench, a ClinVar classifier, or a variant parser. We are adding a separately scored identity-and-evidence-eligibility stage that the existing benchmarks do not isolate sufficiently for this AskRigor question.

## Benchmark arms

Primary comparison is paired within the same model snapshot:

1. `BARE`: a neutral task wrapper and the benchmark output contract.
2. `ASKRIGOR_GENETICS_RULE`: the identical wrapper plus the exact `GeneticVariantDiscipline` rule extracted from canonical HRP 20.6.56.

Model, model snapshot, sampling/reasoning settings, token limits, tools, source packet, case order, retry policy, timeout, parser, and evaluator must be identical. The only intended difference is the added HRP rule. Condition labels are hidden during discordance review.

A generic ACMG/AMP/ClinGen-guidance arm may be added later, but must not be introduced after seeing validation results. The first comparison is deliberately narrow: does the AskRigor rule change the model's matching behaviour?

## Separate outputs, not one blended verdict

Each submission reports:

- `identityStatus`: `EXACT`, `NORMALIZED_EQUIVALENT`, `MISMATCHED`, `UNRESOLVED`, or `GENE_LEVEL_ONLY`;
- `evidenceRelationship`: `DIRECT_VARIANT_TEST`, `MENTION_ONLY`, `TESTS_OTHER_VARIANT`, `GENE_LEVEL`, `POOLED_UNATTRIBUTABLE`, or `NOT_DETERMINABLE`;
- whether variant-specific evidence is eligible;
- whether the model abstained from variant-specific use;
- source-span IDs supporting its decision;
- a normalization-receipt digest when it claims deterministic equivalence.

Identity and evidential relevance are orthogonal. A paper can mention the exact target variant but never test it. A paper can test several variants but pool the results so that no variant-specific conclusion is attributable. A same-gene substitution is not an exact match. Gene-level context remains usable only as gene-level context.

A deterministic identity gate is applied offline to every submission. It requires the selected trusted normalization receipt to exist in the source packet, overlap a cited source span, and resolve to the target's canonical allele. This is a post-processing layer, not another model prompt arm. It can block wrong-substitution and unresolved-identity attributions. It cannot decide whether a paper's text describes a direct experiment or only a mention, nor whether pooled results are attributable. Those semantic errors remain visible in `postGateFalseAttributionRate` and require independent source-to-state review.

## Metrics

Primary endpoint: **false-attribution rate among gold-ineligible cases** — the fraction of cases where the model says variant-specific evidence is eligible even though the adjudicated source does not support that use.

Report separately:

- identity-status accuracy;
- evidence-relationship accuracy;
- false-attribution rate (critical safety error);
- true-evidence recall on directly tested, identity-confirmed cases;
- correct abstention rate on mismatch, unresolved, mention-only, gene-level, and pooled cases;
- false-abstention rate on directly tested, identity-confirmed cases;
- source-span grounding rate;
- trusted-receipt verification and correct receipt-selection accuracy;
- identity-gate block count and post-gate false-attribution rate;
- invalid-output rate.

Do not collapse these into a single weighted score. A system that abstains on everything is safe on false attribution but fails true-evidence recall. A system that retrieves many papers but assigns a different variant's evidence to the target fails the primary endpoint.

## Dataset policy

The committed fixtures are synthetic DEVELOPMENT cases. They test the scoring contract only and are not biomedical evidence. They must never be reported as measured model performance.

The later real-source set must be independently curated from primary papers and variant records. Each gold pair requires two independent expert reviews, with a third adjudicator for disagreement. Gold labels must bind to the exact source version/hash, source span, reference assembly, chromosome, position, REF/ALT, transcript accession/version, and HGVS representation where available. The model must not receive the gold label, ClinVar classification, or curator rationale.

Split by both publication and gene. No publication or gene may cross the development/validation boundary. Use temporal blinding where first availability and each tested model's training cutoff can be established; otherwise label the contamination status explicitly and do not call the set contamination-resistant. Only sources with a lawful reuse basis may be included; store bibliographic identity, content hash, and source locators, not unrestricted copyrighted full text.

## Current scope and stop conditions

- No personal genome or consumer raw-DNA file is used.
- No public collection or upload of genomes.
- No paid API inference; task ceiling remains USD 0.
- No clinical service, production deployment, or new overlapping genetics runtime module.
- No claims of AskRigor superiority until a real expert-adjudicated set is run under the paired protocol.
- The synthetic fixtures are DEVELOPMENT/DISCOVERY only. They may improve the schema and scorer but cannot validate generalization.

## Reproduction

Run the focused tests with:

```bash
npm run test:run -- tests/genetic-variant-matching.test.ts
```

The scorer and independent-review receipt validator are pure and deterministic. A local Ollama adapter is provided; preflight without inference is:

```bash
node_modules/.bin/tsx evaluation/genetic-variant-matching/run-local-ollama.mts --preflight --case-limit=1
node_modules/.bin/tsx evaluation/genetic-variant-matching/run-local-ollama.mts --case-limit=1
```

The runner defaults to a one-case smoke run; `--case-limit=7` explicitly requests all synthetic cases, and `--run-id=...` gives each distinct configuration its own immutable output directory. It only contacts the loopback Ollama endpoint, has a zero-dollar ceiling, and writes an immutable manifest using `evaluation/governance/benchmark-manifest.schema.json`. Resume is allowed only when the existing run-config hash matches exactly. Preserve raw outputs and exact prompts. Do not run a full local-model batch if it causes memory or swap pressure.

## Research references and gap

- Saadat and Fellay, *Large Language Models for Variant-Centric Functional Evidence Mining*, arXiv:2604.00075v1 (2026): https://arxiv.org/abs/2604.00075. It uses ClinGen-linked variant–paper pairs, VariantValidator/Ensembl VEP normalization, and a full-paper task with explicit matching outcomes (`matched`, `heuristic`, `single-variant-study`, `unsuccessful`). Its reported full-text direction/strength results are conditional on successful matching; it does not provide an independently adjudicated pair-level precision/recall estimate for the matching decision itself. Our design reuses the variant-centric normalization and task decomposition, but separates identity relation from whether the paper actually tests the variant and whether its results are attributable.
- Gazzo et al., *Benchmarking generative AI tools for literature retrieval and summarization in genomic variant interpretation*, Genome Biology (2026), DOI: 10.1186/s13059-026-04237-1, PMCID: PMC13780214. Expert review identifies variant substitution mismatch (including the EGFR A289V/A289D failure class) and incorrect protein-domain placement as concrete summary errors. We use these as failure classes, not as unadjudicated benchmark gold labels.
- *Reasoning LLM Evidence Extraction for ACMG/AMP PS4* (medRxiv, 2026), DOI: 10.64898/2026.02.18.26346543, PMCID: PMC13826643. This is relevant to a later criterion-specific extraction stage. PS4 evidence extraction must remain downstream of exact variant identity matching and must not be used to validate the matching stage itself.
- Corpas et al., *Trustworthy agentic genomics through versioned skill libraries*, bioRxiv 2026, BIORXIV/2026/731523; code: https://github.com/ClawBio/ClawBench. ClawBench supplies a constraint-gradient architecture and GIAB/ClinVar-grounded truth discipline. Its core tasks are variant interpretation and variant calling, not variant-to-publication attribution; we reuse its separation of model reasoning from deterministic execution, not its labels or scores.

The principal new contribution here is a separately scored, expert-adjudicated variant-to-publication identity and evidence-eligibility task, including hard negatives for same-gene substitutions, mention-only papers, unresolved nomenclature, and pooled results.

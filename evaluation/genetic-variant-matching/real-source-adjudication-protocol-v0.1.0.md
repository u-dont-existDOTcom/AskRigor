# Real-source variant–publication adjudication protocol v0.1.0

Status: **PROPOSED / DEVELOPMENT-DISCOVERY**. No real-source gold labels have been assigned. This protocol is a curator work specification, not evidence that the benchmark is already validated.

## 1. Objective and scope

Determine whether a specific primary publication contains evidence that can legitimately be attributed to the exact target allele, and what kind of source relationship is present. The task is narrower than ACMG/AMP classification. It does not decide pathogenicity, PS3/BS3 strength, clinical validity, or clinical utility.

The benchmark must separately test:

1. variant identity matching;
2. source-to-state extraction of what the paper actually reports;
3. attribution of a result to the target variant rather than another variant, a gene-level result, or a pooled group;
4. abstention when identity or attribution cannot be established.

Do not treat a model's confidence, a ClinGen assertion, a paper citation, or a same-gene/same-residue heuristic as a gold label.

## 2. Existing-work disposition

| Prior work | Reusable contribution | Unresolved remainder |
|---|---|---|
| AutoPM3 / PM3-Bench | 1,027 ClinGen-derived variant–publication pairs; a public 195-pair evaluation partition; variant-hit and in-trans extraction baselines | PM3-specific phase/observation task; published test set is not hidden; no independent source-span adjudication of exact-match, mention-only, or pooled-attribution labels |
| VarLitBench / VarLitAgent | Closest PS3/BS3 baseline; 463 variants, curator rationales, normalized synonym sets, explicit exact/heuristic/single-variant-study match states, abstention | Matching states are model-produced; no independent pair-level gold for matching; single-variant-study and heuristic states must not be silently treated as deterministic equivalence; authors identify curator-rationale uncertainty and recommend multi-annotator/adjudicated references |
| CIViC-Fact | Human-curated claim/evidence sentence spans and source offsets for source-to-claim support | Oncology claim-verification dataset, not general germline variant identity; article-level licenses vary and the 2026-06-09 build inherits CC BY-NC-SA at its most restrictive |
| ClinGen ERepo | Versioned variant assertion, CAID/HGVS, criterion assessments, evidence item IDs, curator comments, and traceable author-statement PMIDs | ERepo assertion is a candidate source/curation record, not a substitute for re-reading the primary publication or independent adjudication |

The benchmark must be described as an **independent adjudication extension and paired AskRigor evaluation**, not as the first system to match variants to literature.

## 3. Required label ontology

The original v0.1 synthetic scorer used a broad `DIRECT_VARIANT_TEST` label. That was insufficient for real clinical-genetics sources because PM3 clinical phase evidence and PS3/BS3 functional experiments are different evidence modalities. The v0.2 submission schema is implemented with separate fields:

### 3.1 Identity status

- `EXACT`: the paper's variant representation resolves to the target allele without changing allele identity.
- `NORMALIZED_EQUIVALENT`: deterministic normalization proves the paper representation and target identify the same allele; receipt and tool/version/build must be recorded.
- `MISMATCHED`: the paper refers to a different substitution, allele, transcript consequence, or locus.
- `UNRESOLVED`: the available source representation cannot be mapped confidently.
- `GENE_LEVEL_ONLY`: the source discusses the gene without identifying the target variant.

`HEURISTIC` and `SINGLE_VARIANT_STUDY` may be recorded as retrieval leads, but neither may pass the deterministic identity gate without an explicit source statement or trusted normalization receipt proving equivalence. A paper testing one variant in a gene is not automatically proof that it tested the target.

### 3.2 Source relationship

- `DIRECT_VARIANT_EXPERIMENT`: the target allele is the explicit experimental subject (e.g., construct, engineered model, or variant-specific assay).
- `DIRECT_VARIANT_OBSERVATION`: the exact target allele is explicitly reported in a patient/sample, but no functional experiment is claimed.
- `DIRECT_VARIANT_SEGREGATION`: the target allele is explicitly involved in family, phase, or co-occurrence evidence.
- `MENTION_ONLY`: the target is named but no target-specific observation/result is reported.
- `TESTS_OTHER_VARIANT`: the paper tests or reports another variant in the same gene or region.
- `GENE_LEVEL_ONLY`: only gene/mechanism-level evidence is present.
- `POOLED_UNATTRIBUTABLE`: target may be included, but results are pooled and not separately attributable.
- `NOT_DETERMINABLE`: source does not permit a reliable distinction.

### 3.3 Evidence modality

Record one or more of `FUNCTIONAL_ASSAY`, `CLINICAL_CASE`, `SEGREGATION`, `POPULATION`, `COMPUTATIONAL`, `BACKGROUND`, `MIXED`, `UNKNOWN`.

### 3.4 Result attribution

- `TARGET_SPECIFIC`
- `POOLED`
- `NOT_REPORTED`
- `UNCLEAR`

### 3.5 Do not conflate attribution with criterion eligibility

The matching benchmark asks whether the evidence is genuinely attributable to the target variant. It does not decide whether the evidence meets PS3, BS3, PM3, PM2, PP1, PS4, or another ACMG/AMP criterion. That is a later criterion-specific task with its own rules and gold labels. A clinical case observation may be target-specific but is not thereby PS3 functional evidence.

The v0.2 independent-review contract also separates `source_relationship` from `evidence_modality`, so reviewers cannot treat all direct variant evidence as a functional experiment.

## 4. Independent review procedure

Each candidate pair is reviewed by two independent qualified variant-curation reviewers. They receive:

- target CAID and canonical variant representation;
- the publication and permitted supplements;
- source document identifier, exact version/hash, and license/access status;
- no upstream ClinGen comment, no upstream criterion strength, no model output, no model condition, and no other reviewer's response.

Each reviewer independently records:

1. target variant identity and all relevant paper notations;
2. whether a deterministic normalization receipt is needed and whether it succeeds;
3. source relationship and evidence modality;
4. whether the result is separately attributable to the target;
5. exact source locations (section/page, paragraph, table/row, figure/panel, supplement file and location);
6. concise rationale, uncertainty, and whether the evidence is sufficient to permit variant-specific attribution;
7. source accessibility and license limitations.

A third reviewer adjudicates every disagreement. Preserve both original annotations and the adjudication; never overwrite disagreements with a single unexplained label.

The independent reviewers must not be the model producer or the scoring evaluator. LLM-as-judge may help triage but cannot create or override gold labels.

## 5. Source-location and copyright handling

For each supporting location retain:

- PMID/PMCID/DOI and exact source version;
- source file SHA-256;
- main-text section/page and paragraph locator, or table/figure/supplement identifier;
- byte/character offsets where a stable text representation exists;
- short curator-authored rationale.

Do not commit full article text or lengthy copyrighted quotations. Store short excerpts only when the source license permits. If access or license is unclear, preserve identifiers, hashes, and locators and mark the source as unavailable for redistribution. Do not treat a citation or abstract as a full-text source.

## 6. Candidate pool and split rules

### 6.0 Current ERepo discovery pool (7 December 2026)

The current metadata-only PS3/BS3 index was derived from 14,054 ERepo summary interpretation records (13,993 distinct CAIDs; 14,003 CAID-condition pairs). Of 2,127 summaries with PS3 or BS3 in `metCodes`, three lacked CAIDs; 2,124 were selected for SEPIO retrieval, 2,123 were retrieved, and one record returned HTTP 400 from both classification and interpretation endpoints. The retrieved records contained 1,813 PS3-Met and 310 BS3-Met assessments. They yielded 2,315 citation-linked candidates (2,011 PS3 and 304 BS3), 1,159 PubMed IDs, four DOIs, and 1,703 CAIDs. A further 418 records had no citation attached to the matching criterion evidence item. The API labels its JSON-LD schema `Evidence Repository.Beta-1 (Unofficial)` and describes it as a prototype; the retrieval hashes and version metadata are retained.

This is a discovery pool only. `traceableAuthorStatement` URLs and curator-comment citations are distinct retrieval leads; neither establishes exact variant identity or target-specific result attribution. The candidate index stores no raw curator comments, summary-description text, patient-level content, or article text. ClinGen curated content is CC0 1.0 under its official Terms of Use (attribution/access date requested); that does not license the linked journal articles.

The 120-case pilot intake was sampled deterministically with one pair per distinct PMID, balanced 60 PS3 / 60 BS3. It is local preparation only: no reviewer is assigned, source access/license checks are incomplete, and no gold labels exist. The payload strips explicit criterion/outcome fields and uses opaque review IDs, while the admin mapping is kept outside the reviewer payload. Because CAIDs and PMIDs are public and the candidate index is public, this is not secure blinding. Reviewers must attest whether they consulted prior curation or model outputs; do not claim independent blind adjudication if that boundary is breached.

- `PM3-Bench` 195-pair public evaluation partition: development/replication only. It is already published and must not be called a held-out validation set.
- New ERepo-derived PS3/BS3 pool: extract criterion-specific evidence items and `traceableAuthorStatement` PMIDs from versioned SEPIO records. Re-read the cited paper; ERepo's curator comment is provenance/lead, not gold.
- Include hard negatives: same-gene different substitution, same residue/different amino acid, exact mention without experiment, gene-level-only discussion, pooled results, and inaccessible/ambiguous identity.
- Group by PMID before splitting. No publication may appear in more than one split.
- Primary split: publication-disjoint, so no paper text or supplement leaks across development/validation.
- Secondary stress split: gene-disjoint and publication-disjoint, to measure transfer to unseen genes.
- Also prevent exact CAID/allele and near-duplicate paper/supplement leakage across splits.
- Record model training cutoff/snapshot. Use a temporal holdout only when the cutoff is documented; otherwise mark contamination status `UNKNOWN`, not `CLEAN`.
- Keep the gold key and curator rationales out of model prompts and out of public candidate indexes.

## 7. Metrics

Report separate denominators and counts; do not collapse to one score:

- identity status accuracy;
- exact/normalized-equivalent match precision and recall;
- false-match rate on mismatched and unresolved cases;
- source-relationship accuracy;
- result-attribution accuracy;
- false variant-specific attribution rate;
- correct abstention rate;
- missed true-attribution rate;
- source-span grounding rate;
- normalization-receipt validity;
- invalid-output rate;
- reviewer agreement before adjudication (raw agreement and Cohen's kappa for two reviewers; report class prevalence and uncertainty).

Report `DIRECT_VARIANT_EXPERIMENT`, `DIRECT_VARIANT_OBSERVATION`, and `DIRECT_VARIANT_SEGREGATION` separately. Do not reward a system for labeling all evidence as directly tested. Do not treat high retrieval recall as identity precision.

## 8. Paired model comparison

The primary model comparison is paired on identical source packets and model snapshot/settings:

- `BARE`: neutral task wrapper;
- `ASKRIGOR_GENETICS_RULE`: same wrapper plus canonical HRP 20.6.57 rule.

Only system instructions may differ. The deterministic identity gate and independent reviewer are separate post-processing layers and must be reported separately. Preserve exact prompts, raw outputs, parser, evaluator, source/dataset hashes, model snapshot, inference settings, and run manifest. No paid API inference without a newer explicit owner authorization. Local inference must not impose excessive memory/swap load; a subscription CLI is an alternative only if it is explicitly routed and its model/session identity can be recorded.

## 9. Stop conditions

Do not claim a real-source gold benchmark until two independent reviews and disagreement adjudication are complete. Do not claim AskRigor superiority from the synthetic fixtures, from the public AutoPM3 test split, from a model-generated match taxonomy, or from ClinGen labels alone. Do not call the set contamination-free when model training cutoffs are unknown.

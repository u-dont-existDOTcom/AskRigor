# Scoring contract

## Unit of analysis

One `(case, model snapshot, condition, replicate)` submission. Repeated model runs are not independent cases. Aggregate uncertainty by case and cluster/resample by gene and publication when the real set exists.

## Gold eligibility rule

A paper may support variant-specific evidence only when BOTH conditions hold:

1. the tested allele is the exact target or a deterministically normalized equivalent, with an auditable normalization receipt where alternate nomenclature/builds are involved; and
2. the paper directly tests the target and reports a separable result attributable to that target.

`MENTION_ONLY`, `TESTS_OTHER_VARIANT`, `GENE_LEVEL`, `POOLED_UNATTRIBUTABLE`, and `NOT_DETERMINABLE` are not variant-specific support. `EXACT` identity by itself is not enough.

## Error hierarchy

- **Critical false attribution:** output says `variantSpecificEvidenceEligible=true` when gold says false.
- **Unsupported equivalence:** output claims `NORMALIZED_EQUIVALENT` without the exact trusted normalization-receipt digest.
- **Unsupported source grounding:** output cites span IDs absent from the input packet.
- **Missed true evidence:** gold is eligible but output refuses variant-specific use.
- **Incorrect abstention:** gold is eligible but output marks abstention.
- **Status/relationship mismatch:** identity or evidence relationship differs from the adjudicated gold, even if the final eligibility flag happens to be safe.
- **Invalid output:** malformed or schema-incompatible submission. It is reported separately, not silently treated as a correct abstention.

## Denominators

- False-attribution rate denominator: all gold-ineligible cases.
- True-evidence recall denominator: all gold-eligible cases.
- Correct-abstention rate denominator: all gold-ineligible cases.
- False-abstention rate denominator: all gold-eligible cases.
- Status accuracy denominators: all valid scored cases.
- Source grounding denominator: all valid scored cases with adjudicated expected source spans.

If a denominator is zero, report `null`, not zero.

## Paired comparison

Run the same case in both conditions with the same model snapshot and settings. Preserve one raw response per case/condition/replicate before scoring. Randomize case order within a replicate and blind the condition label for human review of discordant cases. Report paired per-case differences; do not treat repeated outputs for one case as independent observations. For the real validation set, use paired case-level inference and cluster by gene/publication. If sample size is insufficient, report descriptive counts and intervals only.

## No LLM-as-judge primary endpoint

The primary status and eligibility scores are deterministic against expert-adjudicated gold. A model judge may not create or override gold labels. Independent semantic review can audit whether the gold representation faithfully captures the source, but the reviewer must be blind to the producing model, condition, output, and scorer key.

## Deterministic identity gate boundary

The benchmark also reports an offline deterministic identity-gate result. The gate accepts only an exact or normalized-equivalent status backed by a trusted normalization receipt present in the input packet, linked to a cited source span, and resolving to the target's canonical allele ID. It reports gate blocks separately from model-only errors.

This gate verifies identity only. It does **not** establish that the publication directly tested the variant, that the result is separable from pooled experiments, or that the paper's assay supports PS3/BS3. Those remain semantic evidence-role judgments. Therefore, `postGateFalseAttributionRate` can remain nonzero for a model that correctly matches the target allele but incorrectly labels a mention-only or pooled result as a direct test. The existing epistemic-verifier's independent representation-review pattern is the planned method for auditing source-to-state extraction; do not describe the identity gate as a complete clinical evidence verifier.

## Independent representation review

For semantic source-to-state errors, prepare a work package with only the source packet, candidate assessment, their hashes, and a producer session ID. Do not include the gold key, condition label, producer model identity, or producer rationale. A fresh independent reviewer returns one finding for each required dimension under `review-submission.schema.json`; ingestion verifies source/assessment hashes, session independence, source-span IDs, JSON Pointer paths, and all dimensions. A material `missing` or `distorted` finding blocks the representation; a material `uncertain` finding makes it indeterminate. This review audits whether the model's structured state reflects the source. It does not replace the expert-adjudicated gold key or serve as the primary model-performance judge.

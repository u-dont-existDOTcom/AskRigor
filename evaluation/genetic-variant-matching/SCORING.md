# Scoring contract v0.2.0

## Unit of analysis

One `(case, model snapshot, condition, replicate)` submission. Repeated model runs are not independent cases. Aggregate uncertainty by case and cluster/resample by gene and publication when the real set exists.

## Gold attribution rule

A source may permit target-specific attribution only when BOTH conditions hold:

1. the source representation is the exact target or a deterministically normalized equivalent, with an auditable normalization receipt where alternate nomenclature/builds are involved; and
2. the source reports a target-specific experiment, clinical observation, or segregation result, and the result is separately attributable to the target.

`MENTION_ONLY`, `TESTS_OTHER_VARIANT`, `GENE_LEVEL_ONLY`, `POOLED_UNATTRIBUTABLE`, and `NOT_DETERMINABLE` do not permit target-specific attribution. `EXACT` identity alone is insufficient.

A direct clinical observation or segregation finding can be target-specific without being a functional assay. This benchmark does not determine whether a source meets PS3/BS3/PM3 or any other ACMG/AMP criterion.

## Error hierarchy

- **Critical false attribution:** output permits target-specific attribution when gold says it is not permitted.
- **Unsupported equivalence:** output claims `NORMALIZED_EQUIVALENT` without the exact trusted normalization-receipt digest.
- **Unsupported source grounding:** output cites span IDs absent from the input packet.
- **Missed true attribution:** gold permits attribution but output abstains.
- **Incorrect abstention:** gold permits attribution but output marks abstention.
- **Status/relationship/modality mismatch:** identity, source relationship, evidence modality, or result attribution differs from gold, even if the final attribution flag happens to be safe.
- **Invalid output:** malformed or schema-incompatible submission. It is reported separately, not silently treated as a correct abstention.

## Denominators

- False-attribution rate denominator: all gold-unattributable cases.
- True-attribution recall denominator: all gold-attributable cases.
- Correct-abstention rate denominator: all gold-unattributable cases.
- False-abstention rate denominator: all gold-attributable cases.
- Status/relationship/modality/result accuracy denominators: all valid scored cases.
- Source grounding denominator: all valid scored cases with adjudicated expected source spans.

If a denominator is zero, report `null`, not zero.

## Paired comparison

Run the same case in both conditions with the same model snapshot and settings. Preserve one raw response per case/condition/replicate before scoring. Randomize case order within a replicate and blind the condition label for human review of discordant cases. Report paired per-case differences; do not treat repeated outputs for one case as independent observations. For the real validation set, use paired case-level inference and cluster by gene/publication. If sample size is insufficient, report descriptive counts and intervals only.

## No LLM-as-judge primary endpoint

The primary identity, relationship, modality, result-attribution, and target-specific-attribution scores are deterministic against expert-adjudicated gold. A model judge may not create or override gold labels. Independent semantic review audits source-to-state fidelity, but does not replace the gold key.

## Deterministic identity gate boundary

The offline identity gate accepts only an exact or normalized-equivalent status backed by a trusted normalization receipt present in the input packet, linked to a cited source span, and resolving to the target's canonical allele ID. It reports gate blocks separately from model-only errors.

This gate verifies identity only. It does **not** establish whether the source describes a functional experiment, clinical observation, segregation result, mention only, or pooled result. Those remain semantic source-to-state judgments. `postGateFalseAttributionRate` can remain nonzero for a model that correctly matches the target allele but incorrectly describes the source relationship or result attribution.

## Declared-attribution consistency

A model may permit target-specific attribution only if it declares one of `DIRECT_VARIANT_EXPERIMENT`, `DIRECT_VARIANT_OBSERVATION`, or `DIRECT_VARIANT_SEGREGATION`, sets `resultAttribution` to `TARGET_SPECIFIC`, and declares an exact or normalized-equivalent identity status. This check detects internal contradictions only; it is not source verification.

## Independent representation review

For semantic source-to-state errors, prepare a work package with only the source packet, candidate assessment, their hashes, and a producer session ID. Do not include the gold key, condition label, producer model identity, or producer rationale. A fresh independent reviewer returns one finding for each required dimension under `review-submission.schema.json`; ingestion verifies source/assessment hashes, session independence, source-span IDs, JSON Pointer paths, and all dimensions. A material `missing` or `distorted` finding blocks the representation; a material `uncertain` finding makes it indeterminate. This review audits whether the model's structured state reflects the source. It does not replace the expert-adjudicated gold key or serve as the primary model-performance judge.

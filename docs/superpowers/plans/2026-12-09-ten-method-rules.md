# W35b: Ten research method rules

Add the ten method rules approved in owner answer 480a to the canonical HRP and Universal files in their agreed wording and locations. Record the exact edits, update the running manifests, and add five release acceptance cases and a design decision.

| Gap | File | Placement |
| --- | --- | --- |
| 1 | HRP | `earlier_detection_comparison` after `diagnostic_accuracy` in `StudyDesignCapabilityMatrix` |
| 2 | HRP | `StudyTrustworthinessScreen` after `IntentAttributionScale` in `EvidenceQualityBiasAndCOI` |
| 3 | HRP | Last paragraph of step `QA9`, on treatment chosen because of the condition |
| 4 | HRP | `UnmeasuredCauseStrength` after `CausalInferenceDiscipline` in `StatisticalAndClinicalInterpretation` |
| 5 | HRP | `test_negative_or_care_seeking_sample` after `case_control` in `StudyDesignCapabilityMatrix` |
| 6 | HRP | `instrumental_variable_or_natural_assignment` after `self_controlled_design` in `StudyDesignCapabilityMatrix` |
| 7 | HRP | Recall after the outcome, inside `SupportingChecks` before the paragraph on aggregate and subgroup findings |
| 8 | HRP | `AdjustmentForMediatorsAndCommonEffects` immediately after `UnmeasuredCauseStrength` |
| 9 | Universal | `Conclusion-versus-result check` immediately after `Citation-entailment check` in `point_of_generation_checks` |
| 10 | HRP | `MissingOutcomeHandling` after `SupportingChecks`, before `RiskContextualization` |

Draft versions are HRP `20.6.55` and Universal `20.5.49`. Use the UTC date of the version commit and re-pin at merge.

This draft is stacked on the documentation-only draft #640 at `5dc70719`, including the Chapter 49 correction from the independent review of `664ae452`. Its methods audit supplies the background while a separate branch keeps the rule diff reviewable. If #640 merges, move the base to `main` if GitHub has not already done so. If it closes unmerged, record a `NEEDS ANSWER` comment.

## Merge order with draft 635

When the second of the two drafts merges, keep both QA9 additions in order. Place #635's paragraph beginning “For decision-critical comparisons” first and W35b gap 3 immediately after it. Resolve version and revision history conflicts by the repository's merge-order rule.

## Checks

- Use Node `24.18.0` and `npm ci`. Verify the two base file SHA-256 hashes and the agreed SHA-256 for each inserted text.
- Check placement, XML, exact edit replay and rewind, manifest versions and dates, and byte-for-byte core sections. The HRP core remains 39,983 bytes, or 39,995 bytes as served.
- Run the targeted protocol tests with `--maxWorkers=2` and `npm run typecheck`. Run `VITEST_MAX_WORKERS=2 flock /tmp/askrigor-verify.lock npm run verify` on the final head.
- Run `npm run check:private-maps -- range origin/research/users-guides-methodology-audit-20261205..HEAD`. Keep the frozen tool list and final-check blocking scope unchanged.
- Verify the five worked cases and include them in the next release's acceptance. The owner's approval is required before release.

Status: All ten insertions, manifest pins, edit history, rewind and protocol tests, release acceptance cases, and the design decision are committed. The targeted suite passed 941 tests in 89 files, and typecheck passed. The prepublication private-map check passed. The [draft #656 checklist and description](https://github.com/u-dont-existDOTcom/AskRigor/pull/656) record the current head, its verification and the remaining release acceptance work.

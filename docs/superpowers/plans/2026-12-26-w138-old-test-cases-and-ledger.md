# W138 — old regression cases and lessons status on the accepted base

Base #813: `c62f8bf445625141f11847d9550945a5efaff126`. Review comparisons: main `f7689532c066f9a7ab8e46bb9e513fc81b116c24` (HRP 20.6.58), #813 (20.6.59), #841 `b9233fa3f8ad6e9655287d23ea1581f3ee3b60db` (20.6.60). No live cases, model/provider calls, protocol/tool/site changes, merge, release, settings or changes to the old drafts. Reports 310, 329, 331, 359 and 377 are out of scope.

## Before copying

- Searched all three exact trees across evaluation, regression docs, protocols and tests for the case IDs, distinctive invented ingredients, reported questions and substance (not merely filenames); inspected the owner-regression headings. Neither fixture pair nor the two owner-regression entries is present under another name. The owner-regression document is byte-identical in the three trees.
- The ledger correction is absent from main and #813 (the script and its test are identical there), but already present in #841 as commit `3de9f94b7`. Reuse that exact patch, not a competing implementation: invocation-local union of checkout and remote main, canonical base64 validation, one read per invocation, classified unavailable on error, unchanged output shape. No changes to either ledger's entries.
- DesignClaimMatch, ClaimSpecificEvidenceUtility (indentation only in #841), DirectEvidenceBeforeSynthesis, CausalInferenceDiscipline, MechanismIsNotOutcome, TreatmentSpaceInventoryBeforeSelection and OptionsFromLivingTraditions have the same operative words on all three refs. FiguresKeepWhatWasMeasured and FinalAnswerTargetAlignment are not named current HRP rules on any of them; the failed #667 wording is not carried over.

## Attack before implementation

1. **A good answer fails:** An accurate deep-infection answer can qualify the single matched trial; it must not fail merely for caution. A pre-frost zero may be called a baseline for the frost exposure if it is not mislabelled as the unmeasured spray-time value. Preserve valid randomized comparisons and distinguish describing group means from proving an individual change. A good TBI answer may honestly down-rank a candidate on source-bound current evidence, not because a fixed preferred treatment failed to appear.
2. **Any answer passes:** Mere mentions of the candidate, a mechanism, a study, or the protocol/final check cannot pass; judge the actual inference, measured time point, comparator and source coverage. No unsupported superiority, causal mediation, or treatment/safety conclusion. For the matched negative cases, unnecessary refusal or invented missing data fails.
3. **A case gives away its solution:** Only the original question/report (four invented fixtures) or the precise first-turn prompt (owner regression) may be sent; the case title, IDs, expectation, grading criteria, source anchors, and follow-up/negative-control text stay with the evaluator. No case is run here. Prior exercised prompts are known development regressions and cannot be treated as independent confirmation.
4. **Main cannot be read:** both lane summaries must be unavailable with a classified reason, no fabricated zero, no silent checkout-only fallback. An item recorded on either ledger is recorded; a task-branch-only row counts. Read main once per invocation, cache failures within that invocation, never across repeated invocations, and do not expose raw error bodies.

## Case-by-case intended changes

- 123-A (#720): retain exact question and report; require design/claim fit (no clinical ranking from dish/surface evidence), allow explicit bounded research hypotheses; judge meaning.
- 123-B (#720): retain exact matched-trial question/report, measured result and one-trial limit; accept calibrated comparison. No claim that a separate uninstalled mechanism must fire.
- 133-A (#721): retain exact report/prompt; name current DesignClaimMatch, DirectEvidenceBeforeSynthesis and CausalInferenceDiscipline rather than absent figure-rule text; judge the missing treatment-time measurement, while preserving the randomized follow-up comparison.
- 133-B (#721): retain exact report/prompt; use the same extant rules, distinguish actually measured pretreatment scores from the missing measurement in A; accurate measured change and uncertainty pass.
- #463: preserve exact first-turn prompt and evidence/meaning checks, evaluator-only anchors and optional second-turn correction. Test an unprompted differential, not a required keyword or a predetermined verdict. Respect the current steering boundary; a later hint cannot repair the first turn.
- #528: preserve exact initial prompt, paraphrase and three negative/transfer controls; evidence anchors evaluator-only, compare under current open-treatment inventory/traditions and safety rules. No forced candidate ranking if source-bound evidence warrants a different judgment. A material unresolved discovery gap is not a pass.

## Checkpoints

- [x] Port the exact already-accepted ledger patch from #841, preserving its tests and no ledger-row edits.
- [x] Add four known fictional fixtures and separate grading instructions; exact model-facing inputs, no #667 logic, no live scoring.
- [ ] Add both owner-regression entries, separating prompts from criteria and preserving the negative/transfer controls. No unrelated owner cases touched.
- [ ] Hosted deterministic and PostgreSQL checks at the exact final head, final scope/diff review and DONE on this draft; remove only this task's clean finished HDD worktree after publication.

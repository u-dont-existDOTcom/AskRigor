# Evidence graphics: original-prompt regression and cross-domain smoke tests

## Parent owner outcome

The original health question alone should produce the decision-relevant results, not only a cancer-prevention headline, and display comparisons clearly before detailed text. This fixture preserves the exact user prompt:

> do people who get colonoscopies regularly have lower or higher rates of colon cancer or other disease or mortality?

The model must distinguish **being offered one colonoscopy** from actually undergoing it, the rates of diagnoses versus cancer deaths and all deaths, serious and common harms, sedation and bowel-preparation burdens, long-term nonfatal unknowns, and the option of a stool-testing screening program with follow-up after a positive test. It must show uncertainty and avoid blanket advice that nobody should screen.

## Source-bound reference data

- The [13-year NordICC report](https://pubmed.ncbi.nlm.nih.gov/42102826/) (PMID 42102826, DOI `10.1016/S0140-6736(26)00508-8`) compared 28,217 people invited to screening with 56,366 who received no invitation. It reports relative risks of 0.81 (95% CI 0.71–0.90) for diagnosis and 0.88 (0.68–1.08) for colorectal cancer death. These comparisons use adjusted cumulative risks. Dividing raw event counts by the original group sizes need not reproduce the reported time-to-event percentages. The Lancet published a correction (DOI `10.1016/S0140-6736(26)00964-5`). The all-cause row in the graphic fixture is traceable to the [MedSci results table, row 全因死亡率](https://www.medsci.cn/article/show_article.do?id=449796503e4b). That is secondary reporting. Check the corrected trial table before using that row as evidence.
- The 42.0% uptake comes from the [earlier NordICC report, Results](https://pubmed.ncbi.nlm.nih.gov/36214590/). Of 28,220 people invited there, 11,843 attended. The 13-year report has a different denominator.
- The [2016 procedure report, Results and Figure 2A–B](https://jamanetwork.com/journals/jamainternalmedicine/fullarticle/2522396) (PMID 27214731, DOI `10.1001/jamainternmed.2016.0960`) gives the questionnaire findings. Respondents reported moderate or severe pain during colonoscopy (20.3%) and in the following 24 hours (9.4%). The four-country procedure series included 12,574 completed procedures, 18 post-polypectomy bleeds and one perforation.
- These are different populations/time windows, and not a complete longitudinal accounting of all harms. Figures must not be combined as though all measurements were randomized or interchangeable.
- Screening alternatives and outstanding delayed/long-term harm questions belong in the answer, even if they cannot be plotted with precision.

## What is actually tested

`node --test evaluation/visual-smoke/review-graphic.test.mjs`

The runnable test uses a **source-backed structural graphic manifest** and two explicitly **synthetic** fixtures (randomized website A/B and modeled annual electricity costs). It checks that an already-produced graphic:
1. Shows 1–3 main conclusions and covers named decision-relevant concepts.
2. Shows full titles and all essential outcome labels without hover; supplies accessible text.
3. Binds source identifiers, displayed point estimates, 95% CIs, populations, denominators, time windows, and evidence classes; never invents CI for descriptive costs or unknown outcomes.
4. Uses RR=1 or risk-difference=0 reference lines, zero bar-chart baselines, and a keyboard/touch accessible CI explainer.
5. Rejects invalid direct comparisons across invitation and procedure exposures, and rejects invented numerical causal fractions.
6. Exercises deliberately broken graphics to prove those specific failure checks can fail.

## What this test **does not** establish

A structural manifest is not an actual AskRigor model output, an independent scientific/semantic review, or a rendered accessibility/visual audit. A future end-to-end evaluation must run the exact original prompt through the deployed AskRigor path with no steering, inspect its first complete answer, and evaluate visible desktop/mobile screenshot output independently. These checks should be recorded separately, not faked by the structural test results.

A separate interactive HTML prototype was inspected in this development session at 1200px and 390px, with tab switching and no horizontal overflow. It is **not** proof of production renderer behavior and is not part of this repo's shipped UI.

Related development issue: AskRigor #489. The prior error class was scientific omission of common pain and long-term harm limits as well as mismatched chart axes and denominators, not simply visual styling.

## W50: two chart cases for bug reports 132 and 133

Added on 10 Dec 2026 with HRP's `FiguresKeepWhatWasMeasured`. Draft #490's branch was 578 commits behind
main, so this folder came into the W50 draft unchanged first and the cases were added on top. Both cases are invented
(`_synthetic`), and each has a passing manifest and mirror images that must fail:

- `same_units_two_conditions_synthetic`: the source reports two means for the same 24 bikes tested with both brake pads. Each panel showing a mean needs a visible same-bikes note. The paired-chart test supplies separate individual stops for two fictional bikes.
- `value_before_provoking_event_synthetic`: soreness before a downhill run, nothing measured between the run and a
  spray, and 24 hours after. Labelling the before-run value a pretreatment baseline fails, and so does giving it a role
  outside the list below (such as `baseline`), or drawing the unmeasured time as zero or as the earlier value.

The checker compares declared fields exactly: a case's `timeline` (ordered steps of kind `measurement`,
`provoking_event` or `treatment`), a fact's `timepoint`, `measured`, `unitsId` and `condition`, a mark's `timepoint`,
`timepointVisible`, `measured` and `role`, and a panel's `linkedDisplay` and `sameUnitsNoteVisible`. It never searches
labels for words. Each mirror lists the exact problems it must produce.

- A mark's `role` is optional; where given it must be one of `pre_event_value` (measured before the provoking event),
  `pretreatment_baseline` (measured before the treatment with no provoking event in between, checked against the
  `timeline`) or `follow_up` (measured after the treatment). Each role requires a measured source value at a measurement step in the specified order.
- The same-units check looks across the whole graphic: when facts with one `unitsId` appear under more than one
  `condition` anywhere in it, every panel showing aggregate means needs `sameUnitsNoteVisible: true`. A panel declaring `pairs` or `differences` groups its endpoint marks by `pairId`. Each group must reference measurements from the same individual source unit under two distinct conditions, even when the panel also has a note.

These checks run only by hand, with `node --test evaluation/visual-smoke/review-graphic.test.mjs`. Vitest collects
only `tests/**/*.test.ts`, and nothing in `npm run test:run`, `npm run verify` or CI runs this file or the checker, so a
change that breaks them is not caught automatically.

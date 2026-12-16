# Six research methods

The draft starts from the verified trial-interpretation draft at `e36bd6dc78be4ad7e66c68e60029b3a555649b01`. Decision 525.7a approves five new rules in HRP and a sixth passage within existing base-rate guidance. The coordinator still needs to identify the exact placement of the sixth passage.

## Exact passages

These SHA-256 digests cover each UTF-8 paragraph with single spaces and no trailing line break. The first five passages are high-priority rules in `StatisticalAndClinicalInterpretation`.

### A · MinimalImportantDifferenceAndCoreOutcomes after HardOutcomesFirst

`4202fc578dac655d9c0466421f7b198b3359d5e4b446202a695c0937234b7d2c`

> For a continuous symptom or function scale, before judging whether a change matters to patients, find a minimal important difference, preferring estimates anchored on what patients notice over rules of thumb such as half a standard deviation, and say how it was set. Judge the whole interval, with harms and burden, against it; a difference in group averages below it can still matter to some people, so check the share who reached it, where reported. For a claim that something works, note outcomes left out of an agreed core outcome set, preferably one built to the COS-STAD standards.

### B · AIPerformanceClaims after ModelCalibration

`0d5d6657f876f5b571f523b90f0e1065ae6a494fb258077acfd3adf4992df9b8`

> When judging how accurately an AI or machine-learning system performs, check a fair baseline; whether its test items could have been in its training data; whether the test measures the skill claimed; whether information from the test leaked into building or choosing the model; whether results hold on new unseen items, and for prompted or random systems across prompt wordings and repeated runs; calibration, for probability outputs; and what its errors cost. Mark a fact nobody published as unknown, and withhold a verdict only when the known flaws do not settle it.

### C · ResultsThatDependOnAnalysisChoices after Multiplicity

`6327fa21aeb0a7536ab07eebf3eace4655aea55813d9dabc5e67292160ed7550`

> When a result comes from an analysis that was not preregistered, or departs from its plan, and other defensible choices could change the conclusion, look for robustness, specification-curve, multiverse or many-analyst checks, and report where the credible estimates cluster and which choices move it most. If there are none, name the two or three choices that matter most and call the result conditional on them; stability across choices does not rule out a flaw in the design. Do not average results that answer different questions, or read the share of significant analyses as the chance the effect is real.

### D · MissingStudiesAndPredictionIntervals after MetaAnalysisInputQuality

`c9e20e98ba4a4fba6778ee23f43903606bde21b714afa30cc188f4bb0e31989f`

> When an effect pooled from separate studies supports a conclusion, check for studies and outcomes never reported (in trials, registered ones without results), and note when small studies show larger effects, which can be bias or a real difference between the studies. For a random-effects pooling, report the prediction interval beside the pooled interval, or say there are too few studies for a useful one. Treat funnel plots, which need about ten or more studies, and bias-adjusted estimates as checks of sensitivity, not proof.

### E · LowPowerOverstatesSignificantEffects after MissingStudiesAndPredictionIntervals

`5decdfe09ab49ebc9bd65d716daca2abc6ab729cfc7c34cdbb82219004f0ee07`

> When a significant benefit or effect rests on low power (a small study of a modest effect, few events, or a trial stopped early for benefit with few events), say its size is likely overstated and, at very low power, that even its direction may be wrong; prefer larger or completed studies of equal or stronger design; otherwise say the true effect is likely closer to zero, without inventing a correction. This never discounts a harm signal or a measured exceedance.

### F · Reference classes, awaiting an existing host

`a8714d447d7236c560c9fd11618f5c64e9093d3f45ed48f94454df0cead9b0b8`

> For the chance of an uncertain outcome with no exact worked-out probability or published estimate to report, use a validated prediction model if one fits; otherwise start from how often it happened in a stated class of similar cases and adjust for this case's specifics with evidence, not guesswork. When the class is debatable, show how the answer moves with another reasonable class. Give a probability or a range when the evidence supports one; otherwise say why none can be given.

## Why the passages add something

- A extends `ClinicalMeaning` and FS220. Those cover clinical importance and fair comparisons. A distinguishes patient anchors from heuristics, examines the entire interval and asks which agreed outcomes are missing.
- B extends `ModelCalibration` from predictive validation to training overlap, leakage, prompt variation and error costs. The observation that the prompt-wording part rests on search only describes its evidence basis. It stays out of the rule.
- C extends `Multiplicity` and `CausalInferenceDiscipline` by asking where estimates cluster across defensible choices. The adjustment and missing-outcome guidance in #656 each handle one kind of choice. C addresses what the choices do together.
- D complements `Heterogeneity` and `MetaAnalysisInputQuality` by checking what did not get published and contrasting a new setting with the pooled mean. `IdenticalResultsAcrossPublications` checks for possible duplicates before deciding whether there are distinct studies to pool.
- E covers inflation among significant low-power results, left open by #656. The separate option to calculate power across plausible effects was never put to the owner and stays out.
- F adds how to choose and vary a reference class when no direct estimate fits. The existing guidance covers baseline frequency and risk labels. Reports 78 and 79 have more specific remedies in the precautionary advice rule and the untreated-rate draft #589 respectively.

## Placement of F

Where should F go? The placement in 525.7a is “folded into the existing base-rate sentences.” I recommend appending the approved paragraph verbatim inside HRP `RiskAdjectiveRequiresReferenceClass`, immediately before its closing tag. This keeps the existing population and rate instructions together, covers a missing probability estimate and avoids duplicating the rule. It adds 500 bytes including HRP wrapping and indentation, excluding revision metadata. The core is unchanged.

| Candidate | Where | What it says now |
|---|---|---|
| HRP `RiskAdjectiveRequiresReferenceClass` | main line 2514, `ResearchQuestionAndEstimandGate` (not core) | name the reference population; "Prefer numbers and ranges. When no reliable number exists, say that the rate is not well quantified." |
| HRP `PrecautionaryAdviceTradeoff` | line 4060, `QuantitativeRiskAndResearchAudit` (not core) | bug report 78's remedy: how many out of 100 who act would lack the condition |
| HRP `RiskContextualization` | line 4045, same section (not core) | absolute risk beside adjacent risks and doing nothing |
| HRP `FunctionalMedicineHypothesisRanking` | line 4949, `<Dimension>Base rate.</Dimension>` (not core) | the only HRP line that says "base rate" |
| Universal `normality_base_rate_gate` | lines 805 to 824 (not core) | Universal's base-rate gate, for questions of how common or normal something is |
| Universal `reasoning_selection` | line 278 (not core) | "assess source quality, base rates, effect sizes" |
| Universal `point_of_generation_checks` | line 1052 (not core) | the "Normality/base-rate check" question an answer asks itself |
| Universal health section | line 1369 (core: may not change) | "Rank hypotheses by base rate ... separate population-average incidence from conditional risk" |

The other two original candidates, Universal `normality_base_rate_gate` and `reasoning_selection`, would each add 486 bytes as a separate paragraph (484 plus two line breaks). The former targets commonness and the latter is a compact list. Either also requires a new Universal version and history. Both together add 972 bytes and repeat the same passage. The other rows serve different, narrower purposes or are ineligible. I will hold F until the coordinator confirms a location.

## Integration and verification

This branch follows #700. Drafts #575, #577, #631, #635, #656, #667 and #680 also touch HRP. The later integration must take the next available number, preserving both histories and refreshing pins and vocabulary. None of those drafts is a source for these edits.

Record the exact edit pairs and reverse them to the base hash. Compare every core section in each protocol. Test rule placement, wording and the shape of the 37 invented cases. The coordinator will run them against today's rules as control before the owner considers a release. No live model run, tool, account or release change belongs to this draft.

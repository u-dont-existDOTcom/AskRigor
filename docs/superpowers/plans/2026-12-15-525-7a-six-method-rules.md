# Six research methods

The draft starts from the verified trial-interpretation draft at `2153cd6399070f15ff62f7417c8ad0c4a9e9c8e3`. Decision 525.7a approves five new rules in HRP and a sixth passage within existing base-rate guidance. F follows the five existing sentences in the Critical rule `RiskAdjectiveRequiresReferenceClass`.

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

### F · Reference classes in RiskAdjectiveRequiresReferenceClass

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

On 16 December 2026 the coordinator confirmed the placement in HRP’s `ResearchQuestionAndEstimandGate`. The host already names the reference population and asks for numbers or ranges. F adds how to estimate an uncertain outcome and when to explain why no estimate is possible. Appending it verbatim adds 500 bytes with indentation and wrapping, excluding the revision entry. It leaves the core unchanged.

For the release question, F inherits the host’s Critical priority. A through E are High. The narrower precaution and risk-comparison rules would restrict F’s scope. Adding it to Universal would duplicate guidance or require changing a different protocol.

## Integration and verification

This branch follows #700. Drafts #575, #577, #631, #635, #656, #667 and #680 also touch HRP. The later integration must take the next available number, preserving both histories and refreshing pins and vocabulary. None of those drafts is a source for these edits.

Record the exact edit pairs and reverse them to the base hash. Compare every HRP core section to its previous bytes. Test rule placement, wording and the shape of the 37 invented cases. The coordinator will run them against today's rules as control before the owner considers a release. No live model run, tool, account or release change belongs to this draft.

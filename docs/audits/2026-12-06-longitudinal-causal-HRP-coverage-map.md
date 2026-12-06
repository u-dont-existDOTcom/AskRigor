# HRP coverage map: longitudinal causal-method gate

Task: `askrigor-longitudinal-causal-method-gate-v1`  
Baseline: AskRigor main, HRP SHA `977afe1941f5e973ec535a4a73b21b08bff01f9c`, Universal SHA `5e2ab16e9c2143341fd9c7bcb255ae420cd1e99b`, Project router SHA `2d8e2baa4181c5a8a7d26e4abca5d93d02353260`.

## Exact existing coverage

| Existing component | What it already requires | Relation to candidate |
|---|---|---|
| HRP `StudyMethodReliabilityGate` | Full methods/results for decision-important studies; source/version; population and selection; intervention/comparator; allocation/deviations; attrition/missing data; outcome measurement; uncertainty; harms; funding/COI; data/code, replication and evidence ancestry | Provides the study audit home and broad method-review discipline. Does not explicitly enumerate treatment-confounder feedback, sequential positivity, g-method selection, weight diagnostics or clone/artificial-censoring mechanics. |
| HRP `StudyDesignCapabilityMatrix` | States what RCTs, cohorts, self-controlled, case-control, case-only, ecological, passive/active surveillance and other designs can/cannot estimate; includes target-trial emulation as a named design method | Supports design/claim matching and warns that self-controlled designs do not automatically eliminate time-varying confounding, event-dependent exposure, carryover or informative observation. Does not give an operational g-method audit. |
| HRP `StatisticalAndClinicalInterpretation/CausalInferenceDiscipline` | Use causal diagrams, target-trial logic, negative controls, sensitivity analyses and temporality; multivariable adjustment alone does not imply causality | Correct high-level causal discipline; too general to ensure correct identification assumptions or estimator diagnostics for longitudinal treatment strategies. |
| HRP `PatientHistoryAndRecurrenceEvidenceGate/LongitudinalCausalConstraintMap` | For an individual patient's history, extract 3–7 high-information longitudinal constraints and test leading hypotheses against the full history; separate phenotype from etiology | Important existing longitudinal causal rule, but its scope is patient-history/differential reasoning. It is not a study-method gate and must not be counted as coverage of study-level positivity, weighting or strategy emulation. |
| Project router `PROJECT_INSTRUCTIONS.md` | Defines exact claim, population, exposure/intervention, comparator, outcome and horizon; applies longitudinal gates to histories, surveys and dialogue | Provides research framing and activates the patient-history rule; does not add study-level g-method mechanics. |
| `study-method-audit.ts` | Thirteen fixed audit domains, source-block-bound findings, explicit support/cannot-support capabilities, numeric figure verification, publication-integrity linkage | The existing substrate can carry source-linked narrative findings in its current domains. It has no typed fields for treatment-history models, sequential positivity, weight distributions, clone-level strategy deviations or artificial-censoring weights. |

## What is already covered (do not duplicate)

1. Full-text-first source audit and exact source/version identity.
2. Population, eligibility, exposure/intervention, comparator, outcomes and horizon.
3. Study design capability and limits; target-trial alignment at a conceptual level.
4. Confounding, temporality, negative controls and sensitivity analysis as general requirements.
5. Attrition, censoring, missingness and denominator review in general terms.
6. Exact intervention/program and comparator specification, fidelity and deviations.
7. Explicit support and non-capability statements tied to source blocks.

## Residual candidate gap (study-level only)

The following are not explicit, operational requirements in the inspected HRP / Project router / study-method audit code:

1. **Trigger discrimination:** decide whether the causal question actually concerns a time-varying treatment/exposure or dynamic strategy, and whether prior treatment affects a later confounder that predicts subsequent treatment and outcome. Repeated measures alone must not trigger.
2. **Method/estimand match:** distinguish MSM-IPTW, parametric g-formula, structural nested models/g-estimation, dynamic/history-adjusted MSMs, sequential trial emulation and clone-censor-weight designs; explain why the selected method matches the estimand when alternatives materially differ.
3. **Sequential identification:** explicitly audit consistency/well-defined strategy versions, sequential exchangeability, sequential positivity and no interference where relevant. Generic “confounders considered” is not equivalent.
4. **Weight diagnostics:** require treatment/censoring probability and cumulative weight distributions, tail quantiles, effective sample size/concentration, time/history/subgroup support, and truncation sensitivity where weighting is used. Distinguish structural zero support from practical sparsity and model failure.
5. **Artificial censoring:** identify when clones/replicates are made, what makes each copy compatible with a strategy, the exact deviation/grace-period rule, whether the outcome occurs before deviation, which source population estimates the weights, and how artificial censoring differs from ordinary loss-to-follow-up.
6. **Estimand-specific censoring and adherence:** distinguish death as outcome versus censoring, treatment discontinuation under an initiation-strategy estimand, per-protocol adherence, administrative censoring, loss to follow-up, and censoring of a measured outcome below an assay limit.
7. **Resource interference:** distinguish a cap on average expected per-person use from a real capacity-allocation problem with interference/competition.

## Schema fit and smallest initial route

The current study-method audit has thirteen domains and no typed longitudinal-causal payload. A first candidate should therefore be a conditional review subroutine or section within the existing `StudyMethodReliabilityGate`, with its findings source-linked through the current audit domains. Do not add a new tool, database, schema, final-check gate or public runtime dependency before paired evaluation demonstrates a material benefit.

If the benchmark demonstrates that prose findings cannot reliably preserve the necessary fields, a later narrowly scoped typed extension can be considered. That is not yet justified. Any schema change must preserve existing receipts and support old-version parsing.

## Provisional disposition

**Adapt/compose, subject to paired benchmark.** Reuse the current study-method audit, design-capability matrix, target-trial logic, source-linked findings and general causal discipline. Add only the conditional longitudinal method details if the benchmark proves they improve critical-defect detection without raising false-positive trigger burden on negative controls.

## Important scope boundary

Do not confuse the patient-level `LongitudinalCausalConstraintMap` with the study-level candidate. The former tests a person's chronology, recurrence, dechallenge/rechallenge and functional trajectory before an individual differential. The latter tests whether a published study's causal estimand, longitudinal treatment process, identification assumptions, weighting and artificial censoring support its claimed causal estimate. They are related but not interchangeable.

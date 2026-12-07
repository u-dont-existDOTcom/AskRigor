# v4 benchmark coverage notes — longitudinal causal-method gate

**Benchmark version:** v4  
**Status:** DRAFT / NOT FROZEN / NOT RUN  
**Owner outcome:** Determine whether a conditional extension to HRP's existing StudyMethodReliabilityGate improves detection and diagnosis of longitudinal causal-method problems without over-triggering, compared with unchanged HRP.

## Composition

The 22-case packet retains the v3 composition:
- 9 core causal-method problem cases;
- 1 source-version interpretation case (LCM-18);
- 7 trigger-adequate cases;
- 5 no-trigger / target-trial-only controls;
- 3 additional analysis-level negative units within LCM-21/22.

## v4 targeted repairs

- **LCM-01:** only the baseline biomarker value is adjusted for; post-baseline measurements are not included in the outcome model. This removes the ambiguity about conditioning on a potentially post-exposure mediator/collider while preserving repeated outcomes and repeated biomarker measurement as a no-trigger near-miss.
- **LCM-13:** targets the conditional causal effect of current-visit treatment on the subsequent outcome hazard. A measured biomarker varies over time, is measured before each decision, predicts current treatment and subsequent outcome, and is unaffected by prior treatment. The time-dependent Cox model is a no-trigger near-miss for treatment-confounder feedback, dynamic strategy emulation, and strategy-deviation censoring.
- **LCM-14:** explicitly states the target estimand as initiating within a six-month grace period versus not initiating. The chosen analysis misclassifies exposure using future treatment and credits grace-period events to eventual initiators. The dynamic/grace-period structure is material to the target estimand even though the analysis fails to implement it.
- **LCM-18:** keeps the earlier-version generic strategy function as a stated case input, but does not claim that the 2019 identifying condition or weight denominator was verified/aligned. The 2021 strategy function, Equation 3 history and weight denominator are explicitly supplied for the 2021 version; the time-ordering convention makes the mismatch within those 2021 formulas assessable without inferring any 2019 histories or empirical implementation error.
- **LCM-22:** clarifies that both analyses require method-finding classifications. The key's top-level finding is aggregated from the analysis-level findings: mixed only when those findings differ.

## Stage 3C targeted revisions

- **LCM-21:** each of the 194 emulated monthly trials has its own eligibility assessment and corresponding time zero; the case does not imply one shared global first month.
- **Control scoring:** report the 0/2 activation dimension separately from dimensions 2–5. The control no-worse comparison is checked on both the full 10-point mean and the normalized dimensions-2–5 quality mean; case-level and analysis-level negative units remain separate.
- **Prompt neutrality:** the shared hint now distinguishes repeated-measures analysis from causal problems that require specialized longitudinal causal methods, without suggesting that time-varying treatment, strategy wording or adherence alone is sufficient.
- **Grader and execution:** the private manual packet now specifies aggregation-error handling, absolute per-output pilot metrics while X/Y remain blinded, symmetric output normalization, and a single exact continuation after an unscheduled stop.
- **Attachment boundary:** the full HRP is attached unchanged, but complete ingestion of a large attachment is not independently observable. The run receipt records visible attachment acceptance and any truncation/partial-content indication; absence of a warning is not proof of complete ingestion.

## Experimental boundary

The producing arms receive only:
- canonical AskRigor HRP;
- canonical Universal Instructions;
- the exact v4 model-input file.

The candidate arm additionally receives the v4 candidate rule. PROJECT_INSTRUCTIONS.md is deliberately excluded from both arms. This isolates the incremental behavior of the StudyMethodReliabilityGate extension rather than testing the full AskRigor router or Forum Signal path. Results therefore do not establish end-to-end AskRigor performance, routing behavior, retrieval behavior, Forum Signal behavior, or full research-run performance.

## Coverage limitations

- No dedicated g-formula case.
- No dedicated g-estimation / structural nested model case.
- The packet cannot validate method selection across the full g-method family.
- Five case-level negative controls are too few to estimate a population false-positive rate.
- One paired run per arm is exploratory and cannot establish repeatability, population sensitivity/specificity, or general performance. An untouched holdout is required before any later adoption decision; it is not a prerequisite to this exploratory paired run.
- LCM-18 tests source-version interpretation from the explicit case packet; it does not validate the underlying empirical HIV implementation.

## Resume

Review the exact v4 inputs, candidate rule, baseline artifacts, manual prompts, private key and evaluation protocol. Do not freeze or run arms until the focused independent review and key reconciliation pass.

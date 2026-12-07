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
- **LCM-13:** now targets a conditional causal effect of current-visit treatment on the subsequent outcome hazard. A pre-decision biomarker predicts current treatment and outcome but is explicitly unaffected by prior treatment. The case uses a time-dependent Cox model and is a negative control for treatment-confounder feedback, dynamic strategy emulation, and strategy-deviation censoring.
- **LCM-14:** explicitly states the target estimand as initiating within a six-month grace period versus not initiating. The chosen analysis misclassifies exposure using future treatment and credits grace-period events to eventual initiators. The dynamic/grace-period structure is material to the target estimand even though the analysis fails to implement it.
- **LCM-18:** keeps the earlier-version generic strategy function as a stated case input, but no longer claims that the 2019 identifying condition or weight denominator was verified/aligned. The 2021 strategy function, Equation 3 history and weight denominator remain explicit; the time-ordering convention makes the source-level mismatch assessable without inferring empirical implementation error.
- **LCM-22:** clarifies that both analyses require method-finding classifications. The key's top-level finding is aggregated from the analysis-level findings: mixed only when those findings differ.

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
- One paired run per arm is exploratory and cannot establish repeatability, population sensitivity/specificity, or general performance.
- LCM-18 tests source-version interpretation from the explicit case packet; it does not validate the underlying empirical HIV implementation.

## Resume

Review the exact v4 inputs, candidate rule, baseline artifacts, manual prompts, private key and evaluation protocol. Do not freeze or run arms until the focused independent review and key reconciliation pass.

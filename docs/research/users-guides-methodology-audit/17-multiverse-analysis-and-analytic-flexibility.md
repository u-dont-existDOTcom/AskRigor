# Multiverse analysis and analytic flexibility: general AskRigor synthesis

**Date:** 2026-12-07  
**Status:** Research synthesis and proposed integration map. Documentation only. No canonical HRP/Universal edit, runtime change, merge, release, or deployment.

## Executive answer

The multiverse work is substantially developed for the KCOR m206 case, but it has not yet been generalized into a complete AskRigor-wide method. This memo closes that conceptual gap at the research-design level and identifies what is already covered by AskRigor versus what remains unstructured.

The governing idea is:

> Do not judge a result only by whether one analysis was prespecified or whether one chosen model produced a plausible estimate. Identify the target question, expose the defensible ways of operationalizing and analyzing it, show how conclusions vary across those choices, test shared assumptions against plausible alternative worlds, and reserve independent data for claims of generalization.

This is not a mandate to enumerate every imaginable analysis, freeze discovery, average incompatible results, or treat a multiverse vote as a probability that a claim is true.

## 1. The word “multiverse” hides several different objects

They should be represented as related but separate layers, not crossed indiscriminately into one giant Cartesian product.

### 1.1 Target / estimand space: what question is being answered?

Register each materially distinct target before comparing analysis pipelines:

- target population, eligibility and cohort membership;
- exposure or intervention, comparator and treatment strategy;
- outcome construct, measurement and operational definition;
- time origin, follow-up horizon, event window and reference/anchor period;
- summary measure and scale;
- whether the target is descriptive, predictive, associational or causal;
- for causal claims, the counterfactual contrast and identification assumptions.

A change in population, outcome construct, exposure contrast, time origin or horizon may change the estimand, not merely the estimator. Keep these targets in separate result panels. Do not average their estimates into one distribution or describe differences between them as ordinary model fragility.

The target is not inferred from a familiar label. Write its exact meaning and formula where possible.

### 1.2 Analysis / specification space: how is the same target estimated?

For a fixed target and dataset, enumerate defensible alternative pipelines. Candidate decision families include:

- sample inclusion, exclusion, eligibility, cohort construction and unit of analysis;
- measurement choice, coding, scale, cut-point, outcome definition and time point;
- preprocessing, transformations, normalization, outlier handling and missing-data treatment;
- covariate and adjustment sets, interactions, subgroup definitions and functional forms;
- model family, link, estimator, fitting window, optimizer, regularization and convergence rules;
- weighting, standardization, clustering, repeated measures, dependence and variance estimation;
- censoring, competing risks, attrition, imputation and handling of nonadherence;
- interim looks, stopping rules, multiplicity corrections and selective reporting;
- effect-size metric, pooling model, heterogeneity estimator, prediction interval and study inclusion in a synthesis.

These choices are not automatically equivalent. A different covariate set may preserve the target under stated assumptions, change the target, or be unsupported. The registry must record that distinction rather than treating every model that runs as a valid member of the same universe.

### 1.3 Causal-assumption space: which causal world is being assumed?

Keep rival causal graphs and identification assumptions visible. Relevant alternatives may concern:

- exchangeability / unmeasured confounding;
- positivity / overlap;
- consistency and treatment-version definition;
- selection into treatment, study participation, measurement or follow-up;
- time-varying confounding and treatment-confounder feedback;
- interference, measurement error and informative censoring;
- reverse causation and competing causal directions.

A regression adjustment set is not itself proof that the corresponding causal graph is correct. A fit that is stable across several adjustment sets can still share an omitted common cause, a selection mechanism or a mismeasured exposure. This layer therefore needs explicit assumptions and causal diagrams, not just a list of regression formulas.

### 1.4 Data-generating-process (DGP) space: what worlds should the method survive?

This is distinct from the analyst's choice of pipeline. Use simulations with known truth to test estimator operating characteristics under:

- null and non-null effects, including direction, size, timing and duration;
- realistic effect heterogeneity and effect modification;
- alternative baseline distributions, hazard shapes and outcome processes;
- confounding, selection, healthy-user effects, reverse causation and time-varying confounding;
- measurement error, misclassification, missingness, informative dropout and non-death exits;
- clustering, dependence, shared controls and repeated measurements;
- sparse data, rare outcomes, small subgroups, boundary parameters and model misspecification.

Measure bias, RMSE, interval coverage, interval width, Type I error, power, calibration, convergence, boundary hits and operational failure rates against the exact known target. Keep null and non-null scenarios. Include negative controls when appropriate.

A DGP simulation is not a substitute for external validation on real independent data. It tests the method under specified worlds; it cannot prove that those worlds span reality.

### 1.5 Analyst multiverse: what changes when different analysts make the choices?

Independent human or AI analysts can reveal choices, omissions and interpretation differences that a single analyst never notices.

Use this as a discovery instrument:
- analysts receive the same source/data snapshot and explicit target;
- they work independently and record complete pipelines, code, rationale and decision histories;
- model, persona, prompt and analyst effects are retained as provenance;
- a separate reviewer evaluates each candidate for target alignment, defensibility, source fidelity and reproducibility;
- every admitted pipeline is replayed mechanically from pinned code and data.

Analyst frequency, agreement, majority vote or the fraction of LLMs that choose a pipeline is not a probability of correctness. AI analyst paths are not automatically representative of human analysts. Confirmation-seeking prompts may be useful as a steering stress test, but not as the primary scientific universe.

### 1.6 Source / corpus-selection space: what evidence enters the analysis?

This is especially important in systematic reviews and community evidence. Search strategies, databases, language, date range, eligibility rules, deduplication, publication families, retrieval depth and missing sources can alter the evidence base before any statistical model is fitted.

Do not mix corpus discovery with prevalence estimation. A directional search for benefit, harm or failure is useful for finding phenotypes and missing hypotheses, but it cannot define the denominator for estimating how common those outcomes are.

AskRigor's existing forum-analysis design already separates:
- a frozen, directionally neutral primary corpus and explicit denominator;
- outcome-directed sensitivity/discovery searches outside that denominator;
- robustness checks across neutral-query variants, providers, leave-one-query-out, thread versus user units, strict versus inclusive attribution, anonymous reports, time strata and complete-only retrieval.

Those sensitivity cases may change the qualitative interpretation, but they do not silently alter the primary prevalence denominator. Forum reports are not random population samples, so ordinary population confidence intervals are not justified without a sampling model.

### 1.7 Invalid / deliberately misspecified stress tests

Keep deliberately invalid, impossible, temporally incoherent or assumption-violating cases in a separate stress-test suite. They test whether the pipeline detects failure. They are not candidate specifications to average into the main multiverse.

## 2. Bootstrap, sensitivity analysis and multiverse analysis are not synonyms

- **Bootstrap:** resamples within a dataset to quantify uncertainty conditional on a specified estimator and data. A thousand bootstrap draws are not a thousand independent datasets and do not validate the estimator.
- **One-at-a-time sensitivity analysis:** changes one decision at a time. It is useful but can miss interactions among choices.
- **Multiverse / specification analysis:** evaluates a structured set of defensible analysis paths and makes the resulting variation visible.
- **DGP simulation:** tests bias, calibration, coverage and failure against known truths under explicit simulated worlds.
- **Independent validation:** tests a frozen claim or method on data that did not influence its selection or revision.

Bootstrap procedures can themselves be a decision node in the analysis universe (percentile versus basic/BCa, resampling unit, full-refit versus conditional refit), but the bootstrap is not a separate multiverse dimension. Its calibration belongs in the DGP simulation layer.

## 3. Defensibility before equivalence; no arbitrary Cartesian product

There is a real methodological disagreement about how broad the multiverse should be. A narrow universe can conceal legitimate disputes about measurement, samples, controls and theory. An indiscriminate Cartesian product can include invalid time orderings, poorly specified models, incompatible estimands, underpowered subgroups and combinations that no competent analyst would defend.

The resolution is not to silently choose “few” or “all.” Use two explicit classifications:

### Defensibility
- DEFENSIBLE: a plausible scientific/statistical route for the stated target.
- CONTESTED: a credible alternative assumption or method exists; preserve both conditional analyses.
- UNSUPPORTED: violates the data structure, temporal order, target definition, estimator assumptions or other stated requirements.
- UNKNOWN: insufficient information to decide.

### Equivalence
- E: alternatives target the same construct/estimand and are sufficiently comparable for one robustness panel.
- N: alternatives are defensibly different in target population, estimand, time horizon, measurement or precision; report separately.
- U: equivalence is unresolved; do not pool until resolved.

For each decision node, preserve:
- exact option and its scientific/statistical rationale;
- source, theory or protocol supporting it;
- data and assumptions required;
- dependencies and compatibility constraints;
- target/estimand impact;
- expected failure modes;
- whether it was proposed before or after relevant outcomes were visible;
- whether it was selected, excluded, deferred or unresolved, and why.

Use a dependency graph or constrained design rather than blindly crossing every option. A partial/fractional design or sampled subset may be necessary, but label it as sampled, show the sampling strategy and untested combinations, and do not call it exhaustive. Keep newly discovered options in an open frontier rather than pretending the current registry is complete.

## 4. Preregistration is provenance, not a validity certificate

The timing of a decision matters, but “chosen in advance” does not make a method appropriate or a result true.

- A prespecified method can be inappropriate, poorly measured, underpowered or based on a false causal assumption.
- An exploratory method selected after seeing data can generate a useful hypothesis, but its fit to those same data is not independent confirmation.
- A method discovered post hoc becomes testable when it is fully specified and frozen, then tested on independent data that did not influence it.
- A protocol or statistical-analysis-plan deviation should be reported with its timing, rationale, outcome visibility and effect on the result; neither automatic condemnation nor silent acceptance is justified.

Preserve the development/validation distinction:
- DEVELOPMENT / DISCOVERY: may influence hypotheses, methods and models; optimize it aggressively; it cannot independently confirm generalization.
- VALIDATION / CONFIRMATION: may test a frozen hypothesis/model/analysis package; it must not influence revision.
- If validation outcomes influence a change, those data become development for the revised claim and a new independent validation set is needed.

This is a strength of AskRigor's existing EpistemicPhaseRouter. Do not replace it with a blanket rule that every method must be frozen before any data are examined. Freeze before confirmation, not before discovery.

## 5. How to summarize results without manufacturing certainty

For each estimand and each defensible pipeline, preserve:
- exact point estimate and effect measure;
- uncertainty interval and its method;
- direction, magnitude and any decision-relevant threshold crossing;
- assumptions and data restrictions;
- model diagnostics, convergence, boundary hits and failures;
- source/code/data version, seed and run manifest where rerunnable.

Then summarize:
- the full range/distribution of estimates within each equivalence class;
- which choices materially move direction, magnitude, interval, certainty or decision;
- which conclusions survive all, most or only a narrow subset of defensible paths;
- whether a result is sensitive to one decision or an interaction among several;
- which options remain unknown, untested or unavailable;
- common assumptions shared by all pipelines and therefore not stress-tested.

Do not:
- interpret the fraction of specifications with a positive, negative or statistically significant result as the probability that the claim is true;
- use vote counting by significance;
- average estimates across different estimands or populations;
- select the most favorable specification;
- silently remove failed fits, boundary hits, unavailable intervals or diagnostic flags;
- condition the primary performance result on accepted fits unless that rule was fixed in advance; report all-run and accepted-only performance separately;
- claim a global multiverse p-value or simultaneous inference without a defensible, estimator-specific procedure validated under the null.

A stable result across the tested universe is evidence of robustness to those tested choices only. It is not proof against common-mode bias or untested assumptions.

## 6. Common-mode bias: why agreement across specifications can still be wrong

Every pipeline may share the same:
- selected or unrepresentative sample;
- invalid cohort definition or risk set;
- misclassified exposure/outcome;
- missing-not-at-random mechanism;
- unmeasured confounder or selection collider;
- wrong time origin or follow-up window;
- invalid causal graph or treatment-version assumption;
- source-selection or publication bias.

Agreement across analysis choices does not remove a bias that every choice inherits. The DGP and causal-assumption layers must deliberately challenge these shared assumptions. Use negative controls, alternative measurements, independent data, source audits and external replication where appropriate. Label what each check can and cannot establish.

## 7. Meta-analysis and evidence-synthesis multiverses

For systematic reviews and meta-analyses, the relevant decision space includes:
- study eligibility, publication families, unpublished/missing results and search cutoffs;
- population, intervention, comparator, outcome and follow-up compatibility;
- effect-size metric and conversion assumptions;
- common-effect/fixed-effect versus random-effects target and estimator;
- tau-squared estimator, prediction interval and small-study effects;
- dependence from shared controls, multi-arm trials, repeated outcomes/time points and overlapping cohorts;
- subgroup/meta-regression choices, multiplicity and low power;
- risk-of-bias exclusions/reclassifications and publication-bias assumptions;
- synthesis with versus without pooling.

Model choice must not be selected by a heterogeneity test alone. Subgroup analyses and study-level meta-regression are observational and do not automatically establish individual-level effect modification or causality. Dependent estimates must not be double-counted. When pooling is inappropriate, use structured synthesis-without-meta-analysis reporting rather than informal vote counting.

These issues are partly documented in the existing Users' Guides/Borenstein/Cochrane/GRADE audit (especially the memos on dependent effect sizes, random-effects and heterogeneity, effect-size metrics, Simpson's paradox, publication bias and SWiM). They have not yet been assembled into one general multiverse registry and reporting contract.

## 8. What AskRigor already has

### Canonical HRP coverage on main
- EpistemicPhaseRouter: development/discovery versus validation/confirmation, including permission for post-hoc hypothesis generation and repeated cross-validation on development data, plus a validation firewall.
- Multiplicity: multiple outcomes, time points, windows, products, doses, subgroups, interim looks, model choices and unregistered analyses.
- RiskWindowMultiplicityAndAggregation: prespecification, overlapping windows, multiplicity corrections and cancellation of opposing subwindows.
- SupportingChecks: prespecification, interaction tests, multiplicity, model flexibility, sparse cells and replication.
- Existing estimand, study-capability, source-provenance and bias/COI controls.

### Existing code structures
- study-method-audit.ts has a 13-domain study audit, including registration_protocol_and_analysis_plan, outcomes_measurement_and_selective_reporting, results_uncertainty_and_analysis_flexibility, data_code_and_reproducibility, and replication_contradiction_and_evidence_ancestry.
- review-method-audit.ts has pooling_models_prediction_and_sensitivity and missing_results_small_study_and_publication_bias.
- study-lab.ts already has influence analyses such as leave-one-out, exclusion of high-concern studies, outcome reclassification, alternative models and alternative bias assumptions.
- The forum-analysis design has a frozen neutral primary corpus, separate directional sensitivity/discovery corpus, denominator controls and corpus-robustness views.

These are meaningful partial controls. However, the study/review audits currently record one narrative finding per domain; they do not create a structured, queryable registry of all candidate analytical choices, dependencies, equivalence classes, result-level outputs, DGP scenarios and validation provenance.

## 9. What is still missing for a general AskRigor multiverse capability

1. A versioned target/estimand registry linked to each analysis.
2. A decision-node registry with options, dependencies, defensibility, equivalence, timing, rationale and inclusion/exclusion status.
3. A clear separation among target changes, estimator/specification changes, causal-assumption changes and DGP changes.
4. A record of when each choice was made relative to data/outcome visibility, including protocol/SAP deviations and amendments.
5. A pipeline/run manifest binding exact source, data, code, software, configuration, seed and output.
6. A result matrix preserving failures, diagnostics, intervals and threshold changes for every pipeline.
7. A common-mode-bias and untested-assumption register.
8. A separate independent-validation manifest and firewall.
9. A human/AI analyst-discovery record that treats analyst paths as candidate discovery, not votes.
10. A source/corpus sensitivity contract for meta-analysis and community evidence, keeping discovery samples out of estimation denominators.

The design-specific risk-of-bias profiles discussed in the separate cross-field appraisal memo are complementary, not substitutes. RoB 2 domain 5 can expose within-trial selection among outcomes/analyses; it does not itself enumerate the full defensible analysis universe or test how much the conclusion changes across it.

## 10. Recommended AskRigor architecture and implementation order

Do not build a giant general-purpose engine first. Compose the current audits with a small, explicit registry and staged validation:

### Stage A — capture and reporting (nonblocking at first)
- Add a versioned estimand_registry and analysis_decision_registry to a research dossier or optional audit extension.
- Store decision nodes, option classifications, dependencies, timing/provenance and exact source references.
- Distinguish reported_only, reconstructed_from_report, rerunnable_from_data_code, not_reported, and inaccessible coverage states.
- Generate a per-estimand results matrix; do not create a universal robustness score.
- Keep this additive and nonblocking initially. Do not add a seventh final-check blocker or require a multiverse for every study without a separate owner-approved scientific-method decision.

### Stage B — bounded pilot
- Pilot one randomized study with multiple outcomes/analyses, one observational study with rival causal assumptions, one diagnostic/prediction study, and one meta-analysis.
- Include one case where the same estimate changes under defensible specifications, one where estimands differ, one where all pipelines share a hidden bias, and one where the paper omits enough detail that the multiverse is only partially reconstructable.
- Have independent human reviewers assess the option registry and the final interpretation.

### Stage C — known-truth and independent validation
- Add deterministic synthetic DGPs with known truth and replicate-level outputs.
- Compare all pipelines on the same outer datasets/seeds when valid to reduce Monte Carlo noise.
- Freeze code, registry and analysis universe before confirmatory seeds/data.
- Keep bootstrap draws nested within each pipeline and outer DGP replicates as the repeated-sampling units.
- Run a fresh untouched holdout; if it informs a change, reclassify it as development and obtain another holdout.

### Stage D — integrate with study/review appraisal
- Keep design-specific appraisal profiles (RoB 2, ROBINS-I/E, QUADAS-3, PROBAST+AI, qualitative tools) distinct from the multiverse registry.
- Use appraisal findings to identify risk-bearing decisions and prioritize sensitivity branches, not to automatically discard or weight every study.
- At synthesis level, preserve dependency, publication-bias, estimand and SWiM constraints.

## 11. Minimum regression suite

1. Prespecified but inappropriate model: transparency is recorded; the method still fails adequacy review.
2. Post-hoc discovery on development data followed by a frozen independent validation: allowed and correctly labeled.
3. Validation outcome used to retune the model: validation set is reclassified as development; a new independent test is required.
4. Two specifications estimate different populations or horizons: separated into different estimand panels, not averaged.
5. Same estimand, defensible specifications with opposite directions: full result range and decision sensitivity shown; no best-result selection.
6. Invalid time ordering or impossible model/data combination: excluded with reason, not silently omitted or counted as a defensible specification.
7. Shared measurement/selection/confounding bias across all pipelines: agreement is not called validation; common-mode gap is shown.
8. Fraction of positive/significant specifications: never interpreted as probability of truth or as a pooled p-value.
9. Bootstrap resamples versus independent outer simulations: denominators and uncertainty roles remain distinct.
10. Failed fits, boundary hits and unavailable intervals: retained in the all-run denominator and reported separately from accepted-only results.
11. Analyst/LLM disagreement: proposals enter discovery only; no vote or consensus score becomes scientific authority.
12. Forum directional searches: may discover cases but cannot enter the frozen neutral primary denominator.
13. Meta-analysis with shared controls/repeated outcomes: dependent estimates are modeled or separated, not counted as independent.
14. Study audit with only abstract/partial text: report reported_only/partial/inaccessible; do not claim the full multiverse was enumerated.
15. No material analysis flexibility or no data/code access: explain why a full multiverse is not possible; do not force an empty multiverse or block a bounded appraisal.

## 12. Research foundations and source boundaries

- Steegen et al. (2016), Increasing Transparency Through a Multiverse Analysis: https://doi.org/10.1177/1745691616658637
- Simonsohn, Simmons & Nelson (2020), Specification Curve Analysis: https://doi.org/10.1038/s41562-020-0912-z
- Del Giudice & Gangestad (2021), A Traveler's Guide to the Multiverse: https://doi.org/10.1177/2515245920954925
- Lundberg, Johnson & Stewart (2021), What Is Your Estimand?: https://doi.org/10.1177/00031224211004187
- Short et al. (2026), Multicurious: A Multidisciplinary Guide to Multiverse Analysis: https://doi.org/10.1177/25152459261434881
- Ganslmeier & Vlandas (2025), broad model-uncertainty analysis: https://pmc.ncbi.nlm.nih.gov/articles/PMC12207428/
- Auspurg (2025), critique of indiscriminate Cartesian multiverses: https://pubmed.ncbi.nlm.nih.gov/41115196/
- Ganslmeier & Vlandas (2025), reply: https://www.pnas.org/doi/full/10.1073/pnas.2523374122
- Bertran, Fogliato & Wu (2026), Many AI Analysts, One Dataset: https://doi.org/10.1073/pnas.2606495123
- KCOR-specific applied design, registries and validation limitations: docs/research/kcor/multiverse-analysis-kcor-m206-20261206.md on chat/kcor-multiverse-audit-20261207; this is a case-specific research proposal, not a general AskRigor implementation.
- Community-corpus multiverse and denominator controls: the existing AskRigor forum-analysis design, especially its neutral-primary versus directional-sensitivity separation and robustness views.

This is a bounded synthesis of the major methodological ideas relevant to AskRigor, not a claim that every multiverse method in every discipline has been exhaustively reviewed.

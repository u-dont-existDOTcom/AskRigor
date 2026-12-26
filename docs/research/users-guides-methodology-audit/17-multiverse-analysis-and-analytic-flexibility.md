# Multiverse analysis and analytic flexibility: general AskRigor synthesis

**Date:** 2026-12-07

**Status:** Research synthesis and proposed integration map. Documentation only. No canonical HRP/Universal edit, runtime change, merge, release, or deployment.

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

Sections 8–10 and 20 describe the December 7 main snapshot, not the current drafts. Both #841 and #829 now contain HRP `ResultsThatDependOnAnalysisChoices` and an optional, source-linked study/review decision-map contract (`packages/contracts/src/analysis-decision-map.ts`): targets, nodes/options, constraints, timing, equivalence/defensibility, pipelines, run manifest, results/failure states, dependence, risk and validation metadata. The map is validated through existing audits, without enlarging the published tool list or scoring robustness. It is declarative, not independent evidence of correctness, an automatically executed multiverse or a new mandatory blocking check. The owner chose a draft and answer comparison, not the whole proposed staged architecture; release is open. The original list of ten absences is superseded as an absence claim: most have schema representation now, not necessarily complete data, separate analyst/DGP/corpus execution or independent validation. The strict-core vs expanded forum evidence boundaries and unmerged #210 remain distinct from proposed new corpus-sensitivity machinery. See [analysis-decision-map decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#analysis-decision-maps) and [six-method decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules).

**Original audit record follows (historical).**

## Executive answer

This memo synthesizes multiverse analysis and analytic-flexibility methods for AskRigor's general scientific research-assessment workflow. Its purpose is to identify how AskRigor should expose defensible analytical choices, distinguish discovery from confirmation, and evaluate whether study conclusions depend on those choices.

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

The forum-analysis design drafted in [closed, unmerged PR #210](https://github.com/u-dont-existDOTcom/AskRigor/pull/210) (September 2026) would separate:
- a frozen, directionally neutral primary corpus and explicit denominator;
- outcome-directed sensitivity/discovery searches outside that denominator;
- robustness checks across neutral-query variants, providers, leave-one-query-out, thread versus user units, strict versus inclusive attribution, anonymous reports, time strata and complete-only retrieval.

Under that proposal, sensitivity cases may change the qualitative interpretation while leaving the primary prevalence denominator fixed. On main, HRP separates the strict-core corpus from broader discovery or sensitivity corpora and reports results with and without low-quality or snippet-only items. Forum reports are not random population samples, so ordinary population confidence intervals are not justified without a sampling model.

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

## 8. What AskRigor had at the December 7 audit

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

The frozen neutral denominator, separate directional discovery searches and corpus-robustness views were proposed in closed, unmerged PR #210. Main provides HRP's strict-core and broader forum corpora with low-quality-item sensitivity reporting.

These are meaningful partial controls. However, the study/review audits currently record one narrative finding per domain; they do not create a structured, queryable registry of all candidate analytical choices, dependencies, equivalence classes, result-level outputs, DGP scenarios and validation provenance.

## 9. What was missing on December 7 (see December 26 update above)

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
12. Forum directional searches (proposed in closed, unmerged PR #210, absent from main): may discover cases outside the frozen neutral primary denominator.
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
- Community-corpus multiverse and denominator controls: [closed, unmerged PR #210](https://github.com/u-dont-existDOTcom/AskRigor/pull/210) proposed separating the neutral primary corpus from directional sensitivity searches and reporting corpus robustness. Those proposed controls are absent from main.

This is a bounded synthesis of the major methodological ideas relevant to AskRigor, not a claim that every multiverse method in every discipline has been exhaustively reviewed.

## 13. Refined scope: not every uncertainty layer is itself a multiverse

The earlier taxonomy is useful as a map of related uncertainties, but it must not imply that all seven spaces should be crossed into one multiverse.

The **core analytical multiverse** is the structured set of defensible pipelines for a specified research target and data set. The workflow includes measurement/operationalization, data collection or cohort construction where alternatives are still available, preprocessing, variable quantification, model structure, and estimation.

Other layers are related but distinct:
- **Estimand/target variants:** separate question panels when population, outcome construct, exposure contrast, time origin, horizon, or causal contrast changes. They are not automatically alternative specifications of one target.
- **Causal-assumption scenarios:** explicit rival causal graphs and identification assumptions. Some may be represented as pipeline decision nodes when they preserve a common target; others imply different estimands or identification claims and need separate conditional panels.
- **DGP simulation:** known-truth tests of estimator operating characteristics. This is a method-validation exercise, not a set of empirical specifications on the observed study dataset.
- **Many-analyst designs:** a way to discover tacit choices and contextual assumptions. They complement a coded multiverse; they are not votes over truth.
- **Source/corpus selection:** a separate evidence-synthesis layer, especially for systematic reviews and community corpora. Keep discovery searches distinct from the frozen estimation denominator.
- **Independent replication/validation:** a separate test of generalization, not another pipeline over the original data.

This distinction avoids over-expanding the word "multiverse" and keeps the estimand fixed where the purpose is robustness to analytical choices.

## 14. The current interdisciplinary procedure

The 2026 interdisciplinary guide *Multicurious* gives a practical sequence that should anchor AskRigor's review logic:

1. **Define scope:** specify the research question, target/estimand, outcome metric and which stages of the workflow are in scope.
2. **Identify decision nodes and options:** enumerate material choices in measurement, processing, modelling and estimation, including dependencies and compatibility constraints.
3. **Assess defensibility:** determine whether each option and complete pipeline is justifiable for the stated target and this dataset. Individual options may be defensible in isolation while their combination is not.
4. **Assess equivalence:** determine whether defensible pipelines can be treated as interchangeable for the stated analytical purpose. Record the criterion, rationale and threshold. Type E/N/U is one pragmatic classification, not a universal law; a continuum may be more appropriate in some domains.
5. **Preregister the decision process when feasible:** document the selection procedure, options included and excluded, reasons, and planned descriptive/inferential interpretation. If decisions were made after inspecting outcomes, retain them but label the work exploratory.
6. **Compute transparently:** use modular, traceable pipelines; preserve code, versions, data lineage, errors and failures. If full enumeration is infeasible, sample pipelines using a disclosed method and validate the sampling/approximation; do not call it exhaustive.
7. **Visualize and interpret:** align estimates with their pipelines; show variation, influential decision nodes, untested paths, uncertainty and the narrative interpretation. Visualization alone is not interpretation.

The guide distinguishes **pipeline similarity** (shared decision nodes, sequences and options) from **dataset similarity** (similarity/correlation of the resulting processed datasets). Both matter: highly overlapping pipelines can be dependent, and different pipelines can yield empirically similar datasets. Either can make apparent consistency look more informative than it is.

Sources: Short et al. (2026), *Multicurious: A Multidisciplinary Guide to Multiverse Analysis*, https://doi.org/10.1177/25152459261434881; Del Giudice & Gangestad (2021), https://doi.org/10.1177/2515245920954925.

## 15. Defensibility is a real dispute, not a solved filtering step

The 2025 exchange between Auspurg and Ganslmeier/Vlandas makes the central methodological tension explicit.

- **Auspurg's critique:** a mechanically crossed model space can include temporally invalid models, inadequate panel-data treatment, underpowered or context-inappropriate subsets, models with omitted confounders or posttreatment controls, and outcome measures that do not represent the same construct. Such a multiverse can mix different estimands and allow clearly inferior models to dominate by count. A fit criterion such as AIC does not guarantee causal or design validity.
- **Ganslmeier and Vlandas' reply:** what counts as "justified" is itself contested. Fixed effects can amplify bias; there may be no consensus about controls or the appropriate country sample; theory can inform choices but empirical evidence is often used to adjudicate competing theories. Restricting the model space too aggressively can assume away the uncertainty the multiverse is meant to expose.
- **The practical resolution for AskRigor:** do not choose one side as a universal rule. Keep separate, explicit classes:
  1. CORE_DEFENSIBLE: methods/pipelines with clear theoretical, design or statistical justification for the same target;
  2. CONTESTED_DEFENSIBLE: credible alternatives with unresolved expert disagreement; preserve conditional results and explain the disagreement;
  3. ALTERNATIVE_TARGET: a different population, construct, outcome, horizon or estimand; report in a separate panel;
  4. UNSUPPORTED: violates temporal order, design structure, measurement validity or an essential estimator assumption; show the reason and, when useful, retain as a failure stress test rather than averaging it into the main universe;
  5. UNKNOWN: source access or detail is insufficient to judge.

A data-driven quality threshold may help assess whether a pipeline is adequate in context (e.g., measurement reliability or signal quality), but the threshold itself is another decision that must be justified and documented. AIC, statistical significance, effect direction, or a preferred answer must not by itself determine defensibility.

Sources: Auspurg (2025), https://doi.org/10.1073/pnas.2521917122; Ganslmeier & Vlandas (2025), https://doi.org/10.1073/pnas.2523374122; original model-uncertainty study, https://doi.org/10.1073/pnas.2414926122.

## 16. Equivalence, covariates and weighting

**Equivalence is purpose-relative.** It does not mean identical estimates. It means sufficiently interchangeable for a named analytical purpose, such as measuring the same construct or estimating the same target with acceptable differences in validity or precision. Record the criterion and threshold; do not present Type E/N/U as objective facts independent of the chosen purpose.

**Covariate variation is not automatically a same-estimand robustness check.** Alternative adjustment sets can close/open causal paths, introduce collider or posttreatment bias, omit confounding, or change the quantity being estimated. If the question is the robustness of one causal effect, use a causal graph and separate identification assumptions; only combine adjustment paths into one robustness panel when their target and identifying assumptions are genuinely comparable. If the purpose is to compare rival causal estimands, show separate panels.

**Equal pipeline weighting is not neutral truth.** Simonsohn et al.'s specification-curve procedure gives included specifications equal weight by default. The authors note that some specifications might be superior, but meaningful numerical weights are difficult to identify. AskRigor should therefore:
- report unweighted descriptive distributions as descriptions of the enumerated set, not probabilities;
- disclose how the enumeration or sampling design gives some decision options more representation than others;
- not invent weights from analyst frequency, pipeline frequency, p-values, AIC or the desired conclusion;
- permit alternative weights only when a defensible, explicit target population of pipelines and a justified weighting scheme exist, showing weighted and unweighted views separately;
- never call the proportion of significant or positive specifications the probability that the hypothesis is true.

## 17. Statistical interpretation: three distinct uncertainties

The 2026 guide distinguishes:
- **Probabilistic uncertainty within a pipeline:** ordinary sampling/model uncertainty conditional on that pipeline's assumptions; confidence/credible intervals and conventional inference belong here.
- **Possibilistic uncertainty across pipelines:** the range of possible results arising from different defensible analytical decisions. Frequency in the enumerated universe does not make a result more likely to be true.
- **Dependence between pipelines:** shared decision nodes and similar processed datasets make pipeline results correlated; treating thousands of pipelines as independent observations is pseudoreplication.

Descriptive summaries (median, range, direction, threshold crossing, proportion significant) can be useful, but the proportions must be read in light of pipeline overlap and unequal representation. Report pipeline similarity and dataset similarity where material.

Inferential specification-curve procedures are not a generic multiverse p-value. Simonsohn et al. propose null-generating resampling and joint test statistics (median effect, share significant in a predicted direction, and aggregate transformed p-values) that preserve the dependence structure under the chosen null. For experimental data, their illustration uses randomization/exchangeability. For observational data, null imposition is more involved and relies on additional assumptions. Other methods now address postselection inference, family-wise error, dependence-aware aggregation and cross-pipeline hypotheses, but these remain specialized and are not interchangeable. AskRigor should not claim inferential validity unless the exact procedure, null, exchangeability/identification assumptions, pipeline dependence and calibration have been established for that design.

Sources: Simonsohn et al. (2020), https://doi.org/10.1038/s41562-020-0912-z; Short et al. (2026), https://doi.org/10.1177/25152459261434881; Girardi et al. (2024), post-selection inference and family-wise error control, https://doi.org/10.1007/s11336-024-09973-6; Lefort-Besnard et al. (2025), dependence-aware aggregation of same-data neuroimaging pipelines, https://doi.org/10.1162/imag_a_00513; Bartoš et al. (2025 preprint), weighted-likelihood synthesis of analyses from one dataset, https://arxiv.org/abs/2511.17064.

## 18. Evidence from many-analyst and replication studies

The full Silberzahn et al. study (2018) involved 29 teams and 61 analysts using the same soccer-referee dataset. Their odds-ratio estimates ranged from 0.89 to 2.93; 20 teams reported a statistically significant positive association and 9 did not. Prior beliefs, expertise and peer-rated analysis quality did not readily explain the variability. The staged design (independent analysis, structured reports, round-robin review, discussion, further analysis and expert review) is useful for AskRigor's analyst-discovery workflow. It is one case, not a universal estimate of researcher variability.

The full Breznau et al. study (2022) involved 73 teams and found that 95.2% of total variance in numerical results remained unexplained by 107 identified decisions and measured researcher characteristics. Their simulation of 2,304 model combinations explained just over 16% of variance, whereas observed human-team variability was far larger. They argue that simulated multiverses may fail to capture tacit, context-dependent decisions in actual research practice. Their own authors also acknowledge limited generalizability beyond their social-science survey-data setting.

Bryan et al. (2019) show why multiverse analysis is also relevant to replication disputes: their specification-curve reanalysis of a prominent replication debate found a positive effect across many defensible model specifications and argued that the replication design itself introduced "replicator degrees of freedom" (e.g., early voters and language proficiency) that could suppress the effect. This is a reminder that a larger sample or nominally independent replication is not sufficient if the replication changes context or misses key boundary conditions. A multiverse can reveal analysis sensitivity, but design/context fidelity needs its own audit.

Sources: Silberzahn et al. (2018), https://doi.org/10.1177/2515245917747646; Breznau et al. (2022), https://doi.org/10.1073/pnas.2203150119; Bryan et al. (2019), https://doi.org/10.1073/pnas.1910951116.

## 19. Preregistration: the plan itself must constrain choices

Do not treat a registry entry or timestamp as evidence that a full analysis plan existed. Brodeur et al. (2024) analyzed 15,992 test statistics from 314 RCT articles in 15 leading economics journals. Of 83 classified as preregistered, 44 had a pre-analysis plan and 39 did not. In that setting, preregistration alone was not associated with evidence of reduced p-hacking/publication bias, whereas a sufficiently detailed PAP was associated with evidence consistent with reductions. The authors explicitly describe their own analysis as exploratory because they could not establish that their PAP preceded every analysis. This is a useful caution, not proof that PAPs eliminate bias in every discipline.

For AskRigor, record separately:
- registry existence and timestamp;
- protocol and statistical-analysis-plan existence, version and timestamp;
- whether the plan specifies estimand, outcomes, time points, exclusions, models, covariates, missing data, multiplicity and decision rules sufficiently to constrain choices;
- whether unblinded outcomes were visible when each decision or amendment was made;
- deviations, amendments, rationale and which results they affected;
- whether a post-hoc discovery was later frozen and tested on genuinely independent data.

RoB 2 domain 5 is a useful design-specific signal for selection of the reported randomized-trial result, but it does not replace the wider analysis-decision map.

Source: Brodeur et al. (2024), https://doi.org/10.1086/730455; RoB 2, https://doi.org/10.1136/bmj.l4898.

## 20. Historical design proposal and subsequent decision

The existing main-branch code and HRP already cover important pieces:
- EpistemicPhaseRouter protects discovery and validation separately and allows post-hoc discovery on development data.
- HRP Multiplicity and RiskWindowMultiplicityAndAggregation address multiple outcomes, windows, subgroups, interim looks, model choices and aggregation/cancellation.
- StudyMethodReliabilityGate requires full-text audit of decision-important studies, registration/protocol, outcomes, measurement, missingness, model flexibility, replication and data/code.
- StatisticalAndClinicalInterpretation covers multiplicity, heterogeneity, model calibration and causal-inference discipline.
- The study-method audit has 13 narrative domains including registration/analysis plan, outcomes/selective reporting, results uncertainty/analysis flexibility, reproducibility and replication/ancestry.
- The review-method audit has pooling/models/prediction/sensitivity and missing-results/publication-bias domains.
- Study Lab has selected influence analyses (leave-one-out, exclude high-concern, reclassify outcome, alternative model, alternative bias assumption).

At the time of this audit the gap was not the absence of principles, but the absence of a structured, inspectable decision-space record. Later optional maps now capture declared parts of that record (see the December 26 update). Current study/review audit inputs require one narrative finding per domain; they do not capture the full menu of candidate options, compatibility constraints, why options were included/excluded, whether choices were outcome-aware, which pipelines were computed or merely reported, pipeline/dataset dependence, or the resulting per-target distribution.

### Proposed smallest implementation (December 7; later decision summarized above)

Do not replace the existing audits or make a multiverse mandatory for every paper. Add an optional, nonblocking analysis_decision_map to the study-method-audit runtime input, and a corresponding synthesis-level review_decision_map only when a review/meta-analysis actually performs multiple material analytic choices.

Minimum structures:
- target_id / estimand definition and explicit target-equivalence class;
- decision_node_id, workflow stage, options, option rationale, source/authority, outcome-visibility timing and protocol deviation status;
- compatibility/dependency constraints between options and complete pipelines;
- pipeline-level defensibility state (CORE_DEFENSIBLE, CONTESTED_DEFENSIBLE, ALTERNATIVE_TARGET, UNSUPPORTED, UNKNOWN);
- equivalence criterion, threshold, rationale and state (E/N/U or continuous);
- coverage state (reported_only, reconstructed_from_report, rerunnable_from_data_code, not_reported, inaccessible, sampled_not_exhaustive);
- pipeline/run manifest with data/code/software versions, seed, output locator, diagnostics and failure state;
- result matrix per target/pipeline with effect, interval, decision thresholds, diagnostics and failed/unavailable states;
- pipeline similarity/dataset similarity note and common-mode bias/untested-assumption register;
- explicit validation manifest and link to EpistemicPhaseRouter.

Keep the first version descriptive and non-scoring. No average across different estimands; no majority-vote truth score; no inferential multiverse p-value unless a design-specific procedure is justified. Do not auto-run a Cartesian product from a paper with no data/code. Report what is actually accessible and what cannot be reconstructed.

### Regression cases added to the general suite

1. Preregistered but inappropriate estimator: plan timing recorded; adequacy still fails.
2. Registry timestamp without a sufficiently detailed PAP: not treated as a frozen analysis plan.
3. Post-hoc discovery on development data followed by a frozen independent validation: allowed and correctly labelled.
4. Validation outcomes used to retune: validation data become development for the revised claim.
5. Two defensible choices estimate different populations, constructs or horizons: separate target panels.
6. Individually defensible options form an invalid combination: reject that pipeline with a reason.
7. Same target, defensible pipelines disagree materially: show the full distribution and influential decision nodes.
8. Pipeline frequency or significant share: never interpret as probability of truth.
9. Strongly overlapping pipelines: disclose dependence; do not treat them as independent samples.
10. Shared data preprocessing makes datasets highly similar: do not overstate robustness.
11. A "best" pipeline selected by AIC or fit alone conflicts with design/causal validity: retain adequacy warning.
12. Contested model space: preserve the core and contested panels; do not silently prune or indiscriminately combine.
13. A multiverse sample is drawn because exhaustive computation is infeasible: label sampled, show sampling method and untested coverage.
14. Failed fits, convergence problems and boundary hits: preserve in the all-pipeline accounting.
15. No data/code access: mark reported/reconstructed/inaccessible; do not claim to have computed a multiverse.
16. Independent analysts propose new options: add to the discovery frontier; no vote or consensus score is scientific authority.
17. Replication changes timing/context/population: record as a target/design change, not just another analytic specification.
18. No material analysis flexibility: say why the map is unnecessary; do not create an empty multiverse or block the existing study audit.

This is the general AskRigor final synthesis. It is separate from the design-specific appraisal-profile proposal in the companion memo and does not import any other project as its organizing example.

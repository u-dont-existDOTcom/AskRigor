# Longitudinal causal-method audit overlay — proposal

**Status:** owner-review draft only; not active HRP text  
**Date:** 2026-12-06  
**Baseline:** AskRigor main `578cc6fd6c15e4b57419dccd81bcf850622a7f76`; Universal 20.5.48; HRP 20.6.54  
**Scope:** longitudinal causal inference in observational and per-protocol studies, especially treatment-confounder feedback, inverse-probability weighting, dynamic regimes and resource-constrained strategies.

## Decision sought

Approve this wording for a controlled development pilot, or revise/reject it. This document does **not** modify canonical HRP or Universal XML, activate a runtime rule, authorize model inference, alter MAST, or authorize a production release.

The working recommendation is to add one conditional method-audit rule inside the existing `StudyMethodReliabilityGate`. It is an audit overlay, not a new study-design category, parallel policy module, separate blocking final check, or universal burden on observational research.

## 1. Existing coverage and prior work

The current HRP already requires decision-important full-text methods/results inspection, source identity and version checks, an explicit estimand and comparator, time zero, causal diagrams, target-trial logic, temporality, negative controls and sensitivity analyses. The existing `CausalInferenceDiscipline` rule is broad and appropriately says not to infer causality from multivariable adjustment alone.

Draft PR #635 (open, unmerged at the time of this proposal) separately proposes general improvements to QA8/QA9 and `CausalInferenceDiscipline`: distinguish statistical precision from causal identification, assess uncertainty in fitted adjustments, and avoid treating a simulation as evidence about an unmeasured real-world causal effect. This proposal should complement that draft, not duplicate or silently amend it.

The remaining gap is narrower: the current `StudyMethodReliabilityGate` does not operationalize how to audit longitudinal methods once treatment-confounder feedback, time-varying censoring, artificial censoring, weighting, or dynamic strategies are present.

Repository design decisions also rule out a new parallel policy module, a seventh blocking final check, and a blanket requirement for extra model calls. This proposal respects those decisions.

## 2. Evidence basis and limits

| Source | Contribution to the proposal | Audit/access status |
|---|---|---|
| Ezure et al. 2025, DOI 10.1016/j.idm.2025.09.006 | Systematic review of causal-method reporting in infectious-disease observational studies; supports more explicit reporting of estimands, assumptions, DAGs and sensitivity work | Full text exhausted; AskRigor source-linked review audit validated |
| Hernán et al. 2000, DOI 10.1097/00001648-200009000-00012 | Treatment-confounder feedback; treatment and censoring weights; extreme weight behavior and positivity concerns | Full public PDF read externally; AskRigor source-linked acquisition/audit remains incomplete |
| Cole et al. 2007, DOI 10.1093/aje/kwm047 | Treatment and censoring weights; left-censored repeated outcomes; trimming and informative-dropout sensitivity | Full article text read externally; AskRigor candidate copy failed identity verification |
| Cain et al. 2011, DOI 10.7326/0003-4819-154-8-201104190-00001 | Dynamic CD4-threshold strategies; grace periods; replicated records and artificial censoring | Article body read through PMC; Appendix 2 and source-linked audit remain outstanding |
| Caniglia et al. 2021, DOI 10.1002/sim.9107 | Dynamic monitoring strategies under resource constraints; clone/censor/weight; sensitivity to the resource cap | Research Square preprint read; journal-version reconciliation and source-linked audit remain outstanding |
| Lodi et al. 2016, DOI 10.1097/qad.0000000000001243 | Per-protocol g-formula after a randomized trial; shows randomization does not remove all per-protocol identification assumptions | Full text read and source-linked study-method audit validated |
| Cole/Hudgens 2012 correction, DOI 10.1093/aje/kws170 | Correction of weighted partial-likelihood notation; authors state results and simulations were unaffected | Correction notice read externally; AskRigor full-text audit remains incomplete |

The review reports what included studies documented. Its reporting frequencies do not prove that an unreported assumption was false or that an estimate was invalid. Its seven-criterion appraisal instrument is author-developed, not an independently validated consensus standard.

The four incomplete HIV-paper audits remain open. Their externally inspected text may inform development, but no benchmark source packet may treat them as source-linked audited until the exact version, methods, results and relevant supplement are acquired and validated. No causal-effect conclusion or gate-performance claim is inferred from the current research.
## 3. Proposed placement and wording

Place the following single rule inside the existing `StudyMethodReliabilityGate`, after `AccessibleFullTextFirst`. Keep the rule conditional and high-priority. Do not add it to the always-loaded HRP core.

```xml
<Rule name="LongitudinalCausalMethodAudit" priority="High">
 Apply when the study uses a marginal structural model, inverse-probability
 treatment or censoring weighting, a g-method for longitudinal treatment,
 time-varying treatment-confounder feedback, per-protocol censoring, artificial
 censoring, or a dynamic treatment/monitoring strategy. Do not apply this
 specialized checklist as a universal requirement to studies that do not use
 these methods.

 First define the target estimand and its alignment with the observed design:
 target population, eligibility, time zero, treatment or strategy rules,
 comparator, decision points and grace periods where relevant, follow-up,
 outcome, causal contrast, and analysis population. Distinguish intention-to-
 treat, per-protocol, sustained-treatment, and dynamic-regime estimands.

 Map baseline and time-varying covariates over time. Identify which covariates
 predict later treatment or censoring and which are themselves affected by
 prior treatment. Explain the resulting treatment-confounder feedback and
 provide or describe a causal diagram when it materially clarifies the
 identification strategy.

 State the identification assumptions relevant to the estimand and data,
 including consistency, exchangeability or sequential exchangeability,
 positivity or sequential positivity, and no interference where relevant.
 Distinguish assumptions from diagnostics: no empirical diagnostic proves
 exchangeability or the absence of unmeasured confounding.

 When weighting is used, report treatment and censoring weights separately.
 Describe numerator and denominator models, covariates, time ordering,
 stabilization, censoring events and model specification. Report available
 weight distributions over time, including useful quantiles and tails, and
 assess overlap, effective sample size and covariate balance where applicable.
 Explain extreme weights and any truncation or capping, including the
 prespecified thresholds and sensitivity of the estimate to those choices.
 Truncation does not repair structural positivity failure or unmeasured
 confounding.

 For clone/censor/weight or other dynamic-regime analyses, specify the strategy
 at each decision point, grace period, cloning or replication procedure,
 artificial-censoring rule, and the inverse-probability correction for the
 induced selection. For g-formula or other non-weighted g-methods, audit the
 corresponding treatment, outcome or blip models and their relevant
 specification checks instead of demanding inapplicable weight diagnostics.

 Separate loss to follow-up, treatment switching, artificial censoring, death,
 competing events, intermittent measurement, and outcome values below a
 detection limit. State the observation cadence and how missing or
 interval-censored outcomes enter the estimator. Do not treat death as
 ordinary noninformative censoring without justification.

 Require sensitivity analyses that match the main threats in the paper:
 model specification, positivity/overlap, weight truncation where used,
 informative censoring or dropout, measurement intervals, and outcome
 detection limits. For resource-constrained optimization, state the objective,
 feasible strategy set and resource constraint; examine how the selected
 strategy changes under plausible constraints and explain what uncertainty
 is or is not available for the optimized policy.

 Explain why the chosen estimator fits the estimand and data, and what
 materially different alternatives (for example MSM, structural nested
 models, g-formula, g-estimation or longitudinal targeted learning) would
 estimate or require. Keep the conclusion within the exact population,
 strategy, comparator, outcome and horizon studied. Missing method details
 remain unknown; a passing diagnostic does not prove identification.
</Rule>
```

### Applicability and output

The rule should produce a compact method-specific audit in the existing study record, not a new mandatory output form. For each applicable item, record one of: reported and inspected; partially reported; not reported; not applicable; or unclear. State the evidence passage/table/supplement supporting the classification.

Do not demand treatment/censoring weights for a g-formula analysis, clone counts for an ordinary MSM without cloning, or dynamic-strategy details for a static exposure contrast. The branch-specific clauses above are alternatives, not a cumulative checklist.

## 4. Explicit safeguards

- **No design-category expansion:** MSM, IPTW, IPCW, g-formula, g-estimation and clone/censor/weight are methods or implementation strategies, not new study-design labels.
- **No new hard stop:** missing reporting narrows confidence and claim scope; it does not automatically invalidate the study or block the whole research answer.
- **No new final-check item:** do not change the six blocking checks in `finalize_research` or add a seventh blocking check.
- **No duplicated general guidance:** reuse the existing estimand, source-verification, full-text, causal-inference and sensitivity rules.
- **No ritual skepticism:** well-supported causal evidence should still receive proportionate confidence.
- **No assumption laundering:** a well-behaved weight distribution, model fit, or sensitivity analysis cannot prove unmeasured-confounding assumptions.
- **No truncation shortcut:** weight truncation is a sensitivity/variance trade-off, not a cure for structural nonpositivity.
- **No unsupported optimization claim:** an optimal threshold is conditional on the stated objective, constraints, population and model; do not call it universally optimal.
- **No production activation in this proposal:** canonical XML, protocol versions, generated bundles and deployed manifests remain unchanged.

## 5. Acceptance examples for later protocol tests

1. **Treatment-confounder feedback:** a time-varying covariate is affected by past treatment and predicts future treatment and outcome. The audit identifies why ordinary adjustment may block part of the effect or induce bias, and checks the actual estimator.
2. **Separate weights:** a paper uses treatment and censoring weights. The audit does not collapse them into one unexplained “IPTW” label.
3. **Structural positivity failure:** a treatment is deterministic in a covariate-history stratum. The audit does not claim truncation repairs the lack of support.
4. **Dynamic regime:** a paper clones records, applies a grace period and artificially censors deviations. The audit requires the strategy rules and induced-censoring correction.
5. **Informative dropout:** a paper's result changes materially under plausible dropout assumptions. The audit states the sensitivity and does not present the primary interval as covering that uncertainty.
6. **Left-censored outcome:** values below detection are not silently replaced by exact observed values; the measurement model and sensitivity are checked.
7. **Resource constraint:** the selected monitoring threshold changes when the test cap changes. The answer reports that dependence and does not generalize one optimum.
8. **Negative control:** a baseline-only randomized intention-to-treat analysis with no longitudinal weighting or dynamic strategy does not trigger the specialized overlay.

These are semantic acceptance examples. Pattern matching alone cannot determine whether a study actually uses a method or whether a paragraph reports a diagnostic.

## 6. Review and release boundary

Before any canonical protocol edit, obtain owner approval of the exact wording and an independent methods review. Then reconcile this rule with PR #635 if that PR remains open or has merged, edit the canonical XML only once, increment protocol versions and byte-derived manifests, add positive and negative regression cases, run the complete deterministic verification gate, and keep deployment/release separate.

This draft is not permission to merge, deploy, publish, or run paid inference.


### Clarification on estimator-specific branches

For the g-formula, audit the treatment/covariate and outcome models and their relevant specification checks. For structural nested models or g-estimation, audit the structural model or blip function and its identifying assumptions. These are estimator-specific alternatives; do not combine them into one cumulative checklist or demand inapplicable weight diagnostics.

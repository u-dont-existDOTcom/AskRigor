# Candidate conditional longitudinal causal-method subrule

**Status:** proposal only; not part of canonical HRP or Universal.  
**Intended owner:** existing HRP StudyMethodReliabilityGate.  
**Purpose:** detect longitudinal causal-method failures without demanding g-methods for every repeated-measures analysis.

<Rule name="ConditionalLongitudinalCausalMethodGate" priority="Critical">
  <Trigger>
    Activate this subrule only when a study makes a causal claim about a time-varying treatment/exposure or a dynamic treatment strategy using observational longitudinal data, and at least one of these structures is material:

    1. Treatment-confounder feedback: a time-varying covariate predicts a later treatment decision and the outcome, and prior treatment can itself affect that covariate.
    2. Dynamic strategy emulation: treatment decisions are defined as rules based on evolving treatment/covariate history, including grace periods or sustained strategies.
    3. Strategy-deviation censoring: participants are replicated/cloned across compatible strategies and copies are artificially censored when their observed history deviates from an assigned strategy.

    Repeated measurements, a time-varying outcome, prospective follow-up, or a time-dependent predictor alone do not satisfy this trigger.
  </Trigger>

  <EstimandAndTimeAlignment>
    State the target population, eligibility criteria, treatment strategies and comparator, time zero, assignment/decision times, grace periods, follow-up, outcome horizon, censoring events, and estimand (e.g. initiation strategy, sustained/per-protocol strategy, static treatment history, dynamic rule, or treatment-policy/ITT effect). Verify that eligibility, strategy assignment and follow-up are aligned. Distinguish post-eligibility strategy deviation from ordinary loss to follow-up and outcome-dependent selection.
  </EstimandAndTimeAlignment>

  <FeedbackStructure>
    Map the time ordering explicitly. Determine whether prior treatment affects a later covariate that predicts both subsequent treatment and the outcome. If either link is absent, do not assert the classic treatment-confounder-feedback problem. Explain why ordinary adjustment is or is not adequate for the stated estimand; do not claim all time-dependent regression is invalid.
  </FeedbackStructure>

  <MethodSelection>
    Do not mandate one estimator. Select and justify a method that matches the estimand, data and decision process. Consider marginal structural models with inverse-probability weighting, the parametric g-formula, structural nested models with g-estimation, history-adjusted/dynamic MSMs, sequential trial emulation, or clone-censor-weight methods. Explain what the chosen design can estimate and what it cannot. A g-formula is not an automatic cure for unsupported treatment histories; model extrapolation and positivity remain relevant.
  </MethodSelection>

  <IdentificationAssumptions>
    Assess consistency and treatment-version definition, sequential exchangeability/no unmeasured confounding at each decision time, sequential positivity/support at relevant treatment and covariate histories, correct model specification, censoring assumptions, and no-interference only where relevant to the estimand. Distinguish structural positivity failure (a required treatment option is impossible for a history) from practical sparsity or unstable estimated probabilities. Weight truncation does not restore structural support or identify unsupported counterfactuals.
  </IdentificationAssumptions>

  <WeightingDiagnostics>
    When treatment or censoring weights are used, report their numerator and denominator histories, temporal ordering, fitted probability/support by time and relevant history, cumulative weight distributions and tails, effective sample size or concentration, weighted balance where applicable, and sensitivity to truncation and plausible alternative model specifications. Separate treatment weights, censoring weights, case-cohort sampling weights, and weights for artificial censoring; they correct different selection processes. A verbal statement that positivity is plausible or that weights were stabilized is not a substitute for diagnostics. Missing reporting is a verification gap, not proof that the estimator is invalid.
  </WeightingDiagnostics>

  <StrategyDeviationAndAdherence>
    For cloning/replication, state which strategies each copy is compatible with at baseline, the exact first-deviation rule, grace-period handling, and the model/weights used to account for artificial censoring. Keep strategy-deviation censoring distinct from dropout, death and administrative censoring. Fit weight models in the population and time periods required by the design; do not silently substitute an outcome-analysis subset or expanded person-strategy dataset for the source population used to estimate the relevant probabilities.

    Match adherence adjustment to the estimand. Do not criticize omission of discontinuation adjustment when the target is explicitly an initiation/treatment-policy strategy. If the target is sustained adherence or a per-protocol effect, assess informative deviation and post-treatment confounding.
  </StrategyDeviationAndAdherence>

  <NegativeGuards>
    Do not require observational g-methods solely because outcomes or predictors are repeatedly measured, a prognostic model uses time-varying predictors, exposure is fixed at baseline, or a randomized trial estimates the treatment-policy/ITT effect by assigned group. Retain ordinary study-design, confounding, missing-data, adherence and trial-integrity review. A randomized per-protocol effect may require a separate adherence/deviation analysis when post-randomization predictors of adherence and outcome are themselves affected by prior treatment.
  </NegativeGuards>

  <Output>
    State whether the specialized subrule triggered and why; the exact estimand and feedback/strategy structure; method selected and alternatives considered; assumptions and diagnostics actually reported; missing fields; demonstrated defects versus unresolved reporting gaps; and the bounded conclusion. Never infer an implementation defect from a notation ambiguity alone without evidence linking it to the analysis performed.
  </Output>
</Rule>

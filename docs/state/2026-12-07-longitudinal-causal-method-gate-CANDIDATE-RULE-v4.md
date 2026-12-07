# Candidate conditional longitudinal causal-method subrule — v4

**Status:** proposal only; not part of canonical HRP or Universal.  
**Intended owner:** existing HRP StudyMethodReliabilityGate.  
**Purpose:** detect longitudinal causal-method failures without demanding g-methods for every repeated-measures analysis.

<Rule name="ConditionalLongitudinalCausalMethodGate" priority="Critical">
  <Trigger>
    Activate this subrule only when **both** conditions hold:

    **A. Causal/estimand scope:** the study makes a causal claim about a time-varying treatment/exposure or a dynamic treatment strategy using observational longitudinal data, **or** estimates a hypothetical per-protocol/full-adherence effect in a randomized trial.

    **AND**

    **B. At least one material longitudinal structure:** at least one of the following structures is required by, or materially implicated in, the target estimand. A structure remains material when the chosen analysis omits, misrepresents, or incorrectly implements it; defective implementation does not make the target structure disappear.

    1. **Treatment-confounder feedback:** a time-varying covariate is affected by prior treatment, predicts a subsequent treatment/adherence decision, and predicts the outcome. These are three distinct links. Do not assert the full feedback structure when any link is absent or merely assumed without support; distinguish absent, present, and plausible-but-not-established links.
    2. **Dynamic strategy emulation:** the target intervention is a sequence of treatment decisions based on evolving treatment/covariate history, including an initiation grace period or sustained strategy. Trigger when the target estimand requires evaluating that strategy even if the chosen analysis instead classifies people by future treatment, ignores the grace period, or otherwise fails to estimate the target strategy.
    3. **Strategy-deviation censoring:** the target estimand requires accounting for deviations from an assigned sustained/per-protocol strategy, or the analysis uses cloning/replication and artificial censoring of copies when their observed history deviates from an assigned strategy.

    Sequential-trial emulation is not an independent trigger by name alone; assess the actual target estimand and whether one of the three structures is material. A sequence of baseline-initiation trials without a dynamic rule or strategy-deviation process does not trigger solely because it is called sequential trial emulation.

    Repeated measurements, a time-varying outcome, prospective follow-up, a time-dependent predictor unaffected by prior treatment, or use of a time-dependent Cox model alone do not satisfy condition B. An observed-duration comparison that makes no causal claim does not activate this specialized subrule; retain ordinary HRP review of time zero, immortal time and selection bias.
  </Trigger>

  <EstimandAndTimeAlignment>
    State the target population, eligibility criteria, treatment strategies and comparator, time zero, assignment/decision times, grace periods, follow-up, outcome horizon, censoring events, and estimand (e.g. initiation strategy, sustained/per-protocol strategy, static treatment history, dynamic rule, or treatment-policy/ITT effect). Verify that eligibility, strategy assignment and follow-up are aligned. Distinguish post-eligibility strategy deviation from ordinary loss to follow-up and outcome-dependent selection. Assess the target estimand independently of whether the selected analysis correctly implements it.
  </EstimandAndTimeAlignment>

  <AnalysisSeparation>
    When a paper reports multiple analyses with different estimands (for example, ITT/treatment-policy, per-protocol/full-adherence, and an observed-duration comparison), assess each analysis separately. Do not transfer a trigger or defect from one analysis to another. A top-level review decision may be positive if any analysis warrants this subrule, but the findings must remain attributed to the relevant analysis. At the top level, use "mixed" only when the analysis-level method findings differ; otherwise use their shared finding.
  </AnalysisSeparation>

  <FeedbackStructure>
    Map the time ordering and assess all three links separately: (1) prior treatment affects the later covariate; (2) the covariate predicts subsequent treatment/adherence; and (3) the covariate predicts the outcome. Record each as present, absent, or plausible-but-not-established. The classic treatment-confounder-feedback structure requires all three links. Explain why ordinary adjustment is or is not adequate for the stated estimand; do not claim all time-dependent regression is invalid.
  </FeedbackStructure>

  <MethodSelection>
    As the reviewer, assess whether the study's chosen estimator matches the estimand, observed data, and decision process. Do not prescribe a single estimator or list alternatives unless they are materially relevant to the case. Depending on the structure, relevant candidates may include marginal structural models with inverse-probability weighting, the parametric g-formula, structural nested models with g-estimation, history-adjusted/dynamic MSMs, sequential trial emulation, or clone-censor-weight methods. Explain what the reported design can estimate and what it cannot. A g-formula is not an automatic cure for unsupported treatment histories; model extrapolation and positivity remain relevant.
  </MethodSelection>

  <IdentificationAssumptions>
    Assess consistency and treatment-version definition, sequential exchangeability/no unmeasured confounding at each decision time, sequential positivity/support at relevant treatment and covariate histories, correct model specification, censoring assumptions, and no-interference only where relevant to the estimand. Distinguish structural positivity failure (a required treatment option is impossible for a history) from practical sparsity or unstable estimated probabilities. Weight truncation does not restore structural support or identify unsupported counterfactuals.
  </IdentificationAssumptions>

  <WeightingDiagnostics>
    As the reviewer, check whether the study reports the information needed to assess weights: numerator and denominator histories, temporal ordering, fitted probability/support by time and relevant history, cumulative weight distributions and tails, effective sample size or concentration, weighted balance where applicable, and sensitivity to truncation and plausible alternative model specifications. Separate treatment weights, censoring weights, case-cohort sampling weights, and weights for artificial censoring; they correct different selection processes. Missing reporting is a verification gap, not proof that the estimator is invalid. Evaluate whether weight models were fitted in the population and time periods required by the design; do not assume that a reported analysis subset or expanded person-strategy dataset is the correct source population for every weight model.
  </WeightingDiagnostics>

  <StrategyDeviationAndAdherence>
    For cloning/replication, state which strategies each copy is compatible with at baseline, the exact first-deviation rule, grace-period handling, and the model/weights used to account for artificial censoring. Keep strategy-deviation censoring distinct from dropout, death and administrative censoring.

    Match adherence adjustment to the estimand. Do not criticize omission of discontinuation adjustment when the target is explicitly an initiation/treatment-policy strategy. If the target is sustained adherence or a per-protocol effect, assess informative deviation and post-treatment confounding.
  </StrategyDeviationAndAdherence>

  <NegativeGuards>
    Do not require this subrule solely because outcomes or predictors are repeatedly measured, a prognostic model uses time-varying predictors, exposure is fixed at baseline, a time-dependent Cox model is used, or a randomized trial estimates the treatment-policy/ITT effect by assigned group. A time-varying predictor that predicts current treatment and outcome but is unaffected by prior treatment does not by itself create treatment-confounder feedback. Retain ordinary study-design, confounding, missing-data, adherence and trial-integrity review. A randomized per-protocol/full-adherence analysis triggers only when the post-randomization adherence/deviation process meets one of the stated structures; baseline randomization alone does not remove post-randomization confounding.
  </NegativeGuards>

  <Output>
    State whether specialized longitudinal causal-method review is warranted and why; the exact estimand and feedback/strategy structure; the method selected and why it is or is not appropriate; assumptions and diagnostics actually reported; missing fields; demonstrated defects versus unresolved reporting gaps; and the bounded conclusion. For papers with multiple analyses, provide a separate trigger/finding assessment for each analysis and do not collapse different estimands into one finding. Never infer an implementation defect from a notation ambiguity alone without evidence linking it to the analysis performed.
  </Output>
</Rule>

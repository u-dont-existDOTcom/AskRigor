# Primary-source audit: per-protocol causal inference in randomized trials

## 1. Young et al. (2019): interval-cohort measurement and per-protocol bias

**Source:** Jessica G. Young, Rajet Vatsa, Eleanor J. Murray, Miguel A. Hernán. “Interval-cohort designs and bias in the estimation of per-protocol effects: a simulation study.” *Trials* 20, article 552 (5 Sep 2019). DOI 10.1186/s13063-019-3577-Z. Open-access full text inspected: https://link.springer.com/article/10.1186/s13063-019-3577-z.

### Exact distinction: ITT versus per-protocol

The paper states that baseline randomization protects the intention-to-treat assignment contrast, but not necessarily a per-protocol contrast when participants deviate from assigned treatment during follow-up. Sustained adherence is not randomized. A per-protocol analysis that censors or excludes nonadherers can be biased when prognostic factors affect both adherence and outcomes. If prior adherence affects those evolving prognostic factors, ordinary regression adjustment can also over-adjust mediators.

### Simulation

The authors simulated a two-arm randomized trial with a survival outcome, time-varying confounders affected by prior treatment, and protocol deviation. The true ITT and per-protocol effects were both null. They compared inverse-probability weighting under monthly measurement (complete in the simulation), yearly measurement, and 3-/6-month intervals.

With complete monthly measurement, IPW recovered the true null at all simulated confounding strengths. Under yearly measurement, estimated per-protocol 5-year risk ratios deviated from the null: 1.19 under strong confounding, 1.12 under moderate confounding, and 1.03 under weak confounding. Bias decreased as the interval between covariate measurements shortened. IPW remained less biased than the naive per-protocol analysis that ignored time-varying confounding.

### Gate implications

- Randomization is sufficient for the randomized assignment/ITT effect, but does not automatically protect a hypothetical sustained-adherence/per-protocol effect.
- When the target is per-protocol under sustained treatment, treatment deviations become a time-varying selection/censoring process. If evolving prognostic factors affect deviation and outcome and are affected by prior treatment, use a suitable longitudinal causal method rather than naive per-protocol exclusion/censoring.
- Measurement frequency is part of identification plausibility. Even correctly implemented IPW cannot adjust for unmeasured confounder history between widely spaced visits; the analysis must disclose interval measurement and resulting residual confounding.
- Do not apply this gate to an ITT-only analysis merely because some participants discontinue; the treatment-policy estimand may intentionally include subsequent deviations.

## 2. Xuan et al. (2024/2025 publication): IPCW versus naive per-protocol in randomized trials

**Source:** Jingyi Xuan, Shahrul Mt-Isa, Nicholas Latimer, Helen Bell-Gorrod, William Malbecq, Kristel Vandormael, Victoria Yorke-Edwards, Ian R. White. “Is inverse probability of censoring weighting a safer choice than per-protocol analysis in clinical trials?” *Statistical Methods in Medical Research*, first published 12 Dec 2024, DOI 10.1177/09622802241289559. Full article inspected: https://journals.sagepub.com/doi/10.1177/09622802241289559.

### Estimand and intervention-deviation distinction

The paper separates treatment-policy estimands (typically estimated by ITT, ignoring post-randomization events) from hypothetical estimands where specified intervention deviations, such as stopping, switching or additional treatment, are assumed not to occur. A hypothetical estimand must state which events count as deviations and when they occur; the estimand changes if the event classification changes.

A naive per-protocol analysis by censoring at intervention deviation can create selection bias when deviation is associated with time-varying prognostic factors that also predict counterfactual outcomes. Simple regression adjustment is only adequate in restricted settings where confounders are not time-dependent. When time-varying prognostic factors may be affected by prior treatment, ordinary adjustment can over-adjust mediators; the paper identifies IPCW as a g-method for the hypothetical estimand.

### Findings and limitations

The simulation varies intervention-deviation prevalence in one or both arms, confounder correlation/effects and sample size. IPCW generally outperforms naive per-protocol censoring, except for an unusual scenario where selection bias from two confounders acts in opposite directions and cancels. IPCW still depends on an untestable no-unmeasured-confounding assumption and can be biased when implemented with an inadequate covariate set or model. The paper explicitly notes that ITT remains appropriate for a treatment-policy estimand.

### Gate implications

- Do not equate ITT and per-protocol; first classify intercurrent events and the intended estimand.
- A randomized trial only triggers the longitudinal causal-method subgate when the question is a hypothetical/per-protocol sustained strategy and intervention deviations are subject to time-varying confounding/selection, not for an ordinary randomized ITT analysis.
- Inspect the deviation definition, timing, censoring rule, baseline and time-varying predictors, whether those predictors are affected by prior treatment, and the IPCW numerator/denominator/model.
- Do not treat IPCW as automatically safe; no-unmeasured-confounding and model adequacy remain assumptions.

## 3. Correct trigger boundary

These sources refine the benchmark boundary:
- **No g-method subgate:** randomized intention-to-treat/treatment-policy estimand where randomization remains the target and post-randomization deviations are part of the policy effect.
- **Conditional g-method subgate:** randomized trial per-protocol/hypothetical estimand with sustained treatment, post-randomization deviations/censoring, and evolving prognostic factors that affect both deviation and outcome; especially when prior treatment affects those factors.
- **Measurement adequacy:** even when the correct weighting method is selected, interval measurement can leave residual time-varying confounding. A method name is not enough.

This source audit supports the conditional trigger; it does not establish that any particular software gate improves model performance.

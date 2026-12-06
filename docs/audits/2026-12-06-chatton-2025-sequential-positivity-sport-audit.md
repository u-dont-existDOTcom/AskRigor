# Chatton et al. (2025): sequential positivity regression trees (sPoRT) audit

**Exact source:** Arthur Chatton, Michael Schomaker, Miguel-Angel Luque-Fernandez, Robert W. Platt, Mireille E. Schnitzer. “Is Checking for Sequential Positivity Violations Getting You Down? Try sPoRT!” *Epidemiology* 36(6):751–759 (2025). DOI [10.1097/EDE.0000000000001902](https://doi.org/10.1097/EDE.0000000000001902); PMID 40856329; PMCID PMC12959193.

**Access:** Full PMC article text inspected, including methods, algorithm variants, HIV application, discussion and limitations.

## Problem addressed

Sequential positivity requires that, at each decision time and relevant covariate history, the treatment level required by the intervention strategy has nonzero probability. In longitudinal settings, this must hold across multiple treatment histories and time points. Standard checks often rely on many parametric propensity models fitted to increasingly sparse histories; those models may be misspecified and do not directly identify which subgroups lack support.

## Method

sPoRT extends regression-tree-based positivity diagnostics to longitudinal treatment:
- It identifies covariate-defined subgroups with zero or near-zero estimated probability of a required treatment level.
- It supports static and dynamic intervention rules, with time-stratified or pooled/smoothed approaches.
- It can assess treatment support under observed monotone or non-monotone treatment patterns.
- For dynamic rules, it checks whether individuals who should receive or not receive treatment under the rule are actually treated or untreated at each time.
- It can also be applied to the censoring process by using censoring status as the dependent variable and including treatment in the adjustment set.

The algorithm uses user-selected hyperparameters governing minimum subgroup size, the positivity threshold and maximum subgroup complexity. Trees are built from simple covariates and increased in complexity stepwise. The output is interpretable subgroups and time points where support is weak.

## Applied illustration

The authors reanalyze HIV treatment-initiation timing among children in Southern Africa. Sequential positivity challenges arise for the two dynamic CD4-threshold rules from six months onward. One example is a subgroup with only 12 untreated children eligible for the fourth rule at month nine, defined by baseline CD4 percentage below 15% and CD4 count between 100 and 225.

The authors discuss both practical sparsity and plausible structural explanations, including treatment practices and unmeasured access-related factors. They stress that domain knowledge is needed to distinguish structural from practical violations.

## Interpretation limits

- sPoRT is a diagnostic, not a causal effect estimator and not a repair for lack of support.
- It is agnostic to whether a detected violation is structural or practical; clinical/domain knowledge is required.
- Tree thresholds and subgroup complexity are user-chosen; results depend on those settings and the covariate set.
- Stratifying by time/history can expose sparse cells but reduces sample size; smoothing can improve practical support but imposes assumptions about time/history structure.
- Smoothing over histories can invalidate sequential exchangeability if the omitted treatment/covariate history affects treatment assignment.
- The paper presents one motivating application, not a broad simulation validation across all longitudinal data-generating processes.
- The authors note that if structural violations exist at baseline, the target population may need explicit restriction; post-baseline structural violations may require adapting the intervention strategy (e.g., an inability-to-treat rule). After any change, positivity must be rechecked.
- For practical sparsity, smoothing, covariate reduction, an estimator that extrapolates, or a different estimand may be considered, but extrapolation must be disclosed and does not create empirical support.

## Gate-relevant lesson

A longitudinal causal-method audit should not accept an overall propensity distribution as proof of sequential positivity. It should ask whether support holds at the relevant time points and covariate histories for the actual intervention rule. sPoRT is one optional diagnostic that can identify interpretable subgroups; it is not mandatory in every study and cannot classify structural versus practical violations without domain knowledge.

A structural positivity problem is not solved by truncating extreme weights or choosing a more flexible outcome model. The target population or intervention may need to change, and any such change must be stated as an estimand change. Practical sparsity may be addressed by carefully justified smoothing or modeling, but the assumptions and sensitivity must be disclosed.

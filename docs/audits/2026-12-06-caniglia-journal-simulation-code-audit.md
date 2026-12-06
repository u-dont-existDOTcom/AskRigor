# Caniglia et al. (2021): simulation code provenance and method audit

## Exact source and provenance

The 2021 journal manuscript states that its illustrative simulation compares the proposed resource-constrained optimal dynamic strategy with a naive alternative that applies the unconstrained optimum until resources are exhausted and then administers no further treatment. The article points to this public source repository:

- Repository: https://github.com/CausalInference/Resource_Constrained_dynMSM_Simulation
- Default branch: `main`
- Inspected branch head/tree: `09c4dc8410aff3e77ab8193118d506f9dd036077`
- Main script: `rc_sim.R`, blob SHA `e0d5c75c268ce83b2b64562feba49db299c33b5f`
- README blob SHA: `82c5b62458200529f9aa2a1046a4f75330fd9f72`
- Repository created 22 March 2021; its README says it contains the R code implementing the simulation experiments from the article.

The code is therefore a direct, author-associated reproducibility artifact for the 2021 simulation section, not evidence that the simulation appeared in the 2019 preprints.

## What the code does

- Generates one observational data set of 25,000 subjects with two decision times.
- Treatment is more likely when the absolute value of the current covariate is large.
- First treatment changes the next covariate, which in turn influences second-time treatment: the data-generating process includes treatment-confounder feedback.
- Fits a pooled logistic treatment model and constructs inverse-probability weights from the product of observed treatment probabilities at both decision times.
- Enumerates a grid of two-threshold dynamic strategies; for each strategy it retains records whose observed treatment choices match the strategy at both decision times. This is the finite two-time-point analogue of strategy-compatible replication/artificial censoring.
- Fits weighted polynomial models for the outcome and resource use, then uses nonlinear optimization to estimate the unconstrained and resource-constrained strategy.
- Simulates one million counterfactual subjects under the estimated unconstrained strategy, constrained strategy, and resource-naive “continue unconstrained until the resource budget is exhausted” strategy.

The script sets `N=25000`, two decision times, a resource cap `treat_bound=.25`, and a treatment effect that combines a multiplicative shrinkage component with an additive countervailing effect. It reports the estimated unconstrained and constrained optima, then evaluates their counterfactual mean outcomes by a one-million-subject Monte Carlo calculation.

## Important interpretation limits

This is an illustrative known-data-generating-process demonstration, not a broad repeated-simulation validation campaign. It uses one generated 25,000-subject dataset and then a large Monte Carlo calculation to evaluate the fitted strategies. It does not establish robustness across alternative confounding structures, positivity failures, weight-model misspecification, censoring, model-selection error, or other strategy classes.

The simulation's treatment mechanism is intentionally simple and shared across the two decision times; the pooled logistic model is fitted to stacked observations. The generated data contain treatment-confounder feedback because the first treatment affects the second covariate and the second treatment depends on that covariate. The script has no dropout or death censoring process, so it does not test censoring-weight performance.

The strategy compatibility check is implemented by filtering to observations whose treatment history matches each candidate strategy. In this two-time-point setting that is equivalent to keeping strategy-compatible copies; it is not a full longitudinal cloning engine with an explicit censoring-time process.

The naive resource-depletion comparator is an illustrative policy, not a general baseline for all real allocation systems. Its sequential exhaustion rule is order-dependent by construction. The article's proposed resource cap remains a population-average expected-use constraint under no interference/no competition.

## Version-lineage correction

A direct text search of the exact full-text PDFs found no simulation section in:
- arXiv:1903.06488v1;
- Research Square DOI 10.21203/rs.2.17008/v1 (8 November 2019);
- Research Square DOI 10.21203/rs.2.18323/v1 (6 December 2019).

The simulation section is present in the 2021 journal author manuscript, and its R code repository was created in March 2021. Therefore the correct version history is: **the 2021 journal version adds the illustrative simulation; neither inspected 2019 preprint contains it.** Any earlier statement that the 8 November 2019 Research Square preprint already contained the simulation is superseded and incorrect.

## Consequence for the AskRigor benchmark

Use the code as a source-grounded development case for:
- identifying treatment-confounder feedback;
- recognizing strategy-compatible replication and weighting;
- distinguishing an illustrative simulation from external validation;
- checking whether the code's data-generating process matches the paper's stated assumptions and comparator;
- recognizing that no censoring-weight diagnostic is demonstrated when no censoring process is simulated.

Do not use this single simulation as evidence that the method is robust to general positivity or model-specification failures.

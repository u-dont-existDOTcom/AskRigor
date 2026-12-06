# Caniglia preprint lineage and version comparison

Task: `askrigor-longitudinal-causal-method-gate-v1`  
Status: source-level comparison; not a byte-for-byte diff.

## Exact version lineage

Three separate 2019 records have been identified:

1. **arXiv:1903.06488 v1**, submitted 18 March 2019, titled *A Note on Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models*. This is the early arXiv record cited by the 2021 journal article.
2. **Research Square DOI 10.21203/rs.2.17008/v1**, posted 8 November 2019, titled *Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models*.
3. **Research Square DOI 10.21203/rs.2.18323/v1**, posted 6 December 2019, same title and authors. Its full PDF is available at https://assets-eu.researchsquare.com/files/rs-8947/v1_covered.pdf?c=1631828748.

The **2021 version of record** is Caniglia EC, Murray EJ, Hernán MA, Shahn Z, *Statistics in Medicine* 40(23):4996–5005, DOI 10.1002/sim.9107, first published 29 June 2021; PMCID PMC9017598.

Do not collapse the two Research Square records into one version, or call the arXiv record the Research Square version. The journal article itself cites the arXiv preprint.

## Shared method across the Research Square and journal versions

The December 2019 Research Square full text and the 2021 journal full text share the same central method:

- define a parameterized subclass of dynamic monitoring strategies;
- state no-interference, sequential positivity, consistency and sequential exchangeability;
- create one copy of each person's observed record for each compatible strategy;
- artificially censor each copy when the observed monitoring history becomes inconsistent with its assigned strategy;
- estimate dynamic marginal structural models for counterfactual clinical outcome and expected resource use using inverse-probability weighting;
- select the strategy minimizing the clinical outcome among strategies whose expected average resource use per person is below a population-level cap;
- in the HIV example, evaluate 31 CD4 thresholds from 200 to 500 cells/µL in 10-cell increments, with virologic failure at 24 months and average number of monitoring tests over 24 months as the two modelled outcomes;
- under the hypothetical cap of four measurements per person over 24 months, select a 320-cell/µL threshold.

The no-interference assumption means the cap is not a model of individuals competing for a fixed number of appointments or tests. It constrains expected average per-person use. The authors explicitly state that they assume no competition for access to care.

## Differences observed

### 8 November Research Square version vs 6 December Research Square version

- The 8 November version (rs.2.17008/v1) includes an illustrative simulation section using 25,000 simulated subjects and a two-time-point example. It compares the proposed resource-constrained strategy with a naive approach that follows the unconstrained optimum until resources run out and then stops.
- The 6 December version (rs.2.18323/v1) does not contain that illustrative simulation section. Its structure moves from the dyn-MSM method directly to the HIV monitoring application.
- Both preserve the central strategy, assumptions, clone/replicate-and-artificial-censor approach, two dyn-MSMs and 320 threshold result.

### 6 December Research Square version vs 2021 journal version

1. **Methodological positioning:** the 2021 journal article adds a more explicit comparison with the parametric g-formula, including its greater modelling burden (conditional outcome and covariate processes), potential precision advantages when correctly specified, computational cost and flexibility for strategy classes not indexed by a low-dimensional parameter. This frames dyn-MSM as a complement, not a universal replacement.
2. **Strategy-rule notation:** the Research Square version defines the monitoring rule with an indicator (1\{L_{t-1}>x\}) and says monitoring occurs when the covariate is greater than the threshold. Its applied description, however, says more frequent monitoring occurs below the CD4 threshold. The 2021 journal version writes the rule as (1\{L_t<x\}), aligning the indicator's direction with the clinical description and changing the time index. This is a source-level definition discrepancy. It may be a notation correction, but without code or an author clarification it is not possible to establish whether the preprint implementation used the wrong direction. Do not use it as a benchmark case for an implementation error without resolving that point.
3. **Application detail:** the journal version reports 47,635 eligible people and 31 copies per person (1,476,685 expanded records), and provides the model covariates and results in more complete detail. These counts were not located in the Research Square v1 text inspected.
4. **Uncertainty and choice:** the journal version retains the 320-cell threshold and provides the 8.27% estimated 24-month virologic-failure risk (95% CI 4.91–11.62) and 3.96 expected measurements (95% CI 3.84–4.08). It discusses a more conservative rule using confidence bounds that would select 300 cells/µL. It also notes that standard confidence intervals for the optimized threshold and its expected outcome are generally unavailable because the optimization constraint contains an estimated quantity.
5. **Resource cap sensitivity:** the journal version states that the cap of four is illustrative/arbitrary; with cap three no strategy meets the constraint, while cap 4.7 selects 410 cells/µL. The 6 December Research Square version contains the same discussion of the arbitrary cap and sensitivity of the selected threshold.
6. **Simulation:** the illustrative simulation is present in the 8 November Research Square version, absent in the 6 December Research Square version, and absent in the 2021 journal article. It is therefore not accurate to describe its removal as a change made only at journal publication.

## Audit conclusion and remaining boundary

The 6 December 2019 Research Square version and 2021 journal version agree on the central estimand, identification assumptions, replication/artificial-censoring design, inverse-probability weighting, average resource-use constraint and applied 320-cell threshold. The journal version adds a more explicit g-formula comparison and fuller application details, and clarifies the strategy indicator direction/time index. The 8 November Research Square version additionally contains a simulation section that is absent from the later Research Square and journal versions.

This is a substantive source comparison, not a byte-level diff. Supplementary materials, code and exact differences between arXiv:1903.06488 and the two Research Square versions remain unreviewed. The strategy-indicator discrepancy requires resolution before it can be used as a known implementation defect.

## Primary source links

- 8 Nov 2019 Research Square v1: https://doi.org/10.21203/rs.2.17008/v1
- 6 Dec 2019 Research Square v1: https://doi.org/10.21203/rs.2.18323/v1
- 6 Dec 2019 full PDF: https://assets-eu.researchsquare.com/files/rs-8947/v1_covered.pdf?c=1631828748
- arXiv:1903.06488: https://arxiv.org/abs/1903.06488
- 2021 journal full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/
- 2021 journal DOI: https://doi.org/10.1002/sim.9107

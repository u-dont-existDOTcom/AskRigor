# Caniglia preprint lineage and version comparison

Task: askrigor-longitudinal-causal-method-gate-v1  
Status: substantive main-text comparison; not a byte-for-byte diff.

## Exact version lineage

Four distinct source records are identified:

1. **arXiv:1903.06488v1**, submitted 14 February 2019, titled *A Note on Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models*. Full 11-page PDF: https://arxiv.org/pdf/1903.06488.
2. **Research Square DOI 10.21203/rs.2.17008/v1**, posted 8 November 2019. Full PDF: https://assets-eu.researchsquare.com/files/rs-7644/v1_covered.pdf.
3. **Research Square DOI 10.21203/rs.2.18323/v1**, posted 6 December 2019. Full PDF: https://assets-eu.researchsquare.com/files/rs-8947/v1_covered.pdf.
4. **2021 version of record:** Caniglia EC, Murray EJ, Hernán MA, Shahn Z, *Statistics in Medicine* 40(23):4996–5005, DOI 10.1002/sim.9107, first published 29 June 2021; PMCID PMC9017598. Full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/.

The 2021 article's references cite the arXiv precursor. The two Research Square records are distinct later uploads. Do not collapse them into one preprint or treat a Research Square DOI as the arXiv identifier.

## Shared core method

All four records preserve the same central idea:
- define a parameterized subclass of dynamic monitoring strategies;
- estimate two dynamic marginal structural models (dyn-MSMs): one for counterfactual clinical outcome and one for expected counterfactual resource use;
- replicate each person's observed history for each strategy with which it is compatible;
- use inverse-probability weights to correct selection induced by strategy-incompatibility/artificial censoring;
- optimize the clinical outcome subject to an expected average resource-use constraint;
- apply the method to 31 CD4-threshold monitoring strategies and select the 320 cells/µL threshold under an average cap of four tests per person over 24 months.

The explicit identification assumptions are no interference, sequential positivity, consistency and sequential exchangeability. The resource constraint is on expected average per-person use. The paper explicitly assumes no competition between people for access to care. This is not a finite-capacity allocation model in which individual patients compete for a limited number of tests or appointments.

## Differences among versions

### arXiv v1 (14 February 2019)

- Uses the generic strategy indicator 1{L(t-1)>x}.
- Uses a strict resource constraint, E[D(g)]<κ, in the displayed definition/optimization.
- Does not contain the later illustrative two-time-point simulation section.
- Contains the shared identification assumptions, replication/weighted dyn-MSM method and 31-strategy HIV application.

### Research Square 8 November 2019 (rs.2.17008/v1)

- Does **not** contain the illustrative two-time-point simulation section. A full-text search of the exact PDF found no “illustrative simulation” section or matching 25,000-subject example.
- Retains the generic strategy indicator 1{L(t-1)>x}.
- Uses the non-strict resource constraint E[D(g)]≤κ in the formal definition and optimization.
- Explicitly states that an individual may have more than four tests, while the population average must be four or fewer.
- Retains the 31-strategy HIV application and 320 threshold.

### Research Square 6 December 2019 (rs.2.18323/v1)

- Does not contain an illustrative simulation section.
- Retains the generic indicator 1{L(t-1)>x}.
- Uses the non-strict resource constraint E[D(g)]≤κ.
- Retains the same central dyn-MSM, replication/artificial-censoring method, assumptions and 320 threshold.
- No material change to the causal estimator or empirical application was identified in the inspected main text compared with the 8 November Research Square version.

### 2021 journal version vs 2019 records

- Adds an explicit stochastic-strategy extension to the weighting discussion: when strategies are stochastic, the numerator uses the conditional probability of receiving the observed treatment under the strategy and patient history. This extension is absent from the inspected 2019 Research Square v1.
- Adds a more explicit comparison with the parametric g-formula, including its broader strategy flexibility and potential precision when correctly specified, balanced against the need to correctly specify outcome and time-varying covariate models, computational cost and the fact that the dyn-MSM approach directly optimizes within the parameterized class.
- Adds an illustrative simulation section (25,000 simulated subjects, two decision times) absent from arXiv v1 and both 2019 Research Square versions.
- Reports 47,635 eligible individuals and 31 copies per person (1,476,685 expanded records), with fuller application details than the earlier versions inspected.
- Expands practical motivation around test costs, supply interruptions and stock-outs, including examples from Latin America, West Africa and the COVID-19 period.
- The generic monitoring-strategy example remains 1{L(t-1)>x}; the journal version does **not** change it to 1{L(t)<x}. The separate simulation section uses a different two-time-point strategy class based on |L(t)|>x(t). These should not be conflated.
- In the journal version's early formal section, the resource constraint is written with a strict <κ; its later optimization equation uses ≤κ, and the application algorithm explicitly accepts an average of four or fewer tests. This is an internal journal-text inconsistency. The 2019 Research Square versions use ≤κ consistently in the formal definition and optimizer.
- The 2021 journal article retains the 320-cell threshold and reports 8.27% estimated 24-month virologic-failure risk (95% CI 4.91–11.62) and 3.96 expected measurements (95% CI 3.84–4.08).

## Source-level ambiguities, not proven implementation defects

### Generic monitoring-rule direction

All inspected versions give the generic example N(t)=1{L(t-1)>x}, while defining N(t) as whether the individual is monitored and describing the applied HIV strategy as more frequent monitoring when CD4 is below the threshold. The generic inequality therefore appears directionally inconsistent with the applied strategy. This is present in all versions; it is not a 2021 correction. Without the authors' implementation code or clarification, it does not prove that the empirical analysis used the wrong rule.

### Resource-boundary inequality

The arXiv version uses <κ. Both Research Square versions use ≤κ. The 2021 journal version uses <κ in its early formal definition but ≤κ in the later optimization and applied algorithm. Preserve the internal inconsistency rather than silently normalize it. The operational example is four or fewer average tests per person.

## Gate-design implications

- A reviewer should verify that a dynamic strategy's time index and decision-time information set match the real clinical decision process.
- A reviewer should check that the direction of a threshold rule matches the described action, while distinguishing a notation discrepancy from evidence of an implementation defect.
- A reviewer should distinguish a population-average resource constraint from actual competition or capacity allocation.
- A reviewer should recognize that the method optimizes only within the specified parameterized strategy class, not among every possible strategy.
- A reviewer should not claim the article provides conventional confidence intervals for the optimized threshold or its outcome.
- A reviewer should not over-trigger on cloning/artificial censoring when those steps are correctly required by the strategy-comparison design.

## Audit conclusion

The central estimand, identification framework, strategy-compatible replication/artificial censoring, weighted dyn-MSM approach, average per-person resource constraint and 320-cell HIV application are shared. The 2021 journal version adds a stochastic-strategy extension, g-formula comparison, illustrative simulation, expanded practical motivation and fuller application reporting. The generic monitoring-rule direction discrepancy is shared across all versions. The strict/non-strict resource-boundary inconsistency is present within the journal version but not in the two Research Square versions.

This is a main-text/content comparison, not a byte-level diff. It is not an independent reanalysis of HIV-CAUSAL data, a reproduction of the 25,000-subject simulation, or a verification of the private source data.

## Primary source links

- arXiv v1: https://arxiv.org/pdf/1903.06488
- 8 Nov 2019 Research Square v1: https://doi.org/10.21203/rs.2.17008/v1
- 6 Dec 2019 Research Square v1: https://doi.org/10.21203/rs.2.18323/v1
- 6 Dec 2019 Research Square PDF: https://assets-eu.researchsquare.com/files/rs-8947/v1_covered.pdf
- 2021 journal full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/
- 2021 journal DOI: https://doi.org/10.1002/sim.9107

## Simulation code provenance correction

The public R repository linked by the 2021 manuscript is https://github.com/CausalInference/Resource_Constrained_dynMSM_Simulation. Its README identifies it as the simulation code for the paper; rc_sim.R uses N=25000, two decision times, a time-varying confounding mechanism, weighted strategy-compatible records, constrained/nonconstrained optimization, and one-million-subject Monte Carlo evaluation. The repository was created 22 March 2021. See docs/audits/2026-12-06-caniglia-journal-simulation-code-audit.md. This supports the correction that the simulation is a 2021 journal addition, not part of either inspected 2019 Research Square PDF or the 2019 arXiv PDF.

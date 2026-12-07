> **SUPERSEDED — 2026-12-07.** This earlier comparison contains a prior incorrect statement about the 2021 journal version's generic monitoring rule. Do not use it as the current source interpretation. The corrected version comparison is `docs/audits/2026-12-06-caniglia-preprint-version-comparison.md`, whose current text distinguishes the 2019 lagged/high-covariate rule from the 2021 current-covariate/below-threshold rule and identifies the remaining lagged exchangeability/weight-denominator mismatch.

# Version audit: Caniglia et al. Research Square 2019 preprint vs 2021 journal article

## Exact source identities

**Preprint requested:** Ellen Caniglia, Eleanor Murray, Miguel Hernán and Zach Shahn, *Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models*, Research Square, posted 8 November 2019, DOI 10.21203/rs.2.17008/v1. Full PDF: https://assets-eu.researchsquare.com/files/rs-7644/v1_covered.pdf. The first page explicitly gives this DOI and names the 2021 Statistics in Medicine article as its version of record.

**Journal version:** *Estimating optimal dynamic treatment strategies under resource constraints using dynamic marginal structural models*, Statistics in Medicine 40(23):4996–5005, first published online 29 June 2021, DOI 10.1002/sim.9107, PMID 34184763, PMCID PMC9017598. Full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/.

Do not conflate the requested Research Square record with the related arXiv preprint 1903.06488 (14 February 2019) or the later Research Square record rs.2.18323/v1 (6 December 2019). They are separate records.

## Shared method and application

Both versions propose selecting an optimal strategy from a parameterized class subject to a population-average expected resource-use cap. Both:
- use dynamic marginal structural models (dyn-MSMs) to estimate expected counterfactual clinical outcomes and resource use;
- create copies of each person for each compatible strategy and artificially censor a copy when the observed history ceases to follow its assigned strategy;
- use inverse-probability weights to correct selection induced by artificial censoring;
- apply the method to 31 CD4-threshold monitoring strategies in people with HIV who achieved viral suppression;
- estimate 24-month virologic failure and expected monitoring events;
- select a CD4 threshold of 320 cells/µL under an average cap of four tests per person over 24 months.

The resource constraint is on the expected average number of monitoring events per person. The authors explicitly assume no interference and no competition between people for access to care. This is not a finite-capacity allocation model assigning a fixed number of appointments among competing individuals.

Both versions state sequential positivity, consistency and sequential exchangeability. Both discuss that standard methods do not generally provide confidence intervals for the optimized threshold and its outcome under the estimated resource constraint.

## Verified additions/changes in the 2021 journal version

1. **Stochastic strategies:** the journal version expands the strategy discussion to include random strategies and specifies how the numerator of the weighting expression changes for stochastic strategies. The 2019 Research Square v1 text is restricted to deterministic strategies in its exposition.
2. **Prior-method comparison:** the journal version adds a clearer comparison with the parametric g-formula, including its broader strategy flexibility and potential precision when correctly specified, balanced against the need to correctly specify outcome and time-varying covariate models, computational cost, and the fact it does not directly optimize within a low-dimensional parameterized class.
3. **Simulation:** the journal version adds an illustrative simulation with 25,000 observational subjects and a known data-generating process. The exact Research Square rs.2.17008/v1 PDF contains no “illustrative simulation” section and no matching 25,000-subject example.
4. **Motivation:** the journal version expands the discussion of test costs, supply interruptions and stock-outs, including examples from Latin America, West Africa and the COVID-19 period.
5. **Application detail:** the journal version reports 47,635 eligible participants and 1,476,685 strategy copies. These exact counts were not located in the Research Square v1 text.
6. **Discussion:** the journal version more explicitly discusses selecting a conservative threshold using the confidence interval around resource use (300 cells/µL in the example), continuous or multidimensional strategies, direct cost constraints and quality-adjusted life-year outcomes.

The main applied threshold and 24-month clinical/resource outcome framework remain consistent. The selected 320 cells/µL strategy has 8.27% estimated virologic failure risk (95% CI 4.91–11.62) and 3.96 expected measurements (95% CI 3.84–4.08) in the journal table.

## Material notation discrepancy requiring resolution

### Shared strategy-rule ambiguity (not a version change)

All three inspected pre-journal/journal texts retain the generic monitoring strategy example N_t=1{L_(t-1)>x}. The applied HIV monitoring strategies instead describe more frequent monitoring when CD4 is below the threshold. Since N_t is defined as whether the person is monitored, the generic indicator appears directionally inconsistent with the applied rule. This ambiguity is present in all versions; the 2021 journal version does not correct it. The simulation section's separate two-time-point rule based on |L_t|>x_t is not a revision of the generic CD4 monitoring rule. The discrepancy may be a notation or example error; without author code/clarification it does not prove that the empirical strategy implementation was reversed.

### Resource-boundary inconsistency

The exact 8 November and 6 December 2019 Research Square versions use E[D(g)]≤κ in the formal definition and optimization. The 2021 journal version's early formal definition writes E[D(g)]<κ, while its later optimization equation uses ≤κ and the applied algorithm explicitly accepts an average of four or fewer measurements. This is an internal strict/non-strict inconsistency introduced in the journal text, not a clean change to the implemented estimand. Preserve it and state the applied boundary as the article operationalizes it (≤), while noting the earlier strict inequality.

## Gate-design implications

- A reviewer should verify that a dynamic strategy's time index and decision-time information set match the real clinical decision process.
- A reviewer should check that the direction of a threshold rule matches the described action (here, more frequent monitoring below the CD4 threshold).
- A reviewer should distinguish a population-average resource constraint from actual competition or capacity allocation.
- A reviewer should recognize that the method optimizes only within the specified parameterized strategy class, not among every possible strategy.
- A reviewer should not claim the article provides conventional confidence intervals for the optimized threshold or its outcome.
- A reviewer should not over-trigger on cloning/artificial censoring when those steps are correctly required by the strategy-comparison design.

## Audit limits

This is a text-level comparison of the exact Research Square v1 PDF and the journal's indexed full text. It is not an independent reanalysis of HIV-CAUSAL data, a reproduction of the 25,000-subject simulation, or a verification of the private source data. The generic strategy-rule direction discrepancy is present in all versions, and the strict/non-strict resource-boundary inconsistency is internal to the journal text. Both are source-level interpretation issues, not proof of an implementation defect in the empirical analysis.

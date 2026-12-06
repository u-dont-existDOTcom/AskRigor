# Caniglia preprint lineage and version comparison

Task: `askrigor-longitudinal-causal-method-gate-v1`  
Status: substantive main-text comparison; not a byte-for-byte diff.

## Exact version lineage

Four distinct source records are identified:

1. **arXiv:1903.06488v1**, submitted 14 February 2019, titled *A Note on Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models*. Full 11-page PDF: https://arxiv.org/pdf/1903.06488.
2. **Research Square DOI 10.21203/rs.2.17008/v1**, posted 8 November 2019. First-page metadata identifies the 2021 Statistics in Medicine paper as its version of record. Full PDF: https://assets-eu.researchsquare.com/files/rs-7644/v1_covered.pdf.
3. **Research Square DOI 10.21203/rs.2.18323/v1**, posted 6 December 2019. First-page metadata also identifies the 2021 paper as version of record. Full PDF: https://assets-eu.researchsquare.com/files/rs-8947/v1_covered.pdf?c=1631828748.
4. **2021 version of record:** Caniglia EC, Murray EJ, Hernán MA, Shahn Z, *Statistics in Medicine* 40(23):4996–5005, DOI 10.1002/sim.9107, first published 29 June 2021; PMCID PMC9017598. Full indexed author manuscript: https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/.

The arXiv paper is cited as an earlier precursor by the later journal paper. The two Research Square records are separate later uploads. Do not collapse them into one preprint or treat a Research Square DOI as the arXiv identifier.

## Shared core method

All four records preserve the same central idea:
- define a parameterized subclass of dynamic monitoring strategies;
- estimate two dynamic marginal structural models (dyn-MSMs): one for counterfactual clinical outcome and one for expected counterfactual resource use;
- replicate each person's observed history for each strategy with which it is compatible;
- use inverse-probability weights to correct selection induced by strategy-incompatibility/artificial censoring;
- optimize the clinical outcome subject to an expected average resource-use constraint;
- apply the method to 31 CD4-threshold monitoring strategies and select the 320 cells/µL threshold under an average cap of four tests per person over 24 months.

The explicit identification assumptions are no interference, sequential positivity, consistency and sequential exchangeability. The resource constraint is on expected average per-person use. The authors explicitly assume no competition between people for access to care. This is not a finite-capacity allocation model in which individual patients compete for a limited number of tests or appointments.

## Differences among versions

### arXiv v1 (14 February 2019)

- Uses the generic strategy indicator (g_x=1\{L_{t-1}>x\}) and the strict resource constraint (E[D(g)]<\kappa).
- Contains no illustrative two-time-point simulation section.
- Contains the shared identification assumptions, replication/weighted dyn-MSM method and 31-strategy HIV application.
- The generic indicator direction appears inconsistent with the applied narrative that monitoring is more frequent below the CD4 threshold. The journal version later changes it to (1\{L_t<x\}). Without the authors' code or clarification, this is a notation/definition discrepancy, not proof the preprint implementation reversed the strategy.

### Research Square 8 November 2019 (rs.2.17008/v1)

- The full 12-page PDF has no simulation section; full-text search finds neither “simulation” nor “25,000”.
- Retains the generic strategy indicator (g_x=1\{L_{t-1}>x\}).
- Uses the non-strict resource constraint (E[D(g)]\leq\kappa), unlike arXiv v1's strict inequality.
- Retains the 31-strategy HIV monitoring application and 320 threshold.

### Research Square 6 December 2019 (rs.2.18323/v1)

- The full 16-page PDF also has no simulation section; full-text search finds neither “simulation” nor “25,000”.
- Retains the generic indicator (g_x=1\{L_{t-1}>x\}) despite the applied below-threshold monitoring rule.
- Uses the non-strict resource constraint (E[D(g)]\leq\kappa).
- Retains the same central dyn-MSM, replication/artificial-censoring method, assumptions and 320 threshold.

### 2021 journal version vs 2019 records

- **Adds the illustrative simulation section.** The 2021 author manuscript contains a two-time-point example with 25,000 simulated subjects, comparing the resource-constrained strategy with a naive strategy that applies the unconstrained optimum until the resource limit is reached and then stops. The paper evaluates counterfactual outcomes using a separate one-million-subject simulation. The simulated expected outcome is 1.20 for the constrained strategy, 1.30 for the resource-naive strategy and 1.16 for the unconstrained optimum. This is a designed simulation, not empirical clinical evidence or general validation under arbitrary misspecification/positivity failure.
- Adds a more explicit comparison with the parametric g-formula, including its greater modelling burden (conditional outcome and covariate processes), potential precision advantages when correctly specified, computational cost and flexibility for strategy classes not indexed by a low-dimensional parameter.
- Discusses stochastic strategies and resource constraints more broadly.
- Reports 47,635 eligible individuals and 31 copies per person (1,476,685 expanded records), with fuller application details than the earlier versions inspected.
- Changes the generic strategy indicator to (g_x=1\{L_t<x\}), aligning the rule's direction with the clinical description of more frequent monitoring below the CD4 threshold and changing the time index from (t-1) to (t).
- Retains the non-strict resource constraint (E[D(g)]\leq\kappa).
- Retains the 320-cell threshold and reports 8.27% estimated 24-month virologic-failure risk (95% CI 4.91–11.62) and 3.96 expected measurements (95% CI 3.84–4.08).
- Discusses uncertainty in the constrained optimum: standard confidence intervals for the optimized threshold and its expected outcome are generally unavailable because the optimization constraint itself contains an estimated quantity. A more conservative confidence-bound rule would select 300 cells/µL. The cap of four is illustrative; at cap three no strategy qualifies, while cap 4.7 selects 410 cells/µL.

## Audit conclusion

The four versions agree on the central estimand, identification framework, cloning/replication and artificial-censoring design, weighted dyn-MSM approach, average per-person resource constraint and 320-cell HIV application. The version history contains real changes in the strategy-rule notation/time index, the strict-versus-nonstrict resource inequality, the presence of the illustrative simulation, g-formula comparison and application reporting.

**Correction to an earlier draft of this report:** it incorrectly attributed the 25,000-subject simulation to the 8 November Research Square version and said the journal version did not add it. Direct inspection of the full PDFs resolves the error: neither Research Square PDF nor the arXiv PDF contains the simulation; the 2021 journal author manuscript does. The source-level conclusion above supersedes the earlier draft.

The strategy indicator discrepancy is the most consequential unresolved point: the arXiv and both Research Square versions write (L_{t-1}>x), whereas the applied clinical rule says monitoring is more frequent below the threshold and the journal version writes (L_t<x). Do not turn this into a benchmark implementation-defect case until the authors' code or another authoritative source establishes whether the earlier formula was only a typographical/notation error.

This is a main-text/content comparison, not a byte-level diff. Supplementary materials and code remain unreviewed.

## Primary source links

- arXiv v1: https://arxiv.org/pdf/1903.06488
- 8 Nov 2019 Research Square v1: https://doi.org/10.21203/rs.2.17008/v1
- 8 Nov 2019 full PDF: https://assets-eu.researchsquare.com/files/rs-7644/v1_covered.pdf
- 6 Dec 2019 Research Square v1: https://doi.org/10.21203/rs.2.18323/v1
- 6 Dec 2019 Research Square PDF: https://assets-eu.researchsquare.com/files/rs-8947/v1_covered.pdf?c=1631828748
- 2021 journal full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/
- 2021 journal DOI: https://doi.org/10.1002/sim.9107

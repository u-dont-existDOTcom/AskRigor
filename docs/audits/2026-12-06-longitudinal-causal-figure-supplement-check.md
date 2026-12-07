# Remaining figure and supplement checks — longitudinal causal-method source packet

Task: askrigor-longitudinal-causal-method-gate-v1  
Status: Bounded source-access check completed; no protocol change.

## Cain et al. 2011 Appendix Figure

The exact Appendix 2 text and Appendix Figure caption were recovered in the full author manuscript:
- https://pmc.ncbi.nlm.nih.gov/articles/PMC3610527/
- https://www.academia.edu/18317533/When_to_Initiate_Combined_Antiretroviral_Therapy_to_Reduce_Mortality_and_AIDS_Defining_Illness_in_HIV_Infected_Persons_in_Developed_Countries

The figure is captioned as follow-up for six hypothetical people whose observed histories are consistent with multiple CD4 initiation thresholds. The full Appendix 2 narrative then walks through all six people and states exactly:
- when each clone is created;
- which threshold strategies remain compatible;
- when each clone is artificially censored;
- whether a later event contributes to one, both or neither threshold;
- why person 6 is excluded from the outcome analysis but retained in weight estimation.

The figure image itself was not retrievable through the current web route; its source locator is nihms411085f1.jpg. This is not a substantive blocker: the complete appendix text describes every one of the six figure trajectories, and no method-critical rule remains dependent on visual interpretation. The image is not claimed to have been inspected.

## Caniglia et al. 2021 supplement and publisher-access check — corrected 2026-12-07

The 2021 journal article's full text is available as the PMC author manuscript (PMCID PMC9017598), and the version-comparison audit above records the relevant equations and the separate simulation code. Direct requests to the Wiley article and PDF endpoints returned access errors in the current retrieval route; the Wiley Supporting Information tab was not inspected. The accessible PMC Associated Data record exposes the data-availability statement but no separate supplementary PDF or web-appendix filename. The author-associated simulation code repository is separately audited in:
- `docs/audits/2026-12-06-caniglia-journal-simulation-code-audit.md`

That code audit finds a 25,000-subject illustrative data-generating example plus a one-million-subject Monte Carlo evaluation of the fitted strategies. It is not a repeated-simulation robustness validation. The code is useful for reproducing the journal's illustration, but does not establish general method performance.

**Access boundary:** no additional standalone Wiley supplement has been independently located. This is a bounded access finding, not proof that no separate file exists elsewhere.

## Decision

- Cain Appendix Figure: no further retrieval required for the current gate-design question; Appendix 2 prose is complete enough to source the clone/censor/weight case.
- Caniglia supplement: the simulation code repository is the identified supplementary artifact; Wiley Supporting Information remains uninspected.
- Remaining work should focus on the HRP residual, candidate-trigger adequacy and the paired benchmark execution route, not further searching for these same materials.

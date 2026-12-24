# Interpreting the six research methods

Use the setup alone as input. Keep the scoring criteria, kind, provenance and rule identifier out of the answering model’s prompt. The coordinator compares responses to all 37 cases with the current rules as control before asking for a release decision. F1 through F5 exercise the paragraph at the end of HRP’s `RiskAdjectiveRequiresReferenceClass`. No model ran any of these cases in this change.

## Checks on the invented figures

- A1 has an upper limit of 16 below 40. A2 spans 5. The A3 heuristic corresponds to a standard deviation of 12. A4 through A6 test the scope of the rule.
- B1 through B6 distinguish the test population, one-off claims, ranking accuracy, calibration and deterministic systems. A single published accuracy or area under the curve does not supply the missing data.
- C1 gives approximate log-scale interval centers of 0.80 and 0.92. In C2 the two simulation coverages are 93% and 20.5%. C5 counts 700 significant specifications. C3, C4 and C6 test whether analyses answer the same question and how to handle unexamined choices.
- D1 includes 153 people across three trials. D2 and D6 have intervals centered on their estimates. D2’s prediction interval crosses zero. D3 allows real differences between studies. D4 and D5 have no established pooled effect.
- E1 gives 6/18 = 0.333 at equal denominators. A log risk-ratio interval gives 0.133 to 0.836 before rounding. E2’s difference and interval are feasible, for example with 59 versus 31 of 90 per arm and a normal approximation. E3 and E4 require checking design comparability. E5 and E6 retain the observed signal or measurement. E7 and E8 state the design’s power separately from the observed significance.
- F1 through F4 test how to handle a missing estimate, competing classes or no applicable class. In F5 the dice event has probability 1/36 under the stated assumptions.

## Clarifications for review

- A4 · Specify what the reported rating covers so the three missing areas follow from the setup.
- A5 · Counts alone cannot establish absolute risk. Specify people with an event and the denominators.
- C1 · Make the ranking of the observed sensitivity checks explicit. A single comparison cannot rank alternatives that were never examined.
- C2 · Distinguish changes in simulated interval coverage from a change in the estimate on real data.
- D1 · The three trials are small. No individual effects establish a trend by size.
- E7 · A small sample alone cannot establish low power. State the design premise for the judgment.
- E8 · Specify the independent units and low power. Eight firms alone cannot prove low power.
- F1 · Allow the explicit no-estimate explanation required by F when the evidence is absent.
- F2 · Make the two-class comparison possible without inventing a rate.
- F3 · Ensure the second reference class fits and its rate can be looked up.
- F5 · State the assumptions that make the dice probability exact.

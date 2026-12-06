# Longitudinal causal-method gate — current state

- Task: `askrigor-longitudinal-causal-method-gate-v1`
- Status: `INCOMPLETE — source audit underway`
- Branch: `chat/longitudinal-causal-method-gate-20261206`
- Base commit: `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
- Latest source-audit artifact: `docs/audits/2026-12-06-cain-2011-appendix2-longitudinal-method-audit.md`
- Plan: `docs/superpowers/plans/2026-12-06-longitudinal-causal-method-gate.md`
- Source registry: `docs/state/2026-12-06-longitudinal-causal-method-gate-SOURCE-REGISTRY.json`
- Workspace rule: GitHub only; do not use laptop storage or local worktrees.

## Owner outcome

Determine whether a conditional longitudinal causal-method gate improves detection and diagnosis without over-triggering compared with unchanged HRP.

## Verified progress

- Reconciled the exact GitHub branch head, active lock, plan and checkpoint.
- Correctly resolved the exact Robins et al. (2000), Cole et al. (2007), Cain et al. (2011), Caniglia et al. (2019/2021), and Cole/Hudgens (2012) source identities.
- Inspected the complete Cole 2007 PDF through the weight construction, weight distribution, positivity argument, sensitivity analyses and main results. Key observed IPTC weight range: 0.03–48; 1st/99th percentiles 0.19/4.03. Weight trimming and dropout sensitivity materially affect the estimate.
- Inspected Cain 2011 main text and Appendix 2 narrative and saved a source-bound audit. Appendix 2 confirms the copy-per-compatible-threshold design, artificial censoring, use of the original eligible cohort for weight models, separate before/after first CD4<500 weight models, and the rationale for not adjusting for treatment discontinuation. The Appendix figure still needs direct PDF/image inspection.
- Rechecked the official arXiv record for Caniglia's 2019 preprint: arXiv:1903.06488, submitted 14 Feb 2019, four authors matching the 2021 journal article. The official arXiv abstract states the intended resource-constraint problem and its HIV monitoring application. The PMC web page for the 2021 article returned a browser challenge in this access path; its indexed text/record remains available but this turn did not independently compare full journal text.
- Public web access to the Cain PMC page returned the complete indexed main article and Appendix 2 text, including the cloning examples and weighted-analysis details. The appendix figure itself remains outstanding.
- Inspected Caniglia 2019 arXiv full text, including the explicit sequential positivity, consistency, sequential exchangeability and no-interference assumptions, 31 strategies, cloning/artificial censoring, counterfactual outcome and utilization models, resource constraint and results. The 2021 journal full text is located but line-by-line comparison is not complete.
- Inspected the complete Cole/Hudgens 2012 erratum text and PDF: it corrects notation for the weighted partial-likelihood contribution in the case-cohort and full-cohort expressions and states no consequences for results or simulations. The parent paper's PDF is located but not yet audited.
- No production protocol/code changes, paid calls, PR, merge or laptop/local storage.

## Key methodological distinctions emerging

1. **Treatment-confounder feedback:** conventional adjustment for time-varying confounders affected by prior treatment can block mediation and/or induce selection bias; the relevant choice depends on the target total effect and temporal structure, not simply the presence of repeated measures.
2. **Sequential positivity:** the requirement is conditional support at each time/history, not a generic statement that both treatment arms exist in the overall sample. Cole 2007's qualitative argument and observed weights are not equivalent to a full sequential-positivity diagnostic.
3. **Artificial censoring / cloning:** a threshold-strategy comparison can require multiple copies per individual, each censored at the first deviation from its assigned strategy; censoring weights address the selection induced by this process. This is not the same as ordinary loss-to-follow-up censoring.
4. **Estimand and strategy definition:** Cain's six-month initiation grace period, time zero at first CD4<500, strategy compatibility and the treatment-discontinuation rule are part of the intervention definition. Ignoring them can change the causal question.
5. **Resource constraints:** Caniglia's constraint is expected average events per person, with no interference/no competition; it is not a finite-capacity allocation or queueing model.

## Remaining work

1. Inspect the Cain Appendix 2 figure directly and reconcile its details with the text.
2. Finish Cole 2007 discussion/appendix and equation-level verification.
3. Audit Cole/Hudgens parent paper and erratum implications.
4. Compare Caniglia 2019 vs 2021 full text and supplements.
5. Audit Robins et al. 2000 and key g-method references; complete existing-work map.
6. Derive a narrow conditional trigger and negative controls only after source audit.
7. Build source-grounded paired benchmark and recover CI failures from GitHub Actions.

## Current status correction

The previous checkpoint's `current branch head` field was stale after concurrent GitHub checkpoint commits. The branch and its task lock remain aligned; this checkpoint is the authoritative update for the source-audit artifact and status. All work remained GitHub-hosted; no laptop storage or local worktree was used.

## Boundaries

No production HRP/Universal changes, no paid inference/provider spend, no merge, no publication, no PR until source audit and benchmark justify one, and no laptop/local storage.

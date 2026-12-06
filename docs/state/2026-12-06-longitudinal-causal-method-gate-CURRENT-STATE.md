# Longitudinal causal-method gate — current state

- Task: `askrigor-longitudinal-causal-method-gate-v1`
- Status: `INCOMPLETE — source audit tranche 1 saved; benchmark not started`
- Branch: `chat/longitudinal-causal-method-gate-20261206`
- Latest saved source-audit file: `docs/audits/2026-12-06-longitudinal-causal-method-source-audit.md`
- Plan: `docs/superpowers/plans/2026-12-06-longitudinal-causal-method-gate.md`
- Active lock: `tasks/ACTIVE-TASK.json`
- Workspace rule: GitHub only; do not use laptop storage or local worktrees.

## Owner outcome

Determine whether a conditional longitudinal causal-method gate improves detection and diagnosis without over-triggering compared with unchanged HRP.

## Verified progress this turn

- Re-read and verified the branch head, task lock, plan and checkpoint from GitHub. The active branch head before this update was `1631c736f2d93937b26cb711953f910040aa269c`.
- Corrected the source register: the exact Cole 2007 paper and Cain 2011 paper/Appendix 2 are now identified, not unresolved.
- Inspected the full Robins, Hernán & Brumback (2000) paper, including stabilized IPTW, treatment-confounder feedback, censoring weights, positivity limitations, robust variance, and Appendix 1 example.
- Inspected the full Cole et al. (2007) paper, including IPTC weight construction, fitted weight ranges, weight trimming, alternative model specification, dropout sensitivity analyses, left-censoring, assumptions, limitations and robust-variance appendix.
- Located Cain et al. (2011) full-text PMC record and inspected Appendix 2's target-trial emulation: replication across compatible threshold strategies, strategy-deviation artificial censoring, six-month grace periods, and weighted analysis.
- Inspected the full 2019 Caniglia Research Square preprint and located the 2021 journal version/PMC author manuscript. Confirmed its explicit no-interference, sequential positivity, consistency and sequential exchangeability assumptions; clone/censor weighting; and average per-person resource constraint. Line-by-line preprint-to-journal comparison remains unfinished.
- Inspected the Cole/Hudgens 2012 erratum. It corrects weighted partial-likelihood notation and explicitly states there were no consequences for results or simulations.
- Saved the source audit and revised plan to this GitHub branch; no protocol or application code changed.

## Emerging methodological conclusions

1. An MSM trigger must depend on the causal structure and estimand, not the mere presence of repeated observations or time-varying covariates.
2. Treatment-confounder feedback, strategy-deviation artificial censoring, ordinary loss to follow-up, positivity/weight instability, and estimand/consistency ambiguity are distinct diagnostic families.
3. Weight use alone is not a reliability certificate. Diagnostics include actual fitted weight distributions, overlap, truncation sensitivity, alternate model specifications, censoring sensitivity and robust variance.
4. A population-average resource cap is not equivalent to modelling actual competition for finite capacity when no-interference/no-competition is assumed.

## Not done

1. Complete the line-by-line Caniglia 2019-to-2021 version comparison.
2. Complete source-specific extraction of Cain 2011 main methods/results and cross-check the Cole/Hudgens erratum against its parent paper.
3. Finish the prior-work map, including g-formula, g-estimation, sequential trials and relevant positivity diagnostics.
4. Compare the full source-derived rule candidates against the current HRP to identify genuine uncovered behavior.
5. Reproduce the historical Gemini fixture/configuration, Reddit synthetic SSH and HTTP timeout failures using GitHub-hosted evidence.
6. Build/freeze positive and negative benchmark cases; run paired comparison against unchanged HRP.
7. Run exact-head GitHub Actions; only then consider a draft PR.

## Boundaries

No production HRP/Universal change, paid inference, merge, deployment, publication, or local/laptop storage. Current work is research/discovery on this branch only.

## Resume instruction

Read the active lock, plan and source audit from this branch. Continue with the Caniglia version comparison and Cain 2011 full methods extraction. Do not use laptop storage.

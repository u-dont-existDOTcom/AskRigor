# Longitudinal causal-method gate — current state

- Task: `askrigor-longitudinal-causal-method-gate-v1`
- Status: `INCOMPLETE — source audit underway`
- Branch: `chat/longitudinal-causal-method-gate-20261206`
- Current branch head before this checkpoint update: `1631c736f2d93937b26cb711953f910040aa269c`
- Base commit: `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
- Plan: `docs/superpowers/plans/2026-12-06-longitudinal-causal-method-gate.md`
- Source registry: `docs/state/2026-12-06-longitudinal-causal-method-gate-SOURCE-REGISTRY.json`
- Workspace rule: GitHub only; do not use laptop storage or local worktrees.

## Owner outcome

Determine whether a conditional longitudinal causal-method gate improves detection and diagnosis without over-triggering compared with unchanged HRP.

## Work completed this turn

- Reconciled the exact GitHub branch head, task lock, plan, and checkpoint.
- Corrected the source register: Cole 2007 and Cain 2011 are now exactly identified, not unresolved.
- Retrieved the complete Cole et al. 2007 paper PDF and inspected the article through the main results and sensitivity analyses.
- Retrieved the 2019 Caniglia arXiv full text and inspected the assumptions, strategy replication/artificial censoring, weighted dynamic MSM method, resource constraint, results, and limitations.
- Retrieved the indexed Cain 2011 main article text and verified sample sizes, target-trial-like threshold strategies, cloning/copying, artificial censoring, pooled logistic weights, truncation at 10, endpoints, effect estimates and stated residual-confounding limitation.
- Identified the 2019 Caniglia version as arXiv:1903.06488 and the 2021 journal version as DOI 10.1002/sim.9107. Full version-diff is not complete.
- No local files, local storage, local worktree or laptop were used. No production protocol or code changes, paid calls, PR or merge.

## Main findings so far

- Cole 2007 reports stabilized IPTC weights from 0.03 to 48 (1st/99th percentiles 0.19/4.03), qualitative positivity reasoning, and explicit sensitivity analyses for weight trimming and dropout. The main estimate is highly sensitive to extreme dropout assumptions.
- Cain 2011 uses a cloning/replication plus artificial-censoring design to compare CD4 thresholds; Appendix 2 is still required to fully audit the algorithm.
- Caniglia 2019 explicitly states sequential positivity, consistency, sequential exchangeability and no interference. Its resource cap is on average per-person use and explicitly assumes no competition between individuals, so it is not a true finite-capacity allocation model.
- Existing HRP already includes target-trial/time-zero alignment, causal inference and study-method reliability controls. A new gate still needs a demonstrated residual detection gap.

## Remaining work

1. Cain 2011 Appendix 2.
2. Complete Cole 2007 discussion/appendix and detailed weight-formula verification.
3. Cole/Hudgens 2012 erratum and parent paper.
4. Caniglia 2019 vs 2021 full version comparison and supplements.
5. Robins et al. 2000 and core g-method primary-source audit.
6. Existing-work map, conditional trigger rubric, negative controls, paired benchmark.
7. GitHub Actions test/CI recovery and exact-head verification.

## Boundaries

No production HRP/Universal changes, no paid inference/provider spend, no merge, no publication, no PR until the source audit and benchmark justify one, and no laptop/local storage.

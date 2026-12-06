# Hernán et al. (2024/2025): structural causes of immortal-time bias audit

**Exact source:** Miguel A. Hernán, Jonathan A. C. Sterne, Julian P. T. Higgins, Ian Shrier, Sonia Hernández-Díaz. “A Structural Description of Biases That Generate Immortal Time.” *Epidemiology* 36(1):107–114 (2025; first published online 4 November 2024). DOI [10.1097/EDE.0000000000001808](https://doi.org/10.1097/EDE.0000000000001808); PMID 39494894; PMCID PMC11598638.

**Access:** Full PMC author-manuscript text inspected, including both bias mechanisms, causal diagrams, analytic alternatives and discussion.

## Central distinction

The paper separates two mechanisms that can produce immortal time:

1. **Selection:** eligibility is applied after assignment/start of follow-up, and people are selected based on surviving or remaining event-free after assignment.
2. **Misclassification:** treatment strategies that are indistinguishable at time zero are assigned using treatment or outcome information observed after time zero. People must survive long enough to satisfy the post-baseline definition of the treated strategy.

The term “immortal time bias” can obscure the actual cause: selection or misclassification. The causal question must be specified as a target trial before deciding which correction applies.

## Design and analytic remedies

- Synchronize eligibility, treatment-strategy assignment and follow-up start at time zero.
- When strategies are indistinguishable at baseline (e.g., strategies with a grace period), clone each person into every strategy compatible with their observed history at baseline; assign each clone to one strategy and censor it when its observed course deviates from that strategy.
- Because clone-specific censoring can induce selection, inverse-probability weighting is generally required. Variance estimation must account for multiple clones from the same individual (e.g., bootstrap).
- Randomly assigning each person to one compatible strategy is an alternative, but cloning retains all outcome events compatible with the strategies and can yield greater precision.
- A plug-in g-formula is another approach, requiring estimation of iterated conditional expectations or the joint distribution of treatment, outcome and time-varying confounders.
- Landmark analysis that merely moves time zero without repairing eligibility/assignment mismatch changes the question and may convert one emulation failure into another.
- Person-time allocation can avoid one form of immortal-time misclassification but does not generally recover correct risks from time zero and may require implausible constant-hazard-ratio assumptions.

## Assignment estimand versus per-protocol estimand

The paper explicitly distinguishes effects of assignment to treatment strategies from effects of adherence to those strategies. For assignment effects, baseline confounding adjustment may be sufficient under the stated assumptions. For per-protocol effects, further adjustment for time-varying confounders is required. This is an important boundary: clone/censor/weight methods for strategy assignment do not automatically answer every adherence estimand.

## Gate-relevant lesson

The audit should identify whether the bias is caused by post-assignment selection or post-eligibility strategy misclassification, state the target trial's time zero and strategy definitions, and inspect whether cloning/censoring/weighting or another method actually repairs the relevant mechanism. It should not label every delayed treatment initiation as immortal-time bias or demand clone-censor-weighting when strategies are already distinguishable at baseline.

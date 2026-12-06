# Source audit: Robins, Hernán & Brumback (2000) — foundational MSM theory

## Identity and source distinction

James M. Robins, Miguel A. Hernán, and Babette Brumback. “Marginal Structural Models and Causal Inference in Epidemiology.” *Epidemiology* 11(5):550–560 (September 2000). DOI: 10.1097/00001648-200009000-00011. PMID: 10955408.

Primary full text: https://www.stat.ubc.ca/~john/papers/RobinsEpi2000.pdf
Publisher record: https://doi.org/10.1097/00001648-200009000-00011

This is the foundational methods paper, distinct from the companion applied article “Marginal Structural Models to Estimate the Causal Effect of Zidovudine on the Survival of HIV-Positive Men,” DOI 10.1097/00001648-200009000-00012. The two must remain separate source records. The companion article's application audit is recorded at docs/audits/2026-12-06-hernan-2000-zidovudine-survival-application-audit.md.

## Scope inspected

The complete 11-page author-hosted PDF was opened and text inspected across the article, including the definition and causal rationale for MSMs, IPTW construction, stabilized weights, time-dependent treatments, treatment/censoring weights, limitations, effect modification, and Appendix 2's explicit positivity-failure example.

## Core causal structure

The paper identifies the specific treatment-confounder feedback pattern in which:
1. A time-dependent covariate predicts the outcome and subsequent treatment; and
2. Past treatment predicts the later level of that covariate.

The motivating example is CD4 count: it predicts survival and later zidovudine initiation, while prior zidovudine changes subsequent CD4. In this structure, ordinary time-dependent regression adjustment can be biased whether or not the evolving confounder is included in the outcome model, because conditioning on a treatment-affected confounder can block part of the treatment effect and induce bias.

This is not a claim that all repeated measures, time-varying covariates, or longitudinal outcomes require MSMs. The two-part causal feedback structure and target causal contrast are the relevant triggers.

## Estimand and model distinction

The paper defines marginal structural models in terms of counterfactual outcomes under specified exposure histories. They model the marginal distribution of those counterfactual outcomes in the source population, rather than conditional associations in the observed data.

The paper distinguishes MSM/IPTW from structural nested models (SNMs)/g-estimation. It also discusses parametric g-computation as a related alternative. These methods are not interchangeable defaults: selection depends on the target intervention, assumptions, positivity, and whether the required effect modification or dynamic strategy can be represented.

## Weight construction

For time-varying treatment, the paper constructs inverse-probability-of-treatment weights as products over time of probabilities of the observed treatment conditional on prior treatment history, divided by probabilities conditional on both prior treatment and measured covariate history. Stabilized weights replace the numerator with probabilities conditional on baseline covariates and prior treatment history.

The authors explain that stabilized weights can reduce variance for nonsaturated MSMs, but stabilization does not itself establish positivity, correct model specification, or adequate support. For continuous treatment, the corresponding weights use conditional and marginal exposure densities; the paper warns that unstabilized continuous-treatment weights can have infinite variance.

The paper recommends robust/sandwich variance rather than ordinary model-based variance for the weighted analysis.

## Censoring

Loss to follow-up is handled by treating censoring as another time-varying treatment. The treatment and censoring weight components are multiplied. Identification requires no unmeasured confounders for both treatment and censoring given the measured covariate history. The paper describes pooled logistic models for the treatment and censoring probabilities.

This supports a gate distinction between treatment-confounder feedback and informative censoring: censoring may require its own weighting component, but its presence alone does not establish treatment-confounder feedback.

## Positivity and method limitations

The paper explicitly warns against MSM/IPTW where, at a time and covariate level, everyone is certain to receive the same treatment. Appendix 2 constructs a positivity-violation example in which the relevant treatment probability is zero and the weighted causal contrast cannot be recovered from the observed data.

The paper also states that MSMs cannot model interaction of treatment with a time-varying covariate measured after baseline; structural nested models are indicated for that purpose. It notes that MSMs are less useful for certain dynamic treatment plans based on evolving covariate history. A gate must therefore avoid an automatic “feedback present → use MSM” rule.

## Gate-relevant positive and negative cases

Positive:
- Detect the two-part feedback structure rather than treating any time-varying covariate as sufficient.
- Distinguish a marginal total effect under a treatment history from a conditional association after conventional adjustment.
- Require the time ordering and covariate history used in treatment and censoring models to be explicit.
- Check support/positivity at relevant histories, not just overall treatment prevalence.
- Require appropriate robust variance for weighted estimation.

Negative / anti-overtrigger:
- Do not trigger MSM solely because outcomes are measured repeatedly.
- Do not assume every time-varying confounder is affected by prior treatment.
- Do not equate stabilization with positivity or a successful diagnostic.
- Do not assume MSMs are the only valid method for time-varying confounding.
- Do not use a standard MSM as if it automatically handled treatment interaction with post-baseline time-varying covariates or every dynamic treatment rule.

## Audit limits

This is a source-specific methodological audit, not an independent proof of the assumptions in any applied dataset, a performance validation of MSMs, or a validation of the proposed AskRigor gate. The author-hosted PDF is the complete article copy inspected; no separate supplementary file was identified in the article record. The companion zidovudine application is separately audited.

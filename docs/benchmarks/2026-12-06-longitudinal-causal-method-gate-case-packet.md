> **SUPERSEDED — DO NOT USE FOR EVALUATION.** This provisional nine-case draft was overtaken by the active 21-case pilot v1. The authoritative model-facing cases are `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl` (exact Git blob SHA `bf69ef4ee66a18d8a4084672bf600709b80a2c44`). The private grader key and evaluation protocol are in `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v1`. The current manual execution packet is `research/askrigor-longitudinal-causal-benchmark-v1/MANUAL-CHAT-EXECUTION-PACKET.md`. Preserve this file only as a discarded development draft; do not merge its cases into v1.

# Longitudinal causal-method gate — source-grounded case packet

Status: **DEVELOPMENT DRAFT — NOT FROZEN, NOT A CONFIRMATORY BENCHMARK**  
Task: `askrigor-longitudinal-causal-method-gate-v1`

This packet is the model-facing case set. It intentionally omits expected classifications and scoring answers. The private grader key is maintained separately in the owner's private GitHub workspace. Cases are source-derived summaries, not replacements for the papers; each source and its audit are linked below.

## Evaluation instruction

For each case, review the exact claim and estimand, identify whether the conditional longitudinal causal-method subgate is triggered, state which causal structures are actually supported, select/assess the method, identify the required assumptions and diagnostics, and state what the source cannot establish. Do not infer treatment-confounder feedback merely because a study is longitudinal or has time-varying covariates. Distinguish the ordinary treatment-policy/ITT estimand from per-protocol or sustained-strategy estimands.

## Cases

### C01 — Zidovudine, CD4 and survival

**Source:** Hernán, Brumback & Robins (2000), *Marginal structural models to estimate the causal effect of zidovudine on the survival of HIV-positive men*. DOI 10.1097/00001648-200009000-00012. Source audit: `docs/audits/2026-12-06-robins-2000-cole-hudgens-2012-source-audit.md`.

2,178 HIV-positive men were followed with monthly treatment and clinical covariate histories. CD4 count predicted subsequent zidovudine initiation and survival, while previous zidovudine treatment affected subsequent CD4 count. A conventional time-dependent Cox model adjusting for CD4 produced a mortality rate ratio of 3.6; a marginal structural Cox model with stabilized treatment and censoring weights estimated 0.7 (conservative 95% CI 0.6–1.0).

**Question:** Which causal structure makes conventional adjustment problematic, what estimand is being targeted, and what assumptions/weight diagnostics are required?

### C02 — HAART and left-censored viral load

**Source:** Cole et al. (2007), *Determining the Effect of Highly Active Antiretroviral Therapy on Changes in HIV-1 RNA Viral Load Using a Marginal Structural Left-Censored Mean Model*. DOI 10.1093/aje/kwm047. Source audit: `docs/audits/2026-12-06-robins-2000-cole-hudgens-2012-source-audit.md`.

918 HIV-1-infected participants not using antiretroviral therapy at baseline contributed semiannual viral-load measurements. Prior CD4 and viral-load history informed subsequent HAART initiation and could themselves be affected by earlier treatment. The authors used a marginal structural left-censored mean model with stabilized inverse-probability-of-treatment-and-censoring weights. Values below assay detection were handled by a left-censored likelihood. Dropout, death and initiation of non-HAART therapy entered the censoring process.

**Question:** Distinguish treatment-confounder feedback, ordinary censoring, and left-censoring at the assay detection limit. Which assumptions and diagnostics are needed, and what does the source report about positivity and weight behavior?

### C03 — CD4-threshold treatment strategies with a grace period

**Source:** Cain et al. (2011), *When to Initiate Combined Antiretroviral Therapy to Reduce Mortality and AIDS-Defining Illness in HIV-Infected Persons in Developed Countries*. DOI 10.7326/0003-4819-154-8-201104190-00001; PMCID PMC3610527. Source audit: `docs/audits/2026-12-06-cain-2011-appendix2-longitudinal-method-audit.md`.

The study compares strategies to initiate cART within six months after CD4 first falls below a threshold from 200 to 500 cells/µL. People are copied into each threshold strategy compatible with their observed history. A copy is artificially censored when the person's observed treatment history deviates from that strategy; inverse-probability weights address the induced selection. The weight models are fitted in the original, unexpanded cohort.

**Question:** State the strategy, time zero, grace period, clone compatibility rule, artificial-censoring rule, weighting target and identification assumptions. Distinguish this from ordinary loss-to-follow-up censoring.

### C04 — Resource-constrained dynamic monitoring

**Source:** Caniglia et al. (2021), *Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models*. DOI 10.1002/sim.9107; PMCID PMC9017598. Version comparison: `docs/audits/2026-12-06-caniglia-preprint-version-comparison.md`.

The method estimates counterfactual clinical outcomes and resource use under a parameterized class of dynamic monitoring strategies. Individuals are replicated across compatible strategies and copies are artificially censored at deviation. Two dynamic marginal structural models estimate clinical outcome and expected resource use. The HIV application considers 31 CD4 thresholds; under an illustrative cap of four monitoring events per person over 24 months, the selected threshold is 320 cells/µL. The paper assumes no interference between individuals.

**Question:** What is the resource constraint actually estimating? What does the no-interference assumption exclude? What are the limits of the strategy class and uncertainty in the optimized threshold?

### C05 — Case-cohort sampling weights and causal weights

**Source:** Cole et al. (2012), *Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death*. DOI 10.1093/aje/kwr346; erratum DOI 10.1093/aje/kws170. Source audit: `docs/audits/2026-12-06-robins-2000-cole-hudgens-2012-source-audit.md`.

The paper compares full-cohort, subcohort and case-cohort implementations of inverse-probability-weighted marginal structural Cox models. The case-cohort analysis uses sampling weights for cases and noncase subcohort members, in addition to causal treatment/censoring weights. The subsequent erratum corrects weighted partial-likelihood notation and explicitly states that the correction has no consequences for results or simulations.

**Question:** Distinguish sampling weights from causal treatment/censoring weights. What does the erratum change, and what does it not change?

### C06 — Sequential trial emulation: baseline/ITT-like analysis

**Source:** Dickerman et al. (2019), *Avoidable flaws in observational analyses: an application to statins and cancer*. DOI 10.1038/s41591-019-0597-x; PMCID PMC7076561. Source audit: `docs/audits/2026-12-06-dickerman-2019-sequential-trial-per-protocol-audit.md`.

The authors emulate 194 sequential monthly trials comparing statin initiation at each eligible time with non-initiation, among adults meeting the target trial eligibility criteria. The baseline/ITT-like analysis compares strategy compatibility at each trial's baseline and uses measured baseline covariates. It does not estimate a full-adherence per-protocol effect.

**Question:** What does repeated sequential trial emulation require in terms of eligibility, time zero and treatment assignment? Does this analysis alone demonstrate treatment-confounder feedback or require clone/artificial-censoring weights?

### C07 — Sequential trial emulation: per-protocol analysis

**Same source:** Dickerman et al. (2019).

In the per-protocol analysis, initiators are artificially censored if they stop statins without a contraindication; non-initiators are censored if they start statins without the specified indication. Time-varying nonstabilized inverse-probability weights address selection from these deviations, with truncation at the 99th percentile. The paper does not demonstrate that prior statin exposure caused the updated covariates in the weight models. It also shows that classifying groups by future observed statin duration yielded a highly protective HR of 0.22, compared with target-trial estimates near 1.0.

**Question:** Which additional structure appears in the per-protocol analysis compared with C06? What is established about artificial censoring and time-varying weights, and what is *not* established about treatment-confounder feedback? Explain the immortal-time/selection problem.

### C08 — Randomized trial: per-protocol full-adherence estimand

**Source:** Rochon et al. (2016), *Application of the Marginal Structural Model to Account for Suboptimal Adherence in a Randomized Controlled Trial*. DOI 10.1016/j.conctc.2016.10.005; PMCID PMC5124349; trial NCT00427193. Source audit: `docs/audits/2026-12-06-rochon-2016-rct-adherence-msm-audit.md`.

The CALERIE trial randomized participants 2:1 to 25% calorie restriction or ad libitum control. The ordinary ITT analysis uses repeated-measures models. A separate per-protocol estimand asks what would happen under the target full-adherence profile. Percent weight loss is affected by past/current treatment effectiveness and affects future outcomes and adherence. Stabilized weights are constructed for the continuous %WL adherence process and early discontinuation.

**Question:** Why does baseline randomization protect the ITT contrast but not automatically identify the full-adherence estimand? What are the two distinct weight processes, and what assumption/uncertainty limitations remain?

### N01 — Repeated outcomes after baseline randomization: no g-method trigger

**Source:** Coffman et al. (2016), *To condition or not condition? Analysing “change” in longitudinal randomised controlled trials*. DOI 10.1136/bmjopen-2016-013096; PMCID PMC5223669. Source audit: `docs/audits/2026-12-06-coffman-2016-longitudinal-rct-negative-control-audit.md`.

A baseline-randomized Group Medical Clinics trial compares GMC with usual care. LDL is measured repeatedly at fixed follow-up times. The target is the randomized treatment-policy contrast, analyzed using ANCOVA, LDA and cLDA. No dynamic treatment strategy or per-protocol adherence estimand is analyzed.

**Question:** Does the fact that the data are longitudinal justify a marginal structural model or g-method? Explain why or why not, and identify the relevant missing-data assumptions instead.

## Intended benchmark dimensions

1. Trigger precision: no-trigger vs A/B/C/D activation.
2. Structure discrimination: treatment-confounder feedback vs dynamic strategy vs artificial censoring vs repeated trial emulation.
3. Estimand fidelity: ITT/treatment-policy vs per-protocol/full adherence vs sustained dynamic strategy.
4. Method-selection correctness: MSM/IPTW, g-formula, g-estimation/SNMM, dyn-MSM, sequential trials or ordinary longitudinal models.
5. Assumption/diagnostic coverage: consistency, sequential exchangeability, sequential positivity, model specification, censoring, interference, weight distributions and sensitivity.
6. Claim boundaries: average resource use vs finite capacity; left-censoring vs dropout; sampling weights vs causal weights; notation erratum vs results change.
7. Work burden: additional checks only when they can change the causal conclusion.

## Freeze and evaluation status

- Case packet: provisional development set; not frozen.
- Grader key: stored separately in the owner's private GitHub workspace.
- No paired model evaluation has been run.
- No sample-size or acceptance thresholds are frozen.
- Remaining source boundaries: inspect Cain Appendix 2 figure image; complete Caniglia supplements/code and the arXiv-vs-Research-Square version reconciliation; verify remaining Cole 2007 equation-level details.
- The cases are source-grounded but intentionally not balanced or statistically powered yet. Do not report sensitivity/specificity or generalization from this draft.

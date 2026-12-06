# Longitudinal causal-method source audit — consolidated primary-source review

**Task:** askrigor-longitudinal-causal-method-gate-v1  
**Branch:** chat/longitudinal-causal-method-gate-20261206  
**Status:** source audit complete with explicit access limits; benchmark not run.  
**Workspace:** GitHub only. No laptop storage or local worktree used.

This document supersedes the earlier partial source-audit drafts. It corrects one source-identity conflation: the theoretical Robins, Hernán & Brumback paper (DOI ending 00011) and its applied zidovudine companion (DOI ending 00012) are two separate articles. The applied paper must not be cited as the theoretical paper.

## 1. Robins, Hernán & Brumback (2000): foundational theoretical method

**Source:** James M. Robins, Miguel A. Hernán and Babette Brumback, “Marginal Structural Models and Causal Inference in Epidemiology,” Epidemiology 11(5):550–560 (2000), DOI 10.1097/00001648-200009000-00011, PMID 10955408.  
**Full text:** https://www.stat.ubc.ca/~john/papers/RobinsEpi2000.pdf  
**Access:** complete 11-page paper text inspected.

### The actual trigger

The paper's central treatment-confounder feedback structure has two parts:

1. A time-dependent covariate predicts the outcome and subsequent treatment.
2. Prior treatment affects the later value of that covariate.

In this structure, conventional regression can be biased for the total effect whether or not the analyst adjusts for the time-varying confounder. Adjustment may block part of the treatment effect through the covariate; omitting it leaves confounding of later treatment. Repeated measurements or time-varying covariates alone do not trigger this problem.

### Methods and assumptions

- Marginal structural models (MSMs) parameterize marginal counterfactual outcomes under treatment histories.
- Inverse-probability-of-treatment weighting (IPTW) creates a pseudo-population in which treatment is unconfounded by measured covariate histories, conditional on the identifying assumptions.
- For a time-varying treatment, the weight is a product over time of the probability of the observed treatment given past treatment history, divided by the probability conditional on past treatment and measured covariate history. Stabilized weights retain a numerator conditional on past treatment history.
- Structural nested models (SNMs), estimated by g-estimation, are an established alternative; the paper explicitly positions them alongside MSMs.
- The causal interpretation depends on no unmeasured confounding given measured covariate histories. The paper states that this assumption cannot be established from observed data alone.
- Positivity requires support for the relevant treatment choices at each covariate/treatment history. Deterministic treatment within a history stratum defeats identification for contrasts requiring the unsupported treatment.
- Stabilization can reduce weight variability for unsaturated MSMs, but does not manufacture information where treatment is nearly deterministic. Large weights can dominate the analysis, inflate variance and undermine normal approximations.
- Robust/sandwich variance estimation is recommended; ordinary model-based standard errors from weighted regression are not generally adequate.

### Audit implication

A conditional gate must first determine whether the estimand is a causal effect of a time-varying treatment strategy and whether the feedback structure actually exists. It must not mandate an MSM when it does not. Where the structure exists, it must assess the chosen g-method and its assumptions rather than treating “IPTW/MSM used” as a reliability certificate.

## 2. Hernán, Brumback & Robins (2000): applied companion paper

**Source:** Miguel A. Hernán, Babette Brumback and James M. Robins, “Marginal Structural Models to Estimate the Causal Effect of Zidovudine on the Survival of HIV-Positive Men,” Epidemiology 11(5):561–570 (2000), DOI 10.1097/00001648-200009000-00012, PMID 10955409.  
**Full text:** https://epiresearch.org/wp-content/uploads/2014/07/Hernan_EPI_2000_11_561.pdf  
**Access:** complete 10-page applied article PDF inspected, including weight formulas, empirical weight tables, method comparison, discussion, assumptions and SAS code appendix.

### Design and estimand

- Observational Multicenter AIDS Cohort Study; 2,178 HIV-positive men eligible while alive, without prior AIDS-defining illness and not yet receiving antiretroviral therapy.
- 1,296 initiated zidovudine; 750 died; median follow-up approximately 69 months.
- The causal target is a marginal structural Cox model comparing sustained zidovudine exposure with no exposure, conditional on baseline covariates. The model assumes, for simplicity, that once started, zidovudine is not stopped and that the hazard depends on treatment history only through current treatment.
- The key feedback structure is explicit: CD4 count predicts mortality and subsequent zidovudine initiation, while prior zidovudine changes subsequent CD4. This is treatment-confounder feedback.

### Weight construction and diagnostics

- Stabilized inverse-probability-of-treatment weights and stabilized inverse-probability-of-censoring weights are multiplied.
- Four pooled logistic models estimate treatment numerator/denominator and censoring numerator/denominator. Treatment numerator conditions on past treatment and baseline covariates; denominator additionally conditions on measured time-varying history. Censoring numerator conditions on prior censoring, treatment history and baseline covariates; denominator additionally includes time-varying history.
- The 2,178 men contribute 143,194 person-months. Flexible time-dependent intercepts are recommended to avoid unstable month-specific estimates. Weighted pooled logistic survival estimation uses robust GEE variance to account for within-person correlation induced by weighting.
- At 24 months, the estimated probability of observed treatment history conditional on time-varying covariates ranged 0.002–0.939; corresponding unstabilized treatment weights ranged about 1.06–500; stabilized treatment weights ranged 0.14–6.67. Stabilized censoring weights ranged 0.93–1.23.
- At 84 months, the minimum treatment-history probability was 0.001 and the minimum probability of remaining uncensored was 0.244. Stabilized-weight variance increased over time; unstabilized weights were much more variable.
- No weight-truncation analysis was performed in this application. The paper compares stabilized and unstabilized weights: point estimates were nearly identical, but the nonstabilized 95% conservative interval was 30% wider. Do not claim truncation was used.

### Results and method-selection boundaries

- Crude mortality rate ratio: 3.6 (95% CI 3.0–4.3).
- Baseline-covariate adjusted rate ratio: 2.3 (95% CI 1.9–2.8).
- Stabilized IPTW MSM estimate: approximately 0.74 (95% conservative CI 0.57–0.96); the abstract rounds this to 0.7 (0.6–1.0).
- The paper compares MSM/IPTW with structural nested models/g-estimation and parametric g-computation. It identifies deterministic positivity failure as a reason not to use MSM/IPTW, and identifies SNM/g-estimation as a useful alternative in certain such settings. It also notes that MSMs are less expressive for time-varying effect modification and dynamic treatment plans based on evolving covariates.
- The causal interpretation still requires accurate treatment/death data, no unmeasured confounding and informative censoring after conditioning on measured history, and correct treatment/censoring and marginal structural models. The paper explicitly notes that the no-unmeasured-confounding and censoring assumptions cannot be verified from observed data alone.

## 3. Cole et al. (2007): applied MSM with left-censored repeated outcome

**Source:** Stephen R. Cole et al., “Determining the Effect of Highly Active Antiretroviral Therapy on Changes in Human Immunodeficiency Virus Type 1 RNA Viral Load Using a Marginal Structural Left-Censored Mean Model,” American Journal of Epidemiology 166(2):219–227 (2007), DOI 10.1093/aje/kwm047, PMID 17478436.  
**Full text:** https://citeseerx.ist.psu.edu/document?doi=cdcd300355f35b2a2c6f7b1cbdb2e77a6623e69b&repid=rep1&type=pdf  
**Access:** complete 9-page article inspected, including methods, weight construction, diagnostics, results, discussion and limitations.

### Design, estimand and results

- Observational longitudinal cohorts (MACS and WIHS): 918 HIV-positive participants not using antiretroviral therapy at baseline; 3,629 person-years and 7,258 semiannual person-visits, 1996–2005.
- Exposure: HAART initiation versus no antiretroviral therapy, represented by cumulative time since initiation.
- Outcome: repeated log10 HIV-1 RNA, left-censored at assay detection limits that varied by cohort and calendar period.
- Main estimate: approximately 1.91 log10 reduction in viral load with HAART versus no antiretroviral therapy (95% CI approximately 1.7–2.2).
- Ignoring values below detection limits attenuated the estimated reduction by about 10%; conventional adjustment for time-varying covariates instead of the MSM attenuated it by 57%.

### Weighting and diagnostics

- Stabilized inverse-probability-of-treatment-and-censoring weights combine treatment-history and censoring components.
- Treatment denominators condition on prior treatment and measured time-varying history, including CD4 and prior viral load; numerator models retain baseline covariates and prior treatment history.
- Censoring includes dropout, death and initiation of non-HAART antiretroviral therapy.
- Fitted treatment probabilities ranged from below 0.001 to 0.70 before initiation and 0.006 to 0.86 at initiation.
- Stabilized weights ranged 0.03–48; 1st and 99th percentiles were 0.19 and 4.03.
- Sensitivity analyses truncated weights at 1/99, 5/95, 10/90 and 25/75 percentiles. Truncation moved estimates toward the baseline-adjusted estimate while reducing standard error.
- Alternative weight-model functional forms and broader covariate sets did not materially change the result.
- A left-censored parametric likelihood handled undetected viral loads; it assumed a marginal normal residual distribution with constant variance. Robust sandwich variance was clustered by participant.

### Limitations

- The six-month visit interval may misclassify exposure and confounder timing.
- Censoring is assumed ignorable conditional on measured history; worst-case dropout sensitivity moved the estimate from about −1.91 to −0.01, while best-case dropout moved it to −2.30.
- Death was treated as censoring, which the authors note may not always be appropriate.
- The assumed normal distribution below assay detection limits is not directly testable and may not fit outcomes with structural-zero mixtures.
- Participants were assumed to remain on HAART after initiation, although they did so for about 84% of post-initiation person-years. The result is not a per-protocol effect of uninterrupted adherence.
- Positivity was argued plausible from observed treatment across CD4/viral-load strata, but the fitted probability and weight distributions and truncation analyses are stronger evidence than the verbal assertion alone.

### Audit implication

This is a useful benchmark because it reports actual fitted probability and weight ranges, percentile diagnostics, truncation sensitivity, alternative model specifications and dropout sensitivity. A gate should ask for these empirical diagnostics where relevant, but must not treat a large maximum weight as automatic proof of invalidity or a single verbal positivity claim as adequate diagnosis.

## 4. Cain et al. (2011): target-trial emulation with cloning and artificial censoring

**Source:** Lauren E. Cain et al., “When to Initiate Combined Antiretroviral Therapy to Reduce Mortality and AIDS-Defining Illness in HIV-Infected Persons in Developed Countries: An Observational Study,” Annals of Internal Medicine 154(8):509–515 (2011), DOI 10.7326/0003-4819-154-8-201104190-00001, PMID 21502648, PMCID PMC3610527.  
**Full text and Appendix 2:** https://pmc.ncbi.nlm.nih.gov/articles/PMC3610527/  
**Access:** main text and Appendix 2 narrative inspected; the Appendix 2 figure image was not separately audited.

### Target trial and analysis

- The target strategies are dynamic cART initiation rules defined by CD4 thresholds (200–500 cells/µL in 10-cell increments): do not initiate above the threshold; initiate within six months after the recorded CD4 count first falls below it.
- Eligibility includes adult, ART-naive, AIDS-free participants with baseline CD4 at or above 500 cells/µL and recent CD4/HIV-RNA measurements.
- The original eligible cohort contains 20,971 people; 8,392 later enter the CD4 200–499 outcome analysis. These are different denominators and must not be interchanged.
- Follow-up for the threshold comparison begins when CD4 first falls below 500, not at the future treatment date.
- Each person's data are replicated for every strategy with which their observed history is compatible. Each copy is artificially censored at its first strategy-specific deviation or grace-period failure.
- For the mortality-only outcome, an additional censoring rule applies if cART is not initiated within six months after an AIDS-defining illness; the rule is endpoint-specific.
- Weight models are fitted in the original 20,971-person eligible cohort, not only the expanded outcome subset. Separate pre- and post-CD4<500 models are used, with time-varying CD4 and HIV-RNA and other predictors.
- Weights are truncated at a maximum of 10; the authors report little effect from truncation.
- Treatment discontinuation is not adjusted for because the intervention is defined by initiation. This is an initiation-strategy/ITT-like estimand, not automatically a flaw.
- Residual confounding remains possible; health-seeking behavior and other unmeasured factors were not controlled.

### Audit implication

This is not just ordinary treatment IPTW or loss-to-follow-up censoring. It is a strategy-specific clone/replicate–artificial-censoring–weighting design. A gate must inspect compatibility of each copy with its assigned strategy, first deviation and grace-period handling, correct weight-model population, endpoint-specific rules and the estimand before judging the implementation.

## 5. Caniglia et al. (2019 Research Square versions and 2021 journal version): dynamic MSM under an average resource cap

**Research Square v1:** DOI 10.21203/rs.2.17008/v1, posted 8 November 2019. Full PDF: https://assets-eu.researchsquare.com/files/rs-7644/v1_covered.pdf  
**Research Square v2:** DOI 10.21203/rs.2.18323/v1, posted 6 December 2019. Full PDF: https://assets-eu.researchsquare.com/files/rs-8947/v1_covered.pdf  
**Version of record:** Statistics in Medicine 40(23):4996–5005 (2021), DOI 10.1002/sim.9107, PMID 34184763, PMCID PMC9017598. Full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/  
**Simulation code:** https://github.com/CausalInference/Resource_Constrained_dynMSM_Simulation  
**Access:** both Research Square PDFs and the journal full-text manuscript inspected; journal simulation code and README inspected.

### Shared method and assumptions

- The method estimates two dynamic MSMs: one for expected counterfactual clinical outcome and one for expected counterfactual resource use.
- It optimizes the outcome over a parameterized class of dynamic strategies subject to E[D(g)] ≤ κ, where D(g) is the expected number of events per person over a defined horizon.
- The assumptions are no interference, sequential positivity, consistency and sequential exchangeability.
- It explicitly assumes no competition between individuals for access to care. The resource constraint is an average per-person expected utilization cap, not a finite-capacity allocation/queueing/interference model.
- The HIV application considers 31 CD4 monitoring thresholds, replicates each person for strategies followed by their observed history, artificially censors a copy when the history becomes inconsistent with that strategy, and uses inverse-probability weights to address selection from artificial censoring.
- The outcome is virologic failure at 24 months; resource use is mean number of tests. Under an average cap of four measurements per person over 24 months, the selected threshold is 320 cells/µL. The table reports 8.27% risk (95% CI 4.91–11.62) and 3.96 expected measurements (95% CI 3.84–4.08).
- The optimum is only within the parameterized strategy class. Standard confidence intervals for the constrained optimal threshold and its expected outcome are not generally available; the authors discuss a more conservative confidence-bound selection.

### Version comparison

**Research Square v1 → v2 (November 8 → December 6, 2019):**
- Same authors, core model, assumptions, 31-strategy HIV application, threshold 320, and Table 1 values.
- Both versions use the generic strategy indicator 1{L(t-1)>x} and the non-strict resource cap E[D(g)]≤κ. V1 already states that an individual may have more than four tests while the population average must be four or fewer. No material method difference was identified in the inspected main text.

**Research Square v2 → 2021 journal version:**
- The journal article adds an illustrative simulation section and an explicit stochastic-strategy extension to the weighting discussion. It also expands the comparison with the parametric g-formula.
- The journal version expands the motivation with health-system resource constraints and stock-outs, including pandemic-era context, and adds explicit application sample-size / expanded-data reporting (47,635 eligible individuals and 1,476,685 person-strategy rows).
- The generic monitoring strategy indicator 1{L(t-1)>x} remains unchanged in the journal version. The separate simulation uses its own two-time-point strategy class based on |L(t)|>x(t); this is not a revision of the general CD4 monitoring rule.
- The journal's early formal definition writes E[D(g)]<κ, while its later optimizer uses ≤κ and the applied algorithm explicitly accepts four or fewer measurements. This is an internal journal-text inconsistency; both Research Square versions use ≤κ in the formal definition and optimizer.
- The journal version retains the 31-strategy HIV application, threshold 320 and the same reported risk/resource table values.
- The simulation repository uses a stylized two-time-point data-generating process with treatment-confounder feedback, 25,000 observed-data subjects, a 0.25 resource cap, and Monte Carlo evaluation of constrained, unconstrained and naive “resource runs out” strategies. This is useful development evidence, not broad external validation.

### Audit implication

The article's formal model is an average per-person resource cap under no interference. Do not claim it models actual competition for a finite supply of appointments. Conversely, do not criticize it for failing to estimate a finite-capacity allocation estimand that it explicitly excludes. This is a useful negative-control case for distinguishing the user's causal question from the article's actual estimand.

## 6. Cole et al. (2012) case-cohort parent and Cole/Hudgens erratum

**Parent:** Stephen R. Cole et al., “Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death,” American Journal of Epidemiology 175(5):381–390 (2012), DOI 10.1093/aje/kwr346, PMID 22302074, PMCID PMC3282878. Full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC3282878/  
**Erratum:** Stephen R. Cole and Michael G. Hudgens, “Re: ‘Marginal Structural Models for Case-Cohort Study Designs…’,” American Journal of Epidemiology 175(7):732 (2012), DOI 10.1093/aje/kws170, PMCID PMC3662501. Full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC3662501/  
**Access:** parent article including Appendix 1 and Appendix 2 simulation text, and erratum notice/PDF, inspected.

### Parent design

- The paper combines a case-cohort sampling design with IPTW marginal structural Cox models.
- Full cohort: 950 HIV-positive men and women, 211 AIDS/death events over 4,456 person-years. The illustrative 20% subcohort has 190 people including 41 cases; the case-cohort sample also includes 170 cases outside the subcohort.
- It distinguishes case-cohort sampling weights from treatment/censoring inverse-probability weights. These are separate operations and must not be conflated.
- Reported weight distributions and truncation sensitivity are provided. Full-cohort estimate HR 0.41 (95% CI 0.26–0.65); case-cohort estimate HR 0.47 (0.26–0.83). Truncation at 1st/99th percentiles moved the full-cohort estimate to HR 0.48 (0.31–0.74).
- Appendix 2 reports 5,000 simulations per scenario; conventional methods were biased under the simulated time-varying confounding, while full-cohort, subcohort and case-cohort MSM estimates were approximately unbiased under the specified DGP.

### Erratum scope

The correction changes notation for the weighted partial-likelihood contribution in the case-cohort Methods expression and the full-cohort Appendix 1 expression. The authors explicitly state the notation error had no consequences for results or simulations. It is a notation correction, not a recalculation, changed dataset or invalidated effect estimate. It should not trigger a blanket downgrade or an inference of misconduct.

## 7. Existing-work scan and reuse decision

### Established methods to reuse

- **G-method selection:** Daniel et al. (2013), “Methods for dealing with time-dependent confounding,” Statistics in Medicine 32:1584–1618, DOI 10.1002/sim.5686, is a direct tutorial comparing g-computation, MSM-IPTW and SNM/g-estimation and explains when to choose each.
- **Weight construction:** Cole & Hernán (2008), “Constructing Inverse Probability Weights for Marginal Structural Models,” DOI 10.1093/aje/kwn164, is an established implementation reference for consistency, exchangeability, positivity, model specification and truncation trade-offs.
- **Sequential positivity:** Chatton et al. (2025), “Is Checking for Sequential Positivity Violations Getting You Down? Try sPoRT!,” DOI 10.1097/EDE.0000000000001902, proposes sequential Positivity Regression Trees to locate history-defined subgroups lacking support. The authors distinguish structural from practical violations and warn that smoothing can trade positivity problems for exchangeability/modeling problems.
- **Target-trial emulation and cloning:** Cain et al. (2011) demonstrates strategy-specific replication and artificial censoring. These are established methods, not novel AskRigor inventions.
- **Resource-constrained dynamic regimes:** Caniglia et al. (2019/2021) provides an existing dyn-MSM method with explicit no-interference and average per-person resource-cap assumptions.

### Existing AskRigor coverage

The current HRP 20.6.54 (SHA-256 977afe1941f5e973ec535a4a73b21b08bff01f9c) already requires broad full-methods review, exact estimand/population/comparator/horizon, a study-design capability matrix, target-trial elements (eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring, confounders), causal diagrams, negative controls and sensitivity analyses.

The existing study-method audit action has thirteen broad source-bound domains. Its free-text findings can record these method-specific details; no new typed schema is presently justified.

The current HRP and Universal XML do not contain explicit terms or a named rule for treatment-confounder feedback, sequential exchangeability/positivity, g-method selection, clone/censor/weight emulation, or weight-distribution diagnostics. The general causal-inference and target-trial rules are helpful but do not operationalize this conditional trigger or its diagnostic sequence.

### Disposition

**ADAPT / COMPOSE**, not invent. Reuse established g-methods, target-trial emulation, clone-censor-weight procedures, and sequential-positivity diagnostics. The only potentially novel remainder is a concise conditional admission-and-diagnostic rule that:
1. activates only for causal time-varying treatment/strategy estimands where treatment-confounder feedback or strategy-deviation censoring is relevant;
2. distinguishes method families and their assumptions;
3. requires the exact method-specific diagnostics; and
4. explicitly protects negative controls from unnecessary g-method demands.

This is a project-specific integration of established methods, not a new causal estimator.

## 8. Benchmark candidate families

Positive / required-trigger cases:
- treatment-confounder feedback where prior treatment changes a covariate that predicts later treatment and outcome;
- dynamic strategy comparison using cloning, strategy-specific artificial censoring and weights;
- sequential positivity violation in a history-defined subgroup despite acceptable overall treatment prevalence;
- informative loss to follow-up or artificial censoring with inadequate weight diagnostics;
- misaligned eligibility, time zero, strategy assignment and follow-up;
- mismatch between the claimed resource-capacity estimand and an average per-person cap with no interference.

Negative / anti-overtrigger cases:
- longitudinal descriptive biomarker trajectory with no causal exposure estimand;
- time-varying covariate that is not affected by prior treatment;
- static baseline exposure with no treatment-confounder feedback;
- baseline-randomized trial where treatment assignment does not require observational treatment weights (while adherence and censoring remain auditable);
- correct initiation-strategy analysis that does not adjust for discontinuation because discontinuation is outside its stated estimand;
- correctly specified per-person average resource cap that does not claim to model competition for finite capacity.

These cases are not yet frozen or scored. Synthetic examples will be development fixtures, not evidence of clinical validity.


## 6. Caniglia simulation-code readback

The 2021 article links the public repository https://github.com/CausalInference/Resource_Constrained_dynMSM_Simulation. Its README describes the R script as implementing the paper's simulation experiments. The repository's main branch at commit 09c4dc8410aff3e77ab8193118d506f9dd036077 contains README.md, rc_sim.R, and a Word readme.

The R script was inspected. It:
- generates N=25,000 observational subjects at two treatment decision times;
- makes treatment at each time more likely when the absolute value of the time-varying covariate is larger;
- lets first treatment alter the second covariate, which then affects second treatment and the outcome, creating the intended treatment-confounder feedback structure;
- fits inverse-probability weights from a pooled logistic treatment model;
- expands subjects over a grid of 61 × 61 candidate threshold strategies (3,721 strategies), retains histories compatible with each strategy, and fits two weighted dynamic MSMs for outcome and resource use;
- optimizes the outcome subject to the resource-use cap;
- simulates 1,000,000 counterfactual subjects under the estimated unconstrained strategy, constrained strategy, and a naive policy that follows the unconstrained strategy until resources run out.

**Reproducibility boundary:** the inspected rc_sim.R does not set a random seed and does not loop over repeated independent data-generating runs. The one-million-person runs are Monte Carlo approximations of counterfactual mean outcomes for the fitted policies, not repeated replications of the full estimator. The script therefore demonstrates the paper's illustrative mechanism and policy comparison; it is not a repeated-simulation coverage/robustness validation of the dyn-MSM estimator. The repository has no tests or pinned dependency lock in its three-file tree. Do not describe this code as a comprehensive reproducibility package.

## 7. Cain Appendix Figure status

The Appendix Figure locator is identified as NIHMS411085f1.jpg. Its caption and all six hypothetical-person trajectories are fully described in the Appendix 2 text: the text specifies exactly when each person is cloned, when a strategy-specific copy is artificially censored, when an event contributes to one or multiple strategy copies, and how a person can contribute to weight estimation without entering the outcome analysis. The image itself has not been directly retrieved or visually inspected in this pass. Because the complete six-person logic is available in the source text, the design audit can proceed on that textual evidence; do not claim image inspection.


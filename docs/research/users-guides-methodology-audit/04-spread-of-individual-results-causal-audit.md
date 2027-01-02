# Evidence memo 04 — audit of HRP SpreadOfIndividualResults against potential-outcomes theory

Date: 2026-12-05
Status: high-priority methodological concern; no protocol edit made
Origin: HRP revision 20.6.39, owner answer 244a (2026-11-05), prompted by the didgeridoo RCT
Affected rule: HRP StatisticalAndClinicalInterpretation / SpreadOfIndividualResults
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

**Superseded in both rule snapshots.** The original rule audited here was HRP 20.6.39 as carried through 20.6.54. The owner declined the replacement proposed in #640 (491b) and chose a different approach (491a/496a, then 525.5a and corrected 531a on 16 December; HRP 20.6.55). The actual rule now treats either-direction spread differences as potential lower bounds only when arms are comparable and measurement/allocation/dropout/chance permit; equal spreads identify neither homogeneity nor heterogeneity; a gap has its own uncertainty and may reflect percentage effects or within-person variability. It separates subgroup averages from individual response and permits planned single-person trials with appropriate repeated treatment periods. It does not mandate computing the upper bound or SD_IR. The evidence reasoning below is preserved; the proposed replacement is historically rejected, not awaiting approval. See [individual spreads decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#individual-spreads-and-one-person-trials).

**Original audit record follows (historical).**

## 1. Historical rule being audited

The older HRP rule asked the reader to compare outcome/change spreads in trial arms, together with arm sizes. It treated wider treated-arm spread as a sign of mixed responses and similar spread as a sign the average applied to most, while cautioning about chance in small trials and unread figures. The following analysis challenges those inferences.

The revision history says it was added after the owner's reading of the didgeridoo trial: some people improved much, others little. It is outside the HRP core but is part of the current saved instructions.

## 2. Primary example: Puhan et al. didgeridoo RCT

Puhan et al., “Didgeridoo playing as alternative treatment for obstructive sleep apnoea syndrome: randomised controlled trial,” BMJ 2006;332:266. DOI: https://doi.org/10.1136/bmj.38705.470590.55; PMID 16377643; PMCID PMC1360393.
Full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC1360393/

Study details:
- 25 adults with moderate OSA/snoring; 14 assigned didgeridoo, 11 waiting-list control.
- All 25 completed follow-up.
- Primary outcome Epworth Sleepiness Scale; secondary outcomes included AHI, Pittsburgh Sleep Quality Index, partner-rated snoring disturbance and SF-36.
- Figure 3 plots each participant's baseline and follow-up Epworth score in each arm. It displays observed before/after trajectories, not each participant's causal treatment effect.
- Change-score SDs: Epworth 3.7 in didgeridoo versus 2.6 control; Pittsburgh 1.6 versus 1.7; partner rating 2.4 versus 1.9; AHI 7.7 versus 6.9.
- Follow-up Epworth SDs: 2.3 in didgeridoo versus 6.0 control.
- Small sample, unblinded participants, waiting-list control, and proof-of-concept design. Authors themselves said larger trials with more diverse populations were needed for more precise effects.
- The instructor was a co-author and a professional didgeridoo instructor; the paper disclosed this conflict.

The visual does support examining the distribution of observed changes rather than reporting only the mean. It does not, by itself, reveal the individual causal effect for any participant.

## 3. The central causal-inference issue

In a parallel-group randomized trial, each person has two potential outcomes, Y(1) and Y(0), but only one is observed. Randomization identifies the marginal distribution of Y(1) and the marginal distribution of Y(0) in the trial population (under standard assumptions). It does not identify their joint distribution for the same people.

Individual causal effects are Δ = Y(1) − Y(0). Their variance is:

Var(Δ) = Var(Y(1)) + Var(Y(0)) − 2 Cov(Y(1), Y(0)).

The covariance between a person's two counterfactual outcomes is unobserved. Therefore, the marginal variances in the treatment and control arms do not identify the distribution or variance of individual treatment effects without additional assumptions.

A difference in arm variances can be informative and can sometimes establish a positive lower bound on treatment-effect variance. But it does not identify who benefits, who is harmed, how many people respond, or whether individualized treatment assignment would improve outcomes.

Equal variances are especially important: they are compatible with zero treatment-effect heterogeneity, but also with substantial heterogeneity. Similar spread cannot establish that the average treatment effect describes most individuals.

## 4. Relevant empirical/methodological sources

### Deaton & Cartwright (2018)

“Understanding and misunderstanding randomized controlled trials,” Social Science & Medicine 210:2–21. DOI: https://doi.org/10.1016/j.socscimed.2017.12.005; open copy: https://pmc.ncbi.nlm.nih.gov/articles/PMC6019115/

They explain that the mean treatment effect is identified from the difference in randomized arm means, but other statistics such as variances of treatment effects are not identified from an RCT without substantive further assumptions. This is the central distinction relevant to the HRP rule.

### Galanter et al. (2024)

“Can the potential benefit of individualizing treatment be assessed using trial summary statistics alone?” American Journal of Epidemiology 193(8):1161–1167. DOI: https://doi.org/10.1093/aje/kwae040; PMID 38679458; PMCID PMC11299035.
Open full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC11299035/

This paper refines the issue rather than simply saying arm variances are useless. It derives bounds on the variance of individual treatment effects from the two arm variances:

Var(Y(0)) × (ν − 1)^2 ≤ Var(Δ) ≤ Var(Y(0)) × (ν + 1)^2,

where ν is the ratio of the standard deviations in the treatment and control arms (assuming the relevant randomized-trial setup and common outcome scale).

Implications:
- If the population arm variances differ, the lower bound on treatment-effect variance can be positive.
- If arm variances are equal, the lower bound is zero, but the upper bound can still be four times the control-arm variance. Thus equal spreads do not establish homogeneous effects.
- The bounds can be wide. The result is not a point estimate of individual response heterogeneity.
- Treatment-effect heterogeneity and benefit from individualized treatment assignment are different. Even if effects vary, everyone may still be better off receiving the same treatment. The paper derives separate bounds on the potential benefit of an optimal treatment rule.
- The paper warns that when a trial shows some people improve and others do not, it is tempting to assume treatment-effect heterogeneity; outcome variability may instead be driven by factors other than variation in the treatment effect.

### Other supporting sources

- “Assessing the heterogeneity of treatment effects via potential outcomes of individual patients,” open article: https://pmc.ncbi.nlm.nih.gov/articles/PMC4261197/. It explains that marginal distributions of potential outcomes are identifiable under randomization but the joint distribution, needed for individual treatment-effect distribution, is not; additional assumptions are required.
- “Considerations when assessing heterogeneity of treatment effect in patient-centered outcomes research,” https://pmc.ncbi.nlm.nih.gov/articles/PMC6467652/. It distinguishes subgroup-level treatment-effect heterogeneity from unobserved individual treatment effects and warns that individual causal effects cannot be predicted directly because both potential outcomes cannot be observed for the same person.

## 5. What this meant for the December 5 HRP rule

### Supported part

- It is useful to inspect individual-level plots and arm-specific distributions rather than report only an average.
- A clearly different arm variance can be a signal worth investigating. Under appropriate randomized-trial assumptions, it may bound the variance of individual treatment effects away from zero.
- The rule correctly warns that small trials and ordinary variation can create apparent splits.
- It is correct to say when individual data are visible only in a figure that has not been inspected.

### Unsupported/overstated part

- The former suggestion that larger treated-arm variability indicated mixed individual responses is too vague and can be read as a direct claim about individual causal responses. A wider treatment-arm outcome variance can provide a bound or signal, but not a direct distribution of individual effects or a responder classification.
- The former suggestion that similar arm variability made the average representative is not justified. Equal marginal variances are compatible with a wide range of individual treatment-effect distributions. They do not show that most people have effects near the average.
- A figure showing observed pre/post trajectories does not show each participant's treatment effect because each person's untreated counterfactual is missing.
- The didgeridoo example had only 14 treated and 11 controls. The difference in change-score SDs (Epworth 3.7 vs 2.6) is imprecise; no formal heterogeneity bound or confidence interval for the bound was reported. It should be treated as exploratory, not decisive.
- Variance differences should be evaluated on the correct outcome scale and time point, with sample sizes, baseline variation, missingness, measurement reliability and chance considered. Arm SDs from different scales/time windows cannot be compared casually.
- A variance difference does not establish a subgroup interaction, identify an effect modifier, or show that tailoring treatment would help.

## 6. Internal HRP tension

The HRP's CausalInferenceDiscipline correctly says not to let multivariable adjustment alone imply causality and requires target-trial logic, negative controls and sensitivity analyses where appropriate. SpreadOfIndividualResults is less cautious: it moves from marginal arm distributions toward individual response heterogeneity without explicitly stating the non-identifiability limitation.

This is a tension within the HRP itself, not simply a disagreement with external literature.

## 7. Historical recommended disposition (rejected as exact wording; see December 26 update)

Replace the current rule's two-sided interpretation with a bounded statement:

- Always inspect and report individual outcome distributions/plots where available, and describe the observed spread in each randomized arm.
- Treat a clear arm-variance difference as a possible signal of treatment-related dispersion and, where relevant, calculate an appropriate bound on treatment-effect heterogeneity with uncertainty.
- State explicitly that arm-specific outcome distributions do not identify individual causal effects or the number of responders.
- Do not infer that similar spreads mean most people experience the average effect or that treatment effects are homogeneous.
- Distinguish (a) outcome variability, (b) variance of individual causal effects, (c) subgroup-level effect modification, and (d) benefit from individualized treatment assignment.
- If the question is whether some people benefit while others are harmed, require a valid interaction/stratified analysis, individual-participant data or an explicit partial-identification/sensitivity analysis; do not infer it from a visual plot alone.

The proposed replacement was a descriptive and partial-identification approach, emphasizing measured arm spreads, uncertainty and separate causal-response, subgroup and personalization questions. It was not implemented verbatim; the later owner decision described above chose a different formulation.

## 8. Relationship to the broader SD_IR / SD_D debate

A separate, more comprehensive memo now documents the methodological dispute directly:
- [Evidence memo 04-treatment-response-heterogeneity-and-hrp-rule-audit.md](04-treatment-response-heterogeneity-and-hrp-rule-audit.md).

That memo adds the Atkinson & Batterham SD_IR proposal, Mills et al. (2021), Caldwell et al. (2025) critique, and the 2026 Atkinson response / Caldwell reply. It is important not to treat the potential-outcomes bounds in this memo as the only published position. There is an active disagreement over whether an SD_IR-style variance difference is a useful preliminary signal or an assumption-heavy and potentially misleading proxy for individual response heterogeneity.

The shared ground is narrower:
- Arm-level spread can be described.
- A variance difference can motivate investigation and, under specified assumptions, may bound treatment-effect heterogeneity.
- Neither a figure nor arm SDs identify which people benefit, the proportion of responders, or the optimal individualized treatment rule.
- The key disagreement concerns what can be inferred from variance differences and what assumptions are acceptable.
- Similar/equal spreads should not be stated as proof that individual treatment effects are homogeneous. At most, they fail to show heterogeneity under a particular statistic/assumption set.

The owner should decide whether HRP retains an explicitly named SD_IR heuristic (with its assumptions and limitations) or uses a more conservative potential-outcomes bounds/sensitivity framework. The current unqualified wording should not be left as if there were no methodological dispute.


## 9. Synthetic regression results — 2026-12-05

The new synthetic test memo 16 executes the central counterexamples:

- Identical marginal potential-outcome distributions (SD 1 in both arms) are compatible with SD of individual effects 0 or 2, depending only on the unobserved pairing of each person's two potential outcomes.
- A small randomized sample can show a substantially wider treated-arm SD even when every person's true treatment effect is exactly +2; one fixed random allocation produced treated SD 1.472 and control SD 0.753.
- With arm SDs 1 and 1, the SD_D bounds are 0 to 2, not a point estimate of zero. With arm SDs 1.5 and 1.0, or 1.0 and 1.5, the lower bound is 0.5 and upper bound 2.5 under the stated assumptions. The one-sided “wider treated arm” language misses the wider-control-arm case.
- These are logical/synthetic tests, not clinical data. They do not resolve the SD_IR versus SD_D dispute or validate an estimator.

The current rule should not be used to infer that a similar spread means the average fits most people, or that a wider treated spread identifies responders. Keep observed arm dispersion descriptive; any causal heterogeneity inference needs an explicit method, assumptions, uncertainty and design context.

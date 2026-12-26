# Evidence memo 08 — noninferiority/equivalence appraisal and a confirmed HRP under-specification

Date: 2026-12-05
Status: source comparison complete for core requirements; no protocol edit
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The 20.6.54 gap is narrower in both later snapshots: the `active_comparator_or_noninferiority_trial` entry and comparator lineage still distinguish relative/absolute claims; `FindingsCardForAPerson` now requires the interval and prespecified margin for a no/little-difference card claim, as well as assignment-based results and conditions on participant-only evidence. The owner chose a card-reporting scope, not a full noninferiority appraisal checklist ([figure meaning decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#findings-card-figure-meaning)). #829 also adds explicit missing-outcome sensitivity and trustworthiness checks; these address part of trial conduct but do not specify a noninferiority margin justification, constancy, historical active-control effect preservation, assay sensitivity or full estimand/intercurrent-event appraisal. The dedicated pathway remains a proposal.

**Original audit record follows (historical).**

## 1. HRP 20.6.54 coverage and historical gap

HRP 20.6.54 contains one explicit study-design entry:

- active_comparator_or_noninferiority_trial: can support relative efficacy/safety versus the specified active comparator and, when properly designed, noninferiority or equivalence within the prespecified margin;
- cannot automatically support absolute incremental benefit or harm versus non-exposure, the validity of the comparator's inherited baseline, or effects outside the margin, population and follow-up studied.

The ComparatorLineageAndProgramCongruenceAudit also says that a chain of noninferiority, equivalence or predecessor comparisons cannot accumulate more certainty than its weakest relevant link, and that each link may answer a relative question while the absolute baseline remains uncertain.

These are important safeguards. However, a full search of the canonical HRP XML and relevant modules found no explicit requirements to audit:
- the clinical and statistical justification for the noninferiority margin;
- the historical evidence establishing the active control's effect versus placebo/no treatment;
- assay sensitivity in the current trial;
- the constancy assumption that the active control's historical effect transports to the new trial;
- preservation of a clinically acceptable fraction of the active-control effect;
- how poor adherence, crossovers, rescue therapy, missing data, endpoint choice or other conduct issues may bias toward noninferiority;
- which estimand the trial addresses and how intercurrent events are handled;
- the analysis populations and whether ITT, per-protocol and sensitivity analyses are consistent with the target estimand.

This is a genuine under-specification in the specific noninferiority path, not a claim that the HRP's entire framework is deficient.

## 2. Users' Guides Chapter 7

*Users' Guides to the Medical Literature: Essentials*, 3rd ed. (2015), Chapter 7, “How to Use a Noninferiority Trial,” explains:
- why a noninferiority margin must be specified in advance and justified;
- why an excessively permissive margin can allow a materially worse treatment to be declared noninferior;
- the need to establish that the active comparator would have demonstrated efficacy in a properly designed and conducted trial (assay sensitivity);
- the importance of similarity to historical trials that established the comparator's efficacy;
- the role of treatment adherence, protocol deviations and co-interventions;
- why intention-to-treat analysis may bias toward noninferiority when nonadherence dilutes group differences;
- why per-protocol analysis can compromise randomization through post-randomization selection;
- why agreement between ITT and per-protocol analyses may provide reassurance, while disagreement weakens the conclusion.

This is a useful clinical introduction, but its ITT/PP advice should be interpreted with modern estimand principles rather than treated as a universal rule to require both analyses in every context.

## 3. ICH E10 — control choice and assay sensitivity

ICH E10, “Choice of Control Group and Related Issues in Clinical Trials,” adopted 20 July 2000 and currently at Step 5 implementation, explicitly addresses the assay-sensitivity problem in active-control equivalence/noninferiority trials.

The guideline defines assay sensitivity as the ability of a trial to distinguish an effective treatment from a less effective or ineffective treatment. In an active-control noninferiority trial, a successful result does not itself prove assay sensitivity: both groups may have received ineffective treatment. The historical evidence must show that the active control reliably distinguished itself from placebo or an ineffective control in appropriately designed trials, and the current trial must be sufficiently similar in relevant design features and conduct.

ICH E10 also emphasizes:
- historical evidence of the active control's effect;
- similarity of population, dose, regimen, concomitant treatments, endpoints and assessment timing;
- the quality of current trial conduct;
- the risk that poor conduct or differences from historical trials undermine the ability to detect a treatment difference.

Official sources:
- https://ich.org/guidelines/e10/
- https://database.ich.org/sites/default/files/E10_Guideline.pdf
- EMA page: https://www.ema.europa.eu/en/scientific-guidelines/ich-e10-choice-control-group-clinical-trials

## 4. FDA 2016 Non-Inferiority Clinical Trials guidance

FDA's final November 2016 guidance is explicitly for noninferiority trials intended to establish effectiveness of drugs or biologics. It says the active control's effect is not measured in the NI trial without a placebo arm; it must be assumed from past studies. A successful NI trial can therefore be uninterpretable if the active control failed to have its expected effect.

The guidance distinguishes:
- M1: the entire active-control effect presumed to be present in the NI trial;
- M2: the largest clinically acceptable loss of the active-control effect.

M1 is estimated from historical performance of the active control and requires a constancy assumption: the active control's effect in the new trial is similar to that in the historical studies used to estimate it. M2 reflects clinical judgment about the maximum acceptable loss. The NI margin must not exceed M1; if it does, the trial may not establish that the new treatment has any effect.

The guidance also emphasizes that study quality matters because deficiencies in design or conduct can reduce the difference between active control and test drug, biasing toward noninferiority. The FDA guidance is not a universal clinical recommendation and explicitly says it does not address NI designs for drug safety evaluation.

Full official PDF:
https://www.fda.gov/media/78504/download

Key passages from the PDF:
- pp. 4–5: why NI depends on an assumed active-control effect and assay sensitivity;
- pp. 7–8: the NI margin and hypotheses;
- pp. 10–13: M1, M2, constancy and trial quality;
- section IV: detailed methods for estimating the margin and testing NI.

## 5. ICH E9(R1) — estimands and sensitivity analysis

ICH E9(R1), adopted 20 November 2019, provides a framework for defining the treatment effect of interest and handling intercurrent events. It says that a treatment effect should be described through an estimand aligned with the clinical question, and that statistical analysis should align with that estimand.

This matters for noninferiority because ITT and per-protocol analyses do not automatically estimate the same target. The protocol must define whether the target is:
- a treatment-policy effect (outcomes analyzed regardless of discontinuation, additional treatment or nonadherence);
- a hypothetical effect under a specified scenario;
- a per-protocol/adherence effect;
- another estimand appropriate to the clinical question.

Sensitivity analyses should assess the robustness of the primary analysis and the assumptions used to handle intercurrent events. A generic “do both ITT and PP” instruction is not a substitute for defining the estimand and explaining what each analysis estimates.

Official sources:
- https://ich.org/guidelines/e9-r1/
- https://database.ich.org/sites/default/files/E9-R1_Step4_Guideline_2019_1203.pdf
- FDA: https://www.fda.gov/regulatory-information/search-fda-guidance-documents/e9r1-statistical-principles-clinical-trials-addendum-estimands-and-sensitivity-analysis-clinical

## 6. CONSORT noninferiority/equivalence reporting extension

Piaggio et al., “Reporting of Noninferiority and Equivalence Randomized Trials: Extension of the CONSORT 2010 Statement,” JAMA 2012;308(24):2594–2604. DOI: 10.1001/jama.2012.87802.

The extension recommends reporting:
- the rationale for a noninferiority/equivalence design;
- the prespecified margin and how it was justified;
- whether the margin is absolute or relative;
- the historical evidence that the reference treatment is effective;
- similarity of the current trial population, comparator, outcome and assessment timing to historical trials;
- sample-size calculation based on the margin;
- exact analysis populations and ITT/PP results;
- confidence intervals relative to the prespecified margin;
- harms, generalizability, protocol and registration.

It explains that a non-significant superiority test does not prove equivalence or noninferiority. The entire relevant confidence interval must be located relative to the prespecified margin. For noninferiority, the upper confidence bound must lie below the margin (for the usual adverse-direction parameterization); for equivalence, the entire interval must lie inside both margins.

## 7. Cross-source tension: ITT and per-protocol analyses

The 2015 Users' Guides presents agreement between ITT and per-protocol analyses as reassurance in NI trials, while warning that ITT may dilute differences and PP may break randomization. Older CONSORT recommendations also call for both analyses and often require both to support the NI conclusion.

ICH E9(R1) adds a more general estimand framework: analyses must be aligned to the treatment effect of interest, and sensitivity analyses must address assumptions about intercurrent events. This is not a contradiction of the need to examine ITT and PP results; it is a qualification against treating the two analysis labels as self-explanatory or universally sufficient. A PP analysis can be confounded by post-randomization selection, and a conventional ITT analysis may estimate an effect different from the one of clinical interest. The estimand and handling of intercurrent events must be explicit.

## 8. Proposed HRP addition concept (not implemented)

For an NI/equivalence claim, require a specific appraisal:
1. Record the exact prespecified margin, scale, direction and confidence-interval criterion.
2. Evaluate clinical justification of the margin, including how much active-control benefit it preserves and whether it could permit a clinically unacceptable loss.
3. Identify the historical trials establishing active-control efficacy; assess their design, population, dose, endpoint, timing and relevance to the current trial.
4. Assess assay sensitivity and constancy; disclose when the trial cannot establish that the active control retained its expected effect.
5. Inspect whether adherence, crossover, rescue therapy, co-interventions, missing data, endpoint measurement and trial conduct could bias toward noninferiority.
6. Specify the estimand, including population, treatment strategies, endpoint, time horizon and intercurrent-event strategies.
7. Identify what ITT, PP and sensitivity analyses actually estimate; do not treat them as interchangeable or as automatic proof.
8. Verify the whole confidence interval against the margin, not merely the p-value or point estimate.
9. Report absolute benefit/harm and whether noninferiority versus the active comparator says anything about absolute benefit versus no intervention.
10. Keep NI for efficacy distinct from claims about safety; a noninferiority efficacy trial may not have power or design to establish safety equivalence.

No canonical protocol files have been edited.

## 9. Decision status

- Confirmed: the HRP's current design entry is insufficient as a complete NI appraisal path.
- Confirmed: margin justification, assay sensitivity, constancy and preservation of active-control effect are central in ICH E10 and FDA 2016 guidance.
- Confirmed: ITT/PP labels alone do not define the estimand; ICH E9(R1) requires alignment of estimand, analysis and sensitivity strategy.
- Confirmed: the Users' Guides Chapter 7 contains useful core warnings, but its ITT/PP advice should be interpreted in the modern estimand framework.
- Recommended: add a dedicated NI/equivalence appraisal rule only after full HRP gap verification and owner approval.

## 10. Sources

- Users' Guides to the Medical Literature: Essentials, 3rd ed. (2015), Chapter 7.
- FDA, Non-Inferiority Clinical Trials (November 2016): https://www.fda.gov/media/78504/download
- ICH E10: https://ich.org/guidelines/e10/
- ICH E9(R1): https://ich.org/guidelines/e9-r1/
- CONSORT noninferiority/equivalence extension: https://jamanetwork.com/journals/jama/fullarticle/1487502
- BMJ Medicine, “Tackling control risk problems in non-inferiority trials”: https://doi.org/10.1136/bmjmed-2023-000845


## 11. Source-level correction and refined gap statement

The full Users' Guides Chapter 7 (pp. 129–146) was reopened and checked directly. It already gives a substantial noninferiority appraisal framework; it should not be portrayed as omitting the key concepts. It explicitly covers:
- choosing a maximum acceptable loss (“not much worse”) based on clinical importance of the effectiveness outcome and the advantages in harms/burden;
- deriving the smallest plausible active-control benefit from its confidence interval against placebo or previous best care;
- preserving a specified fraction of that minimal benefit (the chapter gives 50% as a common regulatory approach, not a universal rule, and notes that more serious outcomes may warrant retaining a larger fraction);
- challenging permissive or inadequately justified margins rather than accepting the investigators' choice;
- checking whether the active control was administered optimally (dose/intensity, route, population responsiveness/adherence, adequate follow-up);
- comparing control event rates with historical trials while warning that population/prognostic differences and unmeasured features confound such comparisons;
- examining both as-randomized/ITT and per-protocol analyses, explaining that ITT can dilute differences toward noninferiority while PP can compromise randomization, and treating concordance as reassurance rather than proof.

The book does not use the formal label “assay sensitivity” in the passages reviewed, but its “preservation of the standard treatment effect” test addresses the closely related concern. It also does not use the formal modern ICH E9(R1) estimand taxonomy.

The refined HRP gap is therefore narrower and more precise: HRP recognizes that a properly designed active-comparator trial may establish noninferiority/equivalence within a prespecified margin, and its comparator-lineage rule protects against treating relative results as absolute evidence. However, the HRP's relevant canonical modules do not require the structured checks above, nor specify how to evaluate the margin, active-control effect preservation, historical constancy, and estimand/intercurrent-event strategy. The Users' Guides and ICH/FDA guidance already provide the substantive framework; the candidate HRP improvement is to make those checks operational and traceable, not to invent a new noninferiority theory.

This correction replaces any earlier implication that the Users' Guides itself lacked margin or active-control-effect appraisal. The full-text chapter is the source basis for the refined conclusion.


## 12. Synthetic noninferiority regression tests — 2026-12-05

Memo 16 adds four deterministic test cases:

- **Margin sensitivity:** with new-minus-active estimate −2 and 95% CI [−4, 0], the numerical NI criterion fails at M=3 and M=4 (boundary) but passes at M=5. In the synthetic historical scenario, the active control's minimum plausible benefit M1 is 8 and the chosen clinical requirement is to preserve 50%, giving a maximum margin of 4. Thus M=5 passes the numerical CI test but fails the preservation constraint.
- **Assay sensitivity:** if the active comparator has no effect in the current trial, a narrow CI for the new-minus-active contrast can meet the margin while both arms are ineffective. A numerical NI pass is not interpretable without evidence that the active control retained its expected effect.
- **ITT/PP discordance:** a synthetic ITT CI [−2, 0] passes M=3 while PP CI [−5, −3] fails. The disagreement must trigger examination of adherence, crossover, post-randomization selection, missingness and the target estimand.
- **Interpretation rule:** no test should use a universal “both ITT and PP must pass” shortcut; each analysis must be linked to the prespecified estimand and intercurrent-event strategy.

All four synthetic assertions passed. They test logic, not a real clinical trial or a statistical software implementation.

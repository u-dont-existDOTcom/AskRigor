# Evidence memo 09 — design-specific risk-of-bias tool map and the HRP's generic observational category

Date: 2026-12-05
Status: active tool-selection audit
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

Both newer tool lists in `EvidenceQualityBiasAndCOI` still use the generic observation, diagnostic and certainty labels discussed here. #829 adds design-capability entries for earlier-detection, test-negative/care-seeking and IV/natural assignment, and a trustworthiness screen; these refine design reasoning, not ROBINS-E/ROBINS-I version choice, QUADAS-3 or GRADE route. See [ten-method decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/d0ce608d836/docs/design-decisions/research.md#ten-research-methods). The version/access descriptions of external tools are dated to the original audit.

**Original audit record follows (historical).**

## 1. The problem with a single “observational” category

The current HRP EvidenceQualityBiasAndCOI list says:
- RCT: Cochrane RoB 2
- Observational: ROBINS-I or Newcastle-Ottawa Scale
- Systematic review: AMSTAR 2
- Diagnostic test: QUADAS-2
- Guideline: AGREE II
- Animal study: SYRCLE
- Certainty: GRADE or transparent modified GRADE

The “Observational” label is too broad. Nonrandomized studies may estimate effects of interventions, effects of exposures, prognosis, prevalence, diagnostic accuracy, self-controlled event rates, or other quantities. A single tool cannot automatically appraise all of these designs and estimands.

## 2. ROBINS-I versus ROBINS-E

### ROBINS-I

The official ROBINS-I V2 page describes a tool for a specific result from an individual nonrandomized study examining the effect of an intervention on an outcome. The November 2025 draft is scoped to follow-up/cohort studies and remains subject to change. It is not a generic tool for every observational design.

Official page: https://www.riskofbias.info/welcome/robins-i-v2

### ROBINS-E

The official ROBINS-E page identifies Version 24 March 2024 and states that it is designed for nonrandomized follow-up studies of exposures, including environmental, occupational and behavioural exposures. It is primarily intended for systematic reviews. It specifies the causal effect estimated by each result and assesses seven domains using signalling questions. For each domain it judges risk of bias, predicted direction of bias and whether the risk is high enough to threaten conclusions about an important exposure effect.

Official page: https://www.riskofbias.info/welcome/robins-e-tool
Primary paper: Higgins et al. Environment International. 2024;186:108602. DOI: 10.1016/j.envint.2024.108602; PMID 38555664; PMCID PMC11098530.

The paper states the current version addresses follow-up cohort studies; variants for other designs such as case-control studies were future work. It also explicitly separates risk of bias from other design-sensitivity considerations, such as whether the study examined an appropriate exposure range and had sufficient follow-up.

### Implication

- Nonrandomized intervention effect: ROBINS-I may be appropriate, subject to version and design scope.
- Nonrandomized exposure effect: ROBINS-E may be appropriate for follow-up cohort studies, subject to version and design scope.
- Case-control, cross-sectional, ecological, case-series and other designs: neither ROBINS-I V2 nor ROBINS-E follow-up versions should be applied automatically. Use a design-appropriate framework or a transparent domain-based assessment, and disclose limitations.
- Prognostic and prediction-model studies: use prognostic/prediction-specific tools, not intervention/exposure tools.
- Diagnostic accuracy studies: use diagnostic-accuracy tools, not ROBINS-I/E.

## 3. Cochrane Handbook Chapter 25 is out of date relative to ROBINS-E/V2

Current Cochrane Handbook Chapter 25 (last updated October 2019) recommends ROBINS-I for nonrandomized studies of interventions and describes target-trial specification, confounding domains and co-interventions. It predates the March 2024 ROBINS-E tool and the November 2025 ROBINS-I V2 draft. It therefore cannot be treated as the latest single source for all observational appraisal. Chapter 25 should be used as historical/current-version text with its date disclosed, and paired with the official live tool pages.

Cochrane Chapter 25: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-25

## 4. Newcastle-Ottawa Scale is not an interchangeable substitute

The Newcastle-Ottawa Scale (NOS) is a checklist/scale for cohort and case-control studies. It may be used for legacy consistency or when a review has a reason to select it, but it is not simply an easier version of ROBINS-I/E with equivalent coverage. Igelström et al. (2021) discuss the trade-off: simpler tools may omit important domains, while ROBINS-I is complex and frequently misapplied. A NOS choice should therefore disclose:
- exact version and study design;
- which domains it does and does not cover;
- whether it uses star/point scoring and how those scores are interpreted;
- why it is fit for the estimand;
- what important bias mechanisms need a separate audit.

Do not add up quality points and call the total a validated risk-of-bias judgment unless the instrument and intended scoring method justify that interpretation.

## 5. Other current diagnostic appraisal update

The HRP lists QUADAS-2. QUADAS-3 was published in February 2026 and should be assessed as the current tool for new diagnostic-accuracy reviews. QUADAS-2 remains relevant to legacy reviews and prior appraisals; it should not be silently deleted or relabeled as QUADAS-3.

Official QUADAS-3 page: https://www.bristol.ac.uk/population-health-sciences/projects/quadas/quadas-3/quadas-3-tool/

## 6. Proposed HRP decision-map concept (not implemented)

Replace the generic observational category with a question/design-specific routing note:
- randomized trial → RoB 2;
- nonrandomized intervention effect → ROBINS-I (state version; V2 Nov 2025 is draft and scoped to follow-up cohorts);
- nonrandomized exposure effect → ROBINS-E (24 March 2024 version, follow-up cohort scope);
- diagnostic accuracy → QUADAS-3 for new reviews; QUADAS-2 for legacy appraisals;
- prognostic/prediction models → relevant prediction-model tool;
- other observational designs → design-specific tool or transparent domain-based audit, with no unsupported global score.

The tool selection must follow the causal question and estimand, not just the word “observational.” Separate risk-of-bias appraisal from study sensitivity/applicability, body-of-evidence certainty and causal identification assumptions.

## 7. Decision status

- Confirmed: the HRP's generic “Observational: ROBINS-I or Newcastle-Ottawa” category is under-specified.
- Confirmed: ROBINS-I and ROBINS-E target different causal questions (intervention versus exposure).
- Confirmed: both current V2 tools have design/version boundaries and should not be used as universal observational checklists.
- Confirmed: Cochrane Chapter 25 is dated October 2019 and predates ROBINS-E and the current ROBINS-I V2 draft.
- Confirmed: QUADAS-3 is available for new diagnostic-accuracy reviews; QUADAS-2 remains a legacy instrument.
- Recommended: a tool-selection map, exact version recording and fallback disclosure; no protocol edit until owner approval and regression tests.

## 8. Sources

- Official ROBINS-I V2 page: https://www.riskofbias.info/welcome/robins-i-v2
- Official ROBINS-E page: https://www.riskofbias.info/welcome/robins-e-tool
- ROBINS-E primary paper: https://pmc.ncbi.nlm.nih.gov/articles/PMC11098530/
- Cochrane Chapter 25: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-25
- Igelström et al. 2021: https://pmc.ncbi.nlm.nih.gov/articles/PMC8809341/
- QUADAS-3: https://www.bristol.ac.uk/population-health-sciences/projects/quadas/quadas-3/quadas-3-tool/

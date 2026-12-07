# Longitudinal causal-method gate v3 — repair record

Date: 2026-12-07  
Status: DRAFT / NOT FROZEN / NOT RUN  
Active branch: `chat/longitudinal-causal-method-gate-20261206`

## Why v3 exists

The independent Claude CLI review returned REVISE. v3 preserves the v2 packet and repairs the model-facing ambiguities and source/provenance problems without changing canonical HRP or Universal.

## v3 model-input changes

- LCM-06 now explicitly describes structural zero support, not an empirical zero that could be sampling variation.
- LCM-10 now states a common time zero, target comparator, and that discontinuation reasons are measured and prognostic.
- LCM-12 now tests omission of case-cohort sampling weights in treatment/censoring nuisance models. It no longer falsely calls the design-specific case-cohort risk-set denominator a defect.
- LCM-18 now includes the version-specific strategy, exchangeability and weight-denominator histories in the case text, with an explicit time-ordering convention. It preserves the source-level mismatch without implying empirical implementation error.
- LCM-21 and LCM-22 now enumerate distinct analyses and require separate analysis-level decisions, preventing one overall class from collapsing ITT, per-protocol and observed-duration analyses.

## v3 candidate-rule changes

- Adds randomized-trial hypothetical per-protocol/full-adherence analyses to the trigger only when post-randomization feedback, dynamic-strategy or deviation-censoring structure is present.
- Keeps ordinary randomized ITT/treatment-policy analyses outside the specialized trigger.
- States that sequential-trial emulation alone is not an independent trigger.
- Requires separate analysis-level judgments for multi-analysis papers.

## Source-registry and audit corrections

- DOI 10.1093/aje/kwy222 is recorded as Galea & Keyes (2019), not as a Dickerman methods paper. LCM-21 is linked to the correct Dickerman 2019 DOI 10.1038/s41591-019-0597-x.
- The CALERIE 2015 RCT source is corrected to Ravussin et al., DOI 10.1093/gerona/glv057 (PMID 26187233; PMCID PMC4841173).
- The CALERIE 2016 ITT/QOL report is corrected to Martin et al., DOI 10.1001/jamainternmed.2016.1189 (PMID 27136347; PMCID PMC4905696).
- Adds Cole & Hernán 2008 (DOI 10.1093/aje/kwn164) and Keogh et al. 2023 (DOI 10.1002/sim.9718).
- Adds explicit locators and canonical-record links for the Chatton and Hernán preprint/variant entries.
- Supersedes the stale Caniglia version comparison, corrects the supplement-access boundary, corrects the Cole/Hudgens LCM-12 risk-set guidance, and records the Cole 2007 abstract's 57% standard-adjustment attenuation separately from the 10% left-censoring result.

## Independent review history

- Stage 1 blind Claude Opus CLI review (private): `research/askrigor-longitudinal-causal-benchmark-v2/BLIND-REVIEW-2026-12-07.md`.
- Stage 2 key reconciliation (private): `research/askrigor-longitudinal-causal-benchmark-v2/STAGE2-RECONCILIATION-2026-12-07.md`.
- Stage 2 correction addendum and focused v3 review are pending. The private grader key is never copied into this public repository.

## Freeze gate

v3 remains draft. Do not run model arms, grade outputs, freeze or modify production HRP/Universal until a fresh focused review of the exact v3 model inputs, candidate rule and private key returns PASS. The 22-case pilot remains exploratory and cannot establish population sensitivity/specificity.


## Additional v3 near-miss and scope correction — 2026-12-07

- LCM-01, LCM-13 and LCM-17 were strengthened as harder negative controls while retaining the 22-case count. LCM-13 tests a time-varying biomarker that predicts later treatment and outcome but is not affected by prior treatment; LCM-17 tests sequential-trial emulation with a baseline initiation decision only and no dynamic rule or deviation censoring.
- The pilot does not include a dedicated g-formula case or a dedicated g-estimation/SNMM case. It therefore does not validate selection among the full g-method family; the benchmark claim is limited to the structures actually represented.
- The current v3 model-input blob is `b45a8c795a9f8d5d81bff464e68b80020ddf7d8b`. The private key and execution documents were updated to this exact input hash.

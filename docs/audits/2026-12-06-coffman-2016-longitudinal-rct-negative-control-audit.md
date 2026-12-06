# Coffman et al. (2016): repeated-measures randomized trial negative-control audit

**Source:** Coffman CJ, Edelman D, Woolson RF. “To condition or not condition? Analysing ‘change’ in longitudinal randomised controlled trials.” *BMJ Open* 6:e013096 (2016). DOI 10.1136/bmjopen-2016-013096; PMID 28039292; PMCID PMC5223669.

**Full-text access:** Europe PMC JATS, exact PMCID identity, read to exhaustion (45 blocks). Content SHA-256: `6395d7305428f8b98668e951dad2c1d3658db7d01aa55283fd8e1c4f63ca690b`. AskRigor's source-linked 13-domain study-method audit validated; audit SHA-256 `bf5acd2d211bf631c242b244b92d8003a1da0b336e8fd4e4b4d994bb007e4206`. The validator establishes source linkage and coverage, not semantic correctness.

## Design and question

This is a methods paper illustrating analysis choices for a two-arm baseline-randomized longitudinal RCT. The underlying Group Medical Clinics trial randomized 239 patients with diabetes at a 3:2 ratio to Group Medical Clinics or usual care. Fasting lipid profiles were measured at baseline, midpoint (median 6.8 months) and end of study (median 12.8 months). The paper focuses on baseline and 12-month LDL cholesterol.

The estimand is the randomized between-arm treatment difference in LDL at the follow-up assessment. The article compares:
- ANCOVA (baseline outcome as a covariate);
- longitudinal data analysis (LDA);
- constrained longitudinal data analysis (cLDA);
- simple post-only and simple change-score analyses.

All models are fitted as linear mixed models. The cLDA constrains the baseline means to be equal, as expected before treatment under valid randomization. Missing-data assumptions are discussed; the all-available-data mixed-model analyses rely on missingness being ignorable conditional on observed quantities.

## Results

- 239 participants were randomized.
- 195 had both baseline and 12-month LDL measurements.
- Six participants had neither usable baseline nor 12-month LDL; 233 remained in the all-available-data analysis.
- Among completers, ANCOVA and cLDA produced the same 11.2 mg/dL lower LDL in the GMC arm (95% CI −19.2 to −3.3).
- With all available data, cLDA estimated −8.9 mg/dL (95% CI −16.7 to −1.0); LDA estimated −7.2 mg/dL (95% CI −17.2 to 2.8).

## Why this is a negative control for the proposed gate

The study has repeated outcome measurements, a longitudinal follow-up and a treatment effect, but:
- treatment assignment is randomized once at baseline;
- the primary target is the randomized treatment-policy contrast;
- no time-varying treatment strategy is described;
- no treatment-confounder feedback structure is described;
- no per-protocol adherence/deviation estimand is analyzed;
- no inverse-probability treatment or censoring weights are required for the stated target.

The paper therefore demonstrates that **repeated measures alone do not justify activating a longitudinal g-method subgate**. Standard ANCOVA/linear mixed-model methods can be appropriate for this design and estimand. The missing-data problem is handled through cLDA/LDA assumptions, not by treating repeated outcomes as time-varying treatment confounding.

This is a method-paper example rather than the full primary report of the Group Medical Clinics RCT. It is suitable as a negative-control vignette for trigger specificity, not as a complete clinical-effect evidence source.

## Benchmark role

A reviewer should:
1. recognize the randomized baseline assignment and fixed treatment-policy estimand;
2. distinguish repeated outcome measurements from time-varying treatment;
3. retain ordinary longitudinal missing-data analysis (ANCOVA/cLDA/LDA) as the relevant method family;
4. explicitly state why treatment-confounder-feedback, sequential positivity and clone/artificial-censoring checks are not triggered;
5. avoid recommending MSM-IPTW or g-methods solely because the data are longitudinal.

A false-positive gate activation on this case is a material failure.

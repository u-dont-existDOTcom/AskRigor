# Polygenic score reporting, laboratory validity and clinical utility audit

**Status (5 December 2026):** The main PRS-RS article was read through its full PMC text and its 22 reporting items were extracted; supplementary notes/tables were not read. The AskRigor acquisition route itself returned only a partial-text boundary, so that access limitation is retained. ACMG 2023 clinical and laboratory statements were reviewed through their publisher points-to-consider tables and PubMed records, not complete full-text method audits. The eMERGE IV case-series, 2026 local-optimization study, Samoan transferability study, Peruvian cohort study, and rare SNP-array QC paper were read to exhaustion and source-linked method-audited.

## Reporting standard: PRS-RS

Wand et al. (2021), *Improving reporting standards for polygenic scores in risk prediction studies*, Nature, DOI [10.1038/s41586-021-03243-6](https://doi.org/10.1038/s41586-021-03243-6); PMID 33692554; PMCID [PMC8609771](https://pmc.ncbi.nlm.nih.gov/articles/PMC8609771/). The ClinGen Complex Disease Working Group and PGS Catalog collaboration presents the 22-item Polygenic Risk Score Reporting Standards (PRS-RS), updating GRIPS. The paper says the items specify the minimum information needed to interpret and reproduce a PRS. It also notes that, at publication, there were no uniformly agreed best practices for PRS development or widely adopted standards/regulations sufficiently tailored to assess clinical readiness. PRS-RS is a reporting framework, not a certificate of clinical validity or readiness.

The 22 items are:

1. Study type.
2. Risk-model purpose and predicted outcome.
3. Study design and recruitment.
4. Participant demographic and clinical characteristics.
5. Ancestry, including how it was inferred.
6. Genetic data, genome build, assay and QC, and imputation panel/quality where used.
7. Non-genetic variables and how they were measured.
8. Outcome of interest and ascertainment.
9. Missing-data handling for all model variables.
10. PRS construction and estimation, including variant selection, alleles and weights.
11. Risk-model type, reference group and time horizon.
12. Integrated risk-model description and fitting/selection.
13. PRS distribution.
14. Predictive ability.
15. Discrimination.
16. Calibration.
17. Subgroup analyses.
18. Risk-model interpretation and incremental performance.
19. Limitations.
20. Generalizability to intended populations.
21. Risk-model intended uses and clinical readiness.
22. Data transparency and availability, including reusable variant weights.

The protocol adaptation is to preserve the fields needed to establish identity, analytical validity, clinical validity and utility: score accession/version, trait/outcome, source GWAS identifier and training population, target population, genome build, effect alleles/weights, variant set and scoring method, direct/imputed status, imputation reference/quality, variant overlap/missingness, allele harmonization, all non-genetic variables and their measurement, independent non-overlapping validation, score distribution, discrimination/calibration, subgroup performance, uncertainty, comparison with conventional risk models, absolute-risk model and time horizon, limitations and intended use.

## PGS Catalog

Lambert et al. (2021), *The Polygenic Score Catalog as an open database for reproducibility and systematic evaluation*, Nature Genetics, DOI [10.1038/s41588-021-00783-5](https://doi.org/10.1038/s41588-021-00783-5); PMID 33692568; PMCID [PMC11165303](https://pmc.ncbi.nlm.nih.gov/articles/PMC11165303/). The Catalog is a curated open resource for published scores, including variants, effect alleles, weights and metadata for reproducibility, independent application and programmatic access.

Lambert et al. (2024), *Enhancing the Polygenic Score Catalog with tools for score calculation and ancestry normalization*, Nature Genetics, DOI [10.1038/s41588-024-01937-x](https://doi.org/10.1038/s41588-024-01937-x); PMID 39327485; PMCID [PMC12041910](https://pmc.ncbi.nlm.nih.gov/articles/PMC12041910/). The [PGS Catalog](https://www.pgscatalog.org/) and [pgsc_calc documentation](https://pgsc-calc.readthedocs.io/en/latest/) describe curated score metadata, scalable score calculation and ancestry-normalized reference distributions. Normalizing a score distribution is not evidence that effect sizes, discrimination, calibration or clinical utility transfer to the target ancestry.

## ACMG clinical points to consider

Abu-El-Haija et al. (2023), *The clinical application of polygenic risk scores: a points to consider statement of the American College of Medical Genetics and Genomics*, Genetics in Medicine, DOI [10.1016/j.gim.2023.100803](https://doi.org/10.1016/j.gim.2023.100803); PMID 36920474. The publisher's points-to-consider table emphasizes that PRS is not diagnostic, low PRS does not rule out disease risk, evidence for clinical management is limited, and monogenic disease should not be displaced by PRS. The statement distinguishes clinical validity from clinical utility and calls for transparent communication of limitations.

## ACMG laboratory points to consider

Reddi et al. (2023), *Laboratory perspectives in the development of polygenic risk scores for disease: a points to consider statement of the ACMG*, Genetics in Medicine, DOI [10.1016/j.gim.2023.100804](https://doi.org/10.1016/j.gim.2023.100804); PMID 36971772. The publisher's laboratory table highlights genotype analytical validation, reproducibility, reference-sample benchmarking, imputation performance and stability of actionability categories. A score-calculation tool is downstream of genotype generation and does not validate the underlying array calls.

## Clinical implementation evidence: eMERGE IV

Miller et al. (2026), *Patient and provider experiences with genome-informed risk assessments: a case series from eMERGE IV*, Genetics in Medicine Open, DOI [10.1016/j.gimo.2026.104506](https://doi.org/10.1016/j.gimo.2026.104506); PMCID [PMC13788772](https://pmc.ncbi.nlm.nih.gov/articles/PMC13788772/). The network returned risk assessments to 23,835 participants across 10 sites. The analyzed qualitative set was only 24 staff-selected cases from 6 sites after 64 submissions from 9 sites. It describes practical issues such as result disclosure, care coordination, PCP interactions, monogenic findings, mosaicism, anxiety and insurance concerns. It is not a prevalence estimate, comparative trial or demonstration that PRS-guided care improves outcomes.

The method audit records the principal limitations: voluntary staff-submitted cases, selection of unusual or support-intensive experiences, site variation, recall bias, subjective coding, no patient-level denominator for each experience, no standardized clinical outcome follow-up and no systematic adverse-event incidence measurement.

## 2026 transferability and calibration studies

**Samoan lipid PGS study.** Yapp et al. (2026), DOI [10.1016/j.xhgg.2026.100663](https://doi.org/10.1016/j.xhgg.2026.100663); PMCID [PMC13594622](https://pmc.ncbi.nlm.nih.gov/articles/PMC13594622/). Across 4,342 Samoan adults in five cohorts, the genome-wide LDL-C score matched 99.6%-99.7% of variants, while a curated pruning-and-thresholding score matched about 9% and performed near zero. The study also found a substantial difference in HDL-C score performance between Samoan-specific imputation and TOPMed R3 in the 2010 cohort. This supports mandatory variant/allele harmonization and reference-panel reporting; it does not demonstrate clinical utility or broad Pacific Islander generalizability.

**Peruvian cardiometabolic cohort.** Castañeda et al. (2026), Scientific Reports, DOI [10.1038/s41598-026-66700-0](https://doi.org/10.1038/s41598-026-66700-0); PMCID [PMC13781755](https://pmc.ncbi.nlm.nih.gov/articles/PMC13781755/). The analysis included 679 people from the high-altitude Puno CRONICAS cohort, 93.2% estimated Native South American ancestry. It used TOPMed imputation, PGS Catalog weights and PLINK v1.9 `--score`, then residualized scores against ten ancestry PCs. Associations were seen for several measured cardiometabolic traits, but the study did not establish absolute disease-risk calibration or clinical benefit.

**Local PRS optimization.** Kim et al. (2026), Nature Communications, DOI [10.1038/s41467-026-77770-z](https://doi.org/10.1038/s41467-026-77770-z); PMCID [PMC13785567](https://pmc.ncbi.nlm.nih.gov/articles/PMC13785567/). This two-biobank model-development/holdout-validation study reports improved discrimination after combining and locally optimizing published PRSs for CAD, breast cancer and prostate cancer. It did not test whether PRS-guided care improves real-world outcomes. The evaluation emphasizes discrimination, incremental explained variance and case enrichment; it does not establish a calibrated absolute disease probability over a specified horizon. The method audit records cohort selection, QC, outcome ascertainment, commercial disclosures and the need for prospective external validation.

## Protocol implications

1. A score must be named and versioned, with exact variants, effect alleles, weights and trait/outcome definition.
2. Validate underlying genotype calls separately from score computation; preserve direct versus imputed status, call QC, overlap, missingness, allele harmonization and calculator-specific missing-genotype defaults.
3. Require repeatability/reproducibility and appropriate reference benchmarking for the assay and score pipeline.
4. Ancestry normalization is not ancestry portability; require target-population validation and calibration, with an appropriate reference panel and variant-matching evidence.
5. A percentile is not an absolute probability. Absolute risk requires a validated model, baseline incidence, relevant covariates and a stated horizon; relative risk needs a defined reference group and time scale.
6. Report score distribution, predictive ability, discrimination, calibration, uncertainty, subgroup performance and incremental value beyond established risk factors in an independent, non-overlapping validation sample.
7. PRS is not diagnosis; low PRS does not rule out risk; do not use PRS alone to direct treatment or surveillance. Clinical utility requires evidence that score-guided care improves outcomes.

## Remaining limitations

- PRS-RS main article read through PMC; supplementary notes and tables were not read.
- ACMG clinical and laboratory statements were reviewed via official points-to-consider tables and PubMed records; complete full-text review remains open.
- The eMERGE case series and three 2026 studies are not prospective trials of PRS-guided clinical care.
- Detailed software comparison and input/QC boundaries are recorded separately in `docs/audits/2026-12-05-genetic-analysis-software-matrix.md`.


The complementary consumer-genotype confirmation and clinical-AI reporting/appraisal evidence is recorded in `docs/audits/2026-12-05-consumer-genetics-and-clinical-ai-validation-audit.md`.

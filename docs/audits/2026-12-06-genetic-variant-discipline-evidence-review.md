# Genetic variant discipline — evidence review (6 December 2026)

## Scope

This review completes the evidence tasks for the GeneticVariantDiscipline protocol work on branch `chat/genetic-variant-discipline-20261205`. It addresses five separate questions:

1. How often consumer-derived variant findings fail clinical confirmation.
2. Whether error depends on variant frequency, array design, and platform.
3. Whether missing or uncallable genotypes can be treated as negative.
4. What ACMG/AMP and ClinGen require for pathogenicity classification and reporting.
5. Whether consumer pharmacogenomic raw data can safely guide medication changes.

This is not a validation study of the AskRigor AI model. AI-model accuracy, calibration, leakage, and prospective clinical-impact validation remain separate research lanes requiring an owner-selected scope.

## Executive conclusions

- A consumer SNP-array raw-data call is an unverified assay result, not a clinical diagnosis.
- Rare-variant false-positive performance is strongly dependent on the array, variant frequency, and study population. There is no defensible universal false-positive percentage for all consumer DNA files.
- A missing, low-quality, or uncallable genotype is unknown, not a reference genotype and not a negative result.
- A potentially pathogenic or clinically actionable variant from consumer raw data requires confirmation by an appropriately validated clinical diagnostic assay before clinical action.
- Analytical validity, clinical validity, and clinical utility must be assessed separately.
- Variant classification must use the ACMG/AMP framework and relevant ClinGen Variant Curation Expert Panel specifications, with phenotype and inheritance evidence. A variant of uncertain significance (VUS) is not an actionable pathogenic finding.
- Pharmacogenomic raw data must not independently trigger a medication start, stop, or dose change. CPIC guidance explains how to use an available, interpretable genotype; it does not establish the validity of a consumer array call or recommend that every patient be tested. FDA drug-gene association tables are not blanket testing or prescribing recommendations.

## 1. Direct evidence on confirmation failure

### Tandy-Connor et al. (2018)

Retrospective case series from a clinical diagnostic laboratory, covering 49 patient samples referred between January 2014 and December 2016. The paper describes 26 unique variants; four were outside the laboratory's reporting range, leaving 43 variant findings for analysis. Of those 43 findings, 17 were not confirmed and 26 were confirmed. The authors report this as approximately 40% not confirmed.

Interpretation limits:

- The denominator is 43 variant findings in a selected clinical-referral series, not all consumers, all raw-data calls, or all variants in consumer files.
- The sample was not representative of the consumer population. Patients had already been referred for clinical confirmation.
- DTC providers, platforms, and source formats varied. Many results were transcribed into requisition forms or clinical notes rather than supplied as original raw data.
- Some variants were outside the clinical laboratory's reporting range and were not included in the confirmation denominator.
- Eight variant-classification discrepancies across five genes were also described, including third-party classifications that did not match the clinical laboratory's classification.

Conflict of interest: all authors were full-time employees of Ambry Genetics, the laboratory performing the confirmatory testing. This is a direct financial conflict related to the study's central recommendation that consumers obtain clinical confirmation. It materially downgrades the study's trustworthiness; it does not erase the observed laboratory discordance. The 40% result should be treated as a referral-series signal, not a population estimate.

Source: Tandy-Connor S et al. Genetics in Medicine. 2018;20:1515-1521. DOI: 10.1038/gim.2018.38. PMID: 29565420. PMCID: PMC6301953.

### Weedon et al. (2021)

Retrospective, paired diagnostic-accuracy evaluation comparing SNP-chip calls with sequencing in 49,908 UK Biobank participants, plus a small replication in 21 Personal Genome Project participants with 23andMe chip data and Veritas sequencing.

The central result is frequency-dependent performance:

| Variant frequency | Axiom PPV | BiLEVE PPV |
|---|---:|---:|
| More than 1% | 99.0% | 98.7% |
| Below 0.001% | 16.1% | 9.4% |

For pathogenic BRCA1/2 variants, aggregate sensitivity was 34.6%, specificity 98.3%, PPV 4.2%, and NPV 99.9%. Array-specific BRCA PPV differed substantially: 16.9% for Axiom and 0.7% for BiLEVE. The paper also reports 43 pathogenic BRCA variants in 70 participants that were present in sequencing data but not detected by either chip despite being assayed.

In the 21-person Personal Genome Project replication, 20 of 21 people had at least one false-positive rare pathogenic variant. This replication is directionally important but too small to establish a universal rate.

No-call and missingness handling: the study applied quality-control filters, excluded sites without adequate sequencing, and showed four inconclusive Axiom BRCA results with more than 5% missing genotypes. These are not negative results. The study's low sensitivity also shows why a negative array result cannot rule out a rare pathogenic variant.

Funding and conflicts: the authors report UK Biobank, University of Exeter, Wellcome Trust, and NIHR support, and state that funders had no role in the work. No relevant author conflicts were declared.

Interpretation limits:

- These are estimates for the specific array designs and cohorts studied, not a universal rate for every current DTC provider.
- The PGP replication included only 21 people.
- PPV depends on prevalence and the tested variant set; it must not be presented as a general probability for every consumer result.
- A high NPV in a low-prevalence setting does not make a negative array result suitable for ruling out disease when symptoms or family history warrant clinical evaluation.

Source: Weedon MN et al. BMJ. 2021;372:n214. DOI: 10.1136/bmj.n214. PMID: 33589468. PMCID: PMC7879796.

### Blout and Zawatsky et al. (2021)

This research-biobank study compares array-based findings with sequencing-based confirmation and examines the practical return of actionable genomic results. It provides additional evidence that assay-level discrepancies matter in a biobank workflow. Its cohort, selected genes, and variant-level denominators differ from both the Tandy-Connor referral series and the Weedon population-based evaluation. Its percentages should therefore not be pooled with either study or represented as a consumer-wide error rate.

Source: Blout Zawatsky et al. American Journal of Human Genetics. 2021. DOI: 10.1016/j.ajhg.2021.10.005. PMID: 34752750. PMCID: PMC8715145.

### Supporting clinical and consumer-context sources

- Horton R et al. Direct-to-consumer genetic testing. BMJ. 2019;367:l5688. DOI: 10.1136/bmj.l5688. Clinical discussion of interpretation and the need to keep consumer testing distinct from clinical diagnosis.
- Moscarello T et al. Direct-to-consumer raw genetic data and third-party interpretation services: more burden than bargain? Genetics in Medicine. 2019;21:539-541. DOI: 10.1038/s41436-018-0097-2. Commentary on the limitations and downstream burden of third-party raw-data interpretation.
- Ormondroyd et al. 2023 systematic review of the direct-to-consumer genetic-testing experience. PMID: 36994636. This informs consumer and healthcare-professional experience, not analytical accuracy.

These contextual sources do not replace the direct paired-array/sequencing studies.

## 2. No-call, missing genotype, and negative-result handling

The PubMed and Europe PMC searches did not identify a representative study quantifying no-call prevalence across current DTC raw-data vendors. The strongest directly relevant evidence in this review is the Weedon study's explicit use of quality-control exclusions, sequencing-coverage exclusions, and inconclusive BRCA calls.

Protocol consequence:

- A no-call, missing genotype, low-confidence call, failed probe, or insufficient-coverage result must be represented as unknown or inconclusive.
- It must never be silently converted to the reference genotype, a normal result, or a negative clinical finding.
- A missing result cannot be used as evidence that a pathogenic variant is absent.
- Imputation or statistical inference must not be substituted for a validated clinical genotype when making an individual medical decision.
- A negative result from a limited array cannot override a relevant phenotype, family history, or clinical indication for diagnostic testing.

## 3. ACMG/AMP and ClinGen classification requirements

### ACMG/AMP

Richards et al. (2015) establishes the five-tier classification framework: pathogenic, likely pathogenic, uncertain significance, likely benign, and benign. Classification uses weighted evidence categories, including population frequency, computational evidence, functional evidence, segregation, de novo status, allelic data, and phenotype.

The framework does not turn an analytically unverified consumer array call into a clinically valid result. Analytical validity must be established separately before classification is applied to an individual result.

A VUS must not be used as a basis for clinical decision-making. Reports should preserve the five-tier category, evidence codes and strengths, condition and inheritance context, source and review status, and classification date.

Source: Richards S et al. Genetics in Medicine. 2015;17:405-424. DOI: 10.1038/gim.2015.30. PMID: 25741868. PMCID: PMC4544753.

### ClinGen Sequence Variant Interpretation guidance

The ClinGen SVI Working Group recommendations refine how specific ACMG/AMP evidence codes are applied. In particular:

- PVS1 must be assigned according to the gene's disease mechanism, transcript relevance, and predicted loss-of-function consequence; not every truncating-looking call qualifies.
- Functional evidence under PS3/BS3 must be assessed against the validation, controls, assay relevance, and calibration of the functional assay.
- Where a ClinGen Variant Curation Expert Panel has published gene- or disease-specific specifications, those specifications should be preferred over unmodified generic rules.
- Conflicting assertions, population frequency, transcript choice, normalization, and the strength of evidence must be documented rather than collapsed into a database label.

Sources:
- Abou Tayoun AN et al. Recommendations for interpreting the loss of function PVS1 ACMG/AMP variant criterion. Human Mutation. 2018. PMID: 30192042. PMCID: PMC6185798.
- Brnich SE et al. Recommendations for application of the functional evidence PS3/BS3 criterion using the ACMG/AMP sequence variant interpretation framework. Genome Medicine. 2019. PMID: 31892348. PMCID: PMC6938631.

## 4. Pharmacogenomics: CPIC and FDA boundaries

CPIC guidelines are designed to help clinicians interpret available pharmacogenetic results for specific gene-drug pairs. They do not establish that a particular consumer raw-data file is analytically valid, and they do not constitute a blanket recommendation that every patient should be tested.

A clinically meaningful pharmacogenomic phenotype may require more than one SNP. Depending on the gene, interpretation can require:

- correct star-allele assignment;
- phasing and haplotype information;
- copy-number or structural-variant assessment;
- coverage of relevant decreased-function, no-function, and increased-function alleles;
- validated genotype-to-phenotype translation; and
- a current drug-specific CPIC recommendation and relevant prescribing information.

A consumer array may test only selected markers and may not resolve the required diplotype or copy number. A partial marker match must not be presented as a definitive metabolizer phenotype.

The FDA Table of Pharmacogenetic Associations is a reference to drug-label associations. The presence of a gene-drug association in labeling is not, by itself, a recommendation to test every patient or a sufficient basis for a medication change. FDA direct-to-consumer test guidance and the authorized labeling of specific DTC products must be read at the product and claim level; authorization of one limited report does not validate arbitrary raw-data exports or third-party interpretations.

Protocol consequence:

- Do not start, stop, or change a medication or dose solely on the basis of a consumer raw genotype or third-party interpretation.
- Confirm potentially actionable genotypes with an appropriately validated clinical test.
- Apply the current CPIC guideline and relevant FDA-approved labeling only after the genotype and phenotype are established.
- Refer medication decisions to the prescribing clinician and, where appropriate, a pharmacogenomics-trained pharmacist.
- Record when the available data are insufficient to assign a star allele, diplotype, copy number, or metabolizer phenotype.

Official resources:
- CPIC guidelines: https://cpicpgx.org/guidelines/
- FDA Table of Pharmacogenetic Associations: https://www.fda.gov/medical-devices/precision-medicine/table-pharmacogenetic-associations
- FDA Direct-to-Consumer Tests: https://www.fda.gov/medical-devices/in-vitro-diagnostics/direct-consumer-tests

## 5. Protocol requirements supported by this evidence

The GeneticVariantDiscipline module should require the following sequence:

1. Establish file provenance, participant/sample identity, source vendor, array or sequencing platform, chip version, raw-file format, and date.
2. Establish genome build, strand orientation, allele coding, chromosome/position, transcript, and reference/alternate allele before interpreting a call.
3. Assess genotype quality, probe performance, missingness, call confidence, and assay coverage. Keep no-calls as unknown.
4. Normalize and annotate the variant, including transcript-aware HGVS representation and relevant variant class.
5. Separate analytical validity from clinical validity and clinical utility.
6. Confirm a potentially pathogenic or actionable raw-data finding with a validated clinical diagnostic assay before medical action.
7. Apply ACMG/AMP criteria and relevant ClinGen VCEP specifications, documenting evidence codes, strengths, conflicts, classification date, and review status.
8. Assess phenotype, inheritance, segregation, penetrance, and alternative explanations. Do not infer disease from a variant label alone.
9. Keep VUS and uncertain evidence non-actionable.
10. For pharmacogenomics, require validated star-allele/diplotype/phenotype assignment, copy-number and phasing where relevant, and a current drug-specific CPIC/FDA interpretation. Do not independently change medication.
11. Report both positive and negative limitations, including untested variants, array coverage gaps, no-calls, and the fact that a negative raw-data result cannot rule out disease.
12. Preserve source provenance, version, evidence citations, uncertainty, and the date of the interpretation. Reassess when a classification or guideline changes.

## 6. Evidence weighting and unresolved gaps

- Highest weight for array error estimates: Weedon et al. (2021), because it is a large paired comparison against sequencing with frequency-stratified metrics and a separate, albeit small, replication cohort.
- Important but downgraded: Tandy-Connor et al. (2018), because it directly documents clinical confirmation failures but uses a selected referral sample and has a direct diagnostic-laboratory employment conflict of interest.
- Corroborative, not pooled: Blout Zawatsky et al. (2021), because the research-biobank workflow and denominators differ.
- Guidance rather than empirical accuracy evidence: ACMG/AMP, ClinGen, CPIC, and FDA sources.
- Qualitative consumer-context sources and forum material must not be used to estimate false-positive prevalence or clinical validity.

Still unresolved:

1. Representative, current vendor-by-vendor accuracy of consumer raw-data exports.
2. DTC-specific no-call prevalence and how vendors encode no-calls in downloadable files.
3. Direct measurement of patient harms and downstream clinical decisions after false-positive raw-data interpretations.
4. Independent prospective validation of AI-generated variant interpretations, including calibration, subgroup performance, and model/version changes.

The fourth item is a separate AI-validation project. It should not be silently treated as completed by this protocol review; research depth and scope remain an owner decision.


### Versioning of professional and regulatory guidance

CPIC and FDA pages were checked on 6 December 2026. The CPIC guideline index and FDA pharmacogenetic association table are maintained resources rather than immutable study versions. When applying a specific drug-gene recommendation, record the exact CPIC guideline title, publication/update date, allele-definition version, and the FDA label/table revision available at the time of interpretation. A later update may change the recommended action.

## 6 December 2026 — continued AI-assisted genetic interpretation review

### Newly audited full-text studies

**1. Benchmarking generative-AI variant literature retrieval and summarization — Genome Biology (2026), DOI 10.1186/s13059-026-04237-1, PMCID PMC13780214.**

The full article was read to exhaustion and passed a source-linked study-method audit. It compared five platform configurations on 40 curated variants (20 germline and 20 somatic), with six expert reviewers blinded to tool identity. VarChat scored 4.33/5 for overall expert-rated summary accuracy; GPT-4o (May 2024) scored 3.74/5. In the 20-variant germline subset, the scores were 4.27 and 3.53 respectively. These are ordinal summary-quality ratings, not clinical pathogenicity-classification accuracy.

The most important finding is the concrete identity-matching failure: a summary for EGFR A289V cited literature about A289D. Another summary assigned a BRCA1 variant to the wrong protein domain. Performance also deteriorated when literature was sparse. Each tool was run once per variant, so repeatability was not measured. One author reported a consultancy relationship with enGenome; the retrieved text does not establish whether that relationship was connected to VarChat.

**2. Reasoning LLM evidence extraction for ACMG/AMP PS4 — medRxiv preprint (February 2026), DOI 10.64898/2026.02.18.26346543, PMCID PMC13826643.**

The full submitted-version preprint was read to exhaustion and passed a source-linked method audit. It tested Gemini 2.5 Pro, GPT-5, o3, o4-mini and Claude Sonnet 4 against an expert-curated truth set of 281 publication-variant pairs from 275 papers, 58 genes and 128 variants. Variant detection accuracy ranged from 93.6% to 97.9%. Exact PS4-eligible proband-count concordance ranged from 73.0% (Claude Sonnet 4) to 91.1% (Gemini 2.5 Pro).

This is unusually relevant evidence for one ACMG criterion, but it is not full ACMG/AMP classification. Errors included phenotype relevance, inheritance/zygosity, family relatedness and duplicate-case counting. Repeated-run stability declined on high-complexity papers, and prompt v7 affected models differently. The guideline digest itself was generated by Gemini and was not separately benchmarked. The authors report that benchmarking exposed errors in the expert truth set, which then required reassessment.

**Arithmetic correction discovered in this paper:** the text says that 22 of 28 negative-control pairs were correctly rejected and prints 75.56%. The stated count and denominator calculate to 78.57%, not 75.56%. The supplement has not yet been inspected, so it remains unresolved whether the numerator or denominator is misstated. Do not repeat the printed percentage as if it matches 22/28.

The preprint reports NIH support and AWS infrastructure, including access to Claude Sonnet through Bedrock. Two authors list a Loka affiliation; the acquired text did not establish the commercial role of Loka or provide a clear competing-interest statement.

**3. Precision Grounding — submitted-version preprint associated with the 2026 International Journal of Medical Informatics article, DOI 10.1016/j.ijmedinf.2026.106424, PMCID PMC13222032.**

The full submitted-version manuscript was read to exhaustion and passed a source-linked method audit. It tested GPT-4o with CATT precision grounding, which retrieves exact-identifier records from ClinGen, ClinVar and GenCC, against GPT-4o with generic web-search grounding on 50 selected variants. Expert-rated accuracy increased from 4.02 to 4.76/5 and completeness from 4.10 to 4.94/5.

The study supports a narrow conclusion: exact-identifier retrieval from curated databases can improve variant-summary quality in this benchmark. It does not establish final ACMG/AMP classification, clinical utility or generalization to other LLMs. Ten variants were used in earlier model/evaluation-method selection phases and were included again in the final 50-variant comparison. The pipeline still required manual attachment of CATT outputs to GPT-4o. OpenAI Researcher Access Program support was disclosed.

The published journal abstract was also screened. It adds a MedRAG comparator and reports that web-search grounding performed better than MedRAG in this task because of limitations in the relevance of MedRAG's database information. The final publisher full text was not obtained; the detailed audit applies to the submitted manuscript, not the final journal version.

**4. LLM-assisted reanalysis of unsolved rare-disease genomes — NEJM AI (2026), DOI 10.1056/aics2501343, PMCID PMC13417654.**

The full article was read to exhaustion and passed a source-linked method audit. It evaluated an explanation-first OpenAI o3-deep-research workflow on four retrospective cohorts totaling 376 previously unsolved cases: 100 neurodevelopmental, 61 neuromuscular, 200 sudden unexpected death in pediatrics and 15 early-psychosis cases.

The study reports 18 new local diagnoses (18/376, 4.8%; 95% CI 2.9–7.5). Seven were rediscoveries of diagnoses established elsewhere but missing from the local record; the other 11 were previously unrecognized locally. The consequential diagnoses required expert ACMG/AMP adjudication and CLIA-certified confirmation before being returned to families. A suspected 22q11.2 deletion inferred from genotype-quality patterns was subsequently confirmed by whole-genome sequencing. The S1PR1–vitiligo observation was only a hypothesis for follow-up, not a confirmed disease association.

This is the strongest clinical-impact signal in the reviewed AI studies because it reports confirmed diagnoses returned to families. It is nevertheless retrospective, single-institution and uncontrolled. There was no contemporaneous human-only reanalysis arm, no prospective comparison, no time-and-motion or cost analysis, and no patient-outcome or harm follow-up. The LLM interpreted filtered, annotated variant tables; it did not call or re-annotate raw sequencing reads. OpenAI and the Boston Children's Hospital Innovation and Digital Health Accelerator supported prompt development and model testing. The separate disclosures PDF and supplementary appendices were not retrieved.

**5. VUS.Life — Scientific Reports (2026), DOI 10.1038/s41598-026-54844-y, PMCID PMC13421479.**

The full article was read to exhaustion and passed a source-linked method audit. VUS.Life is not a generative LLM classifier: it embeds VEP-annotated variant reports with MPNet, MedEmbed or Google text embeddings and predicts using k-nearest-neighbor voting.

Training used 18,551 ClinVar variants; held-out testing used 649 variant-disjoint ClinGen expert-panel variants across eight genes. Internal leave-one-out MCC was 0.895–0.989, but held-out performance was substantially lower and gene-dependent. For example, FBN1 MCC ranged from 0.188 to 0.653 and PAH from 0.516 to 0.607. ATM and PALB2 test sets were too small or degenerate for generalization claims. A separate FBN1 UDM set reported 97.13% sensitivity among 348 pathogenic variants, but contained no benign controls and therefore cannot establish specificity.

This is a useful example of variant-disjoint ClinVar-to-ClinGen validation and of why external performance and class imbalance matter more than internal cross-validation alone. It does not integrate patient phenotype or inheritance, validate genotype calls, or measure clinical utility. Two authors filed a patent application directly related to vector-embedding variant pathogenicity prediction, despite the paper declaring no competing interests. This is a material potential conflict and must be disclosed.

### Abstract-only study

**Calibration and evaluation of machine-learning algorithms for missense variant classification under ACMG/ClinGen recommendations — Genetics in Medicine (2026), DOI 10.1016/j.gim.2026.102606, PMID 42159056.**

The abstract was retrieved, but the full text could not be obtained after DOI, title, PMID and public-copy searches. The abstract reports that REVEL performed best overall; AlphaMissense was more effective for autosomal-dominant haploinsufficiency genes; and AlphaMissense and PrimateAI-3D were complementary under PP3/BP4. It reports that updated PP3/BP4 application upgraded more than 10% of ClinGen VUS to likely pathogenic and downgraded fewer than 3% to likely benign. Methods, calibration details, subgroup results, funding and conflicts remain unaudited. These are abstract-level findings only.

### Cross-study synthesis

The expanded evidence supports several distinct conclusions:

1. **Variant-to-paper matching is a hard gate.** The Genome Biology benchmark documents a paper about a different EGFR substitution being used to summarize the queried variant. The PS4 benchmark also identifies partial variant matching, alternate nomenclature, family-counting and phenotype-relevance errors. A summary must not contribute evidence unless the paper's tested variant is matched to the exact normalized target variant or a demonstrably equivalent representation. If matching is unresolved, the system should abstain.

2. **Evidence extraction is not classification.** ChatTogoVar, AutoPM3, Precision Grounding and the PS4 benchmark test retrieval or extraction tasks. They do not validate a complete ACMG/AMP classification workflow. The PS4 preprint tests one criterion only.

3. **Internal validation can overstate external performance.** VUS.Life has very high leave-one-out MCC but substantially lower, gene-dependent held-out ClinGen MCC. AI-CURA reports 96% exact agreement on a selected 150-variant set, but 81.3% of its development variants were already in ClinVar/ClinGen before model training, and the authors cannot exclude training contamination.

4. **There is a real but preliminary clinical-impact signal.** The NEJM AI study reports 18 confirmed new local diagnoses among 376 previously unsolved cases. Seven were rediscoveries; 11 were previously unrecognized locally. This supports further prospective evaluation, not a claim of superiority to contemporary human review.

5. **Calibration, class balance, abstention and repeatability must be reported separately.** High accuracy or F1 can be misleading when a test set is dominated by pathogenic variants. Confidence scores based on neighbor agreement or model self-confidence are not calibrated clinical probabilities. The PS4 study also shows that complex papers and prompt changes can materially affect results.

6. **The evaluated model versions are historical.** The Genome Biology benchmark used GPT-4o from May 2024; Precision Grounding used GPT-4o; the NEJM AI clinical study used o3-deep-research-2025-05-28; and the PS4 benchmark used model versions available in early 2026. None establishes the performance of current GPT-6.2 or current commercial systems.

### Implemented HRP addition — exact variant-to-publication matching

The current GeneticVariantDiscipline rule already required model/version provenance, independent external validation, clinically adjudicated reference labels, calibration, subgroup coverage, human review and prospective utility evidence. The new studies exposed one omission: variant identity was checked for the input call, but the rule did not explicitly require a hard exact-variant-to-publication evidence-matching gate. The owner authorized implementation on 7 December 2026.

Implemented in HRP 20.6.56:

- Identify the AI task being evaluated: variant matching, literature retrieval, evidence extraction, criterion application, pathogenicity prediction, final classification, phenotype-based prioritization or clinical decision support.
- For every literature-derived evidence item, verify the exact variant using normalized build, chromosome, position, REF/ALT, transcript and HGVS representation. Record whether the match is exact, deterministically normalized, heuristic or unresolved.
- Do not apply evidence from a different substitution, transcript or nearby variant. If identity cannot be resolved, abstain and do not count the evidence toward ACMG/AMP classification.
- Benchmark variant matching, evidence extraction, criterion application and final classification separately. Report false matches, missed matches, precision, recall, abstention/coverage, repeatability and prompt/model-version sensitivity.
- Do not treat expert-rated summary quality or an LLM-as-judge score as clinical classification accuracy.

This complements the existing genotype-call analytical-validity gate; it does not replace it. The new rule also distinguishes gene-level/mechanism-level evidence from variant-specific evidence, so legitimate broader context remains usable without being misrepresented as direct evidence for the queried substitution.

### Community evidence and access limits

Reddit discussions previously reviewed included anecdotal reports of disagreement between AI interpretations of raw consumer DNA files, limited consumer-test coverage being mistaken for a genome-wide negative, VUS-related uncertainty, and AI-assisted hypothesis generation. These are not representative samples and cannot estimate error rates or typicality. They are useful only as qualitative failure-mode leads.

The YouTube comment audit was attempted, but comment retrieval stopped at the tool's elapsed-time boundary. No YouTube prevalence or directional claim is made.

### Remaining research gaps

- Retrieve and inspect the NEJM AI supplementary appendices and disclosures, especially prompt iterations, case-level details and author disclosures.
- Retrieve the PS4 preprint's supplementary negative-control table to resolve the 22/28 versus 75.56% arithmetic discrepancy.
- Obtain the final journal full text and supplements for Precision Grounding; the current detailed audit is of the submitted manuscript.
- Obtain the full text and supplements for the 2026 missense-calibration study; current evidence is abstract-only.
- Seek independent, post-cutoff, multicenter and ancestry-stratified validation across more genes and variant classes.
- Identify prospective controlled studies comparing AI-assisted reanalysis with contemporary human-only reanalysis, measuring diagnostic yield, time, clinician effort, management change, harms and patient outcomes.

**Boundary:** no personal genome was analyzed; no consumer vendor was benchmarked; no current-model performance claim was made; no clinical service or deployment was built. This research informs protocol safeguards only and does not establish AskRigor's own diagnostic performance.\n

# Consumer SNP-array rare-variant accuracy: source audit

**Status:** First-pass full-text audit completed; source-linked method audit validated with explicit unresolved fields. This is a diagnostic-accuracy evidence audit, not clinical validation of any current vendor or of AskRigor.

## Primary study

Weedon et al., *Use of SNP chips to detect rare pathogenic variants*, BMJ 2021;372:n214. DOI: 10.1136/bmj.n214; PMID: 33589468; PMCID: PMC7879796. [BMJ article](https://www.bmj.com/content/372/bmj.n214) · [Full text](https://europepmc.org/articles/PMC7879796)

The full article was read to exhaustion. A later correction, BMJ 2021;372:n792 (DOI: 10.1136/bmj.n792), changes the open-access licence from CC-BY-NC to CC-BY; it does not change the scientific results. [Correction](https://www.bmj.com/content/372/bmj.n792)

## Design and population

This was a retrospective paired diagnostic-accuracy comparison of SNP-array genotype calls against sequencing. The UK Biobank analysis included 49,908 participants with both chip data and exome sequencing: 45,871 Axiom and 4,037 BiLEVE. The study also examined 21 self-selected Personal Genome Project participants with historical 23andMe Illumina-array data (2012-2019) and Veritas whole-genome sequencing.

The UK Biobank sample was selected from a cohort recruited at ages 40-69 near assessment centres; the invitation participation rate was 5.5%. The 21-person PGP sample is small and self-selected. Neither cohort establishes performance for every consumer company, current chip version, or population.

The sequencing comparator required more than 15 reads for genome-wide comparisons; poorly sequenced sites were excluded. BRCA positive calls were visually reviewed in Integrative Genomics Viewer. The paper states that reporting followed diagnostic-accuracy and clinical molecular-test validation standards.

## Main results

| Variant group / outcome | Axiom | BiLEVE |
|---|---:|---:|
| Common variants, MAF above 1%: mean PPV | 99.0% | 98.7% |
| Very rare variants, MAF below 0.001%: mean PPV | 16.1% | 9.4% |
| Very rare variants, MAF below 0.001%: sensitivity | 29.5% | 4.4% |
| BRCA1/2 per-array PPV | 16.9% | 0.7% |

**Important denominator note:** Table 1 reports simple means and standard errors of per-variant metrics. The 16.1% and 9.4% values are not pooled call-level fractions. Dividing aggregate counts such as 708/4,239 or 46/518 will not reproduce those per-variant means and must not be presented as a recalculation of them.

For the BRCA analysis, pooled PPV was 4.2% and pooled sensitivity 34.6%; the pooled values conceal the substantial per-array difference shown above. The authors also reported 43 BRCA variant observations in 70 participants that were present in sequencing but not detected by either array despite being assayed.

In the 21-person PGP comparison, 20 participants had at least one false-positive rare pathogenic call. The paper reported 47/47 rare pathogenic SNVs and 25/34 likely protein-truncating indels as incorrectly genotyped in that sample. These are results from a very small selected dataset, not population prevalence estimates.

## Interpretation for a conservative protocol

1. Genotype-call analytical validity is separate from the pathogenicity classification of the variant. A pathogenic label does not prove that a consumer array correctly measured the person's genotype.
2. Rare positive consumer-array calls should be treated as candidates, not clinical findings, until appropriately confirmed by a clinical laboratory using a method suited to the variant class and region.
3. Negative results are also limited: low sensitivity for very rare variants and variants absent from the array mean that a negative export does not exclude unassayed variants or genetic risk.
4. Reported PPVs belong to the specific arrays, cohorts, allele-frequency strata and reference methods studied. They must not be copied as universal error rates for current consumer platforms.
5. The study measured genotype accuracy and an observational cancer-registry association; it did not measure downstream clinical harms, the rate of medical action, or clinical utility of an AskRigor workflow.

## Methodological limits still open

- Supplementary figures A-C were identified on the BMJ article page but were not retrieved and read in this pass.
- The full text gives no registry identifier or linked dated protocol/analysis plan; blinding of genotype review is not clearly reported.
- The PGP comparison is only 21 people and cannot provide a stable estimate of performance across consumer vendors.
- The article does not validate newer consumer-array versions or every vendor's current calling pipeline.
- The study does not establish clinical utility or measure downstream harms.

## Funding and conflicts

The article reports UK Biobank resource and University of Exeter HPC support, plus Wellcome Trust and NIHR support for a senior investigator. It states that funders had no role in design, collection, analysis, publication or manuscript preparation. Authors declared no relevant financial relationships or other competing interests.

## Protocol boundary

The findings justify conservative safeguards now: explicit assay provenance and coverage, distinct call states, no conversion of missing/no-call/unassayed data to reference, classification only after call validation, and clinical confirmation of consequential rare positives. They do not justify claiming measured accuracy or superiority for AskRigor. Paired array/sequencing data from the actual platform and version would be required to estimate those platform-specific metrics.

## Related platform-specific rare-variant QC workflow

Sun et al. (2021), *A novel quality-control procedure to improve the accuracy of rare variant calling in SNP arrays*, Frontiers in Genetics, DOI [10.3389/fgene.2021.736390](https://doi.org/10.3389/fgene.2021.736390); PMCID [PMC8577504](https://pmc.ncbi.nlm.nih.gov/articles/PMC8577504/). The full text was read and a source-linked method audit was completed.

The study developed a four-part procedure on the Taiwanese TWB 2.0 custom Axiom array: batch-based advanced normalization, rare-heterozygote adjustment using replicated probe signals, array/WGS allele-frequency concordance filtering, and qPCR/Sanger confirmation of heterozygous calls in familial hypercholesterolemia, thrombophilia and MODY panels. It analyzed 43,433 participants, used 3,370 WGS samples for allele-frequency comparison, and evaluated the workflow in a separate 5,358-sample array dataset.

For variants with MAF ≤0.01%, the table reports post-QC PPV of 100% for FH, 85.19% for thrombophilia and 72.22% for MODY. These are results for this custom Axiom platform, population and disease panels, not universal performance for consumer arrays. The method depends on raw probe signals, replicate probes and platform-specific normalization; it cannot be reproduced from a plain called-genotype text export.

Important limitations and an internal discrepancy:

- The abstract reports 43,433 analyzed people while the Methods section says 43,531 were recruited.
- Only 1.35% of negative calls were examined for NPV; the exact denominator and sampling method are not clear enough to generalize a 100% NPV claim.
- The external-validation Results prose reports 66.67% MODY PPV, but Table 1 shows 2 true positives and 0 false positives (100%). The paper does not reconcile the discrepancy; it remains unresolved.
- The WGS allele-frequency comparison used a different cohort from the array cohort, which the authors acknowledge may explain some frequency discordance.
- The external validation remained in the Taiwanese custom-Axiom setting; it was not cross-vendor or cross-ancestry replication.

This paper is useful as an example of what platform-specific raw-signal QC and experimental confirmation can look like. It does not support claims about current consumer-vendor accuracy or generalization to other chips.

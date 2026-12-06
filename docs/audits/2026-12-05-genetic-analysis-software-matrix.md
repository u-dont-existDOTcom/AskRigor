# Genetic analysis software: input types, capabilities and boundaries

**Reviewed:** 5 December 2026. This is a capability map, not a recommendation to upload personal genomes to a third-party service. Software versions and supported formats change; verify the installed version and its exact documentation before a real analysis.

## The critical separation

There is no single package that validates a consumer SNP-array genotype end to end. The pipeline has distinct layers:

1. **Raw array signal and genotype calling:** platform-specific intensity files, manifests and clustering.
2. **Called-genotype QC:** sample/variant call rates, allele frequencies, heterozygosity, sex checks, relatedness, Hardy-Weinberg checks and batch effects.
3. **Variant representation and annotation:** genome build, coordinates, REF/ALT, strand, multiallelic normalization and predicted consequences.
4. **Imputation:** inferred dosages using a specified reference panel, with imputation quality reported.
5. **PRS calculation:** score weights applied to harmonized measured or imputed genotypes.
6. **Clinical interpretation:** independent validation, calibration, subgroup performance, absolute-risk model and evidence of clinical utility.

A text export of called genotypes usually lacks the raw probe intensities and cluster data required for cluster-level assay QC. Downstream tools can process the calls, but cannot reconstruct those missing measurements or prove that an array call was analytically correct.

## Tool matrix

| Tool | Typical input | What it does | What it does not establish |
|---|---|---|---|
| Illumina GenomeStudio | Illumina microarray data and platform resources | Normalization, intensity analysis, clustering, genotype calling, SNP statistics and sample outlier review | Clinical pathogenicity, cross-platform accuracy or PRS clinical utility |
| Thermo Fisher Axiom Analysis Suite | Platform-matched Axiom CEL files and library/annotation files | Sample/plate QC, genotype calling and probe-set QC. Best Practices combines sample/plate QC and genotyping; Sample QC alone does not produce genotype calls | Applicability to other vendors/platforms or clinical validity |
| PLINK 2 | PGEN/PVAR/PSAM, BED/BIM/FAM, or converted VCF/BCF/BGEN data | General genotype handling, sample/variant missingness filters, allele-frequency and other QC summaries, PCA and weighted score calculation | Raw array intensity/cluster QC or proof that input genotype calls are true |
| Hail | Genotype MatrixTable with GT; DP/GQ fields when available | Scalable per-sample and per-variant QC; can compute call rate, missing calls, allele frequencies and related statistics | Raw array intensity QC, clinical classification or a validated PRS by itself |
| bcftools | VCF/BCF | VCF manipulation, reference checking, left-alignment/normalization of indels with a FASTA reference, multiallelic splitting and filtering | Strand resolution, genotype-call accuracy or clinical classification |
| Ensembl VEP | VCF, HGVS, variant identifiers, SPDI or coordinate/allele inputs | Gene/transcript/protein and regulatory consequence annotation; can add allele-frequency and phenotype/disease annotations | Analytical validity or a pathogenic/benign classification on its own |
| Michigan Imputation Server | QC-prepared VCF, genome build and selected reference panel | Phasing and genotype imputation; allows an imputation r² filter | Direct measurement of imputed variants or portability of a reference panel to every ancestry |
| pgsc_calc | PGS Catalog score files plus supported VCF or PLINK genotype inputs | Reproducible score calculation, variant matching and ancestry-normalized score workflows | Genotype calling, raw array QC, independent clinical validation or clinical utility |
| PRSice-2 | GWAS summary-statistics base file plus target PLINK binary or BGEN genotypes | Variant matching, clumping/thresholding, imputation INFO filtering and PRS calculation using dosage data | Raw array QC or validation that the input calls/weights are clinically appropriate |
| PLINK 2 `--score` | Harmonized allele/weight file plus genotype/dosage matrix | Computes weighted sample scores from genotype/dosage data | Score identity, allele harmonization, clinical validity or clinical utility unless these are checked separately |

## Important defaults and traps

- **PLINK 2:** `--score` uses allele dosages and, by default, mean-imputes missing genotypes using allele frequency. `no-mean-imputation` changes that behavior. The missing-genotype policy must be checked and recorded rather than accepted silently.
- **PRSice-2:** target data are PLINK binary or BGEN, not raw array intensities or arbitrary consumer text. Its documentation describes base GWAS effect allele, effect size, p-value and SNP-ID requirements, target INFO filtering for imputed data, genotype missingness filtering and dosage thresholds. Check defaults and allele labels carefully.
- **pgsc_calc:** it uses curated PGS Catalog definitions and harmonizes score variants to target genotypes. Its matching/overlap output is a necessary QC result, not proof that unmatched variants or imputation are harmless. It does not validate the original array calls.
- **bcftools norm:** left-alignment/normalization requires a reference FASTA. Its `--check-ref s` can swap alleles in some cases but explicitly does not fix strand issues; do not use it as a strand-flipping repair.
- **Michigan Imputation Server:** build and reference panel matter. Its documentation says that selecting `Mixed` skips the allele-frequency check and produces no QC report. Do not treat an imputed dosage as a directly measured genotype, and report the panel, phasing, quality threshold and retained variant counts.
- **Hail:** `sample_qc` requires genotype calls (GT); DP/GQ statistics are only produced when those fields exist. A MatrixTable derived from a text export cannot recover missing raw array intensities.
- **Axiom Analysis Suite:** the documented Sample QC workflow performs sample/plate QC but does not produce genotype calls; the Best Practices workflow performs QC and then genotypes passing samples. The Genotyping workflow can genotype imported CEL files regardless of sample/plate QC, which the manual warns may reduce result quality.
- **VEP/SnpEff:** predicted consequence annotation is not ACMG/AMP classification. Classification requires exact variant identity, valid evidence and current gene/disease-specific specifications.

## Practical conservative pipeline

1. Preserve the original file and record its provenance: vendor/laboratory, chip and manifest version, export date, genome build, strand/orientation and whether raw intensities or only called genotypes are available.
2. If raw intensities are available, use the matching platform's validated calling/QC workflow and retain sample/plate/probe metrics. Do not substitute PLINK/Hail QC for platform cluster review.
3. Convert only after establishing the source build and allele convention. Normalize against the correct reference; resolve strand and multiallelic ambiguity rather than guessing.
4. Run called-genotype QC on the actual available fields. Distinguish reference calls, alternate calls, no-calls, unassayed loci, unreliable calls and imputed calls.
5. If imputation is used, record reference panel, phasing method, genome build, imputation INFO/R² threshold, variant overlap and excluded variants. Ancestry compatibility must be justified.
6. For a PRS, use a named, versioned score with exact weights and effect alleles. Report score matching, missingness, calculator defaults, direct/imputed status and ancestry distribution.
7. Keep analytical validity, clinical validity and clinical utility separate. A calculated score or normalized percentile is not a diagnosis or an absolute disease probability.

## Evidence and documentation

- [PRS-RS (Wand et al., 2021)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8609771/) and [PGS Catalog](https://www.pgscatalog.org/).
- [pgsc_calc documentation](https://pgsc-calc.readthedocs.io/en/latest/) and [PRSice-2 command documentation](https://choishingwan.github.io/PRSice/command_detail/).
- [PLINK 2 scoring](https://www.cog-genomics.org/plink/2.0/score) and [PLINK 2 filtering](https://www.cog-genomics.org/plink/2.0/filter).
- [bcftools manual](https://www.htslib.org/doc/bcftools.html) and [Hail genetics methods](https://hail.is/docs/0.2/methods/genetics.html).
- [Michigan Imputation Server guide](https://imputationserver.readthedocs.io/en/stable/getting-started/).
- [Illumina GenomeStudio](https://www.illumina.com/products/by-type/informatics-products/microarray-software/genomestudio.html) and [Axiom Analysis Suite 3.1 User Guide](https://documents.thermofisher.com/TFS-Assets/LSG/manuals/703307-Axiom-Analysis-Suite-UG.pdf).
- [Ensembl VEP](https://www.ensembl.org/info/docs/tools/vep/index.html) and [VEP input formats](https://www.ensembl.org/info/docs/tools/vep/vep_formats.html).
- The source-linked studies and their limits are recorded in `docs/audits/2026-12-05-consumer-snp-array-accuracy-audit.md` and `docs/audits/2026-12-05-prs-reporting-and-clinical-validity-audit.md`.

## Remaining limits

This matrix does not benchmark any current consumer vendor, compare installed versions, or run software on a person's genome. It does not replace the need for clinical confirmation of consequential rare consumer-array findings or independent validation of a PRS for its intended population and use.

# Real-source candidate pools

This directory contains metadata-only candidate inventories for DEVELOPMENT / DISCOVERY and curator adjudication. A candidate is not a gold label. A ClinGen assertion, a paper citation, or an upstream benchmark split does not by itself prove that a paper directly tests the exact target variant or that a result is attributable to it.

## PM3-Bench candidate index

`pm3-bench-candidate-index-v0.1.0.json` is derived from the public AutoPM3 repository's `PM3-Bench/PM3_Bench_data.json`, pinned to repository commit `44d2fd1ac400460d291d923d1e7bf2d446398b3f` and file SHA-256 `77261f23674b0f5b20cc8ff4dd37e25963933890634dd74357dd1a33eb52b4b9`.

The index contains 195 upstream `eval` candidate pairs, 100 PubMed IDs, and 155 ClinGen allele IDs. It contains only CAIDs, HGVS variant names, conditions, PM3 strength labels, PMIDs, and stable candidate IDs. It intentionally excludes raw ClinGen comments, patient counts, in-trans variant lists, and article text.

**Upstream split discrepancy:** the paper describes 605 fine-tuning variant-comment pairs, whereas the pinned repository JSON labels 760 rows as `fine-tune` (plus 195 `eval` and 72 `others`). The 155-row difference is not explained by the README or the inspected code. The 195-row evaluation partition agrees with the paper. Do not assume the repository's `fine-tune` label is identical to the paper's actual fine-tuning set until the authors' supplementary preprocessing is reconciled.

**Use only for DEVELOPMENT / DISCOVERY.** The 195 pairs are already the published AutoPM3 evaluation split. They are not an independent or hidden validation set. The index exists to prepare a separately adjudicated source-matching development corpus and reproduce a known baseline, not to claim new test performance. AutoPM3's variant-hit evaluation also used an equal number of randomly shuffled negative variants; this index contains only the 195 positive candidate pairs, not those negative controls.

The candidate index is an admin/research artifact, not a reviewer packet. Do not pass the source-pool index or its upstream criterion labels to independent reviewers. Generate a separate label-stripped reviewer payload and a separate admin-only mapping with the intake script. The admin-only mapping must be kept outside any reviewer-accessible workspace.

Rebuild the candidate index from a downloaded upstream file:

```bash
python3 scripts/build-pm3-bench-candidate-index.py \
  /path/to/PM3_Bench_data.json \
  evaluation/genetic-variant-matching/source-pools/pm3-bench-candidate-index-v0.1.0.json
```

The candidate-index script fails on a changed upstream file hash unless `--allow-new-upstream-hash` is explicitly supplied. If the source changes, create a new versioned inventory rather than silently replacing this one.

## Additional source families

- **ClinGen Evidence Repository (ERepo):** primary candidate generator for criterion-specific assertions. Use exact CAID, versioned interpretation UUID, criterion assessment, curator evidence-item identifier, `traceableAuthorStatement` PMID, and the current record's license/terms metadata. The API is versioned and may change; retain the retrieval timestamp and response hash. Do not treat the final classification as gold for the source-matching task.
- **VarLitBench:** use as the closest PS3/BS3 methodological baseline. It has 463 variants with PS3/BS3, expert-written rationales, and an explicit match taxonomy (`matched`, `heuristic`, `single_variant_study`, `unsuccessful`). Its match outcomes are model-produced pipeline states, not an independently adjudicated pair-level match gold set. Its own limitations call for multi-annotator references and stronger provenance. Do not duplicate its model-generated labels as truth.
- **CIViC-Fact:** complementary claim-to-source-span verification material, not a variant-to-publication identity benchmark. Its data inherits each source article's license; the 2026-06-09 build's most restrictive source license is CC BY-NC-SA. Do not fold its article text into an unrestricted or commercial benchmark. Use only where the per-document license permits the intended use.

## Data rights

ClinGen states its curated content is released under CC0 1.0 with attribution requested. That does not change the copyright or license of the cited journal articles. Keep source article text out of this repository unless its exact license permits redistribution. For restricted or uncertain sources, retain bibliographic identifiers, source hashes, permitted offsets/locators, and curator adjudication metadata only.

## ClinGen ERepo PS3/BS3 candidate index

`erepo-ps3-bs3-candidate-index-v0.1.0.json` is generated from the current public ClinGen Evidence Repository summary API plus the linked SEPIO/JSON-LD interpretation records. The 7 December 2026 retrieval returned 14,054 interpretation records across 29 pages (page size 500; final page 54 rows), representing 13,993 distinct CAIDs and 14,003 CAID-condition pairs. Forty-eight summary rows had no CAID. An indexed landing-page snapshot reports 13,218 curated variants, but its crawl is older and its aggregation unit is not aligned with the live API retrieval; these counts are not treated as directly comparable. The exact page hashes and retrieval metadata are preserved in the index.

The candidate generator selects 2,127 variant-interpretation summaries whose upstream `metCodes` contain PS3 or BS3. Three have no CAID and were excluded; none was marked retracted. Of the remaining 2,124 records, 2,123 SEPIO records were retrieved; one record returned HTTP 400 from both the classification and interpretation endpoints and is listed in `errors`. The 2,123 retrieved records contain 1,813 PS3-Met and 310 BS3-Met criterion assessments. Four hundred eighteen records had no citation attached to their matching criterion evidence item and therefore produced no candidate pair.

The resulting index has 2,315 citation-linked candidate pairs (2,011 PS3 and 304 BS3), 1,159 distinct PubMed IDs, four distinct DOIs, and 1,703 distinct CAIDs. The 2,480 citation references comprise 1,092 `traceable_author_statement` links, 1,382 PMIDs parsed from curator comments, and six DOIs parsed from curator comments. A pair count can exceed an assessment count because one assessment may cite more than one source.

The extractor prefers a `CuratorInference.traceableAuthorStatement` PubMed URL. Where that field is absent, it separately records PMID identifiers found in the curator comment. These two provenance types are not interchangeable and remain separately labelled. Only identifiers, target-variant metadata, ERepo item IDs/paths, source-record hashes, and hashes of curator comments are retained; no curator comments, variant-level summary text, patient-level content, or article text are copied. The index is marked `PARTIAL_SOURCE_RECORD_ACCESS` because of the one API failure and missing-CAID rows.

**Important boundary:** a traceable author-statement link or PMID embedded in a curator comment is a source lead, not proof that the primary paper tested the exact target allele or that a result is separately attributable to it. The criterion label is used only to find candidate sources; the benchmark does not infer PS3/BS3 eligibility, evidence strength, or pathogenicity. Every candidate still requires primary-paper and supplement review and independent adjudication.

ClinGen's official Terms of Use state that curated content published by ClinGen is released under CC0 1.0 and request attribution plus access date where appropriate: https://www.clinicalgenome.org/docs/terms-of-use/ (accessed 2026-12-07). This applies to ClinGen's curated content, not the copyright or license of linked journal articles. The candidate index therefore stores bibliographic locators and source hashes, not article text. Check each article's own access/license before redistribution or quotation.

The underlying ERepo API response metadata identifies its JSON-LD schema as `Evidence Repository.Beta-1 (Unofficial)` and says the SEPIO schema is an initial prototype not yet finalized by the ClinGen Data Exchange Modeling Team. The exact response hash, schema label, content version, and produced-at timestamp are retained; do not treat the schema as a stable finalized standard.

## Label-stripped curator intake

`build-variant-publication-curator-intake.py` writes two separate outputs: a reviewer-facing payload containing only opaque candidate IDs, target variant identity, publication locator, source-access fields, and reviewer attestation fields; and an admin-only manifest mapping opaque IDs back to upstream criterion/source records. Supply `--admin-manifest` with a path outside the repository and do not share it with reviewers. A 120-case balanced PS3/BS3 pilot payload was generated locally with 60 candidates from each criterion and one candidate per distinct PMID; no reviewer has been assigned and no gold label exists. Recreate it with:

```bash
python3 scripts/build-variant-publication-curator-intake.py \
  evaluation/genetic-variant-matching/source-pools/erepo-ps3-bs3-candidate-index-v0.1.0.json \
  /private/workspace/variant-publication-curator-intake-pilot-v0.1.0.json \
  --max-pairs 120 --seed 20261207 \
  --admin-manifest /private/workspace/erepo-ps3-bs3-curator-intake-admin-only-v0.1.0.json
```

Keep the admin manifest outside the repository and do not share it with reviewers.

This is not cryptographic blinding. CAIDs and publication identifiers are public, and the source-pool index is public in this repository; reviewers could reverse-search them. The packet removes explicit criterion/outcome labels and asks reviewers to attest that they did not consult prior database assertions or model outputs, but it cannot prevent external lookup. Do not call resulting annotations independently blinded gold unless reviewer access and attestations are controlled. For confirmation, use a separate independently sampled validation source not selected from ERepo and keep its gold key inaccessible to model development.

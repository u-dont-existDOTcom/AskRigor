# Atlas public-data findings (issue #906)

## Outcome
Publish reproducible, deidentified aggregate analyses of official primary data without pretending a paper reported the calculation. Keep caller computations and paper audits distinct, and allow readers to reproduce the query. The first source family is the public NCHS multiple-cause mortality archive; other sources use explicitly implemented adapters. The public test cases are synthetic.

## Approach and boundaries
- Reuse the existing saved-card, publication, review, source and dossier contracts rather than invent a parallel unchecked publishing mechanism.
- Provide a typed, closed provenance envelope: a known official data family/year, public revision date, archive SHA-256, deterministic official archive/layout URLs, structured aggregate code query and exact counts/denominators. These are **caller declarations**, not independently verified dataset contents. Do not perform arbitrary caller-specified network requests or treat a URL/hash as proof of calculation. No raw records, arbitrary URLs, row-level values, direct identifiers or executable code enter the public payload.
- Keep the source family adapter narrow rather than relaxing the study identifier/phone-number privacy filters. The adapter can be extended separately. Existing data/read-depth rules remain unchanged.
- Bind the exact dataset declaration to a checked answer and a saved card; if any calculation is not independently verified, label it "caller-computed; not independently verified." Do not confer a full-text audit or study-verified basis merely from a dataset declaration. Owner explicit review remains required for canonical publication; distinguish a provisional dataset result from an independently verified finding.
- Preserve the data envelope through storage, public projection and review, and render the actual provenance and reproducible count query. Add analogous support to the dossier, keeping the study types separate.
- Before publication use the actual public archive version and reproducible script/output, examine the complete scope and exact query, retain the limits, and verify the resulting page. No live changes ahead of the current planned release. Work on an isolated draft PR; coordinate integration rather than changing an active release candidate.

## Checkpoints
- [x] Typed adapter/schema + focused adversarial tests (structured version/hash, counts, code matching, and no arbitrary URLs).
- [x] Card carrier, admission and digest binding; distinguish caller computation from verified paper basis; reject mixed/impostor source claims. Gate now requires the two deterministic official source links in the answer; publishes nothing until provenance can be displayed. Verified typecheck and 184 focused tests (dataset, finalization, publication). Explicit final gate regression and saved-record roundtrip remain in the next slice.
- [ ] Storage/publication/owner-review/dossier support including explicit provisional status, privacy and public readback; no hidden fallback losing provenance.
- [ ] End-to-end synthetic regression: original client declaration -> saved record -> checked public projection with provenance; negative tests for missing or fabricated evidence, wrong hash, unsupported URL, privacy, changed data, and prior source behavior.
- [ ] Applicable complete gate, review, integration/release verification; then refile the real research with authorized public findings and verify links.

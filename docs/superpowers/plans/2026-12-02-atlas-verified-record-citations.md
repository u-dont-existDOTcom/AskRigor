# Verified record citations for Atlas findings

Owner decision of 2 December 2026

> Use the source’s own identifier, edition or version, and an exact passage locator. Say what you read and what it supports. Include the passage that supports the claim.

An Atlas finding should be able to cite an official report, book or archival record. The source’s identity and the passage actually read need separate evidence. The normal privacy review and publication approval still apply.

## What the offline test establishes

The existing official-page reader issues a receipt for the public URL and the digest of the text it extracted. The bounded Atlas news lookup independently rereads the page and checks whether it contains the cited sentence. The synthetic Cedar Register fixture reaches the authenticated reader and confirms the sentence match. Changing only the edition heading leaves the sentence intact, but invalidates the digest and leaves the sentence unchecked. The receipt has no claim for the edition or exact locator. The existing Atlas findings check still refuses both the invented accession identifier and the URL before making a bibliographic lookup. [Synthetic test](../../../tests/atlas-news-official-pages.test.ts)

The paper lookup can separately verify DOI, PMID, PMCID and registry identities. A successful DOI lookup or paper text receipt still leaves a book edition or archive accession and passage locator unverified. An exact text match shows what was read. The reviewer decides whether the passage supports the claim.

## Acceptance path for a record citation

1. Resolve the record through its authoritative issuer, publisher, or archive catalog. Use the source's own identifier, exact edition or version, and canonical public locator returned by that authority. A caller-provided URL or a webpage's self-description alone supplies no issuer verification.
2. Read the independently resolved record through a bounded acquisition route. Keep the edition and locator in the reader's structured output so a page or section supplied by the caller can be checked exactly. Reuse the existing content-digest and quote-matching mechanisms where the route preserves the locator. A changed version, inaccessible text, passage outside the stated locator, or receipt for a different edition leaves the citation unresolved.
3. Bind the authority check and passage proof to the exact claim submitted for review. Render the evidence label from the admission result, and keep the protected Atlas save, privacy check and approval path. The label should say that the passage was found at the verified locator and keep the scope of that evidence clear. Preserve the existing six blocking checks and the published tool catalog.
4. Exercise identity mismatch, version mismatch, locator mismatch, quote mismatch, missing passage and privacy rejection on invented records. Verify that a preview never saves and that only an approved, unchanged, checked finding reaches public rendering.

Current findings code has no authority source for ISBN editions or archive accessions, and no scoped record receipt. The first implementable slice needs an authorized trusted metadata source and a reader that retains its exact passage locations. This draft records the available verified-text seam and its limit. It does not admit citations with unverified issuer or edition details.

## First official-report slice

The existing repository-authorized routes establish different parts of the evidence:

| Route | What the current output can establish | Missing for this slice |
| --- | --- | --- |
| Agency or publisher page through the official-news reader | A signed extracted-text digest for a public page and a sentence found when the digest matches on reread. | The reader does not establish which organization is authoritative for the record. Its extracted text does not carry a precise document locator. |
| Crossref DOI lookup and Atlas source review | A registered DOI, title and publication year, with a metadata-only lookup and a recorded update-marker check. The resolver can also expose a landing URL. | The current Atlas result does not carry the report's issuer, edition or version. The resolver supplies no passage evidence. |
| Article full-text route | An admitted article identity and a content-bound text index, optionally with a section or page locator. | The route verifies the admitted article identity. It has no report catalog contract binding the issuing body's record, exact edition and locator to that index. |
| Research frontier identifiers and saved source versions | A stored identifier or version from a contribution. | The stored record is not the independent publisher or agency check required here. |

The official-news release records that a journal page without an identifier can enter the official-page lookup because the server lacks an issuer check. Its reread remains useful as passage evidence. A synthetic DOI-registered report now provides a positive control for bibliographic identification and confirms that the current Crossref adapter and Atlas check do not preserve an edition even when the stub includes one. Paired with the signed-page test, this rules out treating the two existing results as complete provenance for a located passage. [Official-page release](../../audits/2026-11-25-server-fixes-gemini-allow-page-production-release.md) · [Crossref and Atlas test](../../../tests/atlas-source-checks.test.ts)

### GovInfo proof experiment

The U.S. Government Publishing Office publishes in-scope Congressionally Mandated Reports submitted by federal agencies. Its public documentation gives a package ID per report and deterministic paths for the package-level MODS record and PDF. The Library of Congress defines the MODS `originInfo.edition` field. The GovInfo collection help does not promise this field for every report. Publication date and package identity cannot substitute for a stated edition. [GovInfo collection help](https://www.govinfo.gov/help/cmr) · [GovInfo URL structure](https://www.govinfo.gov/help/url-structure) · [Library of Congress MODS guide](https://www.loc.gov/standards/mods/userguide/origininfo.html)

A test-only proof adapter accepts a CMR package ID and resolves exactly those two fixture paths. It reads the edition and publisher from the invented MODS, then uses PDF.js on invented PDF bytes to locate the exact quotation on the requested one-based PDF page. The proof digest binds the package, metadata and document digests, edition, page and text offsets, passage digest and exact proposed-claim digest. The evidence label reports a passage match in a test fixture. The date alone, a different edition, a different PDF, and a quote found only on another page each leave the result unresolved. [Offline acceptance test](../../../tests/govinfo-cmr-proof.test.ts)

The experiment uses a deliberately narrow synthetic MODS shape and no production transport. The documentation establishes a public candidate route, while the synthetic test establishes how the evidence can be bound when the source supplies the required fields. Actual CMR metadata structure and edition availability have not been checked in a live report. The next direct-gate implementation needs authorization and evidence for the selected collection's metadata and acquisition route, plus the existing Atlas privacy and reviewer approvals. The experiment issues no production receipt and leaves Atlas record admission unchanged.

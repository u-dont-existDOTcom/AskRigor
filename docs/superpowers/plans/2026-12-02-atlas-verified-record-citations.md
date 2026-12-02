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

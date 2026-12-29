# Verified record citations for Atlas findings

Owner decision of 2 December 2026

> Use the source’s own identifier, edition or version, and an exact passage locator. Say what you read and what it supports. Include the passage that supports the claim.

An Atlas finding should be able to cite an official report, book or archival record. The source’s identity and the passage actually read need separate evidence. The normal privacy review and publication approval still apply.

## Product path

The AI sends the citation in `later_inputs.findings_card.findings[].record_citations`. It supplies the record kind, identifier, edition or version, locator, passage, claim and optional issuer. If AskRigor read the page, the AI also passes the exact URL and that read's receipt. In save or offer mode the final check tells the AI these fields and uses the approved words above.

The existing card digest covers the submission. After the privacy screen, the save verifies the page-read receipt and rereads up to three signed URLs with the existing official-page reader and its time limit. The quote must match a sentence in the same extracted text. A match says what the page contains. An exact edition line and an exact matching section heading are each reported at the level the page can establish. Issuer and record identity remain researcher-supplied. Missing, changed or inaccessible text is labelled. A record citation without a matched passage can be reviewed alongside checked evidence or accepted as a lead on its own.

The private card keeps the screened citation, the check result and, for a verified page read, the original read receipt's digest. Public pages wait for owner acceptance and take citations from the accepted version. The six answer checks and published tool catalog are unaffected.

### December 20 follow-up

Before rereading or keeping a card, check every retained record field for video links. Ask for an exact, safe excerpt and wait for the entire corrected card. Check an unsafe sibling, the fallback queue, a successful retry, and the separate signed-video path. Confirm that erasure also clears the citation on an earlier recheck. Verify the result with synthetic records and the existing offline gates.

### GovInfo proof experiment

The U.S. Government Publishing Office publishes in-scope Congressionally Mandated Reports submitted by federal agencies. Its public documentation gives a package ID per report and deterministic paths for the package-level MODS record and PDF. The Library of Congress defines the MODS `originInfo.edition` field. The GovInfo collection help does not promise this field for every report. Publication date and package identity cannot substitute for a stated edition. [GovInfo collection help](https://www.govinfo.gov/help/cmr) · [GovInfo URL structure](https://www.govinfo.gov/help/url-structure) · [Library of Congress MODS guide](https://www.loc.gov/standards/mods/userguide/origininfo.html)

A test-only proof adapter accepts a CMR package ID and resolves exactly those two fixture paths. It reads the edition and publisher from the invented MODS, then uses PDF.js on invented PDF bytes to locate the exact quotation on the requested one-based PDF page. The proof digest binds the package, metadata and document digests, edition, page and text offsets, passage digest and exact proposed-claim digest. The evidence label reports a passage match in a test fixture. The date alone, a different edition, a different final PDF address, and a quote found only on another page each leave the result unresolved. [Offline acceptance test](../../../tests/govinfo-cmr-proof.test.ts)

The experiment uses a deliberately narrow synthetic MODS shape and no production transport. The documentation establishes a public candidate route, while the synthetic test establishes how the evidence can be bound when the source supplies the required fields. Actual CMR metadata structure and edition availability have not been checked in a live report. Any GovInfo acquisition route needs the owner's approval. The experiment issues no production receipt and is separate from the record-citation path above.

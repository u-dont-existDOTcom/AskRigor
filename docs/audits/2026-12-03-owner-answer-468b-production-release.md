# Production release, 3 December 2026 (owner answer 468b)

Status **pending**. The owner chose all seven drafts in one release in chat on 3 December 2026 at about 16:24 UTC. The exact research-requests sentence below still awaits the owner's yes. Claude reviews the combined change and handles the merge and release.

## What the release carries

Built on main `7c6aa89586ba3b26c2f1a7d0a30f99c6bf6a4375` in this order.

| Draft | Reviewed head | Change and decision |
| --- | --- | --- |
| #604 | `74601e4137e1fa7884389cd68649a6ffc951b8c1` | Records the 1 December 2026 Gemini study-audit and research-error-message release. Its roadmap line stays in the 1 December fold. |
| #628 | `2f5e689cbb5d2771288abc00eefa2896417c439c` | Removes the research-requests email address and contact links. The owner accepted that proposals would be closed until checked AskRigor research can submit them (465 2b, 3 December 2026 at 01:41 UTC). |
| #630 | `2b90329133d30cfc4ee0cc44572bf459064835c9` | The first look comes from AskRigor's planning call. When the call is unavailable, the AI follows the ordinary research path (466a, 3 December 2026 at 13:58 UTC). |
| #600 | `572512a81c6efd15bba26dcb0d1168e1a66256b2` | Guides and ChatGPT's reminder use “follow every step of AskRigor protocol exactly and fix all problems it indicates”. The owner supplied the sentence on 1 December 2026 and confirmed it in 468b on 3 December 2026. |
| #619 | `79949c9dc27cb34fd03fdcc1f6bd424ee8a643fe` | Complex answers address useful likely follow-up questions they can settle quickly. The owner approved the wording on 30 November 2026 and chose its place beside `ComplexAnswerFooter` on 3 December 2026 at 01:41 UTC (462a). |
| #586 | `58ef071909b1a75d79fd90ccafae57afcf32643a` | The owner approved four passages word for word on 3 December 2026 at 01:41 UTC (463a). They cover explicit full-research authorization, returned and reviewed community records, reading the decisive primary evidence before critique, and reader-assisted access before author contact. The same draft fixes working-paper edition verification, repeating the final check, and confirming what GitHub saved in a detailed bug report. |
| #612 | `59a434405acf64a15464886e9a2f3af7cd58fa52` | Carries eight approved rules on evidence coverage, reading, and presentation, plus the whole-draft review prerequisite from #585. The owner approved the December lesson directions on 2 December 2026 (446 and 447). The draft's plan records the parts still to build. |

On 3 December 2026 at 16:22 UTC, the owner clarified that the research-requests page offers ideas for the research community. The following sentence comes immediately after “A listing does not mean a study has been approved, funded or started.” **Awaiting the owner's yes on these exact words:**

> AskRigor doesn't fund or carry out this research: these are ideas for the research community to take up, with no guarantee that anyone will.

## Protocol bytes

| Artifact | Version | Revision date | SHA-256 |
| --- | --- | --- | --- |
| HRP, likely follow-up questions | 20.6.52 | 2026-12-03 | `54578c7d29b2c6c7aa766d10233eb7cef2c3a3ae16398a6fa9f91a9941b0625b` |
| HRP, bug-review rules | 20.6.53 | 2026-12-03 | `d84d59e4e1f6cd62cdd369011e1a43230c56bfed03aec4343e2f3b284141f146` |
| HRP, December lesson rules (final, 701,057 bytes) | 20.6.54 | 2026-12-03 | `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad` |
| Universal (218,402 bytes) | 20.5.48 | 2026-12-02 | `0016ccbd9d3d638624df0200ad452375502dbf97d8aa93a1a9d54e1f1ff8a654` |

Each HRP layer replays from the previous bytes and rewinds to them. The approved passage hashes below match their own draft heads. The always-loaded HRP sections match main at 39,983 bytes, or 39,995 bytes served with separators on a 40,000-byte page. Universal matches main byte for byte.

A local ChatGPT registration test with `ASKRIGOR_HRP_CORE=on` returned the core and the full-research sentence. It measured the UTF-8 JSON for the result's text and structured content, including escaping. Production has the core switch off.

| Test fixture | Without the authorization | With the authorization | Room left below 60,000 bytes |
| --- | ---: | ---: | ---: |
| Planning call unused | 57,840 | 58,909 | 1,091 |
| Synthetic planning call returns a research plan | 51,959 | 53,033 | 6,967 |

The sentence itself is 526 UTF-8 bytes. The result carries it in the registration summary and in `next_step`, and the signed receipt gets the authorization flag. When a registration exceeds its budget, the existing fallback asks the AI to load the core separately or supplies it at the first menu if the menu can carry it.

## How the drafts fit together

- **#630, #600 and #586.** Registration takes #586's full-research authorization while the first-look switch goes only to the planning path. The inspect result still gives the urgent first-look line, the full-protocol line and then the ChatGPT reminder. With no planning call, the test compares switch-on and switch-off registrations byte for byte and checks the signed authorization independently.
- **#619 and #586.** The two new revision entries stay in merge order. The README and version pins identify the right bytes, and the rewind chain restores each preceding version. The generated report vocabulary uses the final versions.
- **#612.** The final pins and newer protocol history are kept. The later-input schemas and the final-check explanation carry both drafts' additions. The combined tests check the ledger's allowed inputs and exercise both private dossier readback and a replayed save. Exact-base explorer replay accounts for #612's three independently added summary lines and still compares the rest of the output and every provider input. The JATS test checks both floating tables that main indexes and those the index omits and #612 reports. The Gemini wire hashes pinned by #612 are unchanged. The local community-leads test simulates the external lookup so deterministic verification cannot send the fixture to Reddit.

Draft #611 is outside this release. The proposal route from #623 and the trial in #594 are also outside it.

## Release checks

- **Tool lists.** ChatGPT, Claude and Gemini keep their current tool lists byte for byte. Existing app registrations can keep their lists.
- **Settings and migrations.** No new setting or database migration. Existing relevant settings keep their defaults. `ASKRIGOR_ATLAS_RESEARCH_REQUESTS` is off unless exactly `enabled`, `ASKRIGOR_FIRST_LOOK` is off unless enabled for a development account, `ASKRIGOR_FULL_PROTOCOL` defaults off, and `ASKRIGOR_HRP_CORE` defaults off. The release needs no configuration change.
- **Privacy data map.** The research-requests page collects and transfers no submissions. The map also records signed full-research authorization and pending-work indicators, community-reading declarations, the public DOI-only SSRN edition lookup, and how detailed bug reports are verified.
- **Merge.** Pending. Record the reviewed pull request head, merge commit and exact tree.
- **Server.** Pending. Record the deployed image, preflight, rollback receipt, health checks, and promotion service and timer checks if active.
- **Connector probe.** Pending. Verify the running release and both manifests through a read-only connector probe. Confirm the Atlas route shows the approved notice and has no email intake.
- **Plugin.** Pending. Reinstall the plugin package because #600 changes `skills/askrigor/SKILL.md`. Preserve the prior package receipt and verify the exact installed-package receipt against the reviewed package, including the manifest, every declared skill file, and the full asset inventory.
- **Site.** Pending. Verify the 3 December roadmap fold and the guide wording on the published site.
- **Rollback.** Pending. Record the previous image, site and installed plugin package. Rolling back the image brings the email address back onto the research-requests page while the route is enabled.

## Approved passages

| Draft | Passage | SHA-256 of the XML element |
| --- | --- | --- |
| #619 | `QuestionsTheReaderWouldAskNext` | `a97dd9cd9cb067e6384e267fbc517fbe2581cadbee84ad82fe682e27d4e8e781` |
| #586 | `InstructionObligationLifecycle` | `e23ef49f8cfe2ad151ebfac22b782181ab544668d33a4050703cd613b7b122ba` |
| #586 | `DistinguishCommunityReturnReadAndUse` | `d1602c1550523fd69bdbb6a92f263b0cae16e336759b8e2c1db967b675702fd3` |
| #586 | `CitationChainAudit` | `d9dd25860a7c85d1bd68cf25d4b86c6762fc013f417d5176c8bd8de70bc32dea` |
| #586 | `AccessBoundary` | `e868646333a69da010a2e066fd377351e370c46a35b392e36b64ccf4ab29bf9d` |
| #612 | `PopulationPolicyCoverage` | `8669948e542a8cc0f086572e078bea73b95e70fc1729b5ad5ff6cddcadc31498` |
| #612 | `ExtractedAndUninspectedPaperComponents` | `9e542e1009570f2ddd6191b3cd071a8dbfc840d0a5b3aebda3cc5b64f76509d6` |
| #612 | `ConflictingSourceTableCheck` | `22e2f4783ab3a7be51719a59bc9d4f5496433d19573d73e594579f244e775a5d` |
| #612 | `ExtractorScopeAndReadingProvenance` | `1baec0bb3be3fb3e198bf49ce55872fedee0080e1fe12a64c8c388f20f7cd89d` |
| #612 | `TestedVersusIndividuallyOptimizedRegimens` | `da394f10a2d75198524f24fe234a9c02153b30e29461d26a26434dc30da39cdd` |
| #612 | `MaterialIdentityThroughAssay` | `2825e130e837d28b2620b83118897b845fd634b032ebfab75e6e636857bad597` |
| #612 | `ComparableAbsoluteOutcomesFirst` | `4748138203d081c5a4f8678d98d61509a285f1b665b12b4b0f159d267586497c` |
| #612 | `KindsOfAbsenceAndEvidence` | `9c29ab882af9c18e2e28b38a73d570189e94d409630cd6b5f8e096deef33d19d` |

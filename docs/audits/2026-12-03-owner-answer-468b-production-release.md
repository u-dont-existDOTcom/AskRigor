# Production release, 3 December 2026 (owner answer 468b)

Status: **released** 2026-12-03 at 17:50 UTC (`RELEASE_OK 4f8f60a1dd84fbc980921d467ec3ada443022b67`); the public site at 17:50 UTC; the last check passed at 17:51 UTC. The owner chose all seven drafts in one release in chat on 3 December 2026 at about 16:24 UTC. A Claude session reviewed the combined change, merged it and ran the release. The research-requests sentence below went out as written; the owner asked for what it says and has not yet answered on its exact words.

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

On 3 December 2026 at 16:22 UTC, the owner clarified that the research-requests page offers ideas for the research community. The following sentence comes immediately after “A listing does not mean a study has been approved, funded or started.” The owner asked for this meaning; the wording is Claude's. The exact words below were shown to him in chat at 16:45 UTC and twice more before the deploy. He did not answer on them, and they went out as written with the release he chose; other words would go in a later release.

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
- **Merge.** PR #632, reviewed at head `83d6ccdeae6fb9f7590163f19a59e0548d3cded4`, merged at 17:20 UTC as merge commit `4f8f60a1dd84fbc980921d467ec3ada443022b67` on main `7c6aa89586ba3b26c2f1a7d0a30f99c6bf6a4375`. The merge's tree, `0dc6567ebb2dce3a759f06d59869c3a636eaaefd`, equals the reviewed head's. The review compared each of the thirteen approved passages with its own draft byte for byte and by the hashes below, found the always-loaded HRP sections identical to main's, read all seven hosted checks on the head by name (all passed), and ran the private-map check (nothing to refuse).
- **Server.** Production was on `25f67252575f36b12d454731a7439f5aea25e0c4` (image `sha256:9599bea45b595dee9eeb2bcfe6d7d55e28dce81dba2228382b9ab38e4c179afb`) and now runs `4f8f60a1dd84fbc980921d467ec3ada443022b67` (image `sha256:55f7cb6843d1ec76114c107b1fe096f1c7463c4a7b540714fc67d54f28a7f24f`). The kit's preflight stopped twice, changing nothing each time: at 17:42 UTC on a sign-in event inside the quiet window, and at 17:46 UTC on `ASKRIGOR_FIRST_LOOK` being set. The kit still expected that setting unset, as before release 460a; the owner switched the first look on for his development accounts on 2 December at 23:23 UTC (461a), after that release's kit last ran. The kit's guard, its tests, its in-image probe and their rehearsals now require exactly the owner's value for the first look and for the research-requests page, and keep requiring `ASKRIGOR_EVIDENCE_EXPLORER` and `ASKRIGOR_OWN_AI_PLANNER` unset. Setting values are never shown. Preflight passed at 17:49 UTC; apply: `ROLLBACK_READY /opt/askrigor/rollbacks/pre-4f8f60a1dd84fbc980921d467ec3ada443022b67`, `HTTP_OK` (loopback and public Caddy), `PROMOTION_ONESHOT_OK` (no pending promotion), `PROMOTION_TIMER_OK` (next 17:55:08 UTC), `HTTP_OK`, `RELEASE_OK` at 17:50 UTC. The kit's offline in-image probe: 21/21 `IN_IMAGE_PROBE_OK`. It includes the research-requests page rendered from the image, which carries the sentence above and no `mailto:` or `@askrigor.com`, and the four settings: two unset, two on.
- **Connector probe.** `get_protocol_manifest` from the Claude connector with its tool list `ad0494d60fd2376b`, at 17:51 UTC: running HRP 20.6.54 (`68ec571f…`), Universal 20.5.48 (`0016ccbd…`), build `4f8f60a1`, sign-in accepted, research ready, no stale-tool notice. The public page `/atlas/research-requests`, read at 17:56 UTC, shows the sentence above after the listing notice and has no email address or contact link.
- **Plugin.** Public catalog receipt `PUBLIC_CATALOG_RECEIPT_OK`: `/mcp` 35 tools, `0d6016087ee4bc5a`; `/mcp/claude` 35 tools, `ad0494d60fd2376b`; `/mcp/gemini` 24 tools, `7e990710e274f073`; all unchanged, so no app needs a refresh. The plugin package was reinstalled because #600 changes `skills/askrigor/SKILL.md` and the manifest's version. The prior receipt, `856dd2f9501e5a21c233b7890d4a6b9ef8facd98703f76c6cdc7a578b8b632f1`, and the prior package's files and registration were kept in the kit first. The new receipt, `a00adfe6a53a37c96b7f820083b923b5b15855160e8752b4f15150a2ad26c0a2`, covers the package's eight files: `.codex-plugin/plugin.json`, the five files under `skills/` and the two assets. The installed source and the Codex cache both read back with that receipt and the label `0.1.0+codex.20261203.hrp.20.6.54.universal.20.5.48` (`PLUGIN_REINSTALL_OK`, `PLUGIN_INSTALLED_CURRENT_OK`).
- **Site.** Public-site release `4f8f60a1` installed at 17:50 UTC, `SITE_ACCEPTANCE_OK` at 17:51 UTC: the roadmap opens on its 3 December entry with the 2 December entry folded and #604's 1 December Gemini line present; `/add` and `/how-to-research` carry the sentence the guides ask people to type; `/atlas/research-requests` answers 200, as the owner chose on 2 December, with this release's page.
- **Rollback.** `python3 run-release-mode.py rollback` in the kit (`/home/joel/askrigor-releases/20261203-468b`) returns the server to `25f67252` (image `sha256:9599bea4…`); `site-install-host.sh rollback` returns the site to `25f67252`'s pages, installed under the name `25f67252575f36b12d454731a7439f5aea25e0c4-r2`; `python3 sync-plugin.py rollback` restores the prior plugin package (`856dd2f9…`). Rolling back the image brings the email address back onto the research-requests page while the route is enabled.
- **Time taken.** From the build task being handed out (16:32 UTC) to the last check (17:51 UTC): about 80 minutes. From the merge (17:20) to the last check: 31 minutes, of which the kit and its rehearsal took 16 (17:22 to 17:38) and the two preflight stops 8. The server change itself took 30 seconds. The owner chose at most one release a day from here on, urgent fixes at once (469a, 3 December 2026).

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

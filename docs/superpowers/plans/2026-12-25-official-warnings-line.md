# W72 — Official warnings beside a finding (plan for owner approval)

**Recommendation: build, but only as a dated declaration, not a safety verdict or a new research rule.** Base: #813 at `588205b5850055bfd03238acc7736fb09412add3`. Owner approved the build with six changes, then declined a migration. No merge, release, switch, protocol change, or live AI call. The six changes supersede the original wording and lookup details below.

## 1. Card declaration and its limits

Use an optional, versioned `official_warnings` sidecar per finding, not per answer. No default, so old cards remain identical. Add one sentence at the actual card request (including its existing reminder, sharing the same text): “For a finding about use of a medicine, give official_warnings for the label or safety notice for that product and use, the relevant warnings and their basis, or say what happened (not looked for is fine).” No extra final-check round, no new blocking issue, no HRP or Universal change; missing data never means that a medicine is safe.

Use six mutually exclusive states for each attempted source/context, with a bounded list to allow countries to disagree:
- read for the finding's product and use;
- read for a different product, form, route or group (identify the difference);
- looked for but none found (where searched);
- found but could not open (what and link if known, no warning attributed to its unread text);
- not looked for;
- not applicable (reason, not rendered). Absence distinct from every state; not-applicable/not-looked-for cannot be mixed with successful reads for the same declaration.

For a read source record agency, jurisdiction, exact product, form, route and group/use when needed, source type, original language if not English, printed date (actual YYYY-MM-DD, YYYY-MM, YYYY precision or “no date printed”), actual opened day, and source URL. A withdrawal is a dated source event with country, product, year, reason and subsequent status if known; “unknown” if not known. Each selected warning is plain reported speech, tied to its own source, applicability, evidence category (human rate, reports with unknown rate, animals, blood levels, not stated), and relevant qualification. Human rates must give numerator/denominator when reported; otherwise retain the reported rate/unit and explicitly say underlying denominator unknown, never invent a trial N. Include population/time window and comparator when material and reported; don't convert reports, animal findings or blood levels to human incidence. Different product or route never becomes evidence about this product without the stated mismatch.

Proposed size budget: up to three source records and up to three warnings per source; 300 characters per warning and 250 for its evidence/limits, up to 1,000 for URLs, 300 for search/mismatch/withdrawal explanation, and 12 KiB UTF-8 total per declaration. These are ceilings, not a minimum or a relevance rule. Do not silently slice warnings, sources, units, limits or dates at a boundary. Instruct selection of decision-relevant warnings; the visible section always says the list is incomplete. Code validates shape, bounded counts/bytes, real calendar dates (allow month/year precision, don't fabricate days), chronology when determinable, safe HTTP(S) URLs without credentials or executable schemes, number/denominator consistency and mutually exclusive fields. Code cannot verify that an AI really opened a label, chose the right warnings, translated it accurately, or reported them faithfully. For a malformed optional card sidecar, omit that declaration with a clear nonblocking diagnostic; retain the finding and existing check result. Never coerce it into “not looked for.” For a malformed reviewer edit reject that edit atomically, not the finding.

## 2. Persistence and corrections

Trace the exact card through findings/contracts.ts (runtime later shape), card.ts/card-fields.ts, service.ts, evidence-repository publication and atlas-findings.ts version content into atlas/page-data.ts and pages.ts. Use existing optional version JSON storage and prove it with real round-trip tests. No migration; stop if the existing storage cannot carry it. The base's strict version schema, digests, publication copy and erasure paths need explicit coverage. Preserve the checked, saved, retried and published payload binding for valid declarations; don't retrofit defaults into older cards. Keep declaration apart from verified bases, source quotes, safety-claim hold, and #813's seven-field source check. A URL here is caller-declared; it is not a source AskRigor opened or verified.

Allow an authorized reviewer to add, replace or explicitly remove it on an accepted finding via edit_finding in the existing runtime later_inputs envelope (omission preserves it); declare read_by and chosen_by (AI or person). Use existing inspect_finding digest/version and correction-note/authorization guards; the server sets reviewer attribution. **Unreviewed pages cannot be corrected this way: review the finding first, then add the warnings.** No migration. Preserve all unrelated text, sources and links; no bulk backfill. Inspect shows what was declared and by whom; erasure, withdrawal and stale updates preserve the existing guards.

## 3. Public section — proposed wording and phone behavior

Place a short “Official warnings” section immediately beside the finding's core text and its numbers, before the long research/source material, not above the finding itself. At 375 × 667 show the heading and first relevant line without extra banners or horizontal scrolling; let source metadata and warnings wrap, use a short link label, and do not hide a warning's qualification behind a disclosure or truncate it to fit one line. For many warnings the source-identification detail can be compact, but each warning, mismatch, basis and limit stays adjacent. Verify at 320, 375 × 667 and desktop, plus long country/product names, high zoom, screen reader semantics and non-Latin source names. No changes to the existing page/layout when the field is absent or not applicable.

Example (invented, not real medical advice):
“Official warnings
The AI that wrote this finding says it read the [country agency] label for Example A, oral tablet (printed March 2024; opened 25 December 2026). The label describes a possible interaction with another medicine. Reports; how often this occurs is not known. [Read the label]
The label lists more warnings than shown here. These are the AI's selections, not independently verified by AskRigor.”

For a reviewer declaration say “An AI read this label for AskRigor's reviewer” or “AskRigor's reviewer read this label”, according to read_by. Close with “The label lists more. An AI chose these; AskRigor didn't check them.” Name the reviewer instead when the person chose them. For a notice distinguish it from a full label. For a notice use “notice” rather than implying a full label was read. For mismatch put the mismatch before any warning; for negative/inaccessible/not-looked-for states say exactly that, without insinuating there are no warnings. Report what the source said, never “stop taking” or other instructions. Never present a past withdrawal as a current ban or a country's label as worldwide. No empty section on old findings. These are proposed public words for your decision.

## 4. Existing named-person/company protections and disputes

The actual #813 rubric in atlas/person-claims.ts says a claim about a named company's or institution's conduct is “organization.” A regulator is an institution: a bare agency name need not be a claim, but “the agency withdrew X” could be one, and the live model could also classify neutral attribution this way. I cannot tell how it will classify a particular agency without a live run; none authorized or needed now. I would not whitelist agency names or treat a declared URL as a checked supporting quote. Feed all dynamic warning, withdrawal, product/agency attribution and search/status sentences into the same person-sentence slots, rendering, machine projection, digest and evidence/removal guards as the rest of the page. Ensure derived snippets, HTML metadata and other rendered routes cannot reconstruct removed wording; suppress dependent numbers/URL if needed, not just the flagged words. Existing read/mark behavior and noindex apply, not a second classifier or new hold.

The current dispute screen lists plain, unsupported and sourced sentences; existing routing distinguishes company claims (queue), unsupported non-favourable individual claims (take off) and supported claims (mark disputed). Ensure warning sentences are actually in that list, with stable IDs for unchanged sentences, existing cache invalidation, stale-key and removal memory on edits, and no raw warning text in the machine or alternate-page outputs. Test the neutral attribution, organization mark and actual individual allegation separately, with a simulated reader; no live model spend/protection bypass.

## 5. What other AIs get; changed labels

At this base lookup_atlas returns a strict compact public finding projection (including page_url), after machineFinding, with a 46,000-byte cap; it is not a full reading of the page. Leave the response shape and tool-list unchanged; in an existing semantically suitable text field add the fixed notice for findings with read labels only, if possible: other AIs get the existing page URL, and if they open it they see the declaration and limits subject to the same guards. They do NOT get the warnings directly in lookup, nor a new verified source identifier or status. This is a real limitation: an AI relying on lookup alone could miss them. If you want direct machine delivery instead, approve that explicitly; I'd use a guarded optional projection of complete source-context-warning-basis bundles, never chopped to fit a byte budget, and verify output-schema/catalog compatibility before doing it.

A label changes independently of our page. Keep the declared as-read snapshot and both dates; no automatic refresh, expiration, claim that it's today's label, or background fetching. Reviewer can replace with a newly read source and correction note via the same version path. Old dates are still meaningful and the click may now lead to a different revision; a source-revision link when supplied helps, but no fake permanent archive. A version with old words must respect existing erasure rules.

## 6. Failing tests first, then staged work (after approval)

Use synthetic fixtures, no private research text or real allegations. Each point starts with a failing focused test, then the smallest change and evidence of passing it:
- B1: interaction outside prominent warning box; inclusion and explicit evidence.
- B2: warning about stopping; reported not ordered, no causal rate invented.
- B3: withdrawal, reintroduction/reformulation and country/year/reason/afterwards, including unknown.
- B4: other product or age/form; mismatch before warning, missing printed date, separate non-English source fixture.
- B5: two countries, different labels including combination product; independent source and scope.
- B6: different route and animal/blood-level evidence, not converted into human incidence.
- B7: controlled trial finding beside reports/label warning; no automatic contradiction, downgrade or implied corroboration.
- B8: medicine in wastewater, not medicinal use; not applicable and no section.
- Every state, optional absence, bad shape/rate/date/URL/byte bounds, no new blocking check/call, exact old card/hash and HTML & text byte snapshots, existing final-check status and privacy behavior.
- Card -> saved -> shown unchecked -> review edit -> version/read (add/correct/remove; stale, unauthorized, retries and erasure); test through the production-shaped DB, with old records and existing guards. Dispute and machine guards as above, including past removed wording, other page routes, and company names. Phone screenshots for owner with actual content, and check all previously frozen tools/list fixtures byte-for-byte (including lookup). Runtime later inputs only; if a list change proves necessary, stop and ask rather than silently refreshing it.

Checkpoints: (1) contract and request wording; (2) exact save/storage and backward compatibility; (3) public rendering, phone and attribution; (4) reviewer edits; (5) dispute, machine/lookup and erasure; (6) full deterministic and applicable site gates. Push each completed point and post its test result, commit and next step. Run npm run test:run (targeted), npm run verify, npm run test:site and npm run test:site-deploy as applicable; no paid or live provider test, production switch or release. Report the exact head and DONE only after those gates.

**Decisions I'd like you to approve:** the proposed public wording/line placement and ceilings; no declaration-only edit on unchecked pages; and a fixed lookup notice in an existing suitable field, without a tool-list change. If you want another approach to any, I will revise the plan before coding.


Reader layout: one section-rendering function shared with the future reader layout, but do not touch the separate reader draft. The person-check payload is measured with and without a full declaration and at the size limit; warning sentences may never displace existing finding sentences.


### Implementation measurements (synthetic data, no live model or provider)
- The existing PostgreSQL schema was exercised with a disposable database: a new publication and accepted version both read the declaration, retry was idempotent, replacement and removal used version JSON, erasure took the earlier declaration out. No schema change.
- The shared function renders after the numbers in the existing layout. At 375 × 667 the declaration began at y=2831 CSS pixels on the synthetic finding; when scrolled to the heading, the complete first paragraph ended at y=168 with zero horizontal overflow. At 320 × 667: y=3256, paragraph ends at y=195 after scroll, zero horizontal overflow. The first viewport remains the existing header and finding, not the warning section; the other layout drafts are untouched. The four screenshots are kept separately and are not published.
- The person bundle with a 12,229-byte, three-source, nine-warning declaration grew from 3 sentences / 280 bytes to 31 sentences / 8,929 bytes. With 150 original sentences (5,880 bytes), the full declaration is withheld, leaving exactly the original bundle. The limit is 150 distinct sentences; no existing sentence is displaced. No label link is added to the checked evidence list.
- Lookup keeps the existing limitations field; each actually retained finding with a shown read label gets its P-number and the owner-approved fixed sentence. Its notice is counted within the existing 46,000-byte limit. No output or tool-list schema change.

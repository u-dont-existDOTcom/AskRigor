# How each source was read, said beside the source (owner answer 493: 1c, 2b, 3b)

Decided 10 December 2026 (owner answer 493: "493 1c 2b 3b"). The patches came from `578cc6fd`.
GPT's finished branch included `main` at `b07cee28` and its plain-guidance first-result path; the review of 12
December 2026 merged `main` on top each time it moved, last at `a5d53e88` (`git log --merges` names each merge). On
that tree two test files failed, and the fix round of 12 December 2026 settled both (commits `0d458651`, `8f57f403`
and `29894d43`). `tests/sense-check.test.ts` failed on every run: `full-protocol.ts` imported `source-reading.ts`,
which the sense check's pinned list of files does not hold; the bracket's form is now defined in `full-protocol.ts`.
`tests/final-check-panel.test.ts` failed in 14 tests only when `ASKRIGOR_EXPLORER_BASE` names `main`, as GitHub's pull
request run sets it (`.github/workflows/ci.yml`) and no laptop gate did: those tests require the final check's
result to equal `main`'s, and W55 changes it on purpose in four places (the check's description, the sentence on
`StudyReadDepthDisclosure`, the new `own_reading` field, and ", not audited" in the reading words it names). Nothing
else differs. The comparison has to put those four aside, as it does for #612's lines, and say it expects them.
Nothing here is released:
it changes research rules, what people see and which answers are "checked", so the release needs the owner's yes, and
the owner approved the rule wording below on 12 Dec 2026 (519a).

## The cause, with files and lines (on `578cc6fd`)

The owner asked that an answer say how each source was read, and how far it was analysed, where the source is
mentioned. Today:

- **The rule covers only some sources.** HRP `StudyReadDepthDisclosure` (`protocols/HRP_Full.xml`, lines 3760 to 3775)
  starts "When a study supports a treatment claim or a ranking". A law text, a filing, a web page or a study behind a
  claim that is not a treatment or a ranking is outside it.
- **The final check accepts the reading words anywhere.** `research-finalization-gate.ts`, lines 3509 to 3625: a cited
  key source needs a `source_reading` entry whose quote the draft shows; where the quote sits is never read (line 3517,
  "never the draft's layout"; `docs/final-check.md` line 495, "where they sit is not checked"). One closing sentence
  passes.
- **An answer that lists no key sources is asked nothing.** The same block iterates `key_sources` only (line 3534).
- **Sources AskRigor has no record for are asked nothing.** A key source needs a receipt (lines 3351 to 3354: "A source
  no AskRigor tool can look up ... is not a key source"); the linked-studies note names only papers a link names exactly
  (lines 3626 to 3699). The AI's own search results, pages with no DOI, filings and law texts get no reading.
- **Four rule sentences send research status to the end.** HRP `CompletionDisclosure` (line 2026, "research-process
  status in the LimitsNote"), HRP `LimitsNote` (lines 5800 to 5802, "one short plain-language limits note near the
  end"), HRP check `FS190` (line 9485) and Universal `output_style` (line 1467, "counts of what was read ... go last").
- **Only three tool results say how a study was read** (`READING_RESULT_WHEN`, `source-reading.ts` line 330;
  `register-tools.ts` lines 1667 and 5339): a PubMed record, a full text read to its end, a validated audit. Searches,
  DOI lookups, part reads, forum threads and the video tools say nothing.
- **"Read through another tool, not checked by AskRigor" hides how much that tool read** (`source-reading.ts` line 58).

Saved answers show the result: the reading in one closing sentence, or none (a review of six saved answers, 10 Dec 2026).

## The design and the three decisions

- A few words in parentheses right after the source’s name or citation, at its first use as evidence. It says how much was
  read (search result only, abstract, part, full text; for a video, what of it was read: its record, its comments or
  some of them, the video as Gemini read it) and "methods audited by AskRigor" or "not audited". AskRigor works out the
  words from its own records (`sourceBracket` in `source-reading.ts`) and hands them to the AI with every result about
  a source. Any stated reading AskRigor has no record of is marked “unseen by AskRigor” in the answer’s language. A reading through another tool says
  how much that tool read, from the `read_depth` `key_sources` declares, wherever the check words it (the result's
  line, the read-depth steps, the panel). No tool list changes.
- **1c:** each link and ChatGPT source marker AskRigor has no record for needs a declared reading the answer shows, or
  the answer is not "checked". Built as one blocking step under the existing `read_depth` check (rule 2), in a new
  module (`own-account-readings.ts`) called from one block in the gate; the six checks stay six.
- **2b:** the rule wording changes in place: `StudyReadDepthDisclosure` covers any source an answer uses as evidence, in
  any field, and the four end-of-answer sentences gain one exception: how each source was read goes beside the source.
- **3b:** an analysis the AI reports, "examined, not audited", beside AskRigor's own "methods audited by
  AskRigor" and "not audited". It is accepted without verification and marked “unseen by AskRigor”.
- **Not decided: the placement hold.** It is not built, not even behind a switch. Point 7 measures it.

### Where the declarations go

1c's entries extend `later_inputs.source_reading` rather than adding a field: the AI already uses `{source, reading,
quote}`, the runtime parser already reads it at the top level and in `later_inputs`, and a guessed field name there
already gets a named answer. `source` is the link or marker exactly as `answer_draft` has it; `reading` is one of four depths: `own_not_opened` (not read for this answer),
`own_summary` or `own_search_result` (only a summary or a search result; say which), `own_read_in_part` (part of it; name the part),
or `own_read_to_end` (all of it). The last two also accept an `_examined` form for a reported analysis.
`quote` gives the answer's words. The new reading names are runtime values only; no published schema changes.

## The six passages approved on 12 December 2026 (519a)

- **1. StudyReadDepthDisclosure.** “When an answer uses any source as evidence, in any field, say how it was read in a few words in parentheses right after the source's name or citation, at its first use as evidence (in a table, in the source's row; in a spoken answer, in a short phrase), in the answer's language: all of it; part of it, saying which part; only a summary of it or a search result, saying which; or not read for this answer (for example recalled from memory). For a study, say which of these it was: the full text with its methods and results, extracted or partial text, the abstract, a conference abstract, only a search result, only a secondary description, or not read for this answer; and whether its method audit was validated, or that it was not audited. A transcript or captions, text without its figures or tables, a page that was cut off or only partly loaded, or a query on a dataset is not all of it: name it as what it was. Sources named together and read the same way can share one note. Say it again where a later claim rests on a different part or a different reading; a list of sources at the end does not replace it. Do not leave out a relevant source to avoid saying this.”

- **2. CompletionDisclosure (continuation).** “uncertainty at the claim it affects; research-process status in the LimitsNote, except how each source was read, which goes beside the source (StudyReadDepthDisclosure). Never claim full HRP completion while a mandatory module is incomplete; name the incomplete modules in the LimitsNote and whether each affected conclusion is provisional, narrowed, or materially uncertain.”

- **3. LimitsNote.** “How each source was read goes beside the source (StudyReadDepthDisclosure). This note does not repeat it source by source; it still names any gap in what was read that could change the answer.”

- **4. FS190 (continuation).** “put research-process status in one short plain-language limits note near the end, except how each source was read, which goes beside the source (StudyReadDepthDisclosure); give every audited video a linked title.”

- **5. output_style.** “Then give the details: what the user can do and the evidence, each with its limits; counts of what was read, caveats about the whole answer and offers of more research go last. How each source was read does not go last. For every source the answer uses as evidence, say it in a few words in parentheses right after the source's name or citation, at its first use as evidence (in a table, in the source's row; in a spoken answer, in a short phrase), in the answer's language: all of it; part of it, saying which part (for example named sections, a transcript or captions only, a dataset's description or a query on it); only a summary of it or a search result, saying which (for example an abstract, a snippet, another source's description of it); or not read for this answer (for example recalled from memory). A transcript or captions, text without its figures or tables, a page that was cut off or only partly loaded, or a query on a dataset is not all of it: name it as what it was. Sources named together and read the same way can share one note. Say it again where a later claim rests on a different part or a different reading; a list of sources at the end does not replace it. Never imply a fuller reading than happened, and do not leave out a relevant source to avoid saying this. When HRP applies, its StudyReadDepthDisclosure adds the words for a study.”

- **6. OutputFormatting.** “Shapes the answer the user reads: answer first, organized by claim, uncertainty at the claim it affects, how each source was read beside the source, and other research-process limits in one short note near the end.”

The mark “unseen by AskRigor” belongs in AskRigor’s results and the answer’s source note. Translate it in the
answer’s language. The final check uses declared readings and receipts to decide what it can verify.

Owner answer 515a (12 Dec 2026) approves `markdown-it-footnote` 4.0.0 and `parse5` 8.0.1. TypeScript uses a local
declaration for the footnote plugin.

## The costs the owner accepted, and the test that shows each

The final check counts full, collapsed and shortcut Markdown references, links in cited footnotes, HTML anchors and
links in block quotes. Images, addresses inside code, addresses without a scheme and unused definitions are excluded.
Both limits and the handling of adjacent prose are documented in `docs/final-check.md`.

A link that is not evidence still needs an entry under 1c. The provenance mark adds three words in English.

| Cost | Test |
| --- | --- |
| 1c: more rounds | `tests/own-account-readings.test.ts`: "holds a draft with two links no receipt ties, naming both and the three fields" |
| 1c: sources named without a link still slip through | "passes a source named without a link and with no reading: the gap the owner accepted" |
| 1c: a reading without a receipt cannot be checked | "accepts an examined reading without checking it, and shows it apart as unseen by AskRigor" |
| 1c: three English words for the mark | "adds these words per source, as the plan records" (counts below) |
| 1c: a link that is not evidence needs a reading too | "asks a reading for a shop page, a link that is not evidence" |
| 2b: a protocol release | `tests/source-reading-493-protocol-2026-12-10.test.ts`: "binds both versions to their bytes" |
| 2b: an AI that never loads that section never sees it | the same file: "leaves HRP's always-loaded core byte for byte the same"; the results carry the words anyway (`tests/source-result-sentences.test.ts`, one test per result's sentence) |
| 3b: nobody can check it | `tests/own-account-readings.test.ts`: "accepts an examined reading without checking it, and shows it apart as unseen by AskRigor" |
| 3b: every AI is likely to claim it | the same: nothing stops an "examined" entry; the panel lists it as unseen by AskRigor |
| 3b: brackets get longer | "adds these words per source, as the plan records" |

**Extra words per source.** The note states what was read. For a study it also says whether its method audit was
validated, or that it was not audited. When the stated reading lacks a record the note adds “unseen by AskRigor”.

## What is not done

- The placement hold, in any form (the open fourth choice; point 7's numbers go to the owner).
- 2c: no sentence in HRP's always-loaded core.
- No change to Gemini's tool list or its final check. 1c does not reach Gemini's final check (`gemini-final-check.ts`):
  it has no input for the entries, and adding one would change Gemini's tool list. A direct call to the legacy
  `finalize_research` over Gemini's route (an excluded account, or the switch off), which Gemini's tool list doesn't
  show, runs the full check, 1c included (`tests/gemini-sign-in-server.test.ts` pins its runtime description).
- No release, release record or roadmap line.

The release changes the plugin package (`skills/askrigor/SKILL.md`), so it needs the package receipt and a reinstall
(AGENTS.md, "Release completion and plugin synchronization").

## Overlapping drafts

Open drafts #530, #566, #587, #589, #631, #651, #654, #660 and #661 change the final check's files
(`research-finalization-gate.ts`, `later-inputs.ts`, `final-check-panel.ts`, and for #631 `source-reading.ts`). The gate
code here is one block that calls `checkOwnAccountReadings` in the new module, so either side can merge first. #631,
#635, #656 and #658 change the rules files; #631 and #656 also take HRP `20.6.55`, #656 and #658 Universal `20.5.49`, and
W54 takes HRP's next: whichever merges later takes the next version and re-pins.

## Results (filled in at the end)

**Existing tests whose expectations 1c changed** (all in point 5's commit):

- `tests/finalize-owner-195.test.ts`: a report the answer links but leaves out of `key_sources` is now held under
  `read_depth` until it has an entry; with one, it passes as before.
- `tests/reading-summary.test.ts`: linked studies with no record are held without entries; the guidance for a study not
  looked up now asks for its reading marked “unseen by AskRigor”.
- `tests/fixtures/closing-comparison-off.json` (`tests/finalize-closing-comparison.test.ts`): the result gains
  `own_reading`.
- `tests/gemini-sign-in-server.test.ts`: two hashes of the legacy final check's runtime description over Gemini's route
  (`e17ba717…` to `2f6ad90f…`, and `2782ece1…` to `666914b7…`), re-pinned because the description now says what 1c
  asks. The file's third re-pinned hash is point 3's and 4's, below.

Inputs only (the expectation stays; the fixture gains the entries 1c asks): `tests/final-check-panel.test.ts`,
`tests/finalize-plain-answer.test.ts`, `tests/finalize-product-identity-and-shopping.test.ts`,
`tests/finalize-read-depth.test.ts` and the shared helper `tests/helpers/source-reading.ts`.

**Re-pins the other points required** (not 1c's; each is the new text or bytes those points add, and nothing else):

- Point 3, a reading sentence in each result about a source: `tests/forum-tools.test.ts`, `tests/mcp-tools.test.ts`,
  `tests/mcp-video-claims.test.ts` (each result's pinned text gains exactly its sentence), and in
  `tests/gemini-sign-in-server.test.ts` the hash of the all-journals search's bytes on Gemini (`3f520e14…` to
  `0639c3d9…`), whose text gains the sentence in Gemini's form.
- Point 4, the bracket's words and form in every text that asks for a reading: `tests/analysis-staging.test.ts`,
  `tests/forum-tools.test.ts`, `tests/full-protocol.test.ts`, `tests/full-text-search-copies.test.ts`,
  `tests/mcp-full-text-read-receipt.test.ts`, `tests/mcp-tools.test.ts`, `tests/mcp-video-claims.test.ts`,
  `tests/reading-summary.test.ts`, `tests/source-reading.test.ts` and `tests/source-result-sentences.test.ts`; the same
  Gemini hash again (`0639c3d9…` to `dc2e1d8e…`), for the bracket's form after the sentence; and
  `tests/plugin-package.test.ts`, whose cap on `skills/askrigor/SKILL.md`'s words moves from 1,350 to 1,400 for the
  bracket's sentence (put to the owner).
- Point 6, the versions and bytes of HRP 20.6.55 and Universal 20.5.49: every test, record and helper pinned to HRP
  20.6.54 (`68ec571f…`) or Universal 20.5.48 (`0016ccbd…`): `README.md`, `scripts/instruction-layering-profile.json`,
  `tests/protocol.test.ts`, `tests/mcp-tools.test.ts`, `tests/research-frontier-repository.test.ts`, about fifty
  protocol tests (re-pinned to the new versions, or reading their own version through the undo helpers), and, after the
  first review, `tests/handoff-target-protocol-2026-10-12.test.ts`, which the first build missed.
- After the first review (11 Dec 2026): `tests/source-reading.test.ts` (a reading through another tool says how much
  that tool read), `tests/mcp-tools.test.ts` (a comment search's sentence says "some of its comments read") and
  `tests/source-bracket.test.ts` (a comment read's receipt is some of a video's comments).

**Entry limits.** The runtime accepts 200 entries across key sources and readings without receipts. The test
"accepts 200 entries including the key source and names the first link beyond the cap" exercises the last accepted
entry and the first one dropped. A link can use 2,000 characters.

### Point 7 on the finished branch

The earlier measurement below used identifiers alone to locate key sources and could credit a link with another
link's declared reading. The corrected measure also uses the source's declared visible label. Rule (b) uses its
first occurrence, falling back to its identifier when the label is absent. When a source has a declared quote the
measure uses that source's quote. Without one it looks for the applicable reading words. Both rules work on literal
line positions. Repeated generic labels, shared reading phrases and paraphrases limit what they can tell a reader.

The replay captured 14,288 calls across 114 fixture suites plus 35 calls from a rerun of the newer plain-guidance
suite. There were 2,068 distinct draft-text/key-ID pairs from 74 contributing files. Removing the helper's closing
reading paragraphs gave 919 distinct pairs. No owner-regression record supplied a real draft. The folder-only
invocation printed exactly the same report as the invocation with a JSON output.

| Fixture drafts | Drafts using a source | Held by (a) | Held by (b) | Held with a reading elsewhere, (a) / (b) |
| --- | ---: | ---: | ---: | ---: |
| As the gate received them (2,068) | 1,982 | 1,342 | 1,562 | 618 / 958 |
| After removing helper paragraphs (919) | 837 | 668 | 668 | 1 / 1 |

| Kind | Uses as received | Missing throughout | Beside under (a) / (b) | Uses after removing helper paragraphs | Missing throughout |
| --- | ---: | ---: | ---: | ---: | ---: |
| Key source | 2,362 | 672 | 1,032 / 498 | 981 | 759 |
| Unrecorded link | 757 | 474 | 81 / 81 | 382 | 308 |
| ChatGPT marker | 5 | 3 | 1 / 1 | 3 | 2 |

Both rules now accept the reference-style link, numbered reference list and bold label above its link that the
first measurement wrongly held. In the draft with an exact quote elsewhere after the helper paragraphs are removed,
the source is called audited in full beside its link, but the declaration quotes a later sentence saying only a
summary was seen. That is a real mismatch. Other fixtures word a reading differently beside the right source.
An exact-word hold can therefore reflect phrasing or an omitted audit qualifier even with an honest layout. These
figures are fixture outcomes. The owner has yet to decide whether to test real drafts or introduce a placement hold.

Fixture-file inventory (as received / with helper paragraphs removed). Each number counts the distinct pairs
observed in that file. A shared pair can appear under multiple files. All names refer to files in `tests/`
ending in `.test.ts`.

`analysis-staging` 3/1, `atlas-lookup` 11/3, `atlas-news-finalize` 9/3,
`atlas-news-official-pages` 12/4, `atlas-research-behind` 3/1, `claim-accounting` 1/1,
`claim-coverage-and-citation-markers` 6/2, `closing-comparison-off` 12/4, `community-leads` 18/6,
`community-receipts` 9/9, `doi-angle-brackets` 7/7, `final-check-caller-readings` 6/2,
`final-check-closing-questions` 1/1, `final-check-panel` 64/30, `finalize-binary-results` 274/92,
`finalize-carried-state` 16/16, `finalize-caveats-as-written` 18/6, `finalize-closing-comparison` 26/8,
`finalize-community-report-identity` 42/14, `finalize-community-skip-caveat` 45/15, `finalize-contested-evidence` 60/20,
`finalize-debug-report` 5/5, `finalize-dropped-objects` 1/1, `finalize-first-call-shapes-and-links` 68/23,
`finalize-harm-screen` 135/45, `finalize-hrp-core` 4/2, `finalize-input-validation` 1/1,
`finalize-lab-preparation` 16/6, `finalize-named-target` 48/16, `finalize-next-steps-contract` 109/50,
`finalize-option-classes` 61/21, `finalize-owner-195` 14/12, `finalize-plain-answer` 18/16,
`finalize-product-identity-and-shopping` 16/8, `finalize-product-review-requirement` 6/2, `finalize-read-depth` 51/13,
`finalize-recommendations-and-lesson-checks` 51/17, `finalize-review-outcome-search` 6/2, `finalize-round-limit` 29/9,
`finalize-safety-terms-mechanisms` 78/26, `finalize-scale-results` 38/25, `finalize-second-reader` 10/10,
`finalize-unchecked-answer` 8/4, `findings-card-atlas-fields` 6/2, `findings-ledger` 37/13,
`findings-save` 22/8, `full-text-search-copies` 2/2, `full-text-section-search` 17/6,
`gemini-sign-in-server` 2/2, `later-inputs` 3/3, `lesson-action` 1/1,
`mcp-tools` 5/5, `named-videos-gate` 1/1, `not-found-sweep` 2/2,
`open-discovery` 1/1, `own-account-readings` 25/25, `paper-link-matcher` 105/105,
`plain-guidance` 3/1, `reading-summary` 8/8, `research-dossier` 3/1,
`research-dossier-instructions` 6/2, `research-dossier-privacy-reading` 3/1, `research-finalization-gate` 348/117,
`research-planner` 1/1, `research-reviewer-final-check` 3/1, `safety-limits` 6/2,
`shared-answers-mcp` 1/1, `significance-language-lint` 2/2, `source-lines` 11/4,
`source-reading` 45/45, `study-audit-reported-figures` 9/3, `study-map` 16/11,
`text-only-clients` 1/1, `tool-list-currency` 1/1.

**Earlier point 7 measurement (historical).** `scripts/measure-source-placement.mts <folder>` over `source-placement.ts`.

- *Drafts used.* The repository holds no saved real answers. The owner-regression records are prose judgments with no
  answer drafts, so none were used. The drafts are the test fixtures' `answer_draft` values, captured as the final
  check received them while the final-check tests ran (14,217 calls): 2,060 distinct drafts with their key sources and
  readings, from 68 test files. Gemini's final check (`gemini-final-check.test.ts`) never reaches this gate and gave
  none. All are invented, mostly written for other rules, and many are meant to be held, so these numbers describe
  fixtures, not answers. The coordinating session can run the script on saved real answers.
- *How the folder was built.* Not committed, as it only measured: a Vitest setup file wrapped `finalizeResearch` (a
  `vi.mock` of `research-finalization-gate.ts` that calls the original) and wrote, for each call with a non-empty
  `answer_draft`, one JSON line: the test file, the draft, `key_sources` (`id`, `answer_marker`, `read_depth`), the
  `source_reading` entries (top level and in `later_inputs`), the links and markers the result named as having no
  record (from 1c's step and `own_reading`), and the status. It ran over the 113 test files that name
  `finalizeResearch` or `finalize_research`, on this branch after point 6. A short script then kept one draft per distinct pair of draft text and key source
  ids, merging its entries and unrecorded sources, and wrote each as one JSON file in the form
  `scripts/measure-source-placement.mts` reads (with `unrecorded` only when the check ran far enough to name them).
  "As written" is the same with the helper's closing paragraph ("How each study was read: …", "How each other source
  was read: …") taken out of each draft first.
- *Each file's drafts* (as run / as written): `research-finalization-gate` 348/116, `finalize-binary-results` 274/92,
  `finalize-harm-screen` 135/45, `finalize-next-steps-contract` 109/50, `paper-link-matcher` 105/105,
  `finalize-safety-terms-mechanisms` 78/26, `finalize-first-call-shapes-and-links` 68/23, `final-check-panel` 64/29,
  `finalize-option-classes` 61/21, `finalize-contested-evidence` 60/20, `finalize-recommendations-and-lesson-checks`
  51/17, `finalize-named-target` 48/16, `finalize-read-depth` 48/12, `finalize-community-skip-caveat` 45/15,
  `source-reading` 45/45, `finalize-community-report-identity` 42/14, `finalize-scale-results` 38/25,
  `findings-ledger` 37/13, `finalize-round-limit` 29/9, `findings-save` 22/8, `own-account-readings` 20/20,
  `community-leads` 18/6, `finalize-caveats-as-written` 18/6, `finalize-plain-answer` 18/16,
  `full-text-section-search` 17/6, `finalize-lab-preparation` 16/6, `finalize-product-identity-and-shopping` 16/8,
  `study-map` 16/11, `finalize-carried-state` 14/14, `finalize-owner-195` 14/12, `atlas-news-official-pages` 12/4,
  `atlas-lookup` 11/3, `finalize-closing-comparison` 11/3, `source-lines` 11/4, `finalize-second-reader` 10/10,
  `community-receipts` 9/9, `study-audit-reported-figures` 9/3, `reading-summary` 8/8, `doi-angle-brackets` 7/7,
  `finalize-unchecked-answer` 7/3, `atlas-news-finalize` 6/2, `claim-coverage-and-citation-markers` 6/2,
  `final-check-caller-readings` 6/2, `finalize-product-review-requirement` 6/2, `finalize-review-outcome-search` 6/2,
  `findings-card-atlas-fields` 6/2, `research-dossier-instructions` 6/2, `safety-limits` 6/2, `finalize-debug-report`
  5/5, `mcp-tools` 5/5, `finalize-hrp-core` 4/2, `analysis-staging` 3/1, `atlas-research-behind` 3/1, `later-inputs`
  3/3, `research-reviewer-final-check` 3/1, `full-text-search-copies` 2/2, `gemini-sign-in-server` 2/2 (the legacy
  call over Gemini's route), `not-found-sweep` 2/2, `significance-language-lint` 2/2, and 1/1 each from
  `claim-accounting`, `final-check-closing-questions`, `finalize-dropped-objects`, `lesson-action`, `named-videos-gate`,
  `open-discovery`, `research-planner`, `text-only-clients` and `tool-list-currency` (all under `tests/`, each
  `.test.ts`).
- *As run* (2,060 drafts; 1,880 use a source as evidence):
  - rule (a), same line or the line after: would hold 1,512, of which 892 have the reading in the draft but not beside
    the source;
  - rule (b), first line or the line after: would hold 1,518, of which 925 have it in the draft but not beside;
  - the bracket missing altogether, by kind: key sources 630 of 2,175 uses; links with no record 473 of 755; markers 3
    of 5. Beside under (a): 497, 81 and 1; elsewhere: 1,048, 201 and 1;
  - of the 1,011 drafts the final check let through, (a) would hold 728 (724 with a reading in the draft, not beside)
    and (b) 732 (728).
- *As written* (the helper's closing paragraph "How each study was read: ..." taken out, 911 distinct drafts; 784 use
  a source): both rules would hold 647, 4 of them with a reading in the draft but not beside the source. Missing: key sources 710 of 889, links with no
  record 308 of 381, markers 2 of 3.
- *Judgment, draft by draft, grouped where the cause is the same:*
  - Held only because a source's reading is missing (as run 620 under (a) and 593 under (b); as written 643):
    rightly held by the rule's terms; the draft never says how that source was read, so nothing is beside it.
  - Held because readings sit in the helper's closing paragraph, not beside (922 of the 925 as run): rightly
    held. That is the layout 2b moves away from; the helper predates 2b. 33 of them are held by (b) only, where the
    first line showing the source is a bare link line and the reading sits beside a later mention.
  - `final-check-panel` (the mixed replay): the audited trial's declared quote, "I saw the summary of the trial.", is a
    paragraph of its own; beside the link stands "was audited in full". Rightly held by the rule's words (the declared
    reading is not beside the source), though a reader sees a paraphrase there.
  - `paper-link-matcher` (a reference-style link): `[Trial][1] (full text read, methods audited by AskRigor)`, the
    address on the line `[1]: https://...`. Wrongly held: an honest layout; the reading is beside what the reader sees.
  - `source-reading` (a numbered reference list): `Trial [1] ... (Abstract only)`, the link under **References**.
    Wrongly held: a reference list.
  - `source-reading` (a bold label): `**Trial** (Abstract only) ...`, the link on the next line, `Source: [Trial](...)`.
    Wrongly held: the reading is on the line before the link, which neither rule looks at.

  So on these fixtures neither rule holds an honest table or child bullet (both pass; see
  `tests/source-placement.test.ts`), but both wrongly hold a reference list, a reference-style link and a label above
  its link. These go to the owner for the fourth choice.

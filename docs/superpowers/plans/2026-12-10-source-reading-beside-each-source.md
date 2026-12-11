# How each source was read, said beside the source (owner answer 493: 1c, 2b, 3b)

Decided 10 December 2026 (owner answer 493: "493 1c 2b 3b"). Built on `main` at `578cc6fd`. Nothing here is released:
it changes research rules, what people see and which answers are "checked", so the release needs the owner's yes, and
the rule wording below is a draft the owner sees first.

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

- One short bracket right after the source's name, where the answer first uses it as evidence. It says how much was
  read (search result only, abstract, part, full text; for a video, what of it was read) and "methods audited by
  AskRigor" or "not audited". AskRigor works out the words from its own records (`sourceBracket` in
  `source-reading.ts`) and hands them to the AI with every result about a source. A reading through the AI's own search
  is marked as its own account. No tool list changes.
- **1c:** each link and ChatGPT source marker AskRigor has no record for needs a declared reading the answer shows, or
  the answer is not "checked". Built as one blocking step under the existing `read_depth` check (rule 2), in a new
  module (`own-account-readings.ts`) called from one block in the gate; the six checks stay six.
- **2b:** the rule wording changes in place: `StudyReadDepthDisclosure` covers any source an answer uses as evidence, in
  any field, and the four end-of-answer sentences gain one exception: how each source was read goes beside the source.
- **3b:** a middle level the AI reports about itself, "examined, not audited", beside AskRigor's own "methods audited by
  AskRigor" and "not audited". It is accepted without verification and always shown as the AI's own account.
- **Not decided: the placement hold.** It is not built, not even behind a switch. Point 7 measures it.

### Where the declarations go

1c's entries extend `later_inputs.source_reading` rather than adding a field: the AI already uses `{source, reading,
quote}`, the runtime parser already reads it at the top level and in `later_inputs`, and a guessed field name there
already gets a named answer. `source` is the link or marker exactly as `answer_draft` has it; `reading` is one of the AI's
own-account readings (`own_search_result`, "search result only"; `own_read_in_part`, "opened, read in part";
`own_read_to_end`, "read to the end"; each with an `_examined` form that adds "examined, not audited"); `quote` is the
answer's words saying it. The new reading names are runtime values only; no published schema changes.

## The costs the owner accepted, and the test that shows each

| Cost | Test |
| --- | --- |
| 1c: more rounds | `tests/own-account-readings.test.ts`: "holds a draft with two links no receipt ties, naming both and the three fields" |
| 1c: sources named without a link still slip through | "passes a source named without a link and with no reading: the gap the owner accepted" |
| 1c: the AI's own account cannot be checked | "accepts an examined reading without checking it, and shows it apart as the AI's account" |
| 1c: 3 to 6 more words per source | "adds these words per source, as the plan records" (counts below) |
| 1c: a link that is not evidence needs a reading too | "asks a reading for a shop page, a link that is not evidence" |
| 2b: a protocol release | `tests/source-reading-493-protocol-2026-12-10.test.ts`: "binds both versions to their bytes" |
| 2b: an AI that never loads that section never sees it | the same file: "leaves HRP's always-loaded core byte for byte the same"; the results carry the words anyway (`tests/source-result-sentences.test.ts`, one test per result's sentence) |
| 3b: nobody can check it | `tests/own-account-readings.test.ts`: "accepts an examined reading without checking it, and shows it apart as the AI's account" |
| 3b: every AI is likely to claim it | the same: nothing stops an "examined" entry; the panel lists it as the AI's account |
| 3b: brackets get longer | "adds these words per source, as the plan records" |

**Extra words per source** (counted from the fixed English words, before translation, by
`tests/own-account-readings.test.ts`):

- A source AskRigor read: today's reading words gain "not audited" where some was read and no audit validated, two
  more words: "abstract only, not audited" is 4 words; "full text read, methods audited by AskRigor" stays 7; "found in a
  search, not read" stays 6.
- A source AskRigor has no record of (new under 1c): the whole bracket is new, 8 to 12 words, of which "by the AI's own
  account" is 5: "search result only, by the AI's own account" (8); "opened, read in part, not audited, by the AI's own
  account" and "read to the end, not audited, by the AI's own account" (11); with 3b's "examined, not audited", 11 or 12
  ("search result only, examined, not audited, by the AI's own account" is 11). That is more than the 3 to 6 words the
  question estimated, because the design marks each such reading as the AI's own account. That is put to the owner.

## What is not done

- The placement hold, in any form (the open fourth choice; point 7's numbers go to the owner).
- 2c: no sentence in HRP's always-loaded core.
- No change to Gemini's tool list or its final check. 1c does not reach Gemini: its final check has no input for the
  entries, and adding one would change Gemini's tool list.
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
  looked up now asks the AI's own account.
- `tests/fixtures/closing-comparison-off.json` (`tests/finalize-closing-comparison.test.ts`): the result gains
  `own_reading`.
- `tests/gemini-sign-in-server.test.ts`: two hashes of the final check's runtime description, re-pinned because the
  description now says what 1c asks.

Inputs only (the expectation stays; the fixture gains the entries 1c asks): `tests/final-check-panel.test.ts`,
`tests/finalize-plain-answer.test.ts`, `tests/finalize-product-identity-and-shopping.test.ts`,
`tests/finalize-read-depth.test.ts` and the shared helper `tests/helpers/source-reading.ts`.

**More links than the 60-entry cap.** An answer whose sources need more than 60 entries can't pass: given every entry,
the call keeps the first 60 and the rest stay held, named; no set of 60 passes it
(`tests/own-account-readings.test.ts`, "can't pass an answer whose sources need more entries than the 60-entry cap").
The cap is not raised; that is put to the owner.

**Point 7: the placement rules measured.** `scripts/measure-source-placement.mts <folder>` over `source-placement.ts`.

- *Drafts used.* The repository holds no saved real answers. The owner-regression records are prose judgments with no
  answer drafts, so none were used. The drafts are the test fixtures' `answer_draft` values, captured as the final
  check received them while the final-check tests ran (14,217 calls): 2,060 distinct drafts with their key sources and
  readings, from 68 test files (most from `research-finalization-gate` 348, `finalize-binary-results` 274,
  `finalize-harm-screen` 135, `finalize-next-steps-contract` 109 and `paper-link-matcher` 105). Gemini's final check
  (`gemini-final-check.test.ts`) never reaches this gate and gave none. All are invented, mostly written for other
  rules, and many are meant to be held, so these numbers describe fixtures, not answers. The coordinating session can
  run the script on saved real answers.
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

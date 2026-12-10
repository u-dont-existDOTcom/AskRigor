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
| 1c: more rounds | `tests/own-account-readings.test.ts`: "two unrecorded links with no readings: not ready under read_depth, naming both" |
| 1c: sources named without a link still slip through | "a source named without a link and with no reading passes (the gap the owner accepted)" |
| 1c: the AI's own account cannot be checked | "examined, not audited is accepted without verification and shown as the AI's own account" |
| 1c: 3 to 6 more words per source | "the extra words per source" (counts below) |
| 1c: a link that is not evidence needs a reading too | "a shop-page link needs a reading" |
| 2b: a protocol release | `tests/source-reading-493-protocol-2026-12-10.test.ts` binds both versions to their bytes |
| 2b: an AI that never loads that section never sees it | the same file: "the HRP core is unchanged" (the new wording is outside it); the results carry the words anyway (`tests/source-reading.test.ts`, "each result's sentence") |
| 3b: nobody can check it | "examined, not audited is accepted without verification ..." |
| 3b: every AI is likely to claim it | the same: nothing stops an "examined" entry; the panel lists it as the AI's account |
| 3b: brackets get longer | "the extra words per source" |

**Extra words per source** (counted from the fixed English words, before translation; filled in at the end).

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

# W52 · The waiting tool-list fixes, in the same refresh as the research record

Owner answer 484b (10 Dec 2026): release #648, #649 and #654 together, after one more small build that adds the tool-list
fixes that are waiting. #648 already changes the tool list, and every list change costs each app one refresh (the owner,
22 Nov 2026), so these four ride in the same refresh. This build stacks on #654's branch with #663's notice fix in it.

Lines below are as they were on the base of this build.

## The four changes

| Change | File and line | Lists it changes |
|---|---|---|
| 2a. `finalize_research` `plain_answer_comparison[].sources`: drop "left out for a first-turn correction backed by the answer's own sentence" (row 2 of `docs/tool-list-changes-waiting.md`). The check already asks a first-turn correction for the same backing as a confirmation or qualification. | `apps/research-mcp/src/research-finalization-gate.ts` L1037-1040 | main address, Claude |
| 2b. `finalize_research` `key_sources[].id`: "DOI, PMID or PMCID, or the link of a forum thread read here with read_forum_thread." (row 3). The sources check already accepts such a thread by its verified `forum_thread_read` receipt. | `apps/research-mcp/src/research-finalization-gate.ts` L680 | main address, Claude |
| 3. `acquire_open_full_text` `doi`: the published pattern takes "<" and ">", as `runtimeActionDoiSchema` does (row 4). `angleBracketDoiNote` is reworded so it stays true for an app on the older list and one on the new list. `runtimeActionDoiSchema`, the percent-escaped reading and `later_inputs.doi` stay. | `apps/research-mcp/src/actions/open-full-text-route.ts` L71-73; `apps/research-mcp/src/register-tools.ts` L5835-5848 | main address, Claude |
| 4a. `get_protocol_manifest`: the title "AskRigor protocol versions" and `idempotentHint: true`, in an annotations object of its own (bug report ARL-0131). | `apps/research-mcp/src/register-tools.ts` L1342-1366 | main address, Claude; Gemini only once it has room (below) |
| 4b. A note field for Gemini: `researchRecordNote` and `withoutResearchRecordInputs` also read and remove a top-level `research_note`; Gemini's six literature tools publish it (owner answer 499a, below). | `apps/research-mcp/src/research-record-note.ts`; `apps/research-mcp/src/gemini-published-inputs.ts`; `apps/research-mcp/src/gemini-tool-catalog.ts`; `apps/research-mcp/src/research-record-capture.ts` L259-263 | Gemini only, on six tools |

Gemini's own final check has its own input (`GEMINI_FINAL_CHECK_INPUT`) and no forum reader, so 2a and 2b leave its list
as it is. Its `doi` is a plain string, so 3 does too.

## Gemini's room

Gemini's catalog (`tests/fixtures/frozen-tool-lists/gemini.json`, measured as `JSON.stringify({ tools })`) is 24,484 bytes
against `GEMINI_CATALOG_MAX_BYTES` 24,500 (`apps/research-mcp/src/gemini-tool-catalog.ts` L14), with its descriptions
already at their floor. The note field on its 18 research tools and the title and mark do not fit as it stands. The
runtime part of 4b changes no list and is built first; how to make room is the owner's choice, with each way measured
below. Nothing raises the budget, lowers the description floor, or drops a tool or an input meanwhile.

**Owner answer 499a (11 Dec 2026):** as built, plus the note field on Gemini's six literature tools only, with the
budget raised from 24,500 to 24,700 bytes and no wording change. The six are `search_pubmed`, `search_europe_pmc`,
`acquire_open_full_text`, `continue_open_full_text`, `validate_study_method_audit` and `validate_review_method_audit`
(`GEMINI_NOTE_TOOLS` in `gemini-published-inputs.ts`): where the AI draws conclusions and picks its next step. Each
gets `research_note` as `{ "type": "string" }`, with no description, after `run`. The title and safe-to-repeat mark
stay off Gemini's list. Not chosen: 499b (nothing more on Gemini) and 499c (the lesson and final-check descriptions cut
to 64 characters). Why the margin below 25,000 was set at 500 bytes on 28 Nov 2026 is not recorded.

The raised budget applies to the catalog with the final check on (`GEMINI_FINAL_CHECK_CATALOG_MAX_BYTES`), the one the
notes are published in. The catalog served with the switch unset keeps 24,500 (`GEMINI_CATALOG_MAX_BYTES`): at 24,700
it would keep `search_pubmed`'s `later_inputs` envelope (24,648 bytes, digest `480ac702…`), which 499a does not ask for,
so it stays as released (`ef15a5e5…`, 24,484 bytes).

## Not done here

- The other rows of `docs/tool-list-changes-waiting.md`: they wait for features that are not on for everyone.
- The rule wording bug report ARL-0131 asks to correct ("the versions named at the top of the AskRigor tool list"),
  for another build.
- How Gemini's Deep Research runs; Gemini's shortened descriptions.
- An invitation to send a note in the record's notice to Gemini: 499a adds the field with no wording change, so the
  notice only stops saying that Gemini does not ask for a note (below).
- Any protocol change, roadmap line, release record, merge, release or deployment.

## Words that change once Gemini publishes the note

Listed for the owner before 499a; each said Gemini does not ask for a note. Changed for 499a as the next list says.

- The account page (`apps/research-mcp/src/atlas/research-record-pages.ts` L74-76): "ChatGPT and Claude can include a
  note with a step about a conclusion, a next step, or something read outside AskRigor. Gemini links steps with its
  signed run."
- `docs/privacy-data-map.md` L3042: "ChatGPT and Claude can explicitly send an optional research note with the next
  call." and "Gemini does not advertise a note input in this stage. If a call supplies one anyway, the account record
  keeps it."
- `docs/design-decisions.md`, the research record's entry: "Advertising note support waits for its next tool-list
  refresh."
- The record's notice to Gemini (`apps/research-mcp/src/research-record-capture.ts` L263): "without an AI note, which
  this app does not yet request."
- The privacy page (`site/privacy/index.html`) has no sentence about the record's notes.

Changed for 499a:

- If Gemini's list for the account offers the note field, the account page says "Gemini's tool list offers that note only with six of its
  tools: its two literature searches, reading a paper in full and continuing it, and its study and review audits."
- The privacy data map: "Gemini does not advertise a note input in this stage." became "Gemini's tool list, with its
  final check on, offers a note input (`research_note`) on six tools only: `search_pubmed`, `search_europe_pmc`,
  `acquire_open_full_text`, `continue_open_full_text`, `validate_study_method_audit` and
  `validate_review_method_audit` (owner answer 499a). Its other tools, and its list with the final check off, do not
  advertise one." The next sentence stays: a note a Gemini call supplies anyway is kept.
- The design decisions: the research record's entry says note support "waited for a tool-list refresh; Gemini's list
  offers it on six literature tools since owner answer 499a", and 499a has its own entry.
- The record's notice to Gemini for a step without a note: on the six tools, "This step was kept in your research
  record without an AI note."; on its other tools, "…without an AI note, which this tool does not yet request." Both
  are true with the final check on or off.
- Not changed: the privacy data map's later-inputs row (`later_inputs`, owner answer 189a), which describes
  `research_note` as a later input only.

## Measured at the end

`npx tsx scripts/freeze-tool-lists.mts --write`, then `--check`:

```
mcp: tool_list_version 428e4aff8cf883cc; 346726 bytes; without later_inputs: none
claude: tool_list_version 9ec01fb1db93cb27; 409628 bytes; without later_inputs: none
gemini: tool_list_version 7e990710e274f073; 24484 bytes; without later_inputs: (all 24 tools, as before)
```

Before: main address `3a477de0ec66f858` (346,632 bytes), Claude `05e98b5d8a0ef046` (409,534 bytes), Gemini
`7e990710e274f073` (24,484 bytes).

Tool by tool against the base's lists (the same 35, 35 and 24 tools, in the same order):

| List | Tool | What changed |
|---|---|---|
| main address, Claude | `get_protocol_manifest` | `title` and `annotations.title` "AskRigor protocol versions"; `annotations.idempotentHint` true |
| main address, Claude | `acquire_open_full_text` | `inputSchema.properties.doi.pattern` takes "<" and ">" |
| main address, Claude | `finalize_research` | the descriptions of `key_sources[].id` and `plain_answer_comparison[].sources` |
| Gemini | none | unchanged; its list without the final check keeps digest `ef15a5e5…` (24,484 bytes) |

`manage_research_access` is as the base left it on every list. `docs/tool-inventory-v0.1.0.json` changes the same
three tools; `docs/custom-gpt-action-openapi.json` is unchanged.

Gemini's room, measured on its served list with the final check on (the catalog is refused at or above the budget):

| Way | Catalog bytes | Fits |
|---|---|---|
| As built: no note, no title or mark on Gemini | 24,484 | yes (15 bytes to spare below 24,500) |
| `research_note` on one tool | 24,518 | no |
| on all 18 run tools (34 bytes each, 612 in all) | 25,096 | no, and over 25,000 too |
| the title and mark alone (37 + 22 bytes) | 24,543 | no |
| all 18 notes, title and mark | 25,155 | no |
| budget 24,700; notes on the six literature-path tools | 24,688 | yes; a seventh makes 24,722 |
| budget 25,000; notes on 15 tools (not `load_protocol`, `resolve_doi`, `get_youtube_video`) | 24,994 | yes |
| budget 25,000; title, mark and 13 notes | 24,985 | yes |
| budget 24,500; `submit_lesson_candidate` (160 characters) and Gemini's `finalize_research` (158) cut to 64 characters; six notes | 24,498 | yes; a seventh does not |
| budget 25,000; both cut to 64 characters; title, mark and all 18 notes | 24,965 | yes, 35 bytes below 25,000 |

The other compacted descriptions are already 47 to 63 characters. With the final check off, a title and mark on Gemini
would change its digest and, at the floor, drop `verify_protocol_integrity`'s `later_inputs`.

## Measured for owner answer 499a

`npx tsx scripts/freeze-tool-lists.mts --write`, then `--check`:

```
mcp: tool_list_version 428e4aff8cf883cc; 346726 bytes; without later_inputs: none
claude: tool_list_version 9ec01fb1db93cb27; 409628 bytes; without later_inputs: none
gemini: tool_list_version fe05d881f42d591c; 24688 bytes; without later_inputs: (all 24 tools, as before)
```

The main address and Claude lists are byte for byte as above. Gemini's list was `7e990710e274f073` (24,484 bytes) and
is now `fe05d881f42d591c` (24,688 bytes), 12 bytes under its new 24,700-byte budget. Tool by tool, the only change is
`inputSchema.properties.research_note` added, as `{ "type": "string" }`, to `search_pubmed`, `search_europe_pmc`,
`acquire_open_full_text`, `continue_open_full_text`, `validate_study_method_audit` and `validate_review_method_audit`.
No description changes (the compacted ones stay 47 to 63 characters), and no other tool or input changes. Gemini's
list with the final check off keeps digest `ef15a5e5…` (24,484 bytes). `docs/tool-inventory-v0.1.0.json` (the main
address) is unchanged.

## After the release

- ChatGPT and Claude: each app refreshes AskRigor once, as #648 needs; the one refresh covers this build too.
- Gemini: its list changes (the note on six tools), so the owner removes AskRigor in Gemini's settings and adds it
  again once. Until then its earlier list does not offer the note field. With recording on, AskRigor still keeps
  a note the app sends anyway.

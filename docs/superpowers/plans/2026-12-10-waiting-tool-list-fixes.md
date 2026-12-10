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
| 4b. A note field for Gemini: `researchRecordNote` and `withoutResearchRecordInputs` also read and remove a top-level `research_note`; Gemini's research tools publish it once its catalog has room. | `apps/research-mcp/src/research-record-note.ts`; `apps/research-mcp/src/gemini-published-inputs.ts`; `apps/research-mcp/src/research-record-capture.ts` L259-263 | Gemini only, once it has room |

Gemini's own final check has its own input (`GEMINI_FINAL_CHECK_INPUT`) and no forum reader, so 2a and 2b leave its list
as it is. Its `doi` is a plain string, so 3 does too.

## Gemini's room

Gemini's catalog (`tests/fixtures/frozen-tool-lists/gemini.json`, measured as `JSON.stringify({ tools })`) is 24,484 bytes
against `GEMINI_CATALOG_MAX_BYTES` 24,500 (`apps/research-mcp/src/gemini-tool-catalog.ts` L14), with its descriptions
already at their floor. The note field on its 18 research tools and the title and mark do not fit as it stands. The
runtime part of 4b changes no list and is built first; how to make room is the owner's choice, with each way measured
below. Nothing raises the budget, lowers the description floor, or drops a tool or an input meanwhile.

## Not done here

- The other rows of `docs/tool-list-changes-waiting.md`: they wait for features that are not on for everyone.
- The rule wording bug report ARL-0131 asks to correct ("the versions named at the top of the AskRigor tool list"),
  for another build.
- How Gemini's Deep Research runs; Gemini's shortened descriptions.
- The account-page and privacy words about notes (listed below for the owner, not changed).
- Any protocol change, roadmap line, release record, merge, release or deployment.

## Measured at the end

To be filled in from the freeze script and the tool-by-tool comparison.

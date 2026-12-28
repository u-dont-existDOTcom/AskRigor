# Individual claim tracking and final-answer verification — development candidate

Task: owner requested the four recommendations (individual tracking, final reconciliation, GPT structured checker, Claude CLI second review). No Pangram access or detector test is involved. The previous fixed-evidence 12-answer pilot found both structured checkers recovered one omitted material result, 9/9 key points vs 8/9 (independent 8.5/9) baseline; only three cases, and one precision problem in Claude according to independent evaluation. Evidence supports a reversible comparison, not deployment or a new blocking rule.

## Plan and critical challenge

- Existing claim accounting covers plain-answer claims; retain it. A ledger restricted to those claims can miss newly discovered harms, null results and exact limitations. A ledger itself does not prove those facts enter the answer. The reviewer must inspect actual source passages and actual draft in both directions.
- Do not add a seventh stopping check, extra finalize calls, a mandatory model provider, raw study packets to server logs, a server-side paid model, or automatic transfer of private evidence. A CLI installed on the owner's machine is not available to every person's ChatGPT. Use their own AI; Claude is conditional, not a prerequisite.
- Start development-account-only and off by default. Guidance goes in both inspect result halves; reinforce when the accepted non-light research plan begins. No published schema/catalog change. The caller keeps ledger, checker prompts, revisions and provenance. The finalization gate still checks the one actual revised draft.
- Provide a local deterministic validator for exact claim IDs, source passages and final answer quotes (not a semantic judge or proof of complete coverage). Test omissions, unsupported assertions, partial review, stale output, unresolved claims, duplicate/missing IDs, and off/nondev gates. The actual reviewer is the caller's GPT; use an independently authorized Claude CLI for difficult cases only.
- Verify focused tests and compare current candidate in a development session before release. No deployment or production changes; actual live completeness and latency remain to be tested.

## Recovery
Baseline current main at branch creation; code and focused tests follow. Continue from this draft, not the existing unrelated release branch. Lesson queue at session start: 107 open candidates, 5 needs review, 46 accepted not incorporated, 62 incorporated/closed, 5 deletion eligible; suggested-fix lane unrecorded 0. No change to that queue.

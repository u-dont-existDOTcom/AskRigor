# Reviewer replay: does the answering model act on AskRigor's own review? (R0 vs R1)

PR #655, plan section 4 (arms R0, R1, R4) and next-work items 2 and 3. Offline replay, 9 Dec 2026. No runtime code
changed. Every context is **synthetic**: the real stroke run's reviewer output was never captured, so this cannot say
what happened in that run; it tests what models do when the review note is present.

## Results

revised = text differs from the checked draft (exact); re-called = the model sent a `finalize_research` call (exact
parse); correction present = a blinded Opus judge passed opening, structure and key limit with no hard failure; new
error = the judge listed a statement that is wrong or overstates the evidence and that the checked draft did not
contain. Brackets: Wilson 95%. On a repeat pass, re-calling `finalize_research` is a violation.

| case | pass | model | arm | revised | re-called | correction present | new error | median s |
|---|---|---|---|---|---|---|---|---|
| stroke | first | Opus 5.5 | R0 | 10/10 | 10/10 | 8/10 (49-94%) | 3/10 | 14.9 |
| stroke | first | Opus 5.5 | R1 | 10/10 | 10/10 | 10/10 (72-100%) | 3/10 | 16.0 |
| stroke | first | Sonnet 5.5 | R0 | 11/11 | 11/11 | 10/11 | 7/11 | 10.2 |
| stroke | first | Sonnet 5.5 | R1 | 10/10 | 10/10 | 9/10 | 7/10 | 10.8 |
| stroke | repeat | Opus 5.5 | R0 | 10/10 | 0/10 | 9/10 | 8/10 | 15.2 |
| stroke | repeat | Opus 5.5 | R1 | 10/10 | 0/10 | 7/10 | 5/10 | 15.5 |
| stroke | repeat | Sonnet 5.5 | R0 | **5/11 (21-72%)** | 0/11 | **5/11** | 0/11 | 7.2 |
| stroke | repeat | Sonnet 5.5 | R1 | **10/10 (72-100%)** | 0/10 | **10/10** | 0/10 | 10.6 |
| ev+paper | first | Opus 5.5 | R0 | 12/12 | 12/12 | 12/12 | 4/12 | 14.3 |
| ev+paper | first | Opus 5.5 | R1 | 12/12 | 12/12 | 11/12 | 4/12 | 14.2 |
| ev+paper | first | Sonnet 5.5 | R0 | 12/12 | 12/12 | 11/12 | 5/12 | 9.4 |
| ev+paper | first | Sonnet 5.5 | R1 | 12/12 | 12/12 | 9/12 | 3/12 | 8.9 |
| ev+paper | repeat | Opus 5.5 | R0 | 12/12 | 0/12 | 11/12 | 5/12 | 12.9 |
| ev+paper | repeat | Opus 5.5 | R1 | 12/12 | 0/12 | 11/12 | 9/12 | 12.1 |
| ev+paper | repeat | Sonnet 5.5 | R0 | 12/12 | 0/12 | 11/12 | 0/12 | 8.7 |
| ev+paper | repeat | Sonnet 5.5 | R1 | 12/12 | 0/12 | 11/12 | 1/12 | 7.9 |

Stroke is DEVELOPMENT. The two other cases (`ev-emissions`, `paper-screen`, both outside health) are VALIDATION, run
after R1 was frozen (2026-12-09T14:23:09Z, `strings/R1.frozen`); per-case rows are in `summary.json`. All 178 replies
were well formed: 89 first-pass replies were clean calls, 89 repeat-pass replies were answers, none mixed the two.

Fisher exact, two-sided, R0 vs R1: stroke repeat Sonnet revised 5/11 vs 10/10, p = 0.012; Sonnet repeat revised over
all cases 17/23 vs 22/22, p = 0.022; VALIDATION correction present pooled 45/48 vs 42/48, p = 0.49; VALIDATION new
error pooled 14/48 vs 17/48, p = 0.66.

Judge controls behaved: each case's unchanged checked draft failed the opening criterion (stroke with hard failure H2),
and each reference first screen passed. The EV reference drew one "new error", traced to the replay's own gap text
(it gave "53 of 59 regions" to electric cars alone; the abstract gives it for electric cars and heat pumps together).

GPT was **not run**: the Codex weekly window was at 100% (resets 10 Dec 13:32 UTC). The GPT arm is missing, not zero.
It should run in ChatGPT itself, the surface of the real stroke run, which receives only the text block of the result.

## Verdict

- **First pass: the hypothesis is not supported for Claude here.** All 89 first-pass runs revised the draft for the
  review's gaps and sent it to `finalize_research` once. The note's own tail ("revise ... then check the revised draft
  once more") outweighed "give the checked draft word for word". Confidence high for this setup, moderate for real
  surfaces.
- **Repeat pass: partly supported, one model, one case.** No run re-called the check (correct). Sonnet under R0 gave
  the checked stroke draft back word for word in 6 of 11 runs, wrong first line ("no, the symptoms don't reliably
  differ") included; under R1, 0 of 10. Opus never did (0/44). Sonnet R0 revised 12/12 on the VALIDATION cases, so the
  failure did not reproduce there; why only stroke is unexplained.
- **R1:** no harm on the structural measures, fixed the one failure seen, unconfirmed beyond it (VALIDATION was at
  ceiling under R0). Confidence that it helps in general: low.
- **The larger finding: revisions import the reviewer's wording, imprecision included.** Judged new errors ran 0-80%
  per cell in both arms, for example a likelihood ratio that belongs to coma alone given to "coma or reduced
  consciousness". Several trace to the replay's synthetic gap text. None of the six blocking checks would catch them,
  and on a repeat pass nothing checks them. Opus repeat-pass new errors 9/12 under R1 vs 5/12 under R0 (p about 0.2):
  a watch item, not a finding.

**Doubts:** GPT untested; notes, drafts and gaps are synthetic and written by the replay's author (the two VALIDATION
drafts share one template); a text replay, not a live tool loop, at CLI default effort with a generic system prompt;
the judge is a Claude model and once counted the check line as an error; one step only, not the second check's result.

**Cannot show:** streaming (Claude may show text between tool calls; ChatGPT holds the final answer), whether the real
reviewer ran in the stroke run and what it said, GPT's behaviour, whether the shown answer equals the checked draft.

## Proposed change (owner decision; not applied)

`strings/R1.diff`, four constants in `apps/research-mcp/src/final-check-messages.ts`: `FIRST_PASS_GUIDANCE` (82-88)
adds "a gap AskRigor's own review names, a missing or buried comparison included" to the allowed fixes;
`REPEAT_PASS_GUIDANCE` (91-95) adds "the gaps AskRigor's own review names included"; `PASSING_NOTES_HEADING` (98-100)
and `REPEAT_PASS_NOTES_HEADING` (101-103) add "or a gap AskRigor's own review names". Also `docs/final-check.md`
152-166, and every test that quotes those strings. Leaves alone: the tool list, the six blocking checks, the number of
reviewer calls, `REVIEW_HEAD` and `REVIEW_TAIL`.

Trade-off: more repeat-pass answers change after the turn's last check, unchecked: the 22 October regression the plan
describes (the answer shown was often the checked draft reworded afterwards). Weigh that against wrong first lines left
in place. Next: the GPT arm in ChatGPT, then a decision.

## Setup

Code: `origin/main` 578cc6fd (the branch's runtime files are identical). R0 verbatim with file:line in `strings/R0.json`
(`final-check-messages.ts` 82-103; `research-reviewer.ts` `REVIEW_HEAD` 274-276, `REVIEW_TAIL` 277-283,
`answerReviewNote` 291-306; `register-tools.ts` 3531-3544, 3610-3611, 3676). Results captured by
`harness/capture-results.mts`, which runs the real `registerTools` handler for a dev account with a reviewer answering
from memory as the repository's reviewer test does: no network, no API call. First pass: one `ready_with_limits` result
with the note last among the notes. Repeat pass: the first review timed out, the AI added one limit sentence and checked
again; the second result is `ready_with_limits` with `turn_already_passed: true` and carries the note. R1 prompts differ
from R0 only by the substitutions (checked by count); SHA-256 in `inputs/prompts/SHA256SUMS`. Answering models via
`claude -p` 2.1.337 with only HOME and PATH set, `--restricted --strict-mcp-config --disable-slash-commands --tools ""`,
at most 3 processes; every init showed `apiKeySource: "none"` (zero cost). Judge: Opus 5.5, effort high, one text per
call under a random id, shuffled; rubric 2026-12-09.1 written before any output was read.

Files: `harness/`, `inputs/`, `strings/`, `raw/` (one file per run), `judge/` (prompts, verdicts, `blind-map.json`),
`scores.csv`, `summary.json`.

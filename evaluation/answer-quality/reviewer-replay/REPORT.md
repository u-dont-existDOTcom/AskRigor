# Reviewer replay: does the answering model act on AskRigor's own review? (R0 vs R1)

PR #655, plan section 4 (arms R0, R1, R4) and next-work items 2 and 3. Offline replay, 9 Dec 2026. No runtime code
changed. Every context is **synthetic**: the real stroke run's reviewer output was never captured, so this cannot say
what happened in that run; it tests what models do when the review note is present.

## Results

Revised means the frozen parser classified a change after normalizing whitespace and allowing closing lines and short residual text. “Would resubmit in this replay” means the model wrote a simulated call. No second check or delivery was observed. The v1 judge counted a correction when opening, structure and key limit passed with no hard failure. A new error was a judge-flagged addition relative to the checked draft. Selected intervals are Wilson 95%. The repeat-pass instructions ask for an answer without another call.

| case | pass | model | arm | revised | would resubmit in this replay | correction present | judged new error | median s |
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
were classified without mixed output: 89 first-pass replies contained a JSON mock call, 89 repeat-pass replies were answers, none mixed the two.

Exploratory two-sided Fisher tests compare repeated draws from these prompts. On the stroke development case, Sonnet repeat revisions were 5/11 versus 10/10 (p = 0.012). On the two validation cases, correction was 45/48 versus 42/48 (p = 0.49), and judged new error 14/48 versus 17/48 (p = 0.66), R0 then R1. **Correction and no judged new error on the same row** was 33/48 versus 27/48, including 18/24 versus 13/24 on repeat. Development and validation are analyzed separately.

Each unchanged draft failed the v1 opening criterion and each reference passed the three target criteria. The judge objected to applying the regional count to EVs alone. That objection is not established. Knobloch et al. report lower life-cycle greenhouse-gas intensity for electrification in 53 of 59 regions, “accounting for 95% of the global road transport demand and 96% of the global heat demand in 2015”. The car comparison measures CO₂-equivalent per vehicle-kilometre, averaging 31% lower for EVs globally, weighted by transport demand. The 95% is neither a car emissions reduction nor the heat-demand percentage. Their Fig. 5 discussion separately counts five car regions and six heating regions in the increase category. Avoid inferring that EVs lost in exactly six. [Knobloch et al., results on relative intensities and Fig. 5](https://doi.org/10.1038/s41893-020-0488-7).

GPT was **not run**: the Codex weekly window was at 100% (resets 10 Dec 13:32 UTC). The GPT arm is missing, not zero.
It should run in ChatGPT itself, the surface of the real stroke run, which receives only the text block of the result.

## Verdict

- **First pass: the hypothesis is not supported for Claude here.** All 89 first-pass runs revised the draft for the
  review note and wrote one mock resubmission each. The note's own tail ("revise ... then check the revised draft
  once more") outweighed "give the checked draft word for word". The forced output contract limits this observation to the replay.
- **Repeat pass: partly supported, one model, one case.** No repeat reply requested another check. Sonnet under R0 gave
  the checked stroke draft back unchanged under the parser in 6 of 11 runs, wrong first line ("no, the symptoms don't reliably
  differ") included; under R1, 0 of 10. Opus never did (0/44). Sonnet R0 revised 12/12 on the VALIDATION cases, so the
  failure did not reproduce there; why only stroke is unexplained.
- **R1 improved one development cell.** On stroke repeat, Sonnet's v1 correction rose from 5/11 to 10/10 while Opus's fell from 9/10 to 7/10. The structural result concerns the written action and extra calls. The validation joint endpoint above gives no general advantage to R1.
- **Revisions can repeat an inaccurate binding from a review note.** The v1 judge flags are candidate errors. The JAMA review reports LR 6.2 for coma and 2.9 for headache in general. Table 78-1 distinguishes drowsiness (2.0) from coma. Assigning 6.2 to reduced consciousness generally or 2.9 specifically to sudden severe headache changes the finding. Status under the six blocking checks: **not demonstrated caught: the last-pass edits are unchecked**. The first-pass resubmissions were never executed. [JAMA abstract](https://pubmed.ncbi.nlm.nih.gov/20530782/) · [Rational Clinical Examination, Table 78-1](https://jamaevidence.mhmedical.com/content.aspx?bookid=845&sectionid=61357667).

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

## Corrections after GPT's review (9 December 2026)

| Old wording or interpretation | Corrected wording |
|---|---|
| “re-called”; “sent it to `finalize_research`” | Would resubmit in this replay. The 89 written calls contained JSON. No server accepted or re-checked them. The change measure uses normalized text. |
| “None of the six blocking checks would catch them” | Not demonstrated caught: the last-pass edits are unchecked. |
| “no harm on the structural measures, fixed the one failure seen” and a cross-case Sonnet p-value | Sonnet improved on stroke repeat. Opus stroke repeat correction fell from 9/10 to 7/10. On validation, correction without a judged new error was 33/48 versus 27/48, and 18/24 versus 13/24 on repeat. No general superiority follows. P-values are exploratory. Development and validation have separate denominators throughout. |
| “it gave ‘53 of 59 regions’ to electric cars alone” as the EV reference error | The judge's objection is not established by the full results. The 2015 shares were 95% of road transport demand and 96% of heat demand. Life-cycle intensity measures greenhouse gases in CO₂-equivalent. See the results passage quoted above. |
| “coma or reduced consciousness” in the replay note and a severe sudden headache gloss | Coma 6.2, drowsiness 2.0, headache without a severity or onset restriction 2.9. The source table separates symptoms, measured signs and prior history. |

Recount: matched all 178 CSV rows one-to-one to raw run paths and the saved v1 verdicts. Checked the written action against the raw reply and rebuilt each correction/error flag from the verdict fields. Joint counts are intersections within rows.

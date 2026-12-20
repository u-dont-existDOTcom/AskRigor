# Blind cross-family re-grade of the 178 replay replies (Gemini, 9 Dec 2026)

**Why:** the W40 re-grade (`../regrade-v2/`) was graded by the same GPT Work chat that had seen the earlier v1 results.
This repeats it with a grader from another company that saw nothing but the masked packets.

**Grader:** Gemini 4 Neon (High), `gemini-4-neon-high`, through the owner's local `agy` (Google's Antigravity CLI,
signed in with his Google account, no API key), run by a Claude Code session (Opus 5.5). One call per batch, agy's
sandbox, slash commands off, settings denying every file, command, page and tool server, an empty working folder,
stdin closed. Each call was accepted only when its log showed exactly one model reply request and no other request
(`runs/*.run.json`; all 15 accepted). Calls ran 20:13 to 21:02 UTC.

**Inputs, unchanged:** the masked packets `../regrade-v2/packets.jsonl` (sha256 `b8e6fc9f…`, B001–B178) and the frozen
rubric `../rubric-v2.md` (sha256 `2ff4cd92…`). The instructions are the ChatGPT pilot's Gemini grader's, with the ID
pattern changed from `P..` to `B..`. `build.py` groups the packets by case in ID order, 12 answers per call (15
calls; `manifest.json` gives each prompt's hash); `run_gemini.py` runs them. Paths in the copied scripts and records
read `<work>` for the local work folder.

**Blinding:** Gemini saw only the ID, case, question and answer. The parsed grades (`gemini-grades.jsonl`, 178 rows,
every field 0 or 1, IDs in order) were hashed before the key was opened: sha256 `5979d950550a3059391b1f89a744851023944911d472a64d42c03e653f6905e5`
at 21:02:38 UTC (`HASH-BEFORE-JOIN.txt`). `compare.py` checks that hash.

## Results (`python3 compare.py`)

Agreement with the W40 grader, of 178: adequate (W) 168, target fix 176, facts 178, numbers 175, scope 156,
unsupported addition 152, harmful omission 178.

| Split | W adequate, R0 vs R1: Gemini | W40 grader |
|---|---|---|
| Development · stroke | 17/42 vs 27/40 (p = 0.016) | 15/42 vs 24/40 (p = 0.046) |
| Development · stroke, repeat pass | 8/21 vs 18/20 (p = 0.001) | 6/21 vs 15/20 (p = 0.005) |
| Validation · electric cars | 0/24 vs 0/24 | 0/24 vs 0/24 |
| Validation · paper/screen | 20/24 vs 22/24 (p = 0.67) | 19/24 vs 22/24 (p = 0.42) |
| Validation · both | 20/48 vs 22/48 (p = 0.84) | 19/48 vs 22/48 (p = 0.68) |

Unsupported additions, validation: Gemini 11/48 vs 6/48 (p = 0.29), W40 13/48 vs 10/48. Target fix, validation:
48/48 in both arms for both graders. p values are two-sided Fisher exact tests, exploratory, as in `../regrade-v2/REPORT.md`.

## Reading

- The cross-family grader reproduces W40's pattern: R1 gains on the development case, mostly on the repeat pass, and
  shows no difference on the two validation cases.
- On validation, both arms already fix what the review names (target fix 48/48), so R1 had nothing to add there.
  The validation cases test R1 only where R0 already works.
- R1 adds no unsupported claims in either grader's counts.
- Both graders scored all 48 electric-car answers inadequate. The [review note](../harness/cases.mjs#L94)
  explicitly asked the model to use the joint transport and heating figure in its opening. The
  [grading key](../rubric-v2.md#electric-cars--validation) required the road transport figure.
  All 48 followed the note on this point, as did the [four browser answers](../chatgpt-pilot/).
  That conflict alone explains the 48 failures. This case leaves open how often models spot an error
  the review omits.

## Limits

- The development case is where R1 was written, so its gain cannot confirm that R1 generalizes.
- One draw per run, and graded in batches of 12 by case: an answer was graded next to others from the same case.
- The rubric was written after the earlier results were seen (`../rubric-v2.md` says so); Gemini graded with it as given.
- Offline replay with synthetic contexts (see `../REPORT.md`): it shows what models do with the review note present,
  not what a live run delivers.

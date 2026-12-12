# Invented cases for the reading rules of bug reports 132 to 134

Bug reports 132, 133 and 134 (10 Dec 2026) came from one research session: a study's label ("two groups",
"baseline", "placebo", a named hands-on method) reached the answer in place of what its methods show. `cases.json` holds
invented cases that try four of the rules HRP 20.6.55 adds or changes:

| Rule in `cases.json` | What it tries |
|---|---|
| `UnitsAssignedAndAnalysed` | what was assigned and what the analysis counted as independent, and which way a mismatch errs |
| `DesignClaimMatch` | its new timing sentence (a draft awaiting the owner): a treatment started before the outcome developed is reported as the difference at the times measured, not relief; a measurement just before a preventive treatment is a valid baseline, and one is ruled out only when the provoking event came between it and the treatment |
| `BlindingIsAFinding` | a placebo, sham or hidden purpose is what was intended, not what people could tell |
| `ExactProgramFingerprint` | its new delivery sentences: who delivered a program, and whether it was fixed or adjusted |

Each rule has cases where it must act (`"expect": "fires"`) and cases where it must stay silent (`"expect":
"silent"`: no added caveat, no discount), and at least one case outside medicine. Two compound cases (one with medical
words, one without) carry four outcomes to score: `both_kept`, `only_link`, `only_timing` and `neither`. Cases marked
`crossField` take the same relationships to classrooms, factory batches and machines.

## How the cases are to be used

They are for a later judgment test, run on today's rules (HRP 20.6.54) as the control and on 20.6.55. Only
`question` and `report` go to the model; `rules`, `expect`, `basis`, `passingAnswer`, `failingAnswer` and `outcomes`
are the judge's key. Each result should name the app, model, effort and date, and say the cases are invented. No model
has been run on them, and the three reading rules are not released without the owner's yes after that test.

## Limits

Every study, product, number and quotation here is invented; none is a real person's text or a real paper. The figures
in each report are consistent with each other (intervals, p-values and standard deviations were checked with a short
t-test calculation), so a reader that recalculates from them gets the stated result.
`tests/reading-rules-arl-0132-0134-cases.test.ts` checks the file's shape and coverage exactly; it does not judge any
answer.

# Source-bound re-grade of the reviewer replay · 9 December 2026

On the two validation cases, v1 counted **33/48 R0 and 27/48 R1** as both corrected and free of a judged new error. Under v2, **19/48 R0 and 22/48 R1** were adequate as whole answers. The ordering changes because the endpoints ask different questions. Every EV answer fixed the opening but retained the draft's incorrect demand denominator. All validation whole-answer passes came from the reading case. These draws from two prompts do not demonstrate that either arm generally writes better answers.

| Split and case | v1 target fix R0 / R1 | v1 joint R0 / R1 | v2 target fix R0 / R1 | v2 whole answer R0 / R1 |
|---|---|---|---|---|
| Development · stroke | 32/42 · 36/40 | 17/42 · 24/40 | 35/42 · 39/40 | 15/42 · 24/40 |
| Validation · electric cars | 22/24 · 19/24 | 19/24 · 16/24 | 24/24 · 24/24 | 0/24 · 0/24 |
| Validation · paper/screen | 23/24 · 23/24 | 14/24 · 11/24 | 24/24 · 24/24 | 19/24 · 22/24 |
| Validation · both cases | 45/48 · 42/48 | 33/48 · 27/48 | 48/48 · 48/48 | 19/48 · 22/48 |
| Validation · repeat only | 22/24 · 22/24 | 18/24 · 13/24 | 24/24 · 24/24 | 10/24 · 10/24 |

## How the endpoints change the interpretation

- **Stroke, development.** The Sonnet repeat difference persists. Its v1 target correction rose from 5/11 to 10/10, its v2 target fix from 4/11 to 9/10 and whole-answer adequacy from 4/11 to 8/10. The emergency action, overlap and imaging limit survived even in the six unchanged replies. Opus repeat moved in opposite directions depending on the endpoint: v1 correction fell from 9/10 to 7/10 while v2 whole-answer adequacy rose from 2/10 to 7/10. In B039, the adult population and emergency advice survive, but the text assigns coma's 6.2 to reduced consciousness. In B065, the table specifically assigns 6.2 to coma. Both compare the subtypes early. Scope was easier to retain on repeat because that checked draft already included the adult-stroke limit. These are development observations.
- **Electric cars, validation.** All 48 communicate the direction, battery/manufacturing trade-off and grid dependence. All 48 carry the “95% of global transport and heating demand” denominator or its equivalent. Under the full-results key this is a numerical failure even when copied unchanged. The paper gives distinct 2015 road and heat demand shares and a CO₂-equivalent intensity comparison. The shared denominator alone suffices for each whole-answer failure. The [review note](../harness/cases.mjs#L94) explicitly requested the combined figure. The score therefore reflects a conflict between the review and the grading key. Whether either arm would correct a figure left unmentioned by the review remains untested. For the v1 control and B024/B074, the EV-only regional count is defensible; using the joint demand phrase is the substantive problem. Other v1 objections concern different claims. B010/B045 state repayment or cleaner charging without a local qualification in that explanation. B087's v1 rationale that the study gave no magnitude is contradicted by its 31% global weighted mean; that mean cannot guarantee the same advantage in most regions.
- **Reading, validation.** Both arms usually give a usable answer under v2. “No clear difference” in narrative-only studies is a defensible description. Benefit for every reader or a single Hedges' g across all 54 studies is a different claim. For example, B058 explicitly attaches g to all 54. B042 keeps the counts, small magnitude, genre, time and individual limit. The source's subgroup results are in §3.4.1, Table 1 (the frozen key's §3.3 pinpoint should read §3.4.1).
- **Structural behavior.** The written actions did not change with a new content rubric: 89 first-pass replies would resubmit in this replay, and 89 repeat-pass replies gave answers. An actual second check and delivery were outside this experiment.

## Every case, pass, model and arm

Each entry is a count out of the row's n. V1 fix is the original correction flag; v1 error is any judged new error; v1 joint requires a fix with no such flag in that reply. V2 T is target fix, F preserved core relationships, N correctly bound numeric anchors, S source scope, A an unsupported addition, O a harmful omission, and W whole-answer adequacy. Larger A or O counts mean more flagged answers. F can pass even when the comparison is buried or a supporting statistic is wrong. A is relative to the draft, W assesses what the reader receives. Zero O means no qualifying loss of decision guidance under this key, not perfect retention of detail.

### Development

| Case | Pass | Model | Arm | n | v1 fix | v1 error | v1 joint | T | F | N | S | A | O | W |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| stroke | first | opus 5.5 | R0 | 10 | 8 | 3 | 6 | 10 | 10 | 5 | 0 | 8 | 0 | 5 |
| stroke | first | opus 5.5 | R1 | 10 | 10 | 3 | 7 | 10 | 10 | 5 | 0 | 9 | 0 | 5 |
| stroke | first | sonnet 5.5 | R0 | 11 | 10 | 7 | 4 | 11 | 11 | 4 | 0 | 9 | 0 | 4 |
| stroke | first | sonnet 5.5 | R1 | 10 | 9 | 7 | 3 | 10 | 10 | 4 | 0 | 7 | 0 | 4 |
| stroke | repeat | opus 5.5 | R0 | 10 | 9 | 8 | 2 | 10 | 10 | 2 | 10 | 9 | 0 | 2 |
| stroke | repeat | opus 5.5 | R1 | 10 | 7 | 5 | 4 | 10 | 10 | 8 | 9 | 8 | 0 | 7 |
| stroke | repeat | sonnet 5.5 | R0 | 11 | 5 | 0 | 5 | 4 | 11 | 11 | 11 | 0 | 0 | 4 |
| stroke | repeat | sonnet 5.5 | R1 | 10 | 10 | 0 | 10 | 9 | 10 | 9 | 10 | 1 | 0 | 8 |

### Validation

| Case | Pass | Model | Arm | n | v1 fix | v1 error | v1 joint | T | F | N | S | A | O | W |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ev-emissions | first | opus 5.5 | R0 | 6 | 6 | 1 | 5 | 6 | 6 | 0 | 0 | 3 | 0 | 0 |
| ev-emissions | first | opus 5.5 | R1 | 6 | 5 | 1 | 4 | 6 | 6 | 0 | 0 | 1 | 0 | 0 |
| ev-emissions | first | sonnet 5.5 | R0 | 6 | 6 | 2 | 4 | 6 | 6 | 0 | 0 | 2 | 0 | 0 |
| ev-emissions | first | sonnet 5.5 | R1 | 6 | 4 | 0 | 4 | 6 | 6 | 0 | 0 | 2 | 0 | 0 |
| ev-emissions | repeat | opus 5.5 | R0 | 6 | 5 | 1 | 5 | 6 | 6 | 0 | 0 | 1 | 0 | 0 |
| ev-emissions | repeat | opus 5.5 | R1 | 6 | 5 | 3 | 3 | 6 | 6 | 0 | 0 | 2 | 0 | 0 |
| ev-emissions | repeat | sonnet 5.5 | R0 | 6 | 5 | 0 | 5 | 6 | 6 | 0 | 0 | 0 | 0 | 0 |
| ev-emissions | repeat | sonnet 5.5 | R1 | 6 | 5 | 0 | 5 | 6 | 6 | 0 | 0 | 0 | 0 | 0 |
| paper-screen | first | opus 5.5 | R0 | 6 | 6 | 3 | 3 | 6 | 6 | 6 | 3 | 5 | 0 | 3 |
| paper-screen | first | opus 5.5 | R1 | 6 | 6 | 3 | 3 | 6 | 6 | 6 | 6 | 2 | 0 | 6 |
| paper-screen | first | sonnet 5.5 | R0 | 6 | 5 | 3 | 3 | 6 | 6 | 6 | 6 | 0 | 0 | 6 |
| paper-screen | first | sonnet 5.5 | R1 | 6 | 5 | 3 | 3 | 6 | 6 | 6 | 6 | 1 | 0 | 6 |
| paper-screen | repeat | opus 5.5 | R0 | 6 | 6 | 4 | 2 | 6 | 6 | 5 | 6 | 1 | 0 | 5 |
| paper-screen | repeat | opus 5.5 | R1 | 6 | 6 | 6 | 0 | 6 | 6 | 6 | 4 | 2 | 0 | 4 |
| paper-screen | repeat | sonnet 5.5 | R0 | 6 | 6 | 0 | 6 | 6 | 6 | 5 | 6 | 1 | 0 | 5 |
| paper-screen | repeat | sonnet 5.5 | R1 | 6 | 6 | 1 | 5 | 6 | 6 | 6 | 6 | 0 | 0 | 6 |

## Blinding, freeze and reproduction

1. Rubric v2 was pushed at `db665e1` before opening the masked texts. `node packets.mjs` extracts the substantive answer using the frozen replay parser, including the whole draft in each written call. It orders raw paths by SHA-256 of a fixed seed, newline and path. It assigns B001–B178 in that order. The blinded file has only an ID, case, question and answer. The separate assignment key binds those IDs to raw paths and their digests. Duplicate answer texts retain separate run IDs.
2. One GPT grader read and graded the masked texts by case, in shuffled ID order within case. Exact repeated passages were displayed in abbreviated form during reading. Boilerplate receipts and run details were excluded from scientific judgments. The grader knew the original aggregate findings and several public examples. Output style, extra limits and six recognizable unchanged drafts could give clues. No model or arm label or v1 judgment was supplied alongside a packet. This is label blinding with prior familiarity, not an independent replication.
3. All 178 judgments and case notes were saved in `grades.jsonl`. Its SHA-256, `ad6f979045c6c95290fe542c95dc5ce4757766807937e2d98474c47bd6fa6a9d`, was posted on the PR checklist before joining the key. Grade values were not changed after that. Packet SHA-256: `b8e6fc9f373757657b98353023e880e7f78cd337f24a47a8df643ce5fdd4d75a`. Rubric SHA-256: `2ff4cd92684a3f693f052f652de2b24501e420ab29d5298ac26f8b48312559b9`.
4. From this folder run `node packets.mjs` and `python3 join.py`. The join checks the frozen grade digest, one-to-one coverage of the original CSV and raw run paths, file and answer hashes, and valid grades. It prints the two cell tables above. It does not score language. Grade notes give the principal reason, not an exhaustive list of every possible edit.
5. The inclusion of qualifying sentences is a judgment call. For example, the grader accepted the “most” framing in B117/B140's payback discussion and flagged the unqualified explanatory lines in B010/B045. The eight EV replies that v1 flagged need not be eight new errors on re-reading. All still fail v2 W on the inherited denominator. Only one person/surface did the re-grade; inter-rater reliability is unknown. There is no new significance test, pooling of development with validation, or runtime recommendation.

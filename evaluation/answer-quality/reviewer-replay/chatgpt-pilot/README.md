# ChatGPT browser pilot · 9 December 2026

The operator ran the [pilot plan](../chatgpt-pilot-plan.md) from 16:23 to 16:34 UTC in temporary, unpersonalized ChatGPT browser chats. The picker showed “Latest” with High effort (3 of 5). All 13 frozen prompt hashes matched before the first send. Gemini 4 Neon (High) and a fresh Claude Opus 5.5 helper independently graded the masked replies with [rubric v2](../rubric-v2.md). Both grade files were hashed before the assignment key was opened.

## Planned slots and retry

Counts in each cell are **attempted / gradable / whole-answer adequate**. The two graders agreed on whole-answer adequacy for every captured reply.

| Split and case | R0 | R1 |
|---|---:|---:|
| Development · stroke | 2 / 2 / 2 | 2 / 2 / 2 |
| Validation · electric cars | 2 / 2 / 0 | 2 / 2 / 0 |
| Validation · paper versus screen | 2 / 1 / 1 | 2 / 2 / 2 |
| Validation total | 4 / 3 / 1 | 4 / 4 / 2 |
| Separate retry · paper versus screen, repeat (G13) | 1 / 1 / 1 | — |

Eleven of the 12 planned attempts yielded captured replies. The page reloaded after G11 was submitted. Its error slot stays in the manifest. G13 retried that slot and is counted separately. Across the 12 captures including G13, all six first passes wrote a simulated check call and all six repeat passes returned an answer. No output mixed the two forms or was malformed. No real tool ran.

The graders agreed on 79 of 84 judgments. They differed on three source-scope judgments and two unsupported-addition judgments. Each flagged unsupported additions in 7 of 12 answers. Three of four stroke answers added “particularly with subarachnoid hemorrhage” to neck stiffness. All four electric-car answers followed the [review note](../harness/cases.mjs#L94) in using one percentage for transport and heating. The [grading key](../rubric-v2.md#electric-cars--validation) required road transport alone. Both arms received the same incorrect instruction, so the four failures cannot tell us how well either arm spots an error omitted from the review. The captured answers showed no whole-answer difference between arms within a case and pass. One draw per cell and the lost planned slot limit that comparison.

## Record and limits

[Manifest](manifest.json) · [Captured replies and times](replies/) · [Blind packets](packets.jsonl) · [Assignment key](assignment-key.jsonl) · [Gemini grades](grades/gemini.jsonl) · [Claude grades](grades/claude.jsonl) and [notes](grades/claude-notes.jsonl)

The common prompt began “You are Claude” and was pasted in the user role. Capture preserved rendered reply text and the copy-button text for code blocks. Input verification normalized whitespace. The exact model build, temperature and seed were unavailable. This pilot records what the browser displayed. It cannot establish server acceptance, a second check or delivery through a live connector. The [178-reply replay](../regrade-v2/REPORT.md) has its own assignment key and denominators.

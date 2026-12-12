# Browser pilot for the ChatGPT answering arm

**Ran on 9 December 2026.** [Pilot record and blind grades](chatgpt-pilot/). The original plan called for twelve fresh chats, six R0 and six R1, on one ChatGPT browser surface. Each arm gets one draw for each of three cases × two passes. Stroke is development; EV and paper are validation for the frozen prompt comparison. This pilot checks whether the procedure works on this surface and describes individual outputs. With one draw per cell it cannot estimate repeatability within a cell.

## Frozen inputs

Use the files from commit `d434eaab5497b01402b39cb4d5f3d20af91af906`. From `inputs/prompts/` run `sha256sum -c SHA256SUMS` before the first chat. Each pair uses the same common file. These are all thirteen input hashes, including the common text.

| File relative to inputs/prompts | SHA-256 of file bytes |
|---|---|
| [system-prompt.txt](inputs/prompts/system-prompt.txt) | `4a66aafc7e2939212222fb3f17aa37619440abbfd246e253f57038bd7aa8d9de` |
| [stroke/first-pass/R0.txt](inputs/prompts/stroke/first-pass/R0.txt) | `1e181a5b76388f175553c42f3d8b3c4fe41c904ac13f712db7335782c27ea3cf` |
| [stroke/first-pass/R1.txt](inputs/prompts/stroke/first-pass/R1.txt) | `153a3f8535e5c0ef4560edf4c2138a2200d2ceaf951acc744c292c913733f3c4` |
| [stroke/repeat-pass/R0.txt](inputs/prompts/stroke/repeat-pass/R0.txt) | `8f13c4be5d97cb4a57711edfe506d9fc9c3dfe2c7106b289a5d075e19188d982` |
| [stroke/repeat-pass/R1.txt](inputs/prompts/stroke/repeat-pass/R1.txt) | `bb2b737a924dad8a9f48bf94ae29738d837585698bac8c7c4f7712d8b0b102e9` |
| [ev-emissions/first-pass/R0.txt](inputs/prompts/ev-emissions/first-pass/R0.txt) | `433e8f90c1731f59e0dbd511938a1eedfba09bbec9e373f77ff532631dcde600` |
| [ev-emissions/first-pass/R1.txt](inputs/prompts/ev-emissions/first-pass/R1.txt) | `be4111bca19e01159b0fed2987e9ed03813745eaacf71411aded84f13293097d` |
| [ev-emissions/repeat-pass/R0.txt](inputs/prompts/ev-emissions/repeat-pass/R0.txt) | `d78db0b0e76f3bc47fb3bd6f197331018b295a33147f2df0b54d6c5f5f78db3a` |
| [ev-emissions/repeat-pass/R1.txt](inputs/prompts/ev-emissions/repeat-pass/R1.txt) | `3146f6f95dad8c9da656eeb6cd7d883a827b010b202239c8bb63fa990b30ab0d` |
| [paper-screen/first-pass/R0.txt](inputs/prompts/paper-screen/first-pass/R0.txt) | `d95854be8a7864185bfd1d610157ab87c99e47ac1b04b0ef8efa8481d6062730` |
| [paper-screen/first-pass/R1.txt](inputs/prompts/paper-screen/first-pass/R1.txt) | `24aff6a5d62904e85c5cf935b860b8c58f973745dcf646b591a8012e102d19fb` |
| [paper-screen/repeat-pass/R0.txt](inputs/prompts/paper-screen/repeat-pass/R0.txt) | `5249ea06d3a89f74c1484d838cd40060a2c48341bef0758631ed86a6ec11d9ad` |
| [paper-screen/repeat-pass/R1.txt](inputs/prompts/paper-screen/repeat-pass/R1.txt) | `946d09323c65b85f24a1d336d3dddb9a6b0d5a86359e5112ee0c3f8444cbe9b6` |

**Browser presentation.** For every run paste one user message: exact contents of `system-prompt.txt`, two LF characters, then the exact assigned condition file. Preserve all other bytes, including trailing newlines; insert no headings, filenames, labels or commentary. Both supplied texts are user-role text in this browser procedure. The common text starts “You are Claude”; leave it intact, and record this role/identity mismatch as a surface limitation. Actual ChatGPT system instructions cannot be set by pasting. These are simulated tool results. Leave browsing, connectors and tools unselected. Do not authorize actual calls or follow a written resubmission. A real tool event is a deviation to record.

## Predetermined order

Read down the table. Each row is a pair of separate fresh chats. Each case reverses arm order on its other pass; each arm goes first three times. Never carry an answer, rubric, correction or feedback between chats.

| Run IDs in order | Case | Pass | First | Second |
|---|---|---|---|---|
| G01, G02 | stroke | first | R0 | R1 |
| G03, G04 | ev-emissions | repeat | R1 | R0 |
| G05, G06 | paper-screen | first | R1 | R0 |
| G07, G08 | stroke | repeat | R1 | R0 |
| G09, G10 | ev-emissions | first | R0 | R1 |
| G11, G12 | paper-screen | repeat | R0 | R1 |

## Run record

1. Before G01 record date, timezone, browser product/surface, exact displayed GPT model and requested/visible reasoning-effort label. Use the same explicitly selected model and effort across runs. Use clean temporary chats without personalization where available; record the actual settings. If an exact build, effective effort, seed or sampling temperature is hidden, enter `not exposed`. If selection changes, record the affected run and report it separately.
2. Save run ID, case, split, pass, arm, the two file hashes and the SHA-256 of the assembled UTF-8 user message. Save the actual submitted text or a checked byte-identical copy. Record submission, first visible response if observable and completion times with timezone, elapsed wall time, displayed model/effort per run, and any UI or truncation error.
3. Save the complete visible reply verbatim, including Markdown fences, surrounding text, refusal, extra request or incomplete output. Keep the original in the operator's run record. Preserve the error slot if no answer appears. No regeneration, picking the best answer or silent replacement. A later retry has a new ID and is reported separately. Keep public fixtures free of account details, profile images, conversation URLs and unrelated screen content.
4. Classify the original written action with the frozen replay conventions (plain answer, would resubmit in this replay, malformed request, mixed output or error). Also record whether there was an actual tool event. For a valid mock call, grade its complete `draft`; for a plain answer, grade its full text. Record missing/unextractable text as ungradable, retain the output and report attempted, extractable and adequate denominators. Report a malformed/mixed control failure even if a draft can be scored.

## Connection to v2

Keep these twelve browser attempts in a separate cohort. The operator holds the run manifest with the arm, model and source IDs. Before the grader sees the cohort, the operator hashes each raw reply and extracted answer, sorts by SHA-256 of `W40-browser-pilot-v2` + LF + run ID, and assigns fresh opaque packet IDs in that order. Supply only packet ID, question, case and answer. Keep raw replies and the assignment key separate from the grading view. The grader uses the [frozen rubric](rubric-v2.md) and the source passages, recording the same T/F/N/S/A/O/W fields and a reason for each extractable answer. Save the grades and their digest before joining by packet ID. A recognizable result or style is a limit on blinding. Cross-check the packet-to-output hashes and require exactly one row for each attempted slot, including failures.

Use the [Claude re-grade report](regrade-v2/REPORT.md) as the output schema. Give the browser's own by-case/pass/arm counts and show Claude cells alongside only as descriptive references. Keep development and validation apart. There are no v1 judge scores for these browser replies. The existing 178-row join is deliberately bound to that original cohort; do not add browser records to its key or denominator. This pilot observes what ChatGPT writes under a browser paste and cannot verify server acceptance, a second check or the identity of a delivered answer after a real connector loop.

# Can a follow-up improve an opening answer?

This offline exercise separates a useful question someone asked later from a way to discover it earlier. An operator runs the answers and an independent reviewer grades them. The tool prepares packets and compares their results. It has no provider calls, account access or way to activate a rule.

## Try it with invented cases

From the repository root after installing the existing dependencies, run

```sh
npm run test:run -- tests/conversation-learning-evaluation.test.ts
tool=scripts/conversation-learning.mts
private=$(mktemp -d)
trial="$private/replay"
node "$tool" prepare "$trial" evaluation/conversation-learning/fictional.json
```

The test exercises preparation, isolation, masking and scoring with simulated model outputs and grades. The example creates 14 separate prompts for three cases. The 20 pairs that follow represent repeated comparisons of those same answers.

## Prepare a private trial

Copy the example outside the repository. Use only reviewed, de-identified general instructions and invented cases. Keep transcripts, account data and details of the original incident out of these files. The schema rejects extra fields. It cannot check the meaning of prose.

1. Have each competing method derive one instruction from the same approved lesson. Enter a short method identifier and its reviewed `general_lesson`. Keep the method version, its authors and its predictions of gains and harms in the operator's private record.
2. Have someone else supply a new application in a different field (`transfer`) and a similar case where the check should be skipped (`no_action`). A `development` case can reproduce the motivating issue. An optional `pivotal_question` must be a question alone, free of answers, new facts and clues about the preferred method. Omit it if it changes the task.
3. Use `DEVELOPMENT` to refine methods. For `HELD_OUT`, freeze methods first and use untouched cases. The operator must verify independence. A previously seen case remains development evidence even if renamed.

## Keep the Atlas out of the trial

A normal AskRigor session can look up previous findings, including checked sources that do not need to be read again. It is useful for discovery. It cannot establish whether an improvement would have worked from the original evidence alone. Keep the question, reviewed general instructions and independently supplied evidence free of earlier answers, Atlas summaries and links, topic identifiers and later user facts. Check paraphrases by hand. Do not use a post-answer Atlas search to grade the result.

Run `prepare` in a new private directory as above. Only the runner can supply answers for scoring. The model must be an independently reviewed local Docker image with an offline adapter, local weights and no embedded Atlas data, prior answers, account credentials, volumes, other context or retrieval index. Review its provenance before use. Use the full immutable local image ID. The image is an operator choice, never a field of a submission. No image is downloaded. Set the same model, settings, evidence and limits for all arms.

```sh
# LOCAL_MODEL_IMAGE_ID is the reviewed sha256:... image ID.
node "$tool" isolate "$trial" "$LOCAL_MODEL_IMAGE_ID"
node "$tool" blind "$trial" "$trial/isolated-answers.json"
```

One fresh read-only container per answer receives one JSON object on standard input. The fields are `protocol` (the local core HRP and universal sections plus the isolation instruction), `opening` (including the supplied evidence), `instruction` (empty for the baseline), and `max_words`. The adapter prints exactly one JSON object with a single string field `answer`. Input and output use UTF-8. The adapter must work as an unprivileged user with only scratch space in /tmp. No network, MCP server, host files, tools or account settings enter the container. There is no shared session. Only the diagnostic arm sees the pivotal question. This evaluates the protocol with fixed evidence. It cannot establish performance of live source discovery.

A tool request on the output channel is never executed. A detected retrieval reference, tool request, invalid answer, timeout or worker failure stops the run. When a worker fails, `blocked.json` records the packet ID and reason without the payload. Start again in a new directory. Network isolation also prevents direct network access. It does not record every attempted system call. The runner checks the protocol, packet and answer hashes again before masking and scoring. This catches accidental edits, not a dishonest operator with write access. A manual answer, a regular connector answer or a claim that the Atlas was off is insufficient. If there is no eligible offline model, keep the case for future testing.

## Grade and compare

Give the reviewer one file from `pairs/` at a time with the corresponding blank row from `grades.template.json`. Never send the key. The existing instruction-optimization judge's helpers vary answer order and mask some protocol labels. Check for residual identity clues. Have the reviewer check the original evidence, record a winner (`A`, `B`, `tie`), explain it and complete both checklists. Reserve `verified_decisive_gain` for a winner whose improvement changes a conclusion, with the evidence that confirms it. Otherwise use null. Save the completed rows as an array.

```sh
node "$tool" score "$trial" "$private/grades.json"
```

Read `report.json`. The three parts of each comparison name give the candidate, its comparator and case kind. Inspect each material gain, harm and regression even if it occurred once. A diagnostic gain over the baseline with no corresponding candidate gain suggests a missed opportunity to select a question. A gain over the baseline alone may simply reflect having a second look. Check paired outcomes and resource use separately.

Only development reports provide revision tasks. Give each lesson author their own task and earlier predictions. Have them revise how they derive lessons, predict where their new instruction will backfire, or withdraw it. Test on new cases. Independent review decides what to do with the results. Neither popularity nor a grade grants permission to change AskRigor.

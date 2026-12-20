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

The test exercises all three stages with simulated grades. The example creates 14 separate prompts for three cases. The 20 pairs that follow represent repeated comparisons of those same answers.

## Prepare a private trial

Copy the example outside the repository. Use only reviewed, de-identified general instructions and invented cases. Keep transcripts, account data and details of the original incident out of these files. The schema rejects extra fields. It cannot check the meaning of prose.

1. Have each competing method derive one instruction from the same approved lesson. Enter a short method identifier and its reviewed `general_lesson`. Keep the method version, its authors and its predictions of gains and harms in the operator's private record.
2. Have someone else supply a new application in a different field (`transfer`) and a similar case where the check should be skipped (`no_action`). A `development` case can reproduce the motivating issue. An optional `pivotal_question` must be a question alone, free of answers, new facts and clues about the preferred method. Omit it if it changes the task.
3. Use `DEVELOPMENT` to refine methods. For `HELD_OUT`, freeze methods first and use untouched cases. The operator must verify independence. A previously seen case remains development evidence even if renamed.

Run `prepare` on the private file in a new directory. Keep the directory and answer key private. Give each responder only one file from `prompts/` in a fresh context. The empty instruction is current practice. A generic second look and the candidate instructions get the same model, source access and limits. Only the diagnostic arm receives the pivotal question. Review for paraphrased leaks before use.

## Grade and compare

Fill a copy of `answers.template.json` in the private directory. Keep each ID, record the answer and elapsed milliseconds, and use null for unknown actual cost. Record `conditions_matched: true` only after verifying the stated conditions. If any run failed or was unmatched, document the failure and repeat the full comparison before scoring. Do not drop weak answers.

```sh
node "$tool" blind "$trial" "$private/answers.json"
```

Give the reviewer one file from `pairs/` at a time with the corresponding blank row from `grades.template.json`. Never send the key. The existing instruction-optimization judge's helpers vary answer order and mask some protocol labels. Check for residual identity clues. Have the reviewer check the original evidence, record a winner (`A`, `B`, `tie`), explain it and complete both checklists. Reserve `verified_decisive_gain` for a winner whose improvement changes a conclusion, with the evidence that confirms it. Otherwise use null. Save the completed rows as an array.

```sh
node "$tool" score "$trial" "$private/grades.json"
```

Read `report.json`. The three parts of each comparison name give the candidate, its comparator and case kind. Inspect each material gain, harm and regression even if it occurred once. A diagnostic gain over the baseline with no corresponding candidate gain suggests a missed opportunity to select a question. A gain over the baseline alone may simply reflect having a second look. Check paired outcomes and resource use separately.

Only development reports provide revision tasks. Give each lesson author their own task and earlier predictions. Have them revise how they derive lessons, predict where their new instruction will backfire, or withdraw it. Test on new cases. Independent review decides what to do with the results. Neither popularity nor a grade grants permission to change AskRigor.

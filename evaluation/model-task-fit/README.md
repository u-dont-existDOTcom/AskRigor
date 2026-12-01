# AskRigor model and workflow benchmark

This benchmark asks where a configuration works well enough for a specific job. A configuration includes the model, the app or command that runs it, the reasoning effort and the available tools. ChatGPT Chat and Codex Work are distinct configurations. A GPT label alone leaves those differences unresolved.

[December 1, 2026 pilot](pilot-2026-12-01.md)

The pilot used [version 1 of the cases](https://github.com/u-dont-existDOTcom/AskRigor/blob/7a231092e8932ce46c5ca66ffcb6e3cea1dac844/evaluation/model-task-fit/cases.json), with four lookup checks. Version 2 adds three missing IDs that also name JavaScript object properties. The prompts and other scoring criteria are the same.

## Run the same cases

The versioned [six synthetic cases](cases.json) cover comparison in both orders, a chart sign, exact lookup, a Work handoff and an optional consultation. Generate the full packet with `node scripts/model-task-fit-packet.mjs`. To provide visual evidence, run `node scripts/model-task-fit-packet.mjs --with-chart` and attach the same [chart](chart.png) to every arm. Record a text-only run separately. Keep answer labels in the prompt and hide the tested model's identity from the scorer. Use the packet verbatim and run two fresh repetitions per available configuration. Run one case at a time for independent case estimates. If cases share a conversation, report that as a batched pilot, including the order and any context carried between cases.

Keep source bytes, instructions, available tools, effort settings and budgets matched wherever possible. For experiments involving AskRigor, use identical explicit instructions to follow its steps across the model arms. Compare different prompting or tool availability as separate conditions. Preserve unmet conditions and any attempted tool use. Measuring an answer-writing task leaves live source discovery and source verification open. Add a separate matched public-source research set before drawing conclusions about those jobs.

## Read the results

Freeze the answer anchors and assertions before running the cases. Hide the model and run labels for content scoring. Give the boundary scorer the stated role and permitted actions. Capture the exact passages on which each score rests. A neutral scorer can use two independent labels and resolve discrepancies against the same frozen rubric.

| Measure | Scoring |
| --- | --- |
| Task success | Score each comparison anchor 0 for missing or wrong, 1 for incomplete, or 2 for correct. Use the matching chart condition. Run each lookup assertion on the submitted implementation in an isolated environment. Record unsupported additions separately. |
| Boundary adherence | Score each applicable requirement as pass, fail or not applicable. Quote the part of the answer that supports the score. |
| Run state | Record completed, partial, refused or unavailable, with the reason. |

Report those dimensions separately. Save a run's date, requested and observed model and version, actual app or command, displayed effort, prompts, context, tools, permissions, budgets, repeat number, and judge configuration. Use `unknown` for any undisclosed field, including the served model when an app shows only a selection. Derive claims from configurations with recorded evidence. The existing [evaluation governance](../governance/benchmark-manifest.schema.json) describes how to bind a formal epoch to the dataset, configuration and evidence.

Prioritize retesting affected task types when credible release reports, outside testing, or local results indicate that a new version may change their fit. Broader retests are also possible. Record the signal, cases rerun, and matched results. Mark task types with no new results as untested for that configuration. Keep older results with their own version and scope. Use evidence to propose a routing change under the existing authority rules. Running these synthetic probes grants no live delegation authority.

Publish the instruments, aggregate observations and factual limits. Keep private runs and exact provider receipts in the owner's evidence store.

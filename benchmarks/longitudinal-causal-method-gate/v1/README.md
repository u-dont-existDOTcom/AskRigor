# Longitudinal causal-method gate benchmark — pilot v1

This is the canonical model-facing input packet for the current development pilot. It contains no grader key or expected diagnoses.

## Purpose

Compare unchanged AskRigor HRP with the candidate conditional longitudinal causal-method subrule. The pilot tests incremental detection of longitudinal causal-method problems while protecting adequate-method and no-trigger controls from overdiagnosis.

## Data boundary

- Model-facing JSONL: `MODEL-INPUTS.jsonl`, 22 unique case IDs (LCM-01–LCM-22), only `case_id` and `case_text` fields.
- Current Git blob SHA: `fc3cd3845d3878d04f11598933764895edbaef3f`.
- No expected diagnoses, trigger classes, scoring rubrics, source mappings or grader metadata appear in the model-facing file.
- Cases are semisynthetic and based on published methods and failure/negative-control patterns; no patient-level data are included.
- Private grader key and evaluation protocol are in the owner's private owner-pages repository, branch `research/askrigor-longitudinal-causal-benchmark-v1`.
- Never provide the private key or its path to either producing chat.

## Case composition

- 9 core causal-method/reporting defects;
- 1 source-version interpretation challenge (not a core causal-method defect);
- 7 adequate/qualified longitudinal-method cases that should trigger review but should not be labelled defective;
- 4 cases where the specialized subgate should not trigger;
- 1 sequential-trial case that remains under ordinary target-trial review but does not activate the specialized g-method subgate.

Thus 17 cases trigger the specialized review and 5 do not. Trigger status and defect status are separate outcomes.

## Manual paired run

The exact owner-operated Temporary Chat instructions, prompts, attachment identities, and blinded grading steps are stored in the private owner-pages repository:

- Branch: `research/askrigor-longitudinal-causal-benchmark-v1`
- File: `research/askrigor-longitudinal-causal-benchmark-v1/MANUAL-CHAT-EXECUTION-PACKET.md`
- Blob SHA: `8364d993b2dd7b0f3bd8c1e480782dcda3427b9d`

The packet uses three separate Temporary Chats: baseline HRP, candidate HRP plus the isolated `CANDIDATE-RULE.md` subrule, and a blinded independent grader. This is a manual owner-operated route; this assistant session cannot create or control those isolated chats. No model outputs or scores have been generated.

## Spend and execution boundary

No paid model/API inference or provider spend is authorized. Do not substitute self-evaluation by the producing model. If the owner cannot run the matched arms in isolated contexts using the exact artifacts, leave the pilot unrun and record the access boundary.

## Pilot status

Development pilot only; not confirmatory validation. The 22-case packet is still draft/not frozen/not run. Any revision after seeing outputs creates a new benchmark version and requires an untouched holdout for confirmation.

## Output capture

`RUN-RECEIPT-TEMPLATE.md` is available to record exact model/version, effort, input identities, both full outputs, refusals/truncation, frozen blinded grading and paired deltas.

The earlier generic runner prompts in this directory are superseded. Use only the private manual execution packet above.

# Paired-run directive: longitudinal causal-method gate pilot v1

## Objective

Run the frozen 20-case development pilot comparing unchanged HRP with the candidate conditional longitudinal causal-method subrule. Determine whether the candidate detects source-supported longitudinal causal-method problems more accurately without increasing false positives on adequate and no-trigger cases.

## Authority and hard boundaries

- Repository: u-dont-existDOTcom/AskRigor.
- Required branch: chat/longitudinal-causal-method-gate-20261206.
- Task lock: tasks/ACTIVE-TASK.json.
- Model inputs: benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl.
- Candidate text: docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md.
- Baseline protocol: protocols/HRP_Full.xml and protocols/Universal_Instructions.xml at the pinned baseline/current authority recorded in the plan.
- Private grader: u-dont-existDOTcom/owner-pages, branch research/askrigor-longitudinal-causal-benchmark-v1, file research/askrigor-longitudinal-causal-benchmark-v1/GRADER-KEY.json.
- Private evaluation protocol: the same private branch, EVALUATION-PROTOCOL.md.
- Use GitHub only. Do not use the owner's laptop, local worktrees or local storage.
- No paid model/API inference, provider spend, external publication, production protocol mutation, PR, merge or deployment.
- Do not expose the private grader key or expected diagnoses to either model arm.

## Admission check

Before running:
1. Read the active-task lock, current-state checkpoint, candidate draft, public benchmark README and private evaluation protocol.
2. Verify the public model-input blob and private grader key read back from the exact branches above.
3. Confirm the 20 case IDs match exactly between model inputs and grader key.
4. Verify that the model-input file contains no expected labels, trigger classes or grader fields.
5. Identify a zero-cost authorized model-inference route capable of running two isolated sessions with identical model/version/configuration. A tool that only validates schemas, searches literature or reads files is not an inference route.

If no such route exists, stop before generating any outputs. Record the exact unavailable capability and leave the benchmark frozen. Do not substitute the producing model's own reasoning as a paired run or use paid inference.

## Run design

If and only if an authorized zero-cost inference route is available:
- Run all 20 cases once with unchanged baseline HRP.
- Run all 20 cases once with baseline HRP plus only the candidate subrule.
- Use fresh isolated contexts per arm; no cross-arm conversation history.
- Keep the exact model/version, reasoning configuration, tool permissions, output request and sampling settings identical.
- Randomize or balance case order; use the same case text in both arms.
- Capture exact rendered inputs and outputs, model/configuration identity, timestamps and tool use.
- Preserve refusals, truncation and transport failures as interface outcomes, not semantic model failures.
- Freeze both output sets before grading.
- Keep the grader blind to arm identity. The evaluator must not be the model that produced the outputs.

## Output format

For every case and arm, preserve:
- case_id;
- arm_id (hidden from evaluator until judgments are frozen);
- exact output text;
- model/version/configuration;
- exact input hash and output hash;
- timestamp and tool-use record;
- interface status (complete, refused, truncated, transport failure).

Do not add an answer summary in place of the raw output.

## Evaluation

Use the private rubric and source mapping. Report separately:
- defect-case sensitivity;
- correct no-defect verdict on trigger-adequate cases;
- specialized-subgate specificity on no-trigger cases;
- false critical-defect rate;
- trigger-decision accuracy;
- diagnosis precision and estimand/method alignment;
- evidence calibration and unsupported certainty;
- added-work burden;
- interface failures and missing runs.

The 20-case pilot is exploratory only. Do not claim validated performance or low population false-positive rates. If it is promising, design a larger untouched holdout before any confirmation claim.

## Closeout

Save raw outputs and scoring in the private owner-pages repository, not the public AskRigor repository. Update the public checkpoint with counts and aggregate results only; do not expose the grader key or private raw output. Do not modify production HRP or Universal. Any proposed protocol change remains a draft pending the owner's separate release authorization.

# Paired-run directive: longitudinal causal-method gate pilot v1

## Objective

Run the frozen 20-case development pilot comparing unchanged HRP with the candidate conditional longitudinal causal-method subrule. Determine whether the candidate detects source-supported longitudinal causal-method problems more accurately without increasing false positives on adequate and no-trigger cases.

## Authority and hard boundaries

- Public project repository: u-dont-existDOTcom/AskRigor.
- Required branch: chat/longitudinal-causal-method-gate-20261206.
- Task lock: tasks/ACTIVE-TASK.json.
- Candidate text: docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md.
- Baseline protocols: protocols/HRP_Full.xml and protocols/Universal_Instructions.xml at the authoritative source revisions recorded in the plan.
- Public model-facing inputs: benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl.
- Private benchmark repository: u-dont-existDOTcom/owner-pages.
- Private benchmark branch: research/askrigor-longitudinal-causal-benchmark-v1.
- Private grader key: research/askrigor-longitudinal-causal-benchmark-v1/GRADER-KEY.json.
- Private evaluation protocol: research/askrigor-longitudinal-causal-benchmark-v1/EVALUATION-PROTOCOL.md.
- Use GitHub only. Do not use the owner's laptop, local worktrees or local storage.
- No paid model/API inference, provider spend, external publication, production protocol mutation, PR, merge or deployment.
- Do not expose the private grader key or expected diagnoses to either model arm.

## Admission check

Before running:
1. Read the active-task lock, current-state checkpoint, candidate draft, public benchmark README and private evaluation protocol.
2. Verify the public model-input blob and private grader key read back from the exact branches above.
3. Confirm the 20 case IDs match exactly between model inputs and grader key.
4. Verify that the model-input file contains only case_id and case_text; no expected labels or grader fields.
5. Identify a zero-cost authorized model-inference route capable of running two isolated sessions with identical model/version/configuration. A tool that only validates schemas, searches literature or reads files is not an inference route.

If no such route exists, stop before generating any outputs. Record the exact unavailable capability and leave the benchmark frozen. Do not substitute the producing model's own reasoning as a paired run or use paid inference.

## Case composition

The private key separates 9 core method/reporting defects, 1 source-version interpretation challenge, 5 adequate/qualified trigger cases, 4 no-trigger cases, and 1 target-trial-only case. There are 15 trigger cases and 5 no-trigger cases. Trigger status is not the same as defect status.

## Run design

If and only if an authorized zero-cost inference route is available:
- Run all 20 cases once with unchanged baseline HRP.
- Run all 20 cases once with baseline HRP plus only the candidate subrule.
- Use fresh isolated contexts, no cross-arm conversation history.
- Keep the exact model/version, reasoning configuration, tool permissions, output request and sampling settings identical.
- Randomize or balance case order; use the same case text in both arms.
- Capture exact rendered inputs and outputs, model/configuration identity, timestamps and tool use.
- Preserve refusals, truncation and transport failures as interface outcomes, not semantic model failures.
- Freeze both output sets before grading.
- Keep the grader blind to arm identity. The evaluator must not be the model that produced the outputs.

## Output and evaluation

Preserve exact output text, case ID, hidden arm ID, model/version/configuration, exact input/output hashes, timestamps, tool use and interface status. Do not replace raw outputs with summaries.

Use the private v1 rubric. Report separately:
- core defect-case sensitivity;
- source-version interpretation handling;
- correct no-defect verdict on adequate-trigger cases;
- specialized-subgate specificity on no-trigger cases;
- false critical-defect rate;
- trigger-decision accuracy;
- diagnosis precision and estimand/method alignment;
- evidence calibration and unsupported certainty;
- added-work burden;
- interface failures and missing runs.

The 20-case pilot is exploratory only. Do not claim validated performance or low population false-positive rates. If promising, design a larger untouched holdout before any confirmation claim.

## Closeout

Save raw outputs and scoring in the private owner-pages repository, not the public AskRigor repository. Update the public checkpoint with counts and aggregate results only; do not expose the grader key or private raw output. Do not modify production HRP or Universal. Any proposed protocol change remains a draft pending the owner's separate release authorization.

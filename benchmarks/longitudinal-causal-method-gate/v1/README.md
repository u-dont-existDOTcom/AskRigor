# Longitudinal causal-method gate benchmark — pilot v1

This is the canonical model-facing input packet for the current development pilot. It contains no grader key or expected diagnoses.

## Purpose

Compare unchanged AskRigor HRP with the candidate conditional longitudinal causal-method subrule. The pilot tests incremental detection of longitudinal causal-method problems while protecting adequate-method and no-trigger controls from overdiagnosis.

## Data boundary

- The model-facing JSONL contains 20 unique case IDs and only case_id and case_text fields.
- It contains no expected diagnosis, trigger class, scoring rubric, source mapping or grader metadata.
- Cases are semisynthetic and based on published methods and failure/negative-control patterns; no patient-level data are included.
- The private grader key and evaluation protocol are stored in the owner's private owner-pages repository, branch research/askrigor-longitudinal-causal-benchmark-v1.
- Never provide the private key or its path to the evaluated model.

## Case composition

The private key distinguishes:
- 9 core method/reporting defects;
- 1 source-version interpretation challenge (not a core causal-method defect);
- 5 adequate/qualified longitudinal-method cases that should trigger review but should not be labelled defective;
- 4 cases where the specialized subgate should not trigger;
- 1 sequential-trial case that remains under ordinary target-trial review but does not activate the specialized g-method subgate.

Thus 15 cases trigger the specialized review and 5 do not. Trigger status and defect status are separate outcomes.

## Paired evaluation

Use the exact same case text under baseline unchanged HRP and candidate HRP plus only the conditional subrule. Run in isolated contexts with identical model/version/configuration, tool permissions and output request. Capture exact rendered inputs and outputs. Freeze outputs before grading. The evaluator must not be the producing model and must not see arm identity or the private key before judgments are frozen.

## Spend and execution boundary

No paid model/API inference or provider spend is authorized. If no zero-cost independent paired execution route is available, leave the pilot unrun and record the exact access boundary. Do not substitute self-evaluation by the producing model.

## Pilot status

Development pilot only; not confirmatory validation. No model outputs or scores have been generated. Any revision after seeing outputs creates a new candidate version and requires a new untouched holdout for confirmation.

## Paired-run prompts and receipt

- Baseline fresh-chat runner: `RUNNER-BASELINE.md`
- Candidate fresh-chat runner: `RUNNER-CANDIDATE.md`
- Output receipt template: `RUN-RECEIPT-TEMPLATE.md`

The exact model-input Git blob SHA currently verified for the 20 unique case IDs is `a6029c42e954fa082a0cfbf45deb1d86fdf51c0b`. The current case mix is 9 core causal-method defects, 1 source-version interpretation case, 5 adequate-method trigger controls, 4 no-trigger cases and 1 target-trial-only control. This is a draft pilot packet, not yet frozen or run. Any case edit after model outputs are observed requires a new benchmark version and untouched holdout.

# Paired-run receipt template — longitudinal causal-method gate v1

Do not put the private grader key or expected diagnoses in this file.

## Run identity

- Benchmark: `longitudinal-causal-method-gate-pilot-v1`
- Model-input file: `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl`
- Model-input Git blob SHA: `ece225de2e4444f519edaaf6e48ecaf985b9f569`
- Universal blob SHA: `5e2ab16e9c2143341fd9c7bcb255ae420cd1e99b`
- HRP blob SHA: `977afe1941f5e973ec535a4a73b21b08bff01f9c`
- Candidate draft blob SHA: record the exact blob SHA at the time of the candidate run.
- Model label:
- Thinking effort:
- Tool availability:
- Run date/time UTC:
- Fresh chat identity or user-supplied run reference:

## Output capture

For each arm, preserve the exact rendered prompt, attached file identities, full 20-object output and any refusals/truncations. Do not normalize or repair model output before freezing it.

### Arm A — unchanged HRP

- Runner: `RUNNER-BASELINE.md`
- Output artifact location:
- SHA / Git blob:
- Completed cases:
- Refusals, truncations or interface failures:

### Arm B — candidate supplement

- Runner: `RUNNER-CANDIDATE.md`
- Output artifact location:
- SHA / Git blob:
- Completed cases:
- Refusals, truncations or interface failures:

## Freeze and grading

- Both outputs frozen before grading: yes/no
- Condition labels randomized before grading: yes/no
- Independent grader identity/context:
- Private grader key version:
- Frozen score artifact:
- Case-level disagreements and adjudication:
- Paired delta summary:
- Limitations:
- Decision: retain for larger validation / revise / reject / inconclusive

A same-model self-review is not independent grading. A failed or missing run is an interface failure, not a semantic score.

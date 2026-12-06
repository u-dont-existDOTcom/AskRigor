# Superseded benchmark design notes

This public draft contains provisional case descriptions and expected behaviors from an earlier design pass. It is not the canonical benchmark manifest and must not be used to prepare or score a model run.

The canonical v1 benchmark uses:
- Model-facing cases: benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl (20 cases; exact blob identity recorded in tasks/ACTIVE-TASK.json).
- Private grader key: u-dont-existDOTcom/owner-pages, branch research/askrigor-longitudinal-causal-benchmark-v1, path research/askrigor-longitudinal-causal-benchmark-v1/GRADER-KEY.json.
- Private evaluation protocol: same private branch, EVALUATION-PROTOCOL.md.

The private packet separates trigger classification from method-defect classification and includes defect cases, adequate-method trigger controls, no-trigger controls and a target-trial-only case. It remains DRAFT / NOT FROZEN / NOT RUN. No expected labels or grader key should be included in public model inputs.

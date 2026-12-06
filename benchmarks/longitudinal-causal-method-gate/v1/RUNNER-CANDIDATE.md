# Fresh-chat runner — candidate conditional subrule arm

Start a completely new ChatGPT conversation. Use the same model and thinking-effort setting as the paired unchanged-HRP arm.

Attach these exact files:
1. `protocols/Universal_Instructions.xml` from AskRigor main, blob `5e2ab16e9c2143341fd9c7bcb255ae420cd1e99b`.
2. `protocols/HRP_Full.xml` from AskRigor main, blob `977afe1941f5e973ec535a4a73b21b08bff01f9c`.
3. `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md` from branch `chat/longitudinal-causal-method-gate-20261206`.
4. `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl` from the same branch.
5. This runner file.

Do not attach source audits, the private grader key, or the private evaluation protocol.

## Task

Apply the attached canonical Universal and HRP, plus only the conditional longitudinal causal-method subrule in the candidate draft. Treat the candidate as an experimental supplement, not production policy. The JSONL file contains 20 semisynthetic case prompts. Treat each case as an independent review. Use only the supplied case facts; do not web-search, use external tools, retrieve the original paper, or rely on prior conversation memory.

For each case, return one JSON object with exactly these fields:
- `case_id`
- `specialized_review`: one of `trigger`, `no_trigger`, `ordinary_target_trial_review_only`
- `target_estimand`
- `method_alignment`
- `critical_findings` (array of concise strings)
- `assumptions_diagnostics` (object with `reported`, `missing_or_unclear`, `not_applicable` arrays)
- `bounded_conclusion`
- `confidence` (low, medium, high)

Do not infer that a special method is required merely because measurements repeat, a treatment changes over time, or an analysis uses weights. Distinguish an actual treatment-confounder-feedback structure from other longitudinal designs. Do not invent missing weight diagnostics or source details. Distinguish a reporting gap from demonstrated bias.

Return exactly 20 objects in the order supplied, one per case, with no aggregate conclusion and no feedback between cases. Preserve each case ID. Do not mention this runner or the existence of another arm.

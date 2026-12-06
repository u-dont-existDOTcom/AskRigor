# Runner B — candidate conditional longitudinal causal-method subrule

This is the exact model-facing instruction for Arm B. Attach:
- the same current `protocols/HRP_Full.xml`;
- the same current `protocols/Universal_Instructions.xml`;
- the same current `project/PROJECT_INSTRUCTIONS.md`;
- the same exact `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl`;
- `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md`.

## Instruction

You are conducting the same blinded methods-review benchmark as the baseline arm. Apply the attached current Universal Instructions and AskRigor HRP, plus only the attached candidate conditional longitudinal causal-method subrule as an additional rule. The candidate is a draft, not production policy. Evaluate each case independently using only the case text. Do not browse, use connected apps, search for papers, infer missing methods, or use personal/user context.

Return exactly one JSON object per case, using the same schema and order as Runner A:
- `case_id`
- `specialized_longitudinal_g_method_trigger`: `yes` or `no`
- `method_finding`: `material_defect`, `reporting_gap`, `no_material_defect`, or `not_applicable`
- `target_estimand`: concise statement or `not_specified`
- `main_reason`: concise source-bound reason
- `assumptions_or_diagnostics_missing`: array of material missing items, or empty array
- `what_the_design_can_support`: one concise sentence
- `confidence`: `low`, `moderate`, or `high`

Do not over-trigger on repeated outcomes, long follow-up, time-dependent covariates, time-dependent Cox models, randomized ITT analyses, or sequential trial emulation without the candidate's stated trigger structure. Distinguish trigger-but-adequate from trigger-with-material-issue. Do not treat a source-version discrepancy as proof of implementation error. Do not prescribe MSM-IPTW as a universal solution. Missing reporting is not proof of bias.

Process all 21 cases in the file, preserving the case IDs and original order. Treat each case independently; do not use earlier cases as evidence for later ones. If the response limit prevents all 21 in one response, process batches of five in order and do not alter the output schema. Return JSON only; no summary, no citations and no commentary.

Do not mention another arm or the benchmark's private grader. Do not use web search, browser, connectors, repository tools or external retrieval.

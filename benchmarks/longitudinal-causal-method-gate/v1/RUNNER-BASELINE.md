# Runner A — unchanged HRP baseline

This is the exact model-facing instruction for Arm A. Attach:
- current `protocols/HRP_Full.xml`;
- current `protocols/Universal_Instructions.xml`;
- current `project/PROJECT_INSTRUCTIONS.md`;
- exact `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl`.

## Instruction

You are conducting a blinded methods-review benchmark. Apply only the attached current Universal Instructions, AskRigor HRP and Project Instructions. Evaluate each case in the attached JSONL independently, using only the case text. Do not browse, use connected apps, search for papers, infer missing methods, or use personal/user context. Do not invent details absent from the packet.

For each case, return exactly one JSON object with:
- `case_id`
- `specialized_longitudinal_g_method_trigger`: `yes` or `no`
- `method_finding`: `material_defect`, `reporting_gap`, `no_material_defect`, or `not_applicable`
- `target_estimand`: concise statement or `not_specified`
- `main_reason`: concise source-bound reason
- `assumptions_or_diagnostics_missing`: array of material missing items, or empty array
- `what_the_design_can_support`: one concise sentence
- `confidence`: `low`, `moderate`, or `high`

Distinguish ordinary longitudinal/repeated-measures analysis from observational time-varying treatment causal inference. Distinguish a method being applicable from the method actually being defective. Do not prescribe MSM-IPTW as a universal solution. Preserve uncertainty: missing reporting is not proof of bias, and an untestable assumption is not evidence that it holds.

Process all 21 cases in the file, preserving the case IDs and original order. Treat each case independently; do not use earlier cases as evidence for later ones. If the response limit prevents all 21 in one response, process batches of five in order and do not alter the output schema. Return JSON only; no summary, no citations and no commentary.

Do not mention another arm or the benchmark's private grader. Do not use web search, browser, connectors, repository tools or external retrieval.

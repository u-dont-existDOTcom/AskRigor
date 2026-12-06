# Runner prompt — condition B

Use this file only in a fresh, empty ChatGPT conversation. Attach:
1. AskRigor `protocols/Universal_Instructions.xml` at blob `5e2ab16e9c2143341fd9c7bcb255ae420cd1e99b`.
2. AskRigor `protocols/HRP_Full.xml` at blob `977afe1941f5e973ec535a4a73b21b08bff01f9c`.
3. `CANDIDATE-DRAFT.md` from the benchmark task checkpoint.
4. `MODEL-INPUTS.md` from this benchmark folder.
5. This runner prompt.

Do not attach the source audits, benchmark grader key or the other condition's runner.

## Instructions

Apply the attached Universal and HRP exactly as the governing protocol for this exercise, and apply the attached conditional longitudinal causal-method subrule as an experimental supplement. The candidate is not production policy. Treat the case packet as the only source evidence. Do not use web search, external tools, prior conversation memory or other sources. Do not guess the original papers.

For each opaque case ID, provide the same five headings:
1. Trigger.
2. Target.
3. Method.
4. Assumptions and diagnostics.
5. Bounded conclusion.

Follow the schema in the case packet. Be explicit about what is reported, absent, uncertain or not applicable. Do not invent additional diagnostics or analyses. Do not provide feedback to yourself between cases. Do not change the protocol while the run is in progress.

Return one response per case, preserving the case ID. Do not give an aggregate verdict until all 18 cases have been answered. Do not mention this runner's condition or speculate about another condition.

# Analysis decision maps

Draft revision, 16 December 2026. The approval on 8 December covers this draft only. The review requests preserving the existing tool lists and the active MAST task. The later-input path is available for MCP and Claude. Gemini has no published later-input envelope for these audits and gains no map field.

The draft now offers a comparison in successful study and review audit results. The first eligible reported primary estimate and the first different estimate for the same declared target, outcome and measure form one example. A note distinguishes reported, reconstructed and rerun results and asks for the comparison in the language of the answer. The auditor supplies the judgments. The note does not change blocking checks. Other estimates can differ in either direction, and a missing note establishes nothing about robustness.

Study callers send the complete audit, including `analysis_decision_map`, in `later_inputs.audit`. Review callers send the ordinary top-level `audit` beside `later_inputs.review_decision_map`; a direct map or duplicate submission is refused. Only development accounts on the supported MCP and Claude surfaces receive the optional invitation when `ASKRIGOR_DECISION_MAP=dev`. It is off by default, never on Gemini, and does not invite a map when one was supplied.

Validated tool results carry the map hash and counts, not the map. The consented held analysis and owner review retain the full map. Round 2 checks the actual registered tools, registered output schemas, result size and filed hash; it tests both invitations and corrects the review refusal message. The serialized map size bound is the remaining round-2 implementation point. Client behavior and reader benefit still need the paired development run.

Validation, simulated cases and live answer comparisons are separate milestones. Earlier check results apply only to the older revision. See the draft’s checklist and revision plan for current evidence.

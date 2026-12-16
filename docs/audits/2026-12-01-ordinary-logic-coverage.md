# Coverage of the fourteen ordinary reasoning rules

Baseline: main `35457322235fc5f77eaa77ac56d624b7cd430533`, Universal 20.5.46,
HRP 20.6.49. Reviewed on 1 December 2026. These are semantic coverage judgments
about existing instructions, not measured model reliability.

The owner asked to add missing protections from fourteen collected rules, then
look for other ordinary logic errors. Ten rules were already substantively
covered. Four needed narrower operational wording in an existing section. No
entirely new parallel policy module was needed.

| Rule | Existing canonical owner | Action in Universal 20.5.47 |
| --- | --- | --- |
| R01: preserve the requested outcome and all its parts | `important_task_optimization_and_approval_gate`; `instruction_obligation_lifecycle` | Already covered. |
| R02: resolve current authoritative information | `adaptive_workflow` | Clarify current task/artifact state, intentional deletions and supersession; recency cannot override authority. |
| R03: check prerequisites, timing and consequences | `reasoning_selection` | Clarify required-date validity, deadlines, downstream commitments, exit costs and practical alternative methods. |
| R04: enforce mandatory requirements and compatibility | `recommendation_preflight_integrity_gate` | Already covered; unknown is not verified. Preserve the existing exceptions for discussing rejected/unknown options. |
| R05: establish observations before causes | `adaptive_workflow`; `instruction_obligation_lifecycle`; `task_mode_integration` | Already covered, including sensory-evidence requirements. |
| R06: keep claims within their evidence | `premise_integrity_and_truth_priority_gate`; `point_of_generation_checks` | Already covered; the further comparison example supplies a narrow application in the comparison gate. |
| R07: preserve the meaning of success | `instruction_obligation_lifecycle` | Clarify that relabeling, omitted checks or easier substitute metrics do not satisfy the original requirement; legitimate corrections remain possible and explicit. |
| R08: bind authorization to the actual action and target | `instruction_obligation_lifecycle`; approval gate; `task_mode_integration` | Already covered. Add no repeated permission request for authorized work. |
| R09: verify real state changes and usable deliverables | `self_resolution_and_user_effort_minimization_gate`; `BoundaryAndPersistenceTruth` | Already covered; source changes, deployment and observed behavior remain different claims. |
| R10: track coverage and unfinished work | `forward_motion_and_turn_completion_gate`; `explicit_commitment_obligation_closure` | Already covered. |
| R11: preserve provenance and context across handoffs | `LossAwareHandoff`; `adaptive_workflow`; source checks | Already covered. |
| R12: keep judgment stable under irrelevant framing changes | `corrections_and_calibration` | Clarify stability when evidence, scope and criteria stay fixed, while permitting genuine correction or changed evidence/goals. |
| R13: repair after correction and continue appropriately | `forward_motion_and_turn_completion_gate`; `corrections_and_calibration` | Already covered. |
| R14: use proportionate verification and real enforcement | `reasoning_selection`; `instruction_obligation_lifecycle`; existing final-check design | Already covered. A written rule is not a runtime guard or an independent behavior test. |

HRP already preserves the primary outcome and rejection reasons in
`PrimaryOutcomeContinuity`, and carries corrected user reports forward through
`UserReportedUseFidelity`. Its comparison and source-integrity rules remain
unchanged. Universal supplies the general task/document wording; this change does
not duplicate the health-specific owners.

## Additional findings

Further public reports supplied thirteen additional mismatch descriptions across
six source clusters. They are reports, not thirteen independent replications.
One description may belong to an episode already represented in the prior
collection; two are from a model-written retrospective published by its user;
one has contextual model attribution. Complete original exchanges were not
inspected and no model failure was independently reproduced.

The strongest additional refinement is **comparison direction and basis**. A
Reddit author reported that an Opus 5.5 fee table showed one option as cheaper
while the recommendation called the more expensive option cheaper. The actual
figures and answer were not supplied. A separate first-person comparison of
Opus 5.5 and Fable 5.2 reported a missed change in comparator and a missed
unsupported quantity inference. The general controls already exist; the patch
makes the exact operation explicit in `ComparabilityBeforeOrdering`: bind the
metric and basis, check the direction against values, and reconcile table, prose
and recommendation. A different overall preference remains legitimate when its
criterion is identified.

Other reports concern a supposed prerequisite that only the first method needs,
crediting a fix despite a restart confound, changing causal relationships during
rewriting, contradicting an unheard recording, using the wrong week, arithmetic,
irrelevant image validation, unstable verdicts and unnecessary tests. These map
to the existing fourteen rules. They supply evaluation cases rather than new
blanket instructions.

Public discovery sources (each supports only its reported episode):

- [Fee comparison and restart discussion](https://www.reddit.com/r/claude/comments/1y51z1u/i_always_thought_the_opus_55_nerf_posts_were_due/)
- [GPT method-specific blocker report](https://community.openai.com/t/comparing-6-1-and-6-2-on-assumptions-blockers-and-problem-solving/1419489/18)
- [First-person audit comparison](https://note.com/lush_snake1045/n/nd6cf6888004d)
- [Evidence-to-answer and workflow reports](https://github.com/anthropics/claude-code/issues/105112)
- [Model-written workflow retrospective](https://github.com/anthropics/claude-code/issues/109277#issuecomment-7040186947)
- [Review-verdict instability report](https://github.com/anthropics/claude-code/issues/108821)

## Validation scope

The exact edit fixture reconstructs Universal 20.5.46 byte-for-byte. The source
test checks the new manifest, unchanged section ownership/loading flags, complete
page delivery, unrelated sections and unchanged HRP bytes. Historical protocol
tests retain their original version/hash expectations through the explicit
rewind helper. The generated report vocabulary follows the current manifest.

[Paired synthetic cases](2026-12-01-ordinary-logic-evaluation-cases.md) specify
intended behavior and legitimate exceptions. They have not been run as a model
evaluation. This patch adds no seventh blocking final check, no new tool, no paid
review, no permission and no claim that prompt wording prevents the reported
errors. Live release and behavior evidence must be recorded separately.

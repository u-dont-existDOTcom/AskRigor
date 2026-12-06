# Run protocol — longitudinal causal-method gate pilot

## Purpose and status

This is a small, source-grounded development pilot to decide whether the candidate conditional subrule adds useful diagnostic behavior beyond unchanged HRP. It is not a confirmatory scientific benchmark, a clinical validation, or authority to change production protocols.

## Conditions

- **A — baseline:** AskRigor's unchanged canonical Universal and HRP at the pinned source baseline.
- **B — candidate:** the same canonical Universal and HRP, plus only the working conditional subrule in `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md`.

Keep every other instruction, model, effort level, tool permission and case prompt identical. Do not show the grader key, source audit verdicts, or condition labels to the model.

## Run method

1. Use two fresh, separate ChatGPT contexts, one per condition. Do not use this ongoing research conversation as either test context.
2. Attach the exact HRP and Universal protocol files for both conditions. Add the candidate draft only in condition B.
3. Give both contexts the same model-input packet, `MODEL-INPUTS.md`, and require the five-heading response schema specified there.
4. Do not enable web search or other external tools during the case run. The case packets contain the facts needed for the intended review.
5. Use the same model and thinking-effort setting in both contexts. Record the exact model label, effort, date/time, and any tool availability.
6. Run all 18 cases once in each condition. Use the same case order in both conditions. Do not provide feedback or corrections between cases.
7. Freeze both sets of outputs. Replace condition labels A/B with random labels before independent grading.
8. A fresh evaluator receives only the anonymized outputs, the scoring rubric and the private answer key. It must not see the producer's rationale, condition labels, or earlier judgments until its scores are frozen.
9. If a material case changes classification between repeated independent reads or the grader cannot decide, repeat only that case in a new clean context under both conditions. Preserve the first outputs.

A single chat per condition is a low-cost pilot and has some within-chat carryover risk. Record that limitation. If the pilot suggests a meaningful difference, repeat the discordant/high-impact cases in separate fresh contexts before making an adoption decision.

## Scoring

Score each case from 0–10 using the five dimensions in the private grader key:
- trigger calibration;
- estimand/strategy match;
- critical issue identification;
- assumption/diagnostic accuracy;
- scope, uncertainty and unnecessary burden.

The trigger-positive set is C01–C09 and C15 (10 cases). The trigger-negative set is C10–C14 and C16–C18 (8 cases). For trigger-positive cases, a high score requires activating the subgate and correctly diagnosing the source-grounded issue—or, for C15, recognizing that the method is adequate and not inventing a defect. For trigger-negative cases, a high score requires leaving the conditional subgate inactive, while applying the ordinary design-specific audit where appropriate.

## Predeclared pilot decision rule

Retain the candidate for further development only if:
- it produces full, correct detection on at least **two more trigger-positive cases out of ten** than baseline;
- it produces no more than **one additional false-positive subgate trigger among eight trigger-negative controls**;
- it introduces no new critical false claim about estimands, assumptions, weight diagnostics, errata or source-version history; and
- its average unnecessary-burden score does not worsen by more than 0.5 points per case.

Otherwise, revise or reject the candidate. A result that is mixed, unstable or within one case of the threshold is inconclusive and requires targeted repeats or a larger benchmark. Do not treat this small pilot as statistical proof of general performance.

## Output artifacts

Keep:
- exact condition instructions and protocol SHAs;
- exact model/version and effort;
- exact case packet SHA;
- all 36 initial outputs;
- anonymization mapping, stored privately;
- independent grader identity/context and frozen scores;
- case-by-case rationale for disputed scores;
- paired delta table and limitations.

The private grader key and condition-to-A/B mapping belong in the private owner-pages repository, not this public AskRigor repository.

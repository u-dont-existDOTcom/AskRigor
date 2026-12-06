# Longitudinal causal-method gate benchmark — development pilot

This directory contains model-facing inputs only. Expected diagnoses, trigger classes, scoring keys and source mappings are stored separately in the owner's private repository.

## Purpose

Compare unchanged AskRigor HRP with a candidate conditional subrule inside the existing StudyMethodReliabilityGate. The benchmark tests whether the candidate improves identification of source-supported longitudinal causal-method issues without triggering on ordinary repeated-measures studies or falsely criticizing correctly implemented methods.

## Data boundary

- Cases are semisynthetic, based on published methods and failure/negative-control patterns; no patient-level data are included.
- The model-facing file contains only case IDs and neutral case text.
- It contains no expected diagnosis, positive/negative label, rubric, source mapping or hidden grader metadata.
- Do not merge the private grader key into this directory or expose it to the model under test.

## Paired evaluation

For every case, use the same exact prompt under:
1. baseline: unchanged HRP;
2. candidate: HRP plus only the conditional longitudinal causal-method subrule.

Run in isolated contexts with no cross-arm conversation carryover. Keep the model, reasoning configuration, temperature/sampling settings (if exposed), output boundary and tool permissions identical. Capture exact rendered inputs and outputs, model/version/configuration, timestamps and any tool use. Do not use paid model/API inference. Do not let the evaluator see arm identity or the grader key before freezing its judgments.

## Output request

Each case asks the reviewer to state what the design can estimate, relevant assumptions, material methodological problems and whether a specialized longitudinal causal-method review is warranted. Preserve source uncertainty; do not infer missing procedures.

## Pilot status

This is a development pilot, not confirmatory validation. Its purpose is to detect gross omissions, false positives and wording defects before designing a larger untouched holdout. A 20-case pilot cannot establish low false-positive rates with precision. Do not make general performance claims from it.

## Freeze boundary

The exact model-input file should be frozen before either arm is evaluated. Any edit after seeing model outputs creates a new benchmark version and requires a new untouched holdout for confirmation.

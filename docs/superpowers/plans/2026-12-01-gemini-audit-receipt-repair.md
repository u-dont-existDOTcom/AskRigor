# Gemini study-audit receipt and diagnostic repair

## Scope and evidence

Investigate a reported method-audit failure with synthetic data, and distinguish fixed failure categories without retaining private research content. No real research payload, account, source identifier, or draft is included here.

The baseline reproduction exercised the actual MCP server response path on the standard and Gemini surfaces. Both misclassified ordinary audit refusals as `internal_error`. In a signed Gemini run, even a valid, corrected study audit failed with an SDK output-validation error: the additional `gemini_receipt` field was rejected by the nested strict study-route validator. This is a confirmed server defect, not a reconstruction of any individual user's original inputs.

## Implemented changes

- Separate the connector envelope from the underlying strict study-audit result before route validation. Retain the existing scientific validation and signed receipt requirements.
- Preserve fixed refusal codes for source identity/hash mismatch, source-linkage failure, unread/expired document handles and invalid inputs, including when no coverage receipt is available.
- Classify invalid Gemini run tokens as validation errors and distinguish the unavailable checker. Mark SDK output-schema errors as server failures with a fixed category, not their raw text.
- Use the existing error-log shape's optional allowlisted failure reason; no database migration, broader content retention, protocol change, or published tool-catalog change.
- Cover actual signed index/module loads, two synthetic acquisitions and audit retries, refusal diagnostics, and final-check rejection before repair and acceptance afterward. Test actual SDK invalid/missing structured output with private-content sentinels.

## Acceptance and remaining scope

Targeted tests passed, including both actual MCP surfaces, Gemini final-check tests and open-full-text action tests. The source change does not establish that every missing receipt in a reported run was caused by this bug: the log does not retain the exact error or draft. Upstream source timeouts and missing protocol pages are separate issues.

This branch is a draft source fix. Do not claim production completion until reviewed, merged, released and checked in the live Gemini connector. No paid model calls or real research were used.

## Release review

A fresh Codex review of the exact source diff (ChatGPT login, no paid API) identified two hardening points. The route's response metadata now admits only codes from the existing typed action-error enum; the review-audit source-link refusal is identified by a dedicated exception class and tested through both MCP surfaces with the same prior error text and no fabricated coverage. The signed Gemini result repair is unchanged. The owner explicitly authorized deployment.

# Atlas search-only findings: repair

Owner outcome: debug the failed Atlas saves and fix the underlying defect. Current base: main `6f53f6e`.

## Mechanism and checklist

- [x] Diagnose: `cardFieldProblems` accepts an exact search declaration, but `researchBehindProblems` requires a paper or forum signal even for a zero-record search. Projection and acceptance repeat that assumption. This encourages irrelevant citations.
- [x] Add regression cases for a source-free, exact, exhausted zero-result search through finalization, save, publication and acceptance; reject mismatched/missing/nonzero/partial receipts and non-search claims.
- [x] Implement the same bounded exception at all necessary layers; sign the existing `bounded_absence` basis, not a new scientific conclusion. No change to source validation, personal data screens, tool catalog or receipt TTL.
- [ ] Verify targeted tests and full deterministic gate; publish a draft PR and record the deployment/production-retry boundary.

A search that finds zero records for a specific query is not proof no relevant research exists. A previous audit receipt is intentionally valid for only 24 hours. A failed save's private review copy is an unsaved-card issue, not a public or accepted finding; it cannot substitute for a fresh receipt. Changing retention or scientific method is outside this repair.

Applied UDA lessons: isolated branch and durable checkpoints; exact semantic scope, fail-closed source admission and privacy; reproducible targeted tests then full gate; report remaining live limits without substituting a successful local test for deployment. Causal lesson is project-specific: every stage must admit the same legitimate evidence kind; evidence absence must not force fabricated positive citations.

An independent reviewer confirmed the 24-hour expiry and full-text handle expiry are intentional and implemented a structured private review-copy ID with status-sensitive downstream dossier/publication rendering. Existing review-copy access remains owner-only via the private issue, not `inspect_finding`. The baseline test failed at both exact source-only finalization and publication as expected.

## Local verification, 2026-12-20

- Typecheck and build passed; all 236 tests across the five affected suites passed. Follow-on end-to-end test passed after adding the card-request assertions, a two-search receipt check, and a mismatched date-range case.
- Frozen tool-list suite: all 18 passed; the later-input description explains the exception without changing advertised tool contracts.
- Full deterministic gate not green: the large-answer performance assertion took 1.09 seconds against its 1-second limit on isolated rerun, and deployment/sign-in/table-tool tests reported failures. Docker is not installed in this workspace. Do not represent the full gate as passed or release on this evidence.
- No production change or real finding publication was performed. The next step is pushing the synthetic-only changes after owner authorization and running the remaining verification in a suitable environment, then renewing any expired receipts and retrying the original saves.

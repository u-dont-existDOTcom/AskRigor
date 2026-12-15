# Gemini study-audit receipt and diagnostic fix — production release, 2026-12-01

Status: deployed and verified at the service and connector boundaries. Owner explicitly requested deployment.

## Repair

A synthetic signed Gemini run reproduced rejection of a valid study audit: the strict nested validator was given the connector's additional signed receipt field. The repair preserves the strict scientific route validation, checks the connector envelope separately, and distinguishes recoverable audit refusals from actual runtime failures. Diagnostic metadata contains only fixed allowlisted failure categories, not raw exception text, drafts, personal identifiers, or source content. No protocol, tool catalog, database schema, retention setting, paid inference, or public website change is included.

Independent fresh Codex review of the initial diff identified two hardening points. The final code admits only known action-error codes into response metadata and catches a typed review-audit source-link exception. The new transport regression checks the same prior review refusal text, no fabricated coverage, and correct diagnostic category. The final targeted suite passed 153 tests, typecheck passed, private-map checks passed, and all seven hosted checks succeeded on the exact revised head.

## Production evidence

- PR #603; reviewed head `a79113f94b1de5c87a1ece4a3dc0e78888b28bc9`; merged build `bc194af210336687f06785a5141e4d410aec22cc`; exact tree equality verified before image build.
- Deployed image `sha256:b9953a14697983a3778e5a4e81f0ddbff720b1ac01e9e2bbc2304ad9200ff8a3`; archive SHA-256 `8eda93fd84178c87dc810f299db015ff14b26f3680af357207fe3a6c4cbe5327`. Image and manifest verification passed.
- Ten synthetic release and rollback rehearsal tests passed. Read-only preflight verified the quiet window and production baseline. Apply exited 0 with RELEASE_OK. Direct and public HTTP, exact build, unchanged Caddy and environment, and healthy container were confirmed. Rollback image and prior identity files retained. The existing promotion oneshot returned no pending promotion on both queues; timer active, enabled and waiting, with next trigger observed at 22:05:02 UTC.
- Connected ChatGPT manifest calls reported the deployed build, accepted sign-in and ready research access; HRP 20.6.49 and Universal 20.5.47 unchanged. Public standard MCP catalog exactly matches all 35 reviewed tools, tool-list version 0d6016087ee4bc5a. Installed eight-file plugin package verified against exact reviewed source and active cache; package unchanged, no reinstall. Existing effective Custom GPT Action policy unchanged; no editor write.
- Lesson checkpoint: 86 open candidates, 53 needing review, 1 accepted but not incorporated, 47 incorporated or closed, 4 deletion eligible, no unrecorded lane items or PRs (categories overlap).
- The reported individual user's original payload was not retained; the exact historical failure is not conclusively attributed. No fresh end-to-end Gemini model session was performed after deployment. The local signed Gemini MCP regression proves the reproduced failure is repaired; live checks prove the version is running. User feedback from a new research run remains useful.

## Optional diagnostics

Existing users may sign in at /atlas/account, open Research privacy, set Keep my failed searches to On and save. New users can select the optional failed-search checkbox when accepting the notice. Screened failed-search words may contain sensitive health details; the preference is voluntary and reversible, and retention is up to 30 days. Fixed technical categories do not require opting in.

## Recovery

The prior production build and image identity are retained in the guarded rollback transaction. On failure, restore the exact prior image and settings through that transaction, stop and disable the promotion timer, and preserve all accepted evidence and receipts. No rollback was needed. The previous local full-suite timeout passed in isolation; the revised exact head subsequently passed hosted verification.

# Numbered authors in directly read YouTube comments

## Goal
Remove YouTube author display names and author channel IDs from the two direct comment tool results and the ten-minute replay copy. Keep the evidence and coverage intact. The separate audit and controlled path are not changed.

## Implementation and acceptance

Owner answer 606a, 30 December 2026: the existing Privacy page suffices for the ten-minute copy; no renewed acceptance. Third release still needs a real app to read a long comment thread to its end. No change to the separate audit path or to consent.
- [x] Project the normalized provider rows by allowlist once before any result-page construction or measurement. Number observed channels in first-appearance order; unknown channels get separate comment numbers. Reset on fresh provider retrieval, including when continuing a long discussion; keep the same numbers for replay.
- [x] Keep the published MCP lists unchanged; project both direct Action response schemas and the separate strict runtime schema. Retain the existing record/log omissions and cursor behavior.
- [x] Align the Privacy notice, data map, README and draft compliance response; names written in comment text stay, and public text or IDs may still lead to an author.
- [x] Add tests for metadata-only canaries, change of name, same name/different channels, missing ID, fresh retrieval, all stored/replayed pages, error/empty paths, Action and Gemini results, and actual account-record and diagnostic-log exclusions. Keep coverage, receipts, provider calls, page size/whole-record boundaries and audit hashes unchanged.
- [ ] Run the deterministic checks and compare the existing frozen catalogs, review the exact diff and run the private-map check on the new commits before opening a draft. No deployment or live provider calls.

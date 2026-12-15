# W39 — frozen tool-catalog measurement

Owner task: `owner-pages/askrigor/gpt-work/2026-12-15/W39-measure-tool-catalogs.md`.

- [x] Implement offline UTF-8 field/tool/catalog measurement and source-derived reference audit (table and JSON).
- [x] Add regression tests, including automatic candidate discovery and removed-tool references.
- [x] Document usage, accounting and reference-audit scope.
- [x] Run referencing tests and `flock /tmp/askrigor-verify.lock npm run verify`; verify untouched tools and frozen fixtures; report receipts.

No production, tool, fixture or dependency changes. Draft only. Each completed step is published and commented on.

## Verification receipt

- `npm run test:run --` the 10 referencing suites: 247 passed. The final envelope-compatible W39 test was rerun: 4 passed.
- `flock /tmp/askrigor-verify.lock npm run verify`: exit 1; typecheck passed; 458 suites passed, 2 failed, 3 skipped; 9,019 tests passed, 2 failed, 9 skipped. Both failures independently reproduced in unchanged tests: `public-site-deployment.test.ts` (Docker command not found, exit 127) and `live-suite-security-scan.test.ts` (tsx IPC listen EPERM). The standalone `npm run build` passed.
- Explicit reference check: MCP exit 0; Gemini exit 1 (nine missing names in conservative shared-source inventory). No baseline description references an absent name. All frozen lists and runtime sources are unchanged.
- Lesson status unavailable (`auth_unavailable`). No release, merge, or queue change. Hosted deterministic verification for implementation/test commit `09c40ba0144231f587718d6bcd847e2741604cbb` was in progress at receipt time; repository policy and PostgreSQL acceptances passed on that head. The remaining acceptance is a green deterministic gate in a Docker/IPC-capable environment. Keep the PR draft.

# Health-and-safety declaration, phase 1

Ask the AI whether the current research target touches health or safety at registration and at the final check. Where the account switch holds, use the final call's declaration to omit five health-only requests outside that scope and show what the check used.

## Implementation

- Add `apps/research-mcp/src/health-declaration.ts` and four health-declaration tests (module, registration, final check and panel).
- Wire the switch in `config.ts`, `research-trial.ts`, `register-tools.ts` and `research-contributor-access-tool.ts`. Extend the existing research-trial and later-inputs tests.
- Accept the declaration through `later-inputs.ts`. Wire the planner opening in `research-planner.ts`, scope and notes in `research-finalization-gate.ts` and the result in `final-check-panel.ts`. Regenerate `check-report-vocabulary.ts` only if its generator changes it.
- Update the final check, design decisions, contributor access, privacy data map, waiting tool-list changes and production README.

## Decisions and boundaries

1. The declaration is about the current target. Only the plain answer eligible for comparison supplies its registration history.
2. The AI can revise it. The registration signs only its boolean. The final check uses its own call, asks again after an earlier false, and shows changes.
3. All six blocking checks, the safety fields and every harm-screen trigger keep their conditions.
4. A biomedical key source keeps the full-text and intervention questions. Meaning-based assessment of the answer's claims waits for phase 2.

- Keep option classes when a treatment choice is compared.
- Leave the reason out of receipts, stored data, logs, downstream models and carry-forward.
- A missing or unusable declaration retains today's requests. An unusable declaration adds a note.
- Add no limit or caveat for the declaration.
- Keep both protocols, skills, published tool lists and the own-AI trial rubric as served.
- Change the server planner opening only where the switch holds.
- A clinical-trial fetch does not issue a receipt. ClinicalTrials.gov searches can trigger the biomedical note.
- Keep the existing not-found check and its source rules.
- Physical safety is within scope. Claims classification and changes to the cores wait for phase 2.
- Work from main. Reconcile overlapping drafts at merge.

## Switch and verification

`ASKRIGOR_HEALTH_DECLARATION` accepts `off` (the default), `trial` (a selected account window), `dev` (dev accounts) and `on` (all accounts). Roll back by setting it to `off` or removing it and recreating the service.

Use Node 24.18.0 and npm ci. Verify both protocol digests and source anchors. Run the focused, affected-file, documentation, frozen-catalog and W36 suites, typecheck, vocabulary generation and the locked full verification gate. Check the entire change against the private maps. Measure the largest registration receipt and the result size with the HRP core. Trace the reason across models, records, logs, debug output, tokens and the panel.

Release together with W36 after the owner's approval. For whichever branch merges second, merge main into it, regenerate the vocabulary with `--write` if different, run `tests/finalize-debug-report.test.ts` and run the full gate on that merged head. The first rollout uses trial mode on the owner's dev account. The tool-list wording and the core redesign remain separate release decisions.

Status · Implementation, panel and documentation complete on the draft. The twenty-six final-check cases
and ten registration tests exercise the real receipt and gate paths. The largest measured receipt was 534 characters.
With HRP’s core, the ChatGPT result measured 57,767 bytes without a declaration, 58,650 with a 300-character ASCII
reason and 59,250 with a 300-character three-byte reason. All three carried the core. The final verification run and
release gates are tracked on the draft.

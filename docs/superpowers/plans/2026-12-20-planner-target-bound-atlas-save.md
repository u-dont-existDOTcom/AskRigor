# Target-bound planner and explicit evidence saves

## Objective
An account may register the same multi-topic words for two distinct research targets. A plan for the first must not be served for the second, and its light-lookup exemption must not suppress review of the second. A request to save checked findings or a dossier must use the research lane even for a narrow completed search with no hits.

## Changes
- Include the final-check-normalized target and explicit research requirement in the planner cache identity. Preserve same-target retries, cost accounting, expiry, rule-version and account isolation.
- Read a final-check lane only for the exact account and normalized target; preserve waiting on that target's in-flight call, pause and ordering guarantees. No target means no exemption.
- Tell the planner to treat an explicit Atlas evidence-save request or completed search set as research, not a plain lookup. A validated complete-research authorization or quoted evidence-save request prevents light/aside substitution; a narrow search remains narrow. Preserve urgent safety first-look handling.
- Keep publication permission, review, deidentification and full dossier enablement separate. No changes to public switches or other accounts' settings.

## Acceptance
Synthetic two-target regression with identical words; same-target retries still cache; lane for an unplanned target is absent; lane changes are ordered and scoped; explicit save/complete research cannot become light while ordinary lookup remains light; no new publication authority. Test planner, registration, first look, claim accounting, indirect evidence, and final-check paths; review diff and hosted gates. Integrate with the separate owner-dossier release on the next regular release only.

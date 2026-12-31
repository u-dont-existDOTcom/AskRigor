# W425 — deliver the posted results of a trial

This is a separate draft, not part of the third release. Base is the specified third-release pin
`10d7d9032a064699dbb07460333652c6a578c131`. Do not merge or release. Build order is W425, 31 December 2026,
after review of the registry records. No model run, new provider lookup after the initial probe, public raw
records, production setting changes, published tool-list changes, paper pointer, search sentence or final-check changes.

- [x] Step 0: live-app lookup of NCT04368728; this connector delivered 64 primary and 31 secondary registered outcomes
  without a cut warning (81,115 combined bytes for its text blocks and structured JSON). This does not establish
  a smaller client truncation limit. Use the existing reply cap and count the finished reply.
- [x] Step 1: opt-in runtime-only result field. Preserve off path byte for byte. Always deliver dates, responsible-party
  type, design/registered arms, participant flow, adverse-event context and group totals, counts and outcome list.
  First outcome figures all or none; none selected by primary status or effect.
- [x] Step 2: fit the reply at each client boundary; remove optional parts in the order in the build order.
  Retain conditionally distinct registered outcomes. Page the mandatory content explicitly if it cannot fit.
- [x] Step 3: runtime later inputs for named whole outcomes and event rows. Re-fetch by NCT; no cursor or cache.
  Resolve groups by the record's IDs local to each outcome, display group titles; missing data not posted, not zero. A single outcome larger than the cap is explicitly incomplete and pageable by whole group/analysis rows, with its identity and denominators repeated. The first reply still includes all/none of the outcome figures.
- [x] Steps 4–5: coverage-specific reading note; sponsor-reported counts and group/period caveats; unchanged
  `clinical_trial_record` receipt and final check. Allowlisted fields only; exclude contacts, including planted
  contact values. Audit privacy and final-check docs, register the new switch, record pending tool-list fields.
- [x] Proof: invented records, off-path byte equality, reply caps, missing/misordered group cells, crossover
  and differing observation periods, outcome sets, language/filter behavior and plant privacy checks.
  Demonstrate the four guards fail when broken.
- [x] Real-record comparator: use local public record files outside the repository, report only cell comparisons
  and discrepancies. Show the two specified functional-harm outcomes reachable in a further request.
- [ ] Privacy leak check over `origin/main..HEAD`, typecheck and focused affected tests with the prescribed lock
  policy; full deterministic verification hosted. Record checks and any limits honestly, no claim based on
  a queued run or a single model.
- [ ] Push each step; draft PR first line explicitly says it does not join the third release.
  Record the head, draft and its hosted checks in the private handoff; only the owner runs the closed-copy
  research trial after this task.

A summary is not an attestation of full results: explicit unposted/unavailable/omitted states matter,
and the registry and paper describe one trial. No rate or significance calculations added.

Local offline proof: 204,954 scalar comparisons and 41,599 structural checks; no differences in five public records. All requested data pages reconstructed with zero wire differences using the bounded fitter; both prescribed outcome lookups reached in one request. Oversized whole outcomes required explicit group-row continuation; all oversized mandatory context pages stayed under the cap.

Focused and affected evidence: typecheck passed; 584 tests across 12 affected files passed; frozen-tool-list and waiting-list checks passed; the 39 runtime-later-input tests passed after updating the exact runtime field inventory, with the published fixtures unchanged. All four deliberate mutations produced assertion failures. The required broad private-map range reported the same inherited failures as the base; the W425-only range and ordinary push hooks passed, no bypass. Full verification remains hosted.

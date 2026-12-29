# W75 — the menu asks only when only the person can answer

Draft #818, based on the accepted #813 head 588205b5850055bfd03238acc7736fb09412add3. The reviewer accepted the plan with choices on 25 December; the owner has not yet been asked. This is not a release or a switch change.

- A: When a missing judgment would decide an ask, return the menu to the AI with the field marked and one-step correction. Outside the dev rule a bare false still counts as none. Keep the first dev outline silent, and preserve guided, autonomous, signed go-ahead and re-plan decisions.
- B: Only in the research's first menu, keep the whole first pass; take detail tasks in menu order only if their midpoint fits, with no overlong-detail exception. Marks and paid additions remain on top. The final recommendation determines time estimates. Pin the old overlong-details-only result, text and next step by their pre-change SHA-256.
- C: Replace the old question test in the live refusal, ordinary outline, shape, runtime schema and related style wording. Search before judging which reading is likeliest; serious risk gets a task of its own that could change the conclusion. Keep the rule shorter, in the person's language. No protocol edits.
- D: Record the old 10 November default and the 21 November decision in the decision log, as not released and needing the owner's yes.
- E: Exercise the personal-dose none/reading-first path and the already-answered named question. The server cannot infer facts only the person knows; the AI must say its assumption and not repeat a question the person answered. When the AI declares a named answer on the same signed task-menu digest but omits the allocation, return the correction to the AI, not another ask. The declaration alone still grants no research approval; a changed or unverified digest keeps the previous rules. The digest deliberately does not bind task wording, source count, minutes, the named question or the person’s words.

## Protocol tension for the owner's decision

HRP Full, step RO5 (StructuredUserSteeringAndApproval), remains unchanged. These sentences pull the other way:

> Ask the fewest topic-specific questions that could materially redirect the evidence map, normally one to five, each isolating one consequential axis with a recommended default, meaningful alternatives, and how each choice changes the sources, mode, pass structure, or actionability; compact answer codes may be offered.

> Use approval_required when an unresolved choice could materially change the target population, intervention or exposure identity, numeric dose or exposure stratum, route, formulation, comparator, endpoint, unit of analysis, deduplication or rechallenge logic, inclusion or exclusion rules or corpus boundary, historical period, language, community corpus, source class, sensitivity analysis, privacy burden, mode or source-acquisition method, extraction workflow, pass structure, safety interpretation, or actionability: present the recommended specification and alternatives, wait for explicit approval or selection, and begin no substantive source collection in the same response.

The first allows up to five questions; the second requires a pause for many choices that the new W75 rule directs the AI to handle without a question. The new menu question test does not cite RO5. Actual required approval and urgent safety rules are not altered. Changing RO5 is the owner's separate decision.

## Verification and release

Tests fail before each changed behavior is built. Test fitting and non-fitting details, the overlong-only byte-for-byte case, the corrected-menu round trip and the preserved paths (298b, 297c, 399b, #467, marks and paid planner). Verify hosted checks at the final head. The reviewer runs the seven live AI trials; none are run by the builder. This changes default recommendation and when choices count as steerable, so the release question must name it and await the owner's yes.

Outcome, 28 Dec 2026: the owner chose the menu rule for everyone (590 1a, 27 Dec) and the small release first (591a). W75 went live with #830; the earlier question steps and RO5 remain unchanged.

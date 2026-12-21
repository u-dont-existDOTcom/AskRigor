# Integrate relevant-instruction selection and follow-up learning (draft)

Owner request, 21 December 2026: integrate the independently tested question-specific selector and the practical-advice work with the draft follow-up learning feature. This is an integration/review lane, not approval to activate automatic learning, to change consent, or to globally publish experimental advice guidance.

Exact inputs:
- Follow-up learning: f25b85458bc939fa57bc362f185dc7717c3d3edc (#748).
- Relevant-instruction delivery: a182cf230ee057046abdc20f38f73fc6abf72bca (#759).
- Common ancestry: 3d17b6bf8c4d7ba36509cce4397b4d5ffa11b74f.
- Main at branch creation: 17cde875139fdfeea571fb801fe1a0db116f7ed6.

Work:
- [x] Reconcile both source histories on a new branch and preserve every consent, privacy, opt-out, no-automatic-rule-edit and existing signed-coverage requirement.
- [x] In follow-up review, distinguish a missing rule from a selection/delivery failure or a failure to apply an available rule. Do not propose redundant rules. Send no extra data/receipts in learning contributions.
- [x] Keep the existing fixed-core hermetic trial mode unchanged. Offer an explicitly selected, reviewed per-case protocol scope for offline paired lesson trials, using the actual joint selector and exact canonical ranges; freeze that scope for all arms, and bind it to the run. This tests lesson utility under selected rules, not autonomous rule selection.
- [x] Verify deterministic replay, boundaries, unchanged consent and selector receipt behavior. Keep public-web research comparisons separate from offline trial receipts. No Atlas, real submissions, account changes, paid models, or release/deployment.
- [x] Prepare reviewable draft plus tests and report the residual limits (no main merge or release). A separate staged rollout lane may advance the selector alone independently.

Evidence strength: a routing/dependency regression is a deterministic test. The earlier clean Sol comparison was not evidence of superior practical answers. Decision-map experiments remain experimental pending review. A blind offline test is not a live retrieval or product acceptance test.

First integration checkpoint: 128 deterministic tests passed across five replay, conversation-learning, preference, lesson-consent and privacy-screen suites. Typecheck passed. No model or web calls were made. The source branches remain unchanged. The final review branch must also inherit the subsequent default-off pilot gate from the selector lane, then rerun focused tests.

Combined checkpoint: exact staged selector code a92a6c85372daca56a2227bc0862390ee2a5b57b and its review documentation commit a3fdc58e8aad0c8ac605111aaadf31b98b85b557 are inherited. This enables task-scoped runtime selection only for a verified development account when the explicit dev setting is enabled. Existing ordinary-account delivery remains the legacy one. The candidate practical-advice prose is not included in the live pilot.

Observed combined verification: application/workspace typecheck passed; 397 of 398 tests across 16 focused suites passed in the first combined run. The one failure was the existing exact-text fixture's 10-second timeout; rerunning that file with a 60-second timeout passed all 14 checks, including the formerly timed-out exact comparison. One separate native wire test verifying account-specific selection and default-off behavior passed. Thus all 399 distinct exercised tests passed across those runs, not a full-suite or live-product acceptance claim. The scoped replay used mocked workers and fictional evidence, not a fresh Sol or other model inference. Open-web research and held-out lesson effectiveness are separate research tasks.

No Atlas access or model expenditure was needed for this integration. No rule, account preference, retention setting or production service was changed. This branch combines two drafts and must remain draft/review only until the separate consent and learning feature has its own approval, migration/rollback verification and release review.

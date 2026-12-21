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
- [ ] Verify deterministic replay, boundaries, unchanged consent and selector receipt behavior. Keep public-web research comparisons separate from offline trial receipts. No Atlas, real submissions, account changes, paid models, or release/deployment.
- [ ] Publish reviewable draft plus tests and report the residual limits. A separate staged rollout lane may advance the selector alone independently.

Evidence strength: a routing/dependency regression is a deterministic test. The earlier clean Sol comparison was not evidence of superior practical answers. Decision-map experiments remain experimental pending review. A blind offline test is not a live retrieval or product acceptance test.

First integration checkpoint: 128 deterministic tests passed across five replay, conversation-learning, preference, lesson-consent and privacy-screen suites. Typecheck passed. No model or web calls were made. The source branches remain unchanged. The final review branch must also inherit the subsequent default-off pilot gate from the selector lane, then rerun focused tests.

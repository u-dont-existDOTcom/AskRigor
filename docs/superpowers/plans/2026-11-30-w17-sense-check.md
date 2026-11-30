# Sense-check pilot

The owner approved building this on 30 November 2026. This draft is for Claude review before an owner-account release decision.

- [x] Bring the trial's four-part rubric and exact-quotation check into the finalizer.
- [x] Give installed skills the prompts and the instructions for the independent read.
- [x] Return confirmed fixes and open or rejected notes alongside the existing final check.
- [x] Add the development-only, switchable route through Venice with separate credit records for both reads.
- [x] Exercise both paths with synthetic fixtures and replay the existing trial replies locally.
- [x] Build the pilot on the Venice-first provider and use its shared credit and key checks.
- [ ] Have Claude review the draft.
- [ ] Ask the owner before enabling the pilot on his development accounts.

## Review and release boundary

The pilot builds on [the Venice-first provider](https://github.com/u-dont-existDOTcom/AskRigor/pull/579) at
commit d232fa21. Both sense-check stages use the same approval, verified key, credit accounting and chat
transport as that provider. The sense-check entry point uses Venice credit only and has no direct-call
fallback. The standard calls from the provider pull request keep their existing routing.

Both switches default to off. For an authorized pilot, first enable `ASKRIGOR_SENSE_CHECK=on` on the configured
owner development accounts. Use test calls with finding saves off. Confirm the provider's dedicated key can spend
only expiring daily credit before also enabling `ASKRIGOR_SENSE_CHECK_VENICE=on`. Disable either switch to
turn off its path. The compact Gemini final check must also be available on the account for the Gemini app path.

The offline replay checks that the implementation preserves the prior readers' decisions. A fresh run in the
installed clients is needed to measure how consistently each selects a genuinely independent reader and applies
the fixes. The existing private trial inputs and replies stay private.

Resume with the draft and review the credit path and client behavior before asking about release.

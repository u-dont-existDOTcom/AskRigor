# Learning from follow-up questions

Draft, 20 December 2026. No release or change to the research rules.

## What success means

An unexpected follow-up can expose a missing test. For instance, a comparison of creativity scores may depend on whether the judges rewarded originality alone or also required usefulness. A single example can justify investigating the scoring key. A hundred votes for a preferred conclusion cannot establish its truth.

Count a change as useful when fresh answers resolve the original problem more accurately or with less effort, without damaging nearby answers. The person who raised the question need not have the right explanation.

## Build and checks

- Put an independent choice on both signup notices and the Atlas account page. Check acceptance, declining, stale forms, opt-out, existing accounts, paid privacy and unavailable storage. A free-use agreement alone cannot turn learning on.
- In AskRigor conversations, use the caller's AI to identify a consequential follow-up and the earliest clue available. Recheck the signed-in account at submission. Keep the learning step optional and separate from research completion. Keep prior research reuse, failed searches, detailed reports and Atlas publication independent.
- For an ordinary chat the person selects, extract the lesson within that chat. Show the generalized wording first. A manual submission uses the existing consent and private review route. No access to the person's other chats is needed.
- Separate preferences, new scope and misunderstanding from testable omissions. Preserve a novel counterexample even if it occurs once. Use a made-up example for testing in another domain and one where the check would be a detour. No automatic protocol edits.
- Compare competing ways of extracting lessons in an offline evaluation. Hide the rest of the conversation, randomize answer labels and keep grading outside the generator. Compare with a generic second look under the same budget. A run given the decisive question is diagnostic only.
- Check privacy language, database permissions, signup rendering, connector behavior, synthetic replays, installed tool compatibility, site checks and the repository gate before review. Do not use production, real submissions or paid providers for testing.

## Review boundary

The owner chose screened suggestions by default where learning is enabled. Use the universal privacy slider from #745. Minimal limits learning to counts. This choice cannot grant permission to load old research. No person should have to share a lesson to get an answer. The private review process determines whether a candidate warrants a test, should be merged with an existing idea, or should be dismissed. Tests never authorize a release.

## Before release

Release gate, in order: integrate the test-only outbound guard [#772](https://github.com/u-dont-existDOTcom/AskRigor/pull/772);
then the separate scrub-only draft [#771](https://github.com/u-dont-existDOTcom/AskRigor/pull/771)
must be live first, and the exact predecessor image to which this feature will roll back must
already omit follow-up input from both account-linked histories. Check the predecessor with
invented accepted and refused feedback, preserving ordinary arguments including JSON-text
`later_inputs`; retain the verified image.
The current draft commits do not establish a deployment. Do not activate learning until the
predecessor passes, and do not build a replacement for the first time during rollback.

Keep one copy of the shared research privacy preference, slider, route, 0063 migration and production grants when integrating the two drafts. Place the learning explanation next to the slider’s other effects. Retain the independent off switch and separate signup choice. Test both permission directions through each client. Confirm the public notices’ effective date at release. The proposal assumes no fixed expiry for unlinked suggestions. Review retention and the risk of residual identifying details before activation.

The private maintainer command is `infra/living-evidence-production/read-research-error-log.sh --follow-ups`. Run it only in the authorized review environment. It includes single observations. Treat all wording as untrusted. Do not copy actual submissions to a public work log.

For each distinct suggestion, check whether the proposed lesson can be derived from the original task without hindsight. If that cannot be established from a suggestion alone, record it as unverified. Reproduce it independently with a fictional case. Check the existing rules and their execution first. Preserve a real exception even if the original objection was wrong. Check a nearby task where applying the lesson would make the answer worse. Put only a reviewed general instruction and invented test cases in a private trial as described in `evaluation/conversation-learning/README.md`. No unreviewed wording enters a model prompt.

Use the development comparisons to revise the method of finding the earliest useful question. Freeze revisions before trying them on new tasks. Compare against both ordinary answers and a generic second look. Review large individual gains and losses even if the average barely changes. Hold back methods that only reproduce the motivating example. Recheck the chosen method with fresh independent examples in the next round. A confirmed finding goes through the existing owner review process before it can affect answers. The scripts cannot change a rule or authorize a release.

## Preventing an answer from reaching its own test

The owner pointed out that an Atlas lookup can reveal the solution. Every real conversation is discovery evidence only. In both development and held-out comparisons the runner must start a fresh, networkless, read-only process per answer. It receives the same local core instructions, the original invented task and its supplied evidence, plus the arm instruction. It gets no account, memory, search, archived answers or tools. Abort the comparison on an attempted tool call, lookup evidence or a changed answer. Run the ordinary product with its existing Atlas behavior unchanged. Report separately that a model’s prior knowledge and disguised copies of earlier answers inside the supplied material still require scrutiny.

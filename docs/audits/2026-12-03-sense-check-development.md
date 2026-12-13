# Whole-answer review: development evidence, 3 December 2026

> W17d, 10 December 2026: this record is kept from draft 591. The rebuild keeps the caller route only, so the
> server-reader fixes named below are history. The rebuild kept the rechecked rubric below. The fix round of
> 12 December 2026 then changed one sentence of the second reader's prompt: its candidates are labelled by position
> (`f1` to `f3`) in place of the first reader's own IDs, and the sentence no longer called the candidates "hints
> only" (rubric `d67f0002be31c1ac4c51bcc715e1392ccdc1ad0b4b4527f888840e98129af56f`). A later commit the same day
> put the two words back while keeping the explanation of the IDs: "The candidate IDs (f followed by the original
> finding position) and exact passages are hints only." The first-reader and repair-reader prompts are as they
> were, but the rubric ID is derived from all three, so it is no longer the rechecked one: it is now
> `5c91f9ea919299edbbf37354170e58291fd39afdf569f7513d116ff6fdcf7c02`, and inspect's `sense_check.rubric_id` gives
> the running one. No run recorded here, and no reader run since, used this exact second-reader prompt.

## Scope

This record accompanies the [implementation plan](../superpowers/plans/2026-12-03-whole-answer-review-reliability.md).
It concerns the disabled W17 sense-check pilot. It is not a release approval, a live Venice test or evidence that
ordinary readers understand the resulting answers better.

## Real Claude review

A fresh Claude Code Opus 5.5/high design review ran on a subscription route with no API key before runtime
implementation. No API key, tools, MCP servers or persistent session were used. The exact packet and review
hashes and the adopted findings are in the plan. The independent code review of the integrated candidate found caller-fallback, early-reservation, remote repair-input
and connector-guidance defects. Their dispositions and exact review hashes are in the plan. The fixes add one
bounded caller completion after a failed/partial Venice result, gate every mode until research and the ordinary
check are ready, prepare exact remote repair packets without spending an attempt, preserve JSON-string question
binding and give Gemini an accurate surface-specific instruction.

A focused follow-up on candidate `0cd91987` found no concrete blocker introduced by those fixes. It confirmed
F1–F5 and the supplied portions of F6. Its remaining points led to an ordinary-review serialization regression,
an accurate text-only preparation result, and explicit guidance about the consumed repair attempt and the
ordinary-finalization effects of preparing a packet. The plan records exact hashes and all dispositions. The
follow-up, like the earlier reviews, inspected supplied packets and did not execute the test suite.

## Synthetic model probes

Four separate fresh Claude Code sessions each received only the applicable system prompt and literal input.
Expected outcomes were withheld. There were no retries within either phase. After inspecting the first four
replies, the prompt was changed and the same four byte-identical inputs were read once more in fresh sessions.
All eight observed sessions used `claude-opus-5-5`, high effort, on a subscription route with no API key
(`apiKeySource: none`), no tools and no MCP servers. No Venice call or pilot switch activation was performed.

The [sanitized exact probe record](../../evaluation/sense-check/2026-12-03-development-probes.json) retains the
fictional inputs, prompts, final JSON replies and nonsecret execution metadata. It contains no private reasoning
traces, user chat or provider credentials. Local checks verified each input, prompt and reply SHA-256 against its
execution receipt before this record was written.

| Case | First output | Output after prompt repair |
| --- | --- | --- |
| Ambiguous worker pronouns | Correct clarity diagnosis, but a proposed concrete rewrite guessed an actor before asking the writer to adjust it. | Correct diagnosis; gives placeholders and requires facts the writer can confirm. |
| Long but clear sentence | No finding. | No finding. |
| Candidate repair of the worker ambiguity | Old issue described as resolved; identified a new loss of context, but used invalid verdict/term fields. | Valid resolved verdict plus a grounded open finding about removed context. |
| Spanish rewrite that removes negation | Identified the changed conclusion and causal strength, but returned bare quotation strings and an invalid empty term. | Valid finding with exact current quotation objects and `term: null`. |

The repair prompt had referred to another reader's field contract, which a fresh reader never saw. It now embeds
JSON Schemas generated from the actual validators for findings and verdicts. Every reader receives the field
contract it needs. The shared instructions also prohibit invented facts in illustrative replacement wording.
Malformed replies remain visible as partial/unavailable; the implementation does not silently repair their fields.

The unexpected context-loss finding is defensible: the candidate rewrite removed the sentence introducing the
workers. We retained the input and the adverse finding rather than labeling it a proven false positive. The
Spanish diagnosis used `does_not_follow`, which correctly describes the unsupported causal conclusion; a
preselected `contradiction` label was not treated as the only acceptable answer. The second phase's four replies
matched their embedded schemas, exact-quotation requirements and earlier-finding IDs. That is a development
observation, not a measured accuracy rate or evidence of generalization.

The first rubric digest was `895905a879c2e5df8e1322f8ff0b48789b4025150d3e85f12a73d3812e01c944`.
The rechecked rubric is `40b1158e7701df83ae51171d6291aaf0d561098fea8bc9dfef5323e4e8254d97`.

## Deterministic validation

On Node 24.22.3, `npm run typecheck` passed. The pre-integration combined run passed **304 tests** in eleven suites. After integration, the focused-review fixes and main’s dependency updates, a combined run of nineteen targeted suites passed **605 tests** (the preceding eighteen-suite run passed 592):
sense-check input and output handling; history and repairs; provider adapter; ordinary finalization integration;
the shared Venice provider; frozen tool lists; tool-list currency; plugin packaging; debug vocabulary; ordinary
final-check gates; the compact Gemini final check; pending-research, first-look and answer-provenance behavior; later-input parsing; ordinary reviewer question normalization with the pilot off; and raw-text exclusion from call records.

The added repair tests first reproduced a separate bookkeeping defect: an old flag with no usable diagnosis or
grounded quotation could be reported resolved solely on a reader's assertion. Such findings now remain
unresolved, and both regression cases pass. These tests establish structural handling, concurrency, caps,
privacy boundaries and failure reporting. Simulated reviewer findings do not establish model judgment quality.

The published tool lists stayed byte-identical. The existing six ordinary stopping checks remain unchanged.
The current-main merge preserved the newer pending-research boundary. A real handler test serializes the initial
result, obtains a prepared repair packet, sends that packet in JSON-string later inputs and receives a resolved
repair; a replay stays blocked. A recording test sends private sentinels through the real wrapper for answered,
refused and thrown outcomes on both client forms: stored metadata excludes all sentinels and repair fields.
The separate HTTP error-log projection was source-reviewed, not exercised by this wrapper test.
No full release/deployment validation or installed-client end-to-end pilot was claimed.

## Remaining evaluation boundary

The fixture cases can continue to inform development. A later evaluation should compare a strong initial answer,
a reviewed answer and an expert plain-language edit with readers from the intended audience. Check introduced
errors and actual comprehension, including negation, quantities, conditions and uncertainty. See the
[research and evaluation protocol](../whole-answer-review-evaluation.md) for the source reading depths and design.

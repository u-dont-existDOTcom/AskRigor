# Whole-answer review and repair reliability

> W17d, 10 December 2026: this record is kept from draft 591. The rebuild keeps the caller route only: AskRigor
> reads no draft itself. The server reader through another provider, the caller replacement of its results and the
> repair without a caller review, which appear below as history, were removed. See
> [design decisions](../../design-decisions.md) and the
> [final-check section](../../final-check.md#sense-check-read-by-the-persons-own-ai).

## Objective and authority

Continue the research on whole-answer reasoning and understandable sentences, obtain Claude review before implementation, then finish the supported implementation. This is development of the existing sense-check pilot, not authorization to enable a paid production trial. The six ordinary final-check stops remain unchanged.

Active lane: iteration. Baseline: W17 at `45d0372b04e6889e844bdeb8da2ec9498c826e57`; work is isolated from that branch and the separate draft-structure trial. No raw conversation, private research or provider credentials belong in this repository.

## Research to carry into design

- Huang et al., ICLR 2024, *Large Language Models Cannot Self-Correct Reasoning Yet*: unaided revision can damage correct answers on the tested reasoning tasks. This is not evidence that all review fails, or a benchmark of current AskRigor models.
- Gou et al., ICLR 2024, *CRITIC*: feedback from external tools can help on the tested tasks, with exceptions. Another model's agreement is not independent factual evidence.
- Madaan et al., NeurIPS 2023, *Self-Refine*: useful counterevidence to a blanket ban on self-feedback; benefits depend on the task and evaluation.
- Stephan et al., DOI `10.1007/s10006-026-01643-4`: selected, completeness-checked simplifications of five German report pairs generally improved immediate comprehension. Full extracted text and method audit were read; figures and supplement were not. This does not establish unattended fidelity across topics or languages.
- Guo et al., DOI `10.1016/j.jbi.2026.105038`: published abstract contrasts perceived clarity with actual comprehension. Published full text was not admitted. The author-linked 2025 preprint, `arXiv:2505.10409v1`, was inspected separately and must not be presented as the 2026 full text. Automated question-answering scores showed some association with comprehension; no universal readability threshold follows.

The practical design inference is to preserve meaning, allow no change, diagnose specific misunderstandings, and measure errors introduced as well as errors caught. One repair pass is a bounded engineering choice, not a research-established optimum. Synthetic development cases may shape the implementation; they do not confirm real-reader benefit.

## Design submitted for Claude review

1. Extend W17 rather than introduce another whole-answer framework. Keep its independent confirmation of initial findings and its ordinary-check fallback.
2. Add `unclear_sentence` to the semantic rubric. Cover ambiguous referents, missing logical connections, overloaded clauses, undefined comparisons and buried conditions. Review headings, lists and tables as well as prose. Preserve negation, quantities, denominators, populations, conditions, uncertainty and causal strength. A long sentence or technical term alone is no defect. Require a likely misunderstanding and the smallest adequate repair; do not add unsupported facts.
3. Bind every reader declaration to all inputs actually supplied: exact question, exact answer and rubric version. Hash the canonical input as a whole. There is no separate evidence corpus in this check; explicitly limit it to the question and draft, with source verification left to the existing evidence checks. If new input context is later added, it must enter the same binding. Do not claim that a hash authenticates the caller's model.
4. Report caller-declared model/company separately from server-observed provider/model. Distinguish initial whole-answer coverage from the narrower repair check. Missing, stale, partial, invalid, timed-out and skipped readings must never become a clean review.
5. Offer one focused repair check for earlier confirmed/open findings. Supply the revised full answer as context, earlier exact findings, writer dispositions (`fixed`, `disputed`, `unresolved`) and a deterministic change description. The reviewer judges earlier findings and changes, including effects on dependent conclusions, without inventing a fresh checklist of unrelated style preferences. Disagreement stays visible and need not force an unsupported edit. An ordinary final-check pass alone does not verify a semantic repair.
6. Compare two history mechanisms before choosing: (a) short-lived, account-bound, process-local records containing only hashes, round and expiry; (b) signed stateless history. Prefer the smallest mechanism that actually prevents stale-result and replay claims. Do not retain raw drafts or reviewer text. Lost/expired history means repair not checked, not repaired. Do not add signatures merely to decorate caller declarations.
7. Reserve a repair attempt before asynchronous work; maximum one repair check per recorded initial result per process. Repeated or concurrent requests must not spend again. Existing credit/deadline limits still apply. No new API provider or direct paid fallback. The caller's own external invocations cannot be controlled by the server and must not be described as controlled.
8. Keep the pilot switches off by default. The compact Gemini path lacks an original question and cannot silently acquire unsupported repair inputs; preserve that limitation.

## Claude design review and adopted decisions

A fresh Claude Code review completed on 3 December 2026 on a subscription route with no API key. The
observed model was `claude-opus-5-5`, effort high, with no tools, MCP servers, local session persistence or API
key source. The review took 203.285 seconds. The CLI's API-equivalent cost estimate is not a charge receipt.

- Input packet: 55,958 bytes, SHA-256 `9bde0ff1bcbd68d6bc896022771ab3524e3689a2a52644a162071cc437b3b1aa`.
- Returned review: SHA-256 `5fe907666ddc0948ed661607d1b07b412139f52e8408dde26033a9b8e935ec98`.
- The packet contained the design, source excerpts and constraints. Claude did not run code or inspect the repository itself.

The review identified four high-priority gaps. All four shaped the implementation before runtime edits:

| Finding | Decision |
| --- | --- |
| H1: each revised draft could trigger another full review | Reserve one initial read per account/research target/rubric for an hour, plus one bound repair, in this process. Edits do not create a new budget. |
| H2: a skipped or repeated check disappeared from the result | Return explicit unavailable/not-rechecked states and previous outcome codes. An empty field is not the clean-review signal. |
| H3: hash-only history could not reconstruct or verify a repair | Resubmit the exact old draft and whole old result; verify both against the record, calculate the change span transiently, retain only digests. |
| H4: stale empty caller replies appeared clean | Require literal reader-input JSON and the prompt-derived rubric ID. Compare exact strings after parsing, without model-computed hashes. Caller identity remains declared. |

The medium findings also changed the design. Category tie-break rules distinguish a missing definition, ambiguous
wording and an inference that goes too far. The three initial findings share one cap and excess issues require
partial coverage. A writer can dispute a diagnosis with a reason. Initial and repair scopes are separate. The
single repair reader is caller-supplied or, on the enabled fallback, GPT-6.2 Sol through Venice; new issues remain
open advice and the review loop ends. Returned provider/model metadata is recorded and a leading non-text
response block no longer hides a later text block. Missing original questions are explicitly labeled.

The first implementation used an exported deterministic builder for caller repair packets. Claude's code review
showed that remote MCP callers could not reliably use it and that a binding error consumed their only repair.
The final design includes `mode: "prepare_repair"` through the existing finalizer: verify the prior hashes, return
the exact packet, spend no sense-check model call or repair attempt. It is still an ordinary finalization round
with its usual checks and effects. A mismatched caller binding also returns that packet
without consuming the attempt. There is no new MCP tool. The old and new complete drafts remain available to the
reader; one server-computed span conservatively encloses all edits and is not a minimal diff.

The initial read now has a shared 120-second deadline and the repair a 60-second deadline, with caller
cancellation propagated to the provider. Each Venice stage still has its 60-second ceiling. MCP provides no
reliable remaining client deadline here. A shorter client timeout can prevent delivery of the whole response;
this change does not claim to solve that client boundary or introduce background result delivery.

The history has a 2,000-record cap and an expiry sweep. Capacity refuses new work rather than dropping a live
reservation. It is intentionally process-local: restarts lose history and replicas do not share a global cap.
The existing credit guard remains separate. Signed stateless history was rejected because it would add
complexity without preventing replay across processes.

## Acceptance evidence

- Deterministic tests: stale empty findings; changed question/rubric; wrong account; replay/concurrency; expiry/restart; missing and duplicated finding IDs; unresolved and disputed repairs; changed negation/quantities; partial and invalid reviewer output; provider timeout; no new ordinary stop; switches off; no paid fallback; no retained raw text.
- Small synthetic model probe on the existing subscription route: clean controls, an ambiguous sentence, a changed-meaning repair and a successful repair. This checks practical prompt behavior, not population effectiveness.
- A reusable development fixture set and instructions for a later blinded human comprehension comparison. Keep baseline, revision and expert edit comparable; use independently checked questions and open-ended explanations. Do not label a model's paraphrase as human comprehension.
- Claude design review before code; Claude review of the resulting diff, then address material findings and run focused tests and type checking. Full release/package/live gates belong to an authorized rollout.

## Progress

- [x] Inspect current branches, lesson queue and source behavior.
- [x] Continue literature and comprehension research.
- [x] Finish forum/source packet and freeze the design review input.
- [x] Obtain real Claude review through a subscription route with no API key.
- [x] Implement and validate the chosen design.
- [x] Reconcile Claude's code review.
- [x] Save a durable branch/PR handoff with exact evidence and remaining rollout limits.

## Claude code review reconciliation

The fresh code review of integrated candidate `9611c01d65b2e90b135b8c2b127e99ba12cce1f5` completed in 209.546
seconds on the same subscription route with no API key, with actual `claude-opus-5-5`, no API key source, no tools and no MCP
servers. Its 182,016-byte packet hash was `d7372cde1f1556bcfd0d7cf07c7bda50d4cce86cc97a17b4da7cc849d33fda6e`;
the returned review hash was `8ccb423e7613f7a8b5348cfe61d3513296d41c1dcf11769db434786ce37e9f62`.

| Finding | Reconciliation |
| --- | --- |
| F1: failed/partial Venice results blocked caller fallback | One caller completion for identical input is allowed before repair; no server retry, expiry extension, repeated completion or reset after a spent repair. |
| F2: caller modes consumed attempts before research was ready | All modes wait during pending research or an ordinary non-pass. Signed-receipt handler tests cover caller and server paths. |
| F3: remote callers could not construct the repair packet; an error burned the attempt | Added preparation through the existing finalizer and return the exact expected input on mismatch, before reservation. Unknown/tampered history cannot obtain a packet. |
| F4: question guidance did not match finalizer parsing | Explain `later_inputs.asked`, its trim/list rules and target fallback. Fixed JSON-string later inputs being ignored by `finalCheckAsked`. |
| F5: Gemini advertised an unsupported repair | Give Gemini its own instruction and repeat-result wording; preserve the ordinary top-level instruction. |
| F6: persistence/serialization not demonstrated | Tests use the actual call-record wrapper across answered/refused/thrown outcomes, and an actual handler repair survives JSON serialization plus string-form later inputs. HTTP error-log projection is separately source-reviewed. |

Repair notes now attribute malformed findings to the repair reader. Client timeout and per-target/process limits
remain explicit boundaries; no background result retention or global spending system was added.

### Focused Claude follow-up

A fresh review on a subscription route with no API key, of `0cd9198774b4b085a37e3d0931ed530efdf07f20` completed in 176.954 seconds
with actual `claude-opus-5-5`, high effort, Claude Code 2.1.334, no API key source, tools or MCP servers.
Its 118,454-byte packet hash was `9d618aa8be852c4d215a1174f698ab397d899163187043af1daf477f32303eba`;
the verbatim review hash was `70db6f2b2977f1e1257de8e82e76485b8d7a8ed474229b7e0c2a33cea1dada9b`.
It found F1–F5 resolved and the supplied call-record/serialization evidence sufficient for F6, with no concrete
blocker introduced by the fixes. It did not execute tests or inspect live transport.

The bounded follow-up produced these dispositions:

- The `partial` caller replacement intentionally includes partial coverage, not only transport failures. It remains
  explicitly caller-declared, with the same input and expiry, one replacement, and no authentication claim.
- JSON-string question parsing is an intentional ordinary-review parity fix outside the pilot switches. An actual
  handler regression now checks object and serialized inputs with both switches off; the old expectation that
  ignored serialized `asked` was corrected.
- A failed Venice repair still consumes the one repair attempt. The runtime guidance now states that a caller
  cannot retry it. The cap was retained rather than adding another retry contract.
- The repair-scope summary now appears only for a reviewed result. Preparing a packet or returning an unavailable
  result no longer implies that a review happened; regressions cover both cases.
- Preparation makes no sense-check model call, but it is still an ordinary finalization round. Guidance and docs
  now state that boundary. Target fallback trims both ends, matching the existing input schema.

Source checks resolved two omitted-context questions: `ASKED_LIMIT` is 6,000, and runtime output directly reuses
`senseCheckResultSchema`. The separately published catalog intentionally excludes this runtime pilot extension;
the frozen tool lists remain unchanged. The published output permits additional properties while runtime parsing validates the full schema. Callers must follow the active runtime guidance; catalog-only consumers may not discover or preserve the extension, and no external-client compatibility probe was run. The separate HTTP
error-log projection was source-reviewed; a live HTTP logging test was not performed.

Current main subsequently merged dependency-only PR #634 at `e158cbb6`. It changed the lockfile and dependency
versions, with no runtime conflict. The final validation reruns the affected code against those dependencies.

## Implementation evidence

The final combined focused run passes 605 tests in nineteen suites after current-main dependency integration and the focused-review fixes; type checking passes. The preceding run passed 592 tests in eighteen suites. The earlier pre-integration run passed 304 tests in eleven suites. The first live development
probe exposed a shared prompt-contract defect and a risky illustrative rewrite. The correction embeds the
actual field schemas in each fresh reader prompt and forbids guessed facts in replacement wording. A single
bounded recheck of the same four inputs produced structurally valid replies. The adverse context-loss finding
was preserved as defensible feedback. See the [development record](../../audits/2026-12-03-sense-check-development.md).
Neither deterministic tests nor these four model cases establish improved human comprehension.

## Release boundary

W17 remains unreleased draft work. Any activation that changes cost, delay, data flow or user-facing behavior needs the corresponding owner release decision. This implementation does not change those decisions, enable the switch, or claim that a remote chat displayed the same bytes that AskRigor checked.

## Durable handoff

Draft [PR #591](https://github.com/u-dont-existDOTcom/AskRigor/pull/591), head `w17-sense-check`, carried this work together with a server reader from a separate provider draft. W17d rebuilds it from main by removal: the caller route, its review dispositions, development evidence and evaluation protocol, without a server reader. The switch stays off; publication of the source change is not activation.

The final run used Node 24.22.3 and Vitest 5.1.2, began at 19:53:06 UTC on 3 December 2026, and passed all 605 selected tests in 18.48 seconds. No live Venice call, production deployment or plugin reinstall was performed.

# Read the supplied source before interpreting the question

## Scope

ARL-0137, owner-requested draft, 19 December 2026. Start from main at `3d17b6bf`.
Keep the draft separate from the reviewed build. Use synthetic examples only.
The target is the connector's research path across fields, including articles,
documents, podcasts and videos. Preserve urgent action, access, consent and
the plain answer registered before research.

## What broke

Registration can invoke a web-first planner before the assistant has read a linked
source. Its early guess can become the research target and the source of every
later search. The reader already records speakers, claims and later qualifications.
Counting those claims at final review cannot tell a finding in a cited study from
the speaker's advice. A caveat the assistant added can sound like the author's
recommendation even when the author rejected it.

## Work and checks

1. Keep the initial wording neutral. For a source-dependent question, sign the
   plain answer first and use the caller's reading before choosing branches.
   Keep the original receipt and target. Handle an inaccessible or ambiguous
   source explicitly. With no source and a genuine ambiguity, clarify or
   distinguish meanings. Keep ordinary research working.
2. Carry the source's terms, thesis, evidence, qualifications and actual position
   from reading into synthesis. Check recommendation support at the level of
   each attribution, including the direction and who spoke. Use the existing
   advisory channel. The model judges meaning. Code checks declarations and
   evidence references, without matching words for meaning.
3. Exercise the five reported cases with invented subjects, plus ordinary and
   malformed inputs. Review privacy, receipt order, both result formats, tool
   list stability and the deterministic gate. Record results on the draft.

This implements the existing whole-argument, acronym and research-question
rules at the points where the app acts on them. No new external provider or additional
model call is introduced, but the existing Gemini whole-video request changes: its
prompt grows by 711 characters and its schema by 105 (round-1 review measurement).
No change to clinical methods, paid-call authorization, the six blocking checks or
production. A passing structural test does not establish that a model understands
every source; no live model run validates the revised prompt in this draft.

## Round 3: one framing route

The root failure was a source-only copy of the ordinary framing instructions.
Both result views now use the ordinary ask/confirm/go-on route. The supplied
source qualifies which questions need the person's answer before reading:
balanced continues if there are none; guided always ends the turn with
the necessary ask or a one-line confirmation, **on purpose**, before the
source reading, because that is the person's setting. Autonomous keeps
its first check-back. Questions the source can answer wait until reading.
For a repeat registration the original prerequisite and its signed receipt
stay together. The ordinary screen prefix is replaced, not appended; the
same rest of the screen follows the prerequisite. The owner has since
decided to hold this draft for the planning change described below.

The regression compares the ordinary and source registration's actual text
and structured next step across all styles, both plain-guidance settings,
both prerequisites, and with/without doubts and questions. Only named,
exact question-scope, reply, claim-reading, and pre-search replacements
are allowed. The source screen appears once, before the menu, with no
ordinary no-full-text screen; the guided stop and balanced go-on have
their own assertions.

## One plan after the reading · 20 December 2026

**Under development.** The owner chose on 19 December
to hold this fix for AskRigor's own plan after the reading. The code at
`5e6451bbf` stops before that call. The owner chose B by default on 20 December,
with a slider on the signed-in account’s privacy page. Balanced is the
default. Minimal selects A. Personalized keeps the Balanced planning rules
and adds a private preview of matching passages from saved answers. The
person chooses what to copy into the current conversation. Earlier answers
are never added automatically. No level permits source quotations in the
deferred request.

### Order and ownership of the question

1. Register the neutral answer before any reading. Check the account, access,
   consent, urgent action and the style's required waits as today. Sign the
   original target, answer and prerequisite. Return no automatic plan, paid
   addition or held material yet. Keep both the target and receipt through
   framing replies. A reply before the reading cannot start a plan.
2. The caller reads the actual content within its permissions. It keeps the
   short argument and attribution map in the conversation. A link, a title
   or a declaration by itself is not evidence of what the source says.
   Resolve a remaining material question with the person first. For partial
   access, a refusal or an unresolved meaning, disclose the gap and continue
   through the existing conditional or caller-led menu without a model call.
3. For an eligible account, return to `register_plain_answer` after reading,
   **before** offering tasks or doing other searches. Carry the signed
   `source_first_receipt`, a truthful outcome and the revised fields below.
   Accept an outcome here only on a verified continuation, with `inspected`
   for a supplied source or `clarified` for a term alone. Neither a forged,
   expired or wrong-account token nor an incompatible outcome opens the call.
   Ask for corrected input. A declaration records the caller's judgment.
   It does not prove a reading. An unresolved disclosure never counts as one.
4. Use the existing planner for this one registration. Return its plan or a
   clear fallback in the text and structured result. Keep the same wait and
   permission rules. No additional paid review of a caller's plan. Ordinary
   accounts, disabled or paused planners, the caller's own planning arm and
   exhausted allowances use the caller as before. Unrelated links and
   questions without a prerequisite keep their ordinary route.
5. The menu still goes through `plan_research` with the truthful outcome.
   Bind it to the current registered target and current claim numbering.
   Only a matching go-ahead returns `askrigor_holds` from the local Atlas
   and pointers for that target. Keep this lookup on the fallback path too.
   Reject stale menu digests. The caller must not re-declare a previous go-ahead
   for the changed target. A new declaration still relies on the caller quoting the person truthfully.

### What a correction changes

If reading or a reply changes the intended question before the call, use the
corrected question, target, answer, claims and framing together. Ask again only
when required by the remaining uncertainty or the person's settings. Never
mix the old question with the new answer or trigger a second request because
the wording changed. After dispatch, let the caller revise the plan locally,
refresh the menu binding and check consent again. A fresh question explicitly
started by the person gets a fresh registration. A clarification does not.

Keep the original pre-reading receipt for the final comparison. Mark the
revised registration as a continuation, even when reading
an attachment produced no tool receipt. Exclude that revision from baseline
selection. Never backdate it or silently move the old comparison to a new
target. With the original target, compare against the eligible original
answer. With a changed target and no eligible earlier answer for it, report
that the comparison is unavailable. Keep the source attribution check on
the continuation independently of that comparison. Carry the original
reading evidence into the final check in either case.

For current work, send the original receipt and a separate signed
continuation to the final check. Verify account, parent, revision and current
target together. Use the continuation for the source check, authorized
task digests and fresh full-research approval with its true issue order.
Bind a menu approval to that revision. Check the latest quoted permission
against the previous signed fingerprint before accepting it for a changed
target. This depends on the caller supplying the actual messages in order.
Keep the existing plan-recording conditions. Recover pending work and
unconfirmed tasks from that current authorization and plan, independently
of baseline eligibility. Do not transfer approval to a changed question.
If the current proof is unavailable, report missing coverage and require
fresh permission where needed. Never infer that the work was finished.

Track the current revision in the live slot. A correction advances it before
returning the replacement menu. Reject old and competing revisions even
when their target and approval match one another. Recheck the revision
after an asynchronous call and before returning held results. If the slot
is gone, the old approval cannot be verified. Require a fresh local menu
and applicable confirmation without re-opening the model call. A recovery
may establish a new local-only revision, never a funded slot. Keep the
continuation's lane separate even when an ordinary plan has the same target.

At finalization resolve the planned lane through the verified continuation,
account, current revision and target before considering any paid draft
review. Bind the returned lane in that receipt. Never use an ordinary
words-only hit or a different source's lane for it. A light plan must still
skip that review. If the current source lane cannot be verified, do not
start a paid review on the strength of that uncertainty. Report the gap.
Do not add a glossary or excerpt field to the reviewer or copy it into a
saved reason for a menu choice. The submitted draft can itself contain source wording. This decision covers planning only.

### Source glossary privacy

Use a fresh allowlist for this request. Send the fixed planner instructions
and schema, date, question and clarifications about it, current research
target, revised quick answer and claims, and optional framing (likely
question, premise doubts and redirecting questions). Only repeat the latest
message when there are several eligible messages and that message is the
person's actual reply. Never infer permission from edited words. Omit it and
its go-ahead mark when unsure. Leave earlier menu history null on this route.
No raw source, file, URL, message history outside the question, source
identifiers, private names, credentials, account key, receipts, local matches
or full argument map. Keep quotes and source-specific wording out of **all**
base fields. The person's own independent question can name a term.
Keep passages pasted into it out. Facts can still be sensitive. Require the caller to separate
them from the pasted material. Reject malformed input and obvious links.
If the caller cannot separate the allowed words, use the local fallback.
Structural checks cannot establish origin or public status from prose.

The slider uses two glossary rules with the same base. Minimal uses A.
Balanced and Personalized use B. Ask for Minimal on one question by
setting `later_inputs.minimal_context=true` at registration. Carry this
restriction through each signed revision. On an ordinary request Minimal
also excludes learned menu history, including a cached plan that used it.
After a source reading or a term clarification all levels omit that history.
Learn Mode can keep the chosen tasks and minutes on these menus without
the reason. Recording and diagnostic logs have their own settings.

- **A** adds nothing.
- **B** adds a caller-written glossary of at most 400 characters in total.
  It may name the technical terms. Explain their meanings in new words.

Treat any permitted addition as untrusted data. Count it inside the existing
6,000-character question allowance, never on top. Do not clip the question
to make room. Drop the optional addition first. Reject out-of-bounds inputs.
Keep all other field, request, output and search limits. The [privacy map](../../privacy-data-map.md#source-planner-proposal)
records recipients and retention. Check the actual serialized request under both settings. A preference
lookup that fails must never authorize a glossary or a preview. The slider
does not turn on planning or grant access to a new account.

### One request, including on replay

Respect the existing development-account authorization in
`governance/chat-work-authority-policy.json` under `OWNER_ANSWER_298B`.
Use only the existing Anthropic planner, credits, shared daily allowance
and per-account checks. No new paid path, spending limit or provider setting.
A planning invocation can currently retry a zero-search reply. For this
continuation stop after **one outbound request**, including on no search,
refusal, timeout, error or invalid output. Keep a usable no-search plan
with its gap disclosed. Otherwise the caller plans. Keep SDK retries off.
The provider's existing same-request fallback and at most two web searches
remain within that request. Token use varies with the text.

At the first eligible registration issue an opaque random handle signed
into the source prerequisite, scoped to the account. Carry the same handle
through every re-registration. Keep a bounded, one-hour slot in the issuing
process. Reserve it synchronously before awaiting a provider. Share the
in-flight result only with an identical continuation. A hit needs the same
account, handle, digest of the allowed inputs and rules. Isolate this result
and lane from the ordinary words-only cache and other sources. A failed
attempt consumes the slot. A pause invalidates it. On a changed input after
dispatch, expired slot, eviction, restart or another process with no slot,
fall back locally. Never rebuild a funded slot from a client-supplied receipt.
Do not extend the hour on replay. A copied or missing handle cannot create
a fresh paid continuation. An entirely new registration without its
predecessor cannot reliably be linked by meaning. Require the caller to carry
the latest receipt to resume and the original for comparison. Test missing carry separately from an explicit
new question.

### Proof required before review

Use a stand-in and synthetic text only. Count both planner entries and
outbound attempts. Exercise ordinary and development accounts with and
without a source, unresolved and inaccessible inputs, invalid receipts,
before and after corrections, concurrent repeats, cache isolation, pause,
expiry, restart, no search, refusal and timeout. Check held matches, baseline
order with and without a reading receipt, changed targets, stale approvals,
fresh task accounting and permission with no matching baseline, two sources
sharing the same question and target with only one in the light lane,
attribution, all returned views, and canaries in every possible outbound
field and both recording paths. No live model run.

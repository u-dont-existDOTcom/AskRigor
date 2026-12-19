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
same rest of the screen follows the prerequisite. Point 4 remains with
the owner (Q546); there is no planner-continuation change.

The regression compares the ordinary and source registration's actual text
and structured next step across all styles, both plain-guidance settings,
both prerequisites, and with/without doubts and questions. Only named,
exact question-scope, reply, claim-reading, and pre-search replacements
are allowed. The source screen appears once, before the menu, with no
ordinary no-full-text screen; the guided stop and balanced go-on have
their own assertions.

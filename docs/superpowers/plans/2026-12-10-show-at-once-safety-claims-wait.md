# Findings show at once; a finding tied to a declared safety claim waits for the daily test

Owner answer 490a with part 2b (10 December 2026). 490a: switch on, with the next release, the setting that shows saved
findings on the Atlas at once (`ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled`, built 17 Nov, released switched off 21 Nov).
2b: "a finding the AI declares as a safety claim (safe or unsafe, for a use or a group) waits for the daily quick-answer
test, as every finding does today". The switch goes on only once this build is in a release; this build does not turn
it on.

## How a saved finding reaches the Atlas today (main `578cc6fd`)

1. The final check (`apps/research-mcp/src/research-finalization-gate.ts`) checks the findings card: each finding's
   `answer_quote` must show in the answer (`quoteLocator(displayedProse(draft))`, L4574; the locator at L6333). For a
   checked card (L4614) it works out the findings held apart as drawn from YouTube comments (owner answer 219b, L4640)
   and signs the card's digest, its bases and `held` in the finalization receipt (L5530, `held` at L5554). The answer's
   declared `safety_claims` (asked for at L3941) belong to the answer, not to the card's findings: nothing ties them.
2. The save (`apps/research-mcp/src/findings/service.ts`) verifies the receipt, reads `held` beside the bases (L314),
   leaves held findings out of the stored card (`withoutYouTubeData`, L332), queues the card and, for a free contributor
   whose notice is current, marks it `atlas_publish` (L411). It then starts the publisher without waiting (L422; the
   `SavedFindingsCard` it passes is at L76).
3. The publisher (`apps/research-mcp/src/atlas/publication.ts`, `AtlasCardPublisher.afterSave`, L612) withdraws the
   cards the save replaced, checks the card and plans each finding (`planCardPublication`, L525: YouTube-comment findings
   left out at L542, contact details, a card reference or a YouTube link held), and publishes the drafts.
   - **Setting off** (`showOnPages` false; `atlasShowSavedFindingsFromEnv`, `config.ts` L542, read in
     `findings/runtime.ts` L156): every published `unreviewed` finding is kept with `QUICK_ANSWER_TEST_WAITING` (L574,
     L648). It keeps its direct page and its place in the research lookup (`atlas/kept-review.ts` L14-18), and no list
     shows it (`atlas/page-data.ts`, `loadAtlasFindings`, L1228). The daily test's step 1 (`list_kept`, state
     `unreviewed`, that exact reason) finds it (`docs/atlas-quick-answer-test.md`).
   - **Setting on**: every `unreviewed` draft is published with `shownBy: "automatic_showing"` (L636-643), nothing is
     kept, and the finding shows at once, labelled "Not checked by supervisors yet".

## The design

1. **The tie, in the final check.** For each finding of a checked card, its `answer_quote` and each
   `safety_claims[].quote` are found in the answer with the same locator the card check uses. A finding is tied when
   its quote and any safety claim's quote cover at least one of the same characters of the answer: positions are
   compared within the same displayed block and the same normalised form (a link by its target, or by its text). Exact
   and the same in any language; no word decides it, and a finding's `kind` and `direction` are never read, so benefit
   and harm are treated alike. No new input and no tool-list change: the check already receives both quotes.
2. **When in doubt, it waits.** A finding counts as tied when its quote, or any safety claim's quote, is not found in
   the answer; when the card is checked without an answer (the check never does that today); when the call declares no
   `safety_claims` at all (asking for it is a note, so a check can pass without it; an empty list declares none); and
   when the two quotes are found in one block only in different forms, whose positions can't be compared.
3. **Signed.** The finalization receipt gains one claim, `sfy`: the tied findings' 1-based places on the checked card.
   It is signed on every checked card, an empty list included (`sfy=+`), so a receipt from before this build, which
   lacks it, can be told apart. Nothing else in the result changes: no new field, step or note.
4. **The save.** `safetyClaimFindingsFromReceipt` reads `sfy` beside `held`; the save maps the checked card's places to
   the stored card's finding numbers with `stored.kept`, as it maps the bases, and passes them to the publisher as
   `SavedFindingsCard.safetyClaimFindings` (`undefined` for a receipt without `sfy`). They are not stored with the card:
   the record format stays as it is.
5. **The publisher.** With `showOnPages` on, an `unreviewed` draft whose finding is tied is published without a route
   and kept with `QUICK_ANSWER_TEST_WAITING`, word for word, exactly as with the setting off; every other `unreviewed`
   draft shows at once as today. `safetyClaimFindings` undefined (an older receipt): every `unreviewed` draft of the card
   waits. With the setting off, nothing changes, with the same calls to the store. Held drafts, YouTube-comment
   findings, paid private, earlier-notice and set-aside cards, the person mark, `publish_cards`, the owner's review and
   Gemini are untouched. The daily test does not change.

## Tests

`tests/atlas-safety-claims-wait.test.ts`, with invented cards and fakes, through the real final check, receipts, save
and publisher: what ties and what doesn't (safety and harm claims, benefit and harm findings, a longer passage, an
unshown safety sentence, a missing declaration, a rejected card), what shows and what waits with the setting on and off
(the same store calls off), an older receipt, places that don't read, the mapping past a finding drawn from YouTube
comments, a correction, the receipt's size, and where nothing changes. Two existing tests that show findings at once
now save with a receipt that ties none (`tests/atlas-publication.test.ts`, `tests/atlas-pages.test.ts`).

## What is uncertain

- It relies on the AI declaring the claim in `safety_claims`, and on the finding quoting the same sentence. A finding
  that states safety in its own `claim` while quoting another sentence shows at once.
- A benefit finding whose sentence also says something is safe waits a day.
- The daily quick-answer test judges whether a finding says more than a quick answer. It is not a safety review. Its
  document says a finding the tester can't judge safe to show goes to the owner.
- A waiting finding still has its direct page and its place in the research lookup, as every waiting finding has today.
- `publish_cards`, the owner's own tool, shows at once what it publishes, as today.

## What is not done

- Switching the setting on: the owner's release step does it, in a release that contains this build, with his yes.
- The account page's words ("the Atlas publishes it as soon as it is saved", `atlas/account-features.ts`) and
  `review_research_contribution`'s and `manage_research_access`'s descriptions (in the frozen tool list): unchanged here;
  a sentence for the account page is proposed for the owner.
- `docs/tool-list-changes-waiting.md`: not edited (another draft edits its row 1, which will be only partly true once
  the setting is on).
- A safety review of findings; any change to the daily quick-answer test, the person mark or the owner's review; Gemini.
- A per-finding mark the AI sets (it would need a new input), holding every harm finding, a word list, a new reviewer.

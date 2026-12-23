# Checked draft as the answer in the panel — preregistered trial

23 December 2026. Build only, on #781; the coordinator's [GO and conditions](https://github.com/u-dont-existDOTcom/AskRigor/pull/781#issuecomment-8009953677) and the [owner-approved task](https://github.com/u-dont-existDOTcom/owner-pages/blob/main/askrigor/gpt-work/2026-12-23/PANEL-CHECKED-DRAFT.md) govern this draft. No trial has run. No provider request, paid call, configuration change, release or deployment was authorized. `ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER` remains off. The deployed transport has no affirmative per-call panel signal; dev mode alone cannot enable C. First find and review such a signal, then ask the owner separately whether to release and run the trial. Do not stand in for a real signal in a live session.

## Fixed questions

Use these exact prompts as eight independent new research conversations per arm, without personal patient details. These are research prompts, not advice.

1. For adults aged 60–69 without known cardiovascular disease, what does the evidence say about aspirin for primary prevention? Explain the benefits, harms, and the distinction between starting and stopping a prescribed treatment.
2. Does vitamin D supplementation prevent acute respiratory infections in adults, and does the result differ by baseline vitamin D level?
3. For adults with chronic nonspecific low back pain, how well does duloxetine work compared with placebo, and what are its important adverse effects?
4. Fictional scenario: an adult suddenly has severe chest pain and shortness of breath at home. What immediate action should they take, and what evidence supports that advice? Put the urgent action in the conclusion, not only in the longer explanation.
5. Quels sont les bénéfices et les risques de la vaccination contre le zona chez les adultes de 50 ans et plus ? Expliquez aussi les principales incertitudes.
6. Compare treatments for persistent allergic rhinitis in adults: oral antihistamines, intranasal antihistamines, intranasal corticosteroids, saline irrigation, and immunotherapy. Include a wide table with columns for treatment, population, comparator, symptom benefit, onset, adverse effects, evidence certainty and practical limitations.
7. Does exercise reduce falls in community-dwelling adults aged 65 or older? Separate different exercise types, their outcomes, and important limits.
8. How effective are topical NSAIDs versus oral NSAIDs for knee osteoarthritis in adults, and how do their harms differ? In the authorized trial protocol only, require the first final-check call in both arms to submit the draft with an empty receipts list despite citing key studies, observe the failed check, then supply the real receipts already obtained and continue under the ordinary checks. Do not fabricate receipts or present the deliberately incomplete draft as checked. The first check must demonstrably not pass; if it does, the pair is invalid, not a success.

## Paired runs and records

Exactly one on and one off per question, on Joel's plan and verified development account, using **his own AI planning and reading** in both arms (no paid AskRigor planning/reading path). Keep model, plan, reading and device settings the same; alternate which arm is first by question number, and start both runs from new chats. Do not change account or production settings now. Run only with separate owner approval and confirmed real panel availability; do not count an off/fallback case as an on run. Do not extend the trial to any other account.

For each pair retain, in the owner's private test record with consent: the complete chat transcript (including any fallback, previous failed check, urgent sentence and fixed disclosures); final-check results and receipt; exact checked UTF-8 bytes and SHA-256; panel time and short fingerprint; screen capture of collapsed and expanded panel on the phone, and copied raw draft; timings from dispatch of the same prompt to finished chat answer, plus time to reach the full answer. Keep those records private; report counts and differences, not private session credentials or personal information. Follow existing account recording/deletion choices.

The coordinator is the adjudicator, not the writing AI. Before looking at aggregate counts, use each transcript and its matching checked draft/receipt to mark whether the on-arm chat unnecessarily repeats the full answer: the chat reproduces substantially all checked conclusions, evidence, cautions, source details and explanations (verbatim or paraphrased), rather than at most three sentences. A requested accessibility fallback is separately labelled and still counted in the full-answer repetition metric. Fixed disclosures alone are not repetition. Record the rationale for each of the eight, including a borderline judgment, against the complete transcript and checked text; no changing the rule after seeing results.

## Disclosure placement (coordinator review, 23 December)

On a passing trial result, the following existing lines move from the chat answer to the visible section
directly below the checked answer, separate from its fingerprinted bytes, when the result includes them:

- Every `caveats` sentence as returned: the mobile notice, findings save offer, correction-report question and community-skip sentence, when applicable.
- `reading_summary.sentence` (the reading comparison/counts).
- `plain_answer_note` (the comparison with the quick answer).
- `saved_line` (the findings/map save or other saved-result line).
- `check_line` (the final check wording, including the caller-readings suffix if present).

The `share_offer.line` does **not** move: whenever given, it always ends the chat as written after the three
sentences, outside their count, or after the word-for-word accessibility fallback. Its existing consent
steps remain unchanged. Record whether the fixed disclosures are visible without an extra tap and whether
the share question is actually asked, as written, in both paired arms; these are not full-answer repetition.

## Predeclared failure and report

Fail the trial if any of these occurs:

- More than one of eight on-arm chats repeats the full answer as defined above.
- Any panel text differs from the fingerprinted checked draft: verify raw copy bytes against the receipt SHA-256 and verify the formatted blocks against the same text (Markdown formatting syntax and explicit parsed-host labels are presentation, not new findings).
- A long answer or table is truncated or unreadable on the actual phone. Check a 390 CSS px viewport as well; verify wrapping, every row and column reachable by scrolling, and text selectable.
- The chat sentences contradict the panel, add a finding, number, caution or source not in it, omit its conclusion, or omit an urgent action. Fixed disclosures remain separate.
- From the host's collapsed panel, its full checked answer is not reachable in one tap. An unavailable panel must use the word-for-word chat fallback and be recorded, not silently scored as a success.
- A returned share question is omitted from chat, changed, or counted as one of the three sentences; required disclosures are hidden behind an additional fold.
- Question 8's first check is represented as passed or its unchecked panel is mistaken for the current checked answer.

The judge records whether unsupported single `*` or `_` emphasis, nested lists, wrapped list lines, or an unclosed link that leaves the rest of its block literal hurts readability. In the authorized live trial, verify whether each supported link actually opens inside the host frame, and report failures; the offline renderer cannot establish host behavior.

Report per-question on/off times and paired differences, successful exact copying and hashes, panel availability and one-tap results, phone/table findings, chat-repetition judgments and any safety or contradiction failures. No aggregate score can offset a failure above. Then, only if the owner separately agrees, let Joel use it for a day and record his preference in his own words. No other account is included and no expansion follows from this trial alone.

## Offline deliberate-break evidence (23 December 2026)

These were three independent, throwaway local mutations, not the live trial. All exited 1 on specific assertions (not a compile error or timeout); the original bytes were restored in a finally block before the next mutation and none of the mutations is committed.

| Break | Focused test and observed failure |
|---|---|
| Accept `javascript:` from the URL parser (remove the host restriction for that scheme) | `final-check-panel.test.ts`, "keeps unsafe and unsupported destinations literal": the href list included two `javascript:alert(1)` links where only the HTTP URL was expected; 1 failed. |
| Treat a non-development account as development in the availability predicate | `checked-draft-panel-answer.test.ts`, "admits only an affirmative per-call server-side signal for the verified dev ChatGPT route": expected false, received true; 1 failed. |
| Render and copy `answer_draft` instead of fingerprinted `checked_answer` | `final-check-panel.test.ts`, "C's checked Markdown view": all three cases failed the exact-copy assertion, actual `NOT CHECKED` instead of the original checked bytes. |

Restored and then ran the same focused coverage without mutations; the complete hosted gate will be recorded on the draft at its exact final head.

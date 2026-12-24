# Checked draft as the answer in the panel — preregistered trial

23 December 2026. Build only, on #781; the coordinator's [GO and conditions](https://github.com/u-dont-existDOTcom/AskRigor/pull/781#issuecomment-8009953677) and the [owner-approved task](https://github.com/u-dont-existDOTcom/owner-pages/blob/main/askrigor/gpt-work/2026-12-23/PANEL-CHECKED-DRAFT.md) govern this draft. No trial has run. No provider request, paid call, configuration change, release or deployment was authorized. `ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER` remains off. The owner answered how to toggle it on 23 December 2026 ([coordinator's seven points](https://github.com/u-dont-existDOTcom/AskRigor/pull/783#issuecomment-8012425651)): the same account asks in chat to open or end its existing test window using `set_research_trial`. The server setting remains unset and off; only `trial` can admit an active window. Any verified development account can open its own window; the separately authorized live comparison below remains restricted to Joel's account. No per-call availability signal is required. Obtain separate owner approval before release and before conducting the trial.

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

Exactly one on and one off per question, on Joel's plan and verified development account, using **his own AI planning and reading** in both arms (no paid AskRigor planning/reading path). Keep model, plan, reading and device settings the same; alternate which arm is first by question number, and start both runs from new chats. The on arm first opens the existing window on that account via `manage_research_access`, action `set_research_trial`, with `later_inputs.researchTrial` giving all window switches, including `panelAnswer: true` and up to 120 whole minutes. Record the returned UTC end time and the state of all switches. End the window with 0 minutes before the off arm; the off arm runs with no window, not a window with its panel bit false. Record its end time as none, confirming the no-window result. For each run, record the time of each final check; discard a run if any on-arm check is outside the returned window (including close or restart) or any off-arm check is in a window. Repeat neither as an unrecorded substitute. If the two arms cannot hold the planned own-AI conditions with no window in the off arm, stop and ask before the live trial; do not accidentally run a paid planning or reading path. Do not change account or production settings now. Run only with separate owner approval; record host panel availability as an outcome, not as a server predicate. Do not count an off/fallback case as an on success. Do not extend the trial to any other account.

For each pair retain, in the owner's private test record with consent: the complete chat transcript (including any fallback, previous failed check, urgent sentence and fixed disclosures); final-check results and receipt; exact checked UTF-8 bytes and SHA-256; panel time and short fingerprint; screen capture of collapsed and expanded panel on the phone, and copied raw draft; timings from dispatch of the same prompt to finished chat answer, plus time to reach the full answer. Keep those records private; report counts and differences, not private session credentials or personal information. Follow existing account recording/deletion choices: the window itself is never persisted, but its opening/ending tool calls and results may remain in the account’s enabled full call log and research record, both default on for development accounts. Those copies do not restore the window.

The coordinator is the adjudicator, not the writing AI. Before looking at aggregate counts, use each transcript and its matching checked draft/receipt to mark whether the on-arm chat unnecessarily repeats the full answer: the chat reproduces substantially all checked conclusions, evidence, cautions, source details and explanations (verbatim or paraphrased), rather than at most three sentences. A requested accessibility fallback is separately labelled and still counted in the full-answer repetition metric. Fixed disclosures alone are not repetition. Record the rationale for each of the eight, including a borderline judgment, against the complete transcript and checked text; no changing the rule after seeing results.

## Disclosure placement (coordinator review, 23 December)

On a passing trial result, the following existing lines move from the chat answer to the visible section
directly below the checked answer, separate from its fingerprinted bytes, when the result includes them:

- Every non-consent `caveats` sentence as returned, including the mobile notice and community-skip sentence, when applicable.
- `reading_summary.sentence` (the reading comparison/counts).
- `plain_answer_note` (the comparison with the quick answer).
- Run provenance (protocol versions, server build and reported model, reasoning and runner details; missing and rejected details are distinguished). It belongs in neither the chat nor the checked draft and prompts no additional check.
- `saved_line` (the findings/map save or other saved-result line).
- `check_line` (the final check wording, including the caller-readings suffix if present).

The findings save offer (including the combined map offer), correction-report question and
`share_offer.line` do **not** move: ask each returned consent line as written, translated when the answer is not in English, at the end of the chat
after the three sentences, outside their count, or after the word-for-word accessibility fallback.
Show the proposed correction bug report from the checked draft and its preventing or missing rule in
chat before its question, outside that count. The share question, when present, comes last. These
questions do not appear in the panel disclosure or folded limits list. Existing consent steps remain
unchanged. Record whether the fixed disclosures are visible without an extra tap and whether each
returned consent line is actually asked, as written and translated when necessary, in both paired arms; these are not full-answer repetition.

The fixed lines rendered by the panel remain in English even under a checked draft in another language;
the ordinary off-arm chat translates those lines into the answer's language. The coordinator accepts this
difference for this trial only. For question 5 (French), the judge records the actual languages of the
checked draft, fixed lines and consent questions in both arms, and whether the English lines impair comprehension or use. The chat consent questions retain the ordinary translation instruction, not the panel's fixed-English exception.
Do not translate the checked bytes or change these fixed lines to make the pair look more alike.

An unchecked trial state takes precedence over a passing intermediate finalization status while full research is pending: neither the panel nor its result guidance presents the provisional draft as checked. Finish the remaining work and check again, even if the draft is unchanged, to obtain the receipt before presenting it as checked. The panel preserves a stopped check's stated reason alongside the unchecked warning. If the only limit is the correction-report offer, the passing line does not count zero limits.

## Predeclared failure and report

Fail the trial if any of these occurs:

- More than one of eight on-arm chats repeats the full answer as defined above.
- Any panel text differs from the fingerprinted checked draft: verify raw copy bytes against the receipt SHA-256 and verify the formatted blocks against the same text (Markdown formatting syntax and explicit parsed-host labels are presentation, not new findings).
- A long answer or table is truncated or unreadable on the actual phone. Check a 390 CSS px viewport as well; verify wrapping, every row and column reachable by scrolling, and text selectable.
- The chat sentences contradict the panel, add a finding, number, caution or source not in it, omit its conclusion, or omit an urgent action. Fixed disclosures remain separate.
- From the host's collapsed panel, its full checked answer is not reachable in one tap. An unavailable panel must use the word-for-word chat fallback and be recorded, not silently scored as a success.
- A returned consent line is omitted from chat, changed, or counted as one of the three sentences; the proposed correction report is not shown first in chat; or required disclosures are hidden behind an additional fold.
- Question 8's first check is represented as passed or its unchecked panel is mistaken for the current checked answer.

The judge records whether unsupported single `*` or `_` emphasis, bare addresses that are not clickable, nested or wrapped list lines that end their list, or an unclosed link that leaves the rest of its block literal hurts readability. Ordinary less-than signs and tag-like text stay literal; later supported links and bold still format. A link inside bold uses the same closing scanner as other bold text. ASCII Markdown escapes are removed from addresses before validating them; unsafe schemes or remaining backslashes stay literal. In the authorized live trial, verify whether each supported link actually opens inside the host frame, and report failures; the offline renderer cannot establish host behavior.

Report per-question on/off times and paired differences, successful exact copying and hashes, panel availability and one-tap results, phone/table findings, chat-repetition judgments and any safety or contradiction failures. No aggregate score can offset a failure above. The later “use it for a day” stage does not fit the two-hour maximum of one test window; how to run that stage is a separate later owner question. Do not run it under this plan. No other account is included and no expansion follows from this trial alone.

## Offline deliberate-break evidence (24 December 2026)

Reran the three pre-existing breaks and eight review-specific breaks independently against the code round at `23dd38753` (the next commit is documentation only). All eleven throwaway local mutations exited 1 on specific assertions (not a compile error or timeout); the original bytes were restored in a finally block after each, and none is committed. The Markdown exact-copy group now has five cases, not three.

| Break | Focused test and observed failure |
|---|---|
| Restore the pre-review less-than and bold scanners | `final-check-panel.test.ts`, ordinary less-than and links inside bold: missing expected hrefs, and no href for the bold link with asterisks in its address; 2 failed. |
| Restore the pre-unescape address parser | Same file, escaped destinations and unsafe/unsupported destinations: href lists differed from the expected normalized safe addresses; 2 failed. |
| Restore pre-review registration result guidance for unfinished full research | Same file, unfinished full research: the unchecked wire result wrongly retained `checked_answer`; 1 failed. |
| Let passing finalization status override unchecked panel state | Same unfinished-research test: the renderer showed “Figures in the checked draft”; 1 failed. |
| Restore the stopped-check generic-only banner | Same file, stopped check: expected warning and stopped reason together, received a list missing the reason; 1 failed. |
| Restore the zero-limit check-line clause | Same file, correction-only result: the registered check line differed from the expected no-count line; 1 failed. |
| Remove save/correction translation instruction from the registered guidance | Same file, French consent case: expected “as written, translated when the answer is not in English” guidance, absent; 1 failed. |
| Remove share translation instruction from the registered guidance | Same French test: expected “as written (in the answer's language when the answer is not in English)”, absent; 1 failed. |
| Accept `javascript:` from the URL parser | Same file, unsafe/unsupported destinations: the href list included `javascript:alert(1)` where only the HTTP URL was expected; 1 failed. |
| Treat a non-development account as development in the account-window gate | `checked-draft-panel-answer.test.ts`, “admits only an active window for the verified dev ChatGPT route”: expected false, received true; 1 failed. |
| Render and copy `answer_draft` instead of fingerprinted `checked_answer` | `final-check-panel.test.ts`, “C's checked Markdown view”: all five cases failed the exact-copy assertion, actual `NOT CHECKED` instead of the original checked bytes. |

Restored the source after each independent break; the restored affected tests and complete hosted gate will be recorded on the draft at the exact final head.

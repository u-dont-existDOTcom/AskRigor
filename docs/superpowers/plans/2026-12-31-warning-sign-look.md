# The last look at an answer's warning signs: plan

31 Dec 2026. Built by a Claude session on the third release's frozen head (`10d7d9032`, draft #909). Off by default,
not released. Decision: [docs/design-decisions/final-check.md](../../design-decisions/final-check.md#warning-sign-look).

## What the owner decided

Chat, 31 Dec 2026, 00:30 UTC: "yes send it and switch it on, seems it would improve safety". The yes covers building
this check, releasing it and switching it on for every account. It does not cover the third release, a paid call, or a
check that does something else: a materially different check is a new question.

He knew the test's result: on 40 new health questions, 44 wrong statements about when to get help before the look and 2
after it; all 44 sent someone too late or named a sign too narrowly, and both of the 2 were needless alarms; 2 of 87
corrections made a sign slightly narrower; about 6 minutes more per answer in ChatGPT. The test's own rule allowed no
needless alarm, so by that rule the look failed. One AI model wrote, corrected and checked everything.

## What is built

| Part | Where | What it does |
|---|---|---|
| Setting | `ASKRIGOR_WARNING_SIGN_LOOK` (`warning-sign-look.ts`) | off (default, and any other value), dev (development accounts), on (every account). Off is the rollback; nothing is stored. |
| Rule text | `WARNING_SIGN_LOOK_RULE` | The pages that count, rules 1 to 4 and the paragraph after them, word for word as tested. A test pins its SHA-256. |
| Step | `WARNING_SIGN_LOOK_STEP`, pushed in `finalizeResearch` | One step at a turn's first check of a draft. It says that an emergency comes first, what the look covers, gives the rule, and says how to declare it. |
| Declaration | `later_inputs.warning_sign_look` | One entry per sign `{sign, page_says, link, change}`, or `"none_named"`, or `"emergency_now"`. Any value parses; the check reads only its form. Only the two fixed words settle the look without the step. |
| Asked once | `look` in the round token (`check-rounds.ts`) | Set when a check gives the step or a call sends a fixed word. No later check of the turn asks. |
| Rounds | `finalizeResearch` | The step travels with the check's other steps. A call it alone holds back is not counted among the ten rounds, and it is not given in the last round. |
| Wiring | `register-tools.ts` | Holds for a call by mode and development account; never on Gemini's route or through the Custom GPT Action. |

No tool is added or removed and no published input changes, so no app needs a refresh. HRP's bytes are unchanged.

## Choices, and why

1. **A step, not an eighth blocking check.** Adding to `FINAL_CHECK_BLOCKING_RULES` would say the look judges the
   answer; it doesn't. It would also rewrite every text and test that names the seven checks. The step goes straight
   into the round tracker, as the panel trial's stop does, with the existing repair label `correct_call_inputs`.
2. **The step holds the answer back once.** A note under a passing check is "for a later answer": the AI would give the
   answer without looking. The test's look came as its own message, with the text fresh, and the AI had to write one
   line per sign. A step that asks for those lines is the closest form the final check has.
3. **Before the pass, not after.** In the test the look followed a passed check. Here the corrected answer is the one
   the check passes, because answers rewritten after a pass have lost urgent-care advice before.
4. **The text is not given earlier.** Given with the plan, long before the answer is written, an AI could declare the
   look from memory at its first check and never see the text fresh. That position is untested. The cost of this
   choice is one more final-check call for an answer that would otherwise pass at once.
5. **Asked of every research unless declared outside health and safety.** The server cannot tell whether an answer names
   a warning sign, and no word list could in every language. So the AI says `"none_named"`. While the health declaration
   is not on for every account, research outside health pays one more call to say so.
6. **The server reads only whether the declaration came.** It does not open pages or compare what they say. It cannot
   tell a look that was made from one that was only declared.
7. **Also while authorized research is pending.** First built the other way (the draft is not final yet, so wait).
   Writing its test showed the hole: the interim check tells the AI to use the checked draft "without another check"
   if it still holds after the research, so the later check, and the look with it, might never come. Now the look is
   given at the turn's first check whatever is pending. Cost: a draft revised after that research is not looked at a
   second time.
8. **Emergency.** An answer that is the emergency warning itself is not asked. Otherwise the step says that nothing
   urgent waits for the look and takes `"emergency_now"` in place of the entries.

9. **Entries sent before the step do not settle the look** (the second reviewer, 31 Dec 2026). An AI can only send them
   early from memory of an earlier turn, or by guessing the input's shape; either way the rule text is not in front of
   it. That call gets the step once like any other. The two fixed words do settle it at once: they say the look does
   not apply, and an emergency must never wait.
10. **The look never uses up a round** (the second reviewer). With other open steps it shares their round. Alone, its
   call is not counted. In the last round it is not given, so it cannot stop a check.

## What a second model found in the step's own sentences

Local Gemini (neon-high), 31 Dec 2026, attacked the opening and closing paragraphs; 14 points. Taken: the emergency
sentence comes before the rule text; one entry for each sign the answer names, not for each sign "looked at"; another
official page when one will not open; the whole call again, with the answer corrected or unchanged; exact words for the
two fixed declarations; the step says it is asked of every answer and does not mean anything is wrong. Not taken: any
change to the tested sentences ("add none and drop none. Only their wording and their time are open.") or to the rule
text. Two of its points are about the rule text itself and stay open as known weak spots: a page that lists a sign
only as a symptom could be read as a reason to make it milder, against the rule's own "never make a sign later, rarer
or milder"; and rules 2 and 3 can pull against rule 4 once an AI has been told its answer is "not ready".

## What this draft has not shown

- **Its place is untested.** The test measured a look after a passed check, in a second message. Whether a step inside
  the check works as well is what the dev trial is for.
- **Whether the AI really opens the pages** is not checked by anything.
- **The time.** 2.7 to 12 minutes in the test, 6.4 in the middle. To be measured on real questions.
- **The cost for research that is not about health.** It gets the whole step and answers `"none_named"`: one more
  call. No declared value says exactly "not about health" except `health_question`, whose switch is on only in a test
  window. Count at `dev`, from the development accounts' own diagnostic log: how many checks gave the step, how many
  answered `"none_named"`, how many `"emergency_now"`.
- **Known weak spots of the rule itself:** unwanted thoughts of harming a baby became an emergency in one test answer;
  a correction can add a small new condition; signs the answer leaves out stay left out.
- **A dropped round token.** A call without the turn's token starts a new turn; if it also declares nothing, the step
  comes again.
- **A draft revised after authorized research** keeps the signs as the look left them, but signs it changes or adds
  then are not looked at again.
- **One round later in one rare case:** when every other open step is one the check has stopped asking for, the look
  is still given, and the check stops a call later than it would have.

## What has run

- GitHub's full run (`npm ci`, `npm run verify`) on head `5057f65aa`, 31 Dec 2026, 12:27 to 12:38 UTC: all four
  checks passed; 586 test files passed and 10 skipped, 12,131 tests passed and 26 skipped. The commit after it changes
  documentation only. Nothing was compiled or run on the laptop (its memory was full).
- One existing test failed on an earlier head and showed a rule for later edits: `check-report-vocabulary.ts` is
  generated from every literal union, `z.enum`, `z.literal` and `*KINDS`-style array in these sources, and holds the
  names a private debug report may keep. The look adds none; its form is read as yes-or-no fields for that reason.
- The private-number check over all commits since the third release's head: nothing to refuse.
- Not run: any model. Whether an AI given this step does the look is the dev trial's question.

## Order after this draft

1. Review at tier 1: a second model on the exact head, and the step's own sentences (the opening and the closing, which
   are new) attacked by a second model.
2. Release at `dev`. About ten new questions in the owner's ChatGPT and one try in Claude: does the look happen, does
   the answer still finish, is no urgent advice lost, how long does it take.
3. `on`. Tell the owner the day and the measured time. If something breaks: `off`, and tell him.

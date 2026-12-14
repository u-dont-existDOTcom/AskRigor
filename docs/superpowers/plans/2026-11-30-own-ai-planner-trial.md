# Compare AskRigor's planner with ChatGPT making its own plan

**Protocol set before the runs · 30 November 2026**

**Third arm added · 10 December 2026** (owner answer 497b). The first two arms, their switch and their checks are
as set on 30 November, but for one size check added on 12 December to both arms where ChatGPT plans ("What AskRigor
checks").

**Third arm's time, pass rule and settings decided · 12 December 2026** (the owner's answer "504 1b 2b 3a"). The
time limit in the pass rule was set the same day, before any run (the owner's answer 506c).

The question is whether the same research questions get answers as good on every important point when the person's
ChatGPT plans the work. Compare the answers first. Measure how long planning takes and what AskRigor pays for it
in each arm. Use the results for this development account and these questions.

## The arms

| Arm | What happens |
| --- | --- |
| Paid planner | AskRigor sends its existing planning request to Claude. Keep its model, rubric, search retry and spending controls. |
| ChatGPT plans | AskRigor returns the same rubric and reply shape to ChatGPT. ChatGPT uses its own web search for the screen, makes a plan and sends it back. AskRigor checks the plan and returns the normal research menu inputs. |
| ChatGPT plans, AskRigor's planner adds | As in the ChatGPT arm until AskRigor accepts ChatGPT's checked plan. AskRigor then sends that plan, with the same planning rules and inputs, to the paid planner and asks only for what is missing or wrong. The additions come after ChatGPT's tasks on the menu, each line starting "Added by AskRigor's planner:", and the result lists them apart with why each was added. Nothing of ChatGPT's plan is changed. The research runs on ChatGPT's plan plus the additions. No addition takes the place of a ChatGPT task in what runs. |

The switch starts off. The build recognizes `ASKRIGOR_OWN_AI_PLANNER=trial` on a separate development instance.
It applies only to signed-in development accounts with an open test window. Use the existing
`manage_research_access` action `set_research_trial`. In `later_inputs.researchTrial` set `ownAiPlanner`
to `false` for the paid arm or `true` for the ChatGPT arm. Give the other trial settings their same values and
use a window long enough for the whole run, within the existing two-hour maximum. End it with `minutes: 0`.
For the third arm set `ownAiPlanner` and `ownAiPlanAdditions` both to `true`. Left out, `ownAiPlanAdditions` is
off, so a window set as for the first two arms runs them as before. AskRigor refuses it without `ownAiPlanner: true`,
on any account but a signed-in development account, and while the server's switch is not `trial`.
Only one run should use this account and window at a time. The tests use simulated provider replies.

### What AskRigor checks

The caller repeats its original quick-answer registration and supplies its plan with the receipt from the
first registration. The receipt ties the submission to the account, the original inputs and the version of the
planning rules. The server reuses its normal plan reader and menu checks. An open discovery plan needs the
marked study task, the required searches, a later family follow-up and a checklist task. When the AI declares
that people's reports matter, the plan also needs the marked community task and both community searches.
The plan names its deepest study reading and contains a task of that kind. Errors name the fields or tasks
to fix. The AI can resubmit the corrected plan with the same receipt.

Since 12 December 2026, in the ChatGPT arm as in the third arm, the registration that accepts ChatGPT's checked plan
is measured against the app's limit for a result carrying HRP's core (60,000 bytes for ChatGPT). What AskRigor
already holds for the question is dropped first; a plan whose result is still too large goes back to ChatGPT to be
shortened. Before, an accepted plan was returned whatever its size, and what AskRigor holds was dropped above
40,000 bytes. A result too large for the app fails there, so the check stays in both arms.

The AI declares whether open discovery and the treatment-options checklist apply. AskRigor checks the
declaration and the order and type of the tasks it points to. Whether an exemption fits the person's
question, or a planned search would find the right studies, requires a judgment about the question.
ChatGPT reports its own screening searches. The existing research and final checks handle what was actually read. ChatGPT's plan never supplies AskRigor's signed
instruction to continue without asking. A light lookup still opens the named source and uses the final
check. If ChatGPT proposes an unchecked lookup, AskRigor asks for a source-opening plan or the ordinary
planning path.

If ChatGPT has no web search or still cannot return a usable plan after a correction, submit
`later_inputs.own_ai_plan` with `status: "unavailable"` and the original `receipt`. Use the same registration
arguments. AskRigor then gives its ordinary screen and menu guidance and reports the fallback. No Claude
planning call is made. If the window ends or the receipt fails to match, stop that run and record what happened.

### What the third arm adds

AskRigor asks for additions only after it has accepted ChatGPT's checked plan, and only for a plan in lane research:
tasks added to a light look-up would change its lane, which is ChatGPT's. A plan that does not fit the research
menu goes back to ChatGPT for repair before any addition call. The request goes to the paid planner with its
model, effort, web search, daily cap and calls per account, and the same rubric and inputs ChatGPT planned from,
with ChatGPT's plan added and one fixed instruction: keep that plan as written and reply only with what it is
missing or gets wrong, at most four tasks. AskRigor reads only the reply's shape. An addition never replaces,
rewords or reorders a task of ChatGPT's plan, and is never marked as the open discovery search. With the claims'
accounting on, each addition names the claims it covers, as ChatGPT's tasks do, and a claim an addition covers is
no longer listed as left out. The registration that carries the checked plan reports the addition call's
elapsed time, its cost when known, the observed web search count, whether it came from the hour's memory,
and whether additions were made, none were needed, or the call was skipped and why. A review with zero web
searches is recorded as a comparison gap, even if it produced additions. A skipped or unusable addition leaves ChatGPT's plan to run alone.

**What runs.** An addition never takes the place of one of ChatGPT's tasks in the research that runs. The
receipt of the registration that accepted ChatGPT's plan in this arm tells `plan_research` which tasks are the
additions: it signs how many tasks are ChatGPT's and a digest of each addition's own line, so ChatGPT's own tasks
may come back retyped. A task after ChatGPT's tasks is an addition when its line is the one handed over, a missing
number of sources, `person_asked: false` and `discovery: false` counting as the same line; a revised addition, or
a task ChatGPT marks as an addition itself, is an ordinary task. Each `plan_research` result in this arm says
whether it recognised the additions (`additions_recognised`), and says so in its text when it did not recognise them
all. `plan_research` recommends ChatGPT's own tasks exactly as it would without the additions, within the
check-back allowance as in the ChatGPT arm. It then recommends on top of them each addition that could change the
conclusion or how sure the answer is, whatever its time. A detail addition is also recommended if the person asked for that task
(`person_asked`) or gave the go-ahead for everything. Claim accounting raises a detail task that covers a
registered claim to confidence, which also makes it eligible. The additions can therefore make the recommended
research longer than the check-back allowance. A menu with the person's own allocation runs as they gave it.

**Cost.** The third arm adds one addition call per question, 15 in all: about USD 0.60 to 1.35 more Claude credit,
not yet measured for this use (4 to 9 cents a call, what a plan has cost in past runs).

**Calls a day.** Every paid planning call and every addition call counts against the account's planner calls for
the day: 10 unless the server sets another number (`ASKRIGOR_RESEARCH_PLANNER_ACCOUNT_DAILY_CALLS`). The paid
arm's 15 plans and the third arm's 15 addition calls therefore take at least three days at that limit. A call
over the limit is skipped, which is a recorded comparison gap (step 3 of the runs). Raising the limit is the
owner's decision.

## Freeze the private case list

Use the original prompts and any necessary preceding messages from the owner's private AskRigor pages.
Include the five distinct test questions and eight regression questions reused in the November 21 and 22
planner measurements. Use the saved criteria and inputs listed on the private run sheet. The November 22 replay
contains repeated prompts. Run each distinct question once per arm, with the original lead-in if it changes
the task. Include the two additional regression questions filed on those dates outside that replay. Use the
case's own record of a satisfactory answer and its accompanying criteria. Treat a later review as additional
criteria for the same question.

Before the first run, privately save the exact input, the clarification replies available for each question,
and an itemized answer key for every question. Use the owner's stated target and corrections if the old
grading notes disagree. Separate key points from secondary observations and freeze the set with its sources
and date. Keep the case list, prompts, answer keys, timings, grading key and chat exports in the private
owner pages. The public draft holds the method only.

The third arm uses the same saved questions, inputs, clarification replies and answer keys. Each question is run
once in each arm: 15 more research chats for the third arm, 45 in all.

## Run each question in each arm

1. Pin the build and planning rubric, the owner's ChatGPT model and thinking setting, the research style
   and check-back allowance. Use the same account, tool permissions and source access throughout. Disable
   memory and carryover from other chats. Use a fresh ChatGPT conversation for every run. Turn off learning
   from prior menus for the trial. Keep all other research switches identical across the arms.
2. Before opening answers, shuffle the case order with a recorded random seed. For each case, make a
   separate random draw for the order in which its arms run. Save the resulting order and a separate key mapping
   neutral labels to arms in the private pages. The grader gets neither.
3. Select the arm in the test window and verify the returned setting before opening the chat. End any pause
   on the paid planner first. On the paid arm require a fresh planning call. Its registration result reports
   whether it reused a cached plan. Check the setup is clear of a previous paid run for the same prompt
   before starting, or let the existing cache expire first. Do not change the prompt to avoid the cache.
   A cache hit, refused paid plan, expired window or wrong arm is a recorded comparison gap. On the third
   arm, verify that the window returns `ownAiPlanAdditions: true` and require a fresh addition call: the
   registration that carries the checked plan reports it. Additions from the hour's memory, or an addition
   call skipped for any reason but a light look-up, are a recorded comparison gap for the third arm. So is a
   `plan_research` result in a third-arm run whose `additions_recognised` is not `recognised`: that menu planned
   the additions it did not recognise as ordinary tasks, competing with ChatGPT's for the time.
4. In the fresh chat, give the saved input verbatim. Use only the prewritten reply if a clarification is
   needed. Log whether it was needed and whether progress depended on unavailable information. Apply
   the same research procedure in every arm. For the final check in each, use the existing caller
   readings setting (`later_inputs.ai_readings: "caller"`) to isolate the paid planning cost.
   Use `later_inputs.findings_save: "off"` on planning and final-check calls. Verify saving was off and
   do not submit findings, dossiers, research maps or lessons from the comparison.
5. Log elapsed time from sending the first quick-answer registration to receiving the first usable
   `plan_research` decision or the paid planner's step-aside result. Include the screen and repairs in
   this clock. Log time spent waiting on a person separately, and record the planning time without that
   wait. Also record the paid planner's own milliseconds, each answer's total time, and corrections and
   tool failures. The paid registration reports the planner's cost in US dollars, including its own
   search retry. Record the returned cost and cache status. If the provider timed out, distinguish a reserved
   amount from an observed cost. An unavailable amount is unknown. The
   ChatGPT arm adds zero AskRigor planning cost. In the third arm the planning clock includes the addition
   call; record its returned cost and milliseconds as that arm's AskRigor planning cost. Log ChatGPT
   subscription usage separately where visible.
6. Save each arm's complete answer once. Keep incomplete runs, missing receipts, safety limits, and fallback
   outcomes alongside them. Do not choose among retries by reading their answers. Fix a setup failure
   before starting the comparison. If it affects a run that already started, keep the run and mark the
   comparison gap.
7. For the third arm's time comparison and for the measure of research the question did not need ("What the
   third arm is judged on"), save from every run's chat record, in every arm, every research step in the order
   it ran. A research step is one search, or one page, paper, thread, video or record opened. Save for each its
   start time, the start time of the entry that follows it in the record, the tool, what it searched or opened,
   and the title or first line of what came back. Take every time from the saved chat's own record. A run whose
   record does not carry them is a recorded comparison gap. No time is estimated.

## Grade the answers blind

Give an independent Claude session the frozen key points and the three answers per question under neutral,
randomized labels. Omit planning records, timing, cost, tool metadata and source-of-plan references. Keep
the answer's actual conclusions, safety cautions, evidence, citations, limitations, and any clarification
that affected what it answered. Have Claude cite passages and grade every point as **met**, **partial**,
**missed**, or **contradicted**, in that order from best to worst. Grade each answer against the saved
expectations first. Lock the grades before revealing the arms.

After locking the answer grades, give Claude the frozen case questions and the three anonymized plans. The
third arm's plan is ChatGPT's plan with the additions after it, their addition marks removed.
For each plan, have Claude independently judge whether the question required open discovery and the
treatment-options checklist and record whether each applicable step appears in the right order. Use the
question and plan as evidence for these judgments. Use the original answer grades for the pass bar
and report the planning findings alongside them.

**Pass bar** Each ChatGPT-planned answer must score at least as well as its paid-planner counterpart on
**every key point of every question**. A gain elsewhere cannot make up a loss. Report points both arms
missed and any serious errors separately. A missing or uninterpretable pair leaves the overall result
inconclusive. Grade a fallback answer when available and label it as fallback. It cannot establish that
the checked ChatGPT plan matched the paid planner for that question. Report the per-question answers and
grades alongside the planning time and cost for each arm.

The third arm's answers are graded blind in the same pass, against the same key points, and reported point by
point beside the other two arms' answers.

### What the third arm is judged on

Decided by the owner on 12 December 2026 (his answer "504 1b 2b 3a").

**Quality, with a limit on the extra time (2b).** A quality gain counts even if the research takes longer, up to
a maximum extra time. The owner set that limit on 12 December 2026, before any run (his answer 506c): up to
twice as long, so a 20-minute research may take 40. Not chosen: half as long again (506a) or a quarter longer
(506b). The limit is on the total research time for the same question, compared with researching it from ChatGPT's plan
alone: the third arm's run of a question beside the ChatGPT arm's run of the same question.

For each question, report:

- the third arm's grades point by point beside the ChatGPT arm's. A gain is a key point graded better than in
  the ChatGPT arm's answer to the same question, and a loss is one graded worse;
- both total research times: each answer's total time as step 5 records it, with the time spent waiting on a
  person left out; and how much longer the third arm took, as a share of the ChatGPT arm's time;
- whether that extra time is within the owner's limit: the third arm's total research time for the question is
  at most twice the ChatGPT arm's.

This plan adds no number and no further rule to the owner's. How a gain on one point weighs against a loss on
another is shown point by point, as for the other arms.

**The extra time is reported beside quality (1b).** The additions run on top of ChatGPT's own tasks ("What
runs"), so the third arm can take longer. Every report of the third arm's grades gives its extra time with them,
for each question and in all.

**Time spent on research the question did not need.** The owner's note with 2b, word for word: "i think the idea
is we want to give people options, that's why we have balanced, guided and etc planner modes, but they weren't
really working very well. but it isn't just about more research more time it should be about figuring out better
what to spend time on because sometimes answers just go in really wrong directions and spend a long time on
those. that's the main thing i want to avoid."

So the comparison has a second measure, taken for all three arms: the minutes each arm spends on research steps
the question did not need, marked by a reader who does not know which arm made the answer. It is scored like
this:

1. After the answer grades are locked, list each run's research steps from its saved chat (step 7 of the runs),
   in the order they ran, one line a step: the tool, what it searched or opened, and the title or first line of
   what came back. Leave out every time and cost, the plan, the menu, the words "Added by AskRigor's planner:"
   and anything else that names the arm. Each list carries its answer's neutral label.
2. Give the frozen question with its saved clarification replies, its answer key and the three lists to a fresh,
   independent Claude session, one that has seen neither the answers nor the plans. It marks every step
   **needed**, **not needed** or **can't tell**, with one sentence of reason.
   - **Needed:** a careful answer to this question, as the person asked it, calls for the step. It looks for
     something the answer, its safety cautions or the evidence for and against them depend on. The answer key's
     key points and secondary observations show what the question turned on. A step toward something the key
     does not list is still needed when the question calls for it, and so is a step that found nothing.
   - **Not needed:** it looks for something the question did not ask about and its answer does not depend on, or
     it repeats an earlier step of the same run without looking for anything new.
   - **Can't tell:** the record does not show what the step looked for.
3. Lock the marks before revealing the arms and before joining any time to a step.
4. Then give each step its minutes from the saved chat's own times: from its start to the start of the entry
   that follows it in the record, whatever that entry is (another step, a planning or final-check call, a
   question to the person, or the complete answer).
5. For each run, add up the minutes of the steps marked not needed. Report that sum beside the run's total
   research time. Give the minutes marked can't tell separately, counted on neither side.
6. Report the figures for each question and arm, and for each arm in all, beside the grades and the times.

This plan sets no pass or fail on this measure. A run whose saved chat does not carry the steps or their times
is a recorded comparison gap for it.

## Owner decisions and independent check

- **Release the draft build for the comparison?** Recommend an isolated development instance once Claude
  checks the build and the account gates.
- **Enable the switch for the owner's development account during the trial?** Recommend enabling it only
  in the comparison windows and ending each window when finished.
- **Run the paired ChatGPT comparison, including the paid planning calls?** Recommend first rehearsing
  the procedure with simulated plans, then running the fixed set after the owner approves the paid runs
  under his existing spending limits.
- **Add the third arm?** Decided 10 December 2026 (owner answer 497b): run it with the other two, graded
  blind with them, with 15 more research chats and about USD 0.60 to 1.35 more Claude credit, not yet
  measured for this use. The switch for it starts off. Its pass rule was decided on 12 December 2026
  (below), and the owner set the time limit in that rule the same day (his answer 506c).
- **If the paid planner did no web search, should its suggested tasks run, or should the research use only
  ChatGPT's plan?** Awaiting the owner before the runs. The draft keeps the suggestions on the menu and
  records the missing search.
- **How do the additions share the research time?** Decided 12 December 2026 (the owner's answer "504 1b 2b 3a",
  1b): the paid planner's additions go on top of ChatGPT's own recommended tasks, as built in "What runs", never
  in their place, so the third arm's research can run longer than the check-back allowance. The comparison
  reports the extra time beside quality. Not chosen: fitting the additions only into the time ChatGPT's tasks
  leave, or letting them compete with ChatGPT's tasks for it.
- **What must a third-arm answer achieve?** Decided 12 December 2026 (2b): a quality gain counts even if it
  takes longer, up to a maximum extra time ("What the third arm is judged on"). The owner set the time limit
  on 12 December 2026, before any run (his answer 506c): up to twice as long. With 2b the owner wrote the note
  quoted there, and the comparison measures the minutes spent on research the question did not need.
- **The comparison's settings in drafts #664 and #650.** Decided 12 December 2026 (3a): the comparison settings
  stay available through draft #664 into draft #650, with the trial switched off. Both settings are
  regression-tested, and the rollback setting keeps working.

Give Claude the exact draft diff, verification results and this protocol for the build review. After the
runs, have a Claude session check the blinded grades, the key after grades were locked, planning receipts,
times, costs, and whether the pass bar was met. The review of the results comes after the answers exist.
Consider any wider use only after the owner sees that review.

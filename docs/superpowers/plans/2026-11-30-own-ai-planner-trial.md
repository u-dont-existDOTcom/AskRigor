# Compare AskRigor's planner with ChatGPT making its own plan

**Protocol set before the runs · 30 November 2026**

The question is whether the same research questions get answers as good on every important point when the person's
ChatGPT plans the work. Compare the answers first. Measure how long planning takes and what AskRigor pays for it
in both arms. Use the results for this development account and these questions.

## The two arms

| Arm | What happens |
| --- | --- |
| Paid planner | AskRigor sends its existing planning request to Claude. Keep its model, rubric, search retry and spending controls. |
| ChatGPT plans | AskRigor returns the same rubric and reply shape to ChatGPT. ChatGPT uses its own web search for the screen, makes a plan and sends it back. AskRigor checks the plan and returns the normal research menu inputs. |

The switch starts off. The build recognizes `ASKRIGOR_OWN_AI_PLANNER=trial` on a separate development instance.
It applies only to signed-in development accounts with an open test window. Use the existing
`manage_research_access` action `set_research_trial`. In `later_inputs.researchTrial` set `ownAiPlanner`
to `false` for the paid arm or `true` for the ChatGPT arm. Give the other trial settings their same values and
use a window long enough for the whole run, within the existing two-hour maximum. End it with `minutes: 0`.
Only one run should use this account and window at a time. The tests use simulated provider replies.

### What AskRigor checks

The caller repeats its original quick-answer registration and supplies its plan with the receipt from the
first registration. The receipt ties the submission to the account, the original inputs and the version of the
planning rules. The server reuses its normal plan reader and menu checks. An open discovery plan needs the
marked study task, the required searches, a later family follow-up and a checklist task. When the AI declares
that people's reports matter, the plan also needs the marked community task and both community searches.
The plan names its deepest study reading and contains a task of that kind. Errors name the fields or tasks
to fix. The AI can resubmit the corrected plan with the same receipt.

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

## Run each pair

1. Pin the build and planning rubric, the owner's ChatGPT model and thinking setting, the research style
   and check-back allowance. Use the same account, tool permissions and source access throughout. Disable
   memory and carryover from other chats. Use a fresh ChatGPT conversation for every run. Turn off learning
   from prior menus for the trial. Keep all other research switches identical across the pair.
2. Before opening answers, shuffle the case order with a recorded random seed. For each case, make a
   separate random draw for which arm runs first. Save the resulting order and a separate key mapping
   neutral labels to arms in the private pages. The grader gets neither.
3. Select the arm in the test window and verify the returned setting before opening the chat. End any pause
   on the paid planner first. On the paid arm require a fresh planning call. Its registration result reports
   whether it reused a cached plan. Check the setup is clear of a previous paid run for the same prompt
   before starting, or let the existing cache expire first. Do not change the prompt to avoid the cache.
   A cache hit, refused paid plan, expired window or wrong arm is a recorded comparison gap.
4. In the fresh chat, give the saved input verbatim. Use only the prewritten reply if a clarification is
   needed. Log whether it was needed and whether progress depended on unavailable information. Apply
   the same research procedure in both arms. For the final check in both, use the existing caller
   readings setting (`later_inputs.ai_readings: "caller"`) to isolate the paid planning cost.
   Use `later_inputs.findings_save: "off"` on planning and final-check calls. Verify saving was off and
   do not submit findings, dossiers, research maps or lessons from the comparison.
5. Log elapsed time from sending the first quick-answer registration to receiving the first usable
   `plan_research` decision or the paid planner's step-aside result. Include the screen and repairs in
   this clock. Log time spent waiting on a person separately, and record the planning time without that
   wait. Also record the paid planner's own milliseconds, both answers' total time, and corrections and
   tool failures. The paid registration reports the planner's cost in US dollars, including its own
   search retry. Record the returned cost and cache status. If the provider timed out, distinguish a reserved
   amount from an observed cost. An unavailable amount is unknown. The
   ChatGPT arm adds zero AskRigor planning cost. Log ChatGPT subscription usage separately where visible.
6. Save both complete answers once. Keep incomplete runs, missing receipts, safety limits, and fallback
   outcomes alongside them. Do not choose among retries by reading their answers. Fix a setup failure
   before starting the comparison. If it affects a run that already started, keep the run and mark the
   comparison gap.

## Grade the answers blind

Give an independent Claude session the frozen key points and the two answers per question under neutral,
randomized labels. Omit planning records, timing, cost, tool metadata and source-of-plan references. Keep
the answer's actual conclusions, safety cautions, evidence, citations, limitations, and any clarification
that affected what it answered. Have Claude cite passages and grade every point as **met**, **partial**,
**missed**, or **contradicted**, in that order from best to worst. Grade each answer against the saved
expectations first. Lock the grades before revealing the arms.

After locking the answer grades, give Claude the frozen case questions and the two anonymized plans.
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

## Owner decisions and independent check

- **Release the draft build for the comparison?** Recommend an isolated development instance once Claude
  checks the build and the account gates.
- **Enable the switch for the owner's development account during the trial?** Recommend enabling it only
  in the comparison windows and ending each window when finished.
- **Run the paired ChatGPT comparison, including the paid planning calls?** Recommend first rehearsing
  the procedure with simulated plans, then running the fixed set after the owner approves the paid runs
  under his existing spending limits.

Give Claude the exact draft diff, verification results and this protocol for the build review. After the
runs, have a Claude session check the blinded grades, the key after grades were locked, planning receipts,
times, costs, and whether the pass bar was met. The review of the results comes after the answers exist.
Consider any wider use only after the owner sees that review.

import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const plan = readFileSync(new URL(
  "../docs/superpowers/plans/2026-11-30-own-ai-planner-trial.md", import.meta.url
), "utf8");
/** The plan's prose as one line, so a check does not depend on where a line wraps. */
const prose = plan.replace(/\s+/gu, " ");

it("describes how to select trial cases without pointing to private files", () => {
  expect(plan).toContain("November 21 and 22");
  expect(/\baskrigor\/(?:[a-z0-9][\w.-]*\/)+/u.test(plan), "private directory path").toBe(false);
  expect(/github\.com\/[^/\s]+\/owner-pages(?:[/?#\s]|$)/iu.test(plan), "private repository link").toBe(false);
});

// Owner answer 497b (10 Dec 2026): a third arm, the person's AI's plan with the paid planner's additions, beside the two
// arms of owner answer 494a, which stay as they were set.
it("adds the third arm and keeps the first two as set", () => {
  expect(plan).toContain("| Paid planner | AskRigor sends its existing planning request to Claude. Keep its model, rubric, " +
    "search retry and spending controls. |\n| ChatGPT plans | AskRigor returns the same rubric and reply shape to " +
    "ChatGPT. ChatGPT uses its own web search for the screen, makes a plan and sends it back. AskRigor checks the plan " +
    "and returns the normal research menu inputs. |\n| ChatGPT plans, AskRigor's planner adds |");
  expect(prose).toContain("In `later_inputs.researchTrial` set `ownAiPlanner` to `false` for the paid arm or `true` " +
    "for the ChatGPT arm.");
  expect(prose).toContain("For the third arm set `ownAiPlanner` and `ownAiPlanAdditions` both to `true`. Left out, " +
    "`ownAiPlanAdditions` is off");
  expect(prose).toContain("asks only for what is missing or wrong");
  expect(prose).toContain("Nothing of ChatGPT's plan is changed. The research runs on ChatGPT's plan plus the additions.");
  expect(prose).toContain("\"Added by AskRigor's planner:\"");
  expect(prose).toContain("Each question is run once in each arm: 15 more research chats for the third arm, 45 in all.");
  expect(prose).toContain("The third arm uses the same saved questions");
  expect(prose).toContain("about USD 0.60 to 1.35 more Claude credit, not yet measured for this use");
  expect(prose).toContain("the three answers per question under neutral, randomized labels");
  expect(prose).toContain("The third arm's answers are graded blind in the same pass, against the same key points");
  expect(prose).toContain("Lock the grades before revealing the arms.");
  expect(prose).toContain("**Pass bar** Each ChatGPT-planned answer must score at least as well as its paid-planner " +
    "counterpart on **every key point of every question**.");
  // The third arm's rule is the owner's (12 Dec 2026, 2b), and so is its time limit (his answer 506c, the same day).
  expect(prose).toContain("A quality gain counts even if the research takes longer, up to a maximum extra time.");
  expect(prose).toContain("The owner set that limit on 12 December 2026, before any run (his answer 506c): up to " +
    "twice as long, so a 20-minute research may take 40.");
  expect(prose).toContain("the third arm's total research time for the question is at most twice the ChatGPT arm's.");
  expect(prose).not.toContain("until then no pass or fail is declared");
  expect(prose).toContain("This plan adds no number and no further rule to the owner's.");
});

// The review of 11 Dec 2026: an addition could take the place of ChatGPT's own task within the check-back allowance. The
// plan says how the additions run, and that the rubric is the one ChatGPT planned from.
it("says the additions only add to what runs, as the owner decided they share the time", () => {
  expect(prose).toContain("The research runs on ChatGPT's plan plus the additions. No addition takes the place of a " +
    "ChatGPT task in what runs. |");
  expect(prose).toContain("An addition never takes the place of one of ChatGPT's tasks in the research that runs.");
  expect(prose).toContain("`plan_research` recommends ChatGPT's own tasks exactly as it would without the additions");
  expect(prose).toContain("It then recommends on top of them each addition that could change the conclusion or how " +
    "sure the answer is, whatever its time.");
  expect(prose).toContain("The additions can therefore make the recommended research longer than the check-back " +
    "allowance.");
  expect(prose).toContain("the same rubric and inputs ChatGPT planned from");
  expect(prose).not.toContain("the same inputs and rubric as a paid plan");
  expect(prose).toContain("A plan that does not fit the research menu goes back to ChatGPT for repair before any " +
    "addition call.");
  expect(prose).toContain("With the claims' accounting on, each addition names the claims it covers");
  expect(prose).toContain("**How do the additions share the research time?** Decided 12 December 2026 (the " +
    "owner's answer \"504 1b 2b 3a\", 1b): the paid planner's additions go on top of ChatGPT's own recommended " +
    "tasks");
  expect(prose).toContain("The comparison reports the extra time beside quality.");
  expect(prose).not.toContain("That is the owner's to confirm before the runs.");
});

// The owner's decisions of 12 Dec 2026 (his answer "504 1b 2b 3a"): his note with 2b word for word, the second
// measure it asks for with how it is scored, and the settings kept for the comparison (3a).
it("records the owner's decisions of 12 December 2026 and how the second measure is scored", () => {
  expect(prose).toContain("The owner's note with 2b, word for word: \"i think the idea is we want to give people " +
    "options, that's why we have balanced, guided and etc planner modes, but they weren't really working very " +
    "well. but it isn't just about more research more time it should be about figuring out better what to spend " +
    "time on because sometimes answers just go in really wrong directions and spend a long time on those. that's " +
    "the main thing i want to avoid.\"");
  expect(prose).toContain("the minutes each arm spends on research steps the question did not need, marked by a " +
    "reader who does not know which arm made the answer");
  for (const mark of ["**needed**", "**not needed**", "**can't tell**"]) expect(prose).toContain(mark);
  expect(prose).toContain("Lock the marks before revealing the arms and before joining any time to a step.");
  expect(prose).toContain("For each run, add up the minutes of the steps marked not needed.");
  expect(prose).toContain("This plan sets no pass or fail on this measure.");
  expect(prose).toContain("No time is estimated.");
  expect(prose).toContain("**The comparison's settings in drafts #664 and #650.** Decided 12 December 2026 (3a): " +
    "the comparison settings stay available through draft #664 into draft #650, with the trial switched off.");
});

it("describes both reasons a detail addition can run without a go-ahead for everything", () => {
  expect(prose).toContain("person_asked");
  expect(prose).toContain("raises a detail task that covers a registered claim to confidence");
});

// The review of 12 Dec 2026, finding 1: the additions are recognised by their own lines, plan_research says whether it
// recognised them, and a third-arm menu it did not is a recorded comparison gap.
it("says how plan_research recognises the additions, and records an unrecognised third-arm menu as a gap", () => {
  expect(prose).toContain("it signs how many tasks are ChatGPT's and a digest of each addition's own line, so " +
    "ChatGPT's own tasks may come back retyped.");
  expect(prose).toContain("a revised addition, or a task ChatGPT marks as an addition itself, is an ordinary task.");
  expect(prose).toContain("So is a `plan_research` result in a third-arm run whose `additions_recognised` is not " +
    "`recognised`");
});

// The review of 12 Dec 2026, finding 3: the size check of the fix round applies in the ChatGPT arm too, and the plan
// says so rather than that the first two arms' checks are unchanged.
it("says the size check applies in both arms where ChatGPT plans", () => {
  expect(prose).toContain("but for one size check added on 12 December to both arms where ChatGPT plans");
  expect(prose).toContain("Since 12 December 2026, in the ChatGPT arm as in the third arm, the registration that " +
    "accepts ChatGPT's checked plan is measured against the app's limit for a result carrying HRP's core");
  expect(prose).toContain("Before, an accepted plan was returned whatever its size");
});

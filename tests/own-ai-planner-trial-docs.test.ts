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
  // No pass bar is invented for the third arm: it is the owner's to set.
  expect(prose).toContain("This plan sets no pass bar for the third arm: that is the owner's to set, before the runs.");
});

// The review of 11 Dec 2026: an addition could take the place of ChatGPT's own task within the check-back allowance. The
// plan says how the additions run, and that the rubric is the one ChatGPT planned from.
it("says the additions only add to what runs, and leaves how they share the time to the owner", () => {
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
  expect(prose).toContain("**How do the additions share the research time?**");
  expect(prose).toContain("That is the owner's to confirm before the runs.");
});

it("describes both reasons a detail addition can run without a go-ahead for everything", () => {
  expect(prose).toContain("person_asked");
  expect(prose).toContain("raises a detail task that covers a registered claim to confidence");
});

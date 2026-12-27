import { DEFAULT_RESEARCH_STEERING } from "@askrigor/evidence-repository";
import { describe, expect, it } from "vitest";
import { planResearch, planResearchText, planNextStep, pivotalSelectApplies,
  type ResearchMenuInput, type PlanTask } from "../apps/research-mcp/src/research-steering.js";

const task = (kind: PlanTask["kind"], mins: number, could_change: PlanTask["could_change"] = "conclusion"): PlanTask =>
  ({ task: "Synthetic " + kind, kind, could_change, minutes: [mins, mins] });
const plan: ResearchMenuInput = { research_target: "Example", steering_choice: "none", tasks: [
  task("study_search", 6), task("abstract_screen", 4), task("study_search", 3),
  task("full_text", 4), task("study_search", 3), task("forum_thread", 3),
] };
const run = (p: ResearchMenuInput, style: "balanced" | "autonomous" | "guided", enabled: boolean) =>
  planResearch(p, { ...DEFAULT_RESEARCH_STEERING, style, checkBackMinutes: 10 }, undefined, undefined, undefined, undefined, enabled);

describe("W196 select: additions, not a different ordinary selection", () => {
  it.each(["balanced", "autonomous"] as const)("keeps today's selection in a six-conclusion-task %s menu", style => {
    const off = run(plan, style, false), on = run(plan, style, true);
    expect(off.recommended).toEqual([{ task: 1, minutes: 6 }, { task: 2, minutes: 4 }]);
    expect(on.recommended).toEqual([...off.recommended, { task: 4, minutes: 4 }]);
    expect(on.recommended_minutes).toEqual([14, 14]);
    expect(on.next).toBe(off.next);
    const phrase = "Open the one or two studies your advice rests on and read their methods and results. If time gets short, drop a less important search, not the check for harms.";
    const text = (result: typeof on, trial: boolean, chatGpt: boolean) =>
      planResearchText(result, new Set(), false, undefined, undefined, [], undefined, chatGpt, false, false, false, false, trial);
    const next = (result: typeof on, trial: boolean, chatGpt: boolean) =>
      planNextStep(result, undefined, chatGpt, false, false, false, trial);
    const progress = "Before each task, say in one line what you will read, how deep, and why.";
    for (const render of [text, next]) {
      expect(render(on, true, false)).toContain(phrase);
      expect(render(off, false, false)).not.toContain(phrase);
      const count = (words: string) => words.split(progress).length - 1;
      expect(count(render(on, true, false))).toBe(1);
      expect(count(render(off, false, false))).toBe(1);
      expect(count(render(on, true, true))).toBe(count(render(off, false, true)));
    }
  });

  it("adds two at most, in priority order then restores menu order, without taking out detail filling", () => {
    const tasks = [task("study_search", 8), task("full_text", 8, "confidence"), task("method_audit", 7),
      task("full_text", 5), task("method_audit", 7, "detail"), task("other", 2, "detail")];
    const off = run({ ...plan, tasks }, "balanced", false);
    expect(off.recommended.map(row => row.task)).toEqual([1, 6]);
    const on = run({ ...plan, tasks }, "balanced", true);
    expect(on.recommended.map(row => row.task)).toEqual([1, 3, 4, 6]);
    expect(on.recommended_minutes).toEqual([22, 22]);
  });

  it("leaves explicit go-ahead, light, guided, allocations and later menus alone", () => {
    for (const variant of [
      { ...plan, person_go_ahead: "recommended", person_reason: "answer quickly" },
      { ...plan, person_go_ahead: "all", person_reason: "do everything" },
      { ...plan, person_answered: true, allocation: [{ task: 1, minutes: 1 }] },
      { ...plan, menu_digest: "old-menu" }, { ...plan, done: [1] },
      { ...plan, lane: "light" as const, tasks: [task("study_search", 8), task("full_text", 8)] },
    ]) {
      expect(run(variant, "balanced", true)).toEqual(run(variant, "balanced", false));
      expect(run(variant, "autonomous", true)).toEqual(run(variant, "autonomous", false));
    }
    expect(run(plan, "guided", true)).toEqual(run(plan, "guided", false));
    expect(pivotalSelectApplies(plan, DEFAULT_RESEARCH_STEERING, { changed: false, goOnAsked: true })).toBe(false);
  });
});

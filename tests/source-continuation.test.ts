import { execFileSync } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import { beginSourceQuestion, forgetSourceQuestions, isCurrentSourceRevision, planSourceOnce, reviseSourceQuestion }
  from "../apps/research-mcp/src/source-continuation.js";
import type { ResearchPlannerCall } from "../apps/research-mcp/src/research-planner.js";

const owner = "fixture";
const refusal = async (): Promise<ResearchPlannerCall> =>
  ({ planning: { status: "skipped", reason: "error" }, costUsd: 0, cached: false, milliseconds: 1 });

describe("the signed source registration's one-use slot", () => {
  afterEach(() => { forgetSourceQuestions(owner); vi.useRealTimers(); });

  it("keeps the latest framing reply, joins an in-flight repeat and invalidates the old approval", async () => {
    const start = beginSourceQuestion(owner);
    const clarified = reviseSourceQuestion(owner, start, "waiting", "a new reply")!;
    expect(isCurrentSourceRevision(start.handle, start.version)).toBe(false);
    expect(reviseSourceQuestion("another", clarified, "ready", ["confirmed"])).toBeUndefined();
    const revision = reviseSourceQuestion(owner, clarified, "ready", ["confirmed"])!;
    const duplicate = reviseSourceQuestion(owner, clarified, "ready", ["confirmed"])!;
    expect(duplicate).toEqual(revision);
    expect(revision.canPlan).toBe(true);
    const send = vi.fn(refusal);
    const a = planSourceOnce(revision, send);
    const b = planSourceOnce(duplicate, send);
    expect((await a).cached).toBe(false);
    expect((await b).cached).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(reviseSourceQuestion(owner, clarified, "ready", "stale")).toBeUndefined();
    const fresh = reviseSourceQuestion(owner, revision, "ready", "correction")!;
    expect(fresh.canPlan).toBe(false);
    expect(isCurrentSourceRevision(revision.handle, revision.version)).toBe(false);
    expect(isCurrentSourceRevision(fresh.handle, fresh.version)).toBe(true);
    await planSourceOnce(fresh, send);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not pay again after a thrown request, a lost slot or a local correction", async () => {
    const start = beginSourceQuestion(owner);
    const ready = reviseSourceQuestion(owner, start, "ready", "terms")!;
    const send = vi.fn(() => { throw Error("synthetic failure"); });
    await expect(planSourceOnce(ready, send)).rejects.toThrow("synthetic");
    await expect(planSourceOnce(ready, send)).rejects.toThrow("synthetic");
    expect(send).toHaveBeenCalledTimes(1);
    forgetSourceQuestions(owner);
    expect(isCurrentSourceRevision(ready.handle, ready.version)).toBe(false);
    const local = reviseSourceQuestion(owner, start, "ready", "new")!;
    expect(local.canPlan).toBe(false);
    expect(reviseSourceQuestion(owner, local, "ready", "changed")?.canPlan).toBe(false);
  });

  it("recovers only a local menu when the issuing process has exited", () => {
    // Separate processes have separate memory even if a caller brings the same valid revision to both.
    const run = (body: string, arg = "") => execFileSync(process.execPath,
      ["--import", "tsx", "--input-type=module", "-e",
        'import * as slots from "./apps/research-mcp/src/source-continuation.ts"; ' + body, arg],
      { encoding: "utf8" }).trim();
    const prior = run('console.log(JSON.stringify(slots.beginSourceQuestion("fixture")));');
    const restored = run(`
      const recovered = slots.reviseSourceQuestion("fixture", JSON.parse(process.argv[1]), "ready", "same question");
      await slots.planSourceOnce(recovered, () => { throw new Error("planned after restart"); });
      console.log(recovered.canPlan);`, prior);
    expect(restored).toBe("false");
  });

  it("never resets the hour or restores spending after eviction", () => {
    vi.useFakeTimers();
    const first = beginSourceQuestion(owner);
    vi.advanceTimersByTime(3599000);
    const revised = reviseSourceQuestion(owner, first, "waiting", "late")!;
    vi.advanceTimersByTime(1001);
    expect(isCurrentSourceRevision(revised.handle, revised.version)).toBe(false);
    expect(reviseSourceQuestion(owner, revised, "ready", "too late")?.canPlan).toBe(false);
    const old = beginSourceQuestion(owner);
    for (let i = 0; i < 200; i++) beginSourceQuestion(owner);
    expect(reviseSourceQuestion(owner, old, "ready", "evicted")?.canPlan).toBe(false);
  });
});

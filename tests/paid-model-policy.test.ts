import { describe, expect, it } from "vitest";
import { callerModelOf, strictlyStronger } from "../apps/research-mcp/src/paid-model-policy.js";

describe("caller model declaration", () => {
  const weaker = { names: ["fixture-weak", "fixture-client"], scores: { high: 20, medium: 15 } };
  const stronger = { names: ["fixture-strong"], scores: { high: 50 } };
  it("compares exact declared model and effort, never app metadata or nearest alias", () => {
    expect(strictlyStronger(stronger, "high", callerModelOf({ later_inputs: { caller_model: { model: "fixture-client", effort: "medium" } } }), [weaker, stronger])).toBe(true);
    for (const model of ["fixture-weak ", "Fixture-weak", "fixture", "unknown", "fixture-strong"]) {
      expect(strictlyStronger(stronger, "high", { model, effort: "high" }, [weaker, stronger])).toBe(false);
    }
    expect(strictlyStronger(stronger, "high", { model: "fixture-weak", effort: "unknown" }, [weaker])).toBe(false);
    expect(strictlyStronger(stronger, "high", undefined, [weaker])).toBe(false);
    expect(strictlyStronger(stronger, "high", { model: "fixture-weak", effort: "high" }, [weaker, weaker])).toBe(false);
  });
});

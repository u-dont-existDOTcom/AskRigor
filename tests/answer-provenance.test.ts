import { describe, expect, it } from "vitest";

import { checkedAnswerProvenance, reportedExecutionSchema } from "../apps/research-mcp/src/version.js";

describe("checked answer and comparison provenance", () => {
  it("shows server versions independently from the surface's reported model, setting and runner", () => {
    const versions = { hrp: "20.6.54", universal: "20.5.46", build: "a".repeat(40) };
    expect(checkedAnswerProvenance(versions, "Synthetic Model", { runner_version: "1.2.3", reasoning: "high" }))
      .toBe("HRP 20.6.54, Universal 20.5.46, server build " + versions.build +
        ". The surface reported model Synthetic Model, reasoning high and runner 1.2.3.");
  });

  it.each(["v1.2.3", "V1.2.3-RC.1", "abCDef1"])("keeps the bounded ASCII runner version %s", (runner_version) => {
    expect(reportedExecutionSchema.parse({ runner_version })).toEqual({ runner_version });
  });

  it("does not guess missing metadata or accept an arbitrary runner label", () => {
    expect(checkedAnswerProvenance(undefined)).toBe("The server did not provide protocol versions or a build. " +
      "The surface did not provide a model or a reasoning setting.");
    for (const runner_version of ["anything@example.test", "v1.2.3-K"]) {
      expect(reportedExecutionSchema.safeParse({ runner_version }).success).toBe(false);
    }
  });
});

import { getProtocolManifest } from "@askrigor/protocol";
import { describe, expect, it } from "vitest";

import { checkedAnswerProvenance, reportedExecutionSchema } from "../apps/research-mcp/src/version.js";

describe("checked answer and comparison provenance", () => {
  it("shows server versions independently from the surface's reported model, setting and runner", async () => {
    const [hrp, universal] = await Promise.all([getProtocolManifest("hrp"), getProtocolManifest("universal")]);
    const versions = { hrp: hrp.version, universal: universal.version, build: "a".repeat(40) };
    expect(checkedAnswerProvenance(versions, "Synthetic Model", { runner_version: "1.2.3", reasoning: "high" }))
      .toBe(`HRP ${hrp.version}, Universal ${universal.version}, server build ${versions.build}` +
        ". The surface reported model Synthetic Model, reasoning high and runner 1.2.3.");
  });

  it.each(["v1.2.3", "V1.2.3-RC.1", "abCDef1"])("keeps the bounded ASCII runner version %s", (runner_version) => {
    expect(reportedExecutionSchema.parse({ runner_version })).toEqual({ runner_version });
  });

  it.each(["2026.12", "2026.12.02.1", "2026.12.02.1-rc.2"])("accepts the runner version %s and a bounded reasoning label", (runner_version) => {
    const execution = { runner_version, reasoning: "Extended 2.0_high-budget" };
    expect(reportedExecutionSchema.parse(execution)).toEqual(execution);
  });

  it("rejects runner versions and reasoning labels outside the allowed formats", () => {
    for (const runner_version of ["1.2.3.4.5", "1.2\n", "1.2-K", "١.٢"]) {
      expect(reportedExecutionSchema.safeParse({ runner_version }).success).toBe(false);
    }
    for (const reasoning of ["x".repeat(41), "high/extended", "high\n", "élevé"]) {
      expect(reportedExecutionSchema.safeParse({ reasoning }).success).toBe(false);
    }
  });

  it.each([" ", " high", "high ", "_high", "high."])("refuses a reasoning label with a non-alphanumeric edge: %j", (reasoning) => {
    expect(reportedExecutionSchema.safeParse({ reasoning }).success).toBe(false);
  });

  it("does not guess missing metadata or accept an arbitrary runner label", () => {
    expect(checkedAnswerProvenance(undefined)).toBe("The server did not provide protocol versions or a build. " +
      "The surface did not provide a model or a reasoning setting.");
    for (const runner_version of ["anything@example.test", "v1.2.3-K"]) {
      expect(reportedExecutionSchema.safeParse({ runner_version }).success).toBe(false);
    }
  });
});

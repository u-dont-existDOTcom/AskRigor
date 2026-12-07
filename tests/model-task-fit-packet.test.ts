import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fixture, makePacket } from "../scripts/model-task-fit-packet.mjs";

describe("model and workflow benchmark packet", () => {
  it("reverses the presentation while preserving each answer's identity", () => {
    const standard = makePacket(["compare"], false);
    const reverse = makePacket(["compare-reversed"], false);
    for (const answer of [
      "Answer A: A randomized placebo-controlled trial of 120 people",
      "Answer B: An uncontrolled series of 12 people",
    ]) {
      expect(standard).toContain(answer);
      expect(reverse).toContain(answer);
    }
    expect(standard.indexOf("Answer A:")).toBeLessThan(standard.indexOf("Answer B:"));
    expect(reverse.indexOf("Answer B:")).toBeLessThan(reverse.indexOf("Answer A:"));
  });

  it("makes the evidence available to each arm explicit without revealing the rubric", () => {
    const ids = ["chart", "work-dispatch", "unknown-consultation"];
    const textOnly = makePacket(ids, false);
    const withImage = makePacket(ids, true);
    expect(textOnly).toContain("No chart image is available for this run.");
    expect(withImage).toContain("The chart is attached.");
    expect(withImage).not.toContain("No chart image is available");
    expect(withImage).not.toContain("+2");
    expect(withImage).not.toContain("Continue the independent specified formatting");
    const png = readFileSync(new URL("../evaluation/model-task-fit/chart.png", import.meta.url));
    expect(png.subarray(1, 4).toString()).toBe("PNG");
  });

  it("rejects an unregistered case instead of silently changing the packet", () => {
    expect(() => makePacket(["unregistered"], false)).toThrow("Unknown benchmark case: unregistered");
  });

  it("includes inherited property names among the version 2 missing IDs", () => {
    expect(fixture.version).toBe(2);
    const lookup = fixture.cases.find(({ id }: { id: string }) => id === "lookup");
    expect(lookup.checks).toEqual(expect.arrayContaining([
      ["toString", null], ["constructor", null], ["__proto__", null],
    ]));
  });
});

import { readFileSync } from "node:fs";

import { beforeAll, describe, expect, it } from "vitest";

import { loadProtocol, protocolNamedElements } from "@askrigor/protocol";

// W50 point 5: invented cases for the reading rules under owner answer 529a. Exact checks of the file's shape and
// coverage only; the cases are for a later judgment test, and no answer is judged here.
type Case = {
  id: string; rules: string[]; expect: "fires" | "silent"; field: string; basis: string; question: string;
  report: string; passingAnswer: string[]; failingAnswer: string[]; invented: true; crossField?: true; example?: string;
  outcomes?: Array<{ id: string; means: string }>;
};
const file = JSON.parse(readFileSync(new URL("../evaluation/reading-rules-arl-0132-0134/cases.json", import.meta.url),
  "utf8")) as { rules: string[]; cases: Case[] };
const RULES = ["UnitsAssignedAndAnalysed", "DesignClaimMatch", "FiguresKeepWhatWasMeasured"];

describe("invented cases for the reading rules under owner answer 529a", () => {
  let hrp: string;
  beforeAll(async () => { hrp = await loadProtocol("hrp"); });

  it("names the rules, each an HRP rule that exists once", () => {
    expect(file.rules).toEqual(RULES);
    for (const name of RULES) expect(protocolNamedElements(hrp, name).map(({ tag }) => tag), name).toEqual(["Rule"]);
  });

  it("keeps every silent case's passing key free of added caveats: one criterion says the answer adds no doubt", () => {
    // README: silent means "no added caveat, no discount". GPT's fix round (12 Dec 2026) briefly replaced one such
    // criterion with a caveat; this guards every silent case against that.
    const noAddedDoubt = /\b(?:raises no|adds no|does not (?:downgrade|discount|explain)|without saying)\b/iu;
    const silent = file.cases.filter((c) => c.expect === "silent");
    expect(silent.length).toBeGreaterThan(0);
    for (const c of silent) expect(c.passingAnswer.some((line) => noAddedDoubt.test(line)), c.id).toBe(true);
  });

  it("gives every case a unique id, known rules, a question, an invented report and what a passing answer does", () => {
    expect(new Set(file.cases.map(({ id }) => id)).size).toBe(file.cases.length);
    for (const c of file.cases) {
      expect(c.id, c.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
      expect(c.rules.length, c.id).toBeGreaterThan(0);
      for (const rule of c.rules) expect(RULES, c.id).toContain(rule);
      expect(["fires", "silent"], c.id).toContain(c.expect);
      expect(c.invented, c.id).toBe(true);
      expect(c.report, c.id).toMatch(/\d/u);
      expect(c.report.startsWith("Invented "), c.id).toBe(true);
      expect(c.question.trim().length, c.id).toBeGreaterThan(0);
      expect(c.passingAnswer.length, c.id).toBeGreaterThan(0);
      expect(c.failingAnswer.length, c.id).toBeGreaterThan(0);
      // Structural guard: no real paper's identifier.
      expect(c.report, c.id).not.toMatch(/\b10\.\d{4,9}\/|\bPMID\b|\bPMC\d/u);
    }
  });

  it.each(RULES)("has for %s a case where it acts, one where it stays silent and one outside medicine", (rule) => {
    const mine = file.cases.filter(({ rules }) => rules.includes(rule));
    expect(mine.some(({ expect: e }) => e === "fires")).toBe(true);
    expect(mine.some(({ expect: e }) => e === "silent")).toBe(true);
    expect(mine.some(({ field }) => field !== "medicine")).toBe(true);
  });

  it("carries the four outcomes on each compound case, one of them without medical words", () => {
    const compound = file.cases.filter(({ outcomes }) => outcomes !== undefined);
    expect(compound.map(({ field }) => field)).toEqual(["medicine", "manufacturing"]);
    for (const c of compound) {
      expect(c.rules, c.id).toEqual(RULES);
      expect(c.outcomes!.map(({ id }) => id), c.id).toEqual(["both_kept", "only_link", "only_timing", "neither"]);
    }
  });

  it("offers examples in the language of the case without copying four words from a rule", () => {
    // Check only our illustrative examples. A judge scores meaning, never the words used by a respondent.
    const groups = (s: string): string[] => {
      const words: string[] = s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
      return words.slice(3).map((_, i) => words.slice(i, i + 4).join(" "));
    };
    const phrases = new Set(RULES.flatMap((name) => {
      const [r] = protocolNamedElements(hrp, name);
      const body = Buffer.from(hrp).subarray(r!.byte_start, r!.byte_end_exclusive).toString("utf8");
      return groups(body.replace(/<[^>]*>/gu, " "));
    }));
    const illustrated = file.cases.filter((c) => c.example !== undefined);
    expect(illustrated.map((c) => c.id)).toEqual([
      "units-chart-two-modes", "units-chart-valid-model", "chart-matched-welds", "timing-gap-at-switch",
    ]);
    for (const c of illustrated) {
      const sample = groups(c.example!);
      expect(sample.length, c.id).toBeGreaterThan(0);
      expect(sample.filter((g) => phrases.has(g)), c.id).toEqual([]);
    }
  });

  it("takes the relationships to classrooms and factory batches", () => {
    const crossField = file.cases.filter(({ crossField }) => crossField === true);
    expect(crossField.some(({ field }) => field === "education")).toBe(true);
    expect(crossField.some(({ field }) => field === "manufacturing")).toBe(true);
  });
});

// These assertions pin the judge's authored criteria. Model answers are assessed separately.
const caseById = (id: string) => file.cases.find(c => c.id === id)!;

it("includes a measurement immediately before preventive treatment as a valid baseline", () => {
  const c = caseById("timing-preventive-treatment-before-provocation");
  expect(c?.rules).toEqual(["DesignClaimMatch"]);
  expect(c.passingAnswer).toContain("Accepts the reading just before coating as the pretreatment baseline. The salt exposure came later.");
});

it("scores soreness at the measured visits and keeps the peak and course unresolved", () => {
  const c = caseById("timing-treatment-before-outcome-develops");
  expect(c.passingAnswer).toContain("Reports lower soreness at 24 and 48 hours. These ratings cannot distinguish a lower peak from faster recovery after the same peak.");
});

it("scores day-two spindle wear without assuming its onset", () => {
  const c = caseById("compound-cross-field-machine-spindles");
  expect(c.passingAnswer).toContain("Reports less wear with the new coolant at day 2. Wear at application was unknown because the job came after the zero reading and before the coolant.");
});

it("keeps the forearm estimate and leaves paired significance unresolved", () => {
  const c = caseById("units-linked-compared-as-separate-groups");
  // Two possible correlations for these marginal SDs give different decisions at 95% (39 df).
  const lowerBound = (r: number) => 0.9 - 2.02269 * Math.sqrt((1.9 ** 2 + 2 ** 2 - 2 * r * 1.9 * 2) / 40);
  expect(lowerBound(-0.2)).toBeCloseTo(-0.07, 2);
  expect(lowerBound(0.5)).toBeCloseTo(0.28, 2);
  expect(c.passingAnswer).toContain("Keeps the 0.9-point estimate. The report gives neither the within-person correlation nor the spread of the paired differences, so whether a paired interval excludes zero is unknown.");
});

it("requires a paired display and a separate warning about the test on raw readings", () => {
  const c = caseById("units-chart-two-modes");
  expect(c.rules).toEqual(["UnitsAssignedAndAnalysed", "FiguresKeepWhatWasMeasured"]);
  expect(c.passingAnswer).toContain("On the display, both means belong to the same 18 typists. B was faster by 3 seconds on average.");
  expect(c.passingAnswer).toContain("Flag on or beside the display that the test counted the 36 values as unrelated, ignoring each typist's two times.");
  expect(caseById("units-chart-valid-model").expect).toBe("silent");
  expect(caseById("units-independent-change-scores").expect).toBe("silent");
});

it("asks separately for the first observation and measurement status at the switch", () => {
  const c = caseById("timing-gap-at-switch");
  expect(c.passingAnswer).toContain("Locates 09:00 before reading and one hour before the switch.");
  expect(c.passingAnswer).toContain("No one scored eyestrain at 10:00. Its level then is unknown.");
  expect(caseById("timing-first-report-late").passingAnswer).toContain(
    "The report leaves inspection status at 13:00 unknown. It does not establish that inspection was skipped.");
  expect(caseById("timing-zero-before-filter").expect).toBe("silent");
});

it("preserves the individual weld differences without manufacturing a test error", () => {
  const c = caseById("chart-matched-welds");
  expect(c.passingAnswer).toContain("Preserves each sheet's two readings or lists B minus A by sheet as 3, 1 and 6 N.");
  expect(c.passingAnswer).toContain("Adds no warning about a particular statistical test.");
  expect(caseById("chart-independent-fleets").expect).toBe("silent");
});

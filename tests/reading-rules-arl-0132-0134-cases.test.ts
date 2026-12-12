import { readFileSync } from "node:fs";

import { beforeAll, describe, expect, it } from "vitest";

import { loadProtocol, protocolNamedElements } from "@askrigor/protocol";

// W50 point 5: invented cases for the reading rules of bug reports 132 to 134. Exact checks of the file's shape and
// coverage only; the cases are for a later judgment test, and no answer is judged here.
type Case = {
  id: string; rules: string[]; expect: "fires" | "silent"; field: string; basis: string; question: string;
  report: string; passingAnswer: string[]; failingAnswer: string[]; invented: true; crossField?: true;
  outcomes?: Array<{ id: string; means: string }>;
};
const file = JSON.parse(readFileSync(new URL("../evaluation/reading-rules-arl-0132-0134/cases.json", import.meta.url),
  "utf8")) as { rules: string[]; cases: Case[] };
const RULES = ["UnitsAssignedAndAnalysed", "DesignClaimMatch", "BlindingIsAFinding", "ExactProgramFingerprint"];

describe("invented cases for the reading rules of bug reports 132 to 134", () => {
  let hrp: string;
  beforeAll(async () => { hrp = await loadProtocol("hrp"); });

  it("names the four rules, each an HRP rule that exists once", () => {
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
      expect(c.rules, c.id).toEqual(["UnitsAssignedAndAnalysed", "DesignClaimMatch"]);
      expect(c.outcomes!.map(({ id }) => id), c.id).toEqual(["both_kept", "only_link", "only_timing", "neither"]);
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

it("uses whole-person guesses and scores the observed blinding check", () => {
  const c = caseById("blinding-silent-matched-sham-checked");
  expect(c.report).toContain('24 of 50 in the active group and 26 of 50 in the sham group said "active"');
  expect(c.passingAnswer).toContain("Reports that 24 of 50 and 26 of 50 guessed active, without claiming this proves no one could tell, and raises no further doubt about blinding.");
});

it("scores the interval for the fixed student-delivered program", () => {
  const c = caseById("delivery-fixed-protocol-of-adjusted-method-null");
  expect(c.passingAnswer).toContain("Reports 0.2 points in favour of the fixed student-delivered program at 12 weeks, with a 95% interval from 0.5 points worse to 0.9 better. The interval includes no difference.");
});

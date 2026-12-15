import { describe, expect, it } from "vitest";

import { atlasQuickAnswerLogEntry } from "../scripts/record-atlas-quick-answer.mjs";

const first = "遮光布は明るさを抑えます。";
const second = "布の透過率は未記載です。";
const question = "小さな展示物をどう守れますか？";
const answer = `${first}\n${second}`;
const fixture = {
  date: "2026-12-01",
  finding: "P-401",
  question,
  baseline: {
    status: "available", answer, verdict: "pass",
    comparisons: [
      { state: "covered", claim: "遮光布で減光できる", passage: first },
      { state: "missing", claim: "別の被覆材にも測定値がある", decision_difference: "A measured cover could make the comparison actionable." },
    ],
  },
};

describe("the private Atlas quick-answer record", () => {
  it("preserves the real question, full answer and comparison passage verbatim", () => {
    const log = atlasQuickAnswerLogEntry(fixture);
    const [, json] = log.split("```json\n");
    expect(JSON.parse(json!.split("\n```")[0]!)).toEqual(fixture);
  });

  it("rejects a matching passage that does not appear in the baseline", () => {
    const wrong = { ...fixture, baseline: { ...fixture.baseline,
      comparisons: [{ state: "wrong", claim: first, passage: "この文章は回答にはありません。", decision_difference: "A decision." }] } };
    expect(() => atlasQuickAnswerLogEntry(wrong)).toThrow("passage absent");
  });

  it("records an unavailable comparison without inventing an answer or a verdict", () => {
    const unavailable = { ...fixture, baseline: { status: "unavailable", reason: "The blinded reading did not return." } };
    const log = atlasQuickAnswerLogEntry(unavailable);
    expect(log).toContain("comparison unavailable");
    expect(log).not.toContain('"verdict"');
    expect(() => atlasQuickAnswerLogEntry({ ...unavailable, baseline: { ...unavailable.baseline, answer } })).toThrow();
  });

  it("requires a material declared difference for a pass", () => {
    const alreadyCovered = { ...fixture, baseline: { ...fixture.baseline, comparisons: fixture.baseline.comparisons.slice(0, 1) } };
    expect(() => atlasQuickAnswerLogEntry(alreadyCovered)).toThrow("difference that could change a decision");
  });
});

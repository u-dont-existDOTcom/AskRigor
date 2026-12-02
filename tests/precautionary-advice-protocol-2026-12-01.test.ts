import { createHash } from "node:crypto";

import { loadProtocolSectionSnapshot, protocolNamedElements, protocolSections } from "@askrigor/protocol";
import { describe, expect, it } from "vitest";

import { undoCollectionRules455Hrp } from "./helpers/undo-collection-rules-455.js";
import { undoPrecautionaryAdviceTradeoff } from "./helpers/undo-precautionary-advice.js";

// The approved paragraph, before line wrapping in the XML.
const APPROVED_BODY_SHA256 = "a02e5e2835de8f57392b02e71979b7d5bbd9078bf65a9fe1aabddfa374d37117";
const SECTION = "QuantitativeRiskAndResearchAudit";
const RULE = "PrecautionaryAdviceTradeoff";
const REFERENCE = `${SECTION}/${RULE}`;

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

function namedElement(text: string, name: string) {
  const elements = protocolNamedElements(text, name);
  expect(elements, name).toHaveLength(1);
  const element = elements[0]!;
  const bytes = Buffer.from(text, "utf8");
  return { ...element, xml: bytes.subarray(element.byte_start, element.byte_end_exclusive).toString("utf8") };
}

describe("precautionary advice in the health research protocol", () => {
  it("makes the exact approved rule available in the existing risk section", async () => {
    const { text, sections } = await loadProtocolSectionSnapshot("hrp");
    const rule = namedElement(text, RULE);
    expect(rule).toMatchObject({ section: SECTION, tag: "Rule" });
    expect(sections.find(({ name }) => name === SECTION)).toMatchObject({ core: false, runtime: true });

    const body = rule.xml.slice(rule.xml.indexOf(">") + 1, rule.xml.lastIndexOf("</Rule>"));
    expect(sha256(body.trim().replace(/\s+/gu, " "))).toBe(APPROVED_BODY_SHA256);
  });

  it("calls for the comparison in planning and the model's answer review after urgent triage", async () => {
    const { text } = await loadProtocolSectionSnapshot("hrp");
    const plan = namedElement(text, "RO4");
    expect(plan.xml).toContain(REFERENCE);
    expect(plan.byte_start).toBeGreaterThan(namedElement(text, "RO0").byte_end_exclusive);

    const review = namedElement(text, "PrecautionaryAdvice");
    expect(review).toMatchObject({ section: "FinalSelfCheck", tag: "Check" });
    expect(review.xml).toContain(REFERENCE);
    expect(review.byte_start).toBeGreaterThan(namedElement(text, "FS1").byte_end_exclusive);
  });

  it("keeps the review cases with the versioned edit and restores the previous protocol exactly", async () => {
    const { text: running, manifest } = await loadProtocolSectionSnapshot("hrp");
    // Since HRP 20.6.51 the running file is newer; its own test checks its manifest. This layer is HRP 20.6.50.
    expect(manifest).toEqual({
      name: "HRP", version: "20.6.51", revisionDate: "2026-12-02", sha256: sha256(running)
    });
    const text = undoCollectionRules455Hrp(running);
    expect(text.split('<Protocol name="HRP" version="20.6.50" revisionDate="2026-12-02"')).toHaveLength(2);
    expect(sha256(text)).toBe("b46f7a81ffa52bdabac44fdc050a0eea32f50c4851d2d2075648b47b7a802bf3");
    const sections = protocolSections("hrp", text);
    for (const id of ["PrecautionaryAdviceMatchedComparison", "PrecautionaryAdviceUnmatchedEvidence",
      "PrecautionaryAdviceUrgentActionFirst"]) {
      expect(namedElement(text, id)).toMatchObject({ tag: "Case", section: "StressTestExpectations" });
    }

    const previous = undoPrecautionaryAdviceTradeoff(text);
    expect(sha256(previous)).toBe("6b202fd71285681899ad1a6ef5498cb5b4d5237697689b3a9362e9c06dc5abee");
    const coreDigests = (items: typeof sections) => items.filter(({ core }) => core).map(({ sha256 }) => sha256);
    expect(coreDigests(sections)).toEqual(coreDigests(protocolSections("hrp", previous)));
  });
});

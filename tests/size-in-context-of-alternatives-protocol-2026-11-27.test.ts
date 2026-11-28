import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { loadProtocol, protocolNamedElements } from "@askrigor/protocol";

import { HRP_20_6_49_SHA256, undoNamedSellerRecordCheck } from "./helpers/undo-named-seller-record-check.js";
import { HRP_20_6_48_SHA256, undoSizeInContextOfAlternatives } from "./helpers/undo-size-in-context-of-alternatives.js";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const loadHrp20_6_49 = async () => undoNamedSellerRecordCheck(await loadProtocol("hrp"));
// SHA-256 of the rule body in owner answer 427a, before wrapping it to match its neighbors.
const APPROVED_BODY_SHA256 = "691e6d9ddf614fccc8ae32437a008edee11c66aef59f94b387492901e1fcbec7";

describe("HRP 20.6.49 SizeInContextOfAlternatives (owner answer 427a)", () => {
  it("preserves the HRP 20.6.49 version and its first revision", async () => {
    const text = await loadHrp20_6_49();
    expect(text).toContain('<Protocol name="HRP" version="20.6.49" revisionDate="2026-11-27"');
    expect(hash(text)).toBe(HRP_20_6_49_SHA256);
    expect(text).toContain(' <RevisionHistory>\n  <Revision version="20.6.49" priority="Critical">\n' +
      "   Owner-approved question 427 (2026-11-27, answer a)");
  });

  it("adds the approved wording immediately after RiskContextualization", async () => {
    const text = await loadHrp20_6_49();
    const rules = protocolNamedElements(text, "SizeInContextOfAlternatives");
    expect(rules).toHaveLength(1);
    const rule = rules[0]!;
    expect(rule).toMatchObject({ tag: "Rule", section: "QuantitativeRiskAndResearchAudit" });

    const [risk] = protocolNamedElements(text, "RiskContextualization");
    const [language] = protocolNamedElements(text, "RiskLanguageOutput");
    const bytes = Buffer.from(text);
    expect(bytes.subarray(risk!.byte_end_exclusive, rule.byte_start).toString("utf8")).toBe("\n\n  ");
    expect(bytes.subarray(rule.byte_end_exclusive, language!.byte_start).toString("utf8")).toBe("\n\n  ");

    const lines = bytes.subarray(rule.byte_start, rule.byte_end_exclusive).toString("utf8").split("\n");
    expect(lines[0]).toBe('<Rule name="SizeInContextOfAlternatives" priority="High">');
    expect(lines.at(-1)).toBe("  </Rule>");
    const body = lines.slice(1, -1);
    for (const line of body) expect(line).toMatch(/^ {3}\S/u);
    expect(hash(body.map((line) => line.slice(3)).join(" "))).toBe(APPROVED_BODY_SHA256);
  });

  it("reconstructs the exact 20.6.48 bytes by removing the rule and revision and restoring the version", async () => {
    const text = await loadHrp20_6_49();
    const previous = undoSizeInContextOfAlternatives(text);
    expect(hash(previous)).toBe(HRP_20_6_48_SHA256);
    expect(undoSizeInContextOfAlternatives(previous)).toBe(previous);
  });
});

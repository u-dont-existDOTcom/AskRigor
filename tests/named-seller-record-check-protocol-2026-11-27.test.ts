import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { loadProtocol, loadProtocolSnapshot, protocolNamedElements } from "@askrigor/protocol";

import { HRP_20_6_49_SHA256, undoNamedSellerRecordCheck } from "./helpers/undo-named-seller-record-check.js";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
// SHA-256 of the rule body in owner answer 428b, before wrapping it to match its neighbors.
const APPROVED_BODY_SHA256 = "1f49409ca27c85d56432bf5f0fbce09e2d932477187ca4a5852590a128b78ce2";

describe("HRP 20.6.50 NamedSellerRecordCheck (owner answer 428b)", () => {
  it("derives the current manifest and puts the new revision first", async () => {
    const { text, manifest } = await loadProtocolSnapshot("hrp");
    expect(manifest).toEqual({
      name: "HRP", version: "20.6.50", revisionDate: "2026-11-27", sha256: hash(text),
    });
    expect(text).toContain(' <RevisionHistory>\n  <Revision version="20.6.50" priority="Critical">\n' +
      "   Owner-approved question 428 (2026-11-27, answer b)");
  });

  it("adds the approved wording immediately after ProductQuality", async () => {
    const text = await loadProtocol("hrp");
    const rules = protocolNamedElements(text, "NamedSellerRecordCheck");
    expect(rules).toHaveLength(1);
    const rule = rules[0]!;
    expect(rule).toMatchObject({ tag: "Rule", section: "MedicationSupplementBotanicalSafety" });

    const [quality] = protocolNamedElements(text, "ProductQuality");
    const [stacking] = protocolNamedElements(text, "NoProtocolStacking");
    const bytes = Buffer.from(text);
    expect(bytes.subarray(quality!.byte_end_exclusive, rule.byte_start).toString("utf8")).toBe("\n\n  ");
    expect(bytes.subarray(rule.byte_end_exclusive, stacking!.byte_start).toString("utf8")).toBe("\n\n  ");

    const lines = bytes.subarray(rule.byte_start, rule.byte_end_exclusive).toString("utf8").split("\n");
    expect(lines[0]).toBe('<Rule name="NamedSellerRecordCheck" priority="Critical">');
    expect(lines.at(-1)).toBe("  </Rule>");
    const body = lines.slice(1, -1);
    for (const line of body) expect(line).toMatch(/^ {3}\S/u);
    expect(hash(body.map((line) => line.slice(3)).join(" "))).toBe(APPROVED_BODY_SHA256);
  });

  it("reconstructs the exact 20.6.49 bytes by removing the rule and revision and restoring the version", async () => {
    const text = await loadProtocol("hrp");
    const previous = undoNamedSellerRecordCheck(text);
    expect(hash(previous)).toBe(HRP_20_6_49_SHA256);
    expect(undoNamedSellerRecordCheck(previous)).toBe(previous);
  });
});

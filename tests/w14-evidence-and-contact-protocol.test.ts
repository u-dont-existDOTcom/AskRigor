import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { getProtocolManifest, loadProtocol } from "@askrigor/protocol";
import { undoW14EvidenceAndContact } from "./helpers/undo-w14-evidence-and-contact.js";

describe("approved source appraisal and author contact guidance", () => {
  it("delivers the change and preserves the previous protocol when the edits are undone", async () => {
    const current = await loadProtocol("hrp");
    const prior = undoW14EvidenceAndContact(current);
    expect(XMLValidator.validate(current)).toBe(true);
    const { hrp } = JSON.parse(await readFile(new URL(
      "./fixtures/protocol-edits/2026-12-01-w14-evidence-and-contact.json", import.meta.url,
    ), "utf8")) as { hrp: { edits: Array<[string, string]> } };
    expect(hrp.edits.reduce((text, [before, after]) => {
      expect(text.split(before)).toHaveLength(2);
      return text.replace(before, () => after);
    }, prior)).toBe(current);
    expect(current).toContain("Owner-approved bug-triage repairs (463a, 3 Dec 2026)");
    expect(createHash("sha256").update(prior).digest("hex")).toBe("bf035851ef87b0de24293c78836605696c3fbe7982286e2fb4ccbcb262034463");
    expect(await getProtocolManifest("hrp")).toMatchObject({
      version: "20.6.56", revisionDate: "2026-12-03", sha256: createHash("sha256").update(current).digest("hex"),
    });
    expect(current).toContain("reader any verified article and supplement links");
    expect(current).toContain("the named recipient and message before sending correspondence");
    expect(current).toContain("Before drafting a substantive critique for the authors, read the decisive primary evidence");
    expect(current).not.toContain("For each claim that could change the decision, link the actual reported evidence");
    expect(current).toContain("their exact authorization in later_inputs.full_research_authorization");
    expect(current).toContain("pages in later_inputs.full_research_pending");
    expect(current).toContain("in later_inputs.community_reading");
    expect(prior).not.toContain("before sending correspondence.");
    const finalSelfCheck = (text: string) => text.match(/<FinalSelfCheck[\s\S]*?<\/FinalSelfCheck>/u)?.[0];
    expect(finalSelfCheck(current)).toBeDefined();
    expect(finalSelfCheck(current)).toBe(finalSelfCheck(prior));
  });
});

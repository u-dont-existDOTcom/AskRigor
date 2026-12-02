import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { getProtocolManifest, loadProtocol, protocolNamedElements } from "@askrigor/protocol";
import { undoForumCommercialBias } from "./helpers/undo-forum-commercial-bias.js";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const element = (text: string, name: string) => protocolNamedElements(text, name)
  .map((e) => Buffer.from(text, "utf8").subarray(e.byte_start, e.byte_end_exclusive).toString("utf8"));

describe("commercial bias in the deep forum audit prompt (owner question 455, part 3a)", () => {
  it("changes one template sentence and the version, and nothing else, byte for byte", async () => {
    const current = await loadProtocol("hrp");
    const recorded = JSON.parse(await readFile(new URL("./fixtures/protocol-edits/2026-12-02-forum-commercial-bias.json",
      import.meta.url), "utf8")).hrp;
    expect(XMLValidator.validate(current)).toBe(true);
    const previous = undoForumCommercialBias(current);
    expect(hash(previous)).toBe("6b202fd71285681899ad1a6ef5498cb5b4d5237697689b3a9362e9c06dc5abee");
    expect(recorded.edits.reduce((text: string, [before, after]: [string, string]) => text.replace(before, after), previous))
      .toBe(current);
    expect(await getProtocolManifest("hrp")).toEqual({ name: "HRP", version: "20.6.55", revisionDate: "2026-12-02",
      sha256: recorded.to.sha256 });
  });

  it("names commercial bias in the template, as the bias rule it follows does", async () => {
    const text = await loadProtocol("hrp");
    const template = element(text, "DeepForumAuditActivationPrompt");
    expect(template).toHaveLength(1);
    const body = template[0]!.replace(/\s+/gu, " ");
    expect(body).toContain("State platform-access, moderation, commercial, survivor, publication, and missing-denominator biases.");
    expect(element(text, "CommercialAndCommunityBias")[0]).toContain("vendor ownership");
    const previous = undoForumCommercialBias(text);
    expect(previous.replace(/\s+/gu, " ")).not.toContain("moderation, commercial, survivor");
  });

  it("leaves every other element unchanged: the changed bytes sit in the version line, the new revision and the template", async () => {
    const text = await loadProtocol("hrp");
    const previous = undoForumCommercialBias(text);
    const names = ["CommercialAndCommunityBias", "TieredInclusionInsteadOfPrematureExclusion", "SourceBudget",
      "ModeSpecificPromptAndHandoff", "OpenDiscoveryBeforeShortlist"];
    for (const name of names) {
      expect(element(text, name)).toHaveLength(1);
      expect(element(text, name)).toEqual(element(previous, name));
    }
  });
});

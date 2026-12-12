import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import {
  loadProtocolSectionSnapshot, protocolSections, protocolTextPage,
} from "@askrigor/protocol";
import { undoOrdinaryLogicUniversal } from "./helpers/undo-ordinary-logic-universal.js";
import { undoCollectionRules455Universal } from "./helpers/undo-collection-rules-455.js";
import { undoPrecautionaryAdviceTradeoff } from "./helpers/undo-precautionary-advice.js";

// Source, preservation and delivery tests. These do not evaluate a model's judgment.
const ROOT = new URL("../", import.meta.url);
const BEFORE = "e313306b09da7e359ea326a44c3850af020acbb2550c30bb2cddf46dc6074d9e";
const AFTER = "771c9d8319650617ac62caeb1c2eb1e658f43736db6b6d261933458ebae55ad8";
const CHANGED = [
  "instruction_obligation_lifecycle", "revision_history", "comparison_integrity_gate",
  "reasoning_selection", "adaptive_workflow", "corrections_and_calibration",
];
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

describe("ordinary logic clarification source and delivery contract", () => {
  it("loads the complete validated canonical revision with its own manifest", async () => {
    const snapshot = await loadProtocolSectionSnapshot("universal");
    expect(snapshot.text).toBe(await readFile(new URL("protocols/Universal_Instructions.xml", ROOT), "utf8"));
    expect(XMLValidator.validate(snapshot.text)).toBe(true);
    expect(snapshot.manifest).toMatchObject({
      version: "20.5.49", revisionDate: "2026-12-12", sha256: hash(snapshot.text),
    });
    expect(hash(undoCollectionRules455Universal(snapshot.text))).toBe(AFTER);
  });

  it("reconstructs the exact prior canonical bytes, with no unrelated changes", async () => {
    const text = undoCollectionRules455Universal((await loadProtocolSectionSnapshot("universal")).text);
    const prior = await undoOrdinaryLogicUniversal(text);
    expect(hash(prior)).toBe(BEFORE);
    expect(XMLValidator.validate(prior)).toBe(true);
    const fixture = JSON.parse(await readFile(new URL(
      "tests/fixtures/protocol-edits/2026-12-01-ordinary-logic-universal.json", ROOT,
    ), "utf8")).universal as { edits: Array<[string, string]> };
    expect(fixture.edits).toHaveLength(8);
    const reapplied = fixture.edits.reduce((current, [before, after]) => {
      expect(current.split(before)).toHaveLength(2);
      return current.replace(before, () => after);
    }, prior);
    expect(reapplied).toBe(text);
  });

  it("changes only five existing rule owners and their revision note", async () => {
    const text = undoCollectionRules455Universal((await loadProtocolSectionSnapshot("universal")).text);
    const sections = protocolSections("universal", text);
    const before = protocolSections("universal", await undoOrdinaryLogicUniversal(text));
    expect(sections.map(({ name, core, runtime }) => ({ name, core, runtime })))
      .toEqual(before.map(({ name, core, runtime }) => ({ name, core, runtime })));
    expect(sections.filter((section, i) => section.sha256 !== before[i]!.sha256)
      .map((section) => section.name)).toEqual(CHANGED);
    const bytes = Buffer.from(text);
    for (const section of sections.filter((item) => CHANGED.includes(item.name))) {
      const scope = bytes.subarray(section.byte_start, section.byte_end_exclusive);
      const pages = Array.from({ length: section.pages }, (_, i) => protocolTextPage(scope, i + 1));
      expect(pages.map((page) => page.text).join("")).toBe(scope.toString("utf8"));
      expect(pages.at(-1)!.complete).toBe(true);
      expect(pages[0]!.scope_sha256).toBe(section.sha256);
    }
  });

  it("keeps the full health research protocol byte-for-byte unchanged", async () => {
    const hrp = await readFile(new URL("protocols/HRP_Full.xml", ROOT), "utf8");
    expect(hash(undoPrecautionaryAdviceTradeoff(hrp))).toBe("6b202fd71285681899ad1a6ef5498cb5b4d5237697689b3a9362e9c06dc5abee");
  });
});

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { XMLValidator } from "fast-xml-parser";
import { loadProtocolSectionSnapshot, protocolNamedElements, protocolSections, protocolTextPage,
  PROTOCOL_PAGE_MAX_BYTES } from "../packages/protocol/src/index.js";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";
import { undoW226Universal } from "./helpers/undo-w226-tool-list-currency.js";
import { undoW230 } from "./helpers/undo-w230-protocol-currency.js";

const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const oldWords = [
  "At the start of research, compare the versions named at the top of the AskRigor tool list with the protocol versions",
  "just loaded. If the tool list is older, tell the user before researching: this chat's AskRigor tools are out of date,",
  "newer checks cannot run in it, and a new chat or a refreshed connector fixes that. Continue in this chat only if the",
  "user chooses to, and then say which checks could not run."
].join("\n");
const proposedWords = [
  "At the start of research, send get_protocol_manifest the tool_list_version its field description gives. If the result",
  "shows that this app's copy of AskRigor's tools is out of date, tell the user before researching, in the words the result",
  "gives, and add that newer checks cannot run in this chat. Continue in it only if the user chooses to, and then say which",
  "checks could not run. Otherwise don't mention the tool list."
].join("\n");
const tag = '<rule name="ToolListCurrency" priority="Critical">';
const rule = (body: string) => `${tag}\n${body}\n</rule>`;
type Delta = { from: { version: string; sha256: string }; to: { version: string; sha256: string };
  edits: Array<[string, string]> };
const { universal: delta } = JSON.parse(readFileSync(new URL(
  "./fixtures/protocol-edits/2026-12-27-w226-tool-list-currency.json", import.meta.url), "utf8")) as { universal: Delta };
const slice = (text: string, range: { byte_start: number; byte_end_exclusive: number }) =>
  Buffer.from(text).subarray(range.byte_start, range.byte_end_exclusive).toString("utf8");

describe("lesson 131: proposed tool-list currency words", () => {
  it("replaces only the rule body and version history, retaining the exact prior bytes", async () => {
    const live = await loadProtocolSectionSnapshot("universal");
    await expectCurrentProtocol("universal", live);
    const text = undoW230(live.text, "universal");
    const snap = { text, sections: protocolSections("universal", text) };
    const previous = undoW226Universal(snap.text);
    expect(XMLValidator.validate(snap.text)).toBe(true);
    expect(XMLValidator.validate(previous)).toBe(true);
    expect(delta.from.version).toBe("20.5.53");
    expect(delta.to.version).toBe("20.5.54");
    expect(hash(previous)).toBe(delta.from.sha256);
    expect(undoW226Universal(previous)).toBe(previous);
    expect(delta.edits).toHaveLength(3);
    expect(delta.edits[0]).toEqual([oldWords, proposedWords]);
    expect(delta.edits[1]![0]).toBe('<Protocol name="AskRigor.com universal saved instructions" version="20.5.53" revisionDate="2026-12-27"');
    expect(delta.edits[1]![1]).toBe('<Protocol name="AskRigor.com universal saved instructions" version="20.5.54" revisionDate="2026-12-27"');
    expect(delta.edits[2]![0]).toBe("<revision_history>\n");
    expect(delta.edits[2]![1]).toMatch(/^<revision_history>\n<revision version="20\.5\.54" priority="Critical">\nProposed, lesson 131[^<]+<\/revision>\n$/u);
    const replay = delta.edits.reduce((text, [before, after]) => {
      expect(text.split(before)).toHaveLength(2);
      return text.replace(before, () => after);
    }, previous);
    expect(replay).toBe(snap.text);
    expect(previous).toContain(rule(oldWords));
    expect(snap.text).toContain(rule(proposedWords));
    expect(oldWords.length).toBe(409);
    expect(proposedWords.length).toBe(420);
    expect(snap.text.match(/<rule name="ToolListCurrency"/gu)).toHaveLength(1);
  });

  it("serves the entire proposed rule and its section in one page, without enlarging the core", async () => {
    const live = await loadProtocolSectionSnapshot("universal");
    await expectCurrentProtocol("universal", live);
    const text = undoW230(live.text, "universal");
    const snap = { text, sections: protocolSections("universal", text) };
    const previous = undoW226Universal(snap.text);
    const matches = protocolNamedElements(snap.text, "ToolListCurrency");
    expect(matches).toHaveLength(1);
    expect(matches[0]!.section).toBe("canonical_protocol_execution_gate");
    const named = slice(snap.text, matches[0]!);
    expect(named).toBe(rule(proposedWords));
    expect(Buffer.byteLength(named)).toBe(479);
    const section = snap.sections.find(({ name }) => name === matches[0]!.section)!;
    expect(section).toMatchObject({ bytes: 5290, pages: 1, runtime: true, core: false });
    for (const text of [named, slice(snap.text, section)]) {
      expect(Buffer.byteLength(text)).toBeLessThanOrEqual(PROTOCOL_PAGE_MAX_BYTES);
      expect(protocolTextPage(Buffer.from(text), 1)).toMatchObject({ complete: true, page_count: 1, text });
    }
    const core = (text: string) => protocolSections("universal", text).filter(s => s.core)
      .map(s => slice(text, s)).join("\n\n");
    expect(core(snap.text)).toBe(core(previous));
    expect(Buffer.byteLength(core(snap.text))).toBe(30_734);
  });
});

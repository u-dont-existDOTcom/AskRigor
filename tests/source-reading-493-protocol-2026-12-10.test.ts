import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import {
  getProtocolManifest, loadProtocol, PROTOCOL_PAGE_MAX_BYTES, protocolNamedElements, protocolSections, protocolTextPage
} from "@askrigor/protocol";

import { undoSourceReading493Hrp, undoSourceReading493Universal } from "./helpers/undo-source-reading-493.js";

// Owner answer 493 2b (10 Dec 2026): "change the wording in place. The rule covers any source an answer uses as
// evidence, in any field, and the four end-of-answer sentences gain one exception: how each source was read goes beside
// the source." HRP 20.6.54 -> 20.6.55 and Universal 20.5.48 -> 20.5.49; the wording is a draft the owner sees before
// release.
const hash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const element = (text: string, name: string) => protocolNamedElements(text, name)
  .map((e) => Buffer.from(text, "utf8").subarray(e.byte_start, e.byte_end_exclusive).toString("utf8"));
const flat = (value: string) => value.replace(/\s+/gu, " ");
type Delta = { from: { version: string; sha256: string }; to: { version: string; sha256: string };
  edits: Array<[string, string]> };
const recorded = async (): Promise<{ hrp: Delta; universal: Delta }> => JSON.parse(await readFile(new URL(
  "./fixtures/protocol-edits/2026-12-10-source-reading-493.json", import.meta.url), "utf8"));
const replay = (text: string, edits: Array<[string, string]>) => edits.reduce((value, [before, after]) => {
  expect(value.split(before)).toHaveLength(2);
  return value.replace(before, () => after);
}, text);
const coreServed = (name: "hrp" | "universal", text: string) => {
  const bytes = Buffer.from(text, "utf8");
  return protocolSections(name, text).filter(({ core }) => core)
    .map(({ byte_start: start, byte_end_exclusive: end }) => bytes.subarray(start, end).toString("utf8")).join("\n\n");
};

describe("owner answer 493 2b: how each source was read goes beside the source (10 Dec 2026)", () => {
  it("binds both versions to their bytes: the recorded edits take 20.6.54 and 20.5.48 to the running files", async () => {
    const { hrp, universal } = await recorded();
    const runningHrp = await loadProtocol("hrp");
    const runningUniversal = await loadProtocol("universal");
    expect(XMLValidator.validate(runningHrp)).toBe(true);
    expect(XMLValidator.validate(runningUniversal)).toBe(true);
    expect(hash(runningHrp)).toBe("1b3288b1e2e0430ef2e72ad449c9b88dde76533d93abbede6f11ea4672d0970a");
    expect(hash(runningUniversal)).toBe("d414731ab227f53627f1526fd6dc3cc1d607e5ba176dd4ec03ac1355e12a0106");
    expect(hrp.to.sha256).toBe(hash(runningHrp));
    expect(universal.to.sha256).toBe(hash(runningUniversal));
    // The bytes before: HRP 20.6.54 and Universal 20.5.48 as main had them at 578cc6fd.
    expect(hash(undoSourceReading493Hrp(runningHrp))).toBe("68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad");
    expect(hash(undoSourceReading493Universal(runningUniversal)))
      .toBe("0016ccbd9d3d638624df0200ad452375502dbf97d8aa93a1a9d54e1f1ff8a654");
    expect(replay(undoSourceReading493Hrp(runningHrp), hrp.edits)).toBe(runningHrp);
    expect(replay(undoSourceReading493Universal(runningUniversal), universal.edits)).toBe(runningUniversal);
    // Six HRP edits (the version, the revision entry and the four sentences) and three Universal ones; nothing else.
    expect(hrp.edits).toHaveLength(6);
    expect(universal.edits).toHaveLength(3);
    expect(await getProtocolManifest("hrp")).toEqual({ name: "HRP", version: "20.6.55", revisionDate: "2026-12-10",
      sha256: hash(runningHrp) });
    expect(await getProtocolManifest("universal")).toEqual({ name: "AskRigor.com universal saved instructions",
      version: "20.5.49", revisionDate: "2026-12-10", sha256: hash(runningUniversal) });
  });

  it("widens StudyReadDepthDisclosure to any source used as evidence, beside the source, and keeps the rest", async () => {
    const text = await loadProtocol("hrp");
    const rule = element(text, "StudyReadDepthDisclosure");
    expect(rule).toHaveLength(1);
    const body = flat(rule[0]!);
    const sentence = "When an answer uses any source as evidence, in any field, say beside the source, where the answer " +
      "first uses it as evidence, or in the same evidence table, what was actually read:";
    expect(body).toContain(`<Rule name="StudyReadDepthDisclosure" priority="Critical"> ${sentence} the full text with`);
    expect(body).not.toContain("When a study supports a treatment claim or a ranking");
    const previous = flat(element(undoSourceReading493Hrp(text), "StudyReadDepthDisclosure")[0]!);
    const rest = (value: string) => value.slice(value.indexOf(" the full text with its methods and results"));
    expect(rest(body)).toBe(rest(previous));
    // Still in UniversalFullTextAcquisitionProtocol, where it was.
    expect(protocolNamedElements(text, "StudyReadDepthDisclosure")[0]!.section)
      .toBe(protocolNamedElements(undoSourceReading493Hrp(text), "StudyReadDepthDisclosure")[0]!.section);
  });

  it("gives each of the four end-of-answer sentences the one exception, in its place", async () => {
    const hrp = await loadProtocol("hrp");
    expect(flat(element(hrp, "CompletionDisclosure")[0]!)).toContain("uncertainty at the claim it affects; " +
      "research-process status in the LimitsNote, except how each source was read, which goes beside the source " +
      "(StudyReadDepthDisclosure). Never claim full HRP completion");
    expect(flat(element(hrp, "LimitsNote")[0]!)).toContain("add one short plain-language limits note near the end; " +
      "otherwise omit it. How each source was read goes beside the source (StudyReadDepthDisclosure), not in this " +
      "note. Say whether the conclusion is complete or provisional;");
    expect(element(hrp, "FS190")).toEqual(["<Check id=\"FS190\">Keep internal codes, lock names, sampling terms, and " +
      "protocol preambles or openers out of the ordinary answer; put research-process status in one short " +
      "plain-language limits note near the end, except how each source was read, which goes beside the source; give " +
      "every audited video a linked title.</Check>"]);
    const universal = await loadProtocol("universal");
    const style = flat(element(universal, "output_style")[0] ?? universal.slice(universal.indexOf("<output_style>"),
      universal.indexOf("</output_style>")));
    expect(style).toContain("counts of what was read, caveats about the whole answer and offers of more research go " +
      "last, but how each source was read goes beside the source.");
    // "counts of what was read" is also in an older revision entry, which stays as it was.
    expect(universal.split("counts of what was read")).toHaveLength(4);
    expect(undoSourceReading493Universal(universal).split("counts of what was read")).toHaveLength(3);
  });

  it("adds one revision entry to each, naming owner answer 493 2b and the sentences it changed", async () => {
    const hrp = await loadProtocol("hrp");
    const universal = await loadProtocol("universal");
    const hrpEntry = flat(hrp.slice(hrp.indexOf('<Revision version="20.6.55"'), hrp.indexOf('<Revision version="20.6.54"')));
    for (const words of ["Owner answer 493 2b (10 Dec 2026)", "StudyReadDepthDisclosure", "CompletionDisclosure",
      "LimitsNote and FS190"]) expect(hrpEntry).toContain(words);
    expect(hrp.indexOf('<Revision version="20.6.55"')).toBeLessThan(hrp.indexOf('<Revision version="20.6.54"'));
    const universalEntry = universal.slice(universal.indexOf('<revision version="20.5.49"'),
      universal.indexOf('<revision version="20.5.48"'));
    expect(universalEntry).toContain("Owner answer 493 2b (10 Dec 2026): output_style");
  });

  it("leaves HRP's always-loaded core byte for byte the same, and keeps Universal's within one page", async () => {
    const hrp = await loadProtocol("hrp");
    expect(coreServed("hrp", hrp)).toBe(coreServed("hrp", undoSourceReading493Hrp(hrp)));
    expect(Buffer.byteLength(coreServed("hrp", hrp))).toBe(39_995);
    const universal = await loadProtocol("universal");
    const before = Buffer.byteLength(coreServed("universal", undoSourceReading493Universal(universal)));
    const after = Buffer.byteLength(coreServed("universal", universal));
    expect([before, after]).toEqual([27_467, 27_520]);
    expect(after).toBeLessThanOrEqual(PROTOCOL_PAGE_MAX_BYTES);
    expect(protocolTextPage(Buffer.from(coreServed("universal", universal)), 1)).toMatchObject({ complete: true });
  });
});

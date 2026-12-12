import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import {
  getProtocolManifest, loadProtocol, PROTOCOL_PAGE_MAX_BYTES, protocolNamedElements, protocolSections, protocolTextPage
} from "@askrigor/protocol";

import { undoSourceReading493Hrp, undoSourceReading493Universal } from "./helpers/undo-source-reading-493.js";

// Owner answers 493 2b and 519a (12 Dec 2026): "change the wording in place. The rule covers any source an answer uses as
// evidence, in any field, and the four end-of-answer sentences gain one exception: how each source was read goes beside
// the source." HRP 20.6.54 -> 20.6.55 and Universal 20.5.48 -> 20.5.49; the owner approved the final words on 12 Dec.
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
    expect(hash(runningHrp)).toBe("664bba72bbe59eb33f8137eafe7998c8e062dfea2da39e21ef83384c48e7c76c");
    expect(hash(runningUniversal)).toBe("b6dbe904c3cbcf95e4f16dd28b786c5404eda43698786309e31d1211a40e4b82");
    expect(hrp.to.sha256).toBe(hash(runningHrp));
    expect(universal.to.sha256).toBe(hash(runningUniversal));
    // The bytes before: HRP 20.6.54 and Universal 20.5.48 as main had them at 578cc6fd.
    expect(hash(undoSourceReading493Hrp(runningHrp))).toBe("68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad");
    expect(hash(undoSourceReading493Universal(runningUniversal)))
      .toBe("0016ccbd9d3d638624df0200ad452375502dbf97d8aa93a1a9d54e1f1ff8a654");
    expect(replay(undoSourceReading493Hrp(runningHrp), hrp.edits)).toBe(runningHrp);
    expect(replay(undoSourceReading493Universal(runningUniversal), universal.edits)).toBe(runningUniversal);
    // Seven HRP edits (the version, the revision entry and the five passages) and three Universal ones; nothing else.
    expect(hrp.edits).toHaveLength(7);
    expect(universal.edits).toHaveLength(3);
    expect(await getProtocolManifest("hrp")).toEqual({ name: "HRP", version: "20.6.55", revisionDate: "2026-12-12",
      sha256: hash(runningHrp) });
    expect(await getProtocolManifest("universal")).toEqual({ name: "AskRigor.com universal saved instructions",
      version: "20.5.49", revisionDate: "2026-12-12", sha256: hash(runningUniversal) });
  });

  it("widens StudyReadDepthDisclosure to any source used as evidence, beside the source, and keeps the rest", async () => {
    const text = await loadProtocol("hrp");
    const rule = element(text, "StudyReadDepthDisclosure");
    expect(rule).toHaveLength(1);
    const body = flat(rule[0]!);
    expect(body).toContain("say how it was read in a few words in parentheses right after the source's name or citation, at its first use as evidence");
    expect(body).toContain("only a search result, only a secondary description, or not read for this answer; and whether its method audit was validated, or that it was not audited.");
    expect(body).toContain("Sources named together and read the same way can share one note.");
    const previous = flat(element(undoSourceReading493Hrp(text), "StudyReadDepthDisclosure")[0]!);
    const rest = (value: string) => value.slice(value.indexOf("A full text that is available"));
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
    expect(flat(element(hrp, "LimitsNote")[0]!)).toContain("How each source was read goes beside the source " +
      "(StudyReadDepthDisclosure). This note does not repeat it source by source; it still names any gap in what was read that could change the answer.");
    expect(flat(element(hrp, "FS190")[0]!)).toContain("near the end, except how each source was read, which goes beside the source (StudyReadDepthDisclosure); give every audited video a linked title.");
    expect(hrp).toContain("how each source was read beside the source, and other research-process limits in one short note near the end.");
    const universal = await loadProtocol("universal");
    const style = flat(element(universal, "output_style")[0] ?? universal.slice(universal.indexOf("<output_style>"),
      universal.indexOf("</output_style>")));
    expect(style).toContain("counts of what was read, caveats about the whole answer and offers of more research go " +
      "last. How each source was read does not go last.");
    // "counts of what was read" is also in an older revision entry, which stays as it was.
    expect(universal.split("counts of what was read")).toHaveLength(3);
    expect(undoSourceReading493Universal(universal).split("counts of what was read")).toHaveLength(3);
  });

  it("adds one revision entry to each, naming owner answer 493 2b and the sentences it changed", async () => {
    const hrp = await loadProtocol("hrp");
    const universal = await loadProtocol("universal");
    const hrpEntry = flat(hrp.slice(hrp.indexOf('<Revision version="20.6.55"'), hrp.indexOf('<Revision version="20.6.54"')));
    for (const words of ["Owner answers 493 2b and 519a (12 Dec 2026)", "StudyReadDepthDisclosure", "CompletionDisclosure",
      "LimitsNote, FS190 and OutputFormatting"]) expect(hrpEntry).toContain(words);
    expect(hrp.indexOf('<Revision version="20.6.55"')).toBeLessThan(hrp.indexOf('<Revision version="20.6.54"'));
    const universalEntry = universal.slice(universal.indexOf('<revision version="20.5.49"'),
      universal.indexOf('<revision version="20.5.48"'));
    expect(universalEntry).toContain("Owner answers 493 2b and 519a (12 Dec 2026): output_style");
  });

  it("leaves HRP's always-loaded core byte for byte the same, and keeps Universal's within one page", async () => {
    const hrp = await loadProtocol("hrp");
    expect(coreServed("hrp", hrp)).toBe(coreServed("hrp", undoSourceReading493Hrp(hrp)));
    expect(Buffer.byteLength(coreServed("hrp", hrp))).toBe(39_995);
    const universal = await loadProtocol("universal");
    const before = Buffer.byteLength(coreServed("universal", undoSourceReading493Universal(universal)));
    const after = Buffer.byteLength(coreServed("universal", universal));
    expect([before, after]).toEqual([27_467, 28_654]);
    expect(after).toBeLessThanOrEqual(PROTOCOL_PAGE_MAX_BYTES);
    expect(protocolTextPage(Buffer.from(coreServed("universal", universal)), 1)).toMatchObject({ complete: true });
  });
});

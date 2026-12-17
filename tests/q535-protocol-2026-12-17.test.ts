import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { getProtocolManifest, loadProtocolSectionSnapshot, protocolSections, type ProtocolSection } from "@askrigor/protocol";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { undoQ535Hrp } from "./helpers/undo-q535.js";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const bytes = (text: string, section: ProtocolSection) =>
  Buffer.from(text).subarray(section.byte_start, section.byte_end_exclusive).toString("utf8");
const words = (text: string) => text.replace(/\s+/gu, " ").trim();
const SENTENCE = "When you cite a study's p-values, intervals, adjusted estimates or 'significant' results without having read text that " +
  "names the analysis behind them, give them as reported and say beside them, or in the same table, that the analysis was " +
  "not seen or not named, so they are unchecked, and why that matters for this design when it does. Do not suggest an " +
  "error you have not seen.";

describe("Owner answer 535 (draft for confirmation try)", () => {
  it("adds the exact approved sentence to StudyReadDepthDisclosure, once", async () => {
    const { text } = await loadProtocolSectionSnapshot("hrp");
    const rule = text.match(/<Rule name="StudyReadDepthDisclosure"[^>]*>[\s\S]*?<\/Rule>/u)?.[0];
    expect(rule).toBeDefined();
    expect(words(rule!)).toContain("happened. " + SENTENCE + " Say who paid for each key study,");
    expect(words(text).split(SENTENCE)).toHaveLength(2);
  });

  it("replaces only the lead-receipt sentence with the owner's exact search words", async () => {
    const { text } = await loadProtocolSectionSnapshot("hrp");
    const rule = words(text.match(/<Rule name="MandatoryProviderNeutralFullTextEscalation"[^>]*>[\s\S]*?<\/Rule>/u)![0]);
    const search = "a validated audit receipt for each key study, or a lead receipt. Run the exact public-copy search yourself before asking for one, and list only the searches you " +
      "ran: the server signs it once they are listed and either no route failed or a full-text service still failed when tried " +
      "again at least a minute later; the answer then says the service failed, not that the study is unavailable.";
    expect(rule).toContain(search);
    expect(words(text).split(search)).toHaveLength(2);
    expect(rule).not.toContain("which the server signs only after the exact public-copy search is recorded");
  });

  it("replays the exact unique byte edits, preserving all other bytes and Universal", async () => {
    const { text, manifest, sections } = await loadProtocolSectionSnapshot("hrp");
    const { hrp } = JSON.parse(await readFile(new URL("./fixtures/protocol-edits/2026-12-17-q535.json", import.meta.url), "utf8"));
    expect(XMLValidator.validate(text)).toBe(true);
    expect(manifest).toMatchObject(hrp.to);
    expect(hash(text)).toBe(hrp.to.sha256);
    const prior = undoQ535Hrp(text);
    expect(hash(prior)).toBe("68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad");
    expect(undoQ535Hrp(prior)).toBe(prior);
    expect(hrp.edits).toHaveLength(4);
    let replay = prior;
    for (const [before, after] of hrp.edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(text);
    const previous = protocolSections("hrp", prior);
    expect(sections.map(s => s.name)).toEqual(previous.map(s => s.name));
    // The rule lives outside the execution core. Only its containing section and revision history may differ.
    for (const [i, section] of sections.entries()) {
      const old = bytes(prior, previous[i]!);
      if (!old.includes('<Rule name="StudyReadDepthDisclosure"') &&
          !old.includes('<Rule name="MandatoryProviderNeutralFullTextEscalation"') && !old.includes('<RevisionHistory>')) {
        expect(bytes(text, section)).toBe(old);
      }
    }
    expect(await getProtocolManifest("universal")).toMatchObject({ version: "20.5.49",
      sha256: "86d616c401b60f3c57c363e9a8a481e6868dc28b1d3002082ead53437ec5df31" });
  });
});

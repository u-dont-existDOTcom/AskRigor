import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { loadProtocolSectionSnapshot, protocolSections, type ProtocolSection } from "@askrigor/protocol";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { undoSpreadAndOnePersonTrials } from "./helpers/undo-spread-and-one-person-trials.js";
import { undoSourceReading493Universal } from "./helpers/undo-source-reading-493.js";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";
import { loadProtocol } from "@askrigor/protocol";
import { undoCheckFit483aUniversal } from "./helpers/undo-check-fit-483a.js";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const bytes = (text: string, section: ProtocolSection) =>
  Buffer.from(text).subarray(section.byte_start, section.byte_end_exclusive).toString("utf8");
const NAME = "corrections_and_calibration";
const BEFORE = "0016ccbd9d3d638624df0200ad452375502dbf97d8aa93a1a9d54e1f1ff8a654";
const AFTER = "86d616c401b60f3c57c363e9a8a481e6868dc28b1d3002082ead53437ec5df31";

describe("the rule for a check that does not fit (owner answer 483a)", () => {
  it("pins the standalone paragraph and first revision entry as exact bytes", async () => {
    const snapshot = await loadProtocolSectionSnapshot("universal");
    const text = undoSourceReading493Universal(snapshot.text);
    const sections = protocolSections("universal", text);
    const corrections = bytes(text, sections.find(s => s.name === NAME)!);
    const rule = corrections.match(/offer no report\.\n\n([^\n]+)\n\nWhen I identify a numerical inconsistency/u)?.[1];
    expect(rule).toBeDefined();
    expect(text.split(rule!)).toHaveLength(2);
    expect(hash(rule!)).toBe("5c903d779c06734d6c5b1a4a29a5319bb7d034e59770fbacdf646f1be9728d85");
    const revision = text.match(/<revision_history>\n(<revision [^>]+>\n[^\n]+\n<\/revision>)/u)?.[1];
    expect(revision).toBeDefined();
    expect(hash(revision!)).toBe("b448ac49f8aeb3404691d6be2bfb5e04fffa025390e4886a80a4f72a179b36e0");
  });

  it("pins both manifests and replays exactly three unique edits over the verified rewind", async () => {
    const snapshot = await loadProtocolSectionSnapshot("universal");
    await expectCurrentProtocol("universal", snapshot);
    const text = undoSourceReading493Universal(snapshot.text);
    expect(XMLValidator.validate(text)).toBe(true);
    expect(text).toContain('version="20.5.49" revisionDate="2026-12-09"');
    expect(hash(text)).toBe(AFTER);
    const hrp = await loadProtocol("hrp");
    await expectCurrentProtocol("hrp", hrp);
    expect(hash(undoSpreadAndOnePersonTrials(hrp))).toBe("68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad");
    const prior = undoCheckFit483aUniversal(text);
    expect(hash(prior)).toBe(BEFORE);
    expect(undoCheckFit483aUniversal(prior)).toBe(prior);
    const { universal } = JSON.parse(await readFile(new URL(
      "./fixtures/protocol-edits/2026-12-09-check-fit-483a.json", import.meta.url), "utf8"));
    expect(universal.edits).toHaveLength(3);
    let replay = prior;
    for (const [before, after] of universal.edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(text);
  });

  it("preserves all other sections and fits every core section on one page", async () => {
    const snapshot = await loadProtocolSectionSnapshot("universal");
    const text = undoSourceReading493Universal(snapshot.text);
    const sections = protocolSections("universal", text);
    const prior = undoCheckFit483aUniversal(text);
    const previous = protocolSections("universal", prior);
    expect(previous).toHaveLength(40);
    expect(sections.map(s => s.name)).toEqual(previous.map(s => s.name));
    for (const [i, section] of sections.entries()) {
      if (section.name !== NAME && section.name !== "revision_history") {
        expect(bytes(text, section)).toBe(bytes(prior, previous[i]!));
      }
    }
    expect(previous.find(s => s.name === NAME)?.bytes).toBe(3498);
    expect(sections.find(s => s.name === NAME)).toMatchObject({ core: true, bytes: 4727 });
    const core = sections.filter(s => s.core);
    expect(core.reduce((sum, s) => sum + s.bytes, 0)).toBe(28680);
    for (const section of core) expect(section.pages, section.name).toBe(1);
  });

  it("serves the exact corrections section through load_protocol", async () => {
    const { text, sections } = await loadProtocolSectionSnapshot("universal");
    const section = sections.find(s => s.name === NAME)!;
    const server = createAskRigorServer("standard", { researchAccessRequired: false });
    const client = new Client({ name: "check-fit-protocol", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b);
      await client.connect(a);
      const response = await client.callTool({ name: "load_protocol", arguments: { protocol: "universal", section: NAME } });
      expect(response.isError).not.toBe(true);
      expect(response.structuredContent).toMatchObject({ text: bytes(text, section), scope_sha256: section.sha256, complete: true });
    } finally {
      await client.close();
      await server.close();
    }
  });
});

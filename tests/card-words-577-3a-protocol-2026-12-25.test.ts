import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { loadProtocol, protocolSections } from "@askrigor/protocol";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";
import { undoFundingRule471 } from "./helpers/undo-funding-rule-471.js";
import { undoCardWords577Hrp } from "./helpers/undo-card-words-577-3a.js";

type Delta = { from: { version: string; sha256: string }; to: { version: string; sha256: string };
  edits: Array<[string, string]> };
const recorded = async (name: string): Promise<Delta> => JSON.parse(await readFile(new URL(
  `./fixtures/protocol-edits/${name}.json`, import.meta.url), "utf8")).hrp;
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

describe("owner answer 577 3a: findings-card wording (25 Dec 2026)", () => {
  it("limits only the comparison sentence to such a trial, preserving the rest of the approved rule", async () => {
    const text = await loadProtocol("hrp");
    const { edits } = await recorded("2026-12-24-card-words-573a");
    const previous = edits[2]![1]; // The full approved 573a rule at 20.6.58.
    const before = "A comparison of those who took part with other people\n   stays out of the claim";
    const after = "In such a trial, a comparison of those who took part with other people\n   stays out of the claim";
    expect(previous.split(before)).toHaveLength(2);
    const rules = text.match(/  <Rule name="FindingsCardForAPerson" priority="Critical">[\s\S]*?  <\/Rule>\n/gu);
    expect(rules).toHaveLength(1);
    expect(rules![0]).toBe(previous.replace(before, after));
  });

  it("replays the three exact edits and rewinds to 20.6.58 byte for byte, preserving the core", async () => {
    const current = await loadProtocol("hrp");
    const text = undoFundingRule471(current);
    const hrp = await recorded("2026-12-25-card-words-577-3a");
    expect(XMLValidator.validate(text)).toBe(true);
    await expectCurrentProtocol("hrp", current);
    expect(hrp.from).toEqual({ version: "20.6.58",
      sha256: "07cf305b2e9027556f090dadedb4e1316220048ee1e838dba2d00b370b13c44b" });
    expect(hrp.to).toEqual({ version: "20.6.59", sha256: hash(text) });
    expect(text).toContain('<Protocol name="HRP" version="20.6.59" revisionDate="2026-12-25"');
    expect([...text.matchAll(/<Revision version="([^"]+)"/gu)].slice(0, 2).map((match) => match[1]))
      .toEqual(["20.6.59", "20.6.58"]);
    const prior = undoCardWords577Hrp(text);
    expect(hash(prior)).toBe(hrp.from.sha256);
    expect(hrp.edits).toHaveLength(3);
    const replayed = hrp.edits.reduce((value, [before, after]) => {
      expect(value.split(before)).toHaveLength(2);
      return value.replace(before, () => after);
    }, prior);
    expect(replayed).toBe(text);
    const coreBytes = (value: string) => protocolSections("hrp", value).filter(({ core }) => core)
      .map(({ byte_start, byte_end_exclusive }) => Buffer.from(value, "utf8").subarray(byte_start, byte_end_exclusive));
    expect(coreBytes(text)).toEqual(coreBytes(prior));
  });
});

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { loadProtocol, protocolSections } from "@askrigor/protocol";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";
import { undoCardWords573aHrp } from "./helpers/undo-card-words-573a.js";
import { undoCardWords577Hrp } from "./helpers/undo-card-words-577-3a.js";

// The complete owner-approved rule, including the nine new lines, indentation and final newline.
const approved =
  "  <Rule name=\"FindingsCardForAPerson\" priority=\"Critical\">\n" +
  "   A findings card can be saved and later published; it is a checked public evidence claim, not a raw research log.\n" +
  "   Preserve the source, scope, uncertainty, and privacy and consent rules. For a brief, narrow research answer, prefer\n" +
  "   a finding that gives someone a new decision-relevant fact beyond an ordinary high-quality quick answer; with none,\n" +
  "   omit the card and say why. For in-depth research, a different value test also applies: a carefully checked, connected\n" +
  "   synthesis may save substantial source-acquisition, comparison, or verification work even when some constituent\n" +
  "   facts are mainstream. Do not discard that work solely because a plain AI search knows one of its conclusions.\n" +
  "   In that case submit a deidentified findings card with the most important source-linked claims and the evidence map\n" +
  "   through authorized AskRigor saving routes, respecting what can be saved for free versus paid-private accounts.\n" +
  "   The card's question is how a new reader would ask it. Distinct questions remain separate records, but shared\n" +
  "   subjects, formulations and mutually relevant harms and benefits belong to one discoverable topic collection.\n" +
  "   Never make the model's own claim of added value substitute for source verification or supervisor review.\n" +
  "   The claim says what its figure counts where that changes what it means. If many people never took up what they\n" +
  "   were offered or assigned, stopped or switched: the result for everyone, what share did, and that they stopped\n" +
  "   because of harm, if they did. Beside it the result for those who took part, with what that takes for granted, but\n" +
  "   only if the source's method keeps the chance assignment. A comparison of those who took part with other people\n" +
  "   stays out of the claim even when it adjusts for known differences, since the two may differ in ways nobody\n" +
  "   measured; the answer may give it and say so. Don't work one out yourself. If the finding is \"as good as\", \"no\n" +
  "   worse\" or \"no effect\": how big a difference the range still allows, both ways, and the limit the study had set\n" +
  "   for \"close enough\", if it set one (in a full paper often only in the methods); if the source gives no range, say\n" +
  "   so. Quoted words are examples; the same idea counts in any language. If neither applies, add nothing.\n" +
  "  </Rule>\n";
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

describe("owner answer 573a: findings-card wording (24 Dec 2026)", () => {
  it("holds the full approved FindingsCardForAPerson rule byte for byte", async () => {
    const text = undoCardWords577Hrp(await loadProtocol("hrp"));
    const rules = text.match(/  <Rule name="FindingsCardForAPerson" priority="Critical">[\s\S]*?  <\/Rule>\n/gu);
    expect(rules).toHaveLength(1);
    expect(Buffer.from(rules![0]!, "utf8")).toEqual(Buffer.from(approved, "utf8"));
  });

  it("replays and rewinds only the version, revision and approved rule, preserving the core", async () => {
    const current = await loadProtocol("hrp");
    const text = undoCardWords577Hrp(current);
    const { hrp } = JSON.parse(await readFile(new URL(
      "./fixtures/protocol-edits/2026-12-24-card-words-573a.json", import.meta.url), "utf8")) as {
      hrp: { from: { version: string; sha256: string }; to: { version: string; sha256: string };
        edits: Array<[string, string]> };
    };
    expect(XMLValidator.validate(text)).toBe(true);
    await expectCurrentProtocol("hrp", current);
    expect(hrp.from.version).toBe("20.6.57");
    expect(hrp.to.version).toBe("20.6.58");
    expect(hrp.to.sha256).toBe(hash(text));
    expect(text).toContain('<Protocol name="HRP" version="20.6.58" revisionDate="2026-12-24"');
    expect([...text.matchAll(/<Revision version="([^"]+)"/gu)].slice(0, 2).map((match) => match[1]))
      .toEqual(["20.6.58", "20.6.57"]);
    const prior = undoCardWords573aHrp(text);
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

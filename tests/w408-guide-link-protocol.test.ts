import { createHash } from "node:crypto";
import { coreSectionNames, loadProtocol, protocolSections } from "@askrigor/protocol";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";
import { guideLinkW408Edits, undoW408Hrp } from "./helpers/undo-w408-guide-link.js";

const compact = (text: string) => text.replace(/\s+/gu, " ").trim();
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const repaired = "If any of these conditions is not established, do not offer the test. If the exclusions for a trial in one person apply, or the remedy could interact with a medicine the person takes, do not offer the test or the guide link, however you learned of it.";
const paragraph = "If the person asks how to find out whether a low-risk remedy works for them, and research supports that any effect starts and wears off quickly enough for a safe, measurable trial to answer the question, give the guide link even when you can't offer the test, as information, not permission to start. Say in one line that the guide suits only a long-lasting, steady problem and to check its exclusions before starting (ask a doctor or pharmacist first if taking any medicine or having a health condition). Give no periods, doses or plan then. Give no link if anything they said points to an exclusion, an interaction, a prescribed treatment to stop or change, or a problem that needs care first, or if a serious harm could develop between observations or after the test.";
const oldSentence = "If any of these conditions is not established, or the exclusions for a trial in one person apply, or the remedy could interact with a medicine the person takes, do not offer the test or the guide link.";
const rule = (text: string) => text.match(/<Rule name="TestItYourselfEnding"[^>]*>[\s\S]*?<\/Rule>/u)![0];
const exclusions = (text: string) => text.match(/<NOf1Exclusions priority="Critical">[\s\S]*?<\/NOf1Exclusions>/u)![0];

describe("W408: approved 605 1a guide rule", () => {
  it("replays the three exact edits and restores the old bytes, including the revision", async () => {
    const live = await loadProtocol("hrp");
    await expectCurrentProtocol("hrp", live);
    const prior = undoW408Hrp(live);
    const { from, to, edits } = guideLinkW408Edits();
    expect(from).toEqual({ version: "20.6.65", revisionDate: "2026-12-27",
      sha256: "56785db554de8e8530fe0496110259e50c4e9a1a866de361b298d3e235c9822a" });
    expect(to.version).toBe("20.6.66");
    expect(to.revisionDate).toBe("2026-12-30");
    expect(hash(prior)).toBe(from.sha256);
    expect(hash(live)).toBe(to.sha256);
    expect(edits).toHaveLength(3);
    let replay = prior;
    for (const [before, after] of edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(live);
    expect(() => undoW408Hrp(live + " ")).toThrow("W408_CURRENT_SHA_MISMATCH");
    expect(XMLValidator.validate(live)).toBe(true);
  });

  it("changes only the authorized words of the rule, and never the exclusions", async () => {
    const live = await loadProtocol("hrp");
    const prior = undoW408Hrp(live);
    const old = compact(rule(prior));
    expect(old.split(oldSentence)).toHaveLength(2);
    expect(compact(rule(live))).toBe(old.replace(oldSentence, repaired + " " + paragraph));
    expect(exclusions(live)).toBe(exclusions(prior));
    expect(compact(rule(live)).match(/https:\/\/askrigor\.com\/test-it-yourself\//gu)).toHaveLength(1);
    const sections = protocolSections("hrp", live);
    const before = protocolSections("hrp", prior);
    const core = new Set(coreSectionNames("hrp"));
    const content = (text: string, ss: typeof sections) => ss.filter(({ name }) => core.has(name))
      .map(({ name, byte_start, byte_end_exclusive }) => [name, Buffer.from(text).subarray(byte_start, byte_end_exclusive)]);
    expect(content(live, sections)).toEqual(content(prior, before));
    expect(sections.filter(({ core }) => core).reduce((sum, section) => sum + section.bytes, 0)).toBeLessThan(40_000);
    expect(sections.find(({ name }) => name === "OutputFormatting")!.bytes).toBeLessThan(40_000);
    // The rule wasn't moved to core; an actual trial must establish delivery and behavior.
    expect(sections.find(({ name }) => name === "OutputFormatting")?.core).toBe(false);
  });
});

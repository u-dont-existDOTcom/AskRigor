import { undoW191Hrp } from "./helpers/undo-w191-method-join.js";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { loadProtocol } from "@askrigor/protocol";
import { selfTestGuideW129Edits, undoSelfTestGuideW129 } from "./helpers/undo-self-test-guide-w129.js";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";

// These are deterministic checks of the instruction contract, not model responses.
const line = "This is only a first look: one stretch without and one with can't tell the remedy from time, luck or hope. For a fair test, see [Testing a remedy on yourself](https://askrigor.com/test-it-yourself/).";
const compact = (value: string) => value.replace(/\s+/g, " ").trim();

describe("W129 self-test answer contract", () => {
  it("replays and rewinds the five exact W129 edits against HRP 20.6.60", async () => {
    const live = await loadProtocol("hrp");
    await expectCurrentProtocol("hrp", live);
    const current = undoW191Hrp(live);
    const prior = undoSelfTestGuideW129(current);
    const { from, to, edits } = selfTestGuideW129Edits();
    const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
    expect(from).toEqual({ version: "20.6.60", revisionDate: "2026-12-26", sha256: "28e054fa12b2900d9d4d03fbeb8e32dbcfd5ebe91b1f2932aa4fef2ec2aefded" });
    expect(to.version).toBe("20.6.63");
    expect(hash(prior)).toBe(from.sha256);
    expect(hash(current)).toBe(to.sha256);
    expect(edits).toHaveLength(5);
    let replay = prior;
    for (const [before, after] of edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(current);
    expect(() => undoSelfTestGuideW129(current + " ")).toThrow("W129_CURRENT_PROTOCOL_SHA_MISMATCH");
  });

  it("puts the approved line once in the canonical ending, not in Universal", async () => {
    const hrp = await loadProtocol("hrp");
    const universal = await loadProtocol("universal");
    const ending = compact(hrp.match(/<Rule name="TestItYourselfEnding"[^>]*>[\s\S]*?<\/Rule>/)![0]);
    expect(hrp.split(line)).toHaveLength(2);
    expect(universal).not.toContain("https://askrigor.com/test-it-yourself/");
    expect(ending).toContain("how long without it, how long with it, one number to track, and when to stop");
    expect(ending).toContain("immediately after its four short components add this line once (in English): " + line);
    expect(ending).toContain("Write the line, including its link label, in the reader's language; the linked guide is in English.");
    expect(ending).toContain("do not repeat the first-look warning or the link");
    expect(ending).not.toMatch(/\bN\s*[-=]\s*(?:of[- ]?)?1\b|\bNOf1(?:Exclusions)?\b/i);
    expect(ending).toContain("never an individualized dose");
    expect(ending).toContain("Declare it in proposed_tests.");
    expect(ending).toContain("stop if the person gets worse, a side effect worries them, or their health or treatment changes; ask a doctor or pharmacist, or get urgent help if serious");
  });

  it("requires every eligibility condition before offering a personal test; exclusions still bar both", async () => {
    const hrp = await loadProtocol("hrp");
    const ending = compact(hrp.match(/<Rule name="TestItYourselfEnding"[^>]*>[\s\S]*?<\/Rule>/)![0]);
    for (const required of [
      "low-risk remedy",
      "the problem is long-lasting and fairly steady",
      "the person's health and other treatments are not changing",
      "the result can be measured with a number",
      "it is known that the remedy starts working and wears off quickly enough",
      "most of each period of days to a few weeks",
      "If any of these conditions is not established, do not offer the test.",
      "If the exclusions for a trial in one person apply, or the remedy could interact with a medicine the person takes, do not offer the test or the guide link, however you learned of it.",
      "For a slow, cumulative or preventive aim that cannot be assessed in such periods, explain why in one short line, without offering a test or linking the guide."
    ]) expect(ending).toContain(required);
  });

  it.each([
    ["stopping or skipping could harm", "stopping, skipping or switching something could harm"],
    ["prescribed medicine", "prescribed medicine (ask the prescriber, who can run the test with the person)"],
    ["medicine or condition without safety confirmation", "has a health condition and a pharmacist or doctor has not confirmed that the remedy is safe with it"],
    ["injection or procedure", "injection or any other procedure"],
    ["serious illness", "seriously ill in body or mind"],
    ["new, worsening or unexplained problem", "the problem is new, getting worse or unexplained"],
    ["unclear need for care", "not sure whether it needs medical care"],
    ["delayed care", "waiting could delay care the person needs"],
    ["pregnancy or lactation", "pregnancy or lactation"],
    ["child or frailty", "children, frailty"],
    ["existing critical exclusions", "active cancer treatment, serious infection, dangerous labs, severe psychiatric instability, high-risk withdrawal, invasive procedures, or interventions whose failure could cause irreversible harm"]
  ])("preserves the no-self-test instruction for %s", async (_case, clause) => {
    const hrp = await loadProtocol("hrp");
    const exclusions = compact(hrp.match(/<NOf1Exclusions priority="Critical">[\s\S]*?<\/NOf1Exclusions>/)![0]);
    expect(exclusions).toContain(clause);
    expect(exclusions).toContain("Do not offer a self-test");
  });
});

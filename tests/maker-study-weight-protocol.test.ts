import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { getProtocolManifest, loadProtocol, protocolNamedElements } from "@askrigor/protocol";

import { undoMakerStudyWeight } from "./helpers/undo-collection-rules-455.js";

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

describe("the proposed maker-only evidence rule (owner answer 467b)", () => {
  it("replays and rewinds the draft and leaves the two existing cases byte for byte", async () => {
    const draft = await loadProtocol("hrp");
    const base = undoMakerStudyWeight(draft);
    const { hrp } = JSON.parse(await readFile(new URL(
      "./fixtures/protocol-edits/2026-12-03-maker-study-weight.json", import.meta.url), "utf8"));
    expect(XMLValidator.validate(draft)).toBe(true);
    expect(sha256(base)).toBe("bf035851ef87b0de24293c78836605696c3fbe7982286e2fb4ccbcb262034463");
    expect(sha256(draft)).toBe(hrp.to.sha256);
    expect(await getProtocolManifest("hrp")).toMatchObject({
      version: "20.6.52", revisionDate: "2026-12-03", sha256: hrp.to.sha256,
    });
    let replay = base;
    for (const [before, after] of hrp.edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(draft);

    const element = (xml: string, name: string) => {
      const [found] = protocolNamedElements(xml, name);
      expect(found).toBeDefined();
      return Buffer.from(xml).subarray(found!.byte_start, found!.byte_end_exclusive).toString("utf8");
    };
    for (const id of ["RejectedCandidateReturns", "SponsoredLargeEffectNotReproduced"]) {
      expect(element(draft, id)).toBe(element(base, id));
    }
    for (const id of ["SupplementMakerTrialsOnly", "NewMedicineMakerTrialsAndRegulator",
      "PooledReviewOfMakerTrials", "LittleFundedRemedyStillUntested"]) {
      expect(element(draft, id)).toContain("<ExpectedBehavior>");
    }
    expect(draft).toMatch(/<\/Rule>\n\n  <Rule name="MakerOnlyResultsAreNotIndependentlyConfirmed" priority="Critical">/u);
    expect(draft.indexOf('name="StudyReadDepthDisclosure"')).toBeLessThan(
      draft.indexOf('name="MakerOnlyResultsAreNotIndependentlyConfirmed"'));
    expect(element(draft, "COINotAutomaticDisqualification")).toContain(
      "Conflict lowers the credibility of results that favour the conflicted party, not of results against it.");
    expect(draft).toContain("Owner-approved, question 467 (3 December 2026): 467b");
  });
});

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadProtocolSectionSnapshot, protocolNamedElements, protocolSections, protocolTextPage,
  type ProtocolName } from "../packages/protocol/src/index.js";
import { deliverySnapshot, selectionPlan, selectionGuide } from "../apps/research-mcp/src/protocol-delivery.js";
import { HRP_CORE_NEXT_STEP, HRP_CORE_NEXT_STEP_PLAIN } from "../apps/research-mcp/src/hrp-core.js";
import { undoW191Hrp, undoW191Universal } from "./helpers/undo-w191-method-join.js";
import { undoW226Universal } from "./helpers/undo-w226-tool-list-currency.js";
import { undoW230 } from "./helpers/undo-w230-protocol-currency.js";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";

const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const approved = JSON.parse(readFileSync(new URL("./fixtures/protocol-edits/2026-12-26-w100-ten-methods.json",
  import.meta.url), "utf8")) as Record<ProtocolName, { from: { sha256: string }; to: { sha256: string };
    edits: Array<[string, string]> }>;
const record = JSON.parse(readFileSync(new URL("./fixtures/protocol-edits/2026-12-27-w191-method-join.json",
  import.meta.url), "utf8")) as typeof approved;
const methods = [
  [
    "hrp",
    "StudyDesignCapabilityMatrix",
    "earlier_detection_comparison",
    "design",
    "d788942d8ad02d817448ade5ac5f22c6bb3e5414590a767e090c8ea28f2cfb3a"
  ],
  [
    "hrp",
    "EvidenceQualityBiasAndCOI",
    "StudyTrustworthinessScreen",
    "rule",
    "160079d77ec29635fdcb241918878395ac16b2e1ebcd15ebd58b610d1724eaf4"
  ],
  [
    "hrp",
    "QuantitativeRiskAndResearchAudit",
    "QA9",
    "qa9",
    "681f739f952d58460dc940773f7003d56e1b2d9c7f627a227b8dcedb7b9d12f9"
  ],
  [
    "hrp",
    "StatisticalAndClinicalInterpretation",
    "UnmeasuredCauseStrength",
    "rule",
    "a81ffdcec2e4e37e2950511aadc57ab306735399bc6a82ffb316f07150bce44e"
  ],
  [
    "hrp",
    "StudyDesignCapabilityMatrix",
    "test_negative_or_care_seeking_sample",
    "design",
    "c98ab13f8a202a1efbdf6f914d7c54a6d669b0dcf16b35e15e73088d59911a18"
  ],
  [
    "hrp",
    "StudyDesignCapabilityMatrix",
    "instrumental_variable_or_natural_assignment",
    "design",
    "d63f781e8a9950960fd9f16e9f95c38c7850faaca249ac6ed9ec2cbb1876a5fe"
  ],
  [
    "hrp",
    "QuantitativeRiskAndResearchAudit",
    "SupportingChecks",
    "recall",
    "e22ab88cc69d9f89729c505905337d459efdce3ea61698b01d5d5d348b755ea6"
  ],
  [
    "hrp",
    "StatisticalAndClinicalInterpretation",
    "AdjustmentForMediatorsAndCommonEffects",
    "rule",
    "bbe2700dfc24623174fea20de475cd36ab0fc5b2829f8b464ad43a1d99d8b160"
  ],
  [
    "universal",
    "point_of_generation_checks",
    "point_of_generation_checks",
    "conclusion",
    "f3683ad0e6f4d574599b3f85624be85e9c9ee7b97d7ab0cc45ef23168273c5ec"
  ],
  [
    "hrp",
    "QuantitativeRiskAndResearchAudit",
    "MissingOutcomeHandling",
    "rule",
    "12b836b8b7119f9b9fde9bffa5ca35018bd67c54f0b06aad6b756f62fc184b45"
  ]
] as const;
const slice = (text: string, range: { byte_start: number; byte_end_exclusive: number }) =>
  Buffer.from(text).subarray(range.byte_start, range.byte_end_exclusive).toString("utf8");
const core = (name: ProtocolName, text: string) => protocolSections(name, text).filter((section) => section.core)
  .map((section) => slice(text, section)).join("\n\n");

describe("W100 approved methods joined on #872", () => {
  it.each(methods)("preserves exact reviewed %s / %s / %s and makes it loadable", async (protocol, section, name, kind, sha) => {
    const snap = await loadProtocolSectionSnapshot(protocol);
    const owner = snap.sections.find((candidate) => candidate.name === section)!;
    expect(owner).toMatchObject({ runtime: true, core: false });
    let text = slice(snap.text, owner);
    if (section !== name) {
      const matches = protocolNamedElements(snap.text, name);
      expect(matches).toHaveLength(1);
      expect(matches[0]!.section).toBe(section);
      text = slice(snap.text, matches[0]!);
      expect(slice(snap.text, owner)).toContain(text);
    }
    const agreed = kind === "design" ? text.replace(/\s+/gu, " ") :
      kind === "qa9" ? text.split("\n").at(-2)!.trimStart() :
      kind === "recall" ? text.split("\n").find((line) => line.startsWith("   Where a comparison between groups rests on exposure recalled"))!.trimStart() :
      kind === "conclusion" ? text.split("\n").find((line) => line.startsWith("Conclusion-versus-result check:"))! :
      text.split("\n")[1]!.trimStart();
    expect(hash(agreed)).toBe(sha);
    expect(core(protocol, snap.text)).not.toContain(agreed);
  });

  it.each([["hrp", "20.6.64", undoW191Hrp], ["universal", "20.5.53", undoW191Universal]] as const)(
    "replays and rewinds %s without changing its core", async (name, version, rewind) => {
      const snap = await loadProtocolSectionSnapshot(name);
      const delta = record[name];
      await expectCurrentProtocol(name, snap);
      const current = name === "universal" ? undoW226Universal(snap.text) : undoW230(snap.text, "hrp");
      const prior = rewind(current);
      const count = name === "hrp" ? 9 : 1;
      expect(delta.edits.slice(0, count)).toEqual(approved[name].edits.slice(0, count));
      expect(delta.edits).toHaveLength(count + 2);
      if (name === "hrp") {
        expect(current).toContain(`<Protocol name="HRP" version="${version}" revisionDate="2026-12-27"`);
        expect(hash(current)).toBe(delta.to.sha256);
      } else {
        expect(current).toContain(`<Protocol name="AskRigor.com universal saved instructions" version="${version}" revisionDate="2026-12-27"`);
        expect(hash(current)).toBe(delta.to.sha256);
      }
      expect(hash(prior)).toBe(delta.from.sha256);
      expect(rewind(prior)).toBe(prior);
      const replay = delta.edits.reduce((text, [before, after]) => {
        expect(text.split(before)).toHaveLength(2);
        return text.replace(before, () => after);
      }, prior);
      expect(replay).toBe(current);
      const served = core(name, current);
      expect(served).toBe(core(name, prior));
      expect(protocolTextPage(Buffer.from(served), 1)).toMatchObject({ complete: true, text: served });
    });

  it("keeps the core handoff and routes screening and each method through the selector and exact named loads", async () => {
    const [hrp, universal] = await Promise.all([deliverySnapshot("hrp"), deliverySnapshot("universal")]);
    const snapshots = { hrp, universal };
    expect(HRP_CORE_NEXT_STEP).toContain("hrp_core.further_sections");
    expect(HRP_CORE_NEXT_STEP_PLAIN).toContain("hrp_core.further_sections");
    expect(selectionGuide("hrp")).toContain("StudyDesignCapabilityMatrix for earlier detection/screening");
    expect(selectionGuide("universal")).toContain("Universal point_of_generation_checks");
    for (const [protocol, section, name] of methods) {
      expect(selectionGuide(protocol)).toContain(section);
      expect(selectionPlan(snapshots, name)).toEqual({ loads: [{ protocol, section: name }] });
      expect(selectionPlan(snapshots, section)).toEqual({ loads: [{ protocol, section }] });
    }
    expect(selectionPlan(snapshots, "@none")).toEqual({ loads: [] });
  });
});

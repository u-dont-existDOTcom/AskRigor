import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { protocolNamedElements, protocolSections, type ProtocolName } from "@askrigor/protocol";
import { atomicDeliverySections } from "../apps/research-mcp/src/protocol-atomic-ranges.js";
import { COMMUNITY_AUDIT_LEAVES, ACQUISITION_LEAVES, METHOD_AUDIT_LEAVES } from "../apps/research-mcp/src/gemini-final-check.js";
import { atomicProtocolAudit } from "./helpers/atomic-protocol-audit.js";

const file = (protocol: ProtocolName) => readFileSync(new URL(protocol === "hrp"
  ? "../protocols/HRP_Full.xml" : "../protocols/Universal_Instructions.xml", import.meta.url), "utf8");
const expected = JSON.parse(readFileSync(new URL("./fixtures/atomic-protocol-audit.json", import.meta.url), "utf8"));
const hrp = file("hrp");
const sections = protocolSections("hrp", hrp);

describe("reviewed atomic protocol ranges", () => {
  it.each(["hrp", "universal"] as const)("pins every %s alias's exact canonical bytes and all its parent leftovers", (protocol) => {
    expect(atomicProtocolAudit(protocol, file(protocol))).toEqual(expected[protocol]);
  });

  it("accounts for all twelve core rules and all eight triage conditions, not just known markers", () => {
    const aliases = atomicDeliverySections("hrp", sections, hrp).slice(sections.length);
    for (const [parent, tag, names] of [
      ["CoreHierarchy", "Rule", Object.keys(expected.hrp.aliases).filter((name) => name.startsWith("Core"))],
      ["SafetyAndScopeGate", "Condition", Object.keys(expected.hrp.aliases).filter((name) => name.startsWith("Triage"))],
    ] as const) {
      const canonical = protocolNamedElements(hrp, tag).filter(({ section }) => section === parent);
      expect(canonical.map(({ byte_start, byte_end_exclusive }) => [byte_start, byte_end_exclusive]))
        .toEqual(names.map((name) => {
          const alias = aliases.find((entry) => entry.name === name)!;
          return [alias.byte_start, alias.byte_end_exclusive];
        }));
    }
  });

  it.each([
    ["CoreHierarchy", '<Rule rank="13">Invented extra fixture rule.</Rule>'],
    ["SafetyAndScopeGate", '<Condition domain="InventedNinth"><Trigger>Invented fixture.</Trigger></Condition>'],
  ])("fails closed if %s gains an unnamed canonical element", (parent, extra) => {
    const modified = hrp.replace(`</${parent}>`, extra + `</${parent}>`);
    expect(() => atomicDeliverySections("hrp", protocolSections("hrp", modified), modified))
      .toThrow(`Atomic protocol elements changed: ${parent}`);
  });

  it.each([
    ["missing start", hrp.replace('<Rule rank="1">', '<Rule rank="0">'), "CoreAcuteSafety"],
    ["repeated start", hrp.replace('<Rule rank="2">', '<Rule rank="1">'), "CoreAcuteSafety"],
    ["missing end", hrp.replace(/<\/Rule>(\s*<\/CoreHierarchy>)/u, "</Rulx>$1"), "CoreClinicalSignals"],
  ])("refuses %s even with the original parent byte limits", (_why, modified, name) => {
    expect(() => atomicDeliverySections("hrp", sections, modified)).toThrow(`Atomic protocol source boundary changed: CoreHierarchy/${name}`);
  });

  it("pins the eight operational Gemini leaves to unique canonical HRP rules", () => {
    const names = [...COMMUNITY_AUDIT_LEAVES, ...ACQUISITION_LEAVES, ...METHOD_AUDIT_LEAVES];
    expect(names).toEqual([
      "QueryBoundedYouTubeSearchIsDiscoveryOnly", "YouTubeCreatorCommentCorpusHandling", "SelectedVideoTreatmentRecord",
      "AggregateLandscapeSynthesisLock", "VideoCommentMap", "MandatoryProviderNeutralFullTextEscalation",
      "AccessibleFullTextFirst", "DecisionImportantStudyAudit",
    ]);
    for (const name of names) {
      const rules = protocolNamedElements(hrp, name).filter(({ tag }) => tag === "Rule");
      expect(rules, name).toHaveLength(1);
    }
  });

  it("refuses a missing parent", () => {
    expect(() => atomicDeliverySections("hrp", sections.filter(({ name }) => name !== "CoreHierarchy"), hrp))
      .toThrow("Atomic protocol parent missing: CoreHierarchy");
  });

  it("refuses a name that collides with an existing section or a named XML element", () => {
    const first = sections.find(({ name }) => name === "CoreHierarchy")!;
    expect(() => atomicDeliverySections("hrp", [...sections, { ...first, name: "CoreAcuteSafety" }], hrp))
      .toThrow("Atomic protocol label is not unique: CoreAcuteSafety");
    const modified = hrp.replace("</CoreHierarchy>", '<Rule name="CoreAcuteSafety">Invented clash.</Rule></CoreHierarchy>');
    expect(() => atomicDeliverySections("hrp", protocolSections("hrp", modified), modified))
      .toThrow("Atomic protocol label is not unique: CoreAcuteSafety");
  });
});

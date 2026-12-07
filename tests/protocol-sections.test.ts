import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  coreSectionNames,
  loadProtocolSectionSnapshot,
  PROTOCOL_PAGE_MAX_BYTES,
  protocolNamedElements,
  protocolSections,
  protocolTextPage
} from "../packages/protocol/src/index.js";
import { undoApprovedLessonRules } from "./helpers/undo-approved-lesson-rules.js";
import { undoW14EvidenceAndContact } from "./helpers/undo-w14-evidence-and-contact.js";
import { undoAnswerQuality } from "./helpers/undo-answer-quality.js";
import { undoGeneticVariantDiscipline } from "./helpers/undo-genetic-variant-discipline.js";

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** Linear scan, so no regular expression can backtrack on long comment runs. */
function onlyWhitespaceAndComments(text: string): boolean {
  let rest = text.trimStart();
  while (rest.length > 0) {
    if (!rest.startsWith("<!--")) return false;
    const end = rest.indexOf("-->", 4);
    if (end < 0) return false;
    rest = rest.slice(end + 3).trimStart();
  }
  return true;
}

describe("protocol sections", () => {
  it.each([
    ["hrp", "HRP_Full.xml", 61],
    ["universal", "Universal_Instructions.xml", 40]
  ] as const)("maps every top-level %s element to its exact canonical bytes", async (name, file, count) => {
    const bytes = await readFile(new URL(`../protocols/${file}`, import.meta.url));
    const { sections, manifest } = await loadProtocolSectionSnapshot(name);

    expect(manifest.sha256).toBe(sha256(bytes));
    expect(sections).toHaveLength(count);
    let previousEnd = 0;
    for (const section of sections) {
      const slice = bytes.subarray(section.byte_start, section.byte_end_exclusive);
      const text = slice.toString("utf8");
      expect(section.byte_start).toBeGreaterThanOrEqual(previousEnd);
      expect(text.startsWith(`<${section.name}`)).toBe(true);
      expect(text.endsWith(`</${section.name}>`) || text.endsWith("/>")).toBe(true);
      expect(section.sha256).toBe(sha256(slice));
      expect(section.summary.length).toBeGreaterThan(0);
      expect(section.summary.length).toBeLessThanOrEqual(240);
      previousEnd = section.byte_end_exclusive;
    }
    const between = sections.slice(1).map((section, index) =>
      bytes.subarray(sections[index]!.byte_end_exclusive, section.byte_start).toString("utf8")
    );
    for (const gap of between) {
      // Only whitespace and complete comments may sit between sections.
      expect({ gap, clean: onlyWhitespaceAndComments(gap) }).toMatchObject({ clean: true });
    }
    for (const core of coreSectionNames(name)) {
      expect(sections.find((section) => section.name === core)?.core).toBe(true);
    }
  });

  it("marks maintainer material and audit-record forms as not needed at runtime", async () => {
    const hrp = await loadProtocolSectionSnapshot("hrp");
    const universal = await loadProtocolSectionSnapshot("universal");

    expect(hrp.sections.filter((section) => !section.runtime).map(({ name }) => name)).toEqual([
      "RevisionHistory",
      "VersionDiscipline",
      "ReleasePackagingRequirements",
      "ResearchAuditTemplates",
      "StressTestExpectations"
    ]);
    expect(hrp.sections.find(({ name }) => name === "ResearchAuditTemplates")?.summary)
      .toMatch(/^Reference forms for the full audit record\. Load only for a technical audit or debug export/u);
    expect(universal.sections.filter((section) => !section.runtime).map(({ name }) => name)).toEqual([
      "revision_history"
    ]);
    expect(hrp.sections.every((section) => !(section.core && !section.runtime))).toBe(true);
  });

  it("pages text losslessly within the page limit", async () => {
    const bytes = await readFile(new URL("../protocols/HRP_Full.xml", import.meta.url));
    const first = protocolTextPage(bytes, 1);
    const pages = Array.from({ length: first.page_count }, (_, index) =>
      protocolTextPage(bytes, index + 1)
    );

    expect(first.page_count).toBeGreaterThan(1);
    expect(first.scope_sha256).toBe(sha256(bytes));
    for (const page of pages) {
      expect(Buffer.byteLength(page.text, "utf8")).toBeLessThanOrEqual(PROTOCOL_PAGE_MAX_BYTES);
      expect(page.complete).toBe(page.page === first.page_count);
    }
    expect(Buffer.from(pages.map(({ text }) => text).join(""), "utf8").equals(bytes)).toBe(true);
    expect(() => protocolTextPage(bytes, first.page_count + 1)).toThrow(RangeError);
    expect(() => protocolTextPage(bytes, 0)).toThrow(RangeError);
  });

  it("never splits a multibyte character across pages", () => {
    const text = `${"a".repeat(PROTOCOL_PAGE_MAX_BYTES - 1)}é${"b".repeat(10)}`;
    const bytes = Buffer.from(text, "utf8");
    const first = protocolTextPage(bytes, 1);
    const second = protocolTextPage(bytes, 2);

    expect(first.text + second.text).toBe(text);
    expect(first.text.endsWith("é")).toBe(false);
  });

  it("finds a nested rule by name as its exact canonical bytes", async () => {
    const bytes = await readFile(new URL("../protocols/HRP_Full.xml", import.meta.url));
    const { sections, text } = await loadProtocolSectionSnapshot("hrp");
    const [rule, ...others] = protocolNamedElements(text, "ResolveConflictsBeforeRecommendationOrRanking");

    expect(others).toEqual([]);
    expect(rule).toMatchObject({ tag: "Rule" });
    const slice = bytes.subarray(rule!.byte_start, rule!.byte_end_exclusive).toString("utf8");
    expect(slice.startsWith('<Rule name="ResolveConflictsBeforeRecommendationOrRanking"')).toBe(true);
    expect(slice.endsWith("</Rule>")).toBe(true);
    const holder = sections.find(({ byte_start, byte_end_exclusive }) =>
      byte_start <= rule!.byte_start && rule!.byte_end_exclusive <= byte_end_exclusive
    );
    expect(rule!.section).toBe(holder?.name);
  });

  it("returns every element that shares a name, in document order", async () => {
    const { text } = await loadProtocolSectionSnapshot("hrp");

    const sharedByRules = protocolNamedElements(text, "FoundationBeforeOptimization");
    expect(sharedByRules.map(({ tag }) => tag)).toEqual(["Rule", "Rule"]);
    expect(sharedByRules[0]!.section).not.toBe(sharedByRules[1]!.section);
    expect(protocolNamedElements(text, "WholeReportAudit").map(({ tag }) => tag)).toEqual(["Rule", "Template"]);
    expect(protocolNamedElements(text, "NoSuchRuleAnywhere")).toEqual([]);
  });

  it("keeps the exact follow-up rule beside the complex-answer footer in the output writing guidance", async () => {
    const { text, sections } = await loadProtocolSectionSnapshot("hrp");
    const [rule, ...duplicates] = protocolNamedElements(text, "QuestionsTheReaderWouldAskNext");
    expect(duplicates).toEqual([]);
    expect(rule).toMatchObject({ tag: "Rule", section: "OutputFormatting" });
    const output = sections.find(({ name }) => name === "OutputFormatting")!;
    expect(output).toMatchObject({ runtime: true, core: false });

    const bytes = Buffer.from(text, "utf8");
    const outputText = bytes.subarray(output.byte_start, output.byte_end_exclusive).toString("utf8");
    expect(outputText).toMatch(/<\/ComplexAnswerFooter>\s*<Rule name="QuestionsTheReaderWouldAskNext"/u);
    expect(sha256(bytes.subarray(rule!.byte_start, rule!.byte_end_exclusive)))
      .toBe("a97dd9cd9cb067e6384e267fbc517fbe2581cadbee84ad82fe682e27d4e8e781");
  });

  it("replays the recorded edits over release 460a and preserves its complete one-page HRP core", async () => {
    const { text, sections } = await loadProtocolSectionSnapshot("hrp");
    const withoutGenetics = await undoGeneticVariantDiscipline(text);
    const withNextQuestions = undoW14EvidenceAndContact(undoApprovedLessonRules(withoutGenetics));
    const previous = undoAnswerQuality(withNextQuestions);
    expect(sha256(Buffer.from(previous))).toBe("bf035851ef87b0de24293c78836605696c3fbe7982286e2fb4ccbcb262034463");

    const fixture = new URL("./fixtures/protocol-edits/2026-12-03-likely-next-questions.json", import.meta.url);
    const { hrp } = JSON.parse(await readFile(fixture, "utf8")) as { hrp: { edits: Array<[string, string]> } };
    expect(hrp.edits.reduce((value, [before, after]) => value.replace(before, () => after), previous)).toBe(withNextQuestions);
    const geneticsFixture = JSON.parse(await readFile(new URL("./fixtures/protocol-edits/2026-12-05-genetic-variant-discipline.json", import.meta.url), "utf8")) as { hrp: { edits: Array<[string, string]> } };
    const withGeneticsV056 = geneticsFixture.hrp.edits.reduce((value, [before, after]) => value.replace(before, () => after), withoutGenetics);
    const evidenceModalityFixture = JSON.parse(await readFile(new URL("./fixtures/protocol-edits/2026-12-07-genetic-variant-evidence-modality.json", import.meta.url), "utf8")) as { hrp: { edits: Array<[string, string]> } };
    expect(evidenceModalityFixture.hrp.edits.reduce((value, [before, after]) => value.replace(before, () => after), withGeneticsV056)).toBe(text);

    const coreParts = (source: string, index: typeof sections) => {
      const bytes = Buffer.from(source, "utf8");
      return index.filter(({ core }) => core)
        .map(({ byte_start, byte_end_exclusive }) => bytes.subarray(byte_start, byte_end_exclusive).toString("utf8"));
    };
    const parts = coreParts(text, sections);
    expect(parts).toEqual(coreParts(previous, protocolSections("hrp", previous)));
    expect(Buffer.byteLength(parts.join(""))).toBe(39_983);
    const served = parts.join("\n\n");
    expect(Buffer.byteLength(served)).toBe(39_995);
    expect(protocolTextPage(Buffer.from(served), 1)).toMatchObject({ complete: true, text: served });
  });

  it("matches name and id attributes and nested tags, not the root or quoted text", () => {
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<Protocol name="Target" version="1" revisionDate="2026-01-01">',
      "  <!-- <Rule name=\"Target\">commented out</Rule> -->",
      '  <Alpha note="see name=\'Target\'"><Rule name="Target">é first</Rule></Alpha>',
      "  <Beta><![CDATA[ <Rule name=\"Target\">inside CDATA</Rule> ]]><Case id='Target'/></Beta>",
      "  <Gamma><Target>a nested tag</Target></Gamma>",
      "  <Target>a top-level section is not matched by its tag here</Target>",
      "</Protocol>"
    ].join("\n");
    const bytes = Buffer.from(xml, "utf8");
    const found = protocolNamedElements(xml, "Target");

    expect(found.map(({ tag, section }) => [tag, section])).toEqual([
      ["Rule", "Alpha"],
      ["Case", "Beta"],
      ["Target", "Gamma"]
    ]);
    expect(found.map(({ byte_start, byte_end_exclusive }) =>
      bytes.subarray(byte_start, byte_end_exclusive).toString("utf8")
    )).toEqual([
      '<Rule name="Target">é first</Rule>',
      "<Case id='Target'/>",
      "<Target>a nested tag</Target>"
    ]);
  });

  it("scans comments, CDATA, quoted '>' and self-closing sections", () => {
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<Protocol name="T" version="1" revisionDate="2026-01-01">',
      "  <!-- <Hidden>not a section</Hidden> -->",
      '  <Alpha note="a > b"><Purpose>First &amp; best</Purpose><Rule>x</Rule></Alpha>',
      "  <Beta><![CDATA[ <Gamma>inside</Gamma> ]]></Beta>",
      '  <Delta flag="1"/>',
      "</Protocol>"
    ].join("\n");
    const sections = protocolSections("universal", xml);

    expect(sections.map(({ name }) => name)).toEqual(["Alpha", "Beta", "Delta"]);
    expect(sections[0]!.summary).toBe("First & best");
    expect(sections[2]!.bytes).toBe(Buffer.byteLength('<Delta flag="1"/>'));
  });

  it("summarizes a section by its own purpose, else by its rule names and opening words (owner question 123)", () => {
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<Protocol name="T" version="1" revisionDate="2026-01-01">',
      '  <Alpha><Block><Purpose>A nested block</Purpose></Block><Rule name="Outer">Outer text.</Rule></Alpha>',
      '  <Beta><Rule name="First">Do one.</Rule><Rule name="Second">Do two.</Rule></Beta>',
      "  <Gamma>Plain words only.</Gamma>",
      '  <Delta><Rule name="Inner">x</Rule><Activation>When it applies.</Activation></Delta>',
      "</Protocol>"
    ].join("\n");

    expect(protocolSections("universal", xml).map(({ summary }) => summary)).toEqual([
      "Rules: Outer. A nested block Outer text.",
      "Rules: First, Second. Do one. Do two.",
      "Plain words only.",
      "When it applies."
    ]);
  });

  it("names the rules of canonical sections that have no purpose of their own, and ignores nested ones", async () => {
    const hrp = await loadProtocolSectionSnapshot("hrp");
    const universal = await loadProtocolSectionSnapshot("universal");
    const summary = (sections: typeof hrp.sections, name: string) =>
      sections.find((section) => section.name === name)!.summary;

    expect(summary(hrp.sections, "StatisticalAndClinicalInterpretation")).toMatch(/^Rules: HardOutcomesFirst, AbsoluteImpact, /u);
    expect(summary(hrp.sections, "ResearchQuestionAndEstimandGate")).toMatch(/^Rules: OrchestrationHandoff, /u);
    // Its first activation belongs to the nested task_mode_integration block.
    expect(summary(universal.sections, "reasoning_selection"))
      .toMatch(/^REASONING SELECTION Use the smallest sufficient combination of methods/u);
    expect(summary(hrp.sections, "AnswerShapeController")).toMatch(/^Router: triage first/u);
  });
});

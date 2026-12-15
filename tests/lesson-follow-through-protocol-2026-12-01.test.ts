import { loadProtocol, coreSectionNames, protocolNamedElements } from "@askrigor/protocol";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";

const approved = [
  {
    section: "sources",
    rule: "ConfidentialSupportComparison",
    wording: "Before comparing confidentiality, identify the jurisdiction, the role, and the setting of the conversation. Verify rules on keeping the conversation private, compelled testimony, and mandatory reporting separately. Compare equivalent settings and say which conclusions depend on facts still missing.",
  },
  {
    section: "output_style",
    rule: "FinalAnswerTargetAlignment",
    wording: "Before delivery, compare the opening and conclusion with the latest corrected question. Preserve the people or cases asked about, the outcome or relationship, how broadly the claim applies, and what the research was meant to establish. Lead with the strongest evidence at that scope. Label evidence about a different question as context and revise any conclusion that answers it in place of the requested one.",
  },
];

describe("approved follow-through in Universal core", () => {
  it.each(approved)("serves $rule in $section with the exact approved wording", async ({ section, rule, wording }) => {
    const universal = await loadProtocol("universal");
    expect(XMLValidator.validate(universal)).toBe(true);
    expect(coreSectionNames("universal")).toContain(section);
    const rules = protocolNamedElements(universal, rule);
    expect(rules).toEqual([expect.objectContaining({ section })]);
    const { byte_start, byte_end_exclusive } = rules[0]!;
    expect(Buffer.from(universal, "utf8").subarray(byte_start, byte_end_exclusive).toString("utf8")).toBe(
      `<rule name="${rule}" priority="Critical">\n${wording}\n</rule>`,
    );
  });
});

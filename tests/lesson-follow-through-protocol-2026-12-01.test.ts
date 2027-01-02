import { loadProtocol, coreSectionNames, protocolNamedElements } from "@askrigor/protocol";
import { readFileSync } from "node:fs";
import { undoLessonFollowThroughUniversal } from "./helpers/undo-lesson-follow-through-universal.js";
import { undoW191Universal } from "./helpers/undo-w191-method-join.js";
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
  it("rewinds the two additions to the released Universal and replays only their recorded edits", async () => {
    const running = undoW191Universal(await loadProtocol("universal"));
    const prior = undoLessonFollowThroughUniversal(running);
    expect(prior).toContain('version="20.5.50" revisionDate="2026-12-17"');
    const { edits } = JSON.parse(readFileSync(new URL(
      "./fixtures/protocol-edits/2026-12-01-lesson-follow-through-universal.json", import.meta.url,
    ), "utf8")).universal as { edits: [string, string][] };
    expect(edits).toHaveLength(4);
    let replay = prior;
    for (const [before, after] of edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(running);
  });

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

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { requestStudyChecks, studyCheckInput, studyCheckOutput } from "../packages/sources/src/study-checks.js";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const verified = { same_basis_verified: true, method_verified: true };
type Pointer = string | { printed: string; start?: number; occurrence?: number };

function compare(text: string, kind: string, pointers: Pointer[], more: Record<string, unknown> = {}) {
  const block = { block_id: "direct_000001_" + sha(text).slice(0, 12), text, text_sha256: sha(text) };
  const source = { content_sha256: sha("fixture") };
  const refs = pointers.map(p => ({ block_id: block.block_id, ...(typeof p === "string" ? { printed: p } : p) }));
  const input = studyCheckInput.parse({ source_content_sha256: source.content_sha256, checks: [{ kind, ...verified, ...more, refs }] });
  return studyCheckOutput.parse(requestStudyChecks({ source, blocks: [block] }, undefined, input)).results[0]!;
}

describe("follow-up F1: actionable literal refusals", () => {
  it("keeps ordinary rates, distinguishes location, form, and neighbour (main skipped all three)", () => {
    const text = "Response 45 (37.5%) of 120.";
    expect(compare(text, "rate", ["45", "37.5", "120"])).toMatchObject({ outcome: "compatible" });
    expect(compare(text, "rate", [{ printed: "45", start: 0 }, "37.5", "120"])).toMatchObject({ outcome: "skip", detail: "literal_not_at_position" });
    expect(compare("Response 4e1 (40%) of 100.", "rate", ["4e1", "40", "100"])).toMatchObject({ outcome: "skip", detail: "unsupported_numeric_form" });
    expect(compare("Response 45/120 (37.5%).", "rate", ["45", "37.5", "120"])).toMatchObject({ outcome: "skip", detail: "ambiguous_numeric_neighbour" });
    expect(compare("Mean 1.234, other 2.5; difference 3.5.", "mean_difference", ["1.234", "2.5", "3.5"])).toMatchObject({ outcome: "skip", detail: "ambiguous_numeric_form" });
  });
});

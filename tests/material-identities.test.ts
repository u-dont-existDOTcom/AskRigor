import { describe, expect, it } from "vitest";

import { materialIdentityNotes, materialIdentitySchema } from "../apps/research-mcp/src/material-identities.js";

const quote = "Two samples are reported to have the same measured concentration.";
const full = { quote, species_or_product: "Invented product", variety_or_isolate: null,
  batch: "Fixture batch", sample: "Fixture sample", assay: "Invented assay", numerical_comparison: "matched" as const };

describe("material and assay identity declarations", () => {
  it("does not imply a matched comparison from incomplete links or an unbounded below-detection result", () => {
    const notes = materialIdentityNotes([{ ...full, batch: undefined, below_detection: true }], quote);
    expect(notes).toEqual([expect.stringContaining("batch"),
      expect.stringContaining("declared detection limit"),
      expect.stringContaining("leave it out of numerical comparisons")]);
  });

  it("preserves an explicitly unmatched comparison without guessing what matches", () => {
    const notes = materialIdentityNotes([{ ...full, numerical_comparison: "unmatched" }], quote);
    expect(notes).toEqual([expect.stringContaining("leave it out of numerical comparisons")]);
    expect(materialIdentityNotes([full], quote)).toEqual([]);
  });

  it("only checks declarations tied to the actual draft quote", () => {
    expect(materialIdentityNotes([full], "A different claim.")).toEqual([expect.stringContaining("the draft does not contain")]);
    expect(materialIdentitySchema.safeParse([{ ...full, assay: "" }]).success).toBe(false);
  });
});

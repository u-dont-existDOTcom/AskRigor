import { describe, expect, it } from "vitest";
import { guidelineSchema } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { fixture, day } from "./fixtures/atlas-guideline.js";
const reviewed = () => {
  const e = fixture();
  e.processCheckDate = day;
  e.checks.review.status = "Falls short";
  return e;
};
describe("reviewed process checks: proof for Not true", () => {
  it("rejects an absent explicit or full-reading basis", () => {
    expect(guidelineSchema.safeParse(reviewed()).success).toBe(false);
  });
  it("accepts a cited explicit negative record", () => {
    const e = reviewed();
    e.checks.review.notTrueBasis = {kind:"the record says so",part:"No outside review",refs:["record"]};
    expect(guidelineSchema.safeParse(e).success).toBe(true);
  });
  it("requires all four document kinds", () => {
    const e = reviewed();
    e.sources.record!.depth = "full text";
    const documents = (["guideline","methods","supplement","maker page"] as const).map(kind=>({kind,status:"read in full" as const,refs:["record"]}));
    e.checks.review.notTrueBasis = {kind:"read in full",part:"No outside review found",documents:documents.slice(0,3)};
    expect(guidelineSchema.safeParse(e).success).toBe(false);
    e.checks.review.notTrueBasis.documents = documents;
    expect(guidelineSchema.safeParse(e).success).toBe(true);
  });
  it("rejects one partly read document even when all four kinds are present", () => {
    const e = reviewed();
    const documents = (["guideline","methods","supplement","maker page"] as const).map(kind=>({kind,status:"read in full" as const,refs:["record"]}));
    e.checks.review.notTrueBasis = {kind:"read in full",part:"No outside review found",documents};
    expect(guidelineSchema.safeParse(e).success).toBe(false);
  });
});

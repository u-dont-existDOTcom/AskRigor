import { createHash } from "node:crypto";
import { contextAndSellerLimits, splitContextAndSeller, CONTEXT_DECLARATION_LIMIT, CONTEXT_NONE_FOUND_LIMIT, CONTEXT_NOT_CHECKED_LIMIT, CONTEXT_QUOTE_LIMIT, SELLER_DECLARATION_LIMIT, SELLER_UNCHECKED_LIMIT, SELLER_NO_RECORD_LIMIT, SELLER_SECOND_HAND_LIMIT } from "../apps/research-mcp/src/context-and-seller-trial.js";
import { describe, expect, it } from "vitest";
import { SIZEINCONTEXTOFALTERNATIVES, NAMEDSELLERRECORDCHECK } from "../apps/research-mcp/src/context-and-seller-rules.js";

describe("approved context and seller trial rules", () => {
  it("preserves the exact XML bytes of the two approved draft blocks", () => {
    const hash = (s: string) => createHash("sha256").update(s).digest("hex");
    expect(hash(SIZEINCONTEXTOFALTERNATIVES)).toBe("4ca5191eca88c6547864490d16ff71b7fcee448ad920e7f10ff49b88b15a2515");
    expect(hash(NAMEDSELLERRECORDCHECK)).toBe("c027da5d54fbf9d77fb693b48ebfb9b2ddbcfae56af80fa231e1066621aabec9");
  });
});

describe("caller-declared comparison and seller limits", () => {
  const seller = "Meadow Example";
  const quote = "Meadow Example: the Example Medicines Office listed a labeling recall.";
  const check = { legal_name: "Example Meadow Ltd", other_names: [seller],
    where_searched: ["Example Medicines Office, Exampleland"], answer_quote: quote,
    findings: [{ date: "2024-04-17", document_type: "recall", subject: "mislabeling",
      url: "https://regulator.example/recall", reading: "first_hand", recall_started_by: "firm", closure: "closed" }],
  };
  const declaration = { context: { status: "not_applicable" }, sellers: [{ seller, check }] };
  it("recognizes a copied visible passage, not hidden code, a link target, or different words", () => {
    expect(contextAndSellerLimits(declaration, "**Meadow Example**: the Example Medicines Office listed a labeling recall.")).toEqual([]);
    for (const draft of ["```text\n"+quote+"\n```", "> "+quote, "<!-- "+quote+" -->",
      "[Unrelated link](<https://regulator.example/" + quote + ">)", "A different seller."]) {
      expect(contextAndSellerLimits(declaration, draft)).toContain(SELLER_UNCHECKED_LIMIT);
    }
    expect(contextAndSellerLimits({ ...declaration, sellers: [{ seller, check: { ...check, answer_quote: seller } }] }, quote)).toContain(SELLER_UNCHECKED_LIMIT);
  });
  it("never treats empty findings as clearance, and marks second-hand findings and missing context", () => {
    expect(contextAndSellerLimits({ context: { status: "none_found" },
      sellers: [{ seller, check: { ...check, findings: [] } }] }, quote)).toEqual([CONTEXT_NONE_FOUND_LIMIT, SELLER_NO_RECORD_LIMIT]);
    expect(contextAndSellerLimits({ ...declaration, sellers: [{ seller, check: { ...check,
      findings: check.findings.map(f => ({ ...f, reading: "second_hand" })) } }] }, quote)).toEqual([SELLER_SECOND_HAND_LIMIT]);
    expect(contextAndSellerLimits({ context: { status: "not_checked" }, sellers: [] }, quote)).toEqual([CONTEXT_NOT_CHECKED_LIMIT]);
    expect(contextAndSellerLimits({ context: { status: "given" }, sellers: [] }, quote)).toEqual([CONTEXT_DECLARATION_LIMIT]);
    expect(contextAndSellerLimits({ context: { status: "given", answer_quote: "Not in answer" }, sellers: [] }, quote)).toEqual([CONTEXT_QUOTE_LIMIT]);
    expect(contextAndSellerLimits({ context: { status: "given", answer_quote: quote }, sellers: [] }, quote)).toEqual([]);
  });
  it("uses plain limits that report what the check received, not what it verified about a search or seller", () => {
    const noContext = "The AI didn't give the check a clear report of whether it compared this with other causes or options.";
    const noSellers = "The AI didn't give the check a clear report of whether it checked the official records of any seller it names.";
    expect(contextAndSellerLimits({}, quote)).toEqual([noContext, noSellers]);
    expect(contextAndSellerLimits({ context: { status: "given" }, sellers: [{ seller: "" }] }, quote)).toEqual([noContext, noSellers]);
    expect(contextAndSellerLimits({ context: { status: "none_found" }, sellers: [] }, quote)).toEqual([
      "The AI says it found no comparison with other causes or options.",
    ]);
    expect(contextAndSellerLimits({ context: { status: "not_checked" }, sellers: [] }, quote)).toEqual([
      "The AI says it didn't check for a comparison with other causes or options.",
    ]);
    expect(contextAndSellerLimits({ context: { status: "given", answer_quote: quote }, sellers: [] }, "> " + quote)).toEqual([
      "The AI says it gave a comparison, but the check couldn't find the passage it named in the answer's own text.",
    ]);
    expect(contextAndSellerLimits({ ...declaration, sellers: [{ seller }] }, quote)).toEqual([
      "For at least one seller, the AI didn't give the check both the official-record details and a matching passage beside the name.",
    ]);
    expect(contextAndSellerLimits({ ...declaration, sellers: [{ seller, check: { ...check, findings: [] } }] }, quote)).toEqual([
      "The AI says it found no official record for at least one seller. That doesn't mean the seller is fine.",
    ]);
    expect(contextAndSellerLimits({ ...declaration, sellers: [{ seller, check: { ...check,
      findings: check.findings.map(f => ({ ...f, reading: "second_hand" })) } }] }, quote)).toEqual([
      "The AI says at least one finding about a seller was read only second-hand.",
    ]);
  });
  it("takes only the two envelope values; preserves the ordinary input, including invalid declarations", () => {
    const call = { answer_draft: quote, later_inputs: { context_comparison: 42, seller_records: null, findings_save: "off" } };
    expect(splitContextAndSeller(call)).toEqual({ ordinary: { answer_draft: quote, later_inputs: { findings_save: "off" } },
      declarations: { context: 42, sellers: null } });
    expect(call.later_inputs.context_comparison).toBe(42);
    const str = { later_inputs: JSON.stringify(call.later_inputs) };
    expect(splitContextAndSeller(str).ordinary).toEqual({ later_inputs: '{"findings_save":"off"}' });
  });
});

it("keeps an ordinarily ready check ready when both trial declarations are missing or incomplete", async () => {
  const { finalizeResearch } = await import("../apps/research-mcp/src/research-finalization-gate.js");
  const { OFF_CASES, OPTIONS } = await import("./helpers/closing-comparison-cases.js");
  const call = OFF_CASES.find(item => item.name === "audited")!.call;
  const control = finalizeResearch(call, OPTIONS);
  expect(control).toMatchObject({ status: "ready_with_limits", next_steps: [] });
  const missing = finalizeResearch(call, { ...OPTIONS, contextAndSeller: {} });
  expect(missing).toMatchObject({ status: "ready_with_limits", next_steps: [] });
  expect(missing.next_step_kinds).toEqual(control.next_step_kinds);
  expect(missing.limits).toEqual(expect.arrayContaining([...control.limits, CONTEXT_DECLARATION_LIMIT, SELLER_DECLARATION_LIMIT]));
  const incomplete = finalizeResearch(call, { ...OPTIONS, contextAndSeller: {
    context: { status: "none_found" }, sellers: [{ seller: "Meadow Example" }],
  } });
  expect(incomplete).toMatchObject({ status: "ready_with_limits", next_steps: [] });
  expect(incomplete.next_step_kinds).toEqual(control.next_step_kinds);
  expect(incomplete.limits).toEqual(expect.arrayContaining([...control.limits, CONTEXT_NONE_FOUND_LIMIT, SELLER_UNCHECKED_LIMIT]));
  const complete = finalizeResearch(call, { ...OPTIONS, contextAndSeller: {
    context: { status: "not_applicable" }, sellers: [],
  } });
  expect(complete.limits).toEqual(control.limits);
  expect(complete.next_steps).toEqual(control.next_steps);
});

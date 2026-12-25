import { describe, expect, it } from "vitest";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { type Member, type Tie } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { guidelineView, memberView } from "../apps/research-mcp/src/atlas/guidelines/view.js";
import { guidelineSubjects, renderGuideline, renderGuidelineDispute } from "../apps/research-mcp/src/atlas/guideline-pages.js";
import { renderMarkdown } from "../scripts/render-guideline-entries.mts";
import { day, fixture, payment } from "./fixtures/atlas-guideline.js";

const note = "Not added together: one payment can appear in more than one of these, and each can leave some out.";
const kinds = [
  ["guideline declaration", "Declared"],
  ["register", "Payment registers"],
  ["other record", "Other records"],
] as const;
const amount = (amount: string, currency = "USD", extra: { date?: string; record?: string } = {}) =>
  ({ amount, currency, ...extra });
function withPayments(declared: NonNullable<Tie["payments"]>, registered: NonNullable<Tie["payments"]>) {
  const e = fixture();
  e.sources.register = { ...e.sources.record!, memberRecord: "outside", quote: "An invented payment register." };
  const p = e.people[0]!;
  p.memberMatches = [{ records: ["register"], text: "The invented identity matches.", refs: ["record", "register"] }];
  p.ties = [
    { ...payment, payments: declared },
    { ...payment, provenance: "register", checkedAgainst: "CMS Open Payments invented register",
      refs: ["register"], payments: registered },
  ];
  return { e, p };
}

describe("payments are totalled within a record kind, never across kinds", () => {
  it("keeps the same payment in a declaration and a register separate on the page, preview and report subjects", () => {
    const { e, p } = withPayments([amount("100.00")], [amount("100.00")]);
    const summary = memberView(e, p).summary;
    const subject = guidelineSubjects(e).find(s => s.text === summary);
    expect(subject).toBeDefined();
    for (const text of [summary, subject!.text, renderGuideline(e, day, false), renderMarkdown(e)]) {
      expect(text).not.toContain("200.00");
      expect(text).toContain("Declared: USD 100.00 (US Dollar)");
      expect(text).toContain("Payment registers: USD 100.00 (US Dollar)");
      expect(text.split(note)).toHaveLength(2);
    }
    expect(renderGuidelineDispute(e, "invented-token")).not.toContain("200.00");
    expect(guidelineView(e, day).hasPaymentTotals).toBe(false);
  });

  it("keeps a declaration separate from a sum of several register rows", () => {
    const { e, p } = withPayments([amount("114.24")], [amount("78.66"), amount("35.58")]);
    const summary = memberView(e, p).summary;
    for (const text of [summary, renderGuideline(e, day, false), renderMarkdown(e)]) {
      expect(text).not.toContain("228.48");
      expect(text).toContain("Declared: USD 114.24 (US Dollar)");
      expect(text).toContain("Payment registers: USD 114.24 (US Dollar) total of 2 records");
      expect(text.split(note)).toHaveLength(2);
    }
    expect(guidelineView(e, day).hasPaymentTotals).toBe(true);
    expect(renderMarkdown(e)).toContain("A declared amount is never added to a register amount.");
  });

  it("keeps every kind's own totals on every real member line, never a cross-kind sum", () => {
    let sharedCurrency = 0;
    const moneyParts = (summary: string) => summary.split(" · ").filter(part => /^[A-Z]{3} [\d,]+\.\d{2} \(/u.test(part));
    for (const e of readGuidelines()) for (const [i, p] of e.people.entries()) {
      const own = kinds.map(([kind, label]) => {
        const copy: Member = { ...p, ties: p.ties.filter(t => t.provenance === kind) };
        return { label, figures: moneyParts(memberView(e, copy).summary) };
      }).filter(x => x.figures.length);
      if (own.length < 2) continue;
      const currencies = own.flatMap(x => x.figures.map(f => f.slice(0, 3)));
      if (new Set(currencies).size < currencies.length) sharedCurrency++;
      const expected = own.map(x => x.label + ": " + x.figures.join("; "));
      const actual = memberView(e, p).summary.split(" · ");
      const shown = actual.filter(part => kinds.some(([, label]) => part.startsWith(label + ": ")) ||
        /^[A-Z]{3} [\d,]+\.\d{2} \(/u.test(part));
      // Only boolean comparisons in failures: no names or real amounts in the test output.
      expect.soft(JSON.stringify(shown) === JSON.stringify(expected), e.slug + " people[" + i + "]").toBe(true);
      expect.soft(actual.filter(part => part === note).length === 1, e.slug + " people[" + i + "] caveat").toBe(true);
    }
    expect(sharedCurrency).toBeGreaterThan(0);
  });

  it("excludes a dated declaration carrying a record number from the yearly register line", () => {
    const { e, p } = withPayments(
      [amount("37.40", "USD", { date: "2025-03-01", record: "invented-declaration" })],
      [amount("13.20", "USD", { date: "2025-03-02", record: "invented-register" })],
    );
    p.registerYears = ["2025"];
    const yearly = memberView(e, p).lines.find(l => l.text.includes("general payments in 2025"))!;
    expect(yearly.text).toContain("1 register payment record listed · USD 13.20 (US Dollar)");
    expect(yearly.text).not.toMatch(/37\.40|50\.60|declaration entr/u);
    expect(yearly.refs).toEqual(["register"]);
  });

  it("labels all kinds, keeps currencies separate and never adds unknown amounts", () => {
    const { e, p } = withPayments([amount("7.10", "EUR"), amount("2.22")], [amount("3.33")]);
    p.ties.push({ ...payment, provenance: "other record",
      payments: [amount("5.44", "CAD"), { amount: null, currency: "USD" }, { amount: "9.90", currency: null }] });
    const summary = memberView(e, p).summary;
    expect(summary).toContain("Declared: EUR 7.10 (Euro); USD 2.22 (US Dollar)");
    expect(summary).toContain("Payment registers: USD 3.33 (US Dollar)");
    expect(summary).toContain("Other records: CAD 5.44 (Canadian Dollar)");
    expect(summary).toContain("1 record with amount unknown (USD, US Dollar)");
    expect(summary).toContain("1 record with currency unknown");
    expect(summary.split(note)).toHaveLength(2);
    expect(guidelineView(e, day).hasPaymentTotals).toBe(false);
  });

  it("checks record provenance and unique register numbers per member in the committed entries", () => {
    for (const e of readGuidelines()) for (const [i, p] of e.people.entries()) {
      const label = e.slug + " people[" + i + "]";
      const seen = new Set<string>();
      for (const t of p.ties) {
        if (t.provenance === "guideline declaration") expect(e.sources[t.refs[0]!]?.memberRecord === "maker", label).toBe(true);
        if (t.provenance !== "register") continue;
        expect(e.sources[t.refs[0]!]?.memberRecord === "outside", label).toBe(true);
        const records = t.payments ? t.payments.flatMap(row => row.record ? [row.record] : []) :
          [...t.dates.matchAll(/\(record (\d+)\)/gu)].map(m => m[1]!);
        for (const record of records) {
          expect(seen.has(record), label).toBe(false);
          seen.add(record);
        }
      }
    }
  });
});

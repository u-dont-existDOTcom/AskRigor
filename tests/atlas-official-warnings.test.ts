import { afterEach, describe, expect, it, vi } from "vitest";
import { officialWarningsEnabledFromEnv } from "../apps/research-mcp/src/config.js";
import { officialWarningsSchema } from "../packages/evidence-repository/src/atlas-official-warnings.js";
import { findingsCardDigest, findingsCardSchema, laterFindingsCardSchema } from "../apps/research-mcp/src/findings/card.js";
import { findingsCardReminder } from "../apps/research-mcp/src/findings/card-reminder.js";

export const readLabel = {
  status: "read", agency: "Example Medicines Office", country: "Exampleland", product: "Example A",
  form: "tablet", route: "oral", use: "Adults with example syndrome", source_type: "label",
  printed_date: "2024-03", opened_on: "2026-12-24", url: "https://medicines.example/label-a",
  warnings: [{ warning: "The label describes a possible interaction with Example B.", basis: "reports_unknown_rate", evidence: "Reports; frequency unknown." }],
} as const;

const card = { question: "Does Example A help example syndrome?", usual_answer: "An invented answer.",
  findings: [{ claim: "In an invented trial Example A helped.", certainty: "low", applies_to: "Adults",
    answer_quote: "In an invented trial Example A helped.", sources: ["10.0000/example"], why_not_usual: "A trial.",
    what_would_change_it: "A second trial.", tags: [] }], open_leads: [] };

afterEach(() => vi.unstubAllEnvs());

describe("W72 official warning declaration (all examples invented)", () => {
  it("accepts all six states, including a language and product mismatch, without treating silence as a state", () => {
    for (const entry of [readLabel, { ...readLabel, status: "read_other", mismatch: "Different route: injection.",
      route: "injection", printed_date: "no date printed", language: "français" },
      {status: "none_found", where: "Example regulator database"}, {status: "could_not_open", where: "Example regulator", url: readLabel.url},
      {status: "not_looked_for"}, {status: "not_applicable", reason: "Wastewater; not medicinal use."}]) {
      expect(officialWarningsSchema.safeParse({ entries: [entry] }).success).toBe(true);
    }
    expect(officialWarningsSchema.safeParse({ entries: [] }).success).toBe(false);
    expect(officialWarningsSchema.safeParse({ entries: [readLabel, { status: "not_looked_for" }] }).success).toBe(false);
  });
  it("keeps conflicting countries separate and handles past withdrawal with subsequent status", () => {
    expect(officialWarningsSchema.safeParse({ entries: [readLabel, { ...readLabel, country: "Otherland", product: "Example A plus B",
      source_type: "notice", withdrawal: { year: 2019, reason: "Invented safety signal.", after: "Reintroduced as a different product in 2020." } }] }).success).toBe(true);
  });
  it("rejects unsafe URLs, impossible dates, excessive length, and rates without a denominator or unknown", () => {
    for (const override of [{ url: "javascript:alert(1)" }, { url: "https://user:pass@medicines.example/label" },
      { printed_date: "2024-02-30" }, { opened_on: "2024-01-01" }, { product: "x".repeat(301) },
      { warnings: [{ warning: "Example.", basis: "human_rate", evidence: "Example rate." }] },
      { warnings: [{ warning: "Example.", basis: "human_rate", evidence: "Example rate.", rate: { events: 9, denominator: 5 } }] }]) {
      expect(officialWarningsSchema.safeParse({ entries: [{ ...readLabel, ...override }] }).success).toBe(false);
    }
    for (const rate of [{ events: 1, denominator: 50 }, { reported: "2%", denominator: "unknown" }]) {
      expect(officialWarningsSchema.safeParse({ entries: [{...readLabel, warnings:[{warning:"Example.", basis:"human_rate", evidence:"Example rate.",rate}]}] }).success).toBe(true);
    }
  });
  it("leaves the old digest and published shape alone; malformed optional inputs are dropped alone", () => {
    const old = findingsCardSchema.parse(card);
    expect(findingsCardDigest(laterFindingsCardSchema.parse(card))).toBe(findingsCardDigest(old));
    const withWarnings = (value: unknown) => ({...card, findings: [{...card.findings[0], official_warnings: value}]});
    expect(findingsCardSchema.safeParse(withWarnings({entries:[readLabel]})).success).toBe(false);
    expect(laterFindingsCardSchema.parse(withWarnings({entries:[readLabel]})).findings[0]?.official_warnings).toEqual({entries:[readLabel]});
    expect(findingsCardDigest(laterFindingsCardSchema.parse(withWarnings({entries:[{status:"invented"}]})))).toBe(findingsCardDigest(old));
    const input = { findings: "save" as const, savingOn: true, status: "ready", cardStatus: "absent",
      turnAlreadyPassed: false, cardRequested: true };
    vi.stubEnv("ASKRIGOR_OFFICIAL_WARNINGS", undefined);
    expect(officialWarningsEnabledFromEnv()).toBe(false);
    expect(officialWarningsEnabledFromEnv("on")).toBe(false);
    expect(findingsCardReminder(input)).not.toContain("official_warnings");
    vi.stubEnv("ASKRIGOR_OFFICIAL_WARNINGS", "enabled");
    expect(officialWarningsEnabledFromEnv()).toBe(true);
    expect(findingsCardReminder(input)).toContain("official_warnings");
    expect(findingsCardReminder(input)).toContain("not looked for");
  });
});

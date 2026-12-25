import { ABOUT, SCALE_TITLE, STATEMENTS } from "../apps/research-mcp/src/atlas/guidelines/reader-copy.js";
import { describe, expect, it, vi } from "vitest";
import { InMemoryAtlasPersonClaims } from "@askrigor/evidence-repository";
import * as catalog from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { derive, METHOD_EXTENSIONS, money, moneyQuestion, decisionGroup, decisionGroupWords, countedByDate, countedByVagueness, tieLevel, MARK } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
import { guidelineSchema } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { renderGuideline, renderGuidelineList } from "../apps/research-mcp/src/atlas/guideline-pages.js";
import { createAtlasPagesHandler, createAtlasPagesHandlerFromEnv } from "../apps/research-mcp/src/atlas/pages-http.js";
import { escapeHtml } from "../apps/research-mcp/src/atlas/pages.js";
import { renderMarkdown } from "../scripts/render-guideline-entries.mts";
import { atStep, day, fixture, payment, guidelineRequest } from "./fixtures/atlas-guideline.js";

describe("the guideline panel answers and five interests steps", () => {
  it("places an in-field other interest at the indirect step", () => {
    const e = fixture();
    e.people[0]!.ties.push({ ...payment, kind: "other", purpose: "Invented indirect stake." });
    expect(derive(e, day).step).toBe(3);
    expect(renderGuideline(e, day, false)).toContain("Invented indirect stake.");
  });

  it.each(["practice", "position"] as const)("places an in-field %s stake at the indirect step", kind => {
    const e = fixture();
    e.people[0]!.ties.push({ ...payment, kind });
    expect(derive(e, day)).toMatchObject({ step: 3, mark: true });
    expect(derive(e, day, "wider").mark).toBe(false);
  });

  it("leaves the money answer unknown for a personal payment of unknown date", () => {
    const e = fixture();
    e.people[0]!.ties.push({ ...payment, inPeriod: "unknown" });
    expect(derive(e, day).industry).toBe("Can't tell");
  });

  it.each(["wider", "funders"] as const)("keeps the step grey when only %s coverage is incomplete", key => {
    const e = fixture();
    e.coverage[key].complete = false;
    expect(derive(e, day)).toMatchObject({ industry: "No", ranStudy: "No", step: 0, mark: false });
  });

  it("keeps the step grey when a payer's direct stake is unknown", () => {
    const e = fixture();
    e.payers[0]!.direct = "unknown";
    expect(derive(e, day)).toMatchObject({ step: 0, mark: false });
  });

  it("keeps the step grey when a member's only stake has unknown relevance", () => {
    const e = atStep(4);
    Object.assign(e.people[0]!.ties[0]!, { kind: "position", inField: "unknown" });
    expect(derive(e, day)).toMatchObject({ industry: "No", ranStudy: "No", step: 0, mark: false });
  });

  it("cannot award ties kept out to a chair with an employer tie and full recusal", () => {
    const e = atStep(4);
    e.people[0]!.chair = true;
    e.people[0]!.ties[0]!.kind = "employer";
    expect(derive(e, day)).toMatchObject({ industry: "No", step: 0, mark: false });
  });

  it("leaves the money answer unknown when the roster is incomplete", () => {
    const e = fixture();
    e.coverage.roster.complete = false;
    e.coverage.money.complete = false;
    expect(guidelineSchema.safeParse(e).success).toBe(true);
    expect(derive(e, day).industry).toBe("Can't tell");
    expect(derive(e, day, "threeYears").industry).toBe("Can't tell");
  });

  it("counts a listed member with no individual ballot unless the record names a withdrawal", () => {
    const e = atStep(2);
    e.people[0]!.decided = "unknown";
    expect(derive(e, day).step).toBe(2);
    const page = renderGuideline(e, day, false);
    expect(page).toContain("The record does not say whether the member took part in the final decision.");
    expect(page).not.toContain(escapeHtml("Counted in the decision for the scale: Yes"));
    expect(page).toContain("decision participation unknown");
    Object.assign(e.people[0]!, { leftDecision: "yes", leftDiscussion: "yes" });
    expect(derive(e, day).step).toBe(4);
  });

  it("keeps a later wider interest off the earlier decision's scale", () => {
    const e = fixture();
    e.people[0]!.ties.push({ ...payment, kind: "other", inPeriod: "no", afterDecision: true });
    expect(derive(e, day)).toMatchObject({ step: 5, mark: true });
    expect(renderGuideline(e, day, false)).toContain("This link began after the panel decided on the advice");
  });

  it("withholds the mark if the recommendation wording was not reached", () => {
    const e = fixture();
    e.wording = null;
    expect(derive(e, day)).toMatchObject({ industry: "No", ranStudy: "No", mark: false });
    expect(renderGuideline(e, day, false)).not.toContain(MARK);
  });

  it("keeps the step grey when every member explicitly sat out the decision", () => {
    const e = fixture();
    for (const p of e.people) Object.assign(p, { decided: "no", leftDiscussion: "yes", leftDecision: "yes" });
    expect(derive(e, day)).toMatchObject({ step: 0, mark: false });
  });

  it("counts out-of-field personal transfers to a patient partner for money and as indirect for the scale", () => {
    const e = fixture();
    e.people[0]!.ties.push({ ...payment, inField: "no", purpose: "Meal paid by the device maker." });
    expect(derive(e, day)).toMatchObject({ industry: "Yes", step: 3, mark: false });
    e.people[0]!.ties[0]!.industryPayer = "unknown";
    expect(derive(e, day).industry).toBe("Can't tell");
    e.people[0]!.ties[0]!.industryPayer = "no";
    expect(derive(e, day).industry).toBe("No");
  });

  it.each([
    ["personal", "no", 2], ["personal", "unknown", 2], ["study", "no", 2], ["employer", "no", 3],
  ] as const)("places a %s tie at its documented step when only the decision was left (discussion: %s)", (kind, discussion, step) => {
    const e = atStep(4);
    e.people[0]!.ties[0]!.kind = kind;
    e.people[0]!.leftDiscussion = discussion;
    expect(derive(e, day).step).toBe(step);
  });

  it.each([["personal", 2], ["employer", 3]] as const)("shows a documented %s tie despite incomplete records", (kind, step) => {
    const e = atStep(2);
    e.people[0]!.ties[0]!.kind = kind;
    e.coverage.money.complete = false;
    expect(derive(e, day).step).toBe(step);
  });

  it("keeps the mark off red even when both panel answers are No and all ten checks pass", () => {
    const e = fixture();
    e.payers[0]!.direct = "yes";
    expect(derive(e, day)).toMatchObject({ industry: "No", ranStudy: "No", step: 1, mark: false });
  });

  it("reports the issuer's earlier recommendation without changing the mark or step", () => {
    const e = fixture();
    e.issuerPrior = { status: "yes", reason: "Invented Society previously issued this advice.", refs: ["record"] };
    expect(derive(e, day)).toMatchObject({ mark: true, step: 5 });
    expect(renderGuideline(e, day, false)).toContain(e.issuerPrior.reason);
  });

  it("explains an indirect payer's stake at the indirect step", () => {
    const e = fixture();
    Object.assign(e.payers[0]!, { indirect: "yes", control: "Invented indirect payer stake." });
    expect(derive(e, day).step).toBe(3);
    const page = renderGuideline(e, day, false);
    const position = page.indexOf(SCALE_TITLE);
    expect(position).toBeGreaterThan(-1);
    expect(page).toContain("paid for this guideline and could benefit indirectly if the advice is followed");
    expect(page).toContain("Could benefit indirectly if the advice is followed: Yes");
    const stake = page.indexOf("Invented indirect payer stake.", position);
    expect(stake).toBeGreaterThan(position);
    expect(stake).toBeLessThan(page.indexOf("The full record"));
  });
});

describe("guideline record validation", () => {
  it("rejects a member recorded as both deciding and leaving the decision", () => {
    const e = fixture();
    e.people[0]!.leftDecision = "yes";
    expect(guidelineSchema.safeParse(e).success).toBe(false);
  });

  it("rejects a recheck date before the check date", () => {
    const e = fixture();
    e.recheckBy = "2026-12-11";
    expect(guidelineSchema.safeParse(e).success).toBe(false);
  });

  it("rejects a complete roster with no members", () => {
    const e = fixture();
    e.people = [];
    expect(guidelineSchema.safeParse(e).success).toBe(false);
  });

  it.each(["no", "none published"] as const)("rejects complete money coverage with declaration read = %s", value => {
    const e = fixture();
    e.people[0]!.declarationRead = value;
    expect(guidelineSchema.safeParse(e).success).toBe(false);
    e.coverage.money.complete = false;
    expect(guidelineSchema.safeParse(e).success).toBe(true);
  });

  it.each(["indexed extract", "not reached"] as const)("rejects %s as sole support for a documented check, a person or a tie", access => {
    const e = atStep(2);
    e.sources.weak = { ...e.sources.record!, access,
      ...(access === "not reached" ? { quote: null, depth: "not read" as const } : {}) };
    expect(guidelineSchema.safeParse(e).success).toBe(true);
    e.checks.scope.refs = ["weak"];
    expect(guidelineSchema.safeParse(e).success).toBe(false);
    e.checks.scope.refs = ["record"];
    e.people[0]!.refs = ["weak"];
    expect(guidelineSchema.safeParse(e).success).toBe(false);
    e.people[0]!.refs = ["record"];
    e.people[0]!.ties[0]!.refs = ["weak"];
    expect(guidelineSchema.safeParse(e).success).toBe(false);
    e.people[0]!.ties[0]!.refs = ["record", "weak"];
    expect(guidelineSchema.safeParse(e).success).toBe(true);
    e.payers[0]!.refs = ["weak"];
    expect(guidelineSchema.safeParse(e).success).toBe(false);
  });

  it("requires the source access route and identifies the maker when using a free copy", () => {
    const e = fixture();
    const record = e.sources.record!;
    const { access, ...missingAccess } = record;
    expect(guidelineSchema.safeParse({ ...e, sources: { record: missingAccess } }).success).toBe(false);
    record.access = "labelled copy";
    expect(guidelineSchema.safeParse(e).success).toBe(false);
    record.makerUrl = "https://example.org/maker";
    expect(guidelineSchema.safeParse(e).success).toBe(true);
  });
});

describe("guideline pages, report status and pilot switch", () => {
  const path = "/atlas/guidelines";

  it.each([undefined, "", "disabled", "true", "1", "ENABLED", "enabled"])(
    "reads ASKRIGOR_ATLAS_GUIDELINES=%s when building the HTTP handler", async value => {
      const catalogRead = vi.spyOn(catalog, "publishedGuidelines").mockReturnValue([fixture()]);
      try {
        const env: NodeJS.ProcessEnv = { ASKRIGOR_ATLAS_PAGES: "enabled" };
        if (value !== undefined) env.ASKRIGOR_ATLAS_GUIDELINES = value;
        const request = guidelineRequest(createAtlasPagesHandlerFromEnv(env));
        const response = await request(path);
        expect(response.status).toBe(value === "enabled" ? 200 : 404);
        expect((await response.text()).includes("An invented recommendation")).toBe(value === "enabled");
      } finally {
        catalogRead.mockRestore();
      }
    });

  it("marks the listing, detail and correction pages noindex", async () => {
    const e = fixture();
    const request = guidelineRequest(createAtlasPagesHandler({
      enabled: true, guidelines: { entries: [e], store: new InMemoryAtlasPersonClaims() },
    }));
    for (const tail of ["", "/" + e.slug, "/" + e.slug + "/person"]) {
      const response = await request(path + tail);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain('<meta name="robots" content="noindex">');
    }
  });

  it("keeps the Atlas available when a guideline file is malformed", async () => {
    const brokenCatalog = vi.spyOn(catalog, "publishedGuidelines").mockImplementation(() => { throw new Error("Malformed record"); });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const handler = createAtlasPagesHandlerFromEnv({ ASKRIGOR_ATLAS_PAGES: "enabled", ASKRIGOR_ATLAS_GUIDELINES: "enabled" });
      const request = guidelineRequest(handler);
      for (const suffix of ["", "/invented-panel", "/invented-panel/person"]) {
        expect((await request(path + suffix)).status).toBe(404);
      }
      expect((await request("/atlas/search")).status).toBe(200);
      expect(log).toHaveBeenCalled();
    } finally {
      brokenCatalog.mockRestore();
      log.mockRestore();
    }
  });

  it("explains the period on green when a listed payment predates it", () => {
    const e = atStep(2);
    e.people[0]!.ties[0]!.inPeriod = "no";
    expect(derive(e, day)).toMatchObject({ industry: "No", step: 5, mark: true });
    expect(renderGuideline(e, day, false)).toContain("no qualifying link for any panel member or funder during the period covered");
  });

  it("shows unavailable correction status and no mark when the report store is absent", async () => {
    const e = fixture();
    const request = guidelineRequest(createAtlasPagesHandler({ enabled: true, guidelines: { entries: [e] } }));
    const response = await request(path + "/" + e.slug);
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("AskRigor could not check right now whether an error has been reported");
    expect(page).not.toContain(MARK);
  });

  it("shows only the reopened entry without its mark on the listing", () => {
    const first = fixture();
    const second = { ...first, slug: "another-invented-panel", title: "Another invented recommendation" };
    const page = renderGuidelineList([first, second], new URLSearchParams(), day, new Set([second.slug]));
    const details=page.slice(page.indexOf("How these results are worked out"));
    const [beforeSecond, afterSecond] = details.split(second.title);
    expect(beforeSecond).toContain(MARK);
    expect(beforeSecond).not.toContain("Someone reported an error on this page");
    expect(afterSecond).toContain("Someone reported an error on this page");
    expect(afterSecond).not.toContain(MARK);
  });

  it("puts the no-mark wording, unmet checks and tie explanation above entry details", () => {
    const e = atStep(2);
    e.checks.search.status = "Falls short";
    const opening = "Of the 12 checks, the records checked show that 10 are true and 2 are not true. This count describes how the advice was made.";
    for (const output of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      const lead = output.indexOf(opening);
      expect(lead).toBeGreaterThan(-1);
      expect(lead).toBeGreaterThan(output.indexOf(SCALE_TITLE));
      const check = output.indexOf(STATEMENTS.search, lead);
      expect(check).toBeGreaterThan(lead);
      const tie = output.indexOf(payment.purpose);
      expect(output.indexOf("guideline-link-table")).toBeLessThan(output.indexOf("<summary>More detail</summary>"));
      expect(tie).toBeGreaterThan(output.indexOf("<summary>More detail</summary>"));
      expect(output).not.toContain("Mark withheld");
    }
  });

  it("shows the full no-advice text for each scale step even when no mark appears", () => {
    for (const n of [0, 1, 2, 3, 4, 5]) {
      const e = atStep(n);
      e.checks.search.status = "Unclear";
      expect(renderGuideline(e, day, false)).toContain(escapeHtml(ABOUT));
      expect(renderMarkdown(e)).toContain(ABOUT);
    }
  });

  it("shows the translation and translator beside the original wording on both surfaces", () => {
    const e = fixture();
    e.translation = { text: "Comparaison inventée.", by: "Invented translator" };
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      expect(page).toContain(e.wording!);
      expect(page).toContain(e.translation.text);
      expect(page).toContain(e.translation.by);
    }
  });
});

describe("positive participation labels", () => {
  it.each([
    ["no", "no", "Yes", "Yes"], ["yes", "yes", "No", "No"], ["no", "yes", "Yes", "No"],
    ["unknown", "no", "Can't tell", "Yes"],
  ] as const)("shows recorded discussion and decision when the withdrawal fields are %s and %s", (discussion, decision, spoke, voted) => {
    const e = fixture();
    Object.assign(e.people[0]!, { leftDiscussion: discussion, leftDecision: decision, decided: decision === "yes" ? "no" : "yes" });
    const page = renderGuideline(e, day, false);
    expect(page).toContain(voted === "Yes" ? "The member took part in the decision." : "The member stepped aside from the decision.");
    expect(page).toContain(spoke === "Yes" ? "The member took part in the discussion." : spoke === "No" ? "The member left the discussion." : "The record does not say whether the member left the discussion.");
    expect(page).not.toContain("Counted in the decision for the scale:");
  });
});


describe("the four guideline method decisions (invented records)", () => {
  const declared = { ...payment, inPeriod: "unknown" as const, inThreeYears: "unknown" as const, provenance: "guideline declaration" as const,
    declarationTiming: { undated: true, window: "unknown" as const } };
  it("counts an undated declared fee and shows the counterfactual, but not the same register-only fee", () => {
    const e = fixture();
    e.people[0]!.ties.push(declared);
    e.coverage.money.complete = false;
    expect(derive(e, day)).toMatchObject({ step: 2, industry: "Yes", withoutStep: 0, withoutIndustry: "Can't tell", recordsComplete: false });
    expect(countedByDate(declared)).toBe(true);
    const outside = { ...declared, provenance: "register" as const, declarationTiming: undefined };
    expect(tieLevel(outside)).toBe("unknown");
    expect(countedByDate(outside)).toBe(false);
    e.people[0]!.ties = [outside];
    expect(derive(e, day)).toMatchObject({ step: 0, result: "Link found, not placed", industry: "Can't tell" });
  });
  it("clears an undated declared payment only with qualified mandatory register evidence", () => {
    const e = fixture();
    const cleared = { ...declared, declarationTiming: { ...declared.declarationTiming, cleared: {
      reason: "mandatory register" as const, mandatory: true as const, coversMemberAndPaymentEveryYear: true as const, register: "Invented mandatory register", refs: ["record"] } } };
    e.people[0]!.ties.push(cleared);
    expect(guidelineSchema.safeParse(e).success).toBe(true);
    expect(derive(e, day)).toMatchObject({ step: 5, industry: "No" });
    const page = renderMarkdown(e);
    expect(page).toContain("Invented mandatory register");
    const optOut = structuredClone(e);
    // The untrusted raw input tries to assert register clearance despite an opt-out.
    const raw = optOut.people[0]!.ties[0]!.declarationTiming!.cleared!;
    expect(guidelineSchema.safeParse(optOut).success).toBe(true);
    expect(guidelineSchema.safeParse({ ...optOut, people: [{ ...optOut.people[0], ties: [{ ...cleared, declarationTiming: { ...cleared.declarationTiming, cleared: { ...raw, mandatory: false } } }] }, ...optOut.people.slice(1)] }).success).toBe(false);
    e.people[0]!.ties = [declared]; // an opt-out search supplies no qualifying clearance
    expect(derive(e, day)).toMatchObject({ step: 2, industry: "Yes" });
  });
  it("places a declared health-company founder with a vague product and keeps the stake uncertainty visible", () => {
    const e = fixture();
    const founder = { ...declared, kind: "ownership" as const, ownership: { healthCompany: "yes" as const,
      personalStake: "unknown" as const, relationship: "too vague" as const,
      publicRecord: { text: "Invented public record does not state the product.", refs: ["record"] } } };
    e.people[0]!.ties.push(founder);
    expect(guidelineSchema.safeParse(e).success).toBe(true);
    expect(countedByVagueness(founder)).toBe(true);
    expect(derive(e, day)).toMatchObject({ step: 2, industry: "Can't tell", withoutStep: 0 });
    e.people[0]!.ties[0]!.ownership = { ...founder.ownership, healthCompany: "unknown", relationship: "unknown" };
    expect(derive(e, day)).toMatchObject({ step: 0, result: "Link found, not placed" });
    e.people[0]!.ties[0]!.ownership = { ...founder.ownership, healthCompany: "yes", relationship: "different", personalStake: "yes" };
    expect(derive(e, day)).toMatchObject({ step: 3, industry: "Yes" });
  });
  it("keeps an unrelated but unknown-date outside payment not placed, not step 5", () => {
    const e = fixture();
    e.people[0]!.ties.push({ ...payment, provenance: "register", inField: "no", inPeriod: "unknown" });
    expect(derive(e, day)).toMatchObject({ step: 0, result: "Link found, not placed", recordsComplete: false, openSteps: [3] });
  });
  it("assigns a funder-driven step even with no members identified", () => {
    const e = fixture(); e.people = []; e.coverage.roster.complete = false; e.coverage.money.complete = false;
    expect(derive(e, day).result).toBe("No step");
    e.payers[0]!.direct = "yes";
    expect(derive(e, day)).toMatchObject({ step: 1, result: "step", recordsComplete: false });
  });
  it("uses the 19 published unnamed votes, not 23 listed people, for a possible majority", () => {
    const e = fixture();
    e.votingCount = 19; e.coverage.money.complete = false;
    const template = e.people[0]!;
    e.people = Array.from({ length: 23 }, (_, i) => ({ ...template, name: "Invented member " + i,
      chair: i === 22, decided: "unknown", declarationRead: "yes", leftDecision: "no", leftDiscussion: "no",
      ties: i < 8 ? [{ ...payment }] : i < 10 ? [{ ...payment, inPeriod: "unknown" }] : [] }));
    expect(derive(e, day)).toMatchObject({ step: 2, openSteps: [1] });
    e.votingCount = 23;
    expect(derive(e, day).openSteps).toEqual([]);
  });
  it("moves the chair and majority of an earlier edition to a separate neutral line; an office remains an indirect interest", () => {
    const e = fixture();
    const earlier = { ...payment, kind: "earlier stance" as const,
      earlierStance: { kind: "earlier edition" as const, direction: "same" as const } };
    for (const p of e.people) p.ties.push(earlier);
    e.earlierChecks = { checked: [{ text: "Earlier invented edition", refs: ["record"] }], notChecked: [{ text: "Individual opinions", refs: [] }] };
    expect(derive(e, day)).toMatchObject({ step: 5, recordsComplete: true, mark: true });
    expect(renderMarkdown(e)).toContain("Leader: Invented Lea Bov.");
    expect(renderMarkdown(e)).toContain("2 of 2 members counted in the decision held earlier positions (earlier edition).");
    expect(renderMarkdown(e)).toContain("earlier edition, same recommendation");
    e.people[0]!.ties.push({ ...payment, kind: "other", purpose: "Invented society office; no stance stated." });
    expect(derive(e, day).step).toBe(3);
  });
  it("hides an uncited structured source irrespective of page or source name", () => {
    const e = fixture();
    e.sources["unmatched"] = { ...e.sources.record!, quote: JSON.stringify({ "recipient": "Invented unmatched secret row" }) };
    expect(renderMarkdown(e)).toContain("Payment row not attributed");
    expect(renderMarkdown(e)).not.toContain("Invented unmatched secret row");
  });
});

// Assumptions must create a qualifying link or affirmative check contribution.
it("does not mark irrelevant undated facts or print unchanged counterfactual answers", () => {
  const e = fixture();
  const undated = { ...payment, provenance: "guideline declaration" as const, inPeriod: "unknown" as const, declarationTiming: { undated: true, window: "unknown" as const } };
  e.people[0]!.ties.push({ ...undated, kind: "other", inField: "no" }, { ...undated, industryPayer: "unknown" }, { ...undated, kind: "other", inField: "yes" });
  expect(e.people[0]!.ties.map(t => countedByDate(t))).toEqual([false, false, true]);
  expect(derive(e, day).counted).toHaveLength(1);
  e.people[0]!.ties = [payment, undated];
  const r = derive(e, day);
  expect(r.counted).toHaveLength(1);
  expect(r.withoutStep).toBe(r.step); expect(r.withoutIndustry).toBe(r.industry);
  expect(renderMarkdown(e)).not.toContain("Without those links:");
  expect(renderMarkdown(e)).not.toContain("the first check would answer");
});

it("distinguishes declared undated payments from dated facts on the page", () => {
  const e = fixture();
  e.people[0]!.ties.push({ ...payment, provenance: "guideline declaration", inPeriod: "unknown", declarationTiming: { undated: true, window: "unknown" } });
  const page = renderMarkdown(e);
  expect(page).toContain("Within the reporting period: Assumed yes (dates not published)");
  expect(page).toContain("assumed within the reporting years (dates not published)");
  expect(page).toContain("Its dates were not published; it is assumed to fall within the reporting years.");
});

it("uses the displayed check outcome for the undated counterfactual", () => {
  const e = fixture(); e.coverage.money.complete = false;
  e.people[0]!.ties.push({ ...payment, provenance: "guideline declaration", inPeriod: "unknown", declarationTiming: { undated: true, window: "unknown" } });
  const page = renderMarkdown(e);
  expect(page).toContain("the first check would answer Can&#39;t tell from the records checked");
  expect(page).not.toContain("first check would answer Yes");
});

it.each(["incomplete", "leader", "not deciding"] as const)("reports known unplaced links when %s", situation => {
  const e = fixture(); const p = e.people[0]!;
  p.ties.push({ ...payment, kind: situation === "leader" ? "employer" : "personal" });
  Object.assign(p, situation === "not deciding" ? { decided: "no", leftDecision: "unknown", leftDiscussion: "unknown" } : { decided: "no", leftDecision: "yes", leftDiscussion: "yes" });
  if (situation === "leader") p.chair = true;
  if (situation === "incomplete") e.coverage.money.complete = false;
  const result = derive(e, day);
  expect(result).toMatchObject({ step: 0, result: "Link found, not placed" });
  expect(result.unplaced[0]!.reason.length).toBeGreaterThan(0);
  expect(renderMarkdown(e)).toContain("Link found, not placed");
  expect(renderMarkdown(e)).not.toContain('data-result="No related link found" aria-current="true"');
  expect(renderMarkdown(e)).toContain('data-result="Link found, not placed" aria-current="true"');
});

it("uses one bounded decision group for unidentified members and unnamed ballots", () => {
  const e = fixture(), template = e.people[0]!;
  e.people = Array.from({length: 23}, (_, i) => ({ ...template, name: "Invented voter " + i, chair: i === 0,
    ties: i < 21 ? [{ ...payment, kind: "earlier stance" as const, earlierStance: {kind: "other guideline" as const, direction: "same" as const} }] : [] }));
  e.votingCount = 19;
  const group = decisionGroup(e, p => p.ties.length > 0);
  expect(group).toMatchObject({minimum:17, maximum:19, total:19});
  expect(decisionGroupWords(group)).toBe("between 17 and 19 of 19 members counted in the decision");
  expect(renderMarkdown(e)).toContain("between 17 and 19 of 19 members counted in the decision");
  expect(renderMarkdown(e)).not.toContain("21 of 19 members");
  delete e.votingCount; e.recordGaps = [{ group: "maker", text: "Five members not named", refs: ["record"], unidentifiedMembers: 5 }];
  expect(decisionGroup(e, p => p.ties.length > 0, true)).toMatchObject({minimum:21, maximum:26, total:28});
});

it("isolates each of the six extensions in both positions", () => {
  const baseline = { ...METHOD_EXTENSIONS };
  const undated = { ...payment, provenance: "guideline declaration" as const, inPeriod: "unknown" as const, declarationTiming: { undated: true, window: "unknown" as const } };
  const owned = { ...undated, kind: "ownership" as const, ownership: { healthCompany: "yes" as const, personalStake: "yes" as const, relationship: "same" as const, publicRecord: { text: "Invented related company", refs: ["record"] } } };
  const run = (key: keyof typeof METHOD_EXTENSIONS, verify: (on: boolean) => void) => {
    try { for (const on of [true, false]) { METHOD_EXTENSIONS[key] = on; verify(on); } }
    finally { Object.assign(METHOD_EXTENSIONS, baseline); }
  };
  run("declaredUndatedBeyondRelatedPersonal", on => {
    expect(tieLevel({ ...undated, inField: "no" })).toBe(on ? "indirect" : "unknown");
    expect(tieLevel(undated)).toBe("direct");
    expect(tieLevel(owned)).toBe("direct");
  });
  run("showUnplacedResult", on => {
    const e = fixture(); e.people[0]!.ties.push({ ...payment, inPeriod: "unknown" });
    expect(derive(e, day).result).toBe(on ? "Link found, not placed" : "No related link found");
    expect(derive(e, day).industry).toBe("Can't tell");
  });
  run("ownershipFirstCheck", on => {
    const e = fixture(); e.people[0]!.ties.push(owned);
    const r = derive(e, day);
    expect(r.step).toBe(2);
    expect(r.industry).toBe(on ? "Yes" : "No");
    expect(money(owned)).toBe(on ? "yes" : "no");
    expect(moneyQuestion().includes("part-owner")).toBe(on);
    expect(renderMarkdown(e).includes("personal ownership stakes in")).toBe(on);
    expect(renderMarkdown(e).includes("A personal ownership stake in a health company also counts for the first check")).toBe(on);
  });
  run("countSameBodyEarlierEdition", on => {
    const e = fixture(); e.people[0]!.ties.push({ ...payment, kind: "earlier stance", earlierStance: { kind: "earlier edition", direction: "same" } });
    expect(derive(e, day).step).toBe(on ? 5 : 3);
    expect(tieLevel(e.people[0]!.ties[0]!)).toBe(on ? "none" : "indirect");
    expect(renderMarkdown(e).includes("earlier edition, same recommendation")).toBe(on);
    expect(tieLevel({ ...payment, kind: "earlier stance", earlierStance: { kind: "other guideline", direction: "same" } })).toBe("none");
  });
  run("keepRelatedResearchRole", on => {
    expect(tieLevel({ ...payment, kind: "other", relatedResearchRole: true })).toBe(on ? "indirect" : "none");
    expect(tieLevel({ ...payment, kind: "study" })).toBe("direct");
  });
  run("vagueRequiresKnownHealthCompany", on => {
    const vague = { ...owned, ownership: { ...owned.ownership, relationship: "too vague" as const, healthCompany: "unknown" as const } };
    expect(tieLevel(vague)).toBe(on ? "unknown" : "direct");
    expect(tieLevel({ ...vague, ownership: { ...vague.ownership, healthCompany: "yes" } })).toBe("direct");
    expect(tieLevel(owned)).toBe("direct");
  });
});

it("requires a recorded provenance for every link", () => {
  const e = fixture(); e.people[0]!.ties.push(payment);
  expect(guidelineSchema.safeParse(e).success).toBe(true);
  const { provenance: _, ...missing } = payment;
  expect(guidelineSchema.safeParse({ ...e, people: [{ ...e.people[0], ties: [missing] }, ...e.people.slice(1)] }).success).toBe(false);
});

it("bounds possible links when the published voter count exceeds the listed decision members", () => {
  const e = fixture();
  e.people[0]!.ties.push(payment);
  e.votingCount = 5;
  expect(decisionGroup(e, p => p.ties.length > 0, true)).toMatchObject({
    listed: 2, matching: 1, missing: 3, total: 5, minimum: 1, maximum: 4,
  });
  expect(decisionGroup(e, p => p.ties.length > 0, false).maximum).toBe(1);
});

it("uses the same reporting-year condition for other roles and leaves qualifying direct study roles distinct", () => {
  const role = { ...payment, kind: "other" as const, inPeriod: "unknown" as const, inThreeYears: "yes" as const, declarationTiming: { undated: true, window: "unknown" as const } };
  expect(tieLevel(role)).toBe("indirect");
  expect(countedByDate(role)).toBe(true);
  expect(tieLevel(role, "threeYears")).toBe("indirect");
  expect(tieLevel({ ...role, provenance: "other record", declarationTiming: undefined })).toBe("unknown");
  expect(tieLevel({ ...role, declarationTiming: { undated: false, window: "unknown" } })).toBe("unknown");
  expect(tieLevel({ ...role, inPeriod: "no" })).toBe("none");
  expect(tieLevel({ ...role, kind: "study", provenance: "other record", declarationTiming: undefined })).toBe("direct");
});

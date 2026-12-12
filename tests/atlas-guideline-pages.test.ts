import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { InMemoryAtlasPageSource, InMemoryAtlasPersonClaims, InMemoryAtlasPublicationStore } from "@askrigor/evidence-repository";
import { guidelineSchema } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { derive, DISCLAIMER, MARK, MARK_NOTE, RECUSAL_NOTE, STEPS } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { guidelineSubjects, renderGuideline, renderGuidelineDispute, renderGuidelineList } from "../apps/research-mcp/src/atlas/guideline-pages.js";
import { escapeHtml } from "../apps/research-mcp/src/atlas/pages.js";
import { createAtlasPagesHandler, type CreateAtlasPagesHandlerOptions } from "../apps/research-mcp/src/atlas/pages-http.js";
import { lookupAtlas } from "../apps/research-mcp/src/atlas/lookup-tool.js";
import { runGuidelineReportsAdmin } from "../apps/research-mcp/src/atlas/person-claims-admin.js";
import { previewDir, renderMarkdown, renderPreviews } from "../scripts/render-guideline-entries.mts";

import { atStep, day, fixture, guidelineRequest, paymentsFixture, type PageRequest } from "./fixtures/atlas-guideline.js";

// The page's text without its tags, for word checks in these tests. Taking tags out once can leave a new tag
// behind ("<<b>i>" becomes "<i>"), so it repeats until nothing changes.
function textOf(page: string): string {
  let text = page;
  let previous: string;
  do { previous = text; text = text.replace(/<[^>]*>/gu, ""); } while (text !== previous);
  return text;
}

describe("an invented panel, including its patient partner", () => {
  it.each([0,1,2,3,4,5])("shows the label for position %i in words and keeps the medical notice adjacent", n => {
    const e = atStep(n);
    const result = derive(e, day);
    expect(result.step).toBe(n);
    const page = renderGuideline(e, day, false);
    expect(page).toContain(escapeHtml(STEPS[n]!));
    if (n) expect(page).toContain(`Concern level ${n} of 5 (1 is the most concern, 5 the least):`);
    expect(page.includes(MARK)).toBe(n === 3 || n === 5);
    expect(page).toContain(escapeHtml(DISCLAIMER));
    if (result.mark) expect(page).toContain(MARK + "</strong></p><p>" + escapeHtml(MARK_NOTE));
    if (n === 4) expect(page).toContain(escapeHtml(RECUSAL_NOTE));
    expect(page.replace(escapeHtml(MARK_NOTE), "")).not.toMatch(/\b(?:safe|trusted|trustworthy|vetted|approved|recommended by AskRigor)\b/iu);
  });

  it("distinguishes a fully recused member from an independent panel and rejects incomplete evidence", () => {
    const e = atStep(4);
    expect(derive(e, day)).toMatchObject({ industry: "Yes", mark: false, step: 4 });
    e.people[0]!.leftDiscussion = "no";
    expect(derive(e, day).step).toBe(2);
    for (const key of ["roster", "money", "study"] as const) {
      const missing = fixture(); missing.coverage[key].complete = false;
      expect(derive(missing, day)).toMatchObject({ mark: false, step: 0 });
    }
    const incomplete = fixture(); incomplete.people[0]!.decided = "unknown";
    expect(derive(incomplete, day).step).toBe(5);
    const payerUnknown = fixture(); payerUnknown.payers[0]!.indirect = "unknown";
    expect(derive(payerUnknown, day).step).toBe(0);
    const failed = fixture(); failed.checks.search.status = "Falls short";
    expect(derive(failed, day)).toMatchObject({ mark: false, step: 5 });
    expect(renderGuideline(failed, day, false)).toContain(escapeHtml(DISCLAIMER));
    failed.checks.search.status = "Does not apply"; failed.checks.search.reason = "The panel reviewed all recorded cases.";
    expect(derive(failed, day).mark).toBe(true);
    failed.checks.search.reason = "";
    expect(guidelineSchema.safeParse(failed).success).toBe(false);
    expect(derive(failed, day).mark).toBe(false);
  });

  it("handles study leaders, payers, a majority and the three alternative thresholds", () => {
    const e = atStep(2); e.people[0]!.ties[0]!.kind = "study";
    expect(derive(e, day)).toMatchObject({ industry: "No", ranStudy: "Yes", mark: false });
    e.people[1]!.decided = "no"; expect(derive(e, day).step).toBe(1);
    const payer = fixture(); payer.payers[0]!.direct = "yes";
    expect(derive(payer, day).step).toBe(1);
    const employer = atStep(3);
    expect(derive(employer, day, "employer")).toMatchObject({ mark: false, step: 2 });
    const fixed = atStep(2); fixed.people[0]!.ties[0]!.inThreeYears = "no";
    expect(derive(fixed, day, "threeYears")).toMatchObject({ mark: true, step: 5 });
    employer.people[0]!.ties[0]!.kind = "practice";
    expect(derive(employer, day, "wider").mark).toBe(false);
    expect(derive(employer, "2027-01-01").overdue).toBe(false);
    expect(renderGuideline(employer, "2027-01-02", false)).toContain("AskRigor’s next check is overdue.");
  });

  it("rejects uncited people, ties, complete disclosures and out-of-schema sources", () => {
    const e = atStep(2); e.people[0]!.refs = [];
    expect(guidelineSchema.safeParse(e).success).toBe(false);
    e.people[0]!.refs = ["record"]; e.people[0]!.ties[0]!.refs = ["absent"];
    expect(guidelineSchema.safeParse(e).success).toBe(false);
    const c = fixture(); c.coverage.roster.refs = []; expect(guidelineSchema.safeParse(c).success).toBe(false);
    c.coverage.roster.refs = ["record"]; delete c.sources.record;
    expect(guidelineSchema.safeParse(c).success).toBe(false);
    const broken = fixture(); broken.sources.record!.url = "javascript:void(0)";
    expect(guidelineSchema.safeParse(broken).success).toBe(false);
  });
});

function serve(options: CreateAtlasPagesHandlerOptions, work: (request: PageRequest) => Promise<void>) {
  return work(guidelineRequest(createAtlasPagesHandler(options)));
}
describe("guideline pilot HTTP", () => {
  const path = "/atlas/guidelines";
  const e = fixture();
  it("keeps all three paths, navigation, search, sitemap and lookup separate while off", async () => {
    const source = new InMemoryAtlasPageSource({ publications: new InMemoryAtlasPublicationStore() });
    await serve({ enabled: true, source }, async request => {
      for (const tail of ["", "/invented-panel", "/invented-panel/person"])
        expect((await request(path + tail)).status).toBe(404);
      expect((await request(path + "/invented-panel/person", { method: "POST" })).status).toBe(404);
      for (const route of ["/atlas", "/atlas/search?q=invented", "/atlas/sitemap.xml"]) {
        const response = await request(route); expect(response.status).toBe(200);
        expect(await response.text()).not.toMatch(/\/atlas\/guidelines|An invented recommendation/u);
      }
      expect(JSON.stringify(await lookupAtlas({ query: "invented" }, { source }))).not.toContain(e.title);
    });
  });
  it("filters the listing, serves a detail and reopens only the reported slug after a protected submission", async () => {
    const store = new InMemoryAtlasPersonClaims();
    const other = { ...e, title: "Other recommendation", topic: "Second", issuer: "Other", country: "Elsewhere", slug: "other" };
    await serve({ enabled: true, guidelines: { store, entries: [e, other] } }, async request => {
      for (const k of ["topic", "issuer", "country"] as const) {
        const page = await (await request(path + "?" + new URLSearchParams({ [k]: e[k] }))).text();
        expect(page).toContain(e.title); expect(page).not.toContain(other.title);
      }
      const detail = path + "/" + e.slug;
      expect(await (await request(detail)).text()).toContain(MARK);
      const form = await (await request(detail + "/person")).text();
      const token = /name="token" value="([^"]+)"/u.exec(form)![1]!;
      const sentence = /<option value="([a-f0-9]{64})"/u.exec(form)![1]!;
      const post = (origin: string, key: string) => request(detail + "/person", { method: "POST", headers: { origin },
        body: new URLSearchParams({ token, sentence: key, what: "Private correction text.", email: "test@example.org", legal: "yes" }) });
      expect((await post("https://elsewhere.example", sentence)).status).toBe(403);
      expect((await post("https://askrigor.com", "absent")).status).toBe(400);
      expect((await post("https://askrigor.com", sentence)).status).toBe(200);
      expect(await (await post("https://askrigor.com", sentence)).text()).toContain("Already received");
      expect(await store.listQueue(10)).toMatchObject([{ subjectKind: "guideline", publicationNumber: e.slug, legal: true }]);
      const opened = await (await request(detail)).text();
      expect(opened).toContain("Someone reported an error on this page"); expect(opened).not.toContain(MARK);
      expect(opened).not.toMatch(/Private correction text|test@example.org/u);
      expect(await (await request(path + "/other")).text()).toContain(MARK);
      const operatorOutput: string[] = [];
      const output = (line: string) => { operatorOutput.push(line); };
      expect(await runGuidelineReportsAdmin(["guideline-list"], store, output)).toBe(0);
      const reports = operatorOutput.map(line => JSON.parse(line));
      expect(reports).toMatchObject([{ slug: e.slug, whatIsWrong: "Private correction text." }]);
      const report = [e.slug, String(reports[0].disputeNumber)];
      expect(await runGuidelineReportsAdmin(["guideline-close", ...report, "Published record checked again."], store, output)).toBe(0);
      const closed = await (await request(detail)).text();
      expect(closed).toContain(MARK);
      expect(closed).toContain("Published record checked again.");
      expect(closed).not.toMatch(/Private correction text|test@example.org/u);
      expect(await runGuidelineReportsAdmin(["guideline-reopen", ...report, "Further review needed."], store, output)).toBe(0);
      const reopened = await (await request(detail)).text();
      expect(reopened).toContain("Someone reported an error on this page");
      expect(reopened).not.toContain(MARK);
      expect((await request(path + "/absent/person")).status).toBe(404);
    });
  });
});

describe("checked-in review previews", () => {
  it("matches both the exact slug set and every rendered byte", () => {
    const entries = readGuidelines();
    const previews = renderPreviews(entries);
    const expectedSlugs = [
      "ash-aml-treatment-duration-2026", "ash-covid-critical-anticoagulation-2025",
      "bmj-2025-colonoscopy-polyp-detection", "bmj-2025-radicular-epidural-injection",
      "esge-2025-colonoscopy-polyp-detection", "nice-falls-risk-prediction-2025",
      "nice-pneumonia-early-discharge-2025", "uspstf-intimate-partner-violence-screening-2025",
      "uspstf-osteoporosis-age-65-2025", "who-meningitis-gram-stain-2025", "who-sickle-cell-transfusion-2025",
    ];
    expect(entries.map(e => e.slug).sort()).toEqual(expectedSlugs);
    expect(readdirSync(previewDir).sort()).toEqual(["README.md", ...expectedSlugs.map(s => s + ".md")].sort());
    expect(readdirSync(previewDir).sort()).toEqual([...previews.keys()].sort());
    for (const [file, bytes] of previews) expect(readFileSync(new URL(file, previewDir), "utf8"), file).toBe(bytes);
    for (const entry of entries) {
      const page = renderGuideline(entry, day, false);
      const markdown = renderMarkdown(entry);
      // The words AskRigor never uses are checked in AskRigor's own text. A source's quotation is the source's wording
      // ("Approved" in a declaration form), so the page is drawn once more with every quotation taken out.
      const ownWords = { ...entry, sources: Object.fromEntries(Object.entries(entry.sources)
        .map(([id, source]) => [id, { ...source, quote: source.quote === null ? null : "." }])) };
      expect(Object.values(entry.sources).filter(s => s.quote !== null).every(s => page.includes(escapeHtml(s.quote!)))).toBe(true);
      expect(textOf(renderGuideline(ownWords, day, false).replace(escapeHtml(MARK_NOTE), "")))
        .not.toMatch(/\b(?:safe|trusted|trustworthy|vetted|approved|recommended by AskRigor)\b/iu);
      expect(page).toContain(escapeHtml(entry.title)); expect(markdown).toContain(entry.title);
      expect(page).toContain(escapeHtml(derive(entry, day).label)); expect(markdown).toContain(derive(entry, day).label);
    }
  });
});

describe("the words and payment lists readers see", () => {
  it("removes the retired reader labels from the HTML, report forms and Markdown previews", () => {
    // The fixed parts also catch variants with a different person, count, date or answer.
    // The owner's mark, Conditional, source quotations and the explicitly kept labels may remain.
    const retired = [
      "No mark. In the public record", "points were not met or could not be confirmed", "This is not a finding that the advice is wrong",
      "Personal industry money", "Ran or paid for a study weighed here", "Did a panel member run or pay for a study weighed here?",
      "Did anyone on the panel receive a personal payment or transfer of value", "The money answer comes from the panel's own declarations",
      "AskRigor read this guideline's public record", "A tie is a reason to read more carefully", "Population:", "Panel strength:", "Panel certainty:",
      "Original recommendation wording not reached", "Original recommendation wording unavailable", "Current correction status unavailable",
      "Reopened for review after a correction", "Ties at the top", "Direct ties among those who decided", "Indirect ties among those who decided",
      "Ties kept out", "No ties found", "The record shows ties at the top", "The step reflects a documented tie",
      "Other interests could not be fully checked", "The interests step could not be confirmed", "The available records do not establish",
      "The records checked showed no ties that count", "has a transfer from", "These people stepped aside from this recommendation",
      "The ten process checks", "Documented", "Unclear", "Falls short", "Scope and options", "Evidence search", "Benefits, harms and burdens",
      "Certainty and strength", "Patient values", "Panel interests", "Voting rights and recusals", "Funder control", "Outside review and dissent",
      "Currency and updating", "Panel members and recusals", "Counted as helping decide", "Stepped aside from discussion:",
      "Stepped aside from the decision:", "Declaration read in full:", "personal payment or transfer of value", "payment or support to the employer",
      "role running or paying for research", "practice income", "earlier public position", "other interest", "Payer or study:", "Health industry payer:",
      "In the recommendation's field:", "In the disclosure period:", "Disclosure period:", "Guideline funding and control",
      "paid for this guideline and has a direct interest", "Direct interest:", "Indirect interest:", "Evidence coverage",
      "Roster, including chairs and patient partners", "Roles in the studies weighed", "Guideline payers", "Fixed three-year comparison",
      "Wider interests", "Wider stakes among decision makers", "previously recommended the same thing:", "Evidence reviews and studies",
      "12 things", "against the ten questions", "Ten questions about how the advice was made",
      "shown in what the guideline's makers published and", "Guideline advice checked by AskRigor",
      "gains in another way", "Gains in another way", "ran or paid for a study", "support discussed for the person's employer",
      "all products:", "single-entry fix", "One timed part of this entry's fix-round review took", "Initial review time reported:",
    ];
    const entries = [...readGuidelines(), { ...fixture(), wording: null }, ...[0, 1, 2, 3, 4, 5].map(atStep)].map(e => ({
      ...e, wording: e.wording === null ? null : "Quotation", sources: Object.fromEntries(Object.entries(e.sources)
        .map(([id, s]) => [id, { ...s, quote: s.quote === null ? null : "Quotation" }])),
    }));
    const pages = [
      ...renderPreviews(entries).values(), renderGuidelineList(entries, new URLSearchParams(), day, undefined),
      ...entries.flatMap(e => [renderMarkdown(e), renderGuideline(e, day, false), renderGuideline(e, day, true),
        renderGuidelineDispute(e, "test")]),
    ];
    const shown = pages.map(p => textOf(p).replaceAll("&#39;", "'").replaceAll("’", "'")).join("\n");
    // The source section's own title includes the former label "Patient values".
    const labelsOnly = shown.replaceAll("p. 5, Patient values and preferences, reference 47", "");
    for (const label of retired) expect(labelsOnly.includes(label), label).toBe(false);
    expect(shown).not.toMatch(/\bstep [1-5] of 5\b/iu);
  });

  it("adds only the listed amounts, by person and currency, and puts each person's records inside their fold", () => {
    const e = paymentsFixture();
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      const members = [...page.matchAll(/<details><summary>(.*?)<\/summary>([\s\S]*?)<\/details>/gu)];
      const first = members.find(m => m[1]!.includes(e.people[0]!.name))!;
      const other = members.find(m => m[1]!.includes(e.people[1]!.name))!;
      expect(first[1]).toBe("Invented Junia Stell — Patient partner · 4 payments listed · EUR 7.65 (Euro) · USD 10.30 (US Dollar) · 1 with amount unknown");
      expect(first[2]).toContain("Unnamed amount company");
      expect(first[2]).toContain("Amount unknown");
      expect(first[2]).toContain("linked to a study this advice rests on. Advice on the studied product.");
      expect(other[1]).toBe("Invented Lea Bov — Patient partner · no payments on the form AskRigor read");
      expect(other[2]).not.toContain("Unnamed amount company");
    }
  });

  it("explains the twelve questions once and counts unmet checks even when the answer is Yes", () => {
    const falls = readGuidelines().find(e => e.slug === "nice-falls-risk-prediction-2025")!;
    const listTitle = "Guidelines: how the advice was made and who was paid";
    const listing = renderGuidelineList([falls, fixture()], new URLSearchParams(), day, new Set());
    expect(listing).toContain(`<h1>${listTitle}</h1>`);
    const index = renderPreviews([falls, fixture()]).get("README.md")!;
    expect(index.startsWith("# " + listTitle + "\n")).toBe(true);
    for (const page of [listing, index, renderGuideline(falls, day, false), renderMarkdown(falls)]) {
      const text = textOf(page).replaceAll("&#39;", "'");
      expect(text.split("12 questions: 2 about the panel's ties and 10 about how it worked")).toHaveLength(2);
      expect(text).toContain("4 are met and 8 are not (listed next)");
      expect(text).toContain("a study this advice rests on? — Yes");
      expect(text).toContain("Concern level 2 of 5 (1 is the most concern, 5 the least): someone involved");
    }
  });

  it.each(["no", "none published"] as const)("keeps payments unknown in the fold when form status is %s", status => {
    const e = fixture();
    e.people[0]!.declarationRead = status;
    for (const page of [renderMarkdown(e), renderGuideline(e, day, false)])
      expect(page).toContain(escapeHtml("payments not known: AskRigor could not read this person's form") + "</summary>");
  });

  it("explains three unknown participation answers together and keeps a person's own record separate", () => {
    const e = fixture();
    for (const person of e.people) Object.assign(person, { decided: "unknown", leftDecision: "unknown",
      leftDiscussion: "unknown", recusal: "The meeting list names this person." });
    const sentence = "AskRigor's note: The list names this person, but the record does not say whether they took part in the discussion or voted, and AskRigor counts them in the decision because it found no record that they stepped aside.";
    for (const page of [renderMarkdown(e), renderGuideline(e, day, false)]) {
      const text = textOf(page).replaceAll("&#39;", "'");
      expect(text).toContain(sentence);
      expect(text).toContain("The meeting list names this person.");
      expect(text).not.toContain("Took part in deciding: Can't tell");
    }
    const subjects = guidelineSubjects(e).filter(subject => subject.text.includes(sentence));
    expect(new Set(subjects.map(subject => subject.key)).size).toBe(2);
    for (const person of e.people) expect(subjects.some(s => s.text.startsWith(person.name + " — "))).toBe(true);
  });

  it("names the registers, describes the promised fee and labels the two counting notes", () => {
    const entries = readGuidelines();
    const falls = entries.find(e => e.slug === "nice-falls-risk-prediction-2025")!;
    const aml = entries.find(e => e.slug === "ash-aml-treatment-duration-2026")!;
    const covid = entries.find(e => e.slug === "ash-covid-critical-anticoagulation-2025")!;
    for (const render of [renderMarkdown, (e: typeof aml) => renderGuideline(e, day, false)]) {
      expect(render(falls)).toContain("Disclosure UK, a public list of payments reported by drug companies");
      const page = render(aml).replaceAll("&#39;", "'");
      expect(page).toContain("CMS Open Payments, the US government register of payments from health companies");
      expect(page).toContain("The yearly totals include payments for any product.");
      expect(page).toContain("AskRigor's note: The form and the Australian register describe the same advisory board payment. The month, payer and activity match. AskRigor counts it once.");
      expect(page).toContain("AskRigor's note: Two records describe this March 2025 payment. AskRigor counts it once.");
      expect(render(covid)).toContain("Thrombosis Canada said it would pay Ottawa Hospital Research Institute for Deborah Siegal’s talk. She reported that she had received no fee for it.");
    }
    const matched = aml.people.flatMap(p => p.ties).filter(t => t.countingNote);
    expect(matched.map(t => t.purpose)).toEqual(["Took part in an advisory board.",
      "Fees for discussing an acute lymphoblastic leukemia case at a local hospital in Mexico."]);
    expect(matched.every(t => t.payments?.length === 0 && t.countingNote!.refs.length === 2)).toBe(true);
  });

  it("keeps an unconfirmed study link separate from a study the advice rests on", () => {
    const e = paymentsFixture();
    const study = e.people[0]!.ties.find(t => t.kind === "study")!;
    study.inField = "unknown";
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      expect(page).toContain("linked to a study. " + study.purpose);
      expect(page).not.toContain("linked to a study this advice rests on.");
    }
  });

  it("explains named payment registers where readers first meet them", () => {
    const registers = [
      ["CMS Open Payments", "US government register of payments from health companies"],
      ["Disclosure UK", "public list of payments reported by drug companies"],
      ["Medicines Australia", "payments from drug companies to health professionals"],
    ] as const;
    for (const entry of readGuidelines()) {
      const page = textOf(renderGuideline(entry, day, false));
      for (const [name, description] of registers) {
        const first = page.indexOf(name);
        if (first >= 0) expect(page.slice(Math.max(0, first - 80), first + 100), entry.slug).toContain(description);
      }
    }
  });

  it("counts every dated register payment in a grouped entry and keeps unknown currencies out of currency totals", () => {
    const e = atStep(2);
    e.people[0]!.ties[0]!.dates = "2025-07-01 USD 1,200.45 (record 8901), 2025-07-02 USD 12.35 (record 8902)";
    e.people[0]!.ties.push({ ...e.people[0]!.ties[0]!, payments: [{ amount: "50", currency: null }] });
    expect(renderGuideline(e, day, false)).toContain("3 payments listed · USD 1,212.80 (US Dollar) · 1 with currency unknown");
    e.people[0]!.ties[0]!.payments = [{ amount: null, currency: "EUR" }, { amount: "0.00", currency: "USD" }];
    expect(renderGuideline(e, day, false)).toContain(
      "3 payments listed · USD 0.00 (US Dollar) · 1 with amount unknown (EUR, Euro) · 1 with currency unknown",
    );
  });
});

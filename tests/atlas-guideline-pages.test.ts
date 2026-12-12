import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { InMemoryAtlasPageSource, InMemoryAtlasPersonClaims, InMemoryAtlasPublicationStore } from "@askrigor/evidence-repository";
import { guidelineSchema } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { derive, DISCLAIMER, MARK, RECUSAL_NOTE, STEPS } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { renderGuideline } from "../apps/research-mcp/src/atlas/guideline-pages.js";
import { escapeHtml } from "../apps/research-mcp/src/atlas/pages.js";
import { createAtlasPagesHandler, type CreateAtlasPagesHandlerOptions } from "../apps/research-mcp/src/atlas/pages-http.js";
import { lookupAtlas } from "../apps/research-mcp/src/atlas/lookup-tool.js";
import { runGuidelineReportsAdmin } from "../apps/research-mcp/src/atlas/person-claims-admin.js";
import { previewDir, renderMarkdown, renderPreviews } from "../scripts/render-guideline-entries.mts";

import { atStep, day, fixture, withGuidelineServer } from "./fixtures/atlas-guideline.js";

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
    expect(page).toContain(escapeHtml(STEPS[n]! + (n ? ` · step ${n} of 5` : "")));
    expect(page.includes(MARK)).toBe(n === 3 || n === 5);
    expect(page).toContain(escapeHtml(DISCLAIMER));
    if (result.mark) expect(page).toContain(MARK + "</strong></p>\n<p>" + escapeHtml(DISCLAIMER));
    if (n === 4) expect(page).toContain(RECUSAL_NOTE);
    expect(page).not.toMatch(/\b(?:safe|trusted|trustworthy|vetted|approved|recommended by AskRigor)\b/iu);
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
    expect(renderGuideline(employer, "2027-01-02", false)).toContain("Overdue for recheck");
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

function serve(options: CreateAtlasPagesHandlerOptions, work: (url: string) => Promise<void>) {
  return withGuidelineServer(createAtlasPagesHandler(options), work);
}
describe("guideline pilot HTTP", () => {
  const path = "/atlas/guidelines";
  const e = fixture();
  it("keeps all three paths, navigation, search, sitemap and lookup separate while off", async () => {
    const source = new InMemoryAtlasPageSource({ publications: new InMemoryAtlasPublicationStore() });
    await serve({ enabled: true, source }, async base => {
      for (const tail of ["", "/invented-panel", "/invented-panel/person"])
        expect((await fetch(base + path + tail)).status).toBe(404);
      expect((await fetch(base + path + "/invented-panel/person", { method: "POST" })).status).toBe(404);
      for (const route of ["/atlas", "/atlas/search?q=invented", "/atlas/sitemap.xml"]) {
        const response = await fetch(base + route); expect(response.status).toBe(200);
        expect(await response.text()).not.toMatch(/\/atlas\/guidelines|An invented recommendation/u);
      }
      expect(JSON.stringify(await lookupAtlas({ query: "invented" }, { source }))).not.toContain(e.title);
    });
  });
  it("filters the listing, serves a detail and reopens only the reported slug after a protected submission", async () => {
    const store = new InMemoryAtlasPersonClaims();
    const other = { ...e, title: "Other recommendation", topic: "Second", issuer: "Other", country: "Elsewhere", slug: "other" };
    await serve({ enabled: true, guidelines: { store, entries: [e, other] } }, async base => {
      for (const k of ["topic", "issuer", "country"] as const) {
        const page = await (await fetch(base + path + "?" + new URLSearchParams({ [k]: e[k] }))).text();
        expect(page).toContain(e.title); expect(page).not.toContain(other.title);
      }
      const detail = base + path + "/" + e.slug;
      expect(await (await fetch(detail)).text()).toContain(MARK);
      const form = await (await fetch(detail + "/person")).text();
      const token = /name="token" value="([^"]+)"/u.exec(form)![1]!;
      const sentence = /<option value="([a-f0-9]{64})"/u.exec(form)![1]!;
      const post = (origin: string, key: string) => fetch(detail + "/person", { method: "POST", headers: { origin },
        body: new URLSearchParams({ token, sentence: key, what: "Private correction text.", email: "test@example.org", legal: "yes" }) });
      expect((await post("https://elsewhere.example", sentence)).status).toBe(403);
      expect((await post("https://askrigor.com", "absent")).status).toBe(400);
      expect((await post("https://askrigor.com", sentence)).status).toBe(200);
      expect(await (await post("https://askrigor.com", sentence)).text()).toContain("Already received");
      expect(await store.listQueue(10)).toMatchObject([{ subjectKind: "guideline", publicationNumber: e.slug, legal: true }]);
      const opened = await (await fetch(detail)).text();
      expect(opened).toContain("Reopened for review"); expect(opened).not.toContain(MARK);
      expect(opened).not.toMatch(/Private correction text|test@example.org/u);
      expect(await (await fetch(base + path + "/other")).text()).toContain(MARK);
      const operatorOutput: string[] = [];
      const output = (line: string) => { operatorOutput.push(line); };
      expect(await runGuidelineReportsAdmin(["guideline-list"], store, output)).toBe(0);
      const reports = operatorOutput.map(line => JSON.parse(line));
      expect(reports).toMatchObject([{ slug: e.slug, whatIsWrong: "Private correction text." }]);
      const report = [e.slug, String(reports[0].disputeNumber)];
      expect(await runGuidelineReportsAdmin(["guideline-close", ...report, "Published record checked again."], store, output)).toBe(0);
      const closed = await (await fetch(detail)).text();
      expect(closed).toContain(MARK);
      expect(closed).toContain("Published record checked again.");
      expect(closed).not.toMatch(/Private correction text|test@example.org/u);
      expect(await runGuidelineReportsAdmin(["guideline-reopen", ...report, "Further review needed."], store, output)).toBe(0);
      const reopened = await (await fetch(detail)).text();
      expect(reopened).toContain("Reopened for review");
      expect(reopened).not.toContain(MARK);
      expect((await fetch(base + path + "/absent/person")).status).toBe(404);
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
      expect(textOf(renderGuideline(ownWords, day, false)))
        .not.toMatch(/\b(?:safe|trusted|trustworthy|vetted|approved|recommended by AskRigor)\b/iu);
      expect(page).toContain(escapeHtml(entry.title)); expect(markdown).toContain(entry.title);
      expect(page).toContain(escapeHtml(derive(entry, day).label)); expect(markdown).toContain(derive(entry, day).label);
    }
  });
});

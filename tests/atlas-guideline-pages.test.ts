import { specificLinkKind } from "../apps/research-mcp/src/atlas/guidelines/reader-copy.js";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { InMemoryAtlasPageSource, InMemoryAtlasPersonClaims, InMemoryAtlasPublicationStore } from "@askrigor/evidence-repository";
import { ABOUT, LINK_NOTE, OUTCOME, SCALE, SCALE_TITLE, UNKNOWN } from "../apps/research-mcp/src/atlas/guidelines/reader-copy.js";
import { CHECKS, guidelineSchema } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { stepLinks, derive, effectivePeriod, tieLevel, money, countedInDecision, participated, countedByDate, countedByVagueness, DISCLAIMER, INTRO, MARK, MARK_NOTE, MONEY_QUESTION, STEPS, STUDY_QUESTION } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
import { readGuidelines, publishedGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { comparisons, datesInWords, guidelineView, memberDeclaration, memberView, votingRuleApplies } from "../apps/research-mcp/src/atlas/guidelines/view.js";
import { guidelineSources, guidelineSubjects, renderGuideline, renderGuidelineDispute, renderGuidelineList } from "../apps/research-mcp/src/atlas/guideline-pages.js";
import { escapeHtml } from "../apps/research-mcp/src/atlas/pages.js";
import { createAtlasPagesHandler, type CreateAtlasPagesHandlerOptions } from "../apps/research-mcp/src/atlas/pages-http.js";
import { lookupAtlas } from "../apps/research-mcp/src/atlas/lookup-tool.js";
import { runGuidelineReportsAdmin } from "../apps/research-mcp/src/atlas/person-claims-admin.js";
import { basisLabel, anonymousText, readerSummary, readerListRow, readerRecommendation, readerReadGroups, readerChecked, readerDocumentRows, readerAccessCounts, readerFacts, readerTally, participationFacts, readerDeclarationRead, readerMemberScope, readerParticipationRule, readerCheckReason, readerUse, memberBlockNumber, readerGaps, readerMeaning, readerMoves, futureLevels, openStepSentence, readerChecks, readerLinkReasons, readerTable, tableLetters, readerTitle, readerRegisterCoverage, readerWords, READER_LIST_SCALE } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { previewDir, renderMarkdown, renderPreviews } from "../scripts/render-guideline-entries.mts";

import { atStep, day, fixture, guidelineRequest, payment, paymentsFixture, type PageRequest } from "./fixtures/atlas-guideline.js";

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
    if (n) expect(page).toContain(`<strong class="step-${n}">This recommendation’s step</strong>`);
    else { expect(page).toContain('<span class="step-0">No related link found among 2 identified members</span>'); expect(page).not.toContain("This recommendation’s step"); }
    expect(page.includes(MARK)).toBe(n === 3 || n === 5);
    expect(page).toContain(escapeHtml(ABOUT));
    if (result.mark) expect(page).toContain(MARK + "</strong></p><p>" + escapeHtml(MARK_NOTE));
    if (n === 4) expect(page).toContain(escapeHtml(LINK_NOTE));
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
    expect(renderGuideline(failed, day, false)).toContain(escapeHtml(ABOUT));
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
  it("applies the same self-funding development and approval criterion to ASH and WHO", () => {
    const entries = readGuidelines();
    const ash = entries.find(e => e.slug === "ash-covid-critical-anticoagulation-2025")!;
    const who = entries.find(e => e.slug === "who-sickle-cell-transfusion-2025")!;
    expect(ash.checks.funding.status).toBe("Falls short");
    expect(who.checks.funding.status).toBe("Falls short");
    expect(ash.sources.payer?.quote).toContain("approved by the ASH Guideline Oversight Subcommittee");
    expect(ash.sources["original-funding"]?.quote).toContain("wholly funded by ASH, a nonprofit medical specialty society that represents hematologists");
    expect(ash.checks.funding.refs).toEqual(expect.arrayContaining(["original-funding", "original-panel", "payer"]));
    expect(ash.coverage.funders.complete).toBe(true);
    expect(ash.payers[0]).toMatchObject({ direct: "no", control: expect.stringContaining("nonprofit medical specialty society") });
    expect(who.checks.funding.refs).toEqual(expect.arrayContaining(["hrp-department", "maker-role", "maker-draft"]));
    expect(who.sources["maker-role"]?.quote).toContain("Work on the guideline was initiated by the WHO Department of Sexual and Reproductive Health and Research");
    expect(who.sources["maker-role"]?.quote).toContain("Doris Chou of the WHO Department of Sexual and Reproductive Health and Research managed the guideline development process");
    expect(who.sources["maker-draft"]?.quote).toContain("final guideline document with substantial input from Doris Chou");
    expect(who.sources["hrp-department"]).toMatchObject({ page: "WHO SRH department overview", access: "opened" });
    expect(who.sources["hrp-department"]?.quote).toContain("Including the Human Reproduction Special Programme (HRP)");
    for (const reason of [who.checks.funding.reason, who.coverage.funders.reason, who.payers[0]!.control]) {
      expect(reason).toContain("co-sponsored by UNDP, UNFPA, UNICEF, WHO and the World Bank and hosted by WHO");
      expect(reason).not.toContain("Its Human Reproduction Programme");
    }
    expect(renderMarkdown(who)).toContain("6 are true and 3 are not true. For 3");
    expect(renderMarkdown(ash)).toContain("7 are true and 2 are not true. For 3");
  });

  it("matches both the exact slug set and every rendered byte", () => {
    const entries = readGuidelines();
    const previews = renderPreviews(entries, publishedGuidelines());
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
      const ownWords = { ...entry, people: entry.people.map(p => ({ ...p, ties: p.ties.map(t => ({ ...t, declarationQuote: t.declarationQuote ? { ...t.declarationQuote, text: "." } : undefined })) })), sources: Object.fromEntries(Object.entries(entry.sources)
        .map(([id, source]) => [id, { ...source, quote: source.quote === null ? null : "." }])) };
      for (const [id, source] of Object.entries(entry.sources)) {
        if (source.quote === null) continue;
        let parsed: unknown;
        try { parsed = JSON.parse(source.quote); } catch { try { parsed = JSON.parse("[" + source.quote + "]"); } catch { parsed = null; } }
        const records = (Array.isArray(parsed) ? parsed : [parsed]).filter(r => r !== null && typeof r === "object" && !Array.isArray(r));
        if (!records.length || records.some(r => Object.values(r).some(v => typeof v !== "string"))) {
          if (source.memberRecord === "outside" && !entry.people.some(member => member.memberMatches?.some(match => match.records.includes(id)) && member.ties.some(tie => tie.refs.includes(id)))) {
            expect(page).toContain("Record under the same name; not attributed to the panel member.");
          } else expect(page).toContain(escapeHtml(source.quote));
          continue;
        }
        // Independently parse every stored structured record, and compare all fields,
        // including blank values and the original field names, on both reader surfaces.
        for (const surface of [page, markdown]) {
          const start = surface.indexOf('<li id="src-' + id + '">');
          const end = surface.indexOf('<li id="src-', start + 1);
          const fold = surface.slice(start, end < 0 ? undefined : end);
          const decoded = [...fold.matchAll(/<dl class="guideline-source-record">([\s\S]*?)<\/dl>/gu)]
            .map(m => [...m[1]!.matchAll(/<dt data-field="([^"]+)">[^<]+<\/dt><dd>([^<]*)<\/dd>/gu)].map(pair => [pair[1], pair[2]]));
          if (!entry.people.some(member => member.ties.some(tie => tie.refs.includes(id)))) {
            expect(decoded, id).toEqual([]);
            expect(fold).toContain("Payment row not attributed to the panel member; its fields are not displayed.");
            expect(fold).toContain(escapeHtml(source.url));
          } else expect(decoded, id).toEqual(records.map(r => Object.entries(r).map(([k,v]) => [escapeHtml(k), v === "" ? "Empty field" : escapeHtml(v as string)])));
          expect(fold).not.toContain(escapeHtml(source.quote));
        }
      }
      expect(textOf(renderGuideline(ownWords, day, false).replace(escapeHtml(MARK_NOTE), "")))
        .not.toMatch(/\b(?:safe|trusted|trustworthy|vetted|approved|recommended by AskRigor)\b/iu);
      expect(page).toContain(escapeHtml(entry.title)); expect(markdown).toContain(entry.title);
      expect(page).toContain(escapeHtml(entry.wording!));
    }
  }, 30000);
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
      INTRO, DISCLAIMER, MONEY_QUESTION, STUDY_QUESTION, ...Object.values(CHECKS), ...STEPS,
      "This is not advice to follow this guideline", "are met and", "payments not known:", "Not stated",
      "One member who took part led research the panel used.", "Concern level", "Shown in the record", "How the panel worked", "against the ten questions", "Ten questions about how the advice was made",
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
    expect(shown).toMatch(/\bstep [1-5] of 5\b/iu);
  });

  it("labels one form-derived record as a record, not a count of actual payments", () => {
    const e = readGuidelines().find(e => e.slug.startsWith("esge-"))!;
    const p = e.people.find(p => p.ties.some(t => t.refs.includes("bisschops")))!;
    const m = memberView(e, p);
    expect(m.summary).toContain("1 declaration entry listed · 1 record with amount unknown");
    expect(m.summary).not.toContain("1 payment listed");
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      expect(page).toContain(escapeHtml(m.summary));
      expect(page).toContain("A declaration entry can list several fees, grants or companies; it is not a count of actual payments.");
    }
  });

  it("adds only the listed amounts, by person and currency, and puts each person's records inside their fold", () => {
    const e = paymentsFixture();
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      const members = [...page.matchAll(/<details><summary>([^<]*Invented [^<]+)<\/summary>([\s\S]*?)(?=<details><summary>Invented |<\/section>|### Who paid|$)/gu)];
      const first = members.find(m => m[1]!.includes(e.people[0]!.name))!;
      const other = members.find(m => m[1]!.includes(e.people[1]!.name))!;
      expect(first[1]).toContain("4 declaration entries listed · EUR 7.65 (Euro) · USD 10.30 (US Dollar) total of 2 records · 1 record with amount unknown");
      expect(first[1]).toContain(escapeHtml(memberDeclaration(e, e.people[0]!).text));
      expect(first[2]).toContain("Unnamed amount company");
      expect(first[2]).toContain("Amount unknown");
      expect(first[2]).toContain("linked to a study this advice rests on.");
      expect(first[2]).toContain("Advice on the studied product.");
      expect(other[1]).toBe("Invented Lea Bov — Patient partner · " + escapeHtml(memberDeclaration(e, e.people[1]!).text));
      expect(other[2]).not.toContain("Unnamed amount company");
    }
  });

  it("says every panel member only when the member list is complete, and shows a member's own register notes in that member's entry", () => {
    for (const e of readGuidelines()) {
      const page = renderGuideline(e, day, false);
      const heading = e.coverage.roster.complete ? "Every panel member and their reported links" : "Panel members AskRigor could identify, and their reported links";
      expect(page, e.slug).toContain(heading);
      for (const p of e.people) for (const n of p.notes ?? []) {
        const start = page.indexOf("<details><summary>" + escapeHtml(p.name));
        expect(start, p.name).toBeGreaterThan(-1);
        // Source folds have their own class, so the next bare fold is the next member's entry.
        const next = page.indexOf("<details><summary>", start + 1);
        const entry = page.slice(start, next > -1 ? next : page.indexOf("</section>", start));
        expect(entry).toContain(escapeHtml(n.text));
      }
    }
    expect(readGuidelines().some(e => e.people.some(p => p.notes?.length))).toBe(true);
  });

  it("gives each of the twelve lines one of three results whose words never overlap", () => {
    const words = Object.values(OUTCOME).map(w => w.toLowerCase());
    expect(new Set(words).size).toBe(3);
    // "Shown" and "Shown, and it falls short" let the count call a failed line shown: no result may begin another.
    for (const a of words) for (const b of words) if (a !== b) expect(b.startsWith(a), a + " / " + b).toBe(false);
  });

  const stepHeading = (n: number) => n === 0 ? "Why the records leave the step uncertain" : n === 5 ? "Whose records were checked?" : "Whose links explain this step?";

  it("explains the two kinds of checks, the direction of the scale and what an unknown step means",()=>{
    for (const n of [0,1,2,3,4,5]) {
      const e=atStep(n),v=guidelineView(e,day);
      for (const page of [renderGuidelineList([e],new URLSearchParams(),day,new Set()),renderPreviews([e]).get("README.md")!]){
        expect(page).toContain("Step 1 means greatest concern about links");
        expect(page).toContain("step 5 least");
        expect(page).toContain("No related link found:");
        expect(page).toContain(escapeHtml(firstListFact(e,v)).split(" (")[0]!);
        expect(page).toContain("free of personal payments from, or personal ownership stakes in, health companies");
        expect(page).toContain("running or funding a study the panel used as direct evidence");
      }
      for(const page of [renderGuideline(e,day,false),renderMarkdown(e)]){
        expect(page).toContain(escapeHtml(firstResult(e,v)));
        expect(page).toContain("The 12 checks do not determine the step");
        expect(page).toContain("The panel was free of members with a role running or funding a study used as direct evidence for this recommendation.");
        expect(page).toContain("Who the result rests on");
      }
    }
  });

  it("makes the population and a study role clear without implying a vote against the advice", () => {
    const falls = readGuidelines().find(e => e.slug === "nice-falls-risk-prediction-2025")!;
    for (const page of [renderGuideline(falls, day, false), renderMarkdown(falls)]) {
      const opening = page.slice(0, page.indexOf("What did AskRigor check?"));
      expect(opening).toContain("people aged 65 or over and those aged 50 to 64 at higher risk of falling");
      expect(opening).toContain("assess individual risk factors");
      expect(opening).toContain("a calculation or checklist that estimates risk");
      expect(page).toContain("One panel member did have a study role.");
      expect(page).toContain("NICE required this member to withdraw from the decision; whether they did is not recorded.");
      expect(page).toContain("The register says a co-opted study co-author must withdraw from recommendation-making");
      expect(page).toContain("withdrawal from this advice is unclear");
      expect(page).not.toContain("Took part in the vote?");
      expect(page).not.toContain("The member stepped aside from the decision.");
      expect(page).toContain("<strong>Can&#39;t tell from the records checked</strong> — <em>The panel was free of personal payments");
      expect(page).toContain("Under the counting rule, this member is not counted among those who decided, but still counts toward the step because withdrawal from discussion is not recorded.");
      expect(page).not.toContain("Voted: No");
    }
  });

  it("shows known links, then missing evidence, then step and process checks on detail surfaces",()=>{
    for(const e of readGuidelines()) for(const page of [renderGuideline(e,day,false),renderMarkdown(e)]){
      const order=["What the guideline says","What this page is","The result","The scale","Who the result rests on","Earlier positions","What AskRigor checked","What could not be checked","What would change the result","The 12 checks"].map(h=>page.indexOf(page.includes("<html")?"<h2>"+h+"</h2>":"## "+h+"\n"));
      expect(order.every(i=>i>=0)).toBe(true);
      expect(order).toEqual([...order].sort((a,b)=>a-b));
      const evidence=page.slice(order[4],order[5]);
      for(const g of readerTable(e,guidelineView(e,day).step)){
        expect(evidence).toContain('id="link-'+g.letter+'"');
        for(const ref of g.refs)expect(evidence).toContain('#src-'+ref);
      }
    }
  });

  it("puts the reader’s questions in order and matches every count to its twelve lines", () => {
    const headings = ["What the guideline says", "What this page is", "The result", "The scale", "Who the result rests on", "Earlier positions", "What AskRigor checked", "What could not be checked", "What would change the result", "The 12 checks"];
    const exception = fixture();
    exception.checks.currency = { status: "Does not apply", reason: "Explained exception.", refs: ["record"] };
    for (const e of [...readGuidelines(), exception]) {
      for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
        const offsets = headings.map(h => page.indexOf(page.includes("<html") ? `<h2>${h}</h2>` : `## ${h}\n`));
        expect(offsets[0]).toBeGreaterThan(-1);
        expect(offsets).toEqual([...new Set(offsets)].sort((a,b) => a-b));
        expect(page.indexOf("<summary>More detail</summary>")).toBeGreaterThan(offsets.at(-1)!);
        const area = page.slice(page.indexOf("12 checks on how the advice was made",page.indexOf("<summary>More detail</summary>")), page.indexOf("<h3>The full record</h3>",page.indexOf("<summary>More detail</summary>")));
        const rows = [...area.matchAll(/<li><strong>([^<]+)<\/strong> — <em>([^<]+)<\/em> ([^<]+)/gu)];
        expect(rows).toHaveLength(12);
        expect(new Set(rows.map(row => row[2])).size).toBe(12);
        const labels = Object.values(OUTCOME).map(escapeHtml);
        for (const row of rows) expect(labels).toContain(row[1]);
        const [met, unmet, unknown] = labels.map(label => rows.filter(row => row[1] === label).length);
        // The count is read back from the sentence a reader sees and compared with the labels on the 12 lines.
        const sentence = area.match(/the records checked show that (none|\d+) (?:is|are) true(?: and (\d+) (?:is|are) not true)?\.(?: For (\d+), AskRigor can(?:'|&#39;)t tell from the records checked\.)? This count describes how the advice was made\./u);
        expect(sentence, "count sentence").not.toBeNull();
        expect([sentence![1] === "none" ? 0 : Number(sentence![1]), Number(sentence![2] ?? 0), Number(sentence![3] ?? 0)]).toEqual([met, unmet, unknown]);
        expect(unmet! + unknown!).toBe(derive(e, day).unmet.length);
        expect(area).not.toContain("This recommendation’s step");
      }
    }
  });

  it("separates publisher record limits from AskRigor coverage and access in gap and no-step text", () => {
    const entries = readGuidelines();
    for (const e of entries) {
      const v = guidelineView(e, day);
      const publish = v.readerEvidence.gaps.find(l => l.text.startsWith("Not published by the guideline maker: "));
      const access = v.readerEvidence.gaps.find(l => l.text.startsWith("Not checked by AskRigor or could not be opened: "));
      expect(publish, e.slug).toBeDefined();
      expect(access, e.slug).toBeDefined();
      for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
        expect(page).toContain(escapeHtml(publish!.text));
        expect(page).toContain(escapeHtml(access!.text));
        expect(page).not.toContain("tell from what was published");
        expect(page).not.toContain("— Complete.");
      }
      if (!v.step) {
        expect(v.headline.text).toContain(publish!.text);
        expect(v.headline.text).toContain(access!.text);
      }
    }
    const us = entries.find(e => e.slug === "uspstf-osteoporosis-age-65-2025")!;
    // The source correction in point 3 gives this entry a step. Exercise the
    // earlier no-step evidence state on a copy, without changing the actual entry.
    const before = structuredClone(us); before.people.find(p => p.name === "David Chelmow")!.ties[0]!.inField = "unknown";
    const v = guidelineView(before, day);
    expect(v.step).toBe(0);
    expect(v.headline.text).toContain("do not give all the form dates");
    expect(v.headline.text).toContain("not the individual forms");
    expect(v.headline.text).toContain("searched for 11 of 18");
    expect(v.headline.text).toContain("5 were not searched");
    const esge = guidelineView(entries.find(e => e.slug.startsWith("esge-"))!, day);
    expect(esge.readerEvidence.gaps.find(l => l.text.startsWith("Not published by the guideline maker:"))?.text).toContain("not the leader");
    expect(v.readerEvidence.gaps.some(l => l.text.includes("indirect benefit") && l.text.includes("AHRQ"))).toBe(true);
  });

  it("records the verified osteoporosis guideline role as related, not as a personal payment or study role, and shows the unrelated federal grants", () => {
    const e = readGuidelines().find(e => e.slug === "uspstf-osteoporosis-age-65-2025")!;
    const chelmow = e.people.find(p => p.name === "David Chelmow")!.ties[0]!;
    const lee = e.people.find(p => p.name === "Sei Lee")!.ties[0]!;
    expect(chelmow).toMatchObject({ kind: "other", inField: "yes" });
    expect(chelmow.earlierStance).toBeUndefined();
    expect(tieLevel(chelmow)).toBe("indirect");
    expect(chelmow.refs).toEqual(expect.arrayContaining(["chelmow", "chelmow-acog-2021", "acog-screening-2021"]));
    expect(lee).toMatchObject({ kind: "other", inField: "no", industryPayer: "no" });
    expect(lee.refs).toEqual(expect.arrayContaining(["lee", "lee-nia-k24", "lee-nia-r01"]));
    expect(derive(e, day)).toMatchObject({ step: 3, result: "step", industry: "Can't tell", ranStudy: "Can't tell", mark: false });
    const before = structuredClone(e); before.people.find(p => p.name === "David Chelmow")!.ties[0]!.inField = "unknown";
    expect(derive(before, day)).toMatchObject({ step: 0, industry: "Can't tell", ranStudy: "Can't tell", mark: false });
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      const top = page.slice(page.indexOf("Links the records show"), page.indexOf("What could not be checked", page.indexOf("Links the records show")));
      expect(page).toContain("2021 ACOG guideline");
      expect(page).toContain("age 65");
      expect(top).toContain("US National Institute on Aging");
      expect(top).toContain("Other reported funding or payment records unrelated to this advice");
      expect(top).toContain("Personal payments unrelated to this advice");
      expect(top).toContain("Other reported links related to this advice");
      expect(page).toContain("One panel member has an indirect link.");
    }
  });

  it("describes the WHO institutional funding record without inferring a number of payments", () => {
    const e = readGuidelines().find(e => e.slug === "who-meningitis-gram-stain-2025")!;
    const p = e.people.find(p => p.ties.some(t => t.refs.includes("institution")))!;
    expect(p.ties.filter(t => t.refs.includes("institution"))).toHaveLength(1);
    const v = guidelineView(e, day);
    expect(v.moneyCoverage.text).toBe("AskRigor read the published summary of members’ interests. It did not find individual signed forms or signing dates. The 2019 work for Siemens may fall within the four years before the 2023 meetings. AskRigor did not establish the exact dates or signatures, or whether the products related to Gram stain. The record lists funding to the institute, not a payment to the individual.");
    const dates = "Director since September 2021; dates of funding absent.";
    const years = "The older Siemens and GSK roles fall outside April 2022–April 2025. AskRigor could not find the dates of funding to the institute or check all payments for each person.";
    expect(memberView(e, p, v.step).lines.some(l => l.text.includes(dates))).toBe(true);
    expect(e.coverage.threeYears.reason).toContain("The older Siemens and GSK roles fall outside April 2022–April 2025.");
    expect(v.sections.flatMap(s => s.lines).some(l => l.text.endsWith(years))).toBe(false);
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      for (const sentence of [v.moneyCoverage.text, dates]) expect(page).toContain(escapeHtml(sentence));
      expect(page).not.toContain(escapeHtml(years));
      expect(page).not.toContain("The institute received the payments, not the individual.");
      expect(page).not.toContain("dates of payments absent.");
      expect(page).not.toContain("dates of payments to the institute");
    }
  });

  it("keeps the no-step explanation, counting rule, mark bounds and link caution after regeneration", () => {
    const entries = [...readGuidelines().filter(e => derive(e, day).step === 0), atStep(0), atStep(5)];
    for(const e of entries){
      const v=guidelineView(e,day);
      for(const page of [renderGuideline(e,day,false),renderMarkdown(e)]){
        const first=page.split("<summary>More detail</summary>")[0]!;
        expect(first).toContain(escapeHtml(firstResult(e,v)));
        expect(first).toContain("A recorded link is a reason to look more closely. It does not prove that the advice is wrong or that anyone acted improperly.");
        if(!v.step)expect(first).toContain("This is not a step.");
        expect(first).toContain('data-result="'+firstScaleKey(v)+'" aria-current="true"');
        expect(first).toContain("counted does not mean voted");
      }
    }
    for (const page of [renderGuidelineList(entries, new URLSearchParams(), day, new Set()), renderPreviews(entries).get("README.md")!]) {
      expect(page).not.toContain("For the scale, every listed member");
      expect(page).toContain("an assigned step of 3, 4 or 5.");
      expect(page).toContain("Mark changes");
      expect(page).not.toContain("a step from 2 to 5.");
      expect(page).not.toContain("a step from 1 to 5");
    }
  });

  it("defines reporting years in the dedicated method fold rather than the list row for every edition",()=>{
    for(const e of readGuidelines()){
      for(const page of [renderGuideline(e,day,false),renderMarkdown(e)]){
        const label="Reporting years for this recommendation:";
        expect(page).toContain("The reporting years are the period the guideline maker asked members to disclose, not necessarily the three years before publication.");
        expect(page.indexOf(label,page.indexOf("How the step is worked out"))).toBeGreaterThan(page.indexOf("How the step is worked out"));
        expect(page).toContain(escapeHtml(e.period));
      }
      for(const page of [renderGuidelineList([e],new URLSearchParams(),day,new Set()),renderPreviews([e]).get("README.md")!]) expect(page).not.toContain("Reporting years for this recommendation:");
    }
  });

  it("explains why a step 2 direct member link cannot meet all twelve checks", () => {
    const paymentCase = atStep(2);
    const studyCase = atStep(2);
    studyCase.people[0]!.ties[0] = {...studyCase.people[0]!.ties[0]!, kind: "study", inField: "yes"};
    expect(derive(paymentCase, day)).toMatchObject({step: 2, industry: "Yes", mark: false});
    expect(derive(studyCase, day)).toMatchObject({step: 2, ranStudy: "Yes", mark: false});
    const marked = atStep(5);
    for (const page of [renderGuidelineList([paymentCase, studyCase, marked], new URLSearchParams(), day, new Set()), renderPreviews([paymentCase, studyCase, marked]).get("README.md")!]) {
      expect(page).toContain("A page is at step 2 only when a member has a direct link, so one of the first two checks cannot be true.");
      expect(page).not.toContain("Step 2 requires a direct member link");
      expect(page).toContain("an assigned step of 3, 4 or 5.");
    }
  });

  it("shows mark columns only when a displayed recommendation has a mark, and no table when empty", () => {
    const entries = readGuidelines();
    const marked = atStep(5);
    const unmarked = { ...atStep(2), slug: "other-panel", title: "Other panel", country: "Elsewhere" };
    for (const [items, expected] of [[entries, false], [[unmarked], false], [[marked], true], [[marked, unmarked], true], [[], false]] as const) {
      for(const page of [renderGuidelineList(items, new URLSearchParams(), day, new Set()),renderPreviews([...items]).get("README.md")!]){
        expect(page.includes("Mark changes")).toBe(expected);
        expect(page.includes("What would change under different rules?")).toBe(items.length>0);
        expect(page.includes("Step changes")).toBe(items.length>0);
        expect(page.includes("A process and disclosure mark may appear")).toBe(expected);
      }
    }
    expect(renderGuidelineList([marked, unmarked], new URLSearchParams({ country: unmarked.country }), day, new Set())).not.toContain("Mark changes");
    expect(renderGuidelineList([marked], new URLSearchParams(), day, new Set([marked.slug]))).not.toContain("Mark changes");
    expect(renderGuidelineList([marked], new URLSearchParams(), day, undefined)).not.toContain("Mark changes");
    expect(renderGuidelineList([marked], new URLSearchParams({ country: "Absent" }), day, new Set())).not.toContain("What would change under different rules?");
  });

  it("separates workplace money from direct payments and explains zero comparison changes", () => {
    const e = atStep(3);
    expect(derive(e, day)).toMatchObject({step: 3, industry: "No", mark: true});
    expect(derive(e, day, "employer")).toMatchObject({step: 2, industry: "Yes", mark: false});
    const entries = readGuidelines();
    expect(comparisons(entries)[1]!.slice(1,4)).toEqual([0,1,1]);
    const paymentExplanation = "Workplace funding can still count as an indirect link on the scale.";
    for (const page of [renderMarkdown(e), renderGuideline(e, day, false)]) expect(page).toContain(paymentExplanation);
    for (const page of [renderGuidelineList(entries, new URLSearchParams(), day, new Set()), renderPreviews(entries).get("README.md")!]) {
      expect(page).toContain(paymentExplanation);
      expect(page).toContain("A zero does not mean there were no links or changes to checks.");
    }
  });

  it("explains the failed two-condition funding check without implying commercial interference", () => {
    for (const e of readGuidelines().filter(e => e.slug.startsWith("uspstf-"))) {
      const row = guidelineView(e, day).checks.find(c => c.statement === "It names the funder and shows no funder role in panel selection, developing or drafting advice, or final approval.")!;
      expect(row.outcome).toBe(OUTCOME.unmet);
      expect(row.text).toContain("AHRQ, a US federal agency, is named as funder");
      expect(row.text).toContain("helped write and prepare the recommendation");
      expect(row.text).toContain("no role in final approval");
      expect(row.text).toContain("Drafting fails the non-involvement condition; this is not evidence of commercial influence.");
      for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
        expect(page).toContain(escapeHtml(row.text));
        expect(page).toContain("<strong>Not true</strong> — <em>" + escapeHtml(row.statement));
      }
      expect(e.checks.funding.status).toBe("Falls short");
    }
  });

  it("introduces the mark and the optional rule comparison before presenting their results", () => {
    const entries = [atStep(5), ...readGuidelines()];
    const title = escapeHtml(entries[0]!.title);
    for (const page of [renderGuidelineList(entries, new URLSearchParams(), day, new Set()), renderPreviews(entries).get("README.md")!]) {
      const mark = "A process and disclosure mark may appear on a recommendation.";
      const tableExplanation = "This comparison asks what would change if one calculation rule changed, not which recommendation is better.";
      expect(page).toContain(mark);
      expect(page.indexOf(mark)).toBeLessThan(page.indexOf(title,page.indexOf(mark)));
      expect(page).toContain(tableExplanation);
      expect(page.indexOf(tableExplanation)).toBeLessThan(page.indexOf("Rule changed"));
    }
  });

  it("shows shared participation records once with their scope, sources and individual exceptions", () => {
    const esge = readGuidelines().find(e => e.slug.startsWith("esge-"))!;
    const who = readGuidelines().find(e => e.slug.startsWith("who-meningitis"))!;
    for (const e of [esge, who]) {
      const shared = e.people.find(p => !votingRuleApplies(e,p) && e.people.filter(x => x.recusal === p.recusal && !votingRuleApplies(e,x)).length > 1)!;
      const count = e.people.filter(p => p.recusal === shared.recusal && !votingRuleApplies(e,p)).length;
      const individual = e.people.filter(p => p.recusal === shared.recusal && votingRuleApplies(e,p)).length;
      for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
        const section = page.slice(page.indexOf("Every panel member and their reported links"), page.indexOf("Who funded the guideline and what did they control?"));
        expect(section.split(escapeHtml(shared.recusal))).toHaveLength(2 + individual);
        expect(section).toContain(count === e.people.length ? "Every listed member shares this participation record." : `${count} listed members share this participation record:`);
        for (const p of e.people) {
          expect(section).toContain(escapeHtml(p.name));
          for (const ref of p.refs) expect(section).toContain('#src-' + ref);
        }
        const exceptions = e.people.filter(p => p.recusal !== shared.recusal);
        for (const exception of exceptions) expect(section).toContain(escapeHtml(exception.recusal));
        expect(page).not.toContain("Atlas pilot");
        expect(page).not.toContain("For the pilot,");
      }
    }
  });

  it("shows all eight results in order, only the assigned result marked on detail",()=>{
    for(const e of [atStep(0),atStep(1),atStep(2),atStep(3),atStep(4),atStep(5)]){
      const v=guidelineView(e,day);
      for(const page of [renderGuideline(e,day,false),renderMarkdown(e),renderGuidelineList([e],new URLSearchParams(),day,new Set()),renderPreviews([e]).get("README.md")!]){
        const list=page.match(/<ol class="guideline-scale first-view-scale">([\s\S]*?)<\/ol>/u)![1]!;
        expect([...list.matchAll(/data-result="([^"]+)"/gu)].map(m=>m[1])).toEqual(FIRST_SCALE.map(r=>r.key));
        for(const r of FIRST_SCALE)expect(list).toContain(escapeHtml(r.text));
        if(page.includes("Who the result rests on"))expect(list).toContain('data-result="'+firstScaleKey(v)+'" aria-current="true"');
        else expect(list).not.toContain('aria-current="true"');
      }
    }
  });

  it("shows worse possible steps beside the assigned step without changing it", () => {
    const member = atStep(3); member.people[0]!.ties.push({ ...payment, inPeriod: "unknown" });
    const leader = atStep(2); leader.people[1]!.ties.push({ ...payment, inField: "unknown" });
    const funder = atStep(2); funder.payers[0]!.direct = "unknown";
    const noRaise = atStep(2); noRaise.people[1]!.ties.push({ ...payment, inField: "no", inPeriod: "unknown" });
    for (const [entry, assigned, open] of [[member,3,[2]],[leader,2,[1]],[funder,2,[1]],[noRaise,2,[]]] as const) {
      const original = JSON.stringify(entry);
      const result = derive(entry, day);
      expect(result.step).toBe(assigned); expect(result.openSteps).toEqual(open);
      for (const page of [renderGuideline(entry, day, false), renderMarkdown(entry)])
        expect(page.includes("The gaps leave open worse step")).toBe(open.length > 0);
      expect(JSON.stringify(entry)).toBe(original);
    }
  });

  it("includes a possible majority even when a single additional member could not raise the step", () => {
    const e = atStep(2);
    // Five listed decision-makers, one known direct link. Two unknown links could produce a majority.
    for (let n = 0; n < 3; n++) e.people.push({ ...e.people[0]!, name: "Invented member " + n, chair: false,
      ties: n < 2 ? [{ ...payment, inField: "unknown" }] : [] });
    expect(derive(e, day).step).toBe(2);
    const page = renderMarkdown(e);
    expect(page).toContain("The gaps leave open worse step 1.");
    expect(derive(e, day).openSteps).toContain(1);
  });

  it("shows step 2 from any single possible link as well as step 1 from a possible majority", () => {
    const e = atStep(3);
    e.people[0]!.ties.push({ ...payment, inField: "unknown" });
    e.people.push({ ...e.people[0]!, name: "Invented additional member", chair: false,
      ties: [{ ...payment, inField: "unknown" }] });
    const original = JSON.stringify(e);
    expect(derive(e, day).step).toBe(3);
    const sentence = "The gaps leave open worse steps 1, 2.";
    expect(guidelineView(e, day).possibleHigherStep?.text).toBe(sentence);
    const previews = renderPreviews([e]);
    for (const page of [renderGuideline(e, day, false),
      previews.get(e.slug + ".md")!]) expect(page).toContain(escapeHtml(sentence));
    expect(JSON.stringify(e)).toBe(original);
  });

  it("shows the computed worse steps on all real pages and does not count an unconfirmed leader payment", () => {
    for (const entry of readGuidelines()) {
      const result = derive(entry, day); const v = guidelineView(entry, day);
      for (const page of [renderGuideline(entry, day, false), renderMarkdown(entry)]) {
        if (result.openSteps.length) expect(page).toContain(escapeHtml(v.possibleHigherStep!.text));
        else expect(page).not.toContain("The gaps leave open worse");
      }
    }
    const ash = readGuidelines().find(e => e.slug === "ash-covid-critical-anticoagulation-2025")!;
    const chair = ash.people.find(p => p.name === "Adam Cuker")!;
    const reason = memberView(ash, chair).lines.find(l => l.text.includes("AskRigor has not counted an unconfirmed link as direct"));
    expect(reason?.text).toContain("relevance to this advice unknown for 3 personal payment records");
    expect(reason?.refs).toContain("register-2-2020");
  });

  it("keeps the ESGE undated assumptions explicit on each surface", () => {
    const entry = readGuidelines().find(e => e.slug.startsWith("esge-"))!;
    for (const page of [renderGuideline(entry, day, false), renderMarkdown(entry)]) {
      expect(page).toContain("counted within reporting years by rule; dates not confirmed");
      expect(page).toContain("counted because related business and a personal stake are not ruled out");
      expect(page).toContain("The gaps leave open worse step 1.");
    }
  });

  it("reconciles the distinct people in the link groups with the people used to set the step for every entry", () => {
    for (const entry of [...readGuidelines(), ...[0,1,2,3,4,5].map(atStep)]) {
      const v = guidelineView(entry, day);
      const hasRelatedPayment = (p: typeof entry.people[number]) => p.ties.some(t => t.kind === "personal" && t.inField === "yes" && (t.industryPayer ?? "yes") === "yes");
      const hasDirectPayment = (p: typeof entry.people[number]) => p.ties.some(t => t.kind === "personal" && t.inField === "yes" && (t.industryPayer ?? "yes") === "yes" && effectivePeriod(t) === "yes" && !t.afterDecision);
      const hasDirectStudy = (p: typeof entry.people[number]) => p.ties.some(t => t.kind === "study" && t.inField === "yes" && !t.afterDecision);
      const related = entry.people.filter(hasRelatedPayment).length;
      const paid = entry.people.filter(hasDirectPayment).length;
      const studied = entry.people.filter(hasDirectStudy).length;
      const direct = entry.people.filter(p => p.ties.some(t => tieLevel(t) === "direct"));
      const counted = direct.filter(p => p.decided !== "no" && p.leftDecision !== "yes").length;
      const involved = direct.filter(p => (p.decided !== "no" && p.leftDecision !== "yes") || (p.leftDecision === "yes" && p.leftDiscussion !== "yes")).length;
      const relatedPeople = entry.people.filter(hasRelatedPayment);
      const roles = (people: typeof entry.people) => {
        const leaders = people.filter(p => p.chair).length;
        const members = people.length - leaders;
        return [leaders && (leaders === 1 ? "one panel leader" : `${leaders} panel leaders`), members && (members === 1 ? "one panel member" : `${members} panel members`)].filter(Boolean).join(" and ");
      };
      const group = v.readerEvidence.known.find(l => l.text.startsWith("Personal payments related to this advice · from health companies"));
      if (related) expect(group?.text, entry.slug).toContain(` — ${roles(relatedPeople)}.`);
      else expect(group, entry.slug).toBeUndefined();
      if (v.step === 0 || v.step === 5) continue;
      const paymentClause = `Known related personal payment records from health companies: ${related} ${related === 1 ? "person" : "people"}; ${paid} meet the direct payment rule`;
      const directClause = `Qualifying study roles established in the records checked: ${studied} ${studied === 1 ? "person" : "people"}.` +
        (direct.length ? ` Counting each person once gives ${direct.length} distinct ${direct.length === 1 ? "person" : "people"} with direct links.` : "");
      const usedClause = v.step === 1 ? `${counted} of those people could have decided` : v.step === 2 ? `${involved} of those people count for this step` : "";
      for (const page of [v.headline.text, textOf(renderGuideline(entry, day, false)), textOf(renderMarkdown(entry))]) {
        expect(page, entry.slug).toContain(paymentClause);
        expect(page, entry.slug).toContain(directClause);
        if (!direct.length) expect(page, entry.slug).not.toContain("Counting each person once gives 0");
        if (usedClause) expect(page, entry.slug).toContain(usedClause);
      }
    }
    const esge = readGuidelines().find(e => e.slug === "esge-2025-colonoscopy-polyp-detection")!;
    expect(guidelineView(esge, day).openSteps).toEqual([1]);
  });

  it("pins the two results, both checks, marks and worse steps for all eleven real entries", () => {
    const expected = {
      "ash-aml-treatment-duration-2026": [1,"step","Yes","Yes",[]],
      "ash-covid-critical-anticoagulation-2025": [2,"step","Yes","Can't tell",[1]],
      "bmj-2025-colonoscopy-polyp-detection": [0,"No related link found","Can't tell","Can't tell",[1,2,3]],
      "bmj-2025-radicular-epidural-injection": [3,"step","Yes","Can't tell",[1,2]],
      "esge-2025-colonoscopy-polyp-detection": [2,"step","Yes","Can't tell",[1]],
      "nice-falls-risk-prediction-2025": [2,"step","Can't tell","Yes",[1]],
      "nice-pneumonia-early-discharge-2025": [2,"step","Yes","Yes",[1]],
      "uspstf-intimate-partner-violence-screening-2025": [0,"Link found, not placed","Can't tell","Can't tell",[1,2,3]],
      "uspstf-osteoporosis-age-65-2025": [3,"step","Can't tell","Can't tell",[1,2]],
      "who-meningitis-gram-stain-2025": [3,"step","Can't tell","Can't tell",[1,2]],
      "who-sickle-cell-transfusion-2025": [2,"step","Can't tell","Yes",[1]],
    };
    const entries = readGuidelines();
    expect(entries.map(e => e.slug).sort()).toEqual(Object.keys(expected).sort());
    for (const entry of entries) {
      const r = derive(entry, day);
      expect([r.step,r.result,r.industry,r.ranStudy,r.openSteps],entry.slug).toEqual(expected[entry.slug as keyof typeof expected]);
      expect(r.mark).toBe(false); expect(r.recordsComplete).toBe(false);
      for (const page of [renderGuideline(entry, day, false), renderMarkdown(entry)]) {
        expect(page).toContain("Records incomplete"); expect(page).toContain("Earlier positions");
        expect(page).toContain("What the records show");
        expect(page).toContain(r.step ? "Step " + r.step : r.result);
      }
    }
  });

  it("pins the entire members' note and unresolved leader line, only above step 1", () => {
    const entries = readGuidelines();
    const esge = entries.find(e => e.slug === "esge-2025-colonoscopy-polyp-detection")!;
    const note = guidelineView(esge, day).decisionAssumption;
    for (const page of [renderGuideline(esge, day, false), renderMarkdown(esge)]) {
      expect(page).not.toContain(escapeHtml(note));
      expect(page).toContain(escapeHtml(esge.votingRule!.text));
    }
    const ash = entries.find(e => e.slug === "ash-covid-critical-anticoagulation-2025")!;
    const chair = ash.people.find(p => p.chair && memberView(ash, p).lines.some(l => l.text.includes("unconfirmed link")))!;
    const line = "The records leave relevance to this advice unknown for 3 personal payment records; AskRigor has not counted an unconfirmed link as direct when setting the step.";
    expect(derive(ash, day).step).toBe(2);
    expect(memberView(ash, chair).lines.find(l => l.text.includes("unconfirmed link"))?.text).toBe(line);
    for (const page of [renderGuideline(ash, day, false), renderMarkdown(ash)]) expect(page).toContain(escapeHtml(line));
    for (const step of [0, 1]) {
      const e = atStep(step);
      const leader = e.people[0]!;
      leader.chair = true;
      leader.ties.push({ ...payment, inField: "unknown" });
      expect(derive(e, day).step).toBe(step);
      expect(memberView(e, leader).lines.some(l => l.text.includes("unconfirmed link"))).toBe(false);
      for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
        expect(page).not.toContain("AskRigor has not counted an unconfirmed link as direct when setting the step.");
      }
    }
  });

  it.each(["ash-aml-treatment-duration-2026", "nice-falls-risk-prediction-2025",
    "nice-pneumonia-early-discharge-2025", "who-sickle-cell-transfusion-2025"])("uses a positive study statement with the unchanged result for %s", slug => {
    const entry = readGuidelines().find(e => e.slug === slug)!;
    const statement = "The panel was free of members with a role running or funding a study used as direct evidence for this recommendation.";
    expect(derive(entry, day).ranStudy).toBe("Yes");
    expect(guidelineView(entry, day).checks[1]).toMatchObject({ statement, outcome: "Not true" });
    for (const page of [renderGuideline(entry, day, false), renderMarkdown(entry)]) {
      expect(page).toContain(`<li><strong>Not true</strong> — <em>${escapeHtml(statement)}</em>`);
      expect(page).not.toContain("Not true</strong> — <em>No panel member had a role");
    }
  });

  it("explains the statements directly instead of reversing the answer to a question", () => {
    const entries = [atStep(3)];
    const sentence = "True: records support the whole statement. Not true: records contradict at least one part. Can't tell from the records checked: records neither establish the whole statement nor contradict a part. The count is about how the advice was made and what was disclosed, not a ranking of the severity of links.";
    const previews = renderPreviews(entries);
    for (const page of [renderGuidelineList(entries, new URLSearchParams(), day, new Set()), previews.get("README.md")!, renderGuideline(entries[0]!, day, false), previews.get(entries[0]!.slug + ".md")!]) {
      expect(page.replaceAll("&#39;", "'")).toContain(sentence);
      expect(page).not.toContain("answer of no");
    }
  });

  it("does not imply individual scale counts when the recommendation has no assigned step", () => {
    const entries = readGuidelines().filter(e => derive(e, day).step === 0);
    expect(entries.map(e => e.slug).sort()).toEqual(["bmj-2025-colonoscopy-polyp-detection", "uspstf-intimate-partner-violence-screening-2025"]);
    for (const e of [...entries, atStep(0)]) {
      expect(derive(e, day).step).toBe(0);
      for (const member of e.people) {
        const lines = memberView(e, member).lines;
        expect(lines[0]!.text).not.toContain("Counted in the decision for the scale:");
        expect(lines[0]!.text).toMatch(/took part|record does not say|required this member|did not take part|stepped aside/u);
      }
      for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
        expect(page).not.toContain("Counted in the decision for the scale:");
      }
    }
    const assigned = atStep(3);
    expect(memberView(assigned, assigned.people[0]!).lines[0]!.text).not.toContain("Counted in the decision for the scale:");
  });

  it("keeps the listing anonymous and shows one scale for every recommendation", () => {
    const entries = readGuidelines();
    for (const page of [renderGuidelineList(entries, new URLSearchParams(), day, new Set()), renderPreviews(entries).get("README.md")!]) {
      expect(page.split('class="guideline-scale first-view-scale"')).toHaveLength(2);
      expect(page.match(/>full page<\/a>/giu)).toHaveLength(entries.length);
      for (const e of entries) {
        expect(page).toContain(readerTitle(e));
        for (const person of e.people) expect(textOf(page)).not.toContain(person.name);
      }
    }
  });

  it("puts a recorded withdrawal in the headline and distinguishes drafting from the final decision", () => {
    const entries = readGuidelines();
    for (const [slug, name] of [["nice-falls-risk-prediction-2025", "Andrew Clegg"],
      ["who-sickle-cell-transfusion-2025", "Eugene Oteng-Ntim"]]) {
      const e = entries.find(e => e.slug === slug)!;
      for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
        const headline = page.slice(page.indexOf(SCALE_TITLE), page.indexOf("Whose links explain this step?"));
        expect(headline).toContain(slug.startsWith("nice-") ?
          "NICE required this member to withdraw from the decision; whether they did is not recorded." :
          "WHO records withdrawal from developing the transfusion recommendation.");
        expect(headline).toContain("The record does not show whether the member left the discussion.");
        expect(headline).not.toMatch(/helped decide|member (?:voted|decided)|involved in the decision/u);
        const who = page.slice(page.indexOf("Whose links explain this step?"), page.indexOf("The full record"));
        expect(who).toContain(name);
        expect(who).toContain("declared this link");
      }
    }
    const pneumonia = renderMarkdown(entries.find(e => e.slug === "nice-pneumonia-early-discharge-2025")!);
    expect(pneumonia).toContain("excluded from drafting");
    expect(pneumonia).toContain("The record does not say whether this member joined the discussion or decision.");
  });

  it("names all members behind a step and folds the fourth, keeping their individual participation", () => {
    const e = readGuidelines().find(e => e.slug === "ash-covid-critical-anticoagulation-2025")!;
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      const who = page.slice(page.indexOf("Whose links explain this step?"), page.indexOf("The full record"));
      const [first, more] = who.split("<details><summary>Show 1 more</summary>");
      expect(first).toContain("4 panel members.");
      for (const name of ["David Diuguid", "Susan R. Kahn", "Kristen Sanfilippo"]) expect(first).toContain(name);
      expect(first).not.toContain("<strong>Deborah Siegal</strong>");
      expect(more).toContain("<strong>Deborah Siegal</strong>");
      expect(who).not.toContain("Maria DeSancho");
    }
  });

  it("names the leader and all members behind a simultaneous majority, counting the leader once", () => {
    const e = readGuidelines().find(e => e.slug === "ash-aml-treatment-duration-2026")!;
    const page = renderMarkdown(e);
    const start = page.indexOf(SCALE_TITLE);
    const end = page.indexOf("The full record");
    const text = page.slice(start, end);
    expect(text).toContain("One panel leader received a personal payment");
    expect(text).toContain("12 of 20 members counted in the decision had a direct link");
    expect(text).toContain("12 panel members.");
    expect(text).toContain("<summary>Show 9 more</summary>");
    expect(text.match(/<strong>Mikkael A\. Sekeres<\/strong>/gu)).toHaveLength(1);
    expect(text).not.toContain("<strong>Chong Chyn Chua</strong>");
  });

  it.each([
    ["ash-aml-treatment-duration-2026", "BMS/Celgene"],
    ["ash-covid-critical-anticoagulation-2025", "PFIZER INC"],
    ["nice-pneumonia-early-discharge-2025", "Syner-med"],
  ])("attributes a found payment to the checked records for %s", (slug, payer) => {
    const e = readGuidelines().find(e => e.slug === slug)!;
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      const check = page.match(/<li><strong>Not true<\/strong> — <em>The panel was free of personal payments from, or personal ownership stakes in, health companies during the years members had to report\.<\/em> ([^<]+)/u);
      expect(check?.[1]).toContain(`The records identify at least one personal payment in those years from ${payer}.`);
      expect(page).not.toContain("At least one member received a personal payment in those years");
    }
  });

  it("keeps form and register words verbatim and separates each line’s source links", () => {
    const entries = readGuidelines();
    const aml = entries.find(e => e.slug === "ash-aml-treatment-duration-2026")!;
    const covid = entries.find(e => e.slug === "ash-covid-critical-anticoagulation-2025")!;
    for (const render of [renderMarkdown, (e: typeof aml) => renderGuideline(e, day, false)]) {
      const page = render(aml);
      expect(page).toContain(escapeHtml("The form says: “" + aml.sources["form-1-105-1"]!.quote + "”"));
      expect(page).toContain("checked 12 December 2026");
      expect(render(covid)).toContain("The payment register says: “Food and Beverage”");
      const anchors = [...page.matchAll(/<a href="#src-/gu)];
      const folded = [...page.matchAll(/<details class="guideline-sources"><summary>Source references \((\d+)\)<\/summary><ul>([\s\S]*?)<\/ul><\/details>/gu)];
      const counts = folded.map(m => {
        const links = [...m[2]!.matchAll(/<a href="#src-/gu)].length;
        expect(links).toBe(Number(m[1]));
        return links;
      });
      expect(counts.reduce((a,b) => a+b, 0)).toBe(anchors.length);
    }
  });

  it.each(["no", "none published"] as const)("keeps payments unknown in the fold when form status is %s", status => {
    const e = fixture();
    e.people[0]!.declarationRead = status;
    e.coverage.money.complete = false;
    for (const page of [renderMarkdown(e), renderGuideline(e, day, false)])
      expect(page).toContain(escapeHtml(memberDeclaration(e, e.people[0]!).text) + "</summary>");
  });

  it("explains three unknown participation answers together and keeps a person's own record separate", () => {
    const e = fixture();
    for (const person of e.people) Object.assign(person, { decided: "unknown", leftDecision: "unknown",
      leftDiscussion: "unknown", recusal: "The meeting list names this person." });
    const sentence = "The record does not say whether this member joined the discussion or decision.";
    for (const page of [renderMarkdown(e), renderGuideline(e, day, false)]) {
      const text = textOf(page).replaceAll("&#39;", "'");
      expect(text).toContain(sentence);
      expect(text).not.toContain("Counted in the decision for the scale:");
      expect(text).toContain("The meeting list names this person.");
      expect(text).not.toContain("Took part in deciding: Can't tell");
    }
    const subjects = guidelineSubjects(e).filter(subject => subject.text.includes(sentence));
    expect(new Set(subjects.map(subject => subject.key)).size).toBe(2);
    for (const person of e.people) expect(subjects.some(s => s.text.startsWith(person.name + " — "))).toBe(true);
  });

  it("distinguishes the two-statement register search from the roster of each USPSTF recommendation", () => {
    const entries = readGuidelines().filter(e => e.slug.startsWith("uspstf-"));
    expect(entries).toHaveLength(2);
    for (const e of entries) {
      const explanation = e.slug.startsWith("uspstf-osteoporosis") ? "AskRigor searched for 11 of 18 members; the register does not cover 2 in their recorded roles; 5 were not searched." : `AskRigor checked US records of general payments, research payments and ownership for 2020–2025 for only some of the ${e.people.length} members listed on this page.`;
      for (const page of [renderMarkdown(e), renderGuideline(e, day, false)]) {
        expect(page).toContain(escapeHtml(explanation));
        expect(page.slice(0, page.indexOf(SCALE_TITLE))).toContain(escapeHtml(explanation));
        expect(page).not.toContain("13 clinicians named across these two Task Force statements");
      }
    }
  });

  it("keeps the recorded vote tally separate from the members counted for the scale", () => {
    const entries = readGuidelines();
    const esge = entries.find(e => e.slug === "esge-2025-colonoscopy-polyp-detection")!;
    const covid = entries.find(e => e.slug === "ash-covid-critical-anticoagulation-2025")!;
    for (const render of [renderMarkdown, (e: typeof esge) => renderGuideline(e, day, false)]) {
      const page = textOf(render(esge)).replaceAll("&#39;", "'");
      expect(page).toContain("19 votes were recorded");
      expect(page).not.toContain("Counted in the decision for the scale:");
      const assumption = guidelineView(esge, day).decisionAssumption;
      expect(page).not.toContain(assumption);
      const opening = page.slice(0, page.indexOf("12 checks on how the advice was made"));
      expect(opening).toContain("Votes: 13 for, 6 against.");
      expect(opening).not.toContain(assumption);
      expect(opening).toContain("report does not identify them");
      expect(page).not.toContain("Counted as voting if a vote took place?");
      expect(textOf(render(covid))).not.toContain("It does not establish that a vote took place or how anyone voted.");
    }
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
      expect(render(covid)).toContain("Thrombosis Canada said it would pay Ottawa Hospital Research Institute for Deborah Siegal’s talk. The member reported receiving no fee for the talk.");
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
      expect(page).toContain("linked to a study.");
      expect(page).toContain(study.purpose);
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
    e.people[0]!.ties[0]!.provenance = "register";
    e.people[0]!.ties[0]!.dates = "2025-07-01 USD 1,200.45 (record 8901), 2025-07-02 USD 12.35 (record 8902)";
    e.people[0]!.ties.push({ ...e.people[0]!.ties[0]!, payments: [{ amount: "50", currency: null }] });
    expect(renderGuideline(e, day, false)).toContain("3 register payment records listed · USD 1,212.80 (US Dollar) total of 2 records · 1 record with currency unknown");
    e.people[0]!.ties[0]!.payments = [{ amount: null, currency: "EUR" }, { amount: "0.00", currency: "USD" }];
    expect(renderGuideline(e, day, false)).toContain(
      "3 register payment records listed · USD 0.00 (US Dollar) · 1 record with amount unknown (EUR, Euro) · 1 record with currency unknown",
    );
  });
});

it("names indirect research and guideline links in the step 3 definition", () => {
  const e = atStep(3);
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e), renderGuidelineList([e], new URLSearchParams(), day, new Set()), renderPreviews([e]).get("README.md")!]) {
    expect(page).toContain("related research roles not used as direct evidence");
    expect(page).not.toContain("or work on earlier related guidelines");
  }
});

it("identifies the step-setting group rather than all people with related fees", () => {
  const e = readGuidelines().find(e => e.slug === "ash-covid-critical-anticoagulation-2025")!;
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
    expect(page).toContain("4 members with qualifying personal payments from health companies count for this step.");
    expect(page).toContain("The record shows that 3 took part in the decision.");
  }
});

it("describes the ESGE register search as an unidentified physician, not a failed match", () => {
  const e = readGuidelines().find(e => e.slug === "esge-2025-colonoscopy-polyp-detection")!;
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
    expect(page).toContain("could not identify a US physician to match");
    expect(page).not.toContain("could not match a US physician to the US payment register");
  }
});

it("explains the omitted unidentified ESGE funder or leader without changing the candidate calculation", () => {
  const e = readGuidelines().find(e => e.slug === "esge-2025-colonoscopy-polyp-detection")!;
  expect(guidelineView(e, day).openSteps).toEqual([1]);
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
    expect(page).toContain("The records do not identify the funder or who led the panel.");
  }
});

it("records the disclosed ESGE spinoff as an ownership link without inventing a personal stake or payment", () => {
  const e = readGuidelines().find(e => e.slug === "esge-2025-colonoscopy-polyp-detection")!;
  const member = e.people.find(p => p.name === "Raf Bisschops")!;
  const tie = member.ties.find(t => t.payer.includes("spinoff"))!;
  expect(tie).toMatchObject({kind: "ownership", ownership: { personalStake: "unknown", healthCompany: "yes", relationship: "too vague" }});
  expect(tie.refs).toContain("bisschops"); expect(tieLevel(tie)).toBe("direct");
  expect(derive(e, day)).toMatchObject({step:2,industry:"Yes",withoutStep:0,withoutIndustry:"Can't tell"});
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
    expect(page).toContain("counted because related business and a personal stake are not ruled out");
    expect(page).toContain("personal stake");
  }
});

it("retains the osteoporosis identity gap and register source, not its unattributed row", () => {
  const e = readGuidelines().find(e => e.slug === "uspstf-osteoporosis-age-65-2025")!;
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
    expect(page).toContain("The payment was not attributed to the panel member.");
    const fold = page.split('<li id="src-cms-965334923">')[1]!.split('<li id="src-')[0]!;
    expect(fold).toContain("Payment row not attributed to the panel member");
    expect(fold).not.toContain("data-field=");
    expect(fold).not.toContain("Lilly USA, LLC");
  }
});

it("omits the totals-and-currencies explanation when there are no addable amounts", () => {
  const e = readGuidelines().find(e => e.slug === "esge-2025-colonoscopy-polyp-detection")!;
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)])
    expect(page).not.toContain("Only amounts given are added, separately for each currency.");
  const single = readGuidelines().find(e => e.slug === "uspstf-osteoporosis-age-65-2025")!;
  for (const page of [renderGuideline(single, day, false), renderMarkdown(single)])
    expect(page).not.toContain("Only amounts given are added, separately for each currency.");
  for (const page of [renderGuideline(paymentsFixture(), day, false), renderMarkdown(paymentsFixture())])
    expect(page).toContain("Only amounts given are added, separately for each currency.");
});

it("distinguishes the credited collaboration from unestablished writing-team membership", () => {
  const e = readGuidelines().find(e => e.slug === "uspstf-osteoporosis-age-65-2025")!;
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
    expect(page).toMatch(/PubMed lists (David Chelmow|a panel member) alongside two other authors/u);
    expect(page).toContain("does not expressly identify the member’s writing-team role");
    expect(page).not.toContain("and an external subject-matter expert");
    expect(page).not.toContain("names him as a coauthor of the 2021 ACOG guideline");
  }
});

it("links the corroborating osteoporosis role and grants to the named public records with honest access depth", () => {
  const e = readGuidelines().find(e => e.slug === "uspstf-osteoporosis-age-65-2025")!;
  expect(e.sources["chelmow-acog-2021"]).toMatchObject({url:"https://pubmed.ncbi.nlm.nih.gov/34412075/", access:"official index", depth:"abstract"});
  expect(e.sources["acog-screening-2021"]!.url).toBe("https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/osteoporosis-screening");
  for (const [key, award] of [["lee-nia-k24","K24AG066998"],["lee-nia-r01","R01AG079982"]]) {
    expect(e.sources[key!]!).toMatchObject({url:"https://reporter.nih.gov/quickSearch/"+award, access:"indexed extract"});
  }
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
    expect(page).toContain("https://pubmed.ncbi.nlm.nih.gov/34412075/");
    expect(page).toContain("https://reporter.nih.gov/quickSearch/R01AG079982");
    expect(page).toContain("https://reporter.nih.gov/quickSearch/K24AG066998");
  }
});

it("uses PubMed's spelling of the named ACOG collaborator", () => {
  const e = readGuidelines().find(e => e.slug === "uspstf-osteoporosis-age-65-2025")!;
  expect(e.sources["chelmow-acog-2021"]!.page).toContain("JoAnn V Pinkerton");
  expect(renderMarkdown(e)).not.toContain("Jo Ann V. Pinkerton");
});

it("dates the current K24 grant title rather than attributing it to every award year", () => {
  const e = readGuidelines().find(e => e.slug === "uspstf-osteoporosis-age-65-2025")!;
  expect(e.sources["lee-nia-k24"]!.page).toContain("current award title, K24AG066998 (checked December 2026");
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) expect(page).toContain("current (2026) indexed NIH award title");
});

it("uses singular agreement for one member with a qualifying personal payment", () => {
  const e = atStep(2);
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
    expect(page).toContain("One member with qualifying personal payments from health companies counts for this step.");
    expect(page).not.toContain("One member with qualifying personal payments from health companies count for this step.");
  }
});

it("reports earlier positions, unknown ballots and checked/not-checked even for an empty search", () => {
  const e = fixture(); e.people[0]!.leftDecision = "unknown"; e.earlierChecks = { checked: [], notChecked: [] };
  const lines = guidelineView(e, day).earlierLines.map(l => l.text).join("\n");
  expect(guidelineView(e, day).decisionAssumption).toContain("It does not establish who voted.");
  expect(lines).toContain("Checked: No earlier-position checks recorded.");
  expect(lines).toContain("Not checked: No prior-position search recorded.");
  const covid = readGuidelines().find(e => e.slug === "ash-covid-critical-anticoagulation-2025")!;
  expect(covid.issuerEarlierDirection).toBe("same");
  expect(covid.sources["ash-2021-direction"]!.quote).toContain("prophylactic-intensity over intermediate-intensity");
  expect(guidelineView(covid, day).earlierLines.map(l => l.text).join("\n")).toContain("earlier recommendation, same direction");
});

it("does not state exact subject overlap for a vague ownership link or overstate unnamed voters", () => {
  const entries = readGuidelines();
  const pneumonia = entries.find(e => e.slug === "nice-pneumonia-early-discharge-2025")!;
  expect(guidelineView(pneumonia, day).headline.text).toContain("One member has a direct link to a study the panel used.");
  expect(pneumonia.people[6]!.ties[0]!.ownership?.relationship).toBe("different");
  expect(tieLevel(pneumonia.people[6]!.ties[0]!)).toBe("indirect");
  expect(renderGuidelineList([pneumonia], new URLSearchParams(), day, new Set())).not.toContain("identifies Head as");
  expect(renderMarkdown(pneumonia)).not.toContain("Midnight Health");
  const esge = entries.find(e => e.slug === "esge-2025-colonoscopy-polyp-detection")!;
  expect(guidelineView(esge, day).decisionAssumption).toContain("The report gives 19 voters;");
  const bmj = entries.find(e => e.slug === "bmj-2025-colonoscopy-polyp-detection")!;
  expect(guidelineView(bmj, day).recordResult).toBe("No related link found among 1 identified member");
});

// One identity contract across the pilot, with an independent negative case.
it("requires and displays cited identity matches for all externally attributed member records", () => {
  for (const e of readGuidelines()) {
    expect(guidelineSchema.safeParse(e).success, e.slug).toBe(true);
    const surfaces = [renderMarkdown(e), renderGuideline(e, day, false)];
    for (const p of e.people) for (const t of p.ties) for (const id of t.refs) {
      if (e.sources[id]?.memberRecord !== "outside") continue;
      const match = p.memberMatches?.find(m => m.records.includes(id));
      expect(match, id).toBeDefined();
      expect(match!.refs.some(ref => !match!.records.includes(ref))).toBe(true);
      for (const page of surfaces) expect(page).toContain(escapeHtml("Identity match: " + match!.text));
    }
  }
  const e = atStep(2);
  e.sources.outside = { ...e.sources.record!, memberRecord: "outside", quote: "A name-only record." };
  e.people[0]!.ties[0]!.refs = ["outside"];
  expect(guidelineSchema.safeParse(e).success).toBe(false);
  e.people[0]!.ties[0]!.refs = ["record"];
  for (const page of [renderMarkdown(e), renderGuideline(e, day, false)]) {
    expect(page).toContain("Record under the same name; not attributed to the panel member.");
    expect(page).not.toContain("A name-only record.");
  }
});

it("chooses a dated ordinary personal payment before an earlier ownership link or assumed date", () => {
  const e = fixture();
  e.people[0]!.ties = [
    { ...payment, kind: "ownership", payer: "Invented ownership", ownership: { healthCompany: "yes", personalStake: "yes", relationship: "different", publicRecord: { text: "Declared ownership", refs: ["record"] } } },
    { ...payment, payer: "Invented assumed date", inPeriod: "unknown", declarationTiming: { undated: true, window: "unknown" } },
    { ...payment, payer: "Invented dated payment", inField: "unknown" },
  ];
  for (const page of [renderMarkdown(e), renderGuideline(e, day, false)])
    expect(page).toContain("The records identify at least one personal payment in those years from Invented dated payment.");
});

it("distinguishes the guideline maker’s declaration register from an outside payment register", () => {
  const e = atStep(2);
  e.people[0]!.ties[0]!.provenance = "register";
  for (const page of [renderMarkdown(e), renderGuideline(e, day, false)]) {
    expect(page).toContain("The member declared this link.");
    expect(page).not.toContain("The record does not say whether the member declared this link");
  }
  e.sources.record!.memberRecord = "outside";
  e.people[0]!.ties[0]!.checkedAgainst = "External payment record";
  expect(renderMarkdown(e)).toContain("The record does not say whether the member declared this link.");
});

it("uses official records rather than the two third-party copies", () => {
  const esge = readGuidelines().find(e => e.slug === "esge-2025-colonoscopy-polyp-detection")!;
  const osteoporosis = readGuidelines().find(e => e.slug === "uspstf-osteoporosis-age-65-2025")!;
  expect(esge.sources["cade-evidence-device"]).toBeUndefined();
  expect(esge.sources["cade-medtronic-device"]!.quote).toContain("identify colorectal polyps");
  expect(osteoporosis.sources["chelmow-acog-copy"]).toBeUndefined();
  expect(osteoporosis.sources["chelmow-acog-authors"]!.quote).toContain("David Chelmow; Catherine T Witkop; JoAnn V Pinkerton");
});

it("keeps scale assumptions and first-check assumptions in their own lists across the pilot", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e, day);
    for (const a of v.stepCounted) {
      const p = e.people.find(p => p.name === a.person)!;
      const t = p.ties.find(t => t.payer === a.payer && t.purpose === a.purpose)!;
      const level = tieLevel(t);
      const majority = e.votingCount ?? e.people.filter(countedInDecision).length;
      const direct = e.people.filter(p => countedInDecision(p) && p.ties.some(t => tieLevel(t) === "direct")).length;
      expect(v.step === 1 ? level === "direct" && (p.chair || (countedInDecision(p) && direct > majority / 2)) :
        v.step === 2 ? level === "direct" && participated(p) :
        v.step === 3 ? level === "indirect" && participated(p) :
        v.step === 4 && (level === "direct" || level === "indirect") && p.leftDiscussion === "yes" && p.leftDecision === "yes", e.slug).toBe(true);
    }
    for (const a of v.industryCounted) {
      const t = e.people.find(p => p.name === a.person)!.ties.find(t => t.payer === a.payer && t.purpose === a.purpose)!;
      expect(money(t), e.slug).toBe("yes");
      expect(a.vague, e.slug).toBe(false);
    }
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      expect(page.includes("Assumptions for this step"), e.slug).toBe(v.stepCounted.length > 0);
      expect(page.includes("Assumptions for the first check"), e.slug).toBe(v.industryCounted.length > 0);
    }
  }
  const e = readGuidelines().find(e => e.slug.startsWith("esge-"))!;
  const v = guidelineView(e, day);
  expect(v.stepCounted.some(a => a.person === e.people[14]!.name)).toBe(true);
  expect(v.industryCounted.some(a => a.person === e.people[14]!.name)).toBe(true);
});

it("uses one bounded decision-count explanation across all recommendation surfaces", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e, day);
    const n = e.people.filter(countedInDecision).length;
    if (e.votingCount !== undefined) expect(v.decisionAssumption).toContain("The report gives " + e.votingCount + " voter");
    if (e.people.length && n === e.people.length) expect(v.decisionAssumption).toContain("every listed member");
    if (e.slug === "ash-aml-treatment-duration-2026") expect(v.decisionAssumption).toContain((n-1) + " of the listed panel members and the methodology co-chair");
    else if (e.people.length && n !== e.people.length) expect(v.decisionAssumption).toContain(n + " of the " + e.people.length + " listed " + (e.people.length === 1 ? "member" : "members"));
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      if(e.votingRule) expect(page).not.toContain(escapeHtml(v.decisionAssumption));
      expect(page, e.slug).not.toContain("assumed decision group");
      expect(page, e.slug).not.toContain("without assuming who voted");
    }
  }
});

it("shows the sources of every link used by a result in the lettered evidence table", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e, day);
    const names = [...v.stepCounted, ...v.industryCounted, ...(v.result === "Link found, not placed" ? v.unplaced : [])];
    for (const a of names) expect(v.readerEvidence.known.some(l => l.text.includes(a.payer) && a.refs.some(id => l.refs.includes(id))), e.slug + ": " + a.payer).toBe(true);
    for (const p of v.witnesses.filter(w => w.role !== "Guideline funder")) {
      const member = e.people.find(m => m.name === p.name)!;
      const tie = member.ties.find(t => (v.step === 3 ? tieLevel(t) === "indirect" : v.step === 4 ? ["direct", "indirect"].includes(tieLevel(t)) : tieLevel(t) === "direct"))!;
      expect(v.readerEvidence.known.some(l => l.text.includes(tie.payer)), e.slug + ": " + tie.payer).toBe(true);
    }
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      const start=page.indexOf("<summary>More detail</summary>") >= 0 ? page.indexOf("What the records show") : page.indexOf("Links the records show");
      const overview = page.slice(start, page.indexOf("What could not be checked",start));
      for (const a of names) expect(a.refs.some(id=>overview.includes("#src-"+id)),e.slug).toBe(true);
    }
  }
});

it("keeps the displayed entry check date current with every cited source across the catalog", () => {
  for (const e of readGuidelines()) {
    const refs = new Set(Object.values(e.checks).flatMap(c=>c.refs));
    for(const [id, source] of Object.entries(e.sources)){
      const process = !!e.processCheckDate && id.startsWith("process-") && refs.has(id);
      expect(source.date <= (process?e.processCheckDate!:e.checked), e.slug+" "+id).toBe(true);
    }
    if(e.processCheckDate) for(const page of [renderGuideline(e,day,false),renderMarkdown(e)]) expect(page).toContain("Ten process checks judged "+datesInWords(e.processCheckDate)+".");
    const displayed = datesInWords("Checked by AskRigor on " + e.checked);
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) expect(page, e.slug).toContain(displayed);
    const stale = structuredClone(e);
    stale.checked = "2026-12-11";
    expect(guidelineSchema.safeParse(stale).success, e.slug).toBe(false);
  }
});

it("describes the indirect step from the links that can actually set it across the catalog", () => {
  const title = "A funder could benefit indirectly, or a member counted in discussion or decision has an indirect link";
  for (const e of readGuidelines()) {
    const v = guidelineView(e, day);
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e), renderGuidelineList([e], new URLSearchParams(), day, new Set()), renderPreviews([e]).get("README.md")!]) {
      expect(page, e.slug).toContain(title);
      expect(page, e.slug).not.toContain("Indirect link to the recommendation");
      expect(page, e.slug).not.toContain("existing rule for related society offices");
      for (const phrase of ["health-company payments about other products", "workplace funding from health companies", "society offices writing guidelines on the same subject", "related research roles not used as direct evidence"]) expect(page, e.slug).toContain(phrase);
    }
    if (v.step === 3) expect(e.payers.some(p => p.indirect === "yes") || e.people.some(p => participated(p) && p.ties.some(t => tieLevel(t) === "indirect")), e.slug).toBe(true);
  }
});

it("separates published declarations from incomplete checking on every member line", () => {
  for (const e of readGuidelines()) for (const p of e.people) {
    const m = memberView(e, p);
    const declaration = memberDeclaration(e, p);
    expect(m.summary, e.slug).toContain(declaration.text);
    expect(declaration.text, e.slug).toContain(p.declarationRead === "yes" ? (e.declarationRecordKind==="published list"?"published declaration read from the saved list":"individual form read in full") : p.declarationRead === "none published" ? (e.declarationRecordKind==="published list"?"no declaration in the saved list":"individual form not published") : e.unreadForms==="not obtained" ? "individual form not obtained" : "individual form not read in full");
    expect(declaration.text, e.slug).toContain(e.coverage.money.complete ? "payment records cover the reporting years" : "payment records not established as complete");
    expect(m.lines.some(l => l.text === declaration.text && declaration.refs.every(id => l.refs.includes(id))), e.slug).toBe(true);
    if (p.declarationStatement) expect(declaration.text).toContain(p.declarationStatement.text);
  }
  const e = readGuidelines().find(e => e.slug.startsWith("esge-"))!;
  expect(e.people.filter(p => p.declarationStatement?.text === "declared no relevant conflicts of interest")).toHaveLength(19);
  expect(e.people.filter(p => p.declarationStatement?.text !== "declared no relevant conflicts of interest")).toHaveLength(4);
  expect(e.coverage.money.complete).toBe(false);
  for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
    expect(page.match(/declared no relevant conflicts of interest · individual form not obtained · payment records not established as complete/gu)).toHaveLength(38);
  }
});

it("keeps the examples of payment attached to the payment definition across every entry and the index", () => {
  for (const e of readGuidelines()) for (const page of [renderGuideline(e, day, false), renderMarkdown(e), renderGuidelineList([e], new URLSearchParams(), day, new Set()), renderPreviews([e]).get("README.md")!]) {
    expect(page, e.slug).toContain("A personal payment means a health company paid the member directly. It can include a fee, meals or travel.");
    expect(page.indexOf("It can include a fee, meals or travel."), e.slug).toBeLessThan(page.indexOf("A personal ownership stake in a health company also counts for the first check."));
  }
});

it("counts unresolved results rather than every incomplete record in the rule comparison", () => {
  const entries = readGuidelines();
  const scenarios = ["threeYears", "employer", "wider"] as const;
  const rows = comparisons(entries);
  for (const [i, scenario] of scenarios.entries()) {
    const unresolved = entries.filter(e => {
      const results = [derive(e, e.checked), derive(e, e.checked, scenario)];
      return results.some(r => !r.step || r.industry === "Can't tell" || r.ranStudy === "Can't tell") ||
        scenario === "wider" && !e.coverage.wider.complete;
    });
    expect(rows[i]![4]).toBe(unresolved.length);
  }
  for (const page of [renderGuidelineList(entries, new URLSearchParams(), day, new Set()), renderPreviews(entries).get("README.md")!]) {
    expect(page).toContain("Unresolved step or link evidence under either rule");
    expect(page).toContain("The last column counts recommendations with no assigned step or an unanswered payment or study-role check under either rule.");
  }
});

it("labels founding and setting up a company without asserting that a personal stake is known", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e, day);
    for (const p of e.people) for (const t of p.ties.filter(t => t.kind === "ownership")) {
      const kind = specificLinkKind(t) ?? "company founding, set-up or ownership link";
      const label = kind.charAt(0).toUpperCase()+kind.slice(1)+" (" + t.payer + ")";
      expect(v.readerEvidence.known.some(l => l.text.includes(label)), e.slug).toBe(true);
      expect(memberView(e, p).lines.some(l => l.text.includes(kind)), e.slug).toBe(true);
      for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
        expect(page, e.slug).toContain(escapeHtml(label));
        expect(page, e.slug).not.toContain("Ownership interest (");
      }
    }
  }
});

it("states the AML affiliation against a city in a cited transaction, not a discarded row", () => {
  const e = readGuidelines().find(e => e.slug.startsWith("ash-aml-"))!;
  const matched = e.people.filter(p => p.memberMatches?.length);
  expect(matched).toHaveLength(12);
  const pages=[renderGuideline(e,day,false),renderMarkdown(e)];
  for (const p of matched) {
    const m = p.memberMatches![0]!;
    const id = m.refs.find(r => r.startsWith("article-affiliation-"))!;
    const source = e.sources[id]!;
    expect(source.page, p.name).toContain(p.name);
    expect(source.date).toBe(e.checked);
    const quote = source.quote!;
    const city = quote.split(", ").at(-2)!;
    expect(m.text, p.name).toContain(city);
    if (p.name === "Chong Chyn Chua") {
      expect(m.text).toContain("Epping VIC address matches the Northern Hospital");
      expect(m.refs).toContain("hospital-address");
    } else {
      const cities = new Set<string>();
      for (const ref of m.records) {
        const ids = new Set(p.ties.filter(t => t.refs.includes(ref)).flatMap(t => [
          ...Array.from(t.dates.matchAll(/\(record (\d+)\)/gu), a => a[1]),
          ...(t.payments ?? []).map(row => row.record),
        ]));
        const rows = JSON.parse(e.sources[ref]!.quote!) as { record_id: string | number; recipient_city: string }[];
        for (const row of rows) if (ids.has(String(row.record_id))) cities.add(row.recipient_city.toLowerCase());
      }
      expect(cities.has(city.toLowerCase()), p.name).toBe(true);
      expect(m.text, p.name).toContain("CMS payment rows cited for this member list " + city);
      for (const other of cities) if (other !== city.toLowerCase()) expect(m.text.toLowerCase(), p.name).toContain(other);
    }
    for (const page of pages) expect(page).toContain(escapeHtml(m.text));
  }
});

it("derives the newest log date, each declaration/check statement and counterfactual basis from the same records across all entries", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e, day);
    expect(e.history.at(-1)!.date, e.slug).toBe(e.checked);
    const log = v.sections.find(s => s.title === "When AskRigor checked this page")!;
    expect(log.lines.at(-1)!.text, e.slug).toContain(datesInWords(e.checked));
    const stale = structuredClone(e);
    stale.history[stale.history.length - 1]!.date = "2026-12-11";
    expect(guidelineSchema.safeParse(stale).success, e.slug).toBe(false);
    const pages = [renderGuideline(e, day, false), renderMarkdown(e)];
    for (const p of e.people) {
      const expected = memberDeclaration(e, p);
      expect(memberView(e,p).summary, p.name).toContain(expected.text);
      for (const page of pages) expect(page, p.name).toContain(escapeHtml(expected.text));
    }
    const changed = v.step !== v.withoutStep || v.result !== v.withoutResult;
    const counter = v.assumptionLines.find(l => l.text.startsWith("Without those links:"));
    expect(!!counter, e.slug).toBe(changed);
    if (counter) {
      const basis = v.withoutStep ? v.withoutStepBasis : v.withoutUnplaced;
      for (const row of basis) expect(counter.text, e.slug).toContain(row.payer);
      for (const row of basis) expect(row.refs.every(ref => counter.refs.includes(ref)), e.slug).toBe(true);
      expect(counter.text, e.slug).toContain(v.withoutStep ? "based on" : "could not set a step");
    }
    if (v.industry !== v.withoutIndustry) expect(v.checkAssumptionLines.at(-1)!.text).toContain("the remaining records");
  }
});

it("states the actual timing, ownership and maker voting rules where the results first use them, across all entries", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e, day);
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      const timing = page.indexOf("declared for this guideline without dates");
      expect(timing, e.slug).toBeGreaterThan(-1);
      expect(timing, e.slug).toBeGreaterThan(page.indexOf("How the step is worked out"));
      expect(page, e.slug).toContain("Even a dated register payment cannot be placed if those years are unknown");
      expect(page, e.slug).toContain("Founding, setting up or owning a health company");
      expect(page, e.slug).toContain("too vague to rule out business related to the advice");
      expect(page, e.slug).toContain("even if personal ownership is not established");
    }
    for (const p of e.people) {
      if (votingRuleApplies(e,p)) {
        const m = memberView(e,p);
        expect(m.lines[0]!.text, p.name).toContain(e.votingRule!.text);
        expect(m.lines[0]!.text, p.name).toContain(e.votingRule!.memberNote);
        expect(m.lines[0]!.text, p.name).toContain("A qualifying link can affect the step through discussion");
        expect(e.votingRule!.refs.every(id => m.lines[0]!.refs.includes(id)), p.name).toBe(true);
        for (const w of v.witnesses.filter(w => w.name === p.name)) expect(w.action).toContain(e.votingRule!.text);
      }
    }
    for (const p of e.people) for (const tie of p.ties.filter(t => ["other", "practice", "position"].includes(t.kind))) {
      const period = effectivePeriod(tie);
      const expected = tie.afterDecision || period === "no" || tie.inField === "no" ? "none" : period === "yes" && tie.inField === "yes" ? "indirect" : "unknown";
      expect(tieLevel(tie), e.slug + ": " + p.name + " / " + tie.payer).toBe(expected);
      if (v.stepCounted.some(a => a.person === p.name && a.payer === tie.payer && a.purpose === tie.purpose)) expect(period).toBe("yes");
    }
  }
  const entries = readGuidelines();
  const us = entries.find(e => e.slug.startsWith("uspstf-osteoporosis"))!;
  const esge = entries.find(e => e.slug.startsWith("esge-"))!;
  const covid = entries.find(e => e.slug.startsWith("ash-covid-"))!;
  expect(tieLevel(us.people[3]!.ties[0]!)).toBe("indirect");
  expect(guidelineView(us, day).stepCounted.some(a => a.person === us.people[3]!.name && a.undated)).toBe(true);
  expect(tieLevel(esge.people[0]!.ties[0]!)).toBe("unknown");
  expect(tieLevel(covid.people[3]!.ties[3]!)).toBe("unknown");
  expect(esge.people.flatMap((p,i) => votingRuleApplies(esge,p) ? [i] : [])).toEqual([2,6,14,22]);
});

it("shows fixed explanations only with the records or results that use them, across all entries and filtered lists", () => {
  const mark = "A process and disclosure mark may appear on a recommendation.";
  const totals = "Only amounts given are added, separately for each currency.";
  const practice = "only when the records identify it as a relevant practice link.";
  for (const e of readGuidelines()) {
    const v = guidelineView(e, day);
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      expect(page.includes(totals), e.slug).toBe(v.hasPaymentTotals);
      expect(page.includes(" total of "), e.slug).toBe(v.hasPaymentTotals);
      expect(page.includes(practice), e.slug).toBe(e.people.some(p => p.ties.some(t => t.kind === "practice")));
      if(e.slug.startsWith("ash-"))expect(page, e.slug).toContain("separate three-year check");
      else expect(page, e.slug).not.toContain("separate three-year check");
      expect(page, e.slug).not.toContain("Payments in the three years before publication —");
      expect(page, e.slug).toContain("Broadcast and social media are not searched.");
    }
    for (const page of [renderGuidelineList([e], new URLSearchParams(), day, new Set()), renderPreviews([e]).get("README.md")!]) {
      expect(page.includes(mark), e.slug).toBe(v.mark);
      expect(page).not.toContain("Each page looks at one recommendation.");
      expect(page).toContain("Use the three years before publication for payments");
    }
  }
  const e = atStep(5);
  expect(renderGuidelineList([e], new URLSearchParams(), day, new Set())).toContain(mark);
  expect(renderGuidelineList([e], new URLSearchParams(), day, new Set([e.slug]))).not.toContain(mark);
  expect(renderGuidelineList([e], new URLSearchParams({ country: "Absent" }), day, new Set())).not.toContain(mark);
  e.people[0]!.ties.push({...payment, kind:"practice"});
  expect(renderGuideline(e, day, false)).toContain(practice);
  expect(renderPreviews([e]).get("README.md")!).toContain(practice);
});

it("keeps member-form words verbatim and attributed, separate from editorial link descriptions", () => {
  let quoted = 0, quotedFromList = 0;
  for (const e of readGuidelines()) {
    const pages = [renderGuideline(e, day, false), renderMarkdown(e)];
    for (const p of e.people) for (const t of p.ties) {
      if (!t.declarationQuote) continue;
      if (e.declarationRecordKind === "published list") quotedFromList++; else quoted++;
      const quote = t.declarationQuote;
      expect(quote.refs.some(id => t.refs.includes(id) && e.sources[id]!.quote!.includes(quote.text)), p.name).toBe(true);
      const declaration = (e.declarationRecordKind === "published list" ? "The published declaration list says: “" : "The member’s form says: “") + quote.text + "”";
      expect(memberView(e,p).lines.some(l => l.text === declaration && quote.refs.every(id => l.refs.includes(id))), p.name).toBe(true);
      for (const page of pages) {
        expect(page, p.name).toContain(escapeHtml(declaration));
        expect(page, p.name).toContain(escapeHtml("AskRigor’s note: " + t.purpose));
      }
    }
  }
  expect(quoted).toBe(20);
  expect(quotedFromList).toBe(1);
  const e = readGuidelines().find(e => e.slug.startsWith("ash-aml-"))!;
  const stale = structuredClone(e);
  stale.people[7]!.ties[1]!.declarationQuote!.text += " Not in the source.";
  expect(guidelineSchema.safeParse(stale).success).toBe(false);
});

it("counts declaration entries separately from register transactions on every member line", () => {
  for (const e of readGuidelines()) {
    const views = e.people.map(p => memberView(e, p));
    let declared = 0;
    for (const [i, p] of e.people.entries()) {
      const n = p.ties.filter(t => t.provenance === "guideline declaration")
        .reduce((count,t) => count + (t.payments?.length ?? (t.kind === "personal" || t.kind === "employer" ? 1 : 0)), 0);
      declared += n;
      expect(views[i]!.summary.includes("declaration entr"), e.slug + " " + p.name).toBe(n > 0);
      if (n) expect(views[i]!.summary).toContain(n + " declaration entr" + (n === 1 ? "y" : "ies") + " listed");
      expect(views[i]!.summary).not.toMatch(/(?:^| · )\d+ payment records? listed/);
    }
    for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) {
      expect(page.includes("A declaration entry can list several fees, grants or companies"), e.slug).toBe(declared > 0);
    }
    if (e.slug.startsWith("esge-")) for (const i of [2,6]) {
      expect(views[i]!.summary).toContain("1 declaration entry listed");
      expect(e.people[i]!.ties[0]!.payer).toContain(",");
    }
  }
});

it("states unresolved earlier roles and directions beside the established count on all entries", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e, day);
    const summary = v.earlierLines.find(l => l.text.includes("with an established earlier position") || l.text.startsWith("No earlier position was established for the one identified member"))!;
    const possible = e.people.filter(p => p.possibleEarlierRole);
    const unresolved = e.people.filter(p => p.ties.some(t => t.kind === "position"));
    expect(summary.text.includes("possible earlier guideline role"), e.slug).toBe(possible.length > 0);
    expect(summary.text.includes("earlier role or text on record"), e.slug).toBe(unresolved.length > 0);
    if (possible.length) {
      expect(summary.text).toContain(possible.length + " possible earlier guideline role");
      for (const p of possible) {
        expect(summary.refs).toEqual(expect.arrayContaining(p.possibleEarlierRole!.refs));
        expect(v.earlierLines.some(l => l.text.includes(p.possibleEarlierRole!.text))).toBe(true);
      }
    }
    if (unresolved.length) expect(summary.text).toContain(unresolved.length + " member");
    if (e.slug.startsWith("uspstf-osteoporosis")) {
      expect(summary.text).toContain("0 members with an established earlier position; 1 possible earlier guideline role could not be confirmed.");
      for (const page of [renderGuideline(e, day, false), renderMarkdown(e)]) expect(page).toContain(escapeHtml(summary.text));
    }
  }
});

it("does not infer member gender in AskRigor's own entry text", () => {
  const gendered = /\b(?:he|his|him|himself|she|her|hers|herself)\b/iu;
  for (const e of readGuidelines()) for (const p of e.people) {
    const own = [...p.ties.flatMap(t => [t.purpose, t.readerDescription ?? "", t.countingNote?.text ?? ""]),
      ...(p.notes ?? []).map(n => n.text), ...(p.memberMatches ?? []).map(n => n.text),
      p.possibleEarlierRole?.text ?? "",p.recusal,p.declarationStatement?.text??""];
    for (const text of own) expect(text, e.slug + " " + e.people.indexOf(p)).not.toMatch(gendered);
  }
});

it("derives the scope of a maker voting rule from member declarations, not a named list", () => {
  for (const e of readGuidelines()) for (const p of e.people) {
    const applies = !!e.votingRule && p.ties.some(t => t.provenance === "guideline declaration" && t.inField !== "no" &&
      (["personal","employer","ownership"].includes(t.kind) || t.financialInterest === "yes" || t.financialInterest === "unknown"));
    expect(votingRuleApplies(e,p)).toBe(applies);
    if (e.votingRule) expect(memberView(e,p).lines[0]!.text.includes(e.votingRule.text)).toBe(applies);
  }
});

it("uses the entry's plain recommendation title on every detail and preview", () => {
  for (const e of readGuidelines()) {
    expect(renderGuideline(e, day, false)).toContain("<h1>" + escapeHtml(readerTitle(e)) + "</h1>");
    expect(renderMarkdown(e).startsWith("# ")).toBe(true);
    expect(e.title).not.toMatch(/\b(?:step|direct|indirect|counted|placed)\b/iu);
  }
});

it("derives up to three scoped in-short lines from the assigned links and record owners for every entry", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e,e.checked), lines = readerSummary(e,v);
    expect(lines.length>=2&&lines.length<=3).toBe(true);
    expect(lines.at(-1)!.text).toMatch(v.recordsComplete?/completeness/u:/not final|incomplete/u);
    for (const row of lines) {
      expect(row.text).not.toMatch(/member blocks/u);
      for (const p of e.people) expect(row.text.includes(p.name)).toBe(false);
    }
  }
});

it("uses source-bound maker identity, advice and strength meaning for every recommendation", () => {
  for (const e of readGuidelines()) {
    expect(e.readerContext).toBeDefined();
    const rows = readerRecommendation(e,guidelineView(e,e.checked));
    expect(rows[0]!.text).toContain(e.readerContext!.maker.text);
    expect(rows[1]!.text).toBe(e.readerContext!.advice.text);
    expect(rows[2]!.text).toContain(e.readerContext!.strengthMeaning.text);
    expect(rows[3]!.text).toContain(e.certainty);
    for (const row of rows) expect(row.refs.every(id => e.sources[id]!.access !== "not reached")).toBe(true);
  }
});

it("only lists reached documents as checked and distinguishes their actual access and read depth", () => {
  for (const e of readGuidelines()) {
    const groups = readerReadGroups(e), rows = readerChecked(e);
    const actual = groups.flatMap(g=>g.refs).sort();
    expect(actual).toEqual(Object.keys(e.sources).filter(id=>e.sources[id]!.access!=="not reached").sort());
    expect(readerDeclarationRead(e).text).toContain(e.people.length===1?"identified member":String(e.people.length));
    expect(rows.flatMap(r=>r.refs).sort()).toEqual(actual);
  }
});

it("carries every recorded non-stance link into anonymous factual groups, with actual source references", () => {
  for (const e of readGuidelines()) {
    const facts = readerFacts(e);
    for (const p of e.people) for (const t of p.ties.filter(t=>t.kind!=="earlier stance")) {
      const group = facts.find(f=>f.rows.some(r=>r.p===p && r.t===t));
      expect(group, e.slug).toBeDefined();
      expect(group!.text).toContain(t.payer);
      expect(group!.refs).toEqual(expect.arrayContaining(t.refs));
    }
    for (const fact of facts) for (const p of e.people) expect(fact.text.includes(p.name),e.slug).toBe(false);
  }
});

it("shows every recorded gap once under its actual owner's heading", () => {
  for (const e of readGuidelines()) {
    const groups = readerGaps(e);
    for (const g of e.recordGaps??[]) {
      const matches = groups.flatMap(group => group.lines.filter(l=>l.text===g.text && group.group===g.group));
      expect(matches).toHaveLength(1);
      expect(matches[0]!.refs).toEqual([...new Set(g.refs)]);
    }
    expect(groups.flatMap(g=>g.lines)).toHaveLength(e.recordGaps?.length??0);
  }
});

it("derives the reader's move bullets and hypothetical completions without changing any assigned result", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e,e.checked);
    const m = readerMeaning(e,v);
    expect(m.moves.map(x=>x.step)).toEqual([...new Set(m.moves.map(x=>x.step))].sort((a,b)=>a-b));
    expect(m.moves.map(x=>x.step)).toEqual(expect.arrayContaining(v.openSteps));
    expect(m.moves.some(x=>x.step===v.step)).toBe(false);
    for (const move of m.moves) expect(m.status).toContain("step "+move.step);
    for (const p of e.people) for (const t of p.ties) expect(futureLevels(t).every(x=>["direct","indirect","none"].includes(x))).toBe(true);
  }
});

it("groups all twelve unchanged statements by their existing outcomes", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e,e.checked), groups = readerChecks(v);
    expect(groups.map(g=>g.label)).toEqual(["Not true","Can't tell","True"]);
    expect(groups.flatMap(g=>g.checks)).toHaveLength(12);
    for (const c of v.checks) expect(groups.find(g=>g.outcome===c.outcome)!.checks.includes(c)).toBe(true);
  }
});

it("carries the same recorded owner of each check gap onto every entry's result", () => {
  for (const e of readGuidelines()) {
    const v=guidelineView(e,e.checked);
    const keys=["first","second",...Object.keys(e.checks)];
    for (let i=0;i<v.checks.length;i++) if(v.checks[i]!.outcome===OUTCOME.unknown) {
      const tagged=(e.recordGaps??[]).filter(g=>g.checks?.includes(keys[i]!));
      expect(tagged.length,e.slug+" "+keys[i]).toBeGreaterThan(0);
      const makers=tagged.some(g=>g.group==="maker"), checking=tagged.some(g=>g.group==="askrigor");
      const ownerSentence=makers&&checking?"There are gaps in the maker’s published records and in AskRigor’s checking."
        : makers?"The gap is in the maker’s published records.":checking?"The gap is in AskRigor’s checking.":"";
      if(ownerSentence)expect(v.checks[i]!.text).toContain(ownerSentence);
      if(tagged.some(g=>g.group==="no public register"))expect(v.checks[i]!.text).toContain("The US payment register does not cover some of the members; see the separate register-coverage gap below.");
      for(const g of tagged) {
        const row=readerGaps(e).find(group=>group.group===g.group)!.lines.find(l=>l.text===g.text)!;
        expect(row.text).toContain(g.text);
        expect(v.checks[i]!.text).not.toContain(g.short??g.text);
      }
    }
  }
});

it("matches the exact open-step set in the reader sentence, bullets and the without-assumptions result", () => {
  for (const e of readGuidelines()) {
    const v=guidelineView(e,e.checked), m=readerMeaning(e,v);
    const sentence=m.status.match(/Fuller records could move it to ([^.]+)\./u)?.[1]??"";
    const nums=[...sentence.matchAll(/step (\d)/gu)].map(x=>Number(x[1]));
    expect(nums,e.slug).toEqual(m.moves.map(x=>x.step));
    expect(m.moves.map(x=>Number(x.text.match(/^What would move it to step (\d):/u)?.[1]))).toEqual(nums);
    if(v.withoutStep && v.withoutStep!==v.step) expect(nums).toContain(v.withoutStep);
  }
});

it("carries every unresolved non-stance link through the facts and any move its possible levels can affect", () => {
  for(const e of readGuidelines()) {
    const v=guidelineView(e,e.checked), m=readerMeaning(e,v), facts=readerFacts(e);
    for(const p of e.people) for(const t of p.ties) {
      if(t.kind==="earlier stance" || ![t.inField,t.inPeriod,t.industryPayer].includes("unknown")) continue;
      expect(facts.some(f=>f.rows.some(r=>r.t===t)),e.slug).toBe(true);
      for(const move of m.moves) if(move.rows.some(r=>r.t===t)) {
        for(const letter of tableLetters(readerTable(e,v.step),[{p,t}])) expect(move.text).toMatch(new RegExp("\\b"+letter+"\\b"));
        expect(move.refs).toEqual(expect.arrayContaining(t.refs));
      }
    }
    if(e.slug==="uspstf-osteoporosis-age-65-2025") {
      const move=m.moves.find(x=>x.step===4)!;
      for(const i of [9,12]) expect(move.rows.some(r=>r.t===e.people[i]!.ties[0])).toBe(true);
      expect(move.text).toContain("cannot change step 3");
    }
  }
});

it("prints each rules-owned outcome without visible member names, for all eleven entries",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), table=readerTable(e,v.step);
    for(const page of [renderGuideline(e,e.checked,false),renderMarkdown(e)]){
      const area=page.slice(page.indexOf("Who the result rests on"),page.indexOf("Earlier positions",page.indexOf("Who the result rests on")));
      for(const g of table)expect(area).toContain(escapeHtml(g.outcome.sentence));
      for(const p of e.people)expect(area.split('<details class="guideline-full-link-table">')[0]!.replace(/<details[\s\S]*?<\/details>/gu,"")).not.toContain(escapeHtml(p.name));
    }
  }
});

it("prints the reason and source for every classified link kind, for every entry", () => {
  for(const e of readGuidelines()) {
    const rows=readerLinkReasons(e), v=guidelineView(e,e.checked);
    const levelKinds=new Set(e.people.flatMap(p=>p.ties.filter(t=>["direct","indirect"].includes(tieLevel(t))).map(t=>t.kind+":"+tieLevel(t))));
    expect(rows.map(r=>r.key).sort()).toEqual([...levelKinds].sort());
    const pages=[renderGuideline(e,e.checked,false),renderMarkdown(e)], table=readerTable(e,v.step);
    for(const row of rows) for(const page of pages) {
      const area=page.slice(page.indexOf("Who the result rests on"),page.indexOf("Earlier positions",page.indexOf("Who the result rests on")));
      for(const letter of tableLetters(table,row.rows))expect(area,e.slug).toContain('id="link-'+letter+'"');
    }
  }
});

it("records company product evidence separately from unresolved disclosed fee dates", () => {
  const e=readGuidelines().find(e=>e.slug.startsWith("esge-"))!;
  for(const [i,j] of [[14,0],[14,1],[22,0]]) {
    const tie=e.people[i!]!.ties[j!]!;
    expect(tie.companyProductChecks?.length).toBeGreaterThan(1);
    expect(tie.inField).toBe(i===14&&j===0?"yes":"unknown");
    expect(tie.inPeriod).toBe("unknown");
    for(const c of tie.companyProductChecks!) expect(c.refs.every(id=>tie.refs.includes(id))).toBe(true);
  }
  expect(derive(e,e.checked).step).toBe(2);
});

it("reconstructs osteoporosis register scope from stored identifiers, not payment hits",()=>{
  const e=readGuidelines().find(e=>e.slug.startsWith("uspstf-osteoporosis"))!;
  expect(e.people.map(p=>p.registerSearch?.status).filter(s=>s==="searched")).toHaveLength(11);
  expect(e.people.map(p=>p.registerSearch?.status).filter(s=>s==="not covered")).toHaveLength(2);
  expect(e.people.map(p=>p.registerSearch?.status).filter(s=>s==="not searched")).toHaveLength(5);
  for(const p of e.people.filter(p=>p.registerSearch?.status==="searched")) expect(e.sources["cms-research"]!.url).toContain(p.registerSearch!.npi);
  expect(readerRegisterCoverage(e).some(l=>l.text.includes("searched for 11 of 18"))).toBe(true);
});

it("distinguishes the retried journal article from individual forms still not obtained",()=>{
  const e=readGuidelines().find(e=>e.slug.startsWith("uspstf-osteoporosis"))!;
  for(const id of ["jama-full","jama-doi","jama-cdn","jama-abstract","jama-pubmed"]) expect(e.sources[id]!.access).not.toBe("not reached");
  expect(e.people.every(p=>p.declarationRead!=="yes")).toBe(true);
  expect(e.history.some(h=>h.text.includes("Earlier access failure"))).toBe(true);
  expect(readerGaps(e).find(g=>g.group==="askrigor")!.lines.some(l=>l.text.includes("not the individual forms"))).toBe(true);
});

it("does not introduce a without-assumptions sentence when the assigned result is unchanged",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), m=readerMeaning(e,v);
    expect(m.assumptions.some(l=>/Without those links/u.test(l.text))).toBe(v.listAssumptionLines.some(l=>/Without those links/u.test(l.text)));
  }
});

it("partitions the roster into disjoint member rows and displays each link only in its own block",()=>{
  for(const e of readGuidelines()){
    const tally=readerTally(e), rows=readerFacts(e).filter(f=>f.rows.length);
    expect(new Set([...tally.declared,...tally.outside,...tally.none]).size).toBe(e.people.length);
    expect(tally.declared.length+tally.outside.length+tally.none.length).toBe(e.people.length);
    expect(rows.every(r=>r.rows.length===1&&r.fields!.length>=4)).toBe(true);
    for(const p of e.people) for(const t of p.ties.filter(t=>t.kind!=="earlier stance"))
      expect(rows.filter(r=>r.rows[0]!.p===p&&r.rows[0]!.t===t)).toHaveLength(1);
  }
});

it("B1: participation states the size and identity of its group for every entry",()=>{
  for(const e of readGuidelines()){
    const groups=[e.people,readerTally(e).declared,readerTally(e).outside];
    for(const group of groups) for(const row of participationFacts(e,group,"listed member"))
      expect(row.text).toContain(e.slug.startsWith("ash-aml")&&group.some(p=>p.role.startsWith("Methodology co-chair"))?(group.length-1)+" listed panel members and the methodology co-chair":group.length+" listed member");
  }
});

it("B2: discussion and voting facts are separate and distinguish recorded participation from missing identities",()=>{
  for(const e of readGuidelines()){
    const rows=participationFacts(e,e.people,"listed member");
    for(const r of rows) {
      expect(r.text.startsWith("Discussion")&&/vote|decision/i.test(r.text)).toBe(false);
      expect(r.text.startsWith("Decision")&&/discussion/i.test(r.text)).toBe(false);
      expect(/participating|deciding/.test(r.text)&&/not recorded|does not identify/.test(r.text)).toBe(false);
    }
    if(e.people.some(p=>p.decided!=="yes"&&p.leftDecision!=="yes")) expect(rows.some(r=>r.text.includes("decision participation unknown"))).toBe(true);
  }
});

it("B3: names stay inside closed details, including first-check assumptions, on all pages",()=>{
  for(const e of readGuidelines()) for(const page of [renderGuideline(e,e.checked,false),renderMarkdown(e)]){
    const shown=page.slice(0,page.indexOf("<summary>More detail</summary>")).replace(/<details[\s\S]*?<\/details>/gu,"");
    for(const p of e.people) expect(shown.includes(escapeHtml(p.name)),e.slug).toBe(false);
  }
});

it("B4: individual forms and summaries are distinguished throughout every entry",()=>{
  for(const e of readGuidelines()){
    const read=readerDeclarationRead(e);
    expect(read.text).toContain(String(e.people.length));
    if(e.people.every(p=>p.declarationRead==="yes"))expect(read.text).toContain(e.people.length+" member forms");
    else if(e.unreadForms==="not obtained")expect(read.text).toContain("obtained no individual forms");
    for(const f of readerFacts(e).filter(f=>f.rows.length)){
      const {p,t}=f.rows[0]!;
      if(t.provenance==="guideline declaration") {
        const record=basisLabel(e,p,t);
        expect(f.fields![0]!.text).toContain(record);
        for(const quote of f.quotations??[]) expect(quote.record).toBe(record+(quote.text===t.declarationQuote!.text?"":" (member name omitted)"));
      }
    }
  }
});

it("B5: later groups refer to table letters and fit the disjoint tally",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), tally=readerTally(e);
    const selected=stepLinks(e,v.step).counted.map(m=>m.p);
    const groups=[selected,...readerMoves(e,v).map(m=>[...new Set(m.rows.map(r=>r.p))])];
    for(const ps of groups){
      const scope=readerMemberScope(e,ps);
      expect(scope.declared+scope.outside).toBe(scope.total);
      expect(scope.declared<=tally.declared.length&&scope.outside<=tally.outside.length).toBe(true);
    }
    for(const move of readerMoves(e,v)) for(const r of move.rows) for(const letter of tableLetters(readerTable(e,v.step),[r]))expect(move.text).toMatch(new RegExp("\\b"+letter+"\\b"));
  }
});

it("B6: an actual voting rule replaces the generic decision-group assumption",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), rows=readerFacts(e);
    const rule=readerParticipationRule(e,v);
    if(e.votingRule){
      expect(rule).toHaveLength(0);
      expect(rows.some(r=>r.text===e.votingRule!.text)).toBe(true);
      expect(rows.some(r=>r.text.includes("individual voters not named"))).toBe(true);
      expect(rows.some(r=>r.text.startsWith("Discussion"))).toBe(true);
    } else expect(rule.length).toBeGreaterThan(0);
  }
});

it("B7: each of the five steps has exactly one current, open, or closed line with a reason",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), m=readerMeaning(e,v);
    expect(m.steps).toHaveLength(5);
    for(let step=1;step<=5;step++){
      const row=m.steps[step-1]!;
      if(step===v.step) expect(row.text).toBe("Step "+step+": present result.");
      else if(m.moves.some(r=>r.step===step)) expect(row).toEqual(m.moves.find(r=>r.step===step));
      else expect(row.text).toMatch(new RegExp("^Step "+step+" is ruled out: .+"));
    }
  }
  const e=readGuidelines().find(e=>e.slug.startsWith("esge-"))!;
  expect(readerMeaning(e,guidelineView(e,e.checked)).steps[3]!.text).toContain("all 23 listed members took part in discussion");
});

it("B8: every row has its actual use or omission reason and only unknown levels are unresolved",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    for(const f of readerFacts(e).filter(f=>f.rows.length)){
      const {p,t}=f.rows[0]!, use=readerUse(e,p,t,v.step);
      expect(f.fields!.some(l=>l.text===use)).toBe(true);
      expect(use.startsWith("Not placed")||use.includes("health-company payment is direct or indirect")).toBe(tieLevel(t)==="unknown");
      if(stepLinks(e,v.step).counted.some(m=>m.p===p&&m.ties.includes(t))) expect(use).toContain("; it sets the step");
    }
    if(v.checks[0]!.outcome===OUTCOME.unknown){
      const reasons=readerCheckReason(e,v,0);
      for(const g of readerTable(e,v.step).filter(g=>g.outcome.money==="unknown"))expect(reasons.some(l=>l.text.match(new RegExp("\\b"+g.letter+"\\b")))).toBe(true);
    }
  }
});

it("C: the short summary states links, scoped discussion and record completeness independently",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), rows=readerSummary(e,v);
    expect(rows.length>=2&&rows.length<=3).toBe(true);
    expect(rows[0]!.text).not.toMatch(/records are incomplete/u);
    expect(rows[1]!.text).toContain("AskRigor’s result");
    expect(rows.at(-1)!.text).toMatch(v.recordsComplete?/completeness/u:/not final|incomplete/u);
  }
});

it("D: result and complete marked scale precede evidence and checks",()=>{
  for(const e of readGuidelines()) for(const page of [renderGuideline(e,e.checked,false),renderMarkdown(e)]){
    const v=guidelineView(e,e.checked);
    const positions=["The result","The scale","Who the result rests on","Earlier positions","What would change the result","The 12 checks"].map(t=>page.indexOf(page.includes("<html")?"<h2>"+t+"</h2>":"## "+t+"\n"));
    expect(positions.every(n=>n>=0),e.slug).toBe(true);
    expect(positions).toEqual([...positions].sort((a,b)=>a-b));
    expect(page).toContain('data-result="'+firstScaleKey(v)+'" aria-current="true"');
  }
});

it("E: every reached source has a document row with plain access depth; document counts match",()=>{
  for(const e of readGuidelines()){
    const docs=readerDocumentRows(e);
    expect(docs.flatMap(r=>r.refs).sort()).toEqual(Object.keys(e.sources).filter(id=>e.sources[id]!.access!=="not reached").sort());
    for(const row of docs) expect(row.text).toMatch(/read in full|read in part|read as study summaries|seen only as a search-engine extract/u);
    expect(docs.every(r=>!r.text.includes(" × "))).toBe(true);
    expect(readerAccessCounts(e).flatMap(r=>r.refs).sort()).toEqual(docs.flatMap(r=>r.refs).sort());
  }
});

it("F: recommendation strength includes its meaning and payments distinguish product from payment purpose",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    expect(readerRecommendation(e,v)[2]!.text).toContain(e.issuer);
    for(const f of readerFacts(e).filter(f=>f.rows.length)){
      const {t}=f.rows[0]!;
      if(t.kind==="personal"&&t.inField==="yes"&&(t.industryPayer??"yes")==="yes") expect(f.fields!.some(l=>l.text.includes("company that sells a product this advice is about"))).toBe(true);
    }
  }
});

it("G: every visible listing row contains the shared title, maker, advice, short summary, result and detail link",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), row=readerListRow(e,v);
    const page=renderGuidelineList([e],new URLSearchParams(),e.checked,new Set());
    const article=page.slice(page.indexOf("<article>"),page.indexOf("</article>"));
    expect(article).toContain(escapeHtml(readerTitle(e)));
    expect(article).toContain(escapeHtml(row.maker.split(" (")[0]!));
    expect(article).toContain(escapeHtml(row.advice.split(" (")[0]!));
    expect(article).toContain(escapeHtml(firstListFact(e,v)).split(" (")[0]!);
    expect(article).toContain(escapeHtml(firstCompleteness(e,v,true)));
    expect(article).toContain("What the records show:");
    expect(article).toMatch(/full page/iu);
    expect(article).not.toMatch(/Links the records show|Assumptions for|Earlier positions|What could not be checked/u);
  }
});

it("small 1: the COVID funder wording does not imply that all possible gains were ruled out",()=>{
  const e=readGuidelines().find(e=>e.slug.startsWith("ash-covid"))!, funder=e.payers[0]!;
  expect(funder).toMatchObject({direct:"no",indirect:"unknown"});
  expect(funder.control).toContain("Other possible financial gains were not established.");
  expect(funder.control).not.toContain("advice .");
});

it("small 2: all own-text strings in all eleven entries avoid gendered pronouns for members",()=>{
  function walk(value:unknown,path:string[],slug:string):void {
    if(typeof value==="string"){
      const key=path.at(-1);
      const quote=key==="quote"||key==="wording"||key==="text"&&(path.at(-2)==="declarationQuote"||path.at(-2)==="translation");
      if(!quote) expect(value,slug+" "+path.join(".")).not.toMatch(/\b(?:he|she|his|her|him|hers|himself|herself)\b/iu);
    }else if(value&&typeof value==="object") for(const [key,child] of Object.entries(value)) walk(child,[...path,key],slug);
  }
  for(const e of readGuidelines()) walk(e,[],e.slug);
});

it("small 3: each searched osteoporosis member has an official NPI identity with specialty and location evidence",()=>{
  const e=readGuidelines().find(e=>e.slug.startsWith("uspstf-osteoporosis"))!;
  for(const p of e.people.filter(p=>p.registerSearch?.status==="searched")){
    const id="npi-"+p.registerSearch!.npi, source=e.sources[id]!;
    expect(source.url).toBe("https://npiregistry.cms.hhs.gov/provider-view/"+p.registerSearch!.npi);
    expect(source.access).toBe("official index");
    expect(source.quote).toMatch(/, [A-Z]{2}\n[0-9A-Z]+ - /u);
    const note=p.notes!.find(n=>n.refs.includes(id))!;
    expect(note.text).toContain("Identity match");
    expect(note.refs.some(r=>r.startsWith("identity-bio-"))).toBe(true);
    expect(memberView(e,p).lines.some(l=>l.text.includes(note.text))).toBe(true);
  }
});

it("small 4: the dated catalog quotation contains the product whose presence it supports",()=>{
  const e=readGuidelines().find(e=>e.slug.startsWith("esge"))!;
  const product=e.people[22]!.ties[0]!.companyProductChecks!.find(c=>c.company==="Pentax")!;
  expect(product.refs.some(id=>e.sources[id]!.url.includes("Catalogue-Produits-septembre-2020")&&/DISCOVERY/i.test(e.sources[id]!.quote??""))).toBe(true);
});

it("small 5: quoted word choice never suppresses a recorded declaration; source-attributed quotations stay distinct from own copy",()=>{
  let matched=0;
  for(const e of readGuidelines()) {const pages=[renderGuideline(e,e.checked,false),renderMarkdown(e)]; for(const f of readerFacts(e).filter(f=>f.rows.length)){
    const q=f.rows[0]!.t.declarationQuote;
    if(!q)continue;
    if(/\b(?:direct|indirect|step|counted|placed)\b/iu.test(q.text))matched++;
    expect(f.quotations).toHaveLength(1);
    expect(f.quotations![0]!.text).toBe(anonymousText(e,q.text,"[member name omitted]"));
    expect(f.quotations![0]!.refs).toEqual(q.refs);
    for(const page of pages) expect(page.slice(page.indexOf("<summary>More detail</summary>"))).toContain(escapeHtml(q.text));
  }}
  expect(matched).toBeGreaterThan(0);
});

it("small 6: the public article route history states how it was fetched and what remained unavailable",()=>{
  const e=readGuidelines().find(e=>e.slug.startsWith("uspstf-osteoporosis"))!;
  const h=e.history.find(h=>h.text.includes("Retried JAMA"))!;
  expect(h.text).toContain("ordinary public page reader");
  expect(h.text).toContain("without sign-in or an unlocking service");
  expect(h.text).toContain("Nothing was retried past a refusal.");
  expect(h.text).toContain("not the separate member forms");
});


it("reader result explicitly distinguishes counted assumptions from established participation and overlap",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), m=readerMeaning(e,v), counted=stepLinks(e,v.step).counted;
    if(counted.some(row=>participated(row.p)&&row.p.leftDiscussion!=="no"&&!(row.p.decided==="yes"&&row.p.leftDecision==="no")))
      expect(m.rules.some(l=>l.text.includes("AskRigor assumes each")||(l.text.includes("still counts toward the step")&&l.text.includes("not counted among those who decided")))).toBe(true);
    if(counted.some(row=>row.ties.some(t=>countedByVagueness(t))))
      expect(m.rules.some(l=>l.text.includes("relevance to the advice cannot be ruled out"))).toBe(true);
    if(counted.some(row=>row.ties.some(t=>countedByDate(t))))
      expect(m.rules.some(l=>l.text.includes("treats undated declarations"))).toBe(true);
    if(v.step===2||v.step===3) expect(m.why.text.toLowerCase()).toContain("step");
  }
});


it("reader distinguishes unrecorded links from a completed check and explains reporting years before the first link",()=>{
  for(const e of readGuidelines()){
    const tally=readerTally(e),v=guidelineView(e,e.checked);
    if(tally.none.length&&(!e.coverage.money.complete||!e.coverage.study.complete))
      expect(tally.lines.some(l=>l.text.includes("does not establish that none exists or that every record was checked"))).toBe(true);
    for(const page of [renderGuideline(e,e.checked,false),renderMarkdown(e)]){
      const records=page.indexOf("What the records show"), period=page.indexOf("Reporting years for this recommendation:",records);
      const first=page.indexOf("guideline-link-table",records);
      expect(period>records).toBe(true);
      if(first>=0)expect(period<first).toBe(true);
    }
  }
});


it("reader funding check states a drafting-role qualification before the adverse finding reason",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    const index=v.checks.findIndex(c=>c.statement=== "It names the funder and shows no funder role in panel selection, developing or drafting advice, or final approval.");
    if(index>=0&&v.checks[index]!.text.includes("not a finding of commercial influence"))
      expect(readerCheckReason(e,v,index)[0]!.text).toContain("not a finding of commercial influence");
  }
});


it("unplaced personal payments do not read as the explanation for a step",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    const rows=readerFacts(e).filter(f=>f.rows.some(({t})=>tieLevel(t)==="unknown"));
    for(const f of rows) expect(f.fields!.some(l=>l.text.startsWith("Not placed")||l.text.includes("health-company payment is direct or indirect"))).toBe(true);
    if(v.checks[0]!.outcome===OUTCOME.unknown&&rows.some(f=>f.rows.some(({t})=>t.kind==="personal"&&t.inField==="no")))
      expect(readerCheckReason(e,v,0).some(l=>l.text.includes("Even payments about other products"))).toBe(true);
  }
});


it("does not imply an ownership stake in the short summary for company roles whose stake is unknown",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    for(const row of stepLinks(e,v.step).counted) for(const t of row.ties)
      if(t.kind==="ownership"&&t.ownership?.personalStake==="unknown")
        expect(readerSummary(e,v)[0]!.text).toContain("stake unknown");
  }
});


it("the shared step 2 description says an identified vote is not required, including for a recorded voting rule",()=>{
  for(const e of readGuidelines()) for(const page of [renderGuideline(e,e.checked,false),renderMarkdown(e)]){
    const meaning=page.slice(page.indexOf("The scale"),page.indexOf("Who the result rests on"));
    expect(meaning).toContain("took or could have taken part in discussion or decision");
  }
});


it("does not present the known member records as all evidence needed for an open step",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    for(const move of readerMoves(e,v)) if(move.rows.length){
      expect(move.text).toMatch(/See rows? /u);
      if((e.recordGaps??[]).some(g=>!g.checks?.length||g.checks.some(k=>k==="first"||k==="second")||g.leader&&move.step===1||g.funder&&move.step===1||g.funderIndirect&&move.step===3))
        expect(move.text).toContain("Unresolved gaps may also matter");
    }
  }
  const polyp=readGuidelines().find(e=>e.slug.startsWith("esge-"))!;
  const first=readerMoves(polyp,guidelineView(polyp,polyp.checked)).find(m=>m.step===1)!;
  expect(first.text).toContain("Unresolved gaps may also matter");
});

import { firstResult, firstListFact, FIRST_SCALE, firstScaleKey, firstCompleteness } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";

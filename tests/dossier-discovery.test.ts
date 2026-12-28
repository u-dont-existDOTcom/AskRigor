import { atlasMortalityDatasetLinks, ATLAS_CALLER_DATASET_NOTICE, sha256 } from "@askrigor/evidence-repository";
import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it, vi } from "vitest";
import {
  InMemoryAtlasPageSource, InMemoryAtlasPublicationStore, type PublicDossierCopy, type PublicDossierPageSource,
} from "@askrigor/evidence-repository";
import { searchPublicDossiers, verifyPublicDossier, verifyPublicFinding } from "../apps/research-mcp/src/atlas/dossier-discovery.js";
import { atlasLookupOutputSchema, atlasLookupToolResult, lookupAtlas } from "../apps/research-mcp/src/atlas/lookup-tool.js";
import { AtlasSearchIndexCache, createAtlasPagesHandler } from "../apps/research-mcp/src/atlas/pages-http.js";
import { html, renderAtlasTopic } from "../apps/research-mcp/src/atlas/pages.js";
import { applyPersonClaims } from "../apps/research-mcp/src/atlas/person-claims.js";
import { personFinding } from "./helpers/atlas-person-fixtures.js";
import { atlasSearchQuery } from "../apps/research-mcp/src/atlas/search.js";
import { PUBLIC_DOSSIER_SCHEMA, publicDossierOf } from "../apps/research-mcp/src/findings/dossier-publication.js";

// The read model deliberately has no route to private rows. All identifiers and evidence are invented.
const expected = { origin: "https://askrigor.com", publicNumber: "D-3107", versionNumber: 2, topicKey: "paper-folds", accepted: false };
function fixture() {
  let generation = 1;
  const row: PublicDossierCopy = {
    ...expected, excludeFromSearch: false, payloadSha256: "0".repeat(64), shownAt: "2026-12-01T01:02:03Z",
    relatedTopicKeys: [], conflictsWith: [], conflictFindings: [],
    payload: {
      schema: PUBLIC_DOSSIER_SCHEMA, question: "Which paper folds lasted longest?",
      topic: { key: expected.topicKey, name: "Paper folds", other_names: ["Test origami"], related: [] },
      forms: ["Pleat"], searches: [], coverage: {}, open_trails: [],
      studies: [{ id: "s1", identifiers: [{ scheme: "pmid", value: "11881188" }], kind: "human_trial",
        read: "abstract", decision: "used", population: "Fifteen participants", participants: 15 }],
      results: [{ id: "r1", study: "s1", outcome: "Stiffness after folding", direction: "mixed", certainty: "low" }],
      findings: [{ id: "f1", claim: "The pleat resisted stress in a dry room.", certainty: "low",
        kind: "overlooked_option", applies_to: "A dry room", importance: "important", rests_on: ["r1"],
        what_would_change_it: "A humid room", hard_to_find: true }],
      value: { judged_by: "researching_ai", confidence: "high" },
      checked: { on: "2026-12-01", askrigor_version: "1", receipts_checked: 1, checks: [], not_checked: [],
        privacy_reading: true },
    },
  };
  const shown = [row];
  const dossiers: PublicDossierPageSource = {
    generation: async () => String(generation),
    listShown: async ({ publicNumbers, topicKeys, conflictsWith, offset = 0, limit }) => shown.filter((r) =>
      !conflictsWith && (!publicNumbers || publicNumbers.includes(r.publicNumber)) && (!topicKeys || topicKeys.includes(r.topicKey)))
      .slice(offset, offset + limit),
    history: async () => [], listTopics: async () => [],
  };
  const publications = new InMemoryAtlasPublicationStore();
  const source = new InMemoryAtlasPageSource({ publications });
  const handler = createAtlasPagesHandler({ enabled: true, source, dossiers });
  // Dispatch real handler routes without opening a port or sending the synthetic question to a service.
  const requests: string[] = [];
  const read: typeof fetch = async (raw, init) => {
    const url = new URL(String(raw));
    requests.push(url.pathname + url.search);
    expect(init?.credentials).toBe("omit");
    expect(init?.redirect).toBe("error");
    expect(init?.cache).toBe("no-store");
    expect(init?.headers).toEqual({ accept: "text/html" });
    const req = { headers: { host: url.host }, url: url.pathname + url.search, method: "GET" } as IncomingMessage;
    let status = 0;
    let body = "";
    const headers = new Headers();
    const res = {
      setHeader(key: string, value: string) { headers.set(key, value); },
      writeHead(code: number, values: Record<string, string>) {
        status = code;
        for (const [k, v] of Object.entries(values)) headers.set(k, v);
      },
      end(content: string) { body = content; },
    } as unknown as ServerResponse;
    await handler.dispatch(req, res, { pathname: url.pathname, clientIp: "192.0.2.10" });
    return new Response(body, { status, headers });
  };
  return { dossiers, source, publications, requests, read, row, shown, bump: () => { generation++; } };
}

describe("public dossier discovery and readback", () => {
  it("requires the complete report, exact reproduction data and script and every canonical source link", async () => {
    const { read } = fixture();
    const research_report = {executive_summary: "Summary & scope.", methods: ["Step A", "Step B"],
      checks: ["Checked counts."], interpretation: "Uncertainty remains.", limitations: ["No external verification."],
      next_steps: ["Independent rerun."], source_refs: [
        {kind: "doi", value: "10.1234/synthetic", label: "Paper", locator: "Table 1"},
        {kind: "cdc_stacks", value: "12345", label: "Dataset"},
        {kind: "cdc_mmwr", value: "73/mm7301a1", label: "Methods"}]};
    const script = "\nprint(\"synthetic < result\")\n".replaceAll("\\n", "\n");
    const evidence = {family:"nchs_multiple_cause_mortality_public_use",year:2022,revision_date:"2023-01-01",archive_sha256:"a".repeat(64),analysis_script_sha256:sha256(script),analysis:"caller_computed",metrics:[{residency:"all_occurrences",age_years:null,all_of:[{cause_field:"underlying",any_of:[{mode:"exact",code:"U071"}]}],records_in_scope:10,matching_records:7}]};
    const links = atlasMortalityDatasetLinks(evidence);
    const dataset_reports = [{id: "data", evidence, reproduction_steps: ["Use row A", "Check total"],
      original_script: {language: "python", filename: "synthetic.py", source: script}}];
    const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const section = [
      '<section id="research-report">',
      '<p id="report-executive-summary">Summary &amp; scope.</p>',
      '<ol id="report-methods"><li>Step A</li><li>Step B</li></ol>',
      '<ul id="report-checks"><li>Checked counts.</li></ul>',
      '<p id="report-interpretation">Uncertainty remains.</p>',
      '<ul id="report-limitations"><li>No external verification.</li></ul>',
      '<ul id="report-next-steps"><li>Independent rerun.</li></ul>',
      '<ul id="report-sources"><li><a href="https://doi.org/10.1234/synthetic">Paper</a><span>Table 1</span></li>' +
        '<li><a href="https://stacks.cdc.gov/view/cdc/12345">Dataset</a></li>' +
        '<li><a href="https://www.cdc.gov/mmwr/volumes/73/wr/mm7301a1.htm">Methods</a></li></ul>',
      '<section id="dataset-data"><p>' + ATLAS_CALLER_DATASET_NOTICE + '</p><a href="' + links.archive + '">Archive</a><a href="' + links.layout + '">Layout</a><pre id="dataset-json-data">\n' + escape(JSON.stringify(evidence, null, 2)) + '</pre>' +
        '<p id="dataset-filename-data">synthetic.py</p><pre id="dataset-script-data">\n' + escape(script) + '</pre>' +
        '<ol id="dataset-steps-data"><li>Use row A</li><li>Check total</li></ol></section>',
      '</section>',
    ].join("");
    const fetched = (extra: string): typeof read => async (url, init) => {
      const response = await read(url, init);
      if (!String(url).includes("/atlas/dossiers/")) return response;
      const body = await response.text();
      return new Response(body.replace("</main>", extra + "</main>"), {status: response.status, headers: response.headers});
    };
    const report = {research_report, dataset_reports};
    expect((await verifyPublicDossier({...expected, report, fetch: fetched(section)})).status).toBe("verified");
    for (const bad of [
      "", section.replace("Step B", "Different"), section.replace("Table 1", "Table 2"),
      section.replace("https://stacks.cdc.gov/view/cdc/12345", "https://example.org/source"),
      section.replace('"matching_records": 7', '"matching_records": 8'), section.replace(links.archive, "https://example.org/archive"), section.replace(ATLAS_CALLER_DATASET_NOTICE, "Claimed verified"), section.replace("synthetic &lt; result", "different"),
      section.replace('id="dataset-script-data"', 'id="wrong"'), section.replace('synthetic.py', 'wrong.py'),
      section.replace('id="report-sources"', 'id="report-sources" hidden'),
      section.replace('id="report-executive-summary"', 'id="report-executive-summary" hidden'),
    ]) expect((await verifyPublicDossier({...expected, report, fetch: fetched(bad)})).status).toBe("mismatch");
  });

  it("matches a shown copy by alias, outcome, claim and identifier, and supplies sources as leads", async () => {
    const { dossiers, source, row } = fixture();
    for (const query of ["origami", "folding stiffness", "resisted stress", "11881188", "D-3107"]) {
      const response = await lookupAtlas({ query }, { source, dossiers });
      expect(response.dossier_leads).toMatchObject([{ number: "D-3107", version: 2,
        review: "Not checked by supervisors yet", sources: [{ scheme: "pmid", value: "11881188" }] }]);
      expect(response.findings).toEqual([]);
    }
    expect((await lookupAtlas({ topic_key: "another-form" }, { source, dossiers })).dossier_leads).toEqual([]);
    expect((await lookupAtlas({ query: "D-31070" }, { source, dossiers })).dossier_leads).toEqual([]);
    const result = await atlasLookupToolResult({ query: "origami" }, { source, dossiers });
    expect(atlasLookupOutputSchema.safeParse(result.structuredContent).success).toBe(true);
    expect(result.structuredContent).not.toHaveProperty("dossier_leads");
    expect(JSON.stringify(result.content)).toContain("/atlas/dossiers/D-3107");
    expect(JSON.stringify(result.content)).toContain("11881188");
    row.payload.question = "Revised question";
    row.versionNumber += 1;
    expect((await lookupAtlas({ query: "origami" }, { source, dossiers })).dossier_leads)
      .toMatchObject([{ question: "Revised question", version: 3 }]);
    row.topicKey = "mismatched";
    expect((await lookupAtlas({ query: "origami" }, { source, dossiers })).dossier_leads).toEqual([]);
  });
  it("validates visible version, links, label, search and withdrawal through actual anonymous page handlers", async () => {
    const { read, requests, shown, bump, row, source, dossiers } = fixture();
    const input = { ...expected, fetch: read };
    const confirmed = { status: "verified", url: "https://askrigor.com/atlas/dossiers/D-3107" };
    expect(await verifyPublicDossier(input)).toEqual(confirmed);
    expect(requests).toEqual(["/atlas/dossiers/D-3107", "/atlas/search?q=D-3107", "/atlas/topics/paper-folds"]);
    for (const changed of [{ versionNumber: 1 }, { topicKey: "other" }, { accepted: true }])
      expect(await verifyPublicDossier({ ...input, ...changed })).toEqual({ status: "mismatch" });
    row.accepted = true;
    bump();
    expect(await verifyPublicDossier({ ...input, accepted: true })).toEqual(confirmed);
    shown.length = 0;
    bump();
    expect(await verifyPublicDossier({ ...input, accepted: true })).toEqual({ status: "missing" });
    expect((await lookupAtlas({ query: "origami" }, { source, dossiers })).dossier_leads).toEqual([]);
    expect(await (await read("https://askrigor.com/atlas/search?q=origami", { cache: "no-store", credentials: "omit",
      redirect: "error", headers: { accept: "text/html" } })).text()).not.toContain("D-3107");
  });
  it("does not let a checked dossier override a card's protection on a mixed topic", () => {
    const card = applyPersonClaims(personFinding({ publishedAt: "2026-11-01T09:00:00Z" }), { since: "2026-11-19T10:00:00Z",
      reading: undefined, removals: [], removedNames: [], now: new Date("2026-11-19T13:00:00Z") })!;
    expect(card.personClaims?.noindex).toBe(true);
    const topic = { key: "synthetic-topic", label: "Synthetic topic" };
    const body = renderAtlasTopic({ topic, sections: [{ id: "other", heading: "Other", findings: [card] }],
      connections: [] }, undefined, { section: html`<p>Checked dossier</p>`, anyChecked: true });
    expect(body.includes('<meta name="robots" content="noindex">')).toBe(true);
  });
  it("keeps review distinct from permission to index or reuse a claim about a living person", async () => {
    const { read, row, source, dossiers, shown, bump } = fixture();
    row.accepted = true;
    row.excludeFromSearch = true;
    row.payload.topic = { key: expected.topicKey, name: "Restricted topic label", other_names: ["Sensitive alias"], related: [] };
    const html = async (path: string) => (await read(expected.origin + path, { cache: "no-store", credentials: "omit",
      redirect: "error", headers: { accept: "text/html" } })).text();
    for (const page of ["/atlas/dossiers/D-3107", "/atlas/topics/paper-folds"]) {
      const body = await html(page);
      expect(body.includes("Checked by supervisors")).toBe(true);
      expect(body.includes('<meta name="robots" content="noindex">')).toBe(true);
      expect(body.includes("data-nosnippet")).toBe(true);
      expect(body).not.toContain("Restricted topic label");
      expect(body).not.toContain("Sensitive alias");
    }
    const safe = fixture().row;
    shown.push({ ...safe, publicNumber: "D-3106" });
    bump();
    const mixed = await html("/atlas/topics/paper-folds");
    expect(mixed.includes("<h1>Paper folds</h1>")).toBe(true);
    expect(mixed).not.toContain("Restricted topic label");
    expect(mixed).not.toContain("Sensitive alias");
    expect(await html("/atlas/search?q=Restricted")).not.toContain("D-3107");
    for (const flag of [true, undefined]) {
      row.excludeFromSearch = flag;
      expect((await lookupAtlas({ query: "D-3107" }, { source, dossiers })).dossier_leads).toEqual([]);
    }
  });
  it("makes no blanket claim about substantial savings and discloses no private route or value flag", async () => {
    for (const value of ["some", "substantial"]) {
      const { read, row } = fixture();
      row.payload = { ...publicDossierOf({ ...row.payload,
        value: { saves_work: value, confidence: "high", reason: "This compares the folds." },
        stamp: { saved_at: row.shownAt, askrigor_version: "1", not_checked: ["value_judgement"], privacy_reading: "pass" },
        origin: { surface: "synthetic-private-route" } }) };
      const body = await (await read(expected.origin + "/atlas/dossiers/D-3107", { cache: "no-store", credentials: "omit",
        redirect: "error", headers: { accept: "text/html" } })).text();
      expect(body.includes("how much work this saves a reader")).toBe(true);
      expect(body).not.toContain("saves a reader substantial work");
      expect(body).not.toContain("synthetic-private-route");
      expect(body).not.toContain("saves_work");
    }
  });
  it("withholds a link for a missing search entry or topic, redirects, and untrusted origins", async () => {
    const { read, requests } = fixture();
    for (const missing of ["/atlas/search", "/atlas/topics"]) {
      const fetch: typeof read = (url, init) => String(url).includes(missing)
        ? Promise.resolve(new Response("<p>Nothing shown</p>", { headers: { "content-type": "text/html" } })) : read(url, init);
      expect(await verifyPublicDossier({ ...expected, fetch })).toEqual({ status: "missing" });
    }
    expect(await verifyPublicDossier({ ...expected, fetch: async () => Response.redirect("https://example.org/") }))
      .toEqual({ status: "unavailable" });
    requests.length = 0;
    expect(await verifyPublicDossier({ ...expected, origin: "https://askrigor.com.example.org", fetch: read }))
      .toEqual({ status: "mismatch" });
    expect(requests).toHaveLength(0);
  });
  it("invalidates an in-flight search on a changed generation, with no fallback to a stale copy", async () => {
    const { dossiers, bump } = fixture();
    const lookup = dossiers.listShown;
    dossiers.listShown = async (q) => { bump(); return lookup(q); };
    await expect(searchPublicDossiers(dossiers, { query: atlasSearchQuery("origami").query!, limit: 1 }))
      .rejects.toThrow("PUBLIC_DOSSIERS_CHANGED");
  });
  it("does not read Atlas, frontier, generation, or fallback pages in an isolated evaluation", async () => {
    const { dossiers, source, read, requests } = fixture();
    const guard = vi.fn(() => { throw Error("unexpected read"); });
    const blocked = new Proxy(source, { get: guard });
    const results = await lookupAtlas({ query: "origami" },
      { source: blocked, dossiers: new Proxy(dossiers, { get: guard }), blind: true });
    expect(results.status).toBe("inaccessible");
    expect(results.research_receipt).toBeUndefined();
    expect(guard).not.toHaveBeenCalled();
    expect(await verifyPublicDossier({ ...expected, fetch: read, blind: true })).toEqual({ status: "isolated" });
    expect(requests).toEqual([]);
  });
});

const card = { cardNumber: 4136, cardSha256: "a".repeat(64) };
async function pairedFinding(keep = false) {
  const { read, requests, publications, source, dossiers, bump } = fixture();
  const [row] = await publications.publish({
    ...card, publishedAt: "2026-12-01T01:02:03Z", revive: false, ...(keep ? { keepNewUnshownFor: "Pending review" } : {}),
    findings: [{ state: "unreviewed", atlasNumber: null, heldBecause: null, findingNumber: 1,
      ...(keep ? {} : { shownBy: "automatic_showing" as const }),
      published: {
        schema: "askrigor.atlas-publication.v2", topic: { key: expected.topicKey, label: "Paper folds" },
        question: "Which folds last in a room with <10% humidity?", usual_answer: "Use a standard fold.",
        claim: "Pleats & triangles survived.", applies_to: "A dry room", certainty: "moderate",
        kind: "effect", subject: null, subject_type: null, direction: "benefit", numbers: null, searches: null,
        sources: ["11881188"], why_not_usual: "Lower humidity", what_would_change_it: "Results in humid rooms",
        verified_bases: ["full_text_audit"], saved_on: "2026-12-01", askrigor_version: "1.2.3",
      } }],
  });
  return { input: { ...card, findingNumber: 1, row: row!, origin: expected.origin, fetch: read }, requests, source, dossiers, publications, bump };
}

describe("paired finding readback", () => {
  it("shares the findings index across queries only until a paired withdrawal", async () => {
    const { input, source, publications, dossiers, bump } = await pairedFinding();
    const reads = vi.spyOn(source, "read");
    const search = (query: string) => input.fetch(expected.origin + "/atlas/search?q=" + query, {
      cache: "no-store", credentials: "omit", redirect: "error", headers: { accept: "text/html" },
    });
    const number = input.row.publicationNumber;
    const before = await search(number);
    expect(before.status).toBe(200);
    expect(await before.text()).toContain("/atlas/findings/" + number);
    expect(await (await search("triangles")).text()).toContain("/atlas/findings/" + number);
    expect(reads).toHaveBeenCalledTimes(1);
    await publications.withdraw({ reason: "card_set_aside", cardNumbers: [card.cardNumber],
      withdrawnAt: "2026-12-02T00:00:00Z" });
    bump();
    const after = await search(number);
    expect(after.status).toBe(200);
    expect(await after.text()).not.toContain("/atlas/findings/" + number);
    expect(reads).toHaveBeenCalledTimes(2);
    vi.spyOn(dossiers, "generation").mockRejectedValueOnce(new Error("unavailable"));
    expect((await search(number)).status).toBe(503);
    const list = dossiers.listShown;
    dossiers.listShown = async q => { bump(); return list(q); };
    expect((await search(number)).status).toBe(503);
  });

  it("never shares an in-flight load across generations or caches a late old reply", async () => {
    const cache = new AtlasSearchIndexCache({ ttlMs: 10000, maxBytes: 10000 });
    const old = { entries: [], bytes: 50 };
    const fresh = { entries: [], bytes: 25 };
    let finish!: (index: typeof old) => void;
    const prior = cache.get(() => new Promise(resolve => { finish = resolve; }), "old");
    const current = cache.get(async () => fresh, "new");
    finish(old);
    expect(await prior).toBe(old);
    expect(await current).toBe(fresh);
    expect(await cache.get(async () => old, "new")).toBe(fresh);
  });

  it("checks a released card independently of its dossier's review, sending only the public number", async () => {
    const { input, requests } = await pairedFinding();
    const route = "/atlas/findings/" + input.row.publicationNumber;
    expect(await verifyPublicFinding(input)).toEqual({ status: "verified", url: expected.origin + route });
    expect(requests).toEqual([route, "/atlas/search?q=" + input.row.publicationNumber]);
    const kept = await pairedFinding(true);
    expect(await verifyPublicFinding(kept.input)).toEqual({ status: "held" });
  });
  it("rejects the wrong card, digest, position, held, withdrawn or erased records before reading", async () => {
    const { input, requests } = await pairedFinding();
    const { row } = input;
    for (const change of [{ cardNumber: 4137 }, { cardSha256: "b".repeat(64) }, { findingNumber: 2 },
      { row: { ...row, publicationNumber: "P-1001?private" } }, { row: { ...row, state: "withdrawn" as const } },
      { row: { ...row, published: null } }, { origin: "https://example.org" }])
      expect(await verifyPublicFinding({ ...input, ...change })).toEqual({ status: "mismatch" });
    expect(await verifyPublicFinding({ ...input, row: { ...row, state: "held" } })).toEqual({ status: "held" });
    expect(await verifyPublicFinding({ ...input, blind: true })).toEqual({ status: "isolated" });
    expect(requests).toEqual([]);
  });
  it("matches the visible page and its search result separately and returns no URL on partial success", async () => {
    const { input } = await pairedFinding();
    for (const [path, old] of [
      ["/findings/", input.row.publicationNumber], ["/findings/", "Not checked by supervisors yet"],
      ["/findings/", "AskRigor 1.2.3"], ["/findings/", "Pleats &amp; triangles"], ["/findings/", "Which folds"],
      ["/findings/", "pubmed.ncbi.nlm.nih.gov/11881188/"], ["/findings/", "/atlas/topics/paper-folds"],
      ["/search", "Not checked by supervisors yet"], ["/search", "Pleats &amp; triangles"], ["/search", "Which folds"],
      ["/search", "/atlas/topics/paper-folds"],
    ] as const) {
      const fetch: typeof input.fetch = async (url, init) => {
        const response = await input.fetch(url, init);
        if (!String(url).includes(path)) return response;
        return new Response((await response.text()).replaceAll(old, "STALE"), { headers: response.headers });
      };
      expect(await verifyPublicFinding({ ...input, fetch })).toEqual({ status: "mismatch" });
    }
    for (const missing of ["/search", "/findings/"]) {
      const fetch: typeof input.fetch = (url, init) => String(url).includes(missing)
        ? Promise.resolve(new Response(null, { status: 404 })) : input.fetch(url, init);
      expect(await verifyPublicFinding({ ...input, fetch })).toEqual({ status: "missing" });
    }
  });
});

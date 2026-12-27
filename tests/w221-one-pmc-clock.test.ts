import { okEnvelope } from "@askrigor/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { acquireOpenFullText, FullTextBudget, fullTextSignal, type AcquireOpenFullTextRuntime } from "../packages/sources/src/index.js";
import { W221_CONFIG, W221_DOI, W221_PMCID, W221_TITLE, delay, stuck, w221Runtime } from "./helpers/w221-pmc-clock.js";

const input = { doi: W221_DOI, pmcid: W221_PMCID };
const clock = () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
afterEach(() => vi.useRealTimers());

describe("W221 four clock rows, early front-only release and late entry reserves", () => {
  it.each([
    { supplied: false, library: false, metadata: 8_000, pair: 17_000, after: 25_000, pdf: 25_000, end: 40_000 },
    { supplied: false, library: true, metadata: 8_000, pair: 9_000, after: 17_000, pdf: 17_000, end: 25_000 },
    { supplied: true, library: false, metadata: 5_000, pair: 15_000, after: 20_000, pdf: 34_000, end: 40_000 },
    { supplied: true, library: true, metadata: 5_000, pair: 9_000, after: 14_000, pdf: 22_000, end: 25_000 }
  ])("supplied=$supplied library=$library — reserved shares", async row => {
    clock();
    const budget = new FullTextBudget();
    const starts: Record<string, number> = {};
    const signals: AbortSignal[] = [];
    function began(name: string, signal = fullTextSignal()) { starts[name] = budget.elapsed; expect(signal, name).toBeDefined(); signals.push(signal!); }
    const runtime: AcquireOpenFullTextRuntime = {
      budget, searchEuropePmc: () => { began("lookup"); return stuck(); },
      fetchEuropePmcFullText: (_id, options) => { began("europe", options?.signal); return stuck(); },
      fetchNcbiPmcFullText: (_id, options) => { began("ncbi", options?.signal); return stuck(); },
      acquireUnpaywallFullText: async (_doi, _config, rt) => {
        if (rt?.metadataOnly) {
          began("up_metadata");
          await delay(row.library ? 3_000 - 1 : 4_000 - 1);
          return okEnvelope({ provider: "unpaywall", recordType: "unpaywall_full_text_acquisition", accessStatus: "metadata_only",
            returned: 0, pagination: { exhausted: true }, data: { requested_doi: W221_DOI, identity: { doi: W221_DOI, title: W221_TITLE },
              outcome: "possibly_useful_lead", discovery_status: "open", attempted_locations: [] } });
        }
        began("up_pdf"); return stuck();
      },
      candidateRuntime: { fetchDocument: () => { began("supplied"); return stuck(); } },
      ...(row.library ? { ownerLibrary: { access: "owner", fetchPdf: () => { began("library"); return stuck(); } } } : {})
    };
    const pending = acquireOpenFullText({ ...input, ...(row.supplied ? { candidate_urls: [{ url: "https://example.test/fixture.pdf" }] } : {}) }, W221_CONFIG, runtime);
    await vi.advanceTimersByTimeAsync(40_000);
    const result = await pending;
    expect(starts.lookup).toBe(0);
    expect(starts.europe).toBe(row.metadata);
    expect(starts.ncbi).toBe(row.metadata + 5_000);
    if (row.supplied) {
      expect(starts.up_metadata).toBe(row.after);
      expect(starts.supplied).toBe(row.after + (row.library ? 3_000 : 4_000) - 1);
    }
    expect(starts.up_pdf).toBe(row.pdf);
    if (row.library) expect(starts.library).toBe(row.end); else expect(starts.library).toBeUndefined();
    expect(signals.filter((_, i) => !row.supplied || i !== 3).every(s => s.aborted)).toBe(true);
    expect(result.data.discovery_attempts).toEqual(expect.arrayContaining([
      expect.objectContaining({ route: "europe_pmc", identifier: W221_PMCID, failure_kind: "timeout" }),
      expect.objectContaining({ route: "ncbi_pmc", identifier: W221_PMCID, failure_kind: "timeout" })
    ]));
    if (!row.library) expect(result.data.access_boundary).not.toMatch(/library/iu);
  });

  it("after a late entry, shortens PMC first rather than consume the downstream reserve", async () => {
    clock(); const budget = new FullTextBudget(); await vi.advanceTimersByTimeAsync(10_000);
    const times: number[] = [];
    const pending = acquireOpenFullText(input, W221_CONFIG, { budget,
      searchEuropePmc: () => stuck(), fetchEuropePmcFullText: () => { times.push(budget.elapsed); return stuck(); },
      fetchNcbiPmcFullText: () => { times.push(budget.elapsed); return stuck(); },
      acquireUnpaywallFullText: () => { times.push(budget.elapsed); return stuck(); } });
    await vi.advanceTimersByTimeAsync(30_000); await pending;
    expect(times).toEqual([18_000, 23_000, 25_000]);
  });

  it("early front-only releases the public share and an eligible library starts immediately", async () => {
    clock(); const budget = new FullTextBudget(); let libraryStart = -1;
    const rt = w221Runtime("europe_500_front", undefined, undefined, undefined, budget);
    const pending = acquireOpenFullText(input, W221_CONFIG, { ...rt,
      ownerLibrary: { access: "owner", fetchPdf: () => { libraryStart = budget.elapsed; return stuck(); } } });
    await vi.advanceTimersByTimeAsync(40_000); await pending;
    expect(libraryStart).toBe(5_000);
  });
});

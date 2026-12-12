/** Read an invented paper through the acquisition and continuation routes with local provider responses. */
import { okEnvelope } from "@askrigor/contracts";
import { vi } from "vitest";

import type { TableFactsPage } from "../../apps/research-mcp/src/actions/table-facts-delivery.js";
import { createOpenFullTextHandleStore } from "../../apps/research-mcp/src/actions/open-full-text-handle-store.js";
import { createOpenFullTextExecutor } from "../../apps/research-mcp/src/actions/open-full-text-route.js";
import { fetchEuropePmcFullText } from "../../packages/sources/src/europe-pmc-full-text.js";
import { acquireOpenFullText } from "../../packages/sources/src/open-full-text.js";

const DOI = "10.1234/table.facts";
const TITLE = "Synthetic table facts study";

export type Delivery = TableFactsPage["delivery"];

export interface Page {
  blocks: Array<{ block_id: string; segment_number: number; text: string }>;
  coverage_receipt: { document_handle: string; exhausted: boolean; source_content_sha256: string };
  table_facts?: TableFactsPage;
}

export type AcquireObserver = (page: Page, elapsedMs: number) => void;

export async function readJats(xml: string, tableFacts: boolean, onAcquire?: AcquireObserver): Promise<Page[]> {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(xml)));
  const envelope = await fetchEuropePmcFullText("PMC1234567");
  vi.unstubAllGlobals();
  const executor = createOpenFullTextExecutor({ store: createOpenFullTextHandleStore({ maxEntries: 8 }),
    tableFactsSwitchOn: () => true,
    acquire: (input, _config, injected) => acquireOpenFullText(input, undefined, { ...injected,
      fetchEuropePmcFullText: async () => envelope,
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
        pagination: { exhausted: true }, returned: 1, accessStatus: "complete",
        data: [{ source: "PMC", id: "PMC1234567", pmcid: "PMC1234567" }] }) as never }) });
  return readAll(executor, { pmcid: "PMC1234567" }, tableFacts, onAcquire);
}

export async function readHtml(html: string, tableFacts: boolean, onAcquire?: AcquireObserver): Promise<Page[]> {
  const executor = createOpenFullTextExecutor({ store: createOpenFullTextHandleStore({ maxEntries: 8 }),
    tableFactsSwitchOn: () => true,
    acquire: (input, config, injected) => acquireOpenFullText(input, config, { ...injected,
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
        pagination: { exhausted: true }, returned: 1, accessStatus: "complete", data: [{ source: "MED", id: "9990003",
          pmid: "9990003", doi: DOI, title: TITLE, authors: ["Fixtureauthor A"], year: "2026" }] }) as never,
      unpaywallRuntime: { resolve: async () => okEnvelope({ provider: "unpaywall",
        recordType: "open_access_location_resolution", accessStatus: "metadata_only", returned: 1,
        pagination: { exhausted: true }, data: { doi: DOI, title: TITLE, is_oa: false, oa_status: "closed",
          full_text_lead_status: "no_open_location_found", oa_locations: [] } }) } as never,
      candidateRuntime: { fetchDocument: async (url: string) => ({ finalUrl: url, contentType: "text/html",
        bytes: new TextEncoder().encode(html) }) } }) });
  return readAll(executor, { doi: DOI, candidate_urls: [{ url: "https://journal.example.org/articles/synthetic" }] },
    tableFacts, onAcquire);
}

async function readAll(executor: ReturnType<typeof createOpenFullTextExecutor>, input: Record<string, unknown>,
  tableFacts: boolean, onAcquire?: AcquireObserver): Promise<Page[]> {
  const started = performance.now();
  const first = await executor.acquire(input as never, tableFacts ? { tableFacts: true } : undefined) as unknown as Page;
  onAcquire?.(first, performance.now() - started);
  const pages = [first];
  while (!pages[pages.length - 1]!.coverage_receipt.exhausted) {
    pages.push(await executor.continue({ document_handle: first.coverage_receipt.document_handle }) as unknown as Page);
  }
  return pages;
}

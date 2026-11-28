import { AsyncLocalStorage } from "node:async_hooks";
import type { ResearchErrorLogSource } from "@askrigor/evidence-repository";
import { withUpstreamRequestObserver } from "@askrigor/sources";

const searchDestinations = new Map<string, ResearchErrorLogSource>([
  ["https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi", "pubmed"],
  ["https://www.ebi.ac.uk/europepmc/webservices/rest/search", "europe_pmc"],
  ["https://clinicaltrials.gov/api/v2/studies", "clinicaltrials_gov"],
  ["https://api.crossref.org/works", "crossref"],
  ["https://api.openalex.org/works", "openalex"],
]);
const searchAttempts = new AsyncLocalStorage<Set<ResearchErrorLogSource>>();

export function observeSearchAttempts<T>(attempts: Set<ResearchErrorLogSource>, dispatch: () => T): T {
  return searchAttempts.run(attempts, () => withUpstreamRequestObserver((endpoint) => {
    const source = searchDestinations.get(endpoint);
    if (source !== undefined) attempts.add(source);
  }, dispatch));
}

export function noteSearchAttempt(source: "atlas" | "reddit"): void {
  searchAttempts.getStore()?.add(source);
}

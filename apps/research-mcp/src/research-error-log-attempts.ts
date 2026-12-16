import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { AsyncLocalStorage } from "node:async_hooks";
import type { ResearchErrorLogSource } from "@askrigor/evidence-repository";
import { documentDeclaredDoi, withUpstreamRequestObserver, type AuditableDocumentIndex } from "@askrigor/sources";

const searchDestinations = new Map<string, ResearchErrorLogSource>([
  ["https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi", "pubmed"],
  ["https://www.ebi.ac.uk/europepmc/webservices/rest/search", "europe_pmc"],
  ["https://clinicaltrials.gov/api/v2/studies", "clinicaltrials_gov"],
  ["https://api.crossref.org/works", "crossref"],
  ["https://api.openalex.org/works", "openalex"],
]);
type ToolSignInRefusal = { summary: string; scopeMissing: boolean; expiredMinutes?: number };

export interface SearchDiagnostics {
  attemptedSources: Set<ResearchErrorLogSource>;
  crossrefStatus?: number;
  pubmedFallbackStatus?: number | "unknown";
  fullTextDeclaredDoi?: string;
  signInRefusal?: ToolSignInRefusal;
  textOnlyFailure?: { code: string; text: string };
  handlerFinished?: (result: unknown) => void;
}
const searchDiagnostics = new AsyncLocalStorage<SearchDiagnostics>();

export function observeSearchAttempts<T>(diagnostics: SearchDiagnostics, dispatch: () => T): T {
  return searchDiagnostics.run(diagnostics, () => withUpstreamRequestObserver((endpoint) => {
    const source = searchDestinations.get(endpoint);
    if (source !== undefined) diagnostics.attemptedSources.add(source);
  }, dispatch));
}

export function noteSearchAttempt(source: "atlas" | "reddit"): void {
  searchDiagnostics.getStore()?.attemptedSources.add(source);
}

export function noteCrossrefSearchStatus(status: number): void {
  const diagnostics = searchDiagnostics.getStore();
  if (diagnostics !== undefined) diagnostics.crossrefStatus = status;
}

export function notePubmedFallbackFailure(status: number | "unknown"): void {
  const diagnostics = searchDiagnostics.getStore();
  if (diagnostics !== undefined) diagnostics.pubmedFallbackStatus = status;
}

export function noteAdmittedDocument(index: AuditableDocumentIndex): void {
  const diagnostics = searchDiagnostics.getStore();
  if (diagnostics !== undefined) diagnostics.fullTextDeclaredDoi = documentDeclaredDoi(index);
}

/** Only match the returned error's summary. The SDK can clone the result before dispatching it to the transport. */
export function noteToolSignInRefusal(refusal: ToolSignInRefusal): void {
  const diagnostics = searchDiagnostics.getStore();
  if (diagnostics !== undefined) diagnostics.signInRefusal = refusal;
}

/** Preserve the code of a server-issued text-only error without changing the public reply. */
export function textOnlyToolFailure(code: string, text: string): CallToolResult {
  const diagnostics = searchDiagnostics.getStore();
  if (diagnostics) diagnostics.textOnlyFailure = { code, text };
  return { content: [{ type: "text", text }], isError: true };
}

/** The SDK drops a handler's eventual result after its transport closes. Observe it before that boundary. */
export function withObservedToolResult<Args extends unknown[], Result>(
  execute: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  return (...args) => {
    const finished = searchDiagnostics.getStore()?.handlerFinished;
    const work = execute(...args);
    if (!finished) return work;
    return work.then((result) => {
      finished(result);
      return result;
    }, (error: unknown) => {
      finished({ isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }] });
      throw error;
    });
  };
}

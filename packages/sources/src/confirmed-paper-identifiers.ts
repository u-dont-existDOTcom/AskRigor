import { AsyncLocalStorage } from "node:async_hooks";

export interface ConfirmedPaperIdentifiers {
  pmid?: string;
  pmcid?: string;
  doi?: string;
}

const observer = new AsyncLocalStorage<(identifiers: ConfirmedPaperIdentifiers) => void>();

/** Observe identifiers from exact provider matches without adding diagnostics to the result. */
export function withConfirmedPaperIdentifiersObserver<T>(
  observe: (identifiers: ConfirmedPaperIdentifiers) => void, run: () => T,
): T {
  return observer.run(observe, run);
}

export function noteConfirmedPaperIdentifiers(identifiers: ConfirmedPaperIdentifiers): void {
  try { observer.getStore()?.(identifiers); } catch { /* Diagnostics must leave acquisition unchanged. */ }
}

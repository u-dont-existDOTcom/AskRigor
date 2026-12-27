import { AsyncLocalStorage } from "node:async_hooks";

// The MCP client's (in particular ChatGPT's) own deadline is unknown. These
// are server targets, not guarantees about network delivery or synchronous CPU.
export const FULL_TEXT_REPLY_MS = 45_000;
export const FULL_TEXT_RETRIEVAL_MS = 40_000;
export const FULL_TEXT_BEFORE_LIBRARY_MS = 25_000;
export const FULL_TEXT_PAGE_MS = 44_000;
export const FULL_TEXT_PDF_MIN_MS = 8_000;

const scope = new AsyncLocalStorage<AbortSignal>();
const request = new AsyncLocalStorage<{ started: number; signal: AbortSignal }>();
export function withFullTextRequest<T>(started: number, signal: AbortSignal, work: () => T): T {
  return request.run({ started, signal }, work);
}
export function fullTextReplyRemaining(): number | undefined {
  const current = request.getStore();
  return current === undefined ? undefined : Math.max(0, FULL_TEXT_REPLY_MS - (performance.now() - current.started));
}
export function fullTextSignal(): AbortSignal | undefined { return scope.getStore(); }

export class FullTextBudget {
  readonly started = request.getStore()?.started ?? performance.now();
  readonly clientSignal?: AbortSignal;
  activePdf = 0;
  private readonly records: Array<{ label: string; elapsed: number }> = [];
  private readonly expired = new Set<string>();
  private readonly skipped = new Set<string>();
  timedOut = false;
  fileNotRead = false;
  pageNotDelivered = false;
  acquisitionStarted = false;
  constructor(signal?: AbortSignal) {
    const http = request.getStore()?.signal;
    this.clientSignal = signal === undefined ? http : http === undefined ? signal : AbortSignal.any([http, signal]);
  }
  get elapsed(): number { return performance.now() - this.started; }
  get disconnected(): boolean { return this.clientSignal?.aborted === true; }
  skip(label: string): void { if (label) this.skipped.add(label); }
  notStarted(label: string): boolean { return this.skipped.has(label); }
  /** A route share ending is not always an unfinished search (e.g. the other PMC service resolved it). */
  unfinished(except: readonly string[] = []): boolean {
    return this.pageNotDelivered || this.fileNotRead ||
      [...this.expired, ...this.skipped].some(label => !except.includes(label));
  }
  async run<T>(label: string, until: number, work: () => Promise<T>, cancellation?: AbortSignal, acceptLate?: (value: T) => boolean): Promise<T> {
    const start = this.elapsed;
    if (start >= until || this.disconnected) {
      this.timedOut = true;
      this.skip(label);
      throw new DOMException("Full-text time budget ended", "TimeoutError");
    }
    this.skipped.delete(label);
    const controller = new AbortController();
    const signals = [controller.signal, this.clientSignal, cancellation].filter((s): s is AbortSignal => s !== undefined);
    const signal = AbortSignal.any(signals);
    const timer = setTimeout(() => controller.abort(new DOMException("Full-text time budget ended", "TimeoutError")), until - start);
    let abort = () => {};
    const stopped = new Promise<never>((_, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
    });
    try {
      const value = await Promise.race([stopped, scope.run(signal, async () => { signal.throwIfAborted(); return work(); })]);
      // A synchronous extraction can finish just after its route timer was due,
      // before the event loop could fire it. Keep text already in hand, never
      // late metadata, unfinished work, or a result past the first-page limit.
      if (this.elapsed >= until && !(this.elapsed < FULL_TEXT_PAGE_MS && !signal.aborted && acceptLate?.(value))) {
        throw new DOMException("Full-text time budget ended", "TimeoutError");
      }
      return value;
    } catch (error) {
      if (controller.signal.aborted || this.disconnected || this.elapsed >= until) {
        this.timedOut = true;
        if (label) this.expired.add(label);
        if (this.activePdf > 0) this.fileNotRead = true;
      }
      throw error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      if (label) this.records.push({ label, elapsed: Math.round(this.elapsed - start) });
    }
  }
  checkPdf(): void {
    if (this.elapsed > FULL_TEXT_REPLY_MS - FULL_TEXT_PDF_MIN_MS || fullTextSignal()?.aborted) {
      this.fileNotRead = true;
      this.timedOut = true;
      throw new DOMException("A file was found but was not read in time", "TimeoutError");
    }
  }
  describe(): string {
    const names: Record<string, string> = { "Europe PMC metadata": "metadata", "Unpaywall PDFs": "Unpaywall" };
    const times = this.records.map(({ label, elapsed }) => (names[label] ?? label) + (names[label] !== undefined || label === "PMC" ? " " : ": ") + elapsed / 1000 + " s");
    return [times.length ? "Route times: " + times.join("; ") + "." : "",
      this.skipped.size ? "Not started: " + [...this.skipped].join(", ") + "." : "",
      this.fileNotRead ? "A file was found but was not read in time." : ""].filter(Boolean).join(" ");
  }
}

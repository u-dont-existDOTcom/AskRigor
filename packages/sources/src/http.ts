import { AsyncLocalStorage } from "node:async_hooks";
import { lookup } from "node:dns/promises";
import type { IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";

export const ALLOWED_UPSTREAM_HOSTS = new Set([
  "eutils.ncbi.nlm.nih.gov",
  "www.ebi.ac.uk",
  "europepmc.org",
  "clinicaltrials.gov",
  "api.crossref.org",
  "rep-api.forrt.org",
  "www.googleapis.com",
  "generativelanguage.googleapis.com",
  "api.unpaywall.org",
  // Owner answer 283a (9 Nov 2026): OpenAlex's works search, the free all-journal index.
  "api.openalex.org",
  // Only Reddit's public embed endpoint, to check a cited thread's subreddit and title.
  "www.reddit.com",
]);

const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_RETRIES = 4;
const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
const MAX_DISCOVERED_DOCUMENT_BYTES = 30 * 1024 * 1024;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

import { fullTextSignal } from "./full-text-budget.js";

const requestObserver = new AsyncLocalStorage<(endpoint: string) => void>();

/** Observe the destination of a request after local checks and immediately before dispatch. */
export function withUpstreamRequestObserver<T>(observe: (endpoint: string) => void, run: () => T): T {
  return requestObserver.run(observe, run);
}

export function isTransientTransportError(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError" ||
    (error instanceof TypeError && /fetch failed|terminated|socket/iu.test(error.message)));
}

export class UpstreamHttpError extends Error {
  public readonly status: number;
  public readonly reason: string | undefined;
  // The provider's own error message as it wrote it (Google's error.message): unbounded
  // provider text, which a caller bounds before passing it on.
  public readonly providerMessage: string | undefined;

  constructor(status: number, reason?: string, providerMessage?: string) {
    super(`Upstream request failed with status ${status}`);
    this.status = status;
    this.reason = reason;
    this.providerMessage = providerMessage;
  }
}

export class DiscoveredDocumentError extends Error {
  constructor(
    readonly code: "transport" | "destination" | "redirect_limit" | "byte_limit" | "unsupported_content" | "undecodable_body" | "invalid_url" | "invalid_response",
    message: string,
    readonly failureKind?: "timeout" | "network"
  ) {
    super(message);
    this.name = "DiscoveredDocumentError";
  }
}

/** Preserve the response status, or the kind of a genuine transport failure. */
export function upstreamFailureDetails(error: unknown): { http_status?: number; failure_kind?: "timeout" | "network" } {
  if (error instanceof UpstreamHttpError) return { http_status: error.status };
  if (error instanceof DiscoveredDocumentError && error.code === "transport") {
    return { failure_kind: error.failureKind ?? "network" };
  }
  if (isTransientTransportError(error)) {
    return { failure_kind: error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
      ? "timeout" : "network" };
  }
  return {};
}

export interface UpstreamFetchOptions
  extends Omit<RequestInit, "redirect" | "signal"> {
  timeoutMs?: number;
  /** Optional caller cancellation in addition to the existing total timeout. */
  signal?: AbortSignal;
  maxRetries?: 0;
  /** Runs before every attempt, retries included; a rate limiter can wait here. */
  beforeAttempt?: () => void | Promise<void>;
}

const validateUpstreamUrl = (value: string): URL => {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid upstream URL");
  }

  if (url.protocol !== "https:") {
    throw new Error("Upstream URL must use HTTPS");
  }

  if (!ALLOWED_UPSTREAM_HOSTS.has(url.hostname)) {
    throw new Error("Upstream host is not allowlisted");
  }

  if (url.username || url.password) {
    throw new Error("Upstream URL must not include credentials");
  }

  return url;
};

const retryDelay = (retry: number): number => Math.min(250 * 2 ** retry, 4_000);

const sleep = (milliseconds: number, signal: AbortSignal): Promise<void> => {
  if (signal.aborted) {
    return Promise.reject(signal.reason);
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);

    signal.addEventListener("abort", onAbort, { once: true });
  });
};

const responseText = async (response: Response): Promise<string> => {
  const contentLength = response.headers.get("content-length");
  const declaredLength = contentLength === null ? Number.NaN : Number(contentLength);

  if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
    throw new Error("Upstream response exceeds 10 MB limit");
  }

  const reader = response.body?.getReader();

  if (!reader) {
    return "";
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error("Upstream response exceeds 10 MB limit");
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(body);
};

const isPerDayQuotaInfo = (detail: unknown): boolean => {
  if (typeof detail !== "object" || detail === null) return false;
  const metadata = (detail as Record<string, unknown>).metadata;
  if (typeof metadata !== "object" || metadata === null) return false;
  const limit = (metadata as Record<string, unknown>).quota_limit;
  return typeof limit === "string" && /PerDay/u.test(limit);
};

const providerErrorReason = (body: string): string | undefined => {
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const error = (parsed as Record<string, unknown>).error;
    if (typeof error !== "object" || error === null) return undefined;
    const record = error as Record<string, unknown>;
    // Google reports a per-day quota (e.g. YouTube's search.list calls per
    // day) as a 429 "rateLimitExceeded"; only the ErrorInfo names the limit.
    if (Array.isArray(record.details) && record.details.some(isPerDayQuotaInfo)) return "dailyLimitExceeded";
    const direct = record.reason;
    if (typeof direct === "string" && direct.length <= 100) return direct;
    const errors = record.errors;
    if (!Array.isArray(errors) || errors.length === 0) return undefined;
    const reason = errors[0] && typeof errors[0] === "object" && errors[0] !== null
      ? (errors[0] as Record<string, unknown>).reason
      : undefined;
    return typeof reason === "string" && reason.length <= 100 ? reason : undefined;
  } catch {
    return undefined;
  }
};

// A Gemini error can come as a one-element array (the scout's 402 fixture of 2026-10-06).
const providerErrorMessage = (body: string): string | undefined => {
  try {
    const parsed: unknown = JSON.parse(body);
    const wrapper: unknown = Array.isArray(parsed) ? parsed[0] : parsed;
    if (typeof wrapper !== "object" || wrapper === null) return undefined;
    const error = (wrapper as Record<string, unknown>).error;
    if (typeof error !== "object" || error === null) return undefined;
    const message = (error as Record<string, unknown>).message;
    return typeof message === "string" ? message : undefined;
  } catch {
    return undefined;
  }
};

export const fetchText = async (
  url: string,
  { timeoutMs, maxRetries, beforeAttempt, signal: callerSignal, ...init }: UpstreamFetchOptions = {},
): Promise<string> => {
  const upstreamUrl = validateUpstreamUrl(url);
  const localSignal = AbortSignal.timeout(timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const signal = AbortSignal.any([localSignal, ...[callerSignal, fullTextSignal()].filter((s): s is AbortSignal => s !== undefined)]);
  const retryLimit = maxRetries === 0 ? 0 : MAX_RETRIES;

  for (let retry = 0; retry <= retryLimit; retry += 1) {
    signal.throwIfAborted();
    if (beforeAttempt !== undefined) await withAbortSignal(Promise.resolve(beforeAttempt()), signal);
    signal.throwIfAborted();
    if (!signal.aborted) {
      try { requestObserver.getStore()?.(upstreamUrl.origin + upstreamUrl.pathname); }
      catch { /* Diagnostics can't prevent dispatch. */ }
    }
    const response = await fetch(upstreamUrl, {
      ...init,
      redirect: "error",
      signal,
    });

    if (RETRYABLE_STATUSES.has(response.status) && retry < retryLimit) {
      await response.body?.cancel();
      await sleep(retryDelay(retry), signal);
      continue;
    }

    if (!response.ok) {
      let reason: string | undefined;
      let message: string | undefined;
      try {
        const body = await responseText(response);
        reason = providerErrorReason(body);
        message = providerErrorMessage(body);
      } catch {
        await response.body?.cancel();
      }
      throw new UpstreamHttpError(response.status, reason, message);
    }

    return responseText(response);
  }

  throw new Error("Upstream request exhausted retries");
};

export const fetchJson = async <T = unknown>(
  url: string,
  options?: UpstreamFetchOptions,
): Promise<T> => {
  const text = await fetchText(url, options);

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Invalid upstream JSON response");
  }
};

export interface DiscoveredDocumentFetchRuntime {
  signal?: AbortSignal;
  resolveAddresses?: (hostname: string) => Promise<readonly string[]>;
  requestDocument?: (
    url: URL,
    vettedAddresses: readonly string[],
    options: { timeoutMs: number; maximumBytes: number; signal?: AbortSignal; userAgent?: string }
  ) => Promise<DiscoveredDocumentHttpResponse>;
  /** Test-only compatibility hook. Production uses the DNS-pinned HTTPS requester. */
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
  maximumBytes?: number;
  maximumRedirects?: number;
  userAgent?: string;
  beforeRequest?: (url: URL) => void | Promise<void>;
}

export interface DiscoveredDocumentHttpResponse {
  status: number;
  headers: Headers;
  bytes: Uint8Array;
}

export interface FetchedDiscoveredDocument {
  finalUrl: string;
  contentType?: string;
  contentLength: number;
  redirects: string[];
  bytes: Uint8Array;
}

/**
 * Fetches a public document URL discovered by a provider or supplied as a
 * candidate. Every redirect is rechecked and private/reserved destinations are
 * rejected before a request is sent.
 */
export async function fetchDiscoveredDocument(
  value: string,
  runtime: DiscoveredDocumentFetchRuntime = {}
): Promise<FetchedDiscoveredDocument> {
  const parentSignal = fullTextSignal();
  if (parentSignal !== undefined) runtime = { ...runtime, signal: runtime.signal === undefined ? parentSignal : AbortSignal.any([runtime.signal, parentSignal]) };
  const resolver = runtime.resolveAddresses ?? defaultResolveAddresses;
  const maximumBytes = boundedPositiveInteger(
    runtime.maximumBytes ?? MAX_DISCOVERED_DOCUMENT_BYTES,
    "document byte limit"
  );
  const maximumRedirects = boundedNonnegativeInteger(
    runtime.maximumRedirects ?? 5,
    "redirect limit"
  );
  const timeoutMs = boundedPositiveInteger(
    runtime.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    "document timeout"
  );
  const redirects: string[] = [];
  let current = validateDiscoveredDocumentUrl(value);

  for (let redirect = 0; redirect <= maximumRedirects; redirect += 1) {
    let response: DiscoveredDocumentHttpResponse;
    try {
      runtime.signal?.throwIfAborted();
      if (parentSignal !== undefined && (current.hostname === "pmc.ncbi.nlm.nih.gov" ||
          ["www.ncbi.nlm.nih.gov", "ncbi.nlm.nih.gov"].includes(current.hostname) && /^\/pmc\//u.test(current.pathname))) {
        throw new DiscoveredDocumentError("destination", "Read the PubMed Central page in the client, not the server.");
      }
      const vettedAddresses = await withAbortSignal(publicDestinationAddresses(current, resolver), runtime.signal);
      await withAbortSignal(Promise.resolve(runtime.beforeRequest?.(current)), runtime.signal);
      runtime.signal?.throwIfAborted();
      response = runtime.fetch === undefined
        ? await (runtime.requestDocument ?? requestPinnedDocument)(
          current, vettedAddresses, { timeoutMs, maximumBytes, signal: runtime.signal, userAgent: runtime.userAgent }
        )
        : await requestWithInjectedFetch(runtime.fetch, current, timeoutMs, maximumBytes, runtime.signal, runtime.userAgent);
    } catch (error) {
      if (error instanceof DiscoveredDocumentError || error instanceof UpstreamHttpError) throw error;
      throw new DiscoveredDocumentError("transport", "Discovered document transport failed",
        error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network");
    }
    if (response.bytes.byteLength > maximumBytes) {
      throw new DiscoveredDocumentError("byte_limit", "Discovered document exceeds byte limit");
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (redirect === maximumRedirects) {
        throw new DiscoveredDocumentError("redirect_limit", "Discovered document exceeded redirect limit");
      }
      const location = response.headers.get("location");
      if (location === null) {
        throw new DiscoveredDocumentError("invalid_response", "Discovered document redirect omitted location");
      }
      try {
        current = validateDiscoveredDocumentUrl(new URL(location, current).toString());
      } catch (error) {
        if (error instanceof DiscoveredDocumentError) throw error;
        throw new DiscoveredDocumentError("invalid_url", "Discovered document redirect URL was invalid");
      }
      redirects.push(current.toString());
      continue;
    }
    if (response.status < 200 || response.status >= 300) {
      throw new UpstreamHttpError(response.status);
    }
    return {
      finalUrl: current.toString(),
      ...(response.headers.get("content-type") === null
        ? {}
        : { contentType: response.headers.get("content-type")! }),
      contentLength: response.bytes.byteLength,
      redirects,
      bytes: response.bytes
    };
  }
  throw new DiscoveredDocumentError("invalid_response", "Discovered document retrieval failed");
}

/** Includes DNS resolution in a caller's overall deadline. */
async function withAbortSignal<T>(pending: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal === undefined) return pending;
  let onAbort: () => void = () => undefined;
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
  });
  try { return await Promise.race([pending, aborted]); }
  finally { signal.removeEventListener("abort", onAbort); }
}

/** Same DNS-pinned, redirect-rechecked, bounded transport for public candidates. */
export async function fetchCandidateDocument(
  value: string,
  runtime: DiscoveredDocumentFetchRuntime = {}
): Promise<FetchedDiscoveredDocument> {
  return fetchDiscoveredDocument(value, runtime);
}

async function requestWithInjectedFetch(
  fetcher: typeof globalThis.fetch,
  url: URL,
  timeoutMs: number,
  maximumBytes: number,
  signal?: AbortSignal,
  userAgent?: string
): Promise<DiscoveredDocumentHttpResponse> {
  const response = await fetcher(url, {
    method: "GET",
    headers: {
      Accept: "application/pdf,text/html,application/xhtml+xml,text/plain,application/octet-stream;q=0.8",
      ...(userAgent === undefined ? {} : { "User-Agent": userAgent })
    },
    redirect: "manual",
    signal: signal === undefined ? AbortSignal.timeout(timeoutMs) : AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
  });
  const shouldRead = response.status >= 200 && response.status < 300;
  const bytes = shouldRead
    ? await responseBytes(response, maximumBytes)
    : new Uint8Array();
  if (!shouldRead) await response.body?.cancel();
  return { status: response.status, headers: response.headers, bytes };
}

async function requestPinnedDocument(
  url: URL,
  vettedAddresses: readonly string[],
  options: { timeoutMs: number; maximumBytes: number; signal?: AbortSignal; userAgent?: string }
): Promise<DiscoveredDocumentHttpResponse> {
  let lastError: unknown;
  for (const address of vettedAddresses) {
    try {
      return await requestPinnedAddress(url, address, options);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("No vetted document address was available");
}

function requestPinnedAddress(
  url: URL,
  address: string,
  options: { timeoutMs: number; maximumBytes: number; signal?: AbortSignal; userAgent?: string }
): Promise<DiscoveredDocumentHttpResponse> {
  const originalHostname = url.hostname.replace(/^\[|\]$/gu, "");
  return new Promise((resolve, reject) => {
    const request = httpsRequest({
      protocol: "https:",
      hostname: address,
      port: 443,
      method: "GET",
      path: `${url.pathname}${url.search}`,
      headers: {
        Accept: "application/pdf,text/html,application/xhtml+xml,text/plain,application/octet-stream;q=0.8",
        ...(options.userAgent === undefined ? {} : { "User-Agent": options.userAgent }),
        Host: url.host
      },
      ...(isIP(originalHostname) === 0 ? { servername: originalHostname } : {}),
      rejectUnauthorized: true,
      signal: options.signal === undefined ? AbortSignal.timeout(options.timeoutMs) : AbortSignal.any([options.signal, AbortSignal.timeout(options.timeoutMs)])
    }, (response) => {
      void (async () => {
        const status = response.statusCode ?? 0;
        const headers = headersFromIncoming(response);
        const bytes = status >= 200 && status < 300
          ? await incomingResponseBytes(response, options.maximumBytes)
          : new Uint8Array();
        if (status < 200 || status >= 300) response.resume();
        resolve({ status, headers, bytes });
      })().catch(reject);
    });
    request.once("error", reject);
    request.end();
  });
}

function headersFromIncoming(response: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(response.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(name, item);
    } else {
      headers.set(name, value);
    }
  }
  return headers;
}

async function incomingResponseBytes(
  response: IncomingMessage,
  maximumBytes: number
): Promise<Uint8Array> {
  const rawLength = response.headers["content-length"];
  const declared = Number(Array.isArray(rawLength) ? rawLength[0] : rawLength);
  if (Number.isFinite(declared) && declared > maximumBytes) {
    response.destroy();
    throw new DiscoveredDocumentError("byte_limit", "Discovered document exceeds byte limit");
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const rawChunk of response) {
    const chunk = typeof rawChunk === "string"
      ? new TextEncoder().encode(rawChunk)
      : new Uint8Array(rawChunk);
    total += chunk.byteLength;
    if (total > maximumBytes) {
      response.destroy();
      throw new DiscoveredDocumentError("byte_limit", "Discovered document exceeds byte limit");
    }
    chunks.push(chunk);
  }
  return joinByteChunks(chunks, total);
}

function validateDiscoveredDocumentUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new DiscoveredDocumentError("invalid_url", "Discovered document URL was invalid");
  }
  if (url.protocol !== "https:") {
    throw new DiscoveredDocumentError("invalid_url", "Discovered document URL must use HTTPS");
  }
  if (url.username || url.password || url.port.length > 0) {
    throw new DiscoveredDocumentError("invalid_url", "Discovered document URL cannot contain credentials or a custom port");
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/u, "");
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.length === 0
  ) {
    throw new DiscoveredDocumentError("destination", "Discovered document destination was not public");
  }
  return url;
}

async function publicDestinationAddresses(
  url: URL,
  resolver: (hostname: string) => Promise<readonly string[]>
): Promise<readonly string[]> {
  const hostname = url.hostname.replace(/^\[|\]$/gu, "");
  const addresses = isIP(hostname) === 0 ? await resolver(hostname) : [hostname];
  if (addresses.length === 0 || addresses.some((address) => !isPublicIp(address))) {
    throw new DiscoveredDocumentError("destination", "Discovered document destination resolved outside the public internet");
  }
  return addresses;
}

async function defaultResolveAddresses(hostname: string): Promise<readonly string[]> {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map(({ address }) => address);
}

function isPublicIp(address: string): boolean {
  if (isIP(address) === 4) {
    const parts = address.split(".").map(Number);
    const [a = 0, b = 0, c = 0] = parts;
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && c === 0) ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113)
    );
  }
  if (isIP(address) === 6) {
    const raw = address.toLowerCase();
    if (raw.startsWith("::ffff:")) {
      return isPublicIp(raw.slice("::ffff:".length));
    }
    const normalized = new URL(`https://[${address}]/`).hostname.slice(1, -1);
    // Only global unicast; exclude documentation, transition and special-use
    // ranges too. Compression/leading zeroes cannot evade these checks.
    const [first = "", second = "0"] = normalized.split(":");
    return !(
      !/^[23][0-9a-f]{3}$/u.test(first) ||
      (first === "2001" && parseInt(second, 16) < 0x200) ||
      normalized.startsWith("2001:db8:") || first === "2002" ||
      first === "3ffe" || first === "3fff"
    );
  }
  return false;
}

async function responseBytes(
  response: Response,
  maximumBytes: number
): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maximumBytes) {
    await response.body?.cancel();
    throw new DiscoveredDocumentError("byte_limit", "Discovered document exceeds byte limit");
  }
  const reader = response.body?.getReader();
  if (reader === undefined) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maximumBytes) {
        await reader.cancel();
        throw new DiscoveredDocumentError("byte_limit", "Discovered document exceeds byte limit");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return joinByteChunks(chunks, total);
}

function joinByteChunks(chunks: readonly Uint8Array[], total: number): Uint8Array {
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function boundedPositiveInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Invalid ${label}`);
  return value;
}

function boundedNonnegativeInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid ${label}`);
  return value;
}

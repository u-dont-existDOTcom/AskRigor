import { canonicalDoiSchema } from "@askrigor/contracts";
import {
  RESEARCH_ERROR_LOG_FAILURE_REASONS, RESEARCH_ERROR_LOG_SOURCES,
  type ResearchErrorLogApp, type ResearchErrorLogEntry, type ResearchErrorLogFailureReason,
  type ResearchErrorLogKind, type ResearchErrorLogShape,
  type ResearchErrorLogSource, type ResearchPaperIdentifier,
} from "@askrigor/evidence-repository";
import { ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import {
  doiFromInput, failedPrimaryRoutes, hasFailedFullTextAcquisition, normalizeDoiIdentifier,
} from "@askrigor/sources";
import { z } from "zod";
import { containsSecretLikeData, screenPrivateText } from "./lessons/privacy-screen.js";

const SLOW_MS = 10_000;
/** Only these fields have a known search destination that cannot use YouTube. */
const searchFields: Readonly<Record<string, string>> = {
  search_pubmed: "query",
  search_europe_pmc: "query",
  search_clinical_trials: "query",
  resolve_doi: "doi_or_citation",
  search_reddit_threads: "query",
  search_research_frontiers: "query",
};
const providerForSearch: Readonly<Record<string, ResearchErrorLogSource>> = {
  search_pubmed: "pubmed",
  search_europe_pmc: "europe_pmc",
  search_clinical_trials: "clinicaltrials_gov",
  resolve_doi: "crossref",
  search_reddit_threads: "reddit",
  search_research_frontiers: "atlas",
};
const numericSearchFilters = new Map<string, string>([
  ["search_pubmed", "page_size"],
  ["search_europe_pmc", "page_size"],
  ["search_clinical_trials", "page_size"],
  ["search_youtube", "page_size"],
  ["search_research_frontiers", "limit"],
]);
const authorizationCodes: ReadonlySet<unknown> = new Set([
  "authorization_required", "insufficient_scope", "research_access_required", "research_access_revoked",
  "dev_account_required", "free_contributor_required", "research_use_notice_required",
  "paid_private_entitlement_required", "reviewer_required", "not_authorized",
  "AUTHORIZATION_REQUIRED", "RESEARCH_ACCESS_REQUIRED", "PAID_PRIVATE_ENTITLEMENT_REQUIRED",
  "crossref_access_denied",
]);
const validationCodes: ReadonlySet<unknown> = new Set([
  "invalid_input", "invalid_arguments", "validation_error", "invalid_request", "invalid_protocol", "invalid_page",
  "bad_request", "invalid_later_inputs", "crossref_input_invalid", "crossref_identifier_invalid",
  // search_youtube's candidate_list (owner answer 456 1a) in a form AskRigor doesn't read, or with search-only inputs.
  "candidate_list_invalid",
]);
const auditDiagnosticTools = new Set(["validate_study_method_audit", "validate_review_method_audit",
  "acquire_open_full_text", "continue_open_full_text"]);
const diagnosticReasons: ReadonlySet<unknown> = new Set(RESEARCH_ERROR_LOG_FAILURE_REASONS);

// Only known server-generated codes on the tools that emit them. Do not inspect free-form error text.
function fixedFailureReason(tool: string, app: ResearchErrorLogApp, code: unknown): ResearchErrorLogFailureReason | undefined {
  if (!diagnosticReasons.has(code) || code === "output_schema_invalid") return undefined;
  if (code === "invalid_run" || code === "check_unavailable") {
    return app === "gemini" ? code : undefined;
  }
  return auditDiagnosticTools.has(tool) ? code as ResearchErrorLogFailureReason : undefined;
}

const transientClientHttpStatuses = new Set([408, 425, 429]);
const opaqueField = /(?:^|_)(?:ids?|identifiers?|keys?|urls?|links?|cursor|token|after|handle|receipt|sha256|hash|date|pmid|pmcid|doi|credentials?|headers?|password|secret|auth|bearer)(?:_|$)/iu;
const email = /[\p{L}\p{N}.!#$%&'*+/=?^_\x60{|}~-]+@[\p{L}\p{N}_.-]+/gu;
const handle = /(?<![\p{L}\p{N}])@[\p{L}\p{N}_.-]+/gu;
const phoneOrDigitRun = /(?<![\p{L}\p{N}\p{M}_.:/\\#=%~\p{Pd}])[+(]?\p{Nd}(?:[\p{Nd} ().\p{Pd}]*\p{Nd})?(?![\p{L}\p{N}\p{M}_:/\\#=%~\p{Pd}]|\.[\p{L}\p{N}\p{M}])/gu;
const urls = /(?:[a-z][a-z0-9+.-]*:\/\/|(?:mailto|tel|data|urn):|(?<!:)\/\/)[^\s<>"']+/giu;
const domains = /(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:[\p{L}]{2,63}|xn--[a-z0-9-]+)(?=$|[^\p{L}\p{N}-])(?::\d+)?(?:[/?#][^\s<>"'\])}]*)?/giu;
const ipv4 = /(?<![\p{L}\p{N}])(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:[/?#][^\s<>"']*)?/gu;
const ipv6 = /\[?(?:[a-f0-9]{0,4}:){2,}[a-f0-9:.]*(?:%[\p{L}\p{N}_.-]+)?(?:\]:\d+|\])?(?:[/?#][^\s<>"']*)?/giu;
const opaqueValue = /\b(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[a-z0-9_+\/-]{32,}={0,2})\b/giu;
// Punctuation and symbols between word characters can join an identifier in any script.
const codeSeparators = /[\p{P}\p{S}\u02BC]+/u;
const wordOrCode = new RegExp(String.raw`[\p{L}\p{N}\p{M}]+(?:${codeSeparators.source}[\p{L}\p{N}\p{M}]+)*`, "gu");
const shortHyphenatedTerm = /^(?:IL|CD|HLA)\p{Pd}\p{Nd}{1,2}$|^covid\p{Pd}19$/iu;
const brcaGene = /^BRCA[12]$/iu;
const plainSearchWord = /^[\p{Lu}\p{Lt}]?[\p{Ll}\p{Lo}\p{Lm}][\p{Ll}\p{Lo}\p{Lm}\p{M}]*$/u;
const sensitiveAssignment =
  /\b(?:authorization|proxy-authorization|x-api-key|api[_-]?key|access[_-]?token|refresh[_-]?token|token|(?:set-)?cookie|password|secret|credentials?|headers?|user-agent|x-forwarded-for|session[_-]?id|request[_-]?id|account[_-]?id|user[_-]?id)\b\s*[:=]|\bbearer\s+[a-z0-9+/_.=-]+|\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/iu;
const labeledRecordValue = /(?<![\p{L}\p{N}\p{M}_])(?:mrn|medical\s+record(?:\s+(?:number|no\.?|id))?|patient\s+id)\s*[:=#]\s*\S/iu;
const repeatedPaperLabel = /(?:pmid|pmcid|doi)(?![\p{L}\p{N}\p{M}])/iuy;
const paperLabel = new RegExp(String.raw`(?<![\p{L}\p{N}\p{M}_])${repeatedPaperLabel.source}`, "giu");
const paperLabelSeparators = /[\s\p{P}\p{S}]+/uy;
const paperLabelValue = /\S+(?:\s*[\p{Pe}\p{Pf}"'])*/uy;

function looksLikeIdentifier(token: string): boolean {
  const digits = token.match(/\p{Nd}/gu)?.length ?? 0;
  if (digits === 0) {
    const parts = token.split(codeSeparators);
    // A letter-only code can have an uppercase prefix and mixed-case components.
    return /[_\\#=%~]/u.test(token) || parts.some((part, index) => index > 0 && /^\p{Lu}{2,}$/u.test(parts[index - 1]!) &&
      /^[\p{L}\p{M}]{2,}$/u.test(part) && /\p{Lu}/u.test(part));
  }
  if (/\p{Nd}{6}/u.test(token)) return true;
  if (shortHyphenatedTerm.test(token)) return false;
  if (token.includes(",")) {
    const parts = token.split(",");
    const isShortTerm = (part: string) => shortHyphenatedTerm.test(part) || brcaGene.test(part);
    // Allow recognized terms and plain words in the same list. Screen other compounds as a whole.
    if (parts.some(isShortTerm) && parts.every((part) => isShortTerm(part) || plainSearchWord.test(part))) return false;
  }
  if (codeSeparators.test(token)) return true;
  return digits >= 3 && [...token].length >= 6 && /\p{L}/u.test(token);
}

function flaggedSearchSpans(value: string): Array<{ start: number; end: number }> {
  const spans: Array<{ start: number; end: number }> = [];
  const mark = ({ 0: text, index }: RegExpExecArray) => spans.push({ start: index, end: index + text.length });
  for (const pattern of [urls, opaqueValue, email, handle, ipv6, ipv4, domains]) {
    for (const match of value.matchAll(pattern)) mark(match);
  }
  const labels = new RegExp(paperLabel);
  for (let label = labels.exec(value); label !== null; label = labels.exec(value)) {
    const labelEnd = labels.lastIndex;
    let valueStart = labelEnd;
    while (true) {
      paperLabelSeparators.lastIndex = valueStart;
      if (!paperLabelSeparators.test(value)) break;
      valueStart = paperLabelSeparators.lastIndex;
      repeatedPaperLabel.lastIndex = valueStart;
      if (!repeatedPaperLabel.test(value)) break;
      valueStart = repeatedPaperLabel.lastIndex;
    }
    if (valueStart === labelEnd) continue;
    // Skip the labels already consumed, but still scan for labels attached to the value.
    labels.lastIndex = valueStart;
    paperLabelValue.lastIndex = valueStart;
    const end = paperLabelValue.test(value) ? paperLabelValue.lastIndex : valueStart;
    spans.push({ start: label.index, end });
  }
  for (const match of value.matchAll(phoneOrDigitRun)) {
    if ((match[0].match(/\p{Nd}/gu)?.length ?? 0) >= 6) mark(match);
  }
  for (const match of value.matchAll(wordOrCode)) {
    if (looksLikeIdentifier(match[0])) mark(match);
  }
  return spans;
}

/** Redact whole identifier-like tokens before running the reject-only privacy screen. */
export function screenFailedSearch(value: string): string | undefined {
  if (value.length > 5_000) return undefined;
  const normalized = value.normalize("NFKC");
  // Compatibility folding can expand a short string. Keep the established
  // screening limit after folding too; refuse the whole field, never a prefix.
  if (normalized.length > 5_000) return undefined;
  if (sensitiveAssignment.test(normalized) || labeledRecordValue.test(normalized) || containsSecretLikeData(normalized) ||
      /[\p{Cc}\p{Cf}]/u.test(normalized)) return undefined;
  // Match against the original text so a partial match cannot hide a larger identifier from a later screen.
  const kept: string[] = [];
  let cursor = 0;
  for (const { start, end } of flaggedSearchSpans(normalized).sort((a, b) => a.start - b.start)) {
    if (start >= cursor) kept.push(normalized.slice(cursor, start), " ");
    cursor = Math.max(cursor, end);
  }
  kept.push(normalized.slice(cursor));
  const screened = kept.join("").replace(/ +/gu, " ").trim();
  return !/[\p{L}\p{N}]/u.test(screened) || flaggedSearchSpans(screened).length > 0 ||
    screenPrivateText(screened) !== undefined ? undefined : screened;
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function unwrap(schema: z.ZodType): z.ZodType {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable ||
      schema instanceof z.ZodDefault || schema instanceof z.ZodReadonly) return unwrap(schema.unwrap() as z.ZodType);
  if (schema instanceof z.ZodPipe) return unwrap(schema.in as z.ZodType);
  return schema;
}

/** Traverse only declared fields. Array items share the same fixed paths and their word counts are summed. */
function argumentMetadata(
  tool: string, schema: z.ZodObject, input: unknown, shape: ResearchErrorLogShape,
): void {
  const fields = new Set<string>();
  const walk = (field: z.ZodType, value: unknown, path: string, options: boolean, depth: number): void => {
    if (value === undefined || value === null || value === "" || depth > 12) return;
    const type = unwrap(field);
    if (type instanceof z.ZodUnion) {
      const branch = type.options.find((option) => (option as z.ZodType).safeParse(value).success);
      if (branch !== undefined) walk(branch as z.ZodType, value, path, options, depth + 1);
      return;
    }
    if (type instanceof z.ZodObject) {
      visit(type.shape, object(value), path, false, depth + 1);
      return;
    }
    if (type instanceof z.ZodArray && Array.isArray(value)) {
      for (const item of value) walk(type.element as z.ZodType, item, path, false, depth + 1);
      return;
    }
    const name = path.slice(path.lastIndexOf(".") + 1);
    if (name !== "doi_or_citation" && path.split(".").some((part) =>
      opaqueField.test(part.replace(/([a-z])([A-Z])/gu, "$1_$2")))) return;
    if (type instanceof z.ZodString && typeof value === "string") {
      shape.word_counts[path] = (shape.word_counts[path] ?? 0) + (value.trim().match(/\S+/gu)?.length ?? 0);
    } else if (options && (typeof value !== "number" || numericSearchFilters.get(tool) === name) &&
        (type instanceof z.ZodEnum || type instanceof z.ZodLiteral ||
          type instanceof z.ZodNumber || type instanceof z.ZodBoolean) &&
        (typeof value === "string" || typeof value === "number" || typeof value === "boolean") &&
        type.safeParse(value).success) {
      shape.options[path] = value;
    }
  };
  const visit = (declared: z.ZodRawShape, values: Record<string, unknown>, prefix: string, options: boolean, depth: number) => {
    for (const [name, type] of Object.entries(declared)) {
      if (!Object.hasOwn(values, name) || values[name] === undefined || values[name] === null ||
          values[name] === "" || (Array.isArray(values[name]) && values[name].length === 0)) continue;
      const path = prefix === "" ? name : prefix + "." + name;
      fields.add(path);
      walk(type as z.ZodType, values[name], path, options, depth);
    }
  };
  const raw = object(input);
  visit(schema.shape, raw, "", true, 0);
  if (Object.hasOwn(schema.shape, "later_inputs")) {
    const { later_inputs: _envelope, ...laterFields } = schema.shape;
    visit(laterFields, object(raw.later_inputs), "later_inputs", true, 0);
  }
  shape.fields = [...fields].sort();
}

function exactLookupKey(type: ResearchPaperIdentifier["type"], key: string | undefined,
  confirmed: unknown): ResearchPaperIdentifier[] {
  return key !== undefined && key === confirmed ? [{ type, value: key }] : [];
}

function confirmedPaperIdentifiers(tool: string, rawInput: unknown,
  content: Record<string, unknown>, fullTextDeclaredDoi?: string): ResearchPaperIdentifier[] {
  if (content.error !== undefined) return [];
  const input = object(rawInput);
  const record = object(content.data);
  if (tool === "fetch_pubmed_record" && content.provider === "pubmed" && content.record_type === "pubmed_record" &&
      (content.access_status === "api_visible_complete" || content.access_status === "complete")) {
    const pmid = typeof input.pmid === "string" && /^[1-9]\d{0,15}$/u.test(input.pmid) ? input.pmid : undefined;
    return exactLookupKey("pmid", pmid, record.pmid);
  }
  if (content.provider === "crossref" && content.access_status === "metadata_only") {
    if (tool === "resolve_doi" && content.record_type === "doi_resolution") {
      return exactLookupKey("doi", normalizeDoiIdentifier(input.doi_or_citation), record.resolved_doi);
    }
    if (tool === "check_retraction_status" && content.record_type === "retraction_status") {
      return exactLookupKey("doi", normalizeDoiIdentifier(input.identifier ?? input.doi), record.doi);
    }
  }
  if (tool === "acquire_open_full_text" && content.status === "full_text_available") {
    const source = object(content.source);
    if (source.identity_verification === "pmcid_exact" && typeof input.pmcid === "string" &&
        input.pmcid.trim().toUpperCase() === source.pmcid) {
      return [{ type: "pmcid", value: source.pmcid }];
    }
    if (fullTextDeclaredDoi !== undefined) {
      const given = input.doi ?? object(input.later_inputs).doi;
      const doi = canonicalDoiSchema.safeParse(typeof given === "string" ? doiFromInput(given) : undefined);
      if (doi.success) return exactLookupKey("doi", doi.data, fullTextDeclaredDoi);
    }
  }
  return [];
}

function sourceFor(tool: string, content: Record<string, unknown>): ResearchErrorLogSource {
  const provider = content.provider as ResearchErrorLogSource;
  if (RESEARCH_ERROR_LOG_SOURCES.includes(provider)) return provider;
  if (content.provider === "reddit_reader") return "reddit";
  if (content.provider === "forum_page" || content.provider === "candidate") return "publisher";
  if (content.provider === "owner_library") return "infoaccess";
  return content.provider === undefined ? providerForSearch[tool] ?? "server" : "server";
}

function isPermanentClientRefusal(status: number | undefined): boolean {
  return status !== undefined && Number.isInteger(status) && status >= 400 && status < 500 &&
    !transientClientHttpStatuses.has(status);
}

export function sdkValidationFailure(tool: string, content: Record<string, unknown>, sdkText: unknown) {
  const sdkValidationPrefix = "MCP error " + ErrorCode.InvalidParams + ": Input validation error: Invalid arguments for tool ";
  const sdkValidation = Object.keys(content).length === 0 && typeof sdkText === "string" &&
    sdkText.startsWith(sdkValidationPrefix + tool + ":");
  // The SDK returns these server-side validation errors as text without a structured code.
  // Recognize only its fixed, tool-specific envelope; never store the error text or rejected fields.
  const sdkOutputPrefix = "MCP error " + ErrorCode.InvalidParams + ": Output validation error: ";
  const sdkOutputValidation = Object.keys(content).length === 0 && typeof sdkText === "string" &&
    (sdkText.startsWith(sdkOutputPrefix + "Invalid structured content for tool " + tool + ":") ||
      sdkText === sdkOutputPrefix + "Tool " + tool + " has an output schema but no structured content was provided");
  return sdkValidation ? "input" : sdkOutputValidation ? "output" : undefined;
}

function failureFor(
  tool: string,
  result: Record<string, unknown>,
  app: ResearchErrorLogApp,
  kindHint?: ResearchErrorLogKind,
  attempt?: ReturnType<typeof failedPrimaryRoutes>[number],
  observedStatus?: number,
) {
  const content = object(result.structuredContent);
  const error = object(content.error ?? attempt);
  const provider = content.provider ?? attempt?.route;
  const source = sourceFor(tool, { provider });
  const code = error.code ?? content.code ?? content.error_code ?? object(result._meta)["askrigor/errorCode"];
  const fixedReason = provider === undefined && kindHint === undefined ? fixedFailureReason(tool, app, code) : undefined;
  const httpStatus = error.http_status ?? observedStatus;
  const status = typeof httpStatus === "number" && Number.isInteger(httpStatus) ? httpStatus : 0;
  const http_status_class: "4xx" | "5xx" | undefined = status >= 400 && status < 500 ? "4xx" : status >= 500 && status < 600 ? "5xx" : undefined;
  const sdkText = object(Array.isArray(result.content) ? result.content[0] : undefined).text;
  const sdkFailure = sdkValidationFailure(tool, content, sdkText);
  const sdkValidation = sdkFailure === "input";
  const sdkOutputValidation = sdkFailure === "output";
  const reason = sdkOutputValidation && kindHint === undefined ? "output_schema_invalid" as const : fixedReason;
  let kind: ResearchErrorLogKind;
  if (kindHint !== undefined) kind = kindHint;
  else if (sdkOutputValidation) kind = "internal_error";
  else if (authorizationCodes.has(code)) kind = "auth_refused";
  else if (validationCodes.has(code) || sdkValidation || (reason !== undefined && reason !== "check_unavailable")) {
    kind = "validation_error";
  }
  else if (status === 429 || content.access_status === "rate_limited" || code === "rate_limited") kind = "rate_limited";
  else if (error.failure_kind === "timeout") kind = "source_timeout";
  else if (http_status_class !== undefined) kind = "source_http_error";
  else if (provider !== undefined && source !== "server") kind = "source_unavailable";
  else kind = "internal_error";
  const where = provider === undefined &&
    (kind === "auth_refused" || kind === "validation_error" || kind === "internal_error") ? "server" : source;
  return {
    failure: { kind, source: where, ...(http_status_class === undefined ? {} : { http_status_class }) } as const,
    reason,
    refusal: kind === "auth_refused" || kind === "validation_error" || isPermanentClientRefusal(status),
  };
}

export function buildResearchErrorLogEntry(call: {
  receivedAt: Date;
  durationMs: number;
  tool: string;
  input: unknown;
  schema: z.ZodObject;
  app: ResearchErrorLogApp;
  result?: unknown;
  rpcKind?: ResearchErrorLogKind;
  keepWords?: boolean;
  attemptedSources?: ReadonlySet<ResearchErrorLogSource>;
  crossrefStatus?: number;
  pubmedFallbackStatus?: number | "unknown";
  fullTextDeclaredDoi?: string;
}): ResearchErrorLogEntry | undefined {
  const { tool, schema, input } = call;
  const result = object(call.result);
  const content = object(result.structuredContent);
  // The forum tools report terminal failures as access states so clients can read their guidance.
  const forumState = tool === "search_reddit_threads" || tool === "read_forum_thread" ? object(content.data).access_state : undefined;
  const forumKind = forumState === "needs_research_access" ? "auth_refused"
    : forumState === "refused" || forumState === "invalid" ? "validation_error"
      : forumState === "busy" ? "rate_limited"
        : ["unavailable", "not_available", "blocked", "robots_disallowed", "needs_a_browser", "not_found"]
          .some((state) => state === forumState) ? "source_unavailable" : undefined;
  const atlasFailed = tool === "search_research_frontiers" && (content.status === "error" || content.status === "inaccessible");
  const acquisition = content as Parameters<typeof hasFailedFullTextAcquisition>[0];
  const acquisitionFailed = tool === "acquire_open_full_text" && content.status === "possibly_useful_lead" &&
    hasFailedFullTextAcquisition(acquisition);
  const attempt = acquisitionFailed ? failedPrimaryRoutes(acquisition)[0] ??
    acquisition.discovery_attempts?.find(({ result }) => result === "error") : undefined;
  const failureKind = call.rpcKind ?? forumKind ??
    (atlasFailed || (acquisitionFailed && attempt === undefined) ? "source_unavailable" : undefined);
  const failed = failureKind !== undefined || acquisitionFailed || result.isError === true;
  if (!failed && call.durationMs <= SLOW_MS) return undefined;
  const base = {
    received_at: call.receivedAt.toISOString(), duration_ms: Math.min(86_400_000,
      failed ? Math.max(0, Math.round(call.durationMs)) : Math.max(SLOW_MS + 1, Math.round(call.durationMs))),
    tool, app: call.app,
  };
  if (!failed) return { ...base, outcome: "slow",
    paper_identifiers: confirmedPaperIdentifiers(tool, input, content, call.fullTextDeclaredDoi) };

  const classified = failureFor(tool, result, call.app, failureKind, attempt, call.crossrefStatus);
  const { failure } = classified;
  // The reader can confirm an attempt independently of the public access state.
  const redditSearchMayNotHaveRun = tool === "search_reddit_threads" &&
    (forumState === "busy" || forumState === "not_available");
  const fallbackStatus = call.pubmedFallbackStatus;
  const fallbackRefusedOrUnknown = fallbackStatus === "unknown" || isPermanentClientRefusal(fallbackStatus);
  const refusal = classified.refusal || forumState === "blocked" || forumState === "robots_disallowed" ||
    redditSearchMayNotHaveRun || fallbackRefusedOrUnknown;
  const { source } = failure;
  const shape: ResearchErrorLogShape = { fields: [], word_counts: {}, options: {},
    ...(classified.reason === undefined ? {} : { failure_reason: classified.reason }) };
  argumentMetadata(tool, schema, input, shape);
  const entry: ResearchErrorLogEntry = { ...base, outcome: "error", ...failure, shape, paper_identifiers: [] };
  const compatibleProvider = source === providerForSearch[tool] || (tool === "search_europe_pmc" && source === "openalex");
  if (call.keepWords !== true || refusal || !compatibleProvider || !call.attemptedSources?.has(source) ||
      !Object.hasOwn(searchFields, tool)) return entry;
  const field = searchFields[tool]!;
  const query = object(input)[field];
  if (typeof query === "string" && (field !== "doi_or_citation" || normalizeDoiIdentifier(query) === undefined)) {
    try {
      const words = screenFailedSearch(query);
      if (words !== undefined) entry.search_words = { [field]: words };
    } catch { /* A failed screen keeps the shape only. */ }
  }
  return entry;
}

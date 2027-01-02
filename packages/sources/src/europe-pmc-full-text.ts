import { createHash } from "node:crypto";

import {
  errorEnvelope,
  okEnvelope,
  type AccessStatus,
  type ProvenanceEnvelope
} from "@askrigor/contracts";
import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
import { waitForNcbiRequestSlot } from "./ncbi-pacing.js";

import { upstreamFailureDetails, fetchText, isTransientTransportError, UpstreamHttpError } from "./http.js";

const EUROPE_PMC_FULL_TEXT_ROOT =
  "https://www.ebi.ac.uk/europepmc/webservices/rest";
const pmcidSchema = z.string().trim().toUpperCase().regex(/^PMC[1-9]\d{0,15}$/u);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false,
  trimValues: false
});
const orderedTextParser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false,
  trimValues: false
});

export interface EuropePmcFullTextArticle {
  pmcid: string;
  /** Omitted on legacy Europe PMC articles, preserving existing index and audit hashes. */
  provider?: "ncbi_pmc";
  version?: "author_manuscript";
  pmid?: string;
  doi?: string;
  title?: string;
  license?: string;
  format: "jats_xml";
  abstract_item?: true;
  document_completeness: "full_text_with_body" | "front_matter_only";
  content_sha256: string;
  content_bytes: number;
  xml: string;
}

/**
 * Retrieves reusable full-text XML from Europe PMC's documented open-access
 * endpoint. The exact XML bytes and hash are preserved for later study audit;
 * retrieval is evidence access, not evidence appraisal.
 */
export interface PmcFullTextFetchOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  maxRetries?: 0;
}
export const PMC_ABSTRACT_LIMIT = "PMC labels this item an abstract or a collection of abstracts. Reading it whole is not reading a full report of any study in it.";
export function pmcAbstractBoundary(pmcid: string): string {
  return `PMC labels ${pmcid} an abstract, so this is the whole published item and not a full report of a study. Search by its title and authors for a later full paper. Until one is read, cite it as conference_abstract or abstract_only.`;
}
type PmcXmlProvider = "europe_pmc" | "ncbi_pmc";
type PmcFullTextResult = ProvenanceEnvelope<EuropePmcFullTextArticle | Record<string, never>>;

export function fetchEuropePmcFullText(pmcid: string, options: PmcFullTextFetchOptions = {}): Promise<PmcFullTextResult> {
  return fetchPmcFullText(pmcid, "europe_pmc", options);
}

/** The official PMC EFetch database, not the PMC website. Only the public ID and service contact/key are sent. */
export function fetchNcbiPmcFullText(pmcid: string, options: PmcFullTextFetchOptions = {}): Promise<PmcFullTextResult> {
  return fetchPmcFullText(pmcid, "ncbi_pmc", options);
}

async function fetchPmcFullText(pmcid: string, provider: PmcXmlProvider, options: PmcFullTextFetchOptions): Promise<PmcFullTextResult> {
  const parsedPmcid = pmcidSchema.safeParse(pmcid);
  if (!parsedPmcid.success) throw new Error(provider === "europe_pmc" ? "Invalid Europe PMC full-text PMCID" : "Invalid NCBI PMC full-text PMCID");
  const normalizedPmcid = parsedPmcid.data;
  const ncbi = provider === "ncbi_pmc";
  const name = ncbi ? "NCBI PMC" : "Europe PMC";
  const canonicalUrl = ncbi ? `https://pmc.ncbi.nlm.nih.gov/articles/${normalizedPmcid}/` : `https://europepmc.org/articles/${normalizedPmcid}`;
  const endpoint = ncbi
    ? new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi")
    : new URL(`${EUROPE_PMC_FULL_TEXT_ROOT}/${normalizedPmcid}/fullTextXML`);
  const key = process.env.NCBI_API_KEY;
  if (ncbi) {
    endpoint.searchParams.set("db", "pmc");
    endpoint.searchParams.set("id", normalizedPmcid.slice(3));
    endpoint.searchParams.set("retmode", "xml");
    endpoint.searchParams.set("tool", process.env.NCBI_TOOL ?? "askrigor");
    if (process.env.NCBI_EMAIL) endpoint.searchParams.set("email", process.env.NCBI_EMAIL);
    if (key) endpoint.searchParams.set("api_key", key);
  }

  try {
    const xml = await fetchText(endpoint.toString(), {
      ...options,
      ...(ncbi ? { beforeAttempt: () => waitForNcbiRequestSlot(Boolean(key)) } : {}),
      headers: { Accept: "application/xml,text/xml;q=0.9" }
    });
    const article = parseArticle(xml, normalizedPmcid, provider);
    const fullBody = article.document_completeness === "full_text_with_body";

    return okEnvelope({
      provider,
      recordType: `${provider}_full_text`,
      primaryIdentifier: normalizedPmcid,
      sourceIdentity: {
        canonical_url: canonicalUrl,
        ...(article.title === undefined ? {} : { title: article.title })
      },
      pagination: { exhausted: true },
      returned: 1,
      accessStatus: fullBody ? "complete" : "partial",
      limitations: [
        "Full-text retrieval does not establish study validity, reproducibility, or applicability.",
        ...(article.abstract_item ? [fullBody ? PMC_ABSTRACT_LIMIT : pmcAbstractBoundary(normalizedPmcid)] : fullBody
          ? []
          : [ncbi ? "NCBI PMC supplies only front matter for this paper through EFetch; open its PMC page to read it if available." : "Europe PMC returned article front matter without a body; treat the document as partial."])
      ],
      rawMetadata: {
        format: "jats_xml",
        content_sha256: article.content_sha256,
        content_bytes: article.content_bytes
      },
      data: article
    });
  } catch (error) {
    if (error instanceof FullTextIdentityError || error instanceof FullTextXmlError) {
      return fullTextErrorEnvelope(provider, normalizedPmcid, canonicalUrl, {
        accessStatus: "error",
        code: error instanceof FullTextIdentityError
          ? `${provider}_full_text_identity_mismatch`
          : `${provider}_full_text_invalid`,
        message: error instanceof FullTextIdentityError
          ? `${name} full text did not match the requested PMCID`
          : `${name} full text was not valid article XML`,
        retryable: false
      });
    }

    const status = error instanceof UpstreamHttpError ? error.status : undefined;
    if (status === 404) {
      return fullTextErrorEnvelope(provider, normalizedPmcid, canonicalUrl, {
        accessStatus: "not_found",
        code: `${provider}_full_text_not_found`,
        message: `Reusable ${name} full text was not found`,
        httpStatus: status,
        retryable: false
      });
    }
    if (status === 401 || status === 403) {
      return fullTextErrorEnvelope(provider, normalizedPmcid, canonicalUrl, {
        accessStatus: "inaccessible",
        code: `${provider}_full_text_inaccessible`,
        message: `${name} full text was not accessible`,
        httpStatus: status,
        retryable: false
      });
    }
    if (status === 429) {
      return fullTextErrorEnvelope(provider, normalizedPmcid, canonicalUrl, {
        accessStatus: "rate_limited",
        code: `${provider}_full_text_rate_limited`,
        message: `${name} full-text rate limit was reached`,
        httpStatus: status,
        retryable: true
      });
    }

    if (status === undefined && isTransientTransportError(error)) {
      return fullTextErrorEnvelope(provider, normalizedPmcid, canonicalUrl, {
        accessStatus: "error",
        code: `${provider}_full_text_unreachable`,
        failureKind: upstreamFailureDetails(error).failure_kind,
        message: `${name} did not respond (a timeout or a dropped connection)`,
        retryable: true
      });
    }

    return fullTextErrorEnvelope(provider, normalizedPmcid, canonicalUrl, {
      accessStatus: "error",
      code: status !== undefined && status >= 500
        ? `${provider}_full_text_upstream_unavailable`
        : `${provider}_full_text_request_failed`,
      message: status !== undefined && status >= 500
        ? `${name} full-text service was unavailable`
        : `${name} full-text request failed`,
      ...(status === undefined ? {} : { httpStatus: status }),
      retryable: status !== undefined && status >= 500
    });
  }
}

function parseArticle(xml: string, expectedPmcid: string, provider: PmcXmlProvider): EuropePmcFullTextArticle {
  let parsed: unknown;
  let ordered: unknown;
  try {
    parsed = parser.parse(xml);
    ordered = orderedTextParser.parse(xml);
  } catch {
    throw new FullTextXmlError();
  }

  const root = asRecord(parsed);
  const ncbi = provider === "ncbi_pmc";
  const wrapped = asRecord(root?.["pmc-articleset"]);
  const article = asRecord(ncbi ? wrapped?.article : root?.article);
  const front = asRecord(article?.front);
  const articleMeta = asRecord(front?.["article-meta"]);
  if (article === undefined || articleMeta === undefined) {
    throw new FullTextXmlError();
  }

  const identifiers = arrayOf(articleMeta["article-id"]);
  const pmcid = identifierOfTypes(identifiers, ncbi ? ["pmcid", "pmc", "pmcaid"] : ["pmcid", "pmc"]);
  if (ncbi && identifiers.some((value) => {
    const tag = asRecord(value)?.["@_pub-id-type"];
    return ["pmcid", "pmc", "pmcaid"].includes(String(tag)) && normalizePmcid(cleanText(textOf(value)) ?? "") !== expectedPmcid;
  })) throw new FullTextIdentityError();
  if (pmcid === undefined || normalizePmcid(pmcid) !== expectedPmcid) {
    throw new FullTextIdentityError();
  }

  const titleGroup = asRecord(articleMeta["title-group"]);
  const permissions = asRecord(articleMeta.permissions);
  const license = arrayOf(permissions?.license)[0];
  const licenseRecord = asRecord(license);
  const licenseText = orderedElementText(ordered, "license-p") ??
    cleanText(textOf(licenseRecord?.["license-p"] ?? license));
  const title = orderedElementText(ordered, "article-title") ??
    cleanText(textOf(titleGroup?.["article-title"]));
  const pmid = identifier(identifiers, "pmid");
  const doi = identifier(identifiers, "doi");
  const customMeta = arrayOf(asRecord(articleMeta["custom-meta-group"])?.["custom-meta"]);
  const manuscript = identifier(identifiers, "manuscript-id") !== undefined || customMeta.some((value) => {
    const meta = asRecord(value);
    return cleanText(textOf(meta?.["meta-name"])) === "pmc-prop-manuscript" &&
      cleanText(textOf(meta?.["meta-value"])) === "yes";
  });
  const abstractItem = String(article["@_article-type"] ?? "").trim().toLowerCase() === "abstract";
  const direct = (value: unknown, tag: string): unknown =>
    asRecord(arrayOf(value).find(child => asRecord(child)?.[tag] !== undefined))?.[tag];
  const orderedArticle = direct(ncbi ? direct(ordered, "pmc-articleset") : ordered, "article");
  const firstAbstract = direct(direct(direct(orderedArticle, "front"), "article-meta"), "abstract");
  const length = (value: unknown): number => [...(cleanText(orderedTextOf(value)) ?? "")].length;
  const abstractOnly = abstractItem && firstAbstract !== undefined && length(direct(orderedArticle, "body")) <= length(firstAbstract);
  const contentBytes = Buffer.byteLength(xml, "utf8");

  return {
    pmcid: expectedPmcid,
    ...(ncbi ? { provider: "ncbi_pmc" as const } : {}),
    ...(manuscript ? { version: "author_manuscript" as const } : {}),
    ...(pmid === undefined ? {} : { pmid }),
    ...(doi === undefined ? {} : { doi }),
    ...(title === undefined ? {} : { title }),
    ...(licenseText === undefined ? {} : { license: licenseText }),
    format: "jats_xml",
    ...(abstractItem && (firstAbstract !== undefined || article.body !== undefined) ? { abstract_item: true as const } : {}),
    document_completeness: article.body === undefined || abstractOnly
      ? "front_matter_only"
      : "full_text_with_body",
    content_sha256: createHash("sha256").update(xml, "utf8").digest("hex"),
    content_bytes: contentBytes,
    xml
  };
}

function identifier(values: unknown[], type: string): string | undefined {
  for (const value of values) {
    const record = asRecord(value);
    if (record?.["@_pub-id-type"] !== type) continue;
    const text = cleanText(textOf(record));
    if (text !== undefined) return text;
  }
  return undefined;
}

function identifierOfTypes(values: unknown[], types: string[]): string | undefined {
  for (const type of types) {
    const value = identifier(values, type);
    if (value !== undefined) return value;
  }
  return undefined;
}

function normalizePmcid(value: string): string {
  const normalized = value.trim().toUpperCase();
  return normalized.startsWith("PMC") ? normalized : `PMC${normalized}`;
}

function textOf(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(textOf).join(" ");
  const record = asRecord(value);
  if (record === undefined) return "";
  return Object.entries(record)
    .filter(([key]) => !key.startsWith("@_"))
    .map(([, child]) => textOf(child))
    .join(" ");
}

function cleanText(value: string): string | undefined {
  const cleaned = value.replace(/\s+/gu, " ").trim();
  return cleaned.length === 0 ? undefined : cleaned;
}

function orderedElementText(value: unknown, tag: string): string | undefined {
  if (Array.isArray(value)) {
    for (const child of value) {
      const found = orderedElementText(child, tag);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  const record = asRecord(value);
  if (record === undefined) return undefined;
  if (tag in record) return cleanText(orderedTextOf(record[tag]));
  for (const [key, child] of Object.entries(record)) {
    if (key === ":@") continue;
    const found = orderedElementText(child, tag);
    if (found !== undefined) return found;
  }
  return undefined;
}

function orderedTextOf(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(orderedTextOf).join("");
  const record = asRecord(value);
  if (record === undefined) return "";
  return Object.entries(record)
    .filter(([key]) => key !== ":@")
    .map(([, child]) => orderedTextOf(child))
    .join("");
}

function arrayOf(value: unknown): unknown[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

type PmcFullTextErrorCode =
  | "europe_pmc_full_text_identity_mismatch"
  | "europe_pmc_full_text_invalid"
  | "europe_pmc_full_text_not_found"
  | "europe_pmc_full_text_inaccessible"
  | "europe_pmc_full_text_rate_limited"
  | "europe_pmc_full_text_unreachable"
  | "europe_pmc_full_text_upstream_unavailable"
  | "europe_pmc_full_text_request_failed"
  | "ncbi_pmc_full_text_identity_mismatch"
  | "ncbi_pmc_full_text_invalid"
  | "ncbi_pmc_full_text_not_found"
  | "ncbi_pmc_full_text_inaccessible"
  | "ncbi_pmc_full_text_rate_limited"
  | "ncbi_pmc_full_text_unreachable"
  | "ncbi_pmc_full_text_upstream_unavailable"
  | "ncbi_pmc_full_text_request_failed";

interface FullTextErrorDetails {
  accessStatus: AccessStatus;
  code: PmcFullTextErrorCode;
  message: string;
  httpStatus?: number;
  failureKind?: "timeout" | "network";
  retryable: boolean;
}

function fullTextErrorEnvelope(
  provider: PmcXmlProvider,
  pmcid: string,
  canonicalUrl: string,
  details: FullTextErrorDetails
): ProvenanceEnvelope<Record<string, never>> {
  return errorEnvelope({
    provider,
    recordType: `${provider}_full_text`,
    primaryIdentifier: pmcid,
    sourceIdentity: { canonical_url: canonicalUrl },
    pagination: { exhausted: false },
    returned: 0,
    accessStatus: details.accessStatus,
    limitations: [
      "The article remains a possibly useful research lead; unseen full-text content was not treated as evidence."
    ],
    code: details.code,
    message: details.message,
    ...(details.httpStatus === undefined ? {} : { httpStatus: details.httpStatus }),
    retryable: details.retryable,
    failureKind: details.failureKind,
    data: {}
  }) as ProvenanceEnvelope<Record<string, never>>;
}

class FullTextXmlError extends Error {}
class FullTextIdentityError extends Error {}

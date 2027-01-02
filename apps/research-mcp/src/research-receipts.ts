import type { RegistryByline } from "@askrigor/sources";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";

/**
 * Signed research receipts for the MCP route.
 *
 * A tool that finishes a unit of research work (a completed community survey,
 * search or scout, even one that found nothing, a terminal per-video comment
 * audit, a PubMed record, a DOI's registered landing page,
 * an exhausted full-text reading, a validated full-text method audit, a failed full-text acquisition that
 * leaves only a lead,
 * a recorded full-text service failure after public-copy search,
 * a treatment-coverage check, or Gemini's reading of a
 * video the person gave, read or not) returns one short token, and so does
 * manage_research_access for a plain answer registered before research (the
 * digests of its claims, its text and its research target, a binding to the
 * account, and its issue order; owner answer 140b), and
 * submit_research_contribution for a research map it filed (a binding to the
 * account and its issue order; owner answer 143a). So may load_protocol, for
 * HRP's core, whose SHA-256 it signs the start of (owner answer 412a), as a
 * plain answer's receipt does when its registration handed the core over. The
 * finalize_research gate verifies the tokens, so completion is checked by the
 * server instead of taken from the model's own report. Tokens are stateless:
 * they survive restarts and need no session store.
 *
 * Format: rr1~<kind>~<key=value,...>~<issued unix seconds>~<mac>. Values are
 * percent-encoded, keys are sorted, and the MAC is the first 128 bits of
 * HMAC-SHA256 over everything before the last separator, keyed by a
 * domain-separated key derived from the signing secret. The claims stay
 * readable because models copy readable text more reliably than base64. Only an oversized study
 * audit with signed marks uses ! followed by the deflated, base64url-encoded claim list.
 */

export const RESEARCH_RECEIPT_KINDS = [
  "atlas_lookup",
  "youtube_survey",
  "youtube_search",
  "youtube_scout",
  // Owner answer 456 1a: a caller's own YouTube candidate list, checked by search_youtube's candidate_list. Its searches
  // are the caller's, not run or checked by AskRigor, so it is no discovery round (no angle, no saturation, no open
  // discovery search; Codex's review of 2 Dec 2026): only the videos YouTube confirmed count as found.
  "youtube_candidate_check",
  "youtube_video_metadata",
  "youtube_video_audit",
  "youtube_community_audit",
  // Comments get_youtube_comments or search_youtube_comments returned, read outside an audit (owner answer 219b). Only
  // the findings card's hold reads it: it is no audit, so nothing else about community evidence changes.
  "youtube_comments_read",
  "youtube_video_claims",
  // AskRigor#359: a video extract_youtube_video_claims identified but did not read, with its refusal's code. Never a
  // read video: youtube_video_claims alone says that.
  "youtube_video_unread",
  // A video extract_youtube_video_claims was still reading when it returned. Unless a later receipt shows it read or
  // not, the answer did not get its reading, so the final check counts it as unread.
  "youtube_video_pending",
  "pubmed_record",
  // Individually fetched trial registration, never a study-method audit or discovery search.
  "clinical_trial_record",
  "doi_resolution",
  "literature_search",
  "forum_thread_read",
  // A forum page (not Reddit) the reader couldn't read, by what stopped it, and its site (the owner regressions on #412's
  // build, judged 6 Nov 2026): the final check ties a community's declared access boundary to an attempt at its site.
  // Never a read: nothing else counts it.
  "forum_page_unread",
  "forum_search",
  "full_text_lead",
  "full_text_route_failure",
  "full_text_read",
  "study_audit",
  "review_audit",
  "treatment_coverage",
  "finalization",
  "plain_answer",
  "research_map",
  // A planning record only. It does not attest to any completed research.
  "research_coverage",
  // Owner answer 412a, option c (24 Nov 2026): load_protocol served HRP's core whole. No research, so nothing but the note
  // that no receipt shows the core loaded reads it.
  "protocol_core"
] as const;
export type ResearchReceiptKind = typeof RESEARCH_RECEIPT_KINDS[number];

export type ResearchReceiptClaimValue = string | number | boolean | readonly string[];
export type ResearchReceiptClaims = Readonly<Record<string, ResearchReceiptClaimValue | undefined>>;

export type ResearchReceiptRejection =
  | "malformed"
  | "unknown_kind"
  | "signature_invalid"
  | "expired";

export type ResearchReceiptVerification =
  | {
      ok: true;
      kind: ResearchReceiptKind;
      issued_at: string;
      claims: Record<string, string | string[]>;
    }
  | { ok: false; reason: ResearchReceiptRejection };

export interface ResearchReceiptOptions {
  secret: string;
  now?: () => Date;
}

export interface VerifyResearchReceiptOptions extends ResearchReceiptOptions {
  maxAgeMs?: number;
}

/**
 * Short digest of a discovery round's search terms. finalize_research compares
 * digests to tell whether two rounds searched from different angles; the terms
 * themselves never enter the receipt.
 */
export function discoveryQueryDigest(queries: readonly string[]): string {
  // Unicode's composed form first (the review of 5 Nov 2026), so a query typed with decomposed accents digests as the
  // same query typed composed, when a search's receipt signs it and when the final check compares a declared one.
  const normalized = [...new Set(queries.map((query) =>
    query.normalize("NFC").trim().toLowerCase().replace(/\s+/gu, " ")
  ))].sort();
  return createHash("sha256").update(JSON.stringify(normalized)).digest("hex").slice(0, 12);
}

/**
 * Page tokens that encode to more characters are not signed, and a page left
 * with one stays unread; a survey's twelve pages then still fit its receipt.
 */
const PAGE_TOKEN_MAX_CHARACTERS = 64;
const UNSIGNED_PAGE = "!";

/**
 * A results page as discovery receipts sign it: the 12-hex digest of its query
 * (the caller's own terms), then YouTube's opaque page token, which encodes
 * only an offset and so needs the query. A search signs the page it read
 * (`pg`) and any next page it left (`nx`), so a later page settles the one
 * before it. The query never enters the receipt, and a token too long to sign
 * becomes `!`, which no read page settles.
 */
export function pageKey(query: string, token: string): string {
  const signed = encodeText(token).length <= PAGE_TOKEN_MAX_CHARACTERS;
  return `${discoveryQueryDigest([query])}.${signed ? token : UNSIGNED_PAGE}`;
}

/**
 * Result pages a discovery round left unread: the next pages it signed (`nx`)
 * that no round passed with it read (`pg`). Receipts without `nx` (scouts, and
 * receipts from before it) report their `open` count.
 */
export function roundUnreadPages(
  claims: Readonly<Record<string, string | string[] | undefined>>,
  continued: ReadonlySet<string>
): number {
  const next = claims.nx;
  if (next === undefined) return Number(typeof claims.open === "string" ? claims.open : "0") || 0;
  return (Array.isArray(next) ? next : [next]).filter((digest) => digest !== "" && !continued.has(digest)).length;
}

/** The pages the given rounds read (`pg`), for roundUnreadPages. */
export function readPages(
  rounds: ReadonlyArray<{ claims: Readonly<Record<string, string | string[] | undefined>> }>
): Set<string> {
  return new Set(rounds.flatMap(({ claims }) =>
    claims.pg === undefined ? [] : Array.isArray(claims.pg) ? claims.pg : [claims.pg]
  ).filter((page) => page !== "" && !page.endsWith(`.${UNSIGNED_PAGE}`)));
}

/**
 * Short digest of the research target. Discovery and treatment-coverage
 * receipts sign it, so finalize_research counts only the research done for
 * the question it finalizes. Case and spacing are ignored.
 */
export function researchTargetDigest(target: string): string {
  return discoveryQueryDigest([target]);
}

/**
 * Signed issue order in milliseconds: the receipt's `t` claim, which strictly
 * increases within one server process, or its whole-second issue time when it
 * has none. Equal values are ties that the caller's order never breaks.
 */
export function receiptIssueOrder(receipt: {
  claims: Readonly<Record<string, string | string[]>>;
  issued_at: string;
}): number {
  const sequence = receipt.claims.t;
  return typeof sequence === "string" && /^\d{1,16}$/u.test(sequence)
    ? Number(sequence)
    : Date.parse(receipt.issued_at);
}

/**
 * What binds a plain-answer receipt to the account that registered it (owner answer 140b): 16 hex characters of an
 * HMAC, under the receipt secret, of the pseudonymous account key, so the receipt names no account and another
 * account's plain answer does not count as this one's.
 */
export function plainAnswerAccountBinding(secret: string, accountKey: string): string {
  return createHmac("sha256", secret).update("askrigor:plain-answer-account:v1\0", "utf8")
    .update(accountKey, "utf8").digest("hex").slice(0, 16);
}

/**
 * What binds this research's map to the account (owner answer 143a): 16 hex characters of an HMAC, under the receipt
 * secret, of the pseudonymous account key. A research_map receipt signs it, so a map another account filed does not
 * count as this research's; and a finalization receipt whose offer included the map signs it, so only this account
 * can file a map on the yes to that offer. Neither names the account.
 */
export function researchMapAccountBinding(secret: string, accountKey: string): string {
  return createHmac("sha256", secret).update("askrigor:research-map-account:v1\0", "utf8")
    .update(accountKey, "utf8").digest("hex").slice(0, 16);
}

/**
 * A text as a receipt may sign it: whole characters only, at most `max` UTF-16 code units, with any unpaired surrogate
 * written as U+FFFD, so encodeURIComponent never meets half a character (the review of 5 November 2026, finding 6: a
 * section heading cut through a character outside the Basic Multilingual Plane, such as 𝛽, stopped the final check).
 */
export function receiptText(value: string, max: number): string {
  let cut = "";
  for (const character of value.toWellFormed()) {
    if (cut.length + character.length > max) break;
    cut += character;
  }
  return cut;
}

export const RESEARCH_RECEIPT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
// Atlas lookups carry bounded normalized words and public finding/source fingerprints, in any script.
export const RESEARCH_RECEIPT_MAX_CHARACTERS = 32_768;
const ORDINARY_RECEIPT_MAX_CHARACTERS = 2_048;
const receiptLimit = (kind: string) => kind === "atlas_lookup" || kind === "finalization" || kind === "literature_search"
  ? RESEARCH_RECEIPT_MAX_CHARACTERS : ORDINARY_RECEIPT_MAX_CHARACTERS;

const PREFIX = "rr1";
const SEPARATOR = "~";
const KEY_DOMAIN = "askrigor:research-receipt:v1";
const MIN_SECRET_BYTES = 32;
const MAC_BYTES = 16;
const MAC_CHARACTERS = Math.ceil(MAC_BYTES * 8 / 6); // base64url has no padding
const MAX_EXPANDED_AUDIT_CLAIMS = 32_768;
const CLOCK_SKEW_SECONDS = 300;
const CLAIM_KEY = /^[a-z][a-z0-9_]{0,31}$/u;
const KINDS: ReadonlySet<string> = new Set(RESEARCH_RECEIPT_KINDS);

/**
 * The finalization signing secret when configured, otherwise the YouTube
 * continuation secret every audit-capable deployment already has (the same
 * fallback the controlled research route uses for its permits). Undefined
 * means receipts are off and finalize_research reports that it cannot verify.
 */
export function researchReceiptSecretFromEnv(
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  for (const name of [
    "ASKRIGOR_FINALIZATION_SIGNING_SECRET",
    "ASKRIGOR_YOUTUBE_CONTINUATION_SECRET"
  ]) {
    const value = env[name]?.trim();
    if (value !== undefined && Buffer.byteLength(value, "utf8") >= MIN_SECRET_BYTES) {
      return value;
    }
  }
  return undefined;
}

export function issueResearchReceipt(
  kind: ResearchReceiptKind,
  claims: ResearchReceiptClaims,
  options: ResearchReceiptOptions
): string {
  assertSecret(options.secret);
  const issuedSeconds = Math.floor((options.now ?? (() => new Date()))().getTime() / 1000);
  const encodedClaims = Object.keys(claims)
    .filter((key) => claims[key] !== undefined)
    .sort()
    .map((key) => {
      if (!CLAIM_KEY.test(key)) throw new Error(`Invalid research receipt claim key: ${key}`);
      return `${key}=${encodeClaimValue(claims[key]!)}`;
    })
    .join(",");
  const header = `${PREFIX}${SEPARATOR}${kind}${SEPARATOR}`;
  const trailer = `${SEPARATOR}${issuedSeconds}${SEPARATOR}`;
  const budget = receiptLimit(kind) - header.length - trailer.length - MAC_CHARACTERS;
  let payload = encodedClaims;
  // The full-text issuer first retries without the optional page URL, as it does for every audit.
  // Pack only the claims that still have to fit after that retry.
  if (payload.length > budget && kind === "study_audit" && claims.url === undefined && (claims.lim !== undefined || claims.vref !== undefined) &&
      payload.length <= MAX_EXPANDED_AUDIT_CLAIMS) {
    payload = "!" + deflateRawSync(payload).toString("base64url");
  }
  if (payload.length > budget) throw new Error("Research receipt exceeds its size limit");
  const body = `${header}${payload}${SEPARATOR}${issuedSeconds}`;
  return `${body}${SEPARATOR}${mac(options.secret, body)}`;
}

/** Optional registry metadata may never displace the evidence already signed by a paper resolution. */
export function issueRegistryPaperReceipt(
  kind: "pubmed_record" | "doi_resolution",
  claims: ResearchReceiptClaims,
  byline: RegistryByline | undefined,
  options: ResearchReceiptOptions & { publishedTitle?: string }
): string {
  const year = byline?.year !== undefined && /^\d{4}$/u.test(byline.year) ? { ay: byline.year } : {};
  const family = byline?.family;
  const name = family !== undefined && family !== "" && family.isWellFormed() &&
    !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(family) && Buffer.byteLength(family) <= 120 ? family : undefined;
  const author = byline?.group === true ? { ag: "1" } : name === undefined ? {} : { af: name };
  const more = (byline?.group === true || name !== undefined) && byline?.more !== undefined
    ? { am: byline.more ? "1" : "0" } : {};
  // A registered title is preferred to optional byline details. The claim name is historical;
  // it establishes a public registered title, not peer review or an article's publication type.
  const title = options.publishedTitle?.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").trim();
  const bylines = [{ ...year, ...author, ...more }, year];
  const tryIssue = (base: ResearchReceiptClaims, extra: ResearchReceiptClaims): string | undefined => {
    try {
      return issueResearchReceipt(kind, { ...base, ...extra }, options);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "Research receipt exceeds its size limit") throw error;
      return undefined;
    }
  };
  if (kind === "doi_resolution" && title && title.isWellFormed()) {
    const titled = (base: ResearchReceiptClaims, value: string): string | undefined => {
      for (const fields of [...bylines, {}]) {
        const result = tryIssue(base, { ...fields, published_title: value });
        if (result !== undefined) return result;
      }
      return undefined;
    };
    const whole = titled(claims, title);
    if (whole !== undefined) return whole;
    // Receipt limits are on percent-encoded characters, not the title's apparent length. Find the
    // longest code-point prefix that fits, with a visible ellipsis, never a split surrogate.
    const points = Array.from(title);
    const shortened = (base: ResearchReceiptClaims): string | undefined => {
      let low = 1, high = Math.min(points.length - 1, ORDINARY_RECEIPT_MAX_CHARACTERS), best: string | undefined;
      while (low <= high) {
        const middle = Math.floor((low + high) / 2);
        const candidate = titled(base, points.slice(0, middle).join("") + "…");
        if (candidate === undefined) high = middle - 1;
        else { best = candidate; low = middle + 1; }
      }
      return best;
    };
    const shorter = shortened(claims);
    if (shorter !== undefined) return shorter;
    // An unusually long public landing URL can consume the entire optional budget. The exact DOI
    // identifies the work without it; do not let that URL alone force a silently title-less receipt.
    if (claims.url !== undefined) {
      const { url: _url, ...withoutUrl } = claims;
      const fit = titled(withoutUrl, title) ?? shortened(withoutUrl);
      if (fit !== undefined) return fit;
    }
  }
  for (const fields of bylines) {
    const result = tryIssue(claims, fields);
    if (result !== undefined) return result;
  }
  return issueResearchReceipt(kind, claims, options);
}

export function verifyResearchReceipt(
  token: string,
  options: VerifyResearchReceiptOptions
): ResearchReceiptVerification {
  assertSecret(options.secret);
  if (typeof token !== "string" || token.length > RESEARCH_RECEIPT_MAX_CHARACTERS) {
    return { ok: false, reason: "malformed" };
  }
  const parts = token.trim().split(SEPARATOR);
  if (token.length > receiptLimit(parts[1] ?? "") || parts.length !== 5 || parts[0] !== PREFIX) return { ok: false, reason: "malformed" };
  const [, kind, encodedClaims, issued, signature] = parts as [string, string, string, string, string];
  if (!/^[0-9]{1,12}$/u.test(issued)) return { ok: false, reason: "malformed" };
  const expected = Buffer.from(mac(options.secret, parts.slice(0, 4).join(SEPARATOR)), "base64url");
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { ok: false, reason: "signature_invalid" };
  }
  if (!KINDS.has(kind)) return { ok: false, reason: "unknown_kind" };
  const issuedMs = Number(issued) * 1000;
  const nowMs = (options.now ?? (() => new Date()))().getTime();
  const maxAgeMs = options.maxAgeMs ?? RESEARCH_RECEIPT_MAX_AGE_MS;
  if (issuedMs > nowMs + CLOCK_SKEW_SECONDS * 1000 || nowMs - issuedMs > maxAgeMs) {
    return { ok: false, reason: "expired" };
  }
  const claims: Record<string, string | string[]> = {};
  let payload = encodedClaims;
  if (kind === "study_audit" && payload.startsWith("!")) {
    try {
      payload = inflateRawSync(Buffer.from(payload.slice(1), "base64url"), {
        maxOutputLength: MAX_EXPANDED_AUDIT_CLAIMS
      }).toString("utf8");
    } catch {
      return { ok: false, reason: "malformed" };
    }
  }
  if (payload.length > 0) {
    for (const pair of payload.split(",")) {
      const equals = pair.indexOf("=");
      if (equals < 1) return { ok: false, reason: "malformed" };
      const key = pair.slice(0, equals);
      const value = pair.slice(equals + 1);
      try {
        claims[key] = decodeClaimValue(value);
      } catch {
        return { ok: false, reason: "malformed" };
      }
    }
  }
  return {
    ok: true,
    kind: kind as ResearchReceiptKind,
    issued_at: new Date(issuedMs).toISOString(),
    claims
  };
}

function encodeClaimValue(value: ResearchReceiptClaimValue): string {
  if (Array.isArray(value)) {
    // "+" joins list items (encodeURIComponent escapes a literal "+"). An empty
    // list is "+" and a one-item list keeps a trailing "+", so both still
    // decode as lists.
    const items = (value as readonly string[]).map(encodeText);
    return items.length === 0 ? "+" : items.length === 1 ? `${items[0]}+` : items.join("+");
  }
  return encodeText(String(value));
}

function decodeClaimValue(value: string): string | string[] {
  if (!value.includes("+")) return decodeURIComponent(value);
  if (value === "+") return [];
  const items = value.endsWith("+") ? value.slice(0, -1).split("+") : value.split("+");
  return items.map((item) => decodeURIComponent(item));
}

function encodeText(value: string): string {
  return encodeURIComponent(value).replace(/~/gu, "%7E");
}

function mac(secret: string, body: string): string {
  const key = createHmac("sha256", secret).update(KEY_DOMAIN).digest();
  return createHmac("sha256", key).update(body).digest().subarray(0, MAC_BYTES).toString("base64url");
}

function assertSecret(secret: string): void {
  if (Buffer.byteLength(secret, "utf8") < MIN_SECRET_BYTES) {
    throw new Error("Research receipt signing secret must contain at least 32 UTF-8 bytes");
  }
}

import { createHash } from "node:crypto";

import { auditableDocumentIndexSchema, PDF_ARTICLE_BODY_SECTION, rememberDocumentDeclaredDoi, type AuditableDocumentBlock, type AuditableDocumentIndex } from "./auditable-document-index.js";
import { manuscriptVersion, articleIdentityDiagnostic, admitFullText, compactIdentityText, declaredArticleDoi, FULL_TEXT_BODY_MIN_CHARACTERS, INLINE_SECTION_HEADINGS, sourceClassification, sectionKind, titleVariants, verifyArticleIdentity, type CandidateText, type CandidateUrl, type FrozenArticleIdentity, type FullTextCandidate } from "./full-text-admission.js";
import { DiscoveredDocumentError, fetchCandidateDocument, UpstreamHttpError, upstreamFailureDetails, type DiscoveredDocumentFetchRuntime } from "./http.js";
import { extractAuditablePdf, verifiedPdfParts } from "./unpaywall-full-text.js";
import { matchSsrnWorkingPaper, type SsrnWorkingPaperLookup } from "./ssrn-working-paper.js";
import { matchPrintArticle, type PrintArticleLookup } from "./print-article.js";
import { matchNberWorkingPaper, type NberLookup } from "./nber-working-paper.js";
import { workingPaperConflict, workingPaperVersionForJournal } from "./working-paper-identity.js";

export interface CandidateFullTextRuntime {
  fetchDocument?: typeof fetchCandidateDocument;
  documentFetchRuntime?: DiscoveredDocumentFetchRuntime;
  extractPdf?: typeof extractAuditablePdf;
  now?: () => Date;
  /**
   * W48 table facts: return an admitted HTML page's decoded markup beside its index, so its tables can be read (in memory
   * only). Left out, the result is as it was.
   */
  keepHtmlMarkup?: boolean;
}
/** The decoded markup of an admitted HTML page, and whether its admitted text was one embedded block of the page. */
export interface AdmittedHtmlMarkup {
  html: string;
  embedded: boolean;
}
export async function acquireCandidateFullText(
  candidate: CandidateUrl,
  identity: FrozenArticleIdentity,
  runtime: CandidateFullTextRuntime = {},
  workingPaper?: SsrnWorkingPaperLookup,
  printLookup?: PrintArticleLookup,
  nberLookup?: NberLookup
): Promise<{ candidate: FullTextCandidate; index?: AuditableDocumentIndex; markup?: AdmittedHtmlMarkup; failure?: ReturnType<typeof upstreamFailureDetails> }> {
  let record: FullTextCandidate = {
    url: candidate.url, ...sourceClassification(candidate.url, candidate.declared_class, identity.publisher_host),
    retrieval_provider: "direct", state: "CANDIDATE_FOUND_FETCH_BLOCKED", identity_verification: "not_verified",
    sections_observed: [], completeness: "unavailable", retrieved_at: (runtime.now?.() ?? new Date()).toISOString()
  };
  try {
    const fetched = await (runtime.fetchDocument ?? fetchCandidateDocument)(candidate.url, runtime.documentFetchRuntime);
    record = { ...record, url: fetched.finalUrl,
      ...sourceClassification(fetched.finalUrl, candidate.declared_class, identity.publisher_host) };
    const hash = createHash("sha256").update(fetched.bytes).digest("hex");
    if (new TextDecoder("ascii").decode(fetched.bytes.slice(0, 5)) === "%PDF-") {
      const index = await (runtime.extractPdf ?? extractAuditablePdf)({
        doi: identity.doi, title: identity.title, identity, canonicalUrl: fetched.finalUrl, bytes: fetched.bytes,
        onInspection: (inspection) => {
          record = { ...record, state: inspection.state, sections_observed: inspection.sections_observed,
            completeness: inspection.completeness };
        },
        onIdentity: (verification) => { record.identity_verification = verification; },
        ...(workingPaper === undefined ? {} : { workingPaper }),
        ...(printLookup === undefined ? {} : { printLookup }),
        ...(nberLookup === undefined ? {} : { nberLookup }),
        onIdentityLimit: (limitation) => { record.limitations = [...record.limitations ?? [], limitation]; }
      });
      if (index === undefined) {
        if (record.completeness === "unavailable") record.state = "IDENTITY_MISMATCH";
        return { candidate: record };
      }
      const admission = admitFullText(index.blocks);
      record = { ...record, state: index.pdf_body_review === true ? "FULL_TEXT_READABLE" : admission.state, sections_observed: index.pdf_body_review === true ? record.sections_observed : admission.sections_observed,
        completeness: index.pdf_body_review === true ? "full_text" : admission.completeness, identity_verification: index.source.identity_verification === "pii_exact" ? "pii_exact" : index.source.identity_verification === "doi_exact" ? "doi_exact" : "title_match" };
      return { candidate: record, ...(record.state === "FULL_TEXT_READABLE"
        ? { index: { ...index, source: { ...index.source, provider: "direct_candidate" } } } : {}) };
    }
    const type = fetched.contentType?.split(";")[0]?.trim().toLowerCase();
    if (!["text/html", "application/xhtml+xml", "text/plain"].includes(type ?? "")) {
      throw new DiscoveredDocumentError("unsupported_content", "Candidate content type is unsupported");
    }
    const charset = fetched.contentType?.match(/;\s*charset\s*=\s*["']?([^;"'\s]+)/iu)?.[1] ?? "utf-8";
    let decoder: TextDecoder;
    try { decoder = new TextDecoder(charset, { fatal: false }); } catch { decoder = new TextDecoder("utf-8", { fatal: false }); }
    const raw = decoder.decode(fetched.bytes)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, "");
    const isHtml = type !== "text/plain";
    const extracted = isHtml ? extractHtmlText(raw) : { text: raw };
    const inspected = inspectCandidateText(record, identity, extracted, hash, isHtml ? "html_text" : "plain_text", isHtml ? raw : undefined);
    // W48: the same decoded page the index was admitted from, only when asked for and only once it is admitted.
    return isHtml && runtime.keepHtmlMarkup === true && inspected.index !== undefined
      ? { ...inspected, markup: { html: raw, embedded: inspected.candidate.extraction === "embedded_block" } }
      : inspected;
  } catch (error) {
    const status = error instanceof UpstreamHttpError ? error.status : undefined;
    const state = status === 401 || status === 402 ? "PAYWALL_OR_LOGIN_REQUIRED"
      : status === 404 || status === 410 ? "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH"
        : status === 429 || status !== undefined && status >= 500 || error instanceof DiscoveredDocumentError && error.code === "transport" ? "PROVIDER_UNAVAILABLE" : "CANDIDATE_FOUND_FETCH_BLOCKED";
    return { candidate: { ...record, state }, failure: upstreamFailureDetails(error) };
  }
}

/** Client search-index text is inspected locally; its URL is provenance only. */
export async function acquireSuppliedCandidateFullText(
  supplied: CandidateText,
  identity: FrozenArticleIdentity,
  abstractText: string | undefined,
  runtime: Pick<CandidateFullTextRuntime, "now"> = {},
  workingPaper?: SsrnWorkingPaperLookup,
  printLookup?: PrintArticleLookup,
  nberLookup?: NberLookup
): Promise<{ candidate: FullTextCandidate; index?: AuditableDocumentIndex; abstractVerified?: boolean }> {
  const record: FullTextCandidate = {
    url: supplied.url, ...sourceClassification(supplied.url, undefined, identity.publisher_host),
    retrieval_provider: "client_search_index", state: "IDENTITY_MISMATCH", identity_verification: "not_verified",
    sections_observed: [], completeness: "unavailable", retrieved_at: (runtime.now?.() ?? new Date()).toISOString()
  };
  // The first 300 compact characters of the abstract, or all of a shorter one, must appear in the copy. An abstract
  // under 80 compact characters is too short to identify a paper, so the check is skipped and the result says so.
  const abstract = compactIdentityText(extractHtmlText(abstractText ?? "").text);
  const abstractCheckable = abstract.length >= 80;
  if (abstractCheckable && !compactIdentityText(supplied.text).includes(abstract.slice(0, 300))) {
    return { candidate: { ...record, limitations: [
      "The supplied text does not contain the study's abstract (its first 300 compact normalized characters, or all of a shorter one); the exact abstract cross-check failed."
    ] } };
  }
  let checked: { candidate: FullTextCandidate; index?: AuditableDocumentIndex };
  try {
    const hash = createHash("sha256").update(supplied.text, "utf8").digest("hex");
    checked = inspectCandidateText(record, identity, { text: supplied.text }, hash, "plain_text");
    if (workingPaper !== undefined && (checked.candidate.state === "IDENTITY_MISMATCH" ||
        "paper" in workingPaper && checked.candidate.identity_verification === "title_match")) {
      const matched = "limitation" in workingPaper ? workingPaper : matchSsrnWorkingPaper(workingPaper.paper, [supplied.text], true);
      if ("limitation" in matched) {
        checked = { candidate: { ...record, limitations: [...checked.candidate.limitations ?? [], matched.limitation] } };
      } else if ("paper" in workingPaper) {
        checked = inspectCandidateText(record, { ...identity, title: workingPaper.paper.title }, { text: supplied.text }, hash,
          "plain_text", undefined, matched.version);
      }
    }
    if (checked.candidate.state === "IDENTITY_MISMATCH" && printLookup !== undefined) {
      const match = await matchPrintArticle(supplied.text, undefined, printLookup);
      if (match !== undefined) {
        if ("limitation" in match) checked.candidate.limitations = [...checked.candidate.limitations ?? [], match.limitation];
        else checked = inspectCandidateText(record, { ...identity, title: match.title }, { text: supplied.text }, hash, "plain_text", undefined, match.version);
      }
    }
    if (checked.candidate.state === "PARTIAL_TEXT_READABLE" && nberLookup !== undefined && identity.doi !== undefined) {
      const match = await matchNberWorkingPaper(identity.doi, supplied.text, undefined, nberLookup);
      if ("limitation" in match) checked.candidate.limitations = [...checked.candidate.limitations ?? [], match.limitation];
      else {
        const parts = verifiedPdfParts([supplied.text]);
        if (parts === undefined || parts.filter(({ section }) => section === PDF_ARTICLE_BODY_SECTION)
          .reduce((length, part) => length + part.text.length, 0) < FULL_TEXT_BODY_MIN_CHARACTERS) {
          checked.candidate.limitations = [...checked.candidate.limitations ?? [],
            "NBER working-paper body check: the supplied text lacks an intact Article body and references under the existing body-review guard. Try the complete numbered copy."];
        } else {
          // Reuse exactly the PDF guard's body boundaries, without inventing any page marks.
          const blocks = parts.flatMap((part) => textBlocks(part.text).map((block) => ({
            ...block, section_path: [part.section!]
          }))).map((block, i) => ({
            ...block, block_id: "direct_" + String(i + 1).padStart(6, "0") + "_" + block.text_sha256.slice(0, 12)
          }));
          const index = auditableDocumentIndexSchema.parse({
            source: { provider: "client_supplied", primary_identifier: identity.doi, doi: identity.doi,
              canonical_url: record.url, title: match.title, version: match.version, format: "plain_text",
              content_sha256: hash, document_completeness: "full_text_with_body", identity_verification: "title_match" },
            blocks, section_paths: [...new Map(blocks.map((block) => [JSON.stringify(block.section_path), block.section_path])).values()],
            pdf_body_review: true
          });
          checked = { candidate: { ...checked.candidate, state: "FULL_TEXT_READABLE", completeness: "full_text" }, index };
        }
      }
    }
  } catch {
    checked = { candidate: { ...record, state: "CANDIDATE_FOUND_FETCH_BLOCKED",
      limitations: ["The supplied text could not be indexed within the document's structural limits."] } };
  }
  if (!abstractCheckable) {
    checked.candidate.limitations = [...(checked.candidate.limitations ?? []), abstract.length === 0
      ? "The exact abstract cross-check was skipped because the existing Europe PMC identifier-search record carries no abstract."
      : "The exact abstract cross-check was skipped because the study's abstract is too short to identify it."];
  }
  return { ...checked, abstractVerified: abstractCheckable };
}

function inspectCandidateText(
  record: FullTextCandidate,
  identity: FrozenArticleIdentity,
  extracted: { text: string; title?: string; doi?: string },
  hash: string,
  format: "html_text" | "plain_text",
  html?: string,
  matchedWorkingVersion?: string
): { candidate: FullTextCandidate; index?: AuditableDocumentIndex } {
  const conflict = workingPaperConflict(identity.doi, extracted.text);
  if (conflict !== undefined) return { candidate: { ...record, state: "IDENTITY_MISMATCH", limitations: [conflict] } };
  let declarationText = extracted.text;
  let citationDoi = extracted.doi;
  let verification = matchedWorkingVersion === undefined ? verifyArticleIdentity(identity, extracted.text, extracted.title,
    extracted.doi === undefined ? {} : { citation_doi: extracted.doi }) : "title_match" as const;
  let blocks = textBlocks(extracted.text);
  let admission = admitFullText(blocks);
  // Whole-page inspection retains the original identity and admission rules.
  if (matchedWorkingVersion === undefined && (verification === undefined || admission.state !== "FULL_TEXT_READABLE")) {
    const embedded = uniqueEmbeddedBlock(extracted.text, identity);
    if (embedded !== undefined) {
      const text = splitInlineHeadings(embedded);
      declarationText = text;
      citationDoi = undefined;
      verification = verifyArticleIdentity(identity, text);
      blocks = textBlocks(text);
      admission = admitFullText(blocks);
      record = { ...record, extraction: "embedded_block", limitations: [
        "Inline heading extraction recognizes structural labels in English, French, Spanish, Portuguese, German and Italian; other forms remain partial."
      ] };
    }
  }
  // Access structures explain failure only after both possible inspections.
  const accessState = verification === undefined || admission.state !== "FULL_TEXT_READABLE"
    ? html === undefined ? undefined : htmlAccessState(html, extracted.text) : undefined;
  if (verification === undefined && accessState === undefined) record.limitations = [...record.limitations ?? [],
    articleIdentityDiagnostic(identity, declarationText, record.extraction === "embedded_block" ? undefined : extracted.title,
      citationDoi === undefined ? {} : { citation_doi: citationDoi })];
  record = { ...record, state: accessState ?? (verification === undefined ? "IDENTITY_MISMATCH" : admission.state),
    identity_verification: verification ?? "not_verified",
    ...(verification === undefined ? {} : { sections_observed: admission.sections_observed, completeness: admission.completeness }) };
  if (verification === undefined || record.state !== "FULL_TEXT_READABLE") return { candidate: record };
  const version = matchedWorkingVersion ?? workingPaperVersionForJournal(identity.doi, declarationText, citationDoi) ?? manuscriptVersion(record.url, declarationText);
  const index = auditableDocumentIndexSchema.parse({
    source: { provider: record.retrieval_provider === "client_search_index" ? "client_supplied" : "direct_candidate",
      primary_identifier: identity.doi ?? identity.pmcid ?? identity.pmid, canonical_url: record.url,
      ...(identity.doi === undefined ? {} : { doi: identity.doi }),
      ...(identity.pmcid === undefined ? {} : { pmcid: identity.pmcid }), ...(identity.pmid === undefined ? {} : { pmid: identity.pmid }),
      ...(identity.title === undefined ? {} : { title: identity.title }),
      ...(version === undefined ? {} : { version }), format,
      content_sha256: hash, document_completeness: "full_text_with_body", identity_verification: verification },
    blocks, section_paths: [...new Map(blocks.map((block) => [JSON.stringify(block.section_path), block.section_path])).values()]
  });
  rememberDocumentDeclaredDoi(index, declaredArticleDoi(declarationText, { citation_doi: citationDoi }));
  return { candidate: record, index };
}

/**
 * W48 table facts (point 2.2): whether one element's own markup, a part of an admitted page, passes the identity check the
 * page passed (the same extraction and verifyArticleIdentity as inspectCandidateText, nothing weaker).
 */
export function htmlFragmentIdentifiesArticle(identity: FrozenArticleIdentity, fragment: string): boolean {
  const extracted = extractHtmlText(fragment);
  return verifyArticleIdentity(identity, extracted.text, extracted.title,
    extracted.doi === undefined ? {} : { citation_doi: extracted.doi }) !== undefined;
}

function uniqueEmbeddedBlock(text: string, identity: FrozenArticleIdentity): string | undefined {
  const identifiers = [...(identity.doi === undefined ? [] : [compactIdentityText(identity.doi)]),
    ...(compactIdentityText(identity.pii ?? "").length >= 10 ? [compactIdentityText(identity.pii!)] : []),
    ...titleVariants(identity.title, ...(identity.title_variants ?? [])).map(compactIdentityText).filter((title) => title.length >= 24)];
  let selected: string | undefined;
  for (const line of textLines(text)) {
    if (line.length < FULL_TEXT_BODY_MIN_CHARACTERS) continue;
    const front = compactIdentityText(line.slice(0, 2_000));
    if (!identifiers.some((identifier) => front.includes(identifier))) continue;
    if (selected !== undefined) return undefined;
    selected = line;
  }
  return selected;
}

const inlineHeadingPattern = new RegExp(`(?<!\\p{L})(?:${INLINE_SECTION_HEADINGS
  .map((heading) => heading.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")).join("|")})(?!\\p{L})`, "giu");
function splitInlineHeadings(text: string): string {
  return text.replace(inlineHeadingPattern, (heading: string, offset: number) => {
    const caps = heading === heading.toUpperCase();
    if (caps) return `\n${heading}\n`;
    const sentenceCase = heading === heading[0]!.toUpperCase() + heading.slice(1).toLowerCase();
    const titleCase = heading.split(" ").every((word) =>
      word === word[0]!.toUpperCase() + word.slice(1).toLowerCase() || ["and", "et", "y", "e", "und", "&"].includes(word));
    let previous = offset - 1;
    while (previous >= 0 && /\s/u.test(text[previous]!)) previous -= 1;
    while (previous >= 0 && /["'”’)]/u.test(text[previous]!)) previous -= 1;
    const afterSentence = previous >= 0 && /\p{STerm}/u.test(text[previous]!);
    const beforeCapital = /^\s*(?:[:.]\s*)?\p{Lu}/u.test(text.slice(offset + heading.length));
    return (sentenceCase || titleCase) && afterSentence && beforeCapital ? `\n${heading}\n` : heading;
  });
}

function decodeEntities(text: string): string {
  const named: Record<string, string> = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    agrave: "à", aacute: "á", acirc: "â", atilde: "ã", auml: "ä", aring: "å", aelig: "æ", ccedil: "ç",
    egrave: "è", eacute: "é", ecirc: "ê", euml: "ë", igrave: "ì", iacute: "í", icirc: "î", iuml: "ï",
    ntilde: "ñ", ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ", ouml: "ö", oslash: "ø",
    ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü", yacute: "ý", yuml: "ÿ", szlig: "ß",
    rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…",
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", mu: "μ", pi: "π", sigma: "σ", omega: "ω", minus: "−"
  };
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]{2,12});/giu, (whole, entity: string) => {
    if (!entity.startsWith("#")) {
      const decoded = named[entity.toLowerCase()];
      return decoded === undefined ? whole : entity[0] === entity[0]?.toUpperCase() ? decoded.toUpperCase() : decoded;
    }
    const code = entity.toLowerCase().startsWith("#x") ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
  });
}
// The tags that break the stored text's lines, as at 06b96b14 and before (the recheck of #417): the blocks, and strong
// and b, which set a page's run-in headings ("<b>Methods</b> We enrolled…") and its access labels ("<strong>Subscription
// required</strong> to read…"), so full-text admission and the paywall labels read each on a line of its own. The
// source's own line breaks stay too. Any other tag reads as a space. This layout serves admission, the paywall labels
// and the blocks the AI reads; the quote lookup reads its lines run on within a section (source-lines.ts), so a line
// break here is never a sentence's end.
const LINE_TAG_OPEN = /<\/?(?:h[1-6]|p|div|section|article|li|tr|br|title|strong|b)\b/giu;
// What HTML's tokenizer takes out of the text, up to the next ">": a tag ("<" and a letter), an end tag or, after "</"
// and anything else, a bogus comment ("</ p>", "</ br>"), and a declaration or a processing instruction ("<!", "<?"). A
// "<" before anything else is text, as a browser shows it, so "(p<0.05)", "a < b" and "(q>0.1)" keep their words.
const TAG_OPEN = /<(?:[A-Za-z]|[/!?])/gu;
const SUPERSCRIPT_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** A superscript of digits (a citation, "12,14–16", or a power, "−3") in Unicode's superscripts, as it is printed. */
function superscript(element: string, inner: string): string {
  const text = decodeEntities(withoutTags(inner)).replace(/\s+/gu, "");
  if (!/^[+−‐-—-]?\d+(?:[,−‐-—-]\d+)*$/u.test(text)) return element;
  return text.replace(/\d/gu, (digit) => SUPERSCRIPT_DIGITS[Number(digit)]!)
    .replace(/[−‐-—-]/gu, "⁻").replace(/\+/gu, "⁺");
}
/** Small static extractor: block tags, and strong and b, keep heading, label and paragraph lines (LINE_TAG).
 * Scripts, templates, hidden blocks and navigation never supply article text.
 * No script execution, subresource requests, cookies, or browser rendering. */
export function extractHtmlText(html: string): { text: string; title?: string; doi?: string } {
  const meta = new Map<string, string>();
  for (const tag of startTags(html, "meta")) {
    const attributes = new Map<string, string>();
    for (const attribute of tag.matchAll(/(?<![\w:-])([\w:-]+)\s*=\s*(["'])(.*?)\2/gsu)) {
      attributes.set(attribute[1]!.toLowerCase(), attribute[3]!);
    }
    const name = attributes.get("name")?.toLowerCase();
    const content = attributes.get("content");
    if (name !== undefined && content !== undefined) meta.set(name, content);
  }
  const citationTitle = meta.get("citation_title");
  const h1 = firstElementBody(html, "h1");
  const title = citationTitle ?? (h1 === undefined ? undefined : withoutTags(h1, " "));
  // Removal repeats, so nested or split markup does not reassemble a comment or script (repeatUntilStable's limit aside).
  const visible = repeatUntilStable(repeatUntilStable(html, stripComments),
    (text) => replaceElementBlocks(text, UNREAD_ELEMENTS, () => true, () => ""));
  const unhidden = HIDDEN_ATTRIBUTE.test(visible)
    ? replaceElementBlocks(visible, ANY_ELEMENT, (tag) => HIDDEN_ATTRIBUTE.test(tag), () => "") : visible;
  const withSuperscripts = replaceElementBlocks(unhidden, "sup", () => true, superscript);
  const laidOut = replaceMarkupSpans(withSuperscripts, LINE_TAG_OPEN, "\n");
  return { text: decodeEntities(withoutTags(laidOut, " ")).replace(/[ \t\f\v]+/gu, " ").replace(/(?<!\s)\s*\n\s*/gu, "\n").trim(),
    ...(title === undefined ? {} : { title: decodeEntities(title).replace(/\s+/gu, " ").trim() }),
    ...(meta.get("citation_doi") === undefined ? {} : { doi: decodeEntities(meta.get("citation_doi")!) }) };
}
/**
 * The start tags of the named elements in a page's markup, each from its "<" to the ">" that ends it, a ">" inside a
 * quoted value aside: what /<(?:names)\b(?:[^>"']|"[^"]*"|'[^']*')*>/giu matches, in the same order, with `names` the
 * pattern's own alternation of names, such as "a|link".
 *
 * That pattern started over at every "<name" of a page whose tags never end ("<a <a <a" up to one open quote, say) and
 * read on to the page's end each time, so its time grew with the square of the page's size: 11 seconds on 128 KB,
 * timed on its own on 13 Nov 2026 (pull request 441 had listed it as known and queued). Here the page's ">" and quotes
 * are listed once, and where a tag read on from each of them ends is settled once, from the last back.
 */
export function* startTags(html: string, names: string): Generator<string> {
  const open = new RegExp(`<(?:${names})\\b`, "giu");
  let tag = open.exec(html);
  if (tag === null) return;
  // Every ">" and quote from the first such name on: where a tag may end, and where a quoted value opens or closes.
  const marks: number[] = [];
  for (let at = tag.index; at < html.length; at += 1) {
    const code = html.charCodeAt(at);
    if (code === 62 || code === 34 || code === 39) marks.push(at);
  }
  // For each mark, the ">" that ends a tag read on from it outside any quoted value, or -1 when a quote stays open or
  // the text runs out first. A quote's is that of the mark after the quote that closes it; past the last mark, none.
  const ends = new Int32Array(marks.length + 1).fill(-1);
  let double = -1;
  let single = -1;
  for (let mark = marks.length - 1; mark >= 0; mark -= 1) {
    const code = html.charCodeAt(marks[mark]!);
    if (code === 62) ends[mark] = marks[mark]!;
    else if (code === 34) {
      ends[mark] = double < 0 ? -1 : ends[double + 1]!;
      double = mark;
    } else {
      ends[mark] = single < 0 ? -1 : ends[single + 1]!;
      single = mark;
    }
  }
  let mark = 0;
  for (; tag !== null; tag = open.exec(html)) {
    const from = tag.index + tag[0].length;
    while (mark < marks.length && marks[mark]! < from) mark += 1;
    const end = ends[mark]!;
    // A name whose tag never ends is no tag, and the next name is looked for after it, as the pattern did.
    if (end < 0) continue;
    yield html.slice(tag.index, end + 1);
    open.lastIndex = end + 1;
  }
}
/**
 * Every tag replaced (by nothing, or by a space between words), again until nothing changes, so split markup can't
 * reassemble one (CodeQL, #417). A "<" still opening a tag (an unclosed one at the end) goes too, as a browser drops it,
 * so the text never holds the start of a tag.
 */
function withoutTags(html: string, replacement = ""): string {
  return repeatUntilStable(html, (text) => replaceMarkupSpans(text, TAG_OPEN, replacement))
    .replace(/<(?=[A-Za-z!/?])/gu, "");
}

// Each pass reads the whole text and may take off only one layer of split markup ("<scr<script></script>ipt>"), so a
// page made of thousands of layers would hold the server for minutes. No real page needs more than a few passes. What
// is left after the last one is read as text: withoutTags drops every "<" that could still begin a tag.
const MAXIMUM_PASSES = 20;
function repeatUntilStable(text: string, change: (value: string) => string): string {
  let current = text;
  for (let pass = 0; pass < MAXIMUM_PASSES; pass += 1) {
    const previous = current;
    current = change(current);
    if (current === previous) break;
  }
  return current;
}

// The old expressions consumed up to the first closing angle. Search for
// that angle once per span; a later opener cannot close when the first
// one has no closer. Do not trim the source or invent a closing tag.
function replaceMarkupSpans(text: string, opening: RegExp, replacement: string): string {
  const kept: string[] = [];
  let from = 0;
  opening.lastIndex = 0;
  for (let match; (match = opening.exec(text)) !== null;) {
    const close = text.indexOf(">", opening.lastIndex);
    if (close < 0) break;
    kept.push(text.slice(from, match.index), replacement);
    from = close + 1;
    opening.lastIndex = from;
  }
  opening.lastIndex = 0;
  kept.push(text.slice(from));
  return kept.join("");
}

function stripComments(text: string): string {
  const kept: string[] = [];
  let from = 0;
  for (;;) {
    const open = text.indexOf("<!--", from);
    if (open < 0) break;
    const close = text.indexOf("-->", open + 4);
    if (close < 0) break;
    kept.push(text.slice(from, open));
    from = close + 3;
  }
  kept.push(text.slice(from));
  return kept.join("");
}

type ElementTag = { name: string; text: string; start: number; end: number; closing: boolean };
const ANY_ELEMENT = "[a-z][\\w:-]*";
/** The start and end tags of the elements `names` allows (as startTags takes them), in the page's order. */
function* elementTags(html: string, names: string): Generator<ElementTag> {
  // Use the quote-aware, linear start-tag reader already used for metadata.
  // Read closers independently: a malformed tag inside script text must
  // not consume a real script closing tag. Merge the two ordered streams.
  const closing = html.matchAll(new RegExp(`</(${names})(?![\\w:-])\\s*>`, "giu"));
  let close = closing.next();
  const closeTag = (match: RegExpMatchArray): ElementTag => ({
    name: match[1]!.toLowerCase(), text: match[0], start: match.index!, end: match.index! + match[0].length, closing: true
  });
  let at = 0;
  for (const text of startTags(html, names)) {
    const start = html.indexOf(text, at);
    const end = start + text.length;
    at = end;
    while (!close.done && close.value.index! < start) {
      yield closeTag(close.value);
      close = closing.next();
    }
    const name = /^<([a-z][\w:-]*)/iu.exec(text)![1]!.toLowerCase();
    yield { name, text, start, end, closing: false };
  }
  while (!close.done) {
    yield closeTag(close.value);
    close = closing.next();
  }
}

export function firstElementBody(html: string, name: string): string | undefined {
  let from: number | undefined;
  for (const tag of elementTags(html, name)) {
    if (tag.name !== name) continue;
    if (tag.closing && from !== undefined && tag.start >= from) return html.slice(from, tag.start);
    if (!tag.closing && from === undefined) from = tag.end;
  }
  return undefined;
}

const UNREAD_ELEMENTS = "script|style|template|noscript|nav|footer";
const HIDDEN_ATTRIBUTE = /\shidden(?=\s|=|>)|aria-hidden\s*=\s*["']true["']|style\s*=\s*["'][^"']*display\s*:\s*none/iu;

// Pair the earliest qualifying opener of each name with its first closer,
// as the old non-greedy expressions did. Sort completed spans by opening
// position and skip overlaps, preserving leftmost replacement order. An
// opener inside a completed span goes with it: left open there, it must not
// stand in for a later element of its own name ("<div hidden><p hidden></div><p hidden>x</p>").
function replaceElementBlocks(html: string, names: string, select: (tag: string) => boolean,
  replace: (element: string, body: string) => string): string {
  // "nav" also starts "<nav-bar>", an element of its own.
  const named = new RegExp(`^(?:${names})$`, "iu");
  const opened = new Map<string, ElementTag>();
  const spans: Array<{ open: ElementTag; close: ElementTag }> = [];
  for (const tag of elementTags(html, names)) {
    if (!tag.closing) {
      if (!opened.has(tag.name) && named.test(tag.name) && select(tag.text)) opened.set(tag.name, tag);
    } else {
      const open = opened.get(tag.name);
      if (open !== undefined && tag.start >= open.end) {
        spans.push({ open, close: tag });
        opened.delete(tag.name);
        for (const [name, inner] of opened) if (inner.start > open.start) opened.delete(name);
      }
    }
  }
  spans.sort((a, b) => a.open.start - b.open.start);
  const kept: string[] = [];
  let at = 0;
  for (const { open, close } of spans) {
    if (open.start < at) continue;
    kept.push(html.slice(at, open.start), replace(html.slice(open.start, close.end), html.slice(open.end, close.start)));
    at = close.end;
  }
  kept.push(html.slice(at));
  return kept.join("");
}
function htmlAccessState(html: string, text: string): "PAYWALL_OR_LOGIN_REQUIRED" | "CANDIDATE_FOUND_FETCH_BLOCKED" | undefined {
  const loginLabels = ["sign in to read", "log in to read", "login required", "subscription required", "purchase access", "subscribe to read", "paywall", "accès réservé aux abonnés", "iniciar sesión para leer", "acesso restrito", "anmeldung erforderlich", "accesso riservato"];
  if (/<input\b[^<>]*type\s*=\s*["']password["']/iu.test(html)) return "PAYWALL_OR_LOGIN_REQUIRED";
  const blockedLabels = ["just a moment...", "just a moment", "verify you are human", "checking your browser", "enable javascript", "please enable javascript", "javascript is required", "access denied", "captcha"];
  let blocked = false;
  for (const line of textLines(text)) {
    const label = line.trim().toLowerCase();
    if (loginLabels.includes(label)) return "PAYWALL_OR_LOGIN_REQUIRED";
    if (blockedLabels.includes(label)) blocked = true;
  }
  if (blocked ||
      /<(?:div|form|iframe)\b[^<>]*(?:id|class|src)\s*=\s*["'][^"']*(?:cf-challenge|challenge-form|g-recaptcha|h-captcha|challenges\.cloudflare\.com)[^"']*["']/iu.test(html) ||
      (/<script\b/iu.test(html) && text.length < 100)) return "CANDIDATE_FOUND_FETCH_BLOCKED";
  return undefined;
}
function textBlocks(text: string): AuditableDocumentBlock[] {
  const blocks: AuditableDocumentBlock[] = [];
  let path: string[] = [];
  for (const raw of textLines(text)) {
    const line = raw.trim();
    if (!line) continue;
    if (sectionKind(line) !== undefined) { path = [line]; continue; }
    for (let offset = 0; offset < line.length; offset += 190_000) {
      if (blocks.length >= 100_000) throw new Error("Candidate exceeds the document block limit");
      const chunk = line.slice(offset, offset + 190_000);
      const hash = createHash("sha256").update(chunk).digest("hex");
      blocks.push({ block_id: `direct_${String(blocks.length + 1).padStart(6, "0")}_${hash.slice(0, 12)}`,
        kind: sectionKind(path[0] ?? "") === "abstract" ? "abstract" : "paragraph", section_path: path,
        text: chunk, text_sha256: hash });
    }
  }
  return blocks;
}

// A capped response with millions of short lines must not create millions of
// strings/blocks before the document schema can enforce its cardinality cap.
function* textLines(text: string): Generator<string> {
  let offset = 0;
  while (offset <= text.length) {
    const end = text.indexOf("\n", offset);
    if (end === -1) { yield text.slice(offset); return; }
    yield text.slice(offset, end);
    offset = end + 1;
  }
}

import { contactDetailKinds } from "../atlas/contact-check.js";
import { withoutSourceIdentifiers } from "./research-identifiers.js";
import { screenPrivateText, type PrivacyScreenReasonCode } from "../lessons/privacy-screen.js";

/**
 * One findings text through the screen above: wrapping quotation marks and the forms a study summary carries set
 * aside, then the lesson queue's screen; the first rule the text breaks, or undefined. The Atlas's checks on the texts
 * the owner accepts (findings/acceptance-checks.ts) use the same screen.
 */
export function screenFindingsText(value: string, field = ""): PrivacyScreenReasonCode | undefined {
  // A record can reach an accepted page without an intervening public preview.
  if (/(?:^|\.)record_citations\[/u.test(field) && contactDetailKinds(value).length > 0) return "direct_identifier";
  return screenPrivateText(withoutStudyForms(withoutWrappingQuotes(value)));
}

// A link's destination may hold one level of parentheses, as many DOIs do.
export const MARKDOWN_LINK = /\[([^[\]\n]{0,500})\]\(((?:[^\s()[\]]|\([^\s()[\]]{0,200}\)){1,2048})\)/gu;
export const BARE_URL = /https?:\/\/(?:[^\s<>()[\]{}]|\([^\s<>()[\]{}]{0,200}\)){1,2048}/gu;
// A decimal on its own, not one link of a dotted chain such as 01.23.45.67.
const DECIMAL = /(?<![\d.])\d{1,3}\.\d{1,3}(?!\d|\.\d)/gu;
const YEAR_RANGE = /(?<!\d)(?:1[89]|20)\d{2} ?- ?(?:1[89]|20)\d{2}(?!\d)/gu;
const APOSTROPHE_IN_WORD = /(?<=\p{L})['’](?=\p{L})/gu;
const WRAPPING_QUOTE = /["'\p{Pi}\p{Pf}]/u;
const PLACEHOLDER = "SOURCE";
// A PubMed record number in a search query: one to nine digits written straight before the bracketed field tag that
// names a record, [uid] or [pmid] in any case, and continuing no other number (no digit before it, through the spaces,
// dots, brackets and dashes a phone number runs through).
const PUBMED_RECORD_NUMBER = /(?<!\d[ .()-]*)\d{1,9}\[(?:uid|pmid)\]/giu;

/**
 * A search query as the privacy screen reads it, in search queries only: each PubMed record number becomes "SOURCE",
 * as "PMID 40123456" does in any text, so a search for records by their numbers ("40123456[uid]") is not read as a
 * phone number, while "555 123 4567[uid]", a longer run and a number before another field's tag still are (review
 * finding 11). Exact and structural.
 */
export function withoutPubMedRecordNumbers(query: string): string {
  return query.replace(PUBMED_RECORD_NUMBER, PLACEHOLDER);
}

/**
 * A text with the forms a study summary legitimately carries set aside for the privacy screen: links to a study's or
 * a video's own page keep their text, a bare study link becomes "SOURCE", and so does a DOI, a PMID or PMCID and an NCT
 * number in its exact shape (research-identifiers.ts; not one whose number the text goes on with), a year range
 * "YEARS", a statistic-shaped decimal "N", and an apostrophe inside a word goes. Each rule is exact and structural.
 * Other trial registries' numbers are set aside by the research dossier's screen only: a card's texts are public.
 */
export function withoutStudyForms(text: string): string {
  return withoutSourceIdentifiers(text
    .replace(MARKDOWN_LINK, (link, label: string, target: string) => isStudyLink(target) ? label : link)
    .replace(BARE_URL, (url) => {
      const bare = url.replace(/[.,;:!?]+$/u, "");
      return isStudyLink(bare) ? `${PLACEHOLDER}${url.slice(bare.length)}` : url;
    }), PLACEHOLDER)
    .replace(YEAR_RANGE, "YEARS")
    .replace(DECIMAL, "N")
    .replace(APOSTROPHE_IN_WORD, "");
}

function withoutWrappingQuotes(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && WRAPPING_QUOTE.test(text.charAt(start))) start += 1;
  while (end > start && WRAPPING_QUOTE.test(text.charAt(end - 1))) end -= 1;
  return text.slice(start, end);
}

/** A link to a study's or a video's own page: a DOI, PubMed, PubMed Central, Europe PMC, a trial record or YouTube. */
function isStudyLink(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username !== "" || url.password !== "" ||
    url.port !== "" || url.hash !== "") {
    return false;
  }
  const path = url.pathname;
  const noQuery = url.search === "";
  switch (url.hostname.toLowerCase()) {
    case "doi.org":
    case "dx.doi.org":
      return noQuery && /^\/10\.\d{4,9}\/./u.test(path);
    case "pubmed.ncbi.nlm.nih.gov":
      return noQuery && /^\/\d{1,9}\/?$/u.test(path);
    case "www.ncbi.nlm.nih.gov":
      return noQuery && /^\/pmc\/articles\/PMC\d{1,9}\/?$/iu.test(path);
    case "pmc.ncbi.nlm.nih.gov":
      return noQuery && /^\/articles\/PMC\d{1,9}\/?$/iu.test(path);
    case "europepmc.org":
      return noQuery && /^\/(?:article|abstract)\/(?:MED\/\d{1,9}|PMC\/PMC\d{1,9})\/?$/iu.test(path);
    case "clinicaltrials.gov":
    case "www.clinicaltrials.gov":
      return noQuery && /^\/(?:study|ct2\/show)\/NCT\d{8}\/?$/iu.test(path);
    case "youtube.com":
    case "www.youtube.com":
    case "m.youtube.com":
      return path === "/watch" && /^\?v=[A-Za-z0-9_-]{11}(?:&t=\d{1,6}s?)?$/u.test(url.search);
    case "youtu.be":
      return /^\/[A-Za-z0-9_-]{11}$/u.test(path) && /^(?:\?t=\d{1,6}s?)?$/u.test(url.search);
    default:
      return false;
  }
}

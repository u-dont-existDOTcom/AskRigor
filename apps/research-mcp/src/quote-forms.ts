// Bounded and closed to brackets and parentheses, so a long draft is read in linear time.
export const MARKDOWN_LINK = /\[[^[\]\n]{0,500}\]\(([^\s()[\]]{1,2048})\)/gu;
// The same link, by its text.
export const MARKDOWN_LINK_TEXT = /\[([^[\]\n]{0,500})\]\([^\s()[\]]{1,2048}\)/gu;

// Quotation marks a quote may come wrapped in, in any script's style.
const QUOTE_MARK = /["'\p{Pi}\p{Pf}]/u;
const SENTENCE_MARK = /\p{STerm}/u;

/**
 * A quote as the answer check compares it: as a caveat is, without the
 * quotation marks around it or its closing sentence mark. It is read from
 * each end, so its length bounds the work.
 */
export function quoteForm(quote: string, fold: (text: string) => string = caveatText): string {
  const text = fold(quote);
  let start = 0;
  let end = text.length;
  while (start < end && QUOTE_MARK.test(text.charAt(start))) start += 1;
  while (end > start && (QUOTE_MARK.test(text.charAt(end - 1)) || SENTENCE_MARK.test(text.charAt(end - 1)) ||
    text.charAt(end - 1) === " ")) end -= 1;
  return text.slice(start, end).trim();
}

/** A quote's two forms as the answer check compares them: each link by its target, and by its text. */
export function quoteForms(quote: string): [string, string] {
  return [quoteForm(quote.replace(MARKDOWN_LINK, "$1")), quoteForm(quote.replace(MARKDOWN_LINK_TEXT, "$1"))];
}

/** Whether two declared quotes are one sentence, compared as the answer check compares a quote: by link target or text. */
export function sameQuote(left: string, right: string): boolean {
  const [ours, theirs] = [quoteForms(left), quoteForms(right)];
  return ours.some((form, index) => /[\p{L}\p{N}]/u.test(form) && form === theirs[index]);
}

/** Text as the caveat check compares it: Unicode composition, quotes, dashes, emphasis, spacing and case ignored. */
export function caveatText(text: string): string {
  return casedCaveatText(text).toLowerCase();
}

/** caveatText with case kept, for a term written in capitals. */
export function casedCaveatText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u2018\u2019\u02BC]/gu, "'")
    .replace(/[\u201C\u201D]/gu, "\"")
    .replace(/[\u2013\u2014]/gu, "-")
    .replace(/[*_`]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}


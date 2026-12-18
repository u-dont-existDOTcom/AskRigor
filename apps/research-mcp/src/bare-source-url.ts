// A maximal candidate, not a guessed destination. Whitespace, angle brackets and the internal
// displayed-prose markers are structural boundaries. Punctuation and Unicode within the candidate stay intact.
export const BARE_SOURCE_URL = String.raw`https?://[^\s<>\u0000-\u0005]+`;

// A possible sentence suffix is a reason to ask for a delimiter, never a reason to cut an address.
function possibleSentenceEnd(link: string): number {
  let end = link.length;
  let balance = 0;
  for (const character of link) {
    if (character === "(") balance++;
    if (character === ")") balance--;
  }
  while (end > 0) {
    const last = link[end - 1]!;
    if (/[.,;:!?"'*\x60\]]/u.test(last)) end--;
    else if (last === ")" && balance < 0) { end--; balance++; }
    else break;
  }
  return end;
}

/** Gemini's bound: a shorter exact match must reach the first non-ASCII letter in the trailing letter/mark
 * run. If punctuation interrupts the run, keep the candidate intact and allow an exact match at or after
 * its first non-ASCII character. An ASCII sentence suffix likewise gives only a bound, not a destination. */
export function bareBoundaryBound(candidate: string): number | undefined {
  const end = possibleSentenceEnd(candidate);
  let from = end;
  for (const character of [...candidate.slice(0, end)].reverse()) {
    if (!/[\p{L}\p{M}]/u.test(character)) break;
    from -= character.length;
  }
  const first = candidate.slice(from, end).search(/[^\x00-\x7f]/u);
  if (first >= 0) return from + first;
  const nonAscii = candidate.search(/[^\x00-\x7f]/u);
  return nonAscii >= 0 ? nonAscii : end < candidate.length ? end : undefined;
}

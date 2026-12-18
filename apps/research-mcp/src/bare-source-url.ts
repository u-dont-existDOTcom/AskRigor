// A maximal candidate, not a guessed destination. Whitespace, angle brackets and the internal
// displayed-prose markers are structural boundaries. Punctuation and Unicode within the candidate stay intact.
export const BARE_SOURCE_URL = String.raw`https?://[^\s<>\u0000-\u0005]+`;

// A possible sentence suffix is a reason to ask for a delimiter, never a reason to cut an address.
export function possibleSentenceEnd(link: string): number {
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

/** Gemini's earliest possible end: the first non-ASCII character or the start of the final ASCII
 * sentence marks, whichever comes first. The bound is not itself a settled address. */
export function bareBoundaryBound(candidate: string): number | undefined {
  const end = possibleSentenceEnd(candidate);
  const nonAscii = candidate.search(/[^\x00-\x7f]/u);
  const bound = Math.min(nonAscii >= 0 ? nonAscii : Infinity, end < candidate.length ? end : Infinity);
  return Number.isFinite(bound) ? bound : undefined;
}

/** A shorter known address must not cut between two ASCII letters or digits (Auto|bahnbrücke). */
export function splitsAsciiWord(candidate: string, at: number): boolean {
  return /[A-Za-z0-9]/u.test(candidate[at - 1] ?? "") && /[A-Za-z0-9]/u.test(candidate[at] ?? "");
}

/** A declaration already gives the exact end; test the longest first and apply the bound at the cut. */
export function declaredBareAddress(candidate: string, declared: readonly string[], bound: number): string | undefined {
  return declared.find((source) => source.length >= bound && candidate.startsWith(source) &&
    !splitsAsciiWord(candidate, source.length));
}

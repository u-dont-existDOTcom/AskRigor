// The same URL boundaries serve the pre-emphasis tokenizer and the check. A prose dash is not an ASCII hyphen.
export const BARE_SOURCE_URL = String.raw`https?://[^\s<>\u0000\u0005\p{Pi}\p{Pf}،—–…؟؛।（）［］｛｝〈〉《》「」『』【】〔〕、。，．！？：；]+`;
export function trimSentenceEnd(link: string): string {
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
  return link.slice(0, end);
}

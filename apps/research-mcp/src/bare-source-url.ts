// The same URL boundaries serve the pre-emphasis tokenizer and the check. A prose dash is not an ASCII hyphen.
export const BARE_SOURCE_URL = String.raw`https?://[^\s<>\u0000\u0005\p{Pi}\p{Pf}،—–…؟؛।（）［］｛｝〈〉《》「」『』【】〔〕、。，．！？：；]+`;
export function trimSentenceEnd(link: string): string {
  let end = link;
  for (let previous = ""; previous !== end;) {
    previous = end;
    end = end.replace(/[.,;:!?"'*`\]]+$/u, "");
    if (end.endsWith(")") && (end.match(/\)/gu) ?? []).length > (end.match(/\(/gu) ?? []).length) end = end.slice(0, -1);
  }
  return end;
}


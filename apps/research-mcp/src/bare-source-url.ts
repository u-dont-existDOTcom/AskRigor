// The final check uses main's existing candidate pattern and sentence-end trim.
export const BARE_SOURCE_URL = String.raw`https?://[^\s<>\u0000\p{Pi}\p{Pf}،\u0005（）［］｛｝〈〉《》「」『』【】〔〕、。，．！？：；]+`;

// The Markdown renderer protects literal path characters until a real Markdown construct begins.
// This is a literal span, not the final check's candidate pattern or an address-end decision.
export const VERBATIM_BARE_URL = String.raw`https?://[^\s<>\u0000-\u0005]+`;

// A bare address ends before the punctuation that ends its sentence, as the gate trims a link's end (trimLinkEnd).
export function trimSentenceEnd(link: string): string {
  let end = link;
  for (let previous = ""; previous !== end;) {
    previous = end;
    end = end.replace(/[.,;:!?"'*`\]]+$/u, "");
    if (end.endsWith(")") && (end.match(/\)/gu) ?? []).length > (end.match(/\(/gu) ?? []).length) end = end.slice(0, -1);
  }
  return end;
}

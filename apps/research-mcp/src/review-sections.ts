import { atxHeading, closesFence, fenceOpening } from "./displayed-prose.js";

/** Strictly under 20,000 JavaScript (UTF-16) units, including Markdown and separators. */
const MAX_PART = 19_999;
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

export interface ReviewPart {
  heading: string | null;
  text: string;
  /** Where the body starts in this part, after its heading line if present. */
  bodyStart: number;
}

function splitOffset(text: string, start: number, end: number, bodyStart: number): number {
  let limit = start + MAX_PART;
  // Keep a complete scalar and a complete CRLF even on a last-resort cut.
  if (/[\uDC00-\uDFFF]/u.test(text.charAt(limit)) || text.slice(limit - 1, limit + 1) === "\r\n") limit--;
  // Exclude the heading's own newline and blank separator from candidate cuts.
  if (bodyStart > start) {
    start = bodyStart;
    while (start < limit && /\s/u.test(text[start]!)) start++;
    if (start >= limit) return limit;
  }
  const window = text.slice(start, limit);
  let paragraph = 0;
  let line = 0;
  for (const match of window.matchAll(/\r\n|[\r\n]/gu)) {
    const after = match.index + match[0].length;
    if (line > 0 && /^[\t ]*$/u.test(window.slice(line, match.index))) paragraph = after;
    line = after;
  }
  if (paragraph || line) return start + (paragraph || line);

  // A segmenter's last segment always ends at the end of its input, even in mid-sentence.
  const sample = text.slice(start, Math.min(end, limit + 2));
  let sentence = 0;
  for (const segment of sentences.segment(sample)) {
    const after = segment.index + segment.segment.length;
    if (after > window.length) break;
    sentence = after;
  }
  return sentence ? start + sentence : limit;
}

export function cutReviewParts(text: string): ReviewPart[] {
  const parts: ReviewPart[] = [];
  let start = 0;
  let heading: string | null = null;
  let bodyStart = 0;
  let section: { start: number; heading: string | null; bodyStart: number } = { start, heading, bodyStart };
  let fence: ReturnType<typeof fenceOpening>;
  function emit(stop: number) {
    parts.push({ heading, text: text.slice(start, stop), bodyStart: Math.max(0, Math.min(stop, bodyStart) - start) });
    start = stop;
  }
  function pack(end: number) {
    if (end === section.start) return;
    if (end - start > MAX_PART && section.start > start) emit(section.start);
    if (start === section.start) ({ heading, bodyStart } = section);
    while (end - start > MAX_PART) emit(splitOffset(text, start, end, bodyStart));
  }
  for (const match of text.matchAll(/[^\r\n]*(?:\r\n|[\r\n]|$)/gu)) {
    const line = match[0].replace(/[\r\n]+$/u, "").replace(/\t/gu, "    ");
    const indent = line.length - line.trimStart().length;
    if (indent > 3) continue;
    if (fence) {
      if (closesFence(line, indent, fence)) fence = undefined;
      continue;
    }
    fence = fenceOpening(line, indent);
    if (fence) continue;
    const bold = /^(\*\*|__)(\S(?:.*?\S)?)\1[ ]*$/u.exec(line.slice(indent));
    const title = atxHeading(line, indent) ?? (bold && !bold[2]!.includes(bold[1]!) ? bold[2] : undefined);
    if (title === undefined) continue;
    const bareHeading = section.bodyStart > section.start && !text.slice(section.bodyStart, match.index).trim();
    if (!bareHeading) pack(match.index);
    section = { start: bareHeading ? section.start : match.index, heading: title || null,
      bodyStart: match.index + match[0].length };
  }
  pack(text.length);
  if (start < text.length) emit(text.length);
  return parts;
}

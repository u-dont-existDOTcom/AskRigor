import MarkdownIt from "markdown-it";
import footnote from "markdown-it-footnote";
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";

import { BARE_SOURCE_URL } from "./bare-source-url.js";
import { LINK_CLOSE, LINK_OPEN, LINK_TARGET, NOT_PROSE } from "./displayed-prose.js";

const markdown = new MarkdownIt({ html: true }).use(footnote);
// Entries use the spelling in the answer, including Unicode and percent escapes.
markdown.normalizeLink = (url) => url;
// markdown-it's text rule stops at the colon after the scheme. Consume the remaining bare address as
// literal text before emphasis/escape rules can alter its path. Link labels/destinations, HTML and code
// keep their own parsing; silent link-label scanning must still see the closing bracket.
const bare = new RegExp(`^${BARE_SOURCE_URL}`, "iu");
markdown.inline.ruler.before("emphasis", "verbatim_bare_url", (state, silent) => {
  if (silent || state.linkLevel > 0 || state.src[state.pos] !== ":") return false;
  const scheme = /https?$/iu.exec(state.pending)?.[0];
  if (scheme === undefined) return false;
  const start = state.pos - scheme.length;
  const matched = bare.exec(state.src.slice(start, state.posMax))?.[0];
  if (matched === undefined) return false;
  let address = matched;
  // Leave a possible closing Markdown marker to markdown-it, which removes it only if paired with an opener.
  // An unmatched marker or one inside the destination remains literal, including a final underscore or tilde.
  const closing = /([*_~])[*_~]*(?=[.,;:!?"'\x60)\]]*$)/u.exec(matched);
  if (closing !== null) {
    const at = start + closing.index;
    const marker = closing[1]!.charCodeAt(0);
    if (state.delimiters.some((delimiter) => delimiter.marker === marker && delimiter.open) &&
        state.scanDelims(at, marker !== "_".charCodeAt(0)).can_close) {
      address = matched.slice(0, closing.index);
    }
  }
  if (address.length <= scheme.length + 3) return false;
  state.pending += address.slice(scheme.length);
  state.pos = start + address.length;
  return true;
});


const blocks = new Set(["p", "div", "li", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th", "br", "summary", "details", "dt", "dd", "figcaption", "tr", "caption",
  "hr", "section", "article", "header", "footer"]);
const omitted = new Set(["code", "pre", "img", "script", "style", "template", "textarea"]);
const clean = (text: string) => text.replace(/[\u0000\u0002-\u0005]/gu, "\uFFFD");

/** The final check's own-reading links and visible quotes come from the same rendered paragraphs.
 * Rendering here only produces a string. Parsing it never executes HTML or requests its resources.
 */
export function sourceLinkProse(draft: string): string[] {
  const fragment = parseFragment(markdown.render(draft));
  const lines: string[] = [];
  const parts: string[] = [];
  let insideAnchor = false;
  const flush = () => {
    if (insideAnchor) {
      parts.push(" ");
      return;
    }
    if (parts.length) lines.push(parts.join(""));
    parts.length = 0;
  };
  // An explicit stack also handles deeply nested HTML without consuming the JS call stack.
  type Event = DefaultTreeAdapterTypes.ChildNode | { after: string } | { endBlock: true };
  const stack: Event[] = [...fragment.childNodes].reverse();
  while (stack.length) {
    const node = stack.pop()!;
    if ("after" in node) {
      insideAnchor = false;
      parts.push(LINK_TARGET, node.after, LINK_CLOSE);
    } else if ("endBlock" in node) {
      flush();
    } else if ("value" in node) {
      parts.push(clean(node.value));
    } else if ("tagName" in node) {
      if (omitted.has(node.tagName) || node.attrs.some(({ name }) => name === "hidden")) {
        parts.push(NOT_PROSE);
        continue;
      }
      if (blocks.has(node.tagName)) {
        flush();
        stack.push({ endBlock: true });
      }
      if (node.tagName === "a") {
        const href = node.attrs.find(({ name }) => name === "href")?.value;
        if (href !== undefined) {
          insideAnchor = true;
          parts.push(LINK_OPEN);
          stack.push({ after: clean(href.trim()) });
        }
      }
      for (let index = node.childNodes.length - 1; index >= 0; index--) stack.push(node.childNodes[index]!);
    }
  }
  flush();
  return lines;
}

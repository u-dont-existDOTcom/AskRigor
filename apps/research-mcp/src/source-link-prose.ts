import MarkdownIt from "markdown-it";
import footnote from "markdown-it-footnote";
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";

import { LINK_CLOSE, LINK_OPEN, LINK_TARGET, NOT_PROSE } from "./displayed-prose.js";

const markdown = new MarkdownIt({ html: true }).use(footnote);
// Entries use the spelling in the answer, including Unicode and percent escapes.
markdown.normalizeLink = (url) => url;

const blocks = new Set(["p", "div", "li", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th", "br"]);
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
          stack.push({ after: clean(href) });
        }
      }
      for (let index = node.childNodes.length - 1; index >= 0; index--) stack.push(node.childNodes[index]!);
    }
  }
  flush();
  return lines;
}

import MarkdownIt from "markdown-it";
import footnote from "markdown-it-footnote";
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";

import { VERBATIM_BARE_URL } from "./bare-source-url.js";
import { LINK_CLOSE, LINK_OPEN, LINK_TARGET, NOT_PROSE } from "./displayed-prose.js";

const makeMarkdown = () => new MarkdownIt({ html: true }).use(footnote);
const markdown = makeMarkdown();
// Use the same parser's named rules, via the public Ruler API, to probe genuine inline constructs.
// A second ruler selects the probes without disabling any rules of the renderer.
const probeMarkdown = makeMarkdown();
probeMarkdown.inline.ruler.enableOnly(["link", "image", "backticks", "footnote_ref", "footnote_inline", "autolink", "html_inline"]);
const constructRules = probeMarkdown.inline.ruler.getRules("");
// Entries use the spelling in the answer, including Unicode and percent escapes.
markdown.normalizeLink = (url) => url;
// markdown-it's text rule stops at the colon after the scheme. Consume the remaining bare address as
// literal text before emphasis rules can alter its path, then decode Markdown escapes and entities.
// Link labels/destinations, HTML and code keep their own parsing; silent link-label scanning must still see the closing bracket.
const bare = new RegExp(`^${VERBATIM_BARE_URL}`, "iu");
markdown.inline.ruler.before("emphasis", "verbatim_bare_url", (state, silent) => {
  if (silent || state.linkLevel > 0 || state.src[state.pos] !== ":") return false;
  const scheme = /https?$/iu.exec(state.pending)?.[0];
  if (scheme === undefined) return false;
  const start = state.pos - scheme.length;
  const matched = bare.exec(state.src.slice(start, state.posMax))?.[0];
  if (matched === undefined) return false;
  let length = matched.length;
  const saved = state.pos;
  let lastEscaped = -1;
  for (let offset = scheme.length + 3; offset < matched.length; offset++) {
    const at = start + offset;
    const marker = state.src.charCodeAt(at);
    // Use markdown-it's own escape semantics, consuming both characters so an escaped
    // marker cannot close emphasis or start a construct. Consuming pairs preserves backslash parity.
    if (marker === 0x5c && at + 1 < state.posMax && state.md.utils.isMdAsciiPunct(state.src.charCodeAt(at + 1))) {
      // If an escape pair straddles the literal span, leave both characters to the parser.
      if (offset + 1 === matched.length) {
        length = offset;
        break;
      }
      lastEscaped = at + 1;
      offset++;
      continue;
    }
    // Leave closing marker runs to markdown-it wherever its delimiter rule can pair them.
    if ((marker === 0x2a || marker === 0x5f || marker === 0x7e) &&
        (state.src.charCodeAt(at - 1) !== marker || lastEscaped === at - 1) &&
        state.delimiters.some((delimiter) => delimiter.marker === marker && delimiter.open) &&
        state.scanDelims(at, marker !== 0x5f).can_close) {
      length = offset;
      break;
    }
    // Silent parser rules decide whether Markdown begins here; address punctuation alone does not.
    // Probes can revisit the rest of the bounded draft (quadratic for pathological repeated starts).
    state.pos = at;
    let parses: boolean;
    try {
      parses = constructRules.some((rule) => rule(state, true));
    } finally {
      state.pos = saved;
    }
    if (parses) {
      length = offset;
      break;
    }
  }
  const address = matched.slice(0, length);
  if (address.length <= scheme.length + 3) return false;
  state.pending += state.md.utils.unescapeAll(address).slice(scheme.length);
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

import { describe, expect, it } from "vitest";
import MarkdownIt from "markdown-it";
import footnote from "markdown-it-footnote";
import { sourceLinkProse } from "../apps/research-mcp/src/source-link-prose.js";
import { draftLinks } from "../apps/research-mcp/src/own-account-readings.js";
import { visibleText } from "../apps/research-mcp/src/displayed-prose.js";

const samples: Record<string, string> = {
  ordinary: "A [source](https://example.org/paper) and <https://example.org/second>.",
  reference: "A [source][ref].\n\n[ref]: https://example.org/paper",
  footnote: "Words[^a] after.\n\n[^a]: A [source](https://example.org/footnote).",
  nestedFootnote: "Words[^a].\n\n[^a]: Outer[^b].\n\n    More [outer](https://example.org/outer).\n\n[^b]: Inner [source](https://example.org/inner).",
  nestedDefinition: "One[^a].\n\n[^a]: Before.\n\n    [^b]: Nested [source](https://example.org/nested).\n\n    After[^b].",
  referenceContinuation: "[ref]: https://example.org/paper\nText continues [ref].\n===",
  malformedInline: "[ref]: https://example.org/paper\n\n[ref](bad destination) and [ref][missing].",
  escapedDestination: "[A](https://example.org/a\\z) [B](https://example.org/a\\(b\\))",
  blockquoteContinuation: "> quote\n    > literal [source](https://example.org/paper)",
  unclosedHtml: "Visible <!-- unclosed <em>word</em> and [source](https://example.org/paper).",
  imageAndRaw: "![https://example.org/alt](https://example.org/image.png) <img src=\"https://example.org/raw.png\" alt=\"https://example.org/raw-alt\"> <a href=\"https://example.org/raw-link\">Raw link</a>",
  scheme: "[bad](javascript:fixture) [encoded](java&#x73;cript:fixture) <a href=\"jav&#x61;script:fixture\">Bad raw link</a> [safe](https://example.org/safe)",
};
const render = new MarkdownIt({ html: true }).use(footnote);
const gemini = new MarkdownIt({ linkify: true });

describe("W153 Markdown dependency comparison", () => {
  it.each(Object.entries(samples))("records the same synthetic sample %s on each version", (name, sample) => {
    const lines = sourceLinkProse(sample);
    // HTML is a diagnostic string, never delivered as HTML or executed by this test.
    const geminiTokens = gemini.parse(sample, {}).flatMap(token =>
      (token.children ?? []).map(child => [child.type, child.content, child.attrGet("href"), child.attrGet("src")]));
    console.info("W153_MARKDOWN " + JSON.stringify({
      name, checkedLines: lines.map(visibleText), links: draftLinks(lines), parserHtml: render.render(sample), geminiTokens
    }));
    expect(Array.isArray(lines)).toBe(true);
  });

  it("counts only actual web source links and not image attributes, hidden prose, script, or javascript targets", () => {
    const answer = [
      "[source](https://example.org/safe)",
      "<a href=\"https://example.org/raw-link\">Safe raw link</a>",
      "[bad](javascript:fixture) [encoded](java&#x73;cript:fixture) <a href=\"jav&#x61;script:fixture\">Bad raw link</a>",
      "![https://example.org/alt](https://example.org/image.png)",
      "<img src=\"https://example.org/raw.png\" alt=\"https://example.org/raw-alt\">",
      "<script>https://example.org/script</script> <style>https://example.org/style</style>",
      "<span hidden>https://example.org/hidden</span>",
      "`https://example.org/code`"
    ].join("\n\n");
    const lines = sourceLinkProse(answer);
    expect(draftLinks(lines)).toEqual(["https://example.org/safe", "https://example.org/raw-link"]);
    const visible = lines.map(visibleText).join(" ");
    for (const suffix of ["alt", "image.png", "raw.png", "raw-alt", "script", "style", "hidden", "code"]) {
      expect(visible).not.toContain("https://example.org/" + suffix);
    }
  });
});

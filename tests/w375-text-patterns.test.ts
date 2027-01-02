import { describe, expect, it } from "vitest";
import { performance } from "node:perf_hooks";
import { replaceAngleMarkup } from "../packages/sources/src/angle-markup.js";
import { normalizedNoticeTitle, noticeTitlesMatch } from "../apps/research-mcp/src/publication-notices.js";
import { matchSsrnWorkingPaper } from "../packages/sources/src/ssrn-working-paper.js";
import { extractHtmlText, firstElementBody } from "../packages/sources/src/candidate-full-text.js";
import { manuscriptVersion } from "../packages/sources/src/full-text-admission.js";
import { syntheticArticleText } from "./helpers/synthetic-full-text.js";
import { screenPrivateText } from "../apps/research-mcp/src/lessons/privacy-screen.js";
import { contactPatternKind } from "../packages/evidence-repository/src/research-contribution-check.js";
import { leadPhrase } from "../apps/research-mcp/src/community-leads.js";
import { familyKey, familyPhrase } from "../apps/research-mcp/src/open-discovery.js";
import { contactDetailKinds } from "../apps/research-mcp/src/atlas/contact-check.js";
import { verifyStudyLiteral } from "../packages/sources/src/study-check-literal.js";
import { screenFailedSearch } from "../apps/research-mcp/src/research-error-log-entry.js";

const SIZE = 200_000;
// A very loose ceiling catches a blocking call, not a microbenchmark or a
// performance competition. Existing tests cover ordinary record semantics.
function withinLimit(run: () => void): void {
  const start = performance.now();
  run();
  expect(performance.now() - start).toBeLessThan(10_000);
}

describe("bounded text processing", () => {
  it("keeps the previous title and abstract normalization even on malformed markup", () => {
    const examples = [
      ["A <i>title</i> and <b>text</b>", "A title and text", "A  title  and  text "],
      ["p < 0.05", "p < 0.05", "p < 0.05"],
      ["p < 0.05 and q > 0.1", "p  0.1", "p   0.1"],
      ["left <outer <inner>middle> right", "left middle> right", "left  middle> right"],
      ['A <span title=">">B</span> C', 'A ">B C', 'A  ">B  C'],
      ["one <> two <unclosed", "one  two <unclosed", "one <> two <unclosed"],
      ["<><<>x", "x", "<> x"],
      ["ends <<<<", "ends <<<<", "ends <<<<"],
      ["<<<><>tail", "tail", " <>tail"],
    ];
    for (const [value, title, abstract] of examples) {
      expect(replaceAngleMarkup(value!, "", true)).toBe(title);
      expect(replaceAngleMarkup(value!, " ", false)).toBe(abstract);
    }
    withinLimit(() => {
      const malformed = "<".repeat(SIZE);
      expect(replaceAngleMarkup(malformed, " ", false)).toBe(malformed);
      expect(normalizedNoticeTitle(malformed + "Synthetic study")).toBe("syntheticstudy");
      expect(noticeTitlesMatch("A <i>synthetic study</i>", "A synthetic study")).toBe(true);
      expect(noticeTitlesMatch("A synthetic study", "Different study")).toBe(false);
    });
  }, 15_000);

  it("matches a supplied SSRN working paper without restarting the registry abstract scan", () => {
    const record = "9417801", doi = "10.2139/ssrn." + record;
    const title = "Trial note fixture", marker = "Electronic copy available at: https://ssrn.com/abstract=" + record;
    const abstract = "Synthetic abstract describes the design and reports the generated measurements and procedures in the enrolled group. ";
    const body = syntheticArticleText(title + "\nAvery Sample\nJuly 31, 2020\n" + marker)
      .replace("Synthetic abstract only.", abstract)
      .replace("\nResults\n", "\n" + marker + "\nResults\n")
      .replace("\nDiscussion\n", "\n" + marker + "\nDiscussion\n") + "\nReferences\nSynthetic reference.";
    const paper = { doi, record, title, authors: ["Sample"], givenNames: ["Avery"], date: "2020-07-31" };
    withinLimit(() => {
      const normal = matchSsrnWorkingPaper({ ...paper, abstract: "<jats:p>" + abstract + "</jats:p>" }, [body], true);
      expect(normal).toMatchObject({ version: expect.stringContaining("2020-07-31") });
      expect(matchSsrnWorkingPaper({ ...paper, abstract: "<".repeat(SIZE) + abstract }, [body], true)).toEqual(normal);
      expect(matchSsrnWorkingPaper({ ...paper, abstract: "<".repeat(SIZE) + "A different abstract ".repeat(12) }, [body], true))
        .toMatchObject({ limitation: expect.stringContaining("abstract does not match") });
    });
  }, 15_000);

  it("keeps ordinary HTML titles, superscripts, visibility and layout, and handles unclosed runs", () => {
    expect(extractHtmlText('<h1>A <i>title</i></h1><script>var x = "<foo";</script>' +
      '<p hidden>private</p><p aria-hidden="true">private also</p><p>p &lt; 0.05. 31 m<sup>2</sup>.</p>'))
      .toEqual({ title: "A title", text: "A title\np < 0.05. 31 m²." });
    expect(extractHtmlText('<div hidden data-example="<b>">hidden text</div><p>Visible.</p>').text).toBe("Visible.");
    expect(extractHtmlText(`<script>var s = "<foo blah '";</script><p>Visible.</p>`).text).toBe("Visible.");
    // An opener left open inside a hidden element ends with it; the next one of its name is still hidden.
    expect(extractHtmlText("<div hidden><p hidden>one</div><p hidden>two</p><p>Visible.</p>").text).toBe("Visible.");
    // An element whose name only begins like an unread one is read.
    expect(extractHtmlText("<nav>menu</nav><nav-note>Visible.</nav-note>").text).toBe("Visible.");
    withinLimit(() => {
      const unclosed = "<h1>".repeat(SIZE / 5);
      expect(firstElementBody(unclosed, "h1")).toBeUndefined();
      expect(firstElementBody("<title>".repeat(Math.floor(SIZE / 7)), "title")).toBeUndefined();
      expect(extractHtmlText("<p>".repeat(Math.floor(SIZE / 3)) + "<p>visible</p>").text).toBe("visible");
      expect(extractHtmlText("<sup>".repeat(Math.floor(SIZE / 5)) + "visible").text).toBe("visible");
      expect(extractHtmlText("<!--".repeat(SIZE / 4)).text).not.toContain("<!--");
      // Closing tags that never close, or that close nothing.
      for (const unit of ["</script", "</script ", "</nav-", "</p>", "</script>"]) {
        expect(extractHtmlText(unit.repeat(SIZE / unit.length) + "<p>Visible.</p>").text.endsWith("Visible.")).toBe(true);
      }
      expect(extractHtmlText("</script" + " ".repeat(SIZE) + "<p>Visible.</p>").text.endsWith("Visible.")).toBe(true);
      // Split markup in many layers: a few are put together again and removed, thousands don't hold the server.
      const layers = (n: number) => "<scr".repeat(n) + "<script></script>" + "ipt>secret</script>".repeat(n) + "<p>Visible.</p>";
      expect(extractHtmlText(layers(3)).text).toBe("Visible.");
      for (const text of [extractHtmlText(layers(20_000)).text, extractHtmlText("<".repeat(SIZE / 2) + "<b>" + "b>".repeat(SIZE / 2) + "Visible.").text]) {
        expect(text.endsWith("Visible.")).toBe(true);
        expect(text).not.toMatch(/<[a-z/!?]/iu);
      }
    });
  }, 15_000);

  it("retains ordinary privacy detections without a repeated scan of a long failed candidate", () => {
    withinLimit(() => {
      expect(screenPrivateText("[".repeat(SIZE))).toBeUndefined();
      expect(screenPrivateText(".a".repeat(SIZE / 2))).toBeUndefined();
      expect(screenPrivateText("A [synthetic link](https://example.test)")).toBe("control_or_markup");
      expect(screenPrivateText("Write to sample@example.test")).toBe("direct_identifier");
      expect(contactPatternKind(".a".repeat(SIZE / 2))).toBeUndefined();
      expect(contactPatternKind("Write to sample@example.test")).toBe("an email address");
    });
  }, 15_000);

  it("recognizes a whole trailing run once, without trimming internal punctuation", () => {
    withinLimit(() => {
      const punctuation = ".".repeat(SIZE);
      expect(leadPhrase("A" + punctuation + "B")).toBe("A" + punctuation + "B");
      expect(familyPhrase("A" + punctuation + "B")).toBe("A" + punctuation + "B");
      expect(familyKey("A" + punctuation)).toBe("a");
      expect(leadPhrase("A; B, ")).toBe("A, B");
      expect(contactDetailKinds("1" + ".".repeat(SIZE) + "2")).not.toContain("phone_number");
      expect(contactDetailKinds("Call +1 555 010 1010")).toContain("phone_number");
    });
  }, 15_000);

  it("does not rescan multiline identity labels, or relax the confirmed numeric boundary", () => {
    withinLimit(() => {
      expect(manuscriptVersion("https://example.test", "\n".repeat(SIZE))).toBeUndefined();
      expect(manuscriptVersion("https://example.test", "\n  Preprint\n")).toBe("preprint");
      const text = "1".repeat(SIZE) + ". Sample 12 people";
      expect(verifyStudyLiteral(text, text.indexOf("12 people"), "12", "count"))
        .toMatchObject({ value: "12" });
      expect(screenFailedSearch("ﬃ".repeat(4_999))).toBeUndefined();
    });
  }, 15_000);
});

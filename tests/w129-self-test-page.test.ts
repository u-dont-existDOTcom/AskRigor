import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");
const decode = (s: string) => s.replace(/&(amp|quot|lt|gt|#39);/g, (_, key: string) =>
  ({ amp: "&", quot: '"', lt: "<", gt: ">", "#39": "'" } as Record<string, string>)[key]!);
const plain = (s: string) => decode(s.replace(/<[^>]*>/g, "")).trim();

describe("W129 approved self-test guide (585a)", () => {
  it("preserves every approved heading, paragraph, list item, table cell and source note in order", async () => {
    const source = await read("tests/fixtures/w129-self-test-words.md");
    const page = await read("site/test-it-yourself/index.html");
    const article = page.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)![1];
    // Remove only explicitly identified note-return controls; do not remove other visible material.
    const body = article.replace(/<a class="self-test-back"[^>]*>[^<]*<\/a>/g, "");
    const actual = [...body.matchAll(/<(h1|h2|p|li|th|td)\b[^>]*>([\s\S]*?)<\/\1>/g)]
      .map(match => plain(match[2]));
    const expected = source.split("\n").filter(line => line.trim() && !/^\|[-|]+\|$/.test(line))
      .flatMap(line => line.startsWith("| ") ? line.slice(1, -1).split("|").map(cell => cell.trim()) :
        [line.replace(/^# |^- |^\d+\. /, "")])
      .map(line => line.replace(/\[([^\]]+)\]\(https:\/\/[^)]+\)/g, "$1").replace(/\*\*/g, ""));
    expect(actual).toEqual(expected);
    expect([...body.matchAll(/<tr>/g)]).toHaveLength(4);
    expect([...body.matchAll(/<th scope="col">/g)]).toHaveLength(4);
    expect([...body.matchAll(/<th scope="row">/g)]).toHaveLength(3);
    expect(body.indexOf('id="self-test-safety"')).toBeLessThan(body.indexOf('id="self-test-steps"'));
    expect([...body.matchAll(/<li id="note-(\d+)"/g)].map(m => Number(m[1])))
      .toEqual(Array.from({ length: 21 }, (_, i) => i + 1));
  });

  it("keeps exact paper and timed video links; every citation occurrence has a distinct round trip", async () => {
    const source = await read("tests/fixtures/w129-self-test-words.md");
    const page = await read("site/test-it-yourself/index.html");
    const article = page.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)![1];
    const expectedUrls = [...source.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map(m => m[1]);
    expect([...article.matchAll(/href="(https:\/\/[^"]+)"/g)].map(m => decode(m[1]))).toEqual(expectedUrls);
    const wanted = [...source.matchAll(/\[(\d+)\]/g)].map(m => m[1]);
    const refs = [...article.matchAll(/id="(ref-(\d+)-\d+)" href="#note-(\d+)">\[(\d+)\]<\/a>/g)];
    expect(refs.map(m => m[2])).toEqual(wanted);
    expect(new Set(refs.map(m => m[1])).size).toBe(refs.length);
    for (const [, id, n, dest, label] of refs) {
      expect(dest).toBe(n);
      expect(label).toBe(n);
      const note = article.match(new RegExp('<li id="note-' + n + '">([\\s\\S]*?)</li>'))![1];
      expect(note).toContain('href="#' + id + '"');
    }
    expect([...article.matchAll(/class="self-test-back"/g)]).toHaveLength(refs.length);
  });

  it.each(["site/index.html", "site/how-to-research/index.html", "site/support/index.html"])(
    "links to the top of the guide from %s", async path => {
      expect(await read(path)).toContain('<a href="/test-it-yourself/">Testing a remedy on yourself</a>');
    });
});

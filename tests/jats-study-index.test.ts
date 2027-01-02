import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  indexJatsStudyDocument,
  toAuditableDocumentIndex,
  type EuropePmcFullTextArticle
} from "../packages/sources/src/index.js";

async function article(): Promise<EuropePmcFullTextArticle> {
  const xml = await readFile(
    new URL("fixtures/europe-pmc/full-text.xml", import.meta.url),
    "utf8"
  );
  return {
    pmcid: "PMC1234567",
    pmid: "40123456",
    doi: "10.1234/recorded.example",
    title: "Recorded full-text study",
    license: "Creative Commons Attribution 4.0",
    format: "jats_xml",
    document_completeness: "full_text_with_body",
    content_sha256: createHash("sha256").update(xml, "utf8").digest("hex"),
    content_bytes: Buffer.byteLength(xml, "utf8"),
    xml
  };
}

describe("JATS study document index", () => {
  it("creates stable source-linked blocks and preserves nested section paths", async () => {
    const indexed = indexJatsStudyDocument(await article());

    expect(indexed.source).toMatchObject({
      pmcid: "PMC1234567",
      doi: "10.1234/recorded.example",
      document_completeness: "full_text_with_body"
    });
    expect(indexed.section_paths).toEqual([
      ["Abstract"],
      ["Methods"],
      ["Methods", "Outcomes"],
      ["Results"]
    ]);
    expect(indexed.blocks.map(({ kind, section_path, text }) => ({
      kind,
      section_path,
      text
    }))).toEqual([
      {
        kind: "abstract",
        section_path: ["Abstract"],
        text: "The abstract reports only a bounded study summary."
      },
      {
        kind: "paragraph",
        section_path: ["Methods"],
        text: "The exact intervention and comparator were recorded."
      },
      {
        kind: "paragraph",
        section_path: ["Methods", "Outcomes"],
        text: "The registered primary outcome was function at twelve weeks."
      },
      {
        kind: "list_item",
        section_path: ["Methods", "Outcomes"],
        text: "Adherence was measured for both programs."
      },
      {
        kind: "paragraph",
        section_path: ["Results"],
        text: "Assigned and analyzed denominators were reported separately."
      },
      {
        kind: "table",
        section_path: ["Results"],
        text: "Table 1 Participant flow by assigned program. Assigned 100"
      }
    ]);
    for (const [index, block] of indexed.blocks.entries()) {
      expect(block.block_id).toMatch(
        new RegExp(`^jats_${String(index + 1).padStart(6, "0")}_[a-f0-9]{12}$`, "u")
      );
      expect(block.text_sha256).toBe(
        createHash("sha256").update(block.text, "utf8").digest("hex")
      );
    }
  });

  it.each([false, true])("reports a floating table only when it exceeds the index limit (%s)", async (oversized) => {
    const source = await article();
    const extra = oversized ? "x".repeat(200_000) : "";
    const xml = source.xml.replace("</article>", `
      <floats-group><table-wrap id="float-results"><label>Table F</label>
        <table><tbody><tr><td>Additional response</td><td>Eleven${extra}</td></tr></tbody></table>
      </table-wrap></floats-group>
    </article>`);
    const index = indexJatsStudyDocument({
      ...source, xml, content_sha256: createHash("sha256").update(xml).digest("hex"),
      content_bytes: Buffer.byteLength(xml),
    });

    expect(index.blocks.some(({ text }) => text === "Table F Additional response Eleven")).toBe(!oversized);
    expect(index.unread_visual_components?.tables ?? []).toEqual(oversized ? ["float-results"] : []);
    expect(index.oversized_auxiliary_block_omitted ?? false).toBe(oversized);
  });

  it("rejects content that no longer matches the acquisition hash", async () => {
    const source = await article();

    expect(() => indexJatsStudyDocument({
      ...source,
      xml: source.xml.replace("exact intervention", "altered intervention")
    })).toThrow("JATS study source hash mismatch");
  });

  it("includes funding, author disclosures and back matter in the auditable index", async () => {
    const source = await article();
    const bodyBlocks = indexJatsStudyDocument(source).blocks;
    const xml = source.xml
      .replace("</article-meta>", `
        <funding-group><funding-statement>A synthetic foundation funded the trial.</funding-statement></funding-group>
        <author-notes>
          <corresp>Correspondence to fixture@example.org.</corresp>
          <fn fn-type="corresp"><p>Another correspondence note.</p></fn>
          <fn fn-type="conflict"><p>An author advised the sponsor.</p></fn>
          <fn fn-type="coi-statement"><p>An author consulted for the sponsor.</p></fn>
          <fn fn-type="COI-statement"><p>An author received a grant.</p></fn>
        </author-notes>
      </article-meta>`)
      .replace("</article>", `
        <back>
          <sec><title>Disclosures</title><p>The sponsor did not analyze the data.</p></sec>
          <sec><title>Additional outcomes</title><table-wrap>
            <label>Table S1</label><table><tbody><tr><td>Missed later visit</td><td>Seven</td></tr></tbody></table>
          </table-wrap></sec>
          <ref-list><ref><p>Unrelated reference prose.</p></ref></ref-list>
        </back>
      </article>`);
    const content_sha256 = createHash("sha256").update(xml).digest("hex");
    const index = toAuditableDocumentIndex(indexJatsStudyDocument({
      ...source, xml, content_sha256, content_bytes: Buffer.byteLength(xml)
    }));

    expect(index.source.content_sha256).toBe(content_sha256);
    expect(index.blocks.slice(0, bodyBlocks.length)).toEqual(bodyBlocks);
    expect(index.blocks.slice(bodyBlocks.length)).toEqual([
      expect.objectContaining({ kind: "paragraph", section_path: ["Funding"],
        text: "A synthetic foundation funded the trial." }),
      expect.objectContaining({ kind: "paragraph", section_path: ["Author disclosures"],
        text: "An author advised the sponsor." }),
      expect.objectContaining({ kind: "paragraph", section_path: ["Author disclosures"],
        text: "An author consulted for the sponsor." }),
      expect.objectContaining({ kind: "paragraph", section_path: ["Author disclosures"],
        text: "An author received a grant." }),
      expect.objectContaining({ kind: "paragraph", section_path: ["Back matter", "Disclosures"],
        text: "The sponsor did not analyze the data." }),
      expect.objectContaining({ kind: "table", section_path: ["Back matter", "Additional outcomes"],
        text: "Table S1 Missed later visit Seven" })
    ]);
  });

  // AskRigor-lessons#91: some articles keep their tables and figures in a floats-group after the body and back
  // matter, so the read reached the end of the blocks without the table bodies the paper prints.
  it("includes tables and figure captions kept in a floats-group", async () => {
    const source = await article();
    const bodyBlocks = indexJatsStudyDocument(source).blocks;
    const xml = source.xml.replace("</article>", `
        <floats-group>
          <table-wrap id="t1"><label>Table 1</label><caption><p>Outcomes at week 12</p></caption>
            <table><tbody><tr><td>Responders</td><td>14 of 40</td><td>6 of 41</td></tr></tbody></table>
          </table-wrap>
          <fig id="f1"><label>Figure 1</label><caption><p>Participant flow.</p></caption><graphic/></fig>
        </floats-group>
      </article>`);
    const content_sha256 = createHash("sha256").update(xml).digest("hex");
    const index = indexJatsStudyDocument({ ...source, xml, content_sha256, content_bytes: Buffer.byteLength(xml) });

    expect(index.blocks.slice(0, bodyBlocks.length)).toEqual(bodyBlocks);
    expect(index.blocks.slice(bodyBlocks.length)).toEqual([
      expect.objectContaining({ kind: "table", section_path: ["Tables and figures"],
        text: "Table 1 Outcomes at week 12 Responders 14 of 40 6 of 41" }),
      expect.objectContaining({ kind: "figure_caption", section_path: ["Tables and figures"],
        text: "Participant flow." })
    ]);
    expect(index.section_paths).toContainEqual(["Tables and figures"]);
  });

  // Codex's review of #616: more figures than the index holds made the whole index fail, body included. Material after
  // the body stops at the index's limit and is reported as left out.
  it("keeps the body when the floats-group holds more blocks than the index can", async () => {
    const source = await article();
    const bodyBlocks = indexJatsStudyDocument(source).blocks;
    const figure = "<fig><caption><p>A.</p></caption><graphic/></fig>";
    const xml = source.xml.replace("</article>", `<floats-group>${figure.repeat(100_000)}</floats-group></article>`);
    const content_sha256 = createHash("sha256").update(xml).digest("hex");
    const index = indexJatsStudyDocument({ ...source, xml, content_sha256, content_bytes: Buffer.byteLength(xml) });

    expect(index.blocks).toHaveLength(100_000);
    expect(index.blocks.slice(0, bodyBlocks.length)).toEqual(bodyBlocks);
    expect(index.oversized_auxiliary_block_omitted).toBe(true);
  }, 60_000);

  // Codex's second review of #616: an article whose body already used every section path failed whole when the
  // floats-group added one more. It is left out and reported; with one path free it is indexed.
  it.each([[0, false], [1, true]])("keeps an article at the section-path limit (%i free)", async (free, indexed) => {
    const source = await article();
    const used = indexJatsStudyDocument(source).section_paths.length;
    const sections = Array.from({ length: 10_000 - used - free }, (_, n) => `<sec><title>Part ${n}</title><p>x</p></sec>`);
    const xml = source.xml.replace("</body>", `${sections.join("")}</body>`)
      .replace("</article>", "<floats-group><fig><caption><p>Participant flow.</p></caption></fig></floats-group></article>");
    const content_sha256 = createHash("sha256").update(xml).digest("hex");
    const index = indexJatsStudyDocument({ ...source, xml, content_sha256, content_bytes: Buffer.byteLength(xml) });

    expect(index.section_paths).toHaveLength(10_000 - (indexed ? 0 : free));
    expect(index.blocks.some((block) => block.text === "Participant flow.")).toBe(indexed);
    expect(index.oversized_auxiliary_block_omitted ?? false).toBe(!indexed);
  }, 60_000);

  // Codex's third review of #616: the limit's checks dropped back matter that fit, reported a reference list as left out,
  // and let a floats caption make an article with an empty body look readable.
  const withXml = async (edit: (xml: string, used: number) => string) => {
    const source = await article();
    const used = indexJatsStudyDocument(source).section_paths.length;
    const xml = edit(source.xml, used);
    return indexJatsStudyDocument({ ...source, xml, content_sha256: createHash("sha256").update(xml).digest("hex"),
      content_bytes: Buffer.byteLength(xml) });
  };
  it("shortens a 501-character body heading but keeps its full text before the section prose", async () => {
    const heading = "A".repeat(501);
    const label = `${heading.slice(0, 499)}…`;
    const index = await withXml((xml) => xml.replace("</body>", `<sec><title>${heading}</title><p>Body prose.</p></sec></body>`)
      .replace("</article>", `<back><sec><title>${heading}</title><p>Auxiliary prose.</p></sec></back></article>`));
    expect(index.section_paths).toContainEqual([label]);
    expect(index.blocks.slice(-2)).toEqual([
      expect.objectContaining({ kind: "paragraph", section_path: [label], text: heading }),
      expect.objectContaining({ kind: "paragraph", section_path: [label], text: "Body prose." })
    ]);
    expect(index.oversized_auxiliary_block_omitted).toBe(true);
    expect(index.blocks.some(({ text }) => text === "Auxiliary prose.")).toBe(false);
  });

  it("keeps an exactly 500-character body heading without adding a paragraph", async () => {
    const heading = "B".repeat(500);
    const index = await withXml((xml) => xml.replace("</body>", `<sec><title>${heading}</title><p>Body prose.</p></sec></body>`));
    expect(index.section_paths).toContainEqual([heading]);
    expect(index.blocks.filter(({ section_path }) => section_path[0] === heading)).toEqual([
      expect.objectContaining({ kind: "paragraph", section_path: [heading], text: "Body prose." })
    ]);
  });

  it("preserves both distinct long headings and their prose in order when labels collide", async () => {
    const prefix = "C".repeat(499);
    const first = `${prefix} A`;
    const second = `${prefix} B`;
    const label = `${prefix}…`;
    const index = await withXml((xml) => xml.replace("</body>", `<sec><title>${first}</title><p>First prose.</p></sec>`
      + `<sec><title>${second}</title><p>Second prose.</p></sec></body>`));
    const blocks = index.blocks.filter(({ section_path }) => section_path[0] === label);
    expect(index.section_paths).toContainEqual([label]);
    expect(blocks.map(({ kind, text }) => ({ kind, text }))).toEqual([
      { kind: "paragraph", text: first }, { kind: "paragraph", text: "First prose." },
      { kind: "paragraph", text: second }, { kind: "paragraph", text: "Second prose." }
    ]);
    expect(new Set(blocks.map(({ block_id }) => block_id)).size).toBe(4);
  });

  const parts = (count: number, first = 0) => Array.from({ length: count }, (_, n) =>
    `<sec><title>${n === 0 && first === 1 ? "Back matter" : `Part ${n}`}</title><p>x</p></sec>`).join("");
  it("indexes back matter that fits when its region's path is already there", async () => {
    const index = await withXml((xml, used) => xml.replace("</body>", `${parts(9_999 - used, 1)}</body>`)
      .replace("</article>", "<back><sec><title>Disclosures</title><p>The sponsor analyzed the data.</p></sec></back></article>"));
    expect(index.section_paths).toHaveLength(10_000);
    expect(index.blocks.at(-1)).toMatchObject({ section_path: ["Back matter", "Disclosures"], text: "The sponsor analyzed the data." });
    expect(index.oversized_auxiliary_block_omitted).toBeUndefined();
  }, 60_000);
  it("reports nothing left out when the region without room holds only references", async () => {
    const index = await withXml((xml, used) => xml.replace("</body>", `${parts(10_000 - used)}</body>`)
      .replace("</article>", "<back><ref-list><ref><p>A reference.</p></ref></ref-list></back></article>"));
    expect(index.section_paths).toHaveLength(10_000);
    expect(index.oversized_auxiliary_block_omitted).toBeUndefined();
  }, 60_000);
  it("indexes no floats for an article whose body gave no text", async () => {
    const index = await withXml((xml) => xml.replace(/<body>[\s\S]*<\/body>/u, "<body/>")
      .replace("</article>", "<floats-group><fig><caption><p>Participant flow.</p></caption></fig></floats-group></article>"));
    expect(index.blocks.some((block) => block.text === "Participant flow.")).toBe(false);
  });
  // Codex's fifth review of #616: a scanned article whose body is a heading and a page image gets no floats either.
  it("indexes no floats for a body that is a heading and an image", async () => {
    const index = await withXml((xml) => xml.replace(/<body>[\s\S]*<\/body>/u, "<body><sec><title>Page 1</title><graphic/></sec></body>")
      .replace("</article>", "<floats-group><fig><caption><p>Participant flow.</p></caption></fig></floats-group></article>"));
    expect(index.blocks.some((block) => block.text === "Participant flow.")).toBe(false);
  });
  // Codex's fourth review of #616: at the path limit, a funding statement, or a paragraph too long to index, is still
  // reported as left out.
  it.each([
    ["a funding statement", (xml: string) => xml.replace("</article-meta>", "<funding-group><funding-statement>Funded by the sponsor.</funding-statement></funding-group></article-meta>")],
    ["a paragraph too long to index", (xml: string) => xml.replace("</article>", `<back><p>${"S".repeat(200_001)}</p></back></article>`)]
  ])("reports %s left out at the path limit", async (_, add) => {
    const index = await withXml((xml, used) => add(xml.replace("</body>", `${parts(10_000 - used)}</body>`)));
    expect(index.section_paths).toHaveLength(10_000);
    expect(index.oversized_auxiliary_block_omitted).toBe(true);
  }, 60_000);
});

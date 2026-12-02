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

  it("accounts for a table with real cells in the article's floats group", async () => {
    const source = await article();
    const xml = source.xml.replace("</article>", `
      <floats-group><table-wrap id="float-results"><label>Table F</label>
        <table><tbody><tr><td>Additional response</td><td>Eleven</td></tr></tbody></table>
      </table-wrap></floats-group>
    </article>`);
    const index = indexJatsStudyDocument({
      ...source, xml, content_sha256: createHash("sha256").update(xml).digest("hex"),
      content_bytes: Buffer.byteLength(xml),
    });

    expect(index.blocks.some(({ text }) => text.includes("Additional response Eleven"))).toBe(false);
    expect(index.unread_visual_components?.tables).toEqual(["float-results"]);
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
});

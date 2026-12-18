import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  draftPlacement, placementLines, sourcePlacement, summarizePlacements
} from "../apps/research-mcp/src/source-placement.js";
import { bracketWords, ownBracketWords } from "../apps/research-mcp/src/source-reading.js";

// W55 point 7 (owner answer 493, the open fourth choice): two exact placement rules, measured on saved drafts and never
// used by the final check. The sources, links and drafts are invented.
const BLOG = "https://blog.example.org/what-i-tried";
const OWN = ownBracketWords("own_read_to_end");
const source = { labels: [BLOG], readings: [OWN] };
const at = (...lines: string[]) => sourcePlacement(placementLines(lines.join("\n")), source);

describe("where a source's reading sits", () => {
  it("is beside it under both rules on the source's own line", () => {
    expect(at(`A [blog](${BLOG}) (${OWN}) describes a routine.`))
      .toEqual({ shown: true, same_line: "beside", first_line: "beside" });
  });

  it("is beside it on the line after, as in a table's next row or a list item's child", () => {
    expect(at("| Source | Reading |", `| [blog](${BLOG}) | described a routine |`, `| | ${OWN} |`))
      .toEqual({ shown: true, same_line: "beside", first_line: "beside" });
    expect(at(`- [A blog](${BLOG}) describes a routine.`, `  - ${OWN}`))
      .toEqual({ shown: true, same_line: "beside", first_line: "beside" });
    // Blank lines are not lines: the next paragraph is the line after.
    expect(at(`A [blog](${BLOG}) describes a routine.`, "", `(${OWN})`).same_line).toBe("beside");
  });

  it("is elsewhere under both rules when it sits only in a closing paragraph", () => {
    expect(at(`A [blog](${BLOG}) describes a routine.`, "Another paragraph.", `How each source was read: ${OWN}.`))
      .toEqual({ shown: true, same_line: "elsewhere", first_line: "elsewhere" });
  });

  it("tells the two rules apart: beside a later mention passes the first only", () => {
    expect(at(`A [blog](${BLOG}) describes a routine.`, "Another paragraph.", `The [blog](${BLOG}) (${OWN}) says so.`))
      .toEqual({ shown: true, same_line: "beside", first_line: "elsewhere" });
  });

  it("is missing when the draft never says it, and a source the draft never shows isn't counted", () => {
    expect(at(`A [blog](${BLOG}) describes a routine.`)).toEqual({ shown: true, same_line: "missing", first_line: "missing" });
    expect(at("No source here.", OWN)).toEqual({ shown: false, same_line: "missing", first_line: "missing" });
  });

  it("matches exactly by form in any language, folding width, case, marks and spacing only", () => {
    const ja = { labels: ["研究Ａ"], readings: ["全文を読んだ、監査なし"] };
    expect(sourcePlacement(placementLines("研究A（全文を読んだ、監査なし）によると。"), ja))
      .toEqual({ shown: true, same_line: "beside", first_line: "beside" });
    expect(sourcePlacement(placementLines(`[בלוג](${BLOG}) (${OWN.toUpperCase()})`), source).same_line).toBe("beside");
    // A dash for a comma is the same form, as a declared quote is compared.
    expect(at(`A [blog](${BLOG}) (${OWN.replace(",", " –")}) describes a routine.`).same_line).toBe("beside");
    // Other words that mean the same are not the reading's words.
    expect(at(`A [blog](${BLOG}) (read it all myself) describes a routine.`).same_line).toBe("missing");
  });
});

describe("a saved draft's sources", () => {
  it("prints the placement summary when given only a folder", () => {
    const folder = mkdtempSync(join(tmpdir(), "askrigor-placement-"));
    try {
      writeFileSync(join(folder, "draft.json"), JSON.stringify({ answer_draft: `See ${BLOG}.` }));
      const output = execFileSync(process.execPath, ["--import", "tsx", "scripts/measure-source-placement.mts", folder],
        { encoding: "utf8" });
      expect(output.split("\n")[0]).toBe("Drafts read: 1; drafts that use a source as evidence: 1.");
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  const DOI = "10.1000/invented-trial";
  it("measures key sources, links with no record and markers, leaving AskRigor's own addresses out", () => {
    const measured = draftPlacement({
      id: "invented",
      answer_draft: [
        `[Trial](https://doi.org/${DOI}) (${bracketWords("abstract_only")}) compared two routines.`,
        `A [blog](${BLOG}) describes one, citeturn0search3, and the [Atlas](https://askrigor.com/atlas/f/1) lists it.`,
        `How each source was read: ${OWN}; ${ownBracketWords("own_search_result")}.`
      ].join("\n\n"),
      key_sources: [{ id: DOI, answer_marker: "Trial", read_depth: "abstract_only" }]
    });
    expect(measured.sources).toEqual([
      { kind: "key_source", source: DOI, same_line: "beside", first_line: "beside" },
      { kind: "unrecorded_link", source: BLOG, same_line: "beside", first_line: "beside" },
      { kind: "marker", source: "turn0search3", same_line: "beside", first_line: "beside" }
    ]);
    // On the line after, as the rules say; one more paragraph down, it would be elsewhere.
    const later = draftPlacement({ answer_draft: [`A [blog](${BLOG}) describes one.`, "More.", `Read: ${OWN}.`].join("\n") });
    expect(later).toEqual({ id: "draft-1", sources: [
      { kind: "unrecorded_link", source: BLOG, same_line: "elsewhere", first_line: "elsewhere" }],
    held: { same_line: true, first_line: true }, held_for_placement: { same_line: true, first_line: true } });
  });

  it("measures bare addresses without trailing sentence marks and separately in text without spaces", () => {
    for (const text of ["See https://example.org/a. Then (https://example.org/b).",
      "参见https://example.org/a。另见https://example.org/b。"]) {
      expect(draftPlacement({ answer_draft: text }).sources.map(({ source }) => source))
        .toEqual(["https://example.org/a", "https://example.org/b"]);
    }
    // In the receipt-free measure, using only the earliest possible end instead of the prior
    // trimming heuristic would collapse both undeclared links to their common host.
    expect(draftPlacement({ answer_draft: "参见https://law.example.org/法令/17。另见https://law.example.org/規則/9。" })
      .sources.map(({ source }) => source)).toEqual(["https://law.example.org/法令/17", "https://law.example.org/規則/9"]);
    expect(draftPlacement({ answer_draft: "See https://example.org/München." }).sources.map(({ source }) => source))
      .toEqual(["https://example.org/München"]);
    const source = "https://zh.example.org/法令";
    expect(draftPlacement({ answer_draft: "见" + source + "，指出该研究",
      source_reading: [{ source, quote: "指出该研究" }] }).sources.map(({ source }) => source)).toEqual([source]);
  });

  it("takes a declared quote as the reading's words, and the final check's list of unrecorded sources when given", () => {
    const quote = "nur das Suchergebnis";
    const measured = draftPlacement({
      answer_draft: `Ein [Blog](${BLOG}) (${quote}) und eine [Seite](https://page.example.net/a).`,
      later_inputs: { source_reading: [{ source: BLOG, reading: "own_search_result", quote }] },
      unrecorded: [BLOG]
    });
    expect(measured.sources).toEqual([{ kind: "unrecorded_link", source: BLOG, same_line: "beside", first_line: "beside" }]);
    expect(measured.held).toEqual({ same_line: false, first_line: false });
  });

  it("counts drafts each rule would hold and where readings sit, by kind", () => {
    const summary = summarizePlacements([
      draftPlacement({ answer_draft: `A [blog](${BLOG}) (${OWN}).` }),
      draftPlacement({ answer_draft: `A [blog](${BLOG}).\nMore.\nThe [blog](${BLOG}) (${OWN}).` }),
      draftPlacement({ answer_draft: `A [blog](${BLOG}).` }),
      draftPlacement({ answer_draft: "No sources." })
    ]);
    expect(summary).toEqual({
      drafts: 4, drafts_with_sources: 3,
      held: { same_line: 1, first_line: 2 }, held_for_placement: { same_line: 0, first_line: 1 },
      kinds: {
        key_source: { used: 0, same_line: { beside: 0, elsewhere: 0, missing: 0 },
          first_line: { beside: 0, elsewhere: 0, missing: 0 } },
        unrecorded_link: { used: 3, same_line: { beside: 2, elsewhere: 0, missing: 1 },
          first_line: { beside: 1, elsewhere: 1, missing: 1 } },
        marker: { used: 0, same_line: { beside: 0, elsewhere: 0, missing: 0 },
          first_line: { beside: 0, elsewhere: 0, missing: 0 } }
      }
    });
  });

  it("measures the first visible key-source label even when its link appears on a different line", () => {
    const quote = "only the published abstract";
    const key_sources = [{ id: DOI, answer_marker: "Orchard trial" }];
    const source_reading = [{ source: DOI, quote }];
    for (const reference of ["", `\nReferences\n[1]: https://doi.org/${DOI}`]) {
      const answer_draft = `**Orchard trial** (${quote}) sets out its result.${reference}`;
      expect(draftPlacement({ answer_draft, key_sources, source_reading }).sources).toEqual([
        { kind: "key_source", source: DOI, same_line: "beside", first_line: "beside" }
      ]);
    }
    const answer_draft = `https://doi.org/${DOI} (${quote})\nBackground.\n**Orchard trial**\nResults follow.`;
    expect(draftPlacement({ answer_draft, key_sources, source_reading }).sources[0])
      .toMatchObject({ same_line: "beside", first_line: "elsewhere" });
  });

  it("does not credit one link with another link's reading when each declares its own words", () => {
    const other = "https://notes.example.net/update";
    const quote = ownBracketWords("own_search_result");
    const answer_draft = `[Update](${other}).\n[First](${BLOG}) (${OWN}).\nBackground.\n${quote}.`;
    const source_reading = [{ source: BLOG, quote: OWN }, { source: other, quote }];
    expect(draftPlacement({ answer_draft, source_reading }).sources).toEqual([
      { kind: "unrecorded_link", source: other, same_line: "elsewhere", first_line: "elsewhere" },
      { kind: "unrecorded_link", source: BLOG, same_line: "beside", first_line: "beside" }
    ]);
  });

  it("is never called by the final check: the placement hold is not built", () => {
    for (const file of ["research-finalization-gate.ts", "own-account-readings.ts", "gemini-final-check.ts"]) {
      const text = readFileSync(new URL(`../apps/research-mcp/src/${file}`, import.meta.url), "utf8");
      expect(text).not.toMatch(/from "\.\/source-placement\.js"/u);
    }
  });
});

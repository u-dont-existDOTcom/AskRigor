import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it, vi } from "vitest";
import { measurePaper, PAPER_LIST, select, summarize, syntheticEnvelope } from "../scripts/table-facts-replay.mts";
import { jatsArticle, tableWrap } from "./helpers/table-facts-fixtures.js";

it("counts only facts from the tables in the replay denominator", async () => {
  const sizesOnly = tableWrap({
    head: [[{ text: "N = 286", colspan: 2 }], ["N = 137", "N = 149"]],
    bodies: [[["—", "—"]]],
  });
  const unlabeled = tableWrap({ bodies: [[["Outcome", "37", "19"]]] });
  const envelope = await syntheticEnvelope(jatsArticle({ tables: [sizesOnly, unlabeled] }));
  const measure = await measurePaper("two tables", envelope);
  expect(summarize([measure])).toMatchObject({
    tables_found: 2, tables_with_a_fact: 1, tables_with_whole_number_counts: 1,
    count_tables_with_a_fact: 0, needs_answer: true,
  });
});

it("keeps the unselected list intact when Europe PMC search fails", async () => {
  const dir = await mkdtemp(join(tmpdir(), "table-facts-selection-"));
  const file = pathToFileURL(join(dir, "papers.json"));
  const list = { ...JSON.parse(await readFile(PAPER_LIST, "utf8")), papers: [] };
  const before = JSON.stringify(list);
  try {
    await writeFile(file, before);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 403 })));
    await expect(select(file)).rejects.toThrow(/randomized controlled trial/u);
    expect(await readFile(file, "utf8")).toBe(before);
  } finally {
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true });
  }
});

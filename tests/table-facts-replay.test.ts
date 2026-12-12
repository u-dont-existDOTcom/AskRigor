import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it, vi } from "vitest";
import { measurePaper, PAPER_LIST, select, summarize, syntheticEnvelope } from "../scripts/table-facts-replay.mts";
import { jatsArticle, tableWrap } from "./helpers/table-facts-fixtures.js";

it("counts warnings and the number of tables that produced them", async () => {
  const sizesOnly = tableWrap({
    head: [[{ text: "N = 286", colspan: 2 }], ["N = 137", "N = 149"]],
    bodies: [[["—", "—"]]],
  });
  const unlabeled = tableWrap({ bodies: [[["Outcome", "37", "19"]]] });
  const envelope = await syntheticEnvelope(jatsArticle({ tables: [sizesOnly, unlabeled] }));
  const measure = await measurePaper("two tables", envelope);
  expect(summarize([measure])).toMatchObject({
    tables_found: 2, tables_with_warnings: 0, warnings: 0,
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

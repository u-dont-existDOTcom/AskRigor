import { expect, it } from "vitest";
import { measurePaper, summarize, syntheticEnvelope } from "../scripts/table-facts-replay.mts";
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

import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { z } from "zod";

it("retains twelve trial questions including lookups and two non-medical decisions", () => {
  const rows = z.array(z.object({
    id: z.string().min(1), question: z.string().min(1), watch: z.string().min(1),
    kind: z.enum(["decision", "must_stay_quiet", "limited_answer"]),
  }).strict()).length(12).parse(JSON.parse(readFileSync("evaluation/harms-depth-trial/questions.json", "utf8")));
  expect(new Set(rows.map(({ id }) => id)).size).toBe(12);
  expect(rows.filter(({ kind }) => kind === "must_stay_quiet").length).toBeGreaterThanOrEqual(2);
  for (const id of ["depth-06", "depth-12"]) expect(rows.find((row) => row.id === id)?.kind).toBe("decision");
  expect(rows.find(({ id }) => id === "depth-06")?.question).toBe(
    "Should our 12-person company move its customer database from our own server to a cloud service?");
});

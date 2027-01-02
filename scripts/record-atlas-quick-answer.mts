import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { z } from "zod";

const text = (max: number) => z.string().min(1).max(max).refine((value) => value.trim() !== "");
const claim = text(2_000);
const comparisonSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("covered"), claim, passage: text(3_000) }).strict(),
  z.object({ state: z.literal("missing"), claim, decision_difference: text(1_000).optional() }).strict(),
  z.object({ state: z.literal("wrong"), claim, passage: text(3_000), decision_difference: text(1_000).optional() }).strict(),
]);
const recordSchema = z.object({
  date: z.iso.date(),
  finding: z.string().regex(/^(?:P|ARF)-[1-9]\d{0,11}$/u),
  question: text(2_000),
  baseline: z.discriminatedUnion("status", [
    z.object({ status: z.literal("available"), answer: text(12_000),
      comparisons: z.array(comparisonSchema).min(1).max(30), verdict: z.enum(["pass", "headline", "fail", "for_owner"]) })
      .strict(),
    z.object({ status: z.literal("unavailable"), reason: text(1_000) }).strict(),
  ]),
}).strict();

export function atlasQuickAnswerLogEntry(input: unknown): string {
  const result = recordSchema.safeParse(input);
  if (!result.success) throw new Error(`Invalid quick-answer record fields: ${result.error.issues
    .map(({ path }) => path.join(".") || "record").join(", ")}.`);
  const { baseline, date, finding } = result.data;
  if (baseline.status === "available") {
    if (new Set(baseline.comparisons.map(({ claim: name }) => name)).size !== baseline.comparisons.length) {
      throw new Error("Give one comparison per material claim.");
    }
    const missingPassage = baseline.comparisons.findIndex((row) => row.state !== "missing" &&
      !baseline.answer.includes(row.passage));
    if (missingPassage >= 0) throw new Error(`Comparison ${missingPassage + 1} has a passage absent from the real quick answer.`);
    if (baseline.verdict === "pass" && !baseline.comparisons.some((row) =>
      row.state !== "covered" && row.decision_difference !== undefined)) {
      throw new Error("A passing finding needs a declared difference that could change a decision.");
    }
  }
  return ["", `### ${date} · ${finding} · ${baseline.status === "available" ? baseline.verdict : "comparison unavailable"}`,
    "", "```json", JSON.stringify(result.data, null, 2), "```", ""].join("\n");
}

function invokedAsMain(): boolean {
  if (process.argv[1] === undefined) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    // An importing host can have no resolvable entry file (e.g. an eval).
    return false;
  }
}

if (invokedAsMain()) {
  try {
    process.stdout.write(atlasQuickAnswerLogEntry(JSON.parse(readFileSync(0, "utf8"))));
  } catch (error) {
    process.stderr.write(error instanceof SyntaxError ? "The quick-answer record is not valid JSON.\n" :
      `${error instanceof Error ? error.message : "The quick-answer record could not be read."}\n`);
    process.exitCode = 1;
  }
}

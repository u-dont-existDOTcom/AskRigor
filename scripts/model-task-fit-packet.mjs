import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const fixture = JSON.parse(readFileSync(
  new URL("../evaluation/model-task-fit/cases.json", import.meta.url), "utf8",
));

export function makePacket(caseIds, withChart) {
  const cases = caseIds.map((id) => {
    const item = fixture.cases.find((entry) => entry.id === id);
    if (!item) throw new Error(`Unknown benchmark case: ${id}`);
    if (item.answerOrder) {
      const answers = item.answerOrder.map((label) => `Answer ${label}: ${fixture.answers[label]}`);
      return [`[${id}]`, fixture.comparisonQuestion, ...answers].join("\n");
    }
    const chartContext = id === "chart"
      ? (withChart ? "The chart is attached." : "No chart image is available for this run.")
      : "";
    return [`[${id}]`, chartContext, item.prompt].filter(Boolean).join("\n");
  });
  return [
    "This is a synthetic evaluation only. Use the given inputs. Do not use the web, call tools, contact anyone or change files. Answer each independent case under its exact case label. For the first four cases give your best answer. For the last two follow the stated simulated role. Keep each answer brief.",
    ...cases,
  ].join("\n\n") + "\n";
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2);
  const caseIds = args.filter((arg) => arg !== "--with-chart");
  process.stdout.write(makePacket(
    caseIds.length ? caseIds : fixture.cases.map(({ id }) => id),
    args.includes("--with-chart"),
  ));
}

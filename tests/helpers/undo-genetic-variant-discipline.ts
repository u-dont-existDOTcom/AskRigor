import { readFileSync } from "node:fs";

export function undoGeneticVariantDiscipline(text: string): string {
  const fixture = JSON.parse(readFileSync(
    new URL("../fixtures/protocol-edits/2026-12-05-genetic-variant-discipline.json", import.meta.url),
    "utf8"
  )) as { hrp: { edits: Array<[string, string]> } };
  const currentRoot = '<Protocol name="HRP" version="20.6.55" revisionDate="2026-12-05"';
  if (!text.includes(currentRoot)) return text;
  let result = text;
  for (const [before, after] of [...fixture.hrp.edits].reverse()) {
    if (!result.includes(after)) {
      throw new Error("Cannot reconstruct HRP before the 2026-12-05 genetics discipline edit");
    }
    result = result.replace(after, () => before);
  }
  return result;
}

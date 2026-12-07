import { readFileSync } from "node:fs";

function reverseProtocolEdit(
  text: string,
  fixturePath: URL,
  currentRoot: string,
  failureMessage: string,
): string {
  if (!text.includes(currentRoot)) return text;
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as {
    hrp: { edits: Array<[string, string]> };
  };
  let result = text;
  for (const [before, after] of [...fixture.hrp.edits].reverse()) {
    if (!result.includes(after)) throw new Error(failureMessage);
    result = result.replace(after, () => before);
  }
  return result;
}

/** Reconstructs the pre-genetics HRP snapshot for core-section preservation tests. */
export function undoGeneticVariantDiscipline(text: string): string {
  let result = reverseProtocolEdit(
    text,
    new URL("../fixtures/protocol-edits/2026-12-07-genetic-variant-evidence-modality.json", import.meta.url),
    '<Protocol name="HRP" version="20.6.57" revisionDate="2026-12-07"',
    "Cannot reconstruct HRP before the 2026-12-07 evidence-modality clarification",
  );
  result = reverseProtocolEdit(
    result,
    new URL("../fixtures/protocol-edits/2026-12-05-genetic-variant-discipline.json", import.meta.url),
    '<Protocol name="HRP" version="20.6.56" revisionDate="2026-12-07"',
    "Cannot reconstruct HRP before the 2026-12-05 genetics discipline edit",
  );
  return result;
}

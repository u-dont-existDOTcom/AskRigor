import { readdirSync, readFileSync } from "node:fs";
import { guidelineSchema, type GuidelineEntry } from "./entry.js";

// The shipped image includes the source records. Both the built server and the preview script read the same bytes.
const records = new URL("../../../src/atlas/guidelines/entries/", import.meta.url);
export function readGuidelines(): GuidelineEntry[] {
  return readdirSync(records).filter(file => file.endsWith(".json")).sort().map(file => {
    const entry = guidelineSchema.parse(JSON.parse(readFileSync(new URL(file, records), "utf8")));
    if (file !== entry.slug + ".json") throw new Error("Guideline slug and filename differ: " + file);
    return entry;
  });
}

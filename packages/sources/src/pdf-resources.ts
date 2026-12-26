import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";

const directory = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));

// Use the same offline resources for text extraction and visual delivery. Without
// them a fontless runtime can paint a plot while silently dropping its labels.
export const pdfResources = {
  standardFontDataUrl: join(directory, "standard_fonts") + sep,
  cMapUrl: join(directory, "cmaps") + sep,
  cMapPacked: true,
  verbosity: 0,
  stopAtErrors: true,
  useSystemFonts: false,
  useWasm: false
} as const;

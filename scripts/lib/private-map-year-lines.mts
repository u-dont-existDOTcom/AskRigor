import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

// This file lives only beside the owner's maps, never in the repository being checked.
export const YEAR_LINES_FILE = "comment-map-year-lines.json";

export interface YearLineCandidate {
  path: string;
  sha256: string;
}

// The exact, unquoted repository-relative path. Decline paths that git may C-quote or that cannot be
// represented without ambiguity in UTF-8. Do not normalize case, separators, Unicode or whitespace.
export function yearLinePath(path: string): boolean {
  return path !== "" && path !== "(commit message)" && !/[\x00-\x1f\x7f\\"\uFFFD]/u.test(path)
    && !/\p{Surrogate}/u.test(path)
    && path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

// Git's diff line has an artificial LF; preserve the source CR (if present) and its real LF or
// lack thereof. U+FFFD can mean a lossy UTF-8 decode, so it cannot qualify for a byte approval.
export function yearLineDigest(line: string, terminated: boolean): string | null {
  if (/\uFFFD|\p{Surrogate}/u.test(line)) return null;
  return createHash("sha256").update(line, "utf8").update(terminated ? "\n" : "", "utf8").digest("hex");
}

export function yearLineKey(path: string, sha256: string): string {
  return path + "\0" + sha256;
}

function calendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Strict shape: no extra keys, no partial acceptance of a malformed list. Metadata records the
// reader's decision but cannot prove their identity or the meaning they assigned to the line.
export function parseYearLines(text: string): Set<string> {
  const entries: unknown = JSON.parse(text);
  if (!Array.isArray(entries)) throw new Error("Year-line list must be an array");
  const approved = new Set<string>();
  for (const entry of entries) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)
      || Object.keys(entry).sort().join(",") !== "date,path,reader,sha256"
      || typeof entry.path !== "string" || !yearLinePath(entry.path)
      || typeof entry.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(entry.sha256)
      || !calendarDate(entry.date)
      || typeof entry.reader !== "string" || entry.reader.trim() === "" || /[\x00-\x1f\x7f\uFFFD]/u.test(entry.reader)) {
      throw new Error("Invalid year-line approval");
    }
    approved.add(yearLineKey(entry.path, entry.sha256));
  }
  return approved;
}

export function readYearLines(mapFiles: readonly string[]): { approved: Set<string>; invalid: boolean } {
  const approved = new Set<string>();
  for (const folder of new Set(mapFiles.map((file) => dirname(file)))) {
    let raw: string;
    try {
      raw = readFileSync(join(folder, YEAR_LINES_FILE), "utf8");
    } catch (error) {
      // No list is the normal strict behavior. A present but unreadable list disables every exemption.
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        // A dangling link is present but unreadable, not an absent list.
        try { lstatSync(join(folder, YEAR_LINES_FILE)); } catch (statError) {
          if ((statError as NodeJS.ErrnoException).code === "ENOENT") continue;
        }
      }
      return { approved: new Set(), invalid: true };
    }
    try {
      if (raw.includes("\uFFFD")) throw new Error("Invalid list encoding");
      for (const key of parseYearLines(raw)) approved.add(key);
    } catch {
      return { approved: new Set(), invalid: true };
    }
  }
  return { approved, invalid: false };
}

import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { expect, it } from "vitest";

// The behavior-level tests exercise the readers and screens. These additional
// raw-pattern receipts cover each replaced literal site, including private
// helpers that are not reachable at this size through their request schema.
// Bind every pattern to actual source rather than testing an orphan copy.
// elementTags in candidate-full-text.ts builds its closing-tag pattern from the names it is asked for;
// w375-text-patterns.test.ts times it through the page reader instead.
const sites: Array<[string, number, string, string]> = [
  ["apps/research-mcp/src/actions/gemini-scout-route.ts", 988, "(?<![A-Z0-9._%+-])[.%+-]*[A-Z0-9_][A-Z0-9._%+-]*@[A-Z0-9.-]+\\.[A-Z]{2,}\\b", "iu"],
  ["apps/research-mcp/src/actions/research-bounded-evidence.ts", 18, "(?:(?<![A-Z0-9._%+-])[.%+-]*[A-Z0-9_][A-Z0-9._%+-]*@[A-Z0-9.-]+\\.[A-Z]{2,}\\b|(?:\\+?\\d[\\d .()-]{6,}\\d)|https?:\\/\\/|(?:^|\\s)@[A-Za-z0-9_.-]{2,})", "iu"],
  ["apps/research-mcp/src/atlas/contact-check.ts", 144, "(?<![ .(-])[ .(-]+$", "u"],
  ["apps/research-mcp/src/atlas/contact-check.ts", 145, "(?<![ .(-])[ .(-]+$", "u"],
  ["apps/research-mcp/src/atlas/contact-check.ts", 190, "^[ .)-]+|(?<![ .(-])[ .(-]+$", "gu"],
  ["apps/research-mcp/src/community-leads.ts", 117, "(?<![\\s.,:;。、：；，．])[\\s.,:;。、：；，．]+$", "u"],
  ["apps/research-mcp/src/findings/dossier-privacy.ts", 78, "https?:\\/\\/|www\\.|(?<![\\w.+-])[.+-]*\\w[\\w.+-]*@[\\w-]+\\.\\w", "iu"],
  ["apps/research-mcp/src/findings/dossier-privacy.ts", 158, "(?<![\\s\"'“”‘’«»(\\[])[\\s\"'“”‘’«»(\\[]+$", "u"],
  ["apps/research-mcp/src/lessons/privacy-screen.ts", 36, "<\\/?[A-Za-z]", "u"],
  ["apps/research-mcp/src/lessons/privacy-screen.ts", 38, "\\[[^\\[\\]]*\\]\\(", "u"],
  ["apps/research-mcp/src/lessons/privacy-screen.ts", 41, "(?<![A-Z0-9._%+-])[.%+-]*[A-Z0-9_][A-Z0-9._%+-]*@[A-Z0-9.-]+\\.[A-Z]{2,}\\b", "iu"],
  ["apps/research-mcp/src/lessons/privacy-screen.ts", 51, "<\\|\\s*(?:user|assistant|system|tool)\\s*\\|>|(?:^|\\n)[^\\S\\n]*(?:user|assistant|system|tool)\\s*:", "iu"],
  ["apps/research-mcp/src/lessons/privacy-screen.ts", 52, "(?:[\"“][^\"”\\n]{280,}[\"”]|['‘][^'’\\n]{280,}['’]|(?:^|\\n)[^\\S\\n]*>[\\s\\S]{280,}|```[\\s\\S]{280,}(?:```|$))", "u"],
  ["apps/research-mcp/src/open-discovery.ts", 173, "(?<![\\s.,:;。、：；，．])[\\s.,:;。、：；，．]+$", "u"],
  ["apps/research-mcp/src/research-finalization-gate.ts", 6912, "(?<![.\\s])[.\\s]+$", "u"],
  ["apps/research-mcp/src/safety-limits.ts", 49, "(?<![a-z0-9+.-])[0-9+.-]*[a-z][a-z0-9+.-]*:\\/\\/|\\bfile:\\/|\\bmailto:\\S|(?:^|[^\\w:/])\\/\\/[^\\s/]|\\bwww\\.|\\b10\\.\\d{4,9}\\/\\S", "iu"],
  ["apps/research-mcp/src/source-lines.ts", 209, "(?<![\\s:：.])[\\s:：.]+$", "u"],
  ["apps/research-mcp/src/source-lines.ts", 308, "(?:(?<!\\S)\\S*:\\/\\/\\S*|(?:^|\\s)www\\.\\s?[\\p{L}\\p{N}-]{2,}\\.\\S+)$", "iu"],
  ["packages/evidence-repository/src/public-evidence-gap-intake.ts", 946, "(?<![A-Z0-9._%+-])([.%+-]*)[A-Z0-9_][A-Z0-9._%+-]*@[A-Z0-9.-]+\\.[A-Z]{2,}\\b", "giu"],
  ["packages/evidence-repository/src/research-contribution-check.ts", 71, "(?<![A-Z0-9._%+-])[.%+-]*[A-Z0-9_][A-Z0-9._%+-]*@[A-Z0-9.-]+\\.[A-Z]{2,}\\b", "iu"],
  ["packages/sources/src/candidate-full-text.ts", 273, "^\\s*(?:[:.]\\s*)?\\p{Lu}", "u"],
  ["packages/sources/src/candidate-full-text.ts", 303, "<\\/?(?:h[1-6]|p|div|section|article|li|tr|br|title|strong|b)\\b", "giu"],
  ["packages/sources/src/candidate-full-text.ts", 307, "<(?:[A-Za-z]|[/!?])", "gu"],
  ["packages/sources/src/candidate-full-text.ts", 323, "(?<![\\w:-])([\\w:-]+)\\s*=\\s*([\"'])(.*?)\\2", "gsu"],
  ["packages/sources/src/candidate-full-text.ts", 340, "(?<!\\s)\\s*\\n\\s*", "gu"],
  ["packages/sources/src/candidate-full-text.ts", 490, "\\shidden(?=\\s|=|>)|aria-hidden\\s*=\\s*[\"']true[\"']|style\\s*=\\s*[\"'][^\"']*display\\s*:\\s*none", "iu"],
  ["packages/sources/src/candidate-full-text.ts", 528, "<input\\b[^<>]*type\\s*=\\s*[\"']password[\"']", "iu"],
  ["packages/sources/src/candidate-full-text.ts", 537, "<(?:div|form|iframe)\\b[^<>]*(?:id|class|src)\\s*=\\s*[\"'][^\"']*(?:cf-challenge|challenge-form|g-recaptcha|h-captcha|challenges\\.cloudflare\\.com)[^\"']*[\"']", "iu"],
  ["packages/sources/src/forum-page.ts", 289, "(?<![\\w:-])([\\w:-]+)\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "gu"],
  ["packages/sources/src/full-text-admission.ts", 251, "^[^\\S\\r\\n\\u2028\\u2029]*pii[^\\S\\r\\n]*:[^\\S\\r\\n]*\\S", "imu"],
  ["packages/sources/src/full-text-admission.ts", 260, "^[^\\S\\r\\n\\u2028\\u2029]*(?:first.author|author)[^\\S\\r\\n]*:[^\\S\\r\\n]*\\S", "imu"],
  ["packages/sources/src/full-text-admission.ts", 261, "^[^\\S\\r\\n\\u2028\\u2029]*(?:publication.year|year)[^\\S\\r\\n]*:[^\\S\\r\\n]*\\d{4}", "imu"],
  ["packages/sources/src/full-text-admission.ts", 379, "^[^\\S\\r\\n\\u2028\\u2029]*(?:this (?:article|manuscript) is a )?preprint\\b", "imu"],
  ["packages/sources/src/full-text-admission.ts", 380, "^[^\\S\\r\\n\\u2028\\u2029]*(?:(?:author|accepted)[ -]accepted manuscript|accepted manuscript|author manuscript)\\b", "imu"],
  ["packages/sources/src/print-article.ts", 37, "^(.+?)(?<!\\s)\\s+\\(?(\\d{4})\\)?,\\s*(\\d+)(?:\\((\\d+)\\))?,\\s*(\\d+)\\s*[-–—]\\s*(\\d+)$", "u"],
  ["packages/sources/src/print-article.ts", 62, "^ISSN\\s*(?::\\s*)?(\\d{4}-\\d{3}[\\dX])$", "iu"],
  ["packages/sources/src/study-check-literal.ts", 92, "(?<!\\p{Nd})(\\p{Nd}+)\\.\\s+$", "u"],
  ["packages/sources/src/unpaywall-full-text.ts", 521, "(?<!\\s)\\s*\\n\\s*", "gu"],
];

it.each(sites)("does not repeatedly scan a long failed candidate at %s:%d", (path, _line, pattern, flags) => {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  expect(source).toContain("/" + pattern + "/" + flags);
  const re = new RegExp(pattern, flags);
  const size = 200_000;
  const units = ["a", "0", " ", ".", "<", ">", "[", "(", "\n", ".a", "<p ", "<div ", "<input ", "<h1>", "<sup>", "<!--"];
  const inputs = units.map((unit) => unit.repeat(Math.ceil(size / unit.length)).slice(0, size));
  inputs.push("ISSN" + " ".repeat(size - 5) + "!", ".".repeat(size - 1) + "x",
    "a" + " ".repeat(size - 2) + "!", "1" + ".".repeat(size - 2) + "2",
    "style=" + '"'.repeat(size - 6));
  const start = performance.now();
  for (const input of inputs) {
    re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(input)) !== null) {
      if (!re.global) break;
      if (match[0].length === 0) {
        if (re.lastIndex >= input.length) break;
        re.lastIndex += 1;
      }
    }
  }
  // Generous bound over all probes, not a microbenchmark.
  expect(performance.now() - start).toBeLessThan(10_000);
}, 15_000);

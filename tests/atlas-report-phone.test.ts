import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it } from "vitest";
import { renderAtlasPersonDispute } from "../apps/research-mcp/src/atlas/person-dispute-pages.js";
import { atlasReaderLayout, ATLAS_CSS, ATLAS_READER_CSS } from "../apps/research-mcp/src/atlas/pages.js";
import type { ShownFinding } from "../apps/research-mcp/src/atlas/page-data.js";
import type { AtlasReaderText } from "../apps/research-mcp/src/atlas/reader-texts.js";

// Hosted Ubuntu has Chrome. A file-only iframe establishes a literal 375px layout viewport (headless
// Chromium's top-level window has a minimum width). No site, provider, package install or external request.
it.skipIf(process.env.GITHUB_ACTIONS !== "true")("W117: both report forms fit 375px, display full sentences, and submit the selected key", () => {
  const dir = mkdtempSync(join(tmpdir(), "atlas-report-phone-"));
  const long = "An invented study " + "reports a longer sentence that must remain readable on a narrow screen ".repeat(5) + "to its end.";
  const reader: AtlasReaderText = {
    title: "A synthetic summary", question: "What happened?", howMuch: long,
    howSureWhy: "Uncertain.", who: "Adults.", studied: "A study.", means: "A result.",
    wouldChange: "A better study.", numbersFrom: ["doi:10.5555/invented"], written: "2026-12-01", checkedBy: "Fixture.",
  };
  const personClaims = { sentences: [{ key: "record-key", text: long, verdict: "plain", foldedNames: [] }] };
  try {
    for (const mode of [false, true]) {
      const finding = { publicationNumber: "P-9876", personClaims, ...(mode ? { reader } : {}) } as unknown as ShownFinding;
      const html = atlasReaderLayout.run(mode, () => renderAtlasPersonDispute(finding, "synthetic-token-123"));
      writeFileSync(join(dir, mode ? "reader.html" : "old.html"),
        html.replace(/<link rel="stylesheet" href="[^"]+">/u, () => "<style>" + (mode ? ATLAS_READER_CSS : ATLAS_CSS) + "</style>"));
    }
    // Only the test wrapper contains a script. The product HTML stays script-free.
    writeFileSync(join(dir, "check.html"), `<!doctype html><html><body>
<iframe width="375" height="667" style="border:0" src="old.html"></iframe>
<iframe width="375" height="667" style="border:0" src="reader.html"></iframe>
<pre id="result"></pre><script>
window.addEventListener("load", () => {
  const result = Array.from(document.querySelectorAll("iframe")).map(frame => {
    const doc = frame.contentDocument;
    const view = frame.contentWindow;
    const form = doc.querySelector(".person-dispute-form");
    const group = doc.querySelector(".sentence-choices");
    const labels = Array.from(doc.querySelectorAll(".sentence-choice span"));
    const record = doc.querySelector('input[value="record-key"]');
    const selected = labels.find(label => label.textContent === ${JSON.stringify(long)});
    record.click();
    return {
      viewport: view.innerWidth,
      fits: doc.documentElement.scrollWidth <= view.innerWidth && form.getBoundingClientRect().right <= view.innerWidth &&
        group.scrollWidth <= group.clientWidth && group.getBoundingClientRect().right <= form.getBoundingClientRect().right,
      full: labels.filter(label => label.textContent === ${JSON.stringify(long)}).length,
      wraps: selected.getBoundingClientRect().height > 40 && selected.scrollWidth <= selected.clientWidth &&
        selected.scrollHeight <= selected.clientHeight,
      submitted: new view.FormData(form).get("sentence")
    };
  });
  document.getElementById("result").textContent = JSON.stringify(result);
});
</script></body></html>`);
    const chrome = spawnSync("google-chrome", [
      "--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-background-networking",
      "--disable-extensions", "--disable-sync", "--no-first-run", "--no-default-browser-check",
      "--host-resolver-rules=MAP * ~NOTFOUND", "--allow-file-access-from-files",
      "--user-data-dir=" + join(dir, "profile"), "--dump-dom", "--virtual-time-budget=3000",
      pathToFileURL(join(dir, "check.html")).href,
    ], { encoding: "utf8", timeout: 20_000, maxBuffer: 2_000_000 });
    expect(chrome.error).toBeUndefined();
    expect(chrome.status, chrome.stderr.slice(-1500)).toBe(0);
    const result = /<pre id="result">([^<]+)<\/pre>/u.exec(chrome.stdout);
    expect(result, chrome.stdout.slice(-1500)).not.toBeNull();
    expect(JSON.parse(result![1]!)).toEqual([
      { viewport: 375, fits: true, full: 1, wraps: true, submitted: "record-key" },
      { viewport: 375, fits: true, full: 2, wraps: true, submitted: "record-key" },
    ]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}, 30_000);

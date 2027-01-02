import { beforeW122AtlasWording } from "./helpers/w122-atlas-wording.js";
import { createHash } from "node:crypto";
import { atlasStylesheetAt, atlasStylesheetPath, ATLAS_CSS, ATLAS_READER_CSS } from "../apps/research-mcp/src/atlas/pages.js";
import { atlasRouteOf } from "../apps/research-mcp/src/atlas/pages-http.js";
import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vitest";
import { atlasReaderRefreshScenario, rawPageDigests } from "./helpers/atlas-reader-refresh-scenario.js";

// The only deliberately random field in these response bodies is the correction form nonce.
// Freeze its generator (rather than removing any bytes after rendering) on both main and the draft.
vi.mock("../apps/research-mcp/src/atlas/person-dispute-pages.js", async importOriginal => ({
  ...await importOriginal<typeof import("../apps/research-mcp/src/atlas/person-dispute-pages.js")>(),
  newPersonDisputeToken: () => "a".repeat(24),
}));

it("keeps exact pinned release-build bytes with reader pages off, except the approved report form and stylesheet changes", async () => {
  const reference = JSON.parse(await readFile(new URL("./fixtures/atlas-reader-refresh-main.json", import.meta.url), "utf8"));
  expect(reference.made.commit).toBe("588205b5850055bfd03238acc7736fb09412add3");
  const off = await atlasReaderRefreshScenario();
  expect(Object.keys(off)).toHaveLength(74);
  expect(off["person mark /atlas/findings/P-1001/person"]?.status).toBe(200);
  const normalized = Object.fromEntries(Object.entries(off).map(([path, result]) => {
    if (!result.body.startsWith("<!doctype html>")) return [path, result];
    const link = `<link rel="stylesheet" href="${atlasStylesheetPath(false)}">`;
    expect(result.body.split(link), path).toHaveLength(2);
    let body = beforeW122AtlasWording(result.body.replace(link, '<link rel="stylesheet" href="/atlas/atlas.css">'));
    // W118 changes only the calculated figure wording; restore those exact phrases for the pinned byte comparison.
    // The new wording itself is asserted separately in atlas-pages.test.ts and atlas-reader-pages.test.ts.
    if (path.includes("/atlas/findings/P-")) {
      body = body.replaceAll("<p>Estimated difference: ", "<p>Difference: ")
        .replace(/No number needed to treat or harm is shown, because the range runs from [^<]+? out of 100 and so includes no difference\./gu,
          "<strong>No clear difference</strong>: the range includes no difference, so there is no number needed to treat or harm.");
    }
    // #849 replaces exactly this account notice. Reverse that approved change, not the page digest.
    if (path === "signed-in /atlas/account") {
      const notice = "Results of YouTube tools are never kept, here or in the call log. When a step names a YouTube video, a channel or a page of results in a tool's fields, AskRigor keeps a code in its place that can't be turned back into the original. It does the same with tool receipts that can identify a video. Your AI’s search words and notes stay, even if they contain a video address or ID. You cannot pick up such a step again from the saved record.";
      expect(body.split(notice)).toHaveLength(2);
      body = body.replace(notice, "Results of YouTube tools are never kept, here or in the call log: for a YouTube step AskRigor keeps the tool, what your AI asked and the time.");
    }
    return [path, { ...result, body, bytes: Buffer.byteLength(body), sha256: createHash("sha256").update(body).digest("hex") }];
  }));
  // Owner review 8086074345 expressly repairs the report form in BOTH layouts. Keep the pinned release
  // fixture intact: exactly these two response receipts (observed on hosted run 51906838603) change.
  // Every other response still has to match the old build byte for byte after CSS-link and approved W122 navigation normalization.
  expect(rawPageDigests(normalized)).toEqual({
    ...reference.pages,
    "person mark /atlas/findings/P-1001/person": {
      status: 200, bytes: 7412, sha256: "67ce1d1e9761899b0e1f09aea2b3d33f76617a555b774672e464a9a828989d6f",
    },
    "public /atlas/atlas.css": {
      // #850 preference/privacy CSS plus the three accepted #815 official-warning selectors.
      status: 200, bytes: 16345, sha256: "21282f3a9656d4ab9b768f45ca8e2254604fa41388d3224cfb31dab26838d7df",
    },
    // #846 approved the request title/instructions and user-count labels; their wording is
    // asserted independently by atlas-pages.test.ts and atlas-user-counts.test.ts.
    "public /atlas/research-requests": { status: 200, bytes: 6369, sha256: "8a38105e4ac0c5b4d24b696fb84536a1828bc8e0ecbf3b682686366a6ee196bb" },
    "public /atlas/users": { status: 200, bytes: 3647, sha256: "f692051d5498feef1f04e8131b26a659c69bc216202e6184e950b92424e3637d" },
    "public /atlas/users.svg": { status: 200, bytes: 620, sha256: "697d25c4b2b39954ed0db4262e8f28878730db8bd30b77e847d05806bbf03392" },
    // #850 adds five empty newlines for the disabled preference/privacy/learning slots;
    // no control or text is surfaced by those empty slots.
    "signed-in /atlas/account": { status: 200, bytes: 7999, sha256: "f9328b3ff08c16072c58a16228d2395fdff76f3c509a961921ec98c2b13efb5d" },
  });
});

it("retains the separate reader stylesheet with distinct content-addressed assets", async () => {
  const off = await atlasReaderRefreshScenario();
  const on = await atlasReaderRefreshScenario(true);
  expect(on["public /atlas/atlas.css"]?.body).toContain("h1.takeaway");
  expect(off["public /atlas/atlas.css"]?.body).not.toContain("h1.takeaway");
  expect(on["public /atlas/findings/P-1001"]?.body).toContain("class=\"label-line\"");
  for (const [reader, css] of [[false, ATLAS_CSS], [true, ATLAS_READER_CSS]] as const) {
    const path = atlasStylesheetPath(reader);
    expect(path).toContain(createHash("sha256").update(css).digest("hex").slice(0, 16));
    expect(atlasStylesheetAt(path)).toBe(css);
    for (const enabled of [false, true]) expect(atlasRouteOf(path, false, false, false, enabled)?.kind).toBe("stylesheet");
  }
  expect(atlasStylesheetPath(true)).not.toBe(atlasStylesheetPath(false));
});

it.each([false, true])("keeps the approved crisis help on every HTML page (readerPages=%s)", async readerPages => {
  const pages = await atlasReaderRefreshScenario(readerPages, readerPages);
  const help = '<aside id="help" class="shell" tabindex="-1" aria-label="Crisis help">' +
    '<p class="notice">If you are thinking about suicide or hurting yourself, you don’t have to face it alone: ' +
    '<a href="https://www.iasp.info/crisis-centres-helplines/" rel="noreferrer">look for a helpline in your country</a>. ' +
    'If you are in immediate danger, call your local emergency number or go to the nearest hospital.</p></aside>';
  const assetsOrDownloads = /(?:\/atlas\/atlas\.css|\/atlas\/sitemap\.xml|\/atlas\/users\.svg|\/download)$/u;
  let htmlPages = 0;
  for (const [path, { body }] of Object.entries(pages)) {
    if (assetsOrDownloads.test(path)) {
      expect(body, path).not.toContain('<aside id="help"');
      continue;
    }
    htmlPages++;
    expect(body, path).toMatch(/^<!doctype html>/u);
    expect(body.match(/<a href="#help">Crisis help<\/a>/gu), path).toHaveLength(1);
    expect(body.match(/id="help"/gu), path).toHaveLength(1);
    expect(body.match(/<details class="phone-menu">/gu) ?? [], path).toHaveLength(readerPages ? 1 : 0);
    expect(body.match(/<a class="crisis" href="#help">Crisis help<\/a>/gu) ?? [], path).toHaveLength(readerPages ? 1 : 0);
    expect(body.match(/id="atlas-phone-query"/gu) ?? [], path).toHaveLength(readerPages ? 1 : 0);
    expect(body, path).toContain(help);
    expect(body.indexOf(help), path).toBeGreaterThan(body.indexOf("</main>"));
    expect(body.indexOf(help) + help.length, path).toBeLessThan(body.indexOf("<footer"));
  }
  expect(htmlPages).toBe(readerPages ? 77 : 68);
});

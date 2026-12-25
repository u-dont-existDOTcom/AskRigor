import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vitest";
import { atlasReaderRefreshScenario, rawPageDigests } from "./helpers/atlas-reader-refresh-scenario.js";

// The only deliberately random field in these response bodies is the correction form nonce.
// Freeze its generator (rather than removing any bytes after rendering) on both main and the draft.
vi.mock("../apps/research-mcp/src/atlas/person-dispute-pages.js", async importOriginal => ({
  ...await importOriginal<typeof import("../apps/research-mcp/src/atlas/person-dispute-pages.js")>(),
  newPersonDisputeToken: () => "a".repeat(24),
}));

it("keeps exact pinned release-build bytes for all Atlas page families with reader pages off", async () => {
  const reference = JSON.parse(await readFile(new URL("./fixtures/atlas-reader-refresh-main.json", import.meta.url), "utf8"));
  expect(reference.made.commit).toBe("4f76a6b2614a3f4b7324487332fb97cb5ecf0a10");
  const off = await atlasReaderRefreshScenario();
  expect(Object.keys(off)).toHaveLength(74);
  expect(off["person mark /atlas/findings/P-1001/person"]?.status).toBe(200);
  expect(rawPageDigests(off)).toEqual(reference.pages);
});

it("retains the separate reader stylesheet without changing the existing stylesheet", async () => {
  const off = await atlasReaderRefreshScenario();
  const on = await atlasReaderRefreshScenario(true);
  expect(on["public /atlas/atlas.css"]?.body).toContain("h1.takeaway");
  expect(off["public /atlas/atlas.css"]?.body).not.toContain("h1.takeaway");
  expect(on["public /atlas/findings/P-1001"]?.body).toContain("class=\"label-line\"");
});

import type { AddressInfo } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { InMemoryAtlasCanonicalStore, InMemoryAtlasPageSource, InMemoryAtlasPublicationStore } from "@askrigor/evidence-repository";
import { AtlasChangeSignal } from "../apps/research-mcp/src/atlas/change-signal.js";
import { atlasRouteOf, createAtlasPagesHandler } from "../apps/research-mcp/src/atlas/pages-http.js";
import { atlasPageProblems, escapeHtml, renderCuratedResearchNote } from "../apps/research-mcp/src/atlas/pages.js";
import { curatedResearchNote, researchNoteForFinding, researchNotePath } from "../apps/research-mcp/src/atlas/curated-research-notes.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { loadAtlasFindingPage, type ShownFinding } from "../apps/research-mcp/src/atlas/page-data.js";

vi.mock("../apps/research-mcp/src/atlas/page-data.js", async (original) => ({
  ...await original<typeof import("../apps/research-mcp/src/atlas/page-data.js")>(),
  loadAtlasFindingPage: vi.fn(),
}));

const note = curatedResearchNote("2021-janssen-tts-mortality-coding")!;
const parent = { publicationNumber: "P-1361", status: { kind: "checked", atlasNumber: "F-1097", checkedOn: "2026-12-28" },
  topic: { key: "vaccine-death-certificate-coding", label: "Vaccine death-certificate coding" }, kept: false } as Pick<ShownFinding,
    "publicationNumber" | "status" | "topic" | "kept">;

describe("owner-approved interim Atlas research note", () => {
  it("renders every block, the exact code and output, navigation, and scope warnings, escaped", () => {
    const page = renderCuratedResearchNote(note);
    expect(page).toContain('<meta name="robots" content="noindex">');
    expect(page).toContain('href="/atlas/findings/P-1361"');
    expect(page).toContain("not independently human-verified");
    expect(page).toContain("3,472,120");
    expect(page).toContain("195");
    expect(page).toContain("198");
    expect(page).toContain("zero to all nine");
    expect(page).toContain("does not identify either group");
    expect(page).not.toMatch(/Joel Rosenblum|2027-HHS-FOIA|@gmail\.com/);
    for (const block of note.blocks) {
      if (block.kind === "heading") expect(page).toContain('<h2 id="' + block.id + '">');
      if (block.kind === "code") expect(page).toContain('<pre class="research-note-code"><code>' + escapeHtml(block.text) + '</code></pre>');
    }
    for (const [, href] of page.matchAll(/href="#([^"]+)"/g)) expect(page).toContain('id="' + href + '"');
    const json = note.blocks.find((block) => block.kind === "code" && block.language === "json");
    if (json?.kind !== "code") throw new Error("exact output missing");
    const counts = JSON.parse(json.text).counts;
    expect(counts.all_occurrences).toMatchObject({ records: 3472120, any_Y590: 195, underlying_Y590: 66 });
    expect(counts.age_18_64).toMatchObject({ records: 938185, any_Y590: 46, any_Y590_and_hemorrhage_or_CVST: 0 });
    expect(atlasPageProblems(page)).toEqual([]);
  });

  it("only links the intended still-visible parent", () => {
    expect(researchNoteForFinding(parent)).toBe(note);
    expect(researchNoteForFinding({ ...parent, publicationNumber: "P-1362" })).toBeUndefined();
    expect(researchNoteForFinding({ ...parent, kept: true })).toBeUndefined();
    expect(researchNoteForFinding({ ...parent, status: { kind: "unreviewed" } })).toBeUndefined();
    expect(researchNoteForFinding({ ...parent, status: { kind: "superseded", atlasNumber: "F-1097", checkedOn: "2026-12-28" } })).toBeUndefined();
    expect(researchNoteForFinding({ ...parent, topic: null })).toBeUndefined();
    expect(atlasRouteOf(researchNotePath(note))).toEqual({ kind: "research-note", slug: note.slug });
  });

  it("serves the anonymous note only while its parent resolves, and does not cache withdrawals", async () => {
    const source = new InMemoryAtlasPageSource({ publications: new InMemoryAtlasPublicationStore(),
      canonical: new InMemoryAtlasCanonicalStore() });
    const handler = createAtlasPagesHandler({ enabled: true, source, signal: new AtlasChangeSignal() });
    const server = createAskRigorHttpServer({ publicServerEnabled: false, atlasPagesHandler: handler });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    try {
      vi.mocked(loadAtlasFindingPage).mockResolvedValueOnce({ model: { finding: parent } } as Awaited<ReturnType<typeof loadAtlasFindingPage>>);
      const response = await fetch(base + researchNotePath(note));
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(await response.text()).toContain("Appendix C: Aggregate output");
      vi.mocked(loadAtlasFindingPage).mockResolvedValueOnce({});
      const removed = await fetch(base + researchNotePath(note));
      expect(removed.status).toBe(404);
      expect(await removed.text()).not.toContain("3,472,120");
      expect((await fetch(base + "/atlas/research-notes/unknown")).status).toBe(404);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

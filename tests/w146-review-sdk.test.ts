import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { serverDirectionValues } from "../apps/research-mcp/src/tool-result.js";
import { TARGETED_WORDS_GUIDANCE, VIDEO_PEOPLE_GUIDANCE } from "../apps/research-mcp/src/youtube-targeted-comments.js";
import * as videoAudit from "../apps/research-mcp/src/youtube-video-community-audit.js";
import { FROZEN_FIXTURE_SURFACES, frozenSurfaceServer, servedToolList } from "../scripts/freeze-tool-lists.mts";
import { config, video, words, row, deps, now } from "./helpers/w146-review-audit.js";

const surfaces = [...FROZEN_FIXTURE_SURFACES, "gemini-off"] as const;
const serverFor = (surface: typeof surfaces[number]) => surface === "gemini-off"
  ? createAskRigorServer("gemini", { mcpSurface: "/mcp/gemini", geminiFinalCheckMode: "off" })
  : frozenSurfaceServer(surface);
function paths(value: unknown, path = ""): string[] {
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => key === "oneOf" ? [path + "." + key] : paths(child, path + "." + key));
}
afterEach(() => vi.restoreAllMocks());

describe("W146 review 1 — published output schemas are open unions, not exclusive ones", () => {
  it("W150: treats only directions from the actual YouTube producers as directions", () => {
    const words = { comment_reading_guidance: VIDEO_PEOPLE_GUIDANCE, targeted_comments: {
      guidance: TARGETED_WORDS_GUIDANCE, note: "Synthetic next-step note.",
      words: ["caller text"], matches: [{text: "provider text", excerpt: "provider excerpt"}] } };
    for (const tool of ["get_youtube_comments", "search_youtube_comments", "audit_youtube_community"])
      expect(serverDirectionValues(words, tool)).toEqual([VIDEO_PEOPLE_GUIDANCE]);
    expect(serverDirectionValues(words, "audit_youtube_video_community")).toEqual([
      VIDEO_PEOPLE_GUIDANCE, TARGETED_WORDS_GUIDANCE, "Synthetic next-step note."
    ]);
    expect(serverDirectionValues(words, "search_pubmed")).toEqual([]);
  });
  it.each(surfaces)("has no output oneOf on %s", async surface => {
    const bad = (await servedToolList(serverFor(surface))).flatMap(tool =>
      paths(tool.outputSchema).map(path => tool.name + path));
    expect(bad).toEqual([]);
  });
  it.each(surfaces.flatMap(surface => (["not searched", "matches", "no matches", "last step"] as const)
    .map(shape => [surface, shape] as const)))("checks %s %s using SDK callTool", async (surface, shape) => {
    const actual = videoAudit.auditYoutubeVideoCommunity;
    const first = [row("invented-a", "brighter lantern"), ...Array.from({length: 30}, (_, i) => row("invented-b-"+i,"ordinary lantern "+"x ".repeat(120)))];
    const second = [row("invented-last", "worse lantern")];
    const fixture = deps(first, second);
    const initial = shape === "last step" ? await actual({video_id_or_url: video, comment_search_words: words}, config, { dependencies: deps(first, second), now }) : undefined;
    vi.spyOn(videoAudit, "auditYoutubeVideoCommunity").mockImplementation(async (input) =>
      actual(input, config, { dependencies: fixture, now }));
    const server = serverFor(surface);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "w146-review-sdk", version: "1.0.0" });
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const listed = (await client.listTools()).tools.find(t => t.name === "audit_youtube_video_community");
      expect(listed).toBeDefined();
      const args = shape === "last step" ? { continuation_token: initial!.continuation_token!, comment_search_words: words } :
        { video_id_or_url: video, ...(shape === "not searched" ? {} : { comment_search_words: shape === "no matches" ? ["imagined-nonmatch"] : words }) };
      // listTools above populates the SDK's output-schema validator. Do not call server handlers directly.
      const result = await client.callTool({ name: "audit_youtube_video_community", arguments: args });
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent?.targeted_comments).toMatchObject(shape === "not searched" ? { status: "not_searched" } :
        { status: "searched_this_step", matched: shape === "no matches" ? 0 : 1 });
      expect(result.structuredContent?.continuation_recommended).toBe(shape !== "last step");
      // W150 joins W146's producer fields with the closed direction list from
      // W149. The actual SDK result carries these directions already, without
      // inventing an additional ai_guidance pointer to them.
      const fields = result.structuredContent!;
      const target = fields.targeted_comments as { guidance: string; note: string };
      const directions = serverDirectionValues(fields, "audit_youtube_video_community");
      expect(directions).toEqual(expect.arrayContaining([VIDEO_PEOPLE_GUIDANCE, target.guidance, target.note]));
      expect(JSON.stringify(fields.ai_guidance ?? [])).not.toContain("See comment_reading_guidance.");
      expect(JSON.stringify(fields.ai_guidance ?? [])).not.toContain("See targeted_comments.guidance.");
      if (shape === "not searched") {
        expect(result.structuredContent?.targeted_comments).toMatchObject({ guidance: TARGETED_WORDS_GUIDANCE });
        expect(JSON.stringify(result.content)).toContain(TARGETED_WORDS_GUIDANCE);
      }
      const limitation = "Words are matched as written: someone who used another word or wrote in another language can be missing from this list.";
      const direction = "Before you answer, look for them with search_youtube_comments: the word for the person's situation in a few other languages viewers may write in, and other words for the harms that would matter here.";
      if (shape === "last step") {
        expect(result.structuredContent?.sample).toBeDefined();
        expect((await client.listTools()).tools.some(t => t.name === "search_youtube_comments")).toBe(true);
        expect(result.structuredContent?.targeted_comments).toMatchObject({ note: expect.stringMatching(new RegExp("missing from this list\\. Before you answer, look for them with search_youtube_comments:")) });
        expect((result.structuredContent?.targeted_comments as { note: string }).note.endsWith(limitation + " " + direction)).toBe(true);
        expect(JSON.stringify(result.content)).toContain(direction);
      } else {
        expect(JSON.stringify(result.structuredContent?.targeted_comments)).not.toContain(limitation);
      }
      if (shape === "matches" || shape === "no matches") {
        expect(result.structuredContent?.targeted_comments).toMatchObject({ shown: 0, matches: [], comments_still_unread: "unknown" });
        const next = result.structuredContent?.next_call;
        expect(next).not.toHaveProperty("continuation_token");
        const repeated = shape === "no matches" ? ["imagined-nonmatch"] : words;
        expect(next).toEqual({ comment_search_words: repeated });
        expect(result.structuredContent?.targeted_comments).toMatchObject({
          note: expect.stringContaining("send the arguments in next_call with the continuation_token of this result")
        });
      }
    } finally { await client.close(); await server.close(); }
  }, 30_000);
});

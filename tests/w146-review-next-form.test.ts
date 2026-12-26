import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import * as audit from "../apps/research-mcp/src/youtube-video-community-audit.js";
import { FROZEN_FIXTURE_SURFACES, frozenSurfaceServer } from "../scripts/freeze-tool-lists.mts";
import { config, video, words, row, deps, now } from "./helpers/w146-review-audit.js";

const surfaces = [...FROZEN_FIXTURE_SURFACES, "gemini-off"] as const;
const serverFor = (surface: typeof surfaces[number]) => surface === "gemini-off"
  ? createAskRigorServer("gemini", { mcpSurface: "/mcp/gemini", geminiFinalCheckMode: "off" })
  : frozenSurfaceServer(surface);
afterEach(() => vi.restoreAllMocks());

describe("W146 review 7 — repeat the form actually sent, not the app's guessed form", () => {
  it.each(surfaces.flatMap(surface => (surface.startsWith("gemini") ? ["top"] : ["top","later"])
    .map(form => [surface, form] as const)))("continues %s %s", async (surface, form) => {
    const actual = audit.auditYoutubeVideoCommunity;
    const first = [row("early", "brighter lantern"), ...Array.from({length: 30}, (_, i) => row("ordinary-"+i, "ordinary comment "+ "x ".repeat(120)))];
    const second = [row("late", "worse lantern")];
    const fixture = deps(first, second);
    vi.spyOn(audit, "auditYoutubeVideoCommunity").mockImplementation(async input => actual(input, config, {dependencies:fixture, now}));
    const server = serverFor(surface);
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const client = new Client({name:"w146-form",version:"1"});
    const product_identity = {names:["lantern"], maker_names:[], other_variant_names:[]};
    const args = form === "top" ? {comment_search_words:words, product_identity} : {later_inputs:{comment_search_words:words}, product_identity};
    try {
      await server.connect(st); await client.connect(ct); await client.listTools();
      const start = await client.callTool({name:"audit_youtube_video_community", arguments:{video_id_or_url:video, ...args}});
      expect(start.isError).not.toBe(true);
      expect(start.structuredContent?.continuation_recommended).toBe(true);
      const next = start.structuredContent?.next_call as Record<string, unknown>;
      expect(next).toEqual(args);
      const end = await client.callTool({name:"audit_youtube_video_community", arguments:{...args,...next,continuation_token:start.structuredContent?.continuation_token}});
      expect(end.isError).not.toBe(true);
      expect(end.structuredContent?.continuation_recommended).toBe(false);
      expect(end.structuredContent?.targeted_comments).toMatchObject({matched_so_far:2});
    } finally {await client.close(); await server.close();}
  },30_000);
});

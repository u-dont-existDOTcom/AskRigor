import { expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { frozenSurfaceServer } from "../scripts/freeze-tool-lists.mts";
import * as audit from "../apps/research-mcp/src/youtube-video-community-audit.js";
import { carryTargetedComments, deferredTargetedComments } from "../apps/research-mcp/src/youtube-targeted-comments.js";
import { row, words, config, video, deps, now } from "./helpers/w146-review-audit.js";

it("offers single-word search as an individual lead when the audit cannot finish, not while it can continue", () => {
  const {result} = carryTargetedComments([row("early","brighter lantern")],words,[]);
  const terminal = deferredTargetedComments(result,"50",1,false);
  expect(terminal.guidance).toContain("The audit did not finish; matching comments are withheld.");
  expect(terminal.guidance).toContain("search_youtube_comments can look for single comments by one of these words, as leads only.");
  expect(terminal.matches).toEqual([]);
  expect(deferredTargetedComments(result,"50",1,true).guidance).not.toContain("search_youtube_comments");
});

it("delivers an unfinished-audit lead in both halves of an actual MCP result", async () => {
  const actual = audit.auditYoutubeVideoCommunity;
  const first = [row("early","brighter lantern")];
  const fixture = deps(first);
  vi.mocked(fixture.get_segment).mockResolvedValue({
    video_id: video, comments: first, top_level_comments_retrieved: 1, replies_retrieved: 0,
    comment_thread_pages: 1, reply_pages: 0, reply_count_mismatches: [], exhausted: false,
    access_status: "partial", limitations: ["Invented terminal access boundary"]
  });
  vi.spyOn(audit, "auditYoutubeVideoCommunity").mockImplementation(async input => actual(input,config,{dependencies:fixture,now}));
  const server = frozenSurfaceServer("mcp");
  const [ct,st] = InMemoryTransport.createLinkedPair();
  const client = new Client({name:"w146-unfinished",version:"1"});
  try {
    await server.connect(st); await client.connect(ct); await client.listTools();
    const result = await client.callTool({name:"audit_youtube_video_community",arguments:{video_id_or_url:video,comment_search_words:words}});
    expect(result.structuredContent?.targeted_comments).toMatchObject({matches:[],guidance:expect.stringContaining("search_youtube_comments can look for single comments by one of these words, as leads only.")});
    expect(JSON.stringify(result.content)).toContain("search_youtube_comments can look for single comments by one of these words, as leads only.");
    expect(result.structuredContent?.next_call).toBeUndefined();
  } finally {await client.close(); await server.close();vi.restoreAllMocks();}
});

import { createHash } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Invented 500-comment thread. Independent short ids, realistic medium-length
// bodies, and five provider pages; no socket or external process except stdio.
const server = new McpServer({ name: "w151-measurement", version: "1" });
const url = "https://www.reddit.com/r/synthetic/comments/abc123/";
const post = { id: "abc123", name: "t3_abc123", title: "Learning to grow herbs indoors",
  body: "Which containers have worked for you?", author: "fixture-op", subreddit: "synthetic",
  url, score: 4, comment_count: 500, created: 1_700_000_000, removed: false };
const idOf = (i) => createHash("sha256").update(String(i)).digest("hex").slice(0, 7);
const comments = (index) => {
  const items = Array.from({ length: 100 }, (_, i) => {
    const id = idOf(index * 100 + i);
    return { id, name: "t1_" + id, parent_id: "t3_abc123", thread_id: "abc123",
      body: ("I tried a larger container and changed the watering schedule. The leaves looked better after a week, but the weather changed as well. ").repeat(3),
      removed: false, collapsed: false, author: "fixture-" + i, score: 2, created: 1_700_000_010,
      url: url + "comment/" + id + "/", depth: 0, relationship_verified: true };
  });
  return { source: "reddit", thread_id: "abc123", comments: items,
    returned_count: items.length, loaded_comments: items.length,
    next_page_token: index < 4 ? "page-" + (index + 1) : null,
    reply_continuations: [], account_session_verified: true,
    all_comments_collected: index === 4, scope: "synthetic" };
};
for (const name of ["get_reddit_thread", "get_reddit_comments", "expand_reddit_comments", "search_reddit"]) {
  server.registerTool(name, { inputSchema: z.object({}).passthrough() }, async (input) => {
    const result = name === "get_reddit_thread" ? { source: "reddit", post } :
      name === "search_reddit" ? { source: "reddit", posts: [{ id: post.id, name: post.name,
        subreddit: post.subreddit, title: post.title, url }], next_page_token: "t3_abc123",
        account_session_verified: true, scope: "synthetic" } :
      comments(name === "get_reddit_comments" ? 0 : Number(input.page_token.split("-")[1]));
    return { structuredContent: result, content: [{ type: "text", text: "Invented fixture" }] };
  });
}
await server.connect(new StdioServerTransport());

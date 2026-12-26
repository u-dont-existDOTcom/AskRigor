import { expect, it } from "vitest";
import { carryTargetedComments, deferredTargetedComments } from "../apps/research-mcp/src/youtube-targeted-comments.js";
import { row, words } from "./helpers/w146-review-audit.js";

it("offers single-word search as an individual lead when the audit cannot finish, not while it can continue", () => {
  const {result} = carryTargetedComments([row("early","brighter lantern")],words,[]);
  const terminal = deferredTargetedComments(result,"50",1,false);
  expect(terminal.guidance).toContain("The audit did not finish; matching comments are withheld.");
  expect(terminal.guidance).toContain("search_youtube_comments can look for single comments by one of these words, as leads only.");
  expect(terminal.matches).toEqual([]);
  expect(deferredTargetedComments(result,"50",1,true).guidance).not.toContain("search_youtube_comments");
});

import { expect, it } from "vitest";
import { TARGETED_WORDS_GUIDANCE, unsearchedComments, targetCommentWordsSchema } from "../apps/research-mcp/src/youtube-targeted-comments.js";

it("W146 review 4 — asks for the person's situation first, then outcomes, not the video's subject", () => {
  const text = TARGETED_WORDS_GUIDANCE;
  expect(text).toContain("the person's own situation or group");
  expect(text.indexOf("the person's own situation or group")).toBeLessThan(text.indexOf("benefit, harm and no change"));
  expect(text).toContain("not the video's own subject");
  expect(text).toContain("languages");
  expect(text).toContain("examples only");
  expect(unsearchedComments().guidance).toBe(text);
  expect(targetCommentWordsSchema.description).toBe(text);
});


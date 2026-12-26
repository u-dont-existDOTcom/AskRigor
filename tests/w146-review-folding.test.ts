import { expect, it } from "vitest";
import { matchTargetedComments } from "../apps/research-mcp/src/youtube-targeted-comments.js";
import { row } from "./helpers/w146-review-audit.js";

it("W146 review 2 — folds ordinary punctuation, NFKC and whitespace on both sides, retaining exact text", () => {
  const texts = ["Didn’t  help at all", "Didn‘t\nhelp", "Didnʼt\thelp", "Didn＇t help", "Ｆｕｌｌ　“width”", "full ”width“", "did not help"];
  const result = matchTargetedComments(texts.map((s,i) => row("typing-"+i,s)), ["didn't help", 'full "width"']);
  expect(result.matched).toBe(6);
  expect(result.matches.map(r=>r.text).sort()).toEqual(texts.slice(0,6).sort());
  expect(matchTargetedComments([row("opposite","didn't help")],["DIDN’T\n help"]).matched).toBe(1);
});
it("W146 review 2 — locates an exact original excerpt after large whitespace contraction and compatibility expansion", () => {
  const original = "x".repeat(9200) + " \n".repeat(1800) + "ﬃ".repeat(1700) + " Didn’t\n\t help " + "界".repeat(4200);
  const hit = matchTargetedComments([row("long-typing", original)], ["didn't help"]);
  expect(hit).toMatchObject({matched:1,shown:1,matches:[{excerpt:"The rest of this comment is not shown."}]});
  expect(hit.matches[0]!.text).toContain("Didn’t\n\t help");
  expect(original).toContain(hit.matches[0]!.text);
});


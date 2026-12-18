import { describe, expect, it } from "vitest";
import { apifySourceFitEnabledFor, APIFY_SOURCE_FIT_SHADOW, APIFY_SOURCE_FIT_SHADOW_PLAIN, withApifySourceFitShadow }
  from "../apps/research-mcp/src/apify-source-fit-shadow.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { clientResultBytes, resultForClient } from "../apps/research-mcp/src/tool-result.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";

const owner = "auth0|synthetic-owner";
const env = { ASKRIGOR_OAUTH_ALLOWED_SUBJECT: owner, ASKRIGOR_APIFY_SOURCE_FIT_SHADOW: "dev" };

function menu(next: "go_on" | "ask" = "go_on", lane?: string): CallToolResult {
  return { content: [{ type: "text", text: "Unchanged ordinary rule." }],
    structuredContent: { ok: true, researchMenu: { next, ...(lane === undefined ? {} : { lane }) } } };
}

describe("source-fit shadow advisory", () => {
  it("accepts only the exact authenticated owner and exact opt-in dev mode", () => {
    expect(apifySourceFitEnabledFor(owner, env)).toBe(true);
    for (const value of [undefined, "", "off", "on", "true", "trial", "DEV", " dev "]) {
      expect(apifySourceFitEnabledFor(owner, { ...env, ASKRIGOR_APIFY_SOURCE_FIT_SHADOW: value })).toBe(false);
    }
    for (const subject of ["", "auth0|another", owner + " ", owner + "2"]) {
      expect(apifySourceFitEnabledFor(subject, env)).toBe(false);
    }
    expect(apifySourceFitEnabledFor(owner, { ...env, ASKRIGOR_OAUTH_ALLOWED_SUBJECT: undefined })).toBe(false);
  });

  it("adds just one structured advisory field without mutating the plan or prior content", () => {
    const baseline = menu();
    const original = JSON.stringify(baseline);
    const changed = withApifySourceFitShadow(baseline, true, () => true);
    expect(changed).not.toBe(baseline);
    expect(changed.content).toBe(baseline.content);
    expect(changed.structuredContent).toEqual({ ...baseline.structuredContent,
      source_fit_advisory: { reference: "source-fit-r2", text: APIFY_SOURCE_FIT_SHADOW } });
    const copied = resultForClient("manage_research_access", changed, false).content.at(-1);
    expect(copied?.type).toBe("text");
    expect(JSON.parse((copied as { text: string }).text)).toEqual(changed.structuredContent);
    expect(resultForClient("manage_research_access", changed, true)).toBe(changed);
    expect(JSON.stringify(baseline)).toBe(original);
  });

  it("uses the owner's reference language, including the plain form", () => {
    const baseline = menu();
    const plain = withApifySourceFitShadow(baseline, true, () => true, true);
    expect(plain.structuredContent?.source_fit_advisory).toEqual({ reference: "source-fit-r2", text: APIFY_SOURCE_FIT_SHADOW_PLAIN });
    for (const text of [APIFY_SOURCE_FIT_SHADOW, APIFY_SOURCE_FIT_SHADOW_PLAIN]) {
      expect(text).toContain("owner");
      expect(text).toContain("only in a separate note in the reply after the completed final check");
      expect(text).toContain("in no tool input, including the answer_draft sent to finalize_research, later_inputs.research_note");
      expect(text).toContain("based only on evidence and searches from the ordinary completed research");
      expect(text).not.toMatch(/synonyms|local names|negative or exception searches|prefer exact-scope/iu);
      expect(text).not.toMatch(/(?:^|[.!?]\s+)(?:Identify|Look for|Prefer|Do not|State|Give|Call)\b/u);
    }
  });

  it("states disjoint first-established categories and the uncertainty fallback in both reference forms", () => {
    for (const text of [APIFY_SOURCE_FIT_SHADOW, APIFY_SOURCE_FIT_SHADOW_PLAIN]) {
      expect(text).toContain("first established case in this order");
      expect([...text.matchAll(/(NO_GAIN|FREE_FIRST|ACCESS_BARRED|CONSIDER_CAPPED_SAMPLE|CANNOT_TELL) —/gu)]
        .map(match => match[1])).toEqual(["NO_GAIN", "FREE_FIRST", "ACCESS_BARRED", "CONSIDER_CAPPED_SAMPLE", "CANNOT_TELL"]);
      expect(text).toContain("a specific, relevant, permitted free source is known");
      expect(text).toContain("a login-only group counts as barred");
      expect(text).toContain("ordinary research actually examined the relevant free options");
      expect(text).toContain("A lack of a free search alone is not FREE_FIRST or NO_GAIN");
    }
  });

  it("keeps the real serialized result within the client budget at the boundary", () => {
    const baseline = menu();
    const extra = clientResultBytes(withApifySourceFitShadow(baseline, true, () => true)) - clientResultBytes(baseline);
    const nearLimit = (bytes: number): CallToolResult => ({ ...baseline, content: [{ type: "text",
      text: "x".repeat(bytes - clientResultBytes({ ...baseline, content: [{ type: "text", text: "" }] })) }] });
    const fits = (candidate: CallToolResult) => clientResultBytes(candidate) <= MCP_RESULT_MAX_BYTES;
    const justFits = nearLimit(MCP_RESULT_MAX_BYTES - extra);
    expect(clientResultBytes(withApifySourceFitShadow(justFits, true, fits))).toBe(MCP_RESULT_MAX_BYTES);
    const oneOver = nearLimit(MCP_RESULT_MAX_BYTES - extra + 1);
    expect(withApifySourceFitShadow(oneOver, true, fits)).toBe(oneOver);
    expect(fits(oneOver)).toBe(true);
  });

  it("does not change disabled, ask, light, error, missing-menu or too-large results", () => {
    const untouched = [menu("ask"), menu("go_on", "light"), { ...menu(), isError: true },
      { content: [], structuredContent: { ok: false } }, { content: [] }];
    for (const result of untouched) {
      expect(withApifySourceFitShadow(result, true, () => { throw Error("must not measure"); })).toBe(result);
    }
    const baseline = menu();
    expect(withApifySourceFitShadow(baseline, false, () => { throw Error("must not measure"); })).toBe(baseline);
    expect(withApifySourceFitShadow(baseline, true, () => false)).toBe(baseline);
    expect(withApifySourceFitShadow(baseline, true, () => { throw Error("size unavailable"); })).toBe(baseline);
  });
});

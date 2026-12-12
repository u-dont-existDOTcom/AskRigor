import { describe, expect, it } from "vitest";

import { frozenSurfaceServer, servedToolList } from "../scripts/freeze-tool-lists.mts";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";

// Owner answer 484b (10 Dec 2026): the tool-list fixes that were waiting go out in the same refresh as #648's list
// change, so each app refreshes once (docs/superpowers/plans/2026-12-10-waiting-tool-list-fixes.md).
type Schema = { description?: string; pattern?: string; properties?: Record<string, Schema>; items?: Schema };
const lists = { mcp: servedToolList(frozenSurfaceServer("mcp")), claude: servedToolList(frozenSurfaceServer("claude")),
  gemini: servedToolList(frozenSurfaceServer("gemini")) };
const tool = async (surface: keyof typeof lists, name: string) => (await lists[surface]).find((entry) => entry.name === name)!;
const input = async (surface: keyof typeof lists, name: string) =>
  (await tool(surface, name)).inputSchema as unknown as Schema;

describe("the final check's two waiting descriptions", () => {
  it.each(["mcp", "claude"] as const)("publishes both on %s", async (surface) => {
    const finalCheck = await input(surface, "finalize_research");
    expect(finalCheck.properties!.key_sources!.items!.properties!.id!.description)
      .toBe("DOI, PMID or PMCID, or the link of a forum thread read here with read_forum_thread.");
    expect(finalCheck.properties!.plain_answer_comparison!.items!.properties!.sources!.description).toBe(
      "List studies audited in full text here (DOI, PMID or PMCID), videos whose comments were read here (video ID), " +
      "or, for a claim about what people report, forum threads read here (the link community_searches threads_read gives). " +
      "You may omit sources if answer_quote matches the quote in absence_claims and you give its backing. " +
      "For support_not_located, pass the literature search receipt. For other states, list the studies in that claim " +
      "and pass their full-text method audit receipts. For direct_null_evidence or bounded_exclusion, include the " +
      "estimate and its interval in the quote. You may also omit sources if answer_quote matches the change in " +
      "corrections and you declare by_user false because the research found the error.");
  });

  it("leaves Gemini's own final check without them: it has its own input and no forum reader", async () => {
    const gemini = JSON.stringify(await lists.gemini);
    expect(gemini).not.toContain("read_forum_thread");
    expect(gemini).not.toContain("first-turn correction");
    expect((await input("gemini", "finalize_research")).properties!.key_sources!.items!.properties!.id)
      .toEqual({ type: "string" });
  });
});

describe("acquire_open_full_text's published doi pattern", () => {
  const SICI = "10.1002/(SICI)1099-0000(19990101)1:1<1::AID-SYN1>3.0.CO;2-X";
  it.each(["mcp", "claude"] as const)("takes an older SICI-form DOI on %s, and still refuses a space", async (surface) => {
    const pattern = new RegExp((await input(surface, "acquire_open_full_text")).properties!.doi!.pattern!, "u");
    expect(pattern.test(SICI)).toBe(true);
    expect(pattern.test(SICI.replaceAll("<", "%3C").replaceAll(">", "%3E"))).toBe(true);
    expect(pattern.test("10.1002/two words")).toBe(false);
  });

  it("is not on Gemini's list, whose doi is a plain string", async () => {
    expect((await input("gemini", "acquire_open_full_text")).properties!.doi).not.toHaveProperty("pattern");
  });
});

// Bug report ARL-0131: the version tool's title and safe-to-repeat mark.
describe("get_protocol_manifest's title and safe-to-repeat mark", () => {
  it.each(["mcp", "claude"] as const)("shows both on %s, as the tool's title and in its own annotations", async (surface) => {
    const manifest = await tool(surface, "get_protocol_manifest");
    expect(manifest.title).toBe("AskRigor protocol versions");
    expect(manifest.annotations).toEqual({ title: "AskRigor protocol versions", readOnlyHint: true, destructiveHint: false,
      idempotentHint: true, openWorldHint: false });
    // READ_ONLY_ANNOTATIONS, which other tools share, is unchanged.
    expect((await tool(surface, "load_protocol")).annotations)
      .toEqual({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
    expect((await lists[surface]).filter(({ title }) => title !== undefined).map(({ name }) => name))
      .toEqual(["get_protocol_manifest"]);
  });

  it("waits on Gemini's list until its catalog has room: Gemini keeps the read-only marks it had", async () => {
    const manifest = await tool("gemini", "get_protocol_manifest");
    expect(manifest).not.toHaveProperty("title");
    expect(manifest.annotations).toEqual({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
  });
});

// Owner answer 499a (11 Dec 2026): the AI's own note on Gemini's six literature tools only, with the budget of its
// catalog with the final check on raised to 24,700 bytes; Gemini's descriptions unchanged.
describe("Gemini's research_note", () => {
  const LITERATURE_TOOLS = ["search_pubmed", "search_europe_pmc", "acquire_open_full_text", "continue_open_full_text",
    "validate_study_method_audit", "validate_review_method_audit"];
  const noted = (tools: Awaited<typeof lists.gemini>) =>
    tools.filter(({ inputSchema }) => Object.hasOwn(inputSchema.properties ?? {}, "research_note")).map(({ name }) => name);

  it("is on exactly the six literature tools, as a plain string, and on no other tool", async () => {
    expect(noted(await lists.gemini)).toEqual(LITERATURE_TOOLS);
    for (const name of LITERATURE_TOOLS) {
      expect((await input("gemini", name)).properties!.research_note).toEqual({ type: "string" });
      expect((await tool("gemini", name)).inputSchema.required ?? []).not.toContain("research_note");
    }
    expect(Buffer.byteLength(JSON.stringify({ tools: await lists.gemini }))).toBeLessThan(24_700);
  });

  it("is on neither the main nor the Claude list, nor Gemini's catalog with the final check off", async () => {
    expect(noted(await lists.mcp)).toEqual([]);
    expect(noted(await lists.claude)).toEqual([]);
    expect(noted(await servedToolList(createAskRigorServer("gemini", { geminiFinalCheckMode: "off" })))).toEqual([]);
  });
});

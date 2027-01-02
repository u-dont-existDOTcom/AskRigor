import { joinedInventory } from "./helpers/w142-result-inventory.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { FIRST_PASS_OPEN_CHECKS_GUIDANCE } from "../apps/research-mcp/src/final-check-messages.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { advisoryNotes, assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  finalizeResearch, finalizeResearchRuntimeInputSchema, READ_DEPTH_VALUES, TOOL_LIST_REFRESH_HINT,
  type FinalizeResearchInput, type FinalizeResearchOutput
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { withCommunitySkip } from "./helpers/community-skip.js";
import { withSourceReading } from "./helpers/source-reading.js";

const SECRET = "read-depth-test-secret-01234567890123456789";
const DOI = "10.1000/depth";
const OTHER = "10.1000/other";
const MARKER = "[Texte lu]";
const sign = (kind: Parameters<typeof issueResearchReceipt>[0], id = DOI) =>
  issueResearchReceipt(kind, { doi: id, content: "a".repeat(16) }, { secret: SECRET });
const base = (overrides: Partial<FinalizeResearchInput> = {}): FinalizeResearchInput => ({
  receipts: [sign("study_audit")],
  research_target: "Synthetic reading-depth declaration", research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: "Synthetic fixture isolates structural reading-depth checks.",
  commercial_review_applicability: { status: "not_applicable", reason: "Synthetic fixture concerns no commercial product." },
  intervention_identity: { status: "not_applicable", reason: "Synthetic fixture contains no study intervention." },
  full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates reading-depth checks." },
  lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
  key_sources: [{ id: DOI, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: MARKER }],
  absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [], answer_draft: `${MARKER} [Étude](https://doi.org/${DOI}).`, ...overrides
});

describe.each(["gate", "MCP endpoint"] as const)("read_depth through %s", (surface) => {
  let server: ReturnType<typeof createAskRigorServer> | undefined;
  let client: Client | undefined;
  beforeAll(async () => {
    if (surface === "gate") return;
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
    server = createAskRigorServer();
    client = new Client({ name: "read-depth-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await server.connect(b); await client.connect(a);
  });
  afterAll(async () => { await client?.close(); await server?.close(); vi.unstubAllEnvs(); });
  const call = async (overrides: Partial<FinalizeResearchInput> = {}): Promise<FinalizeResearchOutput> => {
    const input = withSourceReading(withCommunitySkip(base(overrides)), { check: { secret: SECRET } });
    if (surface === "gate") return assertNextStepsContract(finalizeResearch(input, { secret: SECRET }));
    const result = await client!.callTool({ name: "finalize_research", arguments: { ...input } });
    expect(result.isError).not.toBe(true);
    return assertNextStepsContract(result.structuredContent as FinalizeResearchOutput);
  };
  it("requires every source's declaration and gives one refresh hint", async () => {
    const result = await call({ key_sources: [{ id: DOI, status: "validated", funding: "lesser_tie" as const }] });
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    expect(advisoryNotes(result)).toContain(`Give key_sources.read_depth for ${DOI}: ${READ_DEPTH_VALUES.join(", ")}.`);
    expect(advisoryNotes(result).join(" ")).toContain("key_sources.answer_marker");
    expect(advisoryNotes(result).filter((step) => step === TOOL_LIST_REFRESH_HINT)).toHaveLength(1);
  });
  it.each(READ_DEPTH_VALUES.filter((depth) => depth !== "atlas_checked"))("accepts %s with an audit receipt", async (read_depth) => {
    expect((await call({ key_sources: [{ id: DOI, status: "validated", funding: "lesser_tie" as const, read_depth, answer_marker: MARKER }] })).status).toBe("ready_with_limits");
  });
  it.each(READ_DEPTH_VALUES.filter((depth) => depth !== "atlas_checked"))("checks %s against no receipt, a reading receipt and both audit kinds", async (read_depth) => {
    for (const kind of [undefined, "full_text_read", "study_audit", "review_audit"] as const) {
      const result = await call({ receipts: kind === undefined ? [] : [sign(kind)],
        key_sources: [{ id: DOI, status: "validated", funding: "lesser_tie" as const, read_depth, answer_marker: MARKER }] });
      const overclaims = result.next_steps.filter((step) => step.includes("cannot support read_depth"));
      const refused = read_depth === "full_text_audited" ? kind !== "study_audit" && kind !== "review_audit"
        : read_depth === "full_text_read" ? kind === undefined : false;
      expect(overclaims, `${read_depth}/${kind}`).toHaveLength(refused ? 1 : 0);
      if (refused) { expect(result.status).toBe("not_ready"); expect(result.finalization_receipt).toBeUndefined(); }
    }
  });
  it("names the source and supported value on an overclaim", async () => {
    const result = await call({ receipts: [sign("full_text_read")], key_sources: [base().key_sources[0]!] });
    expect(result.next_steps.join(" ")).toContain(`Key source ${DOI} cannot support read_depth full_text_audited`);
    expect(result.next_steps.join(" ")).toContain("give read_depth full_text_read");
  });
  it.each(["no_stake_found","paper_doesnt_say"] as const)("repairs linked depth and %s together in one correction", async funding => {
    const source={...base().key_sources[0]!,status:"lead_only" as const,read_depth:"full_text_read" as const,funding};
    const receipts=[sign("pubmed_record")];
    const first=await call({receipts,key_sources:[source]});
    expect(first.status).toBe("not_ready");
    const step=first.next_steps.find(value=>value.includes(`Key source ${DOI} cannot support read_depth`));
    expect(step).toContain("set its funding to not_checked; keep both only by supplying the matching receipt.");
    const corrected=await call({receipts,key_sources:[{...source,read_depth:"metadata_only",funding:"not_checked"}],
      round_token:first.round_token});
    expect(corrected.status).toBe("ready_with_limits");
    expect(corrected.next_steps).toEqual([]);
    const withReceipt=await call({receipts:[sign("full_text_read")],key_sources:[source]});
    expect(withReceipt.next_steps.join(" ")).not.toContain("set its funding to not_checked");
    expect(withReceipt.status).toBe("ready_with_limits");
    const stillFull=await call({receipts:[sign("full_text_read")],
      key_sources:[{...source,read_depth:"full_text_audited"}]});
    expect(stillFull.next_steps.join(" ")).toContain("give read_depth full_text_read");
    expect(stillFull.next_steps.join(" ")).not.toContain("set its funding to not_checked");
  });
  it.each(["study_audit", "review_audit", "full_text_read"] as const)("rejects a %s receipt for another source", async (kind) => {
    const result = await call({ receipts: [sign(kind, OTHER)],
      key_sources: [{ id: DOI, status: "validated", funding: "lesser_tie" as const, read_depth: kind === "full_text_read" ? "full_text_read" : "full_text_audited", answer_marker: MARKER }] });
    expect(result.next_steps.join(" ")).toContain("cannot support read_depth");
  });
  it("rejects a tampered reading receipt", async () => {
    const result = await call({ receipts: [issueResearchReceipt("full_text_read", { doi: OTHER, content: "a".repeat(16) }, { secret: `${SECRET}wrong` })],
      key_sources: [{ id: OTHER, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_read", answer_marker: MARKER }],
      answer_draft: `${MARKER} [Study](https://doi.org/${OTHER})` });
    expect(result.status).toBe("not_ready");
    expect(result.next_steps.join(" ")).toContain("cannot support read_depth");
  });
  it.each([
    `${MARKER}\n[Étude](https://doi.org/${DOI}).`,
    `[Étude](https://doi.org/${DOI}).\n${MARKER}`,
    `[Étude](https://doi.org/${DOI}) <!-- ${MARKER} -->`,
    `[Étude](https://doi.org/${DOI}) \`${MARKER}\``,
    `\`\`\`\n${MARKER} [Étude](https://doi.org/${DOI})\n\`\`\``,
    `> ${MARKER} [Étude](https://doi.org/${DOI})`,
    `[Étude](https://doi.org/${DOI} "${MARKER}")`,
    `${MARKER} [Other](https://doi.org/${OTHER})\n[Étude](https://doi.org/${DOI})`
  ].map((answer_draft, index) => ({ answer_draft, linkShown: index !== 4 && index !== 5 })))("keeps marker placement advisory while checking a visible source link: $answer_draft", async ({ answer_draft, linkShown }) => {
    const result = await call({ answer_draft });
    expect(result.status).toBe(linkShown ? "ready_with_limits" : "not_ready");
    expect(result.next_steps).toEqual(linkShown ? [] : [expect.stringContaining("no link in the answer")]);
    expect(advisoryNotes(result).join(" ")).toContain("no answer_marker on the same line");
  });
  it("keeps marker diagnostics limited to published fields", async () => {
    const result = await call({ key_sources: [{ id: DOI, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: "unpublished_marker_text" }] });
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).join(" ")).not.toContain("unpublished_marker_text");
  });
  it("rejects a marker consisting only of formatting", async () => {
    const result = await call({ key_sources: [{ id: DOI, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: "***" }] });
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).join(" ")).toContain("no answer_marker on the same line");
  });
  it("accepts a Markdown table row", async () => {
    expect((await call({ answer_draft: `| Source | Reading |\n| --- | --- |\n| [Étude](https://doi.org/${DOI}) | ${MARKER} |` })).status).toBe("ready_with_limits");
  });
  it("normalizes visible emphasis and Unicode without judging the marker's meaning", async () => {
    expect((await call({ key_sources: [{ id: DOI, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_read", answer_marker: "Résumé lu" }],
      answer_draft: `**Résumé** lu [Étude](https://doi.org/${DOI})` })).status).toBe("ready_with_limits");
  });
  it("does not require a marker before an answer draft", async () => {
    const result = await call({ answer_draft: undefined,
      key_sources: [{ id: DOI, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited" }] });
    expect(advisoryNotes(result).join(" ")).not.toContain("answer_marker");
  });
  it("matches a PMID's verified DOI alias", async () => {
    expect((await call({ receipts: [sign("study_audit"), issueResearchReceipt("pubmed_record", { pmid: "1234", doi: DOI }, { secret: SECRET })],
      key_sources: [{ id: "1234", status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: MARKER }] })).status).toBe("ready_with_limits");
  });
});

it("bounds the published marker to 3–80 characters and rejects undeclared depth values", () => {
  for (const answer_marker of ["xx", "x".repeat(81)]) {
    expect(finalizeResearchRuntimeInputSchema().safeParse(base({ key_sources: [{ id: DOI, status: "validated", funding: "lesser_tie" as const, answer_marker }] })).success).toBe(false);
  }
  expect(finalizeResearchRuntimeInputSchema().safeParse({ ...base(), key_sources: [{ id: DOI, status: "validated", funding: "lesser_tie" as const, read_depth: "invented" }] }).success).toBe(false);
});

// The two accepted rules meet in one first-pass sequence: advice is forbidden
// while the combined correction blocks, then due on the first passing retry.
it.each([true,false])("W150 B1 depth/funding correction then first-pass advice, ChatGPT=%s", async chatGpt => {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
  const fetch = vi.fn(async () => { throw new Error("No provider request in the W150 join fixture"); });
  vi.stubGlobal("fetch", fetch);
  try {
    type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
    const handlers = new Map<string, Handler>();
    registerTools({registerTool: (name: string, _config: unknown, handler: Handler) => handlers.set(name, handler)} as unknown as McpServer,
      {mcpSurface:"/mcp", researchAccessRequired:false, findingsLibrary:false,
        runningVersions:{hrp:"20.0.0",universal:"20.0.0",build:"unknown"}});
    const source = {...base().key_sources[0]!, status:"lead_only" as const, read_depth:"full_text_read" as const, funding:"no_stake_found" as const};
    const input = base({receipts:[sign("pubmed_record")], research_depth:"first_pass", key_sources:[source],
      open_leads:[{direction:"studies",topic:"An earlier study not yet read",why:"Could change the interpretation."}],
      another_pass_estimate:"About fifteen minutes if accessible."});
    const extra = chatGpt ? {_meta:{"openai/locale":"en-US"}} : {};
    const correct = "set its funding to not_checked; keep both only by supplying the matching receipt.";
    const call = (value: FinalizeResearchInput) => handlers.get("finalize_research")!(
      withSourceReading(withCommunitySkip(value), {check:{secret:SECRET}}),extra);
    const first = await joinedInventory("W150 B1 blocked depth/funding", () => call(input),
      raw => [(raw.structuredContent?.next_steps as string[]).find(step => step.includes(correct))!]);
    const blocked = first.structuredContent as FinalizeResearchOutput;
    const summary = (result: CallToolResult) => result.content.flatMap(block=>block.type==="text" ? [block.text] : [])[0]!;
    const times = (value: string, part: string) => value.split(part).length-1;
    expect(blocked.status).toBe("not_ready");
    expect(blocked.next_steps.filter(step=>step.includes(correct))).toHaveLength(1);
    expect(blocked.next_steps.filter(step=>step.includes("cannot support read_depth"))).toHaveLength(1);
    expect(times(summary(first),correct)).toBe(1);
    expect(times(JSON.stringify(blocked),correct)).toBe(1);
    expect(JSON.stringify(blocked)).not.toContain(FIRST_PASS_OPEN_CHECKS_GUIDANCE);
    expect(summary(first)).not.toContain(FIRST_PASS_OPEN_CHECKS_GUIDANCE);
    const repaired = await joinedInventory("W150 B1 passing retry with open check", () => call({...input,
      key_sources:[{...source, read_depth:"metadata_only", funding:"not_checked"}],
      round_token:blocked.round_token}), raw => [(raw.structuredContent?.notes as string[]).find(note=>note===FIRST_PASS_OPEN_CHECKS_GUIDANCE)!]);
    const passing = repaired.structuredContent as FinalizeResearchOutput;
    expect(passing.status).toBe("ready_with_limits");
    expect(passing.next_steps).toEqual([]);
    expect(passing.notes?.filter(note=>note===FIRST_PASS_OPEN_CHECKS_GUIDANCE)).toHaveLength(1);
    expect(times(summary(repaired),FIRST_PASS_OPEN_CHECKS_GUIDANCE)).toBe(1);
    expect(times(JSON.stringify(passing),FIRST_PASS_OPEN_CHECKS_GUIDANCE)).toBe(1);
    expect(JSON.stringify(passing)).not.toContain(correct);
    expect(summary(repaired)).not.toContain(correct);
    expect(fetch).not.toHaveBeenCalled();
    console.log("W150_B1_COMBINED "+JSON.stringify({chatGpt,blocked:blocked.status,correction:1,adviceWhileBlocked:0,passed:passing.status,advice:1}));
  } finally {
    vi.unstubAllGlobals(); vi.unstubAllEnvs();
  }
});


// W179: actual full final check uses both MCP model views without changing the status,
// next steps or published list. At this base Action has no finalize_research operation;
// the controlled report is a distinct route and its published contract must not change.
it("returns publication notice guidance through the full SDK final check, without a new gate or Action route", async()=>{
  const {resetAtlasSourceCheckCacheForTests}=await import("../apps/research-mcp/src/findings/source-checks.js");
  const {createResearchActionRoutes}=await import("../apps/research-mcp/src/actions/research-routes.js");
  const input=withSourceReading(withCommunitySkip(base()),{check:{secret:SECRET}});
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET",SECRET);
  vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY","false");
  vi.stubEnv("CROSSREF_MAILTO","");
  resetAtlasSourceCheckCacheForTests();
  const server=createAskRigorServer();
  const client=new Client({name:"w179-final-notice-test",version:"1"});
  const [a,b]=InMemoryTransport.createLinkedPair();
  await server.connect(b);await client.connect(a);
  try {
    const normal=await client.callTool({name:"finalize_research",arguments:{...input}});
    expect(normal.isError).not.toBe(true);
    const listBefore=await client.listTools();
    const note="10.1000/correction-depth";
    vi.stubEnv("CROSSREF_MAILTO","notice-fixture@example.test");
    const calls:string[][]=[];
    vi.stubGlobal("fetch",vi.fn(async(url:URL)=>{
      const parsed=new URL(url);expect(parsed.hostname).toBe("api.crossref.org");
      const filter=parsed.searchParams.get("filter")!;
      const ids=filter.split(",").map(part=>part.slice(4));calls.push(ids);
      const paper={DOI,title:["Synthetic reading-depth declaration"],"updated-by":[{DOI:note,type:"correction",updated:{"date-parts":[[2026,12,1]]}}]};
      const correction={DOI:note,title:["Correction to: Synthetic reading-depth declaration"],"update-to":[{DOI,type:"correction",updated:{"date-parts":[[2026,12,1]]}}]};
      return new Response(JSON.stringify({status:"ok","message-type":"work-list",message:{items:[paper,correction].filter(r=>ids.includes(r.DOI))}}));
    }));
    const checked=await client.callTool({name:"finalize_research",arguments:{...input}});
    expect(checked.isError).not.toBe(true);
    expect(checked.structuredContent?.publication_notice_guidance).toContain(note);
    expect(checked.structuredContent?.publication_notice_guidance).toContain("not confirmed");
    expect(JSON.stringify(checked.content)).toContain(note);
    expect(checked.structuredContent?.status).toEqual(normal.structuredContent?.status);
    expect(checked.structuredContent?.next_steps).toEqual(normal.structuredContent?.next_steps);
    expect(await client.listTools()).toEqual(listBefore);
    expect(calls).toEqual([[DOI]]);
    expect(createResearchActionRoutes().some(r=>r.operationId==="finalize_research")).toBe(false);
    // On a subsequent ordinary check the newly named notice takes the one batch slot.
    const again=await client.callTool({name:"finalize_research",arguments:{...input}});
    expect(again.isError).not.toBe(true);
    expect(again.structuredContent?.publication_notice_guidance).toContain(note);
    expect(again.structuredContent?.publication_notice_guidance).toContain("This answer relies on a paper with a publication notice:");
    expect(again.structuredContent?.publication_notice_guidance).not.toContain("not confirmed");
    expect(again.structuredContent?.status).toEqual(normal.structuredContent?.status);
    expect(calls).toEqual([[DOI],[note]]);
    console.log("W179 actual full check publication advisory, old/new status",normal.structuredContent?.status,checked.structuredContent?.status);
  } finally {
    await client.close();await server.close();vi.unstubAllEnvs();vi.unstubAllGlobals();resetAtlasSourceCheckCacheForTests();
  }
});

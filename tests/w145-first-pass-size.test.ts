// One fully passing synthetic fixture, run unchanged on the pinned baseline and the candidate by the hosted size job.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, expect, it, vi } from "vitest";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { communitySkipCaveat } from "../apps/research-mcp/src/research-finalization-gate.js";
import { joinedInventory } from "./helpers/w142-result-inventory.js";
import { withSourceReading } from "./helpers/source-reading.js";

const SECRET = "synthetic-w145-size-secret-no-external-use";
const DOI = "10.1000/w145-size";
const REASON = "The invented question asks how a chemical term is used in a paper.";
const declaration = { status: "not_applicable", reason: REASON };
const OLD = "This was a first pass: some studies and communities were not reached yet.";
const NEW = "This was a first pass, not the full research.";
const ADVICE_START = "If the answer leaves an important gap unexplained";
const BASELINE = process.env.ASKRIGOR_W145_BASELINE === "1";
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
type Handler = (args: unknown, extra?: unknown) => Promise<CallToolResult>;

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it.each([true, false])("W145 passing first-pass wire, ChatGPT=%s", async chatGpt => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-26T12:00:00.000Z"));
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
  const fetch = vi.fn(async () => { throw new Error("No external requests in W145 size fixture"); });
  vi.stubGlobal("fetch", fetch);
  const handlers = new Map<string, Handler>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: Handler) => handlers.set(name, execute) } as unknown as McpServer,
    { mcpSurface: "/mcp", researchAccessRequired: false, findingsLibrary: false,
      runningVersions: { hrp: "20.0.0", universal: "20.0.0", build: "unknown" } });
  const input = {
    receipts: [issueResearchReceipt("study_audit", { id: DOI, status: "complete_no_unresolved_fields" }, { secret: SECRET })],
    research_target: "Synthetic first-pass size fixture", research_depth: "first_pass",
    treatment_choice: "not_compared", community_evidence: "not_relevant",
    not_relevant_basis: "no_real_world_outcome", question_about: "other", not_relevant_reason: REASON,
    commercial_review_applicability: declaration, intervention_identity: declaration, lab_preparation: declaration,
    full_text_search: { status: "not_needed", reason: REASON },
    key_sources: [{ id: DOI, status: "validated", funding: "no_stake_found", read_depth: "full_text_audited", answer_marker: "Study" }],
    absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [],
    safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    open_leads: [{ direction: "studies", topic: "Earlier usage of the term", why: "Could change the historical interpretation." }],
    another_pass_estimate: "About a quarter of an hour if accessible.",
    answer_draft: `[Study](https://doi.org/${DOI}) describes the mechanism.\n\n${communitySkipCaveat(REASON)}`
  };
  const call = () => handlers.get("finalize_research")!(withSourceReading(input, { check: { secret: SECRET } }),
    chatGpt ? { _meta: { "openai/locale": "en-US" } } : {});
  const result = BASELINE ? await call() : await joinedInventory("W150 passing first pass", call, raw => [
    (raw.structuredContent?.notes as string[]).find(note => note.startsWith(ADVICE_START))!
  ]);
  expect(result.isError).not.toBe(true);
  const structured = result.structuredContent!;
  const summary = result.content[0]!;
  expect(structured.status, JSON.stringify(structured.next_steps)).toBe("ready_with_limits");
  expect(structured.next_steps).toEqual([]);
  expect(structured.finalization_receipt).toBeDefined();
  expect(structured.limits).toContain(BASELINE ? OLD : NEW);
  expect(JSON.stringify(structured).includes(ADVICE_START)).toBe(!BASELINE);
  expect((structured.notes as string[] | undefined ?? []).filter(note => note.startsWith(ADVICE_START)))
    .toHaveLength(BASELINE ? 0 : 1);
  expect(JSON.stringify(structured.ai_guidance ?? [])).not.toContain(ADVICE_START);
  expect(summary.type === "text" && summary.text.includes(ADVICE_START)).toBe(!BASELINE);
  expect(fetch).not.toHaveBeenCalled();
  console.log("W145_WIRE " + JSON.stringify({
    arm: BASELINE ? "baseline" : "candidate", client: chatGpt ? "ChatGPT" : "other",
    wire: bytes(result), content: bytes(result.content), structured: bytes(structured),
    roundToken: String(structured.round_token ?? "").length, carried: String(structured.carry_forward ?? "").length,
    finalizationReceipt: String(structured.finalization_receipt ?? "").length, status: structured.status,
    steps: structured.next_steps
  }));
  // A retrieved figure without a reading is still an open lead, not proof or a repair
  // the first-pass answer must claim to have completed. Keep the original size fixture above.
  if (!BASELINE) {
    const figureLead = {direction:"studies", topic:"Figure 2 in an unread follow-up paper", why:"Its individual results could change how the mechanism is interpreted."};
    const unread = await joinedInventory("W150 first pass with unread figure", () =>
      handlers.get("finalize_research")!(withSourceReading({...input, open_leads:[...input.open_leads, figureLead]}, {check:{secret:SECRET}}),
        chatGpt ? {_meta:{"openai/locale":"en-US"}} : {}));
    expect(unread.structuredContent?.status).toBe("ready_with_limits");
    expect(unread.structuredContent?.next_steps).toEqual([]);
    expect(unread.structuredContent?.repair_plan).toBeUndefined();
    expect(unread.structuredContent?.community).toMatchObject({open_leads:expect.arrayContaining([figureLead.topic])});
    expect(unread.structuredContent?.finalization_receipt).toBeDefined();
    expect(fetch).not.toHaveBeenCalled();
  }
});

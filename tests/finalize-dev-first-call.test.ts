import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService
} from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  FINAL_CHECK_RUNTIME_DESCRIPTION, FIRST_PASS_GUIDANCE, REPEAT_PASS_GUIDANCE
} from "../apps/research-mcp/src/final-check-messages.js";
import { communitySkipCaveat, type FinalizeResearchOutput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { OWN_READINGS, OWN_READING_PLAN, RELEVANT_SPLIT_SOURCE_FIRST_FINAL_CHECK } from "../apps/research-mcp/src/source-reading.js";

// H7's redundant calls: external web links went into key_sources as validated; then key-source reading names were
// used for external links. Neither grants source validation. This fictional example exercises the same runtime route.
const SECRET = "first-call-test-secret-0123456789abcdef";
const TARGET = "Invented rules for closing a fictitious office";
const REASON = "Synthetic fixture isolates the source-reading contract.";
const EXTERNAL = "https://example.org/rule";
const READING_WORDS = "part read, not audited, unseen by AskRigor";
const NOT_APPLICABLE = { status: "not_applicable" as const, reason: REASON };
const draft = [
  `A [fictional guide](${EXTERNAL}) (${READING_WORDS}) advises calling ahead.`, "No study's methods were checked in full text for this answer.", communitySkipCaveat(REASON)
].join("\n\n");
const reading = { source: EXTERNAL, reading: "own_read_in_part", quote: READING_WORDS };
const input = (overrides: Record<string, unknown> = {}) => ({
  receipts: [], research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: REASON, commercial_review_applicability: NOT_APPLICABLE, intervention_identity: NOT_APPLICABLE,
  full_text_search: { status: "not_needed", reason: REASON }, lab_preparation: NOT_APPLICABLE,
  key_sources: [], absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [],
  key_terms: [], safety_claims: [], safety_question: false, mechanism_claims: [], recommendations: [],
  answer_draft: draft, later_inputs: { source_reading: [reading] }, ...overrides
});

const AGREEMENT = { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const,
  proposalReviewAndNoAuthorityAcknowledged: true as const, paidPrivateAlternativeAcknowledged: true as const };

const texts = (result: CallToolResult) => result.content.flatMap((block) => block.type === "text" ? [block.text] : []).join("\n");

async function setup(relevantInstructions: boolean, accessRequired = false) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  const access = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-identity-secret-at-least-thirty-two-bytes") });
  const subject = "auth0|dev";
  await access.acceptFreeContributor(subject, AGREEMENT);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", access.accountKeyForSubject(subject));
  const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<CallToolResult>>();
  registerTools({ registerTool: (name: string, _config: unknown,
    execute: (input: unknown, extra?: unknown) => Promise<CallToolResult>) => {
    handlers.set(name, execute);
  } } as unknown as McpServer, { mcpSurface: "/mcp", researchAccessRequired: accessRequired,
    researchContributorAccessService: access, relevantInstructions, findingsLibrary: false });
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await handlers.get(name)!(args, accessRequired ? { authInfo: {
      token: "t", clientId: "c", scopes: ["research:use"], expiresAt: Math.floor(Date.now() / 1000) + 60,
      extra: { subject } }, _meta: { "openai/locale": "en-US" } } : { _meta: { "openai/locale": "en-US" } });
    expect(result.isError, texts(result)).not.toBe(true);
    return result;
  };
  return { call, finalize: async (args: Record<string, unknown>) => {
    const result = await call("finalize_research", args);
    return { output: result.structuredContent as FinalizeResearchOutput, text: texts(result) };
  } };
}

afterEach(() => vi.unstubAllEnvs());

describe("first final-check guidance in relevant-instructions only", () => {
  it.each([true, false])("guides a first menu without repeatedly requesting source declarations (relevant=%s)", async (relevant) => {
    const { call } = await setup(relevant, true);
    const menu = { research_target: TARGET, steering_choice: "none",
      tasks: [{ task: "Read the fictional rules", kind: "full_text", could_change: "conclusion" }] };
    const first = await call("manage_research_access", { action: "plan_research", later_inputs: { researchMenu: menu } });
    const firstText = texts(first);
    expect(firstText).toContain(relevant ? RELEVANT_SPLIT_SOURCE_FIRST_FINAL_CHECK : OWN_READING_PLAN);
    expect(firstText).not.toContain(relevant ? OWN_READING_PLAN : RELEVANT_SPLIT_SOURCE_FIRST_FINAL_CHECK);
    if (relevant) {
      expect(firstText).toContain('"receipt_backed_sources":[]');
      expect(firstText).toContain('"receipt_source_readings":[]');
      expect(firstText).toContain('"outcome":"not_checked"');
      expect(firstText).toContain(JSON.stringify(reading));
      expect(firstText).toContain("Do not remove supporting evidence");
      for (const value of OWN_READINGS) expect(firstText).toContain(value);
    }
    const later = await call("manage_research_access", { action: "plan_research",
      later_inputs: { researchMenu: { ...menu, done: [1] } } });
    expect(texts(later)).not.toContain(RELEVANT_SPLIT_SOURCE_FIRST_FINAL_CHECK);
  });

  it.each([true, false])("passes truthful receipt-free external reading and never promotes it to validation (relevant=%s)", async (relevant) => {
    const { finalize } = await setup(relevant);
    const passed = await finalize(input());
    expect(passed.output.status).toBe("ready_with_limits");
    expect(passed.output.receipts_verified).toBe(0);
    expect(passed.output.own_reading).toMatchObject({ linked: 1, read: 0,
      readings: [{ source: EXTERNAL, kind: "link", reading: "own_read_in_part" }] });
    expect(passed.text.split(FIRST_PASS_GUIDANCE)).toHaveLength(2);
    expect(passed.text.includes("Both ready and ready_with_limits are passes")).toBe(relevant);
    if (relevant) expect(passed.text.indexOf(FIRST_PASS_GUIDANCE)).toBeLessThan(passed.text.indexOf(FINAL_CHECK_RUNTIME_DESCRIPTION));
    else expect(passed.text.indexOf(FIRST_PASS_GUIDANCE)).toBeGreaterThan(passed.text.indexOf(FINAL_CHECK_RUNTIME_DESCRIPTION));

    const invalid = await finalize(input({ key_sources: [{ id: EXTERNAL, status: "validated", read_depth: "full_text_read" }] }));
    expect(invalid.output.status).toBe("not_ready");
    expect(invalid.output.receipts_verified).toBe(0);
    expect(invalid.text).not.toContain("Both ready and ready_with_limits are passes");
    const wrongReading = await finalize(input({ later_inputs: { source_reading: [{ ...reading, reading: "partial_text" }] } }));
    expect(wrongReading.output.status).toBe("not_ready");
    expect(wrongReading.text).not.toContain("Both ready and ready_with_limits are passes");
    const absentDraft = await finalize(input({ answer_draft: undefined }));
    expect(absentDraft.output.status).toBe("not_ready");
  });

  it("reminds a caller who sends an extra finalizer after a pass that it is the last check", async () => {
    const { finalize } = await setup(true);
    const passed = await finalize(input());
    const again = await finalize(input({ round_token: passed.output.round_token, carried_state: passed.output.carry_forward }));
    expect(again.output).toMatchObject({ status: passed.output.status, turn_already_passed: true });
    expect(again.text.split(REPEAT_PASS_GUIDANCE)).toHaveLength(2);
    expect(again.text.indexOf(REPEAT_PASS_GUIDANCE)).toBeLessThan(again.text.indexOf(FINAL_CHECK_RUNTIME_DESCRIPTION));
    expect(again.text).not.toContain(FIRST_PASS_GUIDANCE);
  });
});

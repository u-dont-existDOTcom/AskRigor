import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService
} from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FIRST_PASS_GUIDANCE, REPEAT_PASS_GUIDANCE } from "../apps/research-mcp/src/final-check-messages.js";
import { communitySkipCaveat, type FinalizeResearchOutput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { registerTools, type McpSurface } from "../apps/research-mcp/src/register-tools.js";
import { CHECKED_BODY_FOR_DELIVERY } from "../apps/research-mcp/src/tool-result.js";
import { issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { withSourceReading } from "./helpers/source-reading.js";

// H8-F: a passed finalizer already returned checked_answer, but all four delivered answers rewrote it and
// omitted its reading quotes. The synthetic fixture isolates the revised delivery layout and existing gate.
const SECRET = "first-call-test-secret-0123456789abcdef";
const TARGET = "Invented rules for closing a fictitious office";
const REASON = "Synthetic fixture isolates the source-reading contract.";
const EXTERNAL = "https://example.org/rule";
const ALSO_EXTERNAL = "https://example.org/office";
const READING_WORDS = "part read, not audited, unseen by AskRigor";
const NOT_APPLICABLE = { status: "not_applicable" as const, reason: REASON };
const draft = [
  `The [fictional guide](${EXTERNAL}) and [office](${ALSO_EXTERNAL}) (${READING_WORDS}) advise calling ahead.`, "No study's methods were checked in full text for this answer.", communitySkipCaveat(REASON)
].join("\n\n");
const reading = { source: EXTERNAL, reading: "own_read_in_part", quote: READING_WORDS };
const readings = [reading, { ...reading, source: ALSO_EXTERNAL }];
const input = (overrides: Record<string, unknown> = {}) => ({
  receipts: [], research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: REASON, commercial_review_applicability: NOT_APPLICABLE, intervention_identity: NOT_APPLICABLE,
  full_text_search: { status: "not_needed", reason: REASON }, lab_preparation: NOT_APPLICABLE,
  key_sources: [], absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [],
  key_terms: [], safety_claims: [], safety_question: false, mechanism_claims: [], recommendations: [],
  answer_draft: draft, later_inputs: { source_reading: readings }, ...overrides
});

const AGREEMENT = { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const,
  proposalReviewAndNoAuthorityAcknowledged: true as const, paidPrivateAlternativeAcknowledged: true as const };

const texts = (result: CallToolResult) => result.content.flatMap((block) => block.type === "text" ? [block.text] : []).join("\n");

async function setup({ relevant = true, signed = true, dev = true, surface = "/mcp",
  lean = false, chatgpt = true, secret = SECRET }: {
    relevant?: boolean; signed?: boolean; dev?: boolean; surface?: McpSurface;
    lean?: boolean; chatgpt?: boolean; secret?: string;
  } = {}) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
  const access = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-identity-secret-at-least-thirty-two-bytes") });
  const subject = "auth0|dev";
  await access.acceptFreeContributor(subject, AGREEMENT);
  await access.setPlainAnswerNote(subject, false);
  const account = access.accountKeyForSubject(subject);
  if (dev) vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", account);
  else vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
  const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<CallToolResult>>();
  registerTools({ registerTool: (name: string, _config: unknown,
    execute: (input: unknown, extra?: unknown) => Promise<CallToolResult>) => {
    handlers.set(name, execute);
  } } as unknown as McpServer, { mcpSurface: surface, leanCatalog: lean, researchAccessRequired: signed,
    researchContributorAccessService: access, relevantInstructions: relevant, findingsLibrary: false });
  return { account, finalize: async (args: Record<string, unknown>) => {
    const result = await handlers.get("finalize_research")!(args, {
      ...(signed ? { authInfo: {
        token: "t", clientId: "c", scopes: ["research:use"], expiresAt: Math.floor(Date.now() / 1000) + 60,
        extra: { subject }
      } } : {}), _meta: chatgpt ? { "openai/locale": "en-US" } : {}
    });
    expect(result.isError, texts(result)).not.toBe(true);
    return { result, output: result.structuredContent as FinalizeResearchOutput, text: texts(result) };
  } };
}

afterEach(() => vi.unstubAllEnvs());

describe("terminal checked draft delivery, signed-development relevant connector only", () => {
  it.each([true, false])("returns exact body before diagnostics, and no duplicate fallback body (ChatGPT=%s)", async (chatgpt) => {
    const { finalize } = await setup({ chatgpt });
    const exact = "\n" + draft + "\n\n  ";
    const { result, output, text } = await finalize(input({ answer_draft: exact }));
    expect(output.status).toBe("ready_with_limits");
    expect(output.checked_answer).toBe(exact);
    expect(output.receipts_verified).toBe(0);
    expect(output.own_reading?.readings).toHaveLength(2);
    expect(result.content[0]).toMatchObject({ type: "text", text: expect.stringContaining(CHECKED_BODY_FOR_DELIVERY) });
    expect(result.content[0]).toMatchObject({ type: "text", text: expect.stringContaining("word for word, keeping its source-reading disclosures") });
    expect(result.content[0]).toMatchObject({ type: "text", text: expect.stringContaining("cannot see the subsequently delivered text") });
    expect(result.content[1]).toEqual({ type: "text", text: exact });
    expect(result.content[2]).toMatchObject({ type: "text", text: expect.stringContaining(FIRST_PASS_GUIDANCE) });
    expect(text).toContain(output.check_line!);
    if (!chatgpt) {
      const last = result.content.at(-1)!;
      expect(last.type).toBe("text");
      if (last.type !== "text") throw new Error("missing structured fallback");
      const fallback = JSON.parse(last.text);
      expect(fallback).not.toHaveProperty("checked_answer");
      expect({ ...fallback, checked_answer: exact }).toEqual(result.structuredContent);
    }
  });

  it("makes the last changed draft the copy target on the existing once-more check, not the previous draft", async () => {
    const { finalize } = await setup();
    const first = await finalize(input());
    const changed = "Call once before travel.\n\n" + draft;
    const second = await finalize(input({ answer_draft: changed, round_token: first.output.round_token,
      carried_state: first.output.carry_forward }));
    expect(second.output.turn_already_passed).toBe(true);
    expect(second.result.content[1]).toEqual({ type: "text", text: changed });
    expect(second.output.checked_answer).toBe(changed);
    expect(second.text).toContain(REPEAT_PASS_GUIDANCE);
    expect(second.text).toContain("identify it as made after the checked draft");
  });

  it.each([
    { relevant: false },
    { signed: false },
    { dev: false },
    { lean: true },
    { surface: "/mcp/claude" as const },
  ])("preserves existing result layout and exact structured checked answer outside the trial (%j)", async (scope) => {
    const { finalize } = await setup(scope);
    const { output, text } = await finalize(input());
    expect(output.status).toBe("ready_with_limits");
    expect(output.checked_answer).toBe(draft);
    expect(text).not.toContain(CHECKED_BODY_FOR_DELIVERY);
  });

  it("does not present a checked body without the server's receipt-verification capability", async () => {
    const { finalize } = await setup({ secret: "" });
    const { output, text } = await finalize(input());
    expect(output.status).toBe("receipts_unavailable");
    expect(output.checked_answer).toBeUndefined();
    expect(text).not.toContain(CHECKED_BODY_FOR_DELIVERY);
  });

  it("never offers a body to send as checked when receipt or read-depth rules fail", async () => {
    const { finalize } = await setup();
    const falseClaim = await finalize(input({
      key_sources: [{ id: EXTERNAL, status: "validated", read_depth: "full_text_read" }]
    }));
    expect(falseClaim.output.status).toBe("not_ready");
    expect(falseClaim.output.checked_answer).toBeUndefined();
    expect(falseClaim.output.receipts_verified).toBe(0);
    expect(falseClaim.text).not.toContain(CHECKED_BODY_FOR_DELIVERY);
    const missingReading = await finalize(input({ later_inputs: { source_reading: [readings[0]] } }));
    expect(missingReading.output.status).toBe("not_ready");
    expect(missingReading.output.checked_answer).toBeUndefined();
    expect(missingReading.text).not.toContain(CHECKED_BODY_FOR_DELIVERY);
    const noDraft = await finalize(input({ answer_draft: undefined }));
    expect(noDraft.output.status).toBe("not_ready");
    expect(noDraft.text).not.toContain(CHECKED_BODY_FOR_DELIVERY);
  });

  it("never presents a provisional pass with full research still pending as a body for delivery", async () => {
    const { account, finalize } = await setup();
    const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
      issueResearchReceipt(kind, claims, { secret: SECRET });
    const provisionalDraft = "[Fictional study] [Study](https://doi.org/10.1000/depth). Try it.";
    const joined = input({
      answer_draft: provisionalDraft,
      key_sources: [{ id: "10.1000/depth", status: "lead_only", read_depth: "abstract_only",
        answer_marker: "[Fictional study]" }],
      community_evidence: "researched",
      receipts: [
        sign("plain_answer", { acct: plainAnswerAccountBinding(SECRET, account),
          target: researchTargetDigest(TARGET), claims: ["c".repeat(16)], t: 100, fr: "1" }),
        sign("pubmed_record", { doi: "10.1000/depth", pmid: "31415926", read: "abstract", t: 200 }),
        sign("forum_thread_read", { u: "d".repeat(16), v: "page", e: "0", nx: "e".repeat(16), t: 300 }),
      ],
      later_inputs: { full_research_pending: [{ kind: "key_study", index: 0 }, { kind: "forum_page", index: 2 }] }
    });
    const { output, text } = await finalize(withSourceReading(joined));
    expect(output.status).toBe("ready_with_limits");
    expect(output.full_research_next).toBeDefined();
    expect(text).not.toContain(CHECKED_BODY_FOR_DELIVERY);
  });
});

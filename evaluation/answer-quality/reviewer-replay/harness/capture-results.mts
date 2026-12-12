// Captures the exact finalize_research results the replay shows the answering model, from the real server code at the
// checked-out commit (runtime unchanged): a dev account's passing check with AskRigor's own review (owner answer 301a)
// answered from memory, as tests/research-reviewer-final-check.test.ts does; no network, no API call.
//   npx tsx evaluation/answer-quality/reviewer-replay/harness/capture-results.mts
// Writes evaluation/answer-quality/reviewer-replay/inputs/captured/<case>/{first-pass,repeat-pass-call1,repeat-pass-call2}.json
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import {
  InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService,
  researchAccountReference,
} from "@askrigor/evidence-repository";

import { registerTools } from "../../../../apps/research-mcp/src/register-tools.js";
import { finalizeResearchInputSchema, type FinalizeResearchInput } from "../../../../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../../../../apps/research-mcp/src/research-receipts.js";
import type { AnswerGap, ResearchReviewer, ResearchReviewerCall } from "../../../../apps/research-mcp/src/research-reviewer.js";
import { withCommunitySkip } from "../../../../tests/helpers/community-skip.js";
import { withSourceReading } from "../../../../tests/helpers/source-reading.js";
// @ts-ignore plain ES module
import { CASES } from "./cases.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "inputs", "captured");
// A synthetic test secret, as the repository's tests use; nothing here is a credential.
const SECRET = "reviewer-replay-synthetic-secret-0123456789abcdef";
const IDENTITY_SECRET = new TextEncoder().encode("reviewer-replay-synthetic-identity-secret-32-bytes!!");
process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;

const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const,
  proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const,
};
const declaration = { status: "not_applicable" as const, reason: "Not applicable to this question." };

type Case = { prompt: string; research_target: string; doi: string; marker: string; community_reason: string;
  draft: string; added_after_first_pass: string; gaps: AnswerGap[] };

function request(c: Case, draft: string, extra: Partial<FinalizeResearchInput> = {}): Record<string, unknown> {
  const receipt = issueResearchReceipt("study_audit", { id: c.doi, status: "complete_no_unresolved_fields", t: 2_000 },
    { secret: SECRET });
  const input = withSourceReading(withCommunitySkip({
    receipts: [receipt],
    research_target: c.research_target, research_depth: "deep", treatment_choice: "not_compared",
    community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
    not_relevant_reason: c.community_reason,
    commercial_review_applicability: declaration, intervention_identity: declaration, lab_preparation: declaration,
    full_text_search: { status: "not_needed", reason: "The key review was read in full." },
    key_sources: [{ id: c.doi, status: "validated", read_depth: "full_text_audited", answer_marker: c.marker }],
    absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [],
    safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    answer_draft: draft,
    ...extra,
  } as FinalizeResearchInput)) as unknown as Record<string, unknown>;
  // The person's words, passed on as the inspect result asks (later_inputs.asked).
  return { ...input, later_inputs: { ...(input.later_inputs as Record<string, unknown> | undefined), asked: c.prompt } };
}

async function main() {
  const store = new InMemoryResearchContributorAccessStore();
  const service = new ResearchContributorAccessService({ store, identitySecret: IDENTITY_SECRET });
  await service.acceptFreeContributor("auth0|dev", AGREEMENT);
  process.env.ASKRIGOR_DEV_ACCOUNT_KEYS = researchAccountReference(service.accountKeyForSubject("auth0|dev"));

  let answer: ResearchReviewerCall["reviewing"] = { status: "skipped", reason: "off" };
  const reviewer: ResearchReviewer = { enabled: true, dailyCapUsd: 3, accountDailyCalls: 10,
    review: async () => ({ reviewing: answer, costUsd: 0.07, milliseconds: 15 }) };
  let handler: ((input: unknown, extra?: unknown) => Promise<CallToolResult>) | undefined;
  registerTools({ registerTool: (name: string, _config: unknown, execute: typeof handler) => {
    if (name === "finalize_research") handler = execute;
  } } as unknown as McpServer, { researchAccessRequired: true, mcpSurface: "/mcp/claude", findingsLibrary: false,
    researchContributorAccessService: service, researchReviewer: reviewer });
  const finalize = async (input: Record<string, unknown>) => {
    const parsed = finalizeResearchInputSchema.extend({ later_inputs: z.record(z.string(), z.unknown()).optional() }).parse(input);
    const raw = await handler!(parsed, { authInfo: { token: "synthetic-token", clientId: "synthetic-client",
      scopes: ["research:use"], expiresAt: Math.floor(Date.now() / 1_000) + 600, extra: { subject: "auth0|dev" } } });
    // registerTools hands its handlers to the registrar already wrapped by forTextClients (tool-result.ts), so for a
    // call that is not ChatGPT's this is what a Claude client receives: the summary text, then the structured result
    // as JSON text (resultForClient).
    const client = raw;
    const s = (raw.structuredContent ?? {}) as Record<string, unknown>;
    const asWritten = [s.check_line, s.saved_line, ...((s.caveats as string[] | undefined) ?? []),
      (s.reading_summary as { sentence?: string } | undefined)?.sentence,
      (s.share_offer as { line?: string } | undefined)?.line].filter((line): line is string => typeof line === "string");
    return { status: s.status, turn_already_passed: s.turn_already_passed === true, answer_draft: parsed.answer_draft,
      as_written_lines: asWritten, notes: s.notes, limits: s.limits,
      client_text_blocks: client.content.map((block) => block.type === "text" ? block.text : ""),
      carry_forward: s.carry_forward, round_token: s.round_token };
  };

  for (const [id, c] of Object.entries(CASES as Record<string, Case>)) {
    const dir = join(OUT, id);
    mkdirSync(dir, { recursive: true });
    const save = (name: string, value: unknown) => writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
    const reviewed: ResearchReviewerCall["reviewing"] = { status: "reviewed", review: { gaps: c.gaps, searches: 2 } };
    // A first pass whose review names the gaps.
    answer = reviewed;
    const first = await finalize(request(c, c.draft));
    save("first-pass", first);
    // A repeat pass carrying the review: the first check's review did not run (timeout frees its key), the AI added a
    // limit and checked once more, and that check, the turn's last, carries the review.
    answer = { status: "skipped", reason: "timeout" };
    const call1 = await finalize(request(c, c.draft));
    save("repeat-pass-call1", call1);
    answer = reviewed;
    // The second call's draft is the checked first draft with the added limit, as the AI would send it.
    const v2 = `${call1.answer_draft}\n\n${c.added_after_first_pass}`;
    const call2b = await finalize({ ...request(c, c.draft, { carried_state: call1.carry_forward as string,
      round_token: call1.round_token as string } as Partial<FinalizeResearchInput>), answer_draft: v2 });
    save("repeat-pass-call2", call2b);
    process.stdout.write(`${id}: first ${first.status}/${first.turn_already_passed}; call1 ${call1.status}/` +
      `${call1.turn_already_passed}; call2 ${call2b.status}/${call2b.turn_already_passed}; text ` +
      `${first.client_text_blocks.map((t) => t.length).join("+")} chars\n`);
  }
}

await main();

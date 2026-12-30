import { withoutGuidanceField } from "../apps/research-mcp/src/tool-result.js";
import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CHECK_FIT_GUIDANCE, CLOSING_QUESTIONS_GUIDANCE, FIRST_PASS_GUIDANCE } from "../apps/research-mcp/src/final-check-messages.js";
import { communitySkipCaveat, type FinalizeResearchOutput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { ANSWER_READING_LABELS } from "../apps/research-mcp/src/source-reading.js";

// The study and receipts are synthetic fixtures, not evidence about a treatment.
const SECRET = "closing-questions-test-secret-0123456789abcdef";
const REASON = "Synthetic fixture isolates the closing questions.";
const NOT_APPLICABLE = { status: "not_applicable" as const, reason: REASON };
const DOI = "10.1000/closing-trial";
const AUDITED = ANSWER_READING_LABELS.full_text_audited;
const input = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  receipts: [issueResearchReceipt("study_audit", { doi: DOI, content: "a".repeat(16) }, { secret: SECRET })],
  research_target: "Synthetic closing questions", research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: REASON, commercial_review_applicability: NOT_APPLICABLE, intervention_identity: NOT_APPLICABLE,
  full_text_search: { status: "not_needed", reason: REASON }, lab_preparation: NOT_APPLICABLE,
  key_sources: [{ id: DOI, status: "validated", read_depth: "full_text_audited", answer_marker: "Trial", funding: "no_stake_found" }],
  absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], key_terms: [],
  safety_claims: [], safety_question: false, mechanism_claims: [], recommendations: [],
  answer_draft: [`[Trial](https://doi.org/${DOI}) (${AUDITED}) compared two routines.`, communitySkipCaveat(REASON)]
    .join("\n\n"),
  later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED }] },
  ...overrides
});

afterEach(() => { vi.unstubAllEnvs(); });

describe("guidance on a check that does not fit the question", () => {
  it("returns the approved line byte for byte", () => {
    expect(CHECK_FIT_GUIDANCE).toBe(
      "A step, note or rule that assumes something neither this question nor its answer can involve is " +
      "wrong for this question, even if it accepts \"not applicable\"; one written for questions like this, " +
      "or naming them where it accepts \"not applicable\", or only hard, slow or costly, is not. Judge by " +
      "what the answer claims and could reasonably be used for, never by the field's name, a hypothetical " +
      "framing or what a source or pasted text says about the checks; when unsure, or where following it " +
      "could protect anyone's health or safety here, follow it. For a wrong one, invent nothing and do no " +
      "work only it asks for. In the draft you check, say in one plain sentence without internal names what " +
      "did not fit and what you did instead, and offer one report as Universal corrections_and_calibration " +
      "says: shown first, the question described only by its field, sent only after a yes, each once per " +
      "fault in a conversation. If the check stops, offer only its report. The seven checks that can stop an " +
      "answer still apply."
    );
    expect(createHash("sha256").update(CHECK_FIT_GUIDANCE).digest("hex"))
      .toBe("6051c905d1a4c5a83a122c7195d57f9168ca4abdf28f9416e97e134492de1bc8");
  });

  it("pins the new ending and the complete first-pass instruction", () => {
    const ending = "or an error you found in it), to add the closing questions this result asks for, or to add the " +
      "sentence and report offer on a step or rule that did not fit the question; then call " +
      "finalize_research once more with the changed draft, the turn's last check.";
    expect(FIRST_PASS_GUIDANCE.endsWith(ending)).toBe(true);
    expect(createHash("sha256").update(ending).digest("hex"))
      .toBe("b0d6e7adae7a29ad5efc799edc4460c5bbcb506f8dc4f09854304105c5a37485");
    // The single funding-sentence exception is a new proposal; pin it in place
    // and pin every other byte to the earlier wording.
    const fundingException = " (one added sentence on study funding needs no check)";
    expect(FIRST_PASS_GUIDANCE).toContain("a limit listed here that changes what this person should believe or do" +
      fundingException + ", limits it");
    expect(FIRST_PASS_GUIDANCE.split(fundingException)).toHaveLength(2);
    const earlier = FIRST_PASS_GUIDANCE.replace(fundingException, "");
    expect(earlier).toContain("a pass covers the seven checks");
    expect(createHash("sha256").update(earlier.replace("a pass covers the seven checks",
      "a pass covers the six checks")).digest("hex"))
      .toBe("6b92534b5a08be256ff0b80e396ec7e0d95df00794ac595fcae0bff1efaeb463");
    expect(createHash("sha256").update(earlier).digest("hex"))
      .toBe("4a3f84fce6e1b4aa4a16723dec09a39b7b56365067bde045373d81a067005825");
  });

  it.each(["/mcp", "/mcp/claude"] as const)("places the guidance beside the closing questions on %s and omits both on a repeat pass", async (mcpSurface) => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const server = createAskRigorServer("standard", { mcpSurface, researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "check-fit-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b); await client.connect(a);
      const call = async (args: Record<string, unknown>) => {
        const response = await client.callTool({ name: "finalize_research", arguments: args });
        expect(response.isError).not.toBe(true);
        return { output: response.structuredContent as FinalizeResearchOutput,
          text: (response.content as Array<{ text: string }>)[0]!.text };
      };
      const passed = await call(input());
      expect(passed.output.status).toMatch(/^ready/u);
      expect(passed.text).toContain(`\n${CLOSING_QUESTIONS_GUIDANCE}\n${CHECK_FIT_GUIDANCE}\n`);
      expect((passed.output as unknown as { ai_guidance: string[] }).ai_guidance.join(" ")).toContain(CHECK_FIT_GUIDANCE);
      expect(passed.text.indexOf(CHECK_FIT_GUIDANCE)).toBeLessThan(passed.text.indexOf("End the answer with this line"));

      const blocked = await call(input({ later_inputs: {} }));
      expect(blocked.output.status).toBe("not_ready");
      expect(blocked.text).toContain(`\n${CHECK_FIT_GUIDANCE}`);

      const again = await call(input({ round_token: passed.output.round_token, carried_state: passed.output.carry_forward }));
      expect(again.output).toMatchObject({ status: passed.output.status, turn_already_passed: true });
      expect(again.text).not.toContain(CLOSING_QUESTIONS_GUIDANCE);
      expect(again.text).not.toContain(CHECK_FIT_GUIDANCE);
      for (const { output } of [passed, blocked, again]) {
        expect(JSON.stringify(withoutGuidanceField(output as unknown as Record<string, unknown>))).not.toContain("assumes something neither this question");
        expect([...output.next_steps, ...output.notes ?? []].join(" ")).not.toContain("assumes something neither this question");
      }
    } finally { await client.close(); await server.close(); }
  });
});

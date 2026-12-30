import { joinedInventory } from "./helpers/w142-result-inventory.js";
import { checkDelivery } from "./helpers/w140-delivery.js";
import { serverDirectionPaths, serverDirectionValues, withGuidanceInventory, withoutGuidanceField, withoutDeliveryGuidance } from "../apps/research-mcp/src/tool-result.js";
import { FUNDING_INPUT_GUIDANCE, FUNDING_PASS_POINTER } from "../apps/research-mcp/src/study-funding.js";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { servedToolList } from "../scripts/freeze-tool-lists.mts";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { Script, runInNewContext } from "node:vm";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService }
  from "@askrigor/evidence-repository";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { atlasSourceDigest } from "../apps/research-mcp/src/atlas/reuse.js";
import { carriedStateSchema, issueCarriedState, verifyCarriedState } from "../apps/research-mcp/src/carried-state.js";
import { readCheckRound, roundBinding } from "../apps/research-mcp/src/check-rounds.js";
import { findingsSaveOffer, findingsAndMapSaveOffer } from "../apps/research-mcp/src/findings/card.js";
import { sentenceMissingNote } from "../apps/research-mcp/src/closing-comparison.js";
import { evidenceExplorerPanel } from "../apps/research-mcp/src/evidence-explorer.js";
import {
  CHECK_FIT_GUIDANCE, CLOSING_QUESTIONS_GUIDANCE, COMPLETE_CHECKS_TIP, FINAL_CHECK_PANEL_DIFFERENCE_LEAD, FINAL_CHECK_PANEL_NO_COMPARISON, FINAL_CHECK_PANEL_SCOPE,
  FINAL_CHECK_RUNTIME_DESCRIPTION, FIRST_PASS_GUIDANCE, PASSING_LIMITS_GUIDANCE, PASSING_NOTES_HEADING,
  REPEAT_PASS_NOTES_HEADING, repeatPassNote, PANEL_ANSWER_GUIDANCE,
} from "../apps/research-mcp/src/final-check-messages.js";
import {
  FINAL_CHECK_PANEL_URI, FINAL_CHECK_PANEL_RENDER_SOURCE, FINAL_CHECK_PANEL_BOOTSTRAP_SOURCE,
  finalCheckPanelHtml, finalCheckPanelWidgetDomain, inlineFinalCheckAppBundle,
} from "../apps/research-mcp/src/final-check-panel.js";
import { checkedDraftPanelPayload, EARLIER_PANEL_WARNING, POSSIBLE_EARLIER_PANEL_WARNING } from "../apps/research-mcp/src/checked-draft-panel-answer.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { createResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { registerTools, type McpSurface, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import {
  CORRECTION_REPORT_OFFER, COMMUNITY_SKIP_LIMIT, plainAnswerClaimDigest, backingRequestsOf, communitySkipCaveat, comparisonSentenceRequestsOf,
  finalizeResearch as finalizeResearchUnwrapped, meaningJudgeSourceOf, newsPubmedFallbackRequestOf, newsRequestsOf,
  resolvedEvidenceOf, sourceLineRequestsOf, studyMapRequestsOf,
  type FinalizeResearchInput, type FinalizeResearchOptions, type FinalizeResearchOutput,
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueGeminiRun, openGeminiRun, signGeminiResult, GEMINI_RUN_ROUTE } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { geminiResultEvidence } from "../apps/research-mcp/src/gemini-result-evidence.js";
import { issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import {
  ABSTRACT_DOI, ABSTRACT_PMID, ABSTRACT_SENTENCE, AUDITED, AUDITED_SENTENCE, CLAIMS, comparable, comparisonCall, FULL, HANDLE_AUDITED,
  NOW, OFF_CASES, OPTIONS as SAVED_OPTIONS, QUOTES, RECEIPTS, SECRET as SAVED_SECRET, TARGET,
  expectedFundingDeclarationCount, expectedLeadSearchWording, expectedPlainOutcomeWording, leadSearchWordingChanges, missingComparisonPlan,
  plainOutcomeRequestWording, plainOutcomeWordingChanges,
} from "./helpers/closing-comparison-cases.js";
import type { MeaningJudgeBundle } from "../apps/research-mcp/src/meaning-judge.js";
import type { SourceLineDocument } from "../apps/research-mcp/src/source-lines.js";
import {
  ANSWER_READING_LABELS, ANSWER_READINGS, bracketWords, ownBracketWords, STUDY_READING_DISCLOSURE,
} from "../apps/research-mcp/src/source-reading.js";
import { SharedAnswerVault, SHARE_OFFER, SHARE_OFFER_LINE } from "../apps/research-mcp/src/shared-answers.js";
import { CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS } from "../apps/research-mcp/src/result-size-limits.js";
import { withSourceReading } from "./helpers/source-reading.js";
import { builtContent } from "./helpers/text-payload.js";

// A stable turn id makes both signed tokens and the whole result comparable.
vi.mock("node:crypto", async (importOriginal) => {
  const crypto = await importOriginal<typeof import("node:crypto")>();
  return { ...crypto, randomBytes: (size: number) => size === 8 ? Buffer.alloc(size, 7) : crypto.randomBytes(size) };
});

function replayExplorer(call: unknown, options: FinalizeResearchOptions) {
  const off = finalizeResearchUnwrapped(call, options);
  const on = finalizeResearchUnwrapped(call, { ...options, evidenceExplorer: new WeakMap() });
  const papers = resolvedEvidenceOf(on);
  const panel = papers === undefined ? undefined : evidenceExplorerPanel(papers);
  const { evidence_explorer, ...rest } = { ...on, ...(panel === undefined ? {} : { evidence_explorer: panel }) };
  expect(rest).toEqual(off);
  for (const read of [sourceLineRequestsOf, comparisonSentenceRequestsOf, studyMapRequestsOf, backingRequestsOf,
    newsRequestsOf, newsPubmedFallbackRequestOf, meaningJudgeSourceOf]) {
    expect(read(on)).toEqual(read(off));
  }
  if (papers !== undefined && evidence_explorer !== undefined) {
    const rows = evidence_explorer.rows;
    expect(new Set(papers.map(({ id }) => id)).size).toBe(papers.length);
    expect(rows.map(({ name }) => name)).toEqual(papers.map(({ name }) => name));
    const lineNumbers: number[] = [];
    for (const [index, paper] of papers.entries()) {
      const quotes = rows[index]!.quotes;
      expect(quotes).toHaveLength(paper.matches.length);
      for (const [position, match] of paper.matches.entries()) {
        const text = quotes[position]!;
        if (match.kind === "comparison") {
          expect(text).toMatch(new RegExp(`^Claim ${match.number} · `));
        } else {
          lineNumbers.push(match.number);
          expect(text).toMatch(new RegExp(`^Source line ${match.number}: `));
          const line = off.source_lines![match.number - 1]!;
          const locations = [
            ...(line.sentence === "found" ? [{ kind: "sentence", section: line.sentence_section }] : []),
            ...(line.conclusion === "found" ? [{ kind: "conclusion", section: line.conclusion_section }] : []),
          ];
          expect(match.locations).toEqual(locations);
          expect(text.match(/(?:Sentence|Conclusion) found/gu)).toHaveLength(locations.length);
        }
      }
    }
    expect(lineNumbers.toSorted()).toEqual((off.source_lines ?? []).flatMap((line, index) =>
      line.text !== undefined && (line.sentence === "found" || line.conclusion === "found") ? [index + 1] : []));
  }
  return { ...rest, evidence_explorer };
}

// The owner, 5 Nov 2026: an answer says beside each key study it cites how it was read, its words copied in
// source_reading. These fixtures isolate other checks, so each call gets the shared helper's reading words.
const finalizeResearch = (...args: Parameters<typeof finalizeResearchUnwrapped>) =>
  finalizeResearchUnwrapped(withSourceReading(args[0], { check: args[1] }), args[1]);

const MIME = "text/html;profile=mcp-app";
const SECRET = "final-check-panel-test-secret-01234567890123456789";

// Same validated, full-text-audited fixture as finalize-read-depth.test.ts; its one limit is the community search its
// no_real_world_outcome declaration skipped, which the answer states (owner question 125).
function fixture(overrides: Partial<FinalizeResearchInput> = {}): FinalizeResearchInput {
  return {
    receipts: [issueResearchReceipt("study_audit", { doi: "10.1000/depth", content: "a".repeat(16) }, { secret: SECRET })],
    research_target: "Synthetic reading-depth declaration", research_depth: "deep", treatment_choice: "not_compared",
    community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
    not_relevant_reason: "Synthetic fixture isolates structural reading-depth checks.",
    commercial_review_applicability: { status: "not_applicable", reason: "Synthetic fixture concerns no commercial product." },
    intervention_identity: { status: "not_applicable", reason: "Synthetic fixture contains no study intervention." },
    full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates reading-depth checks." },
    lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
    key_sources: [{ id: "10.1000/depth", status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: "[Texte lu]" }],
    absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    answer_draft: "[Texte lu] [Étude](https://doi.org/10.1000/depth).\n\n" +
      communitySkipCaveat("Synthetic fixture isolates structural reading-depth checks."),
    ...overrides,
  };
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

const COPY_OBSERVATIONS = ["a friend's \"first\" report", "a ‘second’ report", "a “third” report", "the fourth report"];
const COPY_LIMITS = COPY_OBSERVATIONS.map((observation) => `A report its source is no longer sure of: ${observation}. ` +
  "It counts neither for nor against an effect.");
const copyNote = (count: number) => `The draft repeats ${count} of the panel's limits word for word; in apps that show AskRigor's panel, it ` +
  "lists every limit beneath the answer. Keep only those that change what this person should believe or do, in your " +
  "own words, and call finalize_research again with the changed draft.";
function copyFixture(draftLimits: string[] = [], count = 3): FinalizeResearchInput {
  return fixture({
    not_relevant_basis: "emergency_before_triage",
    user_observations: COPY_OBSERVATIONS.slice(0, count).map((observation) => ({
      observation, response: "uncertain", source: "user",
    })),
    answer_draft: `[Texte lu] [Étude](https://doi.org/10.1000/depth).\n\n${draftLimits.join("\n\n")}`,
  });
}

describe("verbatim panel limits in the checked draft", () => {
  it.each([3, 4])("adds an advisory note for %i copied limits without consuming a round", (count) => {
    const input = copyFixture(COPY_LIMITS.slice(0, count), count);
    const result = finalizeResearch(input, { secret: SECRET });
    expect(result.status).toBe("ready_with_limits");
    expect(result.limits).toEqual(COPY_LIMITS.slice(0, count));
    expect(result.notes).toContain(copyNote(count));
    expect(result.next_steps).toEqual([]);
    expect(result.round).toEqual({ number: 1, limit: 10 });
    // The round token keeps the turn's pass (the review of 12 Nov 2026), so the recheck is the turn's repeat pass and
    // its note asks for no further check.
    const recheck = finalizeResearch({ ...input, round_token: result.round_token }, { secret: SECRET });
    expect(recheck.status).toBe("ready_with_limits");
    expect(recheck.turn_already_passed).toBe(true);
    expect(recheck.notes).toContain(copyNote(count).replace(", and call finalize_research again with the changed draft.",
      ", with no further check in this turn."));
    expect(recheck.round).toEqual(result.round);
  });

  // The review of 11 Nov 2026: after a pass that followed a pass in this turn, the turn's last check, the note asks for no
  // further call.
  it("asks for no further check in the note after a pass that followed a pass in the same turn", () => {
    const input = copyFixture(COPY_LIMITS.slice(0, 3));
    const first = finalizeResearch(input, { secret: SECRET });
    expect(first.notes).toContain(copyNote(3));
    const again = finalizeResearch({ ...input, round_token: first.round_token, carried_state: first.carry_forward },
      { secret: SECRET });
    expect(again.status).toBe("ready_with_limits");
    expect(again.turn_already_passed).toBe(true);
    expect(again.notes).toContain(copyNote(3).replace(", and call finalize_research again with the changed draft.",
      ", with no further check in this turn."));
    expect(again.notes).not.toContain(copyNote(3));
  });

  it("does not add the note for two copied limits, even if they occur repeatedly", () => {
    const result = finalizeResearch(copyFixture([...COPY_LIMITS.slice(0, 2), ...COPY_LIMITS.slice(0, 2)]), { secret: SECRET });
    expect(result.status).toBe("ready_with_limits");
    expect(result.limits).toEqual(COPY_LIMITS.slice(0, 3));
    expect(result.notes?.some((note) => note.startsWith("The draft repeats ")) ?? false).toBe(false);
  });

  it("collapses whitespace and treats curly and straight single/double quotes alike in either direction", () => {
    const copied = [
      COPY_LIMITS[0]!.replace(/'/gu, "’").replace('"first"', "“first”"),
      COPY_LIMITS[1]!.replace(/[‘’]/gu, "'"),
      COPY_LIMITS[2]!.replace(/[“”]/gu, '"'),
    ].map((limit) => limit.replace(/ /gu, " \n\t "));
    const result = finalizeResearch(copyFixture(copied), { secret: SECRET });
    expect(result.status).toBe("ready_with_limits");
    expect(result.notes).toContain(copyNote(3));
  });

  it.each([
    (text: string) => text.toUpperCase(),
    (text: string) => text.replace("A report", "An account"),
    (text: string) => text.replace(/\./gu, "!"),
  ])("does not equate changed wording, case or punctuation with a verbatim copy (%#)", (change) => {
    const result = finalizeResearch(copyFixture(COPY_LIMITS.slice(0, 3).map(change)), { secret: SECRET });
    expect(result.status).toBe("ready_with_limits");
    expect(result.notes?.some((note) => note.startsWith("The draft repeats ")) ?? false).toBe(false);
  });

  it("never adds the note while a blocking check is open or stopped", () => {
    let round_token: string | undefined;
    // A missing required source link is a blocking integrity failure; the same unchanged step stops after repeats.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const input = copyFixture(COPY_LIMITS.slice(0, 3));
      const result = finalizeResearch({ ...input, answer_draft: COPY_LIMITS.slice(0, 3).join("\n\n"), round_token }, { secret: SECRET });
      expect(result.status).toBe(attempt < 2 ? "not_ready" : "stopped");
      expect(result.limits).toEqual(COPY_LIMITS.slice(0, 3));
      expect(result.notes?.some((note) => note.startsWith("The draft repeats ")) ?? false).toBe(false);
      round_token = result.round_token;
    }
  });
});

describe.each(["/mcp", "/mcp/claude"] as const)("final check panel on %s", (mcpSurface) => {
  it("shows each study's marks and labels the AI's own reasons in the checked panel", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const server = createAskRigorServer("standard", { mcpSurface, researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "audit-reason-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const studies = [
      { doi: "10.5555/invented.panel-a", marker: "Étude A", reason: "Ce résultat porte sur le groupe témoin." },
      { doi: "10.5555/invented.panel-b", marker: "Étude B", reason: "Seul le nombre initial est décrit." },
    ];
    try {
      await server.connect(b); await client.connect(a);
      const input = fixture({
        receipts: studies.map(({ doi }) => issueResearchReceipt("study_audit", { doi, lim: ["cmp"], unc: ["den"] },
          { secret: SECRET })),
        key_sources: studies.map(({ doi, marker }) => ({ id: doi, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited",
          answer_marker: marker })),
        answer_draft: studies.map(({ doi, marker }) => `[${marker}](https://doi.org/${doi}) décrit les groupes.`).join(" "),
      });
      const result = await client.callTool({ name: "finalize_research", arguments: withSourceReading({ ...input,
        later_inputs: { audit_limits: studies.map(({ doi, reason }) => (
          { source: doi, area: "comparator_program_and_competence", reason })) } }) });
      expect(result.isError).not.toBe(true);
      const checked = fold(render(result.structuredContent!), "What AskRigor checked");
      expect(checked.textContent).toContain("Areas the AI set aside. These are the AI's own reasons. AskRigor did not check them.");
      for (const { marker, doi, reason } of studies) {
        expect(checked.textContent).toContain(`"${marker}" (${doi})`);
        expect(checked.textContent).toContain("who was counted, crossover, dropouts and missing data");
        expect(checked.textContent).toContain(`"${marker}" (${doi})what the comparison group got — ${reason}`);
      }
    } finally { await client.close(); await server.close(); }
  });

  it("gives passing limits on one numbered reference line and the paste note as advisory text", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const server = createAskRigorServer("standard", { mcpSurface, researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "limit-copy-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b); await client.connect(a);
      const input = copyFixture(COPY_LIMITS.slice(0, 3));
      const response = await client.callTool({ name: "finalize_research", arguments: withSourceReading({ ...input }) });
      expect(response.isError).not.toBe(true);
      const output = response.structuredContent as FinalizeResearchOutput;
      expect(output).toMatchObject({ status: "ready_with_limits", next_steps: [], limits: COPY_LIMITS.slice(0, 3) });
      expect(output.notes).toContain(copyNote(3));
      const text = (response.content as Array<{ text: string }>)[0]!.text;
      const line = COPY_LIMITS.slice(0, 3).map((limit, index) => `[${index + 1}] ${limit}`).join(" ");
      expect(text).toContain(`\n${PASSING_LIMITS_GUIDANCE}\n${line}\n`);
      expect(text).toContain(`- ${copyNote(3)}\n`);
      expect(text).not.toContain("\nLimit: ");
      expect(text).not.toContain("Limit to include in your own words:");
    } finally { await client.close(); await server.close(); }
  });

  it.each(["none", "read"] as const)("keeps citation guidance in AI result text and reader limits in the panel (%s)", async (other_route) => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const server = createAskRigorServer("standard", { mcpSurface, researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "lead-panel-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b); await client.connect(a);
      const input = fixture({
        receipts: [issueResearchReceipt("full_text_lead", { doi: "10.1000/depth", state: "ABSTRACT_ONLY" }, { secret: SECRET })],
        key_sources: [{ id: "10.1000/depth", status: "lead_only", funding: "lesser_tie" as const, read_depth: "abstract_only", answer_marker: "Study", other_route }],
        answer_draft: "[Study](https://doi.org/10.1000/depth) is a lead."
      });
      const result = await client.callTool({ name: "finalize_research", arguments: withSourceReading({ ...input }) });
      expect(result.isError).not.toBe(true);
      const output = result.structuredContent as FinalizeResearchOutput;
      const instruction = other_route === "read"
        ? "When citing 10.1000/depth, say how much the other tool read and that it was not audited. Add \"unseen by AskRigor\" in the answer's language."
        : 'Cite "Study" (10.1000/depth) as a lead: only its abstract was readable, so its methods were not audited. ' +
          "If the exact-title and DOI web search you listed did not actually run, run it now and pass any copy found as candidate_urls.";
      const limit = other_route === "read"
        ? "One key study, [this study](https://doi.org/10.1000/depth), was read through another tool (not audited, unseen by AskRigor)."
        : "Only the abstract of [this study](https://doi.org/10.1000/depth) was readable, so its methods were not checked.";
      expect(output.status).toBe("ready_with_limits");
      expect(output.next_steps).toEqual([]);
      expect(output.notes).toContain(instruction);
      expect(output.limits).toContain(limit);
      expect(output.limits).not.toContain(instruction);
      expect(builtContent(result)).toEqual([{ type: "text", text: expect.stringContaining(instruction) }]);
      const panel = render(output);
      const checked = fold(panel, "What AskRigor checked");
      expect(checked.textContent).toContain(limit.replace("[this study](https://doi.org/10.1000/depth)", "this study (doi.org)"));
      expect(checked.textContent).not.toContain(instruction);
      expect(fold(panel, "Notes for the AI").textContent).toContain(instruction);
    } finally { await client.close(); await server.close(); }
  });

  it("lists and reads the sandboxed resource, retains metadata, and preserves the final check result", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-16T12:00:00Z"));
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_OAUTH_RESOURCE_URL", "https://mcp.example.org/mcp");
    const server = createAskRigorServer("standard", { mcpSurface, researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "final-check-panel-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b); await client.connect(a);
      const { resources } = await client.listResources();
      expect(resources).toEqual([{
        name: "AskRigor final check", uri: FINAL_CHECK_PANEL_URI, mimeType: MIME,
        description: "Displays AskRigor's final check result in the client's sandboxed frame.",
      }]);
      const { contents } = await client.readResource({ uri: FINAL_CHECK_PANEL_URI });
      expect(contents).toEqual([{
        uri: FINAL_CHECK_PANEL_URI, mimeType: MIME, text: finalCheckPanelHtml(),
        _meta: {
          ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } },
          "openai/widgetCSP": { connect_domains: [], resource_domains: [] },
          "openai/widgetDomain": "https://mcp.example.org",
        },
      }]);
      const { tools } = await client.listTools();
      expect(tools).toHaveLength(35);
      const tool = tools.find(({ name }) => name === "finalize_research")!;
      expect(tool._meta).toMatchObject({
        ui: { resourceUri: FINAL_CHECK_PANEL_URI },
        "ui/resourceUri": FINAL_CHECK_PANEL_URI, "openai/outputTemplate": FINAL_CHECK_PANEL_URI,
        securitySchemes: expect.any(Array),
      });
      // The draft says how its study was read before the whitespace goes around it (the owner, 5 Nov 2026).
      const input = withSourceReading(fixture());
      // Leading/trailing whitespace and CRLF survive both the connector input and output schemas.
      input.answer_draft = ` \t\r\n${input.answer_draft}\r\n\t `;
      const result = await client.callTool({ name: "finalize_research", arguments: withSourceReading({ ...input }) });
      expect(result.isError).not.toBe(true);
      const output = result.structuredContent as FinalizeResearchOutput;
      const direct = finalizeResearch(input, { secret: SECRET, findings: "closed" });
      // Separate calls start separate random turns; the signed state must still match the exact readable result.
      expect(withoutGuidanceField(output as unknown as Record<string, unknown>)).toEqual({
        ...direct, carry_forward: expect.any(String), round_token: expect.any(String),
        carried: { ...direct.carried, turn: expect.stringMatching(/^[0-9a-f]{16}$/u) }
      });
      expect(verifyCarriedState(output.carry_forward!, { secret: SECRET })).toEqual({ ok: true, state: output.carried });
      expect(result.structuredContent).toMatchObject({
        status: "ready_with_limits", check_line: "AskRigor checked a draft of this answer, with the limits it found.",
        checked_answer: input.answer_draft,
        next_steps: [], limits: [communitySkipCaveat(input.not_relevant_reason!)], sources: { validated: ["10.1000/depth"], lead_only: [] },
      });
      expect(builtContent(result)).toEqual([{ type: "text", text: expect.stringContaining("Research finalization: ready_with_limits; 0 next step(s), 1 limit(s) to state;") }]);
      expect(builtContent(result)[0]).toMatchObject({ text: expect.stringContaining(
        "End the answer with this line, as written (in the answer's language when the answer is not in English): " +
        "AskRigor checked a draft of this answer, with the limits it found.") });
      expect(render(result.structuredContent).children[0]!.textContent).toBe(
        "\u2713 AskRigor checked a draft of this answer, with 1 limit below. The answer in the chat may be worded differently.");
      // The panel draws from the structured result; nothing is sent only for it.
      expect(result._meta).toBeUndefined();
      const draft = fold(render(result.structuredContent), "The draft AskRigor checked, word for word");
      expect(draft.all("pre")[0]!.textContent).toBe(input.answer_draft);
      expect(Buffer.from(draft.all("pre")[0]!.textContent)).toEqual(Buffer.from(output.checked_answer!));
    } finally { await client.close(); await server.close(); }
  });
});

describe("panel-as-answer trial rechecks", () => {
  it("requires a check of any changed answer even after a repeat pass; consumes the existing round limit", () => {
    const options = { secret: SECRET, checkedDraftPanelAnswer: true };
    const input = fixture();
    let result = finalizeResearch(input, options);
    expect(result.status).toBe("ready_with_limits");
    expect(result.round?.number).toBe(1);
    for (let i = 2; i <= 10; i++) {
      result = finalizeResearch({ ...input, answer_draft: input.answer_draft + `\nRevision ${"x".repeat(i)}.`,
        round_token: result.round_token }, options);
      expect(result.status).toBe("ready_with_limits");
      expect(result.round?.number).toBe(i);
      expect(result).not.toHaveProperty("turn_already_passed");
    }
    const stopped = finalizeResearch({ ...input, answer_draft: input.answer_draft + "\nChanged again.",
      round_token: result.round_token }, options);
    expect(stopped.status).toBe("stopped");
    expect(stopped.round?.number).toBe(10);
    expect(stopped.next_steps).toEqual([]);
    expect(stopped).not.toHaveProperty("repair_plan");
    expect(JSON.stringify(stopped)).not.toContain("correct_call_inputs");
    expect(stopped.stopped?.could_not).toContainEqual({ kind: "answer_draft", step: "The panel trial reached the check-round limit: this later draft is not checked." });
    expect(stopped).not.toHaveProperty("checked_answer");
    expect(stopped).not.toHaveProperty("finalization_receipt");
    expect(PANEL_ANSWER_GUIDANCE).toContain("Any change to the answer's text, however small");
    expect(PANEL_ANSWER_GUIDANCE).toContain("including after a repeat pass");
    expect(PANEL_ANSWER_GUIDANCE).toContain("at most three sentences");
    expect(PANEL_ANSWER_GUIDANCE).toContain("must not add a finding, number, caution or source");
    expect(PANEL_ANSWER_GUIDANCE).toContain("The conclusion and every urgent action are mandatory");
    expect(PANEL_ANSWER_GUIDANCE).toContain("even if the panel is collapsed");
    expect(PANEL_ANSWER_GUIDANCE).toContain("cannot see or open the panel: then give the latest passing checked_answer in chat word for word");
    expect(PANEL_ANSWER_GUIDANCE).toContain("do not withhold urgent action");
  });
});

describe("the exact checked answer (owner answer 187)", () => {
  it.each(["ready", "ready_with_limits"] as const)("returns the submitted bytes only after %s", (status) => {
    const input = withSourceReading(fixture(status === "ready" ? { not_relevant_basis: "emergency_before_triage" } : {}));
    input.answer_draft = ` \t\r\n${input.answer_draft}\n\nRésumé e\u0301 中文 العربية.\r\n\t `;
    const result = finalizeResearch(input, { secret: SECRET });
    expect(result.status).toBe(status);
    expect(result.caveats).not.toContain(COMPLETE_CHECKS_TIP);
    expect(result.checked_answer).toBe(input.answer_draft);
    expect(Buffer.from(result.checked_answer!)).toEqual(Buffer.from(input.answer_draft));
    expect(result.carried).not.toHaveProperty("checked_answer");
    // A separate caller gets only its own draft, never the previous caller's.
    const other = withSourceReading(fixture(status === "ready" ? { not_relevant_basis: "emergency_before_triage" } : {}));
    expect(finalizeResearch(other, { secret: SECRET }).checked_answer).toBe(other.answer_draft);
  });

  it("omits checked_answer without a draft and whenever the check did not pass", () => {
    const missing = finalizeResearch(fixture({ answer_draft: undefined }), { secret: SECRET });
    const unavailable = finalizeResearch(fixture(), {});
    const invalid = finalizeResearch({ answer_draft: "private draft" }, { secret: SECRET });
    const blank = finalizeResearch(fixture({ answer_draft: " \t\r\n " }), { secret: SECRET });
    expect(blank).toMatchObject({ status: "not_ready", answer_checked: false });
    const blankPanel = render(blank);
    expect(blankPanel.textContent).not.toContain("AskRigor checked a draft of this answer");
    expect(blankPanel.textContent).not.toContain("The draft AskRigor checked, word for word");
    expect(blankPanel.all("pre")).toEqual([]);
    let open = finalizeResearch(fixture({ receipts: [] }), { secret: SECRET });
    expect(open.status).toBe("not_ready");
    for (const result of [missing, unavailable, invalid, blank, open]) {
      expect(result).not.toHaveProperty("checked_answer");
      expect(result).not.toHaveProperty("check_line");
    }
    for (let round = 2; round <= 3; round += 1) {
      open = finalizeResearch(fixture({ receipts: [], round_token: open.round_token }), { secret: SECRET });
    }
    expect(open.status).toBe("stopped");
    expect(open).not.toHaveProperty("checked_answer");
    expect(open).not.toHaveProperty("check_line");
  });
});

// ChatGPT reads the panel's origin from OpenAI's own key; Claude would refuse to draw the panel for any ui.domain other
// than its hashed claudemcpcontent.com form, so that field is never set (2026-10-16 "CSP off" badge, unverified; on
// 2026-10-18 the owner found ChatGPT's "Enforce CSP for custom apps" developer setting switched off).
describe("panel origin", () => {
  it.each([
    ["https://mcp.askrigor.com/mcp", "https://mcp.askrigor.com"],
    ["https://mcp.example.org:8443/mcp/claude", "https://mcp.example.org:8443"],
    ["http://localhost:3000/mcp", undefined],
    ["not a url", undefined],
    [undefined, undefined],
  ])("derives %s as %s", (resourceUrl, origin) => {
    expect(finalCheckPanelWidgetDomain(resourceUrl === undefined ? {} : { ASKRIGOR_OAUTH_RESOURCE_URL: resourceUrl }))
      .toBe(origin);
  });
  it("omits the origin, and never sets ui.domain, without a configured resource URL", async () => {
    vi.stubEnv("ASKRIGOR_OAUTH_RESOURCE_URL", "");
    const server = createAskRigorServer("standard", { researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "final-check-panel-origin-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b); await client.connect(a);
      const { contents } = await client.readResource({ uri: FINAL_CHECK_PANEL_URI });
      expect(contents[0]!._meta).toEqual({
        ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } },
        "openai/widgetCSP": { connect_domains: [], resource_domains: [] },
      });
    } finally { await client.close(); await server.close(); }
  });
});

it("keeps the panel resource and tool metadata out of the Gemini catalog", async () => {
  // No surface option: the catalog profile itself must select the Gemini boundary.
  const server = createAskRigorServer("gemini");
  const client = new Client({ name: "final-check-gemini-test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(b); await client.connect(a);
    expect(client.getServerCapabilities()?.resources).toBeUndefined();
    await expect(client.listResources()).rejects.toThrow();
    const { tools } = await client.listTools();
    for (const tool of tools) {
      expect(tool._meta?.ui).toBeUndefined();
      expect(tool._meta?.["ui/resourceUri"]).toBeUndefined();
      expect(tool._meta?.["openai/outputTemplate"]).toBeUndefined();
    }
  } finally { await client.close(); await server.close(); }
});

describe("self-contained panel document", () => {
  it("inlines a valid script with no exports or network resource references and a restrictive CSP", () => {
    const html = finalCheckPanelHtml();
    expect(html).toBe(finalCheckPanelHtml());
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('<meta name="viewport"');
    expect(html).toContain("Waiting for AskRigor's final check");
    expect(html.match(/<script\b/giu)).toHaveLength(1);
    expect(html.match(/<\/script\s*>/giu)).toHaveLength(1);
    const script = /<script type="module">([\s\S]*?)<\/script>/u.exec(html)![1]!;
    expect(script).toContain(FINAL_CHECK_PANEL_RENDER_SOURCE);
    expect(script).toContain(FINAL_CHECK_PANEL_BOOTSTRAP_SOURCE);
    expect(html).not.toMatch(/\bexport\s*\{/u);
    expect(() => new Script(script)).not.toThrow();
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/u.exec(html)![1]!;
    expect(csp).toBe("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'none'; connect-src 'none'; frame-src 'none'");
    expect(html).toContain("p { margin: 0; white-space: pre-wrap; }");
    expect(html).toContain("details > pre { font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text;");
    expect(html.match(/details > pre \{[^}]*\}/u)?.[0]).toContain("unicode-bidi: plaintext;");
    // Schema/validation URL strings in the installed bundle are data, not resource loads.
    expect(html).not.toMatch(/\b(?:src|href|action)\s*=\s*["']?\s*(?:https?:|\/\/)/iu);
    expect(html).not.toMatch(/@import\s+(?:url\(\s*)?["']?\s*(?:https?:|\/\/)/iu);
    expect(html).not.toMatch(/\burl\(\s*["']?\s*(?:https?:|\/\/)/iu);
    expect(FINAL_CHECK_PANEL_RENDER_SOURCE + FINAL_CHECK_PANEL_BOOTSTRAP_SOURCE).not.toMatch(/(?:[a-z][a-z\d+.-]*:\/\/|(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\()/iu);
  });

  it("binds App from the final export list and fails loudly on an incompatible bundle", () => {
    expect(inlineFinalCheckAppBundle("class InternalApp {}\nexport { Other as x, InternalApp as App };\n"))
      .toBe("class InternalApp {}\n\nconst App = InternalApp;\n");
    expect(() => inlineFinalCheckAppBundle("class App {}" )).toThrow("no final export statement");
    expect(() => inlineFinalCheckAppBundle("export { Other as NotApp };" )).toThrow("no App export");
    expect(() => inlineFinalCheckAppBundle("export { Other as App }; trailingCode();" )).toThrow("no final export statement");
  });
});

// The repository has no DOM library. This shim deliberately rejects HTML assignment.
interface PanelClick {
  target: Element;
  defaultPrevented: boolean;
  preventDefault(): void;
}
class Element {
  children: Element[] = [];
  parentElement?: Element;
  hidden = false;
  private readonly attributes = new Map<string, string>();
  private readonly listeners = new Map<string, (event: PanelClick) => unknown>();
  private text = "";
  constructor(readonly tagName: string) {}
  get textContent(): string { return this.text + this.children.map((child) => child.textContent).join(""); }
  set textContent(value: string) { this.replaceChildren(); this.text = String(value); }
  set innerHTML(_value: string) { throw new Error("Result text must never be HTML"); }
  appendChild(child: Element): Element { child.parentElement = this; this.children.push(child); return child; }
  replaceChildren(): void {
    for (const child of this.children) delete child.parentElement;
    this.children = []; this.text = "";
  }
  contains(node: Element): boolean { return node === this || this.children.some(child => child.contains(node)); }
  closest(selector: string): Element | null {
    if (selector !== "a[href]") throw new Error("Unexpected selector: " + selector);
    return this.tagName === "a" && this.getAttribute("href") !== undefined ? this : this.parentElement?.closest(selector) ?? null;
  }
  insertAdjacentElement(position: string, child: Element): Element {
    if (position !== "afterend" || !this.parentElement) throw new Error("Unexpected insertion");
    const parent = this.parentElement;
    child.parentElement = parent;
    parent.children.splice(parent.children.indexOf(this) + 1, 0, child);
    return child;
  }
  getAttribute(name: string): string | undefined { return this.attributes.get(name); }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  addEventListener(name: string, listener: (event: PanelClick) => unknown): void { this.listeners.set(name, listener); }
  click() {
    const event: PanelClick = { target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    const pending: unknown[] = [];
    for (let node: Element | undefined = this; node; node = node.parentElement) pending.push(node.listeners.get("click")?.(event));
    return { event, settled: Promise.all(pending) };
  }
  all(tag: string): Element[] { return this.children.flatMap((child) => [...(child.tagName === tag ? [child] : []), ...child.all(tag)]); }
}
function documentShim() {
  const root = new Element("main");
  return { root, getElementById: (id: string) => id === "final-check-panel" ? root : null, createElement: (tag: string) => new Element(tag) };
}
function render(result: unknown, doc = documentShim()) {
  runInNewContext(`${FINAL_CHECK_PANEL_RENDER_SOURCE}\nrenderFinalCheck(document, result);`, { document: doc, result, URL });
  return doc.root;
}
// The one fold of the panel whose closed line starts with these words. A fold the page opened by itself would carry an
// `open` property, which the shim lacks.
function fold(root: Element, opening: string): Element {
  const found = root.children.filter(({ tagName, children }) =>
    tagName === "details" && children[0]?.tagName === "summary" && children[0].textContent.startsWith(opening));
  expect(found).toHaveLength(1);
  expect("open" in found[0]!).toBe(false);
  expect(found[0]!.getAttribute("open")).toBeUndefined();
  return found[0]!;
}
const COUNTS = (audited: number, leads: number, communities: number) => `Key studies whose methods were audited: ` +
  `${audited}. Used only as leads: ${leads}. Communities searched: ${communities}.`;

const OWN_SEARCH_RESULT = ownBracketWords("own_search_result");

describe("video reading limits", () => {
  const video = "Abc_def-123";
  const receipt = (claims: Parameters<typeof issueResearchReceipt>[1]) =>
    issueResearchReceipt("youtube_video_claims", { video, ...claims }, { secret: SECRET });
  const link = `[this video](https://www.youtube.com/watch?v=${video})`;
  const omissions = `Gemini reported more health claims in ${link} than it listed, so checking the listed claims doesn't cover all of them.`;
  const moment = `Gemini reported only 04:10 to 04:40 of ${link}, which is 15:00 long.`;
  const unknown = `AskRigor has no record of whether Gemini left health claims in ${link} out of its list.`;
  const visibleLink = "this video (www.youtube.com)";
  const visibleOmissions = omissions.replace(link, visibleLink);
  const visibleMoment = moment.replace(link, visibleLink);
  const visibleUnknown = unknown.replace(link, visibleLink);
  const check = (readings: string[], ids: string[]) => finalizeResearch(fixture({
    receipts: [...fixture().receipts, ...readings],
    later_inputs: { claim_coverage: ids.map((claim_id) => ({ claim_id, status: "assessed" })) },
  } as Partial<FinalizeResearchInput>), { secret: SECRET, findings: "closed" });
  const health = Array.from({ length: 40 }, (_, index) => `${video}#${index + 1}`);
  const truncated = () => receipt({ mode: "claims", coverage: "whole_video", duration_seconds: 900, n: 40,
    claim_domain: "health", more_claims_not_listed: true });

  it("shows the limit even when all 40 listed claims are assessed and the draft omits the limit", () => {
    const incomplete = check([truncated()], health);
    const complete = check([receipt({ mode: "claims", coverage: "whole_video", duration_seconds: 900,
      n: 40, claim_domain: "health", more_claims_not_listed: false })], health);
    expect(incomplete.status).toBe("ready_with_limits");
    expect(incomplete.next_steps).toEqual(complete.next_steps);
    expect(incomplete.notes?.join(" ")).not.toContain("have no status in later_inputs.claim_coverage");
    expect(incomplete.limits).toContain(omissions);
    expect(render(incomplete).all("li").map((item) => item.textContent)).toContain(visibleOmissions);
    expect(complete.limits).not.toContain(omissions);
  });

  it("keeps the earlier claim-list limit but removes the moment limit when a whole reading also exists", () => {
    const result = check([receipt({ mode: "moment", coverage: "partial", duration_seconds: 900,
      n: 0, moment_start: "04:10", moment_end: "04:40" }), truncated(), receipt({ mode: "claims", coverage: "whole_video",
      duration_seconds: 900, claim_domain: "other", n: 1, more_claims_not_listed: false })], [...health, `${video}:other#1`]);
    expect(result.status).toBe("ready_with_limits");
    expect(result.limits).toContain(omissions);
    expect(result.limits).not.toContain(moment);
    expect(render(result).all("li").map((item) => item.textContent)).toContain(visibleOmissions);
    expect(render(result).all("li").map((item) => item.textContent)).not.toContain(visibleMoment);
    expect(result.notes?.join(" ")).not.toContain("have no status in later_inputs.claim_coverage");
  });

  it("links and numbers the two videos in the rendered panel when their limits differ", () => {
    const second = "Bcd_efg-234";
    const result = check([truncated(), receipt({ video: second, mode: "moment", coverage: "partial",
      duration_seconds: 900, n: 0, moment_start: "04:10", moment_end: "04:40" })], health);
    const expected = [
      `Gemini reported more health claims in [video 1](https://www.youtube.com/watch?v=${video}) than it listed, so checking the listed claims doesn't cover all of them.`,
      `Gemini reported only 04:10 to 04:40 of [video 2](https://www.youtube.com/watch?v=${second}), which is 15:00 long.`,
    ];
    expect(result.status).toBe("ready_with_limits");
    expect(result.limits).toEqual(expect.arrayContaining(expected));
    const view = render(result);
    expect(view.all("li").map((item) => item.textContent)).toEqual(expect.arrayContaining([
      "Gemini reported more health claims in video 1 (www.youtube.com) than it listed, so checking the listed claims doesn't cover all of them.",
      "Gemini reported only 04:10 to 04:40 of video 2 (www.youtube.com), which is 15:00 long.",
    ]));
    expect(view.all("a").map(anchor => [anchor.textContent, anchor.getAttribute("href")])).toEqual(expect.arrayContaining([
      ["video 1", "https://www.youtube.com/watch?v=" + video],
      ["video 2", "https://www.youtube.com/watch?v=" + second],
    ]));
  });

  it("keeps the omission state unknown for old receipts and the bounds unknown for old moment receipts", () => {
    const result = check([receipt({ mode: "claims", n: 1 })], health.slice(0, 1));
    expect(result.limits).toContain(unknown);
    expect(result.limits).not.toContain(omissions);
    expect(render(result).all("li").map((item) => item.textContent)).toContain(visibleUnknown);
    const onlyMoment = check([receipt({ mode: "moment", n: 0 })], []);
    expect(onlyMoment.limits).toContain(`Gemini reported only a moment of ${link}, not the whole video.`);
    // A legacy whole-video reading also supersedes a moment, in either receipt order.
    const both = check([receipt({ mode: "claims", n: 1 }), receipt({ mode: "moment", n: 0 })], health.slice(0, 1));
    expect(both.limits).toContain(unknown);
    expect(both.limits).not.toContain(`Gemini reported only a moment of ${link}, not the whole video.`);
  });
});

describe("evidence explorer replay", () => {
  it("keeps the reported depth for another-tool readings and distinguishes receipts", () => {
    const panel = evidenceExplorerPanel([{ id: "10.1000/synthetic", name: "Synthetic study",
      reading: "found_in_search", ambiguous: false, declarations: ["other_tool"], unseenReadings: ["other_tool"],
      otherToolReadings: ["partial_text"], matches: [] }]);
    expect(panel.rows).toEqual([{ name: "Synthetic study", depth: "other", recorded: "only a search result",
      reported: ["part of the text read through another tool, not audited, unseen by AskRigor"], quotes: [] }]);
  });

  const REPORT = "I saw the summary of the trial.";
  const SENTENCE = "The cohort was followed for six months.";
  const CONCLUSION = "The finding needs replication in another cohort.";
  const LINE = { source: `https://doi.org/${AUDITED}`, claim: "Follow-up was six months.", sentence: SENTENCE,
    conclusion: CONCLUSION, against: "A later follow-up was unavailable." };
  const unrelated = { ...LINE, source: "10.1000/unrelated" };
  const saved = JSON.parse(readFileSync(new URL("./fixtures/closing-comparison-off.json", import.meta.url), "utf8"));


  it.each(OFF_CASES)("preserves each saved check and all planned requests for $name", ({ call, name }) => {
    expect(comparable(finalizeResearchUnwrapped(call, SAVED_OPTIONS) as unknown as Record<string, unknown>))
      .toEqual(expectedFundingDeclarationCount(expectedPlainOutcomeWording(expectedLeadSearchWording(saved[name])), name));
    replayExplorer(call, SAVED_OPTIONS);
    replayExplorer(call, { ...SAVED_OPTIONS, closingComparison: true });
  });

  it("replays the saved result with its original disclosure when the preview field is absent", () => {
    const checked = fold(render(saved.audited), "What AskRigor checked");
    expect(checked.textContent).toContain("What AskRigor read:");
    expect(checked.all("button")).toEqual([]);
  });

  it("shows the file declaration after the independent receipt reading, in both panel forms", () => {
    const file = { source: AUDITED, name: "Invented study", depth: "partial_text" as const,
      registered_title: "Invented published title", shown: false as const };
    const result = { ...saved.audited, user_file_readings: [file] };
    const plain = fold(render(result), "What AskRigor checked").textContent;
    expect(plain).toContain("What AskRigor read:");
    expect(plain).toContain("Part of the text read in this chat from your file");
    expect(plain).toContain(file.registered_title);
    expect(plain.indexOf("What AskRigor read:")).toBeLessThan(plain.indexOf("from your file"));
    const evidence_explorer = evidenceExplorerPanel([{ id: AUDITED, name: file.name, reading: "full_text_audited",
      declarations: ["full_text_audited"], unseenReadings: [], userFiles: [file], matches: [], ambiguous: false }]);
    const explored = fold(render({ ...result, evidence_explorer }), "What AskRigor checked").textContent;
    expect(explored).toContain("from your file");
    expect(explored).toContain(file.registered_title);
    expect(explored.indexOf("methods audited by AskRigor")).toBeLessThan(explored.indexOf("from your file"));
    const pending = render({ ...result, status: "not_ready", next_steps: ["An unrelated open check."] }).textContent;
    expect(pending).toContain("from your file");
    expect(pending).toContain(file.registered_title);
    expect(pending.indexOf("What AskRigor read:")).toBeLessThan(pending.indexOf("from your file"));

  });

  it("replays Atlas reuse with current full-text reads for key and linked studies", () => {
    const atlasOnly = "10.1000/atlas-only";
    const page = "https://askrigor.com/atlas/findings/P-1001";
    const quote = `[The Atlas finding](${page}) agrees.`;
    const seed = comparisonCall(["full"], undefined);
    const hashes = [FULL, AUDITED, atlasOnly].map((value) => atlasSourceDigest({ scheme: "doi", value }));
    const atlas = issueResearchReceipt("atlas_lookup", {
      words: ["synthetic"], target: researchTargetDigest(TARGET), origin: "https://askrigor.com",
      found: [`P-1001|F-1001|c|${hashes.join(".")}`],
    }, SAVED_OPTIONS);
    const call = {
      ...seed,
      receipts: [RECEIPTS.full, RECEIPTS.audited, atlas],
      atlas_reuse: [{ number: "P-1001", relation: "confirms", answer_quote: quote, page_url: page }],
      answer_draft: `${seed.answer_draft}\n\n${quote}\n\n[Linked trial](https://doi.org/${AUDITED}). ` +
        `[Atlas-only cohort](https://doi.org/${atlasOnly}).`,
    };
    const { evidence_explorer, ...rest } = replayExplorer(call, SAVED_OPTIONS);
    expect(rest.status).toBe("ready_with_limits");
    expect(evidence_explorer?.rows).toEqual([
      { name: `"Full-text cohort" (${FULL})`, depth: "full_text", recorded: "full text read, not audited", reported: ["full text read, not audited"], quotes: [] },
      { name: `"Linked trial" (${AUDITED})`, depth: "full_text", recorded: "full text read, methods audited by AskRigor", reported: [], quotes: [] },
      { name: `"Atlas-only cohort" (${atlasOnly})`, depth: "other", recorded: "from a checked Atlas finding", reported: [], quotes: [] },
    ]);
    const checked = fold(render(JSON.parse(JSON.stringify({ ...rest, evidence_explorer }))), "What AskRigor checked");
    expect(checked.all("button").map(({ textContent }) => textContent))
      .toEqual(["All (3)", "Full text (2)", "Abstract only (0)", "Other (1)"]);
  });

  it("replays two citations to one receipt-linked study with both declarations and quote locations", () => {
    const seed = comparisonCall(["abstract"], undefined);
    const metadata = "The database record was read.";
    const call = {
      ...seed,
      receipts: [RECEIPTS.abstract],
      key_sources: [...seed.key_sources as FinalizeResearchInput["key_sources"], {
        id: ABSTRACT_DOI, status: "lead_only", funding: "lesser_tie" as const, read_depth: "metadata_only", answer_marker: "DOI citation",
      }],
      answer_draft: `${seed.answer_draft}\n\n[DOI citation](https://doi.org/${ABSTRACT_DOI}). ${metadata}`,
      later_inputs: { ...(seed.later_inputs as object), source_reading: [
        { source: ABSTRACT_PMID, reading: "abstract_only", quote: "was read as an abstract" },
        { source: ABSTRACT_DOI, reading: "metadata_only", quote: metadata },
      ], source_lines: [ABSTRACT_PMID, ABSTRACT_DOI].map((source) => ({ ...LINE, source })) },
    };
    const result = replayExplorer(call, {
      ...SAVED_OPTIONS,
      sourceLineLookups: [
        { source: ABSTRACT_PMID, sentence: "found", sentence_section: "Results", conclusion: "not_found", text: "abstract" },
        { source: ABSTRACT_DOI, sentence: "not_found", conclusion: "found", conclusion_section: "Conclusion", text: "abstract" },
      ],
    });
    expect(result.status, result.next_steps.join("\n")).toBe("ready_with_limits");
    expect(result.evidence_explorer?.rows).toEqual([
      { name: `"Abstract study" (${ABSTRACT_PMID})`, depth: "abstract_only", recorded: "abstract only, not audited",
        reported: ["abstract only, not audited", "only its title and record read, not audited"], quotes: [
          "Source line 1: Sentence found in the source’s abstract (Results).",
          "Source line 2: Conclusion found in the source’s abstract (Conclusion).",
        ] },
    ]);
    const checked = fold(render(JSON.parse(JSON.stringify(result))), "What AskRigor checked");
    expect(checked.all("button").map(({ textContent }) => textContent))
      .toEqual(["All (1)", "Full text (0)", "Abstract only (1)", "Other (0)"]);
  });

  it("keeps papers that signed the same landing page separate, with their own readings and quotes", () => {
    const shared = "https://journal.example/issue/1";
    const seed = comparisonCall(["audited", "abstract"], undefined);
    const call = {
      ...seed,
      receipts: [
        issueResearchReceipt("study_audit", { doi: AUDITED, url: shared, handle: HANDLE_AUDITED }, SAVED_OPTIONS),
        issueResearchReceipt("pubmed_record", {
          doi: ABSTRACT_DOI, pmid: ABSTRACT_PMID, abs: "1", url: shared,
        }, SAVED_OPTIONS),
        issueResearchReceipt("full_text_lead", { doi: AUDITED, pmid: ABSTRACT_PMID, state: "ABSTRACT_ONLY" }, SAVED_OPTIONS),
      ],
      answer_draft: `${seed.answer_draft}\n\n[Shared landing page](${shared}/?utm_source=journal).`,
      later_inputs: { ...(seed.later_inputs as object), source_lines: [LINE, { ...LINE, source: ABSTRACT_PMID }] },
    };
    const options = SAVED_OPTIONS;
    const initial = finalizeResearchUnwrapped(call, options);
    replayExplorer(call, options);
    expect(sourceLineRequestsOf(initial)).toEqual([
      { line: 0, keySource: true, handles: [HANDLE_AUDITED], pmids: [ABSTRACT_PMID] },
      { line: 1, keySource: true, handles: [HANDLE_AUDITED], pmids: [ABSTRACT_PMID] },
    ]);
    const result = replayExplorer(call, { ...options, sourceLineLookups: [
      { source: LINE.source, sentence: "found", conclusion: "not_found", text: "full_text", sentence_section: "Results" },
      { source: ABSTRACT_PMID, sentence: "found", conclusion: "not_found", text: "abstract", sentence_section: "Methods" },
    ] });
    expect(result.status, result.next_steps.join("\n")).toBe("ready_with_limits");
    expect(result.evidence_explorer?.rows).toEqual([
      { name: `"Audited trial" (${AUDITED})`, depth: "full_text", ambiguous: true,
        recorded: "full text read, methods audited by AskRigor", reported: ["full text read, methods audited by AskRigor"],
        quotes: ["Source line 1: Sentence found in the source’s full text (Results)."] },
      { name: `"Abstract study" (${ABSTRACT_PMID})`, depth: "abstract_only", ambiguous: true,
        recorded: "abstract only, not audited", reported: ["abstract only, not audited"],
        quotes: ["Source line 2: Sentence found in the source’s abstract (Methods)."] },
    ]);
    const explorer = fold(render(result), "What AskRigor checked").all("section")[0]!;
    expect(explorer.all("button").map(({ textContent }) => textContent))
      .toEqual(["All (2)", "Full text (1)", "Abstract only (1)", "Other (0)"]);
    const summaries = explorer.all("summary").map(({ textContent }) => textContent);
    expect(summaries).toEqual([
      `"Audited trial" (${AUDITED}) · Full text · Ambiguous landing page`,
      `"Abstract study" (${ABSTRACT_PMID}) · Abstract only · Ambiguous landing page`,
    ]);
    for (const summary of summaries) expect(result.evidence_explorer!.plain_text).toContain(summary);
  });

  it("uses a signed Europe PMC record to group DOI and PMID citations and attach a PMID match to the DOI row", () => {
    const abstract = issueResearchReceipt("pubmed_record", { pmid: ABSTRACT_PMID, abs: "1", t: 2_100 }, SAVED_OPTIONS);
    const search = issueResearchReceipt("literature_search", {
      src: "europepmc", ids: [ABSTRACT_DOI, ABSTRACT_PMID], rg: ["0.1"], ret: "1", t: 2_000,
    }, SAVED_OPTIONS);
    const seed = comparisonCall(["abstract"], undefined);
    const doiLink = `[DOI citation](https://doi.org/${ABSTRACT_DOI}).`;
    const call = {
      ...seed,
      receipts: [abstract, search],
      key_sources: [...seed.key_sources as FinalizeResearchInput["key_sources"], {
        id: ABSTRACT_DOI, status: "lead_only", funding: "lesser_tie" as const, read_depth: "found_in_search", answer_marker: "DOI citation",
      }],
      answer_draft: `${seed.answer_draft}\n\n${doiLink} The search listed it.`,
      later_inputs: { ...(seed.later_inputs as object), source_reading: [
        { source: ABSTRACT_PMID, reading: "abstract_only", quote: "was read as an abstract" },
        { source: ABSTRACT_DOI, reading: "found_in_search", quote: "The search listed it." },
      ] },
    };
    const options = SAVED_OPTIONS;
    const grouped = replayExplorer(call, options);
    expect(grouped.status, grouped.next_steps.join("\n")).toBe("ready_with_limits");
    expect(grouped.evidence_explorer?.rows).toEqual([
      { name: `"Abstract study" (${ABSTRACT_PMID})`, depth: "abstract_only", recorded: "abstract only, not audited",
        reported: ["abstract only, not audited", "only a search result"], quotes: [] },
    ]);
    const linkedSeed = comparisonCall([], undefined);
    const linked = replayExplorer({ ...linkedSeed,
      receipts: [RECEIPTS.plain, abstract, search],
      answer_draft: `${linkedSeed.answer_draft}\n\n${doiLink}`,
      later_inputs: { plain_answer_comparison: [
        { claim: CLAIMS[0], outcome: "qualified", answer_quote: QUOTES.uncommon, sources: [ABSTRACT_PMID],
          source_sentence: ABSTRACT_SENTENCE },
        { claim: CLAIMS[1], outcome: "not_checked" },
      ] },
    }, { ...options, closingComparison: true,
      comparisonSentenceLookups: [{ entry: 0, outcome: "found", source: ABSTRACT_PMID, text: "abstract", section: "Results" }],
    });
    expect(linked.status, linked.next_steps.join("\n")).toBe("ready_with_limits");
    expect(linked.plain_answer_note).toContain(ABSTRACT_SENTENCE);
    expect(linked.evidence_explorer?.rows).toEqual([
      { name: `"DOI citation" (${ABSTRACT_DOI})`, depth: "abstract_only", recorded: "abstract only, not audited", reported: [],
        quotes: ["Claim 0 · Closing comparison sentence found in the source’s abstract (Results)."] },
    ]);
  });

  it("replays a saved closing-comparison sentence match in the study’s explorer row", () => {
    const { call } = OFF_CASES.find(({ name }) => name === "sentence in later_inputs")!;
    const result = replayExplorer(call, { ...SAVED_OPTIONS, closingComparison: true,
      comparisonSentenceLookups: [{ entry: 0, outcome: "found", source: AUDITED, text: "full_text", section: "Results" }],
    });
    expect(result.status, result.next_steps.join("\n")).toBe("ready_with_limits");
    expect(result.plain_answer_note).toContain(AUDITED_SENTENCE);
    const location = "Claim 0 · Closing comparison sentence found in the source’s full text (Results).";
    expect(result.evidence_explorer?.rows).toEqual([
      { name: `"Audited trial" (${AUDITED})`, depth: "full_text", recorded: "full text read, methods audited by AskRigor",
        reported: ["full text read, methods audited by AskRigor"], quotes: [location] },
    ]);
    const checked = fold(render(JSON.parse(JSON.stringify(result))), "What AskRigor checked");
    expect(fold(checked.all("section")[0]!, '"Audited trial"').textContent).toContain(location);
    expect(result.evidence_explorer!.plain_text).toContain(location);
    expect(result.evidence_explorer!.plain_text).not.toContain(AUDITED_SENTENCE);
  });

  it("labels each closing-comparison match by registered claim number even when the note reverses the order", () => {
    const receipt = verifyResearchReceipt(RECEIPTS.plain, SAVED_OPTIONS);
    if (!receipt.ok) throw new Error("Could not read the synthetic registration receipt");
    const plain = issueResearchReceipt("plain_answer", { ...receipt.claims, first: "1" }, SAVED_OPTIONS);
    const seed = comparisonCall(["audited"], undefined);
    const call = {
      ...seed, receipts: [plain, RECEIPTS.audited],
      later_inputs: { ...(seed.later_inputs as object), plain_answer_comparison: [
        { claim: CLAIMS[0], outcome: "confirmed", answer_quote: QUOTES.slower, sources: [AUDITED], source_sentence: SENTENCE },
        { claim: CLAIMS[1], outcome: "corrected", answer_quote: QUOTES.daily, sources: [AUDITED], source_sentence: CONCLUSION },
      ] },
    };
    const options = { ...SAVED_OPTIONS, closingComparison: true, comparisonSentenceLookups: [
      { entry: 0, outcome: "found", source: AUDITED, text: "full_text", section: "Results" },
      { entry: 1, outcome: "found", source: AUDITED, text: "full_text", section: "Methods" },
    ] } as const;
    const result = replayExplorer(call, options);
    expect(result.status, result.next_steps.join("\n")).toBe("ready_with_limits");
    const root = render(result);
    const note = fold(root, "How the checked draft differs from a quick answer").textContent;
    const methods = `In the study's full text, AskRigor found: “${CONCLUSION}”`;
    const results = `In the study's full text, AskRigor found: “${SENTENCE}”`;
    expect(note).toContain(methods);
    expect(note).toContain(results);
    expect(note.indexOf(methods)).toBeLessThan(note.indexOf(results));
    const row = fold(fold(root, "What AskRigor checked").all("section")[0]!, '"Audited trial"');
    const locations = [
      "Claim 1 · Closing comparison sentence found in the source’s full text (Results).",
      "Claim 2 · Closing comparison sentence found in the source’s full text (Methods).",
    ];
    expect(row.all("p").map(({ textContent }) => textContent).slice(2)).toEqual(locations);
    expect(result.evidence_explorer!.rows[0]!.quotes).toEqual(locations);
    for (const location of locations) expect(result.evidence_explorer!.plain_text).toContain(location);
  });

  it("groups locations by the same source-line numbers shown beside the checked quotes", () => {
    const seed = comparisonCall(["audited"], undefined);
    const call = {
      ...seed, receipts: [RECEIPTS.audited],
      later_inputs: { ...(seed.later_inputs as object), source_lines: [LINE,
        { ...LINE, sentence: "No participants were seen after follow-up.", conclusion: "The later effect was unknown." },
        { ...LINE, sentence: "Participants completed a second survey.", conclusion: "The estimate remains uncertain." },
      ] },
    };
    const options = { ...SAVED_OPTIONS, sourceLineLookups: [
      { source: LINE.source, sentence: "found", sentence_section: "Results", conclusion: "found",
        conclusion_section: "Discussion", text: "full_text" },
      { source: LINE.source, sentence: "not_found", conclusion: "not_found", text: "full_text" },
      { source: LINE.source, sentence: "found", sentence_section: "Table 2", conclusion: "found",
        conclusion_section: "Limitations", text: "full_text" },
    ] } as const;
    const result = replayExplorer(call, options);
    expect(result.status, result.next_steps.join("\n")).toBe("ready_with_limits");
    const locations = [
      "Source line 1: Sentence found in the source’s full text (Results). Conclusion found in the source’s full text (Discussion).",
      "Source line 3: Sentence found in the source’s full text (Table 2). Conclusion found in the source’s full text (Limitations).",
    ];
    expect(result.evidence_explorer!.rows[0]!.quotes).toEqual(locations);
    const checked = fold(render(JSON.parse(JSON.stringify(result))), "What AskRigor checked");
    const row = fold(checked.all("section")[0]!, '"Audited trial"');
    expect(row.all("p").map(({ textContent }) => textContent).slice(2)).toEqual(locations);
    expect(checked.all("li").map(({ textContent }) => textContent).filter((text) => text.startsWith("Source line ")))
      .toEqual([1, 2, 3].map((number) => expect.stringMatching(new RegExp(`^Source line ${number} · Audited trial:`))));
    const fallback = result.evidence_explorer!.plain_text;
    for (const location of locations) expect(fallback).toContain(location);
    expect(render(finalizeResearchUnwrapped(call, options)).textContent).not.toContain("Source line 1 ·");
  });

  it("replays a mixed result with independent receipt and AI readings, quote locations and working filters", () => {
    const seed = comparisonCall(["audited", "abstract"], undefined);
    const call = { ...seed,
      answer_draft: `${seed.answer_draft}\n\n${REPORT}\n\n${SENTENCE} ${CONCLUSION}\n\n` +
        `[Linked only](https://doi.org/10.1000/linked-only) (${OWN_SEARCH_RESULT})`,
      // W55 point 5 (owner answer 493 1c): the study no receipt ties has unseen by AskRigor of it.
      later_inputs: { ...(seed.later_inputs as object), source_lines: [LINE, unrelated], source_reading: [
        { source: AUDITED, reading: "abstract_only", quote: REPORT },
        { source: "39000001", reading: "abstract_only", quote: "was read as an abstract" },
        { source: "https://doi.org/10.1000/linked-only", reading: "own_search_result", quote: OWN_SEARCH_RESULT },
      ] },
    };
    const options = { secret: SAVED_OPTIONS.secret, now: SAVED_OPTIONS.now, sourceLineLookups: [
      { source: LINE.source, sentence: "found", sentence_section: "Results <b>table</b>", conclusion: "not_found", text: "full_text" },
      { source: unrelated.source, sentence: "not_checked", conclusion: "not_checked", reason: "not_a_key_source" },
    ] } as const;
    const { evidence_explorer, ...rest } = replayExplorer(call, options);
    expect(rest.status).toBe("ready_with_limits");
    expect(evidence_explorer?.rows).toEqual([
      { name: `"Audited trial" (${AUDITED})`, depth: "full_text", recorded: "full text read, methods audited by AskRigor",
        reported: ["abstract only, not audited"], quotes: ["Source line 1: Sentence found in the source’s full text (Results <b>table</b>)."] },
      { name: '"Abstract study" (39000001)', depth: "abstract_only", recorded: "abstract only, not audited", reported: ["abstract only, not audited"], quotes: [] },
      { name: '"Linked only" (10.1000/linked-only)', depth: "other", recorded: "not looked up by AskRigor", reported: [], quotes: [] },
    ]);

    // The harness reads serialized result data the same way it reads a previously saved result.
    const root = render(JSON.parse(JSON.stringify({ ...rest, evidence_explorer })));
    const checked = fold(root, "What AskRigor checked");
    const explorer = checked.all("section")[0]!;
    const buttons = explorer.all("button");
    expect(buttons.map(({ textContent }) => textContent))
      .toEqual(["All (3)", "Full text (1)", "Abstract only (1)", "Other (1)"]);
    const visible = () => explorer.all("details").filter((entry) => !entry.hidden);
    expect(visible()).toHaveLength(3);
    for (const [index, text] of ["Audited trial", "Abstract study", "Linked only"].entries()) {
      buttons[index + 1]!.click();
      expect(buttons.map((button) => button.getAttribute("aria-pressed")))
        .toEqual(buttons.map((_, which) => String(which === index + 1)));
      expect(visible()).toHaveLength(1);
      expect(visible()[0]!.all("summary")[0]!.textContent).toContain(text);
    }
    buttons[0]!.click();
    const detail = fold(explorer, '"Audited trial"');
    expect(detail.all("p").map(({ textContent }) => textContent)).toEqual([
      "AskRigor recorded: full text read, methods audited by AskRigor", "AI reported: abstract only, not audited",
      "Source line 1: Sentence found in the source’s full text (Results <b>table</b>).",
    ]);
    expect(root.all("b")).toEqual([]);
    expect(checked.textContent).toContain("NOT found");
    const fallback = evidence_explorer!.plain_text;
    for (const { textContent } of [...buttons, ...explorer.all("summary"), ...detail.all("p")]) {
      expect(fallback).toContain(textContent);
    }
    expect(fallback).not.toContain(SENTENCE);
    expect(fallback).not.toContain(REPORT);
  });

  it("shows zero counts and an empty state, and omits the preview for a check that has not passed", () => {
    const checked = fold(render({ status: "ready", evidence_explorer: { rows: [] } }), "What AskRigor checked");
    expect(checked.all("button").map(({ textContent }) => textContent))
      .toEqual(["All (0)", "Full text (0)", "Abstract only (0)", "Other (0)"]);
    const empty = checked.all("p").find((entry) => entry.getAttribute("role") === "status")!;
    expect(empty.textContent).toBe("No sources in this view.");
    checked.all("button")[1]!.click();
    expect(empty.hidden).toBe(false);
    expect(render({ status: "not_ready", evidence_explorer: { rows: [] } }).all("section")).toEqual([]);
  });

  it("does not add a linked paper the final check did not list", () => {
    const shared = "https://example.org/journal/landing";
    const seed = comparisonCall(["audited"], undefined);
    const call = { ...seed,
      receipts: [
        issueResearchReceipt("study_audit", { doi: AUDITED, url: shared, handle: HANDLE_AUDITED }, SAVED_OPTIONS),
        issueResearchReceipt("pubmed_record", { doi: ABSTRACT_DOI, pmid: ABSTRACT_PMID, url: shared, abs: "1" },
          SAVED_OPTIONS),
      ],
      answer_draft: `${seed.answer_draft}\n\n[Second paper](https://doi.org/${ABSTRACT_DOI}).`,
    };
    const result = replayExplorer(call, SAVED_OPTIONS);
    expect(result.status).toBe("ready_with_limits");
    expect(result.linked_reading).toBeUndefined();
    expect(result.evidence_explorer?.rows).toMatchObject([
      { name: `"Audited trial" (${AUDITED})`, depth: "full_text", ambiguous: true },
    ]);
  });

  it("includes a paper whose verified full-text match appears only in the closing comparison", () => {
    const seed = comparisonCall([], undefined);
    const call = { ...seed, receipts: [RECEIPTS.plain, RECEIPTS.audited],
      later_inputs: { plain_answer_comparison: [
        { claim: CLAIMS[0], outcome: "confirmed", answer_quote: QUOTES.slower, sources: [AUDITED],
          source_sentence: AUDITED_SENTENCE },
        { claim: CLAIMS[1], outcome: "not_checked" },
      ] },
    };
    const result = replayExplorer(call, { ...SAVED_OPTIONS, closingComparison: true,
      comparisonSentenceLookups: [{ entry: 0, outcome: "found", source: AUDITED, text: "full_text", section: "Results" }],
    });
    expect(result.status).toBe("ready_with_limits");
    expect(result.plain_answer_note).toContain(`In the study's full text, AskRigor found: “${AUDITED_SENTENCE}”`);
    expect(result.evidence_explorer?.rows).toEqual([
      { name: AUDITED, depth: "full_text", recorded: "full text read, methods audited by AskRigor", reported: [],
        quotes: ["Claim 0 · Closing comparison sentence found in the source’s full text (Results)."] },
    ]);
  });

  it("preserves main’s distinct lookup inputs for a search-only alias", () => {
    const pmid = "39000002";
    const search = issueResearchReceipt("literature_search", {
      src: "europepmc", ids: [AUDITED, pmid], rg: ["0.1"], ret: "1", t: 2_100,
    }, SAVED_OPTIONS);
    const pubmed = issueResearchReceipt("pubmed_record", { pmid, abs: "1", t: 2_200 }, SAVED_OPTIONS);
    const seed = comparisonCall(["audited"], undefined);
    const call = {
      ...seed, receipts: [RECEIPTS.plain, RECEIPTS.audited, search],
      later_inputs: { ...(seed.later_inputs as object), plain_answer_comparison: [
        { claim: CLAIMS[0], outcome: "confirmed", answer_quote: QUOTES.slower, sources: [pmid],
          source_sentence: AUDITED_SENTENCE },
        { claim: CLAIMS[1], outcome: "not_checked" },
      ] },
    };
    const options = { ...SAVED_OPTIONS, closingComparison: true };
    const aliasOnly = replayExplorer(call, options);
    expect(aliasOnly.status).toBe("ready_with_limits");
    expect(aliasOnly.plain_answer_note).toContain("did not show what backs");
    expect(aliasOnly.evidence_explorer?.rows[0]?.quotes).toEqual([]);
    const withLine = { ...call, receipts: [...call.receipts, pubmed],
      later_inputs: { ...call.later_inputs, source_lines: [LINE] } };
    const initial = finalizeResearchUnwrapped(withLine, options);
    expect(sourceLineRequestsOf(initial)).toEqual([
      { line: 0, keySource: true, handles: [HANDLE_AUDITED], pmids: [] },
    ]);
    expect(comparisonSentenceRequestsOf(initial)).toEqual([{
      entry: 0, sentence: AUDITED_SENTENCE, papers: [{ source: pmid, handles: [], pmids: [pmid] }],
    }]);
    replayExplorer(withLine, options);
  });
});

describe("evidence explorer switch and text fallback", () => {
  const replayVersions = { hrp: "20.0.1", universal: "20.0.2", build: "unknown" };
  const materialIdentityGuidance = "For a later answer, use later_inputs.material_identity for relevant results, with entries " +
    "{quote, species_or_product, variety_or_isolate, batch, sample, assay, below_detection, detection_limit, " +
    "numerical_comparison}; use null for an inapplicable variety_or_isolate and matched, unmatched, or " +
    "unverified for numerical_comparison.";
  const textualAbsencesGuidance = "For a later answer, use later_inputs.textual_absences for exact wording, with entries " +
    "{quote, corpus, terms, coverage_limits, documents}; each document has {identifier, edition, receipt} " +
    "(edition when known), and its full-text receipt also goes in receipts.";

  function decemberLessonGuidance(result: CallToolResult, fromBase = false): string[] {
    const check = result.structuredContent;
    const passing = check?.status === "ready" || check?.status === "ready_with_limits";
    const provenance = "Run provenance. " + (passing
      ? `HRP ${replayVersions.hrp}, Universal ${replayVersions.universal}, server build unavailable. ` +
        "The surface did not provide a model or a reasoning setting. " +
        "Show the protocol versions, server build, runner version when used, and model and reasoning setting when the surface reports them. " +
        "Distinguish details the surface did not provide from those it provided and AskRigor did not accept. "
      : "") + "For a later answer, send the published reported_model at the top level and use " +
      "later_inputs.reported_execution with {runner_used, runner_version, reasoning} when the surface provides those details." +
      (passing && check?.plain_answer_note !== undefined ? (fromBase && !baseHasShortComparison ? " Keep these details with the saved comparison too."
        : " Keep these details if saving the full comparison.") : "");
    return [materialIdentityGuidance, textualAbsencesGuidance, provenance];
  }

  function oldComparisonHeading(result: CallToolResult) {
    return `Near the end of the answer, before ${result.structuredContent?.saved_line === undefined ? "" : "the saved line and "}the ` +
      "check line, give this note comparing the answer with the plain answer registered before research, its " +
      "quotations exactly as they are and its other words in the answer's language when the answer is not in English: ";
  }
  function withOldComparisonText(result: CallToolResult, text: string) {
    const note = result.structuredContent?.plain_answer_note;
    if (note === undefined) return text;
    const guidance = (result.structuredContent?.ai_guidance as string[]).filter(line => line.includes("`plain_answer_note`"));
    expect(guidance).toHaveLength(1);
    const replacement = `\n${guidance[0]}\n${note}`;
    expect(text).toContain(replacement);
    return text.replace(replacement, `\n${oldComparisonHeading(result)}${note}`);
  }

  // Apply W36's two summary edits and the explicitly reviewed missing-state wording only to the expected base text.
  // A stacked base may be the older W38 wording or the intermediate #587 wording, not yet the F4 fix.
  // The actual response, the state that follows the wording and all provider inputs must still match.
  function withExpectedGuidance(result: CallToolResult): CallToolResult {
    const first = result.content[0];
    if (first?.type !== "text") return result;
    const lines = first.text.split("\n");
    const closing = lines.indexOf(CLOSING_QUESTIONS_GUIDANCE);
    const expected = baseFundingGuidance === undefined
      ? CHECK_FIT_GUIDANCE.replace("The seven checks that can stop an answer still apply.", "The six checks that can stop an answer still apply.")
      : CHECK_FIT_GUIDANCE;
    if (closing >= 0 && lines[closing + 1] !== expected) lines.splice(closing + 1, 0, expected);
    // W382 adds a single express exception for a funding-only sentence.
    // Compare against the exact reviewed old wording; every other byte remains.
    const beforeFundingException = FIRST_PASS_GUIDANCE.replace(" (one added sentence on study funding needs no check)", "");
    const previousFirstPass = beforeFundingException.replace(
      "), to add the closing questions this result asks for, or to add the sentence and report offer on a step or rule that did not fit the question;",
      ") or to add the closing questions this result asks for;",
    );
    const pass = lines.findIndex(line => line === previousFirstPass || line === beforeFundingException);
    if (pass >= 0) lines[pass] = FIRST_PASS_GUIDANCE;
    const oldHint = "This call passed no carried_state. If an earlier final check in this conversation returned " +
      "carry_forward, pass that value as carried_state in this turn's next finalize_research call, so what " +
      "it carried still holds; otherwise pass this one, in this turn or a later one: ";
    const updatedHint = "This call passed no carried_state. If an earlier final check in this conversation returned " +
      "carry_forward, pass the latest verified value as carried_state on the next permitted " +
      "finalize_research call, in this turn or a later one. An AI in the same signed-in chat uses the " +
      "state returned in this chat, never from another. A client carrying state between requests must verify " +
      "the signed-in account and conversation match. If that provenance is uncertain, keep the last " +
      "verified state and report that continuity could not be verified. " +
      "If no earlier final check in this conversation returned carry_forward, use the carry_forward value returned here.\ncarry_forward: ";
    const missing = lines.findIndex(line => line.startsWith(oldHint + "cs2~"));
    if (missing >= 0) lines[missing] = updatedHint + lines[missing]!.slice(oldHint.length);
    return { ...result, content: [{ ...first, text: lines.join("\n") }, ...result.content.slice(1)] };
  }

  // W101 puts the existing required corrections in the ordinary first text block. Construct the exact expected
  // addition from the *base's* structured next_steps; compare every other byte and provider call as before.
  // The off/on comparison below remains completely unmodified.
  function withRequiredNextStepGuidance(result: CallToolResult): CallToolResult {
    const first = result.content[0];
    const check = result.structuredContent as FinalizeResearchOutput | undefined;
    if (first?.type !== "text" || !first.text.startsWith("Research finalization: not_ready;") ||
        check?.status !== "not_ready" || check.full_research_next !== undefined || check.next_steps.length === 0)
      return result;
    const lines = first.text.split("\n");
    const heading = "Required next steps (fix these before checking again):";
    const expected = [heading, ...check.next_steps.map((step) => `- ${step}`)];
    if (lines[1] === heading) {
      expect(lines.slice(1, 1 + expected.length)).toEqual(expected);
      return result;
    }
    lines.splice(1, 0, ...expected);
    return { ...result, content: [{ ...first, text: lines.join("\n") }, ...result.content.slice(1)] };
  }

  // Owner approval 23 Dec: adjust only the base result's old closing instruction and check_line field, including
  // the text-only transport's exact JSON copy. Do not rewrite the submitted draft or any saved evaluation record.
  function withCheckedDraftWording(result: CallToolResult): CallToolResult {
    const check = result.structuredContent;
    const oldLine = check?.check_line;
    if (typeof oldLine !== "string") return result;
    const oldStart = check?.status === "ready" ? "Checked with AskRigor's final check."
      : check?.status === "ready_with_limits" ? "Checked with AskRigor's final check, with the limits it found." : undefined;
    if (oldStart === undefined || !oldLine.startsWith(oldStart)) return result;
    const newStart = check?.status === "ready" ? "AskRigor checked a draft of this answer."
      : "AskRigor checked a draft of this answer, with the limits it found.";
    const line = newStart + oldLine.slice(oldStart.length).replace(
      " Its rule checks ran on AskRigor's server; the app that ran this research made the check's AI readings.",
      " The rule checks ran on AskRigor's server; the app that ran this research made the check's AI readings.");
    const structured = { ...check, check_line: line };
    const instruction = "End the answer with this line, as written (in the answer's language when the answer is not in English): ";
    return { ...result, structuredContent: structured, content: result.content.map((block) => {
      if (block.type !== "text") return block;
      if (block.text === JSON.stringify(check)) return { ...block, text: JSON.stringify(structured) };
      if (block.text === JSON.stringify(withoutGuidanceField(check!))) return { ...block, text: JSON.stringify(withoutGuidanceField(structured)) };
      return { ...block, text: block.text.split("\n").map((text) => text === instruction + oldLine
        ? instruction + line : text).join("\n") };
    }) };
  }

  function withoutPanel(result: CallToolResult, field = "evidence_explorer"): CallToolResult {
    const { [field]: _panel, ...check } = result.structuredContent ?? {};
    const structuredText = JSON.stringify(withoutGuidanceField(result.structuredContent ?? {}));
    return { ...result, structuredContent: check, content: result.content.map((block) =>
      block.type === "text" && block.text === structuredText ? { ...block, text: JSON.stringify(withoutGuidanceField(check)) } : block) };
  }

  // W55 (owner answer 493) changes the final check's result on purpose in four places that main's code doesn't have
  // yet: the check's description gains a clause on links and source markers AskRigor has no record of; the sentence on
  // HRP StudyReadDepthDisclosure is reworded and ends with the bracket's form; the result gains own_reading; and the
  // reading words named up front gain ", not audited" where AskRigor read some of a source and audited none of it.
  // compareSwitch puts the four aside in main's result and in this run's alike, so any other difference still fails,
  // and requires this run to hold each one: each new wording wherever main's result has the wording it replaces, and
  // own_reading whenever the draft links a source.
  const W55_OWN_RECORD_CLAUSE = ", and, marked \"unseen by AskRigor\", the same for each link or source marker AskRigor has " +
    "no record of";
  const MAIN_STUDY_READING_DISCLOSURE = "HRP StudyReadDepthDisclosure requires, beside each claim a study supports, " +
    "what was read of that study, and, for each key study, who paid for it (or that the paper doesn't say), so these " +
    "are not among the limits the answer may choose to leave out.";
  /** Each wording W55 changed, as [this run's, main's]. */
  const W55_WORDINGS: readonly (readonly [string, string])[] = [
    [FINAL_CHECK_RUNTIME_DESCRIPTION, FINAL_CHECK_RUNTIME_DESCRIPTION.replace(W55_OWN_RECORD_CLAUSE, "")],
    [STUDY_READING_DISCLOSURE, MAIN_STUDY_READING_DISCLOSURE],
    ...ANSWER_READINGS
      .filter((reading) => reading !== "other_tool" && bracketWords(reading) !== ANSWER_READING_LABELS[reading])
      .map((reading) =>
        [`"${bracketWords(reading)}" (${reading})`, `"${ANSWER_READING_LABELS[reading]}" (${reading})`] as const),
  ];
  /** A text as the wire result holds it: escaped once in a text block or structuredContent, twice in the text block
   * that holds structuredContent as JSON. */
  const escaped = (text: string, times: number): string => times === 0 ? text
    : escaped(JSON.stringify(text).slice(1, -1), times - 1);
  const occurrences = (wire: string, text: string) => [...new Set([escaped(text, 2), escaped(text, 1)])]
    .reduce((count, form) => count + wire.split(form).length - 1, 0);
  // Put the intentionally added seventh check aside when comparing with a base from before funding.
  // Use the same transformation for W55's exact wording pairs; the full runtime description changed in both
  // lanes, so its funding-normalized form must be matched before removing the older W55 difference.
  const withBaseFundingWordings = (text: string, countWords?: readonly [current: string, previous: string]): string => {
    // W263 changes only these two source-line introductions and the last sentence of the refresh hint.
    // Use the archived producer's actual wording, not its commit name. Every remaining byte is compared.
    if (baseUsesUnscopedSourceLines) text = text
      .replaceAll("A key claim that rests on a key study can carry a source line:", "A key claim can carry a source line:")
      .replaceAll("A key claim that rests on a key study can use optional later_inputs.source_lines;", "A key claim can use optional later_inputs.source_lines;");
    if (baseUsesOldRefreshHint) text = text.replaceAll("If it has the field, this step needs no refresh: give the field.",
      "If it has the field, its tool list is current: give the field, and say nothing to the user about refreshing.");
    if (baseFundingGuidance === undefined) return text.replaceAll("Only seven checks can return", "Only six checks can return")
      .replaceAll("the seven blocking checks", "the six blocking checks")
      .replaceAll("a pass covers the seven checks", "a pass covers the six checks")
      .replaceAll("The seven checks that can stop an answer still apply.", "The six checks that can stop an answer still apply.")
      .replaceAll(`); and key-study funding. ${FUNDING_INPUT_GUIDANCE} All other diagnostics`,
        "). All other diagnostics");
    // Once the archived base also uses this exact short pointer, keep the pointer
    // byte-for-byte on both sides of the wire comparison. Only expand it when
    // comparing to an older producer that does not yet have it.
    let wire = (baseHasSameFundingPassPointer ? text : text.replaceAll(FUNDING_PASS_POINTER, FUNDING_INPUT_GUIDANCE))
      .replaceAll(FUNDING_INPUT_GUIDANCE, baseFundingGuidance);
    // W187: only the exact sentence computed from the fixture's three counts may change.
    // Match its summary line, structured field, and field inside the JSON text separately.
    // A different count, an extra occurrence or a different suffix is not normalized.
    if (countWords !== undefined) {
      const [current, previous] = countWords;
      const summary = (count: string) => escaped(`\n${count} (For the panel; no further check.)\n`, 1);
      const field = (count: string) => `"study_funding_count":${JSON.stringify(count)}`;
      for (const form of [summary, field, (count: string) => escaped(field(count), 1)]) {
        wire = wire.replace(form(current), form(previous));
      }
    }
    return wire;
  };
  const withMainWordings = (wire: string) => W55_WORDINGS.reduce((out, [draft, main]) =>
    [2, 1].reduce((text, times) => text.replaceAll(escaped(withBaseFundingWordings(draft), times),
      escaped(withBaseFundingWordings(main), times)), out), wire);

  // W53 changes only the singular and plural missing source_sentence notes on a first passing check.
  // Keep the exact old endings from the producer, and derive their replacement from the first-pass renderer.
  const MISSING_SENTENCE_WORDINGS = [
    sentenceMissingNote([0]).slice("plain_answer_comparison[0] ".length),
    sentenceMissingNote([0, 1]).slice("plain_answer_comparison[0] and plain_answer_comparison[1] ".length),
  ].map((old) => [repeatPassNote(old, "input", "first"), old] as const);

  const passingResult = (result: CallToolResult) =>
    result.structuredContent?.status === "ready" || result.structuredContent?.status === "ready_with_limits";

  function withDeferredMissingSentenceNotes(result: CallToolResult): CallToolResult {
    const check = result.structuredContent;
    if (!passingResult(result) || !check || !Array.isArray(check.notes)) return result;
    const changes = new Map<string, string>();
    for (const note of check.notes) {
      if (typeof note !== "string" || !note.startsWith("plain_answer_comparison[")) continue;
      if (MISSING_SENTENCE_WORDINGS.some(([, old]) => note.endsWith(old))) {
        changes.set(note, repeatPassNote(note, "input", "first"));
      }
    }
    // A base that already has the new wording is left as it is.
    if (!changes.size) return result;
    const revised = { ...check, notes: check.notes.map((note) => changes.get(note) ?? note) };
    const heading = check.turn_already_passed === true ? REPEAT_PASS_NOTES_HEADING : PASSING_NOTES_HEADING;
    const noteBlock = (notes: unknown[]) => [heading, ...notes.map((note) => `- ${note}`)].join("\n");
    // Only the three copies of these exact notes change: the note list, its JSON text mirror, and the
    // notes section in the summary. Never replace an occurrence in a draft, another field, or provider input.
    return { ...result, structuredContent: revised, content: result.content.map((block, index) =>
      block.type !== "text" ? block
        : block.text === JSON.stringify(check) ? { ...block, text: JSON.stringify(revised) }
        : index === 0 ? { ...block, text: block.text.replace(noteBlock(check.notes as unknown[]), () => noteBlock(revised.notes)) }
        : block) };
  }

  it("only adjusts the older passing base's missing comparison sentence notes", () => {
    const oldNotes = [sentenceMissingNote([2]), sentenceMissingNote([0, 2, 3])];
    const unrelated = "Correct the count in the answer, and check the answer again.";
    const saved = (status: string, notes: string[]): CallToolResult => {
      const structuredContent = { status, notes: [...notes, unrelated], checked_answer: oldNotes[0],
        carried: { turn_notes: ["unchanged"] } };
      return { structuredContent, content: [
        { type: "text", text: [`- ${oldNotes[0]}`, PASSING_NOTES_HEADING,
          ...structuredContent.notes.map((note) => `- ${note}`), `- ${oldNotes[1]}`].join("\n") },
        { type: "text", text: JSON.stringify(structuredContent) },
        { type: "text", text: oldNotes[1]! },
      ] };
    };
    const newNotes = oldNotes.map((note) => repeatPassNote(note, "input", "first"));
    for (const status of ["ready", "ready_with_limits"]) {
      expect(withDeferredMissingSentenceNotes(saved(status, oldNotes))).toEqual(saved(status, newNotes));
      const later = saved(status, newNotes);
      expect(withDeferredMissingSentenceNotes(later)).toBe(later);
    }
    for (const status of ["not_ready", "stopped"]) {
      const notPassing = saved(status, oldNotes);
      expect(withDeferredMissingSentenceNotes(notPassing)).toBe(notPassing);
    }
  });

  async function connector(surface: McpSurface, secret = SECRET, register = registerTools, trial?: Partial<RegisterToolsOptions>, paid = false) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const judge = vi.fn(async (_bundle: MeaningJudgeBundle) => ({
      judgment: { status: "skipped" as const, reason: "off" as const }, cached: false, costUsd: 0, milliseconds: 0,
    }));
    const fullText = vi.fn((handle: string): SourceLineDocument | undefined => handle === HANDLE_AUDITED
      ? { kind: "full_text", blocks: [{ text: AUDITED_SENTENCE, section: "Results" }] } : undefined);
    const abstract = vi.fn(async (pmid: string): Promise<SourceLineDocument | undefined> => pmid === ABSTRACT_PMID
      ? { kind: "abstract", blocks: [{ text: ABSTRACT_SENTENCE, section: "Results" }] } : undefined);
    const store = new InMemoryResearchContributorAccessStore();
    const service = new ResearchContributorAccessService({
      store, identitySecret: Buffer.alloc(32, 9),
    });
    for (const subject of ["dev", "dev2", "other"]) await service.acceptFreeContributor(subject, {
      noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true,
    });
    if (paid) {
      vi.spyOn(store, "hasActivePrivateEntitlement").mockResolvedValue(true);
      await service.activatePaidPrivate("dev"); // synthetic in-memory entitlement, no billing or external call
    }
    const account = service.accountKeyForSubject("dev");
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", [account, service.accountKeyForSubject("dev2")].join(","));
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", undefined);
    const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<CallToolResult>>();
    const windows = trial?.researchTrialWindows ?? createResearchTrialWindows();
    register({ registerTool: (name: string, _config: unknown, execute: (input: unknown, extra?: unknown) =>
      Promise<CallToolResult>) => handlers.set(name, execute) } as unknown as McpServer, {
      mcpSurface: surface, researchAccessRequired: false, researchContributorAccessService: service, findingsLibrary: false,
      secondReader: { enabled: false, readAnswer: vi.fn() },
      researchReviewer: { enabled: false, review: vi.fn() },
      meaningJudge: { enabled: true, judge }, sourceLineTexts: { fullText, abstract }, runningVersions: replayVersions,
      researchTrialWindows: windows, ...trial,
    });
    const call = (name: string, input: unknown, subject?: string, extra: boolean | Record<string, unknown> = false) => handlers.get(name)!(input, {
      ...(typeof extra === "boolean" ? (extra ? { _meta: { "openai/test": true } } : {}) : extra),
      ...(subject === undefined ? {} : { authInfo: { token: "test", clientId: "test", scopes: ["research:use"],
        expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject } } }),
    });
    const finish = (input: unknown, subject?: string, extra: boolean | Record<string, unknown> = false) =>
      call("finalize_research", input, subject, extra);
    const setPanelWindow = (minutes = 120, panelAnswer = true, subject = "dev") => call("manage_research_access", {
      action: "set_research_trial", later_inputs: { researchTrial: {
        claimAccounting: false, hrpCore: false, indirectEvidence: false, panelAnswer, minutes,
      } },
    }, subject, true);
    return { finish, setPanelWindow, account, judge, fullText, abstract, windows };
  }

  // W94: real tool handler, synthetic receipts and fixed clock, no paid/provider I/O.
  // The full text returned to the caller is printed, not a selection of favourable phrases.
  it.each([
    ["trials du fabricant", "interested_party", false, "independence"],
    ["résultat défavorable au fabricant", "interested_party", true, "against"],
    ["paiement sans lien établi", "funder_stake_unclear", false, "unclear"],
    ["financement non déclaré", "paper_doesnt_say", false, "not-reported"],
    ["financement non vérifié", "not_checked", false, "unchecked"],
    ["étude indépendante déclarée", "no_stake_found", false, "independent"],
    ["lien moindre avec le secteur", "lesser_tie", false, "lesser"],
  ] as const)("W94 complete tool result: %s", async (label, funding, against, key) => {
    const { finish } = await connector("/mcp/claude");
    vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", "off");
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "off");
    const id = "10.1000/depth";
    const input = withSourceReading(fixture({
      research_target: "Un filtre réduit-il les fissures ?",
      answer_draft: "[Texte lu] [Étude](https://doi.org/10.1000/depth). Le résultat concerne un filtre.",
      key_sources: [{ id, status: "validated", funding, read_depth: "full_text_audited", answer_marker: "[Texte lu]" }],
      later_inputs: { funding_recommendations: [{ recommendation: label, sources: [id],
        against_interest: against ? [id] : [], independent_search: "none_found", registry_count: "not_counted" }] },
    }), { check: { secret: SECRET } });
    const result = await finish(input, "dev");
    expect(result.isError).not.toBe(true);
    const limits = (result.structuredContent?.limits as string[] | undefined) ?? [];
    const text = result.content.filter(block => block.type === "text").map(block => block.text).join("\n");
    if (key === "independence" || key === "lesser") {
      expect(limits.join(" ")).toContain("No study cited for " + label + " was shown to be independent.");
    }
    if (key === "against" || key === "independent") {
      expect(limits.join(" ")).not.toContain("No study cited for " + label);
    }
    if (key === "unclear") expect(limits.join(" ")).toContain("but couldn't establish whether that funder had a stake in the result.");
    if (key === "not-reported") expect(limits.join(" ")).toContain("The AI found no statement of who paid in ");
    if (key === "unchecked") expect(limits.join(" ")).toContain("Who paid wasn't checked");
    expect(text).toContain(FUNDING_PASS_POINTER);
    expect(FINAL_CHECK_PANEL_SCOPE).toContain("even if only to say that it didn't check who paid");
    expect(FINAL_CHECK_PANEL_SCOPE).toContain("does not independently verify funding");
    expect(FINAL_CHECK_PANEL_SCOPE).toContain("the sources are real and the ones named (not that they support the claim),");
    console.log("W94 FULL RETURN " + key + "\n" + JSON.stringify(result, null, 2));
  });

  it("uses another app's window for this account only, and not for another development account", async () => {
    const windows = createResearchTrialWindows();
    const trial = { signIn: { state: "accepted" as const }, researchTrialWindows: windows };
    const chat = await connector("/mcp", SECRET, registerTools, trial);
    const claude = await connector("/mcp/claude", SECRET, registerTools, trial);
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    const input = withSourceReading({ ...fixture(), later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
    expect((await claude.setPanelWindow(30, true, "dev2")).structuredContent).toMatchObject({ ok: true, researchTrial: { panelAnswer: true } });
    expect((await chat.finish(input, "dev", true)).structuredContent).not.toHaveProperty("panel_answer");
    expect((await chat.finish(input, "dev2", true)).structuredContent).toMatchObject({ panel_answer: { state: "checked" } });
    expect((await claude.setPanelWindow()).structuredContent).toMatchObject({ ok: true, researchTrial: { panelAnswer: true } });
    expect((await chat.finish(input, "dev", true)).structuredContent).toMatchObject({ panel_answer: { state: "checked" } });
    expect((await claude.finish(input, "dev", true)).structuredContent).not.toHaveProperty("panel_answer");
    expect((await claude.setPanelWindow(30, true, "other")).structuredContent).toMatchObject({ ok: false, error: { code: "dev_account_required" } });
    expect((await chat.finish(input, "other", true)).structuredContent).not.toHaveProperty("panel_answer");
  });

  it.each([false, true])("W259: ordinary, repeat and checked-panel late-sentence guidance (multiple notices %s)", async (multiple) => {
    const { PublicationNotices } = await import("../apps/research-mcp/src/publication-notices.js");
    const { AtlasSourceCheckCache } = await import("../apps/research-mcp/src/findings/source-checks.js");
    const paper = "10.1000/depth";
    const notice = "10.1000/w259-panel-correction";
    const notices = multiple ? [notice, "10.1000/w259-panel-second-correction"] : [notice];
    const record: import("@askrigor/sources").PubmedNoticeRecord = {
      pmid: "42", doi: paper, publicationTypes: ["Journal Article"],
      links: notices.map(doi => ({ refType: "ErratumIn", doi })),
    };
    const service = new PublicationNotices(undefined, new AtlasSourceCheckCache(), 2_000, {
      record: key => key === paper ? record : undefined,
      lookup: async () => new Map(),
    });
    const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools,
      { signIn: { state: "accepted" }, publicationNotices: service });
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    const input = withSourceReading({ ...fixture({
      research_depth: "first_pass",
      open_leads: [{direction: "studies", topic: "Earlier usage of the term", why: "Could change the historical interpretation."}],
      another_pass_estimate: "About a quarter of an hour if accessible.",
    }), later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
    const first = await finish(input, "dev", true);
    expect(first.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [] });
    expect(first.structuredContent?.notes).toContainEqual(expect.stringContaining("The explanation alone needs no new check"));
    expect(first.structuredContent?.publication_notice_guidance).toContain("Adding that sentence or fixing a bibliographic typo alone does not require another check.");
    const repeat = await finish({ ...input, round_token: first.structuredContent!.round_token,
      carried_state: first.structuredContent!.carry_forward }, "dev", true);
    expect(repeat.structuredContent).toMatchObject({ status: "ready_with_limits", turn_already_passed: true, next_steps: [] });
    const repeatNotice = "Name the notice in one short sentence beside that paper. If it changes what you say, correct that in the answer and say this correction wasn't checked.";
    expect(repeat.structuredContent?.publication_notice_guidance).toContain(repeatNotice);
    expect(JSON.stringify(repeat.content)).toContain(repeatNotice);
    expect(JSON.stringify(repeat.structuredContent?.notes ?? [])).not.toContain("If the answer leaves an important gap unexplained");
    expect(JSON.stringify(repeat)).not.toContain("Adding that sentence or fixing a bibliographic typo alone does not require another check.");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const panel = await finish(input, "dev", true);
    expect(panel.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [], panel_answer: {state: "checked"} });
    expect(panel.structuredContent?.notes).toContainEqual(expect.stringContaining("Put those sentences in the draft and check it again."));
    const panelNotice = multiple
      ? "For each of these notices, if the checked answer doesn't yet name it beside that paper, open the notice, and the authors’ reply if there is one, put one short sentence about it in the draft, with any change it makes to what you say, and check it again. If it already does, no further check is needed for it."
      : "If the checked answer doesn't yet name this notice beside that paper, open the notice, and the authors’ reply if there is one, put one short sentence about it in the draft, with any change it makes to what you say, and check it again. If it already does, no further check is needed for it.";
    const checkNoticeGuidance = (result: CallToolResult) => {
      const guidance = result.structuredContent?.publication_notice_guidance as string;
      for (const doi of notices) expect(guidance).toContain(doi);
      expect(guidance.split("\n").filter(line => line.includes("check it again"))).toEqual([panelNotice]);
      expect(JSON.stringify(result.content)).toContain(panelNotice);
      expect(JSON.stringify(result)).not.toContain("Name the notice beside that paper in the draft and check it again.");
    };
    checkNoticeGuidance(panel);
    expect(JSON.stringify(panel)).not.toContain("The explanation alone needs no new check");
    expect(JSON.stringify(panel)).not.toContain("Adding that sentence or fixing a bibliographic typo alone does not require another check.");
    expect(JSON.stringify(panel.structuredContent?.panel_answer)).not.toContain(notice);

    // The same checked-panel turn, now with each correction named beside the study.
    const named = notices.map(doi => "Un erratum (" + doi + ") accompagne cette étude.").join(" ");
    const revisedDraft = input.answer_draft!.replace("[Étude](https://doi.org/10.1000/depth).",
      "[Étude](https://doi.org/10.1000/depth). " + named);
    expect(revisedDraft).toContain(named);
    const revised = await finish({ ...input, answer_draft: revisedDraft,
      round_token: panel.structuredContent!.round_token, carried_state: panel.structuredContent!.carry_forward }, "dev", true);
    expect(revised.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [],
      checked_answer: revisedDraft, panel_answer: {state: "checked"} });
    checkNoticeGuidance(revised);
  });

  it("W268: a missing material funding limit is added to the checked panel draft and rechecked once", async () => {
    const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools, { signIn: { state: "accepted" } });
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    const input = withSourceReading(fixture({
      key_sources: [{ ...fixture().key_sources[0]!, funding: "not_checked" }],
      later_inputs: { ai_readings: "caller" },
    }), { check: { secret: SECRET } });
    const lead = "Study funding limits. The panel lists them. If one changes what this person should believe or do and the checked draft doesn't say it yet, add that sentence to the draft and check it again:";
    const oldLead = "this needs no further check:";
    const oldFunding = "Funding quote notes and evidence limits need no further call.";
    const ordinary = await finish(input, "dev", true);
    expect(ordinary.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [] });
    expect(JSON.stringify(ordinary.content)).toContain(oldLead);
    expect(JSON.stringify(ordinary.content)).toContain(oldFunding);
    expect(JSON.stringify(ordinary.content)).not.toContain(lead);

    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const missing = await finish(input, "dev", true);
    expect(missing.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [],
      limits: expect.arrayContaining([expect.stringContaining("Who paid wasn't checked")]),
      panel_answer: { state: "checked" }, checked_answer: input.answer_draft });
    const sentence = "Le financement de cette étude n'a pas été vérifié; son indépendance reste donc incertaine.";
    expect(input.answer_draft).not.toContain(sentence);
    const checkGuidance = (result: CallToolResult) => {
      const text = JSON.stringify(result.content);
      expect(text).toContain(lead);
      expect(text).not.toContain(oldLead);
      expect(text).not.toContain(oldFunding);
    };
    checkGuidance(missing);

    const revisedDraft = input.answer_draft + "\n\n" + sentence;
    const revised = await finish({ ...input, answer_draft: revisedDraft,
      round_token: missing.structuredContent!.round_token, carried_state: missing.structuredContent!.carry_forward }, "dev", true);
    // The checked-panel trial counts each pass and deliberately never sets the ordinary turn's last-check flag.
    expect(missing.structuredContent?.round).toEqual({ number: 1, limit: 10 });
    expect(revised.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [],
      round: { number: 2, limit: 10 }, panel_answer: { state: "checked", guidance: PANEL_ANSWER_GUIDANCE },
      checked_answer: revisedDraft });
    expect(revised.structuredContent).not.toHaveProperty("turn_already_passed");
    expect(JSON.stringify(revised.content)).toContain("Only when the latest draft passes unchanged, write at most three sentences in chat");
    checkGuidance(revised); // Its condition is now false: the checked draft already contains the material limit.
    expect(revised.structuredContent?.notes ?? []).not.toContainEqual(expect.stringContaining("Study funding limits."));
  });

  // W150 B7: the three C branches use the exact same delivery machinery as ordinary checks.
  async function panelDirections(call: () => Promise<CallToolResult>, inspect?: (declared: readonly string[]) => void) {
    let observed = false;
    const result = await withGuidanceInventory((tool, raw, declared) => {
      observed = true;
      expect(tool).toBe("finalize_research");
      const data = raw.structuredContent as FinalizeResearchOutput & { panel_answer: { guidance: string } };
      const paths = serverDirectionPaths(tool);
      expect(paths).toContain("panel_answer.guidance");
      expect(paths).toContain("full_research_next.next_step");
      expect(paths).not.toContain("panel_answer.disclosures.*");
      expect(paths).not.toContain("checked_answer");
      expect(paths).not.toContain("caveats.*");
      expect(declared).toContain(data.panel_answer.guidance);
      expect(serverDirectionValues(data, tool)).toContain(data.panel_answer.guidance);
      expect(serverDirectionValues({ checked_answer: "draft only", panel_answer: { disclosures: ["disclosure only"] },
        caveats: ["consent only"], source_lines: [{ claim: "source only" }] }, tool)).toEqual([]);
      if (data.full_research_next) {
        expect(declared).toContain(data.full_research_next.next_step);
        expect(serverDirectionValues(data, tool)).toContain(data.full_research_next.next_step);
      }
      inspect?.(declared);
    }, call);
    expect(observed).toBe(true);
    checkDelivery(result, "finalize_research");
    return result;
  }

  it("C sends ONE fingerprinted text to the opened answer and exact copy in the signed-in synthetic call", async () => {
    const trial = { signIn: { state: "accepted" as const } };
    const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools, trial);
    const input = withSourceReading({ ...fixture(), later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
    input.answer_draft = ` \r\n${input.answer_draft}\nUnicode e\u0301 中文 العربية.\r\n `;
    const canonical = input.answer_draft.trim();
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const result = await panelDirections(() => finish(input, "dev", true));
    const checked = result.structuredContent as FinalizeResearchOutput & { panel_answer?: { fingerprint: string; guidance: string } };
    expect(checked.status).toBe("ready_with_limits");
    expect(checked.checked_answer).toBe(canonical);
    const receipt = verifyResearchReceipt(checked.finalization_receipt!, { secret: SECRET });
    const fingerprint = createHash("sha256").update(canonical, "utf8").digest("hex");
    expect(receipt).toMatchObject({ ok: true, kind: "finalization", claims: { answer: fingerprint } });
    expect(checked.panel_answer).toMatchObject({ fingerprint, guidance: PANEL_ANSWER_GUIDANCE });
    expect((result.content[0] as { text: string }).text).toContain(PANEL_ANSWER_GUIDANCE);
    expect((result.content[0] as { text: string }).text).not.toContain(FIRST_PASS_GUIDANCE);
    const root = render(checked);
    const opened = root.children.find((child) => child.children[0]?.textContent === "Full checked answer")!;
    expect(opened.getAttribute("open")).toBe("");
    expect(opened.all("article")[0]!.textContent).toContain("Unicode e\u0301 中文 العربية.");
    expect(opened.all("a").map(a => a.getAttribute("href"))).toContain("https://doi.org/10.1000/depth");
    const raw = fold(root, "Copy exact checked draft");
    expect(Buffer.from(raw.all("pre")[0]!.textContent)).toEqual(Buffer.from(canonical));
    expect(checkedDraftPanelPayload({ ...checked, checked_answer: canonical + " " }, SECRET)).toBeUndefined();
    expect(checkedDraftPanelPayload({ ...checked, checked_answer: "different" }, SECRET)).toBeUndefined();
    expect(checkedDraftPanelPayload({ ...checked, finalization_receipt: undefined }, SECRET)).toBeUndefined();
    for (const subject of ["other", undefined]) {
      const off = await finish(input, subject, true);
      expect(off.structuredContent).not.toHaveProperty("panel_answer");
      expect((off.content[0] as { text: string }).text).not.toContain(PANEL_ANSWER_GUIDANCE);
    }
    expect((await finish(input, "dev", false)).structuredContent).not.toHaveProperty("panel_answer");
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "off");
    expect((await finish(input, "dev", true)).structuredContent?.checked_answer).toBe(input.answer_draft);
  });

  const nextRunInstruction = "For a later answer, send the published reported_model at the top level and use " +
    "later_inputs.reported_execution with {runner_used, runner_version, reasoning} when the surface provides those details.";
  function expectUncheckedRunInstruction(text: string) {
    expect(text.split(nextRunInstruction)).toHaveLength(2);
    for (const line of ["Run provenance.", "Run provenance:", "The surface reported model gpt-5",
      "runner 1.2.3", "Show the protocol versions", "Distinguish details the surface did not provide",
      "Do not add these run details", "Keep these details with the saved comparison too.",
      "Keep these details if saving the full comparison."]) {
      expect(text).not.toContain(line);
    }
  }

  it("presents unfinished full research only as unchecked in the registered trial result", async () => {
    const { finish, setPanelWindow, account } = await connector("/mcp", SECRET, registerTools,
      { signIn: { state: "accepted" as const } });
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
      issueResearchReceipt(kind, claims, { secret: SECRET });
    const work = [{ kind: "key_study" as const, index: 0 }];
    const input = withSourceReading({ ...fixture(), reported_model: "gpt-5",
      receipts: [
        sign("plain_answer", { acct: plainAnswerAccountBinding(SECRET, account),
          target: researchTargetDigest(fixture().research_target), claims: [plainAnswerClaimDigest("Synthetic claim")], t: 100, fr: "1" }),
        sign("pubmed_record", { doi: "10.1000/depth", pmid: "31415926", read: "abstract", t: 200 }),
      ],
      key_sources: [{ ...fixture().key_sources[0]!, read_depth: "abstract_only", status: "lead_only", funding: "not_checked" }],
      plain_answer_comparison: [{ claim: "Synthetic claim", outcome: "not_checked" }],
      later_inputs: { ai_readings: "caller", full_research_pending: work,
        reported_execution: { runner_used: true, runner_version: "1.2.3", reasoning: "high" } },
    }, { check: { secret: SECRET } });
    const result = await panelDirections(() => finish(input, "dev", true));
    const checked = result.structuredContent as FinalizeResearchOutput;
    expect(checked.status, JSON.stringify(checked.next_steps)).toMatch(/^ready(?:_with_limits)?$/u);
    expect(checked).toMatchObject({ full_research_next: { work }, panel_answer: { state: "unchecked" } });
    expect(checked.finalization_receipt).toBeUndefined();
    expect(checked).not.toHaveProperty("checked_answer");
    expect(checked).not.toHaveProperty("check_line");
    expect(checked).not.toHaveProperty("plain_answer_note");
    const summary = (result.content[0] as { text: string }).text;
    expectUncheckedRunInstruction(summary);
    expect(summary).toContain("This check did not pass or finish.");
    expect(summary).toContain(checked.full_research_next!.next_step);
    expect(summary).toContain("Remaining work:");
    expect(summary).toContain("Limit to include in your own words:");
    expect(summary).not.toContain("the check passed:");
    expect(summary).not.toContain("The answer passed the final check");
    expect(summary).not.toContain("use the checked draft and report");
    expect(summary).not.toContain("Near the end of the answer, before the check line");
    expect(summary).toContain("even if its wording has not changed");
    expect(summary).not.toContain("The panel lists every limit");
    expect(summary).not.toContain(FIRST_PASS_GUIDANCE);
    expect(summary).not.toContain(PANEL_ANSWER_GUIDANCE);
    const root = render({ ...checked, checked_answer: "Provisional 12% draft", plain_answer_note: "Provisional comparison",
      check_line: "AskRigor checked a draft of this answer" });
    expect(root.textContent).toContain("This check did not pass or finish.");
    for (const line of ["Figures in the checked draft", "What AskRigor checked", "Full checked answer",
      "Copy exact checked draft", "How the checked draft differs", "AskRigor checked a draft of this answer"]) {
      expect(root.textContent).not.toContain(line);
    }
    expect(root.all("article")).toEqual([]);
    expect(root.all("pre")).toEqual([]);
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "off");
    const ordinary = await finish(input, "dev", true);
    expect(ordinary.structuredContent).not.toHaveProperty("panel_answer");
    expect(ordinary.structuredContent).toHaveProperty("check_line");
    const ordinaryText = (ordinary.content[0] as { text: string }).text;
    expect(ordinaryText).toContain("without another check");
    expect(ordinaryText.split(nextRunInstruction)).toHaveLength(2);
    expect(ordinaryText).toContain("The surface reported model gpt-5, reasoning high and runner 1.2.3.");
  });

  it("does not tell the model to speak on an ordinary first failed check while the trial is open", async () => {
    const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools,
      { signIn: { state: "accepted" as const } });
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const input = withSourceReading({ ...fixture(), answer_draft: "No source link.",
      later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
    const result = await panelDirections(() => finish(input, "dev", true));
    const conditional = "If you answer without a pass, say this: " + POSSIBLE_EARLIER_PANEL_WARNING;
    expect(result.structuredContent).toMatchObject({ status: "not_ready", panel_answer: {
      state: "unchecked", earlier_panel: false, guidance: expect.stringContaining(conditional),
    } });
    const summary = (result.content[0] as { text: string }).text;
    expect(summary).toContain(conditional);
    expect(summary).not.toContain("Say this in chat.");
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "off");
    const ordinary = await finish(input, "dev", true);
    expect(ordinary.structuredContent).not.toHaveProperty("panel_answer");
    expect((ordinary.content[0] as { text: string }).text).not.toContain(conditional);
  });

  it("retains the stopped check's short reason alongside the unchecked panel warning on the tool wire", async () => {
    const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools,
      { signIn: { state: "accepted" as const } });
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const input = withSourceReading({ ...fixture(), reported_model: "gpt-5",
      later_inputs: { ai_readings: "caller", reported_execution: { runner_used: true, runner_version: "1.2.3", reasoning: "high" } },
      answer_draft: "No source link.\n\n" + COMPLETE_CHECKS_TIP }, { check: { secret: SECRET } });
    let result = await finish(input, "dev", true);
    expect(result.structuredContent).toMatchObject({ status: "not_ready", panel_answer: { state: "unchecked" } });
    expectUncheckedRunInstruction((result.content[0] as { text: string }).text);
    for (let attempt = 1; attempt < 3; attempt++) {
      result = await finish({ ...input, round_token: result.structuredContent?.round_token }, "dev", true);
    }
    const stopped = result.structuredContent as FinalizeResearchOutput;
    expect(stopped).toMatchObject({ status: "stopped", panel_answer: { state: "unchecked" },
      stopped: { short_reason: expect.any(String) } });
    expect(stopped.stopped!.short_reason).not.toBe("");
    const root = render(stopped);
    expect(root.all("p").map(node => node.textContent)).toEqual(expect.arrayContaining([
      "Not checked: " + stopped.stopped!.short_reason + ".",
      "This check did not pass or finish. No current checked answer is available.",
    ]));
    expect(root.textContent).not.toContain("What AskRigor checked");
    expect((result.content[0] as { text: string }).text).toContain(stopped.unchecked_line!);
    expectUncheckedRunInstruction((result.content[0] as { text: string }).text);
  });

  it("counts only listed limits when a registered pass has just the correction question", async () => {
    const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools,
      { signIn: { state: "accepted" as const } });
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const change = "The synthetic assertion is corrected.";
    // An omitted report is a nonblocking declaration note, not another limit.
    // This is a real limited pass whose only limit is the chat consent question.
    const input = withSourceReading({ ...fixture({ not_relevant_basis: "emergency_before_triage",
      answer_draft: "[Texte lu] [Étude](https://doi.org/10.1000/depth).\n\n" + change,
      corrections: [{ retracted: "The earlier assertion was wrong.", change, by_user: true }],
    }), later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
    const result = await finish(input, "dev", true);
    const checked = result.structuredContent as FinalizeResearchOutput;
    expect(checked.status, JSON.stringify(checked.next_steps)).toBe("ready_with_limits");
    expect(checked).toMatchObject({ panel_answer: { state: "checked" }, limits: [CORRECTION_REPORT_OFFER] });
    const root = render(checked);
    expect(root.children[0]!.textContent).toBe("✓ AskRigor checked a draft of this answer. The answer in the chat may be worded differently.");
    expect(root.textContent).not.toContain("0 limits below");
    expect(root.textContent).not.toContain(CORRECTION_REPORT_OFFER);
    expect((result.content[0] as { text: string }).text).toContain(CORRECTION_REPORT_OFFER);
  });

  it("shows every fixed disclosure under the answered panel and always asks the share question in chat", async () => {
    const directory = mkdtempSync(resolve(".panel-share-fixture-"));
    try {
      const vault = new SharedAnswerVault({ directory, key: Buffer.alloc(32, 5) });
      const trial = { signIn: { state: "accepted" as const },
        sharedAnswers: { vault, allow: () => true } };
      const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools, trial);
      vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
      expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
      const input = withSourceReading({ ...fixture(), later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
      const result = await finish(input, "dev", true);
      const checked = result.structuredContent as FinalizeResearchOutput & {
        panel_answer: NonNullable<ReturnType<typeof checkedDraftPanelPayload>> };
      expect(checked.status).toBe("ready_with_limits");
      expect(checked.share_offer).toEqual(SHARE_OFFER);
      expect(checked.panel_answer.disclosures).not.toContain(SHARE_OFFER_LINE);
      const summary = (result.content[0] as { text: string }).text;
      expect(summary).toContain("Always end the chat with this question as written (in the answer's language when the answer is not in English), after the three sentences and outside their count (or after the word-for-word fallback): " + SHARE_OFFER_LINE);
      expect(summary).toContain(SHARE_OFFER.on_yes);
      expect(summary).not.toContain("Panel disclosure: " + SHARE_OFFER_LINE);
      // Include each of the optional lines even if this synthetic research did not save anything.
      const settled = { ...checked, caveats: ["Fixed caveat A", "Fixed caveat B"],
        reading_summary: { ...checked.reading_summary!, sentence: "Fixed reading summary" },
        plain_answer_note: "Fixed comparison", saved_line: "Fixed saved line", check_line: "Fixed check line" };
      const panel = checkedDraftPanelPayload(settled, SECRET)!;
      expect(panel.disclosures).toEqual(["Fixed caveat A", "Fixed caveat B", "Fixed reading summary",
        "Fixed comparison", "Fixed saved line", "Fixed check line"]);
      const root = render({ ...settled, panel_answer: panel });
      const answerIndex = root.children.findIndex((child) => child.children[0]?.textContent === "Full checked answer");
      expect(answerIndex).toBeGreaterThanOrEqual(0);
      const disclosure = root.children[answerIndex + 1]!;
      expect(disclosure.tagName).toBe("section");
      expect(disclosure.all("details")).toEqual([]);
      expect(disclosure.all("p").map((node) => node.textContent)).toEqual(panel.disclosures);
      expect(root.textContent).not.toContain(SHARE_OFFER_LINE);
      expect(root.children[answerIndex + 2]!.children[0]!.textContent).toBe("Copy exact checked draft");
      vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "off");
      const off = await finish(input, "dev", true);
      expect(off.structuredContent).not.toHaveProperty("panel_answer");
      expect((off.content[0] as { text: string }).text).toContain("After the check line or the unchecked line, end the answer with this question");
      expect((off.content[0] as { text: string }).text).toContain(SHARE_OFFER_LINE);
    } finally { rmSync(directory, { recursive: true, force: true }); }
  });

  it("places the actual version and reported run details in the panel without asking for another check", async () => {
    const trial = { signIn: { state: "accepted" as const }, runningVersions: { ...replayVersions, build: "abc1234" } };
    const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools, trial);
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const input = withSourceReading({ ...fixture(), reported_model: "gpt-5",
      later_inputs: { ai_readings: "caller", reported_execution: { runner_used: true, runner_version: "1.2.3", reasoning: "high" } },
    }, { check: { secret: SECRET } });
    const line = "Run provenance: HRP 20.0.1, Universal 20.0.2, server build abc1234. " +
      "The surface reported model gpt-5, reasoning high and runner 1.2.3.";
    const result = await finish(input, "dev", true);
    const checked = result.structuredContent as FinalizeResearchOutput & {
      panel_answer: NonNullable<ReturnType<typeof checkedDraftPanelPayload>> };
    expect(checked.status).toBe("ready_with_limits");
    expect(checked.panel_answer.disclosures).toContain(line);
    expect(checked.checked_answer).toBe(input.answer_draft!.trim());
    expect(render(checked).textContent).toContain(line);
    const text = (result.content[0] as { text: string }).text;
    expect(text).toContain("Panel disclosure (shown separately): " + line);
    expect(text).toContain("Do not add these run details to chat or the checked draft, or call another check for them.");
    expect(text).not.toContain("Show the protocol versions");
    const missing = await finish(withSourceReading({ ...fixture(), later_inputs: { ai_readings: "caller" } },
      { check: { secret: SECRET } }), "dev", true);
    const missingPanel = (missing.structuredContent as { panel_answer: { disclosures: string[] } }).panel_answer;
    expect(missingPanel.disclosures).toContain("Run provenance: HRP 20.0.1, Universal 20.0.2, server build abc1234. " +
      "The surface did not provide a model or a reasoning setting.");
    const rejected = await finish(withSourceReading({ ...fixture(), reported_model: "invalid@model",
      later_inputs: { ai_readings: "caller", reported_execution: { runner_used: true, runner_version: "1.2/invalid", reasoning: "high" } },
    }, { check: { secret: SECRET } }), "dev", true);
    expect(rejected.structuredContent?.status).toBe("ready_with_limits");
    const rejectedPanel = (rejected.structuredContent as { panel_answer: { disclosures: string[] } }).panel_answer;
    expect(rejectedPanel.disclosures).toContain("Run provenance: HRP 20.0.1, Universal 20.0.2, server build abc1234. " +
      "The surface reported reasoning high. The surface provided a model and a runner version, which AskRigor did not accept.");
    expect(rejectedPanel.disclosures.join(" ")).not.toContain("invalid@model");
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "off");
    const off = await finish(input, "dev", true);
    expect(off.structuredContent).not.toHaveProperty("panel_answer");
    expect((off.content[0] as { text: string }).text).toContain("Show the protocol versions, server build, runner version when used");
  });

  it("keeps generated save and correction consent questions in chat, not either panel list", async () => {
    const trial = { signIn: { state: "accepted" as const }, findingsLibrary: true };
    const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools, trial, true);
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const finding = "The synthetic study found a difference.";
    const change = "The earlier statement was wrong: the synthetic result differed.";
    const report = "Correction report: carry the corrected result through the summary.";
    const missingRule = "Carry corrections through all rendered forms.";
    const input = withSourceReading({ ...fixture(), later_inputs: { ai_readings: "caller" },
      answer_draft: [fixture().answer_draft, finding, change, report].join("\n\n"),
      corrections: [{ retracted: "The result was identical.", change, report, by_user: true,
        preventing_rule: "no_rule", missing_rule: missingRule }],
      findings_card: { question: "What did the synthetic study find?", usual_answer: "The result is uncertain.",
        findings: [{ claim: finding, answer_quote: finding, certainty: "moderate", applies_to: "Synthetic population",
          sources: ["10.1000/depth"], why_not_usual: "Full methods audited.", tags: ["full_text_read"],
          what_would_change_it: "A different audited result.", kind: "effect", subject: "Synthetic intervention",
          subject_type: "practice", direction: "benefit", numbers: [] }],
        public_value: { scope: "public", who_else: "Synthetic readers", what_it_changes: "The result differs." },
        topic: { key: "synthetic-study", label: "Synthetic study" } },
    }, { check: { secret: SECRET } });
    const result = await panelDirections(() => finish(input, "dev", true), declared => {
      expect(declared).toEqual(expect.arrayContaining([
        expect.stringContaining("Show the proposed correction bug report from the checked draft"),
        expect.stringContaining("Ask this consent line as written"),
      ]));
      expect(declared).not.toContain(CORRECTION_REPORT_OFFER);
    });
    const checked = result.structuredContent as FinalizeResearchOutput & {
      panel_answer: NonNullable<ReturnType<typeof checkedDraftPanelPayload>> };
    expect(checked.status, JSON.stringify(checked.next_steps)).toBe("ready_with_limits");
    expect(checked.findings_card, JSON.stringify(checked.findings_card.problems)).toMatchObject({ status: "checked", beyond_quick_answer: 1 });
    const work = { studies: 1, videos: 0, absences: 0, corrections: 0 };
    expect(checked.research_map?.status).toBe("offered");
    const saveOffer = findingsAndMapSaveOffer(work);
    expect(checked.caveats).toEqual(expect.arrayContaining([saveOffer, CORRECTION_REPORT_OFFER]));
    const summary = (result.content[0] as { text: string }).text;
    for (const line of [saveOffer, CORRECTION_REPORT_OFFER]) {
      expect(checked.panel_answer.disclosures).not.toContain(line);
      expect(render(checked).textContent).not.toContain(line);
      expect(summary).toContain("Ask this consent line as written, translated when the answer is not in English, at the end of chat, after the three sentences and outside their count (or after the word-for-word fallback): " + line);
      expect(summary).not.toContain("Panel disclosure (shown separately): " + line);
    }
    // ChatGPT reads the declared text directions directly; only the other clients get synthetic ai_guidance.
    expect(result.structuredContent).not.toHaveProperty("ai_guidance");
    expect(serverDirectionValues(result.structuredContent, "finalize_research")).not.toContain(CORRECTION_REPORT_OFFER);
    expect(checked.limits).toContain(CORRECTION_REPORT_OFFER); // receipt and underlying gate unchanged
    expect(summary).toContain("Show the proposed correction bug report from the checked draft, including its preventing rule or missing rule, in chat immediately before this question.");
    expect(checked.checked_answer).toContain(report);
    expect(checked.panel_answer.disclosures).toContain(communitySkipCaveat(input.not_relevant_reason!));
    const cardOnly = finalizeResearch(input, { secret: SECRET, findings: "offer", checkedDraftPanelAnswer: true });
    const cardOnlyOffer = findingsSaveOffer(work);
    expect(cardOnly.caveats).toContain(cardOnlyOffer);
    // Similar-looking text and punctuation are not a consent line. Keep them as disclosures.
    cardOnly.caveats.push("What is still uncertain?", cardOnlyOffer + " Additional disclosure.");
    const cardOnlyPanel = checkedDraftPanelPayload(cardOnly, SECRET)!;
    expect(cardOnlyPanel.disclosures).not.toContain(cardOnlyOffer);
    expect(cardOnlyPanel.disclosures).toEqual(expect.arrayContaining([
      "What is still uncertain?", cardOnlyOffer + " Additional disclosure.",
    ]));
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "off");
    const off = await finish(input, "dev", true);
    expect(off.structuredContent).not.toHaveProperty("panel_answer");
    for (const line of [saveOffer, CORRECTION_REPORT_OFFER]) {
      expect((off.content[0] as { text: string }).text).toContain("Include as written, translated when the answer is not in English: " + line);
    }
    expect(render(off.structuredContent).textContent).toContain(CORRECTION_REPORT_OFFER);
  });

  it("gives all three trial consent questions the ordinary translation guidance for a French answer", async () => {
    const directory = mkdtempSync(resolve(".panel-french-consent-"));
    try {
      const vault = new SharedAnswerVault({ directory, key: Buffer.alloc(32, 5) });
      const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools, {
        signIn: { state: "accepted" }, findingsLibrary: true, sharedAnswers: { vault, allow: () => true },
      }, true);
      vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
      expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
      const finding = "L’étude synthétique a constaté une différence.";
      const change = "Le résultat précédemment présenté était erroné.";
      const report = "Rapport de correction : reporter le résultat corrigé dans le résumé.";
      const input = withSourceReading({ ...fixture(), answer_language: "fr",
        later_inputs: { ai_readings: "caller" },
        answer_draft: [fixture().answer_draft, finding, change, report].join("\n\n"),
        corrections: [{ retracted: "Les résultats étaient identiques.", change, report, by_user: true,
          preventing_rule: "no_rule", missing_rule: "Reporter les corrections dans toutes les formes." }],
        findings_card: { question: "Quel était le résultat ?", usual_answer: "Le résultat est incertain.",
          findings: [{ claim: finding, answer_quote: finding, certainty: "moderate", applies_to: "Population synthétique",
            sources: ["10.1000/depth"], why_not_usual: "Méthodes examinées.", tags: ["full_text_read"],
            what_would_change_it: "Un résultat différent.", kind: "effect", subject: "Intervention synthétique",
            subject_type: "practice", direction: "benefit", numbers: [] }],
          public_value: { scope: "public", who_else: "Lecteurs synthétiques", what_it_changes: "Le résultat diffère." },
          topic: { key: "synthetic-study", label: "Étude synthétique" } },
      }, { check: { secret: SECRET } });
      const on = await finish(input, "dev", true);
      const checked = on.structuredContent as FinalizeResearchOutput;
      expect(checked.status, JSON.stringify(checked.next_steps)).toBe("ready_with_limits");
      const saveOffer = findingsAndMapSaveOffer({ studies: 1, videos: 0, absences: 0, corrections: 0 });
      expect(checked.caveats).toEqual(expect.arrayContaining([saveOffer, CORRECTION_REPORT_OFFER]));
      expect(checked.share_offer?.line).toBe(SHARE_OFFER_LINE);
      expect(checked.checked_answer).toContain(finding);
      const summary = (on.content[0] as { text: string }).text;
      vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "off");
      const off = await finish(input, "dev", true);
      const ordinary = (off.content[0] as { text: string }).text;
      for (const question of [saveOffer, CORRECTION_REPORT_OFFER]) {
        const ordinaryPhrase = "as written, translated when the answer is not in English";
        expect(ordinary).toContain(ordinaryPhrase + ": " + question);
        const instruction = summary.split("\n").find(line => line.endsWith(": " + question));
        expect(instruction).toContain(ordinaryPhrase);
        expect(instruction).toContain("after the three sentences");
        expect(render(checked).textContent).not.toContain(question);
      }
      const sharePhrase = "as written (in the answer's language when the answer is not in English)";
      expect(ordinary).toContain(sharePhrase + ": " + SHARE_OFFER_LINE);
      expect(summary.split("\n").find(line => line.endsWith(": " + SHARE_OFFER_LINE))).toContain(sharePhrase);
      expect(render(checked).textContent).not.toContain(SHARE_OFFER_LINE);
    } finally { rmSync(directory, { recursive: true, force: true }); }
  });

  it("identifies successive panels and invalidates an earlier pass on a failed later check, even after the window ends", async () => {
    const trial = { signIn: { state: "accepted" as const } };
    const { finish, setPanelWindow } = await connector("/mcp", SECRET, registerTools, trial);
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const input = withSourceReading({ ...fixture(), later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
    const first = await finish(input, "dev", true);
    const firstOutput = first.structuredContent as FinalizeResearchOutput;
    expect(firstOutput.status).toBe("ready_with_limits");
    const originalPanel = render(first.structuredContent);
    const fingerprint = createHash("sha256").update(input.answer_draft!.trim(), "utf8").digest("hex");
    expect(originalPanel.textContent).toContain("Check time: " + NOW.toISOString());
    expect(originalPanel.textContent).toContain("Checked draft fingerprint: " + fingerprint.slice(0, 12));
    const changed = { ...input, answer_draft: "Changed; missing source.", receipts: [] };
    vi.setSystemTime(new Date(NOW.getTime() + 60000));
    expect((await setPanelWindow(0, false)).structuredContent?.ok).toBe(true);
    const failed = await finish({ ...changed, round_token: firstOutput.round_token }, "dev", true);
    expect(failed.structuredContent).toMatchObject({ status: "not_ready", panel_answer: {
      state: "unchecked", earlier_panel: true, checked_at: new Date(NOW.getTime() + 60000).toISOString(),
    } });
    expect((failed.content[0] as { text: string }).text).toContain(EARLIER_PANEL_WARNING + " Say this in chat.");
    const laterPanel = render(failed.structuredContent);
    expect(laterPanel.textContent).toContain(EARLIER_PANEL_WARNING);
    expect(laterPanel.textContent).toContain("Submitted draft fingerprint (not passed): " +
      createHash("sha256").update(changed.answer_draft).digest("hex").slice(0, 12));
    expect(laterPanel.all("pre")).toEqual([]);
    expect(originalPanel.textContent).toContain("Full checked answer"); // The old panel cannot be withdrawn.
    // A later turn can carry a finalization receipt instead of the round token.
    const laterTurn = await finish({ ...changed, receipts: [firstOutput.finalization_receipt!] }, "dev", true);
    expect(laterTurn.structuredContent).toMatchObject({ panel_answer: { state: "unchecked", earlier_panel: true } });
    // Turning the trial off cannot make an older signed panel appear current again.
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "off");
    const off = await finish({ ...changed, receipts: [firstOutput.finalization_receipt!] }, "dev", true);
    expect(off.structuredContent).toMatchObject({ panel_answer: { state: "unchecked", earlier_panel: true } });
    expect((off.content[0] as { text: string }).text).toContain(EARLIER_PANEL_WARNING);
    expect(render(off.structuredContent).textContent).toContain(EARLIER_PANEL_WARNING);
    const offUnrelated = await finish({ ...changed, research_target: "another research",
      receipts: [firstOutput.finalization_receipt!] }, "dev", true);
    expect(offUnrelated.structuredContent).not.toHaveProperty("panel_answer");
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect((await setPanelWindow()).structuredContent?.ok).toBe(true);
    const unrelated = await finish({ ...changed, research_target: "another research",
      round_token: firstOutput.round_token, receipts: [firstOutput.finalization_receipt!] }, "dev", true);
    expect(unrelated.structuredContent).toMatchObject({ panel_answer: { state: "unchecked", earlier_panel: false } });
    expect((unrelated.content[0] as { text: string }).text).toContain(
      "If you answer without a pass, say this: " + POSSIBLE_EARLIER_PANEL_WARNING);
    expect((unrelated.content[0] as { text: string }).text).not.toContain("Say this in chat.");
  });

  it.each(["expiry", "close", "restart"] as const)("uses ordinary chat and still invalidates earlier panels after %s", async (end) => {
    const trial = { signIn: { state: "accepted" as const } };
    const original = await connector("/mcp", SECRET, registerTools, trial);
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    const input = withSourceReading({ ...fixture(), later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
    input.answer_draft = "  " + input.answer_draft + "  ";
    const first = await original.finish(input, "dev", true);
    expect(first.structuredContent?.status).toBe("ready_with_limits");
    expect(first.structuredContent).not.toHaveProperty("panel_answer");
    expect((await original.setPanelWindow(1)).structuredContent?.ok).toBe(true);
    const active = await original.finish(input, "dev", true);
    expect(active.structuredContent).toMatchObject({ status: "ready_with_limits", panel_answer: { state: "checked" } });
    const receipt = (active.structuredContent as FinalizeResearchOutput).finalization_receipt!;
    // A fresh connector with a fresh in-memory window store and the same account identity/signing secret models restart.
    const next = end === "restart" ? await connector("/mcp", SECRET, registerTools, trial) : original;
    if (end === "close") expect((await original.setPanelWindow(0, false)).structuredContent?.ok).toBe(true);
    if (end === "expiry") vi.setSystemTime(new Date(NOW.getTime() + 61_000));
    expect(next.windows.window(next.account)).toBeUndefined();
    const ordinary = await next.finish(input, "dev", true);
    expect(ordinary.structuredContent).toMatchObject({ status: "ready_with_limits", checked_answer: input.answer_draft });
    expect(ordinary.structuredContent).not.toHaveProperty("panel_answer");
    const text = (ordinary.content[0] as { text: string }).text;
    expect(text).toContain(FIRST_PASS_GUIDANCE);
    expect(text).not.toContain(PANEL_ANSWER_GUIDANCE);
    expect(text).not.toContain(EARLIER_PANEL_WARNING);
    const failed = await next.finish({ ...input, answer_draft: "Changed; missing source.", receipts: [receipt] }, "dev", true);
    expect(failed.structuredContent).toMatchObject({ status: "not_ready", panel_answer: { state: "unchecked", earlier_panel: true } });
    expect((failed.content[0] as { text: string }).text).toContain(EARLIER_PANEL_WARNING);
    expect(render(failed.structuredContent).textContent).toContain(EARLIER_PANEL_WARNING);
  });

  it.each([undefined, " \t\r\n "])("rejects a missing or whitespace-only draft (%j) on the tool wire", async (draft) => {
    const { finish } = await connector("/mcp");
    const result = await finish(fixture({ answer_draft: draft }), "dev");
    const checked = result.structuredContent as FinalizeResearchOutput;
    const summary = (result.content[0] as { text: string }).text;
    expect(checked).toMatchObject({ status: "not_ready", answer_checked: false, next_step_kinds: ["input_invalid"] });
    expect(checked.next_steps[0]).toContain("The final check needs usable answer_draft");
    expect(checked).not.toHaveProperty("checked_answer");
    expect(checked).not.toHaveProperty("check_line");
    expect(summary).toContain("AskRigor's final check has not passed: the check could not run.");
    expect(summary).not.toContain("AskRigor checked a draft of this answer");
    const panel = render(checked);
    expect(panel.textContent).not.toContain("AskRigor checked a draft of this answer");
    expect(panel.all("pre")).toEqual([]);
  });

  it.each(["/mcp", "/mcp/claude", "/mcp/gemini"] satisfies McpSurface[])("scopes the runtime data to the owner on %s", async (surface) => {
    const { finish: run } = await connector(surface);
    const input = withSourceReading({ ...fixture(), later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
    const finish = (subject?: string) => run(input, subject);
    const text = (result: CallToolResult) => (result.content[0] as { text: string }).text;
    const disabled = await finish("dev");
    expect(disabled.structuredContent?.status).toBe("ready_with_limits");
    expect(disabled.structuredContent).not.toHaveProperty("evidence_explorer");
    expect(text(disabled)).not.toContain("What did AskRigor read?");
    vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", "on");
    expect((await finish("dev")).structuredContent).not.toHaveProperty("evidence_explorer");
    vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", "dev");
    for (const subject of ["other", undefined]) {
      const result = await finish(subject);
      expect(result.structuredContent).not.toHaveProperty("evidence_explorer");
      expect(text(result)).not.toContain("What did AskRigor read?");
    }
    const result = await finish("dev");
    if (surface === "/mcp/gemini") {
      expect(result.structuredContent).not.toHaveProperty("evidence_explorer");
      expect(text(result)).not.toContain("What did AskRigor read?");
    } else {
      expect(result.structuredContent?.evidence_explorer).toMatchObject({
        rows: [{ depth: "full_text" }], plain_text: expect.stringContaining("All (1) · Full text (1) · Abstract only (0) · Other (0)"),
      });
      expect(result.content).toContainEqual({ type: "text", text: JSON.stringify(withoutGuidanceField(result.structuredContent!)) });
      expect(fold(render(result.structuredContent), "What AskRigor checked").all("button")).toHaveLength(4);
    }
  });
  // `sinceBase` puts aside one wording a later change gave the wire result, in this run and in the base's, so that
  // everything else is still compared with the base.
  // W239 qualifies the panel claim. Change only those exact words in the expected
  // base summary, never provider requests or structured state; require the new wording
  // in the current summary even when comparing with a base that already has it.
  function withW239PanelWording(base: CallToolResult, draft: CallToolResult): CallToolResult {
    const first = base.content[0];
    const actual = draft.content[0];
    expect(first?.type).toBe("text");
    expect(actual?.type).toBe("text");
    if (first?.type !== "text" || actual?.type !== "text") return base;
    const pairs = [
      ["The panel shows every limit beneath a passing", "In apps that show AskRigor's panel, it shows every limit beneath a passing"],
      ["The panel lists every limit below beneath the checked answer, so the answer need not repeat them.",
        "In apps that show AskRigor's panel, it lists every limit below beneath the checked answer. Don't copy this list into the answer."],
    ] as const;
    let text = first.text;
    for (const [previous, current] of pairs) {
      expect(actual.text).not.toContain(previous);
      text = text.replaceAll(previous, current);
      expect(actual.text.split(current).length).toBe(text.split(current).length);
    }
    return { ...base, content: [{ ...first, text }, ...base.content.slice(1)] };
  }

  async function compareSwitch(call: Record<string, unknown>, runtime: Awaited<ReturnType<typeof connector>>,
    baseline?: Awaited<ReturnType<typeof connector>>, sinceBase?: (wire: string) => string) {
    const { finish, judge, fullText, abstract } = runtime;
    const runs = [];
    for (const setting of ["off", "dev"]) {
      vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", setting);
      judge.mockClear();
      fullText.mockClear();
      abstract.mockClear();
      const result = await finish(call, "dev");
      runs.push({ result, judge: [...judge.mock.calls], fullText: [...fullText.mock.calls], abstract: [...abstract.mock.calls] });
    }
    const [off, on] = runs;
    expect({ ...on!, result: withoutPanel(on!.result) }).toEqual(off);
    if (baseline !== undefined) {
      vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", "off");
      baseline.judge.mockClear();
      baseline.fullText.mockClear();
      baseline.abstract.mockClear();
      const baseCall = baseFundingGuidance !== undefined ? call : { ...call,
        key_sources: (call.key_sources as FinalizeResearchInput["key_sources"] | undefined)?.map(
          ({ funding: _funding, funding_quote: _quote, ...source }) => source),
      };
      const result = await baseline.finish(baseCall, "dev");
      const base = { result: withW239PanelWording(withCheckedDraftWording(withRequiredNextStepGuidance(withExpectedGuidance(result))), off!.result), judge: baseline.judge.mock.calls, fullText: baseline.fullText.mock.calls,
        abstract: baseline.abstract.mock.calls };
      const first = off!.result.content[0];
      expect(first?.type === "text" ? first.text.split("\n") : []).toEqual(
        expect.arrayContaining(decemberLessonGuidance(off!.result)),
      );
      // R2 intentionally adds a panel-only declaration count. For a base that predates funding, check its
      // exact field and summary line against these synthetic study declarations before comparing the rest.
      const declaredStudies = (call.key_sources as FinalizeResearchInput["key_sources"] | undefined) ?? [];
      const interested = declaredStudies.filter(({ funding }) => funding === "interested_party").length;
      const lesser = declaredStudies.filter(({ funding }) => funding === "lesser_tie").length;
      const expectedCount = interested + lesser === 0 ? undefined :
        `Study funding as declared: ${interested} of ${declaredStudies.length} key studies by parties with a stake in the result; ` +
        `${lesser} of ${declaredStudies.length} with a weaker tie to such a party.`;
      const previousCount = interested + lesser === 0 ? undefined :
        `Study funding declarations: ${interested} of ${declaredStudies.length} key studies by interested parties; ` +
        `${lesser} of ${declaredStudies.length} with a lesser tie.`;
      const countWords = expectedCount !== undefined && previousCount !== undefined &&
          base.result.structuredContent?.study_funding_count === previousCount
        ? [expectedCount, previousCount] as const : undefined;
      const countLine = expectedCount === undefined ? undefined : `${expectedCount} (For the panel; no further check.)`;
      if (baseFundingGuidance === undefined) {
        expect(base.result.structuredContent?.study_funding_count).toBeUndefined();
        expect(off!.result.structuredContent?.study_funding_count).toBe(expectedCount);
        const summary = first?.type === "text" ? first.text.split("\n") : [];
        expect(summary.filter((line) => line.startsWith("Study funding as declared:")))
          .toEqual(countLine === undefined ? [] : [countLine]);
        expect(off!.result.content).toContainEqual({ type: "text", text: JSON.stringify(withoutGuidanceField(off!.result.structuredContent!)) });
      }
      const comparableWire = (run: typeof base, fromBase = false) => {
        // #612 adds three lines to this summary with either explorer setting. Keep the exact-base comparison
        // for everything else, including every other text block and every provider call.
        const guidance = decemberLessonGuidance(run.result, fromBase);
        // W55's own_reading is put aside here, and its three wordings in the wire (W55_WORDINGS).
        const beforeFunding = run === off && baseFundingGuidance === undefined && expectedCount !== undefined;
        const withoutOwnReading = withoutPanel(fromBase ? withDeferredMissingSentenceNotes(run.result) : run.result, "own_reading");
        let result = beforeFunding ? withoutPanel(withoutOwnReading, "study_funding_count") : withoutOwnReading;
        if (result.structuredContent?.repair_plan !== undefined) {
          expect(result.structuredContent.repair_plan).toEqual(missingComparisonPlan);
          const retry = missingComparisonPlan.guidance;
          expect(result.content[0]).toMatchObject({ type: "text", text: expect.stringContaining("\n" + retry + "\n") });
          result = withoutPanel(result, "repair_plan");
          guidance.push(retry);
        }
        const content = result.content.map((block, index) => index === 0 && block.type === "text"
          ? { ...block, text: (fromBase || baseHasShortComparison ? block.text : withOldComparisonText(result, block.text)).split("\n")
            .filter((line) => !guidance.includes(line) && !(beforeFunding && line === countLine)).join("\n") }
          : block);
        // W140 permits only the delivery field to differ from the base.
        // The delivered copy can name a field or complete a sentence; compare every original byte as before.
        checkDelivery(result);
        let wire = JSON.stringify({ ...run, result: { ...result,
          structuredContent: withoutGuidanceField(result.structuredContent ?? {}), content } });
        if (run === off) wire = withBaseFundingWordings(wire, countWords);
        wire = withMainWordings(wire);
        const token = run.result.structuredContent?.round_token;
        if (typeof token === "string") {
          const round = readCheckRound(token, { secret: SAVED_SECRET, bind: roundBinding(String(call.research_target)),
            now: NOW }).previous;
          expect(round, "The replay must return a valid signed round token").toBeDefined();
          // This draft adds repeat-check diagnostics to the signed round token. Compare the rest of the
          // verified state, including pending research, wherever the token appears in the result.
          const { comparison: _comparison, ...sharedRound } = round!;
          // An approved request wording can change only its own declaration-step fingerprint. Keep all other
          // authenticated round fields, including the old step's repetition count, in the exact replay.
          if (fromBase) {
            const previous = (run.result.structuredContent?.next_steps ?? []) as string[];
            const sha = (text: string) => createHash("sha256").update(`declaration\u0000${text}`, "utf8").digest("hex").slice(0, 16);
            const changed = plainOutcomeWordingChanges(previous);
            sharedRound.steps = sharedRound.steps.map(([digest, count]) => [changed.find(({ before }) => sha(before) === digest)
              ? sha(changed.find(({ before }) => sha(before) === digest)!.after) : digest, count]);
          }
          wire = wire.replaceAll(token, `cr2~${Buffer.from(JSON.stringify(sharedRound)).toString("base64url")}`);
        }
        if (fromBase) {
          const oldExample = 'to continue, such as "Say “continue” and I\'ll read the two studies I couldn\'t open yet."';
          wire = wire.replace(JSON.stringify(oldExample).slice(1, -1), "to continue from the actual blocker");
          // The lead-search wording changed after the saved/base check. Adjust ONLY the old note and its derived
          // digest. Verify the old carry token, then compute the exactly expected new signed token; compare both
          // signature-derived state and every other byte, rather than discarding the carry token or the notes.
          const structured = run.result.structuredContent ?? {};
          // W171 C changes only the old automatic map-filing note. Keep the original receipt, state,
          // provider inputs, and every other byte in the exact-base comparison.
          const map = structured.research_map as { note?: string } | undefined;
          if (typeof map?.note === "string" && map.note.endsWith("Nothing here holds back the answer.")) {
            const oldTail = "Nothing here holds back the answer.";
            const newTail = oldTail + " AskRigor's library housekeeping is for the caller, not the person's answer or its limits. " +
              "Do not report a missing research map, card-shape refusal or the mechanics of filing. " +
              "If the person explicitly asked for or agreed to a save that did not succeed, tell them truthfully what was not saved. " +
              "Never claim a save succeeded without confirmation.";
            const oldNote = map.note;
            const newNote = oldNote.slice(0, -oldTail.length) + newTail;
            wire = wire.replaceAll(oldNote, newNote);
          }
          const noteChanges = Array.isArray(structured.notes) ? [...leadSearchWordingChanges(structured.notes as string[]),
            ...plainOutcomeWordingChanges(structured.notes as string[])] : [];
          const stepChanges = Array.isArray(structured.next_steps) ? plainOutcomeWordingChanges(structured.next_steps as string[]) : [];
          if (noteChanges.length !== 0) {
            const expected = expectedPlainOutcomeWording(expectedLeadSearchWording(structured));
            if (typeof structured.carry_forward === "string") {
              expect(verifyCarriedState(structured.carry_forward, { secret: SAVED_SECRET }))
                .toEqual({ ok: true, state: structured.carried });
              const newToken = issueCarriedState(carriedStateSchema.parse(expected.carried), { secret: SAVED_SECRET });
              expect(newToken).toBeDefined();
              wire = wire.replaceAll(structured.carry_forward, newToken!);
            }
          }
          for (const change of [...noteChanges, ...stepChanges]) {
            // Only the approved exact old message and digest differ. Keep both escaped wire renderings.
            for (const times of [2, 1]) wire = wire.replaceAll(escaped(change.before, times), escaped(change.after, times));
            wire = wire.replaceAll(change.beforeDigest, change.afterDigest);
          }
        }
        return JSON.parse(sinceBase?.(wire) ?? wire);
      };
      expect(comparableWire(off!), baseNote).toEqual(comparableWire(base, true));
      // This run holds each of W55's wordings wherever main's result has the one it replaces, and never main's.
      const [draftWire, mainWire] = [off!, base].map((run) => JSON.stringify(withoutDeliveryGuidance(run.result)));
      expect(FINAL_CHECK_RUNTIME_DESCRIPTION).toContain(W55_OWN_RECORD_CLAUSE);
      // W374 shortens only the approved funding paragraph on a keyed pass. Count the older W55
      // clause in the otherwise identical description, whether its funding paragraph is full or short.
      const keyedPass = passingResult(off!.result) && ((call.key_sources as unknown[] | undefined)?.length ?? 0) > 0;
      if (occurrences(draftWire!, FUNDING_PASS_POINTER) > 0) expect(keyedPass).toBe(true);
      const w55Wire = draftWire!.replaceAll(FUNDING_PASS_POINTER, FUNDING_INPUT_GUIDANCE);
      // For W55's separate historical description occurrence counts only, expand
      // the identical pointer on the archived base too; the wire above is exact.
      const baseW55Wire = baseHasSameFundingPassPointer
        ? mainWire!.replaceAll(FUNDING_PASS_POINTER, baseFundingGuidance!) : mainWire!;
      for (const [draft, main] of W55_WORDINGS) {
        expect(occurrences(w55Wire, main), main).toBe(0);
        expect(occurrences(w55Wire, draft), draft)
          .toBe(occurrences(baseW55Wire, withBaseFundingWordings(main)) +
            occurrences(baseW55Wire, withBaseFundingWordings(draft)));
      }
      if (passingResult(base.result)) {
        for (const [deferred, old] of MISSING_SENTENCE_WORDINGS) {
          expect(occurrences(draftWire!, old), old).toBe(0);
          expect(occurrences(draftWire!, deferred), deferred)
            .toBe(occurrences(mainWire!, old) + occurrences(mainWire!, deferred));
        }
      }
      // A draft with a Markdown link to a web address links a source, so its result counts it in own_reading.
      if (/\]\(https?:\/\//u.test(String(call.answer_draft ?? ""))) {
        expect(off!.result.structuredContent?.own_reading, "own_reading").toMatchObject({ linked: expect.any(Number) });
      }
    }
    return on!;
  }

  function bindPlainAnswer(call: Record<string, unknown>, account: string) {
    const receipt = verifyResearchReceipt(RECEIPTS.plain, SAVED_OPTIONS);
    if (!receipt.ok) throw new Error("Saved fixture receipt did not verify");
    return { ...call, receipts: (call.receipts as string[]).map((value) => value === RECEIPTS.plain
      ? issueResearchReceipt("plain_answer", { ...receipt.claims, acct: plainAnswerAccountBinding(SAVED_SECRET, account) },
        SAVED_OPTIONS) : value) };
  }

  // On a pull request GitHub sets ASKRIGOR_EXPLORER_BASE to main's commit (.github/workflows/ci.yml), and the tests above
  // then require main's result. Local runs left it unset, so the comparison never ran there and draft #680's 14
  // differences showed first on GitHub. So with the variable unset, outside GitHub Actions, the base is the main this
  // checkout starts from, `git merge-base HEAD origin/main`. With no origin/main or a shallow history that doesn't
  // resolve, and the comparison is left out as before. It is left out too when this branch merged a commit origin/main
  // doesn't hold (most often a newer main, fetched only with the branch), since main's own changes would then count as
  // this branch's. GitHub's runs are unchanged: there the variable alone decides (empty on a push to main, which leaves
  // the comparison out), and a variable set here, even empty, decides the same way.
  const configuredBase = process.env.ASKRIGOR_EXPLORER_BASE;
  const git = async (...args: string[]) => (await promisify(execFile)("git", args)).stdout.trim();
  async function localMainBase(): Promise<string | undefined> {
    try {
      const base = await git("merge-base", "HEAD", "origin/main");
      const merged = (await git("rev-list", "--merges", "--parents", `${base}..HEAD`)).split("\n")
        .flatMap((line) => line.split(" ").slice(2));
      for (const commit of merged) {
        if (await git("merge-base", "--is-ancestor", commit, "origin/main").then(() => false, () => true)) {
          console.warn(`The evidence replay is not compared with main: this branch merged ${commit.slice(0, 12)}, ` +
            "which origin/main doesn't hold. Fetch main to compare.");
          return undefined;
        }
      }
      return base;
    } catch {
      return undefined;
    }
  }
  let baseNote: string | undefined;
  let baseDirectory: string | undefined;
  let baseFundingGuidance: string | undefined;
  let baseHasSameFundingPassPointer = false;
  let baseHasShortComparison = false;
  let baseUsesUnscopedSourceLines = false;
  let baseUsesOldRefreshHint = false;
  let mainRegister: typeof registerTools | undefined;
  beforeAll(async () => {
    const baseRef = configuredBase !== undefined ? configuredBase || undefined
      : process.env.GITHUB_ACTIONS === "true" ? undefined : await localMainBase();
    if (baseRef === undefined) return;
    if (configuredBase === undefined) {
      baseNote = `Compared with main at ${baseRef.slice(0, 12)}, git merge-base HEAD origin/main. If this branch holds ` +
        "main commits that origin/main lacks, fetch main and run again.";
    }
    const run = promisify(execFile);
    const { stdout } = await run("git", ["rev-parse", "--verify", "--end-of-options", `${baseRef}^{commit}`]);
    baseDirectory = mkdtempSync(resolve(".explorer-replay-"));
    const archive = join(baseDirectory, "base.tar");
    await run("git", ["archive", "--output", archive, stdout.trim(),
      "apps/research-mcp", "packages", "protocols", "tsconfig.base.json"]);
    await run("tar", ["-xf", archive, "-C", baseDirectory]);
    const source = join(baseDirectory, "apps/research-mcp/src");
    ({ registerTools: mainRegister } = await import(/* @vite-ignore */ join(source, "register-tools.ts")));
    const baseGate: typeof import("../apps/research-mcp/src/research-finalization-gate.js") =
      await import(/* @vite-ignore */ join(source, "research-finalization-gate.ts"));
    // W213: only a pre-W173 base needs the old full-note heading and provenance wording.
    // Decide from the archived base itself, not its SHA or the current candidate.
    baseHasShortComparison = typeof baseGate.comparisonClosingGuidanceOf === "function";
    const baseMessages = await import(/* @vite-ignore */ join(source, "final-check-messages.ts"));
    baseUsesUnscopedSourceLines = baseMessages.FINAL_CHECK_RUNTIME_DESCRIPTION.includes("A key claim can carry a source line:");
    baseUsesOldRefreshHint = baseGate.TOOL_LIST_REFRESH_HINT.includes("If it has the field, its tool list is current:");
    const { finalizeResearchRuntimeInputSchema } = baseGate;
    const declared = finalizeResearchRuntimeInputSchema().shape.key_sources.safeParse([
      { id: AUDITED, status: "validated", read_depth: "full_text_audited", funding: "no_stake_found" },
    ]);
    if (declared.success && declared.data[0]?.funding === "no_stake_found") {
      // A base such as accepted #833 already has the full funding input guidance, not just
      // the earlier declaration prefix. Normalize both wires to the actual base version.
      const baseFunding = await import(/* @vite-ignore */ join(source, "study-funding.ts"));
      baseFundingGuidance = baseFunding.FUNDING_INPUT_GUIDANCE ?? baseFunding.FUNDING_DECLARATION_GUIDANCE;
      baseHasSameFundingPassPointer = baseFunding.FUNDING_PASS_POINTER === FUNDING_PASS_POINTER;
    }
  });
  afterAll(() => {
    if (baseDirectory !== undefined) rmSync(baseDirectory, { recursive: true, force: true });
  });

  it.runIf(configuredBase === "31b9ccfb64c6a3f13167b400be4c2025a22d1cab")(
    "W150 B7 exact pre-783 parent: passing, limited, refused with C off", async () => {
    const parent = "099425ffaaf37a87cc280c15a79fb71efe162a88";
    const run = promisify(execFile);
    // A hosted shallow checkout has only the PR merge ref and #855. Fetch the exact accepted
    // first parent for this one comparison; no provider, and no working-tree checkout.
    if (!(await git("cat-file", "-t", parent).then(() => true, () => false))) {
      await run("git", ["fetch", "--no-tags", "--depth=1", "origin", parent]);
    }
    const dir = mkdtempSync(resolve(".w150-b7-before-"));
    try {
      const archive = join(dir, "base.tar");
      await run("git", ["archive", "--output", archive, parent, "apps/research-mcp", "packages", "protocols", "tsconfig.base.json"]);
      await run("tar", ["-xf", archive, "-C", dir]);
      const source = join(dir, "apps/research-mcp/src");
      const { registerTools: previous } = await import(/* @vite-ignore */ join(source, "register-tools.ts")) as typeof import("../apps/research-mcp/src/register-tools.js");
      const { FINAL_CHECK_PANEL_RENDER_SOURCE: previousPanel } = await import(/* @vite-ignore */ join(source, "final-check-panel.ts")) as typeof import("../apps/research-mcp/src/final-check-panel.js");
      const before = await connector("/mcp", SECRET, previous, { signIn: { state: "accepted" } });
      const after = await connector("/mcp", SECRET, registerTools, { signIn: { state: "accepted" } });
      vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "off");
      vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", "off");
      vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "off");
      // W178: the exact accepted W171 wording is independent of the product implementation.
      // Only the existing missing-map note and its one corresponding text line may gain it.
      const w171Suffix = " AskRigor's library housekeeping is for the caller, not the person's answer or its limits. " +
        "Do not report a missing research map, card-shape refusal or the mechanics of filing. " +
        "If the person explicitly asked for or agreed to a save that did not succeed, tell them truthfully what was not saved. " +
        "Never claim a save succeeded without confirmation.";
      function withW171MapNote(result: CallToolResult): CallToolResult {
        const check = result.structuredContent;
        const map = check?.research_map as { status?: string; note?: string } | undefined;
        if (map?.status !== "not_filed" || typeof map.note !== "string" ||
            !map.note.endsWith("Nothing here holds back the answer.")) return result;
        const oldLine = "Research map: " + map.note;
        const first = result.content[0];
        if (first?.type !== "text") throw new Error("Expected the exact missing-map text block");
        const lines = first.text.split("\n");
        const index = lines.indexOf(oldLine);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(lines.lastIndexOf(oldLine)).toBe(index);
        const note = map.note + w171Suffix;
        lines[index] = "Research map: " + note;
        return { ...result, structuredContent: { ...check, research_map: { ...map, note } },
          content: [{ ...first, text: lines.join("\n") }, ...result.content.slice(1)] };
      }
      const expectedWire = (old: CallToolResult) => withW171MapNote(withCheckedDraftWording(old));

      // Run the same exact assertion on deliberate changes to a real, otherwise passing wire.
      // No mutated result reaches the production code or is treated as an allowed normalization.
      function proveW178Comparison(current: CallToolResult, expected: CallToolResult) {
        const map = current.structuredContent?.research_map as { note?: string } | undefined;
        const first = current.content[0];
        if (typeof map?.note !== "string" || first?.type !== "text")
          throw new Error("Expected the actual missing-map result for W178 proof");
        expect(map.note.endsWith(w171Suffix)).toBe(true);
        const exactLine = "Research map: " + map.note;
        const lines = first.text.split("\n");
        const index = lines.indexOf(exactLine);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(lines.lastIndexOf(exactLine)).toBe(index);
        const changedNote = map.note.slice(0, -1) + "!"; // exactly one changed character in the suffix
        lines[index] = "Research map: " + changedNote;
        const textMutant = { ...current, content: [{ ...first, text: lines.join("\n") }, ...current.content.slice(1)] };
        expect(() => expect(textMutant).toEqual(expected)).toThrow();
        const structuredMutant = structuredClone(current);
        (structuredMutant.structuredContent!.research_map as { note: string }).note = changedNote;
        expect(() => expect(structuredMutant).toEqual(expected)).toThrow();
        console.log("W178_TEST_REPAIR_CAUGHT changed suffix character (text and structured note independently)");

        const thirdPlace = structuredClone(current);
        const plain = thirdPlace.structuredContent?.plain_answer as { reason?: string } | undefined;
        if (typeof plain?.reason !== "string") throw new Error("Expected an unrelated plain-answer reason");
        plain.reason += w171Suffix;
        expect(() => expect(thirdPlace).toEqual(expected)).toThrow();
        console.log("W178_TEST_REPAIR_CAUGHT identical suffix in a third place");

        const otherNote = structuredClone(current);
        const notes = otherNote.structuredContent?.notes;
        if (!Array.isArray(notes) || typeof notes[0] !== "string")
          throw new Error("Expected an unrelated note in the limited result");
        notes[0] += " Changed.";
        expect(() => expect(otherNote).toEqual(expected)).toThrow();
        console.log("W178_TEST_REPAIR_CAUGHT changed unrelated note");
      }
      const cases = [
        ["ready", fixture({ not_relevant_basis: "emergency_before_triage", not_relevant_reason: "Synthetic emergency fixture.",
          answer_draft: "[Texte lu] [Étude](https://doi.org/10.1000/depth)." })],
        ["ready_with_limits", fixture({ later_inputs: { ai_readings: "caller" } })],
        ["not_ready", fixture({ receipts: [] })],
      ] as const;
      for (const [status, input] of cases) {
        const call = withSourceReading(input, { check: { secret: SECRET } });
        for (const run of [before, after]) { run.judge.mockClear(); run.fullText.mockClear(); run.abstract.mockClear(); }
        const old = await before.finish(call, "dev", true);
        const current = await after.finish(call, "dev", true);
        expect(old.structuredContent?.status).toBe(status);
        expect(current.structuredContent?.status).toBe(status);
        expect(current.structuredContent).not.toHaveProperty("panel_answer");
        // Exact wire comparison: the accepted #783 closing line and W171 missing-map suffix only.
        // No other token, evidence, draft, directions, extra field, or provider calls may differ.
        // These older-parent fixtures register no plain answer: W173 adds no wire difference here.
        // The only new permitted ending change is tested exactly in W173 below.
        expect(old.structuredContent?.plain_answer_note).toBeUndefined();
        expect(current.structuredContent?.plain_answer_note).toBeUndefined();
        const expected = expectedWire(old);
        expect(current).toEqual(expected);
        if (status === "ready_with_limits") proveW178Comparison(current, expected);
        expect(after.judge.mock.calls).toEqual(before.judge.mock.calls);
        expect(after.fullText.mock.calls).toEqual(before.fullText.mock.calls);
        expect(after.abstract.mock.calls).toEqual(before.abstract.mock.calls);
        const doc = documentShim();
        runInNewContext(previousPanel + "\nrenderFinalCheck(document, result);", { document: doc, result: old.structuredContent, URL });
        const now = render(current.structuredContent);
        if (status === "not_ready") {
          expect(now.textContent).toBe(doc.root.textContent);
          expect(now.all("pre")).toEqual([]);
        } else {
          const exact = fold(now, "The draft AskRigor checked, word for word");
          expect(exact.getAttribute("open")).toBeUndefined();
          expect(exact.all("pre")[0]!.textContent).toBe(current.structuredContent?.checked_answer);
          // Remove only the new, closed exact-draft fold; compare every other panel child in order
          // with the narrowly authorized wording changes, rather than discard the entire panel.
          const approved = (text: string) => text
            .replace("✓ Checked by AskRigor's final check.", "✓ AskRigor checked a draft of this answer. The answer in the chat may be worded differently.")
            .replace(/✓ Checked by AskRigor's final check, with (\d+ limits? below\.)/u,
              "✓ AskRigor checked a draft of this answer, with $1 The answer in the chat may be worded differently.")
            .replace("the figures shown match", "the figures shown in the checked draft match")
            .replace("compared with this one", "compared with the checked draft")
            .replace("How this answer differs from a quick answer", "How the checked draft differs from a quick answer")
            .replace("The answer AskRigor checked gives no figures, so any figure in the answer", "The checked draft gives no figures, so any figure in the chat answer")
            .replace("Figures in the answer AskRigor checked:", "Figures in the checked draft:")
            .replace("Any other figure in the answer", "Any other figure in the chat answer")
            .replace(", and this answer's ", ", and the checked draft's ")
            .replace("this isn't one of the answer's key sources", "this isn't one of the checked draft's key sources")
            .replace(/(the sources? at | of )this answer's /gu, "$1the checked draft's ")
            .replace("Other studies the answer links, as AskRigor's receipts show them:", "Other studies the checked draft links, as AskRigor's receipts show them:");
          expect(now.children.filter(child => child !== exact).map(child => child.textContent))
            .toEqual(doc.root.children.map(child => approved(child.textContent)));

        }
        console.log("W150_B7_OFF " + JSON.stringify({ status, oldLine: old.structuredContent?.check_line ?? null,
          newLine: current.structuredContent?.check_line ?? null, remainingWireEqual: true,
          previousPanel: doc.root.children.map(child => child.textContent),
          joinedPanel: now.children.map(child => child.textContent) }));
      }
      // A signed round at the limit, using the parent's own tracker so both builds accept the
      // identical token (without the C-only marker). The draft otherwise passes.
      const priorRounds = await import(/* @vite-ignore */ join(source, "check-rounds.ts")) as typeof import("../apps/research-mcp/src/check-rounds.js");
      const input = fixture({ answer_draft: fixture().answer_draft + "\nChanged again." });
      const roundOptions = { secret: SECRET, bind: priorRounds.roundBinding(input.research_target), now: NOW };
      let token: string | undefined;
      for (let number = 1; number <= 10; number++) {
        const round = priorRounds.advanceCheckRound([], { ...roundOptions,
          call: priorRounds.readCheckRound(token, roundOptions), countRound: true });
        expect(round).toMatchObject({ status: "open", round: number });
        if (round.status !== "open") throw new Error("Could not prepare the signed prior round");
        token = round.token;
      }
      const call = withSourceReading({ ...input, round_token: token }, { check: { secret: SECRET } });
      const old = await before.finish(call, "dev", true);
      const off = await after.finish(call, "dev", true);
      expect(old.structuredContent).toMatchObject({ status: "ready_with_limits", round: { number: 10, limit: 10 },
        turn_already_passed: true, next_steps: [] });
      expect(off).toEqual(expectedWire(old));
      vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
      expect((await after.setPanelWindow()).structuredContent).toMatchObject({ ok: true, researchTrial: { panelAnswer: true } });
      const stopped = await after.finish(call, "dev", true);
      expect(stopped.structuredContent).toMatchObject({ status: "stopped", round: { number: 10, limit: 10 }, next_steps: [] });
      expect(stopped.structuredContent).not.toHaveProperty("repair_plan");
      expect(JSON.stringify(stopped)).not.toContain("correct_call_inputs");
      console.log("W150_B7_ROUND_LIMIT " + JSON.stringify({ offMatchesParentExceptApprovedWording: true,
        previousStatus: old.structuredContent?.status, offStatus: off.structuredContent?.status,
        onStatus: stopped.structuredContent?.status, labelAbsent: true }));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);

  // W173: actual served handlers, fixed signed receipts, no provider calls. Pin the complete comparison
  // and all other result bytes to the accepted base; the selected positions are in note order, not input order.
  const W173_BASE = "81bb697e4a40f608b19ba5bb23551be75e8b191a";
  const W173_NONE = "Say nothing about the quick answer: no change or confirmation in `plain_answer_note` is credited. " +
    "In the answer's language, name one decision-changing unchecked or unbacked point, if any, and call it unchecked or unbacked. " +
    "No new check is needed.";
  const W173_CONTINUE = "The full comparison is in `plain_answer_note`; no closing comparison while research continues.";
  const W173_SELECTED = (list: string, all = false) =>
    "Before the check line, say in one or two short, plain sentences in the answer's language " +
    (all ? "that this research confirmed all registered points of the quick answer" :
      list.startsWith("confirmed") ? "that this research confirmed the following points of the registered quick answer" :
      "what this research changed compared with the registered quick answer") +
    ". Use only these points of `plain_answer_note`, in its order: " + list + ". " +
    (all ? "Don't copy the note or its quotations. " : "Don't copy the note, its quotations or the list of unchecked points. " +
      "Name one unchecked or unbacked point only if it changes action, and call it unchecked or unbacked. " +
      "If figures went unchecked, say so in that sentence. ") +
    "This needs no new final check.";
  const W173_FIRST = (result: CallToolResult) => {
    const block = result.content[0];
    if (block?.type !== "text") throw Error("No text result");
    return block.text;
  };
  function w173Assert(result: CallToolResult, expected: string, chatgpt = false) {
    expect(result.structuredContent?.status).toMatch(/^ready(?:_with_limits)?$/);
    const note = result.structuredContent?.plain_answer_note;
    expect(typeof note).toBe("string");
    // W207: render the actual received note, not a substitute fixture. The fold must hold it all.
    // This is the shared renderer for panel-capable ChatGPT and Claude hosts; text clients still receive the note.
    // #783 already renamed this fold on the joined head; assert the exact approved title and the full note.
    const difference = fold(render(result.structuredContent), "How the checked draft differs from a quick answer");
    expect(difference.children[2]?.textContent).toBe(note);
    const text = W173_FIRST(result);
    expect(text).toContain(`\n${expected}\n${note}`);
    expect(text).not.toContain(oldComparisonHeading(result));
    expect(text.split(expected)).toHaveLength(2);
    const directions = (result.structuredContent?.ai_guidance as string[] | undefined ?? [])
      .filter(line => line.includes("`plain_answer_note`"));
    expect(directions).toEqual(chatgpt ? [] : [expected]);
    expect(expected.split(/\s+/u).length).toBeLessThanOrEqual(expected === W173_NONE ? 40 : 90);
    const end = expected === W173_CONTINUE ? text.indexOf("Remaining work:") : text.indexOf("\nEnd the answer with this line, as written");
    expect(end).toBeGreaterThan(text.indexOf(expected));
  }
  function w173Compare(before: CallToolResult, after: CallToolResult, direction: string | undefined, label: string) {
    const oldData = before.structuredContent ?? {};
    const newData = after.structuredContent ?? {};
    // The folded panel, full note, receipts, check state and every other structured field are identical.
    expect(withoutGuidanceField(newData), label).toEqual(withoutGuidanceField(oldData));
    const oldProvenance = "Keep these details with the saved comparison too.";
    const newProvenance = "Keep these details if saving the full comparison.";
    const oldHeading = oldComparisonHeading(before);
    const note = oldData.plain_answer_note;
    const content = before.content.map((block, index) => index === 0 && block.type === "text" && direction !== undefined
      ? { ...block, text: block.text.replace(`\n${oldHeading}${note}`, `\n${direction}\n${note}`)
          .replace(oldProvenance, newProvenance) } : block);
    const expected = { ...before, content, structuredContent: oldData.ai_guidance === undefined ? oldData : {
      ...oldData, ai_guidance: (oldData.ai_guidance as string[]).map(line =>
        line === oldHeading.trim() + " `plain_answer_note`." && direction !== undefined ? direction
          : line === oldProvenance && direction !== undefined ? newProvenance : line),
    } };
    expect(after, label).toEqual(expected);
    const size = (result: CallToolResult) => Buffer.byteLength(JSON.stringify(result), "utf8");
    console.log("W173_MEASUREMENT " + JSON.stringify({ case: label, before: size(before), after: size(after) }));
    // The coordinator prefers complete sentences to the byte ceiling for selected points. Every other byte
    // was required to match above; the no-credit, continuation and no-comparison branches still do not grow.
    if (direction === undefined || direction === W173_NONE || direction === W173_CONTINUE)
      expect(size(after), label).toBeLessThanOrEqual(size(before));
  }
  type W173Comparison = NonNullable<FinalizeResearchInput["plain_answer_comparison"]>;
  const w173Point = (index: 0 | 1, outcome: "corrected" | "qualified" | "confirmed", sentence = false): W173Comparison[number] =>
    ({ claim: CLAIMS[index], outcome, answer_quote: index === 0 ? QUOTES.slower : QUOTES.daily, sources: [AUDITED],
      ...(sentence ? { source_sentence: AUDITED_SENTENCE } : {}) }) as W173Comparison[number];
  const w173Unchecked = (index: 0 | 1): W173Comparison[number] => ({ claim: CLAIMS[index], outcome: "not_checked" });
  const w173Cases: { name: string; comparison: W173Comparison; expected: string; dev?: boolean }[] = [
    { name: "changed and confirmed, reversed input", comparison: [w173Point(1, "confirmed"), w173Point(0, "corrected")],
      expected: W173_SELECTED("corrected 1") },
    { name: "changed and limited, reversed input", comparison: [w173Point(0, "qualified"), w173Point(1, "corrected")],
      expected: W173_SELECTED("corrected 1; limited 2") },
    { name: "limited", comparison: [w173Unchecked(0), w173Point(1, "qualified")], expected: W173_SELECTED("limited 1") },
    { name: "some confirmed", comparison: [w173Unchecked(0), w173Point(1, "confirmed")], expected: W173_SELECTED("confirmed 1") },
    { name: "all confirmed", comparison: [w173Point(0, "confirmed"), w173Point(1, "confirmed")],
      expected: W173_SELECTED("confirmed 1 and 2", true) },
    { name: "all unchecked", comparison: [w173Unchecked(0), w173Unchecked(1)], expected: W173_NONE },
    { name: "unbacked claimed confirmation", comparison: [{ claim: CLAIMS[0], outcome: "confirmed" }, w173Unchecked(1)],
      expected: W173_NONE },
    { name: "dev AI-only attribution", comparison: [w173Point(0, "confirmed"), w173Point(1, "confirmed")],
      expected: W173_NONE, dev: true },
    { name: "dev second point has own text", comparison: [w173Point(0, "confirmed"), w173Point(1, "confirmed", true)],
      expected: W173_SELECTED("confirmed 2"), dev: true },
    { name: "dev both points have own text", comparison: [w173Point(0, "confirmed", true), w173Point(1, "confirmed", true)],
      expected: W173_SELECTED("confirmed 1 and 2", true), dev: true },
  ];
  const w173Surfaces = [
    { name: "ChatGPT", surface: "/mcp", chatgpt: true, lean: false },
    { name: "generic text", surface: "/mcp", chatgpt: false, lean: false },
    { name: "Claude", surface: "/mcp/claude", chatgpt: false, lean: false },
    { name: "lean", surface: "/mcp", chatgpt: true, lean: true },
  ] as const;
  it("W203: short ending off and on, full disclosure in the checked trial panel", async () => {
    const runtime = await connector("/mcp", SAVED_SECRET, registerTools, { signIn: { state: "accepted" } });
    vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", "dev");
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "off");
    const test = w173Cases[0]!;
    const input = bindPlainAnswer(comparisonCall(["audited"], test.comparison), runtime.account);
    for (const mode of ["off", "on", "trial"]) {
      vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", mode);
      if (mode === "trial") expect((await runtime.setPanelWindow()).structuredContent?.ok).toBe(true);
      const result = await runtime.finish(input, "dev", true);
      checkDelivery(result);
      const note = result.structuredContent?.plain_answer_note;
      expect(typeof note).toBe("string");
      if (mode === "trial") {
        expect(result.structuredContent?.panel_answer).toMatchObject({ state: "checked" });
        expect(W173_FIRST(result)).toContain("\nPanel disclosure: " + note);
        expect(W173_FIRST(result)).not.toContain(test.expected);
        expect(W173_FIRST(result)).not.toContain("Keep these details if saving the full comparison.");
      } else {
        expect(result.structuredContent).not.toHaveProperty("panel_answer");
        w173Assert(result, test.expected, true);
        expect(W173_FIRST(result)).toContain("Keep these details if saving the full comparison.");
      }
      expect(W173_FIRST(result)).not.toContain(oldComparisonHeading(result));
    }
  });

  it.each(w173Surfaces)("W173 selected comparison, exact wire on $name", async ({ name, surface, chatgpt, lean }) => {
    const runtime = await connector(surface, SAVED_SECRET, registerTools, { leanCatalog: lean });
    const exactBase = configuredBase === W173_BASE;
    const baseline = exactBase && mainRegister !== undefined
      ? await connector(surface, SAVED_SECRET, mainRegister, { leanCatalog: lean }) : undefined;
    if (exactBase) expect(baseline).toBeDefined();
    const extra = chatgpt ? { _meta: { "openai/locale": "fr" } } : {};
    vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", "dev");
    for (const test of w173Cases) {
      vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", test.dev ? "dev" : "off");
      const seed = comparisonCall(["audited"], test.dev ? undefined : test.comparison);
      const call = test.dev ? { ...seed, later_inputs: { ...seed.later_inputs as object, plain_answer_comparison: test.comparison } } : seed;
      const result = await runtime.finish(bindPlainAnswer(call, runtime.account), "dev", extra);
      w173Assert(result, test.expected, chatgpt);
      checkDelivery(result);
      expect(W173_FIRST(result)).toContain("Keep these details if saving the full comparison.");
      if (test.name === "dev AI-only attribution") expect(result.structuredContent?.plain_answer_note).toContain("The AI says");
      if (baseline !== undefined) {
        const old = await baseline.finish(bindPlainAnswer(call, baseline.account), "dev", extra);
        w173Compare(old, result, test.expected, name + ": " + test.name);
      }
      if (test.name === "all unchecked") {
        // Deliberately replace the selected direction in *both* delivered halves: good delivery cannot hide a wrong choice.
        const wrong = W173_SELECTED("confirmed 1 and 2", true);
        const mutant = { ...result,
          content: result.content.map((block, index) => index === 0 && block.type === "text"
            ? { ...block, text: block.text.replace(test.expected, wrong) } : block),
          structuredContent: result.structuredContent?.ai_guidance === undefined ? result.structuredContent : {
            ...result.structuredContent, ai_guidance: (result.structuredContent.ai_guidance as string[])
              .map(line => line === test.expected ? wrong : line),
          },
        };
        expect(() => w173Assert(mutant, W173_NONE, chatgpt)).toThrow();
      }
    }
  });

  it("W173 measures the maximum five-point mixed list on ChatGPT", async () => {
    const runtime = await connector("/mcp", SAVED_SECRET);
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "off");
    const extra = { _meta: { "openai/locale": "en" } };
    const labels = ["alpha", "beta", "gamma", "delta", "epsilon"];
    const claims = labels.map(label => `The synthetic ${label} result is strong.`);
    const quotes = labels.map(label => `The synthetic ${label} result is uncertain.`);
    const comparison: W173Comparison = claims.map((claim, index) => ({ claim,
      outcome: index === 4 ? "qualified" : "corrected", answer_quote: quotes[index]!, sources: [AUDITED] }));
    const seed = comparisonCall(["audited"], comparison, {
      answer_draft: `[Audited trial](https://doi.org/${AUDITED}) was audited in full.\n\n${quotes.join(" ")}`,
    });
    const call = (account: string) => {
      const receipt = verifyResearchReceipt(RECEIPTS.plain, SAVED_OPTIONS);
      if (!receipt.ok) throw Error("Fixture receipt did not verify");
      return { ...seed, receipts: [issueResearchReceipt("plain_answer", { ...receipt.claims,
        acct: plainAnswerAccountBinding(SAVED_SECRET, account), claims: claims.map(plainAnswerClaimDigest),
        text: createHash("sha256").update(claims.join(" ")).digest("hex") }, SAVED_OPTIONS), RECEIPTS.audited] };
    };
    const after = await runtime.finish(call(runtime.account), "dev", extra);
    const expected = W173_SELECTED("corrected 1, 2, 3 and 4; limited 5");
    w173Assert(after, expected, true);
    if (configuredBase === W173_BASE && mainRegister !== undefined) {
      const baseline = await connector("/mcp", SAVED_SECRET, mainRegister);
      w173Compare(await baseline.finish(call(baseline.account), "dev", extra), after, expected, "ChatGPT maximum list");
    }
  });

  it("W173 an authorized unfinished pass is not a closing comparison", async () => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "off");
    const seed = comparisonCall(["abstract"], [w173Unchecked(0), w173Unchecked(1)]);
    const granted = (account: string) => {
      const call = bindPlainAnswer(seed, account);
      const receipt = verifyResearchReceipt((call.receipts as string[])[0]!, SAVED_OPTIONS);
      if (!receipt.ok) throw Error("Fixture receipt did not verify");
      return { ...call, receipts: [issueResearchReceipt("plain_answer", { ...receipt.claims, fr: "1" }, SAVED_OPTIONS),
        ...(call.receipts as string[]).slice(1)], later_inputs: { ...seed.later_inputs as object,
        full_research_pending: [{ kind: "key_study", index: 0 }] } };
    };
    const result = await runtime.finish(granted(runtime.account), "dev");
    expect(result.structuredContent?.full_research_next).toBeDefined();
    w173Assert(result, W173_CONTINUE);
    if (configuredBase === W173_BASE && mainRegister !== undefined) {
      const baseline = await connector("/mcp/claude", SAVED_SECRET, mainRegister);
      w173Compare(await baseline.finish(granted(baseline.account), "dev"), result, W173_CONTINUE, "authorized pending");
    }
  });

  it("W173 legacy Gemini has no registered comparison and no closing direction", async () => {
    const runtime = await connector("/mcp/gemini", SAVED_SECRET);
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "off");
    const call = comparisonCall(["audited"], [w173Unchecked(0), w173Unchecked(1)]);
    const result = await runtime.finish(bindPlainAnswer(call, runtime.account), "dev");
    expect(result.structuredContent?.status).toMatch(/^ready(?:_with_limits)?$/);
    expect(result.structuredContent).not.toHaveProperty("plain_answer_note");
    expect(JSON.stringify(result)).not.toContain("`plain_answer_note`");
    if (configuredBase === W173_BASE && mainRegister !== undefined) {
      const baseline = await connector("/mcp/gemini", SAVED_SECRET, mainRegister);
      w173Compare(await baseline.finish(bindPlainAnswer(call, baseline.account), "dev"), result, undefined, "Gemini legacy");
    }
  });

  it("W173 slim Gemini's successful text-only check has no comparison", async () => {
    const oldConfig = { geminiFinalCheckEnabled: true };
    const runtime = await connector("/mcp/gemini", SAVED_SECRET, registerTools, oldConfig);
    const binding = { secret: SAVED_SECRET, account: "dev", route: GEMINI_RUN_ROUTE } as const;
    const now = NOW.getTime() - 1_000;
    const run = issueGeminiRun(binding, now);
    const opened = openGeminiRun(binding, run, now)!;
    const url = `https://pubmed.ncbi.nlm.nih.gov/${ABSTRACT_PMID}/`;
    const evidence = geminiResultEvidence("fetch_pubmed_record", {}, {
      access_status: "complete", data: { pmid: ABSTRACT_PMID, doi: ABSTRACT_DOI, abstract: ABSTRACT_SENTENCE },
    }, false);
    const receipt = signGeminiResult(binding, opened, { ...evidence, tool: "fetch_pubmed_record",
      started: now + 100, issued: now + 101 })!;
    const quote = "I read the abstract.";
    const input = { answer_draft: `${quote} [Study](${url}).`, run, receipts: [receipt],
      key_sources: [{ id: `PMID:${ABSTRACT_PMID}`, url, depth: "abstract", quote }], sections: [] };
    const result = await runtime.finish(input, "dev");
    expect(result.structuredContent?.status).toBe("passed");
    expect(JSON.stringify(result)).not.toContain("`plain_answer_note`");
    if (configuredBase === W173_BASE && mainRegister !== undefined) {
      const baseline = await connector("/mcp/gemini", SAVED_SECRET, mainRegister, oldConfig);
      w173Compare(await baseline.finish(input, "dev"), result, undefined, "Gemini slim");
    }
  });

  it("W173 all five served lists are byte-for-byte the accepted base", async () => {
    if (configuredBase !== W173_BASE) return; // This comparison is pinned to the accepted head, not a moving main.
    expect(baseDirectory).toBeDefined();
    const { createAskRigorServer: baseServer }: typeof import("../apps/research-mcp/src/server.js") =
      await import(/* @vite-ignore */ join(baseDirectory!, "apps/research-mcp/src/server.ts"));
    for (const [name, surface, lean, gemini] of [
      ["ChatGPT", "/mcp", false, "off"], ["lean", "/mcp", true, "off"],
      ["Claude", "/mcp/claude", false, "off"], ["Gemini legacy", "/mcp/gemini", false, "off"],
      ["Gemini slim", "/mcp/gemini", false, "on"],
    ] as const) {
      const mode = surface === "/mcp/gemini" ? "gemini" : "standard";
      const options = { mcpSurface: surface, leanCatalog: lean, geminiFinalCheckMode: gemini };
      const before = JSON.stringify(await servedToolList(baseServer(mode, options)));
      const after = JSON.stringify(await servedToolList(createAskRigorServer(mode, options)));
      expect(after, name).toBe(before);
      console.log("W173_TOOL_LIST " + JSON.stringify({ name, bytes: Buffer.byteLength(after),
        sha256: createHash("sha256").update(after).digest("hex") }));
    }
  });

  // W139: measure the complete registered-tool response, not an isolated projection. This
  // fixture has precisely N missing funding declarations; every other declaration and receipt
  // is identical between the exact PR base and the candidate. All operations are synthetic.
  it.each([1, 3, 8])("W139 complete wire, %i open steps, and passing control", async (count) => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    const exactBase = configuredBase === "b9233fa3f8ad6e9655287d23ea1581f3ee3b60db";
    const baseline = exactBase && mainRegister !== undefined
      ? await connector("/mcp/claude", SAVED_SECRET, mainRegister) : undefined;
    if (exactBase) expect(baseline).toBeDefined();
    vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", "off");
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "off");
    const ids = Array.from({ length: count }, (_, i) => "10.1000/w139-" + (i + 1));
    const key_sources = ids.map((id, i) => ({
      id, status: "validated" as const, read_depth: "full_text_audited" as const,
      funding: "not_checked" as const, answer_marker: "Study " + (i + 1)
    }));
    const complete = withSourceReading(fixture({
      receipts: ids.map(doi => issueResearchReceipt("study_audit", { doi, content: "a".repeat(16) },
        { secret: SAVED_SECRET })),
      key_sources,
      answer_draft: ids.map((id, i) => "[Study " + (i + 1) + "](https://doi.org/" + id + ").").join(" ") +
        "\n\n" + communitySkipCaveat("Synthetic fixture isolates structural reading-depth checks."),
    }), { check: { secret: SAVED_SECRET } });
    const open = { ...complete, key_sources: key_sources.map(({ funding: _funding, ...source }) => source) };
    const after = await joinedInventory("blocked check with repair plan", () => runtime.finish(open));
    const plan = after.structuredContent?.repair_plan as FinalizeResearchOutput["repair_plan"];
    expect(after.structuredContent?.status).toBe("not_ready");
    const steps = after.structuredContent?.next_steps as string[];
    expect(steps).toHaveLength(count);
    expect(plan?.required).toEqual([{ action: "declare_study_funding", next_step_indexes: ids.map((_, i) => i) }]);
    ids.forEach((id, i) => expect(steps[i]).toContain("Give key_sources.funding for " + id));
    expect(after.content[0]).toMatchObject({ type: "text", text: expect.stringContaining(plan!.guidance) });
    expect(after.content).toContainEqual({ type: "text", text: JSON.stringify(withoutGuidanceField(after.structuredContent!)) });
    const passing = await runtime.finish(complete);
    const selfTest = "This is only a first look: one stretch without and one with can't tell the remedy from time, luck or hope. For a fair test, see [Testing a remedy on yourself](https://askrigor.com/test-it-yourself/).";
    const proposed = "Track time spent on a harmless task for one stretch without and one with a changed schedule.";
    const caveat = "In an unblinded test, the person knows what they took or did, so expectation, effort and practice can produce a change; the test alone cannot show what caused it.";
    const selfTestResult = await joinedInventory("passing check with self-test line", () => runtime.finish({
      ...complete, answer_draft: complete.answer_draft + "\n\n" + proposed + "\n" + selfTest + "\n" + caveat,
      proposed_tests: [{ quote: proposed, blinded: false }]
    }));
    expect(["ready", "ready_with_limits"]).toContain(selfTestResult.structuredContent?.status);
    // Unblinded-test wording is a limit, not one of the as-written caveats.
    expect(selfTestResult.structuredContent?.limits).toContain(caveat);
    expect(JSON.stringify(selfTestResult.structuredContent?.ai_guidance ?? [])).not.toContain(caveat);
    expect(["ready", "ready_with_limits"]).toContain(passing.structuredContent?.status);
    expect(passing.structuredContent?.repair_plan).toBeUndefined();
    if (baseline !== undefined) {
      const before = await baseline.finish(open);
      expect(before.structuredContent?.status).toBe("not_ready");
      expect((before.structuredContent?.next_steps as string[]).map(plainOutcomeRequestWording)).toEqual(steps);
      const previousPassing = await baseline.finish(complete);
      expect(JSON.stringify(passing)).toBe(JSON.stringify(previousPassing));
      const size = (result: CallToolResult) => JSON.stringify(result).length;
      console.log("W139_MEASUREMENT " + JSON.stringify({
        surface: "/mcp/claude", open_steps: count, base: size(before), candidate: size(after),
        added: size(after) - size(before), passing: size(passing), passing_base: size(previousPassing)
      }));
    }
  });

  it("W142 refused comparison keeps the notes and indexes every repair once", async () => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    vi.stubEnv("ASKRIGOR_EVIDENCE_EXPLORER", "off");
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "off");
    const saved = OFF_CASES.find(({name}) => name === "sentence in later_inputs")!;
    const input = bindPlainAnswer(saved.call, runtime.account);
    const result = await runtime.finish(input, "dev");
    const data = result.structuredContent!;
    expect(data.status).toBe("not_ready");
    expect(data.repair_plan).toEqual(missingComparisonPlan);
    const plan = data.repair_plan as NonNullable<FinalizeResearchOutput["repair_plan"]>;
    const steps = data.next_steps as string[];
    const indexed = plan.required.flatMap(entry => entry.next_step_indexes);
    expect(indexed).toEqual(steps.map((_, index) => index));
    expect(new Set(steps).size).toBe(steps.length);
    expect(Array.isArray(data.notes)).toBe(true);
    if (mainRegister !== undefined) {
      const old = await connector("/mcp/claude", SAVED_SECRET, mainRegister);
      const before = await old.finish(bindPlainAnswer(saved.call, old.account), "dev");
      expect(before.structuredContent?.status).toBe("not_ready");
      expect((before.structuredContent?.next_steps as string[]).map(plainOutcomeRequestWording)).toEqual(steps);
      console.log("W142_REFUSAL "+JSON.stringify({base:configuredBase,
        before:JSON.stringify(before).length,after:JSON.stringify(result).length,
        oldNotes:before.structuredContent?.notes,notes:data.notes,steps,repair:plan.required}));
    }
  });

  it.each(OFF_CASES)("returns the same wire result and provider inputs for saved $name", async ({ call }) => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    const baseline = mainRegister === undefined ? undefined : await connector("/mcp/claude", SAVED_SECRET, mainRegister);
    for (const comparison of ["off", "dev"]) {
      vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", comparison);
      await compareSwitch(bindPlainAnswer(call, runtime.account), runtime, baseline);
    }
  });

  it("keeps the PMID lookup that verifies a quote when its DOI already has an explorer row", async () => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    const baseline = mainRegister === undefined ? undefined : await connector("/mcp/claude", SAVED_SECRET, mainRegister);
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "dev");
    const seed = comparisonCall(["audited"], undefined);
    const search = issueResearchReceipt("literature_search", {
      src: "europepmc", ids: [AUDITED, ABSTRACT_PMID], rg: ["0.1"], ret: "1", t: 2_000,
    }, SAVED_OPTIONS);
    const record = issueResearchReceipt("pubmed_record", { pmid: ABSTRACT_PMID, abs: "1" }, SAVED_OPTIONS);
    const call = bindPlainAnswer({ ...seed, receipts: [RECEIPTS.plain, RECEIPTS.audited, search, record],
      later_inputs: { ...(seed.later_inputs as object), plain_answer_comparison: [
        { claim: CLAIMS[0], outcome: "qualified", answer_quote: QUOTES.uncommon, sources: [AUDITED, ABSTRACT_PMID],
          source_sentence: ABSTRACT_SENTENCE },
        { claim: CLAIMS[1], outcome: "not_checked" },
      ] },
    }, runtime.account);
    const run = await compareSwitch(call, runtime, baseline);
    expect(run.fullText).toEqual([[HANDLE_AUDITED]]);
    expect(run.abstract).toEqual([[ABSTRACT_PMID]]);
    expect(run.result.structuredContent?.plain_answer_note).toContain(ABSTRACT_SENTENCE);
    expect(run.result.structuredContent?.evidence_explorer).toMatchObject({ rows: [
      { name: `"Audited trial" (${AUDITED})`, depth: "full_text",
        quotes: ["Claim 0 · Closing comparison sentence found in the source’s abstract (Results)."] },
    ] });
  });

  it("counts comparison papers separately in the explorer when their landing page is shared", async () => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    const baseline = mainRegister === undefined ? undefined : await connector("/mcp/claude", SAVED_SECRET, mainRegister);
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "dev");
    const seed = comparisonCall([], undefined);
    const shared = "https://journal.example/issue/shared";
    const audit = issueResearchReceipt("study_audit", { doi: AUDITED, url: shared, handle: HANDLE_AUDITED }, SAVED_OPTIONS);
    const record = issueResearchReceipt("pubmed_record", {
      pmid: ABSTRACT_PMID, doi: ABSTRACT_DOI, url: shared, abs: "1",
    }, SAVED_OPTIONS);
    const call = bindPlainAnswer({ ...seed, receipts: [RECEIPTS.plain, audit, record],
      later_inputs: { ...(seed.later_inputs as object), plain_answer_comparison: [
        { claim: CLAIMS[0], outcome: "confirmed", answer_quote: QUOTES.slower, sources: [ABSTRACT_PMID, AUDITED],
          source_sentence: AUDITED_SENTENCE },
        { claim: CLAIMS[1], outcome: "not_checked" },
      ] },
    }, runtime.account);
    // The note counts each paper once (#596), so these two are counted apart although they share a landing page, as
    // the explorer's rows are. Code from before that count joins them into one audited study: that clause is put aside
    // when this run is compared with the base, and every other byte and provider call must still match.
    const counted = "from a full-text audit of 1 study and the abstract of 1 study";
    const run = await compareSwitch(call, runtime, baseline,
      (wire) => wire.replaceAll(counted, "from a full-text audit of 1 study"));
    // W111: comparison-only papers are still study evidence even with no key_sources.
    // The short-answer result must not strip their full declaration guidance.
    expect((run.result.content[0] as { text: string }).text).toContain(FUNDING_INPUT_GUIDANCE);
    expect(run.result.structuredContent?.plain_answer_note).toContain(`This research confirmed that, ${counted}: `);
    const panel = run.result.structuredContent?.evidence_explorer;
    expect(panel).toMatchObject({ rows: [
      { name: ABSTRACT_PMID, depth: "abstract_only", ambiguous: true, quotes: [] },
      { name: AUDITED, depth: "full_text", ambiguous: true,
        quotes: ["Claim 0 · Closing comparison sentence found in the source’s full text (Results)."] },
    ], plain_text: expect.stringContaining("All (2) · Full text (1) · Abstract only (1) · Other (0)") });
  });

  it.each([true, false])("shows a fetched abstract absent from the final-check list (quote match %s)", async (matched) => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    const baseline = mainRegister === undefined ? undefined : await connector("/mcp/claude", SAVED_SECRET, mainRegister);
    const seed = comparisonCall(["audited"], undefined);
    const shared = "https://example.org/journal/landing";
    const expiredHandle = "expired-synthetic-copy";
    const call = {
      ...seed,
      receipts: [
        issueResearchReceipt("study_audit", { doi: AUDITED, url: shared, handle: expiredHandle }, SAVED_OPTIONS),
        issueResearchReceipt("pubmed_record", { doi: ABSTRACT_DOI, pmid: ABSTRACT_PMID, url: shared, abs: "0" },
          SAVED_OPTIONS),
      ],
      answer_draft: `${seed.answer_draft}\n\n[Second paper](https://doi.org/${ABSTRACT_DOI}).`,
      later_inputs: { ...(seed.later_inputs as object), source_lines: [{
        source: AUDITED, claim: QUOTES.slower,
        sentence: matched ? ABSTRACT_SENTENCE : "This synthetic sentence is absent from the paper.",
        conclusion: "The study did not establish a causal relationship.", against: "No further follow-up was available.",
      }] },
    };
    const run = await compareSwitch(call, runtime, baseline);
    expect(run.fullText).toEqual([[expiredHandle]]);
    expect(run.abstract).toEqual([[ABSTRACT_PMID]]);
    expect(run.result.structuredContent?.linked_reading).toBeUndefined();
    expect(run.result.structuredContent?.source_lines).toMatchObject([
      { source: AUDITED, sentence: matched ? "found" : "not_checked", text: "abstract" },
    ]);
    expect(run.result.structuredContent?.evidence_explorer).toMatchObject({ rows: [
      { name: `"Audited trial" (${AUDITED})`, depth: "full_text", ambiguous: true, quotes: [] },
      { name: ABSTRACT_DOI, depth: "abstract_only", ambiguous: true, reported: [],
        quotes: matched ? ["Source line 1: Sentence found in the source’s abstract (Results)."] : [] },
    ] });
  });

  it("keeps a verified location when a shared text handle cannot identify one paper", async () => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    const baseline = mainRegister === undefined ? undefined : await connector("/mcp/claude", SAVED_SECRET, mainRegister);
    const seed = comparisonCall(["audited"], undefined);
    const shared = "https://example.org/journal/landing";
    const call = {
      ...seed,
      receipts: [AUDITED, ABSTRACT_DOI].map((doi) =>
        issueResearchReceipt("study_audit", { doi, url: shared, handle: HANDLE_AUDITED }, SAVED_OPTIONS)),
      later_inputs: { ...(seed.later_inputs as object), source_lines: [{
        source: AUDITED, claim: QUOTES.slower, sentence: AUDITED_SENTENCE,
        conclusion: "The study did not establish a causal relationship.", against: "No further follow-up was available.",
      }] },
    };
    const run = await compareSwitch(call, runtime, baseline);
    expect(run.fullText).toEqual([[HANDLE_AUDITED]]);
    expect(run.abstract).toEqual([]);
    expect(run.result.structuredContent?.source_lines).toMatchObject([{ source: AUDITED, sentence: "found" }]);
    expect(run.result.structuredContent?.evidence_explorer).toMatchObject({ rows: [{
      name: `"Audited trial" (${AUDITED})`, depth: "full_text", ambiguous: true,
      quotes: ["Source line 1: Sentence found in the source’s full text (Results). Paper identity uncertain."],
    }] });
  });

  it.each([true, false])("moves a fetched abstract out of Other with a quote match of %s", async (matches) => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    const baseline = mainRegister === undefined ? undefined : await connector("/mcp/claude", SAVED_SECRET, mainRegister);
    const seed = comparisonCall(["abstract"], undefined);
    const metadata = issueResearchReceipt("pubmed_record", { pmid: ABSTRACT_PMID, abs: "0" }, SAVED_OPTIONS);
    const readingWords = "was looked up in the database.";
    const call = { ...seed, receipts: [metadata],
      key_sources: (seed.key_sources as FinalizeResearchInput["key_sources"]).map((source) =>
        ({ ...source, read_depth: "metadata_only" })),
      answer_draft: String(seed.answer_draft).replace("was read as an abstract.", readingWords),
      later_inputs: { ...(seed.later_inputs as object),
        source_reading: [{ source: ABSTRACT_PMID, reading: "metadata_only", quote: readingWords }],
        source_lines: [{ source: ABSTRACT_PMID, claim: QUOTES.uncommon,
          sentence: matches ? ABSTRACT_SENTENCE : "This synthetic sentence is absent from the paper.",
          conclusion: "The study did not establish a causal relationship.", against: "No further follow-up was available." }],
      },
    };
    const run = await compareSwitch(call, runtime, baseline);
    expect(run.abstract).toEqual([[ABSTRACT_PMID]]);
    expect(run.result.structuredContent?.evidence_explorer).toMatchObject({ rows: [
      { depth: "abstract_only", recorded: "abstract only, not audited",
        quotes: matches ? ["Source line 1: Sentence found in the source’s abstract (Results)."] : [] },
    ], plain_text: expect.stringContaining("Abstract only (1) · Other (0)") });
  });

  it("keeps an audit reached only through a search alias out of the meaning judge", async () => {
    const runtime = await connector("/mcp/claude", SAVED_SECRET);
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "dev");
    const pmid = "39000002";
    const search = issueResearchReceipt("literature_search", {
      src: "europepmc", ids: [AUDITED, pmid], rg: ["0.1"], ret: "1", t: 2_100,
    }, SAVED_OPTIONS);
    const seed = comparisonCall(["audited"], undefined);
    const call = bindPlainAnswer({
      ...seed, receipts: [RECEIPTS.plain, RECEIPTS.audited, search],
      later_inputs: { ...(seed.later_inputs as object), plain_answer_comparison: [
        { claim: CLAIMS[0], outcome: "confirmed", answer_quote: QUOTES.slower, sources: [pmid], source_sentence: AUDITED_SENTENCE },
        { claim: CLAIMS[1], outcome: "not_checked" },
      ] },
    }, runtime.account);
    const run = await compareSwitch(call, runtime);
    expect(run.result.structuredContent?.status).toBe("ready_with_limits");
    expect(run.result.structuredContent?.evidence_explorer).toBeDefined();
    expect(run.judge.flatMap(([bundle]) => bundle.comparison)).toEqual([]);
    expect(run.fullText).toEqual([]);
    expect(run.abstract).toEqual([]);
  });

  it("leaves a near-limit Claude Code response byte-for-byte inline", async () => {
    const runtime = await connector("/mcp/claude");
    const small = withSourceReading({ ...fixture(), later_inputs: { ai_readings: "caller" } }, { check: { secret: SECRET } });
    const size = (result: CallToolResult): number =>
      result.content.reduce((total, block) => total + (block.type === "text" ? block.text.length : 0), 0);
    const original = await compareSwitch(small, runtime);
    const panel = original.result.structuredContent?.evidence_explorer;
    expect(panel).toBeDefined();
    const baseline = size(withoutPanel(original.result));
    const padding = "x".repeat(CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS - baseline - 50);
    expect(padding.length).toBeGreaterThan(0);
    const large = { ...small, answer_draft: `${small.answer_draft}\n\n${padding}` };
    const { result } = await compareSwitch(large, runtime);
    expect(result.structuredContent?.status).toBe("ready_with_limits");
    expect(result.structuredContent).not.toHaveProperty("evidence_explorer");
    expect(size(result)).toBeLessThanOrEqual(CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS);
    expect(JSON.stringify(result.structuredContent).length).toBeLessThanOrEqual(CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS);
    expect(size(result) + JSON.stringify(panel).length).toBeGreaterThan(CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS);
  });

});

// The verdict line remains as owner question 108 specified; owner answer 187 adds the stopped steps, and owner answer
// 217b folds a passing check's detail: the comparison with the quick answer, then what was checked with the limits.
describe("C's checked Markdown view", () => {
  function formatted(text: string) {
    const root = render({ status: "ready", checked_answer: text, answer_draft: "NOT CHECKED",
      panel_answer: { state: "checked", fingerprint: createHash("sha256").update(text).digest("hex"),
        checked_at: NOW.toISOString(), disclosures: [] } });
    const view = root.all("article")[0]!;
    expect(fold(root, "Copy exact checked draft").all("pre")[0]!.textContent).toBe(text);
    expect(view.textContent).not.toContain("NOT CHECKED");
    return view;
  }
  it("renders headings, bold, lists, tables and links from the checked bytes, labelling the URL parser's real host", () => {
    const text = "# Heading\n\n**Important** [Trusted](https://trusted.example@actual.example:8443/a(b))" +
      " [Books](https://bücher.example/)." +
      " [DOI](https://doi.org/10.1016/S0140-6736(20)30183-5)" +
      " [Escaped DOI](https://doi.org/10.1016/S0140-6736\\(20\\)30183-5).\n\n- One\n- Two\n\n3. Third\n4. Fourth\n\n" +
      "| A | B |\n| --- | :---: |\n| left | right |";
    const view = formatted(text);
    expect(view.all("h1")[0]!.textContent).toBe("Heading");
    expect(view.all("strong")[0]!.textContent).toBe("Important");
    expect(view.all("li").map(x => x.textContent)).toEqual(["One", "Two", "Third", "Fourth"]);
    expect(view.all("ol")[0]!.getAttribute("start")).toBe("3");
    expect(view.all("th").map(x => x.textContent)).toEqual(["A", "B"]);
    expect(view.all("td").map(x => x.textContent)).toEqual(["left", "right"]);
    const links = view.all("a");
    expect(links.map(a => a.getAttribute("href"))).toEqual([
      "https://trusted.example@actual.example:8443/a(b)", "https://xn--bcher-kva.example/",
      "https://doi.org/10.1016/S0140-6736(20)30183-5", "https://doi.org/10.1016/S0140-6736(20)30183-5",
    ]);
    expect(view.all("bdi").filter(x => x.getAttribute("class") === "checked-answer-link-host")
      .map(x => [x.textContent, x.getAttribute("dir")])).toEqual([[" (actual.example:8443)", undefined], [" (xn--bcher-kva.example)", undefined],
        [" (doi.org)", undefined], [" (doi.org)", undefined]]);
    expect(finalCheckPanelHtml().match(/\.checked-answer-link-host \{[^}]*\}/u)?.[0]).toContain("direction: ltr; unicode-bidi: isolate;");
    for (const link of links) {
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link.getAttribute("target")).toBe("_blank");
    }
  });
  it("keeps ordinary less-than comparisons literal without suppressing later links and bold", () => {
    const view = formatted("The risk fell to <1 in 100 ([Trial](https://example.org/a)).\n\n" +
      "Benefit was real (p<0.05, [BMJ 2019](https://example.org/b)), and **harms** were rare.\n\n" +
      "| Group | Risk |\n| --- | --- |\n| A | <1% ([X](https://example.org/x)) |\n\n" +
      "<5% of people ([Study](https://example.org/s)) had **pain**.\n\n" +
      "p<0.05, [Another](https://example.org/c), >1 and **benefits**.\n\n" +
      "Vitamin D <LLN had lower risk ([Smith 2020](https://example.org/d), **NNT 12**).\n\n" +
      "<LLN ([Study](https://example.org/e)), **at baseline**.\n\n" +
      "<div>[Literal tag, real Markdown](https://example.org/f) **text**</div>");
    expect(view.all("a").map(x => x.getAttribute("href"))).toEqual([
      "https://example.org/a", "https://example.org/b", "https://example.org/x",
      "https://example.org/s", "https://example.org/c", "https://example.org/d",
      "https://example.org/e", "https://example.org/f",
    ]);
    expect(view.all("strong").map(x => x.textContent)).toEqual(["harms", "pain", "benefits", "NNT 12", "at baseline", "text"]);
    expect(view.textContent).toContain("<LLN");
    expect(view.textContent).toContain("<div>");
    expect(view.all("div").filter(x => x.getAttribute("class") !== "checked-answer-table")).toEqual([]);
    expect(view.all("p")[0]!.textContent).toContain("<1 in 100");
    expect(view.all("p")[1]!.textContent).toContain("p<0.05");
    expect(view.all("td")[1]!.textContent).toContain("<1%");
    expect(view.all("p")[2]!.textContent).toContain("<5% of people");
    expect(view.all("p")[3]!.textContent).toContain(">1");
  });
  it("formats a link inside bold text without making unsafe destinations clickable", () => {
    const view = formatted("**[Smith 2020](https://example.org/s)** found less pain. " +
      "**[Unsafe](javascript:alert(1))** stays literal. " +
      "**[Study](https://example.org/a**b)**, **[A**B](https://example.org/label)**, " +
      "**Escaped \\** still bold**, **code `x**y` still bold**.");
    const bold = view.all("strong");
    expect(bold[0]!.all("a")[0]!.getAttribute("href")).toBe("https://example.org/s");
    expect(bold[0]!.all("a")[0]!.textContent).toBe("Smith 2020");
    expect(bold[0]!.textContent).toBe("Smith 2020 (example.org)");
    expect(bold[1]!.all("a")).toEqual([]);
    expect(bold[1]!.textContent).toBe("[Unsafe](javascript:alert(1))");
    expect(bold[2]!.all("a")[0]?.getAttribute("href")).toBe("https://example.org/a**b");
    expect(bold[3]!.all("a")[0]?.textContent).toBe("A**B");
    expect(bold[4]!.textContent).toBe("Escaped \\** still bold");
    expect(bold[5]!.all("code")[0]?.textContent).toBe("x**y");
    expect(bold[5]!.textContent).toBe("code x**y still bold");
  });
  it("lets each checked draft block find its first strong letter through inline Markdown", () => {
    const view = formatted("**العربية** نص فيه Latin ثم العربية.\n\n" +
      "[עברית](https://example.org) ثم العربية.\n\n" +
      "العربية مع Latin ثم `code`.\n\n# **עברית**\n\n- **العربية**\n\n" +
      "| العربية | English |\n| --- | --- |\n| **עברית** | Latin |\n\n" +
      "~~~\nالعربية\n~~~");
    for (const tag of ["p", "h1", "ul", "div", "pre"]) {
      expect(view.all(tag).length).toBeGreaterThan(0);
      for (const block of view.all(tag)) expect(block.getAttribute("dir")).toBe("auto");
    }
    expect(view.all("p").slice(0, 3).map(p => p.textContent)).toEqual([
      "العربية نص فيه Latin ثم العربية.", "עברית (example.org) ثم العربية.", "العربية مع Latin ثم code.",
    ]);
    for (const tag of ["span", "strong", "code", "a", "li", "th", "td", "bdi"]) {
      for (const node of view.all(tag)) {
        expect(node.getAttribute("dir"), tag + ": " + node.textContent).toBeUndefined();
      }
    }
    // Only the generated host label (not draft text) is isolated from auto direction.
    expect(view.all("bdi").map(node => node.getAttribute("class"))).toEqual(["checked-answer-link-host"]);
  });
  it("gives only the list and table containers automatic direction, not their descendants", () => {
    const view = formatted("- العربية أولاً\n- English second\n\n" +
      "- **العربية** مع نص\n- [مصدر](https://example.org)\n\n" +
      "9. تسعة\n10. عشرة\n11. أحد عشر\n\n" +
      "| **العربية** | English |\n| --- | --- |\n| [مصدر](https://example.org) | Latin |");
    const containers = [...view.all("ul"), ...view.all("ol"), ...view.all("div")];
    expect(containers.map(node => node.tagName)).toEqual(["ul", "ul", "ol", "div"]);
    const descendants = (node: Element): Element[] =>
      node.children.flatMap(child => [child, ...descendants(child)]);
    for (const container of containers) {
      expect(container.getAttribute("dir")).toBe("auto");
      for (const node of descendants(container)) {
        expect(node.getAttribute("dir"), node.tagName + ": " + node.textContent).toBeUndefined();
      }
    }
    const ordered = view.all("ol")[0]!;
    expect(ordered.getAttribute("start")).toBe("9");
    expect(ordered.all("li").map(node => node.textContent)).toEqual(["تسعة", "عشرة", "أحد عشر"]);
    expect(view.all("th").map(node => node.textContent)).toEqual(["العربية", "English"]);
    expect(view.all("td").map(node => node.textContent)).toEqual(["مصدر (example.org)", "Latin"]);
    const style = finalCheckPanelHtml().match(/\.checked-answer li, \.checked-answer th, \.checked-answer td \{[^}]*\}/u)?.[0];
    expect(style).toContain("unicode-bidi: plaintext;");
    expect(style).toContain("text-align: start;");
    expect(finalCheckPanelHtml().match(/\.checked-answer :is\(li, th, td\) a \{[^}]*\}/u)?.[0])
      .toContain("unicode-bidi: normal;");
  });
  it("uses auto direction for each outer block with mixed-direction cells", () => {
    const arabic = "العنوان";
    const japanese = "日本語の長い文章に空白がありません";
    const view = formatted("# " + arabic + "\n\n" + japanese + "\n\n- עברית [مصدر](https://example.org)\n\n" +
      "| العربية | English |\n| --- | --- |\n| جرعة 12 mg | ABC אבג |");
    for (const tag of ["h1", "p", "ul", "div"]) {
      expect(view.all(tag).length).toBeGreaterThan(0);
      for (const node of view.all(tag)) expect(node.getAttribute("dir")).toBe("auto");
    }
    expect(view.all("h1")[0]!.textContent).toBe(arabic);
    expect(view.all("p")[0]!.textContent).toBe(japanese);
    expect(view.all("a")[0]!.textContent).toBe("مصدر");
    for (const cell of [...view.all("th"), ...view.all("td")]) {
      expect(cell.getAttribute("dir")).toBeUndefined();
      expect(cell.all("bdi")).toEqual([]);
    }
    expect(view.all("td").map(cell => cell.textContent)).toEqual(["جرعة 12 mg", "ABC אבג"]);
    expect(view.all("bdi").find(node => node.getAttribute("class") === "checked-answer-link-host")!.getAttribute("dir")).toBeUndefined();
  });
  it("keeps unsafe and unsupported destinations literal and does not construct an image or HTML", () => {
    const literals = ["[JS](javascript:alert(1))", "[Mixed JS](JaVaScRiPt:alert(1))",
      "[Data](data:text/html,x)", "[File](file:///tmp/example)", "[Encoded](java%73cript:alert(1))",
      "[Backslash](https://example.org/a\\b)", "[Escaped backslash](https://example.org/a\\\\b)",
      "![image](https://image.example/p.png)", "![inline](data:image/png;base64,AA)",
      "<img src=x onerror=alert(1)>", "<iframe src=https://remote.example/>", "<script>alert(1)</script>"];
    const view = formatted(literals.join(" ") + " [HTTP](http://real.example/x)");
    expect(view.all("a").map(x => x.getAttribute("href"))).toEqual(["http://real.example/x"]);
    for (const literal of literals) expect(view.textContent).toContain(literal);
    for (const tag of ["img", "script", "iframe", "object", "embed"]) expect(view.all(tag)).toEqual([]);
    const raw = formatted("<div><img src=x><a href=javascript:alert(1)>raw</a></div>");
    expect(raw.textContent).toBe("<div><img src=x><a href=javascript:alert(1)>raw</a></div>");
    expect(raw.all("a")).toEqual([]);
    expect(raw.all("img")).toEqual([]);
  });
});

describe("rendered final check result", () => {
  it("renders only complete safe note links, keeps neighbouring words and counts, and leaves the result untouched", () => {
    const study = "Only the abstract of [this study](https://doi.org/10.1000/depth) was readable.";
    const videos = "Some comments could not be read: [video 1](https://www.youtube.com/watch?v=Abc_def-123), " +
      "[video 2](https://www.youtube.com/watch?v=Bcd_efg-234).";
    const thread = "One forum thread ([this thread](https://forum.example/threads/1)) was read.";
    const bracketed = 'The study "Trial [group A] (pilot)" [this study](https://doi.org/10.1000/depth) was not audited.';
    const unfinished = 'The marker [trial](unfinished and [next study](http://example.org/study) was read.';
    const unsafe = "[unsafe](javascript:alert(1))";
    const plain = "No more limits. [ordinary brackets] # heading **bold** `code`\n- list";
    const images = "![image](https://example.org/image.png) [broken](not-a-url)";
    const safety = "As the AI reports, a model's safety rules limited a research step: source reading.";
    const result = { status: "ready_with_limits", checked_answer: study, limits: [
      study, videos, thread, bracketed, unfinished, unsafe, plain, images, safety
    ], plain_answer_note: thread };
    const before = JSON.stringify(result);
    const root = render(result);
    const checked = fold(root, "What AskRigor checked");
    expect(checked.children[0]!.textContent).toBe("What AskRigor checked, and the checked draft's 9 limits");
    expect(root.children[0]!.textContent).toContain("9 limits below.");
    expect(root.children.some(child => child.textContent ===
      "As reported, a model's safety rules limited one research step; the limits below say which, and who reports it.")).toBe(true);
    const rows = checked.all("li");
    expect(rows.map(row => row.textContent)).toEqual([
      "Only the abstract of this study (doi.org) was readable.",
      "Some comments could not be read: video 1 (www.youtube.com), video 2 (www.youtube.com).",
      "One forum thread (this thread (forum.example)) was read.",
      'The study "Trial [group A] (pilot)" this study (doi.org) was not audited.',
      'The marker [trial](unfinished and next study (example.org) was read.',
      unsafe, plain, images, safety,
    ]);
    const anchors = checked.all("a");
    expect(anchors.map(anchor => [anchor.textContent, anchor.getAttribute("href")])).toEqual([
      ["this study", "https://doi.org/10.1000/depth"],
      ["video 1", "https://www.youtube.com/watch?v=Abc_def-123"],
      ["video 2", "https://www.youtube.com/watch?v=Bcd_efg-234"],
      ["this thread", "https://forum.example/threads/1"],
      ["this study", "https://doi.org/10.1000/depth"],
      ["next study", "http://example.org/study"],
    ]);
    for (const anchor of anchors) {
      expect(anchor.getAttribute("target")).toBe("_blank");
      expect(anchor.getAttribute("rel")).toBe("noopener noreferrer");
    }
    expect(checked.all("bdi").map(host => [host.textContent, host.getAttribute("class")])).toEqual(
      ["doi.org", "www.youtube.com", "www.youtube.com", "forum.example", "doi.org", "example.org"]
        .map(host => [" (" + host + ")", "checked-answer-link-host"]));
    for (const tag of ["strong", "code", "h1", "img", "script"]) expect(checked.all(tag)).toEqual([]);
    expect(fold(root, "How the checked draft differs").all("a").map(a => a.textContent)).toEqual(["this thread"]);
    const exact = fold(root, "The draft AskRigor checked, word for word");
    expect(exact.all("pre")[0]!.textContent).toBe(study);
    expect(exact.all("a")).toEqual([]);
    expect(JSON.stringify(result)).toBe(before);
  });

  it("renders source-name links in readings, evidence, set-asides, findings, disclosures and notes", () => {
    const named = '[Trial](https://example.org/trial)';
    const result = {
      status: "ready_with_limits", checked_answer: "Checked answer.", limits: ["Who paid wasn't checked for " + named + "."],
      own_reading: { linked: 1, read: 0, readings: [{ source: named, reading: "own_search_result" }] },
      source_reading: [{ name: named, reading: "abstract_only" }, { name: named, reading: "other_tool", shown: false }],
      linked_reading: [{ name: named, reading: "not_looked_up" }],
      source_lines: [{ label: named, sentence: "not_checked", conclusion: "not_checked" }],
      audit_limit_reasons: [{ source: named, areas: [{ area: "Comparison", reason: "The AI supplied [literal wording]." }] }],
      check_findings: { findings: [{ id: "F-0000000001", reader: true, disposition: "open", text: "Read " + named + "." }] },
      notes: ["The funding quote for " + named + " could not be checked."],
      panel_answer: { state: "checked", fingerprint: "a".repeat(64), disclosures: ["Read " + named + "."] },
    };
    const root = render(result);
    const checked = fold(root, "What AskRigor checked");
    expect(checked.all("a").map(a => a.textContent)).toEqual(Array(7).fill("Trial"));
    expect(checked.textContent).toContain("Who paid wasn't checked for Trial (example.org).");
    expect(checked.textContent).toContain("Comparison — The AI supplied [literal wording].");
    expect(fold(root, "Problems AskRigor's check found").all("a").map(a => a.textContent)).toEqual(["Trial"]);
    expect(fold(root, "Notes for the AI").all("a").map(a => a.textContent)).toEqual(["Trial"]);
    expect(root.all("section").flatMap(s => s.all("a")).map(a => a.textContent)).toEqual(["Trial"]);
    const explorer = render({ ...result, evidence_explorer: { rows: [{
      name: named, depth: "abstract_only", recorded: "abstract only", reported: [],
      quotes: ["Source line 1: found in [a literal section](https://example.org/section)."],
    }] } });
    const preview = explorer.all("section").find(s => s.all("summary").length > 0)!;
    expect(preview.all("summary")[0]!.all("a").map(a => a.textContent)).toEqual(["Trial"]);
    expect(preview.textContent).toContain("[a literal section](https://example.org/section)");
    const stopped = render({ status: "stopped", stopped: {
      short_reason: "could not read " + named, could_not: [{ step: "Read " + named }], next_turn: [{ step: "Try " + named }],
    } });
    expect(stopped.all("a").map(a => a.textContent)).toEqual(["Trial", "Trial", "Trial"]);
  });

  it("shows declared study funding counts outside the folded limits on every check status", () => {
    const count = "Study funding as declared: 1 of 2 key studies by parties with a stake in the result; 1 of 2 with a weaker tie to such a party.";
    for (const status of ["ready", "ready_with_limits", "not_ready", "stopped"]) {
      const root = render({ status, study_funding_count: count, limits: [] });
      expect(root.children.filter(({ textContent }) => textContent === count)).toHaveLength(1);
    }
    expect(render({ status: "ready", limits: [] }).textContent).not.toContain("Study funding as declared:");
  });


  it("lists every limit under a passing check, folded, even when the draft omitted them (owner 195, 217b)", () => {
    const input = fixture({ answer_draft: "[Study](https://doi.org/10.1000/depth) gives a provisional result." });
    const result = finalizeResearch(input, { secret: SECRET });
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    const limits = [...result.limits, "<b>A second limit is plain text.</b>"];
    const root = render({ ...result, limits });
    const checked = fold(root, "What AskRigor checked");
    expect(checked.children[0]!.textContent).toBe(`What AskRigor checked, and the checked draft's ${limits.length} limits`);
    expect(checked.all("li").map(({ textContent }) => textContent)).toEqual(limits);
    expect(root.all("b")).toEqual([]);
    // The exact returned checked answer (including existing source-reading disclosures) stays in the closed fold.
    const draft = fold(root, "The draft AskRigor checked, word for word");
    expect(draft.all("pre")[0]!.textContent).toBe(result.checked_answer);
    expect(root.children.filter((element) => element !== draft).map((element) => element.textContent).join(""))
      .not.toContain(input.answer_draft);
    expect(render({ status: "not_ready", limits, checked_answer: input.answer_draft }).textContent)
      .not.toContain("What AskRigor checked");
  });

  it("shows all input notes as text without turning them into steps or caveats", () => {
    const notes = ["A source type was dropped.", "<script>A field was unknown.</script>"];
    const root = render({ status: "ready", notes });
    expect(root.children.map(({ tagName }) => tagName)).toEqual(["p", "details", "details"]);
    expect(root.children[0]!.textContent).toBe("AskRigor's final check result does not include a checked draft.");
    expect(fold(root, "Notes for the AI").textContent).toBe(`Notes for the AI (2)${notes.join("")}`);
    expect(fold(root, "Notes for the AI").all("li").map(({ textContent }) => textContent)).toEqual(notes);
    expect(root.all("script")).toEqual([]);
  });

  it("renders safe note links while keeping images and dangerous raw HTML literal", () => {
    const note = '[safe](https://example.org/source) ![image](https://example.org/image.png) ' +
      '[unsafe](javascript:fixture) <a href="javascript:fixture">unsafe</a> <img src=x> <script>fixture</script>';
    const root = render({ status: "ready", notes: [note], checked_answer: note });
    const notes = fold(root, "Notes for the AI");
    expect(notes.all("li").map(({ textContent }) => textContent)).toEqual([note.replace(
      "[safe](https://example.org/source)", "safe (example.org)")]);
    expect(notes.all("a").map(a => a.getAttribute("href"))).toEqual(["https://example.org/source"]);
    for (const tag of ["img", "script"]) expect(root.all(tag)).toEqual([]);
    expect(fold(root, "The draft AskRigor checked, word for word").all("pre")[0]!.textContent).toBe(note);
  });

  // Owner, 30 Oct ("i got this massive askrigor check panel"): the notes are written for the AI, so they come last,
  // folded under one closed line, after a passing check's folds or after the steps of a stopped check.
  it("folds the notes for the AI under one closed line at the end, under every status", () => {
    const notes = ["Give findings_card with answer_draft.", 7, "Try acquire_open_full_text for 12345678."];
    const passing = render({ status: "ready_with_limits", checked_answer: "The answer.", limits: ["A limit."], notes });
    expect(passing.children.map(({ tagName }) => tagName)).toEqual(["p", "details", "details", "details"]);
    const details = passing.children.at(-1)!;
    expect(details.children.map(({ tagName, textContent }) => [tagName, textContent])).toEqual([
      ["summary", "Notes for the AI (2)"], ["ul", "Give findings_card with answer_draft.Try acquire_open_full_text for 12345678."]
    ]);
    for (const each of passing.all("details")) expect(each.all("summary")).toHaveLength(1);
    expect(render({ status: "not_ready", notes }).children.map(({ tagName }) => tagName)).toEqual(["p", "details"]);
    const stopped = render({ status: "stopped", stopped: { short_reason: "the round limit", could_not: [{ step: "A step." }] }, notes });
    expect(stopped.children.map(({ tagName }) => tagName)).toEqual(["p", "h2", "ul", "p", "details"]);
    expect(render({ status: "ready", notes: [] }).all("summary").map(({ textContent }) => textContent))
      .toEqual(["What AskRigor checked"]);
    expect(render({ status: "ready", notes: [3] }).all("summary").map(({ textContent }) => textContent))
      .toEqual(["What AskRigor checked"]);
  });

  it.each([
    [{ status: "ready" }, "AskRigor's final check result does not include a checked draft.", "What AskRigor checked"],
    [{ status: "ready_with_limits", limits: ["a", "b", "c"] }, "AskRigor's final check result does not include a checked draft.",
      "What AskRigor checked, and the checked draft's 3 limits"],
    [{ status: "ready_with_limits", limits: ["a"] }, "AskRigor's final check result does not include a checked draft.",
      "What AskRigor checked, and the checked draft's 1 limit"],
    [{ status: "not_ready", next_steps: ["a", "b", "c"] }, "AskRigor's final check asked for more work on this draft.", undefined],
    [{ status: "receipts_unavailable" }, "AskRigor's final check could not run here.", undefined],
    [{ status: "unknown" }, "AskRigor's final check could not run here.", undefined],
    [undefined, "AskRigor's final check could not run here.", undefined],
  ])("shows one open line for %j, with a passing check's detail folded", (result, line, opening) => {
    const root = render(result);
    expect(root.children.map(({ tagName }) => tagName)).toEqual(opening === undefined ? ["p"] : ["p", "details"]);
    expect(root.children[0]!.textContent).toBe(line);
    if (opening === undefined) return;
    expect(fold(root, opening).textContent).toContain("the figures shown in the checked draft");
    expect(fold(root, opening).textContent).toContain("compared with the checked draft.");
    const checked = fold(root, opening);
    expect(checked.children.map(({ tagName, textContent }) => [tagName, textContent])).toEqual([
      ["summary", opening], ["p", FINAL_CHECK_PANEL_SCOPE], ["p", COUNTS(0, 0, 0)],
      ...(result?.status === "ready_with_limits" ? [["ul", result.limits.join("")]] : []),
    ]);
  });

  it.each([
    ["ready", [], "\u2713 AskRigor checked a draft of this answer. The answer in the chat may be worded differently."],
    ["ready_with_limits", ["a"], "\u2713 AskRigor checked a draft of this answer, with 1 limit below. The answer in the chat may be worded differently."],
    ["ready_with_limits", ["a", "b", "c"], "\u2713 AskRigor checked a draft of this answer, with 3 limits below. The answer in the chat may be worded differently."],
  ])("names a checked draft only on a passing result with text: %s %j", (status, limits, line) => {
    expect(render({ status, limits, checked_answer: "Exact draft." }).children[0]!.textContent).toBe(line);
    for (const checked_answer of [undefined, null, "", " \n", 7, ["text"], { text: "text" }]) {
      expect(render({ status, limits, checked_answer }).children[0]!.textContent)
        .toBe("AskRigor's final check result does not include a checked draft.");
    }
  });

  it.each(["not_ready", "stopped", "receipts_unavailable", "unknown"])(
    "does not claim a passed draft check for %s even if draft text is present", (status) => {
      const root = render({ status, checked_answer: "A draft that did not pass." });
      expect(root.children[0]!.textContent).not.toContain("AskRigor checked a draft");
    });

  // Owner answer 217b (2 Nov): "people can unfold if they want to see how the answer is different (and it should briefly
  // explain why it's different)". The exact checked draft stays in its own opt-in fold.
  it.each(["ready", "ready_with_limits"])("folds the quick-answer note and exact checked draft separately, for %s", (status) => {
    const note = ' \n<script>alert(1)</script>\n<img src=x onerror="alert(2)">\nWithout AskRigor, a quick answer would ' +
      'have said: "**not rendered**".\r\n ';
    const answer = ' \n<script>alert(1)</script>\n<img src=x onerror="alert(2)">\n# Checked draft — ١٢٪ **verbatim**\r\n ';
    const root = render({ status, checked_answer: answer, plain_answer_note: note });
    expect(root.children.map(({ tagName }) => tagName)).toEqual(["p", "details", "details", "details"]);
    const difference = fold(root, "How the checked draft differs from a quick answer");
    expect(root.children[1]).toBe(difference);
    expect(difference.children.map(({ tagName, textContent }) => [tagName, textContent])).toEqual([
      ["summary", "How the checked draft differs from a quick answer"], ["p", FINAL_CHECK_PANEL_DIFFERENCE_LEAD], ["p", note],
    ]);
    const draft = fold(root, "The draft AskRigor checked, word for word");
    expect(draft.children.map(({ tagName, textContent }) => [tagName, textContent])).toEqual([
      ["summary", "The draft AskRigor checked, word for word"],
      ["p", "This is the exact draft AskRigor checked. The answer in the chat may differ."],
      ["pre", answer],
    ]);
    expect(root.children.filter((element) => element !== draft).map((element) => element.textContent).join(""))
      .not.toContain(answer);
    expect(root.all("script")).toEqual([]);
    expect(root.all("img")).toEqual([]);
    for (const empty of ["", "  \n", 7, undefined]) {
      expect(render({ status, plain_answer_note: empty }).textContent).not.toContain("How the checked draft differs");
    }
    expect(render({ status: "not_ready", plain_answer_note: note }).textContent).not.toContain("How the checked draft differs");
  });

  it.each(["ready", "ready_with_limits"])("omits the exact checked draft fold for absent, empty or malformed text, %s", (status) => {
    for (const checked_answer of [undefined, null, "", "  \n", 7, ["text"], { text: "text" }]) {
      const root = render({ status, checked_answer });
      expect(root.all("pre")).toEqual([]);
      expect(root.all("summary").map(({ textContent }) => textContent)).toEqual(["What AskRigor checked"]);
    }
  });

  it.each(["not_ready", "stopped", "receipts_unavailable", "unknown"])(
    "never creates the checked-draft fold for %s even if text is present", (status) => {
      const root = render({ status, checked_answer: "not passed", answer_draft: "not passed either" });
      expect(root.all("pre")).toEqual([]);
      expect(root.textContent).not.toContain("The draft AskRigor checked, word for word");
      expect(root.textContent).not.toContain("not passed");
    });

  // The owner, 8 Nov (#434): a passing check with no quick-answer note said nothing about it, so a research account's
  // person couldn't tell the comparison had failed. One line now says why; the person's own note_off shows nothing.
  it.each(["ready", "ready_with_limits"])("says why there is no quick-answer comparison, for %s", (status) => {
    for (const [plain, sentence] of Object.entries(FINAL_CHECK_PANEL_NO_COMPARISON)) {
      const root = render({ status, plain_answer: { status: plain, reason: "for the AI" } });
      expect(root.children.map(({ tagName, textContent }) => [tagName, textContent])[1]).toEqual(["p", sentence]);
      expect(root.textContent).not.toContain("How the checked draft differs");
      expect(root.textContent).not.toContain("for the AI");
    }
    expect(render({ status, plain_answer: { status: "note_off" } }).textContent).not.toContain("No comparison");
    expect(render({ status }).textContent).not.toContain("No comparison");
    for (const odd of [{ status: "toString" }, { status: 7 }, "other_target", null]) {
      expect(render({ status, plain_answer: odd }).textContent).not.toContain("No comparison");
    }
    const noted = render({ status, plain_answer: { status: "registered", claims: 1 }, plain_answer_note: "Quick: 40%." });
    expect(noted.textContent).toContain("How the checked draft differs");
    expect(noted.textContent).not.toContain("No comparison");
    expect(render({ status: "not_ready", plain_answer: { status: "other_target" } }).textContent)
      .not.toContain("No comparison");
  });

  // Owner answer 220a (2 Nov): AskRigor never sees the answer written after the check, so what was checked lists the
  // checked answer's figures, and a figure the answer adds after the check is missing from that list.
  it("lists the checked answer's figures in any script, without links, identifiers or markers (220a)", () => {
    const checked_answer = "1. Bacopa improved recall by 12% (95% CI 4 to 20) in 3 trials of 1,000 people [1]; " +
      "p=0.03, −0.5 SD, 12% again, 10-20 mg.\nAvoid confusing B12, COVID-19 or omega-3; see ARF-0042, PMID: 29340206, " +
      "https://doi.org/10.1159/000337947 and doi:10.5152/iao.2021.9072. En France, 12 % ; 1,5 mg ; ١٢٪.";
    const figures = "Figures in the checked draft: 12% · 95% · 4 · 20 · 3 · 1,000 · " +
      "0.03 · −0.5 · 10 · 12 % · 1,5 · ١٢٪.";
    for (const status of ["ready", "ready_with_limits"]) {
      const limits = status === "ready_with_limits" ? ["A limit."] : [];
      const checked = fold(render({ status, checked_answer, limits }), "What AskRigor checked");
      expect(checked.children.map(({ tagName, textContent }) => [tagName, textContent]).slice(1)).toEqual([
        ["p", FINAL_CHECK_PANEL_SCOPE], ["p", COUNTS(0, 0, 0)],
        ["p", `${figures} Any other figure in the chat answer was added or changed after the check.`],
        ...(status === "ready_with_limits" ? [["ul", "A limit."]] : []),
      ]);
    }
    // The quick-answer note quotes the quick answer's own figures, which the checked answer may not have.
    const noted = fold(render({ status: "ready", checked_answer, plain_answer_note: "Without AskRigor, 40%." }),
      "What AskRigor checked");
    expect(noted.children[3]!.textContent).toBe(`${figures} Any other figure in the chat answer, apart from the ` +
      "quick-answer note's, was added or changed after the check.");
    expect(fold(render({ status: "ready", checked_answer: "See [2] at https://example.org/7 (PMID 42)." }),
      "What AskRigor checked").children[3]!.textContent).toBe("The checked draft gives no figures, so any " +
      "figure in the chat answer was added after the check.");
    for (const absent of [undefined, 7, ["12%"]]) {
      expect(fold(render({ status: "ready", checked_answer: absent }), "What AskRigor checked").children).toHaveLength(3);
    }
    expect(render({ status: "not_ready", checked_answer }).textContent).not.toContain("Figures in the checked draft");
  });

  it.each([
    [undefined, undefined], [[], []],
    [[{ kind: "research", step: "Read the study's full text." }], []],
    [[], [{ kind: "research", step: "Retry the search after its limit resets." }]],
    [[{ kind: "declaration", step: "State what the reports showed." }, { kind: "answer_draft", step: "Show the missing caveat." }],
      [{ kind: "research", step: "Read the next study." }]],
  ])("shows stopped steps when present (%j, %j), ending with the exact tip", (couldNot, nextTurn) => {
    const root = render({ status: "stopped", checked_answer: "must not show", stopped: {
      short_reason: "research this answer needs is unfinished", could_not: couldNot, next_turn: nextTurn,
    } });
    expect(root.children[0]!.textContent).toBe("Not checked: research this answer needs is unfinished.");
    expect(root.all("h2").map(({ textContent }) => textContent)).toEqual([
      ...((couldNot?.length ?? 0) > 0 ? ["Checks AskRigor could not finish this turn:"] : []),
      ...((nextTurn?.length ?? 0) > 0 ? ["What the next turn can do:"] : []),
    ]);
    expect(root.all("li").map(({ textContent }) => textContent)).toEqual([
      ...(couldNot ?? []).map(({ step }) => step), ...(nextTurn ?? []).map(({ step }) => step),
    ]);
    expect(root.children.at(-1)!.textContent).toBe(COMPLETE_CHECKS_TIP);
    expect(root.textContent).not.toContain("must not show");
  });

  it("keeps stopped steps as text and handles a missing stopped payload", () => {
    const step = '<img src=x onerror="alert(1)">';
    const root = render({ status: "stopped", stopped: { could_not: [{ kind: "research", step }] } });
    expect(root.all("li")[0]!.textContent).toBe(step);
    expect(root.all("img")).toEqual([]);
    expect(render({ status: "stopped" }).children.map(({ textContent }) => textContent)).toEqual([
      "Not checked by AskRigor's final check.", COMPLETE_CHECKS_TIP,
    ]);
  });

  it("shows nothing new for not_ready even if extra answer or stopped fields are present", () => {
    const root = render({ status: "not_ready", checked_answer: "must not show", stopped: {
      could_not: [{ step: "hidden step" }], next_turn: [{ step: "hidden next turn" }],
    } });
    expect(root.children.map(({ textContent }) => textContent)).toEqual([
      "AskRigor's final check asked for more work on this draft.",
    ]);
  });

  it("shows limits with the verdict and keeps model instructions out of the panel", () => {
    const root = render({
      status: "ready_with_limits", limits: ["one", "two"], check_line: "The exact check line.",
      caveats: ["<script>alert(1)</script> caveat"], must_report: ["Lane. Then copy it into answer_quotes."],
      next_steps: ["A step for the model."], sources: { validated: ["10.1000/one"], lead_only: ["PMID 42"] },
      community: { communities_searched: ["Community"] }, findings_card: { status: "checked", problems: [] },
    });
    expect(root.textContent).toBe("AskRigor's final check result does not include a checked draft." +
      "What AskRigor checked, and the checked draft's 2 limits" + FINAL_CHECK_PANEL_SCOPE + COUNTS(1, 1, 1) + "onetwo");
    expect(root.all("script")).toEqual([]);
  });

  it("replaces a prior result", () => {
    const doc = documentShim();
    render({ status: "ready", checked_answer: "an earlier draft", plain_answer_note: "an earlier note" }, doc);
    render({ status: "stopped", stopped: { could_not: [{ step: "an earlier step" }] } }, doc);
    render({ status: "ready" }, doc);
    expect(doc.root.children.map(({ tagName }) => tagName)).toEqual(["p", "details"]);
    expect(doc.root.children[0]!.textContent).toBe("AskRigor's final check result does not include a checked draft.");
    for (const earlier of ["an earlier draft", "an earlier note", "an earlier step"]) {
      expect(doc.root.textContent).not.toContain(earlier);
    }
  });

  it("waits for the bridge result and renders only its structured content", async () => {
    const doc = documentShim();
    doc.root.textContent = "Waiting for AskRigor's final check";
    let app: TestApp;
    class TestApp {
      ontoolresult?: (result: unknown) => void;
      constructor(info: unknown) { expect(info).toEqual({ name: "AskRigor final check", version: "1" }); app = this; }
      connect() { return Promise.resolve(); }
    }
    await runInNewContext(FINAL_CHECK_PANEL_RENDER_SOURCE + FINAL_CHECK_PANEL_BOOTSTRAP_SOURCE, { document: doc, App: TestApp });
    expect(doc.root.textContent).toBe("Waiting for AskRigor's final check");
    app!.ontoolresult!({ structuredContent: { status: "ready", checked_answer: "Exact checked body." },
      content: [{ type: "text", text: "Ignored prose" }] });
    expect(doc.root.children[0]!.textContent).toBe("\u2713 AskRigor checked a draft of this answer. The answer in the chat may be worded differently.");
    expect(fold(doc.root, "The draft AskRigor checked, word for word").all("pre")[0]!.textContent).toBe("Exact checked body.");
    expect(doc.root.textContent).not.toContain("Ignored prose");
  });


  function linkBridge(openLinks: boolean | undefined, openLink: (params: { url: string }) => Promise<{ isError?: boolean }>) {
    const doc = documentShim();
    let app: LinkApp;
    const request = vi.fn(openLink);
    class LinkApp {
      ontoolresult?: (result: unknown) => void;
      constructor() { app = this; }
      getHostCapabilities() { return openLinks === undefined ? undefined : openLinks ? { openLinks: {} } : {}; }
      openLink = request;
      connect() { return Promise.resolve(); }
    }
    runInNewContext(FINAL_CHECK_PANEL_RENDER_SOURCE + FINAL_CHECK_PANEL_BOOTSTRAP_SOURCE, { document: doc, App: LinkApp, URL });
    const result = (structuredContent: unknown) => app!.ontoolresult!({ structuredContent });
    return { doc, request, result };
  }

  it("requests the host to open the exact normalized href only on a click, for notes and the formatted checked draft", async () => {
    const bridge = linkBridge(true, async () => ({}));
    const link = "[Source](https://example.org:8443/a(b)?part=full#results)";
    bridge.result({ status: "ready_with_limits", limits: ["Read " + link], checked_answer: link,
      panel_answer: { state: "checked", fingerprint: "a".repeat(64), disclosures: [] } });
    const { doc, request } = bridge;
    const [draftLink, noteLink] = doc.root.all("a");
    expect(draftLink).toBeDefined();
    expect(noteLink).toBeDefined();
    expect(doc.root.all("a")).toHaveLength(2);
    expect(request).not.toHaveBeenCalled();
    const opening = doc.root.all("article")[0]!;
    expect(opening.all("a")).toEqual([draftLink]);
    await doc.root.children[0]!.click().settled;
    expect(request).not.toHaveBeenCalled();
    for (const anchor of [draftLink!, noteLink!]) {
      const href = anchor.getAttribute("href");
      expect(anchor.getAttribute("title")).toBe(href);
      expect(href).toBe("https://example.org:8443/a(b)?part=full#results");
      const prior = request.mock.calls.length;
      const click = anchor.click();
      expect(click.event.defaultPrevented).toBe(true);
      // The call precedes the first await, so it is still in the click's user gesture.
      expect(request).toHaveBeenCalledTimes(prior + 1);
      expect(request).toHaveBeenLastCalledWith({ url: href });
      await click.settled;
      expect(anchor.parentElement!.textContent).not.toContain(href);
    }
    expect(doc.root.all("pre")[0]!.textContent).toBe(link);
  });

  it.each([false, undefined])("keeps the normal anchor and shows its address on click when the host has no openLinks capability (%s)", async (capability) => {
    const bridge = linkBridge(capability, async () => ({}));
    const url = "https://example.org/article";
    const link = "[Source](" + url + ")";
    bridge.result({ status: "ready_with_limits", limits: [link], checked_answer: link,
      panel_answer: { state: "checked", fingerprint: "c".repeat(64), disclosures: [] } });
    const anchors = bridge.doc.root.all("a");
    expect(anchors).toHaveLength(2);
    for (const anchor of anchors) {
      expect(anchor.getAttribute("title")).toBe(url);
      expect(anchor.getAttribute("href")).toBe(url);
      expect(anchor.getAttribute("target")).toBe("_blank");
      const row = anchor.parentElement!;
      expect(row.textContent).not.toContain(url);
      const click = anchor.click();
      await click.settled;
      expect(click.event.defaultPrevented).toBe(false);
      expect(bridge.request).not.toHaveBeenCalled();
      const fallback = row.children[row.children.indexOf(anchor) + 1]!;
      expect(fallback.tagName).toBe("bdi");
      expect(fallback.textContent).toBe(" (" + url + ")");
      const second = anchor.click();
      await second.settled;
      expect(second.event.defaultPrevented).toBe(false);
      expect(row.children.filter(child => child.textContent.includes(url))).toEqual([fallback]);
    }
    expect(bridge.request).not.toHaveBeenCalled();
  });

  it.each(["refused", "rejected", "thrown"] as const)("gives one plain copyable address when the host request is %s", async (failure) => {
    const bridge = linkBridge(true, () => {
      if (failure === "thrown") throw new Error("Connection failed");
      if (failure === "rejected") return Promise.reject(new Error("Connection failed"));
      return Promise.resolve({ isError: true });
    });
    bridge.result({ status: "ready", notes: ["Before [Source](https://example.org/a?b=c) after."] });
    const anchor = bridge.doc.root.all("a")[0]!;
    const row = anchor.parentElement!;
    const address = anchor.getAttribute("href");
    expect(bridge.request).not.toHaveBeenCalled();
    const first = anchor.click();
    expect(first.event.defaultPrevented).toBe(true);
    expect(bridge.request).toHaveBeenCalledTimes(1);
    await first.settled;
    expect(bridge.request).toHaveBeenCalledTimes(1); // No automatic retry.
    const fallback = row.children[row.children.indexOf(anchor) + 1]!;
    expect(fallback.tagName).toBe("bdi");
    expect(fallback.textContent).toBe(" (" + address + ")");
    expect(fallback.all("a")).toEqual([]);
    expect(row.textContent).toBe("Before Source (https://example.org/a?b=c) (example.org) after.");
    // Another deliberate click may ask again, but the visible address is not duplicated.
    await anchor.click().settled;
    expect(bridge.request).toHaveBeenCalledTimes(2);
    expect(row.children.filter(child => child.textContent.includes(address!))).toEqual([fallback]);
    expect(bridge.request).toHaveBeenLastCalledWith({ url: address });
  });

  it("shows the specified message when the bridge cannot connect", async () => {
    const doc = documentShim();
    class UnavailableApp { connect() { return Promise.reject(new Error("Unavailable host")); } }
    await runInNewContext(FINAL_CHECK_PANEL_RENDER_SOURCE + FINAL_CHECK_PANEL_BOOTSTRAP_SOURCE, { document: doc, App: UnavailableApp });
    expect(doc.root.textContent).toBe("AskRigor's final check result is not available here");
  });
});

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it, vi } from "vitest";

import {
  finalizeResearch, finalizeResearchOutputSchema, finalizeResearchPublishedOutputSchema, plainAnswerClaimDigest
} from "../apps/research-mcp/src/research-finalization-gate.js";
import {
  discoveryQueryDigest, issueResearchReceipt, verifyResearchReceipt, researchTargetDigest
} from "../apps/research-mcp/src/research-receipts.js";
import { repairPlan } from "../apps/research-mcp/src/finalization-repairs.js";
import { withoutGuidanceField } from "../apps/research-mcp/src/tool-result.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";

const secret = "synthetic-finalization-repair-test-secret-0123456789";
const doi = "10.1000/repair";
const quote = "full text read, methods audited by AskRigor";
const source = { id: doi, status: "validated", read_depth: "full_text_audited", funding: "not_checked", answer_marker: "Trial" };
const reading = { source: doi, reading: "full_text_audited", quote };
const malformed = { source_reading: [{ source: doi, read_depth: reading.reading, answer_quote: quote }] };
const audit = issueResearchReceipt("study_audit", { doi, content: "a".repeat(16) }, { secret });
const safety_claims = [{ quote: "Harm was reported.", direction: "harm", exposure: "drug", basis: "not_quantified" }];
const query = "synthetic drug syncope";
const harm_screen = [{ harm: "syncope", state: "not_found", sources_searched: ["case_reports"], search_query: query }];
const search = issueResearchReceipt("literature_search",
  { src: "pubmed", q: discoveryQueryDigest([query]), ret: 0, n: 0 }, { secret });
const base = {
  research_target: "Synthetic study", answer_draft: `[Trial](https://doi.org/${doi}) (${quote}). Harm was reported.`,
  key_sources: [source], receipts: [audit], later_inputs: { source_reading: [reading] }
};
const check = (fields: Record<string, unknown> = {}) => finalizeResearch({ ...base, ...fields }, { secret });

describe("repairing a not_ready final check", () => {
  it("distinguishes malformed fields, absent verified evidence and the harm screen, then checks new evidence", () => {
    const foreign = issueResearchReceipt("study_audit", { doi }, { secret: secret + "-other" });
    const blocked = check({ later_inputs: malformed, safety_claims, receipts: [foreign] });
    expect(blocked.status).toBe("not_ready");
    expect(blocked.finalization_receipt).toBeUndefined();
    expect(blocked.receipts_verified).toBe(0);
    expect(blocked.repair_plan).toMatchObject({
      after_repairs: "finalize_research", receipts: "keep_verified_and_add_new_matching", round_token: "returned_this_turn",
      source_reading: { field: "later_inputs.source_reading", entry_fields: ["source", "reading", "quote"] }
    });
    const plan = blocked.repair_plan!;
    expect(plan.required.map(({ action }) => action)).toEqual(expect.arrayContaining([
      "correct_source_reading", "recover_source_receipt_or_look_up", "assess_and_search_named_harms"
    ]));
    expect(plan.required.flatMap(({ next_step_indexes }) => next_step_indexes).sort((a, b) => a - b))
      .toEqual(blocked.next_steps.map((_, i) => i));
    const stepText: Record<string, RegExp> = {
      recover_source_receipt_or_look_up: /has no receipt showing it was found or looked up/,
      correct_source_reading: /without saying how it was read/,
      check_read_depth: /cannot support read_depth/,
      assess_and_search_named_harms: /harm_screen/,
    };
    for (const { action, next_step_indexes } of plan.required) {
      for (const index of next_step_indexes) expect(blocked.next_steps[index]).toMatch(stepText[action]!);
    }
    for (const value of [foreign, doi, "https", quote, safety_claims[0]!.quote, base.research_target, blocked.round_token!]) {
      expect(JSON.stringify(plan)).not.toContain(value);
    }
    const fixed = check({ round_token: blocked.round_token, carried_state: blocked.carry_forward,
      receipts: [audit, search], safety_claims, harm_screen });
    expect(fixed).toMatchObject({ status: "ready_with_limits", next_steps: [], receipts_verified: 2 });
    expect(fixed.repair_plan).toBeUndefined();
    expect(verifyResearchReceipt(fixed.finalization_receipt!, { secret }).ok).toBe(true);
  });

  it("indexes every repeated group without renumbering the notes omitted from the plan", () => {
    const plan = repairPlan(["check_numbers", "correct_source_reading", "check_numbers"],
      ["fetch_pubmed_record", undefined, "fetch_pubmed_record"]);
    expect(plan.required).toEqual([
      { action: "check_numbers", next_step_indexes: [0, 2] }, { action: "correct_source_reading", next_step_indexes: [1] }
    ]);
    expect(plan.advisory).toEqual([{ action: "fetch_pubmed_record", note_indexes: [0, 2] }]);
  });

  it("keeps a missing search receipt advisory, with no query copied into the action", () => {
    const blocked = check({ later_inputs: malformed, safety_claims, harm_screen });
    const plan = blocked.repair_plan!;
    expect(plan.required.map(({ action }) => action)).toEqual(["correct_source_reading"]);
    const repair = plan.advisory.find(({ action }) => action === "recover_harm_search_receipt");
    expect(repair).toBeDefined();
    expect(blocked.notes![repair!.note_indexes[0]!]).toContain("harm_screen[0].search_query");
    expect(JSON.stringify(plan)).not.toContain(query);
    expect(check({ safety_claims, harm_screen }).status).toBe("ready_with_limits");
    const withSearch = check({ later_inputs: malformed, safety_claims, harm_screen, receipts: [audit, search] });
    expect(withSearch.repair_plan!.advisory.map(({ action }) => action)).not.toContain("recover_harm_search_receipt");
  });

  it("recommends a bounded retry only until two signed attempts are a minute apart", () => {
    const start = Date.now() - 120_000;
    const failure = (s: number) => issueResearchReceipt("full_text_route_failure", {
      doi, pmcid: "PMC9990001", routes: ["europe_pmc"], http: ["500"], state: "PROVIDER_UNAVAILABLE", t: "1"
    }, { secret, now: () => new Date(start + s * 1000) });
    const actions = (seconds: number) => check({
      key_sources: [{ ...source, status: "lead_only", read_depth: "partial_text" }], safety_claims,
      later_inputs: {}, receipts: [failure(seconds), failure(0)]
    }).repair_plan!.advisory.map(({ action }) => action);
    expect(actions(59)).toContain("retry_full_text_after_minute");
    expect(actions(60)).toContain("report_as_unaudited_lead");
    expect(actions(60)).not.toContain("retry_full_text_after_minute");
  });

  it("does not ask for another acquisition after the same paper was fully read", () => {
    const failed = issueResearchReceipt("full_text_route_failure", {
      doi, pmcid: "PMC9990001", routes: ["europe_pmc"], http: ["500"], state: "PROVIDER_UNAVAILABLE", t: "1"
    }, { secret });
    const read = issueResearchReceipt("full_text_read", { doi, content: "a".repeat(16) }, { secret });
    const fields = { key_sources: [{ ...source, status: "lead_only", read_depth: "full_text_read" }],
      safety_claims, later_inputs: {} };
    const withoutRead = check({ ...fields, receipts: [failed] });
    expect(withoutRead.repair_plan?.advisory.map(({ action }) => action)).toContain("retry_full_text_after_minute");
    const withRead = check({ ...fields, receipts: [failed, read] });
    expect(withRead.status).toBe("not_ready");
    expect(withRead.notes?.some(note => note.includes("call acquire_open_full_text again at least a minute"))).toBe(false);
    expect(withRead.notes?.some(note => note.includes("its full text was read, but its methods were not audited by AskRigor."))).toBe(true);
    expect(withRead.repair_plan?.advisory.map(({ action }) => action)).not.toContain("retry_full_text_after_minute");
  });

  it("includes the malformed reading field hint even when an unrelated harm is the only blocker", () => {
    const blocked = check({ safety_claims, later_inputs: { source_reading: [reading,
      { source: "10.1000/unrelated", read_depth: "abstract_only" }] } });
    expect(blocked.repair_plan?.required).toEqual([{ action: "assess_and_search_named_harms", next_step_indexes: [0] }]);
    expect(blocked.repair_plan?.source_reading).toEqual({
      field: "later_inputs.source_reading", entry_fields: ["source", "reading", "quote"]
    });
  });

  it("does not accept conflicting aliases or restart a stopped round", () => {
    const later_inputs = { source_reading: [{ ...reading, read_depth: "abstract_only" }] };
    const first = check({ later_inputs });
    expect(first.repair_plan?.required).toEqual([{ action: "correct_source_reading", next_step_indexes: [0] }]);
    expect(first.next_steps).toEqual([expect.stringContaining("reading and read_depth disagree")]);
    expect(first.next_steps[0]).not.toContain("without saying how it was read");
    const second = check({ later_inputs, round_token: first.round_token });
    const third = check({ later_inputs, round_token: second.round_token });
    expect(third.status).toBe("stopped");
    expect(third.repair_plan).toBeUndefined();
    expect(third.finalization_receipt).toBeUndefined();
    const partial = check({ later_inputs, round_token: second.round_token, safety_claims });
    expect(partial.stuck_steps).toHaveLength(1);
    expect(partial.repair_plan?.required).toEqual([{ action: "assess_and_search_named_harms", next_step_indexes: [0] }]);
    expect(partial.repair_plan?.source_reading).toBeUndefined();
  });

  it("keeps independent declarations and refuses to choose between different quotes", () => {
    const conflict = { ...reading, answer_quote: "synthetic conflicting quote" };
    const first = check({ later_inputs: { source_reading: [conflict] } });
    expect(first.status).toBe("not_ready");
    expect(first.notes?.join(" ")).toContain("quote and answer_quote disagree");
    expect(first.next_steps).toEqual([expect.stringContaining("quote and answer_quote disagree")]);
    expect(first.next_steps[0]).not.toContain(conflict.answer_quote);
    const sameStudy = { ...conflict, source: "https://doi.org/" + doi };
    const hidden = check({ later_inputs: { source_reading: [reading, sameStudy] } });
    expect(hidden.status).toBe("not_ready");
    expect(hidden.finalization_receipt).toBeUndefined();
    expect(hidden.next_steps).toEqual([expect.stringContaining("quote and answer_quote disagree")]);
    const reversed = check({ later_inputs: { source_reading: [sameStudy, reading] } });
    expect(reversed.next_steps).toEqual(hidden.next_steps);
    expect(JSON.stringify(first.repair_plan)).not.toContain(conflict.answer_quote);
    expect(check({ later_inputs: { source_reading: [{ ...conflict, source: "10.1000/other" }, reading] } }).status)
      .toBe("ready_with_limits");
    expect(check({ later_inputs: { source_reading: [{ ...reading, read_depth: reading.reading }] } }).status)
      .toBe("ready_with_limits");
  });

  it("accepts a corrected French disclosure only with the words from the French draft", () => {
    const label = "texte intégral lu, méthodes examinées par AskRigor";
    const answer_draft = `[Essai](https://doi.org/${doi}) (${label}).`;
    const key_sources = [{ ...source, answer_marker: "Essai" }];
    const blocked = check({ answer_draft, key_sources, later_inputs: malformed });
    expect(blocked.repair_plan?.required.map(({ action }) => action)).toContain("correct_source_reading");
    expect(check({ answer_draft, key_sources }).finalization_receipt).toBeUndefined();
    const fixed = check({ answer_draft, key_sources, round_token: blocked.round_token,
      later_inputs: { source_reading: [{ ...reading, quote: label }] } });
    expect(fixed.finalization_receipt).toBeDefined();
  });

  it("does not promise a fresh token when the call itself needs correction", () => {
    const invalid = check({ answer_draft: "" });
    expect(invalid.round_token).toBeUndefined();
    const unavailable = finalizeResearch({ ...base, later_inputs: malformed }, { secret: undefined });
    expect(unavailable.status).toBe("receipts_unavailable");
    expect(unavailable.repair_plan).toBeUndefined();
    expect(invalid.repair_plan).toMatchObject({ required: [{ action: "correct_call_inputs" }],
      round_token: "last_valid_this_turn_if_any" });
  });

  it("labels the new funding blocker at its own position and removes it when supplied", () => {
    const { funding: _funding, ...unfunded } = source;
    const blocked = check({ key_sources: [unfunded] });
    expect(blocked.status).toBe("not_ready");
    expect(blocked.repair_plan?.required).toEqual([{ action: "declare_study_funding", next_step_indexes: [0] }]);
    expect(blocked.next_steps[0]).toContain("Give key_sources.funding for " + doi);
    expect(check().repair_plan).toBeUndefined();
  });

  it("labels missing claim coverage as advisory, at the original note position only", () => {
    const video = "Zx3_synth-1";
    const receipt = issueResearchReceipt("youtube_video_claims", { video, mode: "claims", n: 1 }, { secret });
    const fields = { receipts: [audit, receipt], safety_claims };
    const blocked = check(fields);
    const advisory = blocked.repair_plan?.advisory.find(({ action }) => action === "review_claim_coverage");
    expect(advisory).toBeDefined();
    for (const index of advisory!.note_indexes) expect(blocked.notes![index]).toContain("claim_coverage");
    expect(blocked.repair_plan?.required.map(({ action }) => action)).toEqual(["assess_and_search_named_harms"]);
    const covered = check({ ...fields, later_inputs: { ...base.later_inputs,
      claim_coverage: [{ claim_id: video + "#1", status: "assessed" }] } });
    expect(covered.repair_plan?.advisory.map(({ action }) => action)).not.toContain("review_claim_coverage");
    expect(covered.next_steps).toEqual(blocked.next_steps);
  });

  it("labels the missing research coverage report only for the matching plan and account", () => {
    const account = "synthetic-coverage-account";
    const plan = issueResearchReceipt("research_coverage", {
      acct: account, target: researchTargetDigest(base.research_target), plan: "a".repeat(16)
    }, { secret });
    const input = { ...base, receipts: [audit, plan], safety_claims };
    const blocked = finalizeResearch(input, { secret, researchCoverageAccount: account });
    const advisory = blocked.repair_plan?.advisory.find(({ action }) => action === "review_research_coverage");
    expect(advisory).toBeDefined();
    for (const index of advisory!.note_indexes) expect(blocked.notes![index]).toContain("research_coverage");
    expect(blocked.repair_plan?.required.map(({ action }) => action)).toEqual(["assess_and_search_named_harms"]);
    const other = finalizeResearch(input, { secret, researchCoverageAccount: "different-account" });
    expect(other.repair_plan?.advisory.map(({ action }) => action)).not.toContain("review_research_coverage");
    expect(other.next_steps).toEqual(blocked.next_steps);
  });

  it("keeps the published tool list unchanged and gives text clients the same plan", async () => {
    expect(finalizeResearchPublishedOutputSchema.shape).not.toHaveProperty("repair_plan");
    expect(finalizeResearchOutputSchema.shape).toHaveProperty("repair_plan");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    try {
      type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
      const handlers = new Map<string, Handler>();
      registerTools({ registerTool: (name: string, _config: unknown, execute: Handler) => handlers.set(name, execute) } as
        unknown as McpServer, { mcpSurface: "/mcp", researchAccessRequired: false, findingsLibrary: false });
      const finish = handlers.get("finalize_research")!;
      const input = { ...base, later_inputs: malformed };
      const harms = await finish({ ...base, safety_claims }, { _meta: { "openai/locale": "fr" } });
      expect(harms.content[0]).toMatchObject({ text: expect.stringContaining("Resolve the indexed next_steps before answering") });
      expect(harms.content[0]).toMatchObject({ text: expect.stringContaining("at most 300, remove duplicates") });
      const chat = await finish(input, { _meta: { "openai/locale": "fr" } });
      const text = await finish(input, {});
      for (const result of [chat, text]) {
        expect(result.structuredContent?.repair_plan).toEqual(check({ later_inputs: malformed }).repair_plan);
        expect(result.content[0]).toMatchObject({ text: expect.stringContaining(check({ later_inputs: malformed }).repair_plan!.guidance) });
        expect(result.content[0]).toMatchObject({ text: expect.stringContaining("For source_reading give later_inputs.source_reading entries {source, reading, quote}; copy quote from answer_draft.") });
      }
      expect(text.content).toContainEqual({ type: "text", text: JSON.stringify(withoutGuidanceField(text.structuredContent!)) });
      const leanHandlers = new Map<string, Handler>();
      registerTools({ registerTool: (name: string, _config: unknown, execute: Handler) => leanHandlers.set(name, execute) } as
        unknown as McpServer, { mcpSurface: "/mcp", leanCatalog: true, researchAccessRequired: false, findingsLibrary: false });
      const leanFinish = leanHandlers.get("finalize_research")!;
      const lean = await leanFinish(input, {});
      expect(lean.structuredContent?.repair_plan).toEqual(text.structuredContent?.repair_plan);
      expect(JSON.stringify(lean.structuredContent?.repair_plan)).not.toContain("manage_research_access");
      expect(lean.content[0]).toMatchObject({ text: expect.stringContaining(check({ later_inputs: malformed }).repair_plan!.guidance) });

    } finally {
      vi.unstubAllEnvs();
    }
  });
});

// W245 tests the *existing* seven blockers with an ordinary or practical declaration.
// The callback is presentation only. Retractions are of statements previously taken back,
// not a search for withdrawn publications.
describe("W245: every existing blocker still holds and can be repaired", () => {
  const account = "synthetic-layout-account";
  const claim = "Harm was reported.";
  const countQuote = "30 of 100 versus 10 of 100 over 12 weeks.";
  const binary = { quote: countQuote, outcome: "response", better: "more", option: "A", option_events: 30,
    option_total: 100, comparator: "B", comparator_events: 10, comparator_total: 100, follow_up: "12 weeks", nnt: 9 };
  const wrong = "The kettle cannot spark.";
  const carried_state = check({ corrections: [{ retracted: wrong, change: "The statement is taken back.", by_user: false }] }).carry_forward;
  const { funding: _funding, ...unfunded } = source;
  const cases = [
    { action: "recover_source_receipt_or_look_up", fail: { receipts: [] }, fix: { receipts: [audit] } },
    { action: "correct_source_reading", fail: { later_inputs: malformed }, fix: { later_inputs: base.later_inputs } },
    { action: "check_numbers", fail: { binary_results: [binary], answer_draft: base.answer_draft + " " + countQuote },
      fix: { binary_results: [{ ...binary, nnt: 5, quote: countQuote + " NNT 5.", harms_quote: "Harm was reported." }],
        answer_draft: base.answer_draft + " " + countQuote + " NNT 5." } },
    { action: "assess_and_search_named_harms", fail: { safety_claims }, fix: { harm_screen, receipts: [audit, search] } },
    { action: "revise_retracted_statement", fail: { carried_state, answer_draft: base.answer_draft + "\n\n" + wrong },
      fix: { answer_draft: base.answer_draft } },
    { action: "compare_plain_answer", fail: {}, fix: { plain_answer_comparison: [{ claim, outcome: "not_checked" }] }, note: true },
    { action: "declare_study_funding", fail: { key_sources: [unfunded] }, fix: { key_sources: [source] } },
  ] as const;
  const snapshot = (r: ReturnType<typeof finalizeResearch>) => ({
    status: r.status, steps: r.next_steps, kinds: r.next_step_kinds, limits: r.limits, caveats: r.caveats,
    repair: r.repair_plan, check: r.check_line, answer: r.checked_answer, comparison: r.plain_answer
  });
  it.each(cases)("$action is identical off/on, usual/practical, before and after repair", ({ action, fail, fix, ...spec }) => {
    const run = (layout: "practical" | "usual", enabled: boolean, repaired: boolean) => {
      const registration = issueResearchReceipt("plain_answer", { acct: account, target: researchTargetDigest(base.research_target),
        claims: [plainAnswerClaimDigest(claim)], t: 1, ...(enabled ? { al: layout } : {}) }, { secret });
      const fields = { ...base, ...fail, ...(repaired ? fix : {}) };
      const receiptList = fields.receipts as readonly string[];
      const eligible = vi.fn();
      return finalizeResearch({ ...fields, receipts: [registration, ...receiptList] }, {
        secret, plainAnswer: { account, note: "note" in spec && spec.note === true },
        ...(enabled ? { onPracticalFirstFailure: eligible } : {})
      });
    };
    const blocked = run("usual", false, false);
    expect(blocked.status).toBe("not_ready");
    expect(blocked.repair_plan?.required.map(({ action }) => action)).toContain(action);
    const repaired = run("usual", false, true);
    expect(repaired.repair_plan?.required.map(({ action }) => action) ?? []).not.toContain(action);
    for (const layout of ["usual", "practical"] as const) for (const enabled of [false, true]) {
      expect(snapshot(run(layout, enabled, false))).toEqual(snapshot(blocked));
      expect(snapshot(run(layout, enabled, true))).toEqual(snapshot(repaired));
    }
  });
});

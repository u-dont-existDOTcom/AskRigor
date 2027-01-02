import { createHash } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService }
  from "@askrigor/evidence-repository";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ABSENCE_SWEEP_RULES, SEARCH_COVERAGE_VALUES, SMALL_LITERATURE_SEARCH_NOTE, nameFormInQuery
} from "../apps/research-mcp/src/absence-searches.js";
import { laterInputNames } from "../apps/research-mcp/src/later-inputs.js";
import {
  communitySkipCaveat, finalizeResearch, finalizeResearchInputSchema, parseFinalizeResearchInput, type FinalizeResearchOutput
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { discoveryQueryDigest, issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { planResearchCoverage, type ResearchCoveragePlan } from "../apps/research-mcp/src/research-coverage.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { createResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { advisoryNotes, assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";

// The free Claude test of 5 Nov 2026 (Claude Sonnet with AskRigor, on Piliostigma reticulatum leaves): the answer passed
// the final check saying no mammal toxicity study exists, after PubMed and Europe PMC searches under the plant's usual
// name. It missed a paper whose title spells it "Pilostigma" and a 2022 study in a journal neither index covers. HRP
// already asks for both searches (UserNamedInterventionSweep, HistoricalVocabularyAndCitationBackchain,
// NoHumanEvidenceAbsenceClaimBeforeSweep); a small search's result now names them, and the final check asks for them
// beside a not-found claim, as notes, checking exactly each name form declared searched. The plant, studies and counts
// here are invented.
const SECRET = "not-found-sweep-test-secret-0123456789abcdef";
const TARGET = "Toxicity of a synthetic shrub's leaves";
const DOI = "10.1000/sweep-trial";
const NAME = "Sampleia reticulata";
const VARIANT = "Samplia reticulata";
const AUDITED = "full text read, methods audited by AskRigor";
const ABSENT = "No study of the leaves' toxicity in mammals turned up in these searches.";
const REASON = "Synthetic fixture isolates the not-found searches.";
const NOT_APPLICABLE = { status: "not_applicable" as const, reason: REASON };
const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
  issueResearchReceipt(kind, claims, { secret: SECRET });
const searched = (query: string, src: "pubmed" | "europepmc" | "ctgov" | "openalex" = "pubmed") =>
  sign("literature_search", { src, q: discoveryQueryDigest([query]), ret: 2, n: 2 });
const input = (overrides: Record<string, unknown> = {}, later: Record<string, unknown> = {}) => ({
  receipts: [sign("study_audit", { doi: DOI, content: "a".repeat(16) }), searched(`${NAME} toxicity`)],
  research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: REASON, commercial_review_applicability: NOT_APPLICABLE, intervention_identity: NOT_APPLICABLE,
  full_text_search: { status: "not_needed", reason: REASON }, lab_preparation: NOT_APPLICABLE,
  key_sources: [{ id: DOI, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: "Trial" }],
  absence_claims: [{ quote: ABSENT, state: "support_not_located" }],
  scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], key_terms: [], safety_claims: [],
  safety_question: false, mechanism_claims: [], recommendations: [],
  answer_draft: [`[Trial](https://doi.org/${DOI}) (${AUDITED}) gave rats an extract of ${NAME} leaves.`, ABSENT,
    communitySkipCaveat(REASON)].join("\n\n"),
  later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED }], ...later },
  ...overrides
});
const check = (overrides: Record<string, unknown> = {}, later: Record<string, unknown> = {}) =>
  assertNextStepsContract(finalizeResearch(input(overrides, later), { secret: SECRET }));

async function researchTools(options: Partial<RegisterToolsOptions> = {}) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  const access = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic identity secret for registered coverage tests"),
  });
  for (const subject of ["auth0|planner", "auth0|other"]) {
    await access.acceptFreeContributor(subject, {
      noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true,
      paidPrivateAlternativeAcknowledged: true,
    });
  }
  type Handler = (args: unknown, extra: unknown) => Promise<CallToolResult>;
  const handlers = new Map<string, Handler>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: Handler) => handlers.set(name, execute) } as unknown as McpServer, { researchAccessRequired: true, mcpSurface: "/mcp",
    researchContributorAccessService: access, findingsLibrary: false, ...options });
  const call = (tool: string, args: unknown, subject = "auth0|planner") => handlers.get(tool)!(args, {
    authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject } },
  });
  const plan = (subject?: string) => call("manage_research_access", { action: "plan_research", later_inputs: { researchMenu: {
    research_target: TARGET, steering_choice: "none", tasks: [{
      task: "Search for the shrub's historical use", kind: "study_search", could_change: "conclusion", sources: 1,
      coverage: { kind: "historical_route", target: "leaf infusion" },
    }],
  } } }, subject);
  const finalize = async (overrides: Record<string, unknown> = {}, later: Record<string, unknown> = {}, subject?: string,
    proof?: string) => {
    const result = await call("finalize_research", input(overrides, { ai_readings: "caller", ...later }), subject);
    expect(result.structuredContent).toBeDefined();
    if (proof !== undefined) console.log(`W92 returned text: ${proof}\n` +
      result.content.filter(block => block.type === "text").map(block => block.text).join("\n") + "\nW92 end returned text");
    return assertNextStepsContract(result.structuredContent as FinalizeResearchOutput);
  };
  return { access, call, plan, finalize };
}

describe("covering the source plan in the final check", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("carries a signed plan receipt through the registered tools for its account and target", async () => {
    const { access, plan, finalize } = await researchTools();
    const planned = await plan();
    expect(planned.structuredContent, JSON.stringify(planned.structuredContent)).toMatchObject({ ok: true });
    const menu = (planned.structuredContent?.researchMenu ?? {}) as {
      coverage_plan: ResearchCoveragePlan; coverage_receipt: string;
    };
    expect(menu.coverage_receipt).toMatch(/^rr1~research_coverage~/u);
    expect(planned.structuredContent?.next_step).toContain("Pass researchMenu.coverage_receipt");
    const blocks = planned.content.map((block) => block.type === "text" ? block.text : "");
    expect(blocks[0]).toContain("Pass researchMenu.coverage_receipt");
    expect(blocks).toContainEqual(expect.stringContaining("Before the first final check, give later_inputs.source_reading"));
    const guide = blocks.find(block => block.includes("Before the first final check, give later_inputs.source_reading"));
    expect(guide).toContain("complete list in later_inputs.key_sources");
    expect(guide).toContain("later_inputs.community_leads:");
    expect(blocks).toContainEqual(expect.stringContaining(`researchMenu.coverage_receipt: ${menu.coverage_receipt}`));
    const claims = {
      acct: plainAnswerAccountBinding(SECRET, access.accountKeyForSubject("auth0|planner")),
      target: researchTargetDigest(TARGET),
      rows: createHash("sha256").update(JSON.stringify(menu.coverage_plan.rows)).digest("hex"),
    };
    expect(verifyResearchReceipt(menu.coverage_receipt, { secret: SECRET })).toMatchObject({
      ok: true, kind: "research_coverage", claims,
    });
    const receipts = [...input().receipts, menu.coverage_receipt, menu.coverage_receipt];
    const reminders = (result: FinalizeResearchOutput) => advisoryNotes(result)
      .filter((note) => note.includes("issued a coverage plan"));
    const missing = await finalize({ receipts });
    expect(reminders(missing)).toEqual([
      "plan_research issued a coverage plan. Pass it unchanged in later_inputs.research_coverage.plan and report the searches in later_inputs.research_coverage.results.",
    ]);
    expect(missing.next_steps).toEqual([]);
    const declaration = { plan: menu.coverage_plan, results: [] };
    const carried = await finalize({ receipts }, { research_coverage: declaration });
    expect(reminders(carried)).toEqual([]);
    expect(carried.limits).toContain("No completed search of primary books for leaf infusion was reported.");
    expect(reminders(await finalize({ receipts }, {}, "auth0|other"))).toEqual([]);
    expect(reminders(await finalize({ receipts, research_target: "Another question entirely" }))).toEqual([]);
    const copied = await finalize({ receipts }, { research_coverage: declaration }, "auth0|other");
    expect(copied.limits).toContain("The search coverage plan could not be matched to this research.");
  });

  it("reports only what is known about every planned source, in both registered-tool outputs", async () => {
    const { access, call } = await researchTools();
    const account = plainAnswerAccountBinding(SECRET, access.accountKeyForSubject("auth0|planner"));
    const cases = [
      { coverage: { kind: "historical_route", target: "leaf infusion" },
        sources: ["historical_terms", "primary_books", "citation_chains", "specialist_studies"],
        names: ["older names and terms for leaf infusion", "primary books for leaf infusion",
          "citation trails for leaf infusion", "specialist studies for leaf infusion"] },
      { coverage: { kind: "regional_product", target: "Synthetic product" },
        sources: ["local_names", "maker", "studies", "trial_registrations", "official_records"],
        names: ["local names for Synthetic product", "the maker's records for Synthetic product",
          "studies for Synthetic product", "trial registrations for Synthetic product", "official records for Synthetic product"] },
      { coverage: { kind: "principal_community", target: "Specialist Forum", why: "Specialist reports",
        exposure: "Rinse", route: "rinse", duration: "two weeks", outcome: "continued use" },
        sources: ["community"], names: ["the principal community (Specialist Forum)"] },
    ] as const;
    const reason = "The archive was closed.";
    for (const { coverage, sources, names } of cases) {
      const plan = planResearchCoverage([{ coverage }], TARGET, account, SECRET)!;
      for (const state of ["absent", "limited", "searched", "invalid"] as const) {
        const results = state === "absent" ? [] : sources.map((source) => ({
          task: 1, source, state: state === "invalid" ? "searched" : state,
          ...(state === "limited" ? { reason } : state === "invalid" ? { query: 123 } : {}),
        }));
        const returned = await call("finalize_research", input({}, {
          ai_readings: "caller", research_coverage: { plan, results },
        }));
        const output = assertNextStepsContract(returned.structuredContent as FinalizeResearchOutput);
        const content = returned.content.map((block) => block.type === "text" ? block.text : "").join("\n");
        if (state === "invalid") {
          for (const [index] of sources.entries()) {
            const diagnostic = `The AI's entry for this search is incomplete or invalid (research_coverage.results[${index}]: query).`;
            expect(advisoryNotes(output)).toContain(diagnostic);
            expect(content).toContain(diagnostic);
          }
        }
        for (const name of names) {
          const absent = `No completed search of ${name} was reported.`;
          const unmatched = `A search of ${name} was reported, but AskRigor couldn't match it to a search it saw ${coverage.kind === "principal_community" ? "and couldn't find the declared words" : "or to words"} in the answer.`;
          const reported = state === "searched" || state === "invalid";
          const expected = reported ? unmatched : absent + (state === "limited" ? ` Reported reason: ${reason}` : "");
          expect(output.limits).toContain(expected);
          expect(content).toContain(expected);
          expect(output.limits).not.toContain(reported ? absent : unmatched);
        }
        expect(output.next_steps).toEqual([]);
      }
    }
  });

  it("reports open historical and regional sources beside the searches actually declared", () => {
    const plan = planResearchCoverage([
      { coverage: { kind: "historical_route", target: "薬の近接投与" } },
      { coverage: { kind: "regional_product", target: "青鈴錠" } },
    ], TARGET, "", SECRET)!;
    const reading = "Les archives décrivent la préparation mais ne donnent aucun résultat mesuré.";
    const query = "近接投与 薬史";
    const draft = `${input().answer_draft}\n\n${reading}`;
    const result = check({ answer_draft: draft, receipts: [...input().receipts, searched(query)] }, { research_coverage: {
      plan, results: [
        { task: 1, source: "historical_terms", state: "searched", query, answer_quote: reading },
        { task: 1, source: "primary_books", state: "limited", reason: "The archive copy was unavailable." },
        { task: 2, source: "trial_registrations", state: "searched", query, answer_quote: reading },
      ],
    } });
    expect(result.limits.join(" ")).not.toContain("older names and terms");
    expect(result.limits).toContain("No completed search of primary books for 薬の近接投与 was reported. Reported reason: The archive copy was unavailable.");
    expect(result.limits).toContain("A search of trial registrations for 青鈴錠 was reported, but AskRigor couldn't match it to a search it saw or to words in the answer.");
    expect(result.limits).toContain("No completed search of official records for 青鈴錠 was reported.");
    expect(result.next_steps).toEqual([]);
  });

  it("requires a matching trial registry search even with a declared external link", () => {
    const plan = planResearchCoverage([{ coverage: { kind: "regional_product", target: "Synthetic product" } }],
      TARGET, "", SECRET)!;
    const query = "synthetic product trial";
    const answer_quote = "The synthetic records do not establish an outcome.";
    const report = (receipts: string[], link?: string) => check({
      answer_draft: `${input().answer_draft}\n\n${answer_quote}`, receipts: [...input().receipts, ...receipts],
    }, { research_coverage: { plan, results: [{ task: 1, source: "trial_registrations", state: "searched",
      query, answer_quote, ...(link === undefined ? {} : { link }) }] } });
    const limit = "A search of trial registrations for Synthetic product was reported, but AskRigor couldn't match it to a search it saw or to words in the answer.";
    expect(report([], "https://example.org/trials").limits).toContain(limit);
    expect(report([searched(query)], "https://example.org/trials").limits).toContain(limit);
    expect(report([searched("different query", "ctgov")]).limits).toContain(limit);
    expect(report([searched(query, "ctgov")]).limits).not.toContain(limit);
  });

  it("flags duplicate entries without falsely reporting a completed source as open", () => {
    const plan = planResearchCoverage([{ coverage: { kind: "historical_route", target: "leaf infusion" } }],
      TARGET, "", SECRET)!;
    const answer_quote = "The archive documents the route but not a measured outcome.";
    const complete = ["historical_terms", "primary_books", "citation_chains", "specialist_studies"].map((source) => ({
      task: 1, source, state: "searched", query: "leaf infusion history", link: "https://archive.example/source", answer_quote,
    }));
    const missing = { ...complete[0]!, answer_quote: "This sentence is absent." };
    const report = (results: unknown[]) => check({ answer_draft: `${input().answer_draft}\n\n${answer_quote}` },
      { research_coverage: { plan, results } });
    const duplicate = "Give one search entry for older names and terms in task 1.";
    const mismatch = "For older names and terms in task 1, give the matching search and the answer's own words on what it found.";
    const limit = "A search of older names and terms for leaf infusion was reported, but AskRigor couldn't match it to a search it saw or to words in the answer.";
    for (const results of [[...complete, complete[0]], [missing, ...complete]]) {
      const result = report(results);
      expect(advisoryNotes(result)).toContain(duplicate);
      expect(advisoryNotes(result)).not.toContain(mismatch);
      expect(result.limits.filter((line) => line.startsWith("No completed search of ") || line.startsWith("A search of "))).toEqual([]);
      expect(result.next_steps).toEqual([]);
    }
    const incomplete = report([missing, missing, ...complete.slice(1)]);
    expect(advisoryNotes(incomplete)).toEqual(expect.arrayContaining([duplicate, mismatch]));
    expect(incomplete.limits).toContain(limit);
  });

  it("binds the plan proof to the question as well as its account and rows", () => {
    const plan = planResearchCoverage([{ coverage: { kind: "historical_route", target: "leaf infusion" } }],
      TARGET, "", SECRET)!;
    const declaration = { research_coverage: { plan, results: [] } };
    expect(check({}, declaration).limits).not.toContain("The search coverage plan could not be matched to this research.");
    const copied = check({ research_target: "Another question about the same leaves" }, declaration);
    expect(copied.limits).toContain("The search coverage plan could not be matched to this research.");
  });

  it("requires the declared answer quote to appear in the draft even with a recorded search", () => {
    const plan = planResearchCoverage([{ coverage: { kind: "historical_route", target: "leaf infusion" } }],
      TARGET, "", SECRET)!;
    const query = "leaf infusion archive";
    const answer_quote = "The archive describes the older route.";
    const results = [{ task: 1, source: "historical_terms", state: "searched", query, answer_quote }];
    const base = { receipts: [...input().receipts, searched(query)] };
    const limit = "A search of older names and terms for leaf infusion was reported, but AskRigor couldn't match it to a search it saw or to words in the answer.";
    expect(check(base, { research_coverage: { plan, results } }).limits).toContain(limit);
    expect(check({ ...base, answer_draft: `${input().answer_draft}\n\n${answer_quote}` },
      { research_coverage: { plan, results } }).limits).not.toContain(limit);
  });

  it("names only known invalid entry fields without echoing unknown keys or values", () => {
    const plan = planResearchCoverage([{ coverage: { kind: "historical_route", target: "leaf infusion" } }],
      TARGET, "", SECRET)!;
    const result = check({}, { research_coverage: { plan, results: [
      { source: "historical_terms", state: "searched", task_number: 1, secret_value: "not for an error message" },
      { task: 1, source: "historical_terms", state: "searched", "private field with spaces": "private value" },
    ] } });
    const notes = advisoryNotes(result).filter((note) => note.includes("research_coverage.results["));
    expect(notes).toHaveLength(2);
    expect(notes[0]).toContain("The AI's entry for this search is incomplete or invalid (research_coverage.results[0]: task");
    expect(notes[0]).toContain("unrecognized field");
    expect(notes.join(" ")).not.toContain("task_number");
    expect(notes.join(" ")).not.toContain("secret_value");
    expect(notes[1]).toBe("The AI's entry for this search is incomplete or invalid (research_coverage.results[1]: unrecognized field).");
    expect(notes.join(" ")).not.toContain("not for an error message");
    expect(notes.join(" ")).not.toContain("private field with spaces");
    expect(notes.join(" ")).not.toContain("private value");
  });

  it("flags a source of the wrong kind and distinguishes declared external links from missing searches", () => {
    const plan = planResearchCoverage([{ coverage: { kind: "historical_route", target: "leaf infusion" } }],
      TARGET, "", SECRET)!;
    const query = "leaf infusion archive";
    const answer_quote = "The archive describes the older route.";
    const entry = { task: 1, source: "historical_terms", state: "searched", query, answer_quote };
    const report = (results: unknown[]) => check({ answer_draft: `${input().answer_draft}\n\n${answer_quote}` },
      { research_coverage: { plan, results } });
    const limit = "A search of older names and terms for leaf infusion was reported, but AskRigor couldn't match it to a search it saw or to words in the answer.";
    expect(report([entry]).limits).toContain(limit);
    expect(report([{ ...entry, link: "https://example.org/archive" }]).limits).not.toContain(limit);
    const wrong = report([{ ...entry, source: "maker", link: "https://example.org/maker" }]);
    expect(advisoryNotes(wrong)).toContain("The search for maker records does not match a source planned for task 1.");
    expect(wrong.limits).toContain("No completed search of older names and terms for leaf infusion was reported.");
  });

  it("W374: requires the principal community's actual query and a read or declared empty search", () => {
    const coverage = { kind: "principal_community", target: "Specialist Forum", why: "Specialist reports",
      exposure: "Rinse at the planned strength", route: "rinse", duration: "two weeks", outcome: "continued use" } as const;
    const plan = planResearchCoverage([{ coverage }], TARGET, "", SECRET)!;
    const query = "rinse two weeks";
    const answer_quote = "The search did not establish a matching outcome.";
    const report = (queries: string[], threads_read: { url: string }[], matching_reports = 0, access_boundary?: string, quote = answer_quote) =>
      check({ answer_draft: `${input().answer_draft}\n\n${answer_quote}`, community_searches: [{
        community: "Specialist Forum", platform: "forum", queries, threads_read, url: "https://forum.example/",
        ...(access_boundary === undefined ? {} : { access_boundary }),
      }] }, { research_coverage: { plan, results: [{
        task: 1, source: "community", state: "searched", query, answer_quote: quote, matching_reports,
      }] } });
    const threads = [{ url: "https://forum.example/thread" }];
    const limit = "A search of the principal community (Specialist Forum) was reported, but AskRigor couldn't match it to a search it saw.";
    const quoteLimit = "A search of the principal community (Specialist Forum) was reported, but AskRigor couldn't find the declared words in the answer.";
    const bothLimit = "A search of the principal community (Specialist Forum) was reported, but AskRigor couldn't match it to a search it saw and couldn't find the declared words in the answer.";
    expect(report([query], threads, 1, undefined, "Unshown answer words").limits).toContain(quoteLimit);
    expect(report(["another query"], threads, 1, undefined, "Unshown answer words").limits).toContain(bothLimit);
    const split = check({ answer_draft: `${input().answer_draft}\n\n${answer_quote}`, community_searches: [{
      community: "Specialist Forum", platform: "forum", queries: [query], threads_read: threads,
    }] }, { research_coverage: { plan, results: [
      { task: 1, source: "community", state: "searched", query, answer_quote: "Unshown answer words", matching_reports: 1 },
      { task: 1, source: "community", state: "searched", query: "another query", answer_quote, matching_reports: 1 },
    ] } });
    expect(split.limits).toContain("A search of the principal community (Specialist Forum) was reported, but AskRigor couldn't match the search and answer words on the same entry.");
    expect(report([query], threads, 1).limits).not.toContain(limit);
    expect(report(["another query"], threads, 1).limits).toContain(limit);
    expect(report([query], [], 0).limits).toContain(limit);
    expect(report([query], [], 0, "no_relevant_results").limits).not.toContain(limit);
    expect(report([query], [], 1, "no_relevant_results").limits).toContain(limit);
  });

  it("keeps a general forum from closing the declared specialist forum or changing its exposure scope", () => {
    const coverage = { kind: "principal_community", target: "近接法の会", why: "専門の掲示板", exposure: "窓への配置",
      route: "間接", duration: "三か月", outcome: "継続使用" } as const;
    const plan = planResearchCoverage([{ coverage }], TARGET, "", SECRET)!;
    const sentence = "一般の掲示板で短期の報告を読みました。";
    const query = "窓 間接 三か月";
    const draft = `${input().answer_draft}\n\n${sentence}`;
    const result = check({ answer_draft: draft, community_searches: [{ community: "一般", platform: "forum",
      queries: [query], threads_read: [{ url: "https://general.example/thread" }] }] }, { research_coverage: {
      plan, results: [{ task: 1, source: "community", state: "searched", query, answer_quote: sentence, matching_reports: 1 }],
    } });
    expect(result.limits).toContain("A search of the principal community (近接法の会) was reported, but AskRigor couldn't match it to a search it saw.");
    expect(result.next_steps).toEqual([]);
    const changed = check({}, { research_coverage: {
      plan: { ...plan, rows: [{ task: 1, coverage: { ...coverage, duration: "一週間" } }] }, results: [],
    } });
    expect(changed.limits).toContain("The search coverage plan could not be matched to this research.");
  });

  it("matches a principal community under the gate's spelling rules and names it in a mismatch note", () => {
    const coverage = { kind: "principal_community", target: "Longevity Forum", why: "Specialist forum",
      exposure: "Rinse at the planned strength", route: "rinse", duration: "two weeks", outcome: "continued use" } as const;
    const plan = planResearchCoverage([{ coverage }], TARGET, "", SECRET)!;
    const query = "rinse two weeks";
    const sentence = "One report described the rinse for two weeks.";
    const report = (community: string) => check({ answer_draft: `${input().answer_draft}\n\n${sentence}`,
      community_searches: [{ community, platform: "forum", queries: [query],
        threads_read: [{ url: "https://forum.example/thread" }] }] }, { research_coverage: {
      plan, results: [{ task: 1, source: "community", state: "searched", query, answer_quote: sentence, matching_reports: 1 }],
    } });
    expect(report("longevity forum").limits).not.toContain("A search of the principal community (Longevity Forum) was reported, but AskRigor couldn't match it to a search it saw.");
    expect(advisoryNotes(report("General Forum"))).toContain(
      "For the principal community (Longevity Forum) in task 1, give the matching community identity, exact query, and matching_reports with a read or declared empty search.");
  });

  it("offers evidence matching only to a dev account with the switch or a live trial window", async () => {
    let now = Date.now();
    const { access, call, plan, finalize } = await researchTools({ researchTrialWindows: createResearchTrialWindows(() => now) });
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", access.accountKeyForSubject("auth0|planner"));
    const evidence = [{ claim_quote: "Words missing from the draft", scope_quote: "The setting", fit: "direct", layer: "human" }];
    const parsed = parseFinalizeResearchInput(input({}, {
      balance: { applies: false, reason: "The question concerns only the name of the shrub." },
      evidence_match: evidence,
    }), { evidenceMatch: true });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toMatchObject({ evidence_match: evidence });
      expect(parsed.data).not.toHaveProperty("balance");
    }
    const assertFeature = async (enabled: boolean, subject = "auth0|planner") => {
      const planned = await plan(subject);
      expect(planned.structuredContent, JSON.stringify(planned.structuredContent)).toMatchObject({ ok: true, researchMenu: { next: "go_on" } });
      expect(JSON.stringify(planned).includes("later_inputs.evidence_match")).toBe(enabled);
      expect(JSON.stringify(planned).includes("not as a separate AI reading or another final-check round")).toBe(enabled);
      const notes = advisoryNotes(await finalize({}, { evidence_match: evidence }, subject));
      const unknown = notes.find((note) => note.includes('Unknown later input "evidence_match"'));
      if (enabled) {
        expect(unknown).toBeUndefined();
        expect(notes).toContain("evidence_match[0] needs the result's exact words from the draft.");
      } else {
        expect(unknown).toBeDefined();
        expect(unknown?.split("Its later inputs: ")[1]).not.toContain("evidence_match");
        expect(notes.some((note) => note.startsWith("evidence_match["))).toBe(false);
      }
    };
    vi.stubEnv("ASKRIGOR_EVIDENCE_MATCH", undefined);
    await assertFeature(false);
    vi.stubEnv("ASKRIGOR_EVIDENCE_MATCH", "dev");
    await assertFeature(true);
    const evidenceReply = await finalize({}, { evidence_match: evidence }, undefined, "claim evidence match");
    expect(advisoryNotes(evidenceReply)).toContain("evidence_match[0] needs the result's exact words from the draft.");
    expect(advisoryNotes(evidenceReply)).toContain("Claim-level declaration feedback only: use these notes with an ordinary review or correction already needed, or for a later answer. They do not by themselves justify changing a passing draft or another finalize_research call.");
    expect(evidenceReply.next_steps).toEqual([]);
    await assertFeature(false, "auth0|other");
    vi.stubEnv("ASKRIGOR_EVIDENCE_MATCH", "on");
    await assertFeature(false);
    vi.stubEnv("ASKRIGOR_EVIDENCE_MATCH", "trial");
    await assertFeature(false);
    const opened = await call("manage_research_access", { action: "set_research_trial", later_inputs: {
      researchTrial: { claimAccounting: false, hrpCore: false, indirectEvidence: false, evidenceMatch: true, minutes: 1 },
    } });
    expect(opened.structuredContent).toMatchObject({ ok: true, researchTrial: { evidenceMatch: true } });
    await assertFeature(true);
    await assertFeature(false, "auth0|other");
    now += 60_001;
    await assertFeature(false);
  });

  it("checks declared study scope and an untreated baseline in the draft without inferring meaning", () => {
    const checkEvidence = (overrides: Record<string, unknown>, later: Record<string, unknown>) =>
      assertNextStepsContract(finalizeResearch(input(overrides, later), { secret: SECRET, evidenceMatch: true }));
    const claim = "Le délai a diminué de huit jours.";
    const scope = "L'essai comparait les deux groupes en milieu hospitalier.";
    const difference = "La question porte sur les soins à domicile.";
    const human = "Les effets chez l'humain restent inconnus.";
    const chance = "Le taux de référence des personnes non traitées est inconnu.";
    const statement = [claim, scope, difference, human, chance].join(" ");
    const evidence = { claim_quote: claim, scope_quote: scope, source_ids: [DOI],
      fit: "indirect", fit_quote: difference, layer: "animal", human_quote: human,
      chance: { state: "unknown", quote: chance } };
    const result = checkEvidence({ answer_draft: `${input().answer_draft}\n\n${statement}` }, { evidence_match: [evidence] });
    expect(advisoryNotes(result).filter((note) => note.startsWith("evidence_match"))).toEqual([]);
    const separated = checkEvidence({ answer_draft: `${input().answer_draft}\n\n${[claim, scope, difference, chance].join(" ")}\n\n${human}` },
      { evidence_match: [evidence] });
    expect(advisoryNotes(separated).filter((note) => note.startsWith("evidence_match"))).toEqual([
      "evidence_match[0] should say what is known in people within the same prose block as the result.",
    ]);
    const absent = checkEvidence({ answer_draft: `${input().answer_draft}\n\n${[scope, difference, human, chance].join(" ")}` },
      { evidence_match: [evidence] });
    expect(advisoryNotes(absent).filter((note) => note.startsWith("evidence_match"))).toEqual([
      "evidence_match[0] needs the result's exact words from the draft.",
    ]);
    const absentAndWrongSource = checkEvidence({ answer_draft: `${input().answer_draft}\n\n${scope}` },
      { evidence_match: [{ ...evidence, source_ids: ["10.1000/other-paper"] }] });
    expect(advisoryNotes(absentAndWrongSource).filter((note) => note.startsWith("evidence_match"))).toEqual([
      "evidence_match[0] needs the result's exact words from the draft.",
      "evidence_match[0] cites a source outside key_sources. Give this result's key source identifiers.",
    ]);
    const duplicated = checkEvidence({}, { evidence_match: [
      { ...evidence, source_ids: ["10.1000/other-paper"] },
      { ...evidence, source_ids: ["10.1000/other-paper"] },
    ] });
    expect(advisoryNotes(duplicated).filter((note) => note.startsWith("evidence_match")))
      .toEqual(advisoryNotes(absentAndWrongSource).filter((note) => note.startsWith("evidence_match")));
    expect(duplicated.next_steps).toEqual(absentAndWrongSource.next_steps);
    const bad = checkEvidence({ answer_draft: `${input().answer_draft}\n\n${claim}\n\n${scope}` }, { evidence_match: [{
      ...evidence, chance: { state: "matched", quote: claim, source_ids: ["10.1000/other-paper"] },
    }] });
    const notes = advisoryNotes(bad).filter((note) => note.startsWith("evidence_match"));
    expect(notes).toHaveLength(4);
    expect(notes.join(" ")).toContain("comparable untreated group");
    expect(bad.next_steps).toEqual([]);
  });
});

// The note and the limit, word for word.
const FORMS_ASK = "search the key name's other spellings, older names and synonyms, each with search_pubmed or " +
  "search_europe_pmc, and give each in later_inputs.name_forms as {form, query}, with that search's exact query, and " +
  "the key name as the answer writes it in later_inputs.key_name";
// With the key name the answer shows given (the review of 5 Nov 2026), the ask leaves it out.
const FORMS_ASK_NAMED = FORMS_ASK.replace(", and the key name as the answer writes it in later_inputs.key_name", "");
// With forms searched here and only the key name missing, the ask is for it alone (the recheck of 5 Nov 2026).
const KEY_NAME_ASK = "give the key name as the answer writes it in later_inputs.key_name, copied from answer_draft, so " +
  "the other names searched in name_forms count";
// Owner answer 283a (9 Nov 2026): the ask names the free all-journal index first.
const BEYOND_ASK = "search a source beyond PubMed and Europe PMC: search_europe_pmc with later_inputs.index all_journals " +
  "searches OpenAlex, a free index of nearly all journals, or your own web search finds journals they don't index " +
  "(then give other_journals in later_inputs.search_coverage), and search_clinical_trials covers trial registries";
const sweep = (...asks: string[]) => `The answer says something was not found: before saying so, ${ABSENCE_SWEEP_RULES} ` +
  `ask you to ${asks.join("; and ")}.`;
const notFoundLimit = (uncovered: string) => "Where this answer says something was not found, it means the searches " +
  `made here (PubMed) did not find it${uncovered === "" ? "" : `, and they did not cover ${uncovered}`}; that is not ` +
  "evidence that it does not exist.";
const sweepNotes = (result: FinalizeResearchOutput) =>
  advisoryNotes(result).filter((note) => note.startsWith("The answer says something was not found: before"));
const formNotes = (result: FinalizeResearchOutput) =>
  advisoryNotes(result).filter((note) => note.startsWith("name_forms["));

describe("the searches before a not-found claim: shape", () => {
  it("names HRP's three rules, and takes name_forms and search_coverage's newer form as later inputs", () => {
    expect(ABSENCE_SWEEP_RULES).toBe("HRP UserNamedInterventionSweep, HistoricalVocabularyAndCitationBackchain and " +
      "NoHumanEvidenceAbsenceClaimBeforeSweep");
    expect(laterInputNames("finalize_research")).toEqual(expect.arrayContaining(["name_forms", "search_coverage"]));
    expect(SEARCH_COVERAGE_VALUES).toEqual(["historical_terms", "citation_chains", "grey_literature", "other_journals"]);
    // The published input keeps its three values (owner answer 189a): other_journals goes in later_inputs.
    expect(finalizeResearchInputSchema.shape.search_coverage.safeParse(["other_journals"]).success).toBe(false);
  });

  it("matches a name form against its query exactly, in any script, case or compatibility form", () => {
    expect(nameFormInQuery({ form: VARIANT, query: `${VARIANT.toUpperCase()} AND toxicity` })).toBe(true);
    expect(nameFormInQuery({ form: "ピリオスティグマ", query: "ピリオスティグマ 毒性" })).toBe(true);
    expect(nameFormInQuery({ form: "Ｓａｍｐｌｉａ", query: `${VARIANT} toxicity` })).toBe(true);
    expect(nameFormInQuery({ form: VARIANT, query: `${NAME} toxicity` })).toBe(false);
  });
});

describe("the searches before a not-found claim: the final check", () => {
  it("asks for the key name's other forms and a source beyond the indexes, and names both gaps in the limit", () => {
    const result = check();
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    expect(result.round).toEqual({ number: 1, limit: 10 });
    expect(sweepNotes(result)).toEqual([sweep(FORMS_ASK, BEYOND_ASK)]);
    expect(result.limits).toContain(notFoundLimit("older or variant terms, citation chains, grey literature and " +
      "journals outside PubMed and Europe PMC"));
  });

  it("takes a name form searched here as older or variant terms covered, and stops asking for it", () => {
    const result = check({ receipts: [...input().receipts as string[], searched(`${VARIANT} toxicity`)] },
      { name_forms: [{ form: VARIANT, query: `${VARIANT} toxicity` }], key_name: NAME });
    expect(formNotes(result)).toEqual([]);
    expect(sweepNotes(result)).toEqual([sweep(BEYOND_ASK)]);
    expect(result.limits).toContain(notFoundLimit("citation chains, grey literature and journals outside PubMed and " +
      "Europe PMC"));
  });

  // Owner answer 283a (9 Nov 2026): a verified OpenAlex search is the source beyond PubMed and Europe PMC, with no
  // declaration needed, and the limit names it among the searches made.
  // Pins existing behavior that predates this change.
  it("ties a declared historical route to its own search and keeps unsearched source families visible", () => {
    const name = "Blue sleeve tracer";
    const historicalName = "青鈴投与";
    const query = `${historicalName} 人 追跡`;
    const absence = "No human study of the blue sleeve route turned up in these searches.";
    const ask = (signedQuery: string) => check({
      research_target: "Has blue sleeve tracer administration been studied in people?",
      receipts: [sign("study_audit", { doi: DOI, content: "a".repeat(16) }), searched(signedQuery, "openalex")],
      absence_claims: [{ quote: absence, state: "support_not_located" }],
      answer_draft: `[Trial](https://doi.org/${DOI}) (${AUDITED}) tested ${name} by another route. ${absence}\n\n` +
        communitySkipCaveat(REASON)
    }, { key_name: name, name_forms: [{ form: historicalName, query }] });
    const adjacent = ask(`${historicalName} 化学 屈折`);
    expect(formNotes(adjacent)).toHaveLength(1);
    expect(adjacent.limits).toContain("Where this answer says something was not found, it means the searches made " +
      "here (OpenAlex (all journals)) did not find it, and they did not cover older or variant terms, citation chains " +
      "and grey literature; that is not evidence that it does not exist.");

    const matched = ask(query);
    expect(formNotes(matched)).toEqual([]);
    expect(sweepNotes(matched)).toEqual([]);
    expect(matched.limits).toContain("Where this answer says something was not found, it means the searches made " +
      "here (OpenAlex (all journals)) did not find it, and they did not cover citation chains and grey literature; " +
      "that is not evidence that it does not exist.");
    expect(matched.next_steps).toEqual([]);
  });

  it("takes a verified all-journal search as journals outside PubMed and Europe PMC covered", () => {
    const result = check({ receipts: [...input().receipts as string[], searched(`${NAME} toxicity`, "openalex")] });
    expect(sweepNotes(result)).toEqual([sweep(FORMS_ASK)]);
    expect(result.limits).toContain("Where this answer says something was not found, it means the searches made here " +
      "(PubMed and OpenAlex (all journals)) did not find it, and they did not cover older or variant terms, citation " +
      "chains and grey literature; that is not evidence that it does not exist.");
  });

  it("takes other_journals from search_coverage's newer form, at the top level or in later_inputs", () => {
    for (const result of [check({}, { search_coverage: ["other_journals"] }),
      check({ search_coverage: ["other_journals"] })]) {
      expect(sweepNotes(result)).toEqual([sweep(FORMS_ASK)]);
      expect(result.limits).toContain(notFoundLimit("older or variant terms, citation chains and grey literature"));
    }
    const both = check({ receipts: [...input().receipts as string[], searched(VARIANT, "europepmc")] },
      { name_forms: [{ form: VARIANT, query: VARIANT }], key_name: NAME, search_coverage: ["other_journals",
        "citation_chains", "grey_literature"] });
    expect(sweepNotes(both)).toEqual([]);
    expect(both.limits.some((limit) => limit.startsWith("Where this answer says something was not found, it means " +
      "the searches made here (PubMed and Europe PMC) did not find it; that is not evidence"))).toBe(true);
  });

  it("checks each name form exactly: its query against this call's literature searches, and the form in it", () => {
    const unsearched = check({}, { name_forms: [{ form: VARIANT, query: `${VARIANT} toxicity` }], key_name: NAME });
    expect(formNotes(unsearched)).toEqual([`name_forms[0].query is not the query of any literature search passed here: ` +
      `search ${VARIANT} with search_pubmed, search_europe_pmc or search_clinical_trials, give that exact query, and ` +
      "pass its research_receipt."]);
    // The form unsearched is no older or variant term covered.
    expect(sweepNotes(unsearched)).toEqual([sweep(FORMS_ASK_NAMED, BEYOND_ASK)]);
    const elsewhere = check({}, { name_forms: [{ form: VARIANT, query: `${NAME} toxicity` }], key_name: NAME });
    expect(formNotes(elsewhere)).toEqual([`name_forms[0].form is not in its query: give the query that searched ` +
      `${VARIANT}, copied exactly.`]);
    // A form in another script is matched as written.
    const japanese = "サンプレイア";
    const matched = check({ receipts: [...input().receipts as string[], searched(`${japanese} 毒性`)] },
      { name_forms: [{ form: japanese, query: `${japanese} 毒性` }], key_name: NAME });
    expect(formNotes(matched)).toEqual([]);
    expect(sweepNotes(matched)).toEqual([sweep(BEYOND_ASK)]);
  });

  // The review of 5 Nov 2026.
  it("checks each word of a form among its query's words, so field tags don't hide it", () => {
    const query = "Samplia[tiab] AND reticulata[tiab]";
    expect(nameFormInQuery({ form: VARIANT, query })).toBe(true);
    expect(nameFormInQuery({ form: VARIANT, query: "\"Samplia reticulata\"[Title/Abstract] OR Samplia*" })).toBe(true);
    expect(nameFormInQuery({ form: VARIANT, query: "Sampliana[tiab] AND reticulata[tiab]" })).toBe(false);
    const tagged = check({ receipts: [...input().receipts as string[], searched(query)] },
      { name_forms: [{ form: VARIANT, query }], key_name: NAME });
    expect(formNotes(tagged)).toEqual([]);
    expect(sweepNotes(tagged)).toEqual([sweep(BEYOND_ASK)]);
  });

  it("takes a one-character name in a script without spaces, found inside its query", () => {
    expect(nameFormInQuery({ form: "艾", query: "艾 毒性" })).toBe(true);
    expect(nameFormInQuery({ form: "艾", query: "艾叶毒性" })).toBe(true);
    expect(nameFormInQuery({ form: "艾", query: "蒿 毒性" })).toBe(false);
    const one = check({ receipts: [...input().receipts as string[], searched("艾 toxicity")] },
      { name_forms: [{ form: "艾", query: "艾 toxicity" }], key_name: NAME });
    expect(advisoryNotes(one).join("\n")).not.toContain("name_forms[0]");
    expect(sweepNotes(one)).toEqual([sweep(BEYOND_ASK)]);
  });

  it("digests a query in Unicode's composed form, as the search's receipt signs it", () => {
    const composed = "Sampl\u00e9ia toxicity";
    const decomposed = "Sample\u0301ia toxicity";
    expect(discoveryQueryDigest([decomposed])).toBe(discoveryQueryDigest([composed]));
    for (const [signed, declared] of [[composed, decomposed], [decomposed, composed]]) {
      const result = check({ receipts: [...input().receipts as string[], searched(signed)] },
        { name_forms: [{ form: "Sampl\u00e9ia", query: declared }], key_name: NAME });
      expect(formNotes(result), declared).toEqual([]);
      expect(sweepNotes(result)).toEqual([sweep(BEYOND_ASK)]);
    }
  });

  it("keeps the ask until a form other than the key name, as the answer writes it, was searched", () => {
    const usual = { name_forms: [{ form: NAME, query: `${NAME} toxicity` }], search_coverage: ["other_journals"] };
    // The usual name given as a form is no other name, and the note says so.
    const named = check({}, { ...usual, key_name: NAME });
    expect(formNotes(named)).toEqual(["name_forms[0].form is the key name as the answer writes it: give the other " +
      "spellings, older names and synonyms searched."]);
    expect(sweepNotes(named)).toEqual([sweep(FORMS_ASK_NAMED)]);
    // Without the key name, no form can be shown to be another one: the ask stays, and, the forms being searched here,
    // asks just for it (the recheck of 5 Nov 2026).
    expect(sweepNotes(check({}, usual))).toEqual([sweep(KEY_NAME_ASK)]);
    // A key name the answer doesn't show counts nothing, and is a note of its own.
    const unshown = check({ receipts: [...input().receipts as string[], searched(`${VARIANT} toxicity`)] },
      { name_forms: [{ form: VARIANT, query: `${VARIANT} toxicity` }], key_name: "Exemplaria", search_coverage: ["other_journals"] });
    expect(advisoryNotes(unshown)).toContain("later_inputs.key_name is not in the answer: give the key name exactly as " +
      "the answer writes it, copied from answer_draft.");
    expect(sweepNotes(unshown)).toEqual([sweep(KEY_NAME_ASK)]);
    // Given as the answer writes it, the same forms count, and the ask goes.
    expect(sweepNotes(check({ receipts: [...input().receipts as string[], searched(`${VARIANT} toxicity`)] },
      { name_forms: [{ form: VARIANT, query: `${VARIANT} toxicity` }], key_name: NAME, search_coverage: ["other_journals"] })))
      .toEqual([]);
    // The same name in another case is still the key name.
    expect(formNotes(check({}, { ...usual, key_name: NAME.toUpperCase() }))).toEqual(formNotes(named));
  });

  it("asks nothing of an answer that says nothing was not found, and never blocks", () => {
    const none = check({ absence_claims: [], answer_draft: (input().answer_draft as string).replace(`${ABSENT}\n\n`, "") });
    expect(sweepNotes(none)).toEqual([]);
    expect(none.limits.some((limit) => limit.startsWith("Where this answer says something was not found"))).toBe(false);
    // A malformed form is dropped with a note; the check still runs.
    const malformed = check({}, { name_forms: [{ form: "x", query: "" }] });
    expect(malformed.status).toBe("ready_with_limits");
    expect(advisoryNotes(malformed).join("\n")).toContain("name_forms[0]");
  });
});

describe("the searches before a not-found claim: a small search's result", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const connect = async () => {
    vi.stubEnv("NCBI_TOOL", "askrigor-sweep-tests");
    vi.stubEnv("NCBI_EMAIL", "maintainer@example.test");
    const server = createAskRigorServer();
    const client = new Client({ name: "not-found-sweep-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await server.connect(b); await client.connect(a);
    return { client, server };
  };
  const pubmed = (count: number) => JSON.stringify({ header: { type: "esearch", version: "0.3" }, esearchresult: {
    count: String(count), retmax: "2", retstart: "0", idlist: ["40123456", "39876543"], translationset: [],
    querytranslation: NAME } });
  const europePmc = (count: number) => JSON.stringify({ version: "6.9", hitCount: count, nextCursorMark: "AoE=",
    request: { queryString: NAME, resultType: "lite", cursorMark: "*", pageSize: 2, sort: "", synonym: false },
    resultList: { result: [
      { id: "40123456", source: "MED", pmid: "40123456", title: "First synthetic record", pubYear: "2024" },
      { id: "39876543", source: "MED", pmid: "39876543", title: "Second synthetic record", pubYear: "2023" }
    ] } });

  // 50 is the small search read whole before anything is called not found; the test's searches had 11 and 23 records.
  it.each([[2, true], [11, true], [50, true], [51, false]])("PubMed with %i records: note %s", async (count, noted) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(pubmed(count), { status: 200 })));
    const { client, server } = await connect();
    try {
      const result = await client.callTool({ name: "search_pubmed", arguments: { query: NAME, page_size: 2 } });
      const text = (result.content as Array<{ text: string }>)[0]!.text;
      expect(text.includes(SMALL_LITERATURE_SEARCH_NOTE)).toBe(noted);
      expect(text.split("Few records").length).toBeLessThanOrEqual(2);
    } finally { await client.close(); await server.close(); }
  });

  it.each([[23, true], [94, false]])("Europe PMC with %i records: note %s", async (count, noted) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(europePmc(count), { status: 200 })));
    const { client, server } = await connect();
    try {
      const result = await client.callTool({ name: "search_europe_pmc", arguments: { query: NAME, page_size: 2 } });
      expect(result.isError).not.toBe(true);
      expect((result.content as Array<{ text: string }>)[0]!.text.includes(SMALL_LITERATURE_SEARCH_NOTE)).toBe(noted);
    } finally { await client.close(); await server.close(); }
  });

  it("keeps the owner's words of 30 Sep 2026, then names the other forms, a source beyond the indexes and HRP's rules", () => {
    expect(SMALL_LITERATURE_SEARCH_NOTE).toBe(" Few records: before saying anything was not found, try synonyms, older " +
      "or variant terms, the components of a mixed exposure, and citation chains. Before saying studies don't exist, " +
      "also search the key name's other spellings and older names, and a source beyond PubMed and Europe PMC: " +
      "search_europe_pmc with later_inputs.index \"all_journals\" searches OpenAlex, a free index of nearly all " +
      "journals, your own web search finds journals they don't index, and search_clinical_trials covers trial registries (HRP " +
      "UserNamedInterventionSweep, HistoricalVocabularyAndCitationBackchain and NoHumanEvidenceAbsenceClaimBeforeSweep).");
  });
});

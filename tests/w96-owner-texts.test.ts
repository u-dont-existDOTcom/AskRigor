// W96: opt-in hosted evidence capture. Both revisions run this same synthetic harness.
// No real research, account, provider call, or private data is involved.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService }
  from "@askrigor/evidence-repository";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { communitySkipCaveat, type FinalizeResearchOutput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { discoveryQueryDigest, issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { ownAiPlannerRequest } from "../apps/research-mcp/src/own-ai-planner.js";
import { planTaskSchema } from "../apps/research-mcp/src/research-steering.js";
import { finalizeResearchLaterShape } from "../apps/research-mcp/src/later-inputs.js";
import { createResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";

const baseline = process.env.ASKRIGOR_W96_BASELINE === "1";
const label = baseline ? "BEFORE" : "AFTER";
const print = (name: string, value: unknown) => console.log("W96-BEGIN " + label + " " + name + "\n" +
  JSON.stringify(value, null, 2) + "\nW96-END " + label + " " + name);
const SECRET = "synthetic-w96-receipt-test-secret-0123456789abcdef";
const TARGET = "What is known about the synthetic shrub's leaf infusion?";
const DOI = "10.1000/w96-synthetic";
const REASON = "Synthetic fixture isolates the search declaration.";
const AUDITED = "full text read, methods audited by AskRigor";
const NOT_APPLICABLE = { status: "not_applicable", reason: REASON };
const receipts = () => [
  issueResearchReceipt("study_audit", { doi: DOI, content: "a".repeat(16) }, { secret: SECRET }),
  issueResearchReceipt("literature_search", { src: "pubmed", q: discoveryQueryDigest(["synthetic shrub"]),
    ret: 2, n: 2 }, { secret: SECRET }),
];
const statement = "The synthetic experiment measured leaf use in rats.";
const base = () => ({
  receipts: receipts(), research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: REASON, commercial_review_applicability: NOT_APPLICABLE, intervention_identity: NOT_APPLICABLE,
  full_text_search: { status: "not_needed", reason: REASON }, lab_preparation: NOT_APPLICABLE,
  key_sources: [{ id: DOI, status: "validated", read_depth: "full_text_audited", answer_marker: "Trial" }],
  absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], key_terms: [],
  safety_claims: [], safety_question: false, mechanism_claims: [], recommendations: [],
  answer_draft: "[Trial](https://doi.org/" + DOI + ") (" + AUDITED + "). " + statement + "\n\n" + communitySkipCaveat(REASON),
});
const historical = { kind: "historical_route", target: "leaf infusion" };
const regional = { kind: "regional_product", target: "Synthetic product" };
const specialist = { kind: "principal_community", target: "Specialist Forum", why: "Specialist reports",
  exposure: "rinse", route: "oral rinse", duration: "two weeks", outcome: "continued use" };
const reviewSite = "Synthetic Reviews";
const product = "Synthetic tea 200 mg";
const reviewQuotes = { benefit_reports: "Two reported a change.", no_effect_reports: "Two reported no change.",
  adverse_reports: "One reported nausea.", effect_on_answer: "These reports alone cannot establish an effect." };
const reviewSearch = (corpora?: unknown[]) => ({ community: reviewSite, platform: "review_site", queries: ["synthetic tea"],
  threads_read: [{ url: "https://reviews.example/product" }], ...reviewQuotes, answer_quotes: reviewQuotes,
  ...(corpora === undefined ? {} : { review_corpora: corpora }),
});
const validCorpus = { product, ratings_shown: 893, reviews_shown: 12, reviews_read: 12, selection: "all",
  item_identity: { exact_product: 12, variant_unresolved: 0, other_variant_excluded: 0 } };
const reviewBase = (corpora?: unknown[]) => ({ ...base(), community_evidence: "researched",
  commercial_review_applicability: { status: "required", products: [product] },
  single_community_reason: REASON, shopping: { status: "not_requested" },
  principal_communities: [{ name: reviewSite, platform: "review_site" }], community_searches: [reviewSearch(corpora)],
  answer_draft: base().answer_draft + "\n\nOn [Synthetic Reviews](https://reviews.example/product) (all of it, not audited, unseen by AskRigor): " +
    Object.values(reviewQuotes).join(" "),
});
const target = { community: reviewSite, product, target: 20 };
const evidence = { claim_quote: statement, scope_quote: "missing setting text", source_ids: ["10.1000/other"],
  fit: "indirect", layer: "animal", chance: { state: "matched", quote: "missing baseline", source_ids: ["10.1000/other"] } };
afterEach(() => vi.unstubAllEnvs());

it.runIf(process.env.ASKRIGOR_W96_PRINT === "1")("W96 paired whole-result capture", async () => {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_EVIDENCE_MATCH", "off");
  vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "off");
  vi.stubEnv("ASKRIGOR_RESEARCH_PLANNER", "off");
  const access = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 7),
  });
  const subject = "auth0|synthetic-w96";
  await access.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  type Handler = (args: unknown, extra: unknown) => Promise<CallToolResult>;
  const handlers = new Map<string, Handler>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: Handler) => handlers.set(name, execute) } as unknown as McpServer,
    { researchAccessRequired: true, mcpSurface: "/mcp", researchContributorAccessService: access, findingsLibrary: false,
      researchTrialWindows: createResearchTrialWindows(() => Date.parse("2026-12-26T01:00:00Z")) });
  const call = (tool: string, args: unknown, chatGpt = false) => handlers.get(tool)!(args, {
    ...(chatGpt ? { _meta: { "openai/w96-synthetic": true } } : {}),
    authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject } },
  });
  const manage = (args: unknown, chatGpt = false) => call("manage_research_access", args, chatGpt);
  const show = async (name: string, result: Promise<CallToolResult>) => {
    const resolved = await result;
    print(name, resolved);
    expect(resolved.structuredContent).toBeDefined();
    return resolved;
  };
  const registration = { action: "register_plain_answer", plainAnswer: { researchTarget: TARGET,
    text: "A synthetic observation.", claims: ["A synthetic observation."] },
    later_inputs: { findings_save: "off" } };
  await show("registration-chatgpt", manage(registration, true));
  await show("registration-text-client", manage(registration));
  const sourceFirst = { ...registration, later_inputs: {
    ...registration.later_inputs, source_first: "supplied", asked: ["Read https://example.org/source first"] } };
  await show("registration-source-first", manage(sourceFirst, true));
  await show("registration-source-first-text-client", manage(sourceFirst));
  print("own-ai-planner-request", ownAiPlannerRequest({ accounting: false, indirect: false }, "synthetic-receipt", { menuHistory: [] }));
  print("plan-task-schema", z.toJSONSchema(planTaskSchema, { target: "draft-7", io: "input" }));
  const laterShape = (finalizeResearchLaterShape as (ledger: boolean, match?: boolean) => z.ZodRawShape);
  const showLater = (name: string, on: boolean) => {
    const shape = laterShape(false, on);
    print(name, Object.fromEntries(["research_coverage", "review_reading_targets", "evidence_match"].map(key =>
      [key, shape[key] === undefined ? null : z.toJSONSchema(shape[key], { target: "draft-7", io: "input" })])));
  };
  showLater("final-later-schema-off", false);
  const menuArgs = (scope: unknown, extra: Record<string, unknown> = {}, invalid = false) => ({
    action: "plan_research", later_inputs: { researchMenu: { research_target: TARGET, steering_choice: "none",
      tasks: [{ task: "Search the synthetic historical or specialist records", kind: invalid ? "not-a-kind" : "study_search",
        could_change: "conclusion", sources: 1, ...(baseline ? {} : { coverage: scope }) }], ...extra } },
  });
  const plans = new Map<string, Record<string, unknown>>();
  for (const [name, scope] of [["historical", historical], ["regional", regional], ["community", specialist]] as const) {
    const result = await show("plan-" + name, manage(menuArgs(scope), true));
    const menu = result.structuredContent?.researchMenu as Record<string, unknown>;
    expect(menu.next).toBe("go_on");
    if (!baseline) expect(menu.coverage_plan).toBeDefined();
    plans.set(name, menu);
  }
  await show("plan-refused", manage(menuArgs(specialist, {}, true), true));
  await show("plan-invalid-coverage", manage(menuArgs({ kind: "not-a-coverage-kind" }), true));
  await show("plan-ask", manage(menuArgs(historical, { steering_choice: "Which route do you mean?" }), true));
  const finalize = (data: Record<string, unknown>, later: Record<string, unknown> = {}) => call("finalize_research", {
    ...data, later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED },
      ...(Array.isArray(data.principal_communities) && data.principal_communities.some((community) => community.name === reviewSite && community.platform === "review_site") ? [{ source: "https://reviews.example/product",
        reading: "own_read_to_end", quote: "all of it, not audited, unseen by AskRigor" }] : [])],
      ai_readings: "caller", findings_save: "off", ...later },
  }, true);
  const hist = plans.get("historical")!;
  const withPlan = { ...base(), receipts: [...receipts(), ...(baseline ? [] : [hist.coverage_receipt])] };
  await show("final-missing-plan", finalize(withPlan));
  const firstRound = await show("final-before-retry", finalize(base()));
  const prior = firstRound.structuredContent as FinalizeResearchOutput;
  await show("final-plan-receipt-retry", finalize({ ...withPlan, round_token: prior.round_token,
    carried_state: prior.carry_forward }));
  for (const [name, menu] of plans) {
    await show("final-open-" + name, finalize(base(), baseline ? {} : {
      research_coverage: { plan: menu.coverage_plan, results: [] },
    }));
  }
  const malformedRows = [
    { source: "historical_terms", state: "searched" },
    { task: 2, source: "maker", state: "searched" },
    { task: 1, source: "historical_terms", state: "searched", query: "synthetic archive" },
    { task: 1, source: "historical_terms", state: "pending" },
    { task: 1, source: "primary_books", state: "limited", reason: "The archive was closed." },
  ];
  await show("final-bad-coverage-entries", finalize(base(), baseline ? {} : {
    research_coverage: { plan: hist.coverage_plan, results: malformedRows },
  }));
  const communityMenu = plans.get("community")!;
  const communityData = { ...base(), community_evidence: "researched",
    community_searches: [{ community: "General Forum", platform: "forum", queries: ["rinse two weeks"],
      threads_read: [{ url: "https://forum.example/thread" }] }] };
  await show("final-wrong-community", finalize(communityData, baseline ? {} : {
    research_coverage: { plan: communityMenu.coverage_plan, results: [{ task: 1, source: "community",
      state: "searched", query: "rinse two weeks", answer_quote: statement, matching_reports: 1 }] },
  }));
  await show("final-wrong-coverage-proof", finalize(base(), baseline ? {} : {
    research_coverage: { plan: { ...(hist.coverage_plan as object), proof: "0".repeat(64) }, results: [] },
  }));
  await show("final-unknown-later-input", finalize(base(), { w96_probe: true }));
  await show("final-missing-review-corpus", finalize(reviewBase()));
  await show("final-invalid-review-count", finalize(reviewBase([{ ...validCorpus, reviews_read: 893,
    item_identity: { exact_product: 893, variant_unresolved: 0, other_variant_excluded: 0 } }]),
    baseline ? {} : { review_reading_targets: [target] }));
  await show("final-target-shortfall", finalize(reviewBase([validCorpus]), baseline ? {} : {
    review_reading_targets: [target],
  }));
  await show("final-target-shortfall-explained", finalize(reviewBase([validCorpus]), baseline ? {} : {
    review_reading_targets: [{ ...target, shortfall: "Only twelve written reviews were accessible." }],
  }));
  await show("final-target-no-read", finalize({ ...reviewBase([validCorpus]),
    community_searches: [{ ...reviewSearch([validCorpus]), threads_read: [], url: "https://reviews.example/product",
      access_boundary: "blocked" }] }, baseline ? {} : { review_reading_targets: [target] }));
  await show("final-target-invalid", finalize(reviewBase([validCorpus]), baseline ? {} : {
    review_reading_targets: [{ ...target, target: 0 }],
  }));
  await show("final-target-reached", finalize(reviewBase([validCorpus]), baseline ? {} : {
    review_reading_targets: [{ ...target, target: 10 }],
  }));
  await show("final-target-duplicate-corpora", finalize(reviewBase([validCorpus, validCorpus]), baseline ? {} : {
    review_reading_targets: [target],
  }));
  await show("final-target-conflicting", finalize(reviewBase([validCorpus]), baseline ? {} : {
    review_reading_targets: [target, { ...target, target: 10 }],
  }));
  // Off rejection is printed on both revisions; it must not advertise evidence_match while off.
  await show("final-trial-off", finalize(base(), { evidence_match: [evidence] }));
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", access.accountKeyForSubject(subject));
  vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "dev");
  const ownRegistration = { ...registration, later_inputs: { asked: ["What is known about the synthetic shrub?"] } };
  const own = await show("own-ai-registration", manage(ownRegistration, true));
  print("own-ai-invalid-reply", await manage({ ...ownRegistration, later_inputs: { ...ownRegistration.later_inputs,
    own_ai_plan: { status: "submitted", receipt: own.structuredContent?.research_receipt, screen_searches: 1,
      requirements: { open_discovery: false, open_discovery_not_applicable_reason: "Not an open request.",
        community_discovery: false, family_follow_up_task: null, options_checklist: { status: "not_applicable",
          reason: "One named source." }, reading_depth: "none" },
      reply: { about: "Synthetic question", steering_choice: "none", lane: "research", person_said_go_on: false,
        tasks: [{ task: "Find a source", kind: "study_search", could_change: "conclusion", person_asked: false,
          sources: 1, discovery: false, ...(baseline ? {} : { coverage: null }), w96_probe: true }],
        discovery_searches: [] } },
  } }, true));
  vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "off");
  if (!baseline) {
    vi.stubEnv("ASKRIGOR_EVIDENCE_MATCH", "trial");
    await show("trial-window-on", manage({ action: "set_research_trial", later_inputs: {
      researchTrial: { claimAccounting: false, hrpCore: false, indirectEvidence: false, evidenceMatch: true, minutes: 15 },
    } }, true));
    showLater("final-later-schema-on", true);
    await show("plan-trial-on", manage(menuArgs(historical), true));
    const trial = await show("final-trial-on", finalize(base(), { evidence_match: [evidence, evidence], w96_probe: true }));
    expect((trial.structuredContent as FinalizeResearchOutput).next_steps).toEqual([]);
    await show("final-trial-missing-claim", finalize(base(), { evidence_match: [{ ...evidence, claim_quote: "absent result" }] }));
    await show("trial-window-off", manage({ action: "set_research_trial", later_inputs: {
      researchTrial: { claimAccounting: false, hrpCore: false, indirectEvidence: false, evidenceMatch: false, minutes: 0 },
    } }, true));
  }
}, 30_000);


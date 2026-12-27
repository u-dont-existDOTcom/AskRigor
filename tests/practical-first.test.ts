import { createHash } from "node:crypto";
import { okEnvelope } from "@askrigor/contracts";
import type { AuditableDocumentIndex, OpenFullTextAcquisitionData } from "@askrigor/sources";
import { STUDY_METHOD_AUDIT_DOMAINS, type StudyMethodAuditSubmission } from "../apps/research-mcp/src/actions/study-method-audit.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, RESEARCH_USE_NOTICE_VERSION } from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ANSWER_LAYOUT_REQUEST, PRACTICAL_LAYOUT, PRACTICAL_SCOPE, PRACTICAL_REMINDER_POINTER,
  answerLayout, practicalFirstEnabled, withPracticalLayout } from "../apps/research-mcp/src/practical-first.js";
import { researchPlanOf, type ResearchPlanner } from "../apps/research-mcp/src/research-planner.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { FINALIZE_REMINDER, FINALIZE_REMINDER_PLAIN } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import { clientResultBytes } from "../apps/research-mcp/src/tool-result.js";

const acquire = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async importOriginal => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(), acquireOpenFullText: acquire
}));
const SECRET = "w245-synthetic-layout-test-secret";
const TARGET = "Should I use this synthetic filter?";
const CLAIM = "A filter may help.";
const PLAIN = { researchTarget: TARGET, text: CLAIM, claims: [CLAIM] };
const WHO = "auth0|dev";
const DOI = "10.1000/synthetic-filter";
const READ = "full text read, methods audited by AskRigor";
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
function fixtureDocument(): AuditableDocumentIndex {
  const text = "In this fictional comparison 20 of 100 improved, compared with 10 of 100. Serious events: 4 versus 1 of 100. Follow-up 30 days.";
  return { source: { provider: "unpaywall_open_location", primary_identifier: DOI, doi: DOI,
    canonical_url: "https://example.org/synthetic-filter.pdf", title: "Synthetic filter study", version: "acceptedVersion",
    format: "pdf_text", content_sha256: hash("pdf:" + text), document_completeness: "full_text_with_body", identity_verification: "doi_exact" },
    section_paths: [["Page 1"]], blocks: [{ block_id: "pdf_000001_" + hash(text).slice(0,12), kind: "page_text",
      section_path: ["Page 1"], page_number: 1, text, text_sha256: hash(text) }] };
}
function studyAudit(index: AuditableDocumentIndex): StudyMethodAuditSubmission {
  const blockId = index.blocks[0]!.block_id;
  return {
    source_primary_identifier: DOI,
    source_content_sha256: index.source.content_sha256,
    design_label: "parallel group comparison",
    design_capability_statement: "The design label does not establish reliability; implementation and analysis remain separately audited.",
    population_and_stage: "The exact enrolled population and baseline stage described in the full text.",
    intervention_program: {
      name: "specified intervention program",
      components: ["component described in the source"],
      dose_or_intensity: "described in the source",
      frequency: "described in the source",
      duration: "described in the source",
      supervision: "described in the source",
      adherence: "measured as described in the source",
      co_interventions: [],
      care_stage: "nonsurgical",
    },
    comparator_program: {
      name: "specified comparator program",
      components: ["comparator described in the source"],
      dose_or_intensity: "described in the source",
      frequency: "described in the source",
      duration: "described in the source",
      supervision: "described in the source",
      adherence: "measured as described in the source",
      co_interventions: [],
      care_stage: "nonsurgical",
    },
    outcome_and_horizon: "The exact outcome and horizon described in the source.",
    domain_findings: STUDY_METHOD_AUDIT_DOMAINS.map((domain) => ({
      domain,
      status: "limitation_identified" as const,
      plain_language_finding: `The ${domain.replaceAll("_", " ")} domain was inspected and retains a bounded limitation.`,
      evidence_block_ids: [blockId],
      unresolved_fields: [],
    })),
    claim_capabilities: [
      {
        claim: "The exact compared programs can be described for the recorded outcome horizon.",
        capability: "can_support",
        reason: "The source-linked method block defines that bounded contrast.",
        evidence_block_ids: [blockId],
      },
      {
        claim: "The study proves every treatment in the umbrella category works.",
        capability: "cannot_support",
        reason: "Only the exact source programs and population were audited.",
        evidence_block_ids: [],
      },
    ],
  };
}
const key = { id: DOI, status: "validated", read_depth: "full_text_audited", funding: "not_checked", answer_marker: "Trial" };
const agreement = { noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const, proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const };
type Result = CallToolResult & { structuredContent?: Record<string, unknown> };
const text = (r: Result) => r.content.flatMap(b => b.type === "text" ? [b.text] : []).join("\n");
const receipt = (r: Result) => {
  expect(r.isError, text(r)).not.toBe(true);
  const token = r.structuredContent?.research_receipt;
  expect(typeof token, text(r)).toBe("string");
  return token as string;
};
const claims = (r: Result) => {
  const read = verifyResearchReceipt(receipt(r), { secret: SECRET });
  if (!read.ok) throw Error(read.reason);
  return read.claims;
};
// The actual delivered text already includes the legacy JSON mirror for Claude.
// Do not add the structured-only alternative view to it a second time.
const deliveredBytes = (r: Result, chat: boolean) => chat ? clientResultBytes(r, true) :
  Math.max(r.content.reduce((n,b) => n + (b.type === "text" ? Buffer.byteLength(b.text) : 0), 0),
    Buffer.byteLength(JSON.stringify(r.structuredContent ?? {})));
// Preserve every byte except volatile signed tokens, random handles and timestamps.
// Compare the same in-memory run with the unchanged base, not merely dev vs off.
function wireFingerprint(results: readonly Result[]): string {
  const values = new Map<string, string>();
  const walk = (value: unknown, key = "") => {
    if (typeof value === "string" && value.length > 10 && /(?:receipt|token|handle|turn|carry_forward)$/u.test(key)) {
      if (!values.has(value)) values.set(value, "<opaque-" + values.size + ">");
    } else if (value !== null && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) walk(v, k);
    }
  };
  for (const result of results) walk(result.structuredContent);
  let wire = JSON.stringify(results);
  for (const [value, replacement] of [...values].sort((a,b) => b[0].length - a[0].length))
    wire = wire.replaceAll(JSON.stringify(value).slice(1,-1), replacement);
  wire = wire.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/gu, "<timestamp>");
  return hash(wire);
}
const copies = (r: Result) => text(r).split("Practical answer first. For this question").length - 1;
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
async function server(mode: string, options: Partial<RegisterToolsOptions> = {}, ownAi = false) {
  vi.stubEnv("ASKRIGOR_PRACTICAL_FIRST", mode);
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_RESEARCH_PLANNER", "off");
  vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", ownAi ? "dev" : "off");
  vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "off");
  const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-w245-identity-not-a-secret-123456789") });
  for (const subject of [WHO, "auth0|other"]) await service.acceptFreeContributor(subject, agreement);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(WHO));
  const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<Result>>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: (input: unknown, extra?: unknown) => Promise<Result>) =>
    handlers.set(name, execute) } as unknown as McpServer, { mcpSurface: "/mcp", researchAccessRequired: true,
    researchContributorAccessService: service, findingsLibrary: false, ...options });
  const inputs: string[] = [];
  const call = (name: string, input: Record<string, unknown>, subject = WHO, chat = true) => {
    inputs.push(JSON.stringify({ name, input }));
    return handlers.get(name)!(input, {
    authInfo: { token: "synthetic", clientId: "c", scopes: ["research:use"], expiresAt: Date.now()/1000+3600, extra: { subject } },
    ...(chat ? { _meta: { "openai/locale": "en" } } : {}) });
  };
  const register = (kind?: unknown, subject = WHO, plain = PLAIN, chat = true) => call("manage_research_access",
    { action: "register_plain_answer", plainAnswer: plain, ...(kind === undefined ? {} : { later_inputs: { answer_layout: kind } }) }, subject, chat);
  const menu = (r: Result, target = TARGET, additions: Record<string, unknown> = {}, subject = WHO, chat = true) =>
    call("manage_research_access", { action: "plan_research", later_inputs: { researchMenu: {
      research_target: target, plain_answer_receipt: receipt(r), steering_choice: "none",
      tasks: [{ task: "Read the invented trial.", kind: "full_text", could_change: "conclusion", sources: 1 }],
      person_answered: true, allocation: [{ task: 1, minutes: 2 }], ...additions } } }, subject, chat);
  return { call, register, menu, service, inputs };
}

describe("W245 practical answer first", () => {
  it("has one short declaration for every field, with a safe ordinary default", () => {
    expect(ANSWER_LAYOUT_REQUEST.length).toBeLessThanOrEqual(500);
    expect(ANSWER_LAYOUT_REQUEST).toContain("Does X work?");
    expect(ANSWER_LAYOUT_REQUEST).toContain("Saved Detailed answers");
    expect(ANSWER_LAYOUT_REQUEST).toContain("urgent safety action first");
    for (const value of [undefined, null, false, "Practical", {}, "usual"]) expect(answerLayout(value)).toBe("usual");
    expect(answerLayout("practical")).toBe("practical");
    for (const v of ["off", "", "on", "trial", "unknown"]) expect(practicalFirstEnabled(true, v)).toBe(false);
    expect(practicalFirstEnabled(false, "dev")).toBe(false);
    expect(practicalFirstEnabled(true, "dev")).toBe(true);
  });
  it("keeps the attacked requirements in the reviewed layout, not in checks or a false panel promise", () => {
    for (const part of ["before research or questions", "which flaw and what it means here",
      "amounts, times, and how", "what to do if they can't reach it"]) expect(PRACTICAL_LAYOUT).toContain(part);
    expect(PRACTICAL_LAYOUT.slice(PRACTICAL_LAYOUT.indexOf("- if they are deciding"))).toBe(`- if they are deciding whether to do, take or buy something: what it may bring and what harm it may do, with equal care, as numbers for the same group, comparison and time where they exist, and say so where they can't be compared; how strong the evidence for each is, and what isn't known; and the alternatives, doing nothing included. A harm nobody measured is unknown, not absent.
- last, at most three questions, only if the reply would change the advice.
Leave out a line that doesn't fit the question. Go over the length rather than drop one that matters.

Then a heading that says "What this rests on" in the person's language, and about five short lines:
- the sources that decide it, named and linked here, each with how it was read and who paid for it, or that this isn't known.
- the size of the benefit or risk, if not given above.
- who was studied.
- what is still uncertain, and the strongest evidence against the answer if there is some.
- any limit AskRigor's check requires; all of them if the check did not pass.
The paper's own sentence for a key claim goes here too. Leave out study-by-study accounts, how you searched and what you didn't read, unless that gap could change the advice. Search online reports as usual, but mention them only if they change what to do, in one line. End with one line saying you can show the full evidence, then the closing lines AskRigor asks for.`);
    for (const rule of ["reading depth and source markers", "who paid and author ties", "uncertainty",
      "source sentences and translations", "verified ticks", "care out of reach"]) expect(PRACTICAL_SCOPE).toContain(rule);
    const huge = { content: [{ type: "text" as const, text: "x".repeat(MCP_RESULT_MAX_BYTES) }] };
    expect(withPracticalLayout(huge, true)).toBe(huge);
  });
  it("signs per-question kinds, not the account's last choice; invalid/cross-account/target/continuation do not carry layout", async () => {
    const s = await server("dev");
    const inspect = await s.call("manage_research_access", { action: "inspect" });
    expect(text(inspect)).toContain(ANSWER_LAYOUT_REQUEST);
    expect(text(await s.call("manage_research_access", { action: "inspect" }, "auth0|other"))).not.toContain(ANSWER_LAYOUT_REQUEST);
    // These are declarations made by a synthetic caller, not a semantic test of an AI.
    for (const [question, kind] of [
      ["My kettle sparks when I plug it in; what now?", "practical"],
      ["Is this vaccine safe and effective?", "usual"],
      ["Should I get it?", "practical"],
      ["Does X work?", "usual"],
      ["Explique-moi ce résultat en termes simples.", "practical"],
      ["Show every study and its limitations.", "usual"]
    ] as const) expect(claims(await s.register(kind, WHO, { ...PLAIN, researchTarget: question })).al).toBe(kind);
    const p = await s.register("practical"), u = await s.register("usual");
    expect(claims(p).al).toBe("practical");
    expect(claims(u).al).toBe("usual");
    expect(claims(await s.register({ bad: true })).al).toBe("usual");
    expect(claims(await s.register(undefined)).al).toBe("usual");
    expect((await s.register("practical", "auth0|other")).isError).toBe(true);
    expect(claims(await s.register(undefined, "auth0|other")).al).toBeUndefined();
    const invalid = { ...p, structuredContent: { ...p.structuredContent, research_receipt: receipt(p) + "x" } };
    const expired = { ...p, structuredContent: { ...p.structuredContent, research_receipt: issueResearchReceipt(
      "plain_answer", claims(p), { secret: SECRET, now: () => new Date(Date.now() - 48*3600*1000) }) } };
    expect(copies(await s.menu(invalid))).toBe(0);
    expect(copies(await s.menu(expired))).toBe(0);
    expect(copies(p)).toBe(0);
    expect(copies(await s.menu(p))).toBe(1);
    expect(copies(await s.menu(u))).toBe(0);
    expect(copies(await s.menu(p, "Another question"))).toBe(0);
    expect(copies(await s.menu(p, TARGET, {}, "auth0|other"))).toBe(0);
    expect(copies(await s.menu(p, TARGET, { done: [1] }))).toBe(0);
    expect(text(p)).toContain(PRACTICAL_REMINDER_POINTER);
    expect(text(u)).toContain(PRACTICAL_REMINDER_POINTER);
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "dev");
    expect(text(await s.register("usual"))).toContain(FINALIZE_REMINDER_PLAIN.replace(
      "HRP's OutputFormatting section sets a health answer's shape", PRACTICAL_REMINDER_POINTER));
    const off = await server("off");
    const refused = await off.register("practical");
    expect(refused.isError).toBe(true);
    expect(text(refused)).toContain("Unknown later input");
    const r = await off.register();
    expect(claims(r).al).toBeUndefined();
    expect(text(r)).toContain(FINALIZE_REMINDER);
    expect(text(r)).not.toContain(PRACTICAL_REMINDER_POINTER);
    expect(copies(await off.menu(r))).toBe(0);
  });

  it("own-AI completion keeps its original declaration; no second declaration or early layout", async () => {
    const s = await server("dev", {}, true);
    const later = { asked: TARGET, answer_layout: "practical" };
    const register = (inputs: Record<string, unknown>) => s.call("manage_research_access", {
      action: "register_plain_answer", plainAnswer: PLAIN, later_inputs: inputs
    });
    const first = await register(later);
    expect(claims(first).al).toBe("practical");
    const own_ai_plan = { status: "submitted", receipt: receipt(first), screen_searches: 1,
      requirements: { open_discovery: false, community_discovery: false, reading_depth: "full_text",
        open_discovery_not_applicable_reason: "One synthetic source.", family_follow_up_task: null,
        options_checklist: { status: "not_applicable", reason: "One source." } },
      reply: { about: "Synthetic filter.", steering_choice: "none", lane: "research", person_said_go_on: false,
        left_out: [], discovery_searches: [], tasks: [{ task: "Read the named trial.", kind: "full_text",
          claims: [1], could_change: "conclusion", discovery: false, person_asked: false, sources: 1 }] } };
    const accepted = await register({ asked: TARGET, own_ai_plan, answer_layout: "usual" });
    expect(claims(accepted).al).toBe("practical");
    expect(copies(first)).toBe(0);
    expect(copies(accepted)).toBe(0);
    expect(copies(await s.menu(accepted))).toBe(1);
  });
  it("an accepted aside gets its layout at registration, not an extra plan request", async () => {
    const stub: ResearchPlanner = { enabled: true, dailyCapUsd: 0, lane: async () => undefined,
      plan: async () => ({ planning: { status: "planned", plan: researchPlanOf({
        about: "A simple synthetic explanation.", steering_choice: "none", lane: "aside", tasks: []
      }, 1)! }, cached: false, costUsd: 0, milliseconds: 1 }) };
    const s = await server("dev", { researchPlanner: stub });
    const r = await s.call("manage_research_access", { action: "register_plain_answer", plainAnswer: PLAIN,
      later_inputs: { asked: TARGET, answer_layout: "practical" } });
    expect(r.structuredContent?.research_plan).toMatchObject({ lane: "aside" });
    expect(copies(r)).toBe(1);
    expect(text(r)).not.toContain(PRACTICAL_REMINDER_POINTER);
    expect(claims(r).al_at).toBe("registration");
    expect(copies(await s.menu(r))).toBe(0);
  });
  it("Claude receives a compact first-failure layout, not one on an ordinary or passed check", async () => {
    const s = await server("dev", { mcpSurface: "/mcp/claude" });
    const reg = await s.register("practical", WHO, PLAIN, false);
    const ordinary = await s.register("usual", WHO, PLAIN, false);
    const input = { research_target: TARGET, answer_draft: "Uncertain.", key_sources: [], receipts: [receipt(reg)] };
    const failed = await s.call("finalize_research", input, WHO, false);
    expect(failed.structuredContent?.status, text(failed)).toBe("not_ready");
    expect(copies(failed)).toBe(1);
    expect(JSON.stringify(failed.structuredContent)).toContain(PRACTICAL_SCOPE);
    const nonPractical = await s.call("finalize_research", { ...input, receipts: [receipt(ordinary)] }, WHO, false);
    expect(copies(nonPractical)).toBe(0);
    const again = await s.call("finalize_research", { ...input, round_token: failed.structuredContent?.round_token,
      carried_state: failed.structuredContent?.carry_forward }, WHO, false);
    expect(copies(again)).toBe(0);
  });
  it.each([true, false])("one synthetic run, first failed check only, then pass (ChatGPT=%s)", async chat => {
    const measure = async (mode: "off" | "dev") => {
      const enabled = mode === "dev";
      const s = await server(mode);
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ meta: { count: 0, next_cursor: null }, results: [] }), { status: 200 })));
      const index = fixtureDocument();
      acquire.mockResolvedValueOnce(okEnvelope({ provider: "open_full_text", recordType: "open_full_text_acquisition",
        primaryIdentifier: DOI, sourceIdentity: { canonical_url: index.source.canonical_url }, pagination: { exhausted: true },
        returned: 1, accessStatus: "complete", limitations: ["Method audit required."], data: {
          requested_doi: DOI, outcome: "full_text_indexed", discovery_attempts: [{ route: "unpaywall", result: "indexed", identifier: DOI }],
          document_index: index } satisfies OpenFullTextAcquisitionData }));
      const results: Result[] = [];
      results.push(await s.call("manage_research_access", { action: "inspect" }, WHO, chat));
      const reg = await s.register(enabled ? "practical" : undefined, WHO, PLAIN, chat); results.push(reg);
      const plan = await s.menu(reg, TARGET, {}, WHO, chat); results.push(plan);
      expect(copies(plan)).toBe(enabled ? 1 : 0);
      if (!chat) expect(JSON.stringify(plan.structuredContent)).toContain(enabled ? PRACTICAL_SCOPE : "researchMenu");
      const found = await s.call("search_europe_pmc", { query: "synthetic filter", later_inputs: { index: "all_journals" } }, WHO, chat);
      results.push(found);
      const full = await s.call("acquire_open_full_text", { doi: DOI }, WHO, chat); results.push(full);
      expect(claims(full).handle).toBeDefined();
      const coverage = full.structuredContent?.coverage_receipt as { document_handle: string };
      const audit = await s.call("validate_study_method_audit", { document_handle: coverage.document_handle, audit: studyAudit(index) }, WHO, chat);
      results.push(audit);
      for (const result of [found, full, audit]) {
        expect(text(result)).toContain(enabled ? PRACTICAL_REMINDER_POINTER : FINALIZE_REMINDER);
        expect(copies(result)).toBe(0);
      }
      const input = { research_target: TARGET, answer_draft: `[Trial](https://doi.org/${DOI}) (${READ}). The benefit is uncertain.`,
        key_sources: [{ ...key, funding: undefined }], receipts: [receipt(reg), receipt(found), receipt(full), receipt(audit)],
        later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: READ }] },
        plain_answer_comparison: [{ claim: CLAIM, outcome: "not_checked" }] };
      const failed = await s.call("finalize_research", input, WHO, chat); results.push(failed);
      expect(failed.structuredContent?.status, text(failed)).toBe("not_ready");
      // The long Claude fixture may have no room for the optional second copy.
      // Its full required result takes priority over layout; a compact retry fixture below proves delivery.
      expect(copies(failed)).toBe(enabled && chat ? 1 : 0);
      const repeat = await s.call("finalize_research", { ...input, round_token: failed.structuredContent?.round_token,
        carried_state: failed.structuredContent?.carry_forward }, WHO, chat); results.push(repeat);
      expect(copies(repeat)).toBe(0);
      const fixed = await s.call("finalize_research", { ...input, key_sources: [key],
        round_token: repeat.structuredContent?.round_token, carried_state: repeat.structuredContent?.carry_forward }, WHO, chat);
      results.push(fixed);
      expect(["ready", "ready_with_limits"], text(fixed)).toContain(fixed.structuredContent?.status);
      expect(copies(fixed)).toBe(0);
      const measuredInputs = s.inputs.slice();
      const afterPass = await s.call("finalize_research", { ...input, round_token: fixed.structuredContent?.round_token,
        carried_state: fixed.structuredContent?.carry_forward }, WHO, chat);
      expect(copies(afterPass)).toBe(0);
      expect(results.every(r => deliveredBytes(r, chat) <= MCP_RESULT_MAX_BYTES)).toBe(true);
      expect(results.reduce((n, r) => n + copies(r), 0)).toBe(enabled ? (chat ? 2 : 1) : 0);
      const summary = { input: measuredInputs.reduce((n, i) => n + Array.from(i).length, 0),
        outputText: results.reduce((n, r) => n + Array.from(text(r)).length, 0),
        outputWire: results.reduce((n, r) => n + Array.from(JSON.stringify(r)).length, 0),
        maxBytes: Math.max(...results.map(r => deliveredBytes(r, chat))), registration: receipt(reg).length,
        fullLayoutCopies: results.reduce((n, r) => n + copies(r), 0), wireFingerprint: wireFingerprint(results) };
      return summary;
    };
    const off = await measure("off"), on = await measure("dev");
    // Captured on the unchanged e2f836e1f product in the detached W245-base fixture:
    // the entire run's exact replies, excluding volatile signed tokens, handles and timestamps.
    expect(off.wireFingerprint).toBe(chat
      ? "61b27f9f14fe6a59012faf9280648b197136e57044f29b2e728b55975ee88a18"
      : "f52fcfd678a53b53c4378de1c125d170b5f35bed16bf966ff0f3d3a5072fe8da");
    console.info("W245_MEASURE " + JSON.stringify({ chat, off, on,
      delta: { input: on.input - off.input, outputText: on.outputText - off.outputText, outputWire: on.outputWire - off.outputWire } }));
  });
});

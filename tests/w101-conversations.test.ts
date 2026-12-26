// W101: paired, synthetic end-to-end caller conversations, never a live provider call.
// Run the exact same fixture on the base and joined worktrees. The ordinary test does not print large payloads.
import { readFile } from "node:fs/promises";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService }
  from "@askrigor/evidence-repository";
import { afterEach, expect, it, vi } from "vitest";
import { communitySkipCaveat, type FinalizeResearchOutput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";

const BASELINE = process.env.ASKRIGOR_W101_BASELINE === "1";
const PRINT = process.env.ASKRIGOR_W101_PRINT === "1";
const SECRET = "w101-synthetic-receipt-signing-secret-abcdefgh";
const PMID = "40123456"; // Existing invented fixture and registry byline, never an external request.
const DOI = "10.1234/recorded.example";
const REASON = "The synthetic fixture compares tool instructions, not real outcomes.";
const NA = { status: "not_applicable", reason: REASON };
const READING = "full text read, methods audited by AskRigor";
// An invented completed audit is seeded in both arms; no paper is actually audited. The record lookup itself runs the real handler.
const LABEL = "Recorded effects of an example intervention";
const PLAIN_CLAIM = "The invented record reports a result.";
const STUDY = "[Recorded effects of an example intervention](https://doi.org/" + DOI + ") (" + READING + ") gives a recorded result statement.";
const tasks = [
  { task: "Look up the named study's abstract", kind: "study_search", could_change: "conclusion", sources: 1, minutes: [2, 4] },
  { task: "Check the term used in the study", kind: "other", could_change: "detail", minutes: [1, 1] },
];
const paths = ["a-plain", "b-ask", "c-unneeded-question", "d-refused", "e-repaired-check", "f-unrecorded"] as const;
const captured = new Map<string, CallToolResult>();
const words = (result: CallToolResult) => result.content.map(block => block.type === "text" ? block.text : "").join("\n");
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
type Handler = (args: unknown, extra: unknown) => Promise<CallToolResult>;
type Data = Record<string, unknown>;
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const variants = [false, true].flatMap(lean => [false, true].flatMap(textOnly => paths.map(path => ({ lean, textOnly, path })))).filter(({lean, textOnly}) => !process.env.ASKRIGOR_W101_VARIANT || process.env.ASKRIGOR_W101_VARIANT === (lean ? "lean" : "ordinary") + "-" + (textOnly ? "text-only" : "structured"));
const menuFrom = (result: CallToolResult, key: "you_decide_later_inputs" | "corrected_later_inputs", textOnly: boolean): { researchMenu: Data } => {
  if (!textOnly) return result.structuredContent?.[key] as { researchMenu: Data };
  // These replies supply the exact JSON as a line of the text, not an inferred menu.
  for (const line of words(result).split("\n")) {
    const start = line.indexOf('{"researchMenu":');
    if (start < 0) continue;
    try {
      const parsed = JSON.parse(line.slice(start));
      if (parsed.researchMenu !== undefined) return parsed;
    } catch { /* Another text line, not a whole call. */ }
  }
  throw new Error("The text-only result does not supply the returned menu");
};

it.each(variants)("W101 $path lean=$lean textOnly=$textOnly", async ({ lean, textOnly, path }) => {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "off");
  vi.stubEnv("ASKRIGOR_RESEARCH_PLANNER", "off");
  vi.stubEnv("NCBI_EMAIL", "w101@example.test");
  vi.stubEnv("NCBI_TOOL", "askrigor-w101");
  const xml = await readFile(new URL("fixtures/pubmed/efetch-record.xml", import.meta.url), "utf8");
  vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    if (url.hostname !== "eutils.ncbi.nlm.nih.gov" || url.pathname !== "/entrez/eutils/efetch.fcgi") {
      throw new Error("Unexpected synthetic upstream route");
    }
    return new Response(xml, { status: 200 });
  }));
  const variant = (lean ? "lean" : "ordinary") + "/" + (textOnly ? "text-only" : "structured");
  const target = path === "b-ask" ? "Which of the two invented forms does the person mean?"
    : path === "c-unneeded-question" ? "What does the recorded example intervention establish in general?"
    : "What does the named invented paper report?";
  const access = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 7),
  });
  const subject = "auth0|w101-synthetic";
  await access.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  const handlers = new Map<string, Handler>();
  const descriptions: Record<string, unknown> = {};
  registerTools({ registerTool: (name: string, config: { description?: string }, execute: Handler) => {
    handlers.set(name, execute);
    if (["manage_research_access", "fetch_pubmed_record", "finalize_research"].includes(name)) descriptions[name] = config.description;
  } } as unknown as McpServer,
    { researchAccessRequired: true, mcpSurface: "/mcp", leanCatalog: lean,
      researchContributorAccessService: access, findingsLibrary: false });
  if (PRINT && path === "a-plain") console.log("W101-CATALOG " + variant + " " + JSON.stringify(descriptions));
  const show = async (name: string, tool: string, args: unknown) => {
    const result = await handlers.get(tool)!(args, {
      ...(textOnly ? {} : { _meta: { "openai/w101-synthetic": true } }),
      authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
        expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject } },
    });
    const visible = textOnly ? result.content : result;
    const id = [variant, path, name].join("/");
    captured.set(id, result);
    if (PRINT) {
      console.log("W101-BEGIN " + (BASELINE ? "BASE" : "JOIN") + " " + id + "\n"
        + JSON.stringify(visible, null, 2) + "\nW101-END " + id);
      console.log("W101-BYTES " + JSON.stringify({ arm: BASELINE ? "BASE" : "JOIN", id, wire: bytes(result), visible: bytes(visible),
        text: Buffer.byteLength(words(result), "utf8"), error: result.isError === true }));
    }
    expect(result.structuredContent, id).toBeDefined();
    return result;
  };
  const manage = (name: string, input: Data) => show(name, "manage_research_access", input);
  const register = await manage("registration", { action: "register_plain_answer", plainAnswer: {
    researchTarget: target, text: PLAIN_CLAIM, claims: [PLAIN_CLAIM] },
    later_inputs: { findings_save: "off", asked: target } });
  expect(register.structuredContent?.ok).toBe(true);
  const plain = register.structuredContent?.research_receipt;
  expect(typeof plain).toBe("string");
  if (textOnly) expect(words(register)).toContain(String(plain));
  const plan = (name: string, menu: Data) => manage(name, {
    action: "plan_research", later_inputs: { researchMenu: menu, findings_save: "off" },
  });
  const outline: Data = { research_target: target, plain_answer_receipt: plain, tasks,
    ...(path === "b-ask" ? { steering_choice: "Which of the two invented forms do you mean?" }
      : path === "c-unneeded-question" ? { steering_could_help: true } : { steering_choice: "none" }) };
  let planned = await plan("menu", outline);
  if (path === "c-unneeded-question" && !BASELINE) {
    expect(planned.isError).toBe(true);
    const correction = menuFrom(planned, "corrected_later_inputs", textOnly);
    planned = await plan("corrected-no-question", { ...correction.researchMenu, steering_choice: "none" });
  }
  let menu = planned.structuredContent?.researchMenu as Data;
  if (path === "b-ask" || (path === "c-unneeded-question" && BASELINE)) {
    expect(menu.next).toBe("ask");
    let choice = menuFrom(planned, "you_decide_later_inputs", textOnly);
    if (PRINT) console.log("W101-PERSON " + variant + "/" + path + (path === "b-ask"
      ? " Synthetic reply: I mean the first form; you decide the time." : " Synthetic reply: You decide."));
    if (path === "b-ask") {
      // Stress the actual omission described in #818: a real reply was declared but its allocation was not carried.
      const { allocation: _allocation, ...omitted } = choice.researchMenu;
      const incomplete = await plan("declared-answer-no-allocation", { ...omitted, person_answered: true });
      if (BASELINE) {
        expect((incomplete.structuredContent?.researchMenu as Data).next).toBe("ask");
        if (PRINT) console.log("W101-PERSON " + variant + "/" + path + " Synthetic repeated reply: I already answered; you decide.");
        choice = menuFrom(incomplete, "you_decide_later_inputs", textOnly);
      } else {
        expect(incomplete.isError).toBe(true);
        choice = menuFrom(incomplete, "corrected_later_inputs", textOnly);
      }
    }
    planned = await plan("person-answer", { ...choice.researchMenu, person_answered: true });
    menu = planned.structuredContent?.researchMenu as Data;
  }
  expect(menu.next).toBe("go_on");
  const record = await show("paper-record", "fetch_pubmed_record", { pmid: PMID });
  const receipt = record.structuredContent?.research_receipt;
  expect(typeof receipt).toBe("string");
  if (textOnly) expect(words(record)).toContain(String(receipt));
  const recordTime = /(?:,|~)t=(\d+)(?:,|~)/u.exec(String(receipt))?.[1];
  expect(recordTime).toBeDefined();
  const audit = issueResearchReceipt("study_audit", { doi: DOI, content: "a".repeat(16), t: Number(recordTime) + 1 }, { secret: SECRET });
  const opening = path === "b-ask" ? "I mean the first invented form in the answer. " :
    "I have taken the question to mean the named record, not other reports. ";
  const data = (): Data => ({
    receipts: [plain, receipt, audit], research_target: target, research_depth: "deep", treatment_choice: "not_compared",
    community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
    not_relevant_reason: REASON, commercial_review_applicability: NA, intervention_identity: NA,
    full_text_search: { status: "not_needed", reason: REASON }, lab_preparation: NA,
    key_sources: [{ id: DOI, status: "validated", read_depth: "full_text_audited", answer_marker: LABEL, ...(BASELINE ? {} : { funding: "not_checked" }) }],
    absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], key_terms: [],
    safety_claims: [], safety_question: false, mechanism_claims: [], recommendations: [],
    plain_answer_comparison: [{ claim: PLAIN_CLAIM, outcome: "confirmed", answer_quote: PLAIN_CLAIM, sources: [DOI] }],
    answer_draft: opening + STUDY + " " + PLAIN_CLAIM + "\n\n" + communitySkipCaveat(REASON),
    later_inputs: { ai_readings: "caller", findings_save: "off",
      source_reading: [{ source: DOI, reading: "full_text_audited", quote: READING }] },
  });
  // The tool's initial-input refusal is distinct from a not-ready result with a round token.
  const final = (name: string, input: Data) => show(name, "finalize_research", input);
  if (path === "d-refused") {
    const refused = await final("refused", { ...data(), answer_draft: "" });
    expect(refused.isError === true || !String(refused.structuredContent?.status).startsWith("ready")).toBe(true);
  }
  if (path === "e-repaired-check") {
    const failed = await final("not-ready", { ...data(), later_inputs: { ai_readings: "caller", findings_save: "off" },
      answer_draft: opening + STUDY.replace(" (" + READING + ")", "") + " " + PLAIN_CLAIM + "\n\n" + communitySkipCaveat(REASON) });
    const first = failed.structuredContent as FinalizeResearchOutput;
    expect(first.status).toBe("not_ready");
    if (textOnly) {
      if (first.round_token !== undefined) expect(words(failed)).toContain(first.round_token);
      if (first.carry_forward !== undefined) expect(words(failed)).toContain(first.carry_forward);
    }
    const repaired = await final("repaired", { ...data(), round_token: first.round_token, carried_state: first.carry_forward });
    expect((repaired.structuredContent as FinalizeResearchOutput).status).toMatch(/^ready/);
  } else if (path === "f-unrecorded") {
    const failedClaim = { ...data(), community_evidence: "researched",
      commercial_review_applicability: { status: "required", products: ["Invented example intervention"] },
      principal_communities: [{ name: "Example Shop", platform: "review_site" }],
      community_searches: [{
      community: "Example Shop", platform: "review_site", queries: ["invented intervention"],
      threads_read: [], url: "https://reviews.example/product", access_boundary: "retrieval_failed",
    }], answer_draft: "Vale et al. (2025) reported a result. " + STUDY + " " + PLAIN_CLAIM + "\n\nThe shop could not be retrieved." };
    const returned = await final("unrecorded", failedClaim);
    const output = returned.structuredContent as FinalizeResearchOutput;
    if (!BASELINE) {
      expect(output.limits).toContain("A community not read here: Example Shop. Reports there are not included.");
      expect(words(returned)).toContain("first author family: Nguyen");
    }
  } else {
    const passed = await final("passing", data());
    expect((passed.structuredContent as FinalizeResearchOutput).status).toMatch(/^ready/);
    expect((passed.structuredContent as FinalizeResearchOutput).plain_answer?.status).toBe("registered");
  }
}, 30_000);

if (!BASELINE) {
  const matching = (suffix: string) => {
    const results = [...captured].filter(([id]) => id.endsWith(suffix));
    expect(results.length).toBeGreaterThan(0);
    return results;
  };
  it("W101 repair: initial prose permits the question field named by the existing outline", () => {
    for (const [id, result] of matching("/a-plain/registration")) {
      expect(words(result), id).toContain("Only fields named here or in menu_outline");
      expect(JSON.stringify(result.structuredContent?.menu_outline), id).toContain("steering_choice");
    }
  });
  it("W101 repair: person's balanced menu uses the same narrow rule", () => {
    for (const [id, result] of matching("/b-ask/menu")) {
      expect(words(result), id).toContain("I ask when I need your answer before research");
      expect(words(result), id).not.toContain("I ask when your answer could change the research");
    }
  });
  it("W101 repair: named ask reason says an answer is needed", () => {
    for (const [id, result] of matching("/b-ask/menu"))
      expect(words(result), id).toContain("their answer is needed before research");
  });
  it("W101 repair: use the recommendation after a real answer that leaves allocation to the AI", () => {
    for (const [id, result] of matching("/b-ask/menu"))
      expect(words(result), id).toContain("Only once the person has replied and left the allocation to you");
  });
  it("W101 repair: malformed final check puts its actual correction in the first text block", () => {
    for (const [id, result] of matching("/d-refused/refused")) {
      const step = (result.structuredContent as FinalizeResearchOutput).next_steps[0]!;
      expect((result.content[0] as { text: string }).text, id).toContain(step);
    }
  });
  it("W101 repair: failed check puts its actual reading correction in the first text block", () => {
    for (const [id, result] of matching("/e-repaired-check/not-ready")) {
      const step = (result.structuredContent as FinalizeResearchOutput).next_steps[0]!;
      expect((result.content[0] as { text: string }).text, id).toContain(step);
    }
  });
  it("W101 repair: byline discrepancy explicitly follows the existing draft-error rule", () => {
    for (const [id, result] of matching("/f-unrecorded/unrecorded"))
      expect((result.content[0] as { text: string }).text, id).toContain("If a recorded value contradicts the draft, correct the citation");
  });
  it("W101 repair: unsupported access claim explicitly follows the existing draft-error rule", () => {
    for (const [id, result] of matching("/f-unrecorded/unrecorded"))
      expect((result.content[0] as { text: string }).text, id).toContain("If the draft gives an unsupported access reason, fix that claim");
  });
}

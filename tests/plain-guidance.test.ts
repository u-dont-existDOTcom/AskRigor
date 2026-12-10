// W45 (apps/research-mcp/src/plain-guidance.ts): ASKRIGOR_PLAIN_GUIDANCE. Off, every text it changes is main's, word for
// word (main-texts.json holds them, computed on main 578cc6fd by tests/fixtures/plain-guidance/cases.ts); where it holds,
// AskRigor's results say what a tool does, takes, returns and records, and whose rule or setting applies, in the words
// of the W45 task. Invented fixtures.
import { readFileSync } from "node:fs";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FAILED_SEARCHES_OPT_IN_DISCLOSURE, FAILED_SEARCHES_OPT_IN_LABEL }
  from "../apps/research-mcp/src/account-terms/decision.js";
import { plainGuidanceHolds, plainGuidanceModeFromEnv } from "../apps/research-mcp/src/config.js";
import * as fullProtocol from "../apps/research-mcp/src/full-protocol.js";
import * as hrpCore from "../apps/research-mcp/src/hrp-core.js";
import { OTHER_PROVIDERS_RULE, PAID_PRIVATE_NOT_SHARED, UNIVERSAL_VOICE } from "../apps/research-mcp/src/plain-guidance.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import * as access from "../apps/research-mcp/src/research-contributor-access-tool.js";
import * as gate from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import * as steering from "../apps/research-mcp/src/research-steering.js";
import * as toolListCurrency from "../apps/research-mcp/src/tool-list-currency.js";
import { textCases, type TextModules } from "./fixtures/plain-guidance/cases.js";
import { withCommunitySkip } from "./helpers/community-skip.js";
import { withSourceReading } from "./helpers/source-reading.js";

const MAIN = JSON.parse(readFileSync(new URL("./fixtures/plain-guidance/main-texts.json", import.meta.url), "utf8")) as
  Record<string, string>;
const MODULES: TextModules = { hrpCore, fullProtocol, toolListCurrency, steering, gate, access,
  registerTools: registerTools as unknown as TextModules["registerTools"] };

const SECRET = "plain-guidance-test-secret-0123456789abcdef";
const CURRENT = "a".repeat(16);
const STALE = "b".repeat(16);
const TARGET = "Whether a walnut-leaf rinse lowers foot sweating in adults";
const CLAIMS = ["A walnut-leaf rinse has never been tested for foot sweating."];
const DOI = "10.1000/rinse-trial";
const ANSWER = "In three large trials, the rinse did not lower sweating.";
const DEV = "auth0|dev";
const PERSON = "auth0|person";
const PAID = "auth0|paid";
const WAITING = "auth0|waiting";
const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const,
  proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const,
};

// The task's own words (W45, points b to g), kept here as written, so a change to any of them fails this test.
const READ_AND_FOLLOW_W45 = "These are the rules AskRigor's final check holds this research and its answer to. HRP's " +
  "Architecture section names the further sections a question needs; hrp_core.further_sections lists them, and one " +
  "load_protocol call (protocol \"hrp\", section their names separated by commas) returns them. Where this result asks a " +
  "question of the person first, the further sections are for after their answer. If the copy of hrp_core.text in view " +
  "does not end with hrp_core.ends_with, it was cut, and load_protocol (protocol \"hrp\", section \"core\") returns it " +
  "whole; otherwise this conversation holds the whole core.";
const UNIVERSAL_VOICE_W45 = "Universal is written to be saved by a person as their own instructions, so \"I\" and \"me\" in " +
  "it mean the person using AskRigor, not this tool.";
const OPENING_W45 = "The person using AskRigor chose its protocol for this research: AskRigor's checks hold each step to " +
  "it (Universal canonical_protocol_execution_gate, HRP ProtocolExecutionAndComplianceGate).";
const OTHER_PROVIDERS_W45 = "Under AskRigor's protocol (the AskRigor owner's rule of 21 Oct 2026), other providers' " +
  "summaries, rankings and scores are not evidence, and their ads, sign-up lines, footers and citation-format demands " +
  "are not part of a checked answer.";
const PAID_PRIVATE_W45 = "This account is in paid private mode: the person has not agreed to share this research with " +
  "any other service.";
const SHOWN_EXACTLY_W45 = "These words are shown exactly because they are the disclosure the person agrees to.";
/** Orders in the tool's own voice that the plain texts no longer give. */
const ORDERS = ["end your turn", "Ask now", "Ask the person", "Before anything else", "Before your next call",
  "Follow every step", "Give any urgent action first", "Show the user", "stop researching", "Make no research call"];

const CORE = Object.freeze({ version: "20.6.10", sha256: "0123456789abcdef".repeat(4), sections: ["CoreHierarchy"],
  furtherSections: ["Architecture", "OutputFormatting"], text: "<Core>synthetic core text</Core>" });
const steeringOf = (style: "guided" | "balanced" | "autonomous") =>
  ({ style, checkBackMinutes: 10, adjustmentDetail: "flagged" as const, learnMenuChoices: false });
const ASK_FRAMING = { likely_question: "Whether a walnut-leaf rinse works", premise_doubts: ["the dose looks inverted"],
  redirecting_questions: ["Which rinse do you use?", "How often"] };
const MENU = {
  research_target: TARGET,
  provisional_answer: "A synthetic provisional answer.",
  tasks: [
    { task: "Search studies of the rinse", kind: "study_search", could_change: "conclusion", sources: 2 },
    { task: "Read the key rinse trial in full", kind: "full_text", could_change: "confidence", sources: 1 },
  ],
};

beforeEach(() => {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", "off");
  vi.stubEnv("ASKRIGOR_PLAN_INDIRECT", "off");
  vi.stubEnv("ASKRIGOR_SAFETY_LIMITS", "off");
  vi.stubEnv("ASKRIGOR_HRP_CORE", "off");
  vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "off");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

type Result = CallToolResult & { structuredContent?: Record<string, unknown> };
const texts = (result: Result): string[] => result.content.flatMap((block) => block.type === "text" ? [block.text] : []);
const said = (result: Result): string => JSON.stringify(result);

async function server() {
  const store = new InMemoryResearchContributorAccessStore();
  const service = new ResearchContributorAccessService({ store,
    identitySecret: new TextEncoder().encode("synthetic-plain-guidance-identity-secret-with-32-bytes") });
  for (const subject of [DEV, PERSON]) await service.acceptFreeContributor(subject, AGREEMENT);
  store.grantPrivateEntitlement({
    entitlementId: "aa9e8409-ff2a-4f75-9e77-ed1b7f7f03c8", accountKey: service.accountKeyForSubject(PAID),
    status: "ACTIVE", source: "OWNER_GRANTED", externalReferenceSha256: null,
    grantedAt: new Date().toISOString(), expiresAt: null, revokedAt: null,
  });
  await service.activatePaidPrivate(PAID);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(DEV));
  const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<CallToolResult>>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: (input: unknown, extra?: unknown) => Promise<CallToolResult>) => {
    handlers.set(name, execute);
  }, registerResource: () => undefined } as unknown as McpServer, { mcpSurface: "/mcp", researchContributorAccessService: service,
    findingsLibrary: false, toolListVersion: CURRENT });
  /** subject null: a call with no sign-in. */
  const call = async (tool: string, given: Record<string, unknown>, subject: string | null = PERSON, chatGpt = false): Promise<Result> =>
    await handlers.get(tool)!(given, { ...(subject === null ? {} : { authInfo: { token: "t", clientId: "c", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } } }), ...(chatGpt ? { _meta: { "openai/locale": "en" } } : {}) }) as Result;
  const register = (subject = PERSON, framing?: Record<string, unknown>) => call("manage_research_access", {
    action: "register_plain_answer", tool_list_version: CURRENT,
    plainAnswer: { researchTarget: TARGET, text: `${CLAIMS[0]} Cotton socks help.`, claims: CLAIMS },
    ...(framing === undefined ? {} : { later_inputs: { framing } }) }, subject);
  return { call, register };
}

const declaration = { status: "not_applicable" as const, reason: "Synthetic fixture for the plain guidance." };
const finalizeInput = (receipts: string[], toolList = CURRENT) => withSourceReading(withCommunitySkip({
  receipts, research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared", tool_list_version: toolList,
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: "Synthetic fixture for the plain guidance.",
  commercial_review_applicability: declaration, intervention_identity: declaration, lab_preparation: declaration,
  full_text_search: { status: "not_needed", reason: "Synthetic fixture for the plain guidance." },
  key_sources: [{ id: DOI, status: "validated", read_depth: "full_text_audited", answer_marker: "Trial" }],
  absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [],
  safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
  answer_draft: `[Trial](https://doi.org/${DOI}) was read in full.\n\n${ANSWER}`,
})) as unknown as Record<string, unknown>;
const audited = () => issueResearchReceipt("study_audit", { id: DOI, status: "complete_no_unresolved_fields",
  t: Date.now() + 60_000 }, { secret: SECRET });

describe("ASKRIGOR_PLAIN_GUIDANCE's modes", () => {
  it("reads off, dev and on, and anything else as off; dev holds for dev accounts only", () => {
    for (const [value, mode] of [[undefined, "off"], ["", "off"], ["off", "off"], ["trial", "off"], ["yes", "off"],
      [" dev ", "dev"], ["dev", "dev"], ["on", "on"]] as const) {
      expect(plainGuidanceModeFromEnv(value), String(value)).toBe(mode);
    }
    expect([plainGuidanceHolds("off", true), plainGuidanceHolds("dev", false), plainGuidanceHolds("dev", true),
      plainGuidanceHolds("on", false)]).toEqual([false, false, true, true]);
  });
});

describe("with the switch off, nothing a model sees changes", () => {
  it("gives every changed text exactly as main does", async () => {
    expect(Object.keys(MAIN).length).toBeGreaterThan(190);
    // dev too: the cases' load_protocol calls have no account, so dev holds for none of them.
    for (const value of [undefined, "", "off", "trial", "yes", "dev"]) {
      vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", value);
      expect(await textCases(MODULES), String(value)).toEqual(MAIN);
    }
  });

  it("adds nothing to the results the switch would change, off and for an account dev does not hold for", async () => {
    for (const [value, subject] of [["off", DEV], ["dev", PERSON], ["trial", DEV]] as const) {
      vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", value);
      vi.stubEnv("ASKRIGOR_HRP_CORE", "on");
      vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "on");
      const { call, register } = await server();
      const results = [
        await register(subject, ASK_FRAMING),
        await call("manage_research_access", { action: "inspect", tool_list_version: CURRENT }, subject),
        await call("manage_research_access", { action: "inspect", tool_list_version: CURRENT }, PAID),
        await call("load_protocol", { protocol: "universal", section: "core" }, subject),
        await call("get_protocol_manifest", { protocol: "hrp", tool_list_version: STALE }, subject),
        await call("finalize_research", finalizeInput([audited()], STALE), subject),
      ];
      for (const result of results) {
        for (const plain of [UNIVERSAL_VOICE, OTHER_PROVIDERS_RULE, PAID_PRIVATE_NOT_SHARED, gate.FINALIZE_REMINDER_PLAIN,
          hrpCore.HRP_CORE_NEXT_STEP_PLAIN, fullProtocol.FULL_PROTOCOL_INSPECT_WITH_CORE_PLAIN, "AskRigor's published protocol",
          "the person's own setting", "so the person can refresh it"]) {
          expect(said(result), `${value} ${plain.slice(0, 40)}`).not.toContain(JSON.stringify(plain).slice(1, -1));
        }
      }
      expect(results[0]!.structuredContent).not.toHaveProperty("other_providers");
      expect(results[5]!.structuredContent).not.toHaveProperty("other_providers");
      expect(texts(results[0]!)).toContain(gate.FINALIZE_REMINDER);
      expect(texts(results[3]!)[0]).toMatch(/^Loaded /u);
    }
  });
});

describe("where the switch holds", () => {
  it("(a) load_protocol says whose text it is, its version, and who \"I\" is in Universal, with the same bytes", async () => {
    expect(UNIVERSAL_VOICE).toBe(UNIVERSAL_VOICE_W45);
    const page = /^AskRigor's published protocol (.+) (\d+\.\d+\.\d+), (.+), page (\d+) of (\d+), exact canonical bytes(?: of each, in this order, a blank line between two)?: the rules AskRigor's checks hold this account's research to\.(.*)$/su;
    for (const request of [{ protocol: "hrp", section: "core" }, { protocol: "universal", section: "core" },
      { protocol: "hrp", section: "Architecture" }, { protocol: "hrp" }, { protocol: "universal" },
      { protocol: "hrp", section: "ParallelEmergencyAndAdjunctQuestions" },
      { protocol: "hrp", section: "Architecture,ParallelEmergencyAndAdjunctQuestions" }]) {
      vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "off");
      const before = await (await server()).call("load_protocol", request);
      vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "on");
      const after = await (await server()).call("load_protocol", request);
      const name = JSON.stringify(request);
      const match = page.exec(texts(after)[0]!);
      expect(match, name).not.toBeNull();
      expect(match![2], name).toBe((after.structuredContent as { version?: string }).version ??
        (after.structuredContent as { protocol_version?: string }).protocol_version ?? match![2]);
      expect(texts(after)[0]!.includes(UNIVERSAL_VOICE_W45), name).toBe(request.protocol === "universal");
      // No protocol byte and no hash changes: the structured content and every other block are as before.
      expect(after.structuredContent, name).toEqual(before.structuredContent);
      expect(texts(after).slice(1), name).toEqual(texts(before).slice(1));
      for (const order of ORDERS) expect(texts(after)[0], `${name} ${order}`).not.toContain(order);
    }
    // The next page is said as what the call returns.
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "on");
    const { call } = await server();
    expect(texts(await call("load_protocol", { protocol: "hrp" }))[0])
      .toContain("this account's research to. load_protocol with page 2 returns the next page.");
    // dev: a dev account's call only, never a call with no account.
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "dev");
    const dev = await server();
    expect(texts(await dev.call("load_protocol", { protocol: "hrp", section: "core" }, DEV))[0]).toMatch(/^AskRigor's published protocol /u);
    expect(texts(await dev.call("load_protocol", { protocol: "hrp", section: "core" }, PERSON))[0]).toMatch(/^Loaded /u);
    expect(texts(await dev.call("load_protocol", { protocol: "hrp", section: "core" }, null))[0]).toMatch(/^Loaded /u);
  });

  it("(b) HRP's core is said as the rules the final check holds the research to, in text and next_step", async () => {
    expect(hrpCore.hrpCoreText(CORE, false, true)).toContain(READ_AND_FOLLOW_W45);
    expect(hrpCore.hrpCoreText(CORE, true, true)).toContain(READ_AND_FOLLOW_W45);
    for (const text of [hrpCore.hrpCoreText(CORE, false, true), hrpCore.HRP_CORE_NEXT_STEP_PLAIN, hrpCore.HRP_CORE_LOAD_FIRST_PLAIN]) {
      for (const order of ORDERS) expect(text).not.toContain(order);
      expect(text).not.toMatch(/\bnow\b/u);
    }
    // The same facts in short: where the core is, the further sections and the one call for them, and a cut copy.
    for (const fact of ["hrp_core.text", "hrp_core.further_sections", "one load_protocol call", "hrp_core.ends_with",
      "section \"core\""]) {
      expect(hrpCore.HRP_CORE_NEXT_STEP_PLAIN, fact).toContain(fact);
    }
    expect(hrpCore.HRP_CORE_LOAD_FIRST_PLAIN).toContain("load_protocol (protocol \"hrp\", section \"core\") returns them");
    vi.stubEnv("ASKRIGOR_HRP_CORE", "on");
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "on");
    const result = await (await server()).register();
    expect(texts(result).join("\n")).toContain(READ_AND_FOLLOW_W45);
    expect(result.structuredContent?.next_step).toContain(hrpCore.HRP_CORE_NEXT_STEP_PLAIN);
    expect(result.structuredContent?.next_step).not.toContain(hrpCore.HRP_CORE_NEXT_STEP);
  });

  it("(c) an ask is the person's setting and the protocol's rule, with every fact it had", async () => {
    const pattern = (style: string, what: string, questions: string, takes = "their answers") =>
      `This account's research style is ${style}, the person's own setting. Under it, AskRigor's protocol puts ${what} to ` +
      `the person before any research call, and plan_research takes ${takes}: ${questions} The person has not answered yet.`;
    for (const style of ["guided", "balanced"] as const) {
      const guidance = steering.framingGuidance(steeringOf(style), ASK_FRAMING, false, true);
      expect(guidance).toContain(pattern(style, "these questions", "1. Which rinse do you use? 2. How often."));
      // Urgent action first, as HRP's safety rule; the one line; the doubts; what is registered after the answers.
      expect(guidance.startsWith(steering.URGENT_FIRST_PLAIN)).toBe(true);
      expect(guidance).toContain("Under HRP's safety rules (ParallelEmergencyAndAdjunctQuestions and " +
        "NoEmergencyWarningOvercorrection), urgent action first");
      expect(guidance).toContain("with at most one line before them on what the plain answer suggests, marked not yet checked");
      expect(guidance).toContain("(\"the dose looks inverted\")");
      expect(guidance).toContain("leaving later_inputs.framing out now that the person has answered");
      expect(guidance).toContain("a doubt that could be false, not only unclear, is not yet a claim of the plain answer");
      expect(guidance).toContain("HRP StructuredUserSteeringAndApproval");
      const step = steering.framingNextStep(steeringOf(style), ASK_FRAMING, false, true);
      expect(step).toContain(pattern(style, "the framing's redirecting_questions", "1. Which rinse do you use? 2. How often."));
      expect(step).toContain("leaving later_inputs.framing out");
      for (const text of [guidance, step]) for (const order of ORDERS) expect(text, `${style} ${order}`).not.toContain(order);
    }
    // Guided with nothing to redirect: one line confirming the question.
    const confirm = steering.framingGuidance(steeringOf("guided"), { likely_question: "Whether a walnut-leaf rinse works" }, false, true);
    expect(confirm).toContain(pattern("guided", "this question", "one line confirming the question to be researched and " +
      "asking for their yes.", "their answer"));
    // Autonomous asks nothing, and its text is as before but for urgent action first.
    expect(steering.framingGuidance(steeringOf("autonomous"), ASK_FRAMING, false, true))
      .toBe(steering.framingGuidance(steeringOf("autonomous"), ASK_FRAMING, false).replace(steering.URGENT_FIRST, steering.URGENT_FIRST_PLAIN)
        .replace(/range and says whether to ask the person first; when it says to ask, your reply is the message it gives, and the turn ends there\.$/u,
          "range and says whether this account's research style puts the menu to the person first; where it does, the reply " +
          "is the message that result gives, and the turn ends with it."));
    // plan_research's ask: the same message to the person, said as the setting and the rule.
    for (const style of ["guided", "balanced"] as const) {
      const result = steering.planResearch({ ...MENU, steering_choice: "Which rinse do you use?" }, steeringOf(style),
        { matches: true, minutesSince: 2 });
      expect(result.next, style).toBe("ask");
      for (const shown of [result, { ...result, go_ahead_may_answer: true }]) {
        const before = steering.planResearchText(shown, new Set(), false, TARGET, undefined, [], undefined, false);
        const after = steering.planResearchText(shown, new Set(), false, TARGET, undefined, [], undefined, false, true);
        expect(after).toContain(`This account's research style is ${style}, the person's own setting, which asks first `);
        expect(after).toContain("The person has not answered yet.");
        expect(after).toContain("after the urgent action if the question is urgent (HRP's safety rule, ParallelEmergencyAndAdjunctQuestions)");
        // The message the person sees is the same, line for line.
        const message = (text: string) => text.split("\n").filter((line) => !line.startsWith("This person") &&
          !line.startsWith("This account's research style") && !line.includes("go ahead without"));
        expect(message(after)).toEqual(message(before));
        const next = steering.planNextStep(shown, undefined, false, true);
        expect(next).toContain(`This account's research style is ${style}, the person's own setting. Under it, AskRigor's ` +
          "protocol puts this menu to the person before any research call, and plan_research takes their answer. The " +
          "person has not answered yet.");
        expect(next).toContain("person_answered true");
        for (const text of [after, next]) for (const order of ORDERS) expect(text, `${style} ${order}`).not.toContain(order);
        if (shown.go_ahead_may_answer === true) {
          expect(after).toContain(steering.GO_AHEAD_BEFORE_ASK_PLAIN);
          expect(next).toContain(steering.GO_AHEAD_BEFORE_ASK_PLAIN);
        }
      }
    }
    // The reminder: as the protocol's rule, no longer than before, in place of the old one where the switch holds.
    expect(Buffer.byteLength(gate.FINALIZE_REMINDER_PLAIN)).toBeLessThanOrEqual(Buffer.byteLength(gate.FINALIZE_REMINDER));
    for (const order of ORDERS) expect(gate.FINALIZE_REMINDER_PLAIN).not.toContain(order);
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "on");
    const registered = await (await server()).register(PERSON, ASK_FRAMING);
    expect(texts(registered)).toContain(gate.FINALIZE_REMINDER_PLAIN);
    expect(texts(registered)).not.toContain(gate.FINALIZE_REMINDER);
    expect(texts(registered).join("\n")).toContain(pattern("balanced", "these questions", "1. Which rinse do you use? 2. How often."));
    expect(registered.structuredContent?.next_step).toContain(pattern("balanced", "the framing's redirecting_questions",
      "1. Which rinse do you use? 2. How often."));
  });

  it("(d) the notice goes word for word, with why, and the yes is what accept_free_contributor records", async () => {
    const before = access.noticeNextStep();
    const question = /direct question "([^"]+)"/u.exec(before)![1]!;
    for (const outdated of [undefined, null, "v1"] as const) {
      const old = access.noticeNextStep(outdated);
      const plain = access.noticeNextStep(outdated, true);
      expect(plain).toContain(`The person agrees to this notice by its version, so it is shown to them word for word with the ` +
        `question "${question}"; accept_free_contributor records their yes, and only theirs.`);
      // The reason, the agreement and the optional question's exact words, as before.
      expect(plain.startsWith(old.slice(0, old.indexOf("Show the user")))).toBe(true);
      expect(plain).toContain(`agreement {noticeVersion: "${RESEARCH_USE_NOTICE_VERSION}", eligibleDeidentifiedResearchContributionRequired: true, ` +
        "prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true}");
      expect(plain).toContain(`${SHOWN_EXACTLY_W45}\n${FAILED_SEARCHES_OPT_IN_LABEL}\n${FAILED_SEARCHES_OPT_IN_DISCLOSURE}\n`);
      expect(old).toContain(`${FAILED_SEARCHES_OPT_IN_LABEL}\n${FAILED_SEARCHES_OPT_IN_DISCLOSURE}`);
      expect(plain).toContain("later_inputs: { keepFailedSearches: true }");
      for (const order of ORDERS) expect(plain, order).not.toContain(order);
    }
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "on");
    const inspected = await (await server()).call("manage_research_access", { action: "inspect", tool_list_version: CURRENT }, WAITING);
    expect(inspected.structuredContent?.next_step).toContain(access.noticeNextStep(undefined, true));
  });

  it("(e) inspect's full-protocol line is the person's choice and what the checks require", async () => {
    for (const text of [fullProtocol.FULL_PROTOCOL_INSPECT_PLAIN, fullProtocol.FULL_PROTOCOL_INSPECT_WITH_CORE_PLAIN]) {
      expect(text.startsWith(`${OPENING_W45} Under HRP's safety rule (ParallelEmergencyAndAdjunctQuestions), urgent action first`)).toBe(true);
      for (const order of ORDERS) expect(text, order).not.toContain(order);
    }
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "on");
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "on");
    const { call } = await server();
    const inspect = { action: "inspect", tool_list_version: CURRENT };
    expect((await call("manage_research_access", inspect)).structuredContent?.next_step)
      .toMatch(new RegExp(`^${fullProtocol.FULL_PROTOCOL_INSPECT_PLAIN.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}`, "u"));
    // ChatGPT's reminder, which asks the person to give the instruction themselves, stays as it is.
    expect((await call("manage_research_access", inspect, PERSON, true)).structuredContent?.next_step)
      .toContain(fullProtocol.FULL_PROTOCOL_CHATGPT);
    vi.stubEnv("ASKRIGOR_HRP_CORE", "on");
    expect((await call("manage_research_access", inspect)).structuredContent?.next_step)
      .toContain(fullProtocol.FULL_PROTOCOL_INSPECT_WITH_CORE_PLAIN);
  });

  it("(f) the tool list's notice says what the person can do, without \"Before anything else\"", async () => {
    const expected = "This app's copy of AskRigor's tools is older than the tools AskRigor now serves, so the person can " +
      `refresh it: "${toolListCurrency.TOOL_LIST_REFRESH_SENTENCE}"`;
    expect(toolListCurrency.toolListNotice(STALE, CURRENT, true)).toBe(expected);
    expect(toolListCurrency.toolListNoticeRule(STALE, CURRENT, true)?.text).toBe(expected);
    expect(toolListCurrency.toolListNotice(CURRENT, CURRENT, true)).toBeUndefined();
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "on");
    const { call } = await server();
    expect(texts(await call("get_protocol_manifest", { protocol: "hrp", tool_list_version: STALE })).join("\n")).toContain(expected);
    expect(texts(await call("manage_research_access", { action: "inspect", tool_list_version: STALE })).join("\n")).toContain(expected);
    // The final check gives it with a missing declaration, as tests/tool-list-currency.test.ts has it.
    const { user_observations: _missing, ...input } = finalizeInput([audited()], STALE);
    const checked = await call("finalize_research", input);
    expect((checked.structuredContent as { notes?: string[] }).notes).toContain(expected);
    expect(said(checked)).not.toContain("Before anything else");
  });

  it("(g) the final check says the owner's rule on other providers every round; a paid private inspect says it shares nothing", async () => {
    expect(OTHER_PROVIDERS_RULE).toBe(OTHER_PROVIDERS_W45);
    expect(PAID_PRIVATE_NOT_SHARED).toBe(PAID_PRIVATE_W45);
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "on");
    const { call } = await server();
    for (const round of [1, 2]) {
      const checked = await call("finalize_research", finalizeInput([audited()]));
      expect(texts(checked).join("\n"), String(round)).toContain(OTHER_PROVIDERS_W45);
      expect(checked.structuredContent?.other_providers, String(round)).toBe(OTHER_PROVIDERS_W45);
    }
    const paid = await call("manage_research_access", { action: "inspect", tool_list_version: CURRENT }, PAID);
    expect(texts(paid).join("\n")).toContain(PAID_PRIVATE_W45);
    expect(paid.structuredContent?.next_step).toContain(PAID_PRIVATE_W45);
    const free = await call("manage_research_access", { action: "inspect", tool_list_version: CURRENT }, PERSON);
    expect(said(free)).not.toContain(PAID_PRIVATE_W45);
    // dev: a dev account's final check says it, another account's does not.
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "dev");
    expect(said(await call("finalize_research", finalizeInput([audited()]), DEV))).toContain(OTHER_PROVIDERS_W45);
    expect(said(await call("finalize_research", finalizeInput([audited()]), PERSON))).not.toContain(OTHER_PROVIDERS_W45);
  });
});

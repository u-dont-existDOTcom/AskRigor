import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import {
  InMemoryResearchCallRecordStore, InMemoryResearchContributorAccessStore,
  ResearchContributorAccessService, RESEARCH_USE_NOTICE_VERSION, DEFAULT_ANSWER_PREFERENCES
} from "@askrigor/evidence-repository";
import {
  guidancePart, guidanceField, guidanceText, forTextClients, withoutGuidanceField, withoutDeliveryGuidance,
  resultForClient, withGuidanceInventory, PROTOCOL_PAGE_IN_TEXT, PROTOCOL_PAGE_IN_STRUCTURED_CONTENT
} from "../apps/research-mcp/src/tool-result.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { SAFETY_LIMITS_INSPECT_SENTENCE } from "../apps/research-mcp/src/safety-limits.js";
import { CALL_RECORD_SENTENCE } from "../apps/research-mcp/src/research-contributor-access-tool.js";
import { fullCallLogPayload } from "../apps/research-mcp/src/research-full-call-log.js";
import { SWEEP_ARGUMENTS, sweepFetch } from "./helpers/w140-sweep.js";
import { uncoveredLines, unlistedDirectionPaths } from "./helpers/w142-result-inventory.js";
import { checkDelivery } from "./helpers/w140-delivery.js";
import { withCommunitySkip } from "./helpers/community-skip.js";
import { FROZEN_FIXTURE_SURFACES, frozenSurfaceServer } from "../scripts/freeze-tool-lists.mts";

const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value ?? null));
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const text = (result: CallToolResult) => result.content.flatMap(block => block.type === "text" ? [block.text] : []);
const added = (result: CallToolResult) => result.structuredContent?.ai_guidance as string[] | undefined;
const size = (result: CallToolResult) => bytes(result) - bytes(withoutDeliveryGuidance(result));
const chatGpt = { _meta: { "openai/locale": "en-US" } };

// The exception list contains exact observed residual words with numbers normalized, and a reason for each.
const uncovered = new Map<string, Set<string>>();
async function inventoried(label: string, call: () => Promise<CallToolResult>): Promise<CallToolResult> {
  let observed = false;
  let observedTool: string | undefined;
  const result = await withGuidanceInventory((tool, raw, declared) => {
    observed = true;
    observedTool = tool;
    expect(unlistedDirectionPaths(raw, declared, tool), label + "/" + tool + " unlisted direction fields").toEqual([]);
    for (const line of uncoveredLines(raw, declared)) {
      if (!uncovered.has(line)) uncovered.set(line, new Set());
      uncovered.get(line)!.add(label + "/" + tool);
    }
  }, call);
  // SDK input validation may refuse before entering a result producer, but not a successful call.
  if (!result.isError) expect(observed, `No inventory observation for ${label}`).toBe(true);
  checkDelivery(result, observedTool);
  return result;
}
afterAll(async () => {
  const exceptions = JSON.parse(await readFile(new URL("fixtures/w140-guidance-inventory.json", import.meta.url), "utf8")) as Record<string, string>;
  const missing = [...uncovered].filter(([line]) => !Object.hasOwn(exceptions, line))
    .map(([line, tools]) => ({ line, tools: [...tools] }));
  console.log("W140_UNCOVERED " + JSON.stringify(missing));
  expect(missing, "Text in no structured value and not declared as guidance (review its actual words)").toEqual([]);
  for (const [line, reason] of Object.entries(exceptions)) expect(reason.trim(), line).not.toBe("");
});

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("W140 delivery invariants", () => {
  it("only copies explicitly authored missing directions, not summaries or private source text", async () => {
    const quote = "Synthetic person's words: never do anything again.";
    const first = "Follow the exact receipt.";
    const second = "Use the supplied fields.";
    const third = "Do not send private text.";
    const raw: CallToolResult = {
      content: [guidanceText("Found 10 records. " + first + " " + second, first, second),
        { type: "text", text: quote }],
      structuredContent: { count: 10, next_step: first, signed: "synthetic-signed-bytes" }
    };
    const old = JSON.stringify(raw);
    expect(JSON.stringify(resultForClient("example", raw, true))).toBe(old);
    const run = forTextClients("example", async () => {
      guidancePart(third);
      return { ...raw, content: [...raw.content, { type: "text", text: third }] };
    });
    const result = await run({}, {});
    expect(added(result)).toEqual([second, third]);
    expect(text(result).at(-1)).toBe(JSON.stringify(raw.structuredContent));
    expect(JSON.stringify(withoutGuidanceField(result.structuredContent!))).toBe(JSON.stringify(raw.structuredContent));
    expect(JSON.stringify(added(result))).not.toContain(quote);
    const saved = fullCallLogPayload({}, result, [], { tool: "get_protocol_manifest" });
    expect(saved).not.toContain("ai_guidance");
    expect(saved.split(quote)).toHaveLength(2);
    checkDelivery(result);
  });

  it("keeps canonical raw bytes last and the receipt fields unchanged; covers text-only errors", () => {
    const canonical = "<rule>canonical bytes</rule>\n";
    const direction = "Load the next page.";
    const raw: CallToolResult = {
      content: [guidanceText("Loaded page 1. " + direction, direction)],
      structuredContent: { ok: true, text: canonical, scope_sha256: sha256(canonical), research_receipt: "signed" }
    };
    const result = resultForClient("load_protocol", raw, false);
    expect(text(result).at(-1)).toBe(canonical);
    expect(text(result)[0]).toBe(text(raw)[0] + PROTOCOL_PAGE_IN_TEXT);
    expect(sha256(text(result).at(-1)!)).toBe(result.structuredContent?.scope_sha256);
    expect(JSON.parse(text(result).at(-2)!)).toEqual({ ok: true, scope_sha256: sha256(canonical), research_receipt: "signed" });
    expect(added(result)).toEqual([direction]);
    expect(resultForClient("load_protocol", raw, true)).toEqual({
      ...raw, content: [{ type: "text", text: text(raw)[0] + PROTOCOL_PAGE_IN_STRUCTURED_CONTENT }]
    });
    const error: CallToolResult = { isError: true, content: [guidanceText("Retry with the exact handle.")] };
    expect(resultForClient("example", error, true)).toBe(error);
    const refusal = resultForClient("example", error, false);
    expect(added(refusal)).toBeUndefined();
    expect(refusal.content).toEqual(error.content);
    expect(refusal.isError).toBe(true);
    expect(refusal).toBe(error);
    const structuredError = { ...error, structuredContent: { code: "retry" } };
    const packedError = resultForClient("example", structuredError, false);
    expect(added(packedError)).toBeUndefined();
    expect(packedError.structuredContent).toEqual(structuredError.structuredContent);
    expect(text(packedError)).toEqual([...text(error), JSON.stringify(structuredError.structuredContent)]);
  });

  it("never counts a matching sentence in stored data as a delivered direction", () => {
    const direction = "Read the provenance before trusting the declaration.";
    const raw = { content: [guidanceText(direction)], structuredContent: {
      title: direction, declaration: { reason: direction, details: { quotation: direction }},
      passages: [direction], description: "Earlier text. " + direction + " Later text."
    } };
    expect(added(resultForClient("example", raw, false))).toEqual([direction]);
    const delivered = { ...raw, structuredContent: { ...raw.structuredContent, next_step: direction } };
    expect(added(resultForClient("example", delivered, false))).toBeUndefined();
    const signIn = { ...raw, structuredContent: { connection: { next_step: direction } } };
    expect(added(resultForClient("example", signIn, false))).toBeUndefined();
    const newField = { ...raw, structuredContent: { new_direction: direction } };
    expect(unlistedDirectionPaths(newField, [direction])).toEqual(["new_direction"]);
    expect(unlistedDirectionPaths(signIn, [direction])).toEqual([]);
    const note = { ...raw, structuredContent: { notes: [direction] } };
    expect(unlistedDirectionPaths(note, [direction], "finalize_research")).toEqual([]);
    expect(unlistedDirectionPaths(note, [direction], "fetch_pubmed_record")).toEqual(["notes.*"]);
    expect(added(resultForClient("finalize_research", note, false))).toBeUndefined();
    expect(added(resultForClient("fetch_pubmed_record", note, false))).toEqual([direction]);
    const buried = { ...raw, structuredContent: { notes: [{ passage: direction }] } };
    expect(unlistedDirectionPaths(buried, [direction], "finalize_research")).toEqual(["notes.*.passage"]);
    expect(added(resultForClient("finalize_research", buried, false))).toEqual([direction]);

  });

  it("names an existing value and delivers a complete direction without changing its source text", async () => {
    const run = forTextClients("example", async () => {
      const line = guidanceField("End with this line:", "check_line");
      const half = guidancePart("and give its link.", "Give its link.");
      return { content: [{ type: "text" as const, text: line + " Checked. Read it " + half }],
        structuredContent: { check_line: "Checked." } };
    });
    const result = await run({}, {});
    expect(added(result)).toEqual(["End with this line: `check_line`.", "Give its link."]);
    expect(text(result)[0]).toBe("End with this line: Checked. Read it and give its link.");
    checkDelivery(result);
  });

  it("keeps request-local declarations apart across asynchronous calls", async () => {
    const p1 = Promise.withResolvers<void>();
    const p2 = Promise.withResolvers<void>();
    const handler = forTextClients("example", async (input: { value: string; wait: Promise<void> }) => {
      guidancePart(input.value);
      await input.wait;
      // Both strings are present, but only the one declared for this call is guidance.
      return { content: [{ type: "text", text: "One instruction. Another instruction." }], structuredContent: {} };
    });
    const a = handler({ value: "One instruction.", wait: p1.promise });
    const b = handler({ value: "Another instruction.", wait: p2.promise });
    p2.resolve(); p1.resolve();
    expect(added(await a)).toEqual(["One instruction."]);
    expect(added(await b)).toEqual(["Another instruction."]);
  });

  it("measures every published tool on all four lists, with no outbound provider calls", async () => {
    vi.stubEnv("NCBI_TOOL", "askrigor-w140-fixture");
    vi.stubEnv("NCBI_EMAIL", "test@example.test");
    vi.stubEnv("YOUTUBE_API_KEY", "");
    vi.stubGlobal("fetch", vi.fn(sweepFetch));
    const report: Record<string, Record<string, number>> = {};
    for (const surface of FROZEN_FIXTURE_SURFACES) {
      const server = frozenSurfaceServer(surface);
      const client = new Client({ name: "w140-offline", version: "1" });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      try {
        const { tools } = await client.listTools();
        report[surface] = {};
        for (const tool of tools) {
          const args = SWEEP_ARGUMENTS[tool.name];
          expect(args, `${tool.name} needs an offline sweep fixture`).toBeDefined();
          const result = await inventoried(surface + "/" + tool.name, async () =>
            await client.callTool({ name: tool.name, arguments: args! }) as CallToolResult);
          report[surface]![tool.name] = size(result);
        }
        expect(Object.keys(report[surface]!)).toHaveLength(tools.length);
      } finally {
        await client.close();
        await server.close();
      }
    }
    console.log("W140_TOOL_BYTES " + JSON.stringify(report));
  }, 60_000);

  it("measures a fixture research sequence with settings on and tests the actual inspect directions", async () => {
    const subject = "synthetic-w140-subject";
    const store = new InMemoryResearchContributorAccessStore();
    const service = new ResearchContributorAccessService({
      store, identitySecret: Buffer.alloc(32, 36)
    });
    await service.acceptFreeContributor(subject, {
      noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true,
      paidPrivateAlternativeAcknowledged: true
    });
    const key = service.accountKeyForSubject(subject);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", key);
    vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES", "dev");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-w140-receipt-secret-with-more-than-thirty-two-bytes");
    vi.stubEnv("NCBI_TOOL", "askrigor-w140-fixture");
    vi.stubEnv("NCBI_EMAIL", "test@example.test");
    await service.saveAnswerPreferences(key, null, { ...DEFAULT_ANSWER_PREFERENCES, length: "concise" });
    const body = await readFile(new URL("fixtures/pubmed/efetch-record.xml", import.meta.url), "utf8");
    const search = await readFile(new URL("fixtures/pubmed/esearch-page-1.json", import.meta.url), "utf8");
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => new Response(
      String(input).includes("esearch.fcgi") ? search : body, { status: 200 })));
    const extra = { authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1000) + 600, extra: { subject } } };
    const handlers = new Map<string, (input: Record<string, unknown>, extra?: unknown) => Promise<CallToolResult>>();
    const options: RegisterToolsOptions = {
      mcpSurface: "/mcp/claude", researchAccessRequired: true, researchContributorAccessService: service,
      researchCallRecord: new InMemoryResearchCallRecordStore(), safetyLimits: true,
      relevantInstructions: true, toolListVersion: "0123456789abcdef",
      geminiLinks: { count: async () => 1, disconnect: async () => { throw new Error("not requested"); } },
      findingsLibrary: false
    };
    registerTools({ registerTool: (name: string, _config: unknown, execute: (input: Record<string, unknown>, extra?: unknown) => Promise<CallToolResult>) => {
      handlers.set(name, execute);
    } } as unknown as McpServer, options);
    const calls: [string, Record<string, unknown>][] = [
      ["manage_research_access", { action: "inspect" }],
      ["get_protocol_manifest", { protocol: "hrp" }],
      ["load_protocol", { protocol: "hrp", section: "index" }],
      ["load_protocol", { protocol: "universal", section: "core" }],
      ["manage_research_access", { action: "register_plain_answer", plainAnswer: {
        researchTarget: "Arithmetic example", text: "Two plus two is four.", claims: ["Two plus two is four."] } }],
      ["search_pubmed", { query: "synthetic example", page_size: 2 }],
      ["fetch_pubmed_record", { pmid: "40123456" }],
      ["finalize_research", withCommunitySkip({ receipts: [], community_evidence: "not_relevant", question_about: "other",
        not_relevant_basis: "no_real_world_outcome", not_relevant_reason: "Synthetic arithmetic fixture.",
        treatment_choice: "not_compared", research_target: "Arithmetic example", research_depth: "deep",
        answer_draft: "Two plus two is four.",
        // The synthetic literature fixtures do not check arithmetic; do not claim that they do.
        plain_answer_comparison: [{ claim: "Two plus two is four.", outcome: "not_checked" }],
        commercial_review_applicability: { status: "not_applicable", reason: "Synthetic arithmetic fixture." },
        intervention_identity: { status: "not_applicable", reason: "Synthetic arithmetic fixture." },
        lab_preparation: { status: "not_applicable", reason: "Synthetic arithmetic fixture." },
        full_text_search: { status: "not_needed", reason: "Synthetic arithmetic fixture." },
        key_sources: [], absence_claims: [], scale_results: [], binary_results: [], user_observations: [],
        proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [] })],
    ];
    const report: Array<{ tool: string; bytes: number; guidance: string[] }> = [];
    const receipts: string[] = [];
    let finalStatus: unknown;
    const inspectSizes: Record<string, { before: number; after: number }> = {};
    for (const [tool, args] of calls) {
      const result = await inventoried("sequence/" + tool, () =>
        handlers.get(tool)!(tool === "finalize_research" ? { ...args, receipts } : args, extra));
      if (typeof result.structuredContent?.research_receipt === "string") receipts.push(result.structuredContent.research_receipt);
      if (tool === "finalize_research") {
        finalStatus = result.structuredContent?.status;
        expect(added(result)?.join(" ")).toMatch(/HRP [^,]+, Universal [^,]+, server build /u);
      }
      report.push({ tool, bytes: size(result), guidance: added(result) ?? [] });
      if (tool === "manage_research_access" && args.action === "inspect") {
        inspectSizes.dev = {before:bytes(withoutDeliveryGuidance(result)),after:bytes(result)};
        expect(result.isError).not.toBe(true);
        expect(added(result)?.join(" ")).toContain(SAFETY_LIMITS_INSPECT_SENTENCE);
        expect(added(result)?.join(" ")).toContain(CALL_RECORD_SENTENCE);
        expect(added(result)).toContain("This account is connected to Google Gemini (one link).");
        expect(added(result)?.join(" ")).toContain("If the person asks to disconnect Gemini, call manage_research_access with action disconnect_gemini.");
        expect(added(result)?.some(line => line.includes("This person's saved AskRigor answer preferences."))).toBe(true);
        const ordinary = await handlers.get(tool)!(args, { ...extra, ...chatGpt });
        checkDelivery(ordinary);
        expect(added(ordinary)).toBeUndefined();
        expect(text(ordinary).filter(line => line.startsWith("This person's saved AskRigor answer preferences."))).toHaveLength(1);
      }
    }
    const accept = { noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true as const,
      prohibitedPrivateAndRawContentExcluded: true as const, proposalReviewAndNoAuthorityAcknowledged: true as const,
      paidPrivateAlternativeAcknowledged: true as const };
    for (const mode of ["free", "paid"] as const) {
      const who = "synthetic-w142-" + mode;
      if (mode === "free") await service.acceptFreeContributor(who, accept);
      if (mode === "paid") {
        store.grantPrivateEntitlement({
          entitlementId: "aa9e8409-ff2a-4f75-9e77-ed1b7f7f03c8", accountKey: service.accountKeyForSubject(who),
          status: "ACTIVE", source: "OWNER_GRANTED", externalReferenceSha256: null,
          grantedAt: new Date().toISOString(), expiresAt: null, revokedAt: null,
        });
        await service.activatePaidPrivate(who);
      }
      const inspected = await inventoried("w142/inspect/" + mode, () => handlers.get("manage_research_access")!(
        { action: "inspect" }, { ...extra, authInfo: { ...extra.authInfo, extra: { subject: who } } }));
      expect(inspected.isError).not.toBe(true);
      inspectSizes[mode] = { before: bytes(withoutDeliveryGuidance(inspected)), after: bytes(inspected) };
      const free = "This account uses AskRigor for free: it can run one AskRigor chat at a time. If a step is refused for too many requests, tell the person so.";
      if (mode === "free") {
        expect(inspected.structuredContent?.settings_guidance).toContain(free);
        expect(added(inspected)?.join(" ")).not.toContain(free);
      } else expect(JSON.stringify(inspected)).not.toContain(free);
    }
    console.log("W142_FIRST_INSPECT_BYTES " + JSON.stringify(inspectSizes));
    const blocked = await inventoried("not_ready", () => handlers.get("finalize_research")!({
      ...calls.at(-1)![1], receipts, answer_draft: undefined
    }, extra));
    expect(blocked.structuredContent?.status).toBe("not_ready");
    const repair = blocked.structuredContent?.repair_plan as { guidance: string } | undefined;
    expect(repair?.guidance).toBeTruthy();
    expect(added(blocked)?.join(" ")).not.toContain(repair!.guidance);

    const ask = await inventoried("plan_ask", () => handlers.get("manage_research_access")!({
      action: "plan_research", later_inputs: { researchMenu: {
        research_target: "Arithmetic example", plain_answer_receipt: receipts[0],
        steering_choice: "Which arithmetic convention do you mean?",
        tasks: [{ task: "Read a reference for the convention", kind: "full_text", could_change: "conclusion" }]
      } }
    }, extra));
    expect(ask.structuredContent?.researchMenu).toMatchObject({ next: "ask" });

    vi.stubEnv("ASKRIGOR_FIRST_LOOK", "enabled");
    vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "off");
    registerTools({ registerTool: (name: string, _config: unknown, execute: (input: Record<string, unknown>, extra?: unknown) => Promise<CallToolResult>) => {
      handlers.set(name, execute);
    } } as unknown as McpServer, { ...options, researchPlanner: {
      enabled: true, lane: async () => undefined,
      plan: async () => ({ cached: false, costUsd: 0, milliseconds: 1, planning: { status: "planned", plan: {
        about: "A fixture person's throat pain.", steering_choice: "none", tasks: [], lane: "first_look",
        searches: 1, goOn: false, firstLook: { urgentNow: false, dangerSigns: [
          { sign: "Unable to swallow saliva", how_soon: "now", where: "emergency services" }
        ], questions: [{ question: "When did the pain start?", would_change: "whether it is new" }], sources: [] }
      } } }),
    } });
    const look = await inventoried("first_look", () => handlers.get("manage_research_access")!({
      action: "register_plain_answer", plainAnswer: {
        researchTarget: "Causes of a sore throat", text: "The cause is unclear.", claims: ["The cause is unclear."]
      }, later_inputs: { asked: "My throat hurts. What could be happening?" }
    }, extra));
    expect(look.structuredContent?.research_plan).toMatchObject({ lane: "first_look" });

    console.log("W140_FIXTURE_SEQUENCE " + JSON.stringify({ total: report.reduce((sum, row) => sum + row.bytes, 0),
      finalStatus, receipts: receipts.length, calls: report.map(({ tool, bytes: growth }) => ({ tool, bytes: growth })) }));
    expect(receipts.length, "the registration and research fixture must produce signed receipts").toBeGreaterThanOrEqual(2);
    expect(["ready", "ready_with_limits", "not_ready"]).toContain(finalStatus);
  }, 60_000);
});

it("reports a forgotten sentence by its words, including when appended to a declared one", () => {
  const raw = { content: [{ type: "text" as const, text: "Use the saved field. A forgotten sentence tells the AI to wait." }],
    structuredContent: { field: "Use the saved field." } };
  expect(uncoveredLines(raw, ["Use the saved field."])).toEqual(["A forgotten sentence tells the AI to wait"]);
});

import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, RESEARCH_USE_NOTICE_VERSION,
  type ResearchErrorLogEntry, type ResearchFullCallLogEntry, type ResearchRecordEntry,
  type ResearchRecordStep } from "@askrigor/evidence-repository";
import { fullCallLogPayload } from "../apps/research-mcp/src/research-full-call-log.js";
import { ResearchRecordCapture, RESEARCH_RECORD_WRITE_WARNING, researchRecordGrouping } from
  "../apps/research-mcp/src/research-record-capture.js";
import { RESEARCH_NOTE_GUIDANCE, researchRecordNote, withoutResearchRecordInputs } from
  "../apps/research-mcp/src/research-record-note.js";
import { ResearchErrorLogTransport } from "../apps/research-mcp/src/research-error-log-transport.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { CASE_REVIEW_SCOPE } from "../apps/research-mcp/src/oauth-resource-server.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { researchRecordAttachment } from "../apps/research-mcp/src/atlas/research-record-download.js";
import { reconstructResearchStep, renderResearchRecordStep } from
  "../apps/research-mcp/src/atlas/research-record-reconstruction.js";
import { reconstructResearchRecord } from "../scripts/reconstruct-research-record.mts";
import { finalizeResearch } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueRegistryPaperReceipt, issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";

const accountKey = "a".repeat(64);
const secondAccount = "b".repeat(64);
const signing = "synthetic capture test signing value 2026";
const environment = { ASKRIGOR_FINALIZATION_SIGNING_SECRET: signing,
  ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: "separate synthetic identity key 2026" };
const receivedAt = "2026-12-08T18:00:00.000Z";
const base = { accountKey, receivedAt, route: "/mcp", app: "chatgpt", tool: "search_pubmed", outcome: "answered",
  arguments: { query: "synthetic" }, result: { content: [], structuredContent: {} } };
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const receipt = (kind: "plain_answer" | "literature_search", name: string) =>
  issueResearchReceipt(kind, { target: researchTargetDigest(name), ...(kind === "plain_answer" ? { acct: plainAnswerAccountBinding(signing, accountKey) } : {}) }, { secret: signing, now: () => new Date(receivedAt) });
const registration = (question: string) => ({ ...base, tool: "manage_research_access",
  arguments: { action: "register_plain_answer", plainAnswer: { researchTarget: question } },
  result: { structuredContent: { ok: true, research_receipt: receipt("plain_answer", question) } } });

describe("durable research record capture", () => {
  it("excludes every tool requiring review sign-in on every route, even failed and disconnected", async () => {
    // Derive the required list from the advertised security schemes, not from the recording code's list.
    const tools = RESEARCH_OPERATIONS.filter(op => ((op.mcpConfig as { _meta?: { securitySchemes?: {scopes?: string[]}[] } })
      ._meta?.securitySchemes ?? []).some(scheme => scheme.scopes?.includes(CASE_REVIEW_SCOPE))).map(op => op.name);
    expect(tools).toContain("review_research_contribution");
    expect(tools).toContain("review_evidence_gap_submissions");
    const preference = vi.fn(async () => { throw new Error("Preference unavailable"); });
    const append = vi.fn();
    const noteFailure = vi.fn();
    const record = new ResearchRecordCapture({ preference, append, noteFailure });
    const args = { action: "unknown-private-action", gap_slug: "invented-private-gap", later_inputs: { research_note: "invented-private-note" } };
    const result = { content: [{type:"text",text:"invented-private-error"}], structuredContent: {secret:"invented-private-result"} };
    for (const tool of tools) {
      expect(JSON.parse(fullCallLogPayload(args, result, [], { tool }))).toEqual({arguments:{},result:null});
      for (const route of ["/mcp", "/mcp/lean", "/mcp/claude", "/mcp/gemini"]) {
        for (const outcome of ["answered", "refused", "failed"]) {
          const call = {...base, tool, route, outcome, arguments:args, result };
          for (const replyState of [undefined, "disconnected", "completed_after_disconnect"] as const) {
            expect(await record.finished(call, {}, [], { callId: "71a85853-8fed-4882-97d2-94502a2a43cf", replyState })).toBeUndefined();
          }
        }
      }
    }
    expect(JSON.parse(fullCallLogPayload({action:"list_comments"}, result, [], { tool: "review_evidence_gap_submissions" })))
      .toEqual({arguments:{},result:null});
    expect(preference).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
    expect(noteFailure).not.toHaveBeenCalled();
  });

  it("keeps a public registry cue and signed token under the same account-controlled recording rules", async () => {
    const token = issueRegistryPaperReceipt("pubmed_record", { pmid: "12349999" },
      { family: "Vale", more: true, year: "2024" }, { secret: signing, now: () => new Date(receivedAt) });
    const cue = { source: "12349999", name: "Synthetic paper", family: "Vale", more_authors: true, year: "2024" };
    const call = { ...base, tool: "finalize_research", arguments: { receipts: [token] },
      result: { content: [], structuredContent: { reading_summary: { bylines: [cue] } } } };
    const entries: ResearchRecordEntry[] = [];
    const record = new ResearchRecordCapture({
      preference: async (key) => key === accountKey,
      append: async (row) => { entries.push(row); return true; }, noteFailure: vi.fn()
    }, { env: environment });
    await record.finished(call, {}, []);
    await record.finished({ ...call, accountKey: secondAccount }, {}, []);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ accountKey, arguments: { receipts: [token] },
      result: { structuredContent: { reading_summary: { bylines: [cue] } } } });
    expect(JSON.parse(fullCallLogPayload(call.arguments, call.result, [], { tool: call.tool })))
      .toMatchObject({ arguments: { receipts: [token] }, result: { structuredContent: { reading_summary: { bylines: [cue] } } } });
  });

  it("keeps ordinary result fields, protects the plain-answer receipt and scrubs credentials and the raw conversation hint from all columns", async () => {
    const entries: ResearchRecordEntry[] = [];
    const store = { preference: async () => true, append: async (row: ResearchRecordEntry) => { entries.push(row); return true; },
      noteFailure: vi.fn() };
    const record = new ResearchRecordCapture(store, { env: environment });
    const subject = "synthetic-sensitive-subject", clientId = "synthetic-sensitive-client", bearer = "synthetic-sensitive-bearer";
    const hint = "synthetic-sensitive-chat";
    const question = [subject, clientId, bearer, hint].join(" ");
    const call = registration(question);
    const large = "complete research text ".repeat(15_000);
    const structuredContent = { ...call.result.structuredContent, text: large };
    const raw = { ...call, result: { _meta: { [subject]: hint }, extension: { value: clientId },
      content: [{ type: "text", text: JSON.stringify(structuredContent) }], structuredContent } };
    const reply = await record.finished(raw, { "openai/session": hint, "openai/subject": "ignored" }, [subject, clientId, bearer]);
    if (!reply || typeof reply === "string") throw new Error("Signed registration did not return a research ID");
    const { message: notice, researchId } = reply;
    expect(notice).toContain("Your research record is on and this step was kept.\n" + RESEARCH_NOTE_GUIDANCE);
    expect(notice).toContain(researchId + " in later_inputs.research_id");
    expect(entries).toHaveLength(1);
    const row = entries[0]!;
    for (const privateValue of [subject, clientId, bearer, hint]) expect(JSON.stringify(row)).not.toContain(privateValue);
    expect(row.grouping?.question).toBe(Array(4).fill("[auth omitted]").join(" "));
    // This fixture gives capture no storage fingerprint key. The signed registration
    // remains usable for live grouping, but neither stored representation keeps it.
    const protectedContent = { ...structuredContent, research_receipt: { omitted: "youtube_input",
      kind: "youtube_receipt", reason: "fingerprint_key_unavailable" },
      research_record_guidance: notice, research_record_id: researchId };
    expect(row.result).toMatchObject({ _meta: { "[auth omitted]": "[auth omitted]" }, extension: { value: "[auth omitted]" },
      structuredContent: protectedContent, content: [{ text: notice }, { text: JSON.stringify(protectedContent) }] });
    expect(JSON.stringify(row)).not.toContain(call.result.structuredContent.research_receipt);
  });

  it("saves scrubbed notes immediately on disconnect and supplies the actual later result under the same call ID", async () => {
    const entries: ResearchRecordEntry[] = [];
    const store = { preference: async () => true, append: async (entry: ResearchRecordEntry) => { entries.push(entry); return true; },
      noteFailure: vi.fn() };
    const record = new ResearchRecordCapture(store);
    const secret = "synthetic-secret-only";
    const call = { ...base, arguments: { later_inputs: { research_note: "Check " + secret } },
      result: { structuredContent: { text: secret }, content: [] } };
    const callId = "71a85853-8fed-4882-97d2-94502a2a43cf";
    for (const replyState of ["disconnected", "completed_after_disconnect"] as const) {
      expect(await record.finished(call, {}, [secret], { callId, replyState })).toBeUndefined();
    }
    expect(entries).toHaveLength(2);
    for (const entry of entries) expect(entry).toMatchObject({ callId, arguments: { later_inputs: { research_note: "Check [auth omitted]" } } });
    expect(entries[0]).toMatchObject({ outcome: "interrupted", result: null, grouping: { replyState: "disconnected" } });
    expect(entries[1]).toMatchObject({ outcome: "answered", grouping: { replyState: "completed_after_disconnect" } });
    expect(entries[1]?.result).toEqual({ structuredContent: { text: "[auth omitted]" }, content: [] });
    expect(JSON.stringify(entries)).not.toContain(secret);
  });

  it("counts a failed disconnected save with its original call ID", async () => {
    const noteFailure = vi.fn();
    const record = new ResearchRecordCapture({ preference: async () => true,
      append: async () => { throw new Error("write failed"); }, noteFailure });
    const callId = "f00f04c9-a0b2-4d45-ac81-cf6c024854c5";
    await record.finished({ ...base, result: null }, {}, [], { callId, replyState: "disconnected" });
    expect(noteFailure).toHaveBeenCalledWith(accountKey, false, receivedAt, callId, false, false);
    await record.finished(base, {}, [], { callId, replyState: "completed_after_disconnect" });
    expect(noteFailure).toHaveBeenLastCalledWith(accountKey, false, receivedAt, callId, false, true);
  });

  it("keeps a note in the scrubbed arguments of every enabled standard call, with guidance in its saved result", async () => {
    const entries: ResearchRecordEntry[] = [];
    const record = new ResearchRecordCapture({ preference: async () => true,
      append: async entry => { entries.push(entry); return true; }, noteFailure: vi.fn() });
    const note = "The result qualifies my last claim. Read methods next to check allocation. https://example.org says allocation was masked.";
    for (const route of ["/mcp", "/mcp/claude", "/mcp/gemini"]) {
      const response = await record.finished({ ...base, route, arguments: { query: "paper", later_inputs: { research_note: note } } }, {}, []);
      const row = entries.at(-1)!;
      expect(researchRecordNote(row.arguments)).toEqual({ note });
      expect(response).toBe(route === "/mcp/gemini" ? "This step was kept in your research record with the AI's note."
        : "This step was kept in your research record.\n" + RESEARCH_NOTE_GUIDANCE);
      expect(row.result).toMatchObject({ content: [{ text: response }], structuredContent: { research_record_guidance: response } });
    }
    expect(await record.finished({ ...base, route: "/mcp/gemini" }, {}, [])).toContain("without an AI note");
    for (const route of ["/mcp", "/mcp/gemini"]) {
      for (const value of [{ mistake: true }, "💡".repeat(8001)]) {
        const response = await record.finished({ ...base, route, arguments: { later_inputs: { research_note: value } } }, {}, []);
        expect(response).toContain(typeof value === "string" ? "8,000 characters" : "complete arguments");
        expect(entries.at(-1)?.arguments).toEqual({ later_inputs: { research_note: value } });
        expect(researchRecordNote(entries.at(-1)?.arguments)).toEqual(typeof value === "string" ?
          { note: value, previewEnd: 16_000 } : { invalid: true });
      }
    }
    const limit = "💡".repeat(8000);
    expect(researchRecordNote({ later_inputs: { research_note: limit } })).toEqual({ note: limit });
  });

  it("records no ordinary account on default, honours its later opt-in, and honours a dev account's saved off", async () => {
    const choices = new Map<string, boolean>();
    const store = { preference: vi.fn(async (key: string, dev: boolean) => choices.get(key) ?? dev),
      append: vi.fn(async () => true), noteFailure: vi.fn() };
    const record = new ResearchRecordCapture(store, { env: { ASKRIGOR_DEV_ACCOUNT_KEYS: secondAccount.slice(0, 12) } });
    await record.finished(base, {}, []);
    expect(store.append).not.toHaveBeenCalled();
    await record.finished({ ...base, accountKey: secondAccount }, {}, []);
    choices.set(accountKey, true);
    choices.set(secondAccount, false);
    await record.finished(base, {}, []);
    await record.finished({ ...base, accountKey: secondAccount }, {}, []);
    expect(store.append).toHaveBeenCalledTimes(2);
  });

  it("reports off on registration and reports a concurrent erase without confirming the step", async () => {
    const append = vi.fn(async () => false);
    const pref = vi.fn(async () => false);
    const record = new ResearchRecordCapture({ preference: pref, append, noteFailure: vi.fn() });
    const start = registration("Synthetic question");
    const geminiStart = { ...base, route: "/mcp/gemini", app: "gemini", tool: "load_protocol",
      result: { structuredContent: { run: "ar-gr1.synthetic" } } };
    for (const input of [start, geminiStart]) {
      expect(await record.finished(input, undefined, [])).toBe("Your research record is off. This step was not kept.");
    }
    expect(await record.finished(base, undefined, [])).toBeUndefined();
    expect(append).not.toHaveBeenCalled();
    pref.mockResolvedValue(true);
    expect(await record.finished(start, undefined, [])).toBe("Your research record is on, but this step was not kept.");
    pref.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await record.finished(start, undefined, [])).toBe("Your research record is off. This step was not kept.");
    expect(await record.finished(base, undefined, [])).toBe("This step was not kept in your research record.");
    pref.mockRejectedValueOnce(new Error("Preference unavailable"));
    expect(await record.finished(start, undefined, [])).toBe("Your research record status is unavailable. " + RESEARCH_RECORD_WRITE_WARNING);
    append.mockRejectedValueOnce(new Error("Commit unavailable"));
    expect(await record.finished(start, undefined, [])).toBe("Your research record is on. " + RESEARCH_RECORD_WRITE_WARNING);
  });

  it("distinguishes simultaneous chats on the same account asking the same question and ignores per-call identifiers", () => {
    const a = { "openai/session": "fixture-chat-a" }, b = { "openai/session": "fixture-chat-b" };
    const start = registration("One identical question");
    const hint = (call: Parameters<typeof researchRecordGrouping>[0], meta: unknown) =>
      researchRecordGrouping(call, meta, environment).conversationDigest;
    expect(hint(start, a)).toBe(hint(base, a));
    expect(hint(start, b)).toBe(hint(base, b));
    expect(hint(start, a)).not.toBe(hint(start, b));
    expect(hint(base, a)).not.toBe(hint({ ...base, accountKey: secondAccount }, a));
    for (const app of ["chatgpt", "claude", "gemini"]) {
      expect(researchRecordGrouping({ ...base, app }, { progressToken: 1, "claudecode/toolUseId": "per-call",
        "openai/subject": "account", conversationId: "undocumented" }, environment)).toEqual({});
    }
    const wrongHints = { "openai/session": "this is not ChatGPT" };
    expect(hint({ ...base, app: "claude" }, wrongHints)).toBeUndefined();
  });

  it("binds a portable ID to this account and registration across chats and dates, independent of the app's hint", async () => {
    const start = registration("First registered question");
    const plain = sha(start.result.structuredContent.research_receipt);
    const entries: ResearchRecordEntry[] = [];
    const record = new ResearchRecordCapture({ preference: async () => true,
      append: async row => { entries.push(row); return true; }, noteFailure: vi.fn() }, { env: environment });
    const reply = await record.finished(start, {}, []);
    if (!reply || typeof reply === "string") throw new Error("Missing portable research ID");
    const { researchId } = reply;
    const original = researchId.split(".")[1]!;
    expect(original).not.toBe(plain);
    expect(entries[0]?.grouping).toMatchObject({ registration: plain, receipts: [plain, original] });
    const duplicate = await record.finished(start, {}, []);
    if (!duplicate || typeof duplicate === "string") throw new Error("Second registration lost its ID");
    const distinct = duplicate.researchId.split(".")[1]!;
    expect(distinct).not.toBe(original);
    expect(entries[1]?.grouping).toMatchObject({ registration: plain, receipts: [plain, distinct] });
    expect(researchRecordGrouping({ ...base, arguments: { later_inputs: { research_id: duplicate.researchId } } },
      undefined, environment).registration).toBe(distinct);
    expect(entries[0]?.result).toMatchObject({ structuredContent: { research_record_id: researchId } });
    const later = { ...base, receivedAt: "2027-02-08T18:00:00Z", arguments: { later_inputs: { research_id: researchId } } };
    const anotherChat = { "openai/session": "different chat" };
    expect(researchRecordGrouping(later, anotherChat, environment)).toMatchObject({ registration: original,
      conversationDigest: expect.any(String) });
    expect(researchRecordGrouping({ ...later, app: "claude" }, {}, environment)).toEqual({ registration: original });
    expect(researchRecordGrouping({ ...later, accountKey: secondAccount }, {}, environment)).toEqual({});
    expect(researchRecordGrouping({ ...later, app: "gemini" }, {}, environment)).toEqual({});
    expect(researchRecordGrouping(later, {}, { ASKRIGOR_FINALIZATION_SIGNING_SECRET: signing + "-new" })).toEqual({});
    for (const bad of [null, 7, {}, "", researchId.slice(0, -1),
        researchId.replace(original, original === "0".repeat(64) ? "1".repeat(64) : "0".repeat(64)),
        researchId.slice(0, -1) + (researchId.endsWith("A") ? "B" : "A")]) {
      const sent = { ...later, arguments: { later_inputs: { research_id: bad } } };
      expect(await record.finished(sent, anotherChat, [])).toContain("This step was kept");
      expect(entries.at(-1)?.grouping).toEqual({ conversationDigest: expect.any(String) });
    }
    const next = registration("Second registered question");
    const secondPlain = next.result.structuredContent.research_receipt;
    const withPriorId = { ...next, arguments: { ...next.arguments, later_inputs: { research_id: researchId } } };
    expect(researchRecordGrouping(withPriorId, {}, environment).registration).toBe(sha(secondPlain));
    const plan = { ...base, tool: "manage_research_access", arguments: { action: "plan_research", later_inputs: {
      research_id: researchId, researchMenu: { plain_answer_receipt: secondPlain } } },
      result: { structuredContent: { ok: true, researchMenu: { target_matches_plain_answer: true } } } };
    expect(researchRecordGrouping(plan, {}, environment).registration).toBe(original);
  });

  it("takes receipt membership from the actual final check and keeps a directly linked save with that check", () => {
    const good = receipt("literature_search", "a synthetic question");
    const args = { receipts: [good, good, "bad-signature"], research_target: "a synthetic question",
      answer_draft: "This is a synthetic answer, with no private content." };
    const checked = finalizeResearch(args, { secret: signing, now: () => new Date(receivedAt) });
    expect(checked.receipts_verified).toBe(1);
    expect(checked.receipts_rejected).toEqual([{ index: 2, reason: "malformed" }]);
    const final = researchRecordGrouping({ ...base, tool: "finalize_research", arguments: args,
      result: { structuredContent: checked } }, undefined, {});
    const historicalIssuer = researchRecordGrouping({ ...base, result: { structuredContent: { research_receipt: good } } },
      undefined, {});
    expect(historicalIssuer).toEqual({ receipts: [sha(good)] });
    expect(final.verifiedReceipts).toEqual(historicalIssuer.receipts);
    expect(final).toMatchObject({ finalized: true, question: args.research_target, verifiedReceipts: [sha(good)] });
    const signedFinal = "rr1~finalization~synthetic";
    const save = researchRecordGrouping({ ...base, tool: "save_research_findings", arguments: { finalization_receipt: signedFinal },
      result: { structuredContent: { status: "saved" } } });
    expect(save).toEqual({ findingsSaved: true, verifiedReceipts: [sha(signedFinal)] });
    expect(researchRecordGrouping({ ...base, arguments: { receipts: [good] },
      result: { content: [{ type: "text", text: "A paper mentioning " + good }] } })).toEqual({});
  });

  it("links signed error receipts even when emitted in text alone, and a checked plan to its plain-answer registration", () => {
    const plain = receipt("plain_answer", "the plan");
    const source = receipt("literature_search", "the plan");
    expect(researchRecordGrouping({ ...base, result: { isError: true, content: [{ type: "text",
      text: "research_receipt: " + source }] } }, undefined, environment).receipts).toEqual([sha(source)]);
    const plan = { ...base, tool: "manage_research_access", arguments: { action: "plan_research",
      later_inputs: { researchMenu: { plain_answer_receipt: plain } } } };
    expect(researchRecordGrouping({ ...plan, result: { structuredContent: { ok: true, researchMenu: { target_matches_plain_answer: true } } } }, undefined, environment).registration)
      .toBe(sha(plain));
    expect(researchRecordGrouping({ ...plan, result: { isError: true } }).registration).toBeUndefined();
  });

  it("groups using one authenticated issued target and never substitutes the chat key, an argument or prose", () => {
    const target = researchTargetDigest("Synthetic target");
    const sign = (value: string, secret = signing) => issueResearchReceipt("youtube_search", { target: value },
      { secret, now: () => new Date(receivedAt) });
    const good = sign(target);
    const output = (research_receipt: string, extra: Record<string, unknown> = {}) => ({
      ...base, tool: "search_youtube", arguments: { research_target: "different", receipts: [good] },
      result: { structuredContent: { research_receipt, ...extra } },
    });
    expect(researchRecordGrouping(output(good), undefined, environment)).toEqual({ targetDigest: target, receipts: [sha(good)] });
    expect(researchRecordGrouping(output(good), { "openai/session": "s" }, environment)).toMatchObject({
      targetDigest: target, conversationDigest: expect.stringMatching(/^[0-9a-f]{64}$/u),
    });
    expect(researchRecordGrouping(output(good), undefined, { ASKRIGOR_YOUTUBE_CONTINUATION_SECRET: signing }).targetDigest).toBe(target);
    for (const key of [undefined, environment.ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL]) {
      expect(researchRecordGrouping(output(good), undefined, { ...environment, ASKRIGOR_FINALIZATION_SIGNING_SECRET: key })).toEqual({ receipts: [sha(good)] });
    }
    const tampered = good.replace(target, "000000000000");
    expect(researchRecordGrouping(output(tampered), undefined, environment)).toEqual({ receipts: [sha(tampered)] });
    expect(researchRecordGrouping(output(sign("not-a-digest")), undefined, environment).targetDigest).toBeUndefined();
    const unrelated = sign(researchTargetDigest("different target"));
    const conflict = { ...output(good), result: { ...output(good).result, content: [{ type: "text", text: "research_receipt: " + unrelated }] } };
    expect(researchRecordGrouping(conflict, undefined, environment).targetDigest).toBeUndefined();
    expect(researchRecordGrouping({ ...output(good), result: { content: [{ type: "text", text: "Page mentions " + good }] } },
      undefined, environment)).toEqual({});
  });

  it("requires the current account's signature on a registration and a successful matching menu on a plan", () => {
    const start = registration("Synthetic target");
    expect(researchRecordGrouping(start, undefined, environment)).toMatchObject({ registration: sha(start.result.structuredContent.research_receipt),
      targetDigest: researchTargetDigest("Synthetic target") });
    expect(researchRecordGrouping({ ...start, accountKey: secondAccount }, undefined, environment))
      .toEqual({ receipts: [sha(start.result.structuredContent.research_receipt)] });
    const plan = { ...base, tool: "manage_research_access", arguments: { action: "plan_research", later_inputs: {
      researchMenu: { plain_answer_receipt: start.result.structuredContent.research_receipt } } },
      result: { structuredContent: { ok: true, researchMenu: { target_matches_plain_answer: true } } } };
    expect(researchRecordGrouping({ ...plan, accountKey: secondAccount }, undefined, environment)).toEqual({});
    expect(researchRecordGrouping({ ...plan, receivedAt: "2026-12-10T20:00:00.000Z" }, undefined, environment)).toEqual({});
    expect(researchRecordGrouping({ ...plan, result: { structuredContent: { ok: true, researchMenu: { target_matches_plain_answer: false } } } },
      undefined, environment)).toEqual({});
  });

  it("uses Gemini's own verified run and excludes one-based refused receipt positions", () => {
    const run = "ar-gr1.synthetic", good = "ar-ge1.good", bad = "ar-ge1.bad";
    const gemini = { ...base, app: "gemini", route: "/mcp/gemini" };
    const start = researchRecordGrouping({ ...gemini, tool: "load_protocol", arguments: { protocol: "hrp", section: "index" },
      result: { structuredContent: { ok: true, index: [], run, gemini_receipt: good } } });
    expect(start).toEqual({ runStart: true, registration: sha(run), receipts: [sha(good)] });
    const laterPage = researchRecordGrouping({ ...gemini, tool: "load_protocol", arguments: { run },
      result: { structuredContent: { ok: true, gemini_receipt: good } } });
    expect(laterPage.runStart).toBeUndefined();
    const final = researchRecordGrouping({ ...gemini, tool: "finalize_research", arguments: { run, receipts: [bad, good, good] },
      result: { structuredContent: { status: "blocked", refused_receipts: [1, 3] } } });
    expect(final).toEqual({ finalized: true, registration: sha(run), verifiedReceipts: [sha(good)] });
    expect(researchRecordGrouping({ ...gemini, arguments: { run }, result: { isError: true } })).toEqual({});
  });

  it("bounds a hanging consent read, journals no content, and reconciles the day's count across restarts", async () => {
    const directory = await mkdtemp(join(tmpdir(), "synthetic-w34-notices-"));
    try {
      const pending = () => new Promise<never>(() => {});
      const unavailable = { preference: pending, append: vi.fn(), noteFailure: pending };
      const broken = new ResearchRecordCapture(unavailable, { deadlineMs: 35, failureDirectory: directory });
      for (const key of [accountKey, secondAccount]) {
        expect(await broken.finished({ ...base, accountKey: key }, {}, [])).toBe(RESEARCH_RECORD_WRITE_WARNING);
      }
      expect(unavailable.append).not.toHaveBeenCalled();
      const notices = await readdir(directory);
      expect(notices).toHaveLength(2);
      for (const name of notices) {
        expect(name).toMatch(/^[a-f0-9]{64}-\d{13}-[a-f0-9-]{36}$/u);
        expect(await readFile(join(directory, name), "utf8")).toBe("");
      }
      const days = new Map<string, number>();
      const recovered = { preference: async () => true, append: async () => true,
        noteFailure: vi.fn(async (key: string, _dev: boolean, when: string) => {
          if (key === accountKey) days.set(when.slice(0, 10), (days.get(when.slice(0, 10)) ?? 0) + 1);
        }) };
      const restarted = new ResearchRecordCapture(recovered, { failureDirectory: directory });
      await restarted.flushFailures();
      await restarted.flushFailures();
      expect(recovered.noteFailure).toHaveBeenCalledTimes(2);
      expect([...days]).toEqual([["2026-12-08", 1]]);
      expect(await readdir(directory)).toEqual([]);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it("replays a declined write as one dated notice, keeping the same event ID and no content", async () => {
    const directory = await mkdtemp(join(tmpdir(), "synthetic-w34-declined-"));
    try {
      const append = vi.fn(async (_entry: ResearchRecordEntry) => false);
      const unavailable = vi.fn(async () => { throw new Error("Notices unavailable"); });
      const capture = new ResearchRecordCapture({ preference: async () => true, append, noteFailure: unavailable },
        { failureDirectory: directory });
      expect(await capture.finished(base, {}, [])).toBe("This step was not kept in your research record.");
      const event = append.mock.calls[0]![0].callId;
      expect(unavailable).toHaveBeenCalledExactlyOnceWith(accountKey, false, receivedAt, event, true, false);
      const name = accountKey + "-" + Date.parse(receivedAt) + "-" + event + ".declined";
      expect(await readdir(directory)).toEqual([name]);
      expect(await readFile(join(directory, name), "utf8")).toBe("");
      const noteFailure = vi.fn(async () => {});
      const recovered = new ResearchRecordCapture({ preference: async () => true, append, noteFailure },
        { failureDirectory: directory });
      await recovered.flushFailures();
      await recovered.flushFailures();
      expect(noteFailure).toHaveBeenCalledExactlyOnceWith(accountKey, false, receivedAt, event, true, false);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it("marks an uncertain write with the same call ID when an insert takes longer than the reply can wait", async () => {
    let commit!: () => void;
    const append = vi.fn((_entry: ResearchRecordEntry) => new Promise<boolean>((resolve) => { commit = () => resolve(true); }));
    const noteFailure = vi.fn(async () => {});
    const record = new ResearchRecordCapture({ preference: async () => true, append, noteFailure }, { deadlineMs: 20 });
    expect(await record.finished(base, {}, [])).toBe(RESEARCH_RECORD_WRITE_WARNING);
    expect(noteFailure).toHaveBeenCalledWith(accountKey, false, receivedAt, append.mock.calls[0]![0].callId, false, false);
    commit();
  });
});

// Owner answer 484b (10 Dec 2026): Gemini's tool list has no later_inputs, so a Gemini note comes as a top-level
// research_note, as owner answer 456 1a published Gemini's other later input. The runtime reads it on every route.
describe("a note sent as a top-level research_note", () => {
  afterEach(() => { vi.restoreAllMocks(); });
  const note = "The trial's masking was described in its methods. Next: its harms table. https://example.org listed two arms.";
  const args = { protocol: "hrp", section: "index" };

  it.each([true, false])("keeps a refused call's note out of both diagnostic logs (recording %s)", async (recording) => {
    const service = new ResearchContributorAccessService({
      store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 37),
    });
    const subject = "synthetic-refusal-test";
    await service.acceptFreeContributor(subject, { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      eligibleDeidentifiedResearchContributionRequired: true, prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true });
    const key = service.accountKeyForSubject(subject);
    expect(await service.setKeepFullCallLog(key, true)).toBe(true);
    const secret = "synthetic-private-token";
    for (const route of ["/mcp", "/mcp/claude", "/mcp/gemini"] as const) {
      const anonymous: ResearchErrorLogEntry[] = [];
      const full: ResearchFullCallLogEntry[] = [];
      const rows: ResearchRecordEntry[] = [];
      const record = new ResearchRecordCapture({ preference: async () => recording,
        append: async row => { rows.push(row); return true; }, noteFailure: vi.fn() });
      const transport = new ResearchErrorLogTransport({ record: async row => { anonymous.push(row); }, sweep: async () => 0 },
        route, service, undefined, { record: async row => { full.push(row); return true; }, sweep: async () => 0 },
        { accountKey: key, scrub: [secret] }, record);
      try {
        await transport.refuse({ jsonrpc: "2.0", id: 1, method: "tools/call", params: {
          name: "search_pubmed", arguments: { query: "synthetic", research_note: note + " " + secret },
        } });
        await vi.waitFor(() => { expect(full).toHaveLength(1); expect(anonymous).toHaveLength(1); });
        expect(full[0]).toMatchObject({ tool: "search_pubmed", route, outcome: "refused" });
        expect(JSON.parse(full[0]!.payload).arguments).toEqual({ query: "synthetic" });
        expect(anonymous[0]).toMatchObject({ tool: "search_pubmed", route, kind: "auth_refused" });
        for (const forbidden of ["research_note", note, secret]) {
          expect(JSON.stringify([anonymous, full])).not.toContain(forbidden);
        }
        expect(rows).toHaveLength(recording ? 1 : 0);
        if (recording) expect(rows[0]).toMatchObject({ tool: "search_pubmed", route, outcome: "refused",
          arguments: { query: "synthetic", research_note: note + " [auth omitted]" } });
      } finally { await transport.close(); }
    }
  });

  async function geminiCall(callArgs: Record<string, unknown>, recording = true) {
    const rows: ResearchRecordEntry[] = [];
    const logged: ResearchErrorLogEntry[] = [];
    const record = new ResearchRecordCapture({ preference: async () => recording,
      append: async (row) => { rows.push(row); return true; }, noteFailure: vi.fn() });
    // A slow call, so the independent error log writes its entry too.
    const transport = new ResearchErrorLogTransport({ record: async (entry) => { logged.push(entry); }, sweep: async () => 0 },
      "/mcp/gemini", undefined, { receivedAt: new Date(receivedAt), started: performance.now() - 10_001 }, undefined,
      { accountKey }, record);
    // What the SDK, and so the tool, receives: observed between the transport's own handling and the server.
    const dispatched: JSONRPCMessage[] = [];
    const start = transport.start.bind(transport);
    transport.start = async () => {
      const dispatch = transport.onmessage;
      transport.onmessage = (message, extra) => { dispatched.push(message); dispatch?.(message, extra); };
      return start();
    };
    vi.restoreAllMocks();
    const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const server = createAskRigorServer("gemini", { mcpSurface: "/mcp/gemini", geminiFinalCheckMode: "on" });
    try {
      await server.connect(transport);
      transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id: 1,
        params: { name: "load_protocol", arguments: callArgs } });
      await vi.waitFor(() => expect(sent).toHaveBeenCalledOnce());
      const reply = sent.mock.calls[0]![0] as { result: { content: Array<{ text?: string }>; structuredContent: Record<string, unknown> } };
      return { rows, logged, dispatched, result: reply.result };
    } finally {
      await server.close();
    }
  }
  const step = (row: ResearchRecordEntry): ResearchRecordStep => ({ id: "1", receivedAt: row.receivedAt, route: row.route,
    app: row.app, tool: row.tool, outcome: row.outcome, arguments: row.arguments, result: row.result, cut: false });
  const withoutNotice = ({ structuredContent, content }: { structuredContent: Record<string, unknown>;
    content: Array<{ text?: string }> }) => {
    const { research_record_guidance: notice, ...fields } = structuredContent;
    return { fields, content: content.filter(({ text }) => text !== notice &&
      !(typeof text === "string" && text.startsWith("{") && text.includes("research_record_guidance"))) };
  };

  it("on Gemini, runs the tool exactly as without it, keeps the step with it, and shows it as a ChatGPT note is shown", async () => {
    const plain = await geminiCall(args);
    const noted = await geminiCall({ ...args, research_note: note });
    expect(plain.result.structuredContent).toMatchObject({ ok: true, protocol: "hrp" });
    expect(withoutNotice(noted.result)).toEqual(withoutNotice(plain.result));
    expect((noted.dispatched[0] as { params: { arguments: unknown } }).params.arguments).toEqual(args);
    await vi.waitFor(() => expect(noted.logged).toHaveLength(1));
    expect(JSON.stringify(noted.logged)).not.toContain("masking");
    expect(plain.result.structuredContent.research_record_guidance)
      .toBe("This step was kept in your research record without an AI note, which this tool does not yet request.");
    const notice = "This step was kept in your research record with the AI's note.";
    expect(noted.result.structuredContent.research_record_guidance).toBe(notice);
    expect(noted.rows).toHaveLength(1);
    const row = noted.rows[0]!;
    expect(row).toMatchObject({ app: "gemini", route: "/mcp/gemini", tool: "load_protocol", arguments: { ...args, research_note: note },
      result: { structuredContent: { research_record_guidance: notice } } });
    expect(researchRecordNote(row.arguments)).toEqual({ note });

    // The record and its download read it exactly as they read ChatGPT's or Claude's later_inputs.research_note.
    const chatGpt = { ...step(row), app: "chatgpt", route: "/mcp", arguments: { ...args, later_inputs: { research_note: note } } };
    const fields = ({ note: shown, notePreviewEnd }: ReturnType<typeof reconstructResearchStep>) =>
      ({ text: shown?.text, notePreviewEnd });
    expect(fields(reconstructResearchStep(step(row)))).toEqual(fields(reconstructResearchStep(chatGpt)));
    expect(renderResearchRecordStep(step(row), 1)).toContain("Note\n    > " + note);
    const parts: string[] = [];
    for await (const part of researchRecordAttachment("all", 1, null, async function* () { yield step(row); })) parts.push(part);
    const rebuilt = reconstructResearchRecord(parts.join(""));
    expect(rebuilt.notes.map(({ text }) => text)).toEqual([note]);
    expect(rebuilt.steps[0]?.arguments).toEqual({ ...args, research_note: note });
  });

  // Owner answer 499a (11 Dec 2026): only Gemini's six literature tools publish research_note.
  it("says which Gemini steps were kept without a note their tool takes", async () => {
    const record = new ResearchRecordCapture({ preference: async () => true, append: async () => true, noteFailure: vi.fn() });
    const gemini = { ...base, route: "/mcp/gemini", app: "gemini" };
    for (const tool of ["search_pubmed", "search_europe_pmc", "acquire_open_full_text", "continue_open_full_text",
      "validate_study_method_audit", "validate_review_method_audit"]) {
      expect(await record.finished({ ...gemini, tool }, {}, [])).toBe("This step was kept in your research record without an AI note.");
    }
    for (const tool of ["fetch_pubmed_record", "load_protocol"]) {
      expect(await record.finished({ ...gemini, tool }, {}, []))
        .toBe("This step was kept in your research record without an AI note, which this tool does not yet request.");
    }
    expect(await record.finished({ ...gemini, tool: "search_youtube" }, {}, []))
      .toBe("Step kept without YouTube results. This tool does not request an AI note.");
  });

  it("keeps a note that is not text in the complete arguments, as for the other apps", async () => {
    const value = { mistake: true };
    const { rows, result, dispatched } = await geminiCall({ ...args, research_note: value });
    expect(result.structuredContent.research_record_guidance)
      .toBe("This step was kept in your research record with the submitted non-text note value in the complete arguments.");
    expect(rows[0]?.arguments).toEqual({ ...args, research_note: value });
    expect(researchRecordNote(rows[0]?.arguments)).toEqual({ invalid: true });
    expect((dispatched[0] as { params: { arguments: unknown } }).params.arguments).toEqual(args);
  });

  it("keeps a note over 8,000 characters whole, with its preview cut on a code-point boundary", async () => {
    const long = "💡".repeat(8_001);
    const { rows, result } = await geminiCall({ ...args, research_note: long });
    expect(result.structuredContent.research_record_guidance).toBe("This step was kept in your research record with the " +
      "complete AI note, shown up to 8,000 characters in the readable download.");
    expect((rows[0]?.arguments as { research_note: string }).research_note).toBe(long);
    expect(researchRecordNote(rows[0]?.arguments)).toEqual({ note: long, previewEnd: 16_000 });
    expect(renderResearchRecordStep(step(rows[0]!), 1)).toContain("[Note cut at 8,000 characters in this preview.");
  });

  it("keeps no note for an account whose record is off, and the tool still runs without it", async () => {
    const { rows, result, dispatched } = await geminiCall({ ...args, research_note: note }, false);
    expect(rows).toEqual([]);
    expect(result.structuredContent).not.toHaveProperty("research_record_guidance");
    expect(result.structuredContent.ok).toBe(true);
    expect((dispatched[0] as { params: { arguments: unknown } }).params.arguments).toEqual(args);
  });

  it("leaves ChatGPT's and Claude's later_inputs notes as they were, and shows later_inputs' note when both are given", async () => {
    expect(researchRecordNote({ later_inputs: { research_note: note } })).toEqual({ note });
    expect(researchRecordNote({ research_note: note })).toEqual({ note });
    expect(researchRecordNote({ research_note: 7, later_inputs: { research_note: note } })).toEqual({ note });
    expect(researchRecordNote({ query: "x", later_inputs: { doi: "10.1000/x" } })).toEqual({});
    expect(withoutResearchRecordInputs({ query: "x", later_inputs: { research_note: note, research_id: "id", doi: "10.1000/x" } }))
      .toEqual({ query: "x", later_inputs: { doi: "10.1000/x" } });
    expect(withoutResearchRecordInputs({ query: "x", later_inputs: { research_note: note } })).toEqual({ query: "x" });
    expect(withoutResearchRecordInputs({ query: "x", research_note: note, later_inputs: { doi: "10.1000/x" } }))
      .toEqual({ query: "x", later_inputs: { doi: "10.1000/x" } });
    expect(withoutResearchRecordInputs({ query: "x", research_note: note, later_inputs: { research_id: "id" } }))
      .toEqual({ query: "x" });
    const unchanged = { query: "x", later_inputs: { doi: "10.1000/x" } };
    expect(withoutResearchRecordInputs(unchanged)).toBe(unchanged);
    const entries: ResearchRecordEntry[] = [];
    const record = new ResearchRecordCapture({ preference: async () => true,
      append: async (entry) => { entries.push(entry); return true; }, noteFailure: vi.fn() });
    for (const route of ["/mcp", "/mcp/claude"]) {
      const response = await record.finished({ ...base, route, arguments: { query: "paper", later_inputs: { research_note: note } } }, {}, []);
      expect(response).toBe("This step was kept in your research record.\n" + RESEARCH_NOTE_GUIDANCE);
      expect(researchRecordNote(entries.at(-1)!.arguments)).toEqual({ note });
    }
  });
});

it.each(["/mcp", "/mcp/gemini"])("keeps the YouTube step and its research link before omitting its result on %s", async route => {
  const append = vi.fn(async (_row: ResearchRecordEntry) => true);
  const record = new ResearchRecordCapture({ preference: async () => true, append, noteFailure: vi.fn() }, { env: environment });
  const call = { ...base, route, tool: "search_youtube", outcome: "refused",
    result: { structuredContent: { research_receipt: receipt("literature_search", "invented violet target"), detail: "invented-violet-wire-only" },
      content: [{ type: "text", text: "invented-violet-wire-only" }] },
    arguments: { later_inputs: { research_note: "I should check the comparison." } } };
  const notice = await record.finished(call, {}, [], { callId: "invented-violet-step", errorCode: "synthetic_error" });
  const row = append.mock.calls[0]![0];
  expect(row.arguments).toEqual(call.arguments);
  expect(row.grouping).toEqual(researchRecordGrouping(call, {}, environment));
  expect(row.grouping?.receipts).toHaveLength(1);
  expect(row.result).toEqual({ omitted: "youtube_result", error_code: "synthetic_error" });
  expect(notice).toContain("YouTube");
  expect(notice).not.toContain("what it said");
});

it("omits both dossier declaration locations from the full call log and the research record", async () => {
  const entries: ResearchRecordEntry[] = [];
  const capture = new ResearchRecordCapture({ preference: async () => true,
    append: async entry => { entries.push(entry); return true; }, noteFailure: vi.fn() }, { env: environment });
  const research_dossier = { findings: [
    { id: "first", youtube_use: ["details", "claim"] },
    { id: "second", youtube_use: "none" },
    { id: "third", youtube_use: { malformed: "fixture-private" } },
  ] };
  const args = { research_dossier, later_inputs: { research_dossier }, answer_draft: "An ordinary answer" };
  const clean = { findings: [{ id: "first" }, { id: "second" }, { id: "third" }] };
  const expected = { ...args, research_dossier: clean, later_inputs: { research_dossier: clean } };
  const call = { ...base, tool: "finalize_research", arguments: args };
  const log = fullCallLogPayload(args, call.result, [], call);
  expect(JSON.parse(log).arguments).toEqual(expected);
  await capture.finished(call, {}, []);
  expect(entries).toHaveLength(1);
  expect(entries[0]!.arguments).toEqual(expected);
  expect(JSON.stringify(entries)).not.toContain("fixture-private");
  expect(args.research_dossier.findings[0]!.youtube_use).toEqual(["details", "claim"]);
});

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { protocolTextPage } from "@askrigor/protocol";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResearchRecordEntry } from "@askrigor/evidence-repository";
import { ResearchErrorLogTransport } from "../apps/research-mcp/src/research-error-log-transport.js";
import { ResearchRecordCapture } from "../apps/research-mcp/src/research-record-capture.js";
import { researchRecordMessage } from "../apps/research-mcp/src/research-record-note.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { PROTOCOL_PAGE_IN_TEXT, resultForClient, withoutGuidanceField } from "../apps/research-mcp/src/tool-result.js";

// Review of #654 at 55ad8dec, point 1: a page's or HRP core's exact bytes stay the last text block when the research
// record adds its notice, as the result's own text says; the JSON copy before them is refreshed.

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const pageBytes = "<Rule name=\"Synthetic\">\n  Exact canonical bytes of a synthetic page, ending without a newline.\n</Rule>";
const coreBytes = "<Core>\n  Exact canonical bytes of a synthetic HRP core.\n</Core>";
const page: CallToolResult = {
  content: [{ type: "text", text: "HRP core, page 1 of 1." }],
  structuredContent: { ok: true, protocol: "hrp", section: "core", page: 1, text: pageBytes, scope_sha256: sha(pageBytes) },
};
const registration: CallToolResult = {
  content: [{ type: "text", text: "Plain answer registered. HRP's core follows as the last text block, unchanged." }],
  structuredContent: { ok: true, research_receipt: "synthetic-receipt",
    hrp_core: { version: "20.6.55", sha256: sha(coreBytes), text: coreBytes }, next_step: "plan_research" },
};
const textOf = (result: Record<string, unknown>) =>
  (result.content as Array<{ type: string; text?: string }>).map((block) => block.text);

function expectBytesLast(result: Record<string, unknown>, bytes: string, notice: string, copyOf: (s: Record<string, unknown>) => string) {
  const texts = textOf(result);
  const structured = result.structuredContent as Record<string, unknown>;
  expect(texts.at(-1)).toBe(bytes);
  expect(texts.at(-2)).toBe(copyOf(withoutGuidanceField(structured)));
  expect(texts.at(-3)).toBe(notice);
  expect(texts.filter((text) => text === notice)).toHaveLength(1);
  expect(structured.research_record_guidance).toBe(notice);
}

const pageCopy = (structured: Record<string, unknown>) => { const { text: _text, ...fields } = structured; return JSON.stringify(fields); };
const coreCopy = (structured: Record<string, unknown>) => {
  const { text: _text, ...core } = structured.hrp_core as Record<string, unknown>;
  return JSON.stringify({ ...structured, hrp_core: core });
};

describe("research record notice and exact bytes", () => {
  it("keeps a protocol page's bytes last for a client that reads text", () => {
    const sent = resultForClient("load_protocol", page, false);
    expect(textOf(sent)[0]?.endsWith(PROTOCOL_PAGE_IN_TEXT)).toBe(true);
    const notice = "This step was kept in your research record.";
    const result = researchRecordMessage(sent, notice);
    expectBytesLast(result, pageBytes, notice, pageCopy);
    expect(JSON.parse(textOf(result).at(-2)!)).toMatchObject({ research_record_guidance: notice, scope_sha256: sha(pageBytes) });
    expect(sha(textOf(result).at(-1)!)).toBe((page.structuredContent as { scope_sha256: string }).scope_sha256);
    expect(textOf(result)[0]).toBe(textOf(sent)[0]);
  });

  it("keeps HRP's core last on a registration that carries it, with the research ID in the refreshed copy", () => {
    const notice = { message: "Your research record is on and this step was kept.", researchId: "synthetic-research-id" };
    const result = researchRecordMessage(resultForClient("manage_research_access", registration, false), notice);
    expectBytesLast(result, coreBytes, notice.message, coreCopy);
    expect(JSON.parse(textOf(result).at(-2)!)).toMatchObject({ research_record_id: notice.researchId,
      hrp_core: { sha256: sha(coreBytes) } });
    expect(JSON.parse(textOf(result).at(-2)!).hrp_core).not.toHaveProperty("text");
  });

  it("leaves ChatGPT's results and results without exact bytes as before: notice last, any JSON mirror after it", () => {
    const notice = "This step was kept in your research record.";
    const chatGpt = researchRecordMessage(resultForClient("load_protocol", page, true), notice);
    expect(textOf(chatGpt).at(-1)).toBe(notice);
    expect(textOf(chatGpt)).not.toContain(pageBytes);
    const plain: CallToolResult = { content: [{ type: "text", text: "Found 2 records." }], structuredContent: { ok: true, count: 2 } };
    const mirrored = researchRecordMessage(resultForClient("search_pubmed", plain, false), notice);
    expect(textOf(mirrored)).toEqual(["Found 2 records.", notice,
      JSON.stringify({ ok: true, count: 2, research_record_guidance: notice })]);
  });

  it("does not move a last block that only resembles the bytes", () => {
    const notice = "This step was kept in your research record.";
    const sent = resultForClient("load_protocol", page, false);
    const altered = { ...sent, content: [...sent.content.slice(0, -2), { type: "text", text: "{}" }, sent.content.at(-1)!] };
    expect(textOf(researchRecordMessage(altered, notice)).at(-1)).toBe(notice);
  });
});

describe("through ResearchErrorLogTransport with the record on", () => {
  afterEach(() => vi.restoreAllMocks());

  for (const route of ["/mcp/claude", "/mcp/gemini"] as const) {
    for (const [tool, args, built, bytes, copyOf] of [
      ["load_protocol", { protocol: "hrp", section: "core" }, page, pageBytes, pageCopy],
      ["manage_research_access", { action: "register_plain_answer" }, registration, coreBytes, coreCopy],
    ] as const) {
      // Gemini does not publish manage_research_access. This injected shape exercises only the formatter.
      const synthetic = route === "/mcp/gemini" && tool === "manage_research_access" ? " (synthetic registration)" : "";
      it(`keeps the exact bytes last on ${route} for ${tool}${synthetic}`, async () => {
        const rows: ResearchRecordEntry[] = [];
        const record = new ResearchRecordCapture({ preference: async () => true,
          append: async (row: ResearchRecordEntry) => { rows.push(row); return true; }, noteFailure: vi.fn() });
        const transport = new ResearchErrorLogTransport(undefined, route, undefined, undefined, undefined,
          { accountKey: "a".repeat(64) }, record);
        const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
        transport.onmessage = () => undefined;
        await transport.start();
        transport.onmessage?.({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: tool, arguments: args } });
        await transport.send({ jsonrpc: "2.0", id: 7, result: resultForClient(tool, built, false) });
        expect(sent).toHaveBeenCalledOnce();
        const result = (sent.mock.calls[0]![0] as { result: Record<string, unknown> }).result;
        const notice = (result.structuredContent as { research_record_guidance?: unknown }).research_record_guidance;
        expect(typeof notice).toBe("string");
        expectBytesLast(result, bytes, notice as string, copyOf);
        expect(rows).toHaveLength(1);
        expectBytesLast(rows[0]!.result as Record<string, unknown>, bytes, notice as string, copyOf);
        await transport.close();
      });
    }
  }

  it("records the canonical page returned by Gemini's registered load_protocol tool", async () => {
    const rows: ResearchRecordEntry[] = [];
    const record = new ResearchRecordCapture({ preference: async () => true,
      append: async (row) => { rows.push(row); return true; }, noteFailure: vi.fn() });
    const transport = new ResearchErrorLogTransport(undefined, "/mcp/gemini", undefined, undefined, undefined,
      { accountKey: "a".repeat(64) }, record);
    const server = createAskRigorServer("gemini", { geminiFinalCheckMode: "on" });
    const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const args = { protocol: "hrp", page: 2 };
    const bytes = await readFile(new URL("../protocols/HRP_Full.xml", import.meta.url));
    const page = protocolTextPage(bytes, args.page);
    try {
      await server.connect(transport);
      transport.onmessage?.({ jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "load_protocol", arguments: args } });
      await vi.waitFor(() => expect(sent).toHaveBeenCalledOnce());
      expect(rows).toHaveLength(1);
      expect((rows[0]!.result as Record<string, unknown>).structuredContent).not.toHaveProperty("ai_guidance");
      expect(rows[0]).toMatchObject({ app: "gemini", tool: "load_protocol", outcome: "answered", arguments: args });
      const reply = (sent.mock.calls[0]![0] as { result: Record<string, unknown> }).result;
      const notice = "This step was kept in your research record without an AI note, which this tool does not yet request.";
      for (const result of [reply, rows[0]!.result as Record<string, unknown>]) {
        expect(result.structuredContent).toMatchObject({ ok: true, page: args.page, scope_sha256: page.scope_sha256 });
        expectBytesLast(result, page.text, notice, pageCopy);
      }
    } finally { await server.close(); }
  });
});

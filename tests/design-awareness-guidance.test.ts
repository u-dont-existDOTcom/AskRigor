import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { loadProtocolSectionSnapshot, protocolTextPage } from "@askrigor/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";

import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { PROTOCOL_PAGE_IN_STRUCTURED_CONTENT } from "../apps/research-mcp/src/tool-result.js";
import { builtContent, CLAUDE_APP_RESULT_CHARACTERS, CLAUDE_CODE_INLINE_CHARACTERS, clientViewBytes }
  from "./helpers/text-payload.js";

const DESIGN = "StudyDesignCapabilityMatrix";
const INTRO = "AskRigor study design note (not part of HRP's text).";
const SECRET = "synthetic-design-guidance-tests-only";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const summary = (r: CallToolResult) => r.content[0]?.type === "text" ? r.content[0].text : "";

afterEach(() => vi.unstubAllEnvs());

function loader() {
  type Handler = (args: unknown, extra?: unknown) => Promise<CallToolResult>;
  let load!: Handler;
  registerTools({ registerTool(name: string, _config: unknown, run: Handler) {
    if (name === "load_protocol") load = run;
  } } as unknown as McpServer);
  return load;
}

describe("study claims about what participants noticed or knew", () => {
  it.each(["off", "on"])("reaches the ChatGPT summary before drafting, with plain guidance %s", async (mode) => {
    vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", mode);
    const server = createAskRigorServer();
    const client = new Client({ name: "design-test", version: "1" });
    const [fromClient, fromServer] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(fromServer);
      await client.connect(fromClient);
      const response = await client.callTool({
        name: "load_protocol", arguments: { protocol: "hrp", section: DESIGN }, _meta: { "openai/locale": "fr" },
      }) as CallToolResult;
      const line = summary(response);
      expect(response.content).toHaveLength(1);
      expect(line).toContain(INTRO + " When a claim depends on what participants noticed or knew, the design " +
        "can show what was checked and what remains unknown. Hiding the purpose of a study does not show whether " +
        "participants noticed the exposure. A conspicuous cue makes recognition likely without measuring it. " +
        "An unclear cue leaves recognition open. A claim that awareness " +
        "explains or changes an exposure's effect needs evidence that the effect exists, from a comparison that " +
        "holds other conditions constant, in the same study or another.");
      expect(line.endsWith(PROTOCOL_PAGE_IN_STRUCTURED_CONTENT)).toBe(true);

      const { text, sections, manifest } = await loadProtocolSectionSnapshot("hrp");
      const s = sections.find(({ name }) => name === DESIGN)!;
      const body = Buffer.from(text).subarray(s.byte_start, s.byte_end_exclusive);
      expect(response.structuredContent).toEqual({
        ok: true, protocol: "hrp", manifest, scope: "section", section: DESIGN, page: 1, page_count: 1,
        complete: true, byte_start: s.byte_start, byte_end_exclusive: s.byte_end_exclusive, scope_bytes: body.length,
        scope_sha256: s.sha256, text: body.toString(),
      });
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("keeps a split section's aid on the page containing its conclusion, preserving core receipts and ranges", async () => {
    vi.stubEnv("ASKRIGOR_HRP_CORE", "on");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const load = loader();
    const section = ["core", DESIGN, DESIGN].join(", ");
    const { text, sections, manifest } = await loadProtocolSectionSnapshot("hrp");
    const selected = [...sections.filter((s) => s.core), sections.find((s) => s.name === DESIGN)!];
    const full = selected.map((s) => Buffer.from(text).subarray(s.byte_start, s.byte_end_exclusive).toString()).join("\n\n");
    const record = vi.fn();
    const results: CallToolResult[] = [];
    for (const page of [1, 2]) {
      results.push(await load({ protocol: "hrp", section, page }, { geminiProtocolPage: record }));
    }
    const [first, last] = results;
    expect(summary(first!)).not.toContain(INTRO);
    expect(summary(last!).split(INTRO)).toHaveLength(2);
    expect(record).toHaveBeenCalledTimes(2);
    const ranges: number[][] = [];
    for (const [i, result] of results.entries()) {
      const page = protocolTextPage(Buffer.from(full), i + 1);
      expect(result.structuredContent).toEqual({
        ok: true, protocol: "hrp", manifest, scope: "section", section, page: i + 1, page_count: 2,
        complete: i === 1, ...(i === 0 ? { next_page: 2 } : {}), scope_bytes: Buffer.byteLength(full),
        scope_sha256: digest(full), text: page.text,
      });
      const recorded = record.mock.calls[i]![0];
      expect(recorded).toMatchObject({ protocol: "hrp", version: manifest.version, sha256: manifest.sha256 });
      ranges.push(...recorded.ranges);
      const bytes = clientViewBytes(result, "load_protocol");
      expect(bytes.chatGpt).toBeLessThan(60_000);
      expect(bytes.textOnly).toBeLessThanOrEqual(CLAUDE_CODE_INLINE_CHARACTERS);
      expect(bytes.structured).toBeLessThanOrEqual(CLAUDE_CODE_INLINE_CHARACTERS);
      expect(bytes.whole).toBeLessThanOrEqual(CLAUDE_APP_RESULT_CHARACTERS);
    }
    const served = ranges.map(([start, end]) => Buffer.from(text).subarray(start, end).toString()).join("");
    expect(served).toBe(selected.map((s) => Buffer.from(text).subarray(s.byte_start, s.byte_end_exclusive).toString()).join(""));
    const receipt = builtContent(first!, "load_protocol")[1];
    expect(receipt?.type).toBe("text");
    const token = receipt?.type === "text" ? receipt.text.split(" ")[1] : "";
    const core = selected.filter((s) => s.core).map((s) =>
      Buffer.from(text).subarray(s.byte_start, s.byte_end_exclusive).toString()).join("\n\n");
    expect(verifyResearchReceipt(token!, { secret: SECRET })).toMatchObject({
      ok: true, kind: "protocol_core", claims: { hrp: digest(core).slice(0, 16) },
    });
    expect(builtContent(last!, "load_protocol")).toHaveLength(1);
  });

  it("stays quiet on other selectors, full pages, named subrules, errors and Universal", async () => {
    const load = loader();
    for (const section of [undefined, "index", "core", "StudyMethodReliabilityGate", "DesignClaimMatch",
      "FinalSelfCheck, DesignClaimMatch", "StudyDesignCapabilityMatrixExtra", DESIGN + ", missing"]) {
      expect(summary(await load({ protocol: "hrp", section })), section).not.toContain(INTRO);
    }
    expect(summary(await load({ protocol: "hrp", section: DESIGN, page: 2 }))).not.toContain(INTRO);
    expect(summary(await load({ protocol: "universal", section: "core" }))).not.toContain(INTRO);
    expect(summary(await load({ protocol: "universal", section: DESIGN }))).not.toContain(INTRO);
  });
});

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, RESEARCH_USE_NOTICE_VERSION,
  type ResearchFullCallLogEntry, type ResearchRecordEntry } from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ResearchErrorLogTransport } from "../apps/research-mcp/src/research-error-log-transport.js";
import { ResearchRecordCapture } from "../apps/research-mcp/src/research-record-capture.js";

afterEach(() => vi.restoreAllMocks());

describe("follow-up input in the pre-learning rollback image", () => {
  it.each(["/mcp", "/mcp/claude", "/mcp/gemini"] as const)(
    "scrubs both histories, not the dispatched call, on %s", async route => {
      const service = new ResearchContributorAccessService({
        store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 37),
      });
      const subject = "synthetic-rollback-scrub";
      await service.acceptFreeContributor(subject, { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
        eligibleDeidentifiedResearchContributionRequired: true, prohibitedPrivateAndRawContentExcluded: true,
        proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true });
      const key = service.accountKeyForSubject(subject);
      expect(await service.setKeepFullCallLog(key, true)).toBe(true);
      const full: ResearchFullCallLogEntry[] = [];
      const rows: ResearchRecordEntry[] = [];
      const record = new ResearchRecordCapture({ preference: async () => true,
        append: async row => { rows.push(row); return true; }, noteFailure: vi.fn() });
      const transport = new ResearchErrorLogTransport(undefined, route, service, undefined,
        { record: async row => { full.push(row); return true; }, sweep: async () => 0 },
        { accountKey: key }, record);
      const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
      const server = new McpServer({ name: "synthetic-rollback", version: "1.0.0" });
      const observed = vi.fn((args: unknown) => { void args; return { content: [{ type: "text" as const, text: "fixture answer" }] }; });
      // A fixture tool avoids invoking any provider, while exercising real SDK admission/refusal and both history writers.
      server.registerTool("finalize_research", { inputSchema: z.object({ answer_draft: z.string() }).passthrough() }, observed);
      const secret = "invented candidate wording for rollback test";
      const ordinary = { answer_draft: "invented answer", binary_results: [{ follow_up: "12 weeks" }] };
      const cases = [
        { input: { ...ordinary, follow_up: "off", later_inputs: { asked: "ordinary question", follow_up: { candidate: secret },
          learn_from_conversation: secret, later_inputs: { follow_up: secret } } },
          expected: { ...ordinary, later_inputs: { asked: "ordinary question" } }, outcome: "answered" },
        { input: { ...ordinary, answer_draft: null, later_inputs: [{ follow_up: { candidate: secret } }] },
          expected: { ...ordinary, answer_draft: null }, outcome: "refused" },
        { input: { ...ordinary, later_inputs: secret }, expected: ordinary, outcome: "answered" },
        { input: { ...ordinary, later_inputs: JSON.stringify({ asked: "ordinary text-form question",
          follow_up: { candidate: secret }, learn_from_conversation: secret, later_inputs: { follow_up: secret },
          reading: { follow_up: "6 months" } }) },
          expected: { ...ordinary, later_inputs: JSON.stringify({ asked: "ordinary text-form question",
            reading: { follow_up: "6 months" } }) }, outcome: "answered" },
        { input: { ...ordinary, answer_draft: null,
          later_inputs: JSON.stringify({ asked: "ordinary refused question", follow_up: { candidate: secret } }) },
          expected: { ...ordinary, answer_draft: null, later_inputs: JSON.stringify({ asked: "ordinary refused question" }) },
          outcome: "refused" },
        { input: { ...ordinary, later_inputs: ' { "asked": "ordinary unchanged text" } ' },
          expected: { ...ordinary, later_inputs: ' { "asked": "ordinary unchanged text" } ' }, outcome: "answered" },
        { input: { ...ordinary, later_inputs: JSON.stringify([{ follow_up: secret }]) },
          expected: ordinary, outcome: "answered" },
      ];
      try {
        await server.connect(transport);
        for (const [index, entry] of cases.entries()) {
          const id = index + 1;
          const before = structuredClone(entry.input);
          transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id,
            params: { name: "finalize_research", arguments: entry.input } });
          await vi.waitFor(() => {
            expect(sent).toHaveBeenCalledTimes(id);
            expect(full).toHaveLength(id);
            expect(rows).toHaveLength(id);
          });
          expect(entry.input).toEqual(before);
          expect(full[index]).toMatchObject({ outcome: entry.outcome });
          expect(rows[index]).toMatchObject({ outcome: entry.outcome, arguments: entry.expected });
          expect(JSON.parse(full[index]!.payload).arguments).toEqual(entry.expected);
          expect(JSON.stringify([full[index], rows[index]])).not.toContain(secret);
        }
        expect(observed.mock.calls.map(call => call[0]))
          .toEqual(cases.filter(entry => entry.outcome === "answered").map(entry => entry.input));
      } finally {
        await server.close();
      }
    });
});

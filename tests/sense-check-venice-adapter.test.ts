import { describe, expect, it, vi } from "vitest";

import type { ClaudeProvider } from "../apps/research-mcp/src/claude-provider.js";
import { senseCheckVeniceReader } from "../apps/research-mcp/src/sense-check-venice.js";

describe("sense-check provider response boundaries", () => {
  it.each(["first", "second", "repair"] as const)("reads text after a thinking block and records the served model for %s", async (stage) => {
    const model = stage === "first" ? "claude-opus-5-5" : "openai-gpt-62-sol";
    const read = vi.fn<ClaudeProvider["readOnVeniceCredit"]>().mockResolvedValue({ costUsd: 0, message: {
      id: "synthetic-reply", type: "message", role: "assistant", model, stop_reason: "end_turn", stop_sequence: null,
      content: [{ type: "thinking", thinking: "Synthetic non-text block.", signature: "synthetic" },
        { type: "text", text: '{"coverage":"complete","coverageReason":"","findings":[]}', citations: null }],
      usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: null, cache_read_input_tokens: null,
        cache_creation: null, server_tool_use: null, service_tier: null, inference_geo: null },
    } });
    const provider: ClaudeProvider = { enabled: true, readOnVeniceCredit: read, call: vi.fn() };
    const controller = new AbortController();
    const result = await senseCheckVeniceReader(provider)({ stage, system: "Synthetic prompt", input: "{}",
      ownerDev: true, signal: controller.signal });
    expect(result).toMatchObject({ model, provider: "venice", company: stage === "first" ? "anthropic" : "openai",
      text: expect.stringContaining('"coverage":"complete"') });
    expect(read).toHaveBeenCalledOnce();
    expect(read.mock.calls[0]![0]).toMatchObject({ model });
    expect(read.mock.calls[0]![1]).toMatchObject({ operation: `sense_check_${stage}`, ownerDev: true, timeoutMs: 60_000 });
    controller.abort();
    expect(read.mock.calls[0]![1].signal.aborted).toBe(true);
    expect(provider.call).not.toHaveBeenCalled();
  });

  it("leaves a repair unavailable when the credit route refuses it, without direct fallback", async () => {
    const provider: ClaudeProvider = { enabled: true, call: vi.fn(),
      readOnVeniceCredit: vi.fn<ClaudeProvider["readOnVeniceCredit"]>().mockResolvedValue({ bypass: "budget" }) };
    expect(await senseCheckVeniceReader(provider)({ stage: "repair", system: "Synthetic prompt", input: "{}",
      ownerDev: true, signal: new AbortController().signal })).toEqual({ stop: "daily_credit" });
    expect(provider.call).not.toHaveBeenCalled();
  });
});

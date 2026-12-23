import { expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { claudeReplyStatus, dispatchPaidChain, openAiReplyStatus, type PaidReplyStatus } from "../apps/research-mcp/src/paid-model-chain.js";
import { SERVER_PRICE_CEILING, type PaidModel } from "../apps/research-mcp/src/paid-model-policy.js";
const model = (provider: PaidModel["provider"]): PaidModel => ({ id: provider + "-fixture", provider,
  names: [provider], effort: "high", scores: { high: 10 }, prices: SERVER_PRICE_CEILING, maxInputTokens: 10_000 });
const chain = { claudes: [model("anthropic")], openai: model("openai"), ceiling: SERVER_PRICE_CEILING };
const enabled = { ASKRIGOR_PAID_OPENAI_FALLBACK: "on" };
it("only the provider's explicit stop reason/refusal field triggers a refusal", () => {
  const msg = (stop_reason: string, text: string) => ({ stop_reason, content: [{ type: "text", text }] }) as unknown as Anthropic.Beta.BetaMessage;
  expect(claudeReplyStatus(msg("end_turn", "Je ne peux pas répondre."))).toBe("answered");
  expect(claudeReplyStatus(msg("max_tokens", "refusal"))).toBe("unreadable");
  expect(claudeReplyStatus(msg("end_turn", ""))).toBe("unreadable");
  expect(claudeReplyStatus(msg("refusal", ""))).toBe("refusal");
  const resp = (status: string, content: unknown[]) => ({ status, output: [{ type: "message", content }] });
  expect(openAiReplyStatus(resp("completed", [{ type: "output_text", text: "Je ne peux pas répondre." }]))).toBe("answered");
  expect(openAiReplyStatus(resp("incomplete", [{ type: "refusal", refusal: "fixture" }]))).toBe("unreadable");
  expect(openAiReplyStatus(resp("completed", [{ type: "refusal", refusal: "fixture" }]))).toBe("refusal");
  expect(openAiReplyStatus(resp("completed", []))).toBe("unreadable");
});
it("never steps down after timeout, error, non-refusal answer, empty or cut-off reply", async () => {
  for (const status of ["timeout", "error", "answered", "unreadable"] as const satisfies readonly PaidReplyStatus[]) {
    const second = vi.fn(async () => ({ status: "answered" as const }));
    expect(await dispatchPaidChain(chain, enabled, async () => ({ status }), second)).toEqual([{ status }]);
    expect(second).not.toHaveBeenCalled();
  }
});
it("dispatches only an admitted separate request after a refusal; rechecks switch", async () => {
  const second = vi.fn(async () => ({ status: "answered" as const }));
  expect(await dispatchPaidChain(chain, {}, async () => ({ status: "refusal" }), second)).toHaveLength(1);
  expect(second).not.toHaveBeenCalled();
  expect(await dispatchPaidChain(chain, enabled, async () => ({ status: "refusal" }), second)).toHaveLength(2);
  expect(second).toHaveBeenCalledOnce();
});

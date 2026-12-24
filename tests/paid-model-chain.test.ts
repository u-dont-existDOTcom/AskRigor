import { expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { claudeReplyStatus, dispatchPaidChain, openAiReplyStatus, type PaidReplyStatus } from "../apps/research-mcp/src/paid-model-chain.js";
import { SERVER_PRICE_CEILING, type PaidModel } from "../apps/research-mcp/src/paid-model-policy.js";
const model = (provider: PaidModel["provider"]): PaidModel => ({ id: provider + "-fixture", provider,
  names: [provider], effort: "high", scores: { high: 10 }, prices: SERVER_PRICE_CEILING, maxInputTokens: 10_000 });
const chain = { claudes: [model("anthropic")], openai: model("openai"), ceiling: SERVER_PRICE_CEILING };
const refusal = { status: "refusal" as const, message: {
  stop_reason: "refusal", usage: { iterations: [{ type: "message", model: "anthropic-fixture" }] },
} as unknown as Anthropic.Beta.BetaMessage };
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
  expect(await dispatchPaidChain(chain, {}, async () => refusal, second)).toHaveLength(1);
  expect(second).not.toHaveBeenCalled();
  expect(await dispatchPaidChain(chain, enabled, async () => refusal, second)).toHaveLength(2);
  expect(second).toHaveBeenCalledOnce();
});

import { chainReservation, runReservedChain } from "../apps/research-mcp/src/paid-model-chain.js";
it("reserves all potential steps, settles only known charges, and never starts a step past the common deadline", async () => {
  let now = 0;
  const settle = vi.fn();
  const reserveSpend = vi.fn((_amount: number) => settle);
  const second = vi.fn(async () => ({ status: "answered" as const, costUsd: 0.04 }));
  const first = vi.fn(async () => ({ status: "answered" as const, costUsd: 0.05 }));
  expect(await runReservedChain(chain, enabled, 100, () => now, { reserveSpend }, first, second)).toMatchObject({ costUsd: 0.05 });
  // Claude: 10k × $12.50/M + 24k × $50/M + 2 × $0.02 = $1.365.
  // OpenAI: 10k × $12.50/M + 8k × $50/M + 2 × $0.02 = $0.565.
  expect(chainReservation(chain)).toBeCloseTo(1.93);
  expect(reserveSpend.mock.calls[0]?.[0]).toBeCloseTo(1.93);
  expect(settle).toHaveBeenCalledExactlyOnceWith(0.05);
  expect(second).not.toHaveBeenCalled();
  expect(await runReservedChain(chain, enabled, 100, () => now, { reserveSpend },
    async () => { now = 100; return { status: "refusal", costUsd: 0.02 }; }, second)).toMatchObject({ status: "timeout", costUsd: 0.02 });
  expect(second).not.toHaveBeenCalled();
});
it.each([1.308, 0.8, 0.2])("counts known Claude charge %s plus only the uncertain OpenAI share", async (firstCost) => {
  const prices = { input: 4, output: 25, cacheWrite: 5, cacheRead: 0.2, search: 0.01 };
  const fixture = { claudes: [{ ...model("anthropic"), maxInputTokens: 25_000 }],
    openai: { ...model("openai"), maxInputTokens: 25_000 }, ceiling: prices };
  // The whole hold is 1.090: Claude 0.745, OpenAI 0.345. Both steps run.
  const settle = vi.fn();
  const reserveSpend = vi.fn((_amount: number) => settle);
  const second = vi.fn(async () => ({ status: "error" as const }));
  const result = await runReservedChain(fixture, enabled, 100, () => 0, { reserveSpend },
    async () => ({ ...refusal, costUsd: firstCost }), second);
  expect(reserveSpend.mock.calls[0]?.[0]).toBeCloseTo(1.09);
  expect(second).toHaveBeenCalledOnce();
  expect(result.costUsd).toBeCloseTo(firstCost + 0.345);
  expect(settle).toHaveBeenCalledOnce();
  expect(settle.mock.calls[0]?.[0]).toBeCloseTo(firstCost + 0.345);
});
it("denies unaffordable reservation before send; uncertain charge keeps only its step’s hold", async () => {
  const send = vi.fn(async () => ({ status: "timeout" as const }));
  expect(await runReservedChain(chain, enabled, 100, () => 0, { reserveSpend: () => undefined }, send, send))
    .toMatchObject({ budgetDenied: true, costUsd: 0 });
  expect(send).not.toHaveBeenCalled();
  const settle = vi.fn();
  expect(await runReservedChain(chain, enabled, 100, () => 0, { reserveSpend: () => settle }, send, send))
    .toMatchObject({ status: "timeout", costUsd: 1.365 });
  expect(settle).toHaveBeenCalledExactlyOnceWith(1.365);
});

import { reserveExistingSpend } from "../apps/research-mcp/src/paid-model-chain.js";
it("the original durable spend count retains an outstanding reservation across restart", () => {
  let disk = 0;
  const start = () => {
    let spent = disk;
    return { turnDay() {}, day: () => "2026-12-23", spent: () => spent,
      setSpent: (amount: number) => { spent = amount; }, persist: () => { disk = spent; return true; }, cap: 1 };
  };
  const first = start();
  expect(reserveExistingSpend(first, 0.75)).toBeTypeOf("function");
  expect(disk).toBe(0.75);
  const restarted = start();
  expect(reserveExistingSpend(restarted, 0.5)).toBeUndefined();
  const settle = reserveExistingSpend(restarted, 0.2)!;
  expect(disk).toBe(0.95);
  settle(0.01);
  expect(disk).toBeCloseTo(0.76);
  settle(0);
  expect(disk).toBeCloseTo(0.76);
});
it("failed durable save admits no send", () => {
  let spent = 0;
  const state = { turnDay() {}, day: () => "2026-12-23", spent: () => spent,
    setSpent: (amount: number) => { spent = amount; }, persist: () => false, cap: 1 };
  expect(reserveExistingSpend(state, 0.2)).toBeUndefined();
  expect(spent).toBe(0);
});

import { providerFiles, readProviderAuth, providerErrorClass } from "../apps/research-mcp/src/paid-model-auth.js";
it("cannot wire swapped or shared provider files (only invented fixture tokens)", () => {
  const anth = "sk-ant-" + "fixture".repeat(4);
  const open = "sk-" + "fixture".repeat(4);
  const read = (file: string) => file === "a" ? anth : open;
  expect(readProviderAuth("anthropic", "a", read) !== undefined).toBe(true);
  expect(readProviderAuth("openai", "o", read) !== undefined).toBe(true);
  expect(readProviderAuth("openai", "a", read) === undefined).toBe(true);
  expect(readProviderAuth("anthropic", "o", read) === undefined).toBe(true);
  expect(providerFiles({ ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "/fixture/a", ASKRIGOR_PAID_OPENAI_KEY_FILE: "/fixture/../fixture/a" }) === undefined).toBe(true);
  expect(providerFiles({ ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "/fixture/a", ASKRIGOR_PAID_OPENAI_KEY_FILE: "/fixture/o" }, () => "/same") === undefined).toBe(true);
  expect(providerFiles({ ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "/fixture/a", ASKRIGOR_PAID_OPENAI_KEY_FILE: "/fixture/o" })?.openai).toBeUndefined();
  expect(providerErrorClass(new AbortController().signal)).toBe("error");
});

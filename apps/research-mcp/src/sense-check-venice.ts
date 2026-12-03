import { claudeProviderFromEnv, type ClaudeProvider } from "./claude-provider.js";
import { senseCheckVeniceEnabled, type SenseCheckReader } from "./sense-check.js";

const FIRST_MODEL = "claude-opus-5-5";
const SECOND_MODEL = "openai-gpt-62-sol";
const FIRST_TIMEOUT_MS = 60_000;
const SECOND_TIMEOUT_MS = 60_000;

export function senseCheckVeniceReader(provider: ClaudeProvider): SenseCheckReader {
  return async ({ stage, system, input, ownerDev, signal }) => {
    const first = stage === "first";
    const timeoutMs = first ? FIRST_TIMEOUT_MS : SECOND_TIMEOUT_MS;
    const reply = await provider.readOnVeniceCredit({
      model: first ? FIRST_MODEL : SECOND_MODEL,
      max_tokens: 8_192,
      system,
      messages: [{ role: "user", content: input }],
      output_config: { effort: "high" },
    }, {
      operation: first ? "sense_check_first" : stage === "second" ? "sense_check_second" : "sense_check_repair",
      ownerDev,
      timeoutMs,
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });
    if ("bypass" in reply) {
      return { stop: reply.bypass === "budget" || reply.bypass === "credit" ? "daily_credit" : "unavailable" };
    }
    const block = reply.message.content.find((entry) => entry.type === "text");
    return reply.message.stop_reason === "end_turn" && block?.type === "text"
      ? { text: block.text, model: reply.message.model, company: first ? "anthropic" : "openai", provider: "venice" }
      : { stop: "unavailable" };
  };
}

export function configuredSenseCheckReader(): SenseCheckReader | undefined {
  if (!senseCheckVeniceEnabled()) return undefined;
  const provider = claudeProviderFromEnv(process.env);
  if (provider.enabled) return senseCheckVeniceReader(provider);
}

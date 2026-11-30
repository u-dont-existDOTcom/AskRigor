import { claudeProviderFromEnv, type ClaudeProvider } from "./claude-provider.js";
import { senseCheckVeniceEnabled, type SenseCheckReader } from "./sense-check.js";

const FIRST_MODEL = "claude-opus-5-5";
const SECOND_MODEL = "openai-gpt-62-sol";
const TIMEOUT_MS = 45_000;

export function senseCheckVeniceReader(provider: ClaudeProvider): SenseCheckReader {
  return async ({ stage, system, input }) => {
    const first = stage === "first";
    const reply = await provider.readOnVeniceCredit({
      model: first ? FIRST_MODEL : SECOND_MODEL,
      max_tokens: 8_192,
      system,
      messages: [{ role: "user", content: input }],
      output_config: { effort: "high" },
    }, {
      operation: first ? "sense_check_first" : "sense_check_second",
      ownerDev: true,
      timeoutMs: TIMEOUT_MS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if ("bypass" in reply) {
      return { stop: reply.bypass === "budget" || reply.bypass === "credit" ? "daily_credit" : "unavailable" };
    }
    const block = reply.message.content[0];
    return reply.message.stop_reason === "end_turn" && block?.type === "text"
      ? { text: block.text } : { stop: "unavailable" };
  };
}

export function configuredSenseCheckReader(): SenseCheckReader | undefined {
  if (!senseCheckVeniceEnabled()) return undefined;
  const provider = claudeProviderFromEnv(process.env);
  if (provider.enabled) return senseCheckVeniceReader(provider);
}

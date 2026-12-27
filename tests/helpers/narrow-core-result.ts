import { vi } from "vitest";
import * as core from "../../apps/research-mcp/src/hrp-core.js";

// The production starting rule now fits beside a 5,000-character target. Give
// just the registration a smaller client window to exercise the same fallback.
export async function narrowRegistration<T>(action: () => Promise<T>): Promise<T> {
  const limit = vi.spyOn(core, "HRP_CORE_RESULT_LIMITS", "get").mockReturnValue({
    ...core.HRP_CORE_RESULT_LIMITS, chatGptBytes: 8_000, structuredCharacters: 6_000,
  });
  try {
    return await action();
  } finally {
    limit.mockRestore();
  }
}

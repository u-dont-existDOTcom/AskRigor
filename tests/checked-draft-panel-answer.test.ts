import { afterEach, describe, expect, it, vi } from "vitest";
import { checkedDraftPanelAnswerEnabled } from "../apps/research-mcp/src/checked-draft-panel-answer.js";
import { checkedDraftPanelAnswerModeFromEnv } from "../apps/research-mcp/src/config.js";
import type { ResearchOperationExtra } from "../apps/research-mcp/src/research-operation.js";

const extra = { _meta: { "openai/test": true } } as ResearchOperationExtra;
const eligible = {
  surface: "/mcp", developmentAccount: true, signIn: { state: "accepted" as const },
  inTrial: true,
};

afterEach(() => vi.unstubAllEnvs());

describe("C's account-window gate", () => {
  it.each(["", "off", "on", "dev", "DEV", " trial", "unknown"])("defaults %j to off", (value) => {
    expect(checkedDraftPanelAnswerModeFromEnv(value)).toBe("off");
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", value);
    expect(checkedDraftPanelAnswerEnabled(eligible, extra)).toBe(false);
  });
  it("admits only an active window for the verified dev ChatGPT route", () => {
    vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", "trial");
    expect(checkedDraftPanelAnswerEnabled(eligible, extra)).toBe(true);
    for (const bad of [
      { developmentAccount: false }, { signIn: undefined }, { signIn: { state: "absent" as const } },
      { inTrial: false },
      { surface: "/mcp/claude" }, { surface: "/mcp/gemini" }, { surface: undefined }, { lean: true },
    ]) expect(checkedDraftPanelAnswerEnabled({ ...eligible, ...bad }, extra)).toBe(false);
    expect(checkedDraftPanelAnswerEnabled(eligible, {} as ResearchOperationExtra)).toBe(false);
    expect(checkedDraftPanelAnswerEnabled(eligible, { ...extra, surface: "action" })).toBe(false);
    expect(checkedDraftPanelAnswerEnabled({ ...eligible, inTrial: false }, {
      ...extra, _meta: { "openai/widgetAvailable": true, "ui/resourceUri": "ui://fake" }
    } as ResearchOperationExtra)).toBe(false);
  });
});

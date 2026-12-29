import { afterEach, describe, expect, it, vi } from "vitest";
import { renderAtlasNotFound } from "../apps/research-mcp/src/atlas/pages.js";
import { recoveryNotice } from "../apps/research-mcp/src/recovery-notice.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { forTextClients } from "../apps/research-mcp/src/tool-result.js";

const setting = "ASKRIGOR_RECOVERY_COPY_DATE";
const date = "2026-12-28T03:00:00Z";
const notice = "AskRigor was restored from a copy made on 2026-12-28 at 03:00:00 UTC. If you deleted something, switched something off or took something back after that copy was made, you need to do it again.";

afterEach(() => vi.unstubAllEnvs());

describe("the recovery copy notice", () => {
  it.each([undefined, "", "2026-02-30T03:00:00Z", "2026-12-28T03:00:00+00:00", "<script>"])(
    "is absent for %s, an unset or invalid date", (value) => {
      vi.stubEnv(setting, value);
      expect(recoveryNotice()).toBeUndefined();
      expect(renderAtlasNotFound()).not.toContain("restored from a copy");
    },
  );

  it.each([undefined, { signInHref: "/", viewer: null }, { signInHref: "/", viewer: { displayName: "Invented" } }])(
    "announces the same copy date on Atlas pages regardless of the reader", (reader) => {
      vi.stubEnv(setting, undefined);
      const baseline = renderAtlasNotFound(reader);
      vi.stubEnv(setting, date);
      const recovered = renderAtlasNotFound(reader);
      expect(recovered).toContain(notice);
      expect(recovered.split(notice)).toHaveLength(2);
      vi.stubEnv(setting, undefined);
      expect(renderAtlasNotFound(reader)).toBe(baseline);
    },
  );

  it("announces on manage_research_access even when the person is not signed in", async () => {
    const operation = RESEARCH_OPERATIONS.find(({ name }) => name === "manage_research_access")!;
    const execute = forTextClients(operation.name, operation.execute);
    vi.stubEnv(setting, undefined);
    const baseline = await execute({ action: "inspect" });
    expect(baseline.content).not.toContainEqual({ type: "text", text: notice });
    vi.stubEnv(setting, date);
    const recovered = await execute({ action: "inspect" });
    expect(recovered.isError).toBe(baseline.isError);
    expect(recovered.content.filter(block => block.type === "text" && block.text === notice)).toHaveLength(1);
    expect(recovered.content.filter(block => block.type !== "text" || block.text !== notice)).toEqual(baseline.content);
  });
});

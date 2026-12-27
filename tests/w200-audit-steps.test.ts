import { afterEach, describe, expect, it, vi } from "vitest";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { AUDIT_STEP_HEADINGS, AUDIT_STEP_INTRO } from "../apps/research-mcp/src/audit-step-text.js";
import { appendAuditStepPage, auditStepSettingFromEnv, auditStepText, noteAuditStepTextEnd,
  withAuditStepsAtTextEnd } from "../apps/research-mcp/src/audit-steps.js";
import { STUDY_METHOD_AUDIT_DOMAINS } from "../apps/research-mcp/src/actions/study-method-audit.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { resultForClient } from "../apps/research-mcp/src/tool-result.js";
import { toolListVersionOf, toolListVersionDescription } from "../apps/research-mcp/src/tool-list-currency.js";
import { frozenSurfaceServer, servedToolList, type FrozenSurface } from "../scripts/freeze-tool-lists.mts";

afterEach(() => vi.unstubAllEnvs());

describe("W200 measurement settings and the actual SDK tools/list", () => {
  it("fails closed and selects only the three specified steps", () => {
    expect(auditStepSettingFromEnv({})).toEqual({ mode: "off", set: "ten" });
    expect(auditStepSettingFromEnv({ ASKRIGOR_AUDIT_STEPS_SET: "three" })).toEqual({ mode: "off", set: "ten" });
    expect(auditStepSettingFromEnv({ ASKRIGOR_AUDIT_STEPS: "form,page" }).mode).toBe("off");
    expect(auditStepSettingFromEnv({ ASKRIGOR_AUDIT_STEPS: "page", ASKRIGOR_AUDIT_STEPS_SET: "other" }).mode).toBe("off");
    expect(auditStepSettingFromEnv({ ASKRIGOR_AUDIT_STEPS: "page" })).toEqual({ mode: "page", set: "ten" });
    expect(auditStepSettingFromEnv({ ASKRIGOR_AUDIT_STEPS: "form", ASKRIGOR_AUDIT_STEPS_SET: "three" }))
      .toEqual({ mode: "form", set: "three" });
    const keys = Object.keys(AUDIT_STEP_HEADINGS);
    expect(keys.every(key => STUDY_METHOD_AUDIT_DOMAINS.some(domain => domain === key))).toBe(true);
    const all = Object.values(AUDIT_STEP_HEADINGS).flat();
    const three = [
      AUDIT_STEP_HEADINGS.denominators_crossover_attrition_and_missing_data[0],
      AUDIT_STEP_HEADINGS.outcomes_measurement_and_selective_reporting[0],
      AUDIT_STEP_HEADINGS.comparator_program_and_competence[0],
    ];
    expect(all).toHaveLength(10);
    expect(auditStepText("ten", "page")).toEqual([AUDIT_STEP_INTRO, ...all].join("\n"));
    expect(auditStepText("three", "page")).toEqual([AUDIT_STEP_INTRO, ...three].join("\n"));
    for (const set of ["ten", "three"] as const) {
      expect(auditStepText(set, "form").split("\n").filter(line => !keys.includes(line)).join("\n"))
        .toBe(auditStepText(set, "page"));
    }
  });

  it.each(["mcp", "claude", "lean", "gemini", "reference", "reference-lean"] as const)(
    "changes only the audit description on %s form, and no list on page", async surface => {
      const make = () => surface === "reference" || surface === "reference-lean"
        ? createAskRigorServer("standard", { plainReferenceCatalog: true, leanCatalog: surface === "reference-lean" })
        : frozenSurfaceServer(surface as FrozenSurface);
      vi.stubEnv("ASKRIGOR_AUDIT_STEPS", undefined);
      vi.stubEnv("ASKRIGOR_AUDIT_STEPS_SET", undefined);
      const before = await servedToolList(make());
      const beforeVersion = await toolListVersionOf(make());
      for (const set of ["ten", "three"] as const) {
        vi.stubEnv("ASKRIGOR_AUDIT_STEPS_SET", set === "three" ? "three" : undefined);
        vi.stubEnv("ASKRIGOR_AUDIT_STEPS", "page");
        expect(await servedToolList(make())).toEqual(before);
        expect(await toolListVersionOf(make())).toBe(beforeVersion);
        vi.stubEnv("ASKRIGOR_AUDIT_STEPS", "form");
        const after = await servedToolList(make());
        const version = await toolListVersionOf(make());
        const expected = surface === "gemini" ? before : before.map(tool =>
          tool.name === "validate_study_method_audit"
            ? { ...tool, description: tool.description + "\n\n" + auditStepText(set, "form") } : tool);
        expect(after).toEqual(expected);
        if (surface === "gemini") expect(version).toBe(beforeVersion);
        else expect(version).not.toBe(beforeVersion);
        console.log("W200 list", surface, set, "before", beforeVersion, "after", version,
          "audit description lengths", before.find(t => t.name === "validate_study_method_audit")?.description?.length,
          after.find(t => t.name === "validate_study_method_audit")?.description?.length);
      }
    });

  it("embeds the derived version in the same three ordinary catalog fields", async () => {
    vi.stubEnv("ASKRIGOR_AUDIT_STEPS", "form");
    const v = await toolListVersionOf(createAskRigorServer());
    const tools = await servedToolList(createAskRigorServer("standard", { toolListVersion: v }));
    for (const tool of tools) {
      const property = tool.inputSchema.properties?.tool_list_version;
      if (["get_protocol_manifest", "manage_research_access", "finalize_research"].includes(tool.name)) {
        expect(property).toMatchObject({ description: toolListVersionDescription(v) });
      } else expect(property).toBeUndefined();
    }
  });
});

function finalPage(source: string): CallToolResult {
  return { content: [{ type: "text", text: "Ordinary direction." }, { type: "text", text: "Publication notice." }],
    structuredContent: { status: "full_text_available", coverage_receipt: { exhausted: true },
      blocks: [{ text: source }], full_text_guidance: "Publication notice." } };
}

describe("W200 page delivery does not change ordinary content", () => {
  it.each(["ten", "three"] as const)("appends %s once to either model view after the notice", set => {
    const original = finalPage("Invented study text.");
    const pack = auditStepText(set, "page");
    const added = appendAuditStepPage("acquire_open_full_text", original, set);
    expect(added.structuredContent).toBe(original.structuredContent);
    expect(added.content).toEqual([...original.content, { type: "text", text: pack }]);
    const claude = resultForClient("acquire_open_full_text", added, false);
    expect(claude.structuredContent?.ai_guidance).toEqual([pack]);
    expect(claude.content.filter(b => b.type === "text" && b.text.includes(pack))).toHaveLength(1);
    expect(claude.content.at(-1)).toEqual({ type: "text", text: JSON.stringify(original.structuredContent) });
    expect(resultForClient("acquire_open_full_text", added, true)).toEqual(added);
  });

  it("drops the whole optional pack rather than displacing even Unicode source text or the notice", () => {
    const original = finalPage("漢".repeat(12_500));
    expect(appendAuditStepPage("continue_open_full_text", original, "ten")).toBe(original);
    const refused = { ...finalPage("Text"), isError: true };
    expect(appendAuditStepPage("continue_open_full_text", refused, "ten")).toBe(refused);
  });

  it("never uses an already exhausted receipt as a transition; concurrent calls stay separate", async () => {
    const original = finalPage("Invented study text.");
    let release: () => void = () => {};
    const wait = new Promise<void>(resolve => { release = resolve; });
    const run = withAuditStepsAtTextEnd("continue_open_full_text", async input => {
      if (input.first) { noteAuditStepTextEnd(false, true); await wait; }
      else noteAuditStepTextEnd(true, true);
      return original;
    }, { mode: "page", set: "three" });
    const first = run({ first: true });
    expect(await run({ first: false })).toBe(original);
    release();
    expect((await first).content.at(-1)).toEqual({ type: "text", text: auditStepText("three", "page") });
    expect(await run({ first: false })).toBe(original);
  });
});

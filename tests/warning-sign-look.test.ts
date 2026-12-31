import { createHash } from "node:crypto";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { advanceCheckRound, readCheckRound, roundBinding, warningSignLookSettledBefore } from "../apps/research-mcp/src/check-rounds.js";
import { GEMINI_RUN_ROUTE } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { laterInputShape } from "../apps/research-mcp/src/later-inputs.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import {
  FINAL_CHECK_BLOCKING_RULES, communitySkipCaveat, finalizeResearch as finalizeResearchUnwrapped, type FinalizeResearchInput,
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import {
  WARNING_SIGN_LOOK_EMERGENCY_NOW, WARNING_SIGN_LOOK_MAX, WARNING_SIGN_LOOK_NONE_NAMED, WARNING_SIGN_LOOK_NOT_READ,
  WARNING_SIGN_LOOK_RULE, WARNING_SIGN_LOOK_STEP, reviewWarningSignLook, warningSignLookHolds, warningSignLookModeFromEnv,
} from "../apps/research-mcp/src/warning-sign-look.js";
import { withSourceReading } from "./helpers/source-reading.js";

// The last look at an answer's own warning signs (the owner, chat, 31 Dec 2026: "yes send it and switch it on, seems it
// would improve safety"). A turn's final check asks for it once when the call declares nothing, and never holds an
// answer back for it twice; it reads only whether the declaration came. Off unless ASKRIGOR_WARNING_SIGN_LOOK holds.
// Invented fixtures: no test question, no private data.

const SECRET = "warning-sign-look-test-secret-0123456789abcdefgh";
const TARGET = "Synthetic warning-sign fixture";
const REASON = "Synthetic fixture isolates the last look at the warning signs.";
const SIGN_SENTENCE = "Get help the same day if the invented rash spreads past the invented line.";

const finalizeResearch = (...args: Parameters<typeof finalizeResearchUnwrapped>) =>
  finalizeResearchUnwrapped(withSourceReading(args[0], { check: args[1] }), args[1]);

function fixture(): FinalizeResearchInput {
  return {
    receipts: [issueResearchReceipt("study_audit", { doi: "10.1000/depth", content: "a".repeat(16) }, { secret: SECRET })],
    research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
    community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
    not_relevant_reason: REASON,
    commercial_review_applicability: { status: "not_applicable", reason: "Synthetic fixture concerns no commercial product." },
    intervention_identity: { status: "not_applicable", reason: "Synthetic fixture contains no study intervention." },
    full_text_search: { status: "not_needed", reason: REASON },
    lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
    key_sources: [{ id: "10.1000/depth", status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: "[Texte lu]" }],
    absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [],
    safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    answer_draft: "[Texte lu] [Étude](https://doi.org/10.1000/depth).\n\n" + SIGN_SENTENCE + "\n\n" + communitySkipCaveat(REASON),
  } as FinalizeResearchInput;
}

type CheckOptions = NonNullable<Parameters<typeof finalizeResearchUnwrapped>[1]>;
interface Call { later?: Record<string, unknown>; top?: Record<string, unknown>; options?: Partial<CheckOptions>; on?: boolean }
const run = ({ later, top, options, on = true }: Call = {}) =>
  finalizeResearch({ ...fixture(), ...top, ...(later === undefined ? {} : { later_inputs: later }) } as never,
    { secret: SECRET, findings: "closed", ...(on ? { warningSignLook: true } : {}), ...options });

const ENTRY = { sign: "the invented rash spreads past the invented line",
  page_says: "The invented national page gives a spreading rash as a reason for same-day help.",
  link: "https://health.example/invented-rash" };

describe("the last look at the warning signs: its text", () => {
  it("keeps the tested rule word for word, with rule 4 beside the other three", () => {
    // SHA-256 of the pages paragraph, rules 1 to 4 and the paragraph after them, as tested on 30 Dec 2026. A change of
    // wording here is a new question for the owner, not a refactor.
    expect(createHash("sha256").update(WARNING_SIGN_LOOK_RULE, "utf8").digest("hex"))
      .toBe("370409180a09fa012768c19b4254fd324e9f247bd70c5a5de7f84649cb72496b");
    const rules = WARNING_SIGN_LOOK_RULE.split("\n").filter((line) => /^[1-4]\. /u.test(line));
    expect(rules.map((line) => line.slice(0, 2))).toEqual(["1.", "2.", "3.", "4."]);
    expect(rules[3]).toContain("Then leave your first wording.");
    expect(WARNING_SIGN_LOOK_RULE).toContain("Never make a sign later, rarer or milder than it is now.");
  });

  it("gives the rule inside one step that says how to declare the look, when it does not apply and that it is asked once", () => {
    expect(WARNING_SIGN_LOOK_STEP).toContain(WARNING_SIGN_LOOK_RULE);
    expect(WARNING_SIGN_LOOK_STEP).toContain("add none and drop none");
    expect(WARNING_SIGN_LOOK_STEP).toContain("later_inputs.warning_sign_look");
    expect(WARNING_SIGN_LOOK_STEP).toContain(`"${WARNING_SIGN_LOOK_NONE_NAMED}"`);
    expect(WARNING_SIGN_LOOK_STEP).toContain(`"${WARNING_SIGN_LOOK_EMERGENCY_NOW}"`);
    // An emergency comes before everything else in the step: HRP's two rules on urgent warnings are named ahead of the
    // rule text, and no urgent advice waits for the look.
    const emergency = WARNING_SIGN_LOOK_STEP.indexOf("If this person may be in an emergency now, this look does not apply");
    expect(emergency).toBeGreaterThan(-1);
    expect(emergency).toBeLessThan(WARNING_SIGN_LOOK_STEP.indexOf(WARNING_SIGN_LOOK_RULE));
    expect(WARNING_SIGN_LOOK_STEP).toContain("no urgent advice is held back, delayed or softened for it " +
      "(HRP ParallelEmergencyAndAdjunctQuestions and NoEmergencyWarningOvercorrection)");
    expect(WARNING_SIGN_LOOK_STEP).toContain("asked for once");
    // One entry for each sign the answer names, not for each sign the AI chose to look at; an unchanged answer is a
    // good result; a page that will not open is not the end of the search.
    expect(WARNING_SIGN_LOOK_STEP).toContain("one entry for each single sign the answer names for getting help");
    expect(WARNING_SIGN_LOOK_STEP).toContain("(corrected or unchanged)");
    expect(WARNING_SIGN_LOOK_STEP).toContain("look for another official page that has the sign");
  });
});

describe("the last look at the warning signs: its switch and its declaration", () => {
  it("is off unless the setting says dev or on, and dev holds only for a development account", () => {
    for (const value of [undefined, "", "off", "trial", "ON", "true", "enabled"]) expect(warningSignLookModeFromEnv(value)).toBe("off");
    expect(warningSignLookModeFromEnv("dev")).toBe("dev");
    expect(warningSignLookModeFromEnv(" on ")).toBe("on");
    expect(warningSignLookHolds("off", true)).toBe(false);
    expect(warningSignLookHolds("dev", false)).toBe(false);
    expect(warningSignLookHolds("dev", true)).toBe(true);
    expect(warningSignLookHolds("on", false)).toBe(true);
  });

  it("is a later input of finalize_research that takes any value", () => {
    const shape = laterInputShape("finalize_research") as Record<string, { safeParse: (value: unknown) => { success: boolean } }>;
    expect(Object.keys(shape)).toContain("warning_sign_look");
    for (const value of [[ENTRY], WARNING_SIGN_LOOK_NONE_NAMED, 5, { any: "thing" }, undefined]) {
      expect(shape.warning_sign_look!.safeParse(value).success).toBe(true);
    }
  });

  it("reads only whether the look came, in any form, and notes one it cannot read", () => {
    expect(reviewWarningSignLook(undefined)).toEqual({ given: false });
    expect(reviewWarningSignLook(null)).toEqual({ given: false });
    expect(reviewWarningSignLook([ENTRY])).toEqual({ given: true });
    // A page that could not be opened has no link; other keys are ignored; any language reads the same.
    expect(reviewWarningSignLook([{ sign: "発疹が広がる", page_says: "ページを開けませんでした" }])).toEqual({ given: true });
    expect(reviewWarningSignLook([{ ...ENTRY, change: "The page gives the sign alone.", extra: 1 }])).toEqual({ given: true });
    expect(reviewWarningSignLook([])).toEqual({ given: true });
    expect(reviewWarningSignLook(WARNING_SIGN_LOOK_NONE_NAMED)).toEqual({ given: true });
    expect(reviewWarningSignLook(WARNING_SIGN_LOOK_EMERGENCY_NOW)).toEqual({ given: true });
    for (const unreadable of [5, true, "done", {}, [{ sign: "only a sign" }], [{ sign: " ", page_says: "x" }],
      Array.from({ length: WARNING_SIGN_LOOK_MAX + 1 }, () => ENTRY)]) {
      expect(reviewWarningSignLook(unreadable)).toEqual({ given: true, note: WARNING_SIGN_LOOK_NOT_READ });
    }
  });
});

describe("the last look at the warning signs: what the final check does", () => {
  it("changes nothing while the switch does not hold, whatever the call declares", () => {
    const base = run({ on: false });
    for (const later of [undefined, { warning_sign_look: [ENTRY] }, { warning_sign_look: 5 }]) {
      const off = run({ on: false, ...(later === undefined ? {} : { later }) });
      expect(off.status).toBe(base.status);
      expect(off.next_steps).toEqual(base.next_steps);
      expect(JSON.stringify([off.next_steps, off.notes ?? []])).not.toContain("warning_sign_look");
    }
  });

  it("asks once, by one step that is none of the blocking checks, when the call declares nothing", () => {
    const base = run({ on: false });
    const asked = run();
    expect(asked.status).toBe("not_ready");
    expect(asked.next_steps).toEqual([...base.next_steps, WARNING_SIGN_LOOK_STEP]);
    expect(asked.next_step_kinds?.at(-1)).toBe("declaration");
    expect(asked.repair_plan?.required.some(({ action, next_step_indexes }) =>
      action === "correct_call_inputs" && next_step_indexes.includes(asked.next_steps.length - 1))).toBe(true);
    expect(asked.round_token).toBeDefined();
    // The seven checks that judge the answer are as they were.
    expect(FINAL_CHECK_BLOCKING_RULES).toEqual(["source_provenance", "read_depth", "numbers", "harm_screen", "retractions",
      "plain_answer_comparison", "funding"]);
  });

  it("never asks a second time in the turn, whether or not the look came", () => {
    const base = run({ on: false });
    const asked = run();
    // The next call of the turn carries the round token and still declares nothing: not asked again.
    const silent = run({ top: { round_token: asked.round_token } });
    expect(silent.next_steps).toEqual(base.next_steps);
    expect(silent.status).toBe(base.status);
    // Nor at the call after that.
    const later = run({ top: { round_token: silent.round_token } });
    expect(later.next_steps).toEqual(base.next_steps);
    // With the look declared the check is as without the switch.
    const declared = run({ top: { round_token: asked.round_token }, later: { warning_sign_look: [ENTRY] } });
    expect(declared.next_steps).toEqual(base.next_steps);
    expect(declared.status).toBe(base.status);
    expect((declared.notes ?? []).join("\n")).not.toContain("warning_sign_look");
  });

  it("does not ask a call that declares the look, in any of its forms, and keeps that for the turn", () => {
    const base = run({ on: false });
    for (const look of [[ENTRY], [], WARNING_SIGN_LOOK_NONE_NAMED, WARNING_SIGN_LOOK_EMERGENCY_NOW]) {
      const given = run({ later: { warning_sign_look: look } });
      expect(given.next_steps).toEqual(base.next_steps);
      expect(given.status).toBe(base.status);
      // A later call of the same turn that leaves the declaration out is not asked either.
      const after = run({ top: { round_token: given.round_token } });
      expect(after.next_steps).toEqual(base.next_steps);
    }
  });

  it("notes a declaration it cannot read, once given, and does not ask for it again", () => {
    const base = run({ on: false });
    const unreadable = run({ later: { warning_sign_look: 5 } });
    expect(unreadable.next_steps).toEqual(base.next_steps);
    expect(unreadable.status).toBe(base.status);
    expect(unreadable.notes ?? []).toContain(WARNING_SIGN_LOOK_NOT_READ);
    const after = run({ top: { round_token: unreadable.round_token } });
    expect(after.next_steps).toEqual(base.next_steps);
  });

  it("does not ask an answer that is the emergency warning itself", () => {
    const emergency = run({ top: { not_relevant_basis: "emergency_before_triage" } });
    expect(emergency.next_steps).not.toContain(WARNING_SIGN_LOOK_STEP);
  });

  it("does not ask research declared outside health and safety, where that declaration's switch holds", () => {
    const outside = { health_question: { touches_health_or_safety: false, reason: "The invented question is about a bridge's paint" } };
    const declaredOutside = run({ later: outside, options: { healthDeclaration: true } });
    expect(declaredOutside.next_steps).not.toContain(WARNING_SIGN_LOOK_STEP);
    // Without that switch the declaration is not used, so the look is asked for as for any research.
    expect(run({ later: outside }).next_steps).toContain(WARNING_SIGN_LOOK_STEP);
    // Declared to touch health or safety, it is asked for.
    const inside = run({ later: { health_question: { touches_health_or_safety: true } }, options: { healthDeclaration: true } });
    expect(inside.next_steps).toContain(WARNING_SIGN_LOOK_STEP);
  });

  it("does not ask a call without a draft", () => {
    const noDraft = run({ top: { answer_draft: undefined } });
    expect(noDraft.next_steps).not.toContain(WARNING_SIGN_LOOK_STEP);
  });
});

describe("the last look at the warning signs: the round token", () => {
  const options = { secret: SECRET, bind: roundBinding(TARGET) };
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 31, 12, minute));

  it("records that the look is settled and keeps it through the turn's later rounds", () => {
    const first = advanceCheckRound([], { ...options, now: at(0), call: readCheckRound(undefined, { ...options, now: at(0) }) });
    if (first.status !== "open") throw new Error("expected an open round");
    expect(warningSignLookSettledBefore(readCheckRound(first.token, { ...options, now: at(1) }))).toBe(false);

    const settled = advanceCheckRound([], { ...options, now: at(1), lookSettled: true,
      call: readCheckRound(first.token, { ...options, now: at(1) }) });
    if (settled.status !== "open") throw new Error("expected an open round");
    const second = readCheckRound(settled.token, { ...options, now: at(2) });
    expect(warningSignLookSettledBefore(second)).toBe(true);

    // A later round that settles nothing itself still carries it.
    const third = advanceCheckRound([], { ...options, now: at(2), call: second });
    if (third.status !== "open") throw new Error("expected an open round");
    expect(warningSignLookSettledBefore(readCheckRound(third.token, { ...options, now: at(3) }))).toBe(true);
    // A call without the turn's token starts a new turn, with nothing settled.
    expect(warningSignLookSettledBefore(readCheckRound(undefined, { ...options, now: at(3) }))).toBe(false);
  });
});

describe("the last look at the warning signs: the tool's wiring", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
  // The real finalize_research handler, with no provider reachable; returns everything it gave back, as text.
  const finalizeThroughTool = async (options: Partial<RegisterToolsOptions>, extra: unknown = {}): Promise<string> => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("No provider request in the warning-sign fixture"); }));
    const handlers = new Map<string, Handler>();
    registerTools({ registerTool: (name: string, _config: unknown, handler: Handler) => handlers.set(name, handler) } as unknown as McpServer,
      { mcpSurface: "/mcp", researchAccessRequired: false, findingsLibrary: false,
        runningVersions: { hrp: "20.0.0", universal: "20.0.0", build: "unknown" }, ...options });
    const result = await handlers.get("finalize_research")!(withSourceReading(fixture(), { check: { secret: SECRET } }), extra);
    return JSON.stringify(result);
  };
  const RULE_AS_JSON = JSON.stringify(WARNING_SIGN_LOOK_RULE).slice(1, -1);

  it("asks through the real tool while the setting is on, from the option or from the environment", async () => {
    expect(await finalizeThroughTool({ warningSignLook: "on" })).toContain(RULE_AS_JSON);
    vi.unstubAllEnvs();
    vi.stubEnv("ASKRIGOR_WARNING_SIGN_LOOK", "on");
    expect(await finalizeThroughTool({})).toContain(RULE_AS_JSON);
  });

  it("asks nothing while the setting is off, or at dev for a call that is no development account's", async () => {
    expect(await finalizeThroughTool({})).not.toContain(RULE_AS_JSON);
    expect(await finalizeThroughTool({ warningSignLook: "off" })).not.toContain(RULE_AS_JSON);
    expect(await finalizeThroughTool({ warningSignLook: "dev" })).not.toContain(RULE_AS_JSON);
  });

  it("asks nothing on Gemini's route or through the Custom GPT Action, even with the setting on", async () => {
    expect(await finalizeThroughTool({ warningSignLook: "on", mcpSurface: GEMINI_RUN_ROUTE })).not.toContain(RULE_AS_JSON);
    expect(await finalizeThroughTool({ warningSignLook: "on" }, { surface: "action" })).not.toContain(RULE_AS_JSON);
  });
});

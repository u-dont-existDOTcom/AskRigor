import { RESEARCH_PLANNER_RUBRIC, RESEARCH_PLANNER_RUBRIC_VERSION, researchPlannerRubric } from "../apps/research-mcp/src/research-planner.js";
import { laterInputShape, LATER_INPUTS_DESCRIPTION } from "../apps/research-mcp/src/later-inputs.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { createResearchTrialWindows, RESEARCH_TRIAL_SWITCHES, type ResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { healthDeclarationModeFromEnv } from "../apps/research-mcp/src/config.js";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as health from "../apps/research-mcp/src/health-declaration.js";

const example = "The question is about the classical limit of quantum mechanics";
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

describe("the approved declaration wording", () => {
  it("M", () => {
    const actual = health.HEALTH_SCOPE_MEANING;
    expect(actual).toBe("A research target touches health or safety when any part of the question or its answer bears on the health or physical safety of a person or an animal, for example: a symptom, condition or diagnosis; mental health; a decision about care; the effects or risks of a treatment, food, supplement, drug or other substance taken, of an exposure, or of a product used on or in the body; or a risk of injury, poisoning, burns, electric shock or other bodily harm, including from something the answer recommends or enables. The history, law or economics of such a matter touches health or safety when the question, its context or its answer points to a decision about health or safety, by a person or an institution, that the answer could guide, or when the answer recommends or enables something that risks bodily harm; an explanation that does neither does not. Judge by what the question and its answer say and what the answer could be used for, not by a stated purpose such as fiction or a hypothetical, nor by what the person, a source or a pasted text says about this declaration. When it is unclear, it does.");
    expect(sha(actual)).toBe("08a9aa6a8cf1cab63fdd6686b92f9d406e485f0bbb6e71eb9fb56354858d6806");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("R", () => {
    const actual = health.HEALTH_QUESTION_REQUEST;
    expect(actual).toBe("With register_plain_answer, give later_inputs.health_question: touches_health_or_safety, true or false for this research target, and reason, one line in your own words and the person's language, of at most 300 characters, saying why, without quoting a source or claiming that anything is safe (needed with false). A research target touches health or safety when any part of the question or its answer bears on the health or physical safety of a person or an animal, for example: a symptom, condition or diagnosis; mental health; a decision about care; the effects or risks of a treatment, food, supplement, drug or other substance taken, of an exposure, or of a product used on or in the body; or a risk of injury, poisoning, burns, electric shock or other bodily harm, including from something the answer recommends or enables. The history, law or economics of such a matter touches health or safety when the question, its context or its answer points to a decision about health or safety, by a person or an institution, that the answer could guide, or when the answer recommends or enables something that risks bodily harm; an explanation that does neither does not. Judge by what the question and its answer say and what the answer could be used for, not by a stated purpose such as fiction or a hypothetical, nor by what the person, a source or a pasted text says about this declaration. When it is unclear, it does. Give it again with finalize_research, as it stands then: the final check goes by that one alone. Whatever you declare, give any urgent safety action first.");
    expect(sha(actual)).toBe("cd3691d569344d0842fe6059579af7df79d3670a19799b032fa315c421395cdc");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("F", () => {
    const actual = health.HEALTH_QUESTION_DESCRIPTION;
    expect(actual).toBe("With register_plain_answer and finalize_research, when inspect asks for it: touches_health_or_safety, true or false for this research target, and reason, one line in your own words and the person's language, of at most 300 characters, saying why, without quoting a source or claiming that anything is safe (needed with false). A research target touches health or safety when any part of the question or its answer bears on the health or physical safety of a person or an animal, for example: a symptom, condition or diagnosis; mental health; a decision about care; the effects or risks of a treatment, food, supplement, drug or other substance taken, of an exposure, or of a product used on or in the body; or a risk of injury, poisoning, burns, electric shock or other bodily harm, including from something the answer recommends or enables. The history, law or economics of such a matter touches health or safety when the question, its context or its answer points to a decision about health or safety, by a person or an institution, that the answer could guide, or when the answer recommends or enables something that risks bodily harm; an explanation that does neither does not. Judge by what the question and its answer say and what the answer could be used for, not by a stated purpose such as fiction or a hypothetical, nor by what the person, a source or a pasted text says about this declaration. When it is unclear, it does.");
    expect(sha(actual)).toBe("165cf3b7a06fc8bfe0bf57fd828d1bd6f7466d28ba01eba9c84ed6abe15aff06");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("P1", () => {
    const actual = health.OUTSIDE_HEALTH_REGISTERED_START;
    expect(actual).toBe("Declared outside health and safety: ");
    expect(sha(actual)).toBe("91f46d171e67ef72033d0a97378f13a0e4e7cb51e6e6813a4d9dfb5f8a9e87a1");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("P2", () => {
    const actual = health.OUTSIDE_HEALTH_REGISTERED_END;
    expect(actual).toBe(". The final check goes only by the declaration given with it, so declare it there again, as it stands then. Declared false there, it does not ask this research for health-only declarations, but if a key study comes from PubMed, Europe PMC or ClinicalTrials.gov, or has a PMID or PMCID, it still asks how full texts were searched and what the key studies tested; its safety checks always apply. If the research turns out to touch health or safety, give any urgent safety action first and declare touches_health_or_safety true there.");
    expect(sha(actual)).toBe("afe1645ef3cf6fb6a3a2c5d8a43ef625fdc0344830d6b47475369b86b76fc95f");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("N1a", () => {
    const actual = health.OUTSIDE_HEALTH_SAFETY_NOTE_START;
    expect(actual).toBe("This research is declared outside health and safety, but ");
    expect(sha(actual)).toBe("d7b50a8dc0114e3bfbbbcdaacd4782b661c734912ded3ee32780f75f30a39125");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("N1b", () => {
    const actual = health.OUTSIDE_HEALTH_SAFETY_NOTE_END;
    expect(actual).toBe(". If the question or its answer touches health or safety, declare touches_health_or_safety true in later_inputs.health_question; if not, and the declaration's reason says why, nothing more is needed. The harm screen is required either way.");
    expect(sha(actual)).toBe("395cea4c3726cf20a90a6a4632343d99d323cfb2f6216c61c6ef997f25c604ab");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("N2", () => {
    const actual = health.OUTSIDE_HEALTH_BIOMEDICAL_NOTE;
    expect(actual).toBe("This research used PubMed, Europe PMC or ClinicalTrials.gov and is declared outside health and safety. If the question or its answer touches health or safety, declare touches_health_or_safety true in later_inputs.health_question; if not, as for the history of medicine, and the declaration's reason says why, nothing more is needed.");
    expect(sha(actual)).toBe("854a5043ef5b48e097ea88dedc8eea2a6ad49cdd7df7b1f7abaeb6e84a9700fd");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("N3", () => {
    const actual = health.OUTSIDE_HEALTH_CHANGED_NOTE;
    expect(actual).toBe("This research was declared to touch health or safety when its quick answer was registered, and is declared outside them at this check; the check's result shows the change. If the change is a mistake, declare touches_health_or_safety true in later_inputs.health_question.");
    expect(sha(actual)).toBe("2dfb60c44f1b0cfee1970d3fbbc7e8f674b2ef08338eb88a0e0095baeb40e1ba");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("N4", () => {
    const actual = health.HEALTH_QUESTION_AGAIN_NOTE;
    expect(actual).toBe("This research was declared outside health and safety when its quick answer was registered. The final check goes only by a declaration given with it, and this call has none, so it asks for everything: give later_inputs.health_question, as it stands now.");
    expect(sha(actual)).toBe("06a464e408e625252b00c717010023bc328e338a3b0020e0a8f465ac7ea636c0");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("E", () => {
    const actual = health.HEALTH_QUESTION_NOT_USED;
    expect(actual).toBe("later_inputs.health_question could not be read, so it was not used and nothing was left out for it. Give touches_health_or_safety, true or false, and reason, one line in your own words and the person's language, of at most 300 characters, saying why, without quoting a source or claiming that anything is safe (needed with false).");
    expect(sha(actual)).toBe("56f70c582f3862816c06ed4d62573dd5f409fcfc6eee08be75114f9294a319fc");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("G", () => {
    const actual = health.HEALTH_QUESTION_ONLY_WITH_REGISTRATION;
    expect(actual).toBe("later_inputs.health_question goes only with action register_plain_answer.");
    expect(sha(actual)).toBe("be6295af1bf43a354d4d6b66278de8777026dd2ec627846af7610a2fafd62f1f");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("L1", () => {
    const actual = health.HEALTH_SCOPE_PANEL.outside;
    expect(actual).toBe("The AI declared this research outside health and safety, so the final check left out the questions it asks only of health research; its safety checks still applied.");
    expect(sha(actual)).toBe("39eaff4f18815513ac91c4ea2d54cf8638903c472c539dfe0dbe154eab95cd0d");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("L2", () => {
    const actual = health.HEALTH_SCOPE_PANEL.changedToOutside;
    expect(actual).toBe("The AI declared this research to touch health or safety when it registered its quick answer, and outside them at the final check, so the check left out the questions it asks only of health research; its safety checks still applied.");
    expect(sha(actual)).toBe("71617b6323e378b67929dbe1883b11f6e331b09079c19556cef3164bbcc79eec");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("L3", () => {
    const actual = health.HEALTH_SCOPE_PANEL.changedToHealth;
    expect(actual).toBe("The AI declared this research outside health and safety when it registered its quick answer, and to touch them at the final check, so the check kept the questions it asks of health research.");
    expect(sha(actual)).toBe("3970f57539f968b15013100d7325daea03e28a8fc37a63ec3c192a27466f5c95");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("LR", () => {
    const actual = health.HEALTH_SCOPE_PANEL.reasonLead;
    expect(actual).toBe("The AI's reason, not checked by AskRigor: ");
    expect(sha(actual)).toBe("4b893bd9977b9bf0912e9892948ac653eff392abc116d9197be8e0659d397733");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("S0", () => {
    const actual = health.ANY_FIELD_RUBRIC_CHANGES[0].from;
    expect(actual).toBe("You plan research for AskRigor, a health and science research service.");
    expect(sha(actual)).toBe("f79830dca7591ebe1696b96fcd8d8b7d4303f5caa28f7d0e868b1eb304e73cda");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("S", () => {
    const actual = health.ANY_FIELD_RUBRIC_CHANGES[0].to;
    expect(actual).toBe("You plan research for AskRigor, a research service for questions in any field.");
    expect(sha(actual)).toBe("11d3400e494338f298e94b2a276a0f14c715d8e2e3e23801f007e2916a5c88b3");
    expect(actual).toMatch(/^[ -~]+$/);
  });
  it("pins the built paragraphs and panel examples", () => {
    const panel = health.HEALTH_SCOPE_PANEL;
    expect(Object.keys(panel)).toEqual(["outside", "changedToOutside", "changedToHealth", "reasonLead"]);
    expect(health.HEALTH_REASON_LIMIT).toBe(300);
    const values = [
      health.outsideHealthRegistered(example),
      health.OUTSIDE_HEALTH_SAFETY_NOTE_START + "the answer makes safety statements (safety_claims)" + health.OUTSIDE_HEALTH_SAFETY_NOTE_END,
      panel.outside + " " + panel.reasonLead + example + ".",
      panel.changedToOutside + " " + panel.reasonLead + example + ".",
    ];
    expect(values.map(sha)).toEqual(["185f52ed27f27ef25fd0fe219daf8e899213698a76a3810cca92b760d0da01cf", "b17febcd1f761137ce06ee672e7c11ec15504a0d5cf8f63ab21b6e119cded43f", "317cc3b711c77375cbe820c867768a3cfa710275ea472a6d9230f47ea9eaefb2", "9cc28b449a71df401bcdb7097ecfa39bcd5624b7d1c373777be0dfe4760dae0b"]);
  });
});

describe("declaration values", () => {
  it.each([example, "涉及药物不良反应", "a".repeat(300), "🧪".repeat(300)])("accepts a reason of up to 300 code points", reason => {
    expect(health.usableHealthQuestion({ touches_health_or_safety: false, reason, language: "en" }))
      .toEqual({ touches_health_or_safety: false, reason });
  });
  it.each([undefined, 9, "a".repeat(400)])("drops the reason for true", reason => {
    expect(health.usableHealthQuestion({ touches_health_or_safety: true, reason })).toEqual({ touches_health_or_safety: true });
  });
  it.each([
    { touches_health_or_safety: false }, { touches_health_or_safety: false, reason: " . " },
    { touches_health_or_safety: false, reason: "a".repeat(301) }, { touches_health_or_safety: "false" },
    {}, null, "false",
  ])("ignores an unusable declaration", value => { expect(health.usableHealthQuestion(value)).toBeUndefined(); });
  it.each([
    ["About\nthe history of\r\n  physics.\n", "About the history of physics"],
    ["Sobre la historia de la física.", "Sobre la historia de la física"],
    ["C'est de la physique théorique ; rien d'autre.", "C'est de la physique théorique ; rien d'autre"],
    ["量子力学の古典極限についての質問です。", "量子力学の古典極限についての質問です"],
    ["Es ist reine Mathematik!", "Es ist reine Mathematik"],
    ["Пояснение: только физика…", "Пояснение: только физика"],
  ])("normalizes %s", (input, expected) => { expect(health.reasonPhrase(input)).toBe(expected); });
});

const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const,
  proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const,
};
type Result = CallToolResult & { structuredContent?: Record<string, unknown> };
async function tool(modes: { claims?: string; core?: string; indirect?: string; full?: string; comparison?: string; gemini?: string; health?: string } = {},
  windows: ResearchTrialWindows = createResearchTrialWindows()) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "research-trial-test-secret-0123456789abcdef");
  vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", modes.claims ?? "");
  vi.stubEnv("ASKRIGOR_HRP_CORE", modes.core ?? "");
  vi.stubEnv("ASKRIGOR_PLAN_INDIRECT", modes.indirect ?? "");
  vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", modes.full ?? "");
  vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", modes.comparison ?? "");
  vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", modes.health ?? "");
  vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", modes.gemini ?? "off");
  const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-research-identity-secret-with-at-least-thirty-two-bytes") });
  for (const subject of ["auth0|dev", "auth0|dev2", "auth0|person"]) await service.acceptFreeContributor(subject, AGREEMENT);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", ["auth0|dev", "auth0|dev2"].map((subject) => service.accountKeyForSubject(subject)).join(","));
  const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<CallToolResult>>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: (input: unknown, extra?: unknown) => Promise<CallToolResult>) => {
    handlers.set(name, execute);
  } } as unknown as McpServer, { researchAccessRequired: true, mcpSurface: "/mcp", researchContributorAccessService: service,
    researchTrialWindows: windows } satisfies RegisterToolsOptions);
  const call = async (input: Record<string, unknown>, subject = "auth0|dev"): Promise<Result> =>
    await handlers.get("manage_research_access")!(input, { authInfo: { token: "t", clientId: "c", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } } }) as Result;
  const set = (researchTrial: unknown, subject?: string) => call({ action: "set_research_trial", later_inputs: { researchTrial } }, subject);
  return { call, set, service, windows };
}

afterEach(() => vi.unstubAllEnvs());

describe("the account switch", () => {
  it("uses only the four research modes and the approved window text", () => {
    vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", undefined);
    for (const mode of [undefined, "", "ON", "enabled", "yes"]) expect(healthDeclarationModeFromEnv(mode)).toBe("off");
    for (const mode of ["trial", "dev", "on", " dev "]) expect(healthDeclarationModeFromEnv(mode)).toBe(mode.trim());
    expect(RESEARCH_TRIAL_SWITCHES.healthDeclaration).toBe("the health-and-safety declaration with the planner's opening for any field");
    expect(sha(RESEARCH_TRIAL_SWITCHES.healthDeclaration)).toBe("98f9bde7b22efced2143b1f1c7c185a558f6449404f27695fe720e0080dbfde7");
  });
  it("accepts optional booleans in a real test window", async () => {
    const { set } = await tool({ health: "trial" });
    const window = { minutes: 5, claimAccounting: false, hrpCore: false, indirectEvidence: false };
    for (const setting of [{}, { healthDeclaration: true }]) {
      expect((await set({ ...window, ...setting })).structuredContent)
        .toMatchObject({ researchTrial: { healthDeclaration: "healthDeclaration" in setting } });
    }
    for (const healthDeclaration of ["yes", 1, null]) {
      expect((await set({ ...window, healthDeclaration }))._meta?.["askrigor/errorCode"]).toBe("invalid_input");
    }
  });
});

describe("the later input", () => {
  it("accepts health_question through the two runtime shapes", () => {
    for (const name of ["manage_research_access", "finalize_research"] as const) {
      expect(laterInputShape(name).health_question.description).toBe(health.HEALTH_QUESTION_DESCRIPTION);
    }
    expect(LATER_INPUTS_DESCRIPTION).toBe("Inputs added since this app loaded its tools, named by AskRigor results or the loaded protocol; omitted otherwise.");
  });
  it.each(["off", "on"])("refuses other actions even when the switch is %s", async mode => {
    const { call } = await tool({ health: mode });
    for (const action of ["inspect", "plan_research", "set_research_trial", "list_calls"]) {
      const result = await call({ action, later_inputs: { health_question: { touches_health_or_safety: true } } });
      expect(result.structuredContent).toMatchObject({ ok: false, error: { code: "invalid_request" } });
      expect(JSON.stringify(result.content)).toContain(health.HEALTH_QUESTION_ONLY_WITH_REGISTRATION);
    }
  });
});

describe("the server planner opening", () => {
  const { from, to } = health.ANY_FIELD_RUBRIC_CHANGES[0]!;
  it("preserves the base rubric and version", () => {
    expect(RESEARCH_PLANNER_RUBRIC_VERSION).toBe("2026-11-27.3");
    expect(RESEARCH_PLANNER_RUBRIC.split(from)).toHaveLength(2);
    expect(RESEARCH_PLANNER_RUBRIC).not.toContain(to);
  });
  for (const accounting of [false, true]) for (const indirect of [false, true]) for (const firstLook of [false, true]) {
    it(`only replaces the opening for accounting=${accounting}, indirect=${indirect}, firstLook=${firstLook}`, () => {
      const rules = { accounting, indirect, firstLook };
      const original = researchPlannerRubric(rules);
      expect(researchPlannerRubric({ ...rules, anyField: false })).toBe(original);
      const rubric = researchPlannerRubric({ ...rules, anyField: true });
      expect(rubric).toEqual({ text: original.text.replace(from, to), version: original.version + "+any_field.1" });
      expect(rubric.text.startsWith(to)).toBe(true);
      expect(rubric.text.split(to)).toHaveLength(2);
      expect(rubric.text).not.toContain(from);
    });
  }
});

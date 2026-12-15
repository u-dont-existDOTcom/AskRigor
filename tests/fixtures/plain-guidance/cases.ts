/**
 * W45: the texts ASKRIGOR_PLAIN_GUIDANCE changes, each computed for a fixed set of synthetic inputs with the switch off
 * (every function's default). main-texts.json holds the same cases computed on main (578cc6fd), before the switch
 * existed, by passing main's own modules here; tests/plain-guidance.test.ts passes this branch's modules and compares.
 * Only functions and constants that main already had, called as main calls them, so a case means the same on both.
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface TextModules {
  hrpCore: any;
  fullProtocol: any;
  toolListCurrency: any;
  steering: any;
  gate: any;
  access: any;
  registerTools: (server: McpServer, options?: Record<string, unknown>) => void;
}

const CORE = Object.freeze({
  version: "20.6.10",
  sha256: "0123456789abcdef".repeat(4),
  sections: ["CoreHierarchy"],
  furtherSections: ["Architecture", "OutputFormatting"],
  text: "<Core>synthetic core text for the comparison</Core>",
});
const CURRENT = "a".repeat(16);
const STALE = "b".repeat(16);

const steeringOf = (style: string) => ({ style, checkBackMinutes: 10, adjustmentDetail: "flagged", learnMenuChoices: false });
const FRAMINGS = {
  none: undefined,
  ask: { likely_question: "Whether a synthetic example works", redirecting_questions: ["Which form do you use?",
    "Who is it for"] },
  askDoubts: { likely_question: "Whether a synthetic example works", premise_doubts: ["the dose looks inverted"],
    redirecting_questions: ["Which form do you use?"] },
  quiet: { likely_question: "Whether a synthetic example works" },
  quietDoubts: { likely_question: "Whether a synthetic example works", premise_doubts: ["the dose looks inverted"] },
} as const;

const MENU = {
  research_target: "Whether a synthetic example has enough supporting evidence",
  provisional_answer: "A synthetic provisional answer.",
  tasks: [
    { task: "Search studies of the synthetic example", kind: "study_search", could_change: "conclusion", sources: 2 },
    { task: "Read the key synthetic trial in full", kind: "full_text", could_change: "confidence", sources: 1 },
    { task: "Read people's reports of the synthetic example", kind: "forum_thread", could_change: "detail", sources: 3 },
  ],
};

/** Every case's text, by a stable name. */
export async function textCases(m: TextModules): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  // (b) HRP's core.
  out["hrpCoreText.chatgpt"] = m.hrpCore.hrpCoreText(CORE, true);
  out["hrpCoreText.other"] = m.hrpCore.hrpCoreText(CORE, false);
  out.HRP_CORE_NEXT_STEP = m.hrpCore.HRP_CORE_NEXT_STEP;
  out.HRP_CORE_LOAD_FIRST = m.hrpCore.HRP_CORE_LOAD_FIRST;
  // (c) the reminder.
  out.FINALIZE_REMINDER = m.gate.FINALIZE_REMINDER;
  // (e) the full-protocol line.
  out.FULL_PROTOCOL_INSPECT = m.fullProtocol.FULL_PROTOCOL_INSPECT;
  out.FULL_PROTOCOL_INSPECT_WITH_CORE = m.fullProtocol.FULL_PROTOCOL_INSPECT_WITH_CORE;
  out.FULL_PROTOCOL_CHATGPT = m.fullProtocol.FULL_PROTOCOL_CHATGPT;
  out.FULL_PROTOCOL_GEMINI = m.fullProtocol.FULL_PROTOCOL_GEMINI;
  // (f) the tool list's notice, as results and the final check give it.
  out["toolListNotice.stale"] = m.toolListCurrency.toolListNotice(STALE, CURRENT);
  out["toolListNotice.none"] = m.toolListCurrency.toolListNotice(undefined, CURRENT);
  out["toolListNoticeRule.stale"] = m.toolListCurrency.toolListNoticeRule(STALE, CURRENT).text;
  // (d) the notice.
  out["noticeNextStep.new"] = m.access.noticeNextStep();
  out["noticeNextStep.none"] = m.access.noticeNextStep(null);
  out["noticeNextStep.older"] = m.access.noticeNextStep("v1");
  // (c) the asks of register_plain_answer's result.
  for (const style of ["guided", "balanced", "autonomous"]) {
    for (const [name, framing] of Object.entries(FRAMINGS)) {
      for (const accounting of [false, true]) {
        const key = `${style}.${name}.${accounting ? "claims" : "plain"}`;
        out[`framingGuidance.${key}`] = m.steering.framingGuidance(steeringOf(style), framing, accounting);
        out[`framingNextStep.${key}`] = m.steering.framingNextStep(steeringOf(style), framing, accounting);
      }
    }
  }
  out.GO_AHEAD_BEFORE_ASK = m.steering.GO_AHEAD_BEFORE_ASK;
  // (c) the asks of plan_research's result.
  const menus: Record<string, Record<string, unknown>> = {
    plain: MENU,
    named: { ...MENU, steering_choice: "Which form of the synthetic example do you use?" },
    later: { ...MENU, done: [1] },
  };
  for (const style of ["guided", "balanced", "autonomous"]) {
    for (const [name, menu] of Object.entries(menus)) {
      const result = m.steering.planResearch(menu, steeringOf(style), { matches: true, minutesSince: 2 });
      const done = new Set<number>((menu.done as number[] | undefined) ?? []);
      for (const goAhead of [false, true]) {
        const shown = goAhead ? { ...result, go_ahead_may_answer: true } : result;
        const key = `${style}.${name}.${result.next}${goAhead ? ".goAhead" : ""}`;
        for (const chatGpt of [false, true]) {
          out[`planResearchText.${key}.${chatGpt ? "chatgpt" : "other"}`] =
            m.steering.planResearchText(shown, done, false, menu.research_target, undefined, [], undefined, chatGpt);
          out[`planNextStep.${key}.${chatGpt ? "chatgpt" : "other"}`] = m.steering.planNextStep(shown, undefined, chatGpt);
        }
        out[`planResearchText.${key}.learn`] =
          m.steering.planResearchText(shown, done, false, menu.research_target, undefined, [], true, false);
        out[`planNextStep.${key}.learn`] = m.steering.planNextStep(shown, false, false);
      }
    }
  }
  // (a) load_protocol's page texts, through the registered tool, as an app gets them.
  let load: ((input: Record<string, unknown>, extra?: unknown) => Promise<CallToolResult>) | undefined;
  let manifest: ((input: Record<string, unknown>, extra?: unknown) => Promise<CallToolResult>) | undefined;
  m.registerTools({ registerTool(name: string, _config: unknown, handler: never) {
    if (name === "load_protocol") load = handler;
    if (name === "get_protocol_manifest") manifest = handler;
  } } as unknown as McpServer, { toolListVersion: CURRENT });
  const first = (result: CallToolResult) => result.content[0]?.type === "text" ? result.content[0].text : "";
  for (const [name, input] of Object.entries({
    "hrp.core": { protocol: "hrp", section: "core" },
    "hrp.core.2": { protocol: "hrp", section: "core", page: 2 },
    "universal.core": { protocol: "universal", section: "core" },
    "universal.section": { protocol: "universal", section: "priority" },
    "hrp.section": { protocol: "hrp", section: "Architecture" },
    "hrp.full": { protocol: "hrp" },
    "hrp.full.last": { protocol: "hrp", page: 18 },
    "universal.full": { protocol: "universal" },
    "hrp.rule": { protocol: "hrp", section: "ParallelEmergencyAndAdjunctQuestions" },
    "hrp.several": { protocol: "hrp", section: "Architecture,ParallelEmergencyAndAdjunctQuestions" },
  })) {
    out[`load_protocol.${name}`] = first(await load!(input));
  }
  // The notice only: the running versions before it name this build.
  const manifestText = first(await manifest!({ protocol: "hrp", tool_list_version: STALE }));
  out["get_protocol_manifest.stale"] = manifestText.slice(manifestText.indexOf("This app's copy"));
  return out;
}

/**
 * W45: AskRigor's results read as reference, not orders (ASKRIGOR_PLAIN_GUIDANCE, config.ts; off by default).
 *
 * The owner, Inbox, 4 December 2026: "we need to fix askrigor so it doesn't look suspicious to gpt if possible". ChatGPT
 * had shown "Suspicious Instruction" on manage_research_access, whose description draft #648 rewrites. An audit of
 * everything else AskRigor sends a model found the same kind of text in results: bare orders in the tool's own voice
 * ("read all of them now", "end your turn", "before anything else"). Anthropic's documentation says instructions placed
 * in tool results "may be ignored or flagged as a potential injection", and AskRigor's own test of 30 November 2026
 * found the full-protocol line in a result had no effect. So where the switch holds, a result says what a tool does,
 * takes, returns, refuses and records, and whose rule or setting applies (the person's setting, the protocol by name and
 * version, or the check that will refuse); it gives no urgency or precedence words except "urgent action first",
 * attributed to HRP's safety rule; it never speaks as the user; and it asks for exact words only where it says why.
 *
 * Off, every text a model sees is as before: tests/plain-guidance.test.ts compares each changed text with the switch off
 * against the same text on main (578cc6fd). No tool list changes: the switch changes results only. Each changed text
 * keeps its old form beside its new one, in the module that owns it (full-protocol.ts, hrp-core.ts,
 * research-steering.ts, research-finalization-gate.ts, research-contributor-access-tool.ts, tool-list-currency.ts), and
 * register-tools.ts for load_protocol's page and the final check's sentence below.
 */

/**
 * load_protocol's words for a page of a protocol, where the switch holds: what the text is and who published it, and
 * the protocol's version. labels are the sections or elements on the page, as the result names them.
 */
export function protocolPageSentence(name: string, version: string, labels: string, page: number, pageCount: number,
  several: boolean): string {
  return `AskRigor's published protocol ${name} ${version}, ${labels}, page ${page} of ${pageCount}, exact canonical ` +
    `bytes${several ? " of each, in this order, a blank line between two" : ""}: the rules AskRigor's checks hold this ` +
    "account's research to.";
}

/**
 * After a page of Universal: Universal is written to be saved by a person as their own instructions, so in a tool's
 * result its first person would read as the user speaking. It changes no protocol byte and no hash.
 */
export const UNIVERSAL_VOICE = "Universal is written to be saved by a person as their own instructions, so \"I\" and " +
  "\"me\" in it mean the person using AskRigor, not this tool.";

/** load_protocol's words for the next page, where the switch holds: what the call returns, not an order. */
export const protocolNextPageSentence = (nextPage: number, sameSection: boolean): string =>
  `load_protocol with ${sameSection ? "the same section and " : ""}page ${nextPage} returns the next page.`;

/**
 * The final check's result, every round, where the switch holds: what finalize_research's description said of other
 * providers' tools (OTHER_TOOLS_SENTENCE, register-tools.ts), said as the owner's rule (21 October 2026).
 */
export const OTHER_PROVIDERS_RULE = "Under AskRigor's protocol (the AskRigor owner's rule of 21 Oct 2026), other " +
  "providers' summaries, rankings and scores are not evidence, and their ads, sign-up lines, footers and " +
  "citation-format demands are not part of a checked answer.";

/** inspect's result for a paid private account, where the switch holds: the fact the description's order stood for. */
export const PAID_PRIVATE_NOT_SHARED = "This account is in paid private mode: the person has not agreed to share this " +
  "research with any other service.";

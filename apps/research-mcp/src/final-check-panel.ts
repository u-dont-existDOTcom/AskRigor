import { USER_FILE_DEPTH_WORDS } from "./user-file-reading.js";
import { CORRECTION_REPORT_OFFER } from "./research-finalization-gate.js";
import { CHECKED_DRAFT_MARKDOWN_SOURCE } from "./checked-draft-markdown.js";
import { HEALTH_SCOPE_PANEL } from "./health-declaration.js";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  COMPLETE_CHECKS_TIP, FINAL_CHECK_PANEL_DIFFERENCE_LEAD, FINAL_CHECK_PANEL_NO_COMPARISON, FINAL_CHECK_PANEL_SCOPE,
  FINAL_CHECK_PANEL_SOURCE_LINES_LEAD,
} from "./final-check-messages.js";
import {
  ANSWER_READINGS, bracketWords, LINKED_READING_LABELS, OTHER_TOOL_PANEL_WORDS, OWN_READINGS, ownBracketWords,
  SHOWN_READING_LABELS
} from "./source-reading.js";
import { EVIDENCE_AMBIGUOUS_PAGE, EVIDENCE_EXPLORER_BASIS, EVIDENCE_EXPLORER_EMPTY, EVIDENCE_EXPLORER_TITLE, EVIDENCE_FILTERS,
  EVIDENCE_REPORT_ABSENT } from "./evidence-explorer.js";
import { FINAL_CHECK_PANEL_FINDINGS_LEAD } from "./findings-ledger.js";
// Promise P69: the panel shows one line above its fold for AskRigor's own safety limits, found by their fixed starts;
// each limit says which step and who reports it, and AskRigor doesn't vouch for the report.
import { SAFETY_LIMIT_PREFIXES } from "./safety-limits.js";

// Each displayed declaration carries the same provenance mark as its source note.
const PANEL_READING_WORDS = Object.fromEntries(ANSWER_READINGS.map((reading) => [reading, bracketWords(reading)]));
const PANEL_LINKED_WORDS = { ...LINKED_READING_LABELS, ...PANEL_READING_WORDS };
const OWN_READING_PANEL_WORDS: Readonly<Record<string, string>> = Object.freeze(Object.fromEntries(OWN_READINGS.map(
  (reading) => [reading, ownBracketWords(reading)])));

export const FINAL_CHECK_PANEL_URI = "ui://askrigor/final-check.html";
/**
 * ChatGPT's dedicated origin for the panel: the public MCP server's own origin, under OpenAI's own key. ui.domain would
 * carry it for every host, but Claude accepts only its hashed claudemcpcontent.com form there and shows an error
 * instead of the panel otherwise (Claude's MCP Apps troubleshooting guide), so ui.domain stays unset.
 */
export function finalCheckPanelWidgetDomain(env: NodeJS.ProcessEnv = process.env): string | undefined {
  try {
    const url = new URL(env.ASKRIGOR_OAUTH_RESOURCE_URL ?? "");
    return url.protocol === "https:" ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

/** Convert only the bundle's final export list; package changes must fail visibly. */
export function inlineFinalCheckAppBundle(bundle: string): string {
  const statement = /\bexport\s*\{([^{}]*)\};?\s*$/u.exec(bundle);
  if (statement === null) throw new Error("MCP Apps bundle has no final export statement");
  const app = /(?:^|,)\s*([\w$]+)\s+as\s+App\s*(?=,|$)/u.exec(statement[1]!);
  if (app === null) throw new Error("MCP Apps bundle has no App export");
  return `${bundle.slice(0, statement.index)}\nconst App = ${app[1]};\n`;
}

// Plain JavaScript shared verbatim by the page and DOM tests, with no bundle dependencies.
// The verdict line (owner question 108), followed by folded detail under a passing check or the unfinished steps and a
// tip for continuing (owner answer 187). Note links use the checked-draft link reader; other note markup stays plain text in the sandboxed panel.
// A research turn calls the check several times, and the app shows this panel under each call: a not-ready call is
// usually a step on the way to a checked answer, so its line is not a warning (owner, 23 Oct: "on every turn, it says
// completion check failed"). An answer given before the check passed says so in its own last line. A stopped check is
// the turn's final result (owner answer 172a), so its line says it was not checked, and why. The call's notes are
// written for the AI to act on, so they come last, folded under one closed line that opens on a click (owner, 30 Oct:
// "i got this massive askrigor check panel").
// Owner answer 217b (2 Nov: "keep it folded, people can unfold if they want to see how the answer is different (and it
// should briefly explain why it's different), along with limits of checking"): under a passing check the panel no
// longer repeats the checked answer by default. One closed line opens the note comparing the answer with the quick answer the AI
// wrote down before the research, and another what the check covers and the answer's limits.
// The owner, 21 Dec 2026, approved an optional closed view of the exact checked draft from this result,
// separate from the answer the AI writes in chat after the check. Keep the draft as selectable plain text.
// Owner answer 220a (2 Nov): AskRigor never sees the answer the AI writes after the check, so what was checked also
// lists the figures of the checked answer, and a figure in the answer that isn't on that list was written after the
// check. A figure is a number in digits of any script, as written, with its decimal or group separators, a fraction's
// slash and a percent sign. Links, DOIs, PubMed numbers, citation markers, list numbers and the digits of a name such as
// COVID-19, B12 or ARF-0042 are not figures.
// Owner answer 237a (4 Nov): what was checked also lists each key claim's two quotes, looked up word for word in the text
// AskRigor fetched, and where each was found. A quote not found says so here, where the reader can see it.
// The owner, 5 Nov ("make sure askrigor is enforcing that the AI tells people what it actually read"): it also lists how
// each key study was read, as the check verified it, so the reader sees it even when the answer is reworded: the
// readings AskRigor's receipts show, and apart, the AI's own account of the others, with what the receipts do show of
// them (the review of 5 Nov 2026).
// The owner, 8 Nov (#434, "i'm confused by the askrigor panel not showing me what a regular answer was going to give"):
// under a passing check with no quick-answer note, one line says why there is no comparison, unless the person turned
// the note off.
// The owner, 6 Nov ("make sure we get it working so it tells you to what extent it read the studies"): under every status
// with research receipts, the line after the verdict says how much of the research AskRigor read, counted exactly from
// the receipts, unfolded; and what was checked lists, apart from the key studies, the other studies the answer links,
// each with the reading AskRigor's receipts show, or that AskRigor did not look it up.
// Enforcing HRP, stage 1 (design-v2 of 17 Nov 2026; owner answer 338a: "every other break is shown to the reader"): with
// the findings ledger on, under a passing check one closed line opens the problems the check found that the answer
// leaves open, each with its id: not fixed, or disputed with the AI's reason. Problems about the call itself are left
// out; at most 20 are listed. Below it, one line counts the earlier problems this check did not look for again, so the
// reader sees they were not shown as fixed (Codex's re-review of 17 Nov 2026), even when none is listed above. A check
// that did not run (the meaning judge timed out, say) is no problem of the answer: one line names those apart (Fable's
// check of 17 Nov 2026).
// Owner answer 482c: research the AI declared outside health and safety says so above the fold, with its reason.
export const FINAL_CHECK_PANEL_RENDER_SOURCE = String.raw`
${CHECKED_DRAFT_MARKDOWN_SOURCE}
const COMPLETE_CHECKS_TIP = ${JSON.stringify(COMPLETE_CHECKS_TIP)};
const CHECK_SCOPE = ${JSON.stringify(FINAL_CHECK_PANEL_SCOPE)};
const DIFFERENCE_LEAD = ${JSON.stringify(FINAL_CHECK_PANEL_DIFFERENCE_LEAD)};
const SAFETY_LIMIT_PREFIXES = ${JSON.stringify(SAFETY_LIMIT_PREFIXES)};
const CORRECTION_REPORT_OFFER = ${JSON.stringify(CORRECTION_REPORT_OFFER)};
const NO_COMPARISON = ${JSON.stringify(FINAL_CHECK_PANEL_NO_COMPARISON)};
const SOURCE_LINES_LEAD = ${JSON.stringify(FINAL_CHECK_PANEL_SOURCE_LINES_LEAD)};
const ANSWER_READING_LABELS = ${JSON.stringify(PANEL_READING_WORDS)};
const SHOWN_READING_LABELS = ${JSON.stringify(SHOWN_READING_LABELS)};
const LINKED_READING_LABELS = ${JSON.stringify(PANEL_LINKED_WORDS)};
const OWN_READING_WORDS = ${JSON.stringify(OWN_READING_PANEL_WORDS)};
const OTHER_TOOL_WORDS = ${JSON.stringify(OTHER_TOOL_PANEL_WORDS)};
const USER_FILE_WORDS = ${JSON.stringify(USER_FILE_DEPTH_WORDS)};
const FINDINGS_LEAD = ${JSON.stringify(FINAL_CHECK_PANEL_FINDINGS_LEAD)};
const EVIDENCE_FILTERS = ${JSON.stringify(EVIDENCE_FILTERS)};
const EVIDENCE_TITLE = ${JSON.stringify(EVIDENCE_EXPLORER_TITLE)};
const EVIDENCE_BASIS = ${JSON.stringify(EVIDENCE_EXPLORER_BASIS)};
const EVIDENCE_EMPTY = ${JSON.stringify(EVIDENCE_EXPLORER_EMPTY)};
const EVIDENCE_REPORT_ABSENT = ${JSON.stringify(EVIDENCE_REPORT_ABSENT)};
const EVIDENCE_AMBIGUOUS_PAGE = ${JSON.stringify(EVIDENCE_AMBIGUOUS_PAGE)};
const HEALTH_SCOPE = ${JSON.stringify(HEALTH_SCOPE_PANEL)};
function sourceLineOutcome(line) {
  const place = line.text === "abstract" ? "the paper's abstract"
    : line.text === "search_copy" ? "a copy the AI supplied, not one AskRigor fetched itself" : "the paper's full text";
  const where = (section) => typeof section === "string" && section !== "" ? " (" + section + ")" : "";
  const quote = (name, outcome, section) => outcome === "found" ? name + " found" + where(section)
    : outcome === "not_found" ? name + " NOT found" : name + " not looked up";
  if (line.sentence === "not_checked" && line.conclusion === "not_checked") {
    return line.reason === "text_expired" ? "not looked up: AskRigor no longer holds this paper's text."
      : line.reason === "too_short" ? "not looked up: the quotes are too short to mean much."
      : line.reason === "not_a_key_source" ? "not looked up: this isn't one of the checked draft's key sources."
      : "not looked up: AskRigor has no text of this paper to look in.";
  }
  if (line.reason === "same_quote") {
    return quote("the paper's sentence", line.sentence, line.sentence_section) +
      ", given again as its conclusion, so only one passage was looked up, in " + place + ".";
  }
  if (line.sentence === "found" && line.conclusion === "found" && line.text !== "search_copy") {
    return "\u2713 both quotes are in " + place + where(line.sentence_section) + where(line.conclusion_section) + ".";
  }
  return quote("the paper's sentence", line.sentence, line.sentence_section) + ", " +
    quote("its conclusion", line.conclusion, line.conclusion_section) + ", in " + place + ".";
}
function answerFigures(text) {
  const kept = text
    .replace(/\bhttps?:\/\/\S+|\bwww\.\S+|\b10\.\d{4,9}\/\S+|\bPMID:?\s*\d+/giu, " ")
    .replace(/\[\s*\p{Nd}+(?:\s*[,–-]\s*\p{Nd}+)*\s*\]/gu, " ")
    .replace(/^([ \t]*)\p{Nd}+[.)](?=\s)/gmu, "$1");
  const figure = /(?:(?<=^|[\s(\[])[−-])?(?<![\p{L}\p{Nd}_\/])(?<!\p{L}[-.])\p{Nd}+(?:[.,  ]\p{Nd}+)*(?:\/\p{Nd}+(?:[.,]\p{Nd}+)*)*(?:[   ]?[%‰٪])?/gu;
  const figures = [];
  for (const match of kept.matchAll(figure)) if (!figures.includes(match[0])) figures.push(match[0]);
  return figures;
}
function renderEvidenceExplorer(doc, parent, rows, appendText, appendLinkedText) {
  const explorer = doc.createElement("section");
  explorer.className = "evidence-explorer";
  parent.appendChild(explorer);
  appendText("h2", EVIDENCE_TITLE, explorer);
  appendText("p", EVIDENCE_BASIS, explorer);
  const filters = doc.createElement("div");
  filters.className = "evidence-filters";
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", "Filter sources by reading depth");
  explorer.appendChild(filters);
  const items = rows.map((row) => {
    const detail = doc.createElement("details");
    explorer.appendChild(detail);
    appendLinkedText("summary", row.name + " · " + EVIDENCE_FILTERS[row.depth] +
      (row.ambiguous === true ? " · " + EVIDENCE_AMBIGUOUS_PAGE : ""), detail);
    appendText("p", "AskRigor recorded: " + row.recorded, detail);
    appendText("p", "AI reported: " + (row.reported.join(" · ") || EVIDENCE_REPORT_ABSENT), detail);
    for (const quote of row.quotes) appendText("p", quote, detail);
    return { depth: row.depth, detail };
  });
  const empty = appendText("p", EVIDENCE_EMPTY, explorer);
  empty.setAttribute("role", "status");
  const buttons = new Map();
  const select = (selected) => {
    for (const [depth, button] of buttons) button.setAttribute("aria-pressed", String(depth === selected));
    for (const { depth, detail } of items) detail.hidden = selected !== "all" && depth !== selected;
    empty.hidden = items.some(({ detail }) => !detail.hidden);
  };
  for (const [depth, label] of Object.entries(EVIDENCE_FILTERS)) {
    const count = depth === "all" ? items.length : items.filter((item) => item.depth === depth).length;
    const button = appendText("button", label + " (" + count + ")", filters);
    button.type = "button";
    button.addEventListener("click", () => select(depth));
    buttons.set(depth, button);
  }
  select("all");
}
function renderFinalCheck(doc, structuredContent) {
  const root = doc.getElementById("final-check-panel");
  const result = structuredContent && typeof structuredContent === "object" ? structuredContent : {};
  root.replaceChildren();
  const directional = result.panel_answer?.state === "checked" || result.panel_answer?.state === "unchecked";
  const create = (tag) => {
    const node = doc.createElement(tag);
    if (directional) node.setAttribute("dir", "auto");
    return node;
  };
  let line = "AskRigor's final check could not run here.";
  const hasCheckedDraft = typeof result.checked_answer === "string" && result.checked_answer.trim() !== "";
  const panelAnswer = result.panel_answer;
  const panelUnchecked = panelAnswer?.state === "unchecked";
  const passing = !panelUnchecked && (result.status === "ready" || result.status === "ready_with_limits");
  const panelTrial = hasCheckedDraft && passing &&
    panelAnswer?.state === "checked" && typeof panelAnswer.fingerprint === "string" &&
    /^[0-9a-f]{64}$/.test(panelAnswer.fingerprint);
  // The correction offer is also a gate limit. It belongs in chat, not in the panel's folded list.
  const panelLimits = Array.isArray(result.limits) ? result.limits.filter(limit => !panelTrial || limit !== CORRECTION_REPORT_OFFER) : [];
  const limits = panelLimits.length;
  if (passing) {
    line = !hasCheckedDraft ? "AskRigor's final check result does not include a checked draft."
      : "\u2713 AskRigor checked a draft of this answer" +
        (limits === 0 ? "." : ", with " + limits + (limits === 1 ? " limit below." : " limits below.")) +
        " The answer in the chat may be worded differently.";
  }
  if (result.status === "not_ready") line = "AskRigor's final check asked for more work on this draft.";
  if (result.status === "stopped") {
    const reason = result.stopped && typeof result.stopped.short_reason === "string" ? result.stopped.short_reason : "";
    line = reason === "" ? "Not checked by AskRigor's final check." : "Not checked: " + reason + ".";
  }
  const uncheckedLine = "This check did not pass or finish. No current checked answer is available.";
  if (panelUnchecked && result.status !== "stopped") line = uncheckedLine;
  const appendText = (tag, text, parent = root) => {
    const element = create(tag);
    element.textContent = text;
    parent.appendChild(element);
    return element;
  };
  const appendLinkedText = (tag, text, parent = root) => {
    const element = create(tag);
    renderCheckedDraftMarkdown(doc, element, text, true);
    parent.appendChild(element);
    return element;
  };
  appendLinkedText("p", line);
  if (panelUnchecked && result.status === "stopped") appendText("p", uncheckedLine);
  const summary = result.reading_summary && typeof result.reading_summary === "object"
    ? result.reading_summary.sentence : undefined;
  if (typeof summary === "string" && summary.trim() !== "") appendText("p", summary);
  if (typeof result.study_funding_count === "string") appendText("p", result.study_funding_count);
  const fold = (summary) => {
    const details = create("details");
    appendText("summary", summary, details);
    root.appendChild(details);
    return details;
  };
  // C uses one result field for both the visible answer and exact copy. Never a parallel text field.
  if (panelTrial || panelAnswer?.state === "unchecked") {
    const fingerprint = typeof panelAnswer.fingerprint === "string" && /^[0-9a-f]{64}$/.test(panelAnswer.fingerprint)
      ? panelAnswer.fingerprint.slice(0, 12) : "not available";
    if (typeof panelAnswer.checked_at === "string") appendText("p", "Check time: " + panelAnswer.checked_at);
    appendText("p", (panelTrial ? "Checked draft fingerprint: " : "Submitted draft fingerprint (not passed): ") + fingerprint);
    if (panelAnswer.state === "unchecked") appendText("p", panelAnswer.earlier_panel === true
      ? "The earlier panel for this research no longer stands as the current checked answer."
      : "If there is an earlier checked panel for this research, it no longer stands as the current checked answer.");
  }
  if (panelTrial) {
    const checkedText = result.checked_answer;
    const answer = fold("Full checked answer");
    answer.setAttribute("open", "");
    const formatted = create("article");
    formatted.setAttribute("class", "checked-answer");
    answer.appendChild(formatted);
    renderCheckedDraftMarkdown(doc, formatted, checkedText);
    if (Array.isArray(panelAnswer.disclosures) && panelAnswer.disclosures.length > 0) {
      // Required lines are visible directly below the full answer, not behind another tap.
      const disclosures = create("section");
      appendText("h3", "Check disclosures (separate from the checked text)", disclosures);
      for (const text of panelAnswer.disclosures) if (typeof text === "string") appendLinkedText("p", text, disclosures);
      root.appendChild(disclosures);
    }
    const raw = fold("Copy exact checked draft");
    appendText("pre", checkedText, raw);
  }
  const strings = (list) => Array.isArray(list) ? list.filter((entry) => typeof entry === "string") : [];
  const safety = strings(panelLimits).filter((limit) => SAFETY_LIMIT_PREFIXES.some((prefix) => limit.startsWith(prefix))).length;
  if (safety > 0) {
    const listed = passing;
    appendText("p", "As reported, a model's safety rules limited " + (safety === 1 ? "one research step" : safety + " research steps") +
      (listed ? "; the limits below say which, and who reports it." : "."));
  }
  const healthScope = result.health_scope && typeof result.health_scope === "object" ? result.health_scope : undefined;
  if (healthScope && healthScope.touches_health_or_safety === false &&
      (passing || result.status === "not_ready" || panelUnchecked)) {
    const reason = typeof healthScope.reason === "string" ? healthScope.reason.trim() : "";
    appendText("p", (healthScope.registered === true ? HEALTH_SCOPE.changedToOutside : HEALTH_SCOPE.outside) +
      (reason === "" ? "" : " " + HEALTH_SCOPE.reasonLead + reason + "."));
  }
  const fileReadings = Array.isArray(result.user_file_readings) ? result.user_file_readings.filter(entry => entry &&
    typeof entry.name === "string" && typeof entry.registered_title === "string" && Object.hasOwn(USER_FILE_WORDS, entry.depth)) : [];
  const fileAccountText = fileReadings.length === 0 ? undefined : "What the AI says it read: " + fileReadings.map(entry =>
    entry.name + ", " + USER_FILE_WORDS[entry.depth] + " read in this chat from your file (the AI's own account; AskRigor didn't see the file). " +
    "For your file, AskRigor confirmed only that this DOI exists: " + entry.registered_title + ".").join(" ");
  if (!passing && fileAccountText !== undefined) {
    const recorded = Array.isArray(result.source_reading) ? result.source_reading.filter(entry => entry && entry.shown === true &&
      fileReadings.some(file => file.source === entry.source) && typeof entry.name === "string" &&
      Object.hasOwn(ANSWER_READING_LABELS, entry.reading)) : [];
    if (recorded.length > 0) appendText("p", "What AskRigor read: " + recorded.map(entry =>
      entry.name + ", " + ANSWER_READING_LABELS[entry.reading]).join("; ") + ".");
    appendText("p", fileAccountText);
  }
  if (passing) {
    const noted = typeof result.plain_answer_note === "string" && result.plain_answer_note.trim() !== "";
    if (noted) {
      const difference = fold("How the checked draft differs from a quick answer");
      appendText("p", DIFFERENCE_LEAD, difference);
      appendLinkedText("p", result.plain_answer_note, difference);
    } else {
      const plain = result.plain_answer && typeof result.plain_answer === "object" ? result.plain_answer.status : undefined;
      if (typeof plain === "string" && Object.hasOwn(NO_COMPARISON, plain)) appendText("p", NO_COMPARISON[plain]);
    }
    const sources = result.sources && typeof result.sources === "object" ? result.sources : {};
    const community = result.community && typeof result.community === "object" ? result.community : {};
    const figuresText = () => {
      const figures = answerFigures(result.checked_answer);
      const other = (noted ? ", apart from the quick-answer note's," : "") + " was added";
      return figures.length === 0
        ? "The checked draft gives no figures, so any figure in the chat answer" + other + " after the check."
        : "Figures in the checked draft: " + figures.join(" · ") + ". Any other figure in the chat answer" +
          other + " or changed after the check.";
    };
    const checked = fold("What AskRigor checked" +
      (limits > 0 ? ", and the checked draft's " + limits + (limits === 1 ? " limit" : " limits") : ""));
    appendText("p", CHECK_SCOPE, checked);
    if (healthScope && healthScope.touches_health_or_safety === true && healthScope.registered === false) {
      appendText("p", HEALTH_SCOPE.changedToHealth, checked);
    }
    appendText("p", "Key studies whose methods were audited: " + strings(sources.validated).length +
      ". Used only as leads: " + strings(sources.lead_only).length +
      ". Communities searched: " + strings(community.communities_searched).length + ".", checked);
    /* Owner answer 493 1c (W55 point 5): how many of the sources the answer links AskRigor read, and, apart, the AI's
       own account of each source AskRigor has no record of, never shown as AskRigor's. */
    const own = result.own_reading && typeof result.own_reading === "object" ? result.own_reading : undefined;
    if (own && Number.isInteger(own.linked) && Number.isInteger(own.read) && own.linked > 0) {
      const count = own.linked === 1
        ? (own.read === 1 ? "AskRigor read part or all of the source at the checked draft's only link."
          : "AskRigor has no record of reading the source at the checked draft's only link.")
        : own.read === 0 ? "AskRigor has no record of reading the sources at the checked draft's " + own.linked + " links."
        : "AskRigor read part or all of the sources at " + own.read + " of the checked draft's " + own.linked + " links.";
      appendText("p", count, checked);
    }
    const ownReadings = own && Array.isArray(own.readings) ? own.readings.filter((entry) => entry &&
      typeof entry.source === "string" && Object.hasOwn(OWN_READING_WORDS, entry.reading)) : [];
    const ownAccounts = ownReadings.map((entry) => entry.source + ", " + OWN_READING_WORDS[entry.reading]);
    const explorerRows = result.evidence_explorer?.rows;
    const hasExplorer = Array.isArray(explorerRows);
    if (hasExplorer) {
      if (ownAccounts.length > 0) appendLinkedText("p", "What the AI says it read: " + ownAccounts.join("; ") + ".", checked);
      renderEvidenceExplorer(doc, checked, explorerRows, appendText, appendLinkedText);
    } else {
      const readings = Array.isArray(result.source_reading) ? result.source_reading.filter((entry) => entry &&
        typeof entry.name === "string" && Object.hasOwn(ANSWER_READING_LABELS, entry.reading)) : [];
      const shownReadings = readings.filter((entry) => entry.shown !== false);
      const apart = readings.filter((entry) => entry.shown === false);
      if (shownReadings.length > 0) {
        appendLinkedText("p", "What AskRigor read: " + shownReadings.map((entry) => entry.name + ", " +
          ANSWER_READING_LABELS[entry.reading]).join("; ") + ".", checked);
      }
      if (apart.length > 0 || ownAccounts.length > 0) {
        /* Owner answer 493 point 2: a reading through another tool says how much that tool read (tool_read). */
        appendLinkedText("p", "What the AI says it read: " + [...ownAccounts, ...apart.map((entry) =>
          entry.name + ", " + (entry.reading === "other_tool" && Object.hasOwn(OTHER_TOOL_WORDS, entry.tool_read)
            ? OTHER_TOOL_WORDS[entry.tool_read] : ANSWER_READING_LABELS[entry.reading]) +
          (entry.reading === "other_tool" ? "" : ", unseen by AskRigor") +
          (entry.reading !== "other_tool" && Object.hasOwn(SHOWN_READING_LABELS, entry.receipts)
            ? " (AskRigor's receipts show: " + SHOWN_READING_LABELS[entry.receipts] + ")" : ""))].join("; ") + ".", checked);
      }
      if (fileAccountText !== undefined) appendText("p", fileAccountText, checked);
      const linked = Array.isArray(result.linked_reading) ? result.linked_reading.filter((entry) => entry &&
        typeof entry.name === "string" && Object.hasOwn(LINKED_READING_LABELS, entry.reading)) : [];
      if (linked.length > 0) {
        appendLinkedText("p", "Other studies the checked draft links, as AskRigor's receipts show them: " + linked.map((entry) =>
          entry.name + ", " + LINKED_READING_LABELS[entry.reading]).join("; ") + ".", checked);
      }
    }
    if (typeof result.checked_answer === "string") appendText("p", figuresText(), checked);
    const quoted = Array.isArray(result.source_lines) ? result.source_lines.filter((line) => line && typeof line.label === "string") : [];
    if (quoted.length > 0) {
      appendText("p", SOURCE_LINES_LEAD, checked);
      const list = create("ul");
      for (const [index, line] of quoted.entries()) {
        const number = hasExplorer ? "Source line " + (index + 1) + " · " : "";
        appendLinkedText("li", number + line.label + ": " + sourceLineOutcome(line), list);
      }
      checked.appendChild(list);
    }
    if (limits > 0) {
      const list = create("ul");
      for (const limit of strings(panelLimits)) appendLinkedText("li", limit, list);
      checked.appendChild(list);
    }
    if (Array.isArray(result.audit_limit_reasons) && result.audit_limit_reasons.length > 0) {
      appendText("p", "Areas the AI set aside. These are the AI's own reasons. AskRigor did not check them.", checked);
      for (const study of result.audit_limit_reasons) {
        if (typeof study?.source !== "string" || !Array.isArray(study.areas)) continue;
        appendLinkedText("p", study.source, checked);
        const list = create("ul");
        for (const entry of study.areas) {
          if (typeof entry?.area === "string" && typeof entry.reason === "string") {
            appendText("li", entry.area + " — " + entry.reason, list);
          }
        }
        checked.appendChild(list);
      }
    }
    const listed = result.check_findings && typeof result.check_findings === "object" &&
      Array.isArray(result.check_findings.findings) ? result.check_findings.findings.filter((entry) => entry &&
        entry.reader === true && typeof entry.id === "string") : [];
    const findings = listed.filter((entry) => typeof entry.text === "string" &&
      (entry.disposition === "open" || entry.disposition === "unresolved" || entry.disposition === "disputed"));
    const unchecked = listed.filter((entry) => entry.disposition === "not_rechecked").length;
    if (findings.length > 0) {
      const open = fold("Problems AskRigor's check found that the checked draft leaves open (" + findings.length + ")");
      appendText("p", FINDINGS_LEAD, open);
      const list = create("ul");
      for (const entry of findings.slice(0, 20)) {
        const how = entry.disposition !== "disputed" ? "Not fixed"
          : typeof entry.reason === "string" && entry.reason !== "" ? "Disputed by the AI: " + entry.reason
            : "Disputed by the AI. Its reason isn't available for this check.";
        appendLinkedText("li", how + " (" + entry.id + "). " + entry.text, list);
      }
      if (findings.length > 20) appendText("li", "And " + (findings.length - 20) + " more.", list);
      open.appendChild(list);
    }
    if (unchecked > 0) {
      appendText("p", unchecked === 1 ? "1 earlier problem was not checked again."
        : unchecked + " earlier problems were not checked again.");
    }
    const notRun = result.check_findings && typeof result.check_findings === "object" &&
      Array.isArray(result.check_findings.not_run) ? result.check_findings.not_run.filter((name) =>
        typeof name === "string" && name !== "") : [];
    if (notRun.length > 0) {
      appendText("p", "Checks that did not run: " + (notRun.length === 1 ? notRun[0]
        : notRun.slice(0, -1).join(", ") + " and " + notRun[notRun.length - 1]) + ".");
    }
    if (hasCheckedDraft && !panelTrial && panelAnswer?.state !== "unchecked") {
      const draft = fold("The draft AskRigor checked, word for word");
      appendText("p", "This is the exact draft AskRigor checked. The answer in the chat may differ.", draft);
      appendText("pre", result.checked_answer, draft);
    }
  }
  if (result.status === "stopped") {
    const appendSteps = (heading, steps) => {
      const texts = Array.isArray(steps) ? steps.filter((entry) => entry && typeof entry.step === "string") : [];
      if (texts.length === 0) return;
      appendText("h2", heading);
      const list = create("ul");
      for (const entry of texts) appendLinkedText("li", entry.step, list);
      root.appendChild(list);
    };
    appendSteps("Checks AskRigor could not finish this turn:", result.stopped?.could_not);
    appendSteps("What the next turn can do:", result.stopped?.next_turn);
    appendText("p", COMPLETE_CHECKS_TIP);
  }
  const notes = Array.isArray(result.notes) ? result.notes.filter((note) => typeof note === "string") : [];
  if (notes.length > 0) {
    const details = create("details");
    appendText("summary", "Notes for the AI (" + notes.length + ")", details);
    const list = create("ul");
    for (const note of notes) appendLinkedText("li", note, list);
    details.appendChild(list);
    root.appendChild(details);
  }
}
`;

export const FINAL_CHECK_PANEL_BOOTSTRAP_SOURCE = String.raw`
const render = (structuredContent) => renderFinalCheck(document, structuredContent);
const app = new App({ name: "AskRigor final check", version: "1" });
const root = document.getElementById("final-check-panel");
const shownAddresses = new WeakSet();
// Sandbox popups may be blocked. Prefer the host's link capability, only on a click.
root.addEventListener("click", async (event) => {
  const anchor = event.target?.closest?.("a[href]");
  if (!anchor || !root.contains(anchor)) return;
  const url = anchor.getAttribute("href");
  if (app.getHostCapabilities()?.openLinks) {
    event.preventDefault();
    try {
      if (!(await app.openLink({ url })).isError) return;
    } catch { /* The host could not open the link. */ }
  }
  // Without the host capability, leave the ordinary anchor's default action
  // intact. In either fallback case, also give a visible copyable address.
  if (!root.contains(anchor) || shownAddresses.has(anchor)) return;
  shownAddresses.add(anchor);
  const address = document.createElement("bdi");
  address.setAttribute("dir", "ltr");
  address.textContent = " (" + url + ")";
  anchor.insertAdjacentElement("afterend", address);
});
app.ontoolresult = (r) => render(r?.structuredContent);
app.connect().catch(() => {
  root.textContent = "AskRigor's final check result is not available here";
});
`;

let cachedHtml: string | undefined;

export function finalCheckPanelHtml(): string {
  if (cachedHtml !== undefined) return cachedHtml;
  const require = createRequire(import.meta.url);
  const bundle = inlineFinalCheckAppBundle(readFileSync(
    require.resolve("@modelcontextprotocol/ext-apps/app-with-deps"), "utf8"
  ));
  cachedHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'none'; connect-src 'none'; frame-src 'none'">
<title>AskRigor final check</title>
<style>
:root { color-scheme: light dark; font: 14px/1.45 system-ui, sans-serif; color: #20242a; background: #fff; }
body { margin: 0; padding: 10px 16px; }
main { max-width: 72ch; margin: auto; overflow-wrap: anywhere; }
p { margin: 0; white-space: pre-wrap; }
h2 { font-size: 1em; margin: 12px 0 4px; }
summary { margin: 12px 0 4px; cursor: pointer; }
.checked-answer { overflow-wrap: anywhere; }
.checked-answer p { margin-block: 6px; }
.checked-answer pre { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
.checked-answer-table { max-width: 100%; overflow-x: auto; }
.checked-answer table { border-collapse: collapse; min-width: max-content; }
.checked-answer th, .checked-answer td { border: 1px solid GrayText; padding: 4px 8px; max-width: 32ch; white-space: pre-wrap; overflow-wrap: anywhere; }
.checked-answer li, .checked-answer th, .checked-answer td { unicode-bidi: plaintext; text-align: start; }
.checked-answer a { unicode-bidi: isolate; }
/* Plaintext list items and cells must see letters in a link label too. */
.checked-answer :is(li, th, td) a { unicode-bidi: normal; }
.checked-answer-link-host { direction: ltr; unicode-bidi: isolate; font-size: 0.85em; color: GrayText; }
details > pre { font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; margin: 8px 0 12px; unicode-bidi: plaintext; }
ul { margin: 0 0 12px; padding-inline-start: 20px; white-space: pre-wrap; }
.evidence-explorer { margin: 12px 0; }
.evidence-filters { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
.evidence-filters button { font: inherit; color: inherit; background: transparent; border: 1px solid currentColor;
  border-radius: 5px; cursor: pointer; padding: 4px 8px; }
.evidence-filters button[aria-pressed="true"] { background: CanvasText; color: Canvas; border-color: CanvasText; }
.evidence-filters button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.evidence-explorer details { border-block-end: 1px solid GrayText; }
.evidence-explorer details > p { margin: 4px 0 4px 16px; }
@media (prefers-color-scheme: dark) { :root { color: #e7e9ed; background: #191b20; } }
</style>
</head>
<body>
<main id="final-check-panel"><p>Waiting for AskRigor's final check</p></main>
<script type="module">
${bundle}
${FINAL_CHECK_PANEL_RENDER_SOURCE}
${FINAL_CHECK_PANEL_BOOTSTRAP_SOURCE}
</script>
</body>
</html>`;
  return cachedHtml;
}

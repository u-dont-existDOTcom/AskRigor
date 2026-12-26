import { z } from "zod";
import MarkdownIt from "markdown-it";
import { NOT_PROSE } from "./displayed-prose.js";
import type { SourceReadingCheck } from "./source-reading.js";

// Companion guidance to existing HRP rules, not canonical protocol text or a new
// stage. The caller reads the evidence and judges meaning in the drafting work.
export const EFFECT_MAGNITUDE_GUIDANCE =
  "While drafting under HRP WordsAreNotSizes and AbsoluteImpact, identify each material directional outcome by meaning, " +
  "in any language, not by keywords. Give the magnitude alongside it in ordinary language: the measured endpoint, " +
  "amount and unit, comparator, group/denominator and follow-up as applicable, uncertainty and practical meaning. " +
  "Distinguish absolute from relative and change within a group from difference between groups; do not equate surrogate " +
  "changes with a meaningful outcome or zero observed events with no risk. Look in the available full text, tables, " +
  "figures and supplements for the number; prefer exact data to reading pixels. Label a figure-derived estimate as " +
  "approximate without false precision. A standardized difference (SMD, Cohen's d, Hedges' g) counts standard deviations: " +
  "say so in plain words; it has no maximum and is not a percentage, so never draw it on a bar or scale that looks capped. " +
  "0.2, 0.5 and 0.8 are rough conventions, not thresholds for what matters to patients; give the change on the original scale " +
  "where a source reports it. Say how many studies and people gave that estimate, not the whole review, and what was compared " +
  "with what. A scale with real limits, such as 0 to 10, may show them. If magnitude is not available, say so beside the directional claim and distinguish " +
  "missing reporting from limited access; never invent it. Optional later_inputs.effect_review with finalize_research: " +
  "{claims:[{source,claim,passage,state,detail,comparator,locator,precision}]}. Copy the key_sources id, claim and contiguous displayed " +
  "passage containing it; state quantified (detail: exact magnitude wording, comparator: exact comparison wording, locator: source location, precision: exact " +
  "or approximate_figure), magnitude_unavailable (detail: exact missing-magnitude wording, locator: where you looked), or " +
  "unresolved (omit detail, comparator, locator and precision). claims:[] declares you found no material directional outcomes. " +
  "This is caller-declared, advisory only; AskRigor checks the spans and whether the source has a verified reading receipt, not completeness, interpretation " +
  "or whether a claimed number is supported. No additional final-check round.";

const snippet = z.string().trim().min(1).max(1200);
const source = z.string().trim().min(1).max(300);
const common = { source, claim: snippet, passage: snippet };
const entry = z.discriminatedUnion("state", [
  z.object({ ...common, state: z.literal("quantified"), detail: snippet, comparator: snippet, locator: snippet,
    precision: z.enum(["exact", "approximate_figure"]) }).strict(),
  z.object({ ...common, state: z.literal("magnitude_unavailable"), detail: snippet, locator: snippet }).strict(),
  z.object({ ...common, state: z.literal("unresolved") }).strict(),
]);
const declaration = z.object({ claims: z.array(entry).max(50) }).strict();
const prefix = "Effect magnitude review: ";
// Use finalization's existing verified reading output. A search/identifier/lead
// receipt is not a reading, and an Atlas finding or external tool declaration
// is not a reading receipt for this research.
const textReadings = new Set<string>([
  "full_text_audited", "search_copy_audited", "full_text_read", "search_copy_read",
  "abstract_only", "conference_abstract", "partial_text",
]);

const markdown = new MarkdownIt({ html: true });
type MarkdownToken = ReturnType<typeof markdown.parse>[number];
const collapse = (text: string) => text.replace(/\s+/gu, " ").trim();
type DisplayedBlock = { text: string; row: boolean };

// Use the same visible-text projection for the answer and copied declarations.
// Preserve boundaries: no matching across paragraphs, list items or table rows.
// Links contribute only their labels; emphasis contributes only its text.
function inlineText(token: MarkdownToken): string {
  const children = token.children ?? [];
  // Raw HTML can hide its contents, so do not bind to that inline block.
  if (children.some(child => child.type === "html_inline")) return NOT_PROSE;
  return children.map(child => {
    if (child.type === "text") return child.content;
    if (child.type === "softbreak" || child.type === "hardbreak") return " ";
    if (child.type === "code_inline" || child.type === "image") return NOT_PROSE;
    return "";
  }).join("");
}

function normalBlocks(value: string): DisplayedBlock[] {
  const blocks: DisplayedBlock[] = [];
  let quoted = 0;
  let row: string[] | undefined;
  for (const token of markdown.parse(value, {})) {
    if (token.type === "blockquote_open") quoted++;
    if (token.type === "blockquote_close") quoted--;
    if (quoted) continue;
    if (token.type === "tr_open") row = [];
    if (token.type === "tr_close" && row) {
      blocks.push({ text: collapse(row.join(" ")), row: true });
      row = undefined;
    }
    if (token.type === "inline") {
      const text = inlineText(token);
      if (row) row.push(text);
      else blocks.push({ text: collapse(text), row: false });
    }
  }
  return blocks;
}

// A copied Markdown table row has no separator/header, so it normally parses
// as a paragraph. Only when matching a real answer row, also parse it as a
// standalone table header using Markdown's existing table parser.
function copiedForms(value: string, row: boolean): string[] {
  const ordinary = normalBlocks(value);
  const forms = ordinary.length === 1 ? [ordinary[0].text] : [];
  if (row && !value.includes("\n") && !value.includes("\r") && value.includes("|")) {
    const cells = value.trim().replace(/^\|/u, "").replace(/(?<!\\)\|$/u, "").split(/(?<!\\)\|/u);
    const separator = "| " + cells.map(() => "---").join(" | ") + " |";
    const table = normalBlocks(value + "\n" + separator);
    if (table.length === 1 && table[0].row) forms.push(table[0].text);
  }
  // Never concatenate multiple blocks from a declaration.
  return forms.filter(text => text.length > 0 && !text.includes(NOT_PROSE));
}

// These are notes about a declaration, not findings about the answer. Do not
// echo the caller's text (it can contain private material or instructions).
// Exact spans are checked within a single displayed block: hidden link targets,
// code, quoted sources, or a number in another paragraph cannot establish it.
export function effectMagnitudeNotes(raw: unknown, draft: string, keySources: readonly { id: string }[],
  sourceReadings: readonly SourceReadingCheck[]): string[] {
  // The input is opt-in. A missing declaration leaves the ordinary wire result unchanged.
  if (raw === undefined) return [];
  const parsed = declaration.safeParse(raw);
  if (!parsed.success) return [prefix + "invalid later_inputs.effect_review declaration; review not established."];
  const shown = normalBlocks(draft);
  const sources = new Set(keySources.map(({ id }) => id));
  const readSources = new Set(sourceReadings.filter(({ shown, reading, receipts }) =>
    (shown && textReadings.has(reading)) || (receipts !== undefined && textReadings.has(receipts)))
    .map(({ source }) => source));
  return parsed.data.claims.flatMap((item, index) => {
    const label = prefix + `claim ${index + 1}: `;
    if (!sources.has(item.source)) return [label + "source is not listed in key_sources."];
    const bindings = [false, true].flatMap(row => {
      const claims = copiedForms(item.claim, row);
      return copiedForms(item.passage, row)
        .filter(passage => shown.some(block => block.row === row && block.text.includes(passage)))
        .flatMap(passage => claims.filter(claim => passage.includes(claim)).map(claim => ({ passage, claim, row })));
    });
    if (!bindings.length) return [label + "declared claim and passage are not bound to one displayed answer block."];
    const problems: string[] = [];
    if (item.state === "unresolved") problems.push("caller declared magnitude unresolved.");
    else {
      const detail = item.detail;
      const withDetail = bindings.filter(binding => copiedForms(detail, binding.row)
        .some(text => binding.passage.includes(text) && !binding.claim.includes(text)));
      if (!withDetail.length) {
        const detailInPassage = bindings.some(binding => copiedForms(detail, binding.row)
          .some(text => binding.passage.includes(text)));
        problems.push(detailInPassage
          ? "declared detail is not distinct from the directional claim within the displayed passage."
          : "declared detail is not in the displayed passage.");
      }
      if (item.state === "quantified") {
        const comparator = item.comparator;
        if (!(withDetail.length ? withDetail : bindings).some(binding => copiedForms(comparator, binding.row)
          .some(text => binding.passage.includes(text)))) {
          problems.push("declared comparator is not in the displayed passage.");
        }
      }
    }
    if (!readSources.has(item.source)) problems.push("evidence reference does not resolve to a verified reading receipt.");
    return problems.length ? [label + problems.join(" ")] : [];
  });
}

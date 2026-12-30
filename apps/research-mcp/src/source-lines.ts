import { sectionKind, type AuditableDocumentIndex } from "@askrigor/sources";
import { z } from "zod";

import { figureText } from "./binary-results.js";
// A section is cut at whole characters, since the final check signs it into a receipt (the review of 5 November).
import { receiptText } from "./research-receipts.js";

/**
 * The source line (owner answer 237a, 4 November 2026; report "What people want from AI answers"): beside a key claim
 * the answer shows the paper's sentence, the paper's own conclusion and the strongest thing against it. People's top
 * want of an AI answer is that the source really says what the answer claims, and the final check only proved that a
 * paper exists and was read as deeply as declared.
 *
 * What is exact goes here: whether both quotes are in the text AskRigor fetched, compared in any language with no model.
 * That shows the words exist, not that they are fair, which is why the conclusion and the strongest thing against the
 * claim sit beside them. Whether they back the claim is meaning: the meaning judge reads that where it is on.
 *
 * Finding a quote or not never stops an answer, as the six blocking checks (owner answers 193a, 195a and 217b) don't
 * name it: a quote not found is a note, and the panel says so. Nothing here is stored. No line is looked up in a web
 * page but the Atlas news card's, in news/web-page.ts.
 */

export const SOURCE_LINE_LIMITS = { lines: 12, quote: 600, claim: 300, against: 500, section: 120 } as const;
// A quote this short says little, so finding it would say little: letters and digits, the same in any script.
const SHORTEST_QUOTE = 16;

export const sourceLineSchema = z.object({
  source: z.string().trim().min(1).max(200)
    .describe("The id of the key_sources entry this line rests on."),
  claim: z.string().trim().min(1).max(SOURCE_LINE_LIMITS.claim)
    .describe("The key claim, as the answer states it."),
  sentence: z.string().trim().min(1).max(SOURCE_LINE_LIMITS.quote)
    .describe("The paper's sentence the claim rests on, copied whole and exactly, in the paper's language."),
  conclusion: z.string().trim().min(1).max(SOURCE_LINE_LIMITS.quote)
    .describe("The paper's own conclusion, copied whole and exactly, in the paper's language."),
  against: z.string().trim().min(1).max(SOURCE_LINE_LIMITS.against)
    .describe("The strongest thing against the claim, in the answer's words, or that nothing against it was found.")
}).strict();
export type SourceLine = z.output<typeof sourceLineSchema>;

export const SOURCE_LINE_OUTCOMES = ["found", "not_found", "not_checked"] as const;
// Owner answer 252a: a copy from the owner's library is its own kind, which, like the AI's search copy, the Atlas never
// quotes (owner-library papers are for the owner's own research only).
export const SOURCE_LINE_TEXTS = ["full_text", "abstract", "search_copy", "library_copy"] as const;
export const SOURCE_LINE_REASONS = [
  "not_a_key_source", "no_text", "text_expired", "text_unavailable", "too_short", "same_quote"
] as const;
type Outcome = typeof SOURCE_LINE_OUTCOMES[number];
type TextKind = typeof SOURCE_LINE_TEXTS[number];
type Reason = typeof SOURCE_LINE_REASONS[number];

/** Runtime only (owner answer 189a): what the check found of one line, in the order the lines were given. */
export const sourceLineCheckSchema = z.object({
  source: z.string(),
  label: z.string(),
  sentence: z.enum(SOURCE_LINE_OUTCOMES),
  sentence_section: z.string().optional(),
  conclusion: z.enum(SOURCE_LINE_OUTCOMES),
  conclusion_section: z.string().optional(),
  text: z.enum(SOURCE_LINE_TEXTS).optional(),
  reason: z.enum(SOURCE_LINE_REASONS).optional(),
  shown: z.boolean()
}).strict();
export type SourceLineCheck = z.output<typeof sourceLineCheckSchema>;

/** The check of one line before the gate adds how the answer shows it. */
export type SourceLineLookup = Omit<SourceLineCheck, "shown" | "label">;

/** Where one line's text may be: the handles and PMIDs its key source's verified receipts name. */
export interface SourceLineRequest extends QuoteSource {
  line: number;
  keySource: boolean;
}

export interface SourceLineDocument {
  kind: TextKind;
  /**
   * The text's blocks in order. A block's line breaks only wrap its lines. `runsOn` marks a block whose text runs on
   * from the block before it, as a PDF's next page does, and an HTML page's or a plain text's next line within its
   * section: a sentence may cross from one to the next. A block of a full text's abstract says so (`abstract`: the
   * study map reads registry numbers there).
   */
  blocks: ReadonlyArray<{ text: string; section?: string | undefined; runsOn?: boolean | undefined;
    abstract?: boolean | undefined }>;
}

export interface SourceLineTexts {
  /** The text a handle holds, or undefined once AskRigor no longer holds it. */
  fullText(handle: string): SourceLineDocument | undefined;
  /** A PubMed record's abstract: undefined when the record has none, null when it couldn't be read. */
  abstract(pmid: string): Promise<SourceLineDocument | undefined | null>;
}

/** A fetched paper as the source line reads it. A copy the AI supplied, or one from the owner's library, is said to be one. */
export function sourceLineDocument(index: AuditableDocumentIndex): SourceLineDocument {
  // A PDF's page text breaks where its page did, and an HTML page's or a plain text's lines (a block each) where a tag,
  // the page's own source or a wrap did, not where a sentence ends (an HTML page's lines are laid out for full-text
  // admission and the paywall labels, "did <b>not</b> decrease" on three: the recheck of #417). So the next page runs on
  // from the page before, and the next line from the line before within its section; a heading its index took into the
  // section path starts the section afresh. A JATS paper's blocks are its own paragraphs.
  const lined = index.source.format === "html_text" || index.source.format === "plain_text";
  return {
    kind: index.source.provider === "client_supplied" ? "search_copy"
      : index.source.provider === "owner_library" || index.source.retrieval_provider === "owner_library" ? "library_copy"
      : "full_text",
    blocks: index.blocks.map(({ text, section_path: path, kind }, place) => {
      const before = index.blocks[place - 1];
      const runsOn = before !== undefined && (kind === "page_text" && before.kind === "page_text" ||
        lined && before.section_path.length === path.length && before.section_path.every((part, at) => part === path[at]));
      return {
        text,
        ...(path.length === 0 ? {} : { section: receiptText(path[path.length - 1]!, SOURCE_LINE_LIMITS.section) }),
        ...(runsOn ? { runsOn: true } : {}),
        ...(kind === "abstract" ? { abstract: true } : {})
      };
    })
  };
}

/**
 * The text of a web page, as read_forum_thread's reader returns it, as a news card's quotes are looked up in it
 * (news/web-page.ts). As an HTML full text's, its lines run on within a section, so a line a tag broke is never a
 * sentence of its own. A known section heading on a line of its own starts a section afresh only where the line before it
 * ended a sentence (the review of #521, F5): a heading's word inside one ("There is no <b>Conclusion</b> …", which the
 * layout puts on a line of its own) runs on, so neither part of that sentence is found as a whole one.
 */
export function webPageBlocks(text: string): SourceLineDocument["blocks"] {
  const blocks: Array<SourceLineDocument["blocks"][number]> = [];
  let section: string | undefined;
  let starts = true;
  for (const given of text.split("\n")) {
    const line = given.trim();
    if (line === "") continue;
    if (sectionKind(line) !== undefined && (starts || endsSentenceLine(blocks.at(-1)!.text))) {
      section = receiptText(line, SOURCE_LINE_LIMITS.section);
      starts = true;
      continue;
    }
    blocks.push({ text: line, ...(section === undefined ? {} : { section }), ...(starts ? {} : { runsOn: true }) });
    starts = false;
  }
  return blocks;
}

/** A PubMed abstract as the source line reads it: a structured one's sections each a block, under its label, as a label
 * ("RESULTS:") is no part of a sentence. */
export function abstractDocument(abstract: string, sections?: ReadonlyArray<{ label?: string | undefined; text: string }>):
SourceLineDocument {
  return { kind: "abstract", blocks: sections === undefined || sections.length === 0 ? [{ text: abstract }]
    : sections.map(({ label, text }) =>
      ({ text, ...(label === undefined ? {} : { section: receiptText(label, SOURCE_LINE_LIMITS.section) }) })) };
}

// A word a PDF broke across lines: a hyphen after a letter, then a space or line break before a small letter. It may
// also be a real hyphen ("pre- and post-"), so each reading of the text is searched.
const BROKEN_WORD = /(?<=\p{L})[-­‐‑]\s+(?=\p{Ll})/gu;

/**
 * How quotes are matched. "standard": the source lines' and the findings card's rules, below. "news": the Atlas news
 * card's backing lines (the 23 Nov 2026 news audit: who paid, How much's figures and an agency's action failed on
 * formatting alone), with three exact, structural additions and no fuzzy or meaning-based matching: a quote may start
 * with a section's label and its colon ("FUNDING:", "Interpretation:"), which a PubMed abstract keeps apart from its
 * text, so it is looked up as given and, when what is left is long enough to mean much on its own, without the label,
 * then only in the section of that name; the white space beside a dash or a hyphen between two characters is set aside,
 * in the quote and in the text ("1 – 14" is "1–14", "− 4" is "−4"; figureText already reads every dash and minus sign as
 * one); and a sentence that ends in a web address by its own form ("://", or "www." and a host name) ends there, though
 * its last word looks like an abbreviation. Labels and headings in the text are read as the standard matching reads
 * them (Codex's reviews of #517: every wider guess let a part of a sentence be found as a whole one).
 */
export type QuoteMatching = "standard" | "news";

/**
 * The section labels the news matching knows besides the ones full-text admission does (`sectionKind`): a structured
 * abstract's and a paper's back matter's, as journals set them, compared whole, in any case, after Unicode's NFKC form.
 * A label not in the list is part of the text, as before: the quote is then looked up as given only.
 */
export const NEWS_QUOTE_LABELS: ReadonlySet<string> = new Set([
  // Structured abstracts (IMRaD and the journals' variants, JAMA's key points and Lancet's research in context).
  "abstract", "background", "backgrounds", "introduction", "context", "importance", "objective", "objectives", "aim",
  "aims", "aim of the study", "purpose", "rationale", "question", "hypothesis", "design", "study design", "setting",
  "settings", "design and setting", "design, setting, and participants", "design, setting and participants",
  "setting and participants", "participants", "patients", "population", "subjects", "methods", "method",
  "materials and methods", "methods and materials", "patients and methods", "methodology", "exposure", "exposures",
  "intervention", "interventions", "main outcomes and measures", "main outcome measures", "main outcome measure",
  "main outcomes", "outcomes", "outcome measures", "measurements", "measurements and main results", "results",
  "result", "findings", "main results", "key findings", "conclusion", "conclusions", "conclusions and relevance",
  "interpretation", "discussion", "summary", "significance", "implications", "meaning", "limitations",
  "evidence before this study", "added value of this study", "implications of all the available evidence",
  "evidence acquisition", "evidence synthesis", "data sources", "study selection", "data extraction",
  "data synthesis", "registration", "trial registration", "clinical trial registration", "level of evidence",
  // Back matter: who paid, the authors' interests and the other declarations.
  "funding", "funding/support", "funding source", "funding sources", "source of funding", "sources of funding",
  "funding information", "financial support", "role of the funder", "role of the funder/sponsor",
  "role of the funding source", "conflict of interest", "conflicts of interest", "conflict of interest disclosures",
  "conflict of interest statement", "competing interests", "competing interest", "declaration of interests",
  "declaration of competing interest", "declaration of competing interests", "disclosure", "disclosures",
  "financial disclosure", "financial disclosures", "acknowledgment", "acknowledgments", "acknowledgement",
  "acknowledgements", "author contributions", "data availability", "data availability statement",
  "data sharing statement", "ethics", "ethics statement", "ethics approval",
  // The same back-matter labels in the languages full-text admission's headings cover.
  "financement", "sources de financement", "conflits d'intérêts", "conflit d'intérêts", "liens d'intérêts",
  "financiación", "financiamiento", "conflicto de intereses", "conflictos de intereses", "financiamento",
  "conflito de interesses", "conflitos de interesse", "finanzierung", "förderung", "interessenkonflikt",
  "interessenkonflikte", "finanziamento", "conflitto di interessi", "conflitti di interesse",
]);

/** A label, compared as NEWS_QUOTE_LABELS holds it: Unicode's NFKC form, small letters, single spaces, no closing mark. */
function labelKey(label: string): string {
  return label.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim().replace(/(?<![\s:：.])[\s:：.]+$/u, "");
}

/** Whether a news quote's own label is a section's: one full-text admission knows, or one of NEWS_QUOTE_LABELS. */
function knownLabel(label: string): boolean {
  return sectionKind(label) !== undefined || NEWS_QUOTE_LABELS.has(labelKey(label));
}

/**
 * The forms a news quote is looked up in: as given, and, when it starts with a known section label and its colon,
 * without them, at its start only ("INTERPRETATION: Anticoagulation did not…" is also "Anticoagulation did not…").
 */
export function newsQuoteForms(quote: string): string[] {
  const label = LABEL_LINE.exec(quote);
  if (label === null || !knownLabel(label[1]!)) return [quote];
  const rest = quote.slice(label[0].length);
  return rest.trim() === "" ? [quote] : [quote, rest];
}

// News matching: the white space beside a dash or a hyphen between two characters, in figureText's form, where every
// dash and minus sign is already "-" and every run of white space one space.
const DASH_SPACING = /(?<=\S) ?- ?(?=\S)/gu;
const newsForm = (text: string): string => figureText(text).replace(DASH_SPACING, "-");

/** A text in the matching's form: figureText's, and for the news matching without the white space beside a dash. */
function matchingForm(matching: QuoteMatching): (text: string) => string {
  return matching === "news" ? newsForm : figureText;
}

/** A quote as it is looked up: without the quotation marks around it or a closing mark, which may differ. */
function quoteForm(quote: string, matching: QuoteMatching = "standard"): string {
  const form = figureText(quote).replace(/^["'\p{Pi}\p{Pf}\s]+/u, "").replace(/["'\p{Pi}\p{Pf}\p{STerm}\s]+$/u, "");
  return matching === "news" ? form.replace(DASH_SPACING, "-") : form;
}

export type Finder = (quote: string) => { found: boolean; section?: string | undefined };

/*
 * Whole sentences only (the recheck of #417, 5 November 2026): a quote is the paper's own words only when it is one or
 * more whole, consecutive sentences of one paragraph. So "decrease significantly after 12 weeks" is not found in "Pain
 * scores did not decrease significantly after 12 weeks.", nor "vitamin D reduces fracture risk in older adults" after
 * "We could not confirm the earlier report:". The sentences are Unicode's (UAX #29, by Intl.Segmenter), the same in any
 * script and with no word list: a full stop between digits ("12.5") or before a small letter ("6 wk. but", "e.g. zinc")
 * ends none, and a colon or a semicolon never does. Two structural additions: a full stop after an abbreviation with
 * a full stop inside it ends no sentence even before a capital letter ("e.g. Lactobacillus", ABBREVIATION_END), and a
 * section's label at a line's start ("Conclusions:", one the section-name list full-text admission uses knows) ends one
 * (LABEL_LINE). A
 * paragraph is a block, or a run of blocks that run on (a PDF's pages, an HTML page's or a plain text's lines within a
 * section); its line breaks read as spaces. At the quote's ends may sit only white space, quotation marks and brackets,
 * a list's mark and, before its sentence's end, a citation marker: numbers in brackets or in superscript, or authors
 * and a year in parentheses. What this can't see, each refusing a quote rather than finding a part: a text with no
 * sentence marks (Thai, Lao, Tibetan) is one sentence a paragraph, so only a whole paragraph is found; a Greek question
 * mark is the semicolon itself once a text is in NFC (U+037E is U+003B), where Unicode's rules end no sentence; a
 * heading that runs into its paragraph (a PDF's, or an HTML page's subheading the section-name list doesn't know), and
 * a table's or a list's item without a full stop, are part of the next sentence. And what it lets through, each a part
 * of a sentence found as a whole one: a whole sentence quoted out of its paragraph's context; an abbreviation with no
 * full stop inside it before a capital letter ("vs. Group B", "Dr. Smith"); a JATS list after a lead-in that ends with
 * a colon ("The drug did not:"), whose items are matched one by one; and a word in a sentence that sits on a line of its
 * own and is a section's name (a bold "results"), which starts a new section. JATS superscript citations read as bare
 * digits, so a quote must keep them.
 */
// Unicode's rules in one fixed locale, so every server finds the same sentences; no tailoring is asked for.
const SENTENCES = new Intl.Segmenter("en", { granularity: "sentence" });
const LINE_BREAKS = /\r\n|[\r\n\v\f\u0085\u2028\u2029]/gu;
// A run of superscript digits, as a citation prints one (a comma or a dash between): put in brackets in the text and in
// the quote alike, so it reads as a citation marker and a unit such as kg/m² still matches its quote.
const SUPERSCRIPT_RUN = /[\u2070\u00b9\u00b2\u00b3\u2074-\u2079]+(?:[,\u207b\u2013-][\u2070\u00b9\u00b2\u00b3\u2074-\u2079]+)*/gu;
const bracketedSuperscripts = (text: string): string => text.replace(SUPERSCRIPT_RUN, (run) => ` [${run}]`);
// A citation marker in figureText's form: numbers in brackets or parentheses ("[3, 4-6]", a superscript as
// bracketedSuperscripts writes it), or authors and a year in parentheses, exactly: "(smith, 2020)", "(smith et al.,
// 2020)", "(smith & jones 2019; lee, 2021)".
const NUMBERS = String.raw`\d{1,4}(?: ?[,-] ?\d{1,4}){0,20}`;
const NAME = String.raw`\p{L}[\p{L}\p{M}'-]*`;
const AUTHORS = String.raw`${NAME}(?: et al\.?,?| & ${NAME},?|,) \d{4}[a-z]?`;
// White space may sit just inside a bracket and before a semicolon, as a citation linked in HTML or a JATS xref reads
// ("( smith et al., 2020 )", "[ 12 ]").
const CITATION = String.raw`\[ ?${NUMBERS} ?\]|\( ?${NUMBERS} ?\)|\( ?${AUTHORS}(?: ?; ?${AUTHORS})* ?\)`;
// Between a sentence's start and the quote: white space, quotation marks and brackets, a list's mark (a bullet, or a dash
// before a space, never a minus sign) and a citation marker the sentence before left.
const LEADING = new RegExp(String.raw`^(?:[\s"'\p{Pi}\p{Pf}\p{Ps}\p{Pe}\u2022\u2023\u2043\u2219\u25e6\u00b7]|-(?=\s)|${CITATION})*$`, "u");
// Between the quote and its sentence's end: white space, closing marks, the sentence's own end and a citation marker.
const TRAILING = new RegExp(String.raw`^(?:[\s"'\p{Pi}\p{Pf}\p{Pe}\p{STerm}]|${CITATION})*$`, "u");

// A sentence's last word that is an abbreviation by its form (the recheck of #417): one with a full stop inside it (e.g.,
// i.e., z.B., U.S., т.е.). Unicode's rules end a sentence at its full stop before a capital letter ("No probiotic
// tested, e.g. Lactobacillus rhamnosus GG reduced diarrhoea"), so such a sentence runs on into the next: joining two
// sentences can only make a quote longer or refuse it, never let a part of one through. An abbreviation with no full
// stop inside it ("vs.", "incl.", "approx.", "St.", "Dr.", "et al.") isn't told from a sentence's last word ("twice a
// day.", "in all.", "10 mg."), so before a capital letter it still ends a sentence: a known limit.
const ABBREVIATION_END = /(?:^|[^\p{L}\p{M}.])(?:(?:\p{L}\p{M}*)+\.){2,}$/u;
// The news matching's: the same, except that a sentence that ends in a web address by one of an address's own exact
// forms ends there, so the declaration after it starts one (the 23 Nov 2026 news audit): such a word is an address, not
// an abbreviation. The forms: a last word holding "://" ("…at https://www.icmje.org/coi_disclosure.pdf."), or "www." and a
// host name of two or more characters, with nothing or one space between them, as a line break leaves an address a PDF
// set over two lines ("…at www.\nicmje.org/coi_disclosure.pdf.", N-1005 of 23 Nov). Nothing else is read as an address.
// Codex's reviews of #517 found each looser form let a part of a sentence be found as a whole one, dropping a negation
// before it: a colon, dash or slash beside an abbreviation ("…the earlier report:i.e. Vitamin D…", round 1), then an
// underscore of Markdown emphasis ("…report, _i.e. Vitamin D…_", round 2). "www.i.e." has no host name, so it runs on.
// The one case left that could end a sentence early: an abbreviation written onto the end of an address.
const ADDRESS_END = /(?:(?<!\S)\S*:\/\/\S*|(?:^|\s)www\.\s?[\p{L}\p{N}-]{2,}\.\S+)$/iu;

/** Whether a sentence (its end trimmed) ends in an abbreviation, so the next one runs on from it. */
function endsInAbbreviation(sentence: string, matching: QuoteMatching): boolean {
  if (!ABBREVIATION_END.test(sentence)) return false;
  return matching !== "news" || !ADDRESS_END.test(sentence);
}

// A line's last sentence mark, and what follows it.
const LAST_SENTENCE_END = /^([\s\S]*\p{STerm})([^\p{STerm}]*)$/u;

/** Whether a line ends a sentence: its last sentence mark is no abbreviation's, and only what may lie between a quote and
 * its sentence's end (TRAILING) follows it. */
function endsSentenceLine(line: string): boolean {
  const end = LAST_SENTENCE_END.exec(figureText(bracketedSuperscripts(line.slice(-TRAILING_REACH))));
  return end !== null && TRAILING.test(end[2]!) && !endsInAbbreviation(end[1]!, "news");
}
// A section's label and its colon at a line's start ("Conclusions: Vitamin D…", as a PDF or a plain text sets a
// structured abstract's): the label's text, for sectionKind, the list full-text admission reads headings by.
const LABEL_LINE = /^\s*([^\s:：][^:：\n]{0,60}?)\s*[:：]\s*/u;

/**
 * Where a paragraph's sentences start: Unicode's sentences (UAX #29), with an opening bracket its rules leave at a
 * sentence's end ("group.[12] Next") opening the next one, a sentence ending in an abbreviation run on into the next
 * (ABBREVIATION_END), and a sentence that starts with a section's label at a line's start (`lines`) starting again after
 * the label (LABEL_LINE): "We could not confirm the earlier report: vitamin D…" has no label, so it stays whole. The news
 * matching's only other boundary is an address's end (endsInAbbreviation). It reads labels in the text as the standard
 * matching does: Codex's reviews of #517 found every wider guess, a label of NEWS_QUOTE_LABELS with its colon
 * ("Background:foreground ratios…") or alone on its line ("Intervention\npatients…", "Background\nDNA damage…"), let a
 * part of a sentence be found as a whole one, four rounds running, so they were taken out (a class, not a case).
 */
function sentenceStarts(text: string, lines: readonly number[], matching: QuoteMatching = "standard"): number[] {
  const segments: number[] = [];
  for (const { index } of SENTENCES.segment(text)) {
    let start = index;
    while (start > (segments.at(-1) ?? -1) + 1 && /\p{Ps}/u.test(text.charAt(start - 1))) start -= 1;
    segments.push(start);
  }
  const starts = segments.filter((start, place) =>
    place === 0 || !endsInAbbreviation(text.slice(segments[place - 1]!, start).trimEnd(), matching));
  const labelled = new Set(starts);
  // The lines are in order, so the last sentence start at or before each is found going on, not again from the first.
  let sentence = 0;
  for (const line of lines) {
    const label = LABEL_LINE.exec(text.slice(line, line + 100));
    if (label === null || sectionKind(label[1]!) === undefined) continue;
    const at = line + label[0].search(/\S/u);
    while (sentence + 1 < starts.length && starts[sentence + 1]! <= at) sentence += 1;
    // Only a label that starts a sentence: one in a sentence a line break cut ("…the earlier\nresults: …") is none.
    if (text.slice(starts[sentence]!, at).trim() !== "") continue;
    const after = line + label[0].length;
    if (after < text.length) labelled.add(after);
  }
  return [...labelled].sort((left, right) => left - right);
}

// How far into a sentence a block's start is placed exactly.
const SECTION_REACH = 20_000;

/** One reading of a document as quotes are looked up in it: its paragraphs in figureText's form, one a line; each
 * sentence's span in that text; and where each block starts. */
interface Searchable {
  text: string;
  sentences: Array<{ start: number; end: number }>;
  blocks: Array<{ start: number; section: string | undefined }>;
}

function searchable(document: Pick<SourceLineDocument, "blocks">, reading: (text: string) => string,
  matching: QuoteMatching = "standard"): Searchable {
  const textForm = matchingForm(matching);
  const paragraphs: Array<Array<SourceLineDocument["blocks"][number]>> = [];
  for (const block of document.blocks) {
    if (block.runsOn === true && paragraphs.length > 0) paragraphs.at(-1)!.push(block);
    else paragraphs.push([block]);
  }
  const lines: string[] = [];
  const sentences: Searchable["sentences"] = [];
  const blocks: Searchable["blocks"] = [];
  let next = 0;
  for (const paragraph of paragraphs) {
    let raw = "";
    const starts: Array<{ at: number; section: string | undefined }> = [];
    // Where each of the paragraph's lines starts: each block's start, and after each line break inside a block.
    const lineStarts: number[] = [];
    for (const block of paragraph) {
      if (raw !== "") raw += " ";
      starts.push({ at: raw.length, section: block.section });
      lineStarts.push(raw.length);
      const read = bracketedSuperscripts(reading(block.text));
      for (const { index, 0: lineBreak } of read.matchAll(LINE_BREAKS)) lineStarts.push(raw.length + index + lineBreak.length);
      // A line break reads as as many spaces, so every position stays where it was.
      raw += read.replace(LINE_BREAKS, (lineBreak) => " ".repeat(lineBreak.length));
    }
    // Each sentence in figureText's form, with a space before it where the text had white space.
    let line = "";
    let space = false;
    const spans: Array<{ start: number; end: number; raw: number }> = [];
    const cuts = sentenceStarts(raw, lineStarts, matching);
    cuts.forEach((cut, index) => {
      const piece = raw.slice(cut, cuts[index + 1] ?? raw.length);
      const form = textForm(piece);
      if (/^\s/u.test(piece)) space = true;
      if (form !== "") {
        if (space && line !== "") line += " ";
        spans.push({ start: line.length, end: line.length + form.length, raw: cut });
        line += form;
        space = false;
      }
      if (/\s$/u.test(piece)) space = true;
    });
    if (line === "") continue;
    // Where each block starts: in its sentence, after the form of the sentence's text before it (or, past a long way
    // into one sentence, as a text with no sentence marks may run on for pages, about there: it names only the section).
    let span = 0;
    for (const { at, section } of starts) {
      while (span + 1 < spans.length && spans[span + 1]!.raw <= at) span += 1;
      const { start, end, raw: from } = spans[span]!;
      const before = at - from > SECTION_REACH ? at - from : textForm(raw.slice(from, at)).length;
      blocks.push({ start: next + Math.min(end, start + (before === 0 ? 0 : before + 1)), section });
    }
    for (const { start, end } of spans) sentences.push({ start: next + start, end: next + end });
    lines.push(line);
    next += line.length + 1;
  }
  return { text: lines.join("\n"), sentences, blocks };
}

/** The index of the last of the sentences that starts at or before a position, found by halves, as they are in order. */
function sentenceAt(sentences: Searchable["sentences"], position: number): number {
  let low = 0;
  let high = sentences.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (sentences[middle]!.start <= position) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

// How far after a quote what may sit before its sentence's end is looked for.
const TRAILING_REACH = 400;

/** Whether only what TRAILING allows lies between a quote's end and a sentence's end. That may be a later sentence's, a
 * short way on in the same paragraph: Unicode's rules end a sentence inside "(Smith et al. 2020)", before the year. */
function endsSentence(text: string, sentences: Searchable["sentences"], last: number, end: number): boolean {
  for (let index = last; index < sentences.length; index += 1) {
    const after = text.slice(end, sentences[index]!.end);
    if (after.length > TRAILING_REACH || after.includes("\n")) return false;
    if (TRAILING.test(after)) return true;
  }
  return false;
}

/**
 * Looks quotes up in one text, in figureText's form: Unicode form, invisible characters, spacing, case, curly quotation
 * marks, dashes and emphasis set aside, and nothing else, so a changed word, number or sign is not found. A quote is
 * found only as one or more whole sentences of a paragraph (above): a part of a sentence, which may have lost its
 * negation, is not.
 */
function finder(document: Pick<SourceLineDocument, "blocks">, matching: QuoteMatching = "standard"): Finder {
  const forms = [(text: string) => text, (text: string) => text.replace(BROKEN_WORD, ""),
    (text: string) => text.replace(BROKEN_WORD, "-")].map((reading) => searchable(document, reading, matching));
  return (quote) => {
    // The news matching looks a quote up as given and, when it starts with a section's label, without it: then only when
    // what is left is long enough to mean much on its own ("Disclosures: None reported." is never looked for as "None
    // reported.", which another section may say).
    for (const given of matching === "news" ? newsQuoteForms(quote) : [quote]) {
      if (given !== quote && !longEnough(given)) continue;
      // Without its label, a quote is found only in the section of that same name, as a PubMed abstract keeps its
      // sections apart from their text ("FUNDING: …" in the FUNDING section): an exact check of the label the quote
      // gives against the document's own section names, so a sentence is never credited to another section (Codex's
      // review of #517, round 4: "Conflict of Interest Disclosures: No information was provided." under FUNDING).
      const label = given === quote ? undefined : labelKey(LABEL_LINE.exec(quote)![1]!);
      const wanted = quoteForm(bracketedSuperscripts(given), matching);
      if (wanted === "") continue;
      for (const { text, sentences, blocks } of forms) {
        for (let at = text.indexOf(wanted); at >= 0; at = text.indexOf(wanted, at + 1)) {
          const end = at + wanted.length;
          const first = sentenceAt(sentences, at);
          const last = sentenceAt(sentences, end - 1);
          if (first < 0 || end > sentences[last]!.end || !LEADING.test(text.slice(sentences[first]!.start, at)) ||
              !endsSentence(text, sentences, last, end)) continue;
          const block = blocks.findLast(({ start }) => start <= at);
          if (label !== undefined && labelKey(block?.section ?? "") !== label) continue;
          return { found: true, section: block?.section };
        }
      }
    }
    return { found: false };
  };
}

/** Looks quotes up in a text's blocks alone, as a line's quotes are by the matching given (news/web-page.ts). */
export function quoteFinder(blocks: SourceLineDocument["blocks"], matching: QuoteMatching): Finder {
  return finder({ blocks }, matching);
}

/**
 * Record citations also match the page reader's complete lines, or a passage from a line start through a sentence end.
 * Unlike the paper and news check, there is no heading vocabulary here: an archive's year, entry name or arbitrary
 * heading on the preceding line cannot hide a complete line of text. The reader's line breaks can also be wraps, so
 * this match establishes only the passage on the page, not that its meaning or surrounding context supports a claim.
 * An incomplete final line of a cut page is never a complete line. No section name is inferred by this fallback.
 */
export function recordPageLineMatch(lines: readonly string[], quote: string, cut: boolean): boolean {
  const form = (value: string) => quoteForm(bracketedSuperscripts(value), "news");
  const wanted = form(quote);
  if (wanted === "") return false;
  const visible = lines.map((line) => newsForm(bracketedSuperscripts(line)) === "" ? "" : line.trim());
  for (let start = 0; start < visible.length; start += 1) {
    if (visible[start] === "") continue;
    let raw = "";
    for (let last = start; last < lines.length; last += 1) {
      const line = visible[last]!;
      if (line === "") continue;
      raw = raw === "" ? line : `${raw} ${line}`;
      const read = form(raw);
      if (read === "") break;
      if (read === wanted && !(cut && last === lines.length - 1)) return true;
      if (read.startsWith(wanted)) {
        // Only actual sentence starts joined by Unicode's rules (including the existing abbreviation guard). No
        // heading labels are supplied. The last open-ended piece of a cut page cannot create a sentence end.
        if (sentenceStarts(raw, [], "news").slice(1).some((end) => form(raw.slice(0, end)) === wanted)) return true;
      }
      // Once the given text differs, adding a line cannot make it match, except for dash spacing at a line break.
      const prefix = read.replace(/ ?-$/u, "");
      if (!wanted.startsWith(prefix) || newsForm(bracketedSuperscripts(raw)).length > wanted.length + TRAILING_REACH) break;
    }
  }
  return false;
}

const longEnough = (quote: string): boolean => quoteForm(quote).replace(/[^\p{L}\p{N}]/gu, "").length >= SHORTEST_QUOTE;

/** Whether a quote is too short to look up: one too short to mean much is never called found or missing. */
export const quoteTooShort = (quote: string): boolean => !longEnough(quote);

/** What one check has read so far, so each text is read once: a PubMed abstract, and each text's finder. */
export interface QuoteCache {
  readonly abstracts: Map<string, Promise<SourceLineDocument | undefined | null>>;
  readonly finders: Map<string, Finder>;
}

/** An empty cache, for one check's lookups. */
export function quoteCache(): QuoteCache {
  return { abstracts: new Map(), finders: new Map() };
}

/** Where a source's text may be: the handles and PMIDs its verified receipts name. */
export interface QuoteSource {
  handles: readonly string[];
  pmids: readonly string[];
}

/** What looking quotes up in one source's text found. */
export type QuoteTextOrigin = { pmid: string } | { handle: string };

/** Observations for the panel, keyed by the exact lookup returned to the check. */
export type QuoteEvidence = WeakMap<object, {
  abstractPmids: readonly string[];
  matchOrigin: QuoteTextOrigin | undefined;
}>;

export interface QuotesLookup {
  /** The text the quotes were looked up in; undefined when there was none to read. */
  document?: SourceLineDocument;
  /**
   * Why a quote may not have been called found or missing: there was no text, the full text is no longer held (so
   * only its abstract, if any, was read), or the abstract couldn't be read.
   */
  reason?: "no_text" | "text_expired" | "text_unavailable";
  /** Each quote, in the order given: found, with its section; not found; or not checked. */
  quotes: Array<{ outcome: Outcome; section?: string | undefined }>;
}

/**
 * Looks quotes up in one source's text: the full text a handle holds, else the PubMed abstract. A quote too short to
 * mean much isn't looked up, and one missing from the abstract of a paper read in full isn't called missing.
 */
export async function lookUpQuotes(
  source: QuoteSource,
  quotes: readonly string[],
  texts: SourceLineTexts,
  cache: QuoteCache = quoteCache(),
  matching: QuoteMatching = "standard",
  onText?: (origin: QuoteTextOrigin) => void
): Promise<QuotesLookup> {
  const { handles, pmids } = source;
  let selected: { document: SourceLineDocument; key: string; origin: QuoteTextOrigin } | undefined;
  for (const handle of handles) {
    const document = texts.fullText(handle);
    if (document !== undefined) {
      selected = { document, key: `handle|${handle}`, origin: { handle } };
      break;
    }
  }
  const expired = handles.length > 0 && selected === undefined;
  let unreadable = false;
  if (selected === undefined) {
    for (const pmid of pmids) {
      const read = cache.abstracts.get(pmid) ?? texts.abstract(pmid).catch(() => null);
      cache.abstracts.set(pmid, read);
      const abstract = await read;
      if (abstract === null) unreadable = true;
      if (abstract !== undefined && abstract !== null) {
        selected = { document: abstract, key: `pmid|${pmid}`, origin: { pmid } };
        break;
      }
    }
  }
  if (selected === undefined) {
    return {
      reason: expired ? "text_expired" : unreadable ? "text_unavailable" : "no_text",
      quotes: quotes.map(() => ({ outcome: "not_checked" }))
    };
  }
  // The explorer's observation: the text these quotes are looked up in (the handle or the PMID selected above).
  onText?.(selected.origin);
  // A text handle can expire between quotes while the list of candidates stays the same.
  const { document } = selected;
  const key = `${matching}|${selected.key}`;
  const find = cache.finders.get(key) ?? finder(document, matching);
  cache.finders.set(key, find);
  return {
    document,
    ...(expired ? { reason: "text_expired" as const } : {}),
    quotes: quotes.map((quote) => {
      if (!longEnough(quote)) return { outcome: "not_checked" as const };
      const { found, section } = find(quote);
      // Only the abstract of a paper read in full can't show that a quote isn't in the paper.
      return found ? { outcome: "found" as const, section } : { outcome: expired ? "not_checked" as const : "not_found" as const };
    })
  };
}

/** A line whose quotes are looked up: a source line, or a findings card's backing line, whose conclusion is optional. */
export type QuotedLine = Pick<SourceLine, "source" | "sentence"> & { conclusion?: string | undefined };

/**
 * Looks each line's two quotes up in the text its key source's receipts name. A failed read leaves a line unchecked.
 * `matching` "news" is the Atlas news card's (QuoteMatching); every other line is matched as "standard".
 */
export async function lookUpSourceLines(
  lines: readonly QuotedLine[],
  requests: readonly SourceLineRequest[],
  texts: SourceLineTexts,
  cache: QuoteCache = quoteCache(),
  matching: QuoteMatching = "standard",
  evidence?: QuoteEvidence
): Promise<SourceLineLookup[]> {
  const lookups: SourceLineLookup[] = [];
  for (const { line, keySource, handles, pmids } of requests) {
    const { source, sentence, conclusion } = lines[line]!;
    const unchecked = (reason: Reason): SourceLineLookup =>
      ({ source, sentence: "not_checked", conclusion: "not_checked", reason });
    if (!keySource) {
      lookups.push(unchecked("not_a_key_source"));
      continue;
    }
    if (!longEnough(sentence) && (conclusion === undefined || !longEnough(conclusion))) {
      lookups.push(unchecked("too_short"));
      continue;
    }
    // One passage given as both quotes is one passage found, never both (#412's run: 9 of 15 lines in one part, and
    // the answers still showed that both were found).
    const same = conclusion !== undefined && quoteForm(sentence) === quoteForm(conclusion);
    // A backing line may give no conclusion, which is then simply not looked up.
    let origin: QuoteTextOrigin | undefined;
    const recordText = evidence === undefined ? undefined : (used: QuoteTextOrigin) => { origin = used; };
    const { document, reason, quotes } = await lookUpQuotes({ handles, pmids },
      same || conclusion === undefined ? [sentence] : [sentence, conclusion], texts, cache, matching, recordText);
    if (document === undefined) {
      lookups.push(unchecked(reason ?? "no_text"));
      continue;
    }
    const expired = reason === "text_expired";
    const [first, second] = [quotes[0]!, quotes[1] ?? { outcome: "not_checked" as const, section: undefined }];
    const unfound = first.outcome === "not_checked" || (conclusion !== undefined && second.outcome === "not_checked");
    const lookup: SourceLineLookup = {
      source,
      sentence: first.outcome,
      ...(first.section === undefined ? {} : { sentence_section: first.section }),
      conclusion: second.outcome,
      ...(second.section === undefined ? {} : { conclusion_section: second.section }),
      text: document.kind,
      ...(same ? { reason: "same_quote" as const }
        : unfound ? { reason: expired ? "text_expired" as const : "too_short" as const } : {})
    };
    evidence?.set(lookup, { matchOrigin: origin, abstractPmids: origin !== undefined && "pmid" in origin ? [origin.pmid] : [] });
    lookups.push(lookup);
  }
  return lookups;
}

/** Whether the answer shows a quote: compared as a quote is looked up. */
export function quoteShown(answer: string, quote: string): boolean {
  return figureText(answer).includes(quoteForm(quote));
}

const TEXT_NAMES: Readonly<Record<TextKind, string>> = {
  full_text: "the full text",
  abstract: "the abstract",
  search_copy: "the copy the AI supplied",
  library_copy: "the copy from the owner's library"
};

/**
 * The note that a checked line's quotes weren't found, with the quotes it is about (the findings ledger withdraws a
 * finding of a line taken out only by a quote it objects to); none when no quote was looked up and not found.
 */
export function sourceLineMissing(check: SourceLineCheck):
  { note: string; quotes: Array<"sentence" | "conclusion"> } | undefined {
  const quotes = [
    ...(check.sentence === "not_found" ? ["sentence" as const] : []),
    ...(check.conclusion === "not_found" ? ["conclusion" as const] : [])
  ];
  return quotes.length === 0 ? undefined : { quotes, note: `The ${quotes.join(" and the ")} given for ${check.label} ` +
    `${quotes.length === 1 ? "isn't" : "aren't"} in ${TEXT_NAMES[check.text ?? "full_text"]} AskRigor looked in. Copy ` +
    "each whole and exactly, with no ellipsis, in the paper's language, or take it out of the answer and of " +
    "source_lines, and check the answer again." };
}

/** What the AI should do about one checked line, as notes. None of them holds the answer back. */
export function sourceLineNotes(check: SourceLineCheck): string[] {
  const { label, reason } = check;
  const notes: string[] = [];
  if (reason === "not_a_key_source") {
    notes.push(`source_lines names ${label}, which isn't in key_sources: give the id of a key source, so its quotes can ` +
      "be looked up.");
  } else if (reason === "no_text") {
    notes.push(`AskRigor fetched no text of ${label} to look its quotes up in, so the answer can't say they were found.`);
  } else if (reason === "text_unavailable") {
    notes.push(`AskRigor couldn't read the abstract of ${label} just now, so its quotes weren't looked up and the answer ` +
      "can't say they were found.");
  } else if (reason === "text_expired") {
    notes.push(`AskRigor no longer holds the full text of ${label}, so its quotes weren't all looked up and the answer ` +
      "can't say they were found. Reading the paper again with acquire_open_full_text and passing the new " +
      "research_receipt lets them be looked up.");
  } else if (reason === "too_short") {
    notes.push(`A quote given for ${label} is too short to mean much: give the whole sentence.`);
  } else if (reason === "same_quote") {
    notes.push(`The sentence and the conclusion given for ${label} are the same text, so only one passage was looked up ` +
      "and the answer can't say AskRigor found both: give the paper's own conclusion, from its abstract or its " +
      "conclusions, as the second quote.");
  }
  const missing = sourceLineMissing(check);
  if (missing !== undefined) notes.push(missing.note);
  if (!check.shown) {
    notes.push(`The answer doesn't show both quotes given for ${label}: show them, as written, beside the claim, with ` +
      "the strongest thing against it.");
  }
  return notes;
}

/** Both quotes found in a paper AskRigor fetched itself: the only line the answer may mark as found. */
export function sourceLineConfirmed(check: SourceLineCheck): boolean {
  return check.sentence === "found" && check.conclusion === "found" && check.text !== "search_copy";
}

// What the answer shows beside a line both of whose quotes were found.
export const SOURCE_LINE_CONFIRMED = "✓ AskRigor found both in the paper.";

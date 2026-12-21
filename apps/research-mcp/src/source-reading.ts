import { z } from "zod";

import { rule, type CheckRule } from "./check-rules.js";
import { BRACKET_FORM } from "./full-protocol.js";
import { verifyResearchReceipt } from "./research-receipts.js";

/**
 * How each key study was read, said beside it (the owner, 5 November 2026: "make sure askrigor is enforcing that the AI
 * tells people what it actually read, like 'In this study (abstract read/full text read/full text and images
 * analyzed)' that will make it much easier to understand the evidentiary basis"). HRP StudyReadDepthDisclosure already
 * asks the answer to say beside each supporting study what was actually read, and the final check already holds each
 * key source's declared read_depth to its receipts. Nothing made the answer say it.
 *
 * So finalize_research takes source_reading, a later input (owner answer 189a): for each key source, its id as
 * key_sources gives it, the reading the answer gives it, from the fixed set below, and the answer's own words, copied
 * from answer_draft, saying so. Under the existing read_depth blocking rule, a key source the draft cites (its link or
 * its id is in the draft) needs an entry whose quote the draft shows, compared as the gate's other declared quotes are,
 * and whose reading claims no more than the check verifies (the review of 5 Nov 2026: the words were held to nothing).
 * Whether the words say that reading is the model's declaration, in the answer's language: no word list can judge that
 * in every language. The result names each key source's reading up front, and the panel lists, under a passing check,
 * the readings AskRigor's receipts show, with any other apart, so the reader sees them even when the answer is reworded.
 */

/** How a key source was read, as its verified receipts and accepted read_depth show it. */
export const ANSWER_READINGS = [
  "full_text_audited", "search_copy_audited", "full_text_read", "search_copy_read", "partial_text", "abstract_only",
  "conference_abstract", "secondary_only", "metadata_only", "found_in_search", "inaccessible", "route_error",
  "atlas_checked", "other_tool"
] as const;
export type AnswerReading = typeof ANSWER_READINGS[number];
// The AI's own-account readings' names (OWN_READINGS, below), here so source_reading's schema can take them.
// Increasing reading depth, with examined breaking a tie at the same depth.
const OWN_READING_NAMES = [
  "own_not_opened", "own_search_result", "own_summary", "own_read_in_part", "own_read_in_part_examined",
  "own_read_to_end", "own_read_to_end_examined"
] as const;
// A lead's readings by name, which the result's receipts field may give (LEAD_READINGS, below, words them).
const LEAD_READING_NAMES = [
  "lead_abstract_readable", "lead_part_readable", "lead_paywalled", "lead_fetch_blocked", "lead_no_copy_found",
  "lead_identity_unverified", "lead_no_open_copy"
] as const;

// The words the answer gives in its own language, as rules so a stopped check's report keeps them. None holds a
// semicolon, which separates the sources in the result's list and the panel's line.
// "Full text and figures analyzed", the owner's third example, waits for AskRigor's figure reading (the next build's
// item 2, a page returned as an image), which isn't built yet: no receipt shows a figure was read, so no label says so.
// An audit or a full reading of a copy the AI found, which AskRigor didn't fetch itself, says so, as the Atlas's reading
// of a card's sources does (owner answer 252a, ATLAS_SOURCE_READINGS); a copy from the owner's library is one AskRigor
// fetched, so it reads as any full text. A source a search listed, and nothing more, was found, not read (the review of
// 5 Nov 2026).
const ANSWER_READING_RULES: Readonly<Record<AnswerReading, CheckRule>> = {
  full_text_audited: rule`full text read, methods audited by AskRigor`,
  search_copy_audited: rule`full text read from a copy the AI found, methods audited by AskRigor`,
  full_text_read: rule`full text read`,
  search_copy_read: rule`full text read from a copy the AI found`,
  partial_text: rule`part of the text read`,
  abstract_only: rule`abstract only`,
  conference_abstract: rule`conference abstract only`,
  secondary_only: rule`only another source's description of it read`,
  metadata_only: rule`only its title and record read`,
  found_in_search: rule`only a search result`,
  inaccessible: rule`not read, no access to it`,
  route_error: rule`not read, it could not be fetched`,
  atlas_checked: rule`from a checked Atlas finding`,
  other_tool: rule`read through another tool, unseen by AskRigor`
};
export const ANSWER_READING_LABELS: Readonly<Record<AnswerReading, string>> = Object.freeze(Object.fromEntries(
  ANSWER_READINGS.map((reading) => [reading, ANSWER_READING_RULES[reading].text])) as Record<AnswerReading, string>);

export const SOURCE_READING_LIMITS = { entries: 200, sourceCharacters: 300, linkCharacters: 2_000, quoteCharacters: 1_000 } as const;

// Owner answer 493 1c (W55 point 5): an entry may also name a link or source marker AskRigor has no record of, with one
// of the declared readings. Runtime only: no published schema names these values.
export const sourceReadingQuoteSchema = z.object({
  source: z.string().trim().min(1).superRefine((source, context) => {
    const maximum = /^https?:\/\//iu.test(source)
      ? SOURCE_READING_LIMITS.linkCharacters : SOURCE_READING_LIMITS.sourceCharacters;
    if (source.length > maximum) context.addIssue({ code: "too_big", origin: "string", maximum, inclusive: true });
  })
    .describe("The key source's id, as key_sources gives it, or a link or source marker AskRigor has no record of, " +
      "exactly as answer_draft has it."),
  reading: z.enum([...ANSWER_READINGS, ...OWN_READING_NAMES])
    .describe("The reading the answer gives that source, as finalize_research's result names it; for a source " +
      "AskRigor has no record of, one of the readings named in the research plan and the final-check step."),
  quote: z.string().trim().min(1).max(SOURCE_READING_LIMITS.quoteCharacters)
    .describe("The note in the answer's language at the source's first use as evidence, copied from answer_draft.")
}).strict();
export type SourceReadingQuote = z.output<typeof sourceReadingQuoteSchema>;
export const sourceReadingInputSchema = z.array(sourceReadingQuoteSchema).max(SOURCE_READING_LIMITS.entries);

// H9 native pilot: disjoint caller and native study reading declarations. The published names direct the model to
// the correct lane. After canonical translation, the existing receipt and read-depth gate still checks every entry.
export const outsideSourceReadingInputSchema = z.array(sourceReadingQuoteSchema.extend({
  source: sourceReadingQuoteSchema.shape.source.describe("Exact outside link or marker in answer_draft, not a native study identifier."),
  reading: z.enum(OWN_READING_NAMES).describe("Actual caller reading: no AskRigor verification is claimed."),
  quote: sourceReadingQuoteSchema.shape.quote.describe("Exact words describing this source's reading, beside the source in answer_draft and marked unseen by AskRigor; not a substantive claim from the page.")
})).max(SOURCE_READING_LIMITS.entries);
export const receiptSourceReadingInputSchema = z.array(sourceReadingQuoteSchema.extend({
  source: sourceReadingQuoteSchema.shape.source.describe("The study or native-thread identifier in receipt_backed_sources."),
  reading: z.enum(ANSWER_READINGS).describe("The reading supported by this source's records and its declared depth."),
  quote: sourceReadingQuoteSchema.shape.quote.describe("Exact words describing this source's reading, beside it in answer_draft.")
})).max(SOURCE_READING_LIMITS.entries);

/**
 * Each key source's reading in the result, as the panel lists it: its id, how a limit names it, how it was read, and
 * whether AskRigor's receipts show that reading. A reading they don't show is the AI's own account (part of the text, a
 * reading through another tool, or an abstract no record shows), which the panel lists apart, with the reading the
 * receipts do show, when they show one. A reading through another tool also carries how much that tool read, as
 * key_sources' read_depth declares it (tool_read; owner answer 493 point 2), so its words can say so.
 */
export const sourceReadingCheckSchema = z.object({
  source: z.string(),
  name: z.string(),
  reading: z.enum(ANSWER_READINGS),
  shown: z.boolean(),
  receipts: z.enum([...ANSWER_READINGS, ...LEAD_READING_NAMES]).optional(),
  tool_read: z.enum(ANSWER_READINGS).optional()
}).strict();
export type SourceReadingCheck = z.output<typeof sourceReadingCheckSchema>;

/**
 * How a key source was read, from what the check verified: a checked Atlas finding the call uses, an audit (of a copy
 * the AI found, when every audit was: searchCopy) or a completed reading its receipts sign, and otherwise the lower
 * read_depth the call declares, which no receipt can contradict. A declared full-text reading or Atlas finding with
 * nothing of the kind behind it is refused under read_depth already, so it has no reading until the declaration
 * matches. A lead read through another tool is set apart by the caller, where the check says to cite it so.
 */
export function verifiedAnswerReading(
  declared: string | undefined,
  shown: { audited: boolean; searchCopy?: boolean; read: boolean; readSearchCopy?: boolean; atlasChecked: boolean }
): AnswerReading | undefined {
  if (declared === "atlas_checked" && shown.atlasChecked) return "atlas_checked";
  if (shown.audited) return shown.searchCopy === true ? "search_copy_audited" : "full_text_audited";
  if (shown.read) return shown.readSearchCopy === true ? "search_copy_read" : "full_text_read";
  if (declared === undefined || declared === "atlas_checked" || declared === "full_text_audited" ||
    declared === "full_text_read") return undefined;
  return (ANSWER_READINGS as readonly string[]).includes(declared) ? declared as AnswerReading : undefined;
}

/** A reading's words, as a rule nested in a step. */
export function answerReadingRule(reading: AnswerReading): CheckRule {
  return ANSWER_READING_RULES[reading];
}

/**
 * What a full-text lead's receipt shows, by the state it signs, in the words the check's lead note gives it (the recheck
 * of 5 Nov 2026: a lead whose abstract was readable showed "not read, no access to it"). Receipts show these; an answer
 * gives the readings above, so each maps to the most an entry may say of it (declarableReading).
 *
 * That recheck also took a copy whose abstract alone, or part of whose text, was readable as one AskRigor read that
 * far, so the panel listed "abstract only" under "What AskRigor read" on a lead alone. Greptile's review of 12 Nov 2026:
 * a lead's result tells the AI where a copy is and what state it is in; it gives none of the copy's text and no handle
 * to read it, and its receipt signs the identifiers asked for and that state alone. So these two states say what was
 * readable at a source, not what was read. They keep their own words, and show no reading of the text
 * (readingShown): an abstract or a part the answer says it read is then the AI's own account, which the panel lists
 * apart with these words beside it, unless another receipt shows it (a PubMed record's abstract). What an entry may say
 * without being held back is as it was (readingWithinReceipts), so the six blocking checks hold back the same answers.
 */
export const LEAD_READINGS = LEAD_READING_NAMES;
export type LeadReading = typeof LEAD_READINGS[number];
const LEAD_READING_WORDS: Readonly<Record<LeadReading, string>> = {
  lead_abstract_readable: "only its abstract was readable",
  lead_part_readable: "only part of its text was readable",
  lead_paywalled: "not read, a copy AskRigor tried needs a login or a subscription",
  lead_fetch_blocked: "not read, a possible public copy was found but couldn't be fetched to check it",
  lead_no_copy_found: "not read, AskRigor's routes found no open copy they could read in full",
  lead_identity_unverified: "not read, no copy found could be verified as the same paper",
  lead_no_open_copy: "not read, AskRigor did not obtain its full text"
};
const LEAD_STATE_READINGS: Readonly<Record<string, LeadReading>> = {
  ABSTRACT_ONLY: "lead_abstract_readable", PARTIAL_TEXT_READABLE: "lead_part_readable",
  PAYWALL_OR_LOGIN_REQUIRED: "lead_paywalled", CANDIDATE_FOUND_FETCH_BLOCKED: "lead_fetch_blocked",
  NO_COPY_FOUND_AFTER_EXPANDED_SEARCH: "lead_no_copy_found", IDENTITY_MISMATCH: "lead_identity_unverified"
};
/** The readings receipts can show: an answer's, and a lead's. */
export const SHOWN_READINGS = [...ANSWER_READINGS, ...LEAD_READINGS] as const;
export type ShownReading = typeof SHOWN_READINGS[number];
export const SHOWN_READING_LABELS: Readonly<Record<ShownReading, string>> = Object.freeze({
  ...ANSWER_READING_LABELS, ...LEAD_READING_WORDS
});

/** A verified research receipt, as the reading checks read it. */
interface ReadingReceipt { kind: string; claims: Readonly<Record<string, unknown>> }

// A copy the AI found with its own search, which AskRigor didn't fetch itself: the receipt signs the client's index.
const aiCopy = ({ claims }: ReadingReceipt): boolean => claims.retrieval_provider === "client_search_index";

/**
 * The readings a source's verified receipts show, exactly: an audit or a full reading, of a copy AskRigor fetched or of
 * one the AI found; a PubMed record, with its abstract unless the receipt signs that it had none; a DOI's record; a
 * search's listing; a full-text lead, by the state it signs; a full-text service failure; and a checked Atlas finding
 * the call uses.
 */
export function receiptReadings(receipts: readonly ReadingReceipt[], atlasChecked: boolean): Set<ShownReading> {
  const shown = new Set<ShownReading>(atlasChecked ? ["atlas_checked"] : []);
  for (const receipt of receipts) {
    const reading: ShownReading | undefined =
      receipt.kind === "study_audit" || receipt.kind === "review_audit"
        ? aiCopy(receipt) ? "search_copy_audited" : "full_text_audited"
        : receipt.kind === "full_text_read" ? aiCopy(receipt) ? "search_copy_read" : "full_text_read"
        : receipt.kind === "pubmed_record" ? receipt.claims.abs === "0" ? "metadata_only" : "abstract_only"
        : receipt.kind === "doi_resolution" ? "metadata_only"
        : receipt.kind === "literature_search" ? "found_in_search"
        : receipt.kind === "full_text_lead"
          ? LEAD_STATE_READINGS[String(receipt.claims.state)] ?? "lead_no_open_copy"
        : receipt.kind === "full_text_route_failure" ? "route_error"
        : undefined;
    if (reading !== undefined) shown.add(reading);
  }
  return shown;
}

// How much of a source each reading read: its full text audited, its full text, part of it, its abstract, its record, a
// search's listing of it, and nothing of it. A checked Atlas finding stands with an audit, and another tool's reading
// with a full text, which is what the AI's word claims of it; AskRigor read neither here. A lead that found part of a
// text or its abstract readable stands with that much read only as the most an entry may say (READABLE_NOT_READ).
const READING_DEPTH: Readonly<Record<ShownReading, number>> = {
  full_text_audited: 6, search_copy_audited: 6, atlas_checked: 6,
  full_text_read: 5, search_copy_read: 5, other_tool: 5,
  partial_text: 4, lead_part_readable: 4, abstract_only: 3, conference_abstract: 3, lead_abstract_readable: 3,
  metadata_only: 2, found_in_search: 1,
  secondary_only: 0, inaccessible: 0, route_error: 0, lead_paywalled: 0, lead_fetch_blocked: 0, lead_no_copy_found: 0,
  lead_identity_unverified: 0, lead_no_open_copy: 0
};
// The readings a deeper one of the same text shows too: part of it, an abstract, a record and a listing.
const ENTAILED_READINGS: ReadonlySet<ShownReading> = new Set(["partial_text", "abstract_only", "conference_abstract",
  "metadata_only", "found_in_search"]);
// The lead states that found some of a text readable at a source and gave the AI none of it (Greptile's review of
// 12 Nov 2026, at LEAD_READINGS): no reading of the text is shown by them.
const READABLE_NOT_READ: ReadonlySet<ShownReading> = new Set(["lead_part_readable", "lead_abstract_readable"]);
// The not-read readings a lead or a failure shows: no access to it, or it could not be fetched.
const NOT_READ_SHOWN_BY: Readonly<Partial<Record<ShownReading, ReadonlySet<ShownReading>>>> = {
  inaccessible: new Set(["lead_paywalled", "lead_no_copy_found", "lead_identity_unverified", "lead_no_open_copy"]),
  route_error: new Set(["lead_fetch_blocked"])
};
// The readings receipts can show, deepest first, for naming what they show.
const SHOWN_ORDER: readonly ShownReading[] = ["atlas_checked", "full_text_audited", "search_copy_audited",
  "full_text_read", "search_copy_read", "lead_part_readable", "abstract_only", "lead_abstract_readable", "metadata_only",
  "found_in_search", "lead_paywalled", "lead_fetch_blocked", "lead_no_copy_found", "lead_identity_unverified",
  "lead_no_open_copy", "route_error"];

// Whether what the receipts show reaches as deep as an entailed reading: by what they show read, or, with readableToo,
// also by what a lead found readable at a source.
const reaches = (reading: ShownReading, shown: ReadonlySet<ShownReading>, readableToo: boolean): boolean =>
  ENTAILED_READINGS.has(reading) && [...shown].some((other) => other !== "atlas_checked" &&
    (readableToo || !READABLE_NOT_READ.has(other)) && READING_DEPTH[other] >= READING_DEPTH[reading]);

/**
 * Whether a source's receipts show a reading: they show it, or show a deeper reading of the text it reads (a full text
 * read shows part of it, its abstract, a record and a listing too), or, for a reading of nothing, a lead or a failure
 * that says why. Another source's description and another tool's reading are the AI's own account: no receipt shows
 * them. Nor does a lead show an abstract or a part read because it found that much readable (Greptile's review of
 * 12 Nov 2026, at LEAD_READINGS): the lead gave the AI none of it.
 */
export function readingShown(reading: ShownReading, shown: ReadonlySet<ShownReading>): boolean {
  if (shown.has(reading)) return true;
  if ([...NOT_READ_SHOWN_BY[reading] ?? []].some((by) => shown.has(by))) return true;
  return reaches(reading, shown, false);
}

/**
 * Whether a reading an entry gives says no more than a source's receipts leave room for: a reading they show
 * (readingShown), or one no deeper than the abstract or the part a lead found readable. The second is the AI's own
 * account, not a reading the receipts show; it counts here as it did from the recheck of 5 Nov 2026 to Greptile's review
 * of 12 Nov 2026, so that review changes what the panel lists as read and nothing the read_depth check holds back.
 */
function readingWithinReceipts(reading: ShownReading, shown: ReadonlySet<ShownReading>): boolean {
  return readingShown(reading, shown) || reaches(reading, shown, true);
}

/** The deepest reading receipts show, for saying what they do show; undefined when they show none. */
export function deepestShown(shown: ReadonlySet<ShownReading>): ShownReading | undefined {
  return SHOWN_ORDER.find((reading) => shown.has(reading));
}

/**
 * The deepest reading of a source its receipts show read, in the words an answer gives it: an abstract, a record or a
 * search's listing that stands beside a lead (a deeper reading would be shown outright). Undefined when they show none
 * read: what a lead found readable is no reading (READABLE_NOT_READ), and why nothing was read, no access or a
 * failure, is none either. It is for saying what the receipts do show when the bar an entry is held to is only what a
 * lead found readable (Greptile's review of #441, 13 Nov 2026: with a PubMed record's abstract beside a lead that
 * found part of the text readable, the read-depth step said the receipts showed "no reading of it").
 */
export function deepestRead(shown: ReadonlySet<ShownReading>): AnswerReading | undefined {
  const read = SHOWN_ORDER.find((reading) => shown.has(reading) && !READABLE_NOT_READ.has(reading) &&
    READING_DEPTH[reading] > 0);
  return read === undefined ? undefined : declarableReading(read);
}

/**
 * The most an entry may say for what a receipt shows, in a reading an answer gives: for a lead, the reading its state
 * would be. For a lead that found an abstract or part of a text readable this is the bar an entry is held to, as since
 * the recheck of 5 Nov 2026, and not a reading the receipts show (readingShown).
 */
export function declarableReading(reading: ShownReading): AnswerReading {
  switch (reading) {
    case "lead_abstract_readable": return "abstract_only";
    case "lead_part_readable": return "partial_text";
    case "lead_fetch_blocked": return "route_error";
    case "lead_paywalled": case "lead_no_copy_found": case "lead_identity_unverified": case "lead_no_open_copy":
      return "inaccessible";
    default: return reading;
  }
}

/**
 * Whether a reading an answer gives a source claims more than the check verifies, less, or the same, exactly: by how
 * much of the source each read, and, for a full text, by whose copy, since a copy the AI found reads as less than one
 * AskRigor fetched. Another tool's reading is the AI's own account, which AskRigor can't check: it never claims more,
 * and claims less than a full text AskRigor's receipts show read. Against a checked Atlas finding, or another tool's
 * reading, a full text read here claims more. Readings that read as much of the source differ only in their words.
 */
export function compareReadings(declared: AnswerReading, verified: AnswerReading): "same" | "more" | "less" {
  if (ANSWER_READING_LABELS[declared] === ANSWER_READING_LABELS[verified]) return "same";
  if (declared === "other_tool") return verified !== "atlas_checked" && READING_DEPTH[verified] >= 5 ? "less" : "same";
  if (verified === "atlas_checked" || verified === "other_tool") {
    return READING_DEPTH[declared] >= 5 ? "more" : verified === "atlas_checked" ? "less" : "same";
  }
  if (declared === "atlas_checked") return "more";
  // A full text AskRigor fetched, said of a copy the AI found, claims more however deep the AI's copy was read.
  if (OWN_FULL_TEXT.has(declared) && AI_FULL_TEXT.has(verified)) return "more";
  const deeper = READING_DEPTH[declared] - READING_DEPTH[verified];
  if (deeper !== 0) return deeper > 0 ? "more" : "less";
  return AI_FULL_TEXT.has(declared) && OWN_FULL_TEXT.has(verified) ? "less" : "same";
}
const OWN_FULL_TEXT: ReadonlySet<AnswerReading> = new Set(["full_text_audited", "full_text_read"]);
const AI_FULL_TEXT: ReadonlySet<AnswerReading> = new Set(["search_copy_audited", "search_copy_read"]);

/**
 * How the reading a source_reading entry gives a source compares with the reading the check verifies, or with what its
 * receipts show when the check verifies none (the review of 5 Nov 2026 and its recheck): more holds the answer back
 * under read_depth, less is a note. A reading the source's receipts show, or one no deeper than what a lead found
 * readable (readingWithinReceipts), claims no more than they leave room for, and less only when the check verifies a
 * deeper one. Another tool's reading is the AI's own account only for a source key_sources declares read through
 * another tool (other_route read); for any other source it claims more than the check verifies.
 */
export function judgeSourceReading(
  declared: AnswerReading,
  verified: AnswerReading,
  shown: ReadonlySet<ShownReading>,
  { otherRoute = false }: { otherRoute?: boolean } = {}
): "same" | "more" | "less" {
  if (declared === "other_tool" && !otherRoute) return verified === "other_tool" ? "same" : "more";
  if (readingWithinReceipts(declared, shown)) return READING_DEPTH[declared] < READING_DEPTH[verified] ? "less" : "same";
  return compareReadings(declared, verified);
}

/**
 * The readings a key_sources read_depth gives with no receipt behind it, which a lower declaration no receipt can
 * contradict (verifiedAnswerReading): a step that holds back such a reading as claiming more also offers declaring it.
 */
export const DECLARABLE_WITHOUT_RECEIPT: ReadonlySet<AnswerReading> = new Set(["partial_text", "abstract_only",
  "conference_abstract", "secondary_only", "metadata_only"]);

/**
 * W55 point 4 (owner answer 493): the bracket's form (BRACKET_FORM), said by every text that asks for a source's
 * reading. It is defined in full-protocol.ts, which must import nothing local (tests/sense-check.test.ts), and
 * re-exported here for the modules and tests that read it with the rest of a source's reading.
 */
export { BRACKET_FORM };

/**
 * A text that holds the bracket's form more than once, with it said only in its last place (in a final check's result,
 * after STUDY_READING_DISCLOSURE, which ends the readings' lines).
 */
export function onceBracketForm(text: string): string {
  const parts = text.split(` ${BRACKET_FORM}`);
  return parts.length <= 2 ? text : `${parts.slice(0, -1).join("")} ${BRACKET_FORM}${parts.at(-1)!}`;
}

/**
 * When each reading tool's sentence applies: a PubMed record, a full text read to its end, a method audit. Their
 * results add it (readingResultNote), so the answer says how the study was read before its first final check.
 */
export const READING_RESULT_WHEN = {
  record: "If the answer cites this study from this record alone",
  fullText: "With this study's full text read to its end",
  audit: "With this study's methods audited"
} as const;

/**
 * A reading tool's sentence: the reading's words, said beside the study and given in source_reading, with the entry's
 * exact fields and what happens without it. Runtime text. The timing runs of 10 Nov 2026: all 17 checks that held an
 * answer back were a turn's first, mostly over a reading the receipts already showed, whose entry came with guessed
 * field names or none; once a not_ready result named {source, reading, quote}, every next call used them.
 */
export function readingResultNote(when: string, reading: AnswerReading, finalCheck = true): string {
  // W55 point 4: the reading's bracket words (bracketWords), and the bracket's form.
  const say = `${when}, say "${bracketWords(reading)}" beside it in the answer, in the answer's language`;
  // Gemini's catalog has no finalize_research (11 Nov 2026, the review), so its sentence stops at the answer's words.
  return !finalCheck ? `${say}. ${BRACKET_FORM}` : `${say}, and give ` +
    "finalize_research, from its first call, an entry in later_inputs.source_reading as {source, reading, quote}: " +
    `source this study's id as key_sources gives it, reading ${reading}, and quote those words as answer_draft has ` +
    "them. The final check holds back an answer that cites this study as a key source without saying how it was " +
    `read. ${BRACKET_FORM}`;
}

/**
 * W55 point 3 (owner answer 493): when the sentence of each other result about a source applies, beside the three of
 * READING_RESULT_WHEN: a search, a DOI's record, part of a full text, a forum thread, and the video tools. Each result
 * gives one sentence, not one per record. A study's sentence is readingResultNote's, with the source_reading entry a
 * key source needs; a trial, a thread or a video is never a key source (key_sources holds DOIs, PMIDs and PMCIDs), so
 * its sentence stops at the answer's words (sourceResultNote) on every surface.
 */
export const SOURCE_RESULT_WHEN = {
  search: "If the answer cites a study from this search alone",
  doi: "If the answer cites this study from this DOI record alone",
  partial: "If the answer cites this study with only part of its text read",
  trialSearch: "If the answer cites a trial from this search alone",
  threadSearch: "If the answer cites a thread from this search alone",
  thread: "If the answer cites this thread",
  videoSearch: "If the answer cites a video from this search alone",
  video: "If the answer cites this video",
  videos: "If the answer cites one of the videos whose comments are shown here"
} as const;

/** The sentence of a result about a source that is not a key source: the words its bracket says, beside it. */
export function sourceResultNote(when: string, words: string): string {
  return `${when}, say "${words}" beside it in the answer, in the answer's language. ${BRACKET_FORM}`;
}

/**
 * The sentence a full-text or method-audit result adds, from the receipt it just signed: a full text read to its end, or
 * an audit, of a copy the AI found or not. Reading the receipt back gives its kind and provenance exactly; another kind,
 * or no receipt, adds nothing.
 */
export function receiptReadingNote(receipt: string | undefined, secret: string | undefined, finalCheck = true): string {
  const verified = receipt === undefined || secret === undefined ? undefined : verifyResearchReceipt(receipt, { secret });
  if (verified?.ok !== true) return "";
  const reading = sourceBracket([verified])?.reading;
  if (verified.kind === "full_text_read" && (reading === "full_text_read" || reading === "search_copy_read")) {
    return readingResultNote(READING_RESULT_WHEN.fullText, reading, finalCheck);
  }
  if (reading === "full_text_audited" || reading === "search_copy_audited") {
    return readingResultNote(READING_RESULT_WHEN.audit, reading, finalCheck);
  }
  return "";
}

/**
 * A study the draft links that isn't a key source (the owner, 6 November 2026: a ChatGPT answer's "Tanzania cohort"
 * link, a study a claim rests on, gave no reading at all). Its reading is the deepest its verified receipts show, in the
 * words an answer gives it, or, when no receipt ties it, "not looked up by AskRigor". It needs no source_reading entry,
 * and everything about it is a note, unless no receipt ties it: then, since owner answer 493 1c (10 Dec 2026), AskRigor
 * has no record of it, and the AI gives its own account of how it read it, beside it and in source_reading, as for any
 * link with no record (own-account-readings.ts).
 */
export const LINKED_READINGS = [...ANSWER_READINGS, "not_looked_up"] as const;
export type LinkedReading = typeof LINKED_READINGS[number];
export const LINKED_READING_LABELS: Readonly<Record<LinkedReading, string>> = Object.freeze({
  ...ANSWER_READING_LABELS, not_looked_up: "not looked up by AskRigor"
});
/** The most linked studies a result names. */
export const LINKED_READINGS_SHOWN = 30;

/*
 * How each source was read, said beside the source (owner answer 493, 10 December 2026: 1c, 2b, 3b; the owner, 9 Dec:
 * "i wanted it to say inline when the source is mentioned how the source was read and to what extent analyzed"). One
 * short bracket right after the source's name, where the answer first uses it as evidence, says how much was read and
 * how far it was analysed, in words AskRigor works out from its own records (sourceBracket), so the AI copies them
 * instead of judging itself. A reading only the AI can vouch for is marked as unseen by AskRigor. Words are fixed English;
 * the AI gives them in the answer's language. Runtime values only: no published schema names them.
 */

/**
 * How far a source was analysed, as its bracket says (owner answer 493 3b): "methods audited by AskRigor" only from a
 * validated method audit's receipt; "examined, not audited" only as unseen by AskRigor, which nobody can check; and
 * otherwise "not audited". A source of which nothing was read gets no analysis words: its reading says "not read".
 */
export const BRACKET_ANALYSES = ["methods_audited", "examined", "not_audited"] as const;
export type BracketAnalysis = typeof BRACKET_ANALYSES[number];
export const BRACKET_ANALYSIS_WORDS: Readonly<Record<BracketAnalysis, string>> = Object.freeze({
  methods_audited: "methods audited by AskRigor", examined: "examined, not audited", not_audited: "not audited"
});
/** How a bracket marks a reading only the AI vouches for. */
export const OWN_ACCOUNT_WORDS = "unseen by AskRigor";

/**
 * The AI's own account of how it read a source AskRigor has no record for (owner answer 493 1c): a link no verified
 * receipt ties to a source, or one of ChatGPT's own source markers. Only a source read in part or to its end may
 * add "examined, not audited" (3b). These declarations always appear as unseen by AskRigor.
 */
export const OWN_READINGS = OWN_READING_NAMES;
export type OwnReading = typeof OWN_READINGS[number];
const OWN_READING_DEPTH: Readonly<Record<OwnReading, { words: string; read: boolean; examined: boolean }>> = {
  own_summary: { words: "only a summary of it", read: false, examined: false },
  own_search_result: { words: "only a search result", read: false, examined: false },
  own_read_in_part: { words: "part of it", read: true, examined: false },
  own_read_to_end: { words: "all of it", read: true, examined: false },
  own_not_opened: { words: "not read for this answer", read: false, examined: false },
  own_read_in_part_examined: { words: "part of it", read: true, examined: true },
  own_read_to_end_examined: { words: "all of it", read: true, examined: true }
};
/** A summary and a search result are two ways to report the same depth. */
export function ownReadingRank(reading: OwnReading): number {
  return OWN_READINGS.indexOf(reading === "own_summary" ? "own_search_result" : reading);
}
/** Each own-account reading's words, as the question gave them, with "examined, not audited" where the AI adds it. */
export const OWN_READING_LABELS: Readonly<Record<OwnReading, string>> = Object.freeze(Object.fromEntries(OWN_READINGS
  .map((reading) => [reading, OWN_READING_DEPTH[reading].examined
    ? `${OWN_READING_DEPTH[reading].words}, ${BRACKET_ANALYSIS_WORDS.examined}` : OWN_READING_DEPTH[reading].words])) as
  Record<OwnReading, string>);
export const OWN_READING_LIST = OWN_READINGS.map((name) => `${name} (${OWN_READING_LABELS[name]})`).join(", ");
export const OWN_READING_PLAN = "Before the first final check, give later_inputs.source_reading an entry " +
  "{source, reading, quote} for each link or source marker AskRigor has no record of. Use the exact link or marker, " +
  "choose the reading from " + OWN_READING_LIST +
  ", and copy the answer's words about that reading into quote. " + BRACKET_FORM + " " +
  "Placement is writing guidance. The final check verifies that the quoted words appear in the answer.";

// H7 native relevant-instructions trial: a receipt-free web bibliography was submitted as key_sources/validated in
// all four first calls, then partial_text (a key-source reading) in all four second calls. The external-reading lane
// already exists; teach its exact contract before the draft instead of admitting an unverified source as validated.
// This text is used only by the new relevant-instructions path. No finalizer admission or catalog rule changes.
export const RELEVANT_FIRST_FINAL_CHECK = "Prepare the complete first finalize_research call after doing the research. " +
  "Give research_target exactly as registered, answer_draft as the complete answer to deliver (include material limits " +
  "and any applicable closing questions now), receipts from AskRigor, and plain_answer_comparison for every registered " +
  "claim if its receipt is passed. Use the declared safety question, safety claims and named-harm screen as applicable. " +
  "key_sources is NOT your web bibliography: it covers the decision-critical studies and AskRigor-read threads, " +
  "with the records that support their declared status and depth (including checked Atlas evidence when used). " +
  "Do the required study acquisition or audit; do not omit a decision-critical study that needs it. Ordinary external " +
  "web pages (for example official practical guidance) are not validated key sources just because you read them. " +
  "Keep their links and actual readings in the answer. If these are your only sources and no key-source declarations " +
  "apply, send key_sources: [] and state that no study's methods were checked in full text. Do not remove supporting " +
  "evidence to make the check pass. For each external link or source marker AskRigor has no record of, say the actual reading " +
  "beside the source, marked \"unseen by AskRigor\" in the answer's language, and send an entry in " +
  "later_inputs.source_reading, {source, reading, quote}, for example " +
  '{"source":"https://example.org/rule","reading":"own_read_in_part","quote":"part read, not audited, unseen by AskRigor"}. ' +
  "Use the exact link or marker, copy the actual reading words verbatim from answer_draft, and choose the matching " +
  "own_ value: " + OWN_READING_LIST + ". For these entries do not use key-source readings such as partial_text, " +
  "full_text_read or other_tool. Choose own_search_result for a search snippet, not own_read_in_part. " +
  "For key_sources, keep their required separate status, read_depth, receipts and reading declarations. " +
  BRACKET_FORM + " Placement is writing guidance. The final check verifies that the quoted words appear in the answer. " +
  "A ready_with_limits result passes with limits; do not repeat the call for optional later-answer declarations " +
  "or merely to append the result's own end lines.";

// H8-F's successful second call retained all source links and the plain registration receipt, but removed the
// external URLs from the native study list, reported own readings and corrected unsupported comparison outcomes.
// Show that combination before drafting, not only in a rejected result. Use only with the split dev catalog.
export const SPLIT_SOURCE_LANES_EXAMPLE = JSON.stringify({
  receipt_backed_sources: [], receipt_source_readings: [],
  outside_source_readings: [{ source: "https://example.org/rule", reading: "own_read_in_part",
    quote: "part read, not audited, unseen by AskRigor" }],
  plain_answer_comparison: [{ claim: "A claim copied exactly from registration", outcome: "not_checked" }]
});
export const SPLIT_SOURCE_LANES_DESCRIPTION = "Two different source lanes. receipt_backed_sources contains " +
  "decision-critical studies that require acquisition/audit and native-read threads with matching AskRigor " +
  "source records; receipt_source_readings describes how those cited sources were read. If a required study " +
  "record is missing, acquire it or report the actual unresolved lead in this lane, not as a validated study. " +
  "Ordinary external web " +
  "sources without a matching source record go ONLY in outside_source_readings, which uses own_* reading values. " +
  "A registration receipt is not a source receipt. For web-only practical guidance with only that receipt and no " +
  "required study acquisition, the correct receipt_backed_sources and receipt_source_readings are both []. " +
  "Outside links remain in the draft; copying an outside link into the study list falsely asks the gate for a " +
  "source receipt you do not have. Required study records and audits still apply. Example of the source and " +
  "comparison fields for an external-web answer: " + SPLIT_SOURCE_LANES_EXAMPLE + ". The example claim is " +
  "a placeholder, not a claim to add. not_checked means the registered claim was not tested on a basis this check " +
  "can accept; confirmed/corrected/qualified need the actual quoted finding and its supported backing. " +
  "Keep the results of your outside research and their actual reading notes in the answer even where this check " +
  "cannot certify the comparison.";

export const RELEVANT_SPLIT_SOURCE_FIRST_FINAL_CHECK = SPLIT_SOURCE_LANES_DESCRIPTION + " " +
  "Before the first final check, finish the answer you intend to deliver, include any material evidence limits and " +
  "applicable closing questions, and do the necessary supplementary research if an important qualification remains " +
  "unresolved. Keep research_target as registered, all AskRigor receipts, and an honest plain_answer_comparison " +
  "entry for every registered claim when the plain receipt is passed. Apply the prescribed safety question, harm " +
  "screen and study audit requirements. Do not mark a claim confirmed solely because you read an external website " +
  "if the comparison lacks the backing that its schema calls for. Do not remove supporting evidence to make the " +
  "check pass. If no key studies were audited, say no study's methods were checked in full text. Each outside link " +
  "or source marker has an exact outside_source_readings entry: the link or marker, actual reading from " +
  OWN_READING_LIST + ", and the reading-description words copied verbatim from the draft beside that source " +
  "(or beside a group of links actually read the same way), " +
  "marked unseen by AskRigor, in the answer's language. A search result is not a part read. The quote is how you " +
  "read the source, not what the source says. " + BRACKET_FORM +
  " Placement is writing guidance. The final check verifies that the quoted words appear in the answer. " +
  "Use one form of the source fields (new " +
  "catalog or cached legacy), not both. A ready or ready_with_limits check passes for the checked draft, not a " +
  "rewrite: preserve its source-reading disclosures verbatim and add only the server-required end lines. If the " +
  "answer itself needs correction, follow the applicable recheck guidance rather than claiming a changed draft passed.";

export const WHOLE_THREAD_WORDS = "whole thread read, not audited";

export function isOwnReading(value: unknown): value is OwnReading {
  return typeof value === "string" && (OWN_READINGS as readonly string[]).includes(value);
}

/**
 * What of a video AskRigor's receipts show was read: its record (title and description), its comments, some of its
 * comments, the video itself as Gemini read it, or the video and its comments or some of them. A video a search only
 * listed was found, not read. "Its comments read" says every comment AskRigor retrieved reached the AI; a page of them,
 * the comments a search matched (query-bounded) or a sample of them is "some of its comments read" (the review of W55's
 * first build: a comment search and a single page were worded "its comments read", more than was read).
 */
export const VIDEO_READINGS = ["video_record", "video_comments", "video_some_comments", "video_read",
  "video_read_and_comments", "video_read_and_some_comments"] as const;
export type VideoReading = typeof VIDEO_READINGS[number];
export const VIDEO_READING_LABELS: Readonly<Record<VideoReading, string>> = Object.freeze({
  video_record: "only its title and description read",
  video_comments: "its comments read",
  video_some_comments: "some of its comments read",
  video_read: "the video read by Gemini",
  video_read_and_comments: "the video read by Gemini and its comments read",
  video_read_and_some_comments: "the video read by Gemini and some of its comments read"
});
/** A comment result's video reading: every comment it retrieved reached the AI, or only some of them. */
export function commentsReading(all: boolean): VideoReading {
  return all ? "video_comments" : "video_some_comments";
}

// How much another tool read of a source key_sources declares read through it (other_route read), by the read_depth it
// declares (owner answer 493 point 2: "read through another tool, unseen by AskRigor" hid how much that tool read).
// The bracket's words, as rules so a stopped check's report keeps them: AskRigor audited none of it, and only the AI
// vouches for it. A read_depth that says nothing was read keeps the old words, as does a source that declares none.
const OTHER_TOOL_ABSTRACT = rule`abstract read through another tool, not audited, unseen by AskRigor`;
const OTHER_TOOL_RULES: Partial<Readonly<Record<AnswerReading, CheckRule>>> = {
  full_text_read: rule`full text read through another tool, not audited, unseen by AskRigor`,
  partial_text: rule`part of the text read through another tool, not audited, unseen by AskRigor`,
  abstract_only: OTHER_TOOL_ABSTRACT, conference_abstract: rule`conference abstract read through another tool, not audited, unseen by AskRigor`,
  metadata_only: rule`title and record read through another tool, not audited, unseen by AskRigor`
};
/** Whether a read_depth says how much another tool read, so a source read through it carries it as tool_read. */
export function otherToolRead(depth: string | undefined, acceptedFull = false): depth is AnswerReading {
  // A full-text declaration needs the final check's matching lead/retry gate; a bare bracket cannot authorize it.
  return depth !== undefined && (depth !== "full_text_read" || acceptedFull) && Object.hasOwn(OTHER_TOOL_RULES, depth);
}
/**
 * A reading's words as the check gives them in a step, a rule: for a reading through another tool, with how much that
 * tool read (tool_read) when key_sources declares it; otherwise the reading's own words (answerReadingRule).
 */
export function sourceReadingRule(reading: AnswerReading, toolRead?: AnswerReading, shown = true): CheckRule {
  if (reading !== "other_tool") {
    return shown ? ANSWER_READING_RULES[reading] : rule`${ANSWER_READING_RULES[reading]}, unseen by AskRigor`;
  }
  if (toolRead === undefined) return ANSWER_READING_RULES.other_tool;
  return OTHER_TOOL_RULES[toolRead] ?? ANSWER_READING_RULES.other_tool;
}
/**
 * A key source's bracket words, as the result's line and the steps hand them to the AI: a reading through another tool
 * with how much that tool read (sourceReadingRule), and any other reading's bracketWords.
 */
export function sourceReadingWords(reading: AnswerReading, toolRead?: AnswerReading): string {
  return reading === "other_tool" ? sourceReadingRule(reading, toolRead).text : bracketWords(reading);
}
/** Other-tool readings for the panel, including the mark on each one. */
export const OTHER_TOOL_PANEL_WORDS: Readonly<Record<string, string>> = Object.freeze(Object.fromEntries(
  Object.entries(OTHER_TOOL_RULES).map(([depth, words]) => [depth, words!.text])));

/** How much of a source a bracket says was read: AskRigor's reading names, a video's, or the AI's own account. */
export type BracketReading = AnswerReading | VideoReading | OwnReading;
/** A source's bracket: how much was read, who vouches for it, how far it was analysed, and the words for the answer. */
export interface SourceBracket {
  reading: BracketReading;
  vouched: "askrigor" | "ai";
  analysis?: BracketAnalysis;
  words: string;
}

// The video receipts, by what of a video each shows read.
const VIDEO_DISCOVERY_KINDS: ReadonlySet<string> = new Set(["youtube_search", "youtube_survey", "youtube_scout",
  "youtube_candidate_check"]);
const positive = (value: unknown): boolean => Number(value) > 0;

// A video audit's receipt that shows every comment it retrieved reached the AI: its chain ran from the first page to the
// last, replies reconciled, its comments lock passed, nothing was left to continue, and the view showed them all. Only
// such a receipt says all of a video's comments were read: a comment read's receipt signs only how many came back, so
// it can't tell a whole read from a page or a search's matches, and a community audit's from a sample.
const flagSet = (value: unknown): boolean => String(value) === "1";
const allComments = ({ kind, claims }: ReadingReceipt): boolean => kind === "youtube_video_audit" &&
  String(claims.lock) === "pass" && flagSet(claims.f) && flagSet(claims.tx) && flagSet(claims.rr) && !flagSet(claims.cr) &&
  positive(claims.shown) && Number(claims.shown) >= Number(claims.records);

// A community audit's selected videos need not have any comments shown. Its signed read list names only those that do.
function communityCommentsShown(claims: ReadingReceipt["claims"], video?: string): boolean {
  const read = Array.isArray(claims.read) ? claims.read : typeof claims.read === "string" ? [claims.read] : [];
  return video === undefined ? read.some((id) => typeof id === "string" && id.length > 0) : read.includes(video);
}

/** What a video's verified receipts show of it, deepest first; undefined when none is a video receipt. */
function videoReading(receipts: readonly ReadingReceipt[], video?: string): VideoReading | "found_in_search" | undefined {
  const scoped = video === undefined ? receipts : receipts.filter(({ kind, claims }) =>
    kind === "youtube_community_audit" || VIDEO_DISCOVERY_KINDS.has(kind) || claims.video === video);
  // A reading of one moment (mode moment) is part of the video only, so it is not the video read.
  const read = scoped.some(({ kind, claims }) => kind === "youtube_video_claims" && claims.mode !== "moment");
  const comments = scoped.some(({ kind, claims }) =>
    (kind === "youtube_video_audit" && positive(claims.shown ?? claims.records)) ||
    (kind === "youtube_comments_read" && positive(claims.records)) ||
    (kind === "youtube_community_audit" && communityCommentsShown(claims, video)));
  const all = scoped.some(allComments);
  if (read) return comments ? all ? "video_read_and_comments" : "video_read_and_some_comments" : "video_read";
  if (comments) return commentsReading(all);
  if (scoped.some(({ kind }) => kind === "youtube_video_metadata")) return "video_record";
  return scoped.some(({ kind }) => VIDEO_DISCOVERY_KINDS.has(kind)) ? "found_in_search" : undefined;
}

/** The panel counts receipts for source content, including an abstract, a thread, a video or its comments. */
export function receiptsShowSourceContent(receipts: readonly ReadingReceipt[], video?: string): boolean {
  if (video === undefined) {
    return receipts.some(({ kind }) => kind === "forum_thread_read") ||
      readingShown("abstract_only", receiptReadings(receipts, false));
  }
  // A community audit names every selected video, but only its read list had comments in the returned view.
  const readReceipts = receipts.filter(({ kind, claims }) => kind === "youtube_community_audit"
    ? communityCommentsShown(claims, video) : claims.video === video);
  if (readReceipts.some(({ kind }) => kind === "youtube_video_claims")) return true; // includes a single moment
  const reading = videoReading(readReceipts, video);
  return reading !== undefined && reading !== "video_record" && reading !== "found_in_search";
}

// Whether a forum page's or Reddit thread's read reached its end with nothing before or after it, as the final check
// reads a thread in full (forum-tools.ts signs e, pv and pa; a Reddit read continuing another signs m).
const wholeThread = ({ claims }: ReadingReceipt): boolean => claims.e === "1" &&
  (claims.v === "reddit" ? claims.m === undefined : claims.pv === "0" && claims.pa !== "1");

/** A reading's bracket words when AskRigor's records vouch for it: its words, and "not audited" when it read some. */
export function bracketWords(reading: AnswerReading | VideoReading): string {
  if ((VIDEO_READINGS as readonly string[]).includes(reading)) {
    return `${VIDEO_READING_LABELS[reading as VideoReading]}, ${BRACKET_ANALYSIS_WORDS.not_audited}`;
  }
  const answer = reading as AnswerReading;
  // An audit's words already say so; a checked Atlas finding stands on its own record; another tool's reading is the
  // AI's account, which sourceBracket words with how much that tool read; and a source nothing of which was read has no
  // analysis to state.
  if (answer === "full_text_audited" || answer === "search_copy_audited" || answer === "atlas_checked" ||
    answer === "other_tool" || READING_DEPTH[answer] < READING_DEPTH.metadata_only) return ANSWER_READING_LABELS[answer];
  return `${ANSWER_READING_LABELS[answer]}, ${BRACKET_ANALYSIS_WORDS.not_audited}`;
}

/** An own-account reading's bracket words: its words, "not audited" when it read some, and whose account it is. */
export function ownBracketWords(reading: OwnReading): string {
  const { read, examined } = OWN_READING_DEPTH[reading];
  return `${OWN_READING_LABELS[reading]}${!examined && read ? `, ${BRACKET_ANALYSIS_WORDS.not_audited}` : ""}, ` +
    OWN_ACCOUNT_WORDS;
}

/**
 * A source's bracket, from its verified receipts (owner answer 493, point 2): how much was read, who vouches for it, and
 * whether a method audit validated. In this order: a validated audit (of AskRigor's copy, or of one the AI found when
 * every audit was); a source read through another tool, which only the AI vouches for, said with how much that tool
 * read when key_sources declares it; a video, by its receipts; a forum thread, read to its end or in part; a paper, by
 * the deepest reading its receipts show (receiptReadings, linkedReading), or a checked Atlas finding; and, when no
 * receipt shows anything of it, the AI's own account, when it gives one. Undefined when nothing vouches for any reading.
 * "Examined, not audited" comes only from the AI's own account (3b); "methods audited by AskRigor" only from an audit.
 */
export function sourceBracket(
  receipts: readonly ReadingReceipt[],
  { atlasChecked = false, own, otherTool, video: videoId }: {
    atlasChecked?: boolean;
    /** The cited video when a community audit's receipt covers several selected videos. */
    video?: string;
    /** The AI's own account, for a source no receipt shows (owner answer 493 1c). */
    own?: OwnReading;
    /** A key source read through another tool (other_route read), with the read_depth key_sources declares. */
    otherTool?: { depth?: string };
  } = {}
): SourceBracket | undefined {
  const audits = receipts.filter(({ kind }) => kind === "study_audit" || kind === "review_audit");
  if (audits.length > 0) {
    const reading = audits.every(aiCopy) ? "search_copy_audited" : "full_text_audited";
    return { reading, vouched: "askrigor", analysis: "methods_audited", words: ANSWER_READING_LABELS[reading] };
  }
  if (otherTool !== undefined) {
    return { reading: "other_tool", vouched: "ai", analysis: "not_audited",
      words: sourceReadingWords("other_tool", otherToolRead(otherTool.depth) ? otherTool.depth : undefined) };
  }
  const video = videoReading(receipts, videoId);
  if (video !== undefined) {
    return video === "found_in_search" ? { reading: video, vouched: "askrigor", words: bracketWords(video) }
      : { reading: video, vouched: "askrigor", analysis: "not_audited", words: bracketWords(video) };
  }
  const threads = receipts.filter(({ kind }) => kind === "forum_thread_read");
  if (threads.length > 0) {
    const reading = threads.some(wholeThread) ? "full_text_read" : "partial_text";
    return { reading, vouched: "askrigor", analysis: "not_audited",
      words: reading === "full_text_read" ? WHOLE_THREAD_WORDS : bracketWords(reading) };
  }
  const shown = linkedReading(receiptReadings(receipts, atlasChecked));
  if (shown !== "not_looked_up") {
    const analysis = shown === "atlas_checked" || READING_DEPTH[shown] < READING_DEPTH.metadata_only ? undefined
      : "not_audited" as const;
    return { reading: shown, vouched: "askrigor", ...(analysis === undefined ? {} : { analysis }),
      words: bracketWords(shown) };
  }
  if (own === undefined) return undefined;
  const { read, examined } = OWN_READING_DEPTH[own];
  return { reading: own, vouched: "ai", ...(examined ? { analysis: "examined" as const }
    : read ? { analysis: "not_audited" as const } : {}), words: ownBracketWords(own) };
}
export const linkedReadingCheckSchema = z.object({
  source: z.string(),
  name: z.string(),
  reading: z.enum(LINKED_READINGS)
}).strict();
export type LinkedReadingCheck = z.output<typeof linkedReadingCheckSchema>;

/**
 * A linked study's reading, from what its receipts show (receiptReadings): the deepest reading they show read, in the
 * words an answer gives it; why nothing was read, when that is all they show; or "not looked up" when no receipt names
 * the study. A lead that found an abstract or part of a text readable gave the AI none of it (Greptile's review of
 * 12 Nov 2026, at LEAD_READINGS). So on such a lead alone the study was found, not read: never "abstract only" or "part
 * of the text read", and never "no access", since some of it was readable. A PubMed record's abstract or a DOI's record
 * beside the lead still gives that reading.
 */
export function linkedReading(shown: ReadonlySet<ShownReading>): LinkedReading {
  const readable = [...READABLE_NOT_READ].some((reading) => shown.has(reading));
  const deepest = SHOWN_ORDER.find((reading) => shown.has(reading) && !READABLE_NOT_READ.has(reading));
  if (deepest === undefined) return readable ? "found_in_search" : "not_looked_up";
  return readable && READING_DEPTH[deepest] < READING_DEPTH.found_in_search ? "found_in_search"
    : declarableReading(deepest);
}

/**
 * The result's line naming each linked study's reading up front, beside the key sources' line: the answer says it
 * beside each, and no source_reading entry is asked for. A study no receipt ties (not_looked_up) is one AskRigor has no
 * record of, so since owner answer 493 1c (W55 point 5) the line asks the AI's own account of it, and its entry.
 */
export function linkedReadingGuidance(readings: readonly LinkedReadingCheck[], afterKeySources: boolean): string {
  const read = readings.filter(({ reading }) => reading !== "not_looked_up");
  const unrecorded = readings.filter(({ reading }) => reading === "not_looked_up");
  const each = unrecorded.length === 1 ? "it" : "each";
  return [
    ...(read.length === 0 ? [] : [(afterKeySources ? "The answer also links studies that aren't key sources: say " +
      "beside each how it was read too, in the answer's language, with no source_reading entry: "
      : "Say beside each study the answer links how it was read, in the answer's language; studies that aren't key " +
        "sources need no source_reading entry: ") +
      read.map(({ name, reading }) => `${name}, "${bracketWords(reading as AnswerReading)}"`).join("; ") + "."]),
    ...(unrecorded.length === 0 ? [] : [`AskRigor has no record of ${unrecorded.map(({ name }) => name).join("; ")}: ` +
      `say beside ${each} how you read it, marked "${OWN_ACCOUNT_WORDS}", and give ${each} a later_inputs.source_reading entry ` +
      `{source, reading, quote}, with source the link exactly as answer_draft has it and reading one of ` +
      `${OWN_READINGS.join(", ")}.`])
  ].join(" ") + ` ${BRACKET_FORM}`;
}

/**
 * Beside the readings (the owner, 6 November 2026), worded as HRP StudyReadDepthDisclosure words it (the review of #422):
 * beside each claim a study supports, what was read of it; and for each key study, who paid for it, or that the paper
 * doesn't say. Neither is a limit the answer may choose to leave out under LimitsNote. Since owner answer 493 (2b, 10 Dec
 * 2026), the rule covers any source an answer uses as evidence, beside it where the answer first uses it, so this says
 * so, with the bracket's form (W55 point 4).
 */
export const STUDY_READING_DISCLOSURE = "HRP StudyReadDepthDisclosure requires, beside each source the answer uses as " +
  "evidence, where it first uses it, what was read of that source, and, for each key study, who paid for it (or that " +
  "the paper doesn't say), so these are not among the limits the answer may choose to leave out. " + BRACKET_FORM;

/**
 * A study linked by a page with no identifier in its address that no receipt signs (a JAMA /fullarticle/ page, a Lancet
 * PII) is one the check can't name (the review of #422), and so is one linked by a publisher's address that holds its
 * DOI, after which a version, a view or a longer DOI can follow (its third round): the check reads doi.org and PubMed
 * addresses exactly. So the result asks for links it can read, and for the answer's own words otherwise.
 */
export const STUDY_LINK_GUIDANCE = "Link each study by its doi.org or PubMed address when you can, so AskRigor can " +
  "show how it was read; for a study linked otherwise, say its reading yourself.";

/**
 * The result's line naming each key source's reading up front, so the answer can say it before a check blocks, with
 * the reading's name for source_reading, and, for a reading AskRigor's receipts don't show, what they do show.
 */
export function sourceReadingGuidance(readings: readonly SourceReadingCheck[]): string {
  return "Say beside each study how it was read, in the answer's language, and give each in " +
    "later_inputs.source_reading as {source, reading, quote}: source its id as key_sources gives it, reading as named " +
    "here, and quote those words, copied from answer_draft: " +
    readings.map(({ name, reading, shown, receipts, tool_read: toolRead }) =>
      `${name}, "${sourceReadingWords(reading, toolRead)}${shown || reading === "other_tool" ? "" : `, ${OWN_ACCOUNT_WORDS}`}" (${reading})` +
      (shown || reading === "other_tool" ? ""
        : receipts === undefined ? ", no receipt here shows it"
        : `, AskRigor's receipts show "${SHOWN_READING_LABELS[receipts]}"`)).join("; ") +
    `. ${BRACKET_FORM}`;
}

// What carries an identifier on: a letter or digit, or the punctuation a DOI holds followed by one. So "10.1000/abc."
// and "(10.1000/abc)" name 10.1000/abc, and so does "10.1000/abc。" before more text, while "10.1000/abc.2" and
// "10.1000/abcd" name other papers. Exact, the same in any language.
const IDENTIFIER_GOES_ON = /^(?:[\p{L}\p{N}]|[-._;()/:]+[A-Za-z0-9])/u;

/**
 * Whether text names a key source by its identifier, normalized as the gate normalizes it: a DOI in any case, a PMID
 * as a whole number, a PMCID as PMC with its whole number. A web address names its page only as a link, which the
 * gate's link check reads. Exact: identifiers are forms, not meanings.
 */
export function identifierShown(text: string, id: string): boolean {
  if (/^https?:\/\//iu.test(id)) return false;
  const digits = /^\d+$/u.test(id);
  const haystack = digits ? text : text.toLowerCase();
  const needle = digits ? id : id.toLowerCase();
  if (needle === "") return false;
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    const before = haystack.slice(0, at);
    const after = haystack.slice(at + needle.length);
    if (digits ? /\p{Nd}$/u.test(before) || /^\p{Nd}/u.test(after)
      : /[\p{L}\p{N}]$/u.test(before) || IDENTIFIER_GOES_ON.test(after)) continue;
    return true;
  }
  return false;
}

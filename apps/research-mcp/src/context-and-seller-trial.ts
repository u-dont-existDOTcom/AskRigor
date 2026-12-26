import { z } from "zod";
import { displayedProse, visibleText, NOT_PROSE } from "./displayed-prose.js";
import { SIZEINCONTEXTOFALTERNATIVES, NAMEDSELLERRECORDCHECK } from "./context-and-seller-rules.js";

// W177: these are the entire short arm. The AI decides applicability; the server never
// infers a seller search or a meaningful comparison from the person's words.
export const SHORT_SELLER_GUIDANCE =
  "After checking official records for a named seller, brand or maker, say which records and what you found. If absence could look like proof of safety, explain why once: public records may omit inspection findings.";
export const SHORT_CONTEXT_GUIDANCE =
  "Give the relevant size if you can. If comparing causes or options matters and you found nothing on a common measure, say so once and leave it unranked.";

export const CONTEXT_AND_SELLER_SECTION = "context_and_seller_trial";
export const CONTEXT_AND_SELLER_REMINDER =
  'Before choosing research or giving health-product advice, load the additional context and named-seller instructions ' +
  'with load_protocol (protocol "hrp", section "context_and_seller_trial"). They apply by meaning, in any language; ' +
  'they do not turn a plain lookup into research or delay urgent care.';

export const CONTEXT_SEARCH_TASK =
  "Once research goes ahead, make one context search for a source comparing the main causes or options on a common measure. " +
  "If none turns up, record none found and move on. Reuse the result when replanning; this is not an additional search " +
  "after each menu or a reason to delay urgent action.";

export const CONTEXT_AND_SELLER_GUIDANCE =
  "Additional account-scoped trial instructions; these are not canonical HRP bytes and give no claim of having read HRP.\n" +
  SIZEINCONTEXTOFALTERNATIVES + "\n" + NAMEDSELLERRECORDCHECK +
  "\nFor the context rule, make one dedicated search for a source with the main comparisons on a common measure; " +
  "reuse what you found on replanning. If no comparison turns up, record none found and move on. Do not stop " +
  "other required research. With plan_research, give later_inputs.context_applies as true or false beside researchMenu, " +
  "including when you made or were handed the plan. Do not make a chart from incomparable figures. For the seller rule, use your own " +
  "available search and source-reading tools. AskRigor does not search regulator records for you; if access is " +
  "missing, say what was not checked. Neither instruction adds a blocking final check. " +
  "With finalize_research, send later_inputs.context_comparison as {status: given, none_found, not_applicable, or not_checked}; " +
  "for given, include answer_quote copied from the displayed comparison. " +
  "Send later_inputs.seller_records with one entry per seller to which the rule applies, or [] if none applies. " +
  "Each has seller (as written) and optional check; omit check when incomplete. In check, give legal_name, " +
  "other_names (array, empty if none known), manufacturer if known, where_searched (array of regulator sources and jurisdictions), " +
  "findings (array, empty if none found), and answer_quote (copy the displayed passage with the name and its record). " +
  "Each finding has date, document_type, subject, url, reading (first_hand or second_hand), recall_started_by and closure when known. " +
  "These are your declarations, not AskRigor verification of regulatory findings or of the comparison. " +
  "If either is missing or incomplete the final check reports the limit, never another required round.";


export const CONTEXT_DECLARATION_LIMIT = "The AI didn't give the check a clear report of whether it compared this with other causes or options.";
export const CONTEXT_NONE_FOUND_LIMIT = "The AI says it found no comparison with other causes or options.";
export const CONTEXT_NOT_CHECKED_LIMIT = "The AI says it didn't check for a comparison with other causes or options.";
export const CONTEXT_QUOTE_LIMIT = "The AI says it gave a comparison, but the check couldn't find the passage it named in the answer's own text.";
export const SELLER_DECLARATION_LIMIT = "The AI didn't give the check a clear report of whether it checked the official records of any seller it names.";
export const SELLER_UNCHECKED_LIMIT = "For at least one seller, the AI didn't give the check both the official-record details and a matching passage beside the name.";
export const SELLER_NO_RECORD_LIMIT = "The AI says it found no official record for at least one seller. That doesn't mean the seller is fine.";
export const SELLER_SECOND_HAND_LIMIT = "The AI says at least one finding about a seller was read only second-hand.";

const nonempty = (max: number) => z.string().trim().min(1).max(max);
const contextComparison = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("given"), answer_quote: nonempty(4000) }),
  z.strictObject({ status: z.enum(["none_found", "not_applicable", "not_checked"]) }),
]);
const sellerRecords = z.array(z.strictObject({
  seller: nonempty(200),
  check: z.strictObject({
    legal_name: nonempty(200),
    other_names: z.array(nonempty(200)).max(30),
    manufacturer: nonempty(200).optional(),
    where_searched: z.array(nonempty(500)).min(1).max(20),
    findings: z.array(z.strictObject({
      date: nonempty(80), document_type: nonempty(120), subject: nonempty(600),
      url: z.httpUrl().max(2000), reading: z.enum(["first_hand", "second_hand"]),
      recall_started_by: nonempty(200).optional(), closure: nonempty(120).optional(),
    })).max(30),
    answer_quote: nonempty(4000),
  }).optional(),
})).max(3);

export interface ContextAndSellerDeclarations {
  context?: unknown;
  sellers?: unknown;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** On a trial call only: separate the advisory envelopes without changing any other final-check input. */
export function splitContextAndSeller(input: Record<string, unknown>): {
  ordinary: Record<string, unknown>; declarations: ContextAndSellerDeclarations;
} {
  let later = input.later_inputs;
  if (typeof later === "string") {
    try { later = JSON.parse(later) as unknown; } catch { return { ordinary: input, declarations: {} }; }
  }
  if (!record(later) || (!Object.hasOwn(later, "context_comparison") && !Object.hasOwn(later, "seller_records"))) {
    return { ordinary: input, declarations: {} };
  }
  const { context_comparison: context, seller_records: sellers, ...rest } = later;
  const ordinary = { ...input };
  if (Object.keys(rest).length === 0) delete ordinary.later_inputs;
  else ordinary.later_inputs = typeof input.later_inputs === "string" ? JSON.stringify(rest) : rest;
  return { ordinary, declarations: { context, sellers } };
}

function proseBlocks(draft: string): string[] {
  // Match displayed words, folding emphasis marks as the existing caveat check does. Hidden blocks and link
  // destinations have already been removed by the prose parser.
  return displayedProse(draft).map(block => visibleText(block).normalize("NFC").replace(/[*_]/gu, "").replace(/\s+/gu, " ").trim());
}

/** Exact, displayed, contiguous prose only; never a judgment of meaning or factual accuracy. */
export function contextAndSellerLimits(declarations: ContextAndSellerDeclarations, draft: string): string[] {
  const limits: string[] = [];
  const blocks = proseBlocks(draft);
  const copied = (quote: string): string | undefined => {
    const candidate = proseBlocks(quote);
    const text = candidate.length === 1 ? candidate[0] : undefined;
    return text && !text.includes(NOT_PROSE) && blocks.some(block => block.includes(text)) ? text : undefined;
  };
  const context = contextComparison.safeParse(declarations.context);
  if (!context.success) limits.push(CONTEXT_DECLARATION_LIMIT);
  else if (context.data.status === "none_found") limits.push(CONTEXT_NONE_FOUND_LIMIT);
  else if (context.data.status === "not_checked") limits.push(CONTEXT_NOT_CHECKED_LIMIT);
  else if (context.data.status === "given" && copied(context.data.answer_quote) === undefined) limits.push(CONTEXT_QUOTE_LIMIT);
  const sellers = sellerRecords.safeParse(declarations.sellers);
  if (!sellers.success) limits.push(SELLER_DECLARATION_LIMIT);
  else {
    const incomplete = sellers.data.some(({ seller, check }) => {
      const quote = check === undefined ? undefined : copied(check.answer_quote);
      return quote === undefined || !quote.includes(seller.normalize("NFC")) || quote === seller.normalize("NFC");
    });
    if (incomplete) limits.push(SELLER_UNCHECKED_LIMIT);
    if (sellers.data.some(({ check }) => check?.findings.length === 0)) limits.push(SELLER_NO_RECORD_LIMIT);
    if (sellers.data.some(({ check }) => check?.findings.some(finding => finding.reading === "second_hand"))) {
      limits.push(SELLER_SECOND_HAND_LIMIT);
    }
  }
  return limits;
}

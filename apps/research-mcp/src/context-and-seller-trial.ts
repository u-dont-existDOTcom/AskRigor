import { z } from "zod";

export function contextAndSellerTrialFor(devAccount: boolean,
  value = process.env.ASKRIGOR_CONTEXT_AND_SELLER_TRIAL): boolean {
  return devAccount && value === "enabled";
}

export const CONTEXT_AND_SELLER_REMINDER =
  "Before research, read the context and seller trial declarations in the HRP index (load_protocol, section index).";

export const CONTEXT_AND_SELLER_GUIDANCE =
  "Follow HRP's SizeInContextOfAlternatives. With plan_research, send later_inputs.context_applies " +
  "(true if the rule applies, false otherwise) beside researchMenu, including when the plan was handed to you. " +
  "With finalize_research, send later_inputs.context_comparison with status: given, none_found, or not_applicable. " +
  "Follow HRP's NamedSellerRecordCheck. With finalize_research, send later_inputs.seller_records with one entry per " +
  "seller the rule applies to, or [] if it applies to none. Each entry has seller (as written in the answer) and check. " +
  "Omit check if incomplete. In check, give legal_name, other_names (array, empty if none known), manufacturer if known, " +
  "where_searched (array of regulator sources and jurisdictions), findings (array, empty if none found), and " +
  "answer_quote (copy the passage with the seller name and its findings). Each finding has date, document_type, " +
  "subject, url, and reading (first_hand or second_hand), with recall_started_by and closure when known.";

export const CONTEXT_SEARCH_TASK =
  "Once research goes ahead, make one context search following HRP's SizeInContextOfAlternatives. " +
  "Reuse that result when replanning.";

export const CONTEXT_DECLARATION_LIMIT = "The AI did not declare whether it gave comparison context, found none, or judged it inapplicable.";
export const SELLER_DECLARATION_LIMIT = "The AI did not give a complete declaration of which sellers needed a regulator-record check.";
export const SELLER_UNCHECKED_LIMIT = "At least one declared seller lacks a complete regulator-record check reported beside its name.";

const nonempty = (max: number) => z.string().trim().min(1).max(max);
const contextComparison = z.strictObject({ status: z.enum(["given", "none_found", "not_applicable"]) });
const sellerRecords = z.array(z.strictObject({
  seller: nonempty(200),
  check: z.strictObject({
    legal_name: nonempty(200),
    other_names: z.array(nonempty(200)).max(30),
    manufacturer: nonempty(200).optional(),
    where_searched: z.array(nonempty(500)).min(1).max(20),
    findings: z.array(z.strictObject({
      date: nonempty(80),
      document_type: nonempty(120),
      subject: nonempty(600),
      url: z.httpUrl().max(2000),
      reading: z.enum(["first_hand", "second_hand"]),
      recall_started_by: nonempty(200).optional(),
      closure: nonempty(120).optional(),
    })).max(30),
    answer_quote: nonempty(4000),
  }).optional(),
})).max(3);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Read only the trial's envelope fields, leaving the established final checks their original input. */
export function takeContextAndSellerInputs(raw: unknown) {
  if (!isRecord(raw) || !isRecord(raw.later_inputs)) return { input: raw };
  const { context_comparison, seller_records, ...later_inputs } = raw.later_inputs;
  return {
    input: { ...raw, later_inputs },
    context: contextComparison.safeParse(context_comparison).success,
    sellers: sellerRecords.safeParse(seller_records).data,
  };
}

export function contextAndSellerLimits(
  trial: ReturnType<typeof takeContextAndSellerInputs>,
  draft: string | undefined,
): string[] {
  const limits: string[] = [];
  if (!trial.context) limits.push(CONTEXT_DECLARATION_LIMIT);
  if (trial.sellers === undefined) limits.push(SELLER_DECLARATION_LIMIT);
  else if (trial.sellers.some(({ seller, check }) =>
    check === undefined || !check.answer_quote.includes(seller) || draft?.includes(check.answer_quote) !== true)) {
    limits.push(SELLER_UNCHECKED_LIMIT);
  }
  return limits;
}

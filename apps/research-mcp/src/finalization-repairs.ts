import { z } from "zod";

// These labels describe decisions the gate already made. They are never recovered by interpreting a
// message (which can include arbitrary source, draft or query text). Only positions travel with them.
const repairAction = z.enum([
  "correct_call_inputs", "recover_source_receipt_or_look_up", "correct_source_link", "check_read_depth",
  "correct_source_reading", "check_numbers", "assess_and_search_named_harms", "revise_retracted_statement",
  "compare_plain_answer", "declare_study_funding"
]);
const advisoryAction = z.enum([
  "recover_section_search_receipt", "recover_harm_search_receipt", "supply_harm_search_query",
  "fetch_pubmed_record", "acquire_open_full_text", "try_listed_pmc_copy", "retry_full_text_after_minute",
  "report_as_unaudited_lead", "review_claim_coverage", "review_research_coverage"
]);
export type RepairAction = z.infer<typeof repairAction>;
export type AdvisoryAction = z.infer<typeof advisoryAction>;

const positions = z.array(z.number().int().nonnegative()).min(1);
export const repairPlanSchema = z.object({
  required: z.array(z.object({ action: repairAction, next_step_indexes: positions }).strict()).min(1),
  advisory: z.array(z.object({ action: advisoryAction, note_indexes: positions }).strict()),
  source_reading: z.object({
    field: z.literal("later_inputs.source_reading"),
    entry_fields: z.tuple([z.literal("source"), z.literal("reading"), z.literal("quote")])
  }).strict().optional(),
  guidance: z.string(),
  after_repairs: z.literal("finalize_research"),
  receipts: z.literal("keep_verified_and_add_new_matching"),
  round_token: z.enum(["returned_this_turn", "last_valid_this_turn_if_any"])
}).strict();

type RepairPlan = z.infer<typeof repairPlanSchema>;
const sourceReading: NonNullable<RepairPlan["source_reading"]> = {
  field: "later_inputs.source_reading", entry_fields: ["source", "reading", "quote"]
};

// Group by action so a list of studies needs one label plus an integer per affected step. The indexes
// refer to this result's arrays, not to the caller's input (salvage may have discarded individual items).
function grouped<T extends string>(actions: readonly (T | undefined)[]): Array<[T, number[]]> {
  const groups = new Map<T, number[]>();
  actions.forEach((action, index) => {
    if (action === undefined) return;
    const group = groups.get(action);
    if (group === undefined) groups.set(action, [index]);
    else group.push(index);
  });
  return [...groups];
}

export function repairPlan(required: readonly RepairAction[], advisory: readonly (AdvisoryAction | undefined)[],
  malformedReading = false): RepairPlan {
  const reading = malformedReading || required.includes("correct_source_reading");
  const token = required.includes("correct_call_inputs") ? "last_valid_this_turn_if_any" : "returned_this_turn";
  const guidance = "Resolve the indexed next_steps before answering (indexes start at zero; notes are advisory). " +
    (reading ? "For source_reading give later_inputs.source_reading entries {source, reading, quote}; copy quote from answer_draft. " : "") +
    "Keep valid matching receipts, add new matching ones (at most 300, remove duplicates); repeat only necessary authorized lookups. " +
    "Then call finalize_research with the same target, corrected inputs and " +
    (token === "returned_this_turn" ? "this round_token." : "the last valid round_token this turn, if any.") +
    " Use partial-answer instructions only if a real blocker prevents further work.";
  return {
    required: grouped(required).map(([action, next_step_indexes]) => ({ action, next_step_indexes })),
    advisory: grouped(advisory).map(([action, note_indexes]) => ({ action, note_indexes })),
    ...(reading ? { source_reading: sourceReading } : {}),
    guidance,
    after_repairs: "finalize_research",
    receipts: "keep_verified_and_add_new_matching",
    round_token: token
  };
}

// A host may show only one of these channels. Do not duplicate step prose or caller values.
export function repairGuidance(plan: RepairPlan): string {
  return plan.guidance;
}

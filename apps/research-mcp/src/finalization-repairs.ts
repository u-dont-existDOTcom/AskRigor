import { z } from "zod";

// These labels describe decisions the gate already made. They are never recovered by interpreting a
// message (which can include arbitrary source, draft or query text). Only positions travel with them.
const repairAction = z.enum([
  "correct_call_inputs", "recover_source_receipt_or_look_up", "correct_source_link", "check_read_depth",
  "correct_source_reading", "check_numbers", "assess_and_search_named_harms", "revise_retracted_statement",
  "compare_plain_answer"
]);
const advisoryAction = z.enum([
  "recover_section_search_receipt", "recover_harm_search_receipt", "supply_harm_search_query",
  "fetch_pubmed_record", "acquire_open_full_text", "try_listed_pmc_copy", "retry_full_text_after_minute",
  "report_as_unaudited_lead"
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
  return {
    required: grouped(required).map(([action, next_step_indexes]) => ({ action, next_step_indexes })),
    advisory: grouped(advisory).map(([action, note_indexes]) => ({ action, note_indexes })),
    ...(malformedReading || required.includes("correct_source_reading") ? { source_reading: sourceReading } : {}),
    after_repairs: "finalize_research",
    receipts: "keep_verified_and_add_new_matching",
    round_token: required.includes("correct_call_inputs") ? "last_valid_this_turn_if_any" : "returned_this_turn"
  };
}

// A host may show only the first text block. Do not move user-controlled step text into it.
const instructions: Record<RepairAction, string> = {
  correct_call_inputs: "Correct the rejected call fields.",
  recover_source_receipt_or_look_up: "Supply each missing source receipt or repeat its authorized lookup.",
  correct_source_link: "Correct the source reference against the evidence.",
  check_read_depth: "Match each reading depth to the available evidence.",
  correct_source_reading: "Disclose what was read beside each cited source.",
  check_numbers: "Recheck the reported numbers and their supporting calculations.",
  assess_and_search_named_harms: "Assess serious harms and supply a harm_screen with matching search receipts where applicable.",
  revise_retracted_statement: "Revise the statement affected by the retraction.",
  compare_plain_answer: "Compare the draft with the registered plain answer."
};

export function repairGuidance(plan: RepairPlan): string {
  return "Resolve the open next_steps before answering. repair_plan indexes start at zero. Notes are advisory. " +
    plan.required.map(({ action }) => instructions[action]).join(" ") + " " +
    (plan.source_reading === undefined ? "" :
      "Give later_inputs.source_reading as a list of {source, reading, quote}. Copy quote from the revised draft. ") +
    "Recover matching receipts first. Remove duplicates and prioritize needed evidence within 300 receipts. Repeat only necessary authorized lookups. " +
    "After a correction, call finalize_research again with the same target, corrected inputs, " +
    "retained and new applicable receipts, and " +
    (plan.round_token === "returned_this_turn" ? "this round_token." : "this turn’s last valid round_token if any.");
}

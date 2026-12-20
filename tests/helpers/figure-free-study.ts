// These synthetic method fixtures contain no graphs. Keep this opt-in local
// to their clients so the production validator still sees omitted inventories.
export function figureFreeStudy(name:string, input:Record<string,unknown>) {
  if (name !== "validate_study_method_audit") return input;
  return {...input,later_inputs:{visual_audit:{figures:[],none_reason:"The fixture contains only text and tables."},
    ...(input.later_inputs as Record<string,unknown> | undefined)}};
}

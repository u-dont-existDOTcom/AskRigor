function withoutLearningFields(fields: Record<string, unknown>): Record<string, unknown> {
  if (!Object.hasOwn(fields, "follow_up") && !Object.hasOwn(fields, "learn_from_conversation")) return fields;
  const { follow_up: _signal, learn_from_conversation: _manual, ...ordinary } = fields;
  return ordinary;
}

/** Keep even rejected feedback out of both optional histories, including on a wrong tool.
 * Only the argument envelope and later_inputs reserve these names. A study's follow_up is its duration. */
export function withoutFollowUpForLogs(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const ordinary = withoutLearningFields(value as Record<string, unknown>);
  let later = ordinary.later_inputs;
  if (typeof later !== "string" && (!later || typeof later !== "object")) return ordinary;
  const { later_inputs: _envelope, ...rest } = ordinary;
  // Later inputs may be sent as JSON text by existing callers. Keep ordinary
  // input in that representation; discard an unparseable or non-object envelope.
  const asText = typeof later === "string";
  if (asText) {
    try { later = JSON.parse(later as string); } catch { return rest; }
  }
  if (!later || typeof later !== "object" || Array.isArray(later)) return rest;
  // A second envelope is invalid. Drop it whole, without inspecting or copying any of its contents.
  const clean = withoutLearningFields(later as Record<string, unknown>);
  if (clean === later && !Object.hasOwn(clean, "later_inputs")) return ordinary;
  const { later_inputs: _malformed, ...fields } = clean;
  return Object.keys(fields).length ? { ...rest, later_inputs: asText ? JSON.stringify(fields) : fields } : rest;
}

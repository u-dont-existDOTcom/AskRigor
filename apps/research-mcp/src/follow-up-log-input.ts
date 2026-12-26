// This is a history projection, not an input validator. A study's own follow_up
// is its duration; only the argument envelope and later_inputs reserve these names.
export function followUpForLogs(value: unknown) {
  const fragments = new Set<string>();
  let bytes = 0;
  let overflow = false;
  function omit(removed: unknown) {
    const pending = [removed];
    while (pending.length && !overflow) {
      const item = pending.pop();
      if (typeof item === "string" && item && item !== "on" && item !== "off") {
        for (const text of [item, JSON.stringify(item).slice(1, -1)]) {
          if (fragments.has(text)) continue;
          bytes += Buffer.byteLength(text);
          if (fragments.size >= 128 || bytes > 64 * 1024) { overflow = true; break; }
          fragments.add(text);
        }
      } else if (item && typeof item === "object") {
        for (const [key, child] of Object.entries(item)) {
          // A free-form sentence can itself be a malformed field name.
          if (/\s/u.test(key)) pending.push(key);
          pending.push(child);
        }
      }
    }
  }
  function withoutLearningFields(fields: Record<string, unknown>) {
    if (!Object.hasOwn(fields, "follow_up") && !Object.hasOwn(fields, "learn_from_conversation")) return fields;
    const { follow_up, learn_from_conversation, ...ordinary } = fields;
    omit(follow_up);
    omit(learn_from_conversation);
    return ordinary;
  }
  function argumentsForLog(): unknown {
    if (value == null) return value;
    if (typeof value !== "object" || Array.isArray(value)) { omit(value); return null; }
    const ordinary = withoutLearningFields(value as Record<string, unknown>);
    let later = ordinary.later_inputs;
    if (typeof later !== "string" && (!later || typeof later !== "object")) return ordinary;
    const { later_inputs: envelope, ...rest } = ordinary;
    const asText = typeof later === "string";
    if (asText) {
      try { later = JSON.parse(later as string); } catch { omit(envelope); return rest; }
    }
    if (!later || typeof later !== "object" || Array.isArray(later)) {
      omit(envelope);
      omit(later);
      return rest;
    }
    const clean = withoutLearningFields(later as Record<string, unknown>);
    if (clean === later && !Object.hasOwn(clean, "later_inputs")) return ordinary;
    const { later_inputs: malformed, ...fields } = clean;
    omit(malformed);
    return Object.keys(fields).length ? { ...rest, later_inputs: asText ? JSON.stringify(fields) : fields } : rest;
  }
  const args = argumentsForLog();
  const marker = "[private follow-up material omitted]";
  const needles = [...fragments].sort((a, b) => b.length - a.length);
  function replyForLog(reply: unknown): unknown {
    if (reply == null) return reply;
    if (overflow) return { omitted: marker };
    if (!needles.length) return reply;
    // A validator or handler can echo rejected input. Remove such exact echoes
    // from the saved copy, including JSON text, not from the client's reply.
    const clean = (text: string) => needles.reduce((current, needle) => needle.length < 8
      ? current === needle ? marker : current : current.replaceAll(needle, marker), text);
    return JSON.parse(JSON.stringify(reply, (_key, field: unknown) => {
      if (typeof field === "string") return clean(field);
      if (!field || typeof field !== "object" || Array.isArray(field)) return field;
      return Object.keys(field).some(key => clean(key) !== key)
        ? Object.fromEntries(Object.entries(field).map(([key, child]) => [clean(key), child])) : field;
    }));
  }
  return { args, replyForLog };
}

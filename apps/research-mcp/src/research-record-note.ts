const NOTE_LIMIT = 8_000;
export const RESEARCH_NOTE_GUIDANCE =
  "On your next call you can send your conclusion, next step and why, and any outside link and what it said in later_inputs.research_note, which never blocks research.";

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The complete arguments stay in the private record. Only a bounded plain-text value is a note. */
export function researchRecordNote(args: unknown): { note?: string; invalid?: true } {
  if (!object(args) || !object(args.later_inputs) || !Object.hasOwn(args.later_inputs, "research_note")) return {};
  const note = args.later_inputs.research_note;
  return typeof note === "string" && [...note].length <= NOTE_LIMIT ? { note } : { invalid: true };
}

/** Keep private record metadata out of tool execution and the independent diagnostic log. */
export function withoutResearchRecordInputs<T>(args: T): T {
  if (!object(args) || !object(args.later_inputs) ||
      (!Object.hasOwn(args.later_inputs, "research_note") && !Object.hasOwn(args.later_inputs, "research_id"))) return args;
  const { later_inputs: envelope, ...fields } = args;
  const { research_note: _note, research_id: _id, ...otherInputs } = envelope;
  return (Object.keys(otherInputs).length ? { ...fields, later_inputs: otherInputs } : fields) as T;
}

export type ResearchRecordReply = string | { message: string; researchId: string };

export function researchRecordReplyText(notice: ResearchRecordReply): string {
  return typeof notice === "string" ? notice : notice.message;
}

/** Add one runtime message to text and structured readers, keeping the text-only client's JSON mirror last. */
export function researchRecordMessage(result: Record<string, unknown>, notice: ResearchRecordReply): Record<string, unknown> {
  const message = researchRecordReplyText(notice);
  if (!Array.isArray(result.content) && !object(result.structuredContent)) {
    return typeof result.message === "string" ? { ...result, message: result.message + " " + message } : result;
  }
  const content = Array.isArray(result.content) ? [...result.content] : [];
  const last = content.at(-1);
  const structured = result.structuredContent;
  const hasMirror = object(structured) && object(last) && last.type === "text" && last.text === JSON.stringify(structured);
  if (hasMirror) content.pop();
  content.push({ type: "text", text: message });
  if (!object(structured)) return { ...result, content };
  const structuredContent = { ...structured, research_record_guidance: message,
    ...(typeof notice === "string" ? {} : { research_record_id: notice.researchId }) };
  if (hasMirror) content.push({ ...last, text: JSON.stringify(structuredContent) });
  return { ...result, content, structuredContent };
}

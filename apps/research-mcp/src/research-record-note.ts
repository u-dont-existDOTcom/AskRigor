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

/** Observation and tool execution receive separate inputs. The note never becomes a research parameter. */
export function withoutResearchRecordNote<T>(args: T): T {
  if (!object(args) || !object(args.later_inputs) || !Object.hasOwn(args.later_inputs, "research_note")) return args;
  const { later_inputs: envelope, ...fields } = args;
  const { research_note: _note, ...otherInputs } = envelope;
  return (Object.keys(otherInputs).length ? { ...fields, later_inputs: otherInputs } : fields) as T;
}

/** Add one runtime message to text and structured readers, keeping the text-only client's JSON mirror last. */
export function researchRecordMessage(result: Record<string, unknown>, message: string): Record<string, unknown> {
  if (!Array.isArray(result.content)) {
    return typeof result.message === "string" ? { ...result, message: result.message + " " + message } : result;
  }
  const content = [...result.content];
  const last = content.at(-1);
  const structured = result.structuredContent;
  const hasMirror = object(structured) && object(last) && last.type === "text" && last.text === JSON.stringify(structured);
  if (hasMirror) content.pop();
  content.push({ type: "text", text: message });
  if (!object(structured)) return { ...result, content };
  const structuredContent = { ...structured, research_record_guidance: message };
  if (hasMirror) content.push({ ...last, text: JSON.stringify(structuredContent) });
  return { ...result, content, structuredContent };
}

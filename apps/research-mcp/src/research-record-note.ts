import { withoutGuidanceField } from "./tool-result.js";
const NOTE_LIMIT = 8_000;
export const RESEARCH_NOTE_GUIDANCE =
  "On your next call you can send your conclusion, next step and why, and any outside link and what it said in later_inputs.research_note, which never blocks research.";

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Keep the whole submitted string; limit only the readable preview, on a Unicode code-point boundary. ChatGPT and Claude
 * send a note in later_inputs.research_note; Gemini, whose tool list has no later_inputs, sends it as a top-level
 * research_note (owner answer 484b, as owner answer 456 1a published Gemini's other later input). When a call gives both,
 * later_inputs' note is the one shown; both stay in the complete arguments.
 */
export function researchRecordNote(args: unknown): { note?: string; previewEnd?: number; invalid?: true } {
  if (!object(args)) return {};
  const later = object(args.later_inputs) && Object.hasOwn(args.later_inputs, "research_note") ? args.later_inputs : undefined;
  if (later === undefined && !Object.hasOwn(args, "research_note")) return {};
  const note = (later ?? args).research_note;
  if (typeof note !== "string") return { invalid: true };
  if (note.length <= NOTE_LIMIT) return { note };
  let end = 0;
  for (let count = 0; count < NOTE_LIMIT && end < note.length; count++) end += note.codePointAt(end)! > 0xffff ? 2 : 1;
  return end < note.length ? { note, previewEnd: end } : { note };
}

/** Keep private record metadata, a top-level research_note included, out of tool execution and the diagnostic logs. */
export function withoutResearchRecordInputs<T>(args: T): T {
  if (!object(args)) return args;
  const envelope = object(args.later_inputs) &&
    (Object.hasOwn(args.later_inputs, "research_note") || Object.hasOwn(args.later_inputs, "research_id"))
    ? args.later_inputs : undefined;
  if (envelope === undefined && !Object.hasOwn(args, "research_note")) return args;
  const { research_note: _topLevelNote, ...withoutNote } = args;
  if (envelope === undefined) return withoutNote as T;
  const { later_inputs: _envelope, ...fields } = withoutNote;
  const { research_note: _note, research_id: _id, ...otherInputs } = envelope;
  return (Object.keys(otherInputs).length ? { ...fields, later_inputs: otherInputs } : fields) as T;
}

export type ResearchRecordReply = string | { message: string; researchId: string };

export function researchRecordReplyText(notice: ResearchRecordReply): string {
  return typeof notice === "string" ? notice : notice.message;
}

/**
 * The JSON copy and exact bytes that resultForClient put last, for a client that reads only text: a protocol page's
 * other fields and its bytes, or a registration's fields and HRP's core bytes (owner answer 412a). Returns how to
 * rebuild the JSON copy from the updated structured content, or undefined when the result does not end so.
 */
function exactBytesTail(content: unknown[], structured: unknown): ((updated: Record<string, unknown>) => string) | undefined {
  if (!object(structured) || content.length < 2) return undefined;
  const [copy, bytes] = content.slice(-2);
  if (!object(copy) || copy.type !== "text" || !object(bytes) || bytes.type !== "text") return undefined;
  if (typeof structured.text === "string" && bytes.text === structured.text) {
    const page = (value: Record<string, unknown>) => { const { text: _text, ...fields } = value; return JSON.stringify(withoutGuidanceField(fields)); };
    return copy.text === page(structured) ? page : undefined;
  }
  const core = structured.hrp_core;
  if (object(core) && typeof core.text === "string" && bytes.text === core.text) {
    const { text: _text, ...coreFields } = core;
    const registration = (value: Record<string, unknown>) => JSON.stringify(withoutGuidanceField({ ...value, hrp_core: coreFields }));
    return copy.text === registration(structured) ? registration : undefined;
  }
  return undefined;
}

/**
 * Add one runtime message to text and structured readers. The text-only client's JSON mirror stays last; when the
 * result ends with exact canonical bytes (a protocol page, or a registration carrying HRP's core), the message goes
 * before their JSON copy, so the bytes stay the last text block as the result's own text says, and the copy is
 * refreshed.
 */
export function researchRecordMessage(result: Record<string, unknown>, notice: ResearchRecordReply): Record<string, unknown> {
  const message = researchRecordReplyText(notice);
  if (!Array.isArray(result.content) && !object(result.structuredContent)) {
    return typeof result.message === "string" ? { ...result, message: result.message + " " + message } : result;
  }
  const content = Array.isArray(result.content) ? [...result.content] : [];
  const last = content.at(-1);
  const structured = result.structuredContent;
  const structuredContent = object(structured) ? { ...structured, research_record_guidance: message,
    ...(typeof notice === "string" ? {} : { research_record_id: notice.researchId }) } : undefined;
  const tail = exactBytesTail(content, structured);
  if (tail !== undefined && structuredContent !== undefined) {
    const [copy, bytes] = content.splice(-2, 2) as [Record<string, unknown>, Record<string, unknown>];
    content.push({ type: "text", text: message }, { ...copy, text: tail(structuredContent) }, bytes);
    return { ...result, content, structuredContent };
  }
  const hasMirror = object(structured) && object(last) && last.type === "text" && last.text === JSON.stringify(withoutGuidanceField(structured));
  if (hasMirror) content.pop();
  content.push({ type: "text", text: message });
  if (structuredContent === undefined) return { ...result, content };
  if (hasMirror) content.push({ ...last, text: JSON.stringify(withoutGuidanceField(structuredContent)) });
  return { ...result, content, structuredContent };
}

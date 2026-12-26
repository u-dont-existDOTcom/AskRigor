import { RESEARCH_RECEIPT_MAX_CHARACTERS } from "./research-receipts.js";

const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value)
  ? value as Record<string, unknown> : {};

/** Exact candidates from documented result fields. This identifies a shape, never authority or research membership. */
export function recordReceiptCandidates(result: unknown, includeFinalization = false): string[] {
  const reply = object(result);
  const body = object(reply.structuredContent);
  const candidates = new Set<unknown>([body.research_receipt]);
  if (includeFinalization) candidates.add(body.finalization_receipt);
  // HRP core and signed error results can carry their issued token only in a dedicated text block.
  if (Array.isArray(reply.content)) for (const block of reply.content) {
    const item = object(block);
    if (item.type !== "text" || typeof item.text !== "string" || !item.text.startsWith("research_receipt: rr1~")) continue;
    const receipt = /^research_receipt: (rr1~[^\s]+)(?:\s|$)/u.exec(item.text)?.[1];
    if (receipt) candidates.add(receipt);
  }
  return [...candidates].filter((candidate): candidate is string => {
    if (typeof candidate !== "string" || candidate.length > RESEARCH_RECEIPT_MAX_CHARACTERS ||
        !/^rr1~[a-z_]+~[^~\s]*~[0-9]{1,12}~[A-Za-z0-9_-]{22}$/u.test(candidate)) return false;
    return true;
  });
}

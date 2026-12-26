import { geminiReceiptStorageDecisions, receiptStorageDecisions } from "./research-storage-inventory.js";

// The same address hosts as the public Atlas boundary, with or without an HTTP(S)
// scheme. Do not scan prose or mistake a lookalike host for YouTube.
const youtubeHost = /(?:^|\.)(?:youtube\.com|youtu\.be|youtube-nocookie\.com|youtube\.googleapis\.com)\.?$/iu;
export const protectedYoutubeHostInFragment = /youtube\.com|youtu\.be|youtube-nocookie\.com|youtube\.googleapis\.com/iu;

export function isYoutubeAddress(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const address = value.trim();
  const absolute = /^https?:\/\//iu.test(address);
  if (/[\s<>]/u.test(address) || (!absolute && !/^[^/?#:@\\]+(?::[0-9]+)?[/?]/u.test(address))) return false;
  try { return youtubeHost.test(new URL(absolute ? address : "https://" + address).hostname); } catch { return false; }
}

type WholeReceipt = { format: "rr1"; kind: string; claims: string } |
  { format: "gemini"; kind: string; payload: Record<string, unknown> };

/** Parse format, not authenticity: these bytes must never be usable as a receipt
 * from storage. No string fragments or substrings count as whole envelopes. */
export function wholeReceipt(value: string): WholeReceipt | undefined {
  value = value.trim();
  const ordinary = /^rr1~([a-z_]+)~([^~\s]*)~[0-9]{1,12}~[A-Za-z0-9_-]{22}$/u.exec(value);
  if (ordinary && ordinary[0] === value) return { format: "rr1", kind: ordinary[1]!, claims: ordinary[2]! };
  const gemini = /^ar-ge1\.([A-Za-z0-9_-]{1,40000})\.([A-Za-z0-9_-]{43})$/u.exec(value);
  if (!gemini || gemini[0] !== value) return;
  try {
    const bytes = Buffer.from(gemini[1]!, "base64url");
    if (bytes.toString("base64url") !== gemini[1]) return;
    const payload: unknown = JSON.parse(bytes.toString("utf8"));
    if (!payload || typeof payload !== "object" || Array.isArray(payload) || !("tool" in payload) || typeof payload.tool !== "string") return;
    return { format: "gemini", kind: payload.tool, payload: payload as Record<string, unknown> };
  } catch { return; }
}

export function protectedReceiptKind(parsed: WholeReceipt): boolean {
  return (parsed.format === "rr1" ? receiptStorageDecisions[parsed.kind] : geminiReceiptStorageDecisions[parsed.kind]) !== "keep";
}

/** Shared fail-closed net, independent of the field's spelling. Only a reasoned
 * authored-field exception can retain an address, and none can retain a receipt.
 * Bare eleven-character IDs deliberately do not match here. */
export function wholeProtectedKind(value: unknown, authored: boolean): "receipt" | "video_address" | undefined {
  if (typeof value !== "string") return;
  const parsed = wholeReceipt(value);
  if (parsed && protectedReceiptKind(parsed)) return "receipt";
  if (!authored && isYoutubeAddress(value)) return "video_address";
}

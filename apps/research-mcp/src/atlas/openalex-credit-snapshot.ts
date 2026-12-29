import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";
import { isAbsolute } from "node:path";

export type OpenAlexCreditSnapshot = {
  observed_at: string; reset_at: string; daily_limit_usd: number;
  daily_used_usd: number; daily_remaining_usd: number; prepaid_remaining_usd: number | null;
};
const MAX_AGE = 15 * 60_000;
const MAX_BYTES = 4096;
const iso = (v: unknown): v is string => typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(v) && Number.isFinite(Date.parse(v));
const usd = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1_000_000;

/** Read only the explicitly allowed fields of a fresh, operator-generated snapshot. */
export function parseOpenAlexCreditSnapshot(raw: string, now = Date.now()): OpenAlexCreditSnapshot | null {
  if (Buffer.byteLength(raw) > MAX_BYTES) return null;
  try {
    const x = JSON.parse(raw);
    if (!x || x.schema_version !== 1 || x.provider !== "openalex" ||
        !iso(x.observed_at) || !iso(x.reset_at) ||
        !usd(x.daily_limit_usd) || !usd(x.daily_used_usd) ||
        !usd(x.daily_remaining_usd) || (x.prepaid_remaining_usd !== null && !usd(x.prepaid_remaining_usd))) return null;
    const observed = Date.parse(x.observed_at), reset = Date.parse(x.reset_at);
    if (observed > now || now - observed > MAX_AGE || reset <= now ||
        reset - observed > 25 * 60 * 60_000 ||
        x.daily_remaining_usd > x.daily_limit_usd ||
        Math.abs(x.daily_remaining_usd - Math.max(0, x.daily_limit_usd - x.daily_used_usd)) > 0.011) return null;
    return { observed_at: x.observed_at, reset_at: x.reset_at,
      daily_limit_usd: x.daily_limit_usd, daily_used_usd: x.daily_used_usd,
      daily_remaining_usd: x.daily_remaining_usd, prepaid_remaining_usd: x.prepaid_remaining_usd };
  } catch { return null; }
}

/** Trusted absolute operator path only. Never make a provider request or log raw file content. */
export function readOpenAlexCreditSnapshot(path: string | undefined, now = Date.now()): OpenAlexCreditSnapshot | null {
  if (!path || !isAbsolute(path)) return null;
  let fd: number | undefined;
  try {
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const s = fstatSync(fd);
    if (!s.isFile() || s.size > MAX_BYTES) return null;
    const buffer = Buffer.alloc(MAX_BYTES + 1);
    const n = readSync(fd, buffer, 0, buffer.length, 0);
    if (n > MAX_BYTES || n !== s.size) return null;
    return parseOpenAlexCreditSnapshot(buffer.subarray(0, n).toString("utf8"), now);
  } catch { return null; }
  finally { if (fd !== undefined) closeSync(fd); }
}

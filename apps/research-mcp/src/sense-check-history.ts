import { createHash, randomUUID } from "node:crypto";

/** Stable JSON for exact structural bindings; strings are never normalized. */
export function senseDigest(value: unknown): string {
  const canonical = (item: unknown): unknown => Array.isArray(item) ? item.map(canonical)
    : item !== null && typeof item === "object"
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
        .map(([key, child]) => [key, canonical(child)])) : item;
  return createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
}

type Outcome = "pending" | "complete" | "partial" | "unavailable";
type RepairCheck = "available" | "history_unavailable" | "history_mismatch" | "repair_already_attempted";
interface RecordState {
  id: string;
  input: string;
  result?: string;
  expires: number;
  outcome: Outcome;
  repair: boolean;
}

type InitialBlocked = { reason: "already_attempted" | "not_rechecked_revision" | "capacity"; outcome?: Outcome };
export interface SenseCheckHistory {
  inspectInitial(key: string, input: string): InitialBlocked | undefined;
  begin(key: string, input: string): { id: string } | InitialBlocked;
  finish(key: string, id: string, result: string, outcome: Exclude<Outcome, "pending">): void;
  inspectRepair(key: string, id: string, input: string, result: string): RepairCheck;
  repair(key: string, id: string, input: string, result: string):
    "reserved" | "history_unavailable" | "history_mismatch" | "repair_already_attempted";
  clear(): void;
  size(): number;
}

/** One initial reading and one repair per account/target/rubric, in this process only.
 * Stores only random IDs, digests, outcome codes and expiry; never answer or reviewer text.
 * Capacity refuses new work rather than evicting live reservations and reopening a review loop.
 */
export function createSenseCheckHistory({ now = () => Date.now(), ttlMs = 3_600_000, capacity = 2_000 }:
  { now?: () => number; ttlMs?: number; capacity?: number } = {}): SenseCheckHistory {
  const records = new Map<string, RecordState>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sweep = () => {
    for (const [key, record] of records) if (record.expires <= now()) records.delete(key);
  };
  const schedule = () => {
    if (timer !== undefined) clearTimeout(timer);
    const expiry = Math.min(...[...records.values()].map(({ expires }) => expires));
    if (!Number.isFinite(expiry)) { timer = undefined; return; }
    timer = setTimeout(() => { sweep(); schedule(); }, Math.max(1, expiry - now()));
    timer.unref?.();
  };
  const inspectRepair = (key: string, id: string, input: string, result: string): RepairCheck => {
    sweep();
    const record = records.get(key);
    if (record === undefined) return "history_unavailable";
    if (record.id !== id || record.input !== input || record.result !== result || record.outcome === "unavailable") {
      return "history_mismatch";
    }
    return record.repair ? "repair_already_attempted" : "available";
  };
  const inspectInitial = (key: string, input: string): InitialBlocked | undefined => {
    sweep();
    const record = records.get(key);
    if (record !== undefined) return { reason: record.input === input ? "already_attempted" : "not_rechecked_revision",
      outcome: record.outcome };
    if (records.size >= capacity) return { reason: "capacity" };
    return undefined;
  };
  return {
    inspectInitial,
    begin(key, input) {
      const blocked = inspectInitial(key, input);
      if (blocked !== undefined) return blocked;
      const id = randomUUID();
      records.set(key, { id, input, outcome: "pending", expires: now() + ttlMs, repair: false });
      schedule();
      return { id };
    },
    finish(key, id, result, outcome) {
      sweep();
      const record = records.get(key);
      if (record?.id === id) { record.result = result; record.outcome = outcome; }
    },
    inspectRepair,
    repair(key, id, input, result) {
      const checked = inspectRepair(key, id, input, result);
      if (checked !== "available") return checked;
      // Reserve synchronously, after structural binding and before any asynchronous reader work.
      records.get(key)!.repair = true;
      return "reserved";
    },
    clear() { records.clear(); if (timer !== undefined) clearTimeout(timer); timer = undefined; },
    size() { sweep(); return records.size; },
  };
}

export const senseCheckHistory = createSenseCheckHistory();

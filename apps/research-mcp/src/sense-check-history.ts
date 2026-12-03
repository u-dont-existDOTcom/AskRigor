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
type Route = "caller" | "venice";
type RepairCheck = "available" | "history_unavailable" | "history_mismatch" | "repair_already_attempted";
interface RecordState {
  id: string;
  input: string;
  result?: string;
  expires: number;
  outcome: Outcome;
  repair: boolean;
  route: Route;
}

export interface SenseCheckHistory {
  begin(key: string, input: string, route?: Route): { id: string; fallback?: true; previousOutcome?: Outcome } |
    { reason: "already_attempted" | "not_rechecked_revision" | "capacity"; outcome?: Outcome };
  finish(key: string, id: string, result: string, outcome: Exclude<Outcome, "pending">): void;
  inspectRepair(key: string, id: string, input: string, result: string): RepairCheck;
  repair(key: string, id: string, input: string, result: string):
    "reserved" | "history_unavailable" | "history_mismatch" | "repair_already_attempted";
  clear(): void;
  size(): number;
}

/** One initial read and one repair per account/target/rubric, in this process only.
 * One caller completion can replace an unavailable/partial Venice result before repair, for identical input only.
 * Stores only random IDs, digests, outcome codes and expiry; never answer or reviewer text.
 * Capacity refuses new work rather than evicting live reservations and reopening spend.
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
  return {
    begin(key, input, route = "venice") {
      sweep();
      const record = records.get(key);
      if (record !== undefined && record.input === input && record.route === "venice" && route === "caller" &&
          !record.repair && (record.outcome === "unavailable" || record.outcome === "partial")) {
        const previousOutcome = record.outcome;
        const id = randomUUID();
        // Caller reads spend no server credit. Replace only once, without extending expiry or reopening a repair.
        records.set(key, { id, input, route, outcome: "pending", expires: record.expires, repair: false });
        return { id, fallback: true, previousOutcome };
      }
      if (record !== undefined) return { reason: record.input === input ? "already_attempted" : "not_rechecked_revision",
        outcome: record.outcome };
      if (records.size >= capacity) return { reason: "capacity" };
      const id = randomUUID();
      records.set(key, { id, input, route, outcome: "pending", expires: now() + ttlMs, repair: false });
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

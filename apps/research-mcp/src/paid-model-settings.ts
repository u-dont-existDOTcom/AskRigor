import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { modelListEnabled, parseModelList, type PaidModelList } from "./paid-model-policy.js";

type ModelListReadHealth = "off" | "ready" | "missing" | "invalid" | "stale";
// This is an operational health-only value, not a private final-check diagnostic code.
const HOLD_EXCEEDS_CAP = "hold_exceeds_cap" as const;
export type ModelListHealth = ModelListReadHealth | typeof HOLD_EXCEEDS_CAP;
export interface ModelSnapshot { list: PaidModelList; identity: string }
export function createModelListLoader(env: NodeJS.ProcessEnv, read: (path: string) => string,
  log: (category: string) => void, now: () => number = Date.now) {
  let snapshot: ModelSnapshot | undefined;
  let state: ModelListHealth = "off";
  let lastLogged: string | undefined;
  let retained = false;
  const capacity = new Map<string, boolean>();
  const loggedCapacity = new Set<string>();
  function mark(next: ModelListHealth, keepsSnapshot = false) {
    state = next;
    retained = keepsSnapshot;
    const category = "model_list_" + next + (keepsSnapshot ? "_retained" : "");
    if (lastLogged !== category && next !== "ready" && next !== "off") log(category);
    lastLogged = category;
  }
  return {
    read(): ModelSnapshot | undefined {
      if (!modelListEnabled(env)) { mark("off"); return undefined; }
      const current = now();
      const fresh = (list: PaidModelList) => {
        const age = current - Date.parse(list.last_checked_utc);
        return age >= 0 && age <= 14 * 86_400_000;
      };
      const fallback = (next: ModelListHealth): ModelSnapshot | undefined => {
        // Even a previously approved snapshot must pass its own freshness check on every read.
        // Keep its last checked date in memory for stale health reporting, but never serve it when stale.
        if (snapshot && !fresh(snapshot.list)) { mark("stale"); return undefined; }
        mark(next, snapshot !== undefined);
        return snapshot;
      };
      const path = env.ASKRIGOR_PAID_MODEL_LIST_FILE;
      let text: string;
      try {
        if (!path) throw new Error("missing");
        text = read(path);
      } catch { return fallback("missing"); }
      const list = Buffer.byteLength(text) <= 128_000 ? parseModelList(text) : undefined;
      if (!list) return fallback("invalid");
      if (!fresh(list)) return fallback("stale");
      const identity = createHash("sha256").update(text).digest("hex");
      if (snapshot?.identity !== identity) { capacity.clear(); loggedCapacity.clear(); }
      snapshot = { list, identity };
      mark("ready");
      return snapshot;
    },
    noteHold(lane: "planner" | "reviewer", used: ModelSnapshot, exceeds: boolean): void {
      if (used.identity !== snapshot?.identity) return;
      capacity.set(lane, exceeds);
      if (exceeds && !loggedCapacity.has(lane)) {
        loggedCapacity.add(lane);
        log("model_list_hold_exceeds_cap_" + lane);
      }
    },
    health(): ModelListHealth {
      return state === "ready" && [...capacity.values()].some(Boolean) ? HOLD_EXCEEDS_CAP : state;
    },
    retained(): boolean { return retained; },
  };
}
const processLoader = createModelListLoader(process.env, (path) => readFileSync(path, "utf8"),
  (category) => console.error("paid model list: " + category));
export function modelListLoader(env: NodeJS.ProcessEnv, read: (path: string) => string,
  log: (category: string) => void, now: () => number, useProcessLoader: boolean) {
  return useProcessLoader ? processLoader : createModelListLoader(env, read, log, now);
}
export function paidModelListHealth() {
  processLoader.read();
  return { status: processLoader.health(), retained: processLoader.retained() };
}

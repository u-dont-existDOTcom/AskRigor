import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { modelListEnabled, parseModelList, type PaidModelList } from "./paid-model-policy.js";

export type ModelListHealth = "off" | "ready" | "missing" | "invalid" | "retained_missing" | "retained_invalid" | "stale";
export interface ModelSnapshot { list: PaidModelList; identity: string }
export function createModelListLoader(env: NodeJS.ProcessEnv, read: (path: string) => string,
  log: (category: string) => void, now: () => number = Date.now) {
  let snapshot: ModelSnapshot | undefined;
  let state: ModelListHealth = "off";
  let lastLogged: ModelListHealth | undefined;
  function mark(next: ModelListHealth) {
    state = next;
    if (lastLogged !== next && next !== "ready" && next !== "off") log("model_list_" + next);
    lastLogged = next;
  }
  return {
    read(): ModelSnapshot | undefined {
      if (!modelListEnabled(env)) { mark("off"); return undefined; }
      const path = env.ASKRIGOR_PAID_MODEL_LIST_FILE;
      let text: string;
      try {
        if (!path) throw new Error("missing");
        text = read(path);
      } catch { mark(snapshot ? "retained_missing" : "missing"); return snapshot; }
      const list = Buffer.byteLength(text) <= 128_000 ? parseModelList(text) : undefined;
      if (!list) { mark(snapshot ? "retained_invalid" : "invalid"); return snapshot; }
      // A stale candidate is not promoted. Retain a previously approved in-memory snapshot, if any.
      const age = now() - Date.parse(list.last_checked_utc);
      if (age < 0 || age > 14 * 86_400_000) { mark("stale"); return snapshot; }
      snapshot = { list, identity: createHash("sha256").update(text).digest("hex") };
      mark("ready");
      return snapshot;
    },
    health(): ModelListHealth { return state; },
  };
}
const processLoader = createModelListLoader(process.env, (path) => readFileSync(path, "utf8"),
  (category) => console.error("paid model list: " + category));
export function modelListLoader(env: NodeJS.ProcessEnv, read: (path: string) => string,
  log: (category: string) => void, now: () => number, useProcessLoader: boolean) {
  return useProcessLoader ? processLoader : createModelListLoader(env, read, log, now);
}
export function paidModelListHealth(): ModelListHealth {
  processLoader.read();
  return processLoader.health();
}

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { modelListEnabled, parseModelList, type PaidModelList } from "./paid-model-policy.js";

export type ModelListHealth = "off" | "ready" | "missing" | "invalid" | "stale";
export interface ModelSnapshot { list: PaidModelList; identity: string }
export function createModelListLoader(env: NodeJS.ProcessEnv, read: (path: string) => string,
  log: (category: string) => void, now: () => number = Date.now) {
  let snapshot: ModelSnapshot | undefined;
  let state: ModelListHealth = "off";
  let lastLogged: string | undefined;
  let retained = false;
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
      const path = env.ASKRIGOR_PAID_MODEL_LIST_FILE;
      let text: string;
      try {
        if (!path) throw new Error("missing");
        text = read(path);
      } catch { mark("missing", snapshot !== undefined); return snapshot; }
      const list = Buffer.byteLength(text) <= 128_000 ? parseModelList(text) : undefined;
      if (!list) { mark("invalid", snapshot !== undefined); return snapshot; }
      // A stale candidate is not promoted. Retain a previously approved in-memory snapshot, if any.
      const age = now() - Date.parse(list.last_checked_utc);
      if (age < 0 || age > 14 * 86_400_000) { mark("stale", snapshot !== undefined); return snapshot; }
      snapshot = { list, identity: createHash("sha256").update(text).digest("hex") };
      mark("ready");
      return snapshot;
    },
    health(): ModelListHealth { return state; },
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

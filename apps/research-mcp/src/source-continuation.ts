import { createHash, randomBytes } from "node:crypto";
import type { ResearchPlannerCall } from "./research-planner.js";

// This is a short-lived permission to make one already authorized planning request.
// Possessing a receipt alone cannot mint that permission. The registration handler
// verifies the signed account binding before handing a continuation to this module.
export interface SourceRevision { handle: string; version: string }
type Stage = "waiting" | "ready" | "local";
interface Slot extends SourceRevision {
  account: string;
  expires: number;
  stage: Stage;
  previous?: string;
  digest?: string;
  call?: Promise<ResearchPlannerCall>;
  timer: ReturnType<typeof setTimeout>;
}

const live = new Map<string, Slot>();
const nonce = () => randomBytes(16).toString("hex");
const fingerprint = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
function forget(slot: Slot): void {
  clearTimeout(slot.timer);
  live.delete(slot.handle);
}

function current(handle: string): Slot | undefined {
  const slot = live.get(handle);
  if (!slot || slot.expires > Date.now()) return slot;
  forget(slot);
  return undefined;
}

function create(account: string, handle: string, stage: Stage): Slot {
  if (live.size >= 200) forget(live.values().next().value!);
  const hour = 60 * 60 * 1000;
  const timer = setTimeout(() => {
    if (live.get(handle) === slot) forget(slot);
  }, hour);
  timer.unref?.();
  const slot: Slot = { handle, version: nonce(), expires: Date.now() + hour, timer, account, stage };
  live.set(handle, slot);
  return slot;
}

export function beginSourceQuestion(accountKey: string): SourceRevision {
  const { handle, version } = create(fingerprint(accountKey), nonce(), "waiting");
  return { handle, version };
}

export function hasSourceQuestion(handle: string): boolean {
  return current(handle) !== undefined;
}

export function isCurrentSourceRevision(handle: string, version: string): boolean {
  return current(handle)?.version === version;
}

export function forgetSourceQuestions(accountKey: string): void {
  const account = fingerprint(accountKey);
  for (const slot of live.values()) if (slot.account === account) forget(slot);
}

// A valid receipt whose issuing process lost the slot may recover a local menu.
// A replay never renews the original clock or spends another allowance. Concurrent
// copies of the same revision can join the first request even after it advanced.
export function reviseSourceQuestion(accountKey: string, prior: SourceRevision, stage: Stage, inputs: unknown):
    (SourceRevision & { canPlan: boolean }) | undefined {
  const account = fingerprint(accountKey);
  const { handle } = prior;
  const previous = current(handle);
  const slot = previous ?? create(account, handle, "local");
  if (slot.account !== account) return undefined;
  const digest = fingerprint([stage, inputs]);
  if (previous && prior.version !== slot.version && !(slot.previous === prior.version && digest === slot.digest)) {
    return undefined;
  }
  if (slot.digest !== digest) {
    slot.previous = prior.version;
    slot.version = nonce();
    slot.digest = digest;
    slot.stage = slot.stage === "waiting" ? stage : "local";
    slot.call = undefined;
  }
  return { handle, version: slot.version, canPlan: slot.stage === "ready" };
}

export function planSourceOnce(revision: SourceRevision, start: () => Promise<ResearchPlannerCall>):
    Promise<ResearchPlannerCall> {
  const slot = current(revision.handle);
  if (!slot || slot.version !== revision.version || slot.stage !== "ready") {
    return Promise.resolve({ planning: { status: "skipped", reason: "off" }, cached: false, costUsd: 0, milliseconds: 0 });
  }
  if (slot.call) return slot.call.then(call => ({ ...call, costUsd: 0, cached: true, milliseconds: 0 }));
  // Install the promise before invoking the planner, even if its implementation throws synchronously.
  slot.call = Promise.resolve().then(start);
  return slot.call;
}

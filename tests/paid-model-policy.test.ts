import { describe, expect, it } from "vitest";
import { callerModelOf, strictlyStronger } from "../apps/research-mcp/src/paid-model-policy.js";

describe("caller model declaration", () => {
  const weaker = { names: ["fixture-weak", "fixture-client"], scores: { high: 20, medium: 15 } };
  const stronger = { names: ["fixture-strong"], scores: { high: 50 } };
  it("compares exact declared model and effort, never app metadata or nearest alias", () => {
    expect(strictlyStronger(stronger, "high", callerModelOf({ later_inputs: { caller_model: { model: "fixture-client", effort: "medium" } } }), [weaker, stronger])).toBe(true);
    for (const model of ["fixture-weak ", "Fixture-weak", "fixture", "unknown", "fixture-strong"]) {
      expect(strictlyStronger(stronger, "high", { model, effort: "high" }, [weaker, stronger])).toBe(false);
    }
    expect(strictlyStronger(stronger, "high", { model: "fixture-weak", effort: "unknown" }, [weaker])).toBe(false);
    expect(strictlyStronger(stronger, "high", undefined, [weaker])).toBe(false);
    expect(strictlyStronger(stronger, "high", { model: "fixture-weak", effort: "high" }, [weaker, weaker])).toBe(false);
  });
});

import { modelListEnabled, openAiFallbackEnabled, providerAllowed } from "../apps/research-mcp/src/paid-model-policy.js";
it("the file cannot enable another recipient, or the new route, by itself", () => {
  expect(modelListEnabled({})).toBe(false);
  expect(openAiFallbackEnabled({})).toBe(false);
  expect(providerAllowed("openai", {})).toBe(false);
  expect(providerAllowed("openai", { ASKRIGOR_PAID_MODEL_LIST: "on" })).toBe(false);
  expect(providerAllowed("anthropic", {})).toBe(true);
  expect(providerAllowed("other", { ASKRIGOR_PAID_OPENAI_FALLBACK: "on" })).toBe(false);
  expect(providerAllowed("openai", { ASKRIGOR_PAID_OPENAI_FALLBACK: "on" })).toBe(true);
});

import { parseModelList, selectModelChain, SERVER_PRICE_CEILING } from "../apps/research-mcp/src/paid-model-policy.js";
const prices = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2, search: 0.01 };
export const fixtureList = () => ({
  schemaVersion: 1, last_checked_utc: "2026-12-23T21:00:00Z", benchmark: "fixture-comparable-v1",
  ceiling: SERVER_PRICE_CEILING,
  models: [
    { id: "claude-fixture-a", provider: "anthropic", names: ["claude-fixture-a"], effort: "high", scores: { high: 60 }, prices, maxInputTokens: 10000 },
    { id: "claude-fixture-b", provider: "anthropic", names: ["claude-fixture-b"], effort: "medium", scores: { medium: 50 }, prices, maxInputTokens: 10000 },
    { id: "openai-fixture", provider: "openai", names: ["openai-fixture"], effort: "high", scores: { high: 45 }, prices, maxInputTokens: 10000 },
  ],
  callers: [{ names: ["weaker"], scores: { high: 10 } }],
  chain: ["claude-fixture-a", "claude-fixture-b", "openai-fixture"],
  allowedFallbackPairs: [["claude-fixture-a", "claude-fixture-b"]],
});
it("rejects unreviewed routes, raised ceilings, missing price, low effort, unknown company/model", () => {
  const valid = fixtureList();
  expect(parseModelList(JSON.stringify(valid))).toBeDefined();
  for (const change of [
    { chain: ["openai-fixture", "claude-fixture-a"] },
    { chain: ["unknown"] },
    { allowedFallbackPairs: [] },
    { ceiling: { ...SERVER_PRICE_CEILING, output: 51 } },
    { models: [{ ...valid.models[0], effort: "low" }, ...valid.models.slice(1)] },
    { models: [{ ...valid.models[0], provider: "other" }, ...valid.models.slice(1)] },
    { models: [{ ...valid.models[0], prices: { ...prices, output: 51 } }, ...valid.models.slice(1)] },
    { models: [{ ...valid.models[0], prices: undefined }, ...valid.models.slice(1)] },
  ]) expect(parseModelList(JSON.stringify({ ...valid, ...change }))).toBeUndefined();
});
it("never attempts OpenAI first, with the switch off, or without a lower comparable caller", () => {
  const list = parseModelList(JSON.stringify(fixtureList()))!;
  const weak = { model: "weaker", effort: "high" };
  expect(selectModelChain(list, {}, weak).openai).toBeUndefined();
  expect(selectModelChain(list, { ASKRIGOR_PAID_OPENAI_FALLBACK: "on" }, undefined).claudes).toHaveLength(2);
  expect(selectModelChain(list, { ASKRIGOR_PAID_OPENAI_FALLBACK: "on" }, weak).openai?.id).toBe("openai-fixture");
});

import { createModelListLoader } from "../apps/research-mcp/src/paid-model-settings.js";
it("a bad startup admits nothing, while reload failure retains only the process snapshot and reports a category", () => {
  let file: string | undefined;
  const logs: string[] = [];
  const loader = createModelListLoader({ ASKRIGOR_PAID_MODEL_LIST: "on", ASKRIGOR_PAID_MODEL_LIST_FILE: "/fixture/list" },
    () => { if (!file) throw Error("not available"); return file; }, (line) => logs.push(line), () => Date.parse("2026-12-23T22:00:00Z"));
  expect(loader.read()).toBeUndefined();
  expect(loader.health()).toBe("missing");
  file = "{}";
  expect(loader.read()).toBeUndefined();
  expect(loader.health()).toBe("invalid");
  file = JSON.stringify(fixtureList());
  const first = loader.read();
  expect(first).toBeDefined();
  expect(loader.health()).toBe("ready");
  file = "broken";
  expect(loader.read()).toEqual(first);
  expect(loader.health()).toBe("invalid");
  expect(loader.retained()).toBe(true);
  file = undefined;
  expect(loader.read()).toEqual(first);
  expect(loader.health()).toBe("missing");
  expect(loader.retained()).toBe(true);
  expect(logs).toEqual(["model_list_missing", "model_list_invalid", "model_list_invalid_retained", "model_list_missing_retained"]);
});
it("a stale candidate cannot become the active snapshot on startup or reload", () => {
  const valid = fixtureList();
  let file = JSON.stringify({ ...valid, last_checked_utc: "2026-12-01T00:00:00Z" });
  const loader = createModelListLoader({ ASKRIGOR_PAID_MODEL_LIST: "on", ASKRIGOR_PAID_MODEL_LIST_FILE: "/fixture/list" },
    () => file, () => {}, () => Date.parse("2026-12-23T22:00:00Z"));
  expect(loader.read()).toBeUndefined();
  expect(loader.health()).toBe("stale");
  file = JSON.stringify(valid);
  const first = loader.read();
  expect(first).toBeDefined();
  file = JSON.stringify({ ...valid, last_checked_utc: "2026-12-01T00:00:00Z" });
  expect(loader.read()).toEqual(first);
  expect(loader.health()).toBe("stale");
});

it("a previously valid list expires in memory without a restart, even when the file is unchanged or unreadable", () => {
  const valid = fixtureList();
  let file: string | undefined = JSON.stringify(valid);
  let clock = Date.parse(valid.last_checked_utc);
  const loader = createModelListLoader({ ASKRIGOR_PAID_MODEL_LIST: "on", ASKRIGOR_PAID_MODEL_LIST_FILE: "/fixture/list" },
    () => { if (file === undefined) throw Error("fixture missing"); return file; }, () => {}, () => clock);
  const first = loader.read();
  expect(first).toBeDefined();
  clock += 14 * 86_400_000;
  expect(loader.read()).toEqual(first);
  clock += 1;
  expect(loader.read()).toBeUndefined();
  expect(loader.health()).toBe("stale");
  expect(loader.retained()).toBe(false);
  for (const broken of [undefined, "{}"]) {
    file = broken;
    expect(loader.read()).toBeUndefined();
    expect(loader.health()).toBe("stale");
    expect(loader.retained()).toBe(false);
  }
  file = JSON.stringify({ ...valid, last_checked_utc: new Date(clock).toISOString() });
  expect(loader.read()).toBeDefined();
  expect(loader.health()).toBe("ready");
});

it("rejects too-low units, cache/search prices, known-model aliases, and implausible input limits", () => {
  const valid = fixtureList();
  const reject = (model: Record<string, unknown>) => expect(parseModelList(JSON.stringify({
    ...valid, models: [{ ...valid.models[0], ...model }, ...valid.models.slice(1)],
  }))).toBeUndefined();
  for (const field of Object.keys(prices)) reject({ prices: { ...prices, [field]: 0 } });
  reject({ prices: { ...prices, input: 0.004, output: 0.02 } });
  reject({ maxInputTokens: 1 });
  reject({ names: ["claude-opus-5-5"], prices: { ...prices, input: 2, output: 10 } });
  reject({ names: ["claude-opus-5-5"], prices: { ...prices, cacheRead: 0.1 } });
  expect(parseModelList(JSON.stringify({ ...valid, models: [
    { ...valid.models[0], names: ["claude-opus-5-5"] }, ...valid.models.slice(1),
  ] }))).toBeDefined();
});

it("a hold exceeding a lane's whole cap reports its own health, logs once per snapshot, and recovers", () => {
  const logs: string[] = [];
  const loader = createModelListLoader({ ASKRIGOR_PAID_MODEL_LIST: "on", ASKRIGOR_PAID_MODEL_LIST_FILE: "/fixture/list" },
    () => JSON.stringify(fixtureList()), (line) => logs.push(line), () => Date.parse("2026-12-23T22:00:00Z"));
  const snap = loader.read()!;
  loader.noteHold("planner", snap, true);
  loader.noteHold("planner", loader.read()!, true);
  loader.noteHold("reviewer", snap, false);
  expect(loader.health()).toBe("hold_exceeds_cap");
  expect(logs).toEqual(["model_list_hold_exceeds_cap_planner"]);
  loader.noteHold("planner", snap, false);
  expect(loader.health()).toBe("ready");
});

it("deletion or an empty chain is not a stop switch; an off restart admits no snapshot", () => {
  let file: string | undefined = JSON.stringify(fixtureList());
  const env = { ASKRIGOR_PAID_MODEL_LIST: "on", ASKRIGOR_PAID_MODEL_LIST_FILE: "/fixture/list" };
  const read = () => { if (file === undefined) throw Error("fixture missing"); return file; };
  const clock = () => Date.parse("2026-12-23T22:00:00Z");
  const loader = createModelListLoader(env, read, () => {}, clock);
  const fresh = loader.read();
  file = JSON.stringify({ ...fixtureList(), chain: [] });
  expect(loader.read()).toEqual(fresh);
  file = undefined;
  expect(loader.read()).toEqual(fresh);
  const restarted = createModelListLoader({ ...env, ASKRIGOR_PAID_MODEL_LIST: "off" }, read, () => {}, clock);
  expect(restarted.read()).toBeUndefined();
  expect(restarted.health()).toBe("off");
});

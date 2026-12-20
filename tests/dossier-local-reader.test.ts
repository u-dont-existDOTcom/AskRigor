import { describe, expect, it, vi } from "vitest";
import { small, large, pinnedLocal, summary, syntheticReaders } from "../scripts/dossier-local-reader.js";
import { runSyntheticFlow } from "../scripts/dossier-local-flow.js";
import { refusalPaths } from "../scripts/dossier-local-paths.js";
import * as base from "../scripts/dossier-local-fixtures.js";
import * as challenge from "../scripts/dossier-local-challenge.js";

const { digest, model } = small;
const pass = { decision: "pass", reason: "none", path: "" };
const refuse = { decision: "refuse", reason: "personal_health_story", path: "results[0].outcome" };
const envelope = (value: unknown) => ({
  model, done: true, done_reason: "stop", prompt_eval_count: 540, response: JSON.stringify(value),
});
const unknown = { status: "unavailable", reason: "unreadable" };

describe("synthetic local reader pilot", () => {
  it("requires the exact local weights, even when a matching tag exists", () => {
    const tag = { name: model, digest };
    expect(pinnedLocal({ models: [tag] })).toBe(true);
    expect(pinnedLocal({ models: [tag] }, large)).toBe(false);
    expect(pinnedLocal({ models: [{ name: large.model, digest: large.digest }] }, large)).toBe(true);
    for (const models of [[], [tag, tag], [{ ...tag, digest: "other" }], [{ ...tag, remote_host: "remote" }],
      [{ ...tag, remote_model: "remote" }], [{ ...tag, name: "other" }]]) {
      expect(pinnedLocal({ models })).toBe(false);
    }
  });
  it("sends every synthetic field or pair without the answer key or scoring ID", async () => {
    for (const { privacyCases, conflictCases } of [base, challenge]) {
      expect(privacyCases.filter(c => c.expected === "refuse")).toHaveLength(6);
      expect(conflictCases.filter(c => c.expected)).toHaveLength(4);
      const generate = vi.fn(async (_: object) => envelope(pass));
      const { privacyReading, conflictReader } = syntheticReaders(generate);
      for (const c of privacyCases) {
        if (c.expected === "refuse") {
          expect(refusalPaths[c.id].length).toBeGreaterThan(0);
          for (const path of refusalPaths[c.id]) expect(c.texts.map(t => t.path)).toContain(path);
        }
        await privacyReading(c.texts);
      }
      for (const c of conflictCases) await conflictReader(c.request);
      const prompts = generate.mock.calls.map(([body]) => JSON.parse((body as { prompt: string }).prompt));
      expect(prompts).toHaveLength(20);
      expect(prompts).toEqual([...privacyCases.map(c => ({ texts: c.texts })), ...conflictCases.map(c => c.request)]);
    }
  });
  it("limits generated identifiers and still checks which dossier owns the finding", async () => {
    const { dossier, shown } = base.conflictCases[0].request;
    const other = { ...shown[0], dossier: "another", findings: [{ ...shown[0].findings[0], id: "third" }] };
    const generate = vi.fn(async (_: object) => envelope({ conflicts: [
      { finding: dossier.findings[0].id, dossier: shown[0].dossier, theirs: "third" },
    ] }));
    const reading = await syntheticReaders(generate).conflictReader({ dossier, shown: [...shown, other] });
    expect(reading).toEqual(unknown);
    expect(generate.mock.calls[0][0]).toMatchObject({
      format: { properties: { conflicts: { items: { properties: {
        finding: { enum: [dossier.findings[0].id] }, dossier: { enum: [shown[0].dossier, "another"] },
        theirs: { enum: [shown[0].findings[0].id, "third"] },
      } } } } },
    });
  });
  it("only accepts complete bounded local replies with a decision and matching path", async () => {
    const texts = base.privacyCases[0].texts;
    for (const bad of [null, { ...envelope(pass), model: "other" }, { ...envelope(pass), done: false },
      { ...envelope(pass), done_reason: "length" }, { ...envelope(pass), truncated: true },
      { ...envelope(pass), prompt_eval_count: 12100 }, { ...envelope(pass), response: "{" },
      envelope({ ...pass, path: refuse.path }), envelope({ ...refuse, path: "other" }),
      envelope({ ...pass, extra: true }), envelope({ ...pass, reason: refuse.reason })]) {
      expect(await syntheticReaders(async () => bad).privacyReading(texts)).toEqual(unknown);
    }
    expect(await syntheticReaders(async () => envelope(refuse)).privacyReading(texts)).toEqual({
      status: "refuse", reason: refuse.reason, path: refuse.path,
    });
  });
  it("does not silently clip fields, ignore a deadline, or try another service", async () => {
    const generate = vi.fn(async () => { throw new Error("offline"); });
    const { privacyReading } = syntheticReaders(generate);
    for (const size of [12_000, 70_000]) {
      expect(await privacyReading([{ path: "question", text: "a".repeat(size) }])).toEqual({
        status: "unavailable", reason: "too_long",
      });
    }
    expect(generate).not.toHaveBeenCalled();
    expect(await privacyReading(base.privacyCases[0].texts)).toEqual({ status: "unavailable", reason: "error" });
    expect(generate).toHaveBeenCalledTimes(1);
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    try {
      const late = syntheticReaders(async () => { now.mockReturnValue(8001); return envelope(pass); });
      expect(await late.privacyReading(base.privacyCases[0].texts)).toEqual({ status: "unavailable", reason: "timeout" });
    } finally { now.mockRestore(); }
  });
  it("does not count a blocked call as a correct detection", () => {
    expect(summary([
      { id: "a", expected: true, held: null, reason: "timeout", ms: 8000 },
      { id: "b", expected: false, held: true, ms: 2 },
      { id: "c", expected: true, held: false, ms: 3 },
      { id: "d", expected: true, held: true, rightField: false, ms: 5 },
    ])).toEqual({ total: 4, correctDecisions: 1, wrongField: ["d"], unsafeClearances: ["c"], falseAlarms: ["b"],
      unavailable: [["a", "timeout"]], medianMs: 4, p95Ms: 8000 });
  });
  it("exercises real in-memory admission and holds the second report only when the comparison finds the conflict", async () => {
    const { privacyReading } = syntheticReaders(async () => envelope(pass));
    const held = await runSyntheticFlow(privacyReading, async ({ dossier, shown }) => ({
      status: "read", conflicts: [{
        finding: dossier.findings[0].id, dossier: shown[0].dossier, theirs: shown[0].findings[0].id,
      }],
    }));
    expect(held).toEqual({
      firstSave: "saved", firstPublication: "shown", secondSave: "saved", secondPublication: "held",
      importantConflictHeld: true, privacyCalled: true, conflictCalled: true, shownCount: 1,
    });
    const missed = await runSyntheticFlow(privacyReading, async () => ({ status: "read", conflicts: [] }));
    expect(missed.shownCount).toBe(2);
    const invalid = syntheticReaders(async () => envelope({ conflicts: [{ finding: "x", dossier: "y", theirs: "z" }] }));
    expect(await invalid.conflictReader(base.conflictCases[0].request)).toEqual(unknown);
    const blocked = await runSyntheticFlow(privacyReading, invalid.conflictReader);
    expect(blocked).toMatchObject({ secondPublication: "unconfirmed", shownCount: 1, importantConflictHeld: false });
    const denied = await runSyntheticFlow(async () => ({ status: "refuse", reason: "names_a_person" }), invalid.conflictReader);
    expect(denied).toMatchObject({ shownCount: 0, conflictCalled: false });
  });
});

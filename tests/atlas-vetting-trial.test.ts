import { describe, expect, it } from "vitest";

import { checkingRecord, TrialFindingVersion, trialSaveReceipt, type TrialChecking } from "./helpers/atlas-vetting-trial.js";

const checking: TrialChecking = {
  build: "synthetic-build",
  checkVersion: "synthetic-checks",
  models: [{ role: "research", model: "Synthetic Model", effort: "high", origin: "app_reported" },
    { role: "review", origin: "unknown" }],
  checks: { "source:claim1": "passed", "figures:claim1": "fixed", "harm:claim1": "failed", "status:claim1": "unverified" },
  keySources: { claim1: [{ result: "same-study", depth: "abstract" },
    { result: "same-study", depth: "audited_full_text" }, { result: "different-study", depth: "results" }], claim2: [] },
  coverage: { populationAndOutcome: true, comparator: true, contraryEvidence: true, harmsAndLimits: false, currency: true },
  forums: { applicable: true, work: { bothDirections: true, threadsAndReplies: false, followUp: false } },
};
const READER = { role: "reader", account: "reader-one" } as const;
const REVIEWER = { role: "trusted_reviewer" } as const;
const OWNER = { role: "owner" } as const;
const AT = "2026-12-01T00:00:00.000Z";
const QUESTION = "In a fictional population, what outcome did the study measure?";
const EVIDENCE = { label: "early_signal", reason: "One small synthetic comparison." } as const;
const newVersion = (version: string) => new TrialFindingVersion(version, QUESTION, EVIDENCE, checkingRecord(checking), ["study-a"]);

describe("Atlas private checking-score trial", () => {
  it("accounts for repaired checks, material gaps and duplicate evidence units", () => {
    const record = checkingRecord(checking);
    expect(record).toMatchObject({
      score: 51, applicablePoints: 100,
      components: { checks: 12.5, sourceDepth: 13.125, coverage: 20, forums: 5 },
      checks: { applicable: 4, passed: 2, fixed: 1, failed: 1, unverified: 1 },
      provenance: { build: "synthetic-build", checks: "synthetic-checks", models: checking.models },
    });
    const extraMirrors = Array.from({ length: 12 }, () => ({ result: "same-study", depth: "abstract" as const }));
    expect(checkingRecord({ ...checking, keySources: { ...checking.keySources,
      claim1: [...checking.keySources.claim1!, ...extraMirrors] } }).components).toEqual(record.components);
    expect(checkingRecord({ ...checking, models: [{ role: "research", origin: "unknown" }] }).score).toBe(record.score);
  });

  it("distinguishes inapplicable forum work from relevant work that was not done", () => {
    const absent = checkingRecord({ ...checking, forums: { applicable: true,
      work: { bothDirections: false, threadsAndReplies: false, followUp: false } } });
    const inapplicable = checkingRecord({ ...checking, forums: { applicable: false,
      reason: "The synthetic question asks for a figure from the original methods." } });
    expect(absent).toMatchObject({ applicablePoints: 100, score: 46 });
    expect(inapplicable).toMatchObject({ applicablePoints: 85, score: 54, forums: { applicable: false } });
  });
});

describe("Atlas private feedback and review trial", () => {
  it("keeps one changeable usefulness vote apart from evidence and checking", () => {
    const version = newVersion("one");
    const initial = version.preview();
    expect(version.vote(READER, "helpful")).toBe(true);
    expect(version.vote(READER, "helpful")).toBe(true);
    expect(version.vote(READER, "needs_clarification")).toBe(true);
    for (let n = 0; n < 8; n++) version.vote({ role: "reader", account: `other-${n}` }, "helpful");
    expect(version.preview()).toMatchObject({ label: "AskRigor checks passed · Human review pending",
      evidence: initial?.evidence, checking: initial?.checking, feedback: { helpful: 8, needsClarification: 1 } });
    expect(newVersion("corrected").preview()?.feedback).toEqual({ helpful: 0, needsClarification: 0, comments: [] });
  });

  it("screens comments before a trusted reviewer can show them", () => {
    const version = newVersion("one");
    version.stageComment("missing-source", "The abstract leaves out the trial's comparison.", "passed");
    version.stageComment("sensitive", "Synthetic identifying detail", "sensitive");
    version.stageComment("unverified", "Synthetic material with an unknown review", "unverified");
    expect(version.preview()?.feedback.comments).toEqual([]);
    expect(version.showComment(READER, "missing-source")).toBe(false);
    expect(version.showComment(REVIEWER, "sensitive")).toBe(false);
    expect(version.showComment(OWNER, "unverified")).toBe(false);
    expect(version.showComment(REVIEWER, "missing-source")).toBe(true);
    expect(version.preview()?.feedback.comments).toEqual(["The abstract leaves out the trial's comparison."]);
  });

  it("keeps rechecks version-bound and private until a separate correction decision", () => {
    const version = newVersion("one");
    const result = { summary: "The original estimate needs checking.", sourceResults: ["study-a", "study-a", "study-b"],
      screened: "passed" } as const;
    expect(version.recheck(READER, "old")).toBeUndefined();
    expect(version.stageRecheck(READER, "one", result)).toBe(false);
    const request = version.recheck(READER, "one");
    expect(request).toEqual({ targetVersion: "one", question: QUESTION, requestedBy: READER.account });
    expect(version.recheck(READER, "one")).toBe(request);
    expect(version.stageRecheck(READER, "one", { ...result, screened: "sensitive" })).toBe(false);
    expect(version.stageRecheck(READER, "one", result)).toBe(true);
    expect(version.stageRecheck(READER, "one", result)).toBe(false);
    expect(newVersion("corrected").stageRecheck(READER, "one", result)).toBe(false);
    expect(version.reviewQueue(READER)).toBeUndefined();
    expect(version.reviewQueue(REVIEWER)?.recheckResults).toEqual([
      { summary: result.summary, sharedSources: 1, distinctSources: 2 },
    ]);
    expect(version.preview()?.evidence).toEqual(EVIDENCE);
  });

  it("allows an urgent trusted hold, records its reason and reserves appeals for the owner", () => {
    const version = newVersion("one");
    expect(version.moderate(READER, "held", "Coordinated reader report", AT)).toBe(false);
    expect(version.moderate(REVIEWER, "under_recheck", "A comparison needs checking.", AT)).toBe(true);
    expect(version.preview()?.status).toBe("under_recheck");
    expect(version.moderate(REVIEWER, "held", "Private detail in the current wording.", AT)).toBe(true);
    expect(version.preview()).toBeUndefined();
    expect(version.vote(READER, "helpful")).toBe(false);
    expect(version.recheck(READER, "one")).toBeUndefined();
    expect(version.moderate(REVIEWER, "visible", "Lift the hold", AT)).toBe(false);
    expect(version.moderate(OWNER, "under_recheck", "An unresolved hold persists", AT)).toBe(false);
    expect(version.moderate(OWNER, "withdrawn", "The appeal confirmed the problem.", AT)).toBe(true);
    expect(version.moderate(OWNER, "visible", "Retry the old version", AT)).toBe(false);
    expect(version.preview()).toBeUndefined();
    expect(version.reviewQueue(OWNER)?.moderation.map(({ action, role }) => [action, role])).toEqual([
      ["under_recheck", "trusted_reviewer"], ["held", "trusted_reviewer"], ["withdrawn", "owner"],
    ]);
  });

  it("restores a held finding when the owner grants an appeal", () => {
    const version = newVersion("one");
    expect(version.moderate(REVIEWER, "held", "A privacy concern needs review.", AT)).toBe(true);
    expect(version.preview()).toBeUndefined();
    expect(version.moderate(REVIEWER, "visible", "Reopen the finding", AT)).toBe(false);
    expect(version.preview()).toBeUndefined();
    expect(version.moderate(OWNER, "visible", "The review cleared the privacy concern.", AT)).toBe(true);
    expect(version.preview()).toMatchObject({ status: "visible", evidence: EVIDENCE });
    expect(version.reviewQueue(OWNER)?.moderation.at(-1)).toEqual({
      role: "owner", action: "visible", reason: "The review cleared the privacy concern.", at: AT,
    });
  });

  it("gives different receipts for a private save, a hold, an exclusion and a read-back public result", () => {
    expect(trialSaveReceipt({ status: "publication_pending" })).toEqual({ label: "Saved · public status pending" });
    expect(trialSaveReceipt({ status: "kept_for_research", reason: "Waiting for the quick-answer test." }))
      .toEqual({ label: "Saved for AskRigor research", reason: "Waiting for the quick-answer test." });
    expect(trialSaveReceipt({ status: "held", reason: "Safety review needed." }))
      .toEqual({ label: "Held for review", reason: "Safety review needed." });
    expect(trialSaveReceipt({ status: "skipped", reason: "Public sharing was not authorized." }))
      .toEqual({ label: "Skipped", reason: "Public sharing was not authorized." });
    expect(trialSaveReceipt({ status: "confirmed_visible", path: "/atlas/findings/P-1001" }))
      .toEqual({ label: "Shown publicly", path: "/atlas/findings/P-1001" });
  });
});

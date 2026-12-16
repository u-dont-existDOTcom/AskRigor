import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lookupForrtReplicationRelationships } from "@askrigor/sources";
import { review, run } from "../scripts/observatory-review.mjs";

const page = "https://metascienceobservatory.org/replications-database";
const original = "10.5555/original.study";
const comparison = "10.5555/replication.study";
const claim = {
  experiment: "trial A", sample: "cohort A", arm: "intervention vs control",
  outcome: "recall", time: "follow-up", analysis: "planned contrast",
};
const lead = {
  key: "drug", source: page, observed: "2026-12-01", version: "fall edition",
  kind: "replication", original, comparison, status: "available",
  upstream: "example:effect-a", label: "failure", stage: "human_reviewed", claim,
};
const check = {
  identity: "matched", scope: "matched", location: "Results, table A",
  finding: "Planned contrast reported separately from the predictor.",
  impact: "Show both outcomes.", reply: "No reply located",
};
const second = { ...lead, key: "association", upstream: "example:effect-b", label: "success",
  claim: { ...claim, analysis: "predictor" } };
const alert = {
  key: "flow", kind: "finding", status: "available", original,
  source: "https://metascienceobservatory.org/scaling-forensic-metascience/findings/papers/10.5555--original.study",
  observed: "2026-12-02", version: "first", stage: "provisional", label: "check flow",
  claim: { ...claim, outcome: "discontinuation" },
};
const batch = (...observations: unknown[]) => review({ observations });

afterEach(() => vi.unstubAllGlobals());

describe("local Observatory review", () => {
  it("compares the real adapter's report pair once without voting on two different claims", async () => {
    const network = vi.fn(async () => new Response(readFileSync(new URL("./fixtures/forrt/forward-links.json", import.meta.url))));
    vi.stubGlobal("fetch", network);
    const result = await lookupForrtReplicationRelationships(original);
    network.mockClear();
    const report = review({
      observations: [{ ...lead, original: "https://doi.org/10.5555/ORIGINAL.STUDY" }, second],
      forrt: result.data.relationships,
    });
    expect(network).not.toHaveBeenCalled();
    expect(report.pairs).toHaveLength(1);
    expect(report.pairs[0].forrt).toMatchObject([{ provider_reported_outcome: "failed" }]);
    expect(report.pairs[0].effects.map(e => e.labels).flat().sort()).toEqual(["failure", "success"]);
    expect(report.records.map(r => r.action)).toEqual(["inspect", "inspect"]);
    expect(JSON.stringify(report)).not.toMatch(/quality_score|receipt_name|publication_status|replication_verified/);
    const link = result.data.relationships[0];
    const conflict = { ...link, provider_reported_outcome: "mixed" };
    expect(review({ observations: [lead], forrt: [link, link] }).pairs[0].forrt).toHaveLength(1);
    for (const forrt of [[link, conflict], [conflict, link]]) {
      expect(() => review({ observations: [lead], forrt })).toThrow();
    }
    const reversed = review({ observations: [{ ...lead, original: comparison, comparison: original }],
      forrt: result.data.relationships });
    expect(reversed.pairs[0].forrt).toEqual([]);
    expect(() => review({ observations: [lead], forrt: [{ ...result.data.relationships[0], provider: "crossref" }] })).toThrow();
  });

  it("keeps conflicting paths together and separates experiments, sample, arm, outcome, time and analysis", () => {
    const same = { ...lead, key: "other", upstream: "another:effect-b", label: "success" };
    const items = Object.keys(claim).map(k => ({ ...lead, key: k, upstream: null,
      claim: { ...claim, [k]: "different" } }));
    const { effects } = batch(lead, same, ...items).pairs[0];
    expect(effects).toHaveLength(1 + items.length);
    expect(effects[0]).toMatchObject({ keys: ["drug", "other"], labels: ["failure", "success"], conflict: true });
  });

  it("holds even human-reviewed identity or scope mismatches out of the comparison", () => {
    for (const reason of [{ identity: "mismatch" }, { scope: "different" }, { identity: "unknown" }]) {
      const result = batch({ ...lead, check: { ...check, ...reason } });
      expect(result.pairs).toHaveLength(0);
      expect(result.records[0]).toMatchObject({ action: "hold", latest: { original, comparison, label: "failure" } });
    }
    expect(batch({ ...lead, check }).records[0].action).toBe("review_recorded");
    expect(() => batch({ ...lead, check: { ...check, location: "" } })).toThrow();
  });

  it("recomputes each denominator separately and never infers a rate's meaning", () => {
    const counts = [{ name: "stopped early", part: 12, total: 208 }, { name: "outside analysis", part: 8, total: 208 }];
    const report = batch({ ...alert, check: { ...check, counts } });
    expect(report.records[0].percentages).toEqual([
      { ...counts[0], percent: "5.8" }, { ...counts[1], percent: "3.8" },
    ]);
    expect(report.pairs).toEqual([]);
    expect(batch({ ...alert, check: { ...check, counts: [{ name: "tie", part: 1, total: 16 }] } })
      .records[0].percentages[0].percent).toBe("6.3");
    for (const bad of [{ part: 1, total: 0 }, { part: -1, total: 11 }, { part: 3, total: 2 }, { part: 0.5, total: 1 }]) {
      expect(() => batch({ ...alert, check: { ...check, counts: [{ name: "bad", ...bad }] } })).toThrow();
    }
  });

  it("tracks a change by content, even when a provider leaves its version unchanged", () => {
    const checked = { ...lead, check };
    const next = { ...lead, observed: "2026-12-04" };
    const before = batch(checked).records[0];
    const stable = batch(checked, next).records[0];
    expect(stable.digest).toEqual(before.digest);
    expect(stable.action).toBe("review_recorded");
    const changed = batch(checked, { ...next, label: "inconclusive" }, second);
    expect(changed.records[0]).toMatchObject({ action: "recheck", previous: before.digest });
    expect(changed.records[0].digest).not.toEqual(before.digest);
    expect(changed.records[1].action).toBe("inspect");
    expect(changed.pairs[0].effects[0].labels).toEqual(["inconclusive"]);
    expect(() => batch(next, checked)).toThrow();
    expect(() => batch(lead, { ...next, original: "10.5555/another" })).toThrow();
  });

  it("does not treat a failed refresh as a withdrawal or a negative finding", () => {
    for (const status of ["unavailable", "no_match", "not_run", "withdrawn"]) {
      const event = { key: lead.key, kind: lead.kind, original, comparison, source: page,
        observed: "2026-12-06", version: "unknown", status };
      const report = batch(lead, event);
      expect(report.records[0]).toMatchObject({ latest: { status }, lastAvailable: { label: lead.label },
        action: status === "withdrawn" ? "recheck" : "unknown" });
      expect(report.pairs).toEqual([]);
      expect(() => batch({ ...event, label: "success" })).toThrow();
    }
  });

  it("does not reapply a copied check after a change or silently drop an earlier hold", () => {
    const first = { ...lead, check };
    const revision = { ...first, label: "success", observed: "2026-12-12" };
    const pending = batch(first, revision);
    expect(pending.records[0].action).toBe("recheck");
    expect(pending.records[0].check).toBeUndefined();
    expect(pending.records[0].history[0].snapshot).toMatchObject({ label: "failure", check });
    expect(pending.pairs[0].effects[0].recheck).toBe(true);
    const held = { ...first, check: { ...check, identity: "mismatch" } };
    expect(batch(held, revision).pairs).toEqual([]);
    const fresh = { ...revision, check: { ...check, forDigest: pending.records[0].digest } };
    expect(batch(held, fresh).records[0].action).toBe("review_recorded");
    expect(batch(held, fresh).pairs).toHaveLength(1);
    expect(batch(first, { ...revision, check: { ...check, forDigest: "a".repeat(64) } }).records[0].action)
      .toBe("recheck");
  });

  it("flags a source effect ID assigned to incompatible claims, even across pairs", () => {
    const other = { ...second, upstream: lead.upstream };
    const changedPair = { ...lead, comparison: "10.5555/other", key: "other" };
    expect(batch(lead, other, changedPair).upstreamConflicts).toEqual([
      { upstream: lead.upstream, keys: ["drug", "association", "other"] },
    ]);
    expect(batch(lead, { ...lead, key: "copy" }).upstreamConflicts).toEqual([]);
    expect(batch(lead, second).upstreamConflicts).toEqual([]);
  });

  it("reopens the affected claim when numbers or provider responses change under a stable label", () => {
    const figures = { original: { metric: "d", normalizedR: "0.1748", n: 135 },
      comparison: { metric: "r", normalizedR: "0.117", n: 740 } };
    const first = { ...lead, label: "success", figures, check };
    const revised = { ...first, figures: { ...figures, comparison: { ...figures.comparison, normalizedR: "0.1686" } } };
    const result = batch(first, revised);
    expect(result.records[0].action).toBe("recheck");
    expect(result.records[0].history[0].snapshot).toMatchObject({ figures });
    expect(result.records[0].latest).toMatchObject({ figures: revised.figures });
    expect(batch({ ...alert, check }, { ...alert, response: "A clarification was posted" })
      .records[0].action).toBe("recheck");
    expect(() => batch({ ...first, figures: { ...figures, comparison: { metric: "r", n: -1 } } })).toThrow();
    expect(() => batch({ ...first, figures: { ...figures, comparison: { metric: "r", normalizedR: "1.2" } } })).toThrow();
  });

  it("finds a paper on either side of a local pair and distinguishes an empty local result", () => {
    const observations = [lead, { ...lead, original: "10.5555/other", comparison: "10.5555/new", key: "other" }];
    const result = review({ observations, focus: "DOI:10.5555/REPLICATION.STUDY" });
    expect(result.focus).toEqual(comparison);
    expect(result.records.map(r => r.latest.key)).toEqual(["drug"]);
    expect(result.pairs).toHaveLength(1);
    expect(result.localStatus).toBe("recorded");
    const none = review({ observations, focus: "10.5555/missing" });
    expect(none.localStatus).toBe("no_local_observation");
    expect(none.records).toEqual([]);
    expect(none.forrtProvided).toBe(false);
    expect(() => review({ observations, focus: "a private question" })).toThrow();
  });

  it("records a DOI-only search without making up a comparison or paper-specific page", () => {
    const search = { key: "search", kind: "replication", original, source: page,
      observed: "2026-12-06", version: "public table", status: "no_match" };
    const findings = { ...search, key: "findings", kind: "finding",
      source: "https://metascienceobservatory.org/scaling-forensic-metascience/findings/papers" };
    const result = batch(search, findings);
    expect(result.pairs).toEqual([]);
    expect(result.records.map(r => r.action)).toEqual(["unknown", "unknown"]);
    expect(() => batch({ ...search, status: "withdrawn" })).toThrow();
    expect(() => batch({ ...alert, source: findings.source })).toThrow();
    expect(() => batch({ ...lead, comparison: undefined })).toThrow();
  });

  it("rejects malformed data without echoing input or accepting arbitrary pages", () => {
    for (const bad of [{ original: "private" }, { source: page + "?private" },
      { source: "https://metascienceobservatory.org.evil.example/replications-database" },
      { observed: "2026-02-31" }, { comparison: original }, { session_id: "private" },
      { kind: "finding" }, { publication_status: "retracted" }]) {
      expect(() => batch({ ...lead, ...bad })).toThrow();
    }
    expect(() => batch({ ...alert, original: "10.5555/unrelated" })).toThrow();
    expect(run('{"private": "secret"}')).toEqual({ ok: false, error: "Invalid local review input" });
    expect(run(JSON.stringify({ observations: [lead] })).ok).toBe(true);
  });
});

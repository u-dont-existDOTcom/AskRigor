import { describe, expect, it } from "vitest";
import { projectPostedTrialResults } from "../packages/sources/src/clinical-trial-posted-results.js";
import { inventedPostedTrial, inventedContactName, inventedContactEmail, inventedContactPhone } from "./helpers/posted-trial-fixture.js";

describe("posted trial evidence", () => {
  it("keeps each outcome's own groups, denominators, missing cells and analysis", () => {
    const p = projectPostedTrialResults(inventedPostedTrial());
    expect(p.status).toBe("posted");
    expect(p.metadata.results_first_posted).toBe("2023-09-18");
    expect(p.metadata).not.toHaveProperty("first_posted");
    expect(p.outcomes.map(o => [o.number, o.type])).toEqual([[1, "SECONDARY"], [2, "PRIMARY"], [3, "PRIMARY"]]);
    const [a, b] = p.outcomes;
    expect(a!.groups.map(g => [g.id, g.title])).toEqual([["OG000", "Intervention — première période"], ["OG001", "Control"]]);
    expect(b!.groups.map(g => [g.id, g.title])).toEqual([["OG000", "Follow-up of comparison"], ["OG001", "Switch to intervention"]]);
    expect(b!.unit).toBe("Percentage of participants");
    expect(b!.measure_kind).toBe("NUMBER");
    // Source arrays are deliberately sparse and in reverse group order. Never zip by position.
    expect(a!.denominators[0]!.cells.map(c => [c[0], String(c[1]), c[2]])).toEqual([
      ["Intervention — première période", "821", "OG000"], ["Control", "0", "OG001"]
    ]);
    expect(a!.classes[0]!.denominators[0]!.cells.map(c => [c[0], String(c[1]), c[2]])).toEqual([
      ["Intervention — première période", "821", "OG000"], ["Control", "917", "OG001"]
    ]);
    expect(a!.classes[0]!.categories[0]!.cells).toEqual([
      ["Intervention — première période", "not posted", "not posted", "not posted", "not posted", "not posted", "OG000"],
      ["Control", "38.61", "2.64", "30.17", "44.33", "reported", "OG001"]
    ]);
    expect(a!.classes[0]!.categories[1]!.cells.map(c => [c[0], c[1], c[6]])).toEqual([
      ["Intervention — première période", "67.41", "OG000"], ["Control", "42.19", "OG001"]
    ]);
    expect(b!.classes[0]!.categories[0]!.cells[1]?.[0]).toBe("Switch to intervention");
    expect(a!.analyses[0]).toMatchObject({ groups: [{ id: "OG001", title: "Control" }, { id: "OG000", title: "Intervention — première période" }],
      param_value: "-0.176", ci_lower_limit: "-0.238", ci_upper_limit: "-0.114", p_value: "0.0831" });
  });

  it("preserves adverse-event crossovers, unequal reporting duration, missing group counts, episode and participant counts", () => {
    const raw = inventedPostedTrial();
    const p = projectPostedTrialResults(raw);
    const ae = p.adverse_events!;
    expect(ae.description).toBe(raw.resultsSection.adverseEventsModule.description);
    expect(ae.time_frame).toBe(raw.resultsSection.adverseEventsModule.timeFrame);
    expect(String(ae.frequency_threshold)).toBe("7.13");
    expect(ae.groups.map(g => [g.id, g.title, ...g.deaths])).toEqual([
      ["EG002", "Exposed", 17, 783], ["EG000", "Control", 11, 911], ["EG001", "Switched", "not posted", 571]
    ]);
    expect(ae.serious_organ_systems).toEqual(["Organ S", "Organ T"]);
    expect(ae.other_organ_systems).toEqual(["Organ T"]);
    expect(ae.serious_events[0]!.term).toBe("Insuffisance — गंभीर");
    expect(ae.serious_events[0]!.cells).toEqual([
      ["Exposed", 31, 783, 71, "EG002"], ["Control", 23, 911, 49, "EG000"], ["Switched", "not posted", "not posted", "not posted", "EG001"]
    ]);
    expect(ae.other_events[0]!.cells).toEqual([
      ["Exposed", 157, 783, 313, "EG002"], ["Control", "not posted", "not posted", "not posted", "EG000"], ["Switched", 67, 571, 197, "EG001"]
    ]);
    // Individual outcome groups are deliberately distinct from the assigned/flow groups.
    expect(p.participant_flow).toBeTruthy();
    expect(JSON.stringify(p.participant_flow)).toContain("Crossover");
    expect(JSON.stringify(p.participant_flow)).toContain("Death");
  });

  it("keeps all 95 outcomes and long non-English titles in source order before fitting", () => {
    const raw = inventedPostedTrial(95, true);
    const p = projectPostedTrialResults(raw);
    expect(p.outcomes.map(o => o.title)).toEqual(raw.resultsSection.outcomeMeasuresModule.outcomeMeasures.map(o => o.title));
    expect(p.outcomes.map(o => o.number)).toEqual(Array.from({ length: 95 }, (_, i) => i + 1));
  });

  it("distinguishes no posted results and flag without downloadable results; excludes all planted contact material", () => {
    const raw = inventedPostedTrial();
    const noResults = { ...raw, hasResults: false, resultsSection: undefined };
    expect(projectPostedTrialResults(noResults).status).toBe("none");
    expect(projectPostedTrialResults({ ...raw, resultsSection: {} }).status).toBe("unavailable");
    const p = projectPostedTrialResults(raw);
    const wire = JSON.stringify(p);
    for (const value of [inventedContactName, inventedContactEmail, inventedContactPhone, "555-0147", "pointOfContact", "investigatorFullName", "centralContacts"]) {
      expect(wire).not.toContain(value);
    }
    expect(wire).toContain("Functional change.");
  });
});

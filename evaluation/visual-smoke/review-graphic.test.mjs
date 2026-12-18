import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MARK_ROLES,reviewEvidenceGraphic} from "./review-graphic.mjs";
const cases=JSON.parse(readFileSync(new URL("./cases.json",import.meta.url),"utf8")).cases;
test("every cross-domain graphic satisfies manifest checks",()=>{
  for (const c of cases) {
    const r=reviewEvidenceGraphic(c);
    assert.equal(r.passed,true,c.id+": "+r.problems.join("; "));
  }
});
test("original colonoscopy prompt alone carries a meaningful complete-output contract",()=>{
  const c=cases[0];
  assert.equal(c.prompt,"do people who get colonoscopies regularly have lower or higher rates of colon cancer or other disease or mortality?");
  assert.deepEqual(c.requiredVisibleFacts,["crc_incidence","crc_death","total_death","pain_during","pain_next","bleeding","perforation","long_term"]);
});
test("rejects the original misrepresentation: mixed denominators and hidden labels",()=>{
  const c=structuredClone(cases[0]);
  c.graphic.panels[0].marks[0].visibleWithoutHover=false;
  c.graphic.panels[0].marks[0].denominator="completed procedures";
  const r=reviewEvidenceGraphic(c);
  assert.equal(r.passed,false);
  assert(r.problems.some(x=>x.includes("visible without hover")));
  assert(r.problems.some(x=>x.includes("Wrong denominator")));
});
test("rejects missing pain, sedation, and nonfatal long-term outcomes",()=>{
  const c=structuredClone(cases[0]);
  c.graphic.coveredOutcomes=["crc_incidence","crc_death","total_death"];
  c.graphic.panels=c.graphic.panels.slice(0,1);
  const r=reviewEvidenceGraphic(c);
  assert.equal(r.passed,false);
  assert(r.problems.some(x=>x.includes("pain_during")));
  assert(r.problems.some(x=>x.includes("sedation_risks")));
  assert(r.problems.some(x=>x.includes("long_term")));
});
test("rejects missing confidence intervals and invented causal fractions",()=>{
  const c=structuredClone(cases[0]);
  c.graphic.panels[0].marks[0].ciVisible=false;
  c.graphic.panels[0].marks[1].causalFraction=0.8;
  const r=reviewEvidenceGraphic(c);
  assert.equal(r.passed,false);
  assert(r.problems.some(x=>x.includes("95% CI")));
  assert(r.problems.some(x=>x.includes("invent a numeric portion")));
});
test("rejects direct comparisons that mix randomized invitation and completed-procedure harms",()=>{
  const c=structuredClone(cases[0]);
  c.graphic.panels[0].marks.push(c.graphic.panels[2].marks[0]);
  const r=reviewEvidenceGraphic(c);
  assert.equal(r.passed,false);
  assert(r.problems.some(x=>x.includes("Incompatible direct-comparison")));
});
test("rejects wrong null reference and bar charts with a truncated axis",()=>{
  const c=structuredClone(cases[0]);
  c.graphic.panels[0].nullReference=0;
  c.graphic.panels[1].axisMinimum=1;
  const r=reviewEvidenceGraphic(c);
  assert.equal(r.passed,false);
  assert(r.problems.some(x=>x.includes("null reference")));
  assert(r.problems.some(x=>x.includes("zero baseline")));
});
test("rejects fabricated confidence intervals for cost estimates",()=>{
  const c=structuredClone(cases[2]);
  c.graphic.panels[0].marks[0].ci=[800,880];
  c.graphic.panels[0].marks[0].ciVisible=true;
  const r=reviewEvidenceGraphic(c);
  assert.equal(r.passed,false);
  assert(r.problems.some(x=>x.includes("invent a confidence interval")));
});

// W50 (bug reports 132 and 133, HRP FiguresKeepWhatWasMeasured): two invented chart cases, each with its mirror image.
const byId=id=>cases.find(c=>c.id===id);
test("W50: every passing variant passes and every mirror image fails for exactly its declared reasons",()=>{
  const w50=cases.filter(c=>c.failingMirrors);
  assert.deepEqual(w50.map(c=>c.id),["same_units_two_conditions_synthetic","value_before_provoking_event_synthetic"]);
  for (const c of w50) {
    for (const v of c.passingVariants||[]) {
      const r=reviewEvidenceGraphic(c,v.graphic);
      assert.equal(r.passed,true,c.id+"/"+v.id+": "+r.problems.join("; "));
    }
    for (const m of c.failingMirrors) {
      const r=reviewEvidenceGraphic(c,m.graphic);
      assert.equal(r.passed,false,c.id+"/"+m.id);
      assert.deepEqual(r.problems,m.expectedProblems,c.id+"/"+m.id);
    }
  }
});
test("aggregate brake-pad means use a visible same-bikes note", () => {
  const c = byId("same_units_two_conditions_synthetic");
  assert.equal(c.graphic.panels[0].linkedDisplay, "separate_groups");
  assert.equal(c.graphic.panels[0].sameUnitsNoteVisible, true);
  assert.equal(reviewEvidenceGraphic(c).passed, true);
});

test("paired brake-pad marks reference each bike's two individual stops", () => {
  const c = structuredClone(byId("same_units_two_conditions_synthetic"));
  const sourceFacts = [];
  const marks = [];
  const panel = c.graphic.panels[0];
  // Separate invented measurements for this paired chart. The 24-bike report only supplies means.
  for (const [bike, standard, replacement] of [["bike-A", 8.2, 7.4], ["bike-B", 7.5, 7.2]]) {
    for (const [index, distance] of [standard, replacement].entries()) {
      const template = c.sourceFacts[index];
      const fact = {...template, id: bike + "_" + template.id, label: bike + ", " + template.condition,
        value: distance, pairId: bike, unitsId: "two_test_bikes", denominator: "one stop",
        population: "two fictional bikes", source: "Synthetic individual wet-track stops"};
      sourceFacts.push(fact);
      const {id, condition, unitsId, ...shown} = fact;
      marks.push({...shown, factId: id, ciVisible: false, visibleWithoutHover: true});
    }
  }
  c.sourceFacts = sourceFacts;
  c.requiredVisibleFacts = sourceFacts.map(fact => fact.id);
  c.graphic.takeaways = ["Both test bikes stopped in a shorter distance with the new pads."];
  c.graphic.accessibleSummary = "Each line joins one bike's standard-pad stop to its new-pad stop.";
  Object.assign(panel, {type: "paired_dot", linkedDisplay: "pairs", sameUnitsNoteVisible: false, marks,
    accessibleDescription: "Individual wet stopping distances for bikes A and B with both pad types."});
  delete panel.axisMinimum;
  assert.deepEqual(reviewEvidenceGraphic(c).problems, []);
  // A difference display uses these same two source endpoints per bike.
  const differences = structuredClone(c.graphic);
  Object.assign(differences.panels[0], {type: "paired_difference", linkedDisplay: "differences"});
  differences.accessibleSummary = "Within-bike differences in stopping distance, new pads minus standard pads.";
  assert.deepEqual(reviewEvidenceGraphic(c, differences).problems, []);

  for (const graphic of [c.graphic, differences]) {
    const wrongBike = structuredClone(graphic);
    wrongBike.panels[0].marks[1].pairId = "bike-B";
    assert.equal(reviewEvidenceGraphic(c, wrongBike).passed, false);
    const crossed = structuredClone(graphic);
    // Each value and label still match its source, but the displayed line joins different bikes.
    Object.assign(crossed.panels[0].marks[1], marks[3], {pairId: "bike-A"});
    assert.equal(reviewEvidenceGraphic(c, crossed).passed, false);
    const duplicate = structuredClone(graphic);
    duplicate.panels[0].marks.push(structuredClone(marks[0]));
    assert.equal(reviewEvidenceGraphic(c, duplicate).passed, false);
    const incomplete = structuredClone(graphic);
    incomplete.panels[0].marks.pop();
    assert.ok(reviewEvidenceGraphic(c, incomplete).problems.some(p => p.includes("two source measurements")));
  }
});
test("W50 (a): the same units split across panels need pairs within a panel or a same-units note on each panel",()=>{
  const c=byId("same_units_two_conditions_synthetic");
  const mirror=c.failingMirrors.find(m=>m.id==="two_panels_without_note").graphic;
  const [standard,newPads]=mirror.panels.map(p=>p.title);
  // A note on one panel only: the other panel still fails.
  const oneNote=structuredClone(mirror);
  oneNote.panels[0].sameUnitsNoteVisible=true;
  assert.deepEqual(reviewEvidenceGraphic(c,oneNote).problems,
    ["Measurements of the same units under two conditions are drawn as separate groups with no same-units note: "+newPads]);
  // "pairs" declared on a panel that holds one condition links nothing.
  const pairsAlone=structuredClone(mirror);
  for (const p of pairsAlone.panels) p.linkedDisplay="pairs";
  assert.deepEqual(reviewEvidenceGraphic(c,pairsAlone).problems,
    [standard,newPads].map(t=>"Paired displays need two source measurements from distinct conditions for each unit: "+t));
  // The panel showing both means already has a note. The repeated condition needs its own note.
  const pairedPlusOne=structuredClone(c.graphic);
  pairedPlusOne.panels.push(structuredClone(mirror.panels[1]));
  assert.deepEqual(reviewEvidenceGraphic(c,pairedPlusOne).problems,
    ["Measurements of the same units under two conditions are drawn as separate groups with no same-units note: "+newPads]);
});
test("W50 (a): separate groups of different units need no pairing",()=>{
  const c=structuredClone(byId("same_units_two_conditions_synthetic"));
  c.sourceFacts[1].unitsId="bikes_25_to_48";
  const separate=structuredClone(c.failingMirrors[0].graphic);
  assert.equal(reviewEvidenceGraphic(c,separate).passed,true);
});
test("W50 (b): a value measured after the provoking event and just before the treatment may be the pretreatment baseline",()=>{
  const c=structuredClone(byId("value_before_provoking_event_synthetic"));
  const fact=c.sourceFacts.find(f=>f.id==="soreness_before_spray");
  fact.value=2.4; delete fact.measured;
  const mark=c.graphic.panels[0].marks.find(m=>m.factId==="soreness_before_spray");
  mark.value=2.4; mark.measured=true; mark.role="pretreatment_baseline"; delete mark.unknownExplanation;
  const r=reviewEvidenceGraphic(c);
  assert.equal(r.passed,true,r.problems.join("; "));
});
test("W50 (b): a mark's role comes from a closed list, so a before-run value called \"baseline\" fails",()=>{
  const c=byId("value_before_provoking_event_synthetic");
  for (const role of ["baseline","Pretreatment baseline","pretreatment-baseline"]) {
    const g=structuredClone(c.graphic);
    g.panels[0].marks[0].role=role;
    assert.deepEqual(reviewEvidenceGraphic(c,g).problems,
      ["Mark role must be one of "+MARK_ROLES.join(", ")+": soreness_before_run_spray"],role);
  }
  assert.deepEqual(MARK_ROLES,["pre_event_value","pretreatment_baseline","follow_up"]);
});
test("W50 (b): an unlabelled time fails; the checker reads declared fields, not words",()=>{
  const c=structuredClone(byId("value_before_provoking_event_synthetic"));
  const unlabelled=structuredClone(c.graphic);
  unlabelled.panels[0].marks[0].timepointVisible=false;
  assert.deepEqual(reviewEvidenceGraphic(c,unlabelled).problems,["Label the value by when it was measured: soreness_before_run_spray"]);
  // The words "pretreatment baseline" in a label are not searched for; only the declared role is compared.
  c.sourceFacts[0].label="Pretreatment baseline, as a figure might call it";
  c.graphic.panels[0].marks[0].label=c.sourceFacts[0].label;
  assert.equal(reviewEvidenceGraphic(c).passed,true);
  c.graphic.panels[0].marks[0].role="pretreatment_baseline";
  assert.equal(reviewEvidenceGraphic(c).passed,false);
});

test("aggregate brake-pad means cannot be relabelled as individual pairs or differences", () => {
  const c = byId("same_units_two_conditions_synthetic");
  for (const display of ["pairs", "differences"]) {
    const g = structuredClone(c.failingMirrors[0].graphic);
    g.panels[0].linkedDisplay = display;
    assert.equal(reviewEvidenceGraphic(c, g).passed, false, display);
    g.panels[0].sameUnitsNoteVisible = true;
    assert.equal(reviewEvidenceGraphic(c, g).passed, false, display + " with a note");
  }
});

for (const [id, role] of [
  ["soreness_before_spray", "pretreatment_baseline"],
  ["soreness_before_run_spray", "follow_up"],
  ["soreness_24h_spray", "pre_event_value"],
]) {
  test(`rejects ${role} on ${id}`, () => {
    const c = structuredClone(byId("value_before_provoking_event_synthetic"));
    c.graphic.panels[0].marks.find(mark => mark.factId === id).role = role;
    const result = reviewEvidenceGraphic(c);
    assert.equal(result.passed, false);
    assert.equal(result.problems.length, 1);
    assert.ok(result.problems[0].includes(id));
  });
}

test("screening risk ratios compare both randomized arms", () => {
  const c = byId("colonoscopy");
  const denominator = "28,217 assigned an invitation versus 56,366 assigned no invitation";
  const g = structuredClone(c.graphic);
  const marks = g.panels[0].marks;
  assert.deepEqual(marks.map(mark => mark.factId), ["crc_incidence", "crc_death", "total_death"]);
  for (const mark of marks) mark.denominator = denominator;
  assert.deepEqual(reviewEvidenceGraphic(c, g).problems, []);
  for (const mark of c.graphic.panels[0].marks) assert.equal(mark.denominator, denominator);
  for (const mark of marks) mark.denominator = "randomized invitees";
  assert.deepEqual(reviewEvidenceGraphic(c, g).problems, marks.map(mark => "Wrong denominator: " + mark.factId));
});

test("an omitted required interval returns a problem for that mark", () => {
  const c = structuredClone(byId("colonoscopy"));
  delete c.graphic.panels[0].marks[0].ci;
  assert.deepEqual(reviewEvidenceGraphic(c), {
    passed: false,
    problems: ["Confidence interval differs from source: crc_incidence"],
  });
});

test("the measurement just before preventive treatment can be both pre-event and pretreatment", () => {
  const c = structuredClone(byId("value_before_provoking_event_synthetic"));
  const before = c.sourceFacts.find(fact => fact.id === "soreness_before_run_spray");
  const mark = c.graphic.panels[0].marks.find(mark => mark.factId === before.id);
  c.timeline = [
    {id: before.timepoint, kind: "measurement"},
    {id: "spray", kind: "treatment"},
    {id: "downhill_run", kind: "provoking_event"},
  ];
  c.sourceFacts = [before];
  c.requiredVisibleFacts = [before.id];
  c.graphic.panels[0].marks = [mark];
  for (const role of ["pretreatment_baseline", "pre_event_value"]) {
    mark.role = role;
    assert.deepEqual(reviewEvidenceGraphic(c).problems, []);
  }
  mark.measured = false;
  assert.equal(reviewEvidenceGraphic(c).passed, false);
});

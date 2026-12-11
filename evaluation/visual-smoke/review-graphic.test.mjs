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
test("W50 (a): the same units under two conditions pass as pairs or with a same-units note, fail as separate groups",()=>{
  const c=byId("same_units_two_conditions_synthetic");
  assert.equal(c.graphic.panels[0].linkedDisplay,"pairs");
  assert.equal(reviewEvidenceGraphic(c).passed,true);
  const differences=structuredClone(c.graphic);
  differences.panels[0].linkedDisplay="differences";
  assert.equal(reviewEvidenceGraphic(c,differences).passed,true);
  const separate=structuredClone(c.graphic);
  separate.panels[0].linkedDisplay="separate_groups";
  assert.deepEqual(reviewEvidenceGraphic(c,separate).problems,
    ["Measurements of the same units under two conditions are drawn as separate groups with no same-units note: "+
      c.graphic.panels[0].title]);
  separate.panels[0].sameUnitsNoteVisible=true;
  assert.equal(reviewEvidenceGraphic(c,separate).passed,true);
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
    [standard,newPads].map(t=>"Measurements of the same units under two conditions are drawn as separate groups with no same-units note: "+t));
  // A paired panel plus a panel that repeats one condition: only the repeating panel needs the note.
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

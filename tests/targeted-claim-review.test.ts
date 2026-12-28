import { describe, expect, it } from "vitest";
import { resolveEvidenceReference, applyTargetedReview } from "../apps/research-mcp/src/targeted-claim-review.js";
const sources = [{id:"A",text:"The primary result was null. Harm was not studied."},{id:"B",text:"Attendance increased by five points."}];
const base = () => ({question:"Did attendance or recovery improve?",sources:structuredClone(sources),answer:"Recovery did not improve. The trial was small.",review:{coverage:"complete",edits:[{kind:"insert_after",anchor:"Recovery did not improve.",text:" Attendance increased by five points.",evidence:[{source_id:"typo",passage:"Attendance increased by five points."}],reason:"Material secondary result omitted."}],unresolved:[]}});
describe("deterministic same-packet evidence binding", () => {
  it("retains correct ID even if passage occurs in another block", () => expect(resolveEvidenceReference([...sources,{id:"C",text:sources[0]!.text}],{source_id:"A",passage:"The primary result was null."})).toEqual({status:"exact",reference:{source_id:"A",passage:"The primary result was null."}}));
  it("remaps uniquely verbatim without mutating", () => {
    const ref = {source_id:"wrong",passage:"Attendance increased by five points."};
    const frozen = Object.freeze({...ref});
    expect(resolveEvidenceReference(sources,frozen)).toEqual({status:"remapped",reference:{source_id:"B",passage:ref.passage}});
    expect(frozen).toEqual(ref);
  });
  it("refuses ambiguous, absent, empty, and duplicate IDs", () => {
    expect(resolveEvidenceReference([...sources,{id:"C",text:sources[1]!.text}],{source_id:"wrong",passage:sources[1]!.text})).toEqual({status:"unresolved",reason:"ambiguous_passage"});
    expect(resolveEvidenceReference(sources,{source_id:"B",passage:"Attendance rose by 5."})).toEqual({status:"unresolved",reason:"passage_not_found"});
    expect(resolveEvidenceReference(sources,{source_id:"B",passage:" "})).toEqual({status:"unresolved",reason:"empty_passage"});
    expect(resolveEvidenceReference([...sources,{id:"B",text:"Different"}],{source_id:"B",passage:sources[1]!.text})).toEqual({status:"unresolved",reason:"duplicate_source_ids"});
  });
});
describe("targeted correction", () => {
  it("inserts exact correction without touching sound text, normalizes reference and preserves input", () => {
    const p=base(), before=structuredClone(p), r=applyTargetedReview(p);
    expect(r).toMatchObject({status:"structurally_bound",applied:1,answer:"Recovery did not improve. Attendance increased by five points. The trial was small.",bindings:[{edit_index:0,reference_index:0,status:"remapped"}]});
    expect(r.review?.edits[0]?.evidence[0]?.source_id).toBe("B");expect(p).toEqual(before);
  });
  it("supports exact anchored replacement while preserving other text", () => {
    const p=base();p.answer="Attendance increased by six points. Recovery unchanged.";
    p.review.edits[0]!.kind="replace";p.review.edits[0]!.anchor="six points";p.review.edits[0]!.text="five points";
    expect(applyTargetedReview(p)).toMatchObject({status:"structurally_bound",answer:"Attendance increased by five points. Recovery unchanged."});
  });
  it.each(["ambiguous evidence","invented evidence","missing anchor","ambiguous anchor","whole answer","empty edit","partial","open gap"] as const)("handles %s without claiming complete", name => {
    const p=base(), e=p.review.edits[0]!;
    switch(name){
      case "ambiguous evidence":p.sources.push({id:"C",text:sources[1]!.text});break;
      case "invented evidence":e.evidence[0]!.passage="Attendance decreased.";break;
      case "missing anchor":e.anchor="not found";break;
      case "ambiguous anchor":p.answer+=" Recovery did not improve.";break;
      case "whole answer":e.anchor=p.answer;break;
      case "empty edit":e.text=" ";break;
      case "partial":p.review.coverage="partial";break;
      case "open gap":p.review.unresolved.push("Long-term outcome unknown.");break;
    }
    const r=applyTargetedReview(p);
    expect(r.status).toBe("incomplete");
    if(name!=="partial"&&name!=="open gap")expect(r).toMatchObject({applied:0,answer:p.answer});
  });
  it("refuses overlapping anchors and does not erase unaffected text", () => {
    const p=base();p.review.edits.push({...p.review.edits[0]!,anchor:"Recovery did not",text:"changed"});
    expect(applyTargetedReview(p)).toMatchObject({status:"incomplete",applied:0,answer:p.answer});
  });
  it("returns unchanged complete draft when no material issues", () => {
    const p=base();p.review.edits=[];expect(applyTargetedReview(p)).toMatchObject({status:"structurally_bound",applied:0,answer:p.answer});
  });
  it("refuses a duplicate-ID packet even with no proposed edits", () => {
    const p=base();p.sources.push({id:"A",text:"conflict"});p.review.edits=[];
    expect(applyTargetedReview(p)).toMatchObject({status:"incomplete",applied:0,answer:p.answer,issues:[{edit_index:-1,reason:"duplicate_source_ids"}]});
  });
  it("refuses new fields and shape violations without echoing input", () => {
    expect(applyTargetedReview({secret:"private"})).toEqual({status:"invalid_packet",applied:0,issues:[],bindings:[]});
  });
});

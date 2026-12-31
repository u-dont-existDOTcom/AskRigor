import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { projectPostedTrialResults } from "../packages/sources/src/clinical-trial-posted-results.js";
import { fetchClinicalTrial, resetClinicalTrialsFreshnessCacheForTests } from "../packages/sources/src/clinical-trials.js";

// Offline verifier. Independently match each cell by raw group ID within its
// local section. Do not print source values, titles, contacts or records.
type Obj = Record<string, any>;
const obj = (v: unknown): Obj => v && typeof v === "object" && !Array.isArray(v) ? v as Obj : {};
const arr = (v: unknown): Obj[] => Array.isArray(v) ? v.map(obj) : [];
const val = (v: unknown) => v === null || v === undefined ? "not posted" : v;
const same = (a: unknown, b: unknown) => Object.is(val(a), val(b))
  || (typeof a === "number" && typeof b === "string" && String(a) === b)
  || (typeof b === "number" && typeof a === "string" && String(b) === a);
const snake = (x: string) => x.replace(/[A-Z]/g, char => "_" + char.toLowerCase());

function verify(raw: Obj) {
  const p = projectPostedTrialResults(raw);
  const source = obj(raw.resultsSection);
  let compared = 0, shapeChecks = 0;
  const differences: string[] = [];
  const check = (path: string, got: unknown, expected: unknown) => {
    if (path.endsWith(".length")) shapeChecks++; else compared++;
    if (!same(got, expected)) differences.push(path);
  };
  const size = (path: string, got: unknown[], expected: unknown[]) => check(path + ".length", got.length, expected.length);
  const field = (path: string, actual: Obj, src: Obj, key: string, rawKey = key) => check(path + "." + key, actual[key], src[rawKey]);
  const fields = (path: string, actual: Obj, src: Obj, map: Record<string,string>) => {
    for (const [a, s] of Object.entries(map)) field(path, actual, src, a, s);
  };
  function groups(path: string, out: Obj[], input: Obj[]) {
    size(path, out, input);
    for (const [j, a] of out.entries()) fields(path + "." + j, a, input[j] ?? {}, { id: "id", title: "title", description: "description" });
  }
  // Assert both coverage and cells in source-group order, but match values by ID, never position.
  function cells(path: string, out: any[][], input: Obj[], all: Obj[], keys: string[]) {
    size(path, out, all);
    for (const [j, c] of out.entries()) {
      const group = all[j] ?? {};
      const match = input.find(v => v.groupId === group.id) ?? {};
      check(path + "." + j + ".title", c[0], group.title);
      for (const [k, name] of keys.entries()) check(path + "." + j + "." + name, c[k+1], match[name]);
      check(path + "." + j + ".id", c[keys.length+1], group.id);
      size(path + "." + j + ".width", c, Array(keys.length+2));
    }
  }
  function denoms(path: string, actual: Obj[], src: Obj[], all: Obj[]) {
    size(path, actual, src);
    for (const [j, a] of actual.entries()) {
      const s = src[j] ?? {};
      field(path+"."+j,a,s,"units");
      cells(path+"."+j, a.cells ?? [], arr(s.counts), all, ["value"]);
    }
  }
  const protocol=obj(raw.protocolSection), status=obj(protocol.statusModule), di=obj(obj(protocol.designModule).designInfo), masking=obj(di.maskingInfo);
  check("metadata.results_first_posted",p.metadata.results_first_posted,obj(status.resultsFirstPostDateStruct).date);
  check("metadata.last_updated",p.metadata.last_updated,obj(status.lastUpdatePostDateStruct).date??status.lastUpdateSubmitDate);
  check("metadata.responsible_party_type",p.metadata.responsible_party_type,obj(obj(protocol.sponsorCollaboratorsModule).responsibleParty).type);
  check("metadata.audited",p.metadata.audited,false);
  fields("design",p.design,di,{allocation:"allocation",model_description:"interventionModelDescription"});
  check("design.model",p.design.model,di.interventionModel??di.observationalModel);
  fields("design",p.design,masking,{masking:"masking",masking_description:"maskingDescription"});
  check("design.registered_arms",p.design.registered_arms,arr(obj(protocol.armsInterventionsModule).armGroups).length);
  check("design.event_groups",p.design.event_groups,arr(obj(source.adverseEventsModule).eventGroups).length);
  check("design.participant_flow_groups",p.design.participant_flow_groups,arr(obj(source.participantFlowModule).groups).length);
  size("design.who_masked",p.design.who_masked,Array.isArray(masking.whoMasked)?masking.whoMasked:[]);
  for (const [i,v] of p.design.who_masked.entries()) check("design.who_masked."+i,v,masking.whoMasked?.[i]);
  const flow=obj(source.participantFlowModule), pf=p.participant_flow;
  if (pf) {
    fields("flow",pf,flow,{pre_assignment_details:"preAssignmentDetails",recruitment_details:"recruitmentDetails"});
    check("flow.units_analyzed",pf.units_analyzed,flow.typeUnitsAnalyzed??flow.unitsAnalyzed);
    const fg=arr(flow.groups); groups("flow.groups",pf.groups,fg);
    const periods=arr(flow.periods);size("flow.periods",pf.periods,periods);
    for (const [j,period] of pf.periods.entries()) {
      const src=periods[j]??{}, path="flow.period."+j;
      field(path,period,src,"title");
      const milestones=arr(src.milestones); size(path+".milestones",period.milestones,milestones);
      for (const [k,m] of period.milestones.entries()) {
        fields(path+".milestone."+k,m,milestones[k]??{},{type:"type",comment:"comment"});
        cells(path+".milestone."+k,m.cells,arr(milestones[k]?.achievements),fg,["numSubjects","numUnits","comment"]);
      }
      const withdrawals=arr(src.dropWithdraws);size(path+".withdrawals",period.withdrawals,withdrawals);
      for (const [k,w] of period.withdrawals.entries()){
        field(path+".withdrawal."+k,w,withdrawals[k]??{},"reason","type");
        cells(path+".withdrawal."+k,w.cells,arr(withdrawals[k]?.reasons),fg,["numSubjects","numUnits","comment"]);
      }
    }
  } else if (source.participantFlowModule) differences.push("missing participantFlowModule");
  check("limitations_and_caveats",p.limitations_and_caveats,obj(source.limitationsAndCaveatsModule).description);

  const events = obj(source.adverseEventsModule);
  const ae = p.adverse_events;
  if (ae) {
    fields("ae", ae, events, { description: "description", time_frame:"timeFrame", frequency_threshold:"frequencyThreshold" });
    const eg = arr(events.eventGroups);
    groups("ae.groups", ae.groups, eg);
    for (const [i, g] of ae.groups.entries()) {
      for (const [key, vals] of [["deaths",g.deaths],["serious",g.serious],["other",g.other]] as const) {
        check("ae.group."+i+"."+key+".affected", vals[0], eg[i]?.[key+"NumAffected"]);
        check("ae.group."+i+"."+key+".risk", vals[1], eg[i]?.[key+"NumAtRisk"]);
      }
    }
    for (const [key, out] of [["seriousEvents", ae.serious_events],["otherEvents", ae.other_events]] as const) {
      const src = arr(events[key]); size(key,out,src);
      const expectedOrgs=[...new Set(src.map(v=>val(v.organSystem)))], actualOrgs=key==="seriousEvents"?ae.serious_organ_systems:ae.other_organ_systems;
      size(key+".organ_systems",actualOrgs,expectedOrgs);for(const [i,v] of actualOrgs.entries()) check(key+".organ_systems."+i,v,expectedOrgs[i]);
      for (const [i, row] of out.entries()) {
        const s = src[i] ?? {};
        fields(key+"."+i, row, s, { term:"term",organ_system:"organSystem",assessment_type:"assessmentType",source_vocabulary:"sourceVocabulary",notes:"notes" });
        cells(key+"."+i, row.cells, arr(s.stats), eg, ["numAffected","numAtRisk","numEvents"]);
      }
    }
  } else if (source.adverseEventsModule) differences.push("missing adverseEventsModule");

  const srcOutcomes = arr(obj(source.outcomeMeasuresModule).outcomeMeasures);
  size("outcomes",p.outcomes,srcOutcomes);
  for (const [i, row] of p.outcomes.entries()) {
    const path = "outcome."+(i+1);
    const s = srcOutcomes[i] ?? {};
    check(path+".number",row.number,i+1);
    fields(path,row,s,{ title:"title",type:"type",time_frame:"timeFrame",unit:"unitOfMeasure",measure_kind:"paramType", description:"description",population:"populationDescription",dispersion_type:"dispersionType",calculate_percent:"calculatePct",reporting_status:"reportingStatus" });
    const og = arr(s.groups);
    groups(path+".groups",row.groups,og);
    denoms(path+".denominators",row.denominators,arr(s.denoms),og);
    const classes = arr(s.classes); size(path+".classes",row.classes,classes);
    let nRows = 0;
    for (const [j, c] of row.classes.entries()) {
      const srcClass=classes[j]??{};
      field(path+".class."+j,c,srcClass,"title");
      denoms(path+".class."+j+".denominators",c.denominators,arr(srcClass.denoms),og);
      const categories=arr(srcClass.categories); size(path+".class."+j+".categories",c.categories,categories);
      nRows += categories.length;
      for (const [k, cat] of c.categories.entries()) {
        const srcCat=categories[k]??{};
        field(path+".class."+j+".category."+k,cat,srcCat,"title");
        cells(path+".class."+j+".category."+k,cat.cells,arr(srcCat.measurements),og,["value","spread","lowerLimit","upperLimit","comment"]);
      }
    }
    check(path+".row_count",row.row_count,nRows);
    const analyses=arr(s.analyses); size(path+".analyses",row.analyses,analyses);
    for (const [j, a] of row.analyses.entries()) {
      const src=analyses[j]??{};
      const ids=Array.isArray(src.groupIds)?src.groupIds:[];
      size(path+".analysis."+j+".groups",a.groups,ids);
      for(const [k, g] of a.groups.entries()){
        check(path+".analysis."+j+".group."+k+".id",g.id,ids[k]);
        check(path+".analysis."+j+".group."+k+".title",g.title,og.find(v=>v.id===ids[k])?.title);
      }
      for(const [key,value] of Object.entries(src)) {
        if(key==="groupIds") continue;
        check(path+".analysis."+j+"."+key,(a as Obj)[snake(key)],value);
      }
    }
  }
  return {compared,shapeChecks,differences};
}
// Exercise the actual fetch adapter twice, with a hermetic source, rather than
// using the new projection to define the expected old part. Only the retrieval
// timestamp is time-dependent; the provider timestamp, source identity, all
// registration fields, and the exact byte serialization of data must agree.
async function verifyPreservedReply(raw: Obj): Promise<boolean> {
  const nct = raw.protocolSection?.identificationModule?.nctId;
  if (typeof nct !== "string") throw Error("Missing trial identifier in offline input");
  const savedFetch = globalThis.fetch;
  resetClinicalTrialsFreshnessCacheForTests();
  globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
    const url = new URL(String(input));
    if (url.origin !== "https://clinicaltrials.gov") throw Error("Unexpected offline fetch");
    if (url.pathname === "/api/v2/version") return Response.json({ dataTimestamp: "2000-01-01T00:00:00Z" });
    if (url.pathname === "/api/v2/studies/" + nct) return Response.json(raw);
    throw Error("Unexpected offline fetch");
  };
  try {
    const off = await fetchClinicalTrial(nct, false);
    const on = await fetchClinicalTrial(nct, true);
    const { posted_results, ...oldData } = on.data;
    const { retrieved_at: _offTime, ...offStable } = off;
    const { retrieved_at: _onTime, ...onStable } = on;
    return off.access_status === "api_visible_complete" && on.access_status === off.access_status &&
      posted_results !== undefined && JSON.stringify({ ...onStable, data: oldData }) === JSON.stringify(offStable);
  } finally {
    globalThis.fetch = savedFetch;
    resetClinicalTrialsFreshnessCacheForTests();
  }
}

const oldReplyOnly = process.argv.includes("--old-reply-only");
const args=process.argv.slice(2).filter(a=>a!=="--old-reply-only");
if (!args.length) throw Error("usage: tsx scripts/verify-posted-trial-cells.mts [--old-reply-only] record.json [record.json or folder ...]");
const files=args.flatMap(p=>statSync(p).isDirectory()?readdirSync(p).filter(f=>/^NCT[0-9]{8}\.json$/.test(f)).map(f=>join(p,f)):[p]);
let cellsCompared=0, shapeChecks=0, differences=0, oldReplyChecks=0, oldReplyDifferences=0;
for(const file of files){
  const raw=obj(JSON.parse(readFileSync(file,"utf8")));
  const r=oldReplyOnly ? {compared:0,shapeChecks:0,differences:[] as string[]} : verify(raw);
  const oldReplyPreserved=await verifyPreservedReply(raw);
  oldReplyChecks++;
  if(!oldReplyPreserved){oldReplyDifferences++;r.differences.push("old_reply");}
  cellsCompared+=r.compared; shapeChecks+=r.shapeChecks; differences+=r.differences.length;
  console.log(JSON.stringify({record:basename(file),cellsCompared:r.compared,shapeChecks:r.shapeChecks,differences:r.differences.length,oldReplyPreserved,firstMismatchPaths:r.differences.slice(0,8)}));
}
console.log(JSON.stringify({records:files.length,cellsCompared,shapeChecks,differences,oldReplyChecks,oldReplyDifferences}));
if(differences) process.exitCode=1;

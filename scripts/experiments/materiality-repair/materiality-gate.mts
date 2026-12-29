/** Caller-side optional experiment. Code checks exact provenance, numeric arithmetic and
 * patch boundaries only. Materiality and source/claim scope are explicit model judgments.
 * No new blocking finalizer check; no inference, research, transport or runtime dependency. */
import { createHash } from 'node:crypto';
export type Source = { id: string; text: string };
export type Anchor = { source: string; quote: string; token: string; unit: string };
export type Impact = 'conclusion' | 'confidence' | 'recommendation' | 'minor' | 'none';
export type Check = {
  id: string; target: string; token: string; unit: string;
  kind: 'reported' | 'derived' | 'semantic' | 'unresolved';
  scope: 'same' | 'contradiction' | 'uncertain'; impact: Impact; why: string;
  anchors: Anchor[]; operation?: 'sum' | 'difference' | 'ratio' | 'percentage';
  rounding?: 'exact' | 'display';
};
export type Input = { text: string; sources: Source[]; checks: Check[] };
export type Patch = { id: string; replacement: string; after: Check; resolution: string };
type Q = { n: bigint; d: bigint; scale: number };
type Decision = { id: string; status: 'repair_candidate' | 'consistent' | 'advisory' | 'invalid'; reason: string; start?: number; end?: number };
const H = (s:string) => createHash('sha256').update(s,'utf8').digest('hex');
const equal = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b);
const nonempty=(x:unknown): x is string=> typeof x==='string'&&x.trim().length>0;
const important = (v:Impact)=> v==='conclusion'||v==='confidence'||v==='recommendation';
function locate(text:string, span:string):number {
  if(!nonempty(span))return -1; const i=text.indexOf(span);
  return i>=0&&text.indexOf(span,i+1)<0?i:-1;
}
// Tokenize the containing source/answer, not a selected substring: clipping a
// substring inside 145 to 45 or inside 40% to 40 must not authenticate it.
function tokens(text:string):{token:string;start:number;end:number}[] {
  const re=/[+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+−-]?\d+)?%?|[+−-]?\.\d+(?:[eE][+−-]?\d+)?%?/gu;
  return [...text.matchAll(re)].map(m=>({token:m[0],start:m.index!,end:m.index!+m[0].length}));
}
function exactToken(text:string, start:number, span:string, token:string){
  const matches=tokens(text).filter(x=>x.token===token&&x.start>=start&&x.end<=start+span.length);
  const local=tokens(span).filter(x=>x.token===token);
  return matches.length===1&&local.length===1&&matches[0]!.start===start+local[0]!.start?matches[0]:null;
}
function otherTokens(span:string, token:string):string[]{
  const arr=tokens(span).map(x=>x.token),i=arr.indexOf(token);if(i<0)throw Error('patch token absent');
  arr.splice(i,1);return arr.sort();
}
function number(token:string):Q|null {
  if(typeof token!=='string'||token.length>96)return null;
  const m=/^([+−-]?)(?:(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?|\.(\d+))(?:[eE]([+−-]?\d+))?(%)?$/u.exec(token);
  if(!m)return null; const w=(m[2]||'0').replace(/,/g,''), f=m[3]??m[4]??'', e=Number((m[5]||'0').replace('−','-'));
  if(w.length+f.length>64||!Number.isSafeInteger(e)||Math.abs(e)>100)return null;
  const scale=f.length-e, factor=10n**BigInt(Math.abs(scale));
  const n=BigInt(w+f)*(m[1]==='-'||m[1]==='−'?-1n:1n)*(scale<0?factor:1n);
  return {n,d:scale>=0?factor:1n,scale};
}
function add(a:Q,b:Q,s=1n):Q{return {n:a.n*b.d+s*b.n*a.d,d:a.d*b.d,scale:0};}
function div(a:Q,b:Q,m=1n):Q|null {if(!b.n)return null;return {n:m*a.n*b.d*(b.n<0n?-1n:1n),d:a.d*(b.n<0n?-b.n:b.n),scale:0};}
const abs=(a:bigint)=>a<0n?-a:a;
function same(a:Q,b:Q,rounding:Check['rounding']):boolean {
  const delta=abs(a.n*b.d-b.n*a.d);if(delta===0n)return true;
  if(rounding!=='display')return false;
  const f=10n**BigInt(Math.abs(b.scale));
  return 2n*delta*(b.scale>=0?f:1n)<=a.d*b.d*(b.scale<0?f:1n);
}
function inspect(c:Check, text:string, blocks:Map<string,string>):Decision {
  const res=(status:Decision['status'],reason:string,start?:number):Decision=>({id:c.id,status,reason,...(start===undefined?{}:{start,end:start+c.target.length})});
  if(!nonempty(c.id)||!nonempty(c.target)||c.target.length>800||!nonempty(c.token)||!nonempty(c.unit)||!nonempty(c.why)||!['same','contradiction','uncertain'].includes(c.scope)||!['conclusion','confidence','recommendation','minor','none'].includes(c.impact))return res('invalid','missing_explicit_claim_or_judgment');
  const start=locate(text,c.target);if(start<0||!exactToken(text,start,c.target,c.token))return res('invalid','target_span_or_token_not_unique');
  const out=number(c.token);if(!out||c.token.endsWith('%')!==(c.unit==='%'))return res('invalid','invalid_target_token_or_unit',start);
  if(!Array.isArray(c.anchors)||!c.anchors.length||c.anchors.length>12)return res('advisory','missing_exact_source_evidence',start);
  const inputs:Q[]=[];const unique=new Set<string>();
  for(const a of c.anchors){
    const block=blocks.get(a.source); const val=number(a.token);
    const pos=block===undefined?-1:locate(block,a.quote);
    const actual=block===undefined||pos<0?null:exactToken(block,pos,a.quote,a.token);
    if(!actual||!val||!nonempty(a.unit)||a.token.endsWith('%')!==(a.unit==='%'))return res('advisory','unverified_or_ambiguous_source_anchor',start);
    // Different quotations around one printed operand are still the same operand.
    const origin=JSON.stringify([a.source,actual.start,actual.end]);if(unique.has(origin))return res('advisory','duplicate_source_operand',start);unique.add(origin);inputs.push(val);
  }
  if(c.kind==='unresolved'||c.scope==='uncertain')return res('advisory','scope_or_context_unresolved',start);
  // A semantic contradiction is a declared model judgment, NOT a code-proven mismatch.
  if(c.kind==='semantic') {
    if(c.scope==='same')return res('consistent','declared_semantic_consistency_not_certified',start);
    return res(important(c.impact)?'repair_candidate':'advisory',important(c.impact)?'material_declared_semantic_contradiction':'nonmaterial_declared_semantic_contradiction',start);
  }
  if(c.scope!=='same')return res('advisory','reported_or_calculated_scope_not_confirmed',start);
  let expected:Q|null=null;
  if(c.kind==='reported'){
    if(c.anchors.length!==1||c.anchors[0]!.unit!==c.unit)return res('advisory','unit_or_reported_binding_uncertain',start);
    expected=inputs[0]!;
  } else if(c.kind==='derived') {
    const op=c.operation, u=c.anchors[0]!.unit;
    if(!['sum','difference','ratio','percentage'].includes(op||'')||inputs.length<2||op!=='sum'&&inputs.length!==2||c.anchors.some(a=>a.unit!==u))return res('advisory','incompatible_or_coupled_operands',start);
    if((op==='sum'||op==='difference')&&c.unit!==u||op==='ratio'&&c.unit!=='ratio'||op==='percentage'&&c.unit!=='%')return res('advisory','output_unit_uncertain',start);
    expected=inputs[0]!;
    if(op==='sum')for(const v of inputs.slice(1))expected=add(expected,v);
    else if(op==='difference')expected=add(inputs[0]!,inputs[1]!,-1n);
    else expected=div(inputs[0]!,inputs[1]!,op==='percentage'?100n:1n);
    if(!expected)return res('advisory','undefined_calculation',start);
  } else return res('invalid','unknown_kind',start);
  if(same(expected,out,c.rounding))return res('consistent','exact_numeric_or_declared_rounding_match_not_semantic_certification',start);
  return res(important(c.impact)?'repair_candidate':'advisory',important(c.impact)?'material_numeric_mismatch_with_declared_scope':'nonmaterial_numeric_mismatch',start);
}
export function assess(input:Input){
  if(typeof input.text!=='string'||!Array.isArray(input.sources)||!Array.isArray(input.checks)||input.checks.length>64||input.sources.some(x=>!nonempty(x.id)||typeof x.text!=='string')||new Set(input.sources.map(x=>x.id)).size!==input.sources.length||new Set(input.checks.map(x=>x.id)).size!==input.checks.length)throw Error('invalid/duplicate input');
  const start=performance.now(),blocks=new Map(input.sources.map(s=>[s.id,s.text])),decisions=input.checks.map(c=>inspect(c,input.text,blocks));
  const candidates=decisions.filter(x=>x.status==='repair_candidate');
  // Any overlapping target is advisory; code will not change a sibling claim or choose priority by guess.
  const triggers=candidates.filter(x=>!decisions.some(y=>y.id!==x.id&&x.start!==undefined&&y.start!==undefined&&x.start<y.end!&&y.start<x.end!));
  return {text_sha256:H(input.text), source_sha256:input.sources.map(s=>({id:s.id,sha256:H(s.text)})),decisions,eligible:triggers.map(x=>x.id),overlap_excluded:candidates.filter(x=>!triggers.includes(x)).map(x=>x.id),elapsed_ms:performance.now()-start};
}
/** Apply only exact nominated span replacements, maximum three repair targets in the sole attempt.
 * Validates changed numerical binding again on same source; semantic correctness remains model-judged. */
export function apply(input:Input,patches:Patch[]){
  const prior=assess(input);if(!Array.isArray(patches)||patches.length>3||new Set(patches.map(p=>p.id)).size!==patches.length)throw Error('invalid or excessive patches');
  const replacements=patches.map(p=>{
    const c=input.checks.find(c=>c.id===p.id), d=prior.decisions.find(x=>x.id===p.id);
    if(!c||!d||!prior.eligible.includes(p.id)||!nonempty(p.replacement)||p.replacement===c.target||!nonempty(p.resolution)||p.after.id!==p.id||p.after.target!==p.replacement||p.after.scope!=='same'||!equal(c.anchors,p.after.anchors)||p.after.impact!==c.impact)throw Error('patch escapes exact material target, source, or resolution');
    // Avoid switching a proved arithmetic discrepancy into a merely declared semantic match.
    if(c.kind!=='semantic'&&(p.after.kind!==c.kind||p.after.operation!==c.operation||p.after.rounding!==c.rounding||p.after.unit!==c.unit))throw Error('patch changes calculation/binding instead of correcting value');
    if(p.after.kind==='unresolved')throw Error('unresolved is not a resolved repair');
    if(!equal(otherTokens(c.target,c.token),otherTokens(p.replacement,p.after.token)))throw Error('patch changes unrelated numeric tokens within target');
    if(c.kind==='semantic'&&p.after.kind==='semantic'&&(p.after.token!==c.token||p.after.unit!==c.unit))throw Error('semantic-only patch cannot silently change numeric value or unit');
    const second=assess({text:p.replacement,sources:input.sources,checks:[p.after]});
    if(second.decisions[0]?.status!=='consistent')throw Error('replacement does not pass exact recheck');
    return {p,d};
  }).sort((a,b)=>b.d.start!-a.d.start!);
  let out=input.text;for(const {p,d} of replacements)out=out.slice(0,d.start!)+p.replacement+out.slice(d.end!);
  const afterChecks=input.checks.map(c=>patches.find(p=>p.id===c.id)?.after??c);
  const after=assess({...input,text:out,checks:afterChecks});
  for(const p of patches)if(after.decisions.find(d=>d.id===p.id)?.status!=='consistent')throw Error('final replacement not uniquely reverified');
  for(const d of prior.decisions)if(d.status==='consistent'&&!patches.some(p=>p.id===d.id)&&after.decisions.find(x=>x.id===d.id)?.status!=='consistent')throw Error('patch degraded another previously consistent claim');
  return {text:out,checks:afterChecks,before_sha256:prior.text_sha256,after_sha256:after.text_sha256,applied:patches.map(p=>p.id),remaining:after,semantic_limit:'Declared scope/materiality and semantic resolution require independent review.'};
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyNumericLedger,applyTargetedRepair} from './numeric-ledger.mts';

const packet={study:{primary_identifier:'test:synthetic',content_sha256:'fixture'},sources:[
 {id:'b1', text:'HMF allocation 21 participants; female 16 participants. Other arm allocation 30 participants.'},
 {id:'b2', text:'Endpoint mean 68.5 points, reference mean 52.5 points. Endpoint difference unprinted.'},
 {id:'b3', text:'Endline population 2701 participants; baseline population 2878 participants.'},
 {id:'b4', text:'Category | adequate | unclear | inapplicable\nParticipant selection | 41 | 10 | 2\nExposure selection | 40 | 11 | 2'},
 {id:'b5', text:'Response 12 participants out of total 30 participants; response rate 40%. Repeated 4 and 4.'},
 {id:'b6', text:'Threshold 120 participants; outcome -20 points; mean 20.1 points; allocation 20,000 participants; rate 20%.'},
]};
type Any=any;
const quote=(block:number,quote:string,token:string,label:string,unit:string,more:Any={})=>({block,quote,token,label,unit,...more});
const reported=(field:Any,token:string,label:string,anchor:Any,extra:Any={})=>({field,token,label,anchor,kind:'reported',context:'exact',...extra});
const derived=(field:Any,token:string,label:string,operation:string,inputs:Any[],unit:string)=>({field,token,label,kind:'derived',operation,inputs,unit,context:'exact'});
const figure=(label:string,block:number,token:string,recomputed:Any=null,worked:Any=null)=>[label,block,token,recomputed,'not described',0,null,worked];
const verify=(figures:Any[],entries:Any[],rest:Any={})=>verifyNumericLedger({figures,...rest},entries,packet);
const codes=(r:Any)=>r.flags.map((f:Any)=>f.code);
const alloc=reported(['figures',0,2],'21','HMF allocation',quote(1,'HMF allocation 21 participants','21','HMF allocation','participants'));
const mean1=quote(2,'Endpoint mean 68.5 points','68.5','Endpoint mean','points');
const mean2=quote(2,'reference mean 52.5 points','52.5','reference mean','points');
const base=quote(3,'baseline population 2878 participants','2878','baseline population','participants');
const end=quote(3,'Endline population 2701 participants','2701','Endline population','participants');
const response=quote(5,'Response 12 participants','12','Response','participants');
const total=quote(5,'total 30 participants','30','total','participants');

test('correct exact reported figure and stable block receipt',()=>{
 const r=verify([figure('HMF allocation',1,'21')],[alloc]);
 assert.equal(r.flags.length,0); assert.deepEqual(r.checked[0]?.sourceBlocks,['b1']);
 assert.match(r.checked[0]?.status||'',/not_semantic_certification/);
});
test('prior allocation versus gender count mutation rejected despite value in right block',()=>{
 const e=reported(['figures',0,2],'16','HMF allocation',quote(1,'female 16 participants','16','female','participants'));
 assert.ok(codes(verify([figure('HMF allocation',1,'16')],[e])).includes('label-binding-mismatch'));
 const falseAnchor={...e,anchor:{...e.anchor,label:'HMF allocation'}};
 assert.ok(codes(verify([figure('HMF allocation',1,'16')],[falseAnchor])).includes('source-label-absent'));
});
test('wrong anchor block and incorrect target number rejected independently',()=>{
 assert.ok(codes(verify([figure('HMF allocation',2,'22')],[alloc])).includes('figure-block-mismatch'));
 assert.ok(codes(verify([figure('HMF allocation',2,'22')],[alloc])).includes('target-value-mismatch'));
});
test('decimal, grouped, signed and percent partial substrings do not bind',()=>{
 for(const text of ['Threshold 120 participants','outcome -20 points','mean 20.1 points','allocation 20,000 participants','rate 20%']){
   const label=text.split(' ')[0]!;
   const e=reported(['figures',0,2],'20',label,quote(6,text,'20',label,'points'));
   assert.ok(codes(verify([figure(label,6,'20')],[e])).includes('source-token-not-unique'),text);
 }
});
test('unprinted effect difference must be output, not first input',()=>{
 const e=derived(['figures',0,2],'16.0','Endpoint difference','difference',[mean1,mean2],'points');
 const work=['difference',[[2,'68.5'],[2,'52.5']]];
 assert.deepEqual(codes(verify([figure('Endpoint difference',2,'16.0',null,work)],[e])),[]);
 const wrong={...e,token:'68.5'};
 assert.ok(codes(verify([figure('Endpoint difference',2,'68.5',null,work)],[wrong])).includes('arithmetic-mismatch'));
});
test('prior loss by endline mutation; baseline minus endline exact',()=>{
 const work=['difference',[[3,'2878'],[3,'2701']]];
 const e=derived(['figures',0,2],'177','Loss by endline','difference',[base,end],'participants');
 assert.deepEqual(codes(verify([figure('Loss by endline',3,'177',null,work)],[e])),[]);
 assert.ok(codes(verify([figure('Loss by endline',3,'2701',null,work)],[{...e,token:'2701'}])).includes('arithmetic-mismatch'));
 const wrong={...e,inputs:[end,base]};
 assert.ok(codes(verify([figure('Loss by endline',3,'177',null,work)],[wrong])).includes('worked-out-mismatch'));
});
test('systematic-review row/column category mutation rejected even if number exists',()=>{
 const header='Category | adequate | unclear | inapplicable', row='Participant selection | 41 | 10 | 2';
 const cell={delimiter:'|',header,row,column:1,rowLabel:'Participant selection',columnLabel:'adequate'};
 const e=reported(['domains',0,1],'41','Participant selection',quote(4,row,'41','Participant selection','Participant selection',{cell}));
 const d={domains:[[0,'Participant selection: 41 adequate',[],[]]]};
 assert.deepEqual(codes(verify([], [e],d)),[]);
 const changed={...e,token:'10',anchor:{...e.anchor,token:'10'}};
 assert.ok(codes(verify([],[changed],{domains:[[0,'Participant selection: 10 adequate',[],[]]]})).includes('table-cell-mismatch'));
 const other={...e, token:'40',anchor:{...e.anchor,token:'40',quote:'Exposure selection | 40 | 11 | 2',cell:{...cell,row:'Exposure selection | 40 | 11 | 2'}}};
 assert.ok(codes(verify([],[other],{domains:[[0,'Participant selection: 40 adequate',[],[]]]})).includes('table-cell-mismatch'));
});
test('reported percent versus count recomputation and ratio checks',()=>{
 const r=reported(['figures',0,2],'40%','response rate',quote(5,'response rate 40%','40%','response rate','%'));
 const calc=derived(['figures',0,3],'40%','response rate','percentage',[response,total],'%');
 assert.deepEqual(codes(verify([figure('response rate',5,'40%',40)],[r,calc])),[]);
 const wrong={...calc,token:'12%',unit:'participants'};
 assert.ok(codes(verify([figure('response rate',5,'40%',12)],[r,wrong])).includes('incompatible-units'));
 assert.ok(codes(verify([figure('response rate',5,'40%',12)],[r,wrong])).includes('arithmetic-mismatch'));
});
test('derived invalid unit, operation, finite token, missing or zero inputs fail',()=>{
 const zero=quote(3,'Endline population 2701 participants','0','Endline population','participants');
 const e=derived(['figures',0,2],'40%','response rate','percentage',[response,total],'%');
 const work=['percentage',[[5,'12'],[5,'30']]];
 for(const [mut,code] of [[{operation:'multiply'},'invalid-calculation'],[{inputs:[response,{...total,unit:'events'}]},'incompatible-units'],[{token:'Infinity'},'invalid-output-token'],[{inputs:[response,zero]},'source-token-not-unique']] as Any){
  assert.ok(codes(verify([figure('response rate',5,'40%',null,work)],[{...e,...mut}])).includes(code),code);
 }
 const p={sources:[{id:'zero',text:'events 2 people; denominator 0 people'}]};
 const z=derived(['figures',0,2],'0','ratio','ratio',[quote(1,'events 2 people','2','events','people'),quote(1,'denominator 0 people','0','denominator','people')],'ratio');
 assert.ok(codes(verifyNumericLedger({figures:[figure('ratio',1,'0',null,['ratio',[[1,'2'],[1,'0']]])]},[z],p)).includes('arithmetic-mismatch'));
});
test('semantic ambiguity remains contextual; exact occurrence cannot certify meaning',()=>{
 const e={...alloc,context:'unresolved',dimensions:{group:{source:'HMF',target:'HMF'}}};
 const r=verify([figure('HMF allocation',1,'21')],[e]);
 assert.ok(r.flags.some(f=>f.kind==='contextual'&&f.code==='declared-context-unresolved'));
 const repeated=reported(['figures',0,2],'4','Repeated',quote(5,'Repeated 4 and 4','4','Repeated','Repeated'));
 assert.ok(codes(verify([figure('Repeated',5,'4')],[repeated])).includes('source-token-not-unique'));
});
test('missing figure declaration and recomputation covered; prose omissions explicitly diagnostic',()=>{
 const a={figures:[figure('HMF allocation',1,'21',21)],domains:[[0,'21 and 30 participants',[],[]]]};
 const r=verifyNumericLedger(a,[],packet);
 assert.equal(r.flags.filter(f=>f.code==='missing-figure-ledger').length,2);
 assert.deepEqual(r.uncoveredProse?.map(x=>x.token),['21','30']);
});
test('atomic repair restricted to flagged field; preserves independently OK entry and audit',()=>{
 const bad=reported(['figures',0,2],'16','HMF allocation',quote(1,'female 16 participants','16','female','participants'));
 const clean=reported(['domains',0,1],'30','Other arm allocation',quote(1,'Other arm allocation 30 participants','30','Other arm allocation','participants'),{dimensions:{group:{source:'Other arm',target:'Other arm'}}});
 const audit={figures:[figure('HMF allocation',1,'16')],domains:[[0,'Other arm allocation 30 participants',[],[]]]};
 const ledger=[bad,clean], before=verifyNumericLedger(audit,ledger,packet);
 const patch={field:['figures',0],replacement:figure('HMF allocation',1,'21'),ledger:[alloc]};
 const fixed=applyTargetedRepair(audit,ledger,before.flags,[patch]);
 assert.deepEqual(fixed.audit.domains,audit.domains);
 assert.deepEqual(fixed.ledger[1],clean);
 assert.equal(verifyNumericLedger(fixed.audit,fixed.ledger,packet).flags.length,0);
 assert.equal(audit.figures[0]?.[2],'16');
 assert.throws(()=>applyTargetedRepair(audit,ledger,before.flags,[patch,{field:['domains',0,1],replacement:'spoof',ledger:[clean]}]),/Unflagged/);
 assert.throws(()=>applyTargetedRepair(audit,ledger,before.flags,[{...patch,ledger:[]}]),/erase/);
 assert.throws(()=>applyTargetedRepair(audit,ledger,before.flags,[{...patch,ledger:[clean]}]),/escapes/);
});

test('generic participant substring does not bind full figure label',()=>{
 const e=reported(['figures',0,2],'16','participants',quote(1,'female 16 participants','16','participants','participants'));
 const r=verify([figure('HMF allocated participants',1,'16')],[e]);
 assert.ok(codes(r).includes('partial-figure-label-binding'));
 assert.ok(r.flags.some(f=>f.kind==='contextual'));
});
test('repair cannot erase flagged prose numeric claim by removing its declaration',()=>{
 const a={domains:[[0,'HMF allocation 16 participants',[],[]]],figures:[]};
 const e=reported(['domains',0,1],'16','HMF allocation',quote(1,'female 16 participants','16','female','participants'));
 const r=verifyNumericLedger(a,[e],packet);
 assert.ok(codes(r).includes('label-binding-mismatch'));
 assert.throws(()=>applyTargetedRepair(a,[e],r.flags,[{field:['domains',0,1],replacement:'Not reported',ledger:[]}]),/erase/);
});
test('partial prose scope flag, percent operand/unit mismatch',()=>{
 const e=reported(['domains',0,1],'21','participants',quote(1,'HMF allocation 21 participants','21','participants','participants'));
 assert.ok(codes(verify([],[e],{domains:[[0,'Female participants 21',[],[]]]})).includes('partial-prose-scope'));
 const x={...response,token:'12%',unit:'participants',quote:'Response 12% participants'};
 const p={sources:[{id:'fake',text:'Response 12% participants; total 30 participants'}]};
 const d=derived(['figures',0,2],'40%','response rate','percentage',[{...x,block:1},{...total,block:1}],'%');
 const work=['percentage',[[1,'12%'],[1,'30']]];
 assert.ok(codes(verifyNumericLedger({figures:[figure('response rate',1,'40%',null,work)]},[d],p)).includes('token-unit-mismatch'));
});

test('full matching label plus unrelated number elsewhere in quote remains ambiguous',()=>{
 const p={sources:[{id:'mix',text:'HMF allocated participants: 20; HMF women participants: 17.'}]};
 const e=reported(['figures',0,2],'17','HMF allocated participants',quote(1,p.sources[0]!.text,'17','HMF allocated participants','participants'));
 const r=verifyNumericLedger({figures:[figure('HMF allocated participants',1,'17')]},[e],p);
 assert.ok(codes(r).includes('multi-value-source-quote'));
});

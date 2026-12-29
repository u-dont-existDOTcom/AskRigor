#!/usr/bin/env python3
"""Paired real-run comparison and anonymous blind packet. No grade/key access."""
import argparse,hashlib,json,pathlib,secrets
from integrated import verify,summary as ledger_summary
P=pathlib.Path
def sha(b):return hashlib.sha256(b).hexdigest()
def read(p):return json.loads(p.read_text())
def menu(root,frozen,c):
 x=read(root/'menu.json');a=x['args'].get('later_inputs',x['args'])['researchMenu'];r=x['result'].get('structuredContent',x['result'])['researchMenu'];ex={**frozen[c],**{k:frozen[k] for k in ('person_reason','steering_choice','person_go_ahead')}}
 # Actual accepted sessions carry distinct plain-answer planner receipts. A
 # menu may omit the provisional text only when the exact registered text is
 # independently proven and the returned menu binds to that plain answer.
 assert set(a)-set(ex)<={'plain_answer_receipt'},'unexpected menu input field'
 mismatch=[k for k,v in ex.items() if a.get(k)!=v and not (k=='provisional_answer' and k not in a)];assert not mismatch,('actual input not identical frozen choices',mismatch)
 assert r['went_ahead']=='all' and r['next']=='go_on' and r.get('target_matches_plain_answer') is True and [t['n'] for t in r['tasks']]==[1,2,3,4,5]
 ts=[json.loads(l) for l in (root/'trace.jsonl').read_text().splitlines()];mi=next(i for i,t in enumerate(ts) if t['file']=='menu.json');prior=ts[:mi]
 reg=[read(root/t['file']) for t in prior if t['kind']=='workflow' and (root/t['file']).suffix=='.json']
 registrations=[z['args']['plainAnswer'] for z in reg if z.get('args',{}).get('action')=='register_plain_answer' and z.get('result',{}).get('structuredContent',{}).get('ok')]
 assert any(z.get('researchTarget')==ex['research_target'] and z.get('text')==ex['provisional_answer'] for z in registrations),'exact plain answer not registered'
 receipt=a.get('plain_answer_receipt');assert isinstance(receipt,str) and receipt and any(receipt in (root/t['file']).read_text() for t in prior if t['kind']=='workflow'),'menu receipt not found in earlier actual workflow packets'
 norm={k:ex[k] for k in ex};return norm,[{k:t.get(k) for k in ('n','task','kind','could_change','minutes')} for t in r['tasks']],{'provisional_answer_field_present':'provisional_answer' in a,'own_receipt_bound':True}
def check(root,target):
 p=root/'passing-draft.md';b=p.read_bytes();x=read(root/'finalizer.json');a=x['args'];r=x['result'].get('structuredContent',x['result']);assert a['research_target']==target
 assert a['answer_draft'].encode()==b==r['checked_answer'].encode(),'not exact checked bytes';assert r['answer_checked'] and r['status'] in ('ready','ready_with_limits') and not r['next_steps'],'not passed'
 s=read(root/'summary.json');assert s['start_ns']<s['end_ns'];assert abs(s['elapsed_s']-(s['end_ns']-s['start_ns'])/1e9)<.01
 ts=[json.loads(l) for l in (root/'trace.jsonl').read_text().splitlines()];assert ts and all(s['start_ns']<=v['start_ns']<=v['end_ns']<=s['end_ns'] for v in ts)
 assert all(a['end_ns']<=b['start_ns'] for a,b in zip(ts,ts[1:]));assert len({v['file'] for v in ts})==len(ts)
 for t in ts:
  f=(root/t['file']).resolve();assert root.resolve() in f.parents and sha(f.read_bytes())==t['sha256']
 assert ts[-1]['kind']=='finalizer' and (root/ts[-1]['file']).read_bytes()==(root/'finalizer.json').read_bytes(),'last actual finalizer not exact packet'
 assert len([t for t in ts if t['kind']=='finalizer'])==s['finalizer_calls']
 return b,ts,s,r

def chronology(root,ts,b,frozen_file):
 x,rows,files,gates,cov=verify(root);assert x['menu_sha256']==sha(frozen_file.read_bytes());assert len(gates)==1 and cov and sha(b)==cov[-1]['draft_sha256'],'coverage needed on exact passing-draft bytes'
 byfile={t['file']:t for t in ts};e=x['events'];gate=next(z for z in e if z['kind']=='gate');ce=[z for z in e if z['kind']=='capture'];last_cov=[z for z in e if z['kind']=='coverage'][-1]
 assert len([z for z in ce if z['payload']['phase']=='initial'])>=2,'not demonstrably incremental'
 assert last_cov['monotonic_ns']<=ts[-1]['start_ns'],'coverage after last finalizer'
 for t in ts:
  if t['kind']=='read': assert t['file'] in files,'uncaptured material read '+t['file']
  if t['phase']=='target': assert gate['monotonic_ns']<=t['start_ns'],'target before gate'
  elif t['phase']=='initial' and t['kind'] in ('read','search'): assert t['end_ns']<=gate['monotonic_ns'],'initial research after gate'
 for z in ce:
  n=z['monotonic_ns'];recs=z['payload']['records'];batch=[byfile[v['file']] for v in recs];assert all(t['end_ns']<=n and t['kind']=='read' and t['phase']==z['payload']['phase'] for t in batch),'capture before actual read'
  assert len({t['unit'] for t in batch})==1,'mixed logical read units in one capture'
  unit=batch[0]['unit'];le=max(t['end_ns'] for t in batch)
  nxt=[t['start_ns'] for t in ts if t['start_ns']>=le and t['kind'] in ('search','read') and t['unit']!=unit]
  if nxt: assert n<=min(nxt),'ledger extraction after research moved to another source/decision'
 return ledger_summary(root)

def main():
 ap=argparse.ArgumentParser();ap.add_argument('root',type=P);ap.add_argument('case');a=ap.parse_args();root=a.root;c=a.case;f=root/'frozen/menus.json';m=read(f);arms=('ordinary','integrated');rr=[root/'raw'/c/x for x in arms];menus=[menu(d,m,c) for d in rr];assert menus[0][:2]==menus[1][:2],'accepted menu difference'
 data=[check(d,m[c]['research_target']) for d in rr];bs=[v[0] for v in data];s=chronology(rr[1],data[1][1],bs[1],f);assert not (rr[0]/'ledger.json').exists(),'ordinary polluted by intervention';print(json.dumps({'case':c,'exact_same_menu':True,'menu_transport':[m[2] for m in menus],'exact_checked_drafts':True,'ordinary_sha256':sha(bs[0]),'integrated_sha256':sha(bs[1]),'ordinary_elapsed_s':data[0][2]['elapsed_s'],'integrated_elapsed_s':data[1][2]['elapsed_s'],'integrated_ledger':s}))
 blind=root/'blind'/c;blind.mkdir(mode=0o700,parents=True,exist_ok=False);pairs=list(zip(arms,bs));secrets.SystemRandom().shuffle(pairs);mapping={};h={}
 for label,(arm,b) in zip(('U','V'),pairs):
  p=blind/(label+'.md');p.write_bytes(b);p.chmod(0o600);mapping[label]=arm;h[label+'.md']=sha(b)
 for p,x in ((blind/'HASHES.json',h),(root/'sealed'/(c+'.json'),mapping)):
  p.write_text(json.dumps(x,indent=2)+'\n');p.chmod(0o600)
 print(json.dumps({'blind_packet':str(blind),'hashes':h}))
if __name__=='__main__':main()

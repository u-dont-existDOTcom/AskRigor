#!/usr/bin/env python3
"""Paired real-run comparison and anonymous blind packet. No grade/key access."""
import argparse,hashlib,json,pathlib,secrets
from qualifier import final_check, hits, apply
P=pathlib.Path
def sha(b):return hashlib.sha256(b).hexdigest()
def read(p):return json.loads(p.read_text())
def menu(root,frozen,c):
 x=read(root/'menu.json');a=x['args'].get('later_inputs',x['args'])['researchMenu'];r=x['result'].get('structuredContent',x['result'])['researchMenu'];ex={**{k:frozen[k] for k in ('person_reason','steering_choice','person_go_ahead') if k in frozen},**frozen[c]}
 # Actual accepted sessions carry distinct plain-answer planner receipts. A
 # menu may omit the provisional text only when the exact registered text is
 # independently proven and the returned menu binds to that plain answer.
 assert set(a)-set(ex)<={'plain_answer_receipt'},'unexpected menu input field'
 def norm_tasks(tasks):
  out=[]
  for t in tasks:
   assert set(t)-{'n','person_asked'}=={'task','kind','could_change','minutes'},'unexpected task detail'
   assert t.get('person_asked',True) is True,'unexpected person_asked transport flag'
   out.append({k:t[k] for k in ('task','kind','could_change','minutes')})
  return out
 mismatch=[k for k,v in ex.items() if (norm_tasks(a[k])!=norm_tasks(v) if k=='tasks' else a.get(k)!=v and not (k=='provisional_answer' and k not in a))];assert not mismatch,('actual input not identical frozen choices',mismatch)
 assert norm_tasks(r['tasks'])==norm_tasks(ex['tasks']),'accepted ordered tasks differ from frozen'
 assert r['went_ahead']=='all' and r['next']=='go_on' and r.get('target_matches_plain_answer') is True and [t['n'] for t in r['tasks']]==[1,2,3,4,5]
 ts=[json.loads(l) for l in (root/'trace.jsonl').read_text().splitlines()];mi=next(i for i,t in enumerate(ts) if (root/t['file']).read_bytes()==(root/'menu.json').read_bytes());prior=ts[:mi]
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

def verify_treatment(baseline,treatment,b,ts,s):
 import tempfile
 from qualifier import sha as qsha,source_blocks
 q=read(treatment/'summary.json');st=read(treatment/'start.json');h=read(treatment/'hits.json');repair=read(treatment/'repair.json')
 assert sha(b)==q['baseline_draft_sha256']==st['baseline_draft_sha256']==h['baseline_draft_sha256']==repair['baseline_draft_sha256']
 assert sha((baseline/'finalizer.json').read_bytes())==st['baseline_finalizer_sha256']
 assert st['start_ns']>=s['end_ns'];assert st['start_ns']<=h['located_ns']<=repair['applied_ns']<=q['verifier_end_ns']
 assert q['verifier_start_ns']==st['start_ns'] and abs(q['verifier_elapsed_s']-(q['verifier_end_ns']-q['verifier_start_ns'])/1e9)<.01
 assert abs(q['baseline_elapsed_s']-s['elapsed_s'])<.01 and abs(q['treatment_effective_elapsed_s']-(s['elapsed_s']+q['verifier_elapsed_s']))<.01
 ps=[p['probe'] for p in h['probes']];assert len(ps)==q['probe_count']<=3
 recomputed,n=hits(baseline,ps);assert recomputed==h['probes'] and n==h['indexed_windows']
 # Reproduce local patch in a temporary directory; no new source search or output modification.
 with tempfile.TemporaryDirectory() as d:
  p=P(d)
  for f in ('start.json','hits.json'):(p/f).write_bytes((treatment/f).read_bytes())
  a=apply(baseline,p,repair['assessment']);assert a['candidate_sha256']==repair['candidate_sha256'] and a['patch_count']==q['patch_count']==repair['patch_count']
  assert (p/'candidate.md').read_bytes()==(treatment/'candidate.md').read_bytes()
 cand=(treatment/'candidate.md').read_bytes();tb=(treatment/'passing-draft.md').read_bytes();assert sha(tb)==q['treatment_draft_sha256']
 if q['patch_count']:
  v=[json.loads(l)for l in (treatment/'trace.jsonl').read_text().splitlines()]
  assert len(v)==q['finalizer_calls']==1 and v[0]['kind']=='finalizer' and v[0]['phase']=='finish'
  assert repair['applied_ns']<=v[0]['start_ns']<=v[0]['end_ns']<=q['verifier_end_ns']
  p=treatment/v[0]['file'];assert sha(p.read_bytes())==v[0]['sha256'] and p.read_bytes()==(treatment/'finalizer.json').read_bytes()
  f=read(baseline/'finalizer.json');a=f['args'];t=read(treatment/'finalizer.json');a2=t['args'];returned=(f['result'].get('structuredContent') or f['result']).get('round_token');assert a2.get('round_token')==(returned or a.get('round_token'))
  assert {k:v for k,v in a.items() if k not in ('answer_draft','round_token')}=={k:v for k,v in a2.items() if k not in ('answer_draft','round_token')} and a2['answer_draft'].encode()==cand
  if q['status']=='rechecked':assert final_check(treatment)[0]==tb==cand
  elif q['status']=='recheck_failed_baseline_fallback':
   assert tb==b; r=t['result'].get('structuredContent') or t['result'];assert not (r.get('status') in ('ready','ready_with_limits') and r.get('answer_checked') and not r.get('next_steps') and r.get('checked_answer','').encode()==cand)
  else:raise AssertionError('unexpected status')
 else:assert q['status']=='unchanged_baseline_check_reused' and q['finalizer_calls']==0 and tb==b==cand and not (treatment/'trace.jsonl').exists()
 return tb,q
def main():
 ap=argparse.ArgumentParser();ap.add_argument('root',type=P);ap.add_argument('case');a=ap.parse_args();r=a.root;c=a.case;f=r/'frozen/menus.json';m=read(f);base=r/'raw'/c/'baseline';tr=r/'raw'/c/'qualifier';mm=menu(base,m,c);b,ts,s,_=check(base,m[c]['research_target']);tb,q=verify_treatment(base,tr,b,ts,s)
 print(json.dumps({'case':c,'same_initial_research_and_first_draft':True,'actual_menu_verified':True,'exact_checked_answers':True,'baseline_sha256':sha(b),'qualifier_sha256':sha(tb),'baseline_elapsed_s':s['elapsed_s'],'qualifier_elapsed_s':q['verifier_elapsed_s'],'treatment_effective_elapsed_s':q['treatment_effective_elapsed_s'],'probe_count':q['probe_count'],'patch_count':q['patch_count'],'status':q['status']}))
 blind=r/'blind'/c;blind.mkdir(mode=0o700,parents=True,exist_ok=False);pairs=[('baseline',b),('qualifier',tb)];secrets.SystemRandom().shuffle(pairs);mapping={};h={}
 for label,(arm,b) in zip(('U','V'),pairs):
  p=blind/(label+'.md');p.write_bytes(b);p.chmod(0o600);mapping[label]=arm;h[label+'.md']=sha(b)
 for p,x in ((blind/'HASHES.json',h),(r/'sealed'/(c+'.json'),mapping)):
  p.write_text(json.dumps(x,indent=2)+'\n');p.chmod(0o600)
 print(json.dumps({'blind_packet':str(blind),'hashes':h}))
if __name__=='__main__':main()

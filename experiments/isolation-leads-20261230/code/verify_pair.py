#!/usr/bin/env python3
"""Verify live pairs, exact menu and passing drafts, then blind answers."""
import argparse,hashlib,json,pathlib,secrets
from selective import verify as verify_retention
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
   extra=set(t)-{'n','person_asked','task','kind','could_change','minutes'}
   # F3 ordinary input also carried a source-count hint on the last two-paper
   # method-audit task. The accepted menu drops it; the exact task names two
   # papers. Permit only this observed, scope-consistent transport metadata.
   assert not extra or (extra=={'sources'} and type(t['sources']) is int and t['sources']>0),'unexpected task detail'
   assert {'task','kind','could_change','minutes'}<=set(t),'missing task detail'
   assert t.get('person_asked',True) is True,'unexpected person_asked transport flag'
   z={k:t[k] for k in ('task','kind','could_change','minutes')}
   # F1 frozen author used invalid 'search'; the actual connector rejected it.
   # Only the frozen enum spelling is normalized, not scope/choice.
   if z['kind']=='search' and any(q['task']==z['task'] and q['kind']=='search' for q in ex['tasks']):z['kind']='study_search'
   out.append(z)
  return out
 mismatch=[k for k,v in ex.items() if (norm_tasks(a[k])!=norm_tasks(v) if k=='tasks' else a.get(k)!=v and not (k=='provisional_answer' and k not in a))];assert not mismatch,('actual input not identical frozen choices',mismatch)
 assert norm_tasks(r['tasks'])==norm_tasks(ex['tasks']),'accepted ordered tasks differ from frozen'
 assert r['went_ahead']=='all' and r['next']=='go_on' and r.get('target_matches_plain_answer') is True and [t['n'] for t in r['tasks']]==[1,2,3,4,5]
 ts=[json.loads(l) for l in (root/'trace.jsonl').read_text().splitlines()];mi=next(i for i,t in enumerate(ts) if (root/t['file']).read_bytes()==(root/'menu.json').read_bytes());prior=ts[:mi]
 reg=[read(root/t['file']) for t in prior if t['kind']=='workflow' and (root/t['file']).suffix=='.json']
 registrations=[z['args']['plainAnswer'] for z in reg if z.get('args',{}).get('action')=='register_plain_answer' and z.get('result',{}).get('structuredContent',{}).get('ok')]
 assert any(z.get('researchTarget')==ex['research_target'] and z.get('text')==ex['provisional_answer'] for z in registrations),'exact plain answer not registered'
 receipt=a.get('plain_answer_receipt');assert isinstance(receipt,str) and receipt and any(receipt in (root/t['file']).read_text() for t in prior if t['kind']=='workflow'),'menu receipt not found in earlier actual workflow packets'
 norm={k:ex[k] for k in ex};return norm,[{k:t.get(k) for k in ('n','task','kind','could_change','minutes')} for t in r['tasks']],{'provisional_answer_field_present':'provisional_answer' in a,'own_receipt_bound':True,'transport_search_enum_normalized':any(q['kind']=='search' for q in ex['tasks']),'source_count_hints_input':[{'task_index':i+1,'sources':t['sources']} for i,t in enumerate(a['tasks']) if 'sources' in t]}
def missing_trace(root,s,ts):
 p=root/'trace_missing.json'
 if not p.exists():return []
 x=read(p);rows=x if isinstance(x,list) else x.get('missing',x.get('packets',[]))
 assert isinstance(rows,list) and rows
 used={t['file'] for t in ts}
 for t in rows:
  f=(root/t['file']).resolve()
  assert root.resolve() in f.parents and f.is_file() and t['file'] not in used
  used.add(t['file'])
  assert sha(f.read_bytes())==t['sha256'],'untraced raw packet changed'
  start=t.get('start_ns')
  assert start is None or s['start_ns']<=start<=s['end_ns']
  assert t.get('reason')
 return rows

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
 missing=missing_trace(root,s,ts)
 assert all(t.get('kind') != 'finalizer' for t in missing),'untraced finalizer'

 return b,ts,s,r

def main():
 ap=argparse.ArgumentParser();ap.add_argument('root',type=P);ap.add_argument('case');a=ap.parse_args();root=a.root;c=a.case;f=root/'frozen'/f'{c}-menu.json';m={c:read(f)}
 arms=('ordinary','retention');rr=[root/'raw'/c/x for x in arms]
 menus=[menu(d,m,c) for d in rr];assert menus[0][:2]==menus[1][:2],'accepted menu differs'
 data=[check(d,m[c]['research_target']) for d in rr];bs=[d[0] for d in data]
 s=verify_retention(rr[1]);assert not (rr[0]/'findings.jsonl').exists() and not (rr[0]/'retained-notes.md').exists()
 out={'case':c,'exact_same_menu':True,'menu_sha256':sha(f.read_bytes()),'menu_transport':[m[2] for m in menus],'exact_checked_drafts':True,'retention_verification':s,'arms':{}}
 for arm,root_dir,(b,ts,sumr,final) in zip(arms,rr,data):
  kinds={k:sum((t['end_ns']-t['start_ns'])/1e9 for t in ts if t['kind']==k) for k in ('workflow','search','read','finalizer')}
  out['arms'][arm]={'draft_sha256':sha(b),'elapsed_s':sumr['elapsed_s'],'trace_packets':len(ts),'untraced_actual_packets':missing_trace(root_dir,sumr,ts),'call_time_s':kinds,'non_call_time_s':sumr['elapsed_s']-sum(kinds.values()),'call_count':{k:sum(t['kind']==k for t in ts) for k in kinds},'final_status':final['status'],'source_ids':sumr.get('source_ids',[]),'summary_sha256':sha((root_dir/'summary.json').read_bytes())}
 output=root/'sealed'/f'{c}-verification.json';output.write_text(json.dumps(out,indent=2)+'\n');output.chmod(0o600)
 blind=root/'blind'/c;blind.mkdir(mode=0o700,parents=True,exist_ok=False);pairs=list(zip(arms,bs));secrets.SystemRandom().shuffle(pairs);mapping={};h={}
 for label,(arm,b) in zip(('U','V'),pairs):
  p=blind/(label+'.md');p.write_bytes(b);p.chmod(0o600);mapping[label]=arm;h[label+'.md']=sha(b)
 for p,x in ((blind/'HASHES.json',h),(root/'sealed'/(c+'.json'),mapping)):
  p.write_text(json.dumps(x,indent=2)+'\n');p.chmod(0o600)
 print(json.dumps({'verification':out,'blind_hashes':h},ensure_ascii=False,indent=2))
if __name__=='__main__':main()

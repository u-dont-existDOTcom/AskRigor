#!/usr/bin/env python3
"""Experimental question-centered evidence matrix, not production protocol.

Semantic judgments are supplied by the reader; code verifies scope, provenance,
chronology, disposition and exact draft bytes. It does not prove semantic truth.
"""
import argparse, hashlib, json, pathlib, time
P=pathlib.Path
STATUSES={'present','partial','missing','conflicting','access_limited'}
DEPTH={'full_text','partial_text','abstract','metadata','audit','screened','visual'}
def sha(b): return hashlib.sha256(b).hexdigest()
def load(p): return json.loads(P(p).read_text())
def save(p,x):
 p=P(p);p.write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n');p.chmod(0o600)
def clock(): return time.monotonic_ns()
def strings(v):
 if isinstance(v,str):
  yield v
  try: obj=json.loads(v)
  except (ValueError,TypeError): return
  if isinstance(obj,(dict,list)): yield from strings(obj)
 elif isinstance(v,dict):
  for x in v.values(): yield from strings(x)
 elif isinstance(v,list):
  for x in v: yield from strings(x)
def exact(q,v): return isinstance(q,str) and bool(q.strip()) and any(q in s for s in strings(v))
def nonempty(v): return isinstance(v,str) and bool(v.strip())
def packet(root,f):
 p=(root/f).resolve();assert root.resolve() in p.parents and p.is_file(),f
 return p
def trace(root):return [json.loads(l) for l in (root/'trace.jsonl').read_text().splitlines()] if (root/'trace.jsonl').exists() else []
def init(root,case,target,menu,plan):
 root=P(root);assert not (root/'matrix.json').exists()
 assert not any(t['kind']=='read' for t in trace(root)), 'plan must precede source reading'
 assert isinstance(plan,list) and plan
 slots={}
 for s in plan:
  assert set(s)=={'id','question','scope','components'} and all(nonempty(s[k]) for k in ('id','question','scope'))
  assert s['id'] not in slots and isinstance(s['components'],list) and s['components']
  assert len(set(s['components']))==len(s['components']) and all(nonempty(c) for c in s['components'])
  slots[s['id']]=s
 x={'case':case,'target':target,'menu_sha256':sha(P(menu).read_bytes()),'planned_ns':clock(),'slots':slots,'events':[]}
 save(root/'matrix.json',x);return x
def state(root):
 x=load(root/'matrix.json');entries={};files={};gate=None;coverage=[]
 for e in x['events']:
  v=e['payload']
  if e['kind']=='capture':
   for rec in v['records']:
    files[rec['file']]=rec
    for ev in rec['entries']:entries[ev['id']]=ev
  elif e['kind']=='gate':gate=v
  elif e['kind']=='coverage':coverage.append(v)
 return x,entries,files,gate,coverage
def append(root,x,kind,payload):
 x['events'].append({'kind':kind,'monotonic_ns':clock(),'payload':payload});save(root/'matrix.json',x)
def capture(root,v):
 root=P(root);x,entries,files,gate,_=state(root);ts={t['file']:t for t in trace(root)}
 assert v['phase'] in ('initial','target') and bool(gate)==(v['phase']=='target')
 allowed={g['id'] for g in (gate or {}).get('gaps',[]) if g['action']=='target'}
 assert v.get('gap_id') in allowed if gate else v.get('gap_id') is None
 assert v['records'];units=set()
 for r in v['records']:
  f=r['file'];assert f not in files and f in ts and ts[f]['kind']=='read' and ts[f]['phase']==v['phase']
  p=packet(root,f); assert sha(p.read_bytes())==ts[f]['sha256'];r['sha256']=ts[f]['sha256'];units.add(ts[f]['unit'])
  assert r['depth'] in DEPTH and nonempty(r['source']) and nonempty(r['note'])
  q=load(p)['result']; files[f]=r
  for z in r['entries']:
   assert z['id'] not in entries and z['slot'] in x['slots']
   assert z['component'] in x['slots'][z['slot']]['components']
   assert z['role'] in ('estimate','exception','alternative','bias','limitation','context')
   assert all(nonempty(z[k]) for k in ('id','finding','scope','location'))
   assert exact(z['quote'],q),'quote must be literal source result'
   entries[z['id']]=z
 assert len(units)==1,'capture one logical source at a time'
 append(root,x,'capture',v)
def clinical_cells(x):return {(s,c) for s,v in x['slots'].items() for c in v['components']}
def assess(x,entries,reports,with_draft=None):
 seen=set()
 for r in reports:
  key=(r['slot'],r['component']);assert key in clinical_cells(x) and key not in seen;seen.add(key)
  assert r['status'] in STATUSES and nonempty(r['reason'])
  ids=r['evidence_ids'];assert len(ids)==len(set(ids))
  assert all(i in entries and (entries[i]['slot'],entries[i]['component'])==key for i in ids)
  if r['status']=='present':assert ids,'inventory alone cannot mark component present'
  if r['status']=='conflicting':assert len(ids)>=2 or nonempty(r.get('conflict_note')),'identify conflicting evidence'
  if with_draft is not None and r['status'] in ('present','partial','conflicting'):
   assert nonempty(r.get('draft_quote')) and r['draft_quote'] in with_draft,'draft quote missing'
 assert seen==clinical_cells(x),'every question component must have a disposition'
def gate(root,v):
 root=P(root);x,entries,files,g,_=state(root);assert g is None
 assert {t['file'] for t in trace(root) if t['kind']=='read'}==set(files),'read inventory incomplete'
 assess(x,entries,v['cells']);assert nonempty(v['contrast_check']), 'state the source-level contrast/exception check'
 gaps=v['gaps'];assert len({g['id'] for g in gaps})==len(gaps)
 assert sum(g['action']=='target' for g in gaps)<=2
 for g in gaps:
  assert (g['slot'],g['component']) in clinical_cells(x)
  assert all(nonempty(g[k]) for k in ('id','missing','decision_if','reason'))
  assert g['action'] in ('retain_existing','target','report_unresolved')
  if g['action']=='target':assert nonempty(g.get('lookup')) and g.get('impact')=='decision'
  if g['action']=='retain_existing':assert g.get('evidence_ids') and all(i in entries and (entries[i]['slot'],entries[i]['component'])==(g['slot'],g['component']) for i in g['evidence_ids'])
 append(root,x,'gate',v)
def coverage(root,v,draft):
 root=P(root);x,entries,files,g,_=state(root);assert g
 draft=packet(root,draft);b=draft.read_bytes();assess(x,entries,v,b.decode())
 assert {t['file'] for t in trace(root) if t['kind']=='read'}==set(files)
 append(root,x,'coverage',{'cells':v,'draft':str(draft.relative_to(root.resolve())),'draft_sha256':sha(b)})
def verify(root):
 root=P(root);x,entries,files,g,cv=state(root);ts=trace(root);by={t['file']:t for t in ts}
 assert len({t['file'] for t in ts})==len(ts)
 assert all(x['planned_ns']<=t['start_ns'] for t in ts if t['kind']=='read')
 assert set(files)=={t['file'] for t in ts if t['kind']=='read'}
 ge=[e for e in x['events'] if e['kind']=='gate'];assert len(ge)==1 and cv
 for e in x['events']:
  if e['kind']=='capture':
   for r in e['payload']['records']:
    t=by[r['file']];p=packet(root,r['file']);assert sha(p.read_bytes())==t['sha256']==r['sha256']
    assert t['end_ns']<=e['monotonic_ns'] and t['phase']==e['payload']['phase']
    for z in r['entries']:assert exact(z['quote'],load(p)['result'])
    later=[k['start_ns'] for k in ts if k['start_ns']>=t['end_ns'] and k['kind'] in ('read','search') and k['unit']!=t['unit']]
    if later:assert e['monotonic_ns']<=min(later),'capture after moving source'
  elif e['kind']=='coverage':
   v=e['payload'];p=packet(root,v['draft']);assert sha(p.read_bytes())==v['draft_sha256']
 gn=ge[0]['monotonic_ns']
 assert all(t['end_ns']<=gn for t in ts if t['phase']=='initial' and t['kind'] in ('search','read'))
 assert all(t['start_ns']>=gn for t in ts if t['phase']=='target')
 finals=[t for t in ts if t['kind']=='finalizer']
 if finals:
  assert [e for e in x['events'] if e['kind']=='coverage'][-1]['monotonic_ns']<=finals[-1]['start_ns']
  assert sha((root/'passing-draft.md').read_bytes())==cv[-1]['draft_sha256']
 return {'slots':len(x['slots']),'components':len(clinical_cells(x)),'entries':len(entries),'read_packets':len(files),'target_intents':sum(k['action']=='target' for k in g['gaps']),'retain_existing':sum(k['action']=='retain_existing' for k in g['gaps']),'coverage_status':{s:sum(r['status']==s for r in cv[-1]['cells']) for s in sorted(STATUSES)},'verified':True}
def main():
 p=argparse.ArgumentParser();p.add_argument('command',choices=['init','capture','gate','coverage','verify']);p.add_argument('root',type=P);p.add_argument('args',nargs='*');a=p.parse_args()
 if a.command=='init':
  case,target,menu,plan=a.args;init(a.root,case,target,menu,load(plan))
 elif a.command=='capture':capture(a.root,load(a.args[0]))
 elif a.command=='gate':gate(a.root,load(a.args[0]))
 elif a.command=='coverage':coverage(a.root,load(a.args[0]),a.args[1])
 else:print(json.dumps(verify(a.root)))
if __name__=='__main__':main()

#!/usr/bin/env python3
"""Bounded source-to-answer qualifier probe. Experimental, not a production protocol.
Deterministic local retrieval/provenance/edit limits; semantic judgments remain human/model.
"""
import argparse,collections,hashlib,json,math,pathlib,re,time,unicodedata
P=pathlib.Path
MAX_PROBES=3;HITS_PER_PROBE=3;WINDOW=1250;OVERLAP=220
STOP=set('the a an and or of to in for with is was were by from at it this that as be on are which what how their they than not'.split())
def sha(b):return hashlib.sha256(b).hexdigest()
def read(p):return json.loads(P(p).read_text())
def save(p,x):
 p=P(p);p.write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n');p.chmod(0o600)
def stamp():return time.monotonic_ns()
def resolve(root,file):
 p=(root/file).resolve();assert root.resolve() in p.parents and p.is_file(),file;return p
def trace(root):
 return [json.loads(l) for l in (root/'trace.jsonl').read_text().splitlines()]
def safe_json(obj):
 if isinstance(obj,str):
  try:return json.loads(obj)
  except (ValueError,TypeError):return None
 return obj
def final_check(root):
 f=read(root/'finalizer.json');r=f['result'].get('structuredContent') or f['result'];a=f['args']
 b=(root/'passing-draft.md').read_bytes()
 assert r['status'] in ('ready','ready_with_limits') and r['answer_checked'] and not r['next_steps']
 assert a['answer_draft'].encode()==b==r['checked_answer'].encode(),'not identical official checked draft'
 return b,f
def source_blocks(root):
 """Only actual traced primary full/partial text packets; no audit/ledger summaries.
 External fallback is accepted only from explicitly traced external read units
 with evidence-bearing content, not search discovery, metadata or audit packets.
 """
 for t in trace(root):
  if t['kind']!='read':continue
  p=resolve(root,t['file']);b=p.read_bytes();assert sha(b)==t['sha256'],'source packet altered'
  data=read(p);r=data.get('result',{});s=r.get('structuredContent') if isinstance(r,dict) else None
  if not isinstance(s,dict):s=safe_json(s)
  # Some connectors return textual JSON within the content envelope.
  if not isinstance(s,dict):
   for c in r.get('content',[]) if isinstance(r,dict) else []:
    v=safe_json(c.get('text')) if isinstance(c,dict) else None
    if isinstance(v,dict) and 'blocks' in v:s=v;break
  if isinstance(s,dict) and isinstance(s.get('blocks'),list) and s.get('status') in ('full_text_available','partial_text_available','full_text_partial','partial_full_text','full_text'):
   for i,bl in enumerate(s['blocks']):
    txt=bl.get('text') if isinstance(bl,dict) else None
    if isinstance(txt,str) and txt.strip():
     yield {'packet':t['file'],'packet_sha256':t['sha256'],'block':str(bl.get('block_id',i)),'block_index':i,'source':str(s.get('requested_doi') or s.get('requested_pmcid') or t['unit']),'unit':t['unit'],'location':str(bl.get('section_path') or bl.get('page_number') or i),'text':txt,'depth':s.get('status')}
  elif t['unit'].startswith('external:') and 'audit' not in t['file'].lower():
   # Only exact public direct-source text recorded by researcher with this explicit unit;
   # this does not prove it is full text. No result search snippets, no audit receipts.
   for i,c in enumerate(r.get('content',[]) if isinstance(r,dict) else []):
    txt=c.get('text','') if isinstance(c,dict) else ''
    if isinstance(txt,str) and len(txt)>100:
     yield {'packet':t['file'],'packet_sha256':t['sha256'],'block':f'external-{i}','block_index':i,'source':t['unit'],'unit':t['unit'],'location':f'external returned text {i}','text':txt,'depth':'external_passage_unverified'}
def tokens(s):
 s=unicodedata.normalize('NFKC',s).lower();s=re.sub(r'(?<=\w)-\s*\n\s*(?=\w)','',s)
 return [x for x in re.findall(r"[\w]+(?:\.\d+)?",s) if x not in STOP and len(x)>1]
def windows(bl):
 text=bl['text'];start=0
 while start<len(text):
  end=min(len(text),start+WINDOW)
  if end<len(text):
   cut=text.rfind(' ',start+WINDOW-150,end)
   if cut>start:end=cut
  yield {**{k:v for k,v in bl.items() if k!='text'},'start':start,'end':end,'passage':text[start:end]}
  if end==len(text):break
  start=max(start+1,end-OVERLAP)
def hits(root,queries):
 all_windows=[w for b in source_blocks(root) for w in windows(b)]
 tf=[collections.Counter(tokens(w['passage'])) for w in all_windows]
 lengths=[sum(d.values()) for d in tf];avg=sum(lengths)/max(1,len(lengths)) or 1
 n=len(tf);df=collections.Counter(k for d in tf for k in d)
 out=[]
 for q in queries:
  qterms=set(tokens(q['query']));scored=[]
  for w,d,nt in zip(all_windows,tf,lengths):
   # Optional source filter restricts plainly named DOI/source or read unit, not semantics.
   filt=str(q.get('source_filter','')).lower()
   if filt and filt not in (w['source']+' '+w['unit']).lower():continue
   score=sum(math.log(1+(n-df[k]+.5)/(df[k]+.5))*(d[k]*2.2/(d[k]+1.2*(.25+.75*nt/avg))) for k in qterms if k in d)
   if score>0:scored.append((score,w))
  scored.sort(key=lambda a:-a[0]);selected=[]
  for score,w in scored:
   # No overlapping window duplication from same block.
   if any(w['packet']==h['packet'] and w['block']==h['block'] and min(w['end'],h['end'])>max(w['start'],h['start']) for h in selected):continue
   h={**w,'score':round(score,5),'hit_id':f"{q['id']}.{len(selected)+1}",'passage_sha256':sha(w['passage'].encode())}
   selected.append(h)
   if len(selected)>=HITS_PER_PROBE:break
  out.append({'probe':q,'hits':selected})
 return out,len(all_windows)
def start(base,out,target):
 base=P(base);out=P(out);ns=stamp();out.mkdir(mode=0o700,parents=True,exist_ok=True);assert not (out/'start.json').exists()
 b,f=final_check(base);assert f['args']['research_target']==target
 s=read(base/'summary.json')
 save(out/'start.json',{'start_ns':ns,'baseline_path':str(base.resolve()),'baseline_draft_sha256':sha(b),'baseline_finalizer_sha256':sha((base/'finalizer.json').read_bytes()),'baseline_elapsed_s':s['elapsed_s'],'target':target})
 return ns
def locate(base,out,qs):
 base=P(base);out=P(out);state=read(out/'start.json');b=(base/'passing-draft.md').read_text();assert sha(b.encode())==state['baseline_draft_sha256']
 assert not (out/'hits.json').exists(),'one batch only'
 assert isinstance(qs,list) and len(qs)<=MAX_PROBES
 assert len({q['id'] for q in qs})==len(qs)
 for q in qs:
  assert q['anchor_in'] in ('question','draft') and q['anchor'] in (state['target'] if q['anchor_in']=='question' else b) and q['anchor'].strip()
  assert q['risk'] in ('significance','comparison','scope','exception','analysis','contradiction','uncertainty')
  assert isinstance(q['query'],str) and q['query'].strip() and len(q['query'])<=260 and q['reason'].strip()
 h,n=hits(base,qs);x={'baseline_draft_sha256':state['baseline_draft_sha256'],'located_ns':stamp(),'indexed_windows':n,'probes':h};save(out/'hits.json',x);return x
def apply(base,out,assessment):
 base=P(base);out=P(out);state=read(out/'start.json');hh=read(out/'hits.json');b=(base/'passing-draft.md').read_bytes();assert sha(b)==state['baseline_draft_sha256'];text=b.decode()
 assert not (out/'candidate.md').exists()
 ids={p['probe']['id']:p for p in hh['probes']};assert set(assessment)==set(ids)
 patches=[]; used=[]
 blocks={(bl['packet'],bl['block']):bl for bl in source_blocks(base)}
 for ident,assess in assessment.items():
  assert assess['status'] in ('unchanged','repair','unresolved') and assess['reason'].strip()
  if assess['status']!='repair':
   assert not assess.get('patch'),'only supported material repairs';
   continue
  a=assess['patch'];h=next(h for h in ids[ident]['hits'] if h['hit_id']==a['hit_id'])
  assert h['passage_sha256']==sha(h['passage'].encode())
  block=blocks[(h['packet'],h['block'])];assert block['packet_sha256']==h['packet_sha256'] and block['text'][h['start']:h['end']]==h['passage'],'invalid source span'
  assert a['quote'].strip() and a['quote'] in h['passage'],'quote not actual retrieved source'
  old,new=a['old'],a['new'];assert old and new and old!=new and text.count(old)==1,'one exact local anchor'
  assert len(old)<=1000 and abs(len(new)-len(old))<=700 and len(new)<=1700,'local patch only'
  i=text.index(old);j=i+len(old);assert all(j<=s or i>=e for s,e in used),'overlapping patches'
  used.append((i,j));patches.append((i,j,new,ident))
 for i,j,new,_ in sorted(patches,reverse=True):text=text[:i]+new+text[j:]
 candidate=out/'candidate.md';candidate.write_bytes(text.encode());candidate.chmod(0o600)
 x={'assessment':assessment,'patch_count':len(patches),'baseline_draft_sha256':sha(b),'candidate_sha256':sha(candidate.read_bytes()),'applied_ns':stamp()}
 save(out/'repair.json',x);return x
def finish(base,out,fallback=False):
 base=P(base);out=P(out);s=read(out/'start.json');repair=read(out/'repair.json');c=(out/'candidate.md').read_bytes();assert sha(c)==repair['candidate_sha256']
 b,f=final_check(base);assert sha(b)==s['baseline_draft_sha256'];assert sha((base/'finalizer.json').read_bytes())==s['baseline_finalizer_sha256']
 if repair['patch_count']:
  if fallback:
   f2=read(out/'finalizer.json');rr=f2['result'].get('structuredContent') or f2['result']
   assert not (rr.get('status') in ('ready','ready_with_limits') and rr.get('answer_checked') and not rr.get('next_steps') and rr.get('checked_answer','').encode()==c),'cannot fallback a valid exact check'
   assert f2['args']['answer_draft'].encode()==c
  else:
   c2,f2=final_check(out);assert c==c2,'officially checked draft differs from exact local repair'
  a=f['args'];a2=f2['args'];returned=(f['result'].get('structuredContent') or f['result']).get('round_token')
  assert a2.get('round_token')==(returned or a.get('round_token')),'official continuation token mismatch'
  assert {k:v for k,v in a.items() if k not in ('answer_draft','round_token')}=={k:v for k,v in a2.items() if k not in ('answer_draft','round_token')},'research/finalizer arguments must be identical apart from draft and required continuation token'
  assert (out/'trace.jsonl').is_file()
  ts=trace(out);assert ts and all(t['kind']=='finalizer' for t in ts),'no fresh research'
  for t in ts:assert sha(resolve(out,t['file']).read_bytes())==t['sha256'] and t['start_ns']>=repair['applied_ns']
  assert (out/ts[-1]['file']).read_bytes()==(out/'finalizer.json').read_bytes()
  finals=len(ts);passed='rechecked'
  if fallback:
   (out/'passing-draft.md').write_bytes(b);(out/'passing-draft.md').chmod(0o600);c=b;passed='recheck_failed_baseline_fallback'
 else:
  assert c==b and not (out/'trace.jsonl').exists()
  (out/'passing-draft.md').write_bytes(b);(out/'passing-draft.md').chmod(0o600);finals=0;passed='unchanged_baseline_check_reused'
 end=stamp();x={'baseline_elapsed_s':s['baseline_elapsed_s'],'verifier_start_ns':s['start_ns'],'verifier_end_ns':end,'verifier_elapsed_s':(end-s['start_ns'])/1e9,'treatment_effective_elapsed_s':s['baseline_elapsed_s']+(end-s['start_ns'])/1e9,'patch_count':repair['patch_count'],'finalizer_calls':finals,'status':passed,'baseline_draft_sha256':sha(b),'treatment_draft_sha256':sha(c),'probe_count':len(read(out/'hits.json')['probes'])}
 save(out/'summary.json',x);return x
def main():
 p=argparse.ArgumentParser();p.add_argument('command',choices=['start','locate','apply','finish','fallback']);p.add_argument('base',type=P);p.add_argument('out',type=P);p.add_argument('input',nargs='?');a=p.parse_args()
 if a.command=='start':x=start(a.base,a.out,a.input)
 elif a.command=='locate':x=locate(a.base,a.out,read(a.input))
 elif a.command=='apply':x=apply(a.base,a.out,read(a.input))
 else:x=finish(a.base,a.out,a.command=='fallback')
 print(json.dumps(x,ensure_ascii=False,indent=2))
if __name__=='__main__':main()

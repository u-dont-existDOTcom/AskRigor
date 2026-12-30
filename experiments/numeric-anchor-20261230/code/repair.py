#!/usr/bin/env python3
"""Prepare a bounded numeric retrieval packet; apply exact local source-bound patches.
Archived candidates are NOT officially checked answers, no live-finalizer claims.
"""
import argparse,json,time
from pathlib import Path
from numeric_anchor import sha,load_blocks,MAX_ANCHORS

def save(p,x):
 p.write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n');p.chmod(0o600)
def prep(case,result,out):
 r=json.loads(result.read_text());draft=(case/'passing-draft.md').read_text();meta=json.loads((case/'metadata.json').read_text())
 assert sha(draft)==meta['baseline_draft_sha256']==r['draft_sha256']
 assert len(r['numeric']['rows'])<=MAX_ANCHORS
 blocks={(b['packet'],b['block']):b for b in load_blocks(case)}
 hits={};rows=[]
 for row in r['numeric']['rows']:
  a=row['anchor'];assert draft[a['start']:a['end']]==a['anchor']
  if not row['hits']:continue
  h=row['hits'][0];b=blocks[(h['packet'],h['block'])]
  assert sha(h['passage'])==h['passage_sha256'] and b['text'][h['start']:h['end']]==h['passage'] and b['packet_sha256']==h['packet_sha256']
  # Identical exact passages are displayed only once. Multiple claims may point to it.
  key=next((k for k,v in hits.items() if v['passage_sha256']==h['passage_sha256'] and v['packet']==h['packet']),h['hit_id'])
  if key not in hits:hits[key]=h
  rows.append({'anchor_id':a['id'],'anchor':a['anchor'],'hit_id':key})
 out.mkdir(parents=True,exist_ok=True,mode=0o700)
 save(out/'packet.json',{'case':meta['case'],'question':meta['research_target'],'baseline_draft_sha256':sha(draft),'retrieval_sha256':sha(result.read_bytes()),'rows':rows,'hits':hits})
 (out/'baseline.md').write_text(draft);(out/'baseline.md').chmod(0o600)
def start(out):
 assert not (out/'start.json').exists()
 save(out/'start.json',{'start_ns':time.monotonic_ns(),'packet_sha256':sha((out/'packet.json').read_bytes()),'base_sha256':sha((out/'baseline.md').read_bytes())})
def apply(out,assessment):
 t=time.monotonic_ns();start=json.loads((out/'start.json').read_text());p=json.loads((out/'packet.json').read_text());draft=(out/'baseline.md').read_text()
 assert start['packet_sha256']==sha((out/'packet.json').read_bytes()) and start['base_sha256']==sha(draft)==p['baseline_draft_sha256']
 assert not (out/'candidate.md').exists()
 a=json.loads(assessment.read_text());patches=a['patches'];assert isinstance(patches,list) and len(patches)<=3 and a['reason'].strip()
 seen=[]
 for patch in patches:
  hit=p['hits'][patch['hit_id']]
  assert patch['quote'].strip() and patch['quote'] in hit['passage'] and sha(hit['passage'])==hit['passage_sha256']
  assert patch['reason'].strip()
  old,new=patch['old'],patch['new']
  assert old and new and old!=new and draft.count(old)==1 and len(old)<=1000 and abs(len(new)-len(old))<=500
  i=draft.index(old);j=i+len(old);assert all(j<=x or i>=y for x,y,_ in seen)
  seen.append((i,j,new))
 for i,j,new in sorted(seen,reverse=True):draft=draft[:i]+new+draft[j:]
 (out/'candidate.md').write_text(draft);(out/'candidate.md').chmod(0o600)
 end=time.monotonic_ns()
 x={'patch_count':len(patches),'checker_elapsed_s':(end-start['start_ns'])/1e9,'apply_elapsed_s':(end-t)/1e9,'baseline_sha256':start['base_sha256'],'candidate_sha256':sha(draft),'assessment_sha256':sha(assessment.read_bytes()),'packet_sha256':start['packet_sha256'],'status':'offline_candidate_not_officially_rechecked' if patches else 'unchanged_exact_archived_baseline'}
 save(out/'summary.json',x);print(json.dumps(x))
def main():
 p=argparse.ArgumentParser();p.add_argument('command',choices=['prep','start','apply']);p.add_argument('args',nargs='+',type=Path);a=p.parse_args();{'prep':prep,'start':start,'apply':apply}[a.command](*a.args)
if __name__=='__main__':main()

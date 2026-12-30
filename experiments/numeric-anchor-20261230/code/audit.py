#!/usr/bin/env python3
"""Replay exact source/repair provenance and aggregate timing, without answer keys."""
import argparse, json, statistics, collections
from pathlib import Path
from numeric_anchor import sha,load_blocks,MAX_ANCHORS,TOP_K

def audit(root):
 root=Path(root);m=json.loads((root/'corpus/manifest.json').read_text());rows=[]
 for c in m['cases']:
  cid=c['case'];case=root/'corpus/cases'/cid;check=root/'checks'/cid;res=root/'results'/f'{cid}.json';r=json.loads(res.read_text());blocks=load_blocks(case)
  b=(case/'passing-draft.md').read_bytes();draft=b.decode();assert sha(b)==r['draft_sha256']==c['baseline_draft_sha256']
  by={(x['packet'],x['block'],x['block_index']):x for x in blocks}
  assert [x['anchor'] for x in r['lexical']['rows']]==[x['anchor'] for x in r['numeric']['rows']]
  assert len(r['numeric']['rows'])<=MAX_ANCHORS
  for mode in ['lexical','numeric']:
   for row in r[mode]['rows']:
    a=row['anchor'];assert draft[a['start']:a['end']]==a['anchor']
    assert len(row['hits'])<=TOP_K
    for h in row['hits']:
     block=by[(h['packet'],h['block'],h['block_index'])];assert h['packet_sha256']==block['packet_sha256'] and block['text'][h['start']:h['end']]==h['passage'] and sha(h['passage'])==h['passage_sha256']
  p=json.loads((check/'packet.json').read_text());assert p['retrieval_sha256']==sha(res.read_bytes()) and p['baseline_draft_sha256']==sha(b)
  hby={h['hit_id']:h for row in r['numeric']['rows'] for h in row['hits'][:1]}
  for h in p['hits'].values():assert h==hby[h['hit_id']]
  a=json.loads((check/'assessment.json').read_text());s=json.loads((check/'summary.json').read_text());cand=(check/'candidate.md').read_bytes()
  assert s['packet_sha256']==sha((check/'packet.json').read_bytes()) and s['assessment_sha256']==sha((check/'assessment.json').read_bytes())
  assert s['candidate_sha256']==sha(cand) and s['baseline_sha256']==sha(b) and s['patch_count']==len(a['patches'])<=3
  edits=[]
  for v in a['patches']:
   h=p['hits'][v['hit_id']];assert v['quote'] in h['passage'];old,new=v['old'],v['new'];assert draft.count(old)==1
   i=draft.index(old);j=i+len(old);assert all(j<=x or i>=y for x,y,_ in edits);edits.append((i,j,new))
  new=draft
  for i,j,repl in sorted(edits,reverse=True):new=new[:i]+repl+new[j:]
  assert new.encode()==cand
  meta=json.loads((case/'metadata.json').read_text());t=s['checker_elapsed_s'];retr=r['index_s']+r['numeric']['elapsed_s'];base=meta['baseline_elapsed_s']
  rows.append({'case':cid,'baseline_s':base,'lexical_retrieval_s':r['index_s']+r['lexical']['elapsed_s'],'numeric_retrieval_s':retr,'checker_elapsed_s':t,'known_added_s':t+retr,'estimated_lower_bound_s':base+t+retr,'patch_count':len(edits),'selected_anchors':r['selected_anchor_count'],'eligible_anchors':r['eligible_anchor_count'],'blocks':r['block_count'],'windows':r['window_count'],'top1_packet_passages':len(p['hits']),'candidate_status':s['status']})
 def mean(k):return statistics.mean(x[k] for x in rows)
 return {'rows':rows,'case_count':len(rows),'baseline_mean_s':mean('baseline_s'),'lexical_retrieval_mean_s':mean('lexical_retrieval_s'),'numeric_retrieval_mean_s':mean('numeric_retrieval_s'),'checker_mean_s':mean('checker_elapsed_s'),'mean_known_added_s':mean('known_added_s'),'mean_lower_bound_s':mean('estimated_lower_bound_s'),'known_added_percent':mean('known_added_s')/mean('baseline_s')*100,'patches':sum(x['patch_count'] for x in rows),'changed_cases':sum(x['patch_count']>0 for x in rows),'anchor_count':sum(x['selected_anchors'] for x in rows),'window_count':sum(x['windows'] for x in rows),'block_count':sum(x['blocks'] for x in rows)}
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=Path);p.add_argument('output',type=Path);a=p.parse_args();o=audit(a.root);a.output.write_text(json.dumps(o,indent=2)+'\n');print(json.dumps({k:v for k,v in o.items() if k!='rows'},indent=2))

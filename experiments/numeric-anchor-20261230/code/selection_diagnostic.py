#!/usr/bin/env python3
"""Post-hoc diagnostic, not prospective: remove selection cap, inspect fixed atom recall.
No key-derived queries; source span labels used ONLY to score automatic retrieval.
"""
import argparse,json,statistics,time
from pathlib import Path
from numeric_anchor import *
def recall(rows,target):
 match=[]
 for r in rows:
  for i,h in enumerate(r['hits'],1):
   for s in target['spans']:
    if (h['packet'],h['packet_sha256'],h['block'])!=(s['packet'],s['packet_sha256'],s['block']):continue
    if h['start']<=s['start'] and h['end']>=s['end'] and h['passage'][s['start']-h['start']:s['end']-h['start']]==s['quote']:match.append(i)
 return min(match,default=None)
def run(root):
 root=Path(root);g=json.loads((root/'corpus/private/ground_truth.json').read_text());frozen=json.loads((root/'corpus/private/recall.json').read_text());targets=g['targets'];out=[];tim=[]
 # No score labels used in choosing/ranking anchors.
 for c in g['baseline']:
  case=root/'corpus/cases'/c;t=time.perf_counter();idx=Index(load_blocks(case));d=(case/'passing-draft.md').read_text();a=list(clauses(d));build=time.perf_counter()-t;rows={}
  for mode in ('lexical','numeric'):
   t=time.perf_counter();rows[mode]=[{'anchor':x,'hits':idx.rank(x,mode=='numeric')} for x in a];tim.append({'case':c,'mode':mode,'elapsed_s':time.perf_counter()-t+build,'anchors':len(a)})
  for v in targets:
   if v['case']!=c:continue
   z={'id':v['id'],'locatable':v['source_located']}
   for mode in ('lexical','numeric'):z[mode]=recall(rows[mode],v)
   out.append(z)
 def counts(a):
  return {f'{m}_top{k}':sum(x[m] is not None and x[m]<=k for x in a) for m in ('lexical','numeric') for k in (1,3)}|{f'union_top{k}':sum(any(x[m] is not None and x[m]<=k for m in ('lexical','numeric')) for x in a) for k in (1,3)}
 orig=[{m:x[m]['best_rank'] for m in ('lexical','numeric')} for x in frozen['targets']]
 return {'status':'post_hoc_selection_diagnostic_only','locatable':sum(x['locatable'] for x in out),'frozen_selected_count':98,'unrestricted_anchor_count':sum(x['anchors'] for x in tim if x['mode']=='lexical'),'selected_recall':counts(orig),'unrestricted_recall':counts(out),'unrestricted_mean_s':{m:statistics.mean(x['elapsed_s'] for x in tim if x['mode']==m) for m in ('lexical','numeric')},'note':'Unrestricted ranking reuses frozen algorithm but every eligible draft clause (no cap/dedup across clauses); the oracle union doubles per-anchor hit budget, not a fair equal-budget superiority comparison. Not repair-grade or fresh.'}
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=Path);p.add_argument('output',type=Path);a=p.parse_args();r=run(a.root);a.output.write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r,indent=2))

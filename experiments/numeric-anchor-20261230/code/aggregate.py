#!/usr/bin/env python3
"""Unseal independently frozen blind assessments, verify counts and aggregate paired grades."""
import argparse, json, pathlib, statistics
from numeric_anchor import sha
def aggregate(root):
 root=pathlib.Path(root);m=json.loads((root/'corpus/manifest.json').read_text());tim=json.loads((root/'aggregate-timing.json').read_text());t={x['case']:x for x in tim['rows']};rr=[]
 for c in m['cases']:
  cid=c['case'];p=root/'blind'/cid;mp=json.loads((root/'sealed'/f'{cid}.json').read_text());g=json.loads((root/'grades'/f'{cid}.json').read_text())
  assert mp['case']==g['case']==cid
  for k,v in [('U_sha256','U.md'),('V_sha256','V.md'),('key_sha256','key.md')]:
   assert g[k]==mp[k]==sha((p/v).read_bytes()),(cid,k)
  assert sha((p/(mp['baseline_label']+'.md')).read_bytes())==c['baseline_draft_sha256']
  assert sha((p/(mp['candidate_label']+'.md')).read_bytes())==sha((root/'checks'/cid/'candidate.md').read_bytes())
  for label in ['U','V']:
   v=g[label];assert len(set(b['id'] for b in v['blocks']))==len(v['blocks'])
   assert all(0<=b['score']<=b['max'] for b in v['blocks'])
   assert abs(sum(b['score'] for b in v['blocks'])-v['score'])<1e-9 and abs(sum(b['max'] for b in v['blocks'])-g['max_score'])<1e-9
  b=g[mp['baseline_label']];a=g[mp['candidate_label']]
  bblocks={x['id']:x for x in b['blocks']};ablocks={x['id']:x for x in a['blocks']}
  assert bblocks.keys()==ablocks.keys() and all(bblocks[k]['max']==ablocks[k]['max'] for k in bblocks)
  up=sum(ablocks[k]['score']>bblocks[k]['score'] for k in bblocks)
  down=sum(ablocks[k]['score']<bblocks[k]['score'] for k in bblocks)
  rr.append({'case':cid,'baseline_score':b['score'],'candidate_score':a['score'],'max_score':g['max_score'],'delta':a['score']-b['score'],'block_improvements':up,'block_losses':down,'baseline_graded_flags_including_unresolved':len(b['material_errors']),'candidate_graded_flags_including_unresolved':len(a['material_errors'])}|t[cid])
 def totals(rows):
  m=sum(x['max_score'] for x in rows);b=sum(x['baseline_score'] for x in rows);a=sum(x['candidate_score'] for x in rows)
  return {'max_score':m,'baseline_score':b,'candidate_score':a,'baseline_percent':100*b/m,'candidate_percent':100*a/m,'delta_points':a-b,'delta_percentage_points':100*(a-b)/m,'wins':sum(x['delta']>0 for x in rows),'ties':sum(x['delta']==0 for x in rows),'losses':sum(x['delta']<0 for x in rows),'block_improvements':sum(x['block_improvements'] for x in rows),'block_losses':sum(x['block_losses'] for x in rows)}
 return {'rows':rr,'totals':totals(rr),'without_C1':totals([x for x in rr if x['case']!='C1']),'timing':{k:v for k,v in tim.items() if k!='rows'}}
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);a=p.parse_args();o=aggregate(a.root);a.output.write_text(json.dumps(o,indent=2)+'\n');print(json.dumps(o,indent=2))

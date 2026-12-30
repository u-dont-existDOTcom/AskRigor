#!/usr/bin/env python3
"""Read only completed paired scores, verify exact hashes, report all four cases."""
import argparse,hashlib,json,pathlib,statistics
P=pathlib.Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
def main():
 p=argparse.ArgumentParser();p.add_argument('root',type=P);a=p.parse_args();r=a.root;rows=[]
 for case in ('Q1','Q2','Q3','Q4'):
  g=read(r/'grades'/(case+'.json'));m=read(r/'sealed'/(case+'.json'));assert set(m)=={'U','V'} and set(m.values())=={'baseline','qualifier'}
  assert g['case']==case and g['key_sha256']==sha(r/'keys'/(case+'.md'))
  row={'case':case}; q=read(r/'raw'/case/'qualifier/summary.json')
  for label,arm in m.items():
   d=r/'raw'/case/arm;assert g['draft_sha256'][label]==sha(r/'blind'/case/(label+'.md'))==sha(d/'passing-draft.md')
   v=g['scores'][label];bl=v['blocks'];assert len(bl)==12 and all(x in (0,.5,1) and not isinstance(x,bool) for x in bl) and sum(bl)==v['total']
   row[arm]={'score':sum(bl),'full':bl.count(1),'partial':bl.count(.5),'missing':bl.count(0),'material_errors':v['material_errors'],'elapsed_s':q['baseline_elapsed_s'] if arm=='baseline' else q['treatment_effective_elapsed_s']}
  if q['baseline_draft_sha256']==q['treatment_draft_sha256']:
   assert row['baseline']['score']==row['qualifier']['score'] and row['baseline']['material_errors']==row['qualifier']['material_errors'],'same text scores must agree'
  row.update({k:q[k] for k in ('probe_count','patch_count','status','verifier_elapsed_s','finalizer_calls')});rows.append(row)
 out={'pairs':rows,'totals':{}}
 for arm in ('baseline','qualifier'):
  t=[x[arm]['elapsed_s'] for x in rows];s=sum(x[arm]['score'] for x in rows)
  out['totals'][arm]={'score':s,'completeness_pct':100*s/48,'mean_elapsed_s':statistics.mean(t),'total_elapsed_s':sum(t),'material_errors':sum(len(x[arm]['material_errors']) for x in rows)}
 o,z=out['totals']['baseline'],out['totals']['qualifier'];out['delta']={'score':z['score']-o['score'],'completeness_pp':z['completeness_pct']-o['completeness_pct'],'mean_added_s':z['mean_elapsed_s']-o['mean_elapsed_s'],'elapsed_pct':100*(z['total_elapsed_s']/o['total_elapsed_s']-1),'wins':sum(x['qualifier']['score']>x['baseline']['score'] for x in rows),'ties':sum(x['qualifier']['score']==x['baseline']['score'] for x in rows),'losses':sum(x['qualifier']['score']<x['baseline']['score'] for x in rows),'patches_attempted':sum(x['patch_count'] for x in rows),'mean_verifier_s':statistics.mean(x['verifier_elapsed_s'] for x in rows)}
 print(json.dumps(out,indent=2))
if __name__=='__main__':main()

#!/usr/bin/env python3
"""Aggregate blinded fresh-case grading, actual timing and provenance."""
import argparse,json,statistics,hashlib,pathlib
P=pathlib.Path
def rd(p):return json.loads(p.read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main(root,out):
 root=P(root);rows=[]
 for f in sorted((root/'frozen').glob('F*-menu.json')):
  c=f.name.split('-')[0];g=rd(root/'grades'/f'{c}.json');v=rd(root/'sealed'/f'{c}-verification.json');m=rd(root/'sealed'/f'{c}.json');blind=root/'blind'/c
  assert g['case']==c and v['case']==c and v['exact_same_menu'] and v['exact_checked_drafts']
  assert v['menu_sha256']==sha(f) and g['key_sha256']==sha(root/'keys'/f'{c}.md')
  for label in ('U','V'):
   a=g[label];assert g[label+'_sha256']==sha(blind/(label+'.md'))==v['arms'][m[label]]['draft_sha256']
   assert len(a['blocks'])==12==len({b['id'] for b in a['blocks']})
   assert all(b['score'] in (0,.5,1) and b['max']==1 for b in a['blocks']);assert sum(b['score'] for b in a['blocks'])==a['score']
  arm={m[label]:g[label] for label in ('U','V')};b=arm['ordinary'];t=arm['retention']
  assert {x['id'] for x in b['blocks']}=={x['id'] for x in t['blocks']}
  bs=v['arms']['ordinary'];re=v['arms']['retention']
  rows.append({'case':c,'ordinary_score':b['score'],'retention_score':t['score'],'max_score':12,'delta':t['score']-b['score'],'ordinary_material_errors':len(b.get('material_errors',[])),'retention_material_errors':len(t.get('material_errors',[])),'ordinary_elapsed_s':bs['elapsed_s'],'retention_elapsed_s':re['elapsed_s'],'elapsed_delta_s':re['elapsed_s']-bs['elapsed_s'],'ordinary_call_count':bs['call_count'],'retention_call_count':re['call_count'],'ordinary_call_time_s':bs['call_time_s'],'retention_call_time_s':re['call_time_s'],'ordinary_non_call_time_s':bs['non_call_time_s'],'retention_non_call_time_s':re['non_call_time_s'],'retained_findings':v['retention_verification']['records'],'retention_batches':v['retention_verification']['batches'],'ordinary_final_status':bs['final_status'],'retention_final_status':re['final_status'],'ordinary_source_ids':bs['source_ids'],'retention_source_ids':re['source_ids']})
 c=len(rows);n=12*c;b=sum(x['ordinary_score'] for x in rows);t=sum(x['retention_score'] for x in rows);s=statistics.mean(x['ordinary_elapsed_s'] for x in rows);r=statistics.mean(x['retention_elapsed_s'] for x in rows)
 o={'cases':c,'max_score':n,'ordinary_score':b,'retention_score':t,'ordinary_percent':100*b/n,'retention_percent':100*t/n,'delta_points':t-b,'delta_pp':100*(t-b)/n,'wins':sum(x['delta']>0 for x in rows),'ties':sum(x['delta']==0 for x in rows),'losses':sum(x['delta']<0 for x in rows),'ordinary_mean_s':s,'retention_mean_s':r,'mean_delta_s':r-s,'mean_delta_percent':100*(r-s)/s,'rows':rows}
 out.write_text(json.dumps(o,indent=2,ensure_ascii=False)+'\n');print(json.dumps(o,indent=2,ensure_ascii=False))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=P);p.add_argument('output',type=P);a=p.parse_args();main(a.root,a.output)

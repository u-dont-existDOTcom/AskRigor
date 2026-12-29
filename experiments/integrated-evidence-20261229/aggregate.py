#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,statistics
P=pathlib.Path
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
def main():
 p=argparse.ArgumentParser();p.add_argument('root',type=P);a=p.parse_args();root=a.root;cases=('I1','I2','I3');arms=('ordinary','integrated');pairs=[]
 for c in cases:
  grade=read(root/'grades'/(c+'.json'));m=read(root/'sealed'/(c+'.json'));assert set(m)=={'U','V'} and set(m.values())==set(arms);assert grade['case']==c and grade['key_sha256']==digest(root/'keys'/(c+'.md'));row={'case':c}
  for label,arm in m.items():
   d=root/'raw'/c/arm;assert grade['draft_sha256'][label]==digest(root/'blind'/c/(label+'.md'))==digest(d/'passing-draft.md');b=grade['scores'][label]['blocks'];assert len(b)==12 and all(v in (0,.5,1) and not isinstance(v,bool) for v in b);s=sum(b);assert s==grade['scores'][label]['total'];t=read(d/'summary.json')['elapsed_s'];assert t>0;row[arm]={'score':s,'elapsed_s':t,'full':b.count(1),'partial':b.count(.5),'missing':b.count(0),'material_errors':grade['scores'][label]['material_errors']}
  pairs.append(row)
 totals={}
 for arm in arms:
  times=[x[arm]['elapsed_s'] for x in pairs];points=sum(x[arm]['score'] for x in pairs);totals[arm]={'score':points,'completeness_pct':100*points/36,'elapsed_s':sum(times),'mean_elapsed_s':statistics.mean(times),'median_elapsed_s':statistics.median(times),'material_errors':sum(len(x[arm]['material_errors']) for x in pairs)}
 o,i=totals['ordinary'],totals['integrated'];out={'pairs':pairs,'totals':totals,'integrated_vs_ordinary':{'completeness_pp':i['completeness_pct']-o['completeness_pct'],'elapsed_s':i['elapsed_s']-o['elapsed_s'],'mean_elapsed_s':i['mean_elapsed_s']-o['mean_elapsed_s'],'elapsed_pct':100*(i['elapsed_s']/o['elapsed_s']-1)}};print(json.dumps(out,indent=2))
if __name__=='__main__':main()

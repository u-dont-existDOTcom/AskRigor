#!/usr/bin/env python3
"""Summarize frozen pre-treatment grades and trace-based diagnosis."""
import argparse,json,pathlib,hashlib,collections
P=pathlib.Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
def main(root,out):
 rows=[];cat=collections.Counter()
 for c in ('F1','F2','F3'):
  gp=root/'baseline-grades'/f'{c}.json';g=read(gp);d=read(root/'baseline-grades'/f'{c}-diagnosis.json');v=read(root/'baseline'/f'{c}-verification.json')
  assert g['case']==d['case']==c and g['key_sha256']==sha(root/'keys'/f'{c}.md') and g['answer_sha256']==v['draft_sha256']==sha(root/'baseline'/c/'answer.md')
  assert d['grade_sha256']==sha(gp)
  assert len(g['blocks'])==12==len({b['id'] for b in g['blocks']}) and all(b['score'] in (0,.5,1) for b in g['blocks'])
  assert sum(b['score'] for b in g['blocks'])==g['score']
  loss=collections.Counter()
  for b in d['lost_blocks']:loss[b['id']]+=b['loss'];cat[b['classification']]+=b['loss']
  assert all(loss[b['id']]==1-b['score'] for b in g['blocks'])
  x=collections.Counter()
  for b in d['lost_blocks']:x[b['classification']]+=b['loss']
  rows.append({'case':c,'score':g['score'],'max_score':12,'elapsed_s':v['elapsed_s'],'errors':len(g.get('material_errors',[])),'lost_by_classification':dict(x),'verified_actual_menu':v['menu_verified'],'exact_checked':v['exact_checked'],'untraced_actual_packet_count':len(v.get('untraced_actual_packets',[]))})
 s=sum(x['score'] for x in rows);result={'rows':rows,'score':s,'max_score':36,'percent':100*s/36,'total_loss':36-s,'loss_by_classification':dict(cat),'mean_elapsed_s':sum(x['elapsed_s'] for x in rows)/3}
 out.write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
if __name__=='__main__':
 a=argparse.ArgumentParser();a.add_argument('root',type=P);a.add_argument('output',type=P);p=a.parse_args();main(p.root,p.output)

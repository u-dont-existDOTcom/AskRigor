#!/usr/bin/env python3
import hashlib,pathlib,json,statistics,argparse
P=pathlib.Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def rd(p):return json.loads(p.read_text())
def run(root):
 rows=[]
 for f in sorted((root/'menus').glob('K[0-9].json')):
  c=f.stem;g=rd(root/'grades'/f'{c}.json');m=rd(root/'blind'/f'{c}-private-map.json');hs=rd(root/'blind'/c/'HASHES.json')
  assert g['case']==c and g['key_sha256']==sha(root/'keys'/f'{c}.md')
  maxs=g['max_score'];assert type(maxs)==int and maxs>0
  live=rd(root/f'{c}-live-verification.json');assert live['exact_same_accepted_menu'] and live['menu_sha256']==sha(f)
  rp={a:rd(root/'replay'/c/a/'summary.json') for a in ('ordinary','retention')}
  assert rp['ordinary']['manifest_sha256']==rp['retention']['manifest_sha256'] and rp['ordinary']['packet_hashes']==rp['retention']['packet_hashes']
  row={'case':c,'max_score':maxs,'arms':{},'replay_packet_count':len(rp['ordinary']['packet_hashes']),'retained_records':rp['retention']['retained_records'],'source_available':g.get('source_available')}
  for l,a in m.items():
   o=g[l];assert g['answer_sha256'][l]==hs[l]==sha(root/'blind'/c/(l+'.md'))
   assert len(o['blocks'])==maxs==len({x['id'] for x in o['blocks']})
   assert all(x['score'] in (0,.5,1) for x in o['blocks']) and o['score']==sum(x['score'] for x in o['blocks'])
   stage,arm=a.split('_');info=live['arms'][arm] if stage=='live' else rp[arm]
   assert hs[l]==info.get('draft_sha256',info.get('answer_sha256'))
   sv=g.get('source_available',{});available=sv.get('blocks',[]) if isinstance(sv,dict) else []
   av_ids={x['id'] for x in available if x.get('available') is True}
   row['arms'][a]={'score':o['score'],'material_errors':len(o.get('material_errors',[])),'unresolved_flags':len(o.get('unresolved_flags',[])),'elapsed_s':info['elapsed_s'],'available_block_score':sum(x['score'] for x in o['blocks'] if x['id'] in av_ids) if av_ids and stage=='replay' else None,'target_count':info.get('target_count') if stage=='live' else None}
  rows.append(row)
 result={'rows':rows}
 for stage,b,t in [('live','live_ordinary','live_targeted'),('replay','replay_ordinary','replay_retention')]:
  # Separate latency domains; live totals vs replay only.
  n=sum(x['max_score'] for x in rows);sb=sum(x['arms'][b]['score'] for x in rows);st=sum(x['arms'][t]['score'] for x in rows);tb=statistics.mean(x['arms'][b]['elapsed_s'] for x in rows);tt=statistics.mean(x['arms'][t]['elapsed_s'] for x in rows)
  result[stage]={'n_cases':len(rows),'max_score':n,'baseline_score':sb,'treatment_score':st,'baseline_percent':100*sb/n,'treatment_percent':100*st/n,'difference_pp':100*(st-sb)/n,'baseline_mean_s':tb,'treatment_mean_s':tt,'difference_s':tt-tb,'difference_percent':100*(tt/tb-1),'wins':sum(x['arms'][t]['score']>x['arms'][b]['score'] for x in rows),'ties':sum(x['arms'][t]['score']==x['arms'][b]['score'] for x in rows),'losses':sum(x['arms'][t]['score']<x['arms'][b]['score'] for x in rows),'material_errors_baseline':sum(x['arms'][b]['material_errors'] for x in rows),'material_errors_treatment':sum(x['arms'][t]['material_errors'] for x in rows)}
 return result
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=P);a=p.parse_args();x=run(a.root);(a.root/'aggregate.json').write_text(json.dumps(x,indent=2)+'\n');print(json.dumps(x,indent=2))

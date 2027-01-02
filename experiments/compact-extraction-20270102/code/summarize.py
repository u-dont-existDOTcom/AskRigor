import json,pathlib,statistics,hashlib
p=pathlib.Path('.')
load=lambda x:json.loads(x.read_text())
m=load(p/'private/map.json')
grades={}
for c in ['H1','H2','H3']:
 for g in [1,2]:
  d=p/'blind'/f'{c}-{g}'
  anon=load(p/'private'/f'{c}-{g}-blind-map.json')
  data=load(d/'scores.json')
  assert set(anon)==set(data)
  for letter,r in anon.items():
   a=data[letter]; assert set(a['blocks'])=={f'B{i}' for i in range(1,7)}
   assert all(v in [0,.5,1] for v in a['blocks'].values())
   assert isinstance(a['unsupported_claims'],list) and isinstance(a['material_errors'],list)
   grades.setdefault(r,{})[str(g)]=a
rows=[]
for r,meta in m.items():
 rec=load(p/'runs'/r/'receipt.json'); row={**meta,'run':r,'words':rec['words'],'cap_ok':rec['cap_ok'],'elapsed_seconds':rec['elapsed_seconds'],'answer_sha256':rec['answer_sha256'],'packet_sha256':rec['hashes']['packet.txt']}
 target='B6'
 row['target_block']=target
 row['grades']={g:{'blocks':a['blocks'],'total':sum(a['blocks'].values()),'target':a['blocks'][target],'non_target':sum(v for k,v in a['blocks'].items() if k!=target),'unsupported_count':len(a['unsupported_claims']),'material_count':len(a['material_errors'])} for g,a in grades[r].items()}
 rows.append(row)
(p/'aggregate-raw.json').write_text(json.dumps(rows,indent=2)+'\n')
for c in ['H1','H2','H3']:
 for a in ['ordinary','original','compact']:
  rs=[r for r in rows if r['case']==c and r['arm']==a]
  print(c,a,'words',[r['words'] for r in rs],'elapsed',[round(r['elapsed_seconds'],2) for r in rs],'cap_ok',[r['cap_ok'] for r in rs])
  for g in ['1','2']:
   print('grader',g,'target',[r['grades'][g]['target'] for r in rs],'total',[r['grades'][g]['total'] for r in rs],'flags',[(r['grades'][g]['unsupported_count'],r['grades'][g]['material_count']) for r in rs])

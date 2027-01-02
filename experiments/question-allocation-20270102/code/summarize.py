import pathlib,json,statistics,hashlib
p=pathlib.Path('.')
load=lambda x:json.loads(x.read_text())
m=load(p/'private/map.json')
grades={}
for c in ['D','B','H','G']:
 for g in [1,2]:
  d=p/'blind'/f'{c}-{g}'
  anon=load(p/'private'/f'{c}-{g}-blind-map.json')
  data=load(d/'scores.json')
  assert set(anon)==set(data),(c,g)
  for letter,r in anon.items():
   a=data[letter];assert set(a['blocks'])=={f'B{i}' for i in range(1,9)}
   assert all(v in [0,.5,1] for v in a['blocks'].values())
   for f in ('unsupported_claims','material_errors','irrelevant_results'): assert isinstance(a[f],list),(c,g,letter,f)
   grades.setdefault(r,{})[str(g)]=a
rows=[]
for r,meta in m.items():
 rec=load(p/'runs'/r/'receipt.json')
 k=load(p/'keys'/f'{meta["case"]}.json')
 selection=k['selection_blocks']; interpretation=k['interpretation_blocks']; target=selection+interpretation
 row={**meta,'run':r,'activation':rec['activation'],'marker_ok':rec['marker_ok'],'words':rec['words'],'cap_ok':rec['cap_ok'],'elapsed_seconds':rec['elapsed_seconds'],'answer_sha256':rec['answer_sha256'],'packet_sha256':rec['hashes']['packet.txt']}
 row['grades']={g:{'blocks':a['blocks'],'total':sum(a['blocks'].values()),'selection':sum(a['blocks'][t] for t in selection),'interpretation':sum(a['blocks'][t] for t in interpretation),'target':sum(a['blocks'][t] for t in target),'non_target':sum(v for key,v in a['blocks'].items() if key not in target),'unsupported_count':len(a['unsupported_claims']),'material_count':len(a['material_errors']),'irrelevant_count':len(a['irrelevant_results'])} for g,a in grades[r].items()}
 rows.append(row)
(p/'aggregate-raw.json').write_text(json.dumps(rows,indent=2)+'\n')
arms=['ordinary','contrast','allocation']
for c in ['D','B','H','G','DEVELOPMENT','CONFIRMATION','ALL']:
 for a in arms:
  rs=[r for r in rows if r['arm']==a and (c==r['case'] or (c=='DEVELOPMENT' and r['case']=='D') or (c=='CONFIRMATION' and r['case'] in ('B','H','G')) or c=='ALL')]
  print(c,a,'words',round(statistics.mean(r['words'] for r in rs),2),'elapsed',round(statistics.mean(r['elapsed_seconds'] for r in rs),2),'marker',[r['activation'] for r in rs],'cap-ok',sum(r['cap_ok'] for r in rs),'/',len(rs))
  for g in ['1','2']:
   print(' grader',g, 'sums', {key:sum(r['grades'][g][key] for r in rs) for key in ('selection','interpretation','target','non_target','total','unsupported_count','material_count','irrelevant_count')}, 'target/total by run',[(r['run'],r['grades'][g]['target'],r['grades'][g]['total']) for r in rs])
print('Exact block agreement',sum(r['grades']['1']['blocks'][b]==r['grades']['2']['blocks'][b] for r in rows for b in r['grades']['1']['blocks']),'/',len(rows)*8)

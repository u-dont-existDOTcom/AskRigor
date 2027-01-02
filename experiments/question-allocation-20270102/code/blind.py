import pathlib,json,hashlib,random,shutil
p=pathlib.Path('.')
load=lambda x:json.loads(x.read_text())
sha=lambda x:hashlib.sha256(x.read_bytes()).hexdigest()
mapping=load(p/'private/map.json')
frozen=load(p/'private/frozen.json')
for f,h in frozen.items():assert sha(p/f)==h,f
for r, info in mapping.items():
 d=p/'runs'/r; rec=load(d/'receipt.json')
 for fname,h in rec['hashes'].items():assert sha(d/fname)==h
 assert sha(d/'packet.txt')==frozen['sources/'+info['case'][0]+'.txt']
 assert sha(d/'question.txt')==frozen['sources/'+info['case']+'-question.txt']
 expected=(p/'common.txt').read_bytes().replace(b'Maximum 650 words.',f'Maximum {info["cap"]} words.'.encode())
 if info['arm']!='ordinary':expected+=(p/f'{info["arm"]}.txt').read_bytes()
 assert (d/'instruction.txt').read_bytes()==expected
 assert sha(d/'answer.md')==rec['answer_sha256']
 assert rec['words']==len((d/'answer.md').read_text().split())
 assert rec['cap']==info['cap'] and rec['cap_ok']==(rec['words']<=rec['cap'])
 assert rec['elapsed_seconds']>=0
 if (d/'activation.txt').exists():assert sha(d/'activation.txt')==rec['activation_sha256']
 else:assert rec['activation_sha256'] is None
 assert rec['marker_ok']==((rec['activation'] in ('APPLY','SKIP') and (d/'activation.txt').stat().st_mtime<=(d/'answer.md').stat().st_mtime) if info['arm']=='contrast' else not (d/'activation.txt').exists())
for c in ['D','B','H','G']:
 ids=[r for r,m in mapping.items() if m['case']==c]
 assert len(ids)==6
 for g in [1,2]:
  d=p/'blind'/f'{c}-{g}';d.mkdir(exist_ok=True)
  random.Random('270102allocation-'+c+str(g)).shuffle(ids)
  m={}
  for letter,r in zip('ABCDEF',ids):
   shutil.copyfile(p/'runs'/r/'answer.md',d/f'{letter}.md');m[letter]=r
  shutil.copyfile(p/'sources'/f'{c[0]}.txt',d/'packet.txt')
  shutil.copyfile(p/'sources'/f'{c}-question.txt',d/'question.txt')
  # Avoid giving evaluator condition/gold activation or target subset; grade all blocks equally.
  key=load(p/f'keys/{c}.json')
  for field in ('selection_blocks','interpretation_blocks','case'):key.pop(field)
  key['blocks']={k:v.replace('TARGET: ','') for k,v in key['blocks'].items()}
  (d/'rubric.json').write_text(json.dumps(key,indent=2,ensure_ascii=False)+'\n')
  (p/'private'/f'{c}-{g}-blind-map.json').write_text(json.dumps(m,indent=2)+'\n')
  print(c,g,'6 blinded answers')

import pathlib,json,hashlib,random,shutil
p=pathlib.Path('.')
load=lambda x:json.loads(x.read_text())
sha=lambda x:hashlib.sha256(x.read_bytes()).hexdigest()
mapping=load(p/'private/map.json')
old=load(p/'private/frozen.json')
for f,h in old.items():assert sha(p/f)==h,f
for r, info in mapping.items():
 d=p/'runs'/r; rec=load(d/'receipt.json')
 for fname,h in rec['hashes'].items():assert sha(d/fname)==h
 assert sha(d/'packet.txt')==old['prev/'+info['case']+'/packet.txt']
 assert sha(d/'question.txt')==old['prev/'+info['case']+'/question.txt']
 expected=(p/'common.txt').read_bytes().replace(b'Maximum 650 words.',f'Maximum {info["cap"]} words.'.encode())
 if info['arm']!='ordinary':expected+=(p/f'{info["arm"]}.txt').read_bytes()
 assert (d/'instruction.txt').read_bytes()==expected
 assert sha(d/'answer.md')==rec['answer_sha256']
 assert rec['words']==len((d/'answer.md').read_text().split())
 assert rec['cap']==info['cap'] and rec['cap_ok']==(rec['words']<=rec['cap'])
 assert rec['elapsed_seconds']>=0
for c in ['H1','H2','H3']:
 ids=[r for r,m in mapping.items() if m['case']==c]
 for g in [1,2]:
  d=p/'blind'/f'{c}-{g}';d.mkdir(exist_ok=True)
  random.Random(70102+g+100*int(c[-1])).shuffle(ids)
  m={}
  for letter,r in zip('ABCDEF',ids):
   shutil.copyfile(p/'runs'/r/'answer.md',d/f'{letter}.md');m[letter]=r
  for f in ['packet.txt','question.txt']:shutil.copyfile(p/'prev'/c/f,d/f)
  shutil.copyfile(p/f'keys/{c}.json',d/'rubric.json')
  (p/'private'/f'{c}-{g}-blind-map.json').write_text(json.dumps(m,indent=2)+'\n')
  print(c,g,'6 blinded answers')

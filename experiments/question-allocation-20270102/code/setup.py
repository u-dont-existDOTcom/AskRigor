import pathlib,random,json,hashlib,shutil
p=pathlib.Path('.');sha=lambda x:hashlib.sha256(x.read_bytes()).hexdigest()
files=['DESIGN.md','common.txt','allocation.txt','contrast.txt','code/run.py','code/test_run.py','code/setup.py','code/blind.py','code/summarize.py']+[str(x) for x in sorted((p/'sources').glob('*'))]+[str(x) for x in sorted((p/'keys').glob('*'))]
frozen={f:sha(p/f) for f in files}
(p/'private/frozen.json').write_text(json.dumps(frozen,indent=2)+'\n')
rows=[dict(case=c,arm=a,rep=r,cap=285) for c in ('D','B','H','G') for a in ('ordinary','contrast','allocation') for r in (1,2)]
random.Random('question-allocation-20270102').shuffle(rows)
rows.sort(key=lambda r: not (r['case']=='D' and r['arm']=='ordinary'))
mapping={}
for i,row in enumerate(rows,1):
 k=f'{i:02d}';mapping[k]=row
 d=p/'runs'/k;d.mkdir(exist_ok=False)
 for src,dest in ((p/'sources'/f'{row["case"][0]}.txt','packet.txt'),(p/'sources'/f'{row["case"]}-question.txt','question.txt')):shutil.copyfile(src,d/dest)
 inst=(p/'common.txt').read_bytes().replace(b'Maximum 650 words.',b'Maximum 285 words.')
 if row['arm']!='ordinary': inst+=(p/f'{row["arm"]}.txt').read_bytes()
 (d/'instruction.txt').write_bytes(inst)
 (d/'manifest.json').write_text(json.dumps({f:sha(d/f) for f in ['packet.txt','question.txt','instruction.txt']},indent=2)+'\n')
(p/'private/map.json').write_text(json.dumps(mapping,indent=2)+'\n')
print(len(mapping),'runs and',len(frozen),'frozen assets')

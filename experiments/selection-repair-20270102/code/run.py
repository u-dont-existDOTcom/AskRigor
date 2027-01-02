import sys,json,hashlib,time,pathlib
root=pathlib.Path(sys.argv[2])
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
action=sys.argv[1]
if action=='begin':
    assert not (root/'answer.md').exists()
    expected=json.loads((root/'manifest.json').read_text())
    for f,h in expected.items(): assert sha(root/f)==h, f
    (root/'start.json').write_text(json.dumps({'start':time.time(),'hashes':expected})+'\n')
    for f in ('instruction.txt','question.txt','packet.txt'):
        print(f'--- {f} ---')
        print((root/f).read_text(),end='')
elif action=='finish':
    start=json.loads((root/'start.json').read_text())
    for f,h in start['hashes'].items(): assert sha(root/f)==h
    p=root/'answer.md'
    assert p.is_file()
    words=len(p.read_text().split())
    assert words<=650, words
    out={'hashes':start['hashes'],'answer_sha256':sha(p),'words':words,'elapsed_seconds':p.stat().st_mtime-start['start']}
    assert out['elapsed_seconds']>=0
    (root/'receipt.json').write_text(json.dumps(out,indent=2)+'\n')
    print(json.dumps(out))
else: raise ValueError(action)

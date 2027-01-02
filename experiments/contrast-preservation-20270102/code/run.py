import sys,json,hashlib,time,pathlib,re
root=pathlib.Path(sys.argv[2])
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
action=sys.argv[1]
if action=='begin':
    assert not (root/'answer.md').exists() and not (root/'start.json').exists()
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
    cap=int(re.search(r"Maximum (\d+) words\.",(root/'instruction.txt').read_text()).group(1))
    out={'hashes':start['hashes'],'answer_sha256':sha(p),'words':words,'cap':cap,'cap_ok':words<=cap,'elapsed_seconds':p.stat().st_mtime-start['start']}
    assert out['elapsed_seconds']>=0
    marker=root/'activation.txt'
    conditional='separate activation.txt' in (root/'instruction.txt').read_text()
    out['activation']=marker.read_text().strip() if marker.exists() else None
    out['marker_ok']=(out['activation'] in ('APPLY','SKIP') and marker.stat().st_mtime<=p.stat().st_mtime) if conditional else not marker.exists()
    out['activation_sha256']=sha(marker) if marker.exists() else None
    (root/'receipt.json').write_text(json.dumps(out,indent=2)+'\n')
    print(json.dumps(out))
    if not out['cap_ok']: raise SystemExit(2)
else: raise ValueError(action)

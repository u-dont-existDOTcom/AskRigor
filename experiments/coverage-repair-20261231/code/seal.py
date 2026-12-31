#!/usr/bin/env python3
"""Small deterministic integrity helpers for the blinded shared-checkpoint trial."""
from pathlib import Path
import argparse,hashlib,json,secrets,shutil

def sha(b): return hashlib.sha256(b).hexdigest()
def freeze_input(root,case):
    base=root/case/'checkpoint'; packet=base/'packet.md'
    if not packet.is_file() or not packet.stat().st_size: raise ValueError('missing checkpoint packet')
    out=root/case/'shared-input'
    out.mkdir(exist_ok=False)
    raw=packet.read_bytes(); (out/'packet.md').write_bytes(raw)
    manifest={'case':case,'packet_sha256':sha(raw),'packet_bytes':len(raw),'input':'packet.md'}
    (out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    return manifest

def verify_input(root,case):
    base=root/case/'shared-input'; m=json.loads((base/'manifest.json').read_text()); raw=(base/'packet.md').read_bytes()
    if m['case']!=case or sha(raw)!=m['packet_sha256'] or len(raw)!=m['packet_bytes']: raise ValueError('shared input altered')
    if raw!=(root/case/'checkpoint'/'packet.md').read_bytes():raise ValueError('shared packet diverges from original')
    return m

def seal_answers(root,case):
    m=verify_input(root,case); paths=[root/case/'ordinary'/'answer.md',root/case/'targeted'/'answer.md']
    for p in paths:
        if not p.is_file() or not p.stat().st_size:raise ValueError(f'missing draft {p.name}')
        receipt=json.loads((p.parent/'receipt.json').read_text())
        if receipt['packet_sha256']!=m['packet_sha256'] or receipt['packet_bytes']!=m['packet_bytes']:raise ValueError('answerer input receipt mismatch')
        if receipt['answer_sha256']!=sha(p.read_bytes()):raise ValueError('frozen answer hash mismatch')
    blind=root/'blind'/case; blind.mkdir(parents=True,exist_ok=False)
    secrets.SystemRandom().shuffle(paths); mapping={}
    for label,p in zip(('A','B'),paths):
        raw=p.read_bytes();(blind/f'{label}.md').write_bytes(raw)
        mapping[label]={'path':str(p.relative_to(root)),'sha256':sha(raw)}
    mp=root/'private-arm-map.json'; prior=json.loads(mp.read_text()) if mp.exists() else {}; prior[case]=mapping;mp.write_text(json.dumps(prior,indent=2)+'\n')
    return {'case':case,'sealed_labels':{label: x['sha256'] for label,x in mapping.items()}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('operation',choices=['freeze','verify','seal']);p.add_argument('case',choices=['C1','C2']);p.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[1]);a=p.parse_args();f={'freeze':freeze_input,'verify':verify_input,'seal':seal_answers}[a.operation];print(json.dumps(f(a.root,a.case),indent=2))

#!/usr/bin/env python3
"""Record actual raw call packet and monotonic start/end on both comparison arms."""
import argparse,json,time,hashlib,pathlib
P=pathlib.Path
p=argparse.ArgumentParser();p.add_argument('root',type=P);p.add_argument('file');p.add_argument('start_ns',type=int);p.add_argument('kind',choices=['workflow','search','read','finalizer']);p.add_argument('unit');p.add_argument('phase',choices=['initial','target','finish']);a=p.parse_args();root=a.root.resolve();f=(root/a.file).resolve();assert root in f.parents and f.is_file();end=time.monotonic_ns();assert 0<a.start_ns<=end
path=root/'trace.jsonl';existing=[json.loads(l) for l in path.read_text().splitlines()] if path.exists() else [];assert all(v['file']!=a.file for v in existing);assert not existing or existing[-1]['end_ns']<=a.start_ns
r={'file':a.file,'sha256':hashlib.sha256(f.read_bytes()).hexdigest(),'start_ns':a.start_ns,'end_ns':end,'kind':a.kind,'unit':a.unit,'phase':a.phase}
with path.open('a') as g:g.write(json.dumps(r)+'\n')
path.chmod(0o600);print(end)


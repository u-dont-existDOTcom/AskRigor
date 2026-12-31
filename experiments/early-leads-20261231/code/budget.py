"""Validate actual recorded web operations against matched continuation caps."""
import json
from datetime import datetime
from pathlib import Path

OPS={'system2_search_query','system3_search_query','open','find'}
NONOPS={'n_results','n_tokens'}
CAP=6

def dt(s):
    return datetime.fromisoformat(s.replace('Z','+00:00'))

def validate_args(a):
    if not isinstance(a,dict): raise ValueError('missing arguments object')
    active={k:v for k,v in a.items() if v is not None}
    if set(active)-OPS-NONOPS: raise ValueError('non-admitted operation')
    ops=[(k,v) for k,v in active.items() if k in OPS]
    if len(ops)!=1 or not isinstance(ops[0][1],list) or len(ops[0][1])!=1: raise ValueError('must be one call, one subcommand')
    for key,limit in [('n_results',6),('n_tokens',6000)]:
        if type(active.get(key)) is not int or not 0 < active[key] <= limit: raise ValueError(f'{key} missing/over bound')
    return ops[0][0]

def validate_records(records,exact=False):
    if len(records)>CAP or exact and len(records)!=CAP: raise ValueError('invocation budget mismatch')
    prev=None
    total=0
    kinds={}
    for i,rec in enumerate(records,1):
        args=rec.get('arguments',rec.get('args'))
        kind=validate_args(args)
        start=dt(rec.get('start',rec.get('started_at',rec.get('start_utc'))))
        end=dt(rec.get('end',rec.get('finished_at',rec.get('ended_at',rec.get('end_utc')))))
        if end<start or prev is not None and start<prev: raise ValueError('non-monotonic recorded time')
        prev=end; kinds[kind]=kinds.get(kind,0)+1
        result=rec.get('result',rec.get('response'))
        if result is None: raise ValueError('missing recorded result')
        total+=len(json.dumps(result,ensure_ascii=False,separators=(',',':')).encode())
    return {'calls':len(records),'subcommands':len(records),'operation_counts':kinds,'serialized_result_bytes':total}

def load_records(directory):
    files=sorted(p for p in Path(directory).glob('*.json') if p.name[0].isdigit() and not p.name.endswith('.meta.json'))
    records=[]
    for p in files:
        record=json.loads(p.read_text())
        meta=p.with_name(p.stem+'.meta.json')
        if meta.exists(): record={**json.loads(meta.read_text()),'result':record}
        records.append(record)
    return records

if __name__=='__main__':
    import argparse
    p=argparse.ArgumentParser();p.add_argument('directory');p.add_argument('--exact',action='store_true');a=p.parse_args()
    print(json.dumps(validate_records(load_records(a.directory),a.exact),indent=2))

#!/usr/bin/env python3
"""Bounded selective finding notes. No retrieval or answer evaluation."""
import argparse,json,time,pathlib,tempfile
import retention as r
P=pathlib.Path
TRIGGERS={'counterdirection','heterogeneity','numeric_context'}
CAP=3

def convert(batch,prior):
    assert set(batch)=={'unit','note','findings'}
    assert isinstance(batch['findings'],list) and batch['findings'],'skip rather than empty batch'
    assert sum(len(x['findings']) for x in prior if x['unit']==batch['unit'])+len(batch['findings'])<=CAP,'source cap'
    findings=[]; descriptions=[]
    for f in batch['findings']:
        assert f.get('trigger') in TRIGGERS
        why=f.get('why');assert isinstance(why,str) and why.strip() and len(why)<=350
        descriptions.append(f"{f['id']}: {f['trigger']} — {why}")
        findings.append({k:v for k,v in f.items() if k not in ('trigger','why')})
    return {'unit':batch['unit'],'note':batch['note']+' Selected: '+'; '.join(descriptions),'findings':findings}

def capture(root,batchfile):
    root=P(root); batch=r.read(batchfile);old=r.events(root)
    transformed=convert(batch,old);ns=time.monotonic_ns()
    assert not (root/'retained-notes.md').exists()
    assert not old or old[-1]['captured_ns']<=ns
    n=r.validate_batch(root,r.trace(root),old,transformed,ns)
    # Single journal containing original provenance plus selection reason in note.
    # Write only after all checks, same format as tested retention base.
    p=root/'findings.jsonl'
    with p.open('a') as f:f.write(json.dumps({**transformed,'captured_ns':ns},ensure_ascii=False)+'\n')
    p.chmod(0o600)
    return {'unit':batch['unit'],'retained':n,'total':sum(len(x['findings']) for x in r.events(root))}

def render(root):
    root=P(root)
    if r.events(root):return r.render(root)
    assert not (root/'retained-notes.md').exists()
    p=root/'retained-notes.md';p.write_text('# Selective working notes\n\nNo material trigger was selected. No finding was retained.\n');p.chmod(0o600)
    x={'render_ns':time.monotonic_ns(),'notes_sha256':r.sha(p.read_bytes()),'record_count':0,'zero_exposure':True}
    r.dump(root/'render.json',x);return x

def verify(root):
    root=P(root);bs=r.events(root)
    if not bs:
        x=r.read(root/'render.json');fs=[t for t in r.trace(root) if t['kind']=='finalizer']
        assert fs and x['zero_exposure'] is True and x['record_count']==0 and x['render_ns']<=fs[0]['start_ns']
        assert r.sha((root/'retained-notes.md').read_bytes())==x['notes_sha256']
        return {'batches':0,'records':0,'units':0,'zero_exposure':True,'render_before_first_finalizer':'verified'}
    for u in {b['unit'] for b in bs}:
        assert sum(len(b['findings']) for b in bs if b['unit']==u)<=CAP
    for b in bs:
        assert ' Selected: ' in b['note']
        for f in b['findings']:
            assert any(f"{f['id']}: {t} — " in b['note'] for t in TRIGGERS)
    return {**r.verify(root),'cap_per_source':CAP,'zero_exposure':False}

def main():
    a=argparse.ArgumentParser();a.add_argument('command',choices=['capture','render','verify']);a.add_argument('root',type=P);a.add_argument('batch',nargs='?',type=P);p=a.parse_args()
    print(json.dumps(capture(p.root,p.batch) if p.command=='capture' else render(p.root) if p.command=='render' else verify(p.root),ensure_ascii=False))
if __name__=='__main__':main()

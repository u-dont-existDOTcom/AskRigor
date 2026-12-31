import argparse,hashlib,json,secrets
from pathlib import Path
from datetime import datetime
ROOT=Path(__file__).resolve().parents[1]
CASES={'C1':'B6','C3':'B3'}
RUNS=('R1','R2','R3')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
def write(p,x):p.write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n')
def paths(root):
    return ['DESIGN.md','common.txt','private/previous-frozen.json','private/previous-aggregate.json']+[f'{c}/{f}' for c in CASES for f in ('question.txt','packet.txt')]+[f'keys/{c}.json' for c in CASES]+[f'private/{c}-{x}' for c in CASES for x in ('original.md','original-receipt.json','original-blind-score.json','original-map.json')]
def freeze(root):
    previous=read(root/'private/previous-frozen.json');ag=read(root/'private/previous-aggregate.json')
    for c in CASES:
        for p in ('common.txt',f'{c}/packet.txt',f'{c}/question.txt',f'keys/{c}.json'):
            assert sha(root/p)==previous[p],f'previous input mismatch: {p}'
        old=next(x for x in ag['cases'] if x['case']==c)
        assert sha(root/f'private/{c}-original.md')==old['ordinary']['answer_sha256']
        assert sha(root/f'{c}/packet.txt')==old['packet_sha256']
        assert next(b for b in old['blocks'] if b['id']==CASES[c])['ordinary']<1
        r=read(root/f'private/{c}-original-receipt.json')
        assert r['packet_sha256']==previous[f'{c}/packet.txt'] and r['question_sha256']==previous[f'{c}/question.txt'] and r['common_sha256']==previous['common.txt'] and r['supplement_sha256'] is None
    f=root/'private/frozen.json';assert not f.exists();write(f,{p:sha(root/p) for p in paths(root)})
def verify(root):
    m=read(root/'private/frozen.json')
    for p,h in m.items(): assert sha(root/p)==h,f'altered frozen file {p}'
    return m
def writer(root,c,run):
    m=verify(root);d=root/c/run;r=read(d/'receipt.json');a=d/'answer.md'
    for k,p in [('packet_sha256',f'{c}/packet.txt'),('question_sha256',f'{c}/question.txt'),('common_sha256','common.txt')]: assert r[k]==m[p]
    assert r['supplement_sha256'] is None and r['external_retrieval_calls']==0 and r['model']=='gpt-6.2-sol' and r['reasoning_effort']=='high'
    assert r['answer_sha256']==sha(a) and r['word_count']==len(a.read_text().split())>0
    span=(datetime.fromisoformat(r['finished_utc'])-datetime.fromisoformat(r['started_utc'])).total_seconds()
    assert 0<=span and abs(span-r['elapsed_seconds'])<.05
    return r
def seal(root,c):
    for run in RUNS:writer(root,c,run)
    d=root/'blind'/c;d.mkdir(exist_ok=False)
    runs=list(RUNS);secrets.SystemRandom().shuffle(runs);m={}
    for lab,run in zip('ABC',runs):
        dst=d/f'{lab}.md';dst.write_bytes((root/c/run/'answer.md').read_bytes());m[lab]={'run':run,'sha256':sha(dst)}
    write(root/f'private/{c}-map.json',m)
def aggregate(root):
    m=verify(root);prev=read(root/'private/previous-aggregate.json');records=[]
    for c,target in CASES.items():
        score=read(root/f'blind/{c}/score.json');mapping=read(root/f'private/{c}-map.json');key=read(root/f'keys/{c}.json');old=next(x for x in prev['cases'] if x['case']==c);prior=next(b['ordinary'] for b in old['blocks'] if b['id']==target)
        assert score['case']==c and score['key_sha256']==m[f'keys/{c}.json'] and score['question_sha256']==m[f'{c}/question.txt'] and score['packet_sha256']==m[f'{c}/packet.txt']
        ids={b['id'] for b in key['blocks']};assert len(score['blocks'])==len(ids) and {b['id'] for b in score['blocks']}==ids
        rec={'case':c,'target_block':target,'original_target_score':prior,'original_total':old['ordinary']['points'],'packet_sha256':m[f'{c}/packet.txt'],'packet_bytes':(root/c/'packet.txt').stat().st_size,'runs':[]}
        for lab,x in mapping.items():
            run=x['run'];r=writer(root,c,run);assert x['sha256']==score['draft_sha256'][lab]==sha(root/f'blind/{c}/{lab}.md')==r['answer_sha256'];vals={b['id']:b[lab] for b in score['blocks']};assert all(v in (0,.5,1) for v in vals.values());pts=sum(vals.values());assert pts==score['totals'][lab]
            rec['runs'].append({'run':run,'score':pts,'target':vals[target],'blocks':vals,'incident_target_score':sum(vals[b['id']] for b in key['blocks'] if b['incident_target']),'word_count':r['word_count'],'elapsed_seconds':r['elapsed_seconds'],'unsupported_claims':len(score['unsupported_claims'][lab]),'material_errors':len(score['material_errors'][lab]),'answer_sha256':r['answer_sha256']})
        rec['runs'].sort(key=lambda x:x['run']);rec['recurrence']=sum(r['target']<1 for r in rec['runs']);rec['distribution']={str(v):sum(r['target']==v for r in rec['runs']) for v in (0,.5,1)}; records.append(rec)
    write(root/'aggregate.json',{'cases':records});return records
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('op',choices=['freeze','verify','seal','aggregate']);p.add_argument('case',nargs='?',choices=CASES);p.add_argument('--root',type=Path,default=ROOT);a=p.parse_args()
    if a.op=='freeze':freeze(a.root)
    elif a.op=='verify':print(json.dumps(verify(a.root),indent=2))
    elif a.op=='seal':seal(a.root,a.case)
    else:print(json.dumps(aggregate(a.root),indent=2))

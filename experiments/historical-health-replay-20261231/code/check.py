import argparse, hashlib, json, secrets
from datetime import datetime
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CASES=('C1','C2','C3'); ARMS=('ordinary','first_use')
def sh(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def rd(p): return json.loads(p.read_text())
def wr(p,x): p.write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n')
def freeze(r):
    paths=[r/'DESIGN.md',r/'common.txt',r/'first-use.txt']
    paths += [r/c/f for c in CASES for f in ['packet.txt','question.txt']]
    paths += [r/'keys'/f'{c}.json' for c in CASES]
    for c in CASES:
        k=rd(r/'keys'/f'{c}.json'); assert k['case']==c and len(k['blocks'])==6
        assert len({b['id'] for b in k['blocks']})==6
        assert any(b['incident_target'] for b in k['blocks'])
        assert all(b['support'] for b in k['blocks'])
    p=r/'private'/'frozen.json'; assert not p.exists()
    wr(p,{str(x.relative_to(r)): sh(x) for x in paths})
def verify(r):
    m=rd(r/'private'/'frozen.json')
    for p,h in m.items(): assert sh(r/p)==h, f'altered frozen file: {p}'
    return m
def writer(r,c,a):
    d=r/c/a; p=d/'answer.md'; b=rd(d/'receipt.json')
    m=verify(r)
    assert b['packet_sha256']==m[f'{c}/packet.txt']
    assert b['question_sha256']==m[f'{c}/question.txt']
    assert b['common_sha256']==m['common.txt']
    assert b['supplement_sha256']==(m['first-use.txt'] if a=='first_use' else None)
    assert b['answer_sha256']==sh(p) and b['word_count']==len(p.read_text().split())>0
    assert b['external_retrieval_calls']==0 and b['model']=='gpt-6.2-sol' and b['reasoning_effort']=='high'
    start=datetime.fromisoformat(b['started_utc']); end=datetime.fromisoformat(b['finished_utc'])
    assert 0<=b['elapsed_seconds'] and abs((end-start).total_seconds()-b['elapsed_seconds'])<.05
    return b
def seal(r,c):
    for a in ARMS: writer(r,c,a)
    d=r/'blind'/c; d.mkdir(exist_ok=False)
    arms=list(ARMS); secrets.SystemRandom().shuffle(arms)
    m={}
    for lab,a in zip(('A','B'),arms):
        p=d/f'{lab}.md';p.write_bytes((r/c/a/'answer.md').read_bytes())
        m[lab]={'arm':a,'sha256':sh(p)}
    wr(r/'private'/f'{c}-map.json',m)
def aggregate(r):
    m=verify(r); out={'cases':[]}
    for c in CASES:
        k=rd(r/'keys'/f'{c}.json'); s=rd(r/'blind'/c/'score.json'); mp=rd(r/'private'/f'{c}-map.json')
        assert s['case']==c and s['key_sha256']==m[f'keys/{c}.json'] and s['packet_sha256']==m[f'{c}/packet.txt'] and s['question_sha256']==m[f'{c}/question.txt']
        assert {b['id'] for b in s['blocks']}=={b['id'] for b in k['blocks']} and len(s['blocks'])==6
        target={b['id'] for b in k['blocks'] if b['incident_target']}
        case={'case':c,'packet_sha256':m[f'{c}/packet.txt'],'packet_bytes':(r/c/'packet.txt').stat().st_size,'target_max':len(target),'blocks':[]}
        for b in s['blocks']:
            row={'id':b['id'],'target':b['id'] in target}
            for lab,o in mp.items(): assert b[lab] in (0,.5,1); row[o['arm']]=b[lab]
            case['blocks'].append(row)
        for lab,x in mp.items():
            a=x['arm']; b=writer(r,c,a)
            assert x['sha256']==sh(r/'blind'/c/f'{lab}.md')==s['draft_sha256'][lab]==b['answer_sha256']
            pts=sum(row[a] for row in case['blocks']);assert pts==s['totals'][lab]
            case[a]={'points':pts,'incident_target_points':sum(row[a] for row in case['blocks'] if row['target']),'word_count':b['word_count'],'elapsed_seconds':b['elapsed_seconds'],'material_errors':len(s['material_errors'][lab]),'unsupported_claims':len(s['unsupported_claims'][lab]),'answer_sha256':b['answer_sha256'],'cap_exceeded':b['word_count']>650}
        out['cases'].append(case)
    out['totals']={'max':18,'target_max':sum(c['target_max'] for c in out['cases'])}
    for a in ARMS: out['totals'][a]={k:sum(c[a][k] for c in out['cases']) for k in ('points','incident_target_points','word_count','elapsed_seconds','material_errors','unsupported_claims')}
    wr(r/'aggregate.json',out);return out
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('op',choices=('freeze','verify','seal','aggregate'));p.add_argument('case',nargs='?',choices=CASES);p.add_argument('--root',type=Path,default=ROOT);a=p.parse_args()
    if a.op=='freeze':freeze(a.root)
    elif a.op=='verify':print(json.dumps(verify(a.root),indent=2))
    elif a.op=='seal':seal(a.root,a.case)
    else:print(json.dumps(aggregate(a.root),indent=2))

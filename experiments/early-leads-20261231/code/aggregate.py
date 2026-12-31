"""Reconcile independently blinded scores and exact log budgets after arm freeze."""
import hashlib,json
from pathlib import Path
from budget import validate_records,load_records,dt
from seal import verify_input
R=Path(__file__).resolve().parents[1]
def read(p): return json.loads((R/p).read_text())
def h(p): return hashlib.sha256((R/p).read_bytes()).hexdigest()
out={'experiment':'early-leads-20261231','scope':'development, matched six-single-operation cap; no actual AskRigor finalizer','cases':[]}
mapping=read('private-arm-map.json')
for case in ('C1','C2'):
    p=Path(case); cp=read(p/'checkpoint/freeze.json'); m=verify_input(R,case)
    assert cp['packet_sha256']==m['packet_sha256'] and cp['packet_bytes']==m['packet_bytes']
    raw=(R/p/'raw') if (R/p/'raw').is_dir() else (R/p/'checkpoint/raw')
    common=validate_records(load_records(raw),True)
    common.update({'packet_sha256':m['packet_sha256'],'packet_bytes':m['packet_bytes'],'key_sha256':h(Path('keys')/(case+'.md')),'elapsed_seconds':cp['elapsed_seconds'],'unresolved_leads':len(cp['unresolved_leads'])})
    s=read(p/'blind-evaluation/support.json'); g=read(p/'blind-evaluation/scores.json')
    assert s['key_sha256']==common['key_sha256'] and s['packet_sha256']==m['packet_sha256']
    for name,val in g['hashes'].items(): assert h(Path(name))==val
    support={b['id']:b['support'] for b in s['blocks']}
    assert set(support)=={f'{i:02d}' for i in range(1,13)} and set(support.values())<={'full','partial','absent'}
    labels={lab:v['path'].split('/')[1] for lab,v in mapping[case].items()}
    assert set(labels.values())=={'ordinary','targeted'}
    blocks=[]
    for b in g['blocks']:
        r={'id':b['id'],'common_support':support[b['id']]}
        for lab,arm in labels.items():
            val=b[lab]; assert val in (0,.5,1);r[arm]=val
        r['delta']=r['targeted']-r['ordinary']; blocks.append(r)
    assert len(blocks)==12 and {b['id'] for b in blocks}==set(support)
    assert set(g['totals'])>=set(labels)
    rec={'case':case,'common':common,'blocks':blocks,'max':12,'support_sha256':h(p/'blind-evaluation/support.json'),'scores_sha256':h(p/'blind-evaluation/scores.json')}
    for label,arm in labels.items():
        a=p/arm; receipt=read(a/'receipt.json'); ah=h(a/'answer.md')
        assert ah==receipt['answer_sha256']==h(Path('blind')/p/(label+'.md'))==mapping[case][label]['sha256']
        assert receipt['packet_sha256']==m['packet_sha256'] and receipt['packet_bytes']==m['packet_bytes']
        score=sum(b[arm] for b in blocks); assert score==g['totals'][label]
        raw=load_records(R/a/'raw'); budget=validate_records(raw)
        assert budget['calls']==receipt['external_retrieval_calls']
        armrec={'score':score,'elapsed_seconds':receipt['elapsed_seconds'],'research_elapsed_seconds':receipt['research_elapsed_seconds'],'synthesis_elapsed_seconds':receipt['synthesis_elapsed_seconds'],'answer_sha256':ah,'budget':budget,'stop_reason':receipt['stop_reason']}
        for r in raw: assert dt(receipt['started_at'])<=dt(r['start'])<=dt(r['end'])<=dt(receipt['finished_at'])
        if arm=='targeted':
            d=read(a/'lead-decision.json'); assert d['decision'] in ('follow_up','abstain')
            assert dt(receipt['started_at'])<=dt(d['decided_at'])
            if raw: assert dt(d['decided_at'])<=dt(raw[0]['start'])
            focused_record=receipt['focused_calls']; focused=len(focused_record) if isinstance(focused_record,list) else focused_record; assert 0<=focused<=3 and focused<=budget['calls']
            if isinstance(focused_record,list): assert focused_record==list(range(1,focused+1))
            assert d['decision']!='abstain' or focused==0
            if d['decision']=='follow_up':
                assert 1<=focused<=3
                l=read(a/'lead-resolution.json'); assert len(l['focused_calls'])==focused
                assert [x['index'] if isinstance(x,dict) else x for x in l['focused_calls']]==list(range(1,focused+1))
                assert dt(raw[focused-1]['end'])<=dt(l['resolved_at'])
                if len(raw)>focused: assert dt(l['resolved_at'])<=dt(raw[focused]['start'])
            armrec.update({'decision':d['decision'],'lead':d.get('selected_lead_identifier'),'focused_calls':focused,'lead_phase_seconds':receipt['lead_phase_seconds']})
        rec[arm]=armrec
    rec['subsets']={}
    for name in ('full','partial','absent'):
        subset=[b for b in blocks if b['common_support']==name]; rec['subsets'][name]={'max':len(subset),'ordinary':sum(b['ordinary'] for b in subset),'targeted':sum(b['targeted'] for b in subset),'delta':sum(b['delta'] for b in subset)}
    rec['delta']=rec['targeted']['score']-rec['ordinary']['score'];rec['extra_seconds']=rec['targeted']['elapsed_seconds']-rec['ordinary']['elapsed_seconds']
    out['cases'].append(rec)
total={'max':24,'common_seconds':sum(x['common']['elapsed_seconds'] for x in out['cases']),'common_calls':sum(x['common']['calls'] for x in out['cases'])}
for arm in ('ordinary','targeted'):
    total[arm]={k:sum(x[arm][k] for x in out['cases']) for k in ('score','elapsed_seconds','research_elapsed_seconds','synthesis_elapsed_seconds')}
    total[arm]['calls']=sum(x[arm]['budget']['calls'] for x in out['cases']); total[arm]['result_bytes']=sum(x[arm]['budget']['serialized_result_bytes'] for x in out['cases'])
    total[arm]['common_plus_continuation_seconds']=total['common_seconds']+total[arm]['elapsed_seconds']
total['delta']=total['targeted']['score']-total['ordinary']['score']
total['extra_seconds']=total['targeted']['elapsed_seconds']-total['ordinary']['elapsed_seconds']
total['stage_overhead_percent']=100*(total['targeted']['elapsed_seconds']/total['ordinary']['elapsed_seconds']-1)
total['common_plus_continuation_overhead_percent']=100*(total['targeted']['common_plus_continuation_seconds']/total['ordinary']['common_plus_continuation_seconds']-1)
total['subsets']={name:{k:sum(x['subsets'][name][k] for x in out['cases']) for k in ('max','ordinary','targeted','delta')} for name in ('full','partial','absent')}
out['total']=total
(R/'aggregate.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(total,indent=2))

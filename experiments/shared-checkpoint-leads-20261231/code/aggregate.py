"""Verify sealed trials and produce sanitized public summary from private artifacts."""
import hashlib, json
from datetime import datetime
from pathlib import Path
R=Path(__file__).resolve().parents[1]
def read(p): return json.loads((R/p).read_text())
def digest(p): return hashlib.sha256((R/p).read_bytes()).hexdigest()
def dt(s): return datetime.fromisoformat(s.replace("Z","+00:00"))
mapping=read('private-arm-map.json')
out={'experiment':'shared-checkpoint-leads-20261231','scope':'fixed public-source checkpoint; no live AskRigor finalizer','model':'Sol high','cases':[]}
for c in ('C1','C2'):
    p=Path(c)
    cp=read(p/'checkpoint/freeze.json'); packet=p/'shared-input/packet.md'
    s=read(p/'blind-evaluation/support.json'); g=read(p/'blind-evaluation/scores.json')
    assert digest(packet)==cp.get('packet_sha256',read(p/'shared-input/manifest.json')['packet_sha256'])==s['packet_sha256']
    assert digest(Path('keys')/(c+'.md'))==s['key_sha256']
    assert len(s['blocks'])==12 and all(b.get('support',b.get('classification'))=='full' for b in s['blocks'])
    labels={a: v['path'].split('/')[1] for a,v in mapping[c].items()}
    assert set(labels.values())=={'ordinary','targeted'}
    if c=='C1':
        d=g['digests']
        for k,v in {'key_sha256':digest(Path('keys')/(c+'.md')),'packet_sha256':digest(packet),'manifest_sha256':digest(p/'shared-input/manifest.json'),'frozen_support_sha256':digest(p/'blind-evaluation/support.json'),'A_sha256':digest(Path('blind')/p/'A.md'),'B_sha256':digest(Path('blind')/p/'B.md')}.items(): assert d[k]==v
    else:
        for f,v in g['hashes'].items(): assert digest(Path(f))==v
    blocks=[]
    for b in g['blocks']:
        rec={'block':b.get('id',b.get('block'))}
        for label,arm in labels.items():
            value=b[label]; value=value['score'] if isinstance(value,dict) else value
            assert value in (0,.5,1); rec[arm]=value
        rec['delta']=rec['targeted']-rec['ordinary']; blocks.append(rec)
    assert len(blocks)==12 and {b['block'] for b in blocks}=={f'{i:02d}' for i in range(1,13)}
    record={'case':c,'common':{'packet_sha256':digest(packet),'packet_bytes':(R/packet).stat().st_size,'key_sha256':s['key_sha256'],'elapsed_seconds':cp['elapsed_seconds'],'calls':cp.get('public_search_read_calls',cp.get('public_web_calls')),'fully_supported_blocks':12},'blocks':blocks,'score_max':12,'evaluation_sha256':digest(p/'blind-evaluation/scores.json'),'support_sha256':digest(p/'blind-evaluation/support.json')}
    for label,arm in labels.items():
        a=p/arm; receipt=read(a/'receipt.json'); ah=digest(a/'answer.md')
        assert ah==receipt['answer_sha256']==digest(Path('blind')/p/(label+'.md'))==mapping[c][label]['sha256']
        assert receipt['packet_sha256']==digest(packet) and receipt['packet_bytes']==(R/packet).stat().st_size
        score=sum(b[arm] for b in blocks)
        assert score==(g['sums']['full_key'][label] if c=='C1' else g['totals'][label])
        record[arm]={'score':score,'elapsed_seconds':receipt['elapsed_seconds'],'calls':receipt['external_retrieval_calls'],'answer_sha256':ah}
        if arm=='ordinary': assert receipt['external_retrieval_calls']==0
        else:
            lead=read(a/'lead-decision.json'); findings=read(a/'new-evidence/findings.json'); files=sorted((R/a/'new-evidence').glob('[0-9]*.json'))
            assert lead==receipt['lead_decision'] and len(files)==receipt['external_retrieval_calls']<=4
            last=dt(lead['decided_at']); subcommands=0
            for f in files:
                raw=json.loads(f.read_text()); assert last<=dt(raw['start'])<=dt(raw['end']); last=dt(raw['end'])
                subcommands+=sum(len(x) for x in raw['arguments'].values() if isinstance(x,list))
            assert last<=dt(findings['completed_at'])<=dt(receipt['finished_at'])
            record[arm].update({'selected_lead':findings['selected_lead'],'lead_phase_seconds':receipt['timing']['incremental_followup_elapsed_seconds'],'retrieval_subcommands':subcommands,'read_depth':findings['read_depth'],'directly_attributable_rubric_gain':0})
    record['score_delta']=record['targeted']['score']-record['ordinary']['score']
    record['extra_draft_seconds']=record['targeted']['elapsed_seconds']-record['ordinary']['elapsed_seconds']
    out['cases'].append(record)
out['total']={'score_max':24,'common_seconds':sum(x['common']['elapsed_seconds'] for x in out['cases']),'common_calls':sum(x['common']['calls'] for x in out['cases']),'fully_supported_blocks':24}
for arm in ('ordinary','targeted'):
    out['total'][arm]={k:sum(x[arm][k] for x in out['cases']) for k in ('score','elapsed_seconds','calls')}
    out['total'][arm]['common_plus_draft_seconds']=out['total']['common_seconds']+out['total'][arm]['elapsed_seconds']
t=out['total']; b=t['ordinary']; a=t['targeted']; t.update({'score_delta':a['score']-b['score'],'extra_seconds':a['elapsed_seconds']-b['elapsed_seconds'],'draft_overhead_percent':100*(a['elapsed_seconds']/b['elapsed_seconds']-1),'common_plus_draft_overhead_percent':100*(a['common_plus_draft_seconds']/b['common_plus_draft_seconds']-1),'directly_attributable_rubric_gain':0})
(R/'aggregate.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(t,indent=2))

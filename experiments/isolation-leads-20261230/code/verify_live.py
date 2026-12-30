#!/usr/bin/env python3
"""Verify accepted choices and exact passing output; no invented finalizer receipt."""
import json,pathlib,argparse
from verify_pair import check,sha,missing_trace
P=pathlib.Path
def menu_exact(d, frozen, transport):
 x=json.loads((d/'menu.json').read_text());a=x['args'].get('later_inputs',x['args'])['researchMenu'];r=x['result']['structuredContent']['researchMenu']
 receipt=a.get('plain_answer_receipt');assert isinstance(receipt,str) and receipt
 assert {k:v for k,v in a.items() if k!='plain_answer_receipt'}==transport['input'],'request menu metadata differs'
 assert r['tasks']==transport['accepted_tasks'] and r['went_ahead']=='all' and r['next']=='go_on' and r.get('target_matches_plain_answer') is True,'accepted menu differs'
 for i,(f,t) in enumerate(zip(frozen['tasks'],r['tasks']),1):
  assert t['n']==i and t['task']==f['task'] and t['kind']==('study_search' if f['kind']=='search' else f['kind']) and t['could_change']==f['could_change']
 assert len(r['tasks'])==len(frozen['tasks'])==5
 assert a['research_target']==frozen['research_target'] and a['person_reason']==frozen['person_reason'] and a['person_go_ahead']=='all' and a['steering_choice']==frozen['steering_choice']
 ts=[json.loads(l) for l in (d/'trace.jsonl').read_text().splitlines()];mi=next(i for i,t in enumerate(ts) if (d/t['file']).read_bytes()==(d/'menu.json').read_bytes());prior=ts[:mi]
 regs=[json.loads((d/t['file']).read_text()) for t in prior if t['kind']=='workflow']
 assert any(z['args'].get('action')=='register_plain_answer' and z['args']['plainAnswer']['researchTarget']==frozen['research_target'] and z['args']['plainAnswer']['text']==frozen['provisional_answer'] and z['result']['structuredContent'].get('ok') for z in regs)
 assert any(receipt in (d/t['file']).read_text() for t in prior if t['kind']=='workflow')
 return {'same_input_except_own_receipt':True,'same_accepted_ordered_tasks':True,'own_plain_receipt':True,'minutes': [t['minutes'] for t in r['tasks']]}
def verify(root,c):
 f=root/'menus'/f'{c}.json';m=json.loads(f.read_text());rr={arm:root/'live'/c/arm for arm in ('ordinary','targeted')};transport=json.loads((root/'menus'/f'{c}-transport.json').read_text());menus={a:menu_exact(d,m,transport) for a,d in rr.items()}
 out={'case':c,'exact_same_accepted_menu':True,'menu_sha256':sha(f.read_bytes()),'menu_transport':menus,'transport_sha256':sha((root/'menus'/f'{c}-transport.json').read_bytes()),'arms':{}}
 for arm,d in rr.items():
  b,ts,s,final=check(d,m['research_target'])
  out['arms'][arm]={'draft_sha256':sha(b),'elapsed_s':s['elapsed_s'],'status':final['status'],'receipts_verified':final.get('receipts_verified'),'receipts_rejected':final.get('receipts_rejected'),'findings_card':final.get('findings_card'),'trace_count':len(ts),'target_count':sum(t['phase']=='target' for t in ts),'target_call_s':sum((t['end_ns']-t['start_ns'])/1e9 for t in ts if t['phase']=='target'),'finalizer_calls':s['finalizer_calls'],'validated_method_audits':s.get('validated_method_audits'),'missing_trace':missing_trace(d,s,ts),'source_ids':s.get('source_ids',[])}
  assert final.get('findings_card',{}).get('status')=='absent'
  if arm=='ordinary':assert not out['arms'][arm]['target_count']
 return out
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=P);p.add_argument('case');a=p.parse_args();x=verify(a.root,a.case);(a.root/f'{a.case}-live-verification.json').write_text(json.dumps(x,indent=2)+'\n');print(json.dumps(x,indent=2))

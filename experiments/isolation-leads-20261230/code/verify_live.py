#!/usr/bin/env python3
"""Verify accepted choices and exact passing output; no invented finalizer receipt."""
import json,pathlib,argparse
from verify_pair import menu,check,sha,missing_trace
P=pathlib.Path
def verify(root,c):
 f=root/'menus'/f'{c}.json';m=json.loads(f.read_text());rr={arm:root/'live'/c/arm for arm in ('ordinary','targeted')};menus={a:menu(d,{c:m},c) for a,d in rr.items()}
 assert menus['ordinary'][:2]==menus['targeted'][:2]
 out={'case':c,'exact_same_accepted_menu':True,'menu_sha256':sha(f.read_bytes()),'menu_transport':{a:v[2] for a,v in menus.items()},'arms':{}}
 for arm,d in rr.items():
  b,ts,s,final=check(d,m['research_target'])
  out['arms'][arm]={'draft_sha256':sha(b),'elapsed_s':s['elapsed_s'],'status':final['status'],'receipts_verified':final.get('receipts_verified'),'receipts_rejected':final.get('receipts_rejected'),'findings_card':final.get('findings_card'),'trace_count':len(ts),'target_count':sum(t['phase']=='target' for t in ts),'target_call_s':sum((t['end_ns']-t['start_ns'])/1e9 for t in ts if t['phase']=='target'),'finalizer_calls':s['finalizer_calls'],'validated_method_audits':s.get('validated_method_audits'),'missing_trace':missing_trace(d,s,ts),'source_ids':s.get('source_ids',[])}
  assert final.get('findings_card',{}).get('status')=='absent'
  if arm=='ordinary':assert not out['arms'][arm]['target_count']
 return out
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=P);p.add_argument('case');a=p.parse_args();x=verify(a.root,a.case);(a.root/f'{a.case}-live-verification.json').write_text(json.dumps(x,indent=2)+'\n');print(json.dumps(x,indent=2))

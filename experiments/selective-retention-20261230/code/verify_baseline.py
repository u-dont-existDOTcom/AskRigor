#!/usr/bin/env python3
"""Verify ordinary actual live answer before any treatment and grade."""
import argparse,json,pathlib,hashlib
from verify_pair import menu,check,read,sha,missing_trace
P=pathlib.Path
def verify(root,c):
    f=root/'frozen'/f'{c}-menu.json';frozen=read(f);d=root/'raw'/c/'ordinary'
    m=menu(d,{c:frozen},c);b,ts,s,r=check(d,frozen['research_target'])
    assert not (d/'findings.jsonl').exists() and not (d/'retained-notes.md').exists()
    dst=root/'baseline'/c;dst.mkdir(mode=0o700,parents=True,exist_ok=False)
    (dst/'answer.md').write_bytes(b);(dst/'answer.md').chmod(0o600)
    out={'case':c,'draft_sha256':sha(b),'menu_sha256':sha(f.read_bytes()),'trace_packets':len(ts),'untraced_actual_packets':missing_trace(d,s,ts),'elapsed_s':s['elapsed_s'],'final_status':r['status'],'menu_verified':True,'exact_checked':True,'source_ids':s.get('source_ids',[]),'call_time_s':sum((t['end_ns']-t['start_ns'])/1e9 for t in ts),'receipts_verified':r.get('receipts_verified')}
    (root/'baseline'/f'{c}-verification.json').write_text(json.dumps(out,indent=2)+'\n');return out
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('root',type=P);a.add_argument('case');v=a.parse_args();print(json.dumps(verify(v.root,v.case),indent=2))

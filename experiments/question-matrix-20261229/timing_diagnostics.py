#!/usr/bin/env python3
"""Descriptive timing: gross primary, trace categories and M1 coordination-gap sensitivity."""
import json, pathlib, sys
root=pathlib.Path(sys.argv[1]);out={}
for case in ('M1','M2','M3'):
 row={}
 for arm in ('ordinary','matrix'):
  p=root/'raw'/case/arm
  if not (p/'summary.json').exists() or not (p/'passing-draft.md').exists():continue
  s=json.loads((p/'summary.json').read_text())
  ts=[json.loads(l) for l in (p/'trace.jsonl').read_text().splitlines()]
  by={k:sum((x['end_ns']-x['start_ns'])/1e9 for x in ts if x['kind']==k and not x.get('timing_interval_not_exact')) for k in ('workflow','search','read','finalizer')}
  counts={k:sum(x['kind']==k for x in ts) for k in by}
  # Only a descriptive coordination-gap sensitivity; cannot infer exact waiting vs work.
  pause=sum((ts[i+1]['start_ns']-x['end_ns'])/1e9 for i,x in enumerate(ts[:-1]) if case=='M1' and x['file']=='menu-attempt.json')
  row[arm]={'gross_s':s['elapsed_s'],'call_packet_seconds':by,'call_counts':counts,'unallocated_s':s['elapsed_s']-sum(by.values()),'bounded_intervals':[{'kind':x['kind'],'file':x['file'],'interval_upper_s':(x['end_ns']-x['start_ns'])/1e9} for x in ts if x.get('timing_interval_not_exact')],'M1_rejected_menu_to_next_call_gap_s':pause,'gross_minus_M1_gap_s':s['elapsed_s']-pause,'source_ids':s.get('source_ids',[]),'finalizer_calls':s['finalizer_calls']}
 if row:out[case]=row
 if len(row)==2:
  o,m=row['ordinary'],row['matrix'];out[case]['delta_gross_s']=m['gross_s']-o['gross_s'];out[case]['delta_gap_sensitivity_s']=m['gross_minus_M1_gap_s']-o['gross_minus_M1_gap_s']
print(json.dumps(out,indent=2))

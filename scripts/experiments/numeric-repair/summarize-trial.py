"""Privacy-safe narrow technical aggregate from private trial directory.
Does not read or emit blind mappings, prose, evidence quotes, raw model text or tokens.
Run only after each arm has ended; missing/partial fields stay explicit.
"""
import argparse, pathlib, json, collections, hashlib
ap=argparse.ArgumentParser();ap.add_argument("root");ap.add_argument("output")
args=ap.parse_args();root=pathlib.Path(args.root)
def read(p):return json.loads(p.read_text()) if p.exists() else None
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest() if p.exists() else None
def acquire_calls(p):
 calls=[]
 for name in ['acquire.json',*sorted((x.name for x in p.glob('continue*.json')),key=lambda n:int(n.removeprefix('continue').removesuffix('.json')) if n.removeprefix('continue').removesuffix('.json').isdigit() else 0), 'validate.json']:
  raw=read(p/name)
  if not raw:continue
  sc=raw.get('result',{}).get('structuredContent') or {}
  calls.append(dict(tool=raw.get('tool'),latency_ms=raw.get('latency_ms'),status=sc.get('status'),source_hash=sc.get('source',{}).get('content_sha256')))
 return calls
def official(work):
 results=[]
 for p in sorted(work.glob('mcp*')):
  if p.is_dir():
   s=read(p/'summary.json');m=read(p/'source-match.json')
   if s:
    results.append(dict(attempt=p.name,status=s.get('status'),validator_ms=s.get('validator_ms'),acquire_and_validation_wall_ms=s.get('acquire_and_validation_wall_ms'),calls=acquire_calls(p),exact_text_match=(m or {}).get('exact_text_match'),exhausted=(m or {}).get('exhausted'),source_hash=(m or {}).get('content_hash'),figure_status=(s.get('figures') or {}).get('status'),figure_mismatch_count=len((s.get('figures') or {}).get('mismatched',[]))))
   else:
    f=read(work/(p.name+'-failure.json')) or {};detail=f.get('detail');results.append(dict(attempt=p.name,status='no_matching_validation_receipt',calls=acquire_calls(p),error=f.get('error'),reason=detail if detail in ('source changed at validation','possibly_useful_lead','host memory guard') else 'private diagnostic retained'))
 out=read(work/'exported-frozen-validation.json')
 if out:
  results.append(dict(attempt='exported-frozen-context',status=out.get('status'),elapsed_ms=out.get('elapsed_ms'),exact_frozen_block_match=out.get('exact_frozen_block_match'),figure_status=(out.get('reported_figures_check') or {}).get('status'),figure_mismatch_count=len((out.get('reported_figures_check') or {}).get('mismatched',[]))))
 return results
def events(work):
 p=work/'jsonl'
 if not p.exists():return None
 tools=collections.Counter()
 for line in p.read_text(errors='replace').splitlines():
  try:
   d=json.loads(line);i=d.get('item',{})
   if d.get('type')=='item.completed' and i.get('type')=='mcp_tool_call':tools[(i.get('server') or '')+':'+(i.get('tool') or '')]+=1
  except json.JSONDecodeError:pass
 return dict(tools=tools,total_tool_calls=sum(tools.values()))
def phase(work):
 if not work.exists():return None
 schema=read(work/'schema-preflight.json');r=read(work/'verify-result.json')
 return dict(timing=read(work/'timing.json'),checker=read(work/'checker-summary.json'),
  schema=None if not schema else {k:schema[k] for k in ['success','elapsed_ms'] if k in schema},
  flag_codes=None if not r else dict(collections.Counter(x['kind']+':'+x['code'] for x in r['flags'])),
  official_validation=official(work),tool_events=events(work))
out=dict(frozen_manifest_sha256=digest(root/'frozen-hashes.json'),cases={})
for c in ('S1','R1','S2','R2'):
 p=root/c;packet=read(root/'artifacts'/f'{c}-packet.json');source=(packet or {}).get('study') or {}
 summary=read(p/'summary.json')
 out['cases'][c]=dict(source={k:source.get(k) for k in ('pmcid','doi','provider','format','content_sha256','document_completeness','identity_verification','extraction_access_boundary')},source_blocks=len((packet or {}).get('sources',[])),source_acquisition_attempts=[dict(attempt=x.name,calls=acquire_calls(x)) for x in sorted((root/'artifacts').glob(c+'-source*')) if x.is_dir()],
  initial=phase(p/'initial'),repair=phase(p/'repair'),post=phase(p/'post'),
  external_cloud_author_timing=read(p/'cloud-author-timing.json'),external_cloud_repair_timing=read(p/'cloud-repair-timing.json'),
  summary=summary,blind_hash=digest(root/'blind'/c/'HASHES.json'))
pathlib.Path(args.output).write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')

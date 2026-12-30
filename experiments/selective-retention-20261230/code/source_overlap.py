#!/usr/bin/env python3
"""Compare concrete traced primary text blocks, not just same topic/menu."""
import argparse,json,hashlib,pathlib
P=pathlib.Path
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def read(p):return json.loads(p.read_text())
def blocks(root):
 out={};external=[]
 for t in [json.loads(l) for l in (root/'trace.jsonl').read_text().splitlines()]:
  if t['kind']!='read':continue
  p=root/t['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==t['sha256'];r=read(p).get('result',{})
  s=r.get('structuredContent',{})
  if isinstance(s,str):
   try:s=json.loads(s)
   except ValueError:s={}
  if not isinstance(s,dict):s={}
  if not isinstance(s.get('blocks'),list):
   for c in r.get('content',[]):
    if not isinstance(c,dict) or not isinstance(c.get('text'),str):continue
    try:v=json.loads(c['text'])
    except ValueError:continue
    if isinstance(v,dict) and isinstance(v.get('blocks'),list):s=v;break
  if isinstance(s.get('blocks'),list) and s.get('status') in ('full_text_available','partial_text_available','full_text_partial','partial_full_text','full_text'):
   for b in s['blocks']:
    txt=b.get('text') if isinstance(b,dict) else None
    if isinstance(txt,str) and txt.strip():out[sha(txt)]=str(s.get('requested_doi') or s.get('requested_pmcid') or t['unit'])
  elif t['unit'].startswith('external:'):
   # Exact whole returned external text hashes diagnostic only, because retrieval
   # ranges and wrapper metadata can differ even for same underlying article.
   external.append({'unit':t['unit'],'file':t['file'],'packet_sha256':t['sha256']})
 return out,external
def compare(root):
 a,ea=blocks(root/'ordinary');b,eb=blocks(root/'retention')
 return {'ordinary_structured_blocks':len(a),'retention_structured_blocks':len(b),'shared_exact_blocks':len(a.keys()&b.keys()),'exact_structured_block_union':len(a.keys()|b.keys()),'exact_structured_block_set_equal':a.keys()==b.keys() and bool(a),'ordinary_external_read_calls':len(ea),'retention_external_read_calls':len(eb)}
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=P);p.add_argument('output',type=P);a=p.parse_args();o=compare(a.root);a.output.write_text(json.dumps(o,indent=2)+'\n');print(json.dumps(o))

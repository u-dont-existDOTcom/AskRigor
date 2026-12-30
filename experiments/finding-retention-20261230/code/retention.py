#!/usr/bin/env python3
"""Source-bound finding notes, recorded DURING reading, not an answer verifier.

Mechanical exact quote and timing checks only. The reader judges what matters.
No planned question matrix, gap search, source fetch, final-answer score, or mandatory rewrite.
"""
import argparse,hashlib,json,time,pathlib
P=pathlib.Path
FIELDS={'estimate','precision','denominator','population','comparison','outcome','time','scale_unit','qualifier'}
def sha(x):return hashlib.sha256(x if isinstance(x,bytes) else x.encode()).hexdigest()
def read(p):return json.loads(P(p).read_text())
def dump(p,x):
 p=P(p);p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n');p.chmod(0o600)
def trace(root):return [json.loads(l) for l in (root/'trace.jsonl').read_text().splitlines()]
def exact(root,t):
 p=(root/t['file']).resolve();assert root.resolve() in p.parents and p.is_file()
 b=p.read_bytes();assert sha(b)==t['sha256'],'source packet bytes changed';return json.loads(b)
def strings(x):
 if isinstance(x,str):
  yield x
  if x.lstrip().startswith(('{','[')):
   try:v=json.loads(x)
   except (ValueError,TypeError):return
   if not isinstance(v,str):yield from strings(v)
 elif isinstance(x,list):
  for v in x:yield from strings(v)
 elif isinstance(x,dict):
  for v in x.values():yield from strings(v)
def direct_strings(pkt):
 """Only source text blocks or external actual text results; not request args/audit summaries."""
 r=pkt['result'];s=r.get('structuredContent') if isinstance(r,dict) else None
 if isinstance(s,str):
  try:s=json.loads(s)
  except ValueError:s=None
 if isinstance(s,dict) and isinstance(s.get('blocks'),list):
  for b in s['blocks']:
   if isinstance(b,dict) and isinstance(b.get('text'),str):yield b['text']
  return
 if isinstance(r,dict):
  for c in r.get('content',[]):
   if not isinstance(c,dict) or not isinstance(c.get('text'),str):continue
   t=c['text']
   try:z=json.loads(t)
   except ValueError:z=None
   if isinstance(z,dict) and isinstance(z.get('blocks'),list):
    for b in z['blocks']:
     if isinstance(b,dict) and isinstance(b.get('text'),str):yield b['text']
   else:yield t
 # Direct web tool responses can be structured text rather than content, but this must
 # be a traced external direct read, never discovery or a method audit.
def events(root):
 p=root/'findings.jsonl'
 return [json.loads(l) for l in p.read_text().splitlines()] if p.exists() else []
def validate_batch(root,ts,prior,batch,ns):
 assert isinstance(batch,dict) and set(batch)=={'unit','note','findings'}
 unit=batch['unit'];assert unit and batch['note'].strip() and isinstance(batch['findings'],list)
 # Capture after actual reading and before a different substantive read; previous
 # research tools/search are allowed but no capture retroactively after another source.
 prior_reads=[t for t in ts if t['kind']=='read' and t['end_ns']<=ns]
 assert prior_reads and prior_reads[-1]['unit']==unit,'capture must be during logical unit reading'
 refs={t['file']:t for t in prior_reads if t['unit']==unit}
 old={f['id'] for b in prior for f in b['findings']};seen=set()
 quote_cache={}
 for f in batch['findings']:
  assert set(f)=={'id','file','source','location','finding','context','quote'}
  assert f['id'] and f['id'] not in old|seen;seen.add(f['id'])
  assert all(isinstance(f[k],str) and f[k].strip() for k in ('file','source','location','finding','quote'))
  assert isinstance(f['context'],dict) and set(f['context'])<=FIELDS
  assert all(isinstance(v,str) and v.strip() for v in f['context'].values())
  assert len(f['finding'])<=700 and len(f['quote'])<=1800
  t=refs[f['file']];assert t['end_ns']<=ns
  assert 'audit' not in pathlib.Path(t['file']).name.lower(),'audit summary is not source passage'
  if f['file'] not in quote_cache:
   pkt=exact(root,t);quote_cache[f['file']]=list(direct_strings(pkt))
  assert any(f['quote'] in txt for txt in quote_cache[f['file']]),('quote missing from direct source text',f['id'])
 return len(seen)
def capture(root,batchfile):
 root=P(root);ns=time.monotonic_ns();b=read(batchfile);ts=trace(root);old=events(root);assert not (root/'retained-notes.md').exists(),'notes already rendered'
 assert not old or old[-1]['captured_ns']<=ns
 n=validate_batch(root,ts,old,b,ns);p=root/'findings.jsonl'
 with p.open('a') as f:f.write(json.dumps({**b,'captured_ns':ns},ensure_ascii=False)+'\n')
 p.chmod(0o600);return {'unit':b['unit'],'retained':n,'total':sum(len(x['findings']) for x in events(root))}
def format_notes(bs):
 lines=['# Source-linked working notes (not an evidence audit or answer)','']
 for b in bs:
  lines.extend([f"## {b['unit']}",b['note'],''])
  for f in b['findings']:
   lines.append(f"- {f['finding']} ({f['source']}; {f['location']}; {f['file']})")
   if f['context']:lines.append('  '+ '; '.join(f'{k}: {v}' for k,v in f['context'].items()))
  lines.append('')
 return '\n'.join(lines)+'\n'
def render(root):
 root=P(root);ns=time.monotonic_ns();bs=events(root);assert bs and any(b['findings'] for b in bs)
 assert not (root/'retained-notes.md').exists()
 p=root/'retained-notes.md';p.write_text(format_notes(bs));p.chmod(0o600)
 x={'render_ns':ns,'notes_sha256':sha(p.read_bytes()),'journal_sha256':sha((root/'findings.jsonl').read_bytes()),'record_count':sum(len(b['findings']) for b in bs)}
 dump(root/'render.json',x);return x
def verify(root):
 root=P(root);bs=events(root);ts=trace(root);prior=[];assert bs
 for b in bs:
  ns=b['captured_ns'];batch={k:v for k,v in b.items() if k!='captured_ns'};validate_batch(root,ts,prior,batch,ns);assert not prior or prior[-1]['captured_ns']<=ns;prior.append(b)
 x=read(root/'render.json');p=root/'retained-notes.md'
 assert p.read_text()==format_notes(bs) and sha(p.read_bytes())==x['notes_sha256'] and sha((root/'findings.jsonl').read_bytes())==x['journal_sha256']
 assert x['record_count']==sum(len(b['findings']) for b in bs)
 finals=[t for t in ts if t['kind']=='finalizer'];assert finals
 assert max(b['captured_ns'] for b in bs)<=x['render_ns']<=finals[0]['start_ns']
 return {'batches':len(bs),'records':x['record_count'],'units':len({b['unit'] for b in bs}),'source_quote_provenance':'exact','capture_before_next_source':'verified','render_before_first_finalizer':'verified'}
def main():
 a=argparse.ArgumentParser();a.add_argument('command',choices=['capture','render','verify']);a.add_argument('root',type=P);a.add_argument('batch',nargs='?',type=P);p=a.parse_args()
 r=capture(p.root,p.batch) if p.command=='capture' else (render(p.root) if p.command=='render' else verify(p.root))
 print(json.dumps(r,ensure_ascii=False))
if __name__=='__main__':main()

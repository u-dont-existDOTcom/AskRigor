"""Fallback only when guarded subscription CLI unavailable due independent owner jobs.
Consumes model-authored JSON persisted privately on owner's laptop. No model API call.
Use the same frozen source packet, compact prompt, verifier, patch bounds, official
schema/actual loopback validator, and blinded packets. Timing is observed interactive
wall, NOT comparable CLI inference. Author token counts unavailable.
"""
import trial as t
import sys, pathlib, time
P=t.P
def verify_frozen():
 for path,h in t.jread(P/'frozen-hashes.json').items():assert t.digest(P/path)==h,('frozen file changed',path)
def initial(k,raw_path,start_ms):
 verify_frozen()
 root=P/k;root.mkdir(exist_ok=True);pre=root/'initial';pre.mkdir(exist_ok=False)
 raw=t.jread(pathlib.Path(raw_path));a={key:value for key,value in raw.items() if key!='ledger'};ledger=raw.get('ledger')
 t.jwrite(pre/'timing.json',dict(surface='interactive cloud ChatGPT author',elapsed_wall_ms=round(time.time()*1000-int(start_ms)),usage=None,prompt_hash=t.digest(P/'artifacts'/f'{k}-initial.prompt.txt'),raw_input_hash=t.digest(pathlib.Path(raw_path))))
 t.jwrite(pre/'compact.json',a);t.jwrite(pre/'ledger.json',ledger)
 result=t.checker(pre,'verify',dict(audit=a,ledger=ledger,packet=t.fresh.packet(k)))
 if any(x.get('field') for x in result['flags']) and isinstance(ledger,list):
  repair=root/'repair';repair.mkdir(exist_ok=False)
  (repair/'prompt.txt').write_text(t.patch_prompt(k,a,ledger,result))
  t.log('REPAIR_PROMPT_READY',k,t.digest(repair/'prompt.txt'))
 t.normalized(k,pre,a)
def post(k,raw_path=None,start_ms=None):
 verify_frozen()
 root=P/k;pre=root/'initial';post=root/'post';post.mkdir(exist_ok=False)
 a=t.jread(pre/'compact.json');ledger=t.jread(pre/'ledger.json');result=t.jread(pre/'verify-result.json')
 after=a;after_ledger=ledger;attempt='not_triggered_no_repairable_flags'
 if raw_path is not None:
  repair=root/'repair';raw=t.jread(pathlib.Path(raw_path))
  t.jwrite(repair/'timing.json',dict(surface='interactive cloud ChatGPT repair author',elapsed_wall_ms=round(time.time()*1000-int(start_ms)),usage=None,prompt_hash=t.digest(repair/'prompt.txt'),raw_input_hash=t.digest(pathlib.Path(raw_path))))
  attempt='invoked'
  try:
   assert set(raw)=={'patches'}
   patched=t.checker(repair,'repair',dict(audit=a,ledger=ledger,flags=result['flags'],patches=raw['patches']))
   after=patched['audit'];after_ledger=patched['ledger'];attempt='applied'
  except Exception as e:
   t.jwrite(root/'repair-failure.json',dict(error=type(e).__name__,detail=str(e)[:1000]));attempt='failed_preserved_initial'
 t.jwrite(post/'compact.json',after);t.jwrite(post/'ledger.json',after_ledger)
 result2=t.checker(post,'verify',dict(audit=after,ledger=after_ledger,packet=t.fresh.packet(k)))
 t.normalized(k,post,after)
 changed=[]
 for group in a:
  if a[group]==after.get(group):continue
  if group in ('figures','domains','claims'):
   for i,(r1,r2) in enumerate(zip(a[group],after[group],strict=True)):
    for j,(v1,v2) in enumerate(zip(r1,r2,strict=True)):
     if v1!=v2:changed.append([group,i,j])
  else:changed.append([group])
 t.jwrite(root/'summary.json',dict(surface='interactive cloud author; token usage unavailable; not CLI-comparable',repair=attempt,changed_audit_paths=changed,ledger_changed=ledger!=after_ledger,initial_flags=len(result['flags']),post_flags=len(result2['flags']),fallback='not automatically invoked; independent materiality determination required',initial_hash=t.digest(pre/'compact.json'),post_hash=t.digest(post/'compact.json'),initial_ledger_hash=t.digest(pre/'ledger.json'),post_ledger_hash=t.digest(post/'ledger.json')))
 t.freeze_blind(k,root,pre,post)
if __name__=='__main__':
 if sys.argv[1]=='initial':initial(*sys.argv[2:])
 elif sys.argv[1]=='post':post(*sys.argv[2:])

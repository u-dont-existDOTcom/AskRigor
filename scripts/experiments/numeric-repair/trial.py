"""Trial runner. Run in a private directory with copies of the prior fresh.py/run.py,
mcp-trial.mjs, schema-preflight.mjs, study-rubric.md, review-rubric.md and node_modules.
Never publish raw packets, source text or model responses.
"""
import fresh, run as prior
import copy, json, pathlib, os, time, sys, subprocess, re, secrets, hashlib

P=pathlib.Path(__file__).resolve().parent
os.umask(0o077)
jwrite=prior.jwrite
jread=prior.jread
log=fresh.log
fresh.CASES={
 "S1":{"pmcid":"PMC9566036","doi":"10.3390/ijerph191912905","title":"Randomized Controlled Trial of the Cholera-Hospital-Based-Intervention-for-7-Days (CHoBI7) Cholera Rapid Response Program to Reduce Diarrheal Diseases in Bangladesh.","type":"study","question":"What does this randomized controlled trial establish about CHoBI7 and diarrheal disease in Bangladesh, and what are its limits?"},
 "R1":{"pmcid":"PMC10666047","doi":"10.3389/fpubh.2023.1256007","title":"Levels of handwashing and vaccine uptake in Kenya, Uganda, and Tanzania to prevent and control COVID-19: a systematic review and meta-analysis.","type":"review","question":"What does this systematic review and meta-analysis establish about handwashing and vaccine uptake in Kenya, Uganda, and Tanzania, and what are its limits?"},
 "S2":{"pmcid":"PMC9965996","doi":"10.3390/ijerph20043208","title":"A Three-Armed Randomized Controlled Trial to Evaluate the Effectiveness, Acceptance, and Negative Effects of StudiCare Mindfulness, an Internet- and Mobile-Based Intervention for College Students with No and On Demand Guidance.","type":"study","question":"What does this three-armed randomized controlled trial establish about StudiCare Mindfulness, acceptance, and negative effects among college students, and what are its limits?"},
 "R2":{"pmcid":"PMC8948774","doi":"10.3390/ijerph19063666","title":"The Impact of School Meal Programs on Educational Outcomes in African Schoolchildren: A Systematic Review.","type":"review","question":"What does this systematic review establish about school meal programs and educational outcomes in African schoolchildren, and what are its limits?"},
}
CASES=fresh.CASES
LEDGER="""Additional experimental numeric ledger (same audit requirements and schema unchanged). Add a top-level "ledger" array beside the compact audit keys. It accompanies the audit, not part of the official schema. Every figures row MUST have a ledger entry for its reported (index 2) field and for a non-null recomputed (index 3) field. Also, in either review or study, choose decision-important numerical tokens in domain findings and claim/reason text (aim 15–30 review numbers, avoid needless repetition in studies), and link each to an exact field. Do NOT invent a number or use an unrelated occurrence, even if the digits match. A ledger entry has:
{"field":["figures",0,2], "token":"20", "label":"randomized", "kind":"reported","anchor":{"block":3,"quote":"20 randomized participants","token":"20","label":"randomized","unit":"participants"},"context":"exact","dimensions":{"group":{"source":"intervention","target":"intervention"}}}.
field is zero-indexed compact JSON path ["figures",i,2 or 3], ["domains",i,1], ["claims",i,0 or 2]. token is exact single output number (including % when printed; no compounds), label is an exact substring of the figure label or prose field. anchor.block is the integer source alias. anchor.quote must be an EXACT contiguous excerpt (copy verbatim; ideally short and unique) from that source, with single exact numeric anchor.token and exact anchor.label inside it; if the quote contains multiple numerical occurrences and no exact table coordinate, context is unresolved (choose narrower exact quote if genuinely binds label and value), and anchor.unit is the actual measurement unit. For printed values use the entire figure label as ledger label and the identical exact source label. A generic substring common to both labels does NOT establish the binding. If a full figure label differs from exact source wording, use context unresolved; choose concise complete source-exact labels when feasible. For prose include literal dimensions (metric/group/unit/time/denominator) wherever possible; when the target is a larger sentence its semantic scope remains unverified, especially without dimensions. Token identical to what is printed. Use context "unresolved" if token or contextual metric/group/time/denominator meaning cannot be matched literally. Only "exact" if the actual label and dimensions match and no semantic ambiguity; a numeric occurrence alone is never enough. dimensions optional map of metric/group/unit/time/denominator/row/column, each an exact literal pair source within quote and target within figure label or prose. If table rendered as pipe-separated or tab-separated rows add anchor.cell={"delimiter":"|","header":"exact complete line","row":"exact complete line","column":0,"rowLabel":"exact first-cell text","columnLabel":"exact header-cell text"}; column is zero-indexed (first cell=0). Never fabricate a table or infer column if source layout is not exact; instead mark unresolved.
For calculated fields kind="derived", no anchor, instead "operation":"sum"|"difference"|"ratio"|"percentage", "inputs":[anchor objects in order], and "unit":"participants" or "ratio" or "%" as appropriate. All exact input quotes/labels/tokens and units are required. Only declared compatible-unit input counts for sum/difference/ratio/percentage. The output token must be the computed numeric output, never an input value. Numeric result must match at its printed precision. Do not declare a computation if inputs/units not available. The existing figures worked_out or recomputed field must agree. If an actual figure is derived, use its true calculated output numeric string in reported (index 2), not an input; include worked_out per existing instructions. Leave recomputed null if there is no valid anchored calculation. Source-label matching and arithmetic are tested by code, but semantic interpretation is not proven. If a number is legitimately uncertain, make its scope/uncertainty explicit and use context unresolved. All evidence IDs remain exact aliases. JSON only."""
def initial_prompt(k):
 base=prior.compact_prompt(k) if CASES[k]['type']=='study' else fresh.review_prompt(k)
 marker="STUDY: " if CASES[k]['type']=='study' else "REVIEW: "
 # insert ledger instructions before source, not after source data
 ix=base.index(marker)
 return base[:ix]+LEDGER+"\n"+base[ix:]
def digest(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def prepare():
 (P/'artifacts').mkdir(exist_ok=True);(P/'blind').mkdir(exist_ok=True)
 plan=dict(cases=CASES,model='gpt-6.2-sol high subscription CLI',order=list(CASES),selection='fresh Europe PMC metadata title/query before reading results or model call; no answer keys; S1 PMC7989202 and S2 PMC10719295 excluded solely because actual full-text access failed; replaced by distinct metadata-verified reserve RCTs before any inference',source='complete original verified MCP blocks',repair='one targeted model repair only for flagged existing fields; preserve others; material unresolved explicitly report, no silent fallback',schema='exact previous V2 compact plus ledger; actual MCP source validator')
 if not (P/'frozen-plan.json').exists():jwrite(P/'frozen-plan.json',plan)
 else:assert jread(P/'frozen-plan.json')==plan
 for k in CASES:
  fresh.guard()
  if not (P/'artifacts'/f'{k}-packet.json').exists():
   dest=P/'artifacts'/f'{k}-source';n=0
   while dest.exists():n+=1;dest=P/'artifacts'/f'{k}-source-attempt{n}'
   try:fresh.mcp(k,dest)
   except Exception as e:
    log(k,"ACQUISITION_FAILED",type(e).__name__,str(e));continue
  prompt=initial_prompt(k)
  (P/'artifacts'/f'{k}-initial.prompt.txt').write_text(prompt)
 if not all((P/'artifacts'/f'{k}-packet.json').exists() for k in CASES):
  log("PREPARE_INCOMPLETE");raise SystemExit(2)
 files=[P/'frozen-plan.json',P/'trial.py',P/'fresh.py',P/'run.py',P/'numeric-ledger.mts',P/'numeric-ledger-cli.mts',P/'numeric-ledger.test.mts',P/'mcp-trial.mjs',P/'schema-preflight.mjs',P/'study-rubric.md',P/'review-rubric.md',*sorted((P/'artifacts').glob('*-packet.json')),*sorted((P/'artifacts').glob('*.prompt.txt'))]
 jwrite(P/'frozen-hashes.json',{str(f.relative_to(P)):digest(f) for f in files})
 log('FROZEN',digest(P/'frozen-hashes.json'))
def guarded_invoke(work,prompt):
 # Preserve unrelated owner workloads; never kill another process.
 deadline=time.monotonic()+300
 while True:
  fresh.guard()
  n=int(subprocess.run(['pgrep','-c','-f','^codex exec'],capture_output=True,text=True).stdout.strip() or 0)
  if not n:break
  log('WAIT_UNRELATED_CODEX',n)
  if time.monotonic()>=deadline:raise RuntimeError('unrelated Codex work still active; no concurrent trial inference')
  time.sleep(15)
 work.mkdir(exist_ok=False,parents=True)
 (work/'prompt.txt').write_text(prompt)
 env=os.environ.copy()
 for key in list(env):
  if re.search(r'(^|_)(API_KEY|AUTH_TOKEN|OAUTH_TOKEN)$',key):env.pop(key,None)
 raw=work/'audit.raw.txt'
 cmd=['systemd-run','--user','--scope','--quiet','-p','MemoryMax=1536M','-p','MemorySwapMax=256M','--','codex','exec','--ignore-user-config','--ephemeral','--skip-git-repo-check','--sandbox','read-only','--disable','shell_tool','--disable','enable_mcp_apps','-m','gpt-6.2-sol','-c','model_reasoning_effort="high"','--json','-o',str(raw),'-']
 log('START',work.parent.name,work.name);start=time.monotonic();rc=None
 with (work/'jsonl').open('wb') as logf,(work/'stderr').open('wb') as err:
  try:rc=subprocess.run(cmd,input=prompt.encode(),stdout=logf,stderr=err,cwd=work,env=env,timeout=420).returncode
  finally:
   usage=[]
   for line in (work/'jsonl').read_text(errors='replace').splitlines():
    try:
     e=json.loads(line)
     if e.get('type')=='turn.completed' and e.get('usage') is not None:usage.append(e['usage'])
    except json.JSONDecodeError:pass
   timing=dict(ms=round((time.monotonic()-start)*1000),exit=rc,prompt_bytes=len(prompt.encode()),raw_output_bytes=raw.stat().st_size if raw.exists() else None,usage=usage)
   jwrite(work/'timing.json',timing);log('DONE',work.parent.name,work.name,timing)
 if rc:raise RuntimeError(f'invocation exit {rc}')
 s=raw.read_text().strip()
 if s.startswith(chr(96)*3):s=s.split('\n',1)[1].rsplit(chr(96)*3,1)[0]
 return json.loads(s)
def checker(work,mode,payload):
 src=work/(mode+'-input.json');dst=work/(mode+'-result.json')
 jwrite(src,payload);start=time.monotonic()
 rc=subprocess.run(['node',str(P/'numeric-ledger-cli.mts'),mode,str(src),str(dst)],cwd=P,capture_output=True,timeout=30)
 (work/(mode+'-stdout')).write_bytes(rc.stdout);(work/(mode+'-stderr')).write_bytes(rc.stderr)
 log(work.parent.name,work.name,mode,rc.returncode)
 if rc.returncode:raise RuntimeError(mode+' failed: '+rc.stderr.decode(errors='replace')[:300])
 result=jread(dst)
 if mode=='verify':
  summary=dict(core_ms=result['elapsedMs'],process_ms=round((time.monotonic()-start)*1000),deterministic=sum(x['kind']=='deterministic' for x in result['flags']),contextual=sum(x['kind']=='contextual' for x in result['flags']),flagged_fields=len({str(x.get('field')) for x in result['flags']}),entries=len(result['checked']),uncovered_prose_occurrences=len(result.get('uncoveredProse',[])))
  jwrite(work/'checker-summary.json',summary);log('CHECK',work.parent.name,work.name,summary)
 return result
def normalized(k,work,a):
 start=time.monotonic()
 try:out,warnings=prior.expand(k,a) if CASES[k]['type']=='study' else fresh.expand_review(k,a)
 except Exception as e:
  jwrite(work/'expansion-failure.json',{'error':type(e).__name__,'detail':str(e)[:1000]});log(k,work.name,'EXPANSION_FAILED',type(e).__name__,str(e)[:100]);return None
 jwrite(work/'normalized.json',out)
 jwrite(work/'expansion.json',dict(ms=round((time.monotonic()-start)*1000),warnings=warnings,domains=len(out['domain_findings'])))
 rc=subprocess.run(['node',str(P/'schema-preflight.mjs'),str(work),CASES[k]['type']],cwd=P,capture_output=True,timeout=30)
 (work/'preflight.stdout').write_bytes(rc.stdout);(work/'preflight.stderr').write_bytes(rc.stderr)
 log(k,work.name,'SCHEMA',rc.returncode)
 try:fresh.mcp(k,work/'mcp',out)
 except Exception as e:
  jwrite(work/'mcp-failure.json',{'error':type(e).__name__,'detail':str(e)[:1000]});log(k,work.name,'MCP_FAILED',type(e).__name__,str(e)[:100])
 return out
def patch_prompt(k,a,ledger,result):
 source=fresh.packet(k)['sources'];targets={}
 for flag in result['flags']:
  path=flag.get('field')
  if path is None:continue
  key=json.dumps(path)
  if key not in targets:targets[key]={'field':path,'flags':[],'existing_ledger':[]}
  targets[key]['flags'].append(flag)
 aliases=set()
 for target in targets.values():
  path=target['field'];r=a[path[0]][path[1]]
  target['value']=r if len(path)==2 else r[path[2]]
  for i,e in enumerate(ledger):
   if not isinstance(e,dict):continue
   f=e.get('field')
   if f==path or isinstance(f,list) and len(path)==2 and f[:2]==path:
    target['existing_ledger'].append({'index':i,'entry':e,'was_flagged':any(z.get('entry')==i for z in result['flags'])})
    anchors=[e.get('anchor'),*(e.get('inputs') or [])]
    aliases.update(x.get('block') for x in anchors if isinstance(x,dict) and isinstance(x.get('block'),int))
  if path[0]=='figures':
   aliases.add(r[1]);w=r[7] if len(r)>7 else None
   if isinstance(w,list) and len(w)==2:aliases.update(x[0] for x in w[1] if isinstance(x,list) and len(x)==2)
  elif path[0]=='domains':aliases.update(r[2])
  elif path[0]=='claims':aliases.update(r[3])
 blocks={str(i):source[i-1]['text'] for i in sorted(x for x in aliases if isinstance(x,int) and 1<=x<=len(source))}
 instruction="""You receive ONLY flagged numeric audit fields plus exact linked source blocks. This is the sole bounded repair attempt. The checker tests literal alignment and arithmetic, not scientific semantics. Reassess whether the numeric source, unit, metric/group/timepoint/denominator, exact target label and calculation are correct. If not, replace only the existing flagged figure row (all 8 original items) or exact prose field; keep all other numbers/meaning and unflagged ledger entries exactly unchanged. Do not merely delete a numeric claim or ledger row, do not turn an input into an output. Where uncertainty persists retain the discrepancy and use context unresolved. Do not invent sources, expand scope, or add a new field. Return JSON only as an object {"patches":[{"field":["figures",0],"replacement":[...8 items...],"ledger":[...entries of just this target...]}]}. For a prose path replacement is a string. Supply complete ledger entries for the flagged target including original unflagged entries verbatim; a numeric-only sidecar correction can use unchanged replacement. No reduction in ledger entries. May omit a patch if not repairable; a remaining flag is honest. Use exact source quotes and complete figure label alignment; narrow multi-value quotes to the actual binding when available. If source phrase differs from target, contextual uncertainty is not verified by code. For review prose preserve all other material claims within the field. All source aliases are from shown blocks. Do not cite unavailable blocks or claim other context was checked."""
 return instruction+"\n"+LEDGER+"\nFLAGGED TARGETS: "+json.dumps(list(targets.values()),ensure_ascii=False)+"\nSOURCE SLICES (alias: exact original block text):\n"+'\n'.join(f'[{i}] {text}' for i,text in blocks.items())
def freeze_blind(k,root,pre,post):
 blind=P/'blind'/k;blind.mkdir(exist_ok=False)
 jwrite(blind/'SOURCE.json',fresh.packet(k));labels=['X','Y'];secrets.SystemRandom().shuffle(labels)
 for label,work in zip(labels,(pre,post)):
  out=jread(work/'normalized.json') if (work/'normalized.json').exists() else None
  jwrite(blind/(label+'.json'),dict(audit=out,numeric_ledger=jread(work/'ledger.json'),compact_audit=jread(work/'compact.json')))
 rubric=(P/('study-rubric.md' if CASES[k]['type']=='study' else 'review-rubric.md')).read_text()
 rubric+="\nNUMERIC REPAIR ADDENDUM: This is a blinded pair. Independently verify both audits' numerical targets, using ordered source aliases and exact block text. Grade all material six numerical classes per prior rubric, exact printed/derived values, metric/group/time/unit/denominator misbindings, invalid formula and source assertions. Report separately: total material numeric claims assessed, material claims represented in sidecar, sidecar correct/incorrect/ambiguous, material numbers missing, and substantive prose or conclusion errors. Count multiple fields for one material result separately only when semantically distinct, not repeated prose. Don't assume sidecar implies correctness. Identify differences by anonymized label/field path. Do not inspect outcome metadata, timing, checker flags or sealed mappings.\n"
 (blind/'RUBRIC.md').write_text(rubric);hashes={f.name:digest(f) for f in blind.iterdir()}
 jwrite(root/'SEALED-mapping.json',dict(mapping={labels[0]:'initial',labels[1]:'post'},hashes=hashes));jwrite(blind/'HASHES.json',hashes)
 log('BLIND_READY',k,str(blind),digest(blind/'HASHES.json'))
def pair(k):
 manifest=jread(P/'frozen-hashes.json')
 for path,h in manifest.items():assert digest(P/path)==h,('frozen file changed',path)
 root=P/k;root.mkdir(exist_ok=False);pre=root/'initial';post=root/'post'
 raw=guarded_invoke(pre,(P/'artifacts'/f'{k}-initial.prompt.txt').read_text())
 a=copy.deepcopy(raw);ledger=a.pop('ledger',None);jwrite(pre/'compact.json',a);jwrite(pre/'ledger.json',ledger)
 packet=fresh.packet(k);result=checker(pre,'verify',dict(audit=a,ledger=ledger,packet=packet));normalized(k,pre,a)
 valid_targets=any(x.get('field') for x in result['flags']) and isinstance(ledger,list)
 after=a;after_ledger=ledger;attempt='not_triggered_no_repairable_flags'
 if valid_targets:
  attempt='invoked'
  try:
   patches=guarded_invoke(root/'repair',patch_prompt(k,a,ledger,result))
   assert isinstance(patches,dict) and set(patches)=={'patches'},'repair must return one patches array'
   repaired=checker(root/'repair','repair',dict(audit=a,ledger=ledger,flags=result['flags'],patches=patches['patches']))
   after=repaired['audit'];after_ledger=repaired['ledger'];attempt='applied'
  except Exception as e:
   attempt='failed_preserved_initial';jwrite(root/'repair-failure.json',{'error':type(e).__name__,'detail':str(e)[:1000]});log(k,attempt,type(e).__name__,str(e)[:100])
 post.mkdir(exist_ok=False);jwrite(post/'compact.json',after);jwrite(post/'ledger.json',after_ledger)
 postresult=checker(post,'verify',dict(audit=after,ledger=after_ledger,packet=packet));normalized(k,post,after)
 changed=[]
 for group in a:
  if a[group]==after.get(group):continue
  if group in ('figures','domains','claims'):
   for i,(r1,r2) in enumerate(zip(a[group],after[group],strict=True)):
    for j,(v1,v2) in enumerate(zip(r1,r2,strict=True)):
     if v1!=v2:changed.append([group,i,j])
  else:changed.append([group])
 jwrite(root/'summary.json',dict(repair=attempt,changed_audit_paths=changed,ledger_changed=ledger!=after_ledger,initial_flags=len(result['flags']),post_flags=len(postresult['flags']),fallback='not automatically invoked; independent materiality determination required',initial_hash=digest(pre/'compact.json'),post_hash=digest(post/'compact.json'),initial_ledger_hash=digest(pre/'ledger.json'),post_ledger_hash=digest(post/'ledger.json')))
 freeze_blind(k,root,pre,post)
if __name__=='__main__':
 if sys.argv[1]=='prepare':prepare()
 elif sys.argv[1]=='pair':pair(sys.argv[2])
 elif sys.argv[1]=='run':
  for k in CASES:
   try:pair(k)
   except Exception as e:log(k,'PAIR_FAILED',type(e).__name__,str(e)[:300])

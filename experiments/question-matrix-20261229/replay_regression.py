"""Known-target developmental replay from verified archived packets; NOT blind or live."""
import json,time,sys
from pathlib import Path
from matrix import init,capture,gate,coverage,verify,save,sha,load,strings
r=Path(sys.argv[1]); out=r/'replay';out.mkdir(exist_ok=False)
m=load(r/'menu.json')['args'];m=m.get('later_inputs',m)['researchMenu']
plan=[{'id':'behavior','question':'What direct exceptions exist to generally trivial behavioral effects?','scope':'Forscher intervention-category direct behavioral measurement; distinguish implicit effects and opposite directions','components':['direct benefit','adverse exception']},{'id':'bias','question':'Do robustness and small-study bias results differ by outcome?','scope':'Forscher trim-and-fill sensitivity; implicit, explicit and behavioral studies','components':['implicit missing studies','explicit and behavioral missing studies']}]
init(out,'known-I2',m['research_target'],r/'menu.json',plan)
def add(file,slot,items):
 start=time.monotonic_ns()
 data=(r/file).read_bytes();(out/file).write_bytes(data);end=time.monotonic_ns()
 with (out/'trace.jsonl').open('a') as h:h.write(json.dumps({'file':file,'sha256':sha(data),'start_ns':start,'end_ns':end,'kind':'read','unit':file,'phase':'initial'})+'\n')
 source=load(out/file)['result']; ss=list(strings(source))
 entries=[]
 for ID,component,role,finding,scope,needle,location in items:
  q=next((needle for s in ss if needle in s),None);assert q,needle
  entries.append({'id':ID,'slot':slot,'component':component,'role':role,'finding':finding,'scope':scope,'location':location,'quote':q})
 capture(out,{'phase':'initial','gap_id':None,'records':[{'file':file,'source':'Forscher et al. 2019 archived read packet','depth':'partial_text','note':'exact previous source packet, relevant extracted lines; not new full text','entries':entries}]})
add('F-target.json','behavior',[('B1','direct benefit','exception','Direct weakening reduced behavioral bias, g=-.10, 95% CI [-.20,-.01], statistically significant but trivial.','direct weakening category, behavior, standardized g','weaken associations directly, *g* = −.10, 95% CI [−.20, −.01]','published result L547')])
add('F-cont3.json','bias',[('T1','implicit missing studies','bias','Trim-and-fill estimated 56 missing implicit studies.','implicit study set, method-dependent sensitivity','56 studies were missing from our set of implicit studies','small-study effects section'),('T2','explicit and behavioral missing studies','alternative','The same trim-and-fill estimated no missing explicit or behavior studies; unreliable test, not evidence of no bias.','explicit and behavioral study sets, same sensitivity method','no explicit or\nbehavior studies were missing','small-study effects section')])
cells=[{'slot':'behavior','component':'direct benefit','status':'present','evidence_ids':['B1'],'reason':'direct exception in published packet'},{'slot':'behavior','component':'adverse exception','status':'partial','evidence_ids':[],'reason':'old draft provides adverse result; focused replay did not re-extract its source'},{'slot':'bias','component':'implicit missing studies','status':'present','evidence_ids':['T1'],'reason':'explicit distinct trim-fill outcome'},{'slot':'bias','component':'explicit and behavioral missing studies','status':'present','evidence_ids':['T2'],'reason':'distinct contrasting trim-fill result'}]
gate(out,{'contrast_check':'Read published behavioral direct-effect result separately from implicit and compare all three outcome groups in the same trim-and-fill paragraph. Known-target replay only; not a complete audit of old answer.','cells':cells,'gaps':[{'id':'G1','slot':'behavior','component':'direct benefit','missing':'absent from prior behavioral discussion','decision_if':'behavior effect differs from general null/trivial pattern, qualifies conclusion','action':'retain_existing','reason':'direct exact source finding','evidence_ids':['B1']},{'id':'G2','slot':'bias','component':'explicit and behavioral missing studies','missing':'not contrasted against implicit-only result','decision_if':'bias inference differs by outcome; avoid implying all outcomes show bias','action':'retain_existing','reason':'direct exact source finding','evidence_ids':['T2']}]})
old=(r/'passing-draft.md').read_text()
# The prior answer does discuss direct weakening for explicit outcomes; not a behavioral finding.
assert not any('−.10' in l and 'weaken associations directly' in l and 'behavior' in l for l in old.splitlines())
assert '56 missing implicit studies' in old and not any('no explicit' in l and 'missing' in l for l in old.splitlines())
b='Direct weakening of associations also reduced measured behavioral bias by a statistically significant but trivial amount (g = −.10, 95% CI −.20 to −.01).'
t='Trim-and-fill suggested 56 missing implicit studies but none for explicit or behavioral studies; the method has important limitations and does not establish absence of bias.'
candidate=old+'\n\n'+b+'\n'+t
(out/'candidate.md').write_text(candidate)
for c in cells:
 if c['component']=='direct benefit':c['draft_quote']=b
 elif c['component']=='adverse exception':c['draft_quote']='threat, which increased rather than reduced scored behavioral bias'
 else:c['draft_quote']=t
coverage(out,cells,'candidate.md')
result=verify(out)
print(json.dumps({'type':'known-target developmental replay, not fresh or live','archive_source_hashes':{f:sha((r/f).read_bytes()) for f in ('F-target.json','F-cont3.json','passing-draft.md')},'prior_missed':2,'source_bound_repairs':2,'supplemental_searches':0,'official_finalizer_called':False,'matrix':result},indent=2))

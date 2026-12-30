"""Known-target development replay of the 3 prior matrix omissions; no fresh grading/finalization."""
import sys,json
from pathlib import Path
from qualifier import start,locate,apply,read,sha
src=Path(sys.argv[1]);out=Path(sys.argv[2])
def run(case,items):
 b=src/'raw'/case/'matrix';o=out/case;f=read(b/'finalizer.json');start(b,o,f['args']['research_target'])
 q=[dict(id=i,anchor_in='draft',anchor=old,risk=risk,query=qry,reason='Known prior missed qualification; developmental replay.') for i,risk,qry,old,new,needle in items]
 h=locate(b,o,q);a={}
 for i,risk,qry,old,new,needle in items:
  x=next(x for p in h['probes'] if p['probe']['id']==i for x in p['hits'] if needle in x['passage'])
  a[i]={'status':'repair','reason':'Known missing source qualification','patch':{'hit_id':x['hit_id'],'quote':needle,'old':old,'new':new}}
 r=apply(b,o,a);return {'case':case,'tested_known_omissions':len(items),'retrieved_and_locally_repaired':r['patch_count'],'source_packet_hashes':sorted({x['packet_sha256'] for p in h['probes'] for x in p['hits']}),'baseline_draft_sha256':r['baseline_draft_sha256'],'candidate_sha256':r['candidate_sha256'],'official_finalizer_called':False}
M1=[('target','scope','poorest households targeting within villages selection','included 10,495 eligible households (21,063 adults).','included 10,495 eligible households (21,063 adults), targeting the poorest households within villages.','poorest of the poor within villages'),('honduras','significance','Honduras negative assets statistically significant multiple hypothesis adjustment endline','Honduras experienced a negative asset-index effect.','Honduras experienced a negative asset-index effect, nominally significant before multiple-hypothesis adjustment.','statistically signifi-\ncant prior to multiple hypothesis adjustment')]
M3=[('gradient','comparison','meta-regression explicit conditions monitored enforced significantly higher pooled ES either other groups','The strict category had larger pooled effects than either weaker category, with no overlap of the 95% CIs for strict versus none.','The strict category had larger pooled effects than either weaker category, statistically significant in separate meta-regression tests against both weaker categories; the strict-versus-none 95% CIs did not overlap.','significantly\nhigher pooled ES than either of the other two groups')]
print(json.dumps({'type':'known-target archived developmental replay, not independent, not live','cases':[run('M1',M1),run('M3',M3)],'recovered':3,'tested':3,'additional_source_calls':0},indent=2))

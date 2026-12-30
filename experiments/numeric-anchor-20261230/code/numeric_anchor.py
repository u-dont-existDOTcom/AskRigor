#!/usr/bin/env python3
"""Offline numeric source-anchor retrieval. Numeric matches never certify meaning.
Uses exact original source blocks and bounds; no fetching, keys, or semantic scoring.
"""
import argparse, collections, hashlib, json, math, re, time, unicodedata
from decimal import Decimal, InvalidOperation
from pathlib import Path
from dataclasses import dataclass

MAX_ANCHORS=12
TOP_K=3
WINDOW=1000
OVERLAP=300
STOP=set("a an and the as to of in was were by from with at is are it its that this for on or but they their be had have has these those which while than then also".split())
# No years, DOI, citation IDs, or link destinations should become quantities.
URL=re.compile(r'https?://[^\s)\]>]+|\b10\.\d{4,9}/[^\s)\]>]+|\b(?:PMCID|PMCID:|PMID:?)\s*\d+|\bPMC\d+|\[\d+(?:,\s*\d+)*\]',re.I)
NUM=re.compile(r'(?<![\w.])(?P<sign>[+\-])?(?P<num>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?P<unit>\s*(?:percentage[ -]points?|percent(?:age)?|%|pp\b|mg\b|kg\b|iu\b|mmhg\b|nmol/l\b|weeks?\b|months?\b|years?\b|days?\b|hours?\b|minutes?\b|trials?\b|studies\b|participants?\b|students?\b|schools?\b|patients?\b|events?\b|points?\b))?',re.I)
PVAL=re.compile(r'\b(?:p\s*(?:[- ]?value)?\s*[=<>≤≥≈:]\s*[+\-]?(?:\d*\.\d+|\d+)|p\s+for\s+\w+)',re.I)
CI=re.compile(r'\b(?:CI|CrI|confidence interval|credible interval|prediction interval)\b',re.I)
EFFECT=re.compile(r'\b(?:effect|difference|increase|decrease|reduction|gain|loss|risk|odds|ratio|hazard|RR|HR|SMD|RD|NNT|response|benefit|harm|estimate|change|rate|interaction|moderation|subgroup|heterogeneity|enrol[l]?ment|prevalence|significan\w*)\b',re.I)
CONTRAST=re.compile(r'\b(?:versus|vs\.?|compared|comparison|interaction|subgroup|strat\w*|moderation|highest|lowest|other schools|quarter|adjust\w*|sensitivity|exploratory|primary|secondary|dose|follow-up|heterogeneity|control|placebo)\b',re.I)
COUNT=re.compile(r'\b(?:\d[\d,]*\s+(?:trials?|studies|participants?|students?|schools?|patients?|events?)|n\s*[=≈~]\s*\d)',re.I)
QUALS={"p":PVAL,"ci":CI,"count":COUNT}
SUBJECT=re.compile(r'\b(?:men|women|children|adults|patients|schools|students|long-term|short-term|follow-up|per-protocol|intention.to.treat|adjusted|unadjusted|post.hoc|prespecified|exploratory|subgroup|trial|stud(?:y|ies)|randomi[sz]ed)\b',re.I)

def sha(s):return hashlib.sha256(s.encode() if isinstance(s,str) else s).hexdigest()
def norm(s):
 s=unicodedata.normalize("NFKC",s).lower().replace("−","-").replace("–"," – ").replace("—"," — ")
 # PDF extraction may split words with line-end hyphenation.
 s=re.sub(r"(?<=\d)[·⋅∙](?=\d)",".",s)
 s=re.sub(r"(?<!\w)[·⋅∙](?=\d)",".",s)
 return re.sub(r'(?<=\w)-\s*\n\s*(?=\w)',"",s)
def clean(s):return URL.sub(" ",norm(s))
def terms(s):
 return [w for w in re.findall(r'[a-z][a-z0-9]{1,}|[\w]+',clean(s)) if len(w)>1 and w not in STOP and not w[0].isdigit()]
def unit_type(u):
 u=u.strip().lower()
 if u in ('%','percent','percentage'):return '%'
 if u.startswith('percentage') or u=='pp' or u.startswith('point'):return 'pp' if u.startswith('percentage') or u=='pp' else 'point'
 if u.startswith(('trial','stud')) and not u.startswith('student'):return 'studies'
 for a,b in [('weeks','week'),('months','month'),('years','year'),('days','day'),('hours','hour'),('minutes','minute'),('participants','participant'),('students','student'),('schools','school'),('patients','patient'),('events','event')]:
  if u==a:return b
 return u
@dataclass(frozen=True)
class Quantity:
 value:str
 unit:str
def quantities(s):
 s=clean(s)
 # Leading sign after a preceding numeric range endpoint is a dash, not a minus.
 s=re.sub(r'(?<=\d)-(?=\d)', ' – ',s)
 out=set()
 for m in NUM.finditer(s):
  raw=m['num'].replace(',','')
  try:d=Decimal(raw)*(-1 if m['sign']=='-' else 1)
  except InvalidOperation:continue
  u=unit_type(m['unit'] or '')
  if not u and d==d.to_integral() and 1900<=d<=2100:continue
  # CI confidence level 95% frequently repeated and not an informative anchor.
  if d==95 and u=='%' and CI.search(s):continue
  out.add(Quantity(format(d.normalize(),'f'),u))
 return out
def qdict(q):return {'value':q.value,'unit':q.unit}
def compatible(a,b):
 if a.value!=b.value:return 0.
 if a.unit==b.unit:return 1.
 if not a.unit or not b.unit:return .65
 if {a.unit,b.unit}=={'pp','point'}:return .8
 return 0.
def clauses(draft):
 """Exact draft spans; numeric clauses from sentences/table rows, heading for context."""
 heading=""
 for m in re.finditer(r'[^\n]+',draft):
  line=m.group(); st=m.start()
  if re.match(r'^\s*#{1,6}\s',line):heading=line.lstrip('# ').strip();continue
  if re.match(r'^\s*\|[\s:|-]+\|\s*$',line):continue
  if not line.strip() or re.match(r"^(?:what I did:|not done:|research note:)",line,re.I):continue
  segs=[(0,len(line))] if line.lstrip().startswith('|') else []
  if not segs:
   start=0
   for b in re.finditer(r'[.!?](?=\s+(?:[A-Z*\[]|\d))|;(?=\s)|,(?=\s+(?:with|whereas|while)\s+(?:a\s+)?\d)',line):
    # do not split bare abbreviation.
    if re.search(r'\b(?:al|et|vs|e\.g|i\.e|dr|mr)\.$',line[max(0,b.end()-10):b.end()],re.I):continue
    segs.append((start,b.end()));start=b.end()
   if start<len(line):segs.append((start,len(line)))
  for a,b in segs:
   raw=line[a:b]
   if not raw.strip():continue
   left=len(raw)-len(raw.lstrip()); right=len(raw.rstrip()); a+=left; b=a+(right-left)
   v=line[a:b]; qs=quantities(v); ts=terms(v)
   if not qs or len(ts)<3:continue
   # Favor effect claims over dates, sample demographics, section titles.
   if not EFFECT.search(v) and not CONTRAST.search(v) and not (line.lstrip().startswith('|') and len(qs)>=2):continue
   has={k:bool(r.search(v)) for k,r in QUALS.items()}
   significant=bool(EFFECT.search(v)); contrast=bool(CONTRAST.search(v))
   priority=2*significant+2*contrast+1.3*(not has['p'])+1.3*(not has['ci'])+.7*(not has['count'])+.4*min(3,len(qs))
   if any(x.unit in ('pp','%','point') for x in qs) and significant and not has['p'] and not has['ci']:priority+=2
   # Deprioritize purely structural references and explicitly qualified analyses.
   if re.search(r'^(?:table|figure|extended data table)\s+\d',v,re.I) and not re.search(r'(?:[.=<>%]|percentage.point)',v):priority-=3
   # A missing uncertainty measure on a numeric comparative estimate motivates a check,
   # but fully-qualified claims are eligible as negative controls.
   if has['p'] and has['ci']:priority-=1.5
   if len(v)>650:priority-=.3
   yield {'id':f'a{st+a}', 'start':st+a,'end':st+b,'anchor':v,'context':heading,'quantities':[qdict(q) for q in sorted(qs,key=lambda q:(q.value,q.unit))],'priority':round(priority,4),'existing_qualifiers':has}

def choose(draft):
 all_a=list(clauses(draft)); taken=[]
 # Avoid spending every slot on near-identical table rows; retain diversity, not key information.
 for a in sorted(all_a,key=lambda x:(-x['priority'],x['start'])):
  t=set(terms(a['anchor']))
  if any(len(t&set(terms(b['anchor'])))/max(1,len(t|set(terms(b['anchor']))))>.84 for b in taken):continue
  taken.append(a)
  if len(taken)==MAX_ANCHORS:break
 return taken,len(all_a)

def load_blocks(root):
 root=Path(root); p=root/'source_blocks.json'
 if p.exists():
  ret=json.loads(p.read_text())
  meta=root/'metadata.json'
  if meta.is_file():
   m=json.loads(meta.read_text());assert m['exact_checked_answer_equal'] and m['answer_checked'] and m['status'] in ('ready','ready_with_limits')
   assert sha(p.read_bytes())==m['source_blocks_json_sha256'] and sha((root/'passing-draft.md').read_bytes())==m['baseline_draft_sha256']
   assert len(ret)==m['source_block_count']
  assert isinstance(ret,list)
  for b in ret:
   assert isinstance(b['text'],str) and b['text'].strip()
   if 'text_sha256' in b:assert sha(b['text'])==b['text_sha256']
   assert b.get('packet') and b.get('packet_sha256') and b.get('block') is not None
  return ret
 # Reference already implemented exact baseline trace loader.
 import qualifier
 qualifier.final_check(root)
 return list(qualifier.source_blocks(root))

def make_windows(blocks):
 for bl in blocks:
  t=bl['text']; start=0
  while start<len(t):
   end=min(len(t),start+WINDOW)
   if end<len(t):
    cut=t.rfind(' ',start+WINDOW-100,end)
    if cut>start:end=cut
   yield {**{k:v for k,v in bl.items() if k!='text'},'start':start,'end':end,'passage':t[start:end]}
   if end==len(t):break
   start=max(start+1,end-OVERLAP)

def shingles(ts):
 return set(zip(ts,ts[1:],ts[2:])) if len(ts)>2 else set((t,) for t in ts)
def duplicate(a,b):
 aw,bw=a['window'],b['window']
 if aw['packet']==bw['packet'] and aw['block']==bw['block'] and min(aw['end'],bw['end'])>max(aw['start'],bw['start']):return True
 sa,sb=a['shingles'],b['shingles']
 return bool(sa and sb and len(sa&sb)/min(len(sa),len(sb))>=.84)

class Index:
 def __init__(self,blocks):
  self.entries=[];self.df=collections.Counter();self.ndf=collections.Counter()
  for w in make_windows(blocks):
   ts=terms(w['passage']);d=collections.Counter(ts);qs=quantities(w['passage'])
   self.df.update(d.keys());self.ndf.update({q.value for q in qs})
   self.entries.append({'window':w,'tf':d,'len':len(ts),'qs':qs,'shingles':shingles(ts)})
  self.n=len(self.entries);self.av=sum(e['len'] for e in self.entries)/max(1,self.n) or 1
 def idf(self,df):return math.log(1+(self.n-df+.5)/(df+.5))
 def rank(self,a,hybrid):
  q=set(terms(a['anchor'])); h=set(terms(a['context']))-q
  aq={Quantity(**x) for x in a['quantities']}
  scored=[]
  for e in self.entries:
   d=e['tf']; lexical=sum(self.idf(self.df[k])*(d[k]*2.2/(d[k]+1.2*(.25+.75*e['len']/self.av))) for k in q if k in d)
   lexical+=.65*sum(self.idf(self.df[k]) for k in h if k in d)
   if lexical<=0:continue
   # Exact typed values, weighted by inverse document frequency. Bare and differently typed
   # values get no or modest credit; lexical context remains necessary.
   pairs=[(x,max((compatible(x,y) for y in e['qs']),default=0.)) for x in aq]
   def weight(x):
    return self.idf(self.ndf[x.value])*(.3 if not x.unit and Decimal(x.value)==Decimal(x.value).to_integral() and abs(Decimal(x.value))<10 else 1)
   match=sum(weight(x)*c for x,c in pairs if c)
   total=sum(weight(x) for x in aq) or 1
   coverage=match/total
   score=lexical if not hybrid else lexical + 2.2*match + 4*coverage
   scored.append((score,lexical,coverage,e,pairs))
  scored.sort(key=lambda z:-z[0]);selected=[]
  for score,lex,cov,e,pairs in scored:
   if any(duplicate(e,p[0]) for p in selected):continue
   w=e['window'];hit={**w,'score':round(score,5),'lexical_score':round(lex,5),'numeric_coverage':round(cov,5),'matched_quantities':[qdict(x) for x,c in pairs if c],'passage_sha256':sha(w['passage'])}
   selected.append((e,hit))
   if len(selected)>=TOP_K:break
  return [h for _,h in selected]

def run(root):
 root=Path(root);t=time.perf_counter();draft=(root/'passing-draft.md').read_text()
 blocks=load_blocks(root); anchors,eligible=choose(draft)
 idx=Index(blocks); index_time=time.perf_counter()-t
 out={'draft_sha256':sha(draft),'block_count':len(blocks),'window_count':idx.n,'eligible_anchor_count':eligible,'selected_anchor_count':len(anchors),'index_s':index_time}
 for mode in ('lexical','numeric'):
  t=time.perf_counter();rows=[]
  for a in anchors:
   hits=idx.rank(a,mode=='numeric')
   for i,h in enumerate(hits,1):h['hit_id']=f"{a['id']}.{i}"
   rows.append({'anchor':a,'hits':hits})
  out[mode]={'elapsed_s':time.perf_counter()-t,'rows':rows}
 return out

def main():
 p=argparse.ArgumentParser();p.add_argument('baseline',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
 o=run(a.baseline);a.output.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n');a.output.chmod(0o600)
 print(json.dumps({k:v for k,v in o.items() if k not in ('lexical','numeric')}|{k:o[k]['elapsed_s'] for k in ('lexical','numeric')}))
if __name__=='__main__':main()

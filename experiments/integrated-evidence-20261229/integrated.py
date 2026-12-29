#!/usr/bin/env python3
"""Experimental caller-side incremental source ledger; never a production blocker.
Model determines scientific scope, materiality, semantic coverage and interpretation.
Code checks literal provenance, source identity/depth declarations, event lineage,
bounded decision-gap selection and exact draft anchors. No model/API calls here.
"""
import argparse, hashlib, json, pathlib, time, os, tempfile
P=pathlib.Path
DEPTHS={'full_text','partial_text','abstract','metadata','audit','screened','visual'}
KINDS={'design','effect','uncertainty','heterogeneity','sensitivity','counterevidence','limitation','mechanism','applicability','access'}
IMPACT={'decision','confidence','supporting'}
STATUS={'present','partial','missing','wrong','unresolved'}
def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def canonical(x): return json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()
def read(p): return json.loads(p.read_text())
def atomic(p,data):
    p.parent.mkdir(parents=True,exist_ok=True)
    fd,name=tempfile.mkstemp(dir=p.parent,prefix='.tmp-')
    with os.fdopen(fd,'wb') as f: f.write(data)
    os.replace(name,p)
def dump(p,x): atomic(p,json.dumps(x,ensure_ascii=False,indent=2).encode()+b'\n')
def text(x): return isinstance(x,str) and bool(x.strip())
def schema(x,keys): return isinstance(x,dict) and set(x)==set(keys.split())
def path(root,rel):
    require(text(rel),'empty file');p=(root/rel).resolve()
    require(root.resolve() in p.parents and p.is_file(),'file missing or escapes packet');return p
def strings(x):
    if isinstance(x,str): yield x
    elif isinstance(x,dict):
        for v in x.values(): yield from strings(v)
    elif isinstance(x,list):
        for v in x: yield from strings(v)
def contains(p,q):
    if p.suffix=='.json': return any(q in s for s in strings(read(p)))
    return q in p.read_text()
def events(root): return read(root/'ledger.json')
def verify(root):
    x=events(root);require(schema(x,'case arm target menu_sha256 events') and x['arm']=='integrated','invalid ledger header')
    require(text(x['case']) and text(x['target']) and isinstance(x['menu_sha256'],str) and len(x['menu_sha256'])==64,'invalid ledger identity')
    prev=sha(canonical({k:v for k,v in x.items() if k!='events'}));last=-1;rows={};files={};gates=[];coverage=[]
    for i,e in enumerate(x['events']):
        require(schema(e,'seq monotonic_ns previous kind payload digest'),'event schema')
        require(e['seq']==i+1 and isinstance(e['monotonic_ns'],int) and e['monotonic_ns']>=last and e['previous']==prev,'event order/chain')
        require(e['digest']==sha(canonical({k:v for k,v in e.items() if k!='digest'})),'event digest')
        prev=e['digest'];last=e['monotonic_ns'];q=e['payload']
        if e['kind']=='capture':
            require(schema(q,'phase gap_id records'),'capture schema')
            require(q['phase'] in ('initial','target') and isinstance(q['records'],list) and 1<=len(q['records'])<=8,'capture phase or count')
            if q['phase']=='initial': require(not gates and q['gap_id'] is None,'initial read after gap gate')
            else: require(len(gates)==1 and q['gap_id'] in {v['id'] for v in gates[0]['decisions'] if v['decision']=='target'},'unselected target capture')
            for r in q['records']:
                require(schema(r,'file source depth sha256 rows note') and text(r['source']) and r['depth'] in DEPTHS and text(r['note']),'record schema')
                require(r['file'] not in files,'same raw packet captured twice');p=path(root,r['file']);require(sha(p.read_bytes())==r['sha256'],'source packet changed');files[r['file']]=r['sha256']
                require(isinstance(r['rows'],list) and len(r['rows'])<=12,'row bound')
                for row in r['rows']:
                    require(schema(row,'id kind claim scope impact quote') and all(text(row[k]) for k in ('id','claim','scope','quote')),'row schema')
                    require(row['id'] not in rows and row['kind'] in KINDS and row['impact'] in IMPACT,'duplicate or invalid evidence row')
                    require(contains(p,row['quote']),'quote absent from actual source packet')
                    rows[row['id']]={**row,'file':r['file'],'source':r['source'],'depth':r['depth'],'event':i+1}
        elif e['kind']=='gate':
            require(not gates and rows,'gap check requires prior material reads and can run once')
            require(q==choose(q['gaps'],rows),'gap decision changed');gates.append(q)
        elif e['kind']=='coverage':
            require(len(gates)==1,'coverage before gap gate')
            require(schema(q,'draft_file draft_sha256 assessments advisory'),'coverage event schema')
            p=path(root,q['draft_file']);require(sha(p.read_bytes())==q['draft_sha256'],'draft changed after coverage')
            require(q==check_coverage(p.read_text(),q['draft_file'],q['draft_sha256'],q['assessments'],rows),'coverage mismatch');coverage.append(q)
        else: raise ValueError('invalid event kind')
    return x,rows,files,gates,coverage

def choose(gaps,rows):
    require(isinstance(gaps,list) and len(gaps)<=5,'max five distinct gaps');seen=set();out=[]
    for g in gaps:
        require(schema(g,'id claim missing decision_if impact status evidence_ids action reason'),'gap schema')
        require(all(text(g[k]) for k in ('id','claim','missing','decision_if','reason')),'gap lacks concrete declaration')
        require(g['id'] not in seen and g['impact'] in IMPACT and g['status'] in ('covered','read_not_planned','partial','unresearched','inaccessible'),'gap identity/status')
        seen.add(g['id']);ids=g['evidence_ids'];require(isinstance(ids,list) and len(ids)==len(set(ids)) and all(i in rows for i in ids),'gap evidence row missing')
        require(g['action'] is None or text(g['action']),'bad target action')
        if g['status'] in ('covered','read_not_planned','partial'): require(bool(ids),'declared evidence requires at least one source-bound row')
        if g['impact']=='supporting': d='skip_supporting'
        elif g['status']=='covered': d='skip_covered'
        elif g['status']=='read_not_planned': d='retain_existing'
        elif g['action']: d='target'
        else: d='report_unresolved'
        out.append({'id':g['id'],'decision':d,'action':g['action'] if d=='target' else None})
    require(sum(x['decision']=='target' for x in out)<=2,'max two specific supplemental target intents')
    return {'gaps':gaps,'decisions':out,'target_count':sum(x['decision']=='target' for x in out),'limitations':'Decisions reflect model declarations, no semantic or scientific certification. Ordinary research requirements unchanged.'}

def check_coverage(draft,draft_file,digest,items,rows):
    require(isinstance(items,list),'coverage list');seen=set()
    for it in items:
        require(schema(it,'id status draft_quote reason') and it['id'] in rows and it['id'] not in seen,'invalid coverage row')
        require(it['status'] in STATUS and text(it['reason']),'invalid coverage status');seen.add(it['id'])
        if it['status'] in ('present','partial','wrong'): require(text(it['draft_quote']) and it['draft_quote'] in draft,'draft quote absent')
        else: require(it['draft_quote'] is None,'missing/unresolved must not pretend draft quote')
    require({k for k,v in rows.items() if v['impact']!='supporting'}<=seen,'all decision/confidence rows need declaration')
    return {'draft_file':draft_file,'draft_sha256':digest,'assessments':items,'advisory':{'not_fully_covered':[i['id'] for i in items if i['status']!='present'],'limits':'Model judges entailment, coverage and materiality. Nonblocking advisory, not a finalizer.'}}

def append(root,kind,payload):
    x,_,_,_,_=verify(root);old=x['events'];prev=old[-1]['digest'] if old else sha(canonical({k:v for k,v in x.items() if k!='events'}))
    e={'seq':len(old)+1,'monotonic_ns':time.monotonic_ns(),'previous':prev,'kind':kind,'payload':payload};e['digest']=sha(canonical(e));old.append(e)
    # Test candidate in place and restore the previous file if rejected.
    p=root/'ledger.json';prior=p.read_bytes();dump(p,x)
    try: verify(root)
    except Exception: atomic(p,prior);raise
    return e

def summary(root):
    x,rows,files,gates,cov=verify(root);e=x['events'];return {'case':x['case'],'capture_events':sum(v['kind']=='capture' for v in e),'source_packets':len(files),'obligations':len(rows),'material_obligations':sum(v['impact']!='supporting' for v in rows.values()),'gate':gates[0]['decisions'] if gates else None,'coverage':cov[-1]['advisory'] if cov else None,'chain_head':e[-1]['digest'] if e else None,'last_event_ns':e[-1]['monotonic_ns'] if e else None,'limit':'Hash/quote integrity and recorded event order, not semantic truth or proof that a model perceived every source.'}

def main():
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest='cmd',required=True)
    n=sub.add_parser('init');n.add_argument('root',type=P);n.add_argument('case');n.add_argument('target');n.add_argument('menu_file',type=P)
    for k in ('capture','gate','coverage'):
        n=sub.add_parser(k);n.add_argument('root',type=P);n.add_argument('input',type=P)
        if k=='coverage': n.add_argument('draft_file')
    n=sub.add_parser('verify');n.add_argument('root',type=P)
    a=p.parse_args();r=a.root
    try:
        if a.cmd=='init':
            require(not (r/'ledger.json').exists(),'ledger already exists');dump(r/'ledger.json',{'case':a.case,'arm':'integrated','target':a.target,'menu_sha256':sha(a.menu_file.read_bytes()),'events':[]});return
        _,rows,_,_,_=verify(r)
        if a.cmd=='capture':
            q=read(a.input)
            for s in q['records']: s['sha256']=sha(path(r,s['file']).read_bytes())
            append(r,'capture',q)
        elif a.cmd=='gate': append(r,'gate',choose(read(a.input),rows))
        elif a.cmd=='coverage':
            f=path(r,a.draft_file);append(r,'coverage',check_coverage(f.read_text(),a.draft_file,sha(f.read_bytes()),read(a.input),rows))
        print(json.dumps(summary(r),ensure_ascii=False,indent=2))
    except (ValueError,KeyError,TypeError,FileNotFoundError,json.JSONDecodeError) as e: p.exit(2,f'Invalid input: {e}\n')
if __name__=='__main__':main()

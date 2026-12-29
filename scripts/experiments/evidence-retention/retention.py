#!/usr/bin/env python3
"""Advisory source-bound evidence retention and one conditional repair pass.
Model judges scientific meaning, relevance, coverage and materiality. This
utility verifies exact inputs, extract anchors, patch locality and declarations.
It neither certifies science nor changes AskRigor's ordinary finalizer.
"""
import argparse, hashlib, json, pathlib
P=pathlib.Path
def sha(raw): return hashlib.sha256(raw).hexdigest()
def read(p): return json.loads(p.read_text())
def dump(p,x):
    p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+"\n");p.chmod(0o600)
def require(ok,why):
    if not ok: raise ValueError(why)
def nonempty(x): return isinstance(x,str) and bool(x.strip())
def resolve(root,rel):
    require(nonempty(rel),"empty relative file")
    p=(root/rel).resolve()
    require(root.resolve() in p.parents and p.is_file(),"path escapes root or missing")
    return p
DEPTH={"full_text","partial_text","abstract","metadata","audit","screened"}
KINDS={"design","result","uncertainty","limitation","counterevidence","applicability","mechanism"}
COVER={"present","partial","missing","wrong","unresolved"}
def strings(x):
    if isinstance(x,str): yield x
    elif isinstance(x,list):
        for v in x: yield from strings(v)
    elif isinstance(x,dict):
        for v in x.values(): yield from strings(v)
def text_contains(p,quote):
    if p.suffix==".json":
        return any(quote in v for v in strings(read(p)))
    return quote in p.read_text()
def manifest(root):
    rows=read(root/"source-index.json")
    require(isinstance(rows,list) and bool(rows),"source index empty")
    ids=set();out={}
    for r in rows:
        require(isinstance(r,dict) and set(r)=={"file","source","depth"},"bad source index schema")
        f=r["file"]
        require(nonempty(f) and nonempty(r["source"]) and r["depth"] in DEPTH,"invalid source index")
        require(f not in ids,"duplicate file");ids.add(f)
        require(f not in {"passing-draft.md","initial-draft.md","summary.json","source-index.json","manifest.json","finalizer.json","menu.json"},"non-source file used as evidence")
        p=resolve(root,f);out[f]={**r,"sha256":sha(p.read_bytes())}
    files={str(p.relative_to(root)):sha(p.read_bytes()) for p in sorted(root.rglob("*")) if p.is_file() and p.name!="manifest.json"}
    return {"files":files,"sources":out}
def verify(root):
    m=read(root/"manifest.json")
    require(manifest(root)==m,"frozen packet changed")
    return m
def check_ledger(draft,ledger,roots):
    require(isinstance(ledger,dict) and set(ledger)=={"draft_sha256","rows"},"bad ledger")
    require(ledger["draft_sha256"]==sha(draft.encode()),"wrong draft hash")
    rows=ledger["rows"];require(isinstance(rows,list) and 1<=len(rows)<=20,"ledger must contain 1–20 rows")
    seen=set();actions=[]
    for r in rows:
        require(isinstance(r,dict) and set(r)=={"id","packet","file","source","depth","quote","kind","claim","impact","coverage","draft_quote","why"},"bad row schema")
        for k in ("id","packet","file","source","quote","claim","why"):
            require(nonempty(r[k]),f"empty {k}")
        require(r["id"] not in seen,"duplicate row");seen.add(r["id"])
        require(r["kind"] in KINDS and r["impact"] in {"material","supporting"} and r["coverage"] in COVER,"invalid row category")
        require(r["packet"] in roots,"unknown packet")
        root,m=roots[r["packet"]];require(r["file"] in m["sources"],"not indexed source")
        record=m["sources"][r["file"]]
        require(r["source"]==record["source"] and r["depth"]==record["depth"],"source/depth binding mismatch")
        require(text_contains(resolve(root,r["file"]),r["quote"]),"quote absent from source")
        if r["coverage"] in {"present","partial","wrong"}:
            require(nonempty(r["draft_quote"]) and r["draft_quote"] in draft,"draft quote absent")
        else:
            require(r["draft_quote"] is None,"missing/unresolved must not pretend draft quote")
        if r["coverage"] in {"partial","missing","wrong"}:
            actions.append({"id":r["id"],"coverage":r["coverage"],"impact":r["impact"]})
    return {"draft_sha256":ledger["draft_sha256"],"rows":len(rows),"repair_candidates":actions,
            "limits":"Model-declared coverage/meaning; literal bindings only. Keep unresolved issues visible."}
def apply(draft,ledger,patches,roots):
    assessment=check_ledger(draft,ledger,roots); rows={r["id"]:r for r in ledger["rows"]}
    allowed={r["id"] for r in assessment["repair_candidates"]}
    require(isinstance(patches,list) and len(patches)<=8,"at most 8 local patches")
    seen=set();edits=[]
    for p in patches:
        require(isinstance(p,dict) and set(p)=={"ids","mode","anchor","text","reason"},"bad patch schema")
        ids=p["ids"];require(isinstance(ids,list) and bool(ids) and all(isinstance(i,str) and i in allowed and i not in seen for i in ids) and len(ids)==len(set(ids)),"ineligible or duplicate row")
        seen.update(ids)
        require(p["mode"] in {"insert_after","replace"} and all(nonempty(p[k]) for k in ("anchor","text","reason")),"invalid patch")
        a=p["anchor"]; require(draft.find(a)>=0 and draft.find(a)==draft.rfind(a),"anchor not unique")
        start=draft.index(a);end=start+len(a)
        if p["mode"]=="replace":
            require(all(rows[i]["coverage"]=="wrong" and rows[i]["draft_quote"]==a for i in ids),"replacement requires exact documented wrong claim")
            require(p["text"]!=a,"replacement unchanged")
        else: start=end
        edits.append((start,end,p["text"],p["mode"],a))
    # Insertion position may not touch another edit, to avoid ambiguous ordering.
    ordered=sorted(edits,key=lambda e:(e[0],e[1]))
    for a,b in zip(ordered,ordered[1:]): require(a[1]<b[0],"overlapping/touching patch locations")
    out=draft
    for start,end,new,_,_ in reversed(ordered): out=out[:start]+new+out[end:]
    return out,{**assessment,"applied_ids":sorted(seen),"patches":len(edits),"output_sha256":sha(out.encode())}
def target(gaps):
    require(isinstance(gaps,dict) and set(gaps)=={"draft_sha256","gaps"},"bad gaps")
    rows=gaps["gaps"];require(isinstance(rows,list) and len(rows)<=5,"max five gap declarations")
    seen=set();out=[]
    for r in rows:
        require(isinstance(r,dict) and set(r)=={"id","claim","specific_missing_evidence","impact","status","actual_evidence","action","reason"},"bad gap row")
        for k in ("id","claim","specific_missing_evidence","reason"):
            require(nonempty(r[k]),f"empty {k}")
        require(r["id"] not in seen,"duplicate gap");seen.add(r["id"])
        require(r["impact"] in {"material","minor"} and r["status"] in {"covered","read_not_reported","partial","unresearched","inaccessible"},"bad gap status")
        require(isinstance(r["actual_evidence"],list) and all(nonempty(x) for x in r["actual_evidence"]),"invalid evidence declaration")
        if r["status"] in {"covered","read_not_reported","partial","inaccessible"}:
            require(bool(r["actual_evidence"]),"status needs actual evidence/route record")
        require(r["action"] is None or nonempty(r["action"]),"invalid action")
        if r["impact"]=="minor": decision="skip_minor"
        elif r["status"]=="covered": decision="skip_covered"
        elif r["status"]=="read_not_reported": decision="repair_existing"
        elif r["action"]: decision="target"
        else: decision="report_unresolved"
        out.append({"id":r["id"],"decision":decision,"action":r["action"] if decision=="target" else None})
    require(sum(d["decision"]=="target" for d in out)<=2,"at most two concrete targeted follow-ups in this pilot")
    return {"decisions":out,"target_count":sum(d["decision"]=="target" for d in out),"limits":"Model-declared gap status, not semantic proof; no new official blocker."}
def main():
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest="cmd",required=True)
    q=sub.add_parser("freeze");q.add_argument("root",type=P)
    for name in ("assess","apply"):
        q=sub.add_parser(name);q.add_argument("base",type=P);q.add_argument("draft",type=P);q.add_argument("ledger",type=P);q.add_argument("output",type=P);q.add_argument("--extra",type=P)
        if name=="apply": q.add_argument("patches",type=P);q.add_argument("report",type=P)
    q=sub.add_parser("target");q.add_argument("draft",type=P);q.add_argument("gaps",type=P);q.add_argument("output",type=P)
    a=p.parse_args()
    try:
        if a.cmd=="freeze":
            require(not (a.root/"manifest.json").exists(),"already frozen; do not overwrite")
            dump(a.root/"manifest.json",manifest(a.root));return
        draft=a.draft.read_bytes().decode()
        if a.cmd=="target":
            g=read(a.gaps);require(g["draft_sha256"]==sha(draft.encode()),"wrong gap draft");dump(a.output,target(g));return
        roots={"base":(a.base,verify(a.base))}
        if a.extra: roots["extra"]=(a.extra,verify(a.extra))
        ledger=read(a.ledger)
        if a.cmd=="assess": dump(a.output,check_ledger(draft,ledger,roots))
        else:
            out,report=apply(draft,ledger,read(a.patches),roots);a.output.write_bytes(out.encode());a.output.chmod(0o600);dump(a.report,report)
    except (ValueError,KeyError,TypeError,FileNotFoundError) as e:p.exit(2,f"Invalid input: {e}\n")
if __name__=="__main__":main()

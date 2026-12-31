"""Verify frozen shared evidence, common retrieval budgets, writer receipts and blind scores."""
import argparse, hashlib, json, re, secrets
from datetime import datetime
from pathlib import Path
CASES={"C1":(8,12,1600),"C2":(8,12,1600),"C3":(2,3,180)}
ARMS=("ordinary","target_preserved")
OPS={"system2_search_query","system3_search_query","open","find"}
def sha(b): return hashlib.sha256(b).hexdigest()
def read(p): return json.loads(p.read_text())
def write(p,x): p.write_text(json.dumps(x,indent=2,ensure_ascii=False)+"\n")
def dt(s): return datetime.fromisoformat(s.replace("Z","+00:00"))
def pick(r,*names):
    return next(r[n] for n in names if n in r)
def span(receipt):
    start=dt(pick(receipt,"started_at","started_utc","start"))
    end=dt(pick(receipt,"finished_at","frozen_utc","finished_utc","end","ended_at","finish"))
    duration=(end-start).total_seconds()
    assert duration>=0 and abs(duration-receipt["elapsed_seconds"])<0.04,"receipt elapsed mismatch"
    return start,end,duration
def check_common(root,case):
    c=root/case; receipt=read(c/"receipt.json"); p=(c/"packet.md").read_bytes()
    assert p and sha(p)==receipt["packet_sha256"] and len(p)==receipt["packet_bytes"],"checkpoint tampered"
    start,end,duration=span(receipt)
    calls=sorted(x for x in (c/"raw").glob("*.json") if x.name[0].isdigit() and not x.name.endswith(".meta.json"))
    assert len(calls)==pick(receipt,"calls","external_retrieval_calls","call_count")
    assert 1<=len(calls)<=CASES[case][0]
    prev=start; kinds={}; size=0; tok=0
    for i,pth in enumerate(calls,1):
        r=read(pth);a=pick(r,"arguments","args"); act={k:v for k,v in a.items() if v is not None}
        assert not(set(act)-OPS-{"n_results","n_tokens"})
        ops=[(k,v) for k,v in act.items() if k in OPS];assert len(ops)==1 and isinstance(ops[0][1],list) and len(ops[0][1])==1
        for k,lim in [("n_results",6),("n_tokens",6000)]:assert type(act[k]) is int and 0<act[k]<=lim
        s=dt(pick(r,"start","started_at","start_utc"));e=dt(pick(r,"end","finished_at","ended_at","end_utc"))
        assert prev<=s<=e<=end, "raw call order/timestamp outside receipt"
        prev=e;kind=ops[0][0];kinds[kind]=kinds.get(kind,0)+1
        response=pick(r,"result","response");assert response is not None
        size+=len(json.dumps(response,ensure_ascii=False,separators=(",",":")).encode())
        tok+=act["n_tokens"]
    return {"case":case,"packet_sha256":sha(p),"packet_bytes":len(p),"elapsed_seconds":receipt["elapsed_seconds"],"calls":len(calls),"operation_counts":kinds,"serialized_result_bytes":size,"requested_n_tokens_total":tok}
def verify_card(root,case):
    question=read(root/"QUESTIONS.json")[case]
    card=(root/case/"target-card.md").read_bytes()
    lines=card.decode().splitlines()
    assert lines[0]=="Original question targets (verbatim extracts):"
    cursor=0
    assert len(lines)>1
    for line in lines[1:]:
        assert line.startswith("- ") and len(line)>2
        i=question.find(line[2:],cursor);assert i>=cursor,"non-verbatim or reordered target"
        cursor=i+len(line[2:])
    sums=dict((path,digest) for digest,path in (line.split(maxsplit=1) for line in (root/"private/INPUT-SHA256SUMS").read_text().splitlines()))
    assert sums["QUESTIONS.json"]==sha((root/"QUESTIONS.json").read_bytes())
    assert sums[case+"/target-card.md"]==sha(card)
    return {"target_card_sha256":sha(card),"target_card_bytes":len(card)}
def freeze(root,case):
    verify_card(root,case)
    common=check_common(root,case); question=read(root/"QUESTIONS.json")[case]+"\n"; q=question.encode()
    c=root/case;target=c/"shared-input";target.mkdir(exist_ok=False)
    (target/"question.txt").write_bytes(q);(target/"packet.md").write_bytes((c/"packet.md").read_bytes())
    m={"case":case,"question_sha256":sha(q),"question_bytes":len(q),"packet_sha256":common["packet_sha256"],"packet_bytes":common["packet_bytes"]}
    write(target/"manifest.json",m);return m
def verify(root,case):
    verify_card(root,case);common=check_common(root,case);c=root/case;d=c/"shared-input";m=read(d/"manifest.json");q=(d/"question.txt").read_bytes();p=(d/"packet.md").read_bytes()
    assert m["case"]==case and q==(read(root/"QUESTIONS.json")[case]+"\n").encode()
    assert sha(q)==m["question_sha256"] and len(q)==m["question_bytes"]
    assert sha(p)==m["packet_sha256"]==common["packet_sha256"] and len(p)==m["packet_bytes"]==common["packet_bytes"]
    assert p==(c/"packet.md").read_bytes()
    return m
def verify_writer(root,case,arm):
    m=verify(root,case);d=root/case/arm;r=read(d/"receipt.json");b=(d/"answer.md").read_bytes()
    assert b and r["packet_sha256"]==m["packet_sha256"] and r["packet_bytes"]==m["packet_bytes"] and r["question_sha256"]==m["question_sha256"]
    assert r["answer_sha256"]==sha(b) and r["answer_bytes"]==len(b)
    assert r["model"]=="gpt-6.2-sol" and r["reasoning_effort"]=="high" and r["external_retrieval_calls"]==0
    start,end,seconds=span(r)
    assert r["question_reread_sha256"]==m["question_sha256"]
    expected=verify_card(root,case)["target_card_sha256"] if arm=="target_preserved" else None
    assert r["supplement_sha256"]==expected,"different or missing target card"
    wc=len(b.decode().split());assert r["word_count"]==wc
    return {"answer_sha256":sha(b),"answer_bytes":len(b),"word_count":wc,"elapsed_seconds":r["elapsed_seconds"],"word_limit":CASES[case][2],"word_limit_exceeded":wc>CASES[case][2],"external_retrieval_calls":0,"question_reread_sha256":r["question_reread_sha256"],"supplement_sha256":r["supplement_sha256"]}
def seal(root,case):
    for arm in ARMS:verify_writer(root,case,arm)
    d=root/"blind"/case;d.mkdir(parents=True,exist_ok=False);arms=list(ARMS);secrets.SystemRandom().shuffle(arms)
    mp={};path=root/"private"/"arm-map.json"
    for lab,arm in zip(("A","B"),arms):
        source=root/case/arm/"answer.md";b=source.read_bytes();(d/(lab+".md")).write_bytes(b)
        mp[lab]={"arm":arm,"sha256":sha(b)}
    prior=read(path) if path.exists() else {};assert case not in prior;prior[case]=mp;write(path,prior)
    return {"case":case,"blind_hashes":{lab:r["sha256"] for lab,r in mp.items()}}
def check_support(root,case):
    m=verify(root,case);s=read(root/case/"evaluation"/"support.json")
    assert s["case"]==case and s["packet_sha256"]==m["packet_sha256"] and s["question_sha256"]==m["question_sha256"] and s["key_sha256"]==sha((root/"keys"/(case+".md")).read_bytes())
    n=CASES[case][1]
    assert len(s["blocks"])==n and {b["id"] for b in s["blocks"]}=={f"{i:02d}" for i in range(1,n+1)}
    assert all(b["support"] in ("full","partial","absent") and b["target"] in ("direct","ancillary") for b in s["blocks"])
    return s
def aggregate(root):
    maps=read(root/"private"/"arm-map.json");out={"scope":"development isolated fixed evidence; no external acquisition by readers; C3 negative control","design_sha256":sha((root/"DESIGN.md").read_bytes()),"candidate_sha256":sha((root/"CANDIDATE.md").read_bytes()),"writer_base_sha256":sha((root/"WRITER-BASE.md").read_bytes()),"cases":[]}
    for case,(cap,n,limit) in CASES.items():
        m=verify(root,case);s=check_support(root,case);d=root/case/"evaluation";score=read(d/"scores.json");mapping=maps[case]
        assert score["case"]==case
        assert score["support_sha256"]==sha((d/"support.json").read_bytes()) and score["key_sha256"]==s["key_sha256"] and score["packet_sha256"]==m["packet_sha256"] and score["question_sha256"]==m["question_sha256"]
        assert {v["arm"] for v in mapping.values()}==set(ARMS)
        support={b["id"]:b["support"] for b in s["blocks"]};targets={b["id"]:b["target"] for b in s["blocks"]}
        assert len(score["blocks"])==n and {x["id"] for x in score["blocks"]}==set(support)
        rec={"case":case,"role":"negative_control" if case=="C3" else "difficult","max":n,"common":check_common(root,case),"question_sha256":m["question_sha256"],"key_sha256":s["key_sha256"],"support_sha256":score["support_sha256"],"score_sha256":sha((d/"scores.json").read_bytes()),"blocks":[],**verify_card(root,case)}
        for b in score["blocks"]:
            row={"id":b["id"],"support":support[b["id"]],"target":targets[b["id"]]}
            for lab,x in mapping.items():
                assert b[lab] in (0,.5,1);row[x["arm"]]=b[lab]
            row["delta"]=row["target_preserved"]-row["ordinary"];rec["blocks"].append(row)
        for lab,x in mapping.items():
            arm=x["arm"];b=(root/"blind"/case/(lab+".md")).read_bytes();w=verify_writer(root,case,arm)
            assert sha(b)==x["sha256"]==score["draft_sha256"][lab]==w["answer_sha256"]
            points=sum(a[arm] for a in rec["blocks"]);assert points==score["totals"][lab]
            w["score"]=points;w["material_errors"]=score["material_errors"][lab];w["unsupported_claims"]=score["unsupported_claims"][lab];w["scope_notes"]=score["scope_notes"][lab];w["unnecessary_exposition"]=score["unnecessary_exposition"][lab]
            rec[arm]=w
        rec["subsets"]={}
        for status in ("full","partial","absent"):
            bs=[b for b in rec["blocks"] if b["support"]==status];rec["subsets"][status]={"max":len(bs),**{arm:sum(b[arm] for b in bs) for arm in ARMS}}
        bs=[b for b in rec["blocks"] if b["support"]=="full" and b["target"]=="direct"]
        rec["direct_full"]={"max":len(bs),**{arm:sum(b[arm] for b in bs) for arm in ARMS},"improved_blocks":sum(b["delta"]>0 for b in bs),"worsened_blocks":sum(b["delta"]<0 for b in bs)}
        rec["score_delta"]=rec["target_preserved"]["score"]-rec["ordinary"]["score"]
        rec["extra_seconds"]=rec["target_preserved"]["elapsed_seconds"]-rec["ordinary"]["elapsed_seconds"]
        out["cases"].append(rec)
    for name,cs in (("difficult",out["cases"][:2]),("all",out["cases"])):
        t={"max":sum(c["max"] for c in cs),"subsets":{}}
        for arm in ARMS:t[arm]={k:sum(c[arm][k] for c in cs) for k in ("score","elapsed_seconds","word_count","answer_bytes","external_retrieval_calls")}
        for status in ("full","partial","absent"):t["subsets"][status]={k:sum(c["subsets"][status][k] for c in cs) for k in ("max",*ARMS)}
        t["direct_full"]={k:sum(c["direct_full"][k] for c in cs) for k in ("max",*ARMS,"improved_blocks","worsened_blocks")}
        t["delta"]=t["target_preserved"]["score"]-t["ordinary"]["score"];t["extra_seconds"]=t["target_preserved"]["elapsed_seconds"]-t["ordinary"]["elapsed_seconds"];t["relative_elapsed_percent"]=100*(t["target_preserved"]["elapsed_seconds"]/t["ordinary"]["elapsed_seconds"]-1)
        out[name]=t
    write(root/"aggregate-private.json",out);return out
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("op",choices=["freeze","verify","support","seal","aggregate"]);p.add_argument("case",nargs="?",choices=CASES);p.add_argument("--root",type=Path,default=Path(__file__).resolve().parents[1]);a=p.parse_args()
    f={"freeze":freeze,"verify":verify,"support":check_support,"seal":seal,"aggregate":aggregate}[a.op]
    result=f(a.root) if a.op=="aggregate" else f(a.root,a.case)
    if a.op=="aggregate":result={k:result[k] for k in ("difficult","all")}
    print(json.dumps(result,indent=2,ensure_ascii=False))

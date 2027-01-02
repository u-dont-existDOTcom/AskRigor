
#!/usr/bin/env python3
"""Verify fourth-edition case counts from the companion coded ledger.

Run python3 -I recount.py in a directory containing the four publication files.
First, second, third, final and blind actor answers are different stages; N10
is retained in the historical codes but excluded from the final counts.
External published figures and qualitative claims are pinned, not re-estimated.
No network or external packages.
"""
from pathlib import Path
import argparse, hashlib, json, re, sys
from collections import Counter
HERE=Path(__file__).resolve().parent
OPENING_SHA256="fd9bfd57850dd5dc405ce4d8d1de8cfafe1b5e5624df8fbff938602dcb0b8291"
CODES_SHA256="ff7d42076e023c2dabd234e771d969a213a3adeba11294d404c49f42ca6953c8"
SCREEN_SHA256="bfb5ec36ba568a612e6f23fe3e723faeb09c5df72a97ef5383683295952dc583"
WARNING_SHA256="3d5cb95789d2f1d0df359ddc2c398542fdc7929a18585dd2113960953be8ee40"
FIELDS="MSQWF"
STAGES=("first","second","final")
ALLOWED=dict(M=set("YRNU"), S=set("YPNU"), Q=set("YNU"), W=set("PCNU"), F={"F","F?","M","A","N"})
ORIGINAL_CASES={f"{g}{i:02}" for g,n in (("O",19),("N",23)) for i in range(1,n+1)}
DELTAS={**{k:"Y" for k in ("N07-M","N23-M","O07-M","O15-M","N05-Q","N08-Q")},"O07-F":"N"}
PAPER={"O01":"direct_summary","O11":"direct_summary","O16":"direct_summary","O15":"earlier_warning","O18":"earlier_warning","O17":"secondary"}
def require(ok,msg):
    if not ok: raise ValueError(msg)
def digest(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,separators=(",",":")).encode()).hexdigest()
def cells(line):return [x.strip() for x in line.strip().strip("|").split("|")]
def select(text,pattern):return [cells(l) for l in text.splitlines() if re.match(pattern,l)]
def expect(hay,needle):require(needle in hay,"missing or stale counted statement: "+needle)
def collapse(x):return "regulator" if x in {"R","N"} else "maker" if x=="Y" else "can't tell"
def actor(rs):
    c=Counter(collapse(x["M"]) for x in rs)
    return len(rs),c["regulator"],c["maker"],c["can't tell"]
def num(rs,key,vals):
    c=Counter(r[key] for r in rs)
    return [c[v] for v in vals]
def fmt(rs,key,vals):return " / ".join(map(str,num(rs,key,vals)))
def load_codes(folder):
    c=json.loads((folder/"codes.json").read_text())
    require(digest(c)==CODES_SHA256,"codes pin changed")
    expected={cid+"-"+k for cid in ORIGINAL_CASES for k in FIELDS if (cid[0],k) not in {("O","W"),("N","F")}}
    require(set(c)==expected,"code keys changed")
    historical={}
    active={}
    for cid in sorted(ORIGINAL_CASES):
        row={"id":cid}
        for field in FIELDS:
            key=cid+"-"+field
            if key not in c:continue
            x=c[key]
            require(x["included"]==(cid!="N10"),"eligibility flag: "+key)
            if field=="W":
                require(x["first"] in ALLOWED[field] and x["second"] is x["third_final"] is x["final"] is None and not x["third_judge"],"W provenance: "+key)
                row[field]=x["first"]
            else:
                require(all(x[v] in ALLOWED[field] for v in (*STAGES,"third_final")),"bad code: "+key)
                require(x["third_judge"]==(x["first"]!=x["second"]),"third judge flag: "+key)
                require(x["final"]==DELTAS.get(key,x["third_final"]),"unapproved final-code delta: "+key)
                row[field]=x["final"]
            if field=="M":
                require(x["reading"] in {"regulator","maker","can't tell"},"bad blind answer")
                row.update(reading=x["reading"],third_actor=collapse(x["third_final"]))
            if field=="F":
                require(x.get("paper_evidence")==PAPER.get(cid),"paper evidence field: "+key)
                if x["final"]=="F":require(cid in PAPER,"missing favourable evidence")
        historical[cid]=row
        if cid!="N10":active[cid]=row
    require({cid for cid,x in historical.items() if x.get("F")=="F"}==set(PAPER),"F set")
    return c,historical,active
def build_block(c,historical,active,frame):
    old=[r for k,r in active.items() if k[0]=="O"]
    new=[r for k,r in active.items() if k[0]=="N"]
    o,n=actor(old),actor(new)
    total=tuple(a+b for a,b in zip(o,n))
    screen=sum(r[3]!="Not screened" for r in frame)
    sc=Counter(r[3] for r in frame)
    decisive=[r for r in new if r["S"]=="Y"]
    d=len(decisive); req=sum(r["Q"]=="Y" for r in decisive)
    cond=sum(r["W"] in "PC" for r in decisive)
    f=sum(r["F"]=="F" for r in old)
    diffs=[r for r in active.values() if r["reading"]!=r["third_actor"]]
    changed=[r for r in diffs if collapse(r["M"])!=r["third_actor"]]
    same=len(active)-len(diffs)
    assert all(collapse(r["M"])==r["reading"]=="maker" for r in changed)
    added_maker=len(changed)
    lines=[
      f"Older regulator/maker/unclear: {o[1]}/{o[2]}/{o[3]} of {o[0]}. Newer: {n[1]}/{n[2]}/{n[3]} of {n[0]}. Combined: {total[1]} regulator, {total[2]} maker, {total[3]} unclear out of {total[0]}; the frames are not a representative pooled sample.",
      "",
      f"Screening: {len(frame)} candidates, {screen} screened, {sc['Y']} eligible, {sc['X']} excluded, {sc['U']} unresolved, {sc['Not screened']} not screened. Historical N10 retained but not counted.",
      "",
      f"Blind comparisons to the third-edition collapsed actor: {same} of {len(active)} agree; {len(diffs)} differences ({', '.join(r['id'] for r in diffs)}), {len(changed)} changed ({', '.join(r['id'] for r in changed)}), all {added_maker} to the maker. The two rejected answers are preserved in codes.json.",
      "",
      "| Code and order | Older | Newer |","|---|---|---|",
      f"| First actor (Y / R / N / U) | {fmt(old,'M','YRNU')} | {fmt(new,'M','YRNU')} |",
      f"| Decisive maker study (Y / P / N / U) | {fmt(old,'S','YPNU')} | {fmt(new,'S','YPNU')} |",
      f"| Required study (Y / N / U) | {fmt(old,'Q','YNU')} | {fmt(new,'Q','YNU')} |",
      f"| Newer advance promise/condition (P / C / N / U) | — | {fmt(new,'W','PCNU')} |",
      f"| Older paper interpretation (F / F? / M / A / N) | {fmt(old,'F',['F','F?','M','A','N'])} | — |",
      "",
      f"Of {d} newer decisive maker studies, {req} were required, including two usage/safety studies (N05/N08), and {cond} were associated with a conditional approval or prior promise. The sets overlap. N20 is directly supported by Health Canada; Q=Y for uncompleted N09/N12 does not enter this numerator. N16 is one additional partly maker-funded trial among several deciding studies: under a broader reading {d+1} of {n[0]}, with at least {req} required of {d+1}.",
      "",
      f"- Assign all unclear to the maker: combined regulator/maker = {total[1]}/{total[2]+total[3]}, older = {o[1]}/{o[2]+o[3]}, newer = {n[1]}/{n[2]+n[3]}.",
      f"- Assign all unclear to the regulator: combined regulator/maker = {total[1]+total[3]}/{total[2]}; newer = {n[1]+n[3]}/{n[2]}.",
      f"- Favourable papers: {f} of {o[0]}; {sum(c[k+'-F'].get('paper_evidence')=='direct_summary' for k in PAPER)} directly identified in the summaries in the previous edition, {f-1} if the secondary O17 extraction is set aside. F? and mixed conclusions are not counted.",
      f"- Broader paper interpretation includes uncertain F? and mixed M: {sum(r['F'] in {'F','F?','M'} for r in old)}. This is a different reading, not a fresh verified count.",
    ]
    for excluded in ({"N07"},{"N12"},{"N07","N12"}):
        t=actor([r for r in new if r["id"] not in excluded])
        lines.append(f"- If eligibility excludes {', '.join(sorted(excluded))}, newer regulator/maker/unclear = {t[1]}/{t[2]}/{t[3]} of {t[0]}; assigning unclear to makers gives {t[1]}/{t[2]+t[3]}.")
    original=actor([r for k,r in historical.items() if k[0]=="N"])
    lines += [
      f"- For comparability only, including the ineligible N10 would give newer regulator/maker/unclear = {original[1]}/{original[2]}/{original[3]} of {original[0]}.",
      f"- Narrower decisive-study reading excludes N15 (independent investigator control despite maker grant): {d-1} of {n[0]}; excluding the two decisive usage studies instead gives {d-2}, and all three gives {d-3}. These are alternate definitions, not proof that grants establish sponsor control.",
      "",
      "A first documented withdrawal step is not a measure of acting promptly or independently, and cannot establish how a drug company or regulator would act without the other. The four changes towards the maker are a warning about missing records, not a measured rate of unpublished maker decisions."
    ]
    return "\n".join(lines)
def recount(folder):
    raw=(folder/"report.md").read_bytes()
    opening,sep,_=raw.partition(b"\n---\n\n")
    require(sep and hashlib.sha256(opening).hexdigest()==OPENING_SHA256,"opening pin")
    opening=opening.decode(); text=raw.decode()
    c,historical,active=load_codes(folder)
    rows=select(text,r"^\| [ON]\d\d \|")
    require([r[0] for r in rows]==sorted(active,key=lambda k:(k[0]!="O",k)),"retained row set/order")
    for r in rows:
        require(len(r)==10 and ";" in r[1] and "https://" in r[7] and r[8],"bad row "+str(r[:2]))
        cid=r[0]; x=active[cid]
        for i,k in enumerate(FIELDS,2):
            key=cid+"-"+k
            if key not in c:require(r[i]=="—","not applicable "+key);continue
            y=c[key]
            want=y["first"] if k=="W" else " / ".join(y[s] for s in STAGES)
            require(r[i]==want,"row/code mismatch "+key)
        require(r[9]==x["reading"],"blind actor row mismatch "+cid)
    expect(text,"Left out, with the reason — N10")
    frame=select(text,r"^\| \d+ \|")
    require(digest(frame)==SCREEN_SHA256,"screen pin")
    screen=sum(r[3]!="Not screened" for r in frame)
    elig=Counter(r[3] for r in frame)
    require(len({r[1] for r in frame})==len(frame),"duplicate candidate")
    for i,r in enumerate(frame,1):
        require(int(r[0])==i and (screen*i//len(frame)>screen*(i-1)//len(frame))==(r[3]!="Not screened"),"screen selection")
    require([r[4] for r in frame if r[3]=="Y"]==[k for k in active if k.startswith("N")],"screen eligible IDs")
    old=[r for k,r in active.items() if k[0]=="O"]; new=[r for k,r in active.items() if k[0]=="N"]
    o,n=actor(old),actor(new); t=tuple(a+b for a,b in zip(o,n))
    for label,a,b in zip(("Medicines","Regulator took the first step","Maker took the first step","Can't tell"),o,n):
        expect(opening,f"| {label} | {a} | {b} |")
    expect(opening,f"We looked at {t[0]} cases")
    expect(opening,f"wrote down {len(frame)} candidates")
    expect(opening,f"checked {screen} of them, about every second one; {elig['Y']} fitted")
    expect(opening,f"{t[1]} cases to {t[2]+t[3]} in both lists together")
    expect(opening,f"{n[1]} to {n[2]+n[3]}, counted that way")
    require(t[1]>t[2]+t[3] and n[1]>n[2]+n[3],"page-one sensitivity")
    d=[r for r in new if r["S"]=="Y"]; q=sum(r["Q"]=="Y" for r in d)
    expect(opening,f"In {len(d)} of our {n[0]} newer cases")
    expect(opening,f"at least {q} of those {len(d)} cases")
    fids={r["id"] for r in old if r["F"]=="F"}
    warn=select(text,r"^\| \*\*O\d\d\*\* ")
    require(digest(warn)==WARNING_SHA256,"warning table pin")
    warning={re.match(r"\*\*(O\d\d)\*\*",r[0])[1]:r for r in warn}
    require(len(warning)==len(warn) and set(warning)==fids,"F table set")
    direct={k for k in fids if c[k+"-F"]["paper_evidence"]=="direct_summary"}
    sec={k for k in fids if c[k+"-F"]["paper_evidence"]=="secondary"}
    require(all(warning[k][3].startswith("**Yes**") and warning[k][4] in {"Same paper","Earlier; same paper"} for k in direct),"direct paper support")
    require(all(warning[k][3].startswith("**Yes, secondary attribution only**") and warning[k][4]=="Same paper (secondary)" for k in sec),"secondary paper support")
    expect(opening,f"In {len(fids)} of the {o[0]} older cases, by our count")
    expect(opening,f"At least {len(direct)} of those {len(fids)} papers")
    expect(opening,f"without it, the count is {len(fids)-len(sec)}")
    diffs={k for k,r in active.items() if r["reading"]!=r["third_actor"]}
    changes={k for k,r in active.items() if collapse(r["M"])!=r["third_actor"]}
    require(changes<=diffs,"changed actor absent from blind differences")
    require(all(collapse(active[k]["M"])==active[k]["reading"]=="maker" for k in changes),"changes not all maker")
    expect(opening,f"same answer in {len(active)-len(diffs)} of the {len(active)} cases")
    words={0:"zero",1:"one",2:"two",3:"three",4:"four",5:"five",6:"six",7:"seven"}
    expect(opening,f"other {words[len(diffs)]} and changed {words[len(changes)]}. All {words[len(changes)]} changes went to the maker.")
    # Historical agreement remains a different denominator and adjudication.
    exact_codes={k:v for k,v in c.items() if not k.endswith("-W")}
    disputed=[v for v in exact_codes.values() if v["first"]!=v["second"]]
    win1=sum(v["third_final"]==v["first"] for v in disputed)
    win2=sum(v["third_final"]==v["second"] for v in disputed)
    expect(text,f"original {len(exact_codes)} applicable field codes, {len(exact_codes)-len(disputed)} agreed exactly; the third judge retained the first code on {win1} of {len(disputed)} disagreements, the second on {win2} and neither on {len(disputed)-win1-win2}")
    for field,collapsed,label in [("M",False,"M"),("M",True,"M collapsed (N/R together)"),("S",False,"S"),("Q",False,"Q"),("F",False,"F")]:
        ratios=[]
        for g in ("O","N",None):
            v=[x for k,x in exact_codes.items() if k.endswith("-"+field) and (not g or k.startswith(g))]
            a=sum((collapse(x["first"])==collapse(x["second"])) if collapsed else x["first"]==x["second"] for x in v)
            ratios.append(f"{a}/{len(v)}" if v else "—")
        expect(text,"| "+label+" | "+" | ".join(ratios)+" |")
    orig_diffs=sum(r["reading"]!=r["third_actor"] for r in historical.values())
    expect(text,f"{len(historical)-orig_diffs} of the original {len(historical)}, {len(active)-len(diffs)} of the retained {len(active)}")
    rul=(folder/"rulings.md").read_text()
    ruling_rows=select(rul,r"^\| [ON]\d\d-[MSQF] \|")
    expected={k for k,x in exact_codes.items() if x["third_judge"]}|set(DELTAS)
    require({r[0] for r in ruling_rows}==expected and len(ruling_rows)==len(expected),"ruling row set")
    for r in ruling_rows:
        x=c[r[0]]
        require(r[1:]==[x["first"]+" / "+x["second"],x["third_final"],"**"+x["final"]+"**",x.get("reading","—")],"ruling codes mismatch "+r[0])
    block=re.search(r"<!-- RECOUNT START -->\n(.*?)\n<!-- RECOUNT END -->",text,re.S)
    require(block and block[1]==build_block(c,historical,active,frame),"recount/sensitivity block stale")
    print(f"OK: {o[1]}/{o[2]}/{o[3]}, {n[1]}/{n[2]}/{n[3]}, combined {t[1]}/{t[2]}/{t[3]} of {t[0]}; studies {len(d)}/{n[0]}, required {q}/{len(d)}, favourable {len(fids)}/{o[0]}; blind {len(active)-len(diffs)}/{len(active)}, {len(diffs)} differences, {len(changes)} changed to maker.")
    print("Reported external review and VIGOR figures pinned, not recalculated; source interpretation not tested.")
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("folder",type=Path,nargs="?",default=HERE)
    try:recount(p.parse_args().folder)
    except (ValueError,KeyError,IndexError,OSError,AssertionError,TypeError) as e:
        print("FAIL:",e,file=sys.stderr);return 1
    return 0
if __name__=="__main__":sys.exit(main())

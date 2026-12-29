#!/usr/bin/env python3
"""Unseal ONLY after all case grades frozen; validate bindings and calculate fully paired totals."""
import argparse, pathlib, json, hashlib, statistics
ARMS=("ordinary","full","conditional")
CASES=("C1","C2","C3","C4")
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
def main():
 p=argparse.ArgumentParser();p.add_argument("root",type=pathlib.Path);a=p.parse_args();root=a.root
 rows=[];scores={arm:[] for arm in ARMS};times={arm:[] for arm in ARMS}
 for c in CASES:
  g=read(root/"grades"/(c+".json"));m=read(root/"sealed"/(c+".json"))
  assert set(m)=={"U","V","W"} and set(m.values())==set(ARMS)
  assert g["case"]==c and g["key_sha256"]==digest(root/"keys"/(c+".md"))
  row={"case":c}
  for label,arm in m.items():
   assert g["draft_sha256"][label]==digest(root/"blind"/c/(label+".md"))==digest(root/arm/c/"passing-draft.md")
   b=g["scores"][label]["blocks"];assert len(b)==10 and all(x in (0,0.5,1) and not isinstance(x,bool) for x in b)
   total=sum(b);assert total==g["scores"][label]["total"]
   s=read(root/arm/c/"summary.json")
   time=s.get("elapsed_s",s.get("total_seconds"));assert isinstance(time,(int,float)) and time>0
   row[arm]={"score":total,"elapsed_s":time,"full":b.count(1),"partial":b.count(.5),"missing":b.count(0),"material_errors":g["scores"][label].get("material_errors",[])}
   scores[arm].append(total);times[arm].append(time)
  rows.append(row)
 out={"pairs":rows, "totals":{arm:{"score":sum(scores[arm]),"completeness_pct":sum(scores[arm])/40*100,"elapsed_s":sum(times[arm]),"mean_elapsed_s":statistics.mean(times[arm]),"median_elapsed_s":statistics.median(times[arm])} for arm in ARMS}}
 for arm,base in (("full","ordinary"),("conditional","ordinary"),("conditional","full")):
  x,y=out["totals"][arm],out["totals"][base]
  out[arm+"_vs_"+base]={"completeness_pp":x["completeness_pct"]-y["completeness_pct"],"elapsed_s":x["elapsed_s"]-y["elapsed_s"],"elapsed_pct":100*(x["elapsed_s"]/y["elapsed_s"]-1)}
 print(json.dumps(out,indent=2))
if __name__=="__main__":main()

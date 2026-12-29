#!/usr/bin/env python3
"""Private case verification; emit only hashes, timing, claimed source counts and gate decisions."""
import argparse, pathlib, json, hashlib
from verify_three import verify_menu, checked_draft, read_json, sha
from conditional_gate import evaluate

def main():
 p=argparse.ArgumentParser()
 p.add_argument("root",type=pathlib.Path)
 p.add_argument("arm",choices=("ordinary","full","conditional"))
 p.add_argument("case",choices=("C1","C2","C3","C4"))
 a=p.parse_args();d=a.root/a.arm/a.case
 f=read_json(a.root/"frozen/menus.json")
 m=verify_menu(f,a.case,read_json(d/"menu.json"))
 draft=checked_draft(d)
 s=read_json(d/"summary.json")
 out={"arm":a.arm,"case":a.case,"menu_common_exact":m["input_exact"],"all_selected":m["all_selected"],"tasks":m["task_ids"],"digest":m["server"]["menu_digest"],"menu_sha256":sha((d/"menu.json").read_bytes()),"draft_sha256":sha(draft),"draft_bytes":len(draft),"finalizer_sha256":sha((d/"finalizer.json").read_bytes()),"summary_sha256":sha((d/"summary.json").read_bytes())}
 for k,v in s.items():
  if isinstance(v,(int,float,bool)) or k in {"status","findings_save"}:
   out[k]=v
 if a.arm=="conditional":
  ledger=(d/"ledger.json").read_bytes(); decision=read_json(d/"decision.json")
  out["gate_replay_matches"]=evaluate(json.loads(ledger))=={k:v for k,v in decision.items() if k!="input_sha256"}
  out["gate_input_hash_matches"]=decision.get("input_sha256")==sha(ledger)
  counts={}
  for item in decision["decisions"]:
   name=item["decision"];counts[name]=counts.get(name,0)+1
  out["gate_decision_counts"]=counts
  out["gate_mode"]=decision["mode"]
 print(json.dumps(out,ensure_ascii=False,indent=2))
if __name__=="__main__":main()

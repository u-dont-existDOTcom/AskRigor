#!/usr/bin/env python3
"""Experimental advisory gate over model-declared claim coverage.

No source retrieval, semantic judgment, finalizer blocker, or production use.
Ledger must be captured during ordinary research, not reconstructed after the
trigger decision. The caller owns judgment, provenance, and follow-up.
"""
import argparse
import hashlib
import json
from pathlib import Path

STATES = {"examined", "partial", "unresearched", "inaccessible"}
IMPACTS = {"material", "minor"}
FIELDS = {"id","claim","counterevidence","impact","impact_reason","status","observations","next_action","action_reason"}
OBS_FIELDS = {"source","depth","observation"}
DEPTHS = {"full_text","partial_text","abstract","screened","route_failure"}

def nonempty(value):
    return isinstance(value,str) and bool(value.strip())

def evaluate(ledger):
    if not isinstance(ledger,dict) or set(ledger)!={"claims"} or not isinstance(ledger["claims"],list):
        raise ValueError("ledger requires exactly claims: array")
    if not 3 <= len(ledger["claims"]) <= 5:
        raise ValueError("track 3–5 decision-relevant claims")
    ids=set()
    decisions=[]
    for row in ledger["claims"]:
        if not isinstance(row,dict) or set(row)!=FIELDS:
            raise ValueError("claim has missing or unknown fields")
        for field in ("id","claim","counterevidence","impact_reason","action_reason"):
            if not nonempty(row[field]):
                raise ValueError(f"empty {field}")
        if row["id"] in ids: raise ValueError("duplicate claim id")
        ids.add(row["id"])
        state,impact,obs,action = row["status"],row["impact"],row["observations"],row["next_action"]
        if state not in STATES or impact not in IMPACTS: raise ValueError("invalid status or impact")
        if action is not None and not nonempty(action): raise ValueError("next_action must be null or nonempty")
        if not isinstance(obs,list): raise ValueError("observations must be a list")
        for item in obs:
            if not isinstance(item,dict) or set(item)!=OBS_FIELDS:
                raise ValueError("invalid observation")
            if not nonempty(item["source"]) or not nonempty(item["observation"]) or item["depth"] not in DEPTHS:
                raise ValueError("invalid observation identity, depth or result")
        if state=="unresearched" and obs:
            raise ValueError("unresearched cannot declare completed observations; use partial")
        if state!="unresearched" and not obs:
            raise ValueError("non-unresearched requires a recorded observation")
        if state=="examined" and not any(o["depth"] in {"full_text","partial_text","abstract"} for o in obs):
            raise ValueError("screening or route failures alone cannot establish examination")
        if state=="examined" and action is not None:
            raise ValueError("examined must have no remaining material search action; use partial")
        if impact=="minor":
            decision="skip_minor"
        elif state=="examined":
            decision="skip_examined"
        elif action is not None:
            decision="target"
        else:
            decision="report_unresolved"
        decisions.append({"id":row["id"],"decision":decision,"next_action":action if decision=="target" else None,
                          "reason":row["impact_reason"]+" | "+row["action_reason"]})
    return {"mode":"targeted" if any(d["decision"]=="target" for d in decisions) else "no_extra_search",
            "decisions":decisions,
            "limitations":"Based on caller's declared coverage and materiality; not proof of completeness or semantic validity. Report unresolved claims; do not treat invalid input as permission to skip."}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("ledger",type=Path)
    p.add_argument("output",type=Path)
    a=p.parse_args()
    raw=a.ledger.read_bytes()
    try:
        out=evaluate(json.loads(raw))
        out["input_sha256"]=hashlib.sha256(raw).hexdigest()
        a.output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
        a.output.chmod(0o600)
    except (ValueError, TypeError,KeyError) as e:
        p.exit(2,f"Invalid ledger: {e}\n")
if __name__=="__main__": main()

#!/usr/bin/env python3
"""Verify exact frozen common menu inputs/outputs and anonymize checked drafts.

Private input directory only; this script never opens keys or outputs receipts.
This is an experiment harness, not a production check.
"""
import argparse, hashlib, json, pathlib, secrets
def sha(data): return hashlib.sha256(data).hexdigest()
def read_json(p): return json.loads(p.read_text())
def normalize_menu(x):
    a = x.get("args",x.get("a",x.get("outbound_args")))
    a = a.get("later_inputs", a)
    a = a["researchMenu"]
    r = x.get("result",x.get("r",x.get("returned_result")))
    r = r.get("structuredContent", r)["researchMenu"]
    return a, r
def verify_menu(frozen, case, packet):
    a,r=normalize_menu(packet)
    expected={**frozen[case],**{k:frozen[k] for k in ("person_reason","steering_choice","person_go_ahead")}}
    different=[k for k,v in expected.items() if a.get(k)!=v]
    actual_tasks=r.get("tasks",[])
    actual_selection=r.get("went_ahead")
    server_fields = {
        "tasks":actual_tasks,
        "recommended":r.get("recommended"),
        "recommended_minutes":r.get("recommended_minutes"),
        "went_ahead":actual_selection,
        "next":r.get("next"),
        "menu_digest":r.get("menu_digest"),
        "steering_could_help":r.get("steering_could_help"),
        "say_reading_first":r.get("say_reading_first"),
        "style":r.get("style"),
        "check_back_minutes":r.get("check_back_minutes"),
        "adjustment_detail":r.get("adjustment_detail"),
        "target_matches_plain_answer":r.get("target_matches_plain_answer"),
        "first_menu":r.get("first_menu"),
    }
    return {"input_exact":not different,"different_input_fields":different,
            "all_selected":actual_selection=="all" and r.get("next")=="go_on",
            "task_ids":[t.get("n") for t in actual_tasks],
            "server":server_fields}
def checked_draft(case_dir):
    p=case_dir/"passing-draft.md"
    draft=p.read_bytes()
    packet=read_json(case_dir/"finalizer.json")
    if not ("args" in packet or "a" in packet):
        packet=packet["attempts"][-1]
    a=packet.get("args",packet.get("a",packet.get("payload")))
    a=a if "answer_draft" in a else a.get("later_inputs",a)
    r=packet.get("result",packet.get("r"))
    r=r.get("structuredContent",r)
    assert a["answer_draft"].encode()==draft, "draft not exact finalizer input"
    assert r["checked_answer"].encode()==draft, "draft not exact checked answer"
    assert r["status"] in ("ready","ready_with_limits") and r["answer_checked"] and not r.get("next_steps")
    return draft
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("root",type=pathlib.Path)
    parser.add_argument("case",choices=["C1","C2","C3","C4"])
    args=parser.parse_args()
    root,case=args.root,args.case
    f=read_json(root/"frozen/menus.json")
    arms=("ordinary","full","conditional")
    ds=[root/arm/case for arm in arms]
    results=[verify_menu(f,case,read_json(d/"menu.json")) for d in ds]
    same=all(r["server"]==results[0]["server"] for r in results)
    print(json.dumps({"case":case,"exact_common_inputs":[r["input_exact"] for r in results],
        "exact_returned_menu":same,"all_selected_all":all(r["all_selected"] for r in results),
        "exact_five_tasks":all(len(r["task_ids"])==5 for r in results),
        "arm_details":results},ensure_ascii=False,indent=2))
    assert same and all(r["input_exact"] and r["all_selected"] and len(r["task_ids"])==5 for r in results), "menu mismatch; not an identical-menu pair"
    drafts=[checked_draft(d) for d in ds]
    pairs=list(zip(arms,drafts))
    secrets.SystemRandom().shuffle(pairs)
    blind=root/"blind"/case; blind.mkdir(parents=True, mode=0o700, exist_ok=False)
    sealed=root/"sealed"; sealed.mkdir(mode=0o700,exist_ok=True)
    h={}; m={}
    for label,(arm,draft) in zip(("U","V","W"),pairs):
        q=blind/f"{label}.md";q.write_bytes(draft);q.chmod(0o600)
        h[f"{label}.md"]=sha(draft);m[label]=arm
    q=blind/"HASHES.json";q.write_text(json.dumps(h,indent=2)+"\n");q.chmod(0o600)
    q=sealed/f"{case}.json";q.write_text(json.dumps(m,indent=2)+"\n");q.chmod(0o600)
    print(json.dumps({"blind_packet":str(blind),"hashes":h}))
if __name__=="__main__":main()

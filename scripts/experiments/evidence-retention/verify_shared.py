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
def get_finalizer(d):
    x=read_json(d/"finalizer.json")
    if "args" not in x and "a" not in x: x=x["attempts"][-1]
    a=x.get("args",x.get("a",x.get("payload")))
    r=x.get("result",x.get("r"));r=r.get("structuredContent",r)
    return a,r
def main():
    from retention import verify
    parser=argparse.ArgumentParser()
    parser.add_argument("root",type=pathlib.Path)
    parser.add_argument("case",choices=["R1","R2","R3","R4"])
    a=parser.parse_args();root,case=a.root,a.case
    f=read_json(root/"frozen/menus-runtime.json")
    arms=("base","retention","target")
    dirs=[root/arm/case for arm in arms]
    m=verify_menu(f,case,read_json(dirs[0]/"menu.json"))
    # One actual accepted menu is shared by all nested arms. Report added
    # optional schema metadata rather than mislabel it exact frozen input.
    actual,_=normalize_menu(read_json(dirs[0]/"menu.json"))
    extras=[]
    if not m["input_exact"]:
        assert m["different_input_fields"]==["tasks"], "non-task menu mismatch"
        for planned,used in zip(f[case]["tasks"],actual["tasks"],strict=True):
            assert all(used.get(k)==v for k,v in planned.items()), "original task field changed"
            extra={k:v for k,v in used.items() if k not in planned}
            assert set(extra)<= {"sources","person_asked"}, "unexpected menu metadata"
            extras.append(extra)
    assert m["all_selected"] and m["task_ids"]==[1,2,3,4,5]
    verify(dirs[0]);mh=sha((dirs[0]/"manifest.json").read_bytes())
    drafts=[checked_draft(d) for d in dirs]
    assert (dirs[1]/"input-draft.md").read_bytes()==drafts[0]
    assert (dirs[2]/"input-draft.md").read_bytes()==drafts[1]
    s1=read_json(dirs[1]/"summary.json");s2=read_json(dirs[2]/"summary.json")
    for s in (s1,s2):
        assert s["base_draft_sha256"]==sha(drafts[0])
        assert s["base_manifest_sha256"]==mh
    assert s2["retention_draft_sha256"]==sha(drafts[1])
    aa=[get_finalizer(d)[0] for d in dirs]
    assert all(x["research_target"]==aa[0]["research_target"]==f[case]["research_target"] for x in aa)
    assert aa[1]["receipts"]==aa[0]["receipts"], "retention acquired or removed source receipts"
    assert all(r in aa[2]["receipts"] for r in aa[0]["receipts"]), "target lost original receipts"
    print(json.dumps({"case":case,"frozen_menu_exact":m["input_exact"],"optional_task_metadata_added":extras,"all_five_selected":True,
        "base_packet_unchanged":True,"base_manifest_sha256":mh,"base_draft_sha256":sha(drafts[0]),
        "retention_draft_sha256":sha(drafts[1]),"target_draft_sha256":sha(drafts[2]),
        "retention_receipts_exact":True,"target_contains_base_receipts":True,
        "target_receipts_added":len(aa[2]["receipts"])-len(aa[0]["receipts"]),
        "drafts_exact_checked":True}))
    pairs=list(zip(arms,drafts));secrets.SystemRandom().shuffle(pairs)
    blind=root/"blind"/case;blind.mkdir(parents=True,mode=0o700,exist_ok=False)
    sealed=root/"sealed";sealed.mkdir(parents=True,mode=0o700,exist_ok=True)
    h={};mapping={}
    for label,(arm,draft) in zip(("U","V","W"),pairs):
        q=blind/f"{label}.md";q.write_bytes(draft);q.chmod(0o600)
        h[f"{label}.md"]=sha(draft);mapping[label]=arm
    q=blind/"HASHES.json";q.write_text(json.dumps(h,indent=2)+"\n");q.chmod(0o600)
    q=sealed/f"{case}.json";q.write_text(json.dumps(mapping,indent=2)+"\n");q.chmod(0o600)
    print(json.dumps({"blind_packet":str(blind),"hashes":h}))
if __name__=="__main__":main()

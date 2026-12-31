"""Derive public metrics without original questions, evidence, keys, drafts or grader prose."""
import json, sys
from pathlib import Path

root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
data=json.loads((root/"aggregate-private.json").read_text())
for case in data["cases"]:
    for arm in ("ordinary","target_preserved"):
        for field in ("material_errors","unsupported_claims","scope_notes","unnecessary_exposition"):
            case[arm][field+"_count"]=len(case[arm].pop(field))
data["public_scope"]="Sanitized frozen rubric points and integrity digests; no original question, key, draft, packet or grader prose. Wall time measured per writer, not total experiment or research time."
(root/"aggregate.json").write_text(json.dumps(data,indent=2,ensure_ascii=False)+"\n")

"""Verify the frozen inputs and print the v1/v2 tables. Run with python3 join.py from any directory."""
import csv
import hashlib
import json
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = HERE.parent
FIELDS = ("target_fix", "facts", "numbers", "scope", "unsupported_addition", "harmful_omission", "adequate")
GRADE_HASH = "ad6f979045c6c95290fe542c95dc5ce4757766807937e2d98474c47bd6fa6a9d"

def digest(data):
    return hashlib.sha256(data).hexdigest()

def by_id(name):
    rows = [json.loads(line) for line in (HERE / name).read_text().splitlines()]
    index = {row["id"]: row for row in rows}
    if len(index) != len(rows):
        raise ValueError(f"Duplicate ID in {name}")
    return index

def joined_rows():
    if digest((HERE / "grades.jsonl").read_bytes()) != GRADE_HASH:
        raise ValueError("Blind grades differ from the pre-join digest")
    grades = by_id("grades.jsonl")
    packets = by_id("packets.jsonl")
    keys = by_id("assignment-key.jsonl")
    with (BASE / "scores.csv").open(newline="") as stream:
        scores = list(csv.DictReader(stream))
    v1 = {"raw/{case}/{pass}/{arm}/{model}/{run}.json".format(**r): r for r in scores}
    raw_paths = {p.relative_to(BASE).as_posix() for p in (BASE / "raw").rglob("run-*.json")}
    if (len(scores) != 178 or len(keys) != 178 or keys.keys() != grades.keys()
            or keys.keys() != packets.keys() or len(v1) != 178 or set(v1) != raw_paths
            or {r["file"] for r in keys.values()} != raw_paths):
        raise ValueError("The inputs do not cover exactly the same 178 runs")
    for blind_id, k in keys.items():
        p, g, row = packets[blind_id], grades[blind_id], v1[k["file"]]
        if (p["case"] != row["case"] or digest(p["answer"].encode()) != k["answer_sha256"]
                or digest((BASE / k["file"]).read_bytes()) != k["raw_sha256"]):
            raise ValueError(f"Binding mismatch for {blind_id}")
        if any(type(g[f]) is not int or g[f] not in (0, 1) for f in FIELDS) or not g["note"].strip():
            raise ValueError(f"Invalid judgment for {blind_id}")
        correction = int(row["correction_present"] == "true")
        error = int(row["new_error"] == "true")
        yield {**row, **g, "v1_fix": correction, "v1_error": error, "v1_joint": correction * (1-error)}

def counts(rows):
    return [len(rows)] + [sum(r[f] for r in rows) for f in ("v1_fix", "v1_error", "v1_joint", *FIELDS)]

def tables(rows):
    for split in ("DEVELOPMENT", "VALIDATION"):
        print(f"### {split.title()}\n")
        print("| Case | Pass | Model | Arm | n | v1 fix | v1 error | v1 joint | T | F | N | S | A | O | W |")
        print("|" + "---|" * 15)
        groups = defaultdict(list)
        for row in rows:
            if row["use"] == split:
                groups[(row["case"], row["pass"], row["model"], row["arm"])].append(row)
        for (case, stage, model, arm), group in sorted(groups.items()):
            labels = [case, stage.split("-")[0], model.removeprefix("claude-").replace("-5-5", " 5.5"), arm]
            print("| " + " | ".join(map(str, labels + counts(group))) + " |")
        print()

if __name__ == "__main__":
    tables(list(joined_rows()))

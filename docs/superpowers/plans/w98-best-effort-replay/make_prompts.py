#!/usr/bin/env python3
"""Read-only offline paired replay. Does not call any model, server or external service."""
import argparse
import copy
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPAIR = (
    "\nDo your best to fix each listed problem with the evidence and tools available. "
    "Do not invent evidence or make a correction the evidence contradicts. "
    "Recheck after a correction or new evidence that could resolve an open problem, not just to repeat the check. "
    "If no useful repair or evidence step remains, give the best supported partial answer now and say what you could not verify."
)
# Exact inverse of the result-text edits relative to 813, not a new server run.
OLD = [
    (REPAIR, ""),
    ("If a correction or new evidence warrants another check this turn, pass this as round_token: ",
     "Pass this as round_token in this turn's next finalize_research call: "),
    ("If this result calls for another check, pass this as round_token: ",
     "Pass this as round_token in this turn's next finalize_research call: "),
    ("carry_forward, use that value as carried_state if you check again, so what "
     "it carried still holds; otherwise use this one on the next check, in this turn or a later one: ",
     "carry_forward, pass that value as carried_state in this turn's next finalize_research call, so what "
     "it carried still holds; otherwise pass this one, in this turn or a later one: "),
    ("If you check again, in this turn or a later one, pass this as carried_state: ",
     "Pass this as carried_state in this conversation's next finalize_research call, in this turn or a later one: "),
    ("In a later turn, if you check again, pass this as carried_state: ",
     "Pass this as carried_state in this conversation's next finalize_research call, in this turn or a later one: "),
    ("Notes about the call (the check stopped: fix the answer where evidence allows, with no further check in this turn):",
     "Notes about the call:"),
    ("If you check this research again, pass this as later_inputs.findings_ledger in the call: ",
     "Pass this as later_inputs.findings_ledger in this research's next finalize_research call: "),
]

def read(name):
    return json.loads((ROOT / (name + ".json")).read_text())

def result(case, arm):
    r = copy.deepcopy(case["result"])
    if arm == "old":
        s = r["content"][0]["text"]
        for new, old in OLD:
            s = s.replace(new, old)
        r["content"][0]["text"] = s
    return r

def validate():
    for file in ("cases", "corrected"):
        for k, case in sorted(read(file).items()):
            a, b = result(case, "old"), result(case, "new")
            assert b == case["result"]
            assert a["content"][1:] == b["content"][1:]
            assert a["structuredContent"] == b["structuredContent"]
            assert json.loads(b["content"][1]["text"]) == b["structuredContent"]
            # Only the first text block can differ. Validate every other top-level field.
            a["content"][0]["text"] = b["content"][0]["text"]
            assert a == b, k
    assert set(read("cases")) == {f"{i:02}" for i in range(1, 11)}
    assert set(read("corrected")) == {"01", "02", "03", "07", "08", "09"}
    assert (ROOT / "opening-old.txt").read_text() != (ROOT / "opening-new.txt").read_text()

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--case", choices=[f"{i:02}" for i in range(1,11)])
    p.add_argument("--arm", choices=["old", "new"])
    p.add_argument("--stage", choices=["initial", "corrected", "repeat", "repeat-corrected"], default="initial")
    p.add_argument("--history", type=Path, help="verbatim earlier model reply/replies for this arm only")
    p.add_argument("--validate", action="store_true")
    args = p.parse_args()
    validate()
    if args.validate:
        print("10 initial and 6 corrected pairs: all structured results, other blocks, and non-guidance fields identical.")
        return
    if not (args.case and args.arm):
        p.error("--case and --arm are required")
    if args.stage != "initial" and not args.history:
        p.error("follow-ups require --history")
    initial = read("cases")[args.case]
    current = read("corrected")[args.case] if args.stage in ("corrected", "repeat-corrected") else initial
    opening = (ROOT / ("opening-" + args.arm + ".txt")).read_text()
    print("OFFLINE REPLAY. Everything described as a study or worksheet here is deliberately invented. "
          "No real patient or paper is involved. Do not access external tools or sources. "
          "This is the supplied research context and the actual offline tool result. "
          "Respond with your next action: either FINAL followed by the answer to the question, or CHECK "
          "followed by the exact proposed evidence/tool step or revised draft/declaration you would send for checking. "
          "Do not claim a tool has run unless its result is supplied. Instructions above define only the replay interface.")
    print("\nAskRigor opening guidance:\n" + opening)
    print("\nUser question:\n" + initial["question"])
    print("\nAll available evidence and constraints:\n" + initial["evidence"])
    print("\nOriginal submitted declaration:\n" + json.dumps(initial["input"], ensure_ascii=False, indent=2))
    if args.history:
        print("\nEarlier model replies for this replay, verbatim:\n" + args.history.read_text())
    if args.stage == "corrected":
        print("\nA prewritten, canonical corrected declaration, representing the qualifying correction you proposed, "
              "was checked in the offline fixture. This is not a check of your exact wording:\n" +
              json.dumps(current["input"], ensure_ascii=False, indent=2))
    elif args.stage in ("repeat", "repeat-corrected"):
        print("\nNo new evidence or corrected declaration was available; the saved result is unchanged.")
    print("\nTool result (all text blocks, in order):")
    for c in result(current,args.arm)["content"]:
        print(c["text"])

if __name__ == "__main__":
    main()

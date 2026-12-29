import unittest
from copy import deepcopy
from conditional_gate import evaluate
def claim(id="A",status="examined",impact="material",action=None):
    return {"id":id,"claim":"A claimed benefit","counterevidence":"Direct null comparisons",
            "impact":impact,"impact_reason":"Could change a recommendation","status":status,
            "observations":[] if status=="unresearched" else [{"source":"source-id","depth":"route_failure" if status=="inaccessible" else "full_text","observation":"Observed a result or limitation"}],
            "next_action":action,"action_reason":"Reason for action or no further action"}
def ledger(*claims): return {"claims":list(claims)}
def base(): return ledger(claim("A"),claim("B"),claim("C"))
class GateTests(unittest.TestCase):
    def test_all_examined(self): self.assertEqual(evaluate(base())["mode"],"no_extra_search")
    def test_unresearched_material(self):
        x=base();x["claims"][0]=claim("A","unresearched",action="Search direct comparisons")
        self.assertEqual(evaluate(x)["decisions"][0]["decision"],"target")
        self.assertEqual(evaluate(x)["mode"],"targeted")
    def test_partial_material(self):
        x=base();x["claims"][0]=claim("A","partial",action="Read study methods")
        self.assertEqual(evaluate(x)["decisions"][0]["decision"],"target")
    def test_inaccessible_alternate(self):
        x=base();x["claims"][0]=claim("A","inaccessible",action="Search open repository")
        self.assertEqual(evaluate(x)["decisions"][0]["decision"],"target")
    def test_unresolved_no_action(self):
        for status in ("partial","inaccessible","unresearched"):
            x=base();x["claims"][0]=claim("A",status)
            self.assertEqual(evaluate(x)["decisions"][0]["decision"],"report_unresolved")
    def test_minor(self):
        x=base();x["claims"][0]=claim("A","unresearched","minor","Search")
        self.assertEqual(evaluate(x)["decisions"][0]["decision"],"skip_minor")
        self.assertIsNone(evaluate(x)["decisions"][0]["next_action"])
    def test_no_semantic_inference(self):
        x=base();x["claims"][0]["observations"][0]["observation"]="Null or adverse finding"
        self.assertEqual(evaluate(x)["decisions"][0]["decision"],"skip_examined")
    def test_missing_field(self):
        x=base();del x["claims"][0]["impact_reason"]
        with self.assertRaises(ValueError):evaluate(x)
    def test_missing_obs(self):
        x=base();x["claims"][0]["observations"]=[]
        with self.assertRaises(ValueError):evaluate(x)
    def test_invalid_state(self):
        x=base();x["claims"][0]["status"]="unknown"
        with self.assertRaises(ValueError):evaluate(x)
    def test_duplicate(self):
        x=base();x["claims"][1]["id"]="A"
        with self.assertRaises(ValueError):evaluate(x)
    def test_empty_action(self):
        x=base();x["claims"][0]=claim("A","partial",action=" ")
        with self.assertRaises(ValueError):evaluate(x)
    def test_examined_but_action(self):
        x=base();x["claims"][0]["next_action"]="Search"
        with self.assertRaises(ValueError):evaluate(x)
    def test_route_failure_not_examined(self):
        x=base();x["claims"][0]["observations"][0]["depth"]="route_failure"
        with self.assertRaises(ValueError):evaluate(x)
    def test_screening_not_examined(self):
        x=base();x["claims"][0]["observations"][0]["depth"]="screened"
        with self.assertRaises(ValueError):evaluate(x)
    def test_unresearched_with_observation(self):
        x=base();x["claims"][0]["status"]="unresearched"
        with self.assertRaises(ValueError):evaluate(x)
    def test_missing_claims(self):
        with self.assertRaises(ValueError):evaluate(ledger(claim()))
    def test_bad_schema(self):
        with self.assertRaises(ValueError):evaluate({"claims":[],"override":True})
    def test_immutable(self):
        x=base();before=deepcopy(x);evaluate(x);self.assertEqual(x,before)
    def test_mixed(self):
        x=ledger(claim("A"),claim("B","partial",action="Read"),claim("C","inaccessible"),claim("D","unresearched","minor"))
        self.assertEqual([d["decision"] for d in evaluate(x)["decisions"]],["skip_examined","target","report_unresolved","skip_minor"])
if __name__=="__main__": unittest.main()

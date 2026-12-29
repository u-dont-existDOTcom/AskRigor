import copy,json,pathlib,tempfile,unittest
from retention import *
class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=P(self.tmp.name)
        (self.root/"paper.json").write_text(json.dumps({"payload":{"text":"The effect was 8 (95% interval 2 to 14); no significant subgroup difference."}}))
        dump(self.root/"source-index.json",[{"file":"paper.json","source":"synthetic paper","depth":"full_text"}])
        dump(self.root/"manifest.json",manifest(self.root))
        self.roots={"base":(self.root,verify(self.root))}
        self.draft="The effect was 8. The study was limited."
        self.row={"id":"r1","packet":"base","file":"paper.json","source":"synthetic paper","depth":"full_text","quote":"The effect was 8 (95% interval 2 to 14)","kind":"uncertainty","claim":"Interval 2 to 14","impact":"material","coverage":"partial","draft_quote":"The effect was 8.","why":"Uncertainty absent"}
        self.ledger={"draft_sha256":sha(self.draft.encode()),"rows":[self.row]}
        self.patch={"ids":["r1"],"mode":"insert_after","anchor":"The effect was 8.","text":" The 95% interval was 2 to 14.","reason":"Report interval"}
    def tearDown(self):self.tmp.cleanup()
    def test_bindings(self):self.assertEqual(check_ledger(self.draft,self.ledger,self.roots)["rows"],1)
    def test_insert(self):
        out,r=apply(self.draft,self.ledger,[self.patch],self.roots);self.assertEqual(out,"The effect was 8. The 95% interval was 2 to 14. The study was limited.")
        self.assertEqual(r["output_sha256"],sha(out.encode()))
    def test_source_wrong_quote(self):
        self.row["quote"]="invented"
        with self.assertRaises(ValueError):check_ledger(self.draft,self.ledger,self.roots)
    def test_source_depth(self):
        self.row["depth"]="abstract"
        with self.assertRaises(ValueError):check_ledger(self.draft,self.ledger,self.roots)
    def test_source_label(self):
        self.row["source"]="other"
        with self.assertRaises(ValueError):check_ledger(self.draft,self.ledger,self.roots)
    def test_missing_draft_quote(self):
        self.row["draft_quote"]="bogus"
        with self.assertRaises(ValueError):check_ledger(self.draft,self.ledger,self.roots)
    def test_draft_hash(self):
        with self.assertRaises(ValueError):check_ledger(self.draft+"!",self.ledger,self.roots)
    def test_manifest_unchanged(self):
        (self.root/"paper.json").write_text('{"text":"changed"}')
        with self.assertRaises(ValueError):verify(self.root)
    def test_source_index_no_draft(self):
        (self.root/"passing-draft.md").write_text("draft")
        dump(self.root/"source-index.json",[{"file":"passing-draft.md","source":"x","depth":"full_text"}])
        with self.assertRaises(ValueError):manifest(self.root)
    def test_present_not_eligible(self):
        self.row["coverage"]="present"
        with self.assertRaises(ValueError):apply(self.draft,self.ledger,[self.patch],self.roots)
    def test_replace_only_wrong(self):
        self.patch["mode"]="replace"
        with self.assertRaises(ValueError):apply(self.draft,self.ledger,[self.patch],self.roots)
    def test_replace_exact_wrong(self):
        self.row["coverage"]="wrong";self.patch["mode"]="replace";self.patch["text"]="The corrected result was 8."
        out,_=apply(self.draft,self.ledger,[self.patch],self.roots)
        self.assertEqual(out,"The corrected result was 8. The study was limited.")
    def test_wrong_replacement_of_more(self):
        self.row["coverage"]="wrong";self.patch["mode"]="replace";self.patch["anchor"]=self.draft
        with self.assertRaises(ValueError):apply(self.draft,self.ledger,[self.patch],self.roots)
    def test_ambiguous_anchor(self):
        self.patch["anchor"]="The"
        with self.assertRaises(ValueError):apply(self.draft,self.ledger,[self.patch],self.roots)
    def test_overlapping_anchor_occurrences(self):
        d="aaaa";self.ledger["draft_sha256"]=sha(d.encode());self.row["draft_quote"]="aaa";self.patch["anchor"]="aaa"
        with self.assertRaises(ValueError):apply(d,self.ledger,[self.patch],self.roots)
    def test_duplicate_patch_ids(self):
        with self.assertRaises(ValueError):apply(self.draft,self.ledger,[self.patch,self.patch],self.roots)
    def test_duplicate_rows(self):
        self.ledger["rows"].append(copy.deepcopy(self.row))
        with self.assertRaises(ValueError):check_ledger(self.draft,self.ledger,self.roots)
    def test_missing_null(self):
        self.row["coverage"]="missing"
        with self.assertRaises(ValueError):check_ledger(self.draft,self.ledger,self.roots)
    def test_no_patch(self):
        out,_=apply(self.draft,self.ledger,[],self.roots);self.assertEqual(out,self.draft)
    def test_overlap(self):
        r=copy.deepcopy(self.row);r["id"]="r2";self.ledger["rows"].append(r)
        p=copy.deepcopy(self.patch);p["ids"]=["r2"]
        with self.assertRaises(ValueError):apply(self.draft,self.ledger,[self.patch,p],self.roots)
    def gap(self,id,status,action=None,impact="material"):
        return {"id":id,"claim":"effect","specific_missing_evidence":"direct null comparator","impact":impact,"status":status,"actual_evidence":[] if status=="unresearched" else ["actual source/route"],"action":action,"reason":"scope"}
    def test_target(self):
        x=target({"draft_sha256":"x","gaps":[self.gap("a","unresearched","search null comparator"),self.gap("b","covered")]})
        self.assertEqual([d["decision"] for d in x["decisions"]],["target","skip_covered"])
    def test_read_not_reported(self):
        self.assertEqual(target({"draft_sha256":"x","gaps":[self.gap("a","read_not_reported","search")]})["decisions"][0]["decision"],"repair_existing")
    def test_no_available_action(self):
        self.assertEqual(target({"draft_sha256":"x","gaps":[self.gap("a","inaccessible")]})["decisions"][0]["decision"],"report_unresolved")
    def test_minor(self):
        self.assertEqual(target({"draft_sha256":"x","gaps":[self.gap("a","unresearched","search","minor")]})["decisions"][0]["decision"],"skip_minor")
    def test_limit_targets(self):
        with self.assertRaises(ValueError):target({"draft_sha256":"x","gaps":[self.gap(str(i),"unresearched","search") for i in range(3)]})
    def test_covered_no_evidence(self):
        g=self.gap("a","covered");g["actual_evidence"]=[]
        with self.assertRaises(ValueError):target({"draft_sha256":"x","gaps":[g]})
if __name__=="__main__":unittest.main()

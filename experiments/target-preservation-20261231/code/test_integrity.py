import hashlib,json,tempfile,unittest
from pathlib import Path
from integrity import *
class IntegrityTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.r=Path(self.tmp.name); (self.r/"private").mkdir()
        write(self.r/"QUESTIONS.json",{k:k for k in CASES});(self.r/"keys").mkdir()
        for f in ("DESIGN.md","WRITER-BASE.md","CANDIDATE.md"):(self.r/f).write_text(f)
        for case,(_,n,_) in CASES.items():
            d=self.r/case;(d/"raw").mkdir(parents=True)
            (d/"target-card.md").write_text("Original question targets (verbatim extracts):\n- "+case+"\n")
            raw={"arguments":{"system2_search_query":[{"q":"example"}],"n_results":6,"n_tokens":6000},"start":"2026-01-01T00:00:01Z","end":"2026-01-01T00:00:02Z","result":{"content":[]}}
            write(d/"raw/01.json",raw);b=b"evidence\n";(d/"packet.md").write_bytes(b)
            write(d/"receipt.json",{"started_at":"2026-01-01T00:00:00Z","finished_at":"2026-01-01T00:00:03Z","elapsed_seconds":3,"calls":1,"packet_sha256":sha(b),"packet_bytes":len(b)})
            (self.r/"keys"/(case+".md")).write_text("key "+case)
        lines=[f"{sha((self.r/p).read_bytes())}  {p}" for p in ["QUESTIONS.json",*[c+"/target-card.md" for c in CASES]]]
        (self.r/"private/INPUT-SHA256SUMS").write_text("\n".join(lines)+"\n")
    def tearDown(self): self.tmp.cleanup()
    def make_writers(self,case):
        m=freeze(self.r,case)
        d=self.r/case
        for arm in ARMS:
            a=d/arm;a.mkdir();b=f"answer {arm}\n".encode();(a/"answer.md").write_bytes(b)
            write(a/"receipt.json",{"started_at":"2026-01-01T00:00:04Z","finished_at":"2026-01-01T00:00:06Z","elapsed_seconds":2,**{k:m[k] for k in ("packet_bytes","packet_sha256","question_sha256")},"answer_sha256":sha(b),"answer_bytes":len(b),"model":"gpt-6.2-sol","reasoning_effort":"high","external_retrieval_calls":0,"word_count":2,"question_reread_sha256":m["question_sha256"],"supplement_sha256":verify_card(self.r,case)["target_card_sha256"] if arm=="target_preserved" else None})
        return m
    def test_common(self):
        m=freeze(self.r,"C1");self.assertEqual(m,verify(self.r,"C1"))
        (self.r/"C1/shared-input/packet.md").write_text("altered")
        with self.assertRaises(AssertionError):verify(self.r,"C1")
    def test_extra_call(self):
        raw=self.r/"C3/raw";b=(raw/"01.json").read_bytes();(raw/"02.json").write_bytes(b);(raw/"03.json").write_bytes(b)
        r=read(self.r/"C3/receipt.json");r["calls"]=3;write(self.r/"C3/receipt.json",r)
        with self.assertRaises(AssertionError):check_common(self.r,"C3")
    def test_bundled(self):
        p=self.r/"C1/raw/01.json";x=read(p);x["arguments"]["open"]=[{"ref_id":"other"}];write(p,x)
        with self.assertRaises(AssertionError):check_common(self.r,"C1")
    def test_answer_tampering(self):
        self.make_writers("C1");(self.r/"C1/ordinary/answer.md").write_text("changed")
        with self.assertRaises(AssertionError):seal(self.r,"C1")
    def test_extra_retrieval(self):
        self.make_writers("C1");p=self.r/"C1/ordinary/receipt.json";r=read(p);r["external_retrieval_calls"]=1;write(p,r)
        with self.assertRaises(AssertionError):seal(self.r,"C1")
    def test_card_tamper(self):
        self.make_writers("C1"); (self.r/"C1/target-card.md").write_text("Original question targets (verbatim extracts):\n- invented answer\n")
        with self.assertRaises(AssertionError):seal(self.r,"C1")
    def test_wrong_supplement(self):
        self.make_writers("C1");p=self.r/"C1/target_preserved/receipt.json";r=read(p);r["supplement_sha256"]=None;write(p,r)
        with self.assertRaises(AssertionError):seal(self.r,"C1")
    def test_aggregate(self):
        for case,(_,n,_) in CASES.items():
            m=self.make_writers(case);s=seal(self.r,case);d=self.r/case/"evaluation";d.mkdir();key_sha=sha((self.r/"keys"/(case+".md")).read_bytes())
            support={"case":case,"packet_sha256":m["packet_sha256"],"question_sha256":m["question_sha256"],"key_sha256":key_sha,"blocks":[{"id":f"{i:02d}","support":"full","target":"direct"} for i in range(1,n+1)]}
            write(d/"support.json",support)
            grade={"case":case,"support_sha256":sha((d/"support.json").read_bytes()),"key_sha256":key_sha,"packet_sha256":m["packet_sha256"],"question_sha256":m["question_sha256"],"draft_sha256":s["blind_hashes"],"blocks":[{"id":f"{i:02d}","A":1,"B":1} for i in range(1,n+1)],"totals":{"A":n,"B":n}}
            for k in ("scope_notes","material_errors","unsupported_claims","unnecessary_exposition"):grade[k]={"A":[],"B":[]}
            write(d/"scores.json",grade)
        result=aggregate(self.r);self.assertEqual(result["difficult"]["ordinary"]["score"],24);self.assertEqual(result["all"]["target_preserved"]["score"],27)
        p=self.r/"C2/evaluation/scores.json";s=read(p);s["totals"]["A"]=0;write(p,s)
        with self.assertRaises(AssertionError):aggregate(self.r)
if __name__=="__main__":unittest.main()

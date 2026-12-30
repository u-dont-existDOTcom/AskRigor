import json,tempfile,time,unittest
from pathlib import Path
from qualifier import *
class QualifierTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.r=Path(self.tmp.name);self.b=self.r/'baseline';self.o=self.r/'qualifier';self.b.mkdir()
  self.d='The program changed enrollment. The observed effect was positive.'
  self.target='Did enforced conditions outperform less strict groups?'
  self.f={'args':{'answer_draft':self.d,'research_target':self.target,'research_receipts':['opaque']},'result':{'structuredContent':{'checked_answer':self.d,'status':'ready','answer_checked':True,'next_steps':[]}}}
  (self.b/'passing-draft.md').write_text(self.d);save(self.b/'finalizer.json',self.f);save(self.b/'summary.json',{'elapsed_s':100})
  self.src='Enforced conditions had a significantly higher effect than partly enforced and no conditions.'
  p=self.b/'source.json';save(p,{'args':{},'result':{'structuredContent':{'status':'full_text_available','requested_doi':'10.test/a','blocks':[{'block_id':'p1','text':self.src}]}}})
  ns=stamp();(self.b/'trace.jsonl').write_text(json.dumps({'file':'source.json','sha256':sha(p.read_bytes()),'start_ns':ns,'end_ns':ns,'kind':'read','unit':'study','phase':'initial'})+'\n')
  start(self.b,self.o,self.target)
 def tearDown(self):self.tmp.cleanup()
 def q(self):return {'id':'1','anchor_in':'draft','anchor':'The observed effect was positive.','risk':'comparison','query':'enforced conditions significantly higher effect partly enforced','reason':'compare groups'}
 def p(self):return {'1':{'status':'repair','reason':'direct contrast','patch':{'hit_id':'1.1','quote':self.src,'old':'The observed effect was positive.','new':'The enforced condition was significantly higher than both weaker groups.'}}}
 def l(self):return locate(self.b,self.o,[self.q()])
 def test_exact_source(self):self.assertEqual(self.l()['probes'][0]['hits'][0]['passage'],self.src)
 def test_unsupported_anchor(self):
  q=self.q();q['anchor']='not in draft';self.assertRaises(AssertionError,locate,self.b,self.o,[q])
 def test_budget(self):self.assertRaises(AssertionError,locate,self.b,self.o,[{**self.q(),'id':str(i)} for i in range(4)])
 def test_single_batch(self):self.l();self.assertRaises(AssertionError,self.l)
 def test_wrong_scope(self):
  q=self.q();q['source_filter']='wrong';self.assertEqual(locate(self.b,self.o,[q])['probes'][0]['hits'],[])
 def test_unchanged(self):
  self.l();apply(self.b,self.o,{'1':{'status':'unchanged','reason':'already accounted for'}});s=finish(self.b,self.o);self.assertEqual(s['status'],'unchanged_baseline_check_reused');self.assertEqual(s['finalizer_calls'],0)
 def test_patch(self):
  self.l();apply(self.b,self.o,self.p());self.assertEqual((self.o/'candidate.md').read_text(),'The program changed enrollment. The enforced condition was significantly higher than both weaker groups.')
 def test_fake_quote(self):
  self.l();p=self.p();p['1']['patch']['quote']='made up';self.assertRaises(AssertionError,apply,self.b,self.o,p)
 def test_tamper(self):
  self.l();(self.b/'source.json').write_text('{}');self.assertRaises(AssertionError,apply,self.b,self.o,self.p())
 def test_broad_edit(self):
  self.l();p=self.p();p['1']['patch']['new']='x'*2000;self.assertRaises(AssertionError,apply,self.b,self.o,p)
 def test_missing_assessment(self):self.l();self.assertRaises(AssertionError,apply,self.b,self.o,{})
 def test_bad_baseline_bytes(self):
  (self.b/'passing-draft.md').write_text('not checked');self.assertRaises(AssertionError,final_check,self.b)
 def test_modified_draft_needs_finalizer(self):
  self.l();apply(self.b,self.o,self.p());self.assertRaises(FileNotFoundError,finish,self.b,self.o)
 def test_actual_shape_rechecked(self):
  self.l();apply(self.b,self.o,self.p());c=(self.o/'candidate.md').read_text();f=self.f;f['args']['answer_draft']=c;f['result']['structuredContent']['checked_answer']=c;save(self.o/'finalizer.json',f);save(self.o/'finalizer-1.json',f);(self.o/'passing-draft.md').write_text(c);ns=stamp();(self.o/'trace.jsonl').write_text(json.dumps({'file':'finalizer-1.json','sha256':sha((self.o/'finalizer-1.json').read_bytes()),'kind':'finalizer','start_ns':ns,'end_ns':ns})+'\n');self.assertEqual(finish(self.b,self.o)['status'],'rechecked')
 def test_rejected_candidate_fallback(self):
  self.l();apply(self.b,self.o,self.p());c=(self.o/'candidate.md').read_text();f=self.f;f['args']['answer_draft']=c;f['result']['structuredContent']={'status':'needs_repair','answer_checked':False,'next_steps':['repair']}
  save(self.o/'finalizer.json',f);save(self.o/'finalizer-1.json',f);ns=stamp();(self.o/'trace.jsonl').write_text(json.dumps({'file':'finalizer-1.json','sha256':sha((self.o/'finalizer-1.json').read_bytes()),'kind':'finalizer','start_ns':ns,'end_ns':ns})+'\n')
  self.assertEqual(finish(self.b,self.o,True)['status'],'recheck_failed_baseline_fallback');self.assertEqual((self.o/'passing-draft.md').read_text(),self.d)
if __name__=='__main__':unittest.main()

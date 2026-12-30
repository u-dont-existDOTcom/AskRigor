import tempfile,json,unittest,time
from pathlib import Path
from retention import *
class Test(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.p=Path(self.tmp.name)
  self.txt='At 6 months 20 of 104 patients improved versus 12 of 102 controls (RR 1.63, 95% CI 0.83 to 3.20).'
  self.pkt={'args':{'doi':'x'},'result':{'structuredContent':{'blocks':[{'text':self.txt}]}}}
  self.add('p.json','study-A',self.pkt,100,200)
  self.batch={'unit':'study-A','note':'Primary result; uncertainty retained.','findings':[{'id':'r1','file':'p.json','source':'Author study','location':'Table 1','finding':'6 month improvement result, imprecise.','context':{'estimate':'RR 1.63','precision':'0.83 to 3.20','denominator':'104 and 102','time':'6 months'},'quote':self.txt}]}
 def tearDown(self):self.tmp.cleanup()
 def add(self,file,unit,pkt,s,e,kind='read'):
  p=self.p/file;dump(p,pkt)
  with (self.p/'trace.jsonl').open('a') as f:f.write(json.dumps({'file':file,'sha256':sha(p.read_bytes()),'unit':unit,'kind':kind,'start_ns':s,'end_ns':e})+'\n')
 def test_source_exact(self):self.assertEqual(validate_batch(self.p,trace(self.p),[],self.batch,250),1)
 def test_wrong_quote(self):
  self.batch['findings'][0]['quote']='unreported confidence interval'
  with self.assertRaises(AssertionError):validate_batch(self.p,trace(self.p),[],self.batch,250)
 def test_no_future_capture(self):
  with self.assertRaises(AssertionError):validate_batch(self.p,trace(self.p),[],self.batch,150)
 def test_after_other_source(self):
  self.add('b.json','study-B',self.pkt,300,400)
  with self.assertRaises(AssertionError):validate_batch(self.p,trace(self.p),[],self.batch,450)
 def test_tamper(self):
  (self.p/'p.json').write_text('{}')
  with self.assertRaises(AssertionError):validate_batch(self.p,trace(self.p),[],self.batch,250)
 def test_duplicate_id(self):
  with self.assertRaises(AssertionError):validate_batch(self.p,trace(self.p),[self.batch],self.batch,250)
 def test_empty_batch(self):
  self.batch['findings']=[]
  self.assertEqual(validate_batch(self.p,trace(self.p),[],self.batch,250),0)
 def test_notes(self):
  t=format_notes([self.batch]);self.assertIn('precision: 0.83 to 3.20',t);self.assertIn('p.json',t)
 def test_no_audit_as_evidence(self):
  self.add('audit.json','study-A',self.pkt,300,400);self.batch['findings'][0]['file']='audit.json'
  with self.assertRaises(AssertionError):validate_batch(self.p,trace(self.p),[],self.batch,450)
 def test_decoded_json_block(self):
  pkt={'result':{'content':[{'text':json.dumps({'blocks':[{'text':self.txt}]})}]}}
  self.assertEqual(list(direct_strings(pkt)),[self.txt])
 def test_external_text(self):
  self.assertEqual(list(direct_strings({'result':{'content':[{'text':self.txt}]}})),[self.txt])
if __name__=='__main__':unittest.main()

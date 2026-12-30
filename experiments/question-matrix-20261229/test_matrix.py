import json,tempfile,unittest,time,copy
from pathlib import Path
from matrix import init,capture,gate,coverage,verify,sha,save
class MatrixTest(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.r=Path(self.tmp.name);self.menu=self.r/'menu-frozen.json';save(self.menu,{'case':'test'})
  self.plan=[{'id':'outcomes','question':'Does effect transfer?','scope':'same intervention, separate outcomes and robustness','components':['surrogate','behavior']}]
  self.init()
 def tearDown(self):self.tmp.cleanup()
 def init(self):init(self.r,'test','Does effect transfer?',self.menu,self.plan)
 def read(self,f='source.json',phase='initial',unit='A',quote='Outcome A changed. Behavior did not change.'):
  start=time.monotonic_ns();save(self.r/f,{'args':{},'result':{'text':quote}});end=time.monotonic_ns()
  t={'file':f,'sha256':sha((self.r/f).read_bytes()),'start_ns':start,'end_ns':end,'kind':'read','unit':unit,'phase':phase}
  with (self.r/'trace.jsonl').open('a') as h:h.write(json.dumps(t)+'\n')
 def payload(self,f='source.json'):
  return {'phase':'initial','gap_id':None,'records':[{'file':f,'source':'study','depth':'full_text','note':'full result','entries':[{'id':'A','slot':'outcomes','component':'surrogate','role':'estimate','finding':'outcome A changed','scope':'A','location':'result','quote':'Outcome A changed.'},{'id':'B','slot':'outcomes','component':'behavior','role':'exception','finding':'behavior not changed','scope':'behavior','location':'result','quote':'Behavior did not change.'}]}]}
 def prep(self):
  self.read();capture(self.r,self.payload())
 def cells(self):
  return [{'slot':'outcomes','component':c,'status':'present','evidence_ids':[e],'reason':'actual evidence'} for c,e in [('surrogate','A'),('behavior','B')]]
 def g(self):return {'contrast_check':'compare surrogate and behavior directly','cells':self.cells(),'gaps':[]}
 def test_success(self):
  self.prep();gate(self.r,self.g());self.draft();self.assertTrue(verify(self.r)['verified'])
 def draft(self):
  (self.r/'candidate.md').write_text('Outcome A changed. Behavior did not change.')
  c=self.cells();c[0]['draft_quote']='Outcome A changed.';c[1]['draft_quote']='Behavior did not change.';coverage(self.r,c,'candidate.md')
 def test_bad_quote(self):
  self.read();p=self.payload();p['records'][0]['entries'][0]['quote']='fabricated';self.assertRaises(AssertionError,capture,self.r,p)
 def test_scope_mismatch(self):
  self.read();p=self.payload();p['records'][0]['entries'][0]['component']='wrong';self.assertRaises(AssertionError,capture,self.r,p)
 def test_duplicate_entry(self):
  self.read();p=self.payload();p['records'][0]['entries'][1]['id']='A';self.assertRaises(AssertionError,capture,self.r,p)
 def test_duplicate_packet(self):
  self.prep();self.assertRaises(AssertionError,capture,self.r,self.payload())
 def test_packet_tampered(self):
  self.read();(self.r/'source.json').write_text('{}');self.assertRaises(AssertionError,capture,self.r,self.payload())
 def test_uncaptured_packet(self):
  self.prep();self.read('another.json',unit='B');self.assertRaises(AssertionError,gate,self.r,self.g())
 def test_absent_component(self):
  self.prep();g=self.g();g['cells'].pop();self.assertRaises(AssertionError,gate,self.r,g)
 def test_cross_component_false_present(self):
  self.prep();g=self.g();g['cells'][1]['evidence_ids']=['A'];self.assertRaises(AssertionError,gate,self.r,g)
 def test_no_evidence(self):
  self.prep();g=self.g();g['cells'][1]['evidence_ids']=[];self.assertRaises(AssertionError,gate,self.r,g)
 def test_mixed_units(self):
  self.read();self.read('second.json',unit='B');p=self.payload();r=copy.deepcopy(p['records'][0]);r['file']='second.json';r['entries']=[];p['records'].append(r);self.assertRaises(AssertionError,capture,self.r,p)
 def test_target_requires_decision(self):
  self.prep();g=self.g();g['gaps']=[{'id':'1','slot':'outcomes','component':'behavior','missing':'x','decision_if':'y','reason':'z','action':'target','lookup':'a','impact':'confidence'}];self.assertRaises(AssertionError,gate,self.r,g)
 def test_target_limit(self):
  self.prep();g=self.g();g['gaps']=[{'id':str(i),'slot':'outcomes','component':'behavior','missing':'x','decision_if':'y','reason':'z','action':'target','lookup':'a','impact':'decision'} for i in range(3)];self.assertRaises(AssertionError,gate,self.r,g)
 def test_retain_existing_requires_specific_entry(self):
  self.prep();g=self.g();g['gaps']=[{'id':'1','slot':'outcomes','component':'behavior','missing':'x','decision_if':'y','reason':'z','action':'retain_existing','evidence_ids':['A']}];self.assertRaises(AssertionError,gate,self.r,g)
 def test_untraced_capture(self):
  self.assertRaises(AssertionError,capture,self.r,self.payload())
 def test_bad_draft_quote(self):
  self.prep();gate(self.r,self.g());(self.r/'candidate.md').write_text('Outcome A changed.');c=self.cells();c[0]['draft_quote']='Outcome A changed.';c[1]['draft_quote']='Behavior did not change.';self.assertRaises(AssertionError,coverage,self.r,c,'candidate.md')
 def test_tampered_candidate(self):
  self.prep();gate(self.r,self.g());self.draft();(self.r/'candidate.md').write_text('not same');self.assertRaises(AssertionError,verify,self.r)
 def test_late_capture(self):
  self.read();self.read('second.json',unit='B');capture(self.r,self.payload());p=self.payload('second.json');p['records'][0]['entries']=[];capture(self.r,p);gate(self.r,self.g());self.draft();self.assertRaises(AssertionError,verify,self.r)
 def test_access_limited_disposition(self):
  self.read();p=self.payload();p['records'][0]['entries'].pop();capture(self.r,p);g=self.g();g['cells'][1].update(status='access_limited',evidence_ids=[],reason='behavior text unavailable');gate(self.r,g)
if __name__=='__main__':unittest.main()

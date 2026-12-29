import copy,json,tempfile,unittest
from pathlib import Path
from integrated import *
class T(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.r=Path(self.tmp.name);self.f=self.r/'source.json';dump(self.f,{'actual':'Effect +0.2 [0.1,0.3] after 12 months. Other subgroup null.'})
  self.header={'case':'Z','arm':'integrated','target':'Synthetic question','menu_sha256':'0'*64,'events':[]};dump(self.r/'ledger.json',self.header)
  self.row={'id':'e1','kind':'effect','claim':'Small positive effect','scope':'synthetic trial 12 months, standardized units','impact':'decision','quote':'Effect +0.2 [0.1,0.3]'}
  self.rec={'file':'source.json','source':'synthetic paper','depth':'partial_text','sha256':sha(self.f.read_bytes()),'rows':[self.row],'note':'main result read'}
  self.cap={'phase':'initial','gap_id':None,'records':[self.rec]}
  self.g={'id':'g1','claim':'subgroup effect','missing':'effect on subgroup','decision_if':'changes treatment priority if conditional benefit is absent','impact':'decision','status':'partial','evidence_ids':['e1'],'action':'Read exact subgroup table','reason':'main result not enough'}
 def tearDown(self):self.tmp.cleanup()
 def capture(self):return append(self.r,'capture',self.cap)
 def gate(self):self.capture();return append(self.r,'gate',choose([self.g],verify(self.r)[1]))
 def cov(self):
  self.gate();p=self.r/'draft.md';p.write_text('Small positive effect +0.2.');x=[{'id':'e1','status':'present','draft_quote':'Small positive effect','reason':'included'}];return p,x
 def test_capture(self):self.capture();self.assertEqual(summary(self.r)['obligations'],1)
 def test_absent_quote(self):self.row['quote']='fabricated';self.assertRaises(ValueError,self.capture);self.assertEqual(summary(self.r)['obligations'],0)
 def test_tampered_source(self):self.capture();self.f.write_text('different');self.assertRaises(ValueError,verify,self.r)
 def test_source_path_escape(self):self.rec['file']='../missing';self.assertRaises(ValueError,self.capture)
 def test_duplicate_packet(self):self.capture();self.assertRaises(ValueError,self.capture)
 def test_duplicate_id(self):self.rec['rows'].append(copy.deepcopy(self.row));self.assertRaises(ValueError,self.capture)
 def test_invalid_depth(self):self.rec['depth']='assumed';self.assertRaises(ValueError,self.capture)
 def test_missing_scope(self):self.row['scope']='';self.assertRaises(ValueError,self.capture)
 def test_integrity(self):self.capture();x=events(self.r);x['events'][0]['payload']['records'][0]['source']='forged';dump(self.r/'ledger.json',x);self.assertRaises(ValueError,verify,self.r)
 def test_initial_after_gate(self):self.gate();self.assertRaises(ValueError,self.capture)
 def test_no_gate_prior_reads(self):self.assertRaises(ValueError,append,self.r,'gate',choose([],{}))
 def test_gate_selection(self):self.gate();self.assertEqual(summary(self.r)['gate'][0]['decision'],'target')
 def test_irrelevant(self):self.g['impact']='supporting';self.gate();self.assertEqual(summary(self.r)['gate'][0]['decision'],'skip_supporting')
 def test_already_read(self):self.g['status']='read_not_planned';self.gate();self.assertEqual(summary(self.r)['gate'][0]['decision'],'retain_existing')
 def test_covered_requires_evidence(self):self.capture();self.g['status']='covered';self.g['evidence_ids']=[];self.assertRaises(ValueError,choose,[self.g],verify(self.r)[1])
 def test_unresolved(self):self.g['action']=None;self.gate();self.assertEqual(summary(self.r)['gate'][0]['decision'],'report_unresolved')
 def test_target_bound(self):self.capture();g=[{**self.g,'id':str(n)} for n in range(3)];self.assertRaises(ValueError,choose,g,verify(self.r)[1])
 def test_unknown_evidence(self):self.capture();self.g['evidence_ids']=['fake'];self.assertRaises(ValueError,choose,[self.g],verify(self.r)[1])
 def test_target_capture(self):
  self.gate();f=self.r/'target.json';dump(f,{'text':'Other subgroup null.'});rec={**self.rec,'file':'target.json','sha256':sha(f.read_bytes()),'rows':[{**self.row,'id':'e2','quote':'Other subgroup null.'}]};append(self.r,'capture',{'phase':'target','gap_id':'g1','records':[rec]});self.assertEqual(summary(self.r)['obligations'],2)
 def test_unauthorized_target(self):self.gate();self.cap['phase']='target';self.cap['gap_id']='other';self.assertRaises(ValueError,self.capture)
 def test_coverage(self):p,x=self.cov();append(self.r,'coverage',check_coverage(p.read_text(),'draft.md',sha(p.read_bytes()),x,verify(self.r)[1]));self.assertEqual(summary(self.r)['coverage']['not_fully_covered'],[])
 def test_coverage_omits_material(self):p,x=self.cov();self.assertRaises(ValueError,check_coverage,p.read_text(),'draft.md',sha(p.read_bytes()),[],verify(self.r)[1])
 def test_false_draft_anchor(self):p,x=self.cov();x[0]['draft_quote']='absent';self.assertRaises(ValueError,check_coverage,p.read_text(),'draft.md',sha(p.read_bytes()),x,verify(self.r)[1])
 def test_coverage_retains_unresolved(self):p,x=self.cov();x[0]['status']='unresolved';x[0]['draft_quote']=None;q=check_coverage(p.read_text(),'draft.md',sha(p.read_bytes()),x,verify(self.r)[1]);self.assertEqual(q['advisory']['not_fully_covered'],['e1'])
 def test_draft_changed(self):p,x=self.cov();append(self.r,'coverage',check_coverage(p.read_text(),'draft.md',sha(p.read_bytes()),x,verify(self.r)[1]));p.write_text('changed');self.assertRaises(ValueError,verify,self.r)
if __name__=='__main__':unittest.main()

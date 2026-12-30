import json, tempfile, unittest
from pathlib import Path
from numeric_anchor import *

def block(s,i=0):return {'packet':str(i),'packet_sha256':sha(s),'block':str(i),'block_index':i,'source':'test','unit':'read','location':'Results','depth':'full_text','text':s,'text_sha256':sha(s)}
def anchor(s):return {'id':'a','anchor':s,'context':'outcomes','quantities':[qdict(q) for q in quantities(s)]}
class TestAnchor(unittest.TestCase):
 def test_decimals(self):
  self.assertEqual(quantities('OR 0·92, .92 and 0.920'),{Quantity('0.92','')})
 def test_minus_range(self):
  self.assertEqual(quantities('−0.42; 0.2–0.4; -1.2'),{Quantity('-0.42',''),Quantity('0.2',''),Quantity('0.4',''),Quantity('-1.2','')})
 def test_units(self):
  self.assertIn(Quantity('4','pp'),quantities('4 percentage-point estimated increase'))
  self.assertIn(Quantity('3000','participant'),quantities('3,000 participants'))
  self.assertEqual(compatible(Quantity('4','%'),Quantity('4','pp')),0)
  self.assertEqual(compatible(Quantity('4','pp'),Quantity('4','point')),.8)
 def test_identifiers(self):
  self.assertEqual(quantities('2025 [12] https://a.org/1.23 PMC12345 10.1234/12345'),set())
 def test_ci_level(self):
  self.assertNotIn(Quantity('95','%'),quantities('95% CI 0.4 to 0.8'))
 def test_clause_offsets(self):
  d='## Advanced mathematics enrollment\nAn effect of 0.5 points (CI: 0.1 to 0.8), with a 4 percentage-point estimated increase in the highest-achieving schools and 2 points in the other schools.\nWhat I did: read Table 5 and compared outcomes.'
  a,_=choose(d)
  self.assertTrue(any(x['anchor'].startswith('with a 4') for x in a))
  for x in a:self.assertEqual(d[x['start']:x['end']],x['anchor'])
  self.assertTrue(all(not x['anchor'].startswith('What I did') for x in a))
 def test_rank_numeric(self):
  a=anchor('The treatment increased advanced mathematics course enrollment by 4 percentage points in the highest achievement group.')
  b=[block('The treatment increased advanced mathematics course enrollment by 7 percentage points in the highest achievement group.',0),block('Advanced mathematics course enrollment increased by 4 percentage points, P=.018, in the highest achievement group.',1)]
  hits=Index(b).rank(a,True);self.assertEqual(hits[0]['packet'],'1')
 def test_dup_same_text(self):
  b=[block('Treatment outcome risk estimate 0.62, p=.01; sample included 200 participants.',i) for i in range(3)]
  h=Index(b).rank(anchor('Treatment outcome risk estimate 0.62'),True)
  self.assertEqual(len(h),1)
 def test_original_span(self):
  s=' '.join(['Results with multiple estimates 0.8 and 1.02.']*80)
  for h in make_windows([block(s)]):self.assertEqual(s[h['start']:h['end']],h['passage'])
 def test_reject_changed_block(self):
  with tempfile.TemporaryDirectory() as r:
   p=Path(r);bl=block('a');bl['text']='b';(p/'source_blocks.json').write_text(json.dumps([bl]))
   with self.assertRaises(AssertionError):load_blocks(p)
 def test_bounded(self):
  d='\n'.join(f'The treatment increased outcome variable by {i} percentage points in subject subgroup {chr(65+i)}.' for i in range(20))
  self.assertLessEqual(len(choose(d)[0]),MAX_ANCHORS)
 def test_shared_claims(self):
  with tempfile.TemporaryDirectory() as r:
   p=Path(r);(p/'passing-draft.md').write_text('The treatment increased outcome risk by 4 percent versus control.');(p/'source_blocks.json').write_text(json.dumps([block('Treatment intervention increased outcome risk by 4 percent compared with control, p=.02.')]))
   o=run(p);self.assertEqual([r['anchor'] for r in o['lexical']['rows']],[r['anchor'] for r in o['numeric']['rows']])
if __name__=='__main__':unittest.main()

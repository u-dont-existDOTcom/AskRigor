import unittest,tempfile,pathlib,json,sys,time
sys.path.insert(0,str(pathlib.Path(__file__).parent))
import selective as s
import retention as r
class TestSelective(unittest.TestCase):
 def batch(self,n=1,trigger='heterogeneity'):
  return {'unit':'source','note':'scope','findings':[{'id':str(i),'file':'source.json','source':'study','location':'Table 2','finding':'one result','context':{'outcome':'test'},'quote':'direct source text','trigger':trigger,'why':'could reverse the decision'} for i in range(n)]}
 def test_cap_and_reason(self):
  b=self.batch(3);t=s.convert(b,[]);self.assertEqual(len(t['findings']),3);self.assertIn('heterogeneity',t['note']);self.assertNotIn('trigger',t['findings'][0])
  with self.assertRaises(AssertionError):s.convert(self.batch(4),[])
  with self.assertRaises(AssertionError):s.convert(self.batch(),[t])
  with self.assertRaises(AssertionError):s.convert(self.batch(1,'trivia'),[])
  with self.assertRaises(AssertionError):s.convert(self.batch(0),[])
 def test_empty_exposure(self):
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d);x=s.render(p);self.assertTrue(x['zero_exposure'])
   (p/'trace.jsonl').write_text(json.dumps({'kind':'finalizer','start_ns':time.monotonic_ns()})+'\n')
   self.assertEqual(s.verify(p)['records'],0)
 def test_end_to_end_capture(self):
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d);raw={'args':{},'result':{'structuredContent':{'blocks':[{'text':'direct source text'}]}}};r.dump(p/'source.json',raw);ns=time.monotonic_ns()
   x={'file':'source.json','sha256':r.sha((p/'source.json').read_bytes()),'start_ns':ns-5,'end_ns':ns,'kind':'read','unit':'source','phase':'initial'}
   (p/'trace.jsonl').write_text(json.dumps(x)+'\n');r.dump(p/'batch.json',self.batch(3));self.assertEqual(s.capture(p,p/'batch.json')['total'],3);s.render(p)
   with (p/'trace.jsonl').open('a') as f:f.write(json.dumps({'kind':'finalizer','start_ns':time.monotonic_ns()})+'\n')
   self.assertEqual(s.verify(p)['records'],3)
if __name__=='__main__':unittest.main()

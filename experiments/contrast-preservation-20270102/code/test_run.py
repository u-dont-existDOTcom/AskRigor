import hashlib,json,pathlib,subprocess,tempfile,unittest,sys
script=pathlib.Path(__file__).with_name('run.py').resolve()
class TestRun(unittest.TestCase):
 def setUp(self):
  self.t=tempfile.TemporaryDirectory()
  self.addCleanup(self.t.cleanup)
  self.p=pathlib.Path(self.t.name)
  f=['instruction.txt','question.txt','packet.txt']
  for name in f:(self.p/name).write_text('Maximum 240 words.\n' if name=='instruction.txt' else name+'\n')
  (self.p/'manifest.json').write_text(json.dumps({name:hashlib.sha256((self.p/name).read_bytes()).hexdigest() for name in f}))
 def call(self,action):
  return subprocess.run([sys.executable,str(script),action,str(self.p)],capture_output=True)
 def test_normal(self):
  self.assertEqual(self.call('begin').returncode,0)
  (self.p/'answer.md').write_text('test answer')
  self.assertEqual(self.call('finish').returncode,0)
  self.assertEqual(json.loads((self.p/'receipt.json').read_text())['words'],2)
 def test_changed_packet(self):
  (self.p/'packet.txt').write_text('changed')
  self.assertNotEqual(self.call('begin').returncode,0)
 def test_changed_instruction(self):
  (self.p/'instruction.txt').write_text('changed')
  self.assertNotEqual(self.call('begin').returncode,0)
 def test_excess_words(self):
  self.assertEqual(self.call('begin').returncode,0)
  (self.p/'answer.md').write_text('word '*241)
  self.assertNotEqual(self.call('finish').returncode,0)
 def test_existing_answer(self):
  (self.p/'answer.md').write_text('already written')
  self.assertNotEqual(self.call('begin').returncode,0)
 def conditional(self):
  f=self.p/'instruction.txt';f.write_text('Maximum 240 words. Save a separate activation.txt.')
  p=self.p/'manifest.json';m=json.loads(p.read_text());m['instruction.txt']=hashlib.sha256(f.read_bytes()).hexdigest();p.write_text(json.dumps(m))
 def test_marker(self):
  self.conditional();self.assertEqual(self.call('begin').returncode,0)
  (self.p/'activation.txt').write_text('APPLY\n');(self.p/'answer.md').write_text('answer')
  self.assertEqual(self.call('finish').returncode,0)
  self.assertTrue(json.loads((self.p/'receipt.json').read_text())['marker_ok'])
 def test_missing_marker(self):
  self.conditional();self.assertEqual(self.call('begin').returncode,0)
  (self.p/'answer.md').write_text('answer');self.call('finish')
  self.assertFalse(json.loads((self.p/'receipt.json').read_text())['marker_ok'])
 def test_repeated_begin(self):
  self.assertEqual(self.call('begin').returncode,0)
  self.assertNotEqual(self.call('begin').returncode,0)
if __name__=='__main__':unittest.main()

import unittest,tempfile,pathlib,json,time
import replay
class Replay(unittest.TestCase):
 def test_exact_packets_and_no_metadata_or_audit(self):
  with tempfile.TemporaryDirectory() as td:
   root=pathlib.Path(td);live=root/'live';live.mkdir();trace=[]
   for i,(unit,args,sc) in enumerate([('a',{}, {'blocks':[{'text':'a'*30000}]}),('a',{'audit':{}},{'no':'no'}),('external:b',{'open':[{'ref_id':'test'}]},None),('external:c', {'search':[]},None)]):
    f=live/f'{i}.json';v={'args':args,'result':{'structuredContent':sc,'content':[{'text':'Direct B text, relevant exact outcome.'}]}}
    f.write_text(json.dumps(v));trace.append({'file':f.name,'sha256':replay.sha(f),'kind':'read','unit':unit})
   (live/'trace.jsonl').write_text('\n'.join(json.dumps(t) for t in trace))
   co=root/'corpus';res=replay.freeze(live,co);self.assertEqual(res['packets'],2)
   self.assertEqual([x['unit'] for x in replay.rd(co/'manifest.json')['packets']],['a','b'])
   a=root/'a';replay.start(co,a)
   with __import__('contextlib').redirect_stdout(__import__('io').StringIO()):
    replay.next_packet(co,a);replay.next_packet(co,a)
   (a/'answer.md').write_text('source-bounded answer '*12)
   self.assertEqual(replay.finish(co,a,'ordinary')['source_units'],2)
   (a/'01.json').write_text('changed')
   with self.assertRaises(AssertionError):replay.finish(co,a,'ordinary')
 def test_excerpt_exact_contiguous(self):
  s=''.join(chr(65+(i%26)) for i in range(15000));x=replay.excerpts(s,1000)
  self.assertTrue(all(z in s for z in x.split('\n[... omitted between deterministic excerpts ...]\n')))
if __name__=='__main__':unittest.main()

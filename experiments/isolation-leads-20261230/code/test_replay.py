import tempfile, unittest, json
from pathlib import Path
from build_replay import extract, mechanically_excerpt, freeze, verify

class ReplayTests(unittest.TestCase):
 def test_only_direct_source_and_equal_hash(self):
  with tempfile.TemporaryDirectory() as td:
   d=Path(td); p=d/'base';p.mkdir()
   def call(file,args,result): (p/file).write_text(json.dumps({'args':args,'result':result}))
   call('01-web.json',{'open':[{}]}, {'content':[{'type':'text','text':'Search page (https://a.example)\n<Cite ref={"search"}/> Source query: abc\n'+('search only ' * 50)+'\nDirect page (https://b.example)\n<Cite ref={"view"}/> Source: open({});\n'+('source excerpt ' * 80)}]})
   call('02-read.json',{}, {'structuredContent':{'source':{'canonical_url':'https://c.example','title':'Primary study'},'blocks':[{'text':'a long primary block'*60,'block_id':'b','segment_number':1}]}})
   call('03-finalizer.json',{}, {'structuredContent':{'source':{'canonical_url':'https://d.example'},'blocks':[{'text':'dont expose draft'}]}})
   groups=extract(p);self.assertEqual([g['source'] for g in groups],['https://b.example','https://c.example'])
   out=d/'corpus';m=freeze(p,out);self.assertEqual(m,verify(out));self.assertEqual(m['source_count'],2)
   (out/'01.json').write_bytes(b'tampered');self.assertRaises(AssertionError,verify,out)
 def test_cap_verbatim(self):
  text=''.join(chr(65+i%26) for i in range(89311));g={'source':'x','title':'x','excerpts':[{'text':text,'packet':'p'}]};r=mechanically_excerpt(g);self.assertEqual(sum(len(e['text']) for e in r['excerpts']),16000)
  for e in r['excerpts']:
   a,z=e['original_character_range'];self.assertEqual(e['text'],text[a:z])
 def test_distinct_packets_deduplicated(self):
  with tempfile.TemporaryDirectory() as td:
   d=Path(td); r={'result':{'structuredContent':{'source':{'canonical_url':'https://a.example'},'blocks':[{'text':'one'},{'text':'two'}]}}}
   for n in ('01','02'):(d/f'{n}-source.json').write_text(json.dumps(r))
   self.assertEqual(len(extract(d)[0]['excerpts']),2)

if __name__=='__main__':unittest.main()

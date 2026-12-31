import tempfile, unittest, json
from pathlib import Path
from seal import freeze_input,verify_input,seal_answers,sha
class SealTest(unittest.TestCase):
 def test_freeze_and_tamper(self):
  with tempfile.TemporaryDirectory() as t:
   r=Path(t);p=r/'C1'/'checkpoint';p.mkdir(parents=True);(p/'packet.md').write_text('source packet\n');m=freeze_input(r,'C1');self.assertEqual(m,verify_input(r,'C1'));(r/'C1'/'shared-input'/'packet.md').write_text('tampered');self.assertRaises(ValueError,verify_input,r,'C1')
 def test_seal_and_receipt(self):
  with tempfile.TemporaryDirectory() as t:
   r=Path(t);p=r/'C1'/'checkpoint';p.mkdir(parents=True);(p/'packet.md').write_text('check');m=freeze_input(r,'C1')
   for role in ('ordinary','targeted'):
    d=r/'C1'/role;d.mkdir();(d/'answer.md').write_text(role);(d/'receipt.json').write_text(json.dumps({'packet_sha256':m['packet_sha256'],'packet_bytes':m['packet_bytes'],'answer_sha256':sha(role.encode())}))
   res=seal_answers(r,'C1');self.assertEqual(set(res['sealed_labels']),{'A','B'});self.assertEqual({(r/'blind'/'C1'/f'{s}.md').read_text() for s in ('A','B')},{'ordinary','targeted'})
if __name__=='__main__':unittest.main()

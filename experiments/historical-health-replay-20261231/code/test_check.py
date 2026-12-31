import json, tempfile, unittest
from pathlib import Path
import check
class Integrity(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.r=Path(self.tmp.name)
        for folder in ('private','keys','blind',*check.CASES):(self.r/folder).mkdir()
        for f in ('DESIGN.md','common.txt','first-use.txt'):(self.r/f).write_text(f)
        for c in check.CASES:
            for f in ('question.txt','packet.txt'):(self.r/c/f).write_text(c+f)
            (self.r/'keys'/f'{c}.json').write_text(json.dumps({'case':c,'blocks':[{'id':str(i),'incident_target':i==0,'support':'unit'} for i in range(6)]}))
        check.freeze(self.r)
    def tearDown(self):self.tmp.cleanup()
    def test_unmodified(self):self.assertIn('C1/packet.txt',check.verify(self.r))
    def test_packet_mutation(self):
        (self.r/'C1'/'packet.txt').write_text('changed')
        with self.assertRaises(AssertionError):check.verify(self.r)
    def test_key_mutation(self):
        (self.r/'keys'/'C1.json').write_text('{}')
        with self.assertRaises(AssertionError):check.verify(self.r)
    def test_instruction_mutation(self):
        (self.r/'first-use.txt').write_text('changed')
        with self.assertRaises(AssertionError):check.verify(self.r)
if __name__=='__main__':unittest.main()

import json,shutil,tempfile,unittest
from pathlib import Path
import integrity as i
class Provenance(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
        for f in i.paths(i.ROOT):
            p=self.root/f;p.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(i.ROOT/f,p)
        i.freeze(self.root)
    def tearDown(self): self.tmp.cleanup()
    def test_exact_inputs(self): self.assertEqual(i.verify(self.root)['C1/packet.txt'],i.read(self.root/'private/previous-frozen.json')['C1/packet.txt'])
    def test_packet_changed(self):
        with (self.root/'C1/packet.txt').open('ab') as f:f.write(b'changed')
        with self.assertRaises(AssertionError):i.verify(self.root)
    def test_prompt_changed(self):
        (self.root/'common.txt').write_text('changed')
        with self.assertRaises(AssertionError):i.verify(self.root)
    def test_rubric_changed(self):
        (self.root/'keys/C3.json').write_text('{}')
        with self.assertRaises(AssertionError):i.verify(self.root)
    def test_original_answer_changed(self):
        (self.root/'private/C1-original.md').write_text('wrong')
        with self.assertRaises(AssertionError):i.verify(self.root)
if __name__=='__main__':unittest.main()

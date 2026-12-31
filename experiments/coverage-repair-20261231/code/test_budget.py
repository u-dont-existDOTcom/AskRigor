import unittest
from budget import validate_args,validate_records
class Budget(unittest.TestCase):
    def valid(self): return {'open':[{'ref_id':'r'}],'n_results':6,'n_tokens':6000}
    def test_single(self): self.assertEqual(validate_args(self.valid()),'open')
    def test_bundles(self):
        a=self.valid();a['find']=[{'ref_id':'r','pattern':'p'}]
        with self.assertRaises(ValueError): validate_args(a)
        a=self.valid();a['open'].append({'ref_id':'q'})
        with self.assertRaises(ValueError): validate_args(a)
    def test_cap(self):
        for bad in (6001,None):
            a=self.valid();a['n_tokens']=bad
            with self.assertRaises(ValueError): validate_args(a)
    def test_count_and_timing(self):
        r={'args':self.valid(),'start':'2026-12-31T00:00:00Z','end':'2026-12-31T00:00:01Z','result':{}}
        self.assertEqual(validate_records([r])['calls'],1)
        with self.assertRaises(ValueError): validate_records([r]*7)
        with self.assertRaises(ValueError): validate_records([r]*2)
        with self.assertRaises(ValueError): validate_records([r],True)
if __name__=='__main__':unittest.main()

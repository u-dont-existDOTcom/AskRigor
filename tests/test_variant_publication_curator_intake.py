import importlib.util
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts" / "build-variant-publication-curator-intake.py"
SPEC = importlib.util.spec_from_file_location("variant_publication_curator_intake", MODULE_PATH)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)


class CuratorIntakeTests(unittest.TestCase):
    def test_blinded_pair_contains_only_target_identity_and_publication_locator(self):
        row = {
            "candidateId": "candidate-1",
            "targetVariant": {"clingenCaid": "CA123", "reportedHgvs": "NM_1:c.1A>G", "gene": "GENE", "condition": "condition"},
            "publication": {"pmid": "12345678", "pubmedUrl": "https://pubmed.ncbi.nlm.nih.gov/12345678/", "citationKind": "traceable_author_statement", "traceableAuthorStatementUrl": "secret-upstream-field"},
            "upstreamCriterion": "PS3",
            "upstreamInterpretation": {"classification": "Pathogenic"},
            "provenance": {"citationEvidence": [{"commentSha256": "a" * 64}]},
        }
        result = MODULE.blinded_pair(row, "CUR-0123456789abcdef")
        self.assertEqual(result["targetVariant"], {"clingenCaid": "CA123", "reportedHgvs": "NM_1:c.1A>G"})
        self.assertEqual(result["publication"], {"pmid": "12345678", "pubmedUrl": "https://pubmed.ncbi.nlm.nih.gov/12345678/"})
        self.assertNotIn("upstreamCriterion", result)
        self.assertNotIn("condition", result["targetVariant"])
        self.assertNotIn("classification", str(result))
        self.assertEqual(result["candidateId"], "CUR-0123456789abcdef")
        self.assertNotIn("PM3", str(result))
        self.assertNotIn("PS3", str(result))
        self.assertNotIn("traceable_author_statement", str(result))
        self.assertEqual(result["adjudicationStatus"], "NOT_STARTED")
        self.assertEqual(result["reviewer1UpstreamCurationAccessAttestation"], "NOT_RECORDED")
        self.assertEqual(result["reviewer2ModelOutputExposureAttestation"], "NOT_RECORDED")

    def test_deterministic_sample_is_reproducible_and_limits_repeated_pmids(self):
        rows = []
        for criterion in ["PS3", "BS3"]:
            for i in range(10):
                rows.append({
                    "candidateId": f"{criterion}-{i}",
                    "upstreamCriterion": criterion,
                    "publication": {"pmid": f"{i + (0 if criterion == 'PS3' else 20)}"},
                })
        first = MODULE.deterministic_sample(rows, 8, 123)
        second = MODULE.deterministic_sample(rows, 8, 123)
        self.assertEqual([r["candidateId"] for r in first], [r["candidateId"] for r in second])
        self.assertEqual(len(first), 8)
        pmids = [r["publication"]["pmid"] for r in first]
        self.assertEqual(len(pmids), len(set(pmids)))
        self.assertEqual({r["upstreamCriterion"] for r in first}, {"PS3", "BS3"})

    def test_zero_limit_keeps_the_complete_pool(self):
        rows = [{"candidateId": "a"}, {"candidateId": "b"}]
        self.assertEqual(MODULE.deterministic_sample(rows, 0, 7), rows)


if __name__ == "__main__":
    unittest.main()

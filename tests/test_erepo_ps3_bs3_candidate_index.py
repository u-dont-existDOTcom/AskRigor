import importlib.util
import json
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts" / "erepo_ps3_bs3_candidate_index.py"
SPEC = importlib.util.spec_from_file_location("erepo_ps3_bs3_candidate_index", MODULE_PATH)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)


class ERepoCandidateIndexTests(unittest.TestCase):
    def setUp(self):
        self.summary = {
            "caId": "CA12345",
            "uuid": "11111111-1111-4111-8111-111111111111",
            "preferredVarTitle": "NM_000000.1(TEST):c.10A>G (p.Lys4Arg)",
            "gene": "TEST",
            "condition": "test condition",
            "mondoId": "MONDO:0000001",
            "metCodes": ["PS3_Supporting"],
            "classification": "Uncertain Significance",
            "publishedDate": "2026-01-01",
            "summaryDesc": "private synthetic summary text",
        }

    def test_traceable_author_statement_becomes_a_candidate_not_a_gold_label(self):
        document = {
            "uuid": self.summary["uuid"],
            "metadata": {"schemaLabel": "Synthetic ERepo"},
            "evidenceLine": [{
                "type": "EvidenceLine",
                "evidenceItem": [{
                    "type": "CriterionAssessment",
                    "id": "assessment-1",
                    "criterion": {"label": "PS3"},
                    "statementOutcome": {"label": "Met"},
                    "evidenceLine": [{
                        "type": "EvidenceLine",
                        "evidenceItem": [{
                            "type": "CuratorInference",
                            "id": "inference-1",
                            "traceableAuthorStatement": "https://www.ncbi.nlm.nih.gov/pubmed/12345678",
                            "contribution": [{"comments": "Synthetic assay note; no patient data."}],
                        }],
                    }],
                }],
            }],
        }
        pairs, meta = MODULE.candidate_pairs_for_record(self.summary, document, "a" * 64, "b" * 64)
        self.assertEqual(len(pairs), 1)
        self.assertEqual(pairs[0]["publication"]["pmid"], "12345678")
        self.assertEqual(pairs[0]["upstreamCriterion"], "PS3")
        self.assertEqual(pairs[0]["upstreamCriterionOutcome"], "Met")
        self.assertEqual(pairs[0]["adjudicationStatus"], "UNADJUDICATED_CANDIDATE")
        self.assertEqual(pairs[0]["provenance"]["citationEvidence"][0]["citationKind"], "traceable_author_statement")
        self.assertNotIn("private synthetic summary text", json.dumps(pairs))
        self.assertNotIn("Synthetic assay note", json.dumps(pairs))
        self.assertEqual(meta["assessmentStats"], {"PS3:Met": 1})

    def test_curator_comment_pmid_is_kept_as_a_distinct_lower_provenance_lead(self):
        document = {
            "evidenceLine": [{
                "type": "EvidenceLine",
                "evidenceItem": [{
                    "type": "CriterionAssessment",
                    "id": "assessment-2",
                    "criterion": {"label": "BS3"},
                    "statementOutcome": {"label": "Met"},
                    "evidenceLine": [{
                        "type": "EvidenceLine",
                        "evidenceItem": [{
                            "type": "CuratorInference",
                            "id": "inference-2",
                            "contribution": [{"comments": "Synthetic note (PMID: 23456789)."}],
                        }],
                    }],
                }],
            }],
        }
        summary = dict(self.summary, metCodes=["BS3_Supporting"])
        pairs, _ = MODULE.candidate_pairs_for_record(summary, document, "c" * 64, "d" * 64)
        self.assertEqual(len(pairs), 1)
        ref = pairs[0]["provenance"]["citationEvidence"][0]
        self.assertEqual(ref["citationKind"], "curator_comment_pmid")
        self.assertEqual(ref["pmid"], "23456789")
        self.assertIsNotNone(ref["commentSha256"])
        self.assertNotIn("Synthetic note", json.dumps(pairs))

    def test_criterion_assessment_without_citation_is_not_fabricated_into_a_pair(self):
        document = {
            "evidenceLine": [{
                "type": "EvidenceLine",
                "evidenceItem": [{
                    "type": "CriterionAssessment",
                    "id": "assessment-3",
                    "criterion": {"label": "PS3"},
                    "statementOutcome": {"label": "Met"},
                    "evidenceLine": [],
                }],
            }],
        }
        pairs, meta = MODULE.candidate_pairs_for_record(self.summary, document, "e" * 64, "f" * 64)
        self.assertEqual(pairs, [])
        self.assertEqual(meta["assessmentCountWithoutCitation"], 1)

    def test_base_code_matching_does_not_confuse_prefixes(self):
        self.assertEqual(MODULE.base_code("PS3_Supporting"), "PS3")
        self.assertEqual(MODULE.base_code("BS3_Strong"), "BS3")
        self.assertEqual(MODULE.base_code("PS30"), "PS30")

    def test_not_met_status_is_preserved_instead_of_being_relabelled(self):
        document = {
            "evidenceLine": [{
                "type": "EvidenceLine",
                "evidenceItem": [{
                    "type": "CriterionAssessment",
                    "id": "assessment-4",
                    "criterion": {"label": "PS3"},
                    "statementOutcome": {"label": "Not Met"},
                    "evidenceLine": [{
                        "type": "EvidenceLine",
                        "evidenceItem": [{
                            "type": "CuratorInference",
                            "id": "inference-4",
                            "traceableAuthorStatement": "https://pubmed.ncbi.nlm.nih.gov/34567890/",
                            "contribution": [],
                        }],
                    }],
                }],
            }],
        }
        pairs, meta = MODULE.candidate_pairs_for_record(self.summary, document, "1" * 64, "2" * 64)
        self.assertEqual(pairs[0]["upstreamCriterionOutcome"], "Not Met")
        self.assertEqual(meta["assessmentStats"], {"PS3:Not Met": 1})


if __name__ == "__main__":
    unittest.main()

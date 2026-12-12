import importlib.util
import json
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT = REPO_ROOT / "scripts/kcor/validate_registry.py"

spec = importlib.util.spec_from_file_location("kcor_registry_validator", SCRIPT)
validator = importlib.util.module_from_spec(spec)
assert spec.loader is not None
spec.loader.exec_module(validator)


class RegistryValidatorTests(unittest.TestCase):
    def test_sha256_known_vector(self):
        self.assertEqual(
            validator.sha256_bytes(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        )

    def test_top_level_function_extracts_only_requested_function(self):
        source = (
            "def first(x):\n"
            "    return x + 1\n"
            "\n"
            "def second(y):\n"
            "    return y * 2\n"
        )
        self.assertEqual(
            validator.top_level_function(source, "first"),
            "def first(x):\n    return x + 1",
        )

    def test_checked_in_registry_contract_and_plan_are_consistent(self):
        registry = validator.load_json(
            REPO_ROOT / "docs/research/kcor/multiverse/decision-registry-v0.3.json"
        )
        contract = validator.load_json(
            REPO_ROOT / "docs/research/kcor/multiverse/runner-contract-v0.2.json"
        )
        plan = validator.load_json(
            REPO_ROOT / "docs/research/kcor/paired-validation-plan-v0.1.json"
        )
        validator.validate_registry_structure(registry, contract, plan)

    def test_opening_calibration_and_reporting_anchor_are_separate(self):
        registry = validator.load_json(
            REPO_ROOT / "docs/research/kcor/multiverse/decision-registry-v0.3.json"
        )
        estimand = registry["source_estimand"]
        self.assertEqual(estimand["opening_calibration"]["default_weeks"], 4)
        self.assertEqual(
            estimand["separate_reporting_anchor"]["default_accumulating_weeks"], 4
        )
        self.assertEqual(estimand["opening_calibration"]["setting"], "k_anchor_weeks")
        self.assertEqual(
            estimand["separate_reporting_anchor"]["setting"],
            "KCOR_NORMALIZATION_WEEKS",
        )
        self.assertNotEqual(
            estimand["opening_calibration"]["setting"],
            estimand["separate_reporting_anchor"]["setting"],
        )


if __name__ == "__main__":
    unittest.main()

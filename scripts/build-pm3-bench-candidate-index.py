#!/usr/bin/env python3
"""Create a metadata-only, unadjudicated candidate index from AutoPM3 PM3-Bench.

The upstream PM3-Bench file contains expert comments and patient-level PM3
information. This script intentionally does not copy those fields. It emits
only variant identifiers, ClinGen CAIDs, conditions, criterion labels, and
PubMed identifiers/URLs for independent source review.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
from typing import Any

EXPECTED_SHA256 = "77261f23674b0f5b20cc8ff4dd37e25963933890634dd74357dd1a33eb52b4b9"
UPSTREAM_COMMIT = "44d2fd1ac400460d291d923d1e7bf2d446398b3f"
UPSTREAM_REPOSITORY = "https://github.com/HKU-BAL/AutoPM3"
UPSTREAM_PATH = "PM3-Bench/PM3_Bench_data.json"


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path, help="Downloaded upstream PM3_Bench_data.json")
    parser.add_argument("output", type=Path, help="Metadata-only JSON candidate index")
    parser.add_argument("--allow-new-upstream-hash", action="store_true", help="Allow a new upstream file hash; still record it")
    args = parser.parse_args()

    raw = args.source.read_bytes()
    actual_hash = sha256(raw)
    if actual_hash != EXPECTED_SHA256 and not args.allow_new_upstream_hash:
        raise SystemExit(f"UPSTREAM_FILE_HASH_MISMATCH expected={EXPECTED_SHA256} actual={actual_hash}")

    rows: list[dict[str, Any]] = json.loads(raw)
    selected = [row for row in rows if row.get("labels") == "eval"]
    pairs: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()

    for row in selected:
        caid = str(row.get("CinGen ID") or "").strip()
        hgvs = str(row.get("Variant Name") or "").strip()
        pmid = str(row.get("PMID") or "").strip()
        condition = str(row.get("Condition") or "").strip()
        criterion = str(row.get("Criterion") or "").strip()
        if not all((caid, hgvs, pmid, condition, criterion)):
            raise SystemExit(f"INCOMPLETE_CANDIDATE_ROW caid={caid!r} hgvs={hgvs!r} pmid={pmid!r}")
        pair_key = (caid, pmid)
        if pair_key in seen:
            raise SystemExit(f"DUPLICATE_CAID_PMID_PAIR {pair_key}")
        seen.add(pair_key)
        stable = hashlib.sha256(f"{caid}|{hgvs}|{pmid}".encode()).hexdigest()[:16]
        pairs.append({
            "candidateId": f"PM3B-{stable}",
            "targetVariant": {
                "clingenCaid": caid,
                "reportedHgvs": hgvs,
                "condition": condition,
            },
            "publication": {
                "pmid": pmid,
                "pubmedUrl": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
            },
            "upstreamCriterion": criterion,
            "upstreamPartition": "eval",
            "adjudicationStatus": "UNADJUDICATED_CANDIDATE",
        })

    pmids = {pair["publication"]["pmid"] for pair in pairs}
    caids = {pair["targetVariant"]["clingenCaid"] for pair in pairs}
    manifest = {
        "schemaVersion": 1,
        "poolId": "autopm3-pm3-bench-eval-candidate-pool",
        "version": "0.1.0",
        "phase": "DEVELOPMENT_DISCOVERY",
        "dataKind": "PUBLIC_METADATA_ONLY_CANDIDATE_INDEX",
        "upstream": {
            "repository": UPSTREAM_REPOSITORY,
            "commit": UPSTREAM_COMMIT,
            "path": UPSTREAM_PATH,
            "fileSha256": actual_hash,
            "repositoryLicense": "MIT",
            "datasetSpecificLicense": "No separate dataset license identified in the PM3-Bench README; verify upstream repository/license terms before redistributing source comments or full-text articles.",
        },
        "counts": {
            "upstreamTotalRows": len(rows),
            "upstreamEvalRows": len(selected),
            "candidatePairs": len(pairs),
            "uniquePubMedIds": len(pmids),
            "uniqueClinGenAlleleIds": len(caids),
            "duplicateClinGenAllelePubMedPairs": 0,
        },
        "scope": "Candidate variant-publication pairs only. This index contains no raw curator comments, patient counts, in-trans variant lists, source article text, evidence spans, or gold adjudications.",
        "reuseBoundary": "The upstream PM3-Bench evaluation split was already used in a published benchmark. Use this pool for DEVELOPMENT/DISCOVERY and baseline reproduction only, never as independent held-out validation.",
        "pairs": sorted(pairs, key=lambda pair: (pair["publication"]["pmid"], pair["targetVariant"]["clingenCaid"])),
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(args.output), "counts": manifest["counts"], "fileSha256": actual_hash}, indent=2))


if __name__ == "__main__":
    main()

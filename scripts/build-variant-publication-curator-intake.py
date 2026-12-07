#!/usr/bin/env python3
"""Create a source-identity-blinded curator payload plus a separate admin map.

The reviewer payload contains only the target variant and publication locator.
The separate manifest retains upstream source-pool mapping and sampling metadata
and must not be provided to reviewers. Neither artifact contains article text
or curator comments.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import random
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any


def blinded_pair(row: dict[str, Any], review_id: str) -> dict[str, Any]:
    publication = row.get("publication", {})
    public_locator = {
        key: publication[key]
        for key in ("pmid", "pubmedUrl", "doi", "doiUrl")
        if publication.get(key)
    }
    return {
        "candidateId": review_id,
        "targetVariant": {
            "clingenCaid": row["targetVariant"]["clingenCaid"],
            "reportedHgvs": row["targetVariant"]["reportedHgvs"],
        },
        "publication": public_locator,
        "sourceAccessStatus": "NOT_CHECKED",
        "sourceLicense": "NOT_CHECKED",
        "sourceVersion": None,
        "sourceSha256": None,
        "supplementsChecked": False,
        "reviewer1Status": "NOT_ASSIGNED",
        "reviewer1UpstreamCurationAccessAttestation": "NOT_RECORDED",
        "reviewer1ModelOutputExposureAttestation": "NOT_RECORDED",
        "reviewer2Status": "NOT_ASSIGNED",
        "reviewer2UpstreamCurationAccessAttestation": "NOT_RECORDED",
        "reviewer2ModelOutputExposureAttestation": "NOT_RECORDED",
        "adjudicationStatus": "NOT_STARTED",
    }


def deterministic_sample(rows: list[dict[str, Any]], limit: int, seed: int) -> list[dict[str, Any]]:
    if limit <= 0 or limit >= len(rows):
        return rows
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        groups[str(row.get("upstreamCriterion", "UNSPECIFIED"))].append(row)
    rng = random.Random(seed)
    for group in groups.values():
        group.sort(key=lambda row: row["candidateId"])
        rng.shuffle(group)
    selected: list[dict[str, Any]] = []
    seen_pmids: set[str] = set()
    keys = sorted(groups)
    positions = {key: 0 for key in keys}
    while len(selected) < limit:
        progressed = False
        for key in keys:
            group = groups[key]
            while positions[key] < len(group):
                row = group[positions[key]]
                positions[key] += 1
                publication = row.get("publication", {})
                source_key = str(publication.get("pmid") or publication.get("doi") or "")
                if source_key and source_key in seen_pmids:
                    continue
                if source_key:
                    seen_pmids.add(source_key)
                selected.append(row)
                progressed = True
                break
            if len(selected) >= limit:
                break
        if not progressed:
            break
    return selected


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path, help="Reviewer-facing payload only")
    parser.add_argument("--admin-manifest", type=Path, help="Separate upstream-to-review-ID mapping; do not share with reviewers")
    parser.add_argument("--max-pairs", type=int, default=0, help="Optional deterministic pilot sample; zero keeps all pairs")
    parser.add_argument("--seed", type=int, default=20261207)
    args = parser.parse_args()
    source_bytes = args.source.read_bytes()
    source = json.loads(source_bytes)
    if source.get("phase") != "DEVELOPMENT_DISCOVERY":
        raise SystemExit("SOURCE_POOL_PHASE_MISMATCH")
    source_pairs = source.get("pairs", [])
    selected = deterministic_sample(source_pairs, args.max_pairs, args.seed)
    sample_kind = "FULL_CANDIDATE_INTAKE" if len(selected) == len(source_pairs) else "DETERMINISTIC_PILOT_SAMPLE"

    reviewer_pairs = []
    admin_map = []
    for row in selected:
        review_id = "CUR-" + hashlib.sha256(f"{args.seed}|{row['candidateId']}".encode()).hexdigest()[:16]
        reviewer_pairs.append(blinded_pair(row, review_id))
        admin_map.append({
            "reviewCandidateId": review_id,
            "sourceCandidateId": row["candidateId"],
            "upstreamCriterion": row.get("upstreamCriterion"),
            "upstreamCriterionOutcome": row.get("upstreamCriterionOutcome"),
            "upstreamInterpretationUuid": row.get("upstreamInterpretation", {}).get("uuid"),
            "upstreamCaid": row.get("targetVariant", {}).get("clingenCaid"),
            "upstreamPmid": row.get("publication", {}).get("pmid"),
        })

    intake = {
        "schemaVersion": 1,
        "intakeId": f"variant-publication-curator-intake-v0.1.0-{len(reviewer_pairs)}",
        "version": "0.1.0",
        "phase": "DEVELOPMENT_DISCOVERY",
        "status": "AWAITING_SOURCE_ACCESS_AND_LICENSE_REVIEW",
        "instructions": "Reviewers receive only the target variant identity and publication locator. Do not consult prior database assertions, external curator annotations, or model outputs, and do not infer labels from the fact that a paper was selected as a candidate. If prior curation or model outputs are consulted, disclose this and mark the review as contaminated. Check the primary paper and permitted supplements; record exact source version/hash and source locations. A citation is a retrieval lead, not proof of an exact-variant match. This is not a gold set.",
        "pairs": reviewer_pairs,
    }
    manifest = {
        "schemaVersion": 1,
        "manifestId": "variant-publication-curator-intake-admin-manifest-v0.1.0",
        "intakeSha256": hashlib.sha256((json.dumps(intake, ensure_ascii=False, indent=2) + "\n").encode()).hexdigest(),
        "sourcePool": source["poolId"],
        "sourcePoolVersion": source["version"],
        "sourcePoolFileSha256": hashlib.sha256(source_bytes).hexdigest(),
        "sampleKind": sample_kind,
        "selection": {
            "method": "deterministic_stratified_random_by_upstream_criterion_one_pair_per_pmid_or_doi",
            "requestedMaximumPairs": args.max_pairs,
            "seed": args.seed,
            "selectedPairs": len(selected),
            "candidatePoolPairs": len(source_pairs),
            "strataCounts": dict(Counter(str(row.get("upstreamCriterion", "UNSPECIFIED")) for row in selected)),
        },
        "warning": "ADMIN-ONLY. Do not provide this manifest or the upstream candidate index to blinded reviewers. It contains criterion labels and links each opaque review ID to its source candidate.",
        "reviewCandidateMap": admin_map,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(intake, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    manifest_path = args.admin_manifest or args.output.with_name(args.output.stem + "-admin-only.json")
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "reviewerPayload": str(args.output),
        "adminOnlyManifest": str(manifest_path),
        "candidatePoolPairs": len(source_pairs),
        "intakePairs": len(intake["pairs"]),
        "sampleKind": sample_kind,
        "reviewerPayloadContainsUpstreamCriterion": "upstreamCriterion" in json.dumps(intake),
        "reviewerPayloadContainsCondition": '"condition"' in json.dumps(intake),
        "reviewerPayloadContainsArticleText": any("sourceText" in row or "comments" in row for row in intake["pairs"]),
    }, indent=2))


if __name__ == "__main__":
    main()

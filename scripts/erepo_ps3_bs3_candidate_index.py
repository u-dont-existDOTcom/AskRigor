#!/usr/bin/env python3
"""Build a metadata-only PS3/BS3 candidate index from ClinGen ERepo.

ERepo's criterion assessment and source citation are retrieval leads, not gold
labels. This script never copies curator comments or article text into output.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import csv
import hashlib
import json
import re
import time
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Iterable

SUMMARY_URL = "https://erepo.clinicalgenome.org/evrepo/api/summary/classifications"
SEPIO_URL = "https://erepo.genome.network/evrepo/api/classification/{}"
USER_AGENT = "AskRigorResearch/1.0"
PAGE_SIZE = 500
EXPECTED_ROWS = 14054
EXPECTED_PAGES = 29
CRITERIA = {"PS3", "BS3"}
PMID_RE = re.compile(r"(?i)\bPMID\s*[:#]?\s*([0-9]{5,9})\b")
PUBMED_URL_RE = re.compile(r"(?:pubmed|ncbi\.nlm\.nih\.gov)/(\d+)", re.I)
DOI_RE = re.compile(r"(?i)\b10\.\d{4,9}/[-._;()/:A-Z0-9]+")


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def base_code(value: str) -> str:
    return value.split("_", 1)[0].strip().upper()


def iter_dict_nodes(value: Any, path: str = "$") -> Iterable[tuple[str, dict[str, Any]]]:
    if isinstance(value, dict):
        yield path, value
        for key, child in value.items():
            yield from iter_dict_nodes(child, f"{path}/{key}")
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from iter_dict_nodes(child, f"{path}/{index}")


def criterion_assessments(document: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    return [
        (path, node)
        for path, node in iter_dict_nodes(document)
        if node.get("type") == "CriterionAssessment"
        and base_code(str(node.get("criterion", {}).get("label", ""))) in CRITERIA
    ]


def citation_references(assessment: dict[str, Any], assessment_path: str) -> list[dict[str, Any]]:
    refs: list[dict[str, Any]] = []
    evidence = assessment.get("evidenceLine", [])
    for path, node in iter_dict_nodes(evidence, assessment_path + "/evidenceLine"):
        node_type = node.get("type")
        traceable = node.get("traceableAuthorStatement")
        contributions = node.get("contribution", [])
        comments = "\n".join(
            str(contribution.get("comments", ""))
            for contribution in contributions
            if contribution.get("comments")
        )
        if node_type not in {"CuratorInference", "InfFromBkgrndSciKnow"} and not traceable:
            continue

        node_id = node.get("id") or node.get("@id")
        comment_digest = sha256(comments.encode("utf-8")) if comments else None
        if traceable:
            traceable_text = str(traceable)
            match = PUBMED_URL_RE.search(traceable_text)
            if match:
                refs.append({
                    "pmid": match.group(1),
                    "citationKind": "traceable_author_statement",
                    "sourceNodeId": node_id,
                    "sourceEvidencePath": path,
                    "commentSha256": comment_digest,
                    "traceableAuthorStatementUrl": traceable_text,
                })
            else:
                doi = DOI_RE.search(traceable_text)
                if doi:
                    refs.append({
                        "doi": doi.group(0).rstrip(".,;)]}"),
                        "citationKind": "traceable_author_statement_doi",
                        "sourceNodeId": node_id,
                        "sourceEvidencePath": path,
                        "commentSha256": comment_digest,
                        "traceableAuthorStatementUrl": traceable_text,
                    })

        for pmid in sorted(set(PMID_RE.findall(comments))):
            refs.append({
                "pmid": pmid,
                "citationKind": "curator_comment_pmid",
                "sourceNodeId": node_id,
                "sourceEvidencePath": path,
                "commentSha256": comment_digest,
                "traceableAuthorStatementUrl": traceable if isinstance(traceable, str) else None,
            })
        for doi in sorted(set(DOI_RE.findall(comments))):
            refs.append({
                "doi": doi.rstrip(".,;)]}"),
                "citationKind": "curator_comment_doi",
                "sourceNodeId": node_id,
                "sourceEvidencePath": path,
                "commentSha256": comment_digest,
                "traceableAuthorStatementUrl": traceable if isinstance(traceable, str) else None,
            })
    return refs


def candidate_pairs_for_record(
    summary: dict[str, Any],
    document: dict[str, Any],
    summary_page_sha256: str,
    sepio_sha256: str,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    met_codes = [str(code) for code in summary.get("metCodes", [])]
    candidate_codes = sorted({base_code(code) for code in met_codes} & CRITERIA)
    assessments = criterion_assessments(document)
    pairs: dict[tuple[str, str, str, str], dict[str, Any]] = {}
    assessment_stats = Counter()
    no_citation_assessments: list[str] = []

    for assessment_path, assessment in assessments:
        criterion_label = str(assessment.get("criterion", {}).get("label", ""))
        criterion = base_code(criterion_label)
        if criterion not in candidate_codes:
            continue
        outcome = str(assessment.get("statementOutcome", {}).get("label", "UNKNOWN"))
        assessment_id = str(assessment.get("id") or assessment.get("@id") or assessment_path)
        assessment_stats[f"{criterion}:{outcome}"] += 1
        refs = citation_references(assessment, assessment_path)
        if not refs:
            no_citation_assessments.append(assessment_id)
        for ref in refs:
            pmid = ref.get("pmid")
            doi = ref.get("doi")
            if not pmid and not doi:
                continue
            reference_key = str(pmid or doi)
            pair_key = (criterion, outcome, assessment_id, reference_key)
            pair = pairs.setdefault(pair_key, {
                "targetVariant": {
                    "clingenCaid": str(summary.get("caId", "")),
                    "reportedHgvs": str(summary.get("preferredVarTitle") or ""),
                    "gene": str(summary.get("gene") or ""),
                    "condition": str(summary.get("condition") or ""),
                    "mondoId": str(summary.get("mondoId") or ""),
                },
                "publication": {
                    **({"pmid": str(pmid), "pubmedUrl": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/"} if pmid else {}),
                    **({"doi": str(doi), "doiUrl": f"https://doi.org/{doi}"} if doi else {}),
                },
                "upstreamCriterion": criterion,
                "upstreamCriterionLabel": criterion_label,
                "upstreamCriterionOutcome": outcome,
                "upstreamMetCodes": met_codes,
                "upstreamInterpretation": {
                    "uuid": str(summary.get("uuid", "")),
                    "caid": str(summary.get("caId", "")),
                    "condition": str(summary.get("condition") or ""),
                    "mondoId": str(summary.get("mondoId") or ""),
                    "gene": str(summary.get("gene") or ""),
                    "expertPanel": str(summary.get("ep") or ""),
                    "classification": str(summary.get("classification") or ""),
                    "publishedDate": str(summary.get("publishedDate") or ""),
                    "approvedDate": str(summary.get("approvedDate") or ""),
                    "docVersion": str(summary.get("docVersion") or ""),
                    "retracted": bool(summary.get("retracted")),
                    "summaryDescriptionSha256": sha256(str(summary.get("summaryDesc") or "").encode("utf-8")),
                },
                "provenance": {
                    "summaryPageSha256": summary_page_sha256,
                    "sepioRecordSha256": sepio_sha256,
                    "criterionAssessmentId": assessment_id,
                    "citationEvidence": [],
                },
                "adjudicationStatus": "UNADJUDICATED_CANDIDATE",
                "phase": "DEVELOPMENT_DISCOVERY",
            })
            ref_copy = dict(ref)
            if ref_copy not in pair["provenance"]["citationEvidence"]:
                pair["provenance"]["citationEvidence"].append(ref_copy)

    output: list[dict[str, Any]] = []
    for pair in pairs.values():
        stable_text = "|".join([
            pair["targetVariant"]["clingenCaid"],
            pair["upstreamInterpretation"]["uuid"],
            pair["upstreamCriterion"],
            pair["provenance"]["criterionAssessmentId"],
            pair["publication"].get("pmid", pair["publication"].get("doi", "")),
        ])
        pair["candidateId"] = "ERepo-" + sha256(stable_text.encode("utf-8"))[:16]
        output.append(pair)

    meta = {
        "summaryUuid": summary.get("uuid"),
        "caid": summary.get("caId"),
        "candidateCodes": candidate_codes,
        "assessmentStats": dict(assessment_stats),
        "assessmentCountWithoutCitation": len(no_citation_assessments),
        "noCitationAssessmentIds": no_citation_assessments,
        "pairCount": len(output),
    }
    return output, meta


def load_summary_pages(cache_dir: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    page_paths = sorted(cache_dir.glob("page-*.json"))
    if len(page_paths) != EXPECTED_PAGES:
        raise SystemExit(f"EXPECTED_{EXPECTED_PAGES}_SUMMARY_PAGES_GOT_{len(page_paths)}")
    rows: list[dict[str, Any]] = []
    manifest: list[dict[str, Any]] = []
    seen_pages: set[int] = set()
    for path in page_paths:
        match = re.search(r"page-(\d+)\.json$", path.name)
        if not match:
            raise SystemExit(f"BAD_SUMMARY_PAGE_NAME:{path.name}")
        page_number = int(match.group(1))
        if page_number in seen_pages:
            raise SystemExit(f"DUPLICATE_SUMMARY_PAGE:{page_number}")
        seen_pages.add(page_number)
        raw = path.read_bytes()
        document = json.loads(raw)
        if document.get("status", {}).get("code") != 200:
            raise SystemExit(f"SUMMARY_PAGE_NOT_OK:{page_number}")
        page_rows = document.get("data", [])
        rows.extend(page_rows)
        manifest.append({
            "page": page_number,
            "rowCount": len(page_rows),
            "sha256": sha256(raw),
            "renderedAt": document.get("metadata", {}).get("rendered", {}).get("when"),
        })
    manifest.sort(key=lambda item: item["page"])
    if [item["page"] for item in manifest] != list(range(1, EXPECTED_PAGES + 1)):
        raise SystemExit("SUMMARY_PAGE_SEQUENCE_INCOMPLETE")
    if len(rows) != EXPECTED_ROWS:
        raise SystemExit(f"EXPECTED_{EXPECTED_ROWS}_SUMMARY_ROWS_GOT_{len(rows)}")
    uuids = [row.get("uuid") for row in rows]
    if len(set(uuids)) != len(uuids):
        raise SystemExit("DUPLICATE_SUMMARY_UUID")
    return rows, manifest


def fetch_sepio(uuid: str, cache_dir: Path, timeout: int = 45) -> tuple[dict[str, Any], str]:
    cache_path = cache_dir / f"{uuid}.json"
    if cache_path.exists():
        raw = cache_path.read_bytes()
    else:
        url = SEPIO_URL.format(uuid)
        last_error: Exception | None = None
        for attempt in range(4):
            try:
                request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
                with urllib.request.urlopen(request, timeout=timeout) as response:
                    raw = response.read()
                break
            except Exception as error:  # bounded retry for public read-only source
                last_error = error
                time.sleep(1 + attempt * 2)
        else:
            raise RuntimeError(f"SEPIO_FETCH_FAILED:{uuid}:{last_error!r}")
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache_path.write_bytes(raw)
    document = json.loads(raw)
    if document.get("uuid") != uuid:
        raise RuntimeError(f"SEPIO_UUID_MISMATCH:{uuid}:{document.get('uuid')}")
    return document, sha256(raw)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--summary-cache", type=Path, required=True)
    parser.add_argument("--sepio-cache", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--max-records", type=int, default=0, help="Test-only cap; zero means all qualifying records")
    args = parser.parse_args()
    if not 1 <= args.workers <= 12:
        raise SystemExit("WORKERS_MUST_BE_1_TO_12")

    rows, page_manifest = load_summary_pages(args.summary_cache)
    selected: list[dict[str, Any]] = []
    qualifying_summary_rows = 0
    missing_caid = 0
    retracted = 0
    for row in rows:
        codes = {base_code(str(code)) for code in row.get("metCodes", [])}
        if not codes.intersection(CRITERIA):
            continue
        qualifying_summary_rows += 1
        if not row.get("caId"):
            missing_caid += 1
            continue
        if row.get("retracted"):
            retracted += 1
            continue
        selected.append(row)
    selected.sort(key=lambda row: (str(row.get("publishedDate", "")), str(row.get("uuid", ""))))
    if args.max_records:
        selected = selected[:args.max_records]

    args.sepio_cache.mkdir(parents=True, exist_ok=True)
    page_by_uuid: dict[str, str] = {}
    for path, page in zip(sorted(args.summary_cache.glob("page-*.json")), page_manifest):
        for row in json.loads(path.read_text(encoding="utf-8")).get("data", []):
            page_by_uuid[str(row.get("uuid"))] = page["sha256"]

    fetched: list[tuple[dict[str, Any], str, dict[str, Any]]] = []
    errors: list[dict[str, str]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as executor:
        futures = {executor.submit(fetch_sepio, str(row["uuid"]), args.sepio_cache): row for row in selected}
        for future in concurrent.futures.as_completed(futures):
            row = futures[future]
            try:
                document, digest = future.result()
                fetched.append((row, digest, document))
                if len(fetched) % 100 == 0:
                    print(f"fetched {len(fetched)}/{len(selected)} SEPIO records", flush=True)
            except Exception as error:
                errors.append({"uuid": str(row.get("uuid")), "error": repr(error)})
                print(f"ERROR {row.get('uuid')}: {error!r}", flush=True)

    pairs: list[dict[str, Any]] = []
    record_meta: list[dict[str, Any]] = []
    aggregate = Counter()
    for row, digest, document in fetched:
        record_pairs, meta = candidate_pairs_for_record(row, document, page_by_uuid[str(row["uuid"])], digest)
        pairs.extend(record_pairs)
        aggregate.update(meta["assessmentStats"])
        record_meta.append(meta)

    pairs.sort(key=lambda pair: (
        pair["upstreamCriterion"],
        pair["publication"].get("pmid", pair["publication"].get("doi", "")),
        pair["targetVariant"]["clingenCaid"],
        pair["upstreamInterpretation"]["uuid"],
    ))
    page_manifest_bytes = json.dumps(page_manifest, sort_keys=True, separators=(",", ":")).encode()
    result = {
        "schemaVersion": 1,
        "poolId": "clingen-erepo-ps3-bs3-met-candidate-pool",
        "retrievalStatus": "PARTIAL_SOURCE_RECORD_ACCESS" if errors or missing_caid else "SOURCE_RECORD_ACCESS_COMPLETE",
        "version": "0.1.0",
        "phase": "DEVELOPMENT_DISCOVERY",
        "dataKind": "METADATA_ONLY_CRITERION_LINKED_CITATION_CANDIDATE_INDEX",
        "retrievedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "upstream": {
            "summaryApi": SUMMARY_URL,
            "sepioApiTemplate": SEPIO_URL,
            "curatedContentLicense": "CC0 1.0 per ClinGen official Terms of Use; attribution and access date requested where appropriate",
            "licenseEvidenceUrl": "https://www.clinicalgenome.org/docs/terms-of-use/",
            "attribution": "Clinical Genome Resource (ClinGen), accessed 2026-12-07",
            "linkedArticleRightsBoundary": "CC0 applies to ClinGen curated content, not to the copyright/license of linked journal articles",
            "schemaStatusNote": "ERepo JSON-LD records label the schema Evidence Repository.Beta-1 (Unofficial); the response metadata describes it as an initial prototype not yet finalized by the ClinGen Data Exchange Modeling Team",
            "summaryPageSize": PAGE_SIZE,
            "summaryPageCount": len(page_manifest),
            "summaryRowCount": len(rows),
            "summaryPageManifestSha256": sha256(page_manifest_bytes),
            "summaryPages": page_manifest,
            "summaryCacheDirectoryName": args.summary_cache.name,
            "sepioRecordCacheCount": len(fetched),
            "sepioRecordCacheDirectoryName": args.sepio_cache.name,
            "apiSchemaLabelExamples": sorted({str(item[2].get("metadata", {}).get("schemaLabel", "")) for item in fetched if item[2].get("metadata", {}).get("schemaLabel")}),
        },
        "counts": {
            "summaryInterpretationRecords": len(rows),
            "summaryUniqueClinGenAlleleIds": len({str(row.get("caId")) for row in rows if row.get("caId")}),
            "summaryUniqueAlleleConditionPairs": len({(str(row.get("caId")), str(row.get("condition"))) for row in rows if row.get("caId")}),
            "summaryRowsMissingCaid": sum(not row.get("caId") for row in rows),
            "summaryUniqueGeneSymbols": len({str(row.get("gene")) for row in rows if row.get("gene")}),
            "summaryRowsWithPS3OrBS3Met": qualifying_summary_rows,
            "selectedSummaryRowsMissingCaid": missing_caid,
            "selectedSummaryRowsRetractedExcluded": retracted,
            "summaryRowsSelectedForSePIOFetch": len(selected),
            "sepioRecordsFetched": len(fetched),
            "sepioFetchErrors": len(errors),
            "criterionAssessmentCountsByCodeAndOutcome": dict(aggregate),
            "recordsWithoutMatchingCriterionAssessment": sum(not item["assessmentStats"] for item in record_meta),
            "recordsWithAtLeastOneAssessmentWithoutCitation": sum(item["assessmentCountWithoutCitation"] > 0 for item in record_meta),
            "criterionAssessmentsWithoutCitation": sum(item["assessmentCountWithoutCitation"] for item in record_meta),
            "recordsWithNoCandidatePairs": sum(item["pairCount"] == 0 for item in record_meta),
            "candidatePairs": len(pairs),
            "candidatePairsByCriterion": dict(Counter(pair["upstreamCriterion"] for pair in pairs)),
            "citationReferencesByKind": dict(Counter(ref["citationKind"] for pair in pairs for ref in pair["provenance"]["citationEvidence"])),
            "uniquePubMedIds": len({pair["publication"].get("pmid") for pair in pairs if pair["publication"].get("pmid")}),
            "uniqueDois": len({pair["publication"].get("doi") for pair in pairs if pair["publication"].get("doi")}),
            "uniqueClinGenAlleleIds": len({pair["targetVariant"]["clingenCaid"] for pair in pairs}),
        },
        "reuseBoundary": "These are ERepo criterion-linked citation leads, not independently adjudicated variant-publication matches. A traceableAuthorStatement or curator-comment PMID does not prove the primary paper directly studied the exact target allele or that its result is separately attributable. The pool is DEVELOPMENT/DISCOVERY only; no held-out validation or clinical conclusion is supported.",
        "privacyAndCopyrightBoundary": "No curator comment text, summaryDesc text, article text, patient records, or full-text excerpts are included. Only bibliographic identifiers, variant metadata, source item IDs/locators, and SHA-256 digests are retained. Verify current ClinGen data terms and each article's license before redistribution or reuse.",
        "errors": sorted(errors, key=lambda item: item["uuid"]),
        "recordAudit": sorted(record_meta, key=lambda item: str(item.get("summaryUuid", ""))),
        "pairs": pairs,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(args.output), "counts": result["counts"], "pageManifestSha256": result["upstream"]["summaryPageManifestSha256"]}, indent=2), flush=True)


if __name__ == "__main__":
    main()

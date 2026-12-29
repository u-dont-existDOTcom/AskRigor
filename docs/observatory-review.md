# Review a Metascience Observatory lead locally

This optional command helps a reviewer compare public index records with the papers and with existing [FORRT results](external-study-evidence-sources.md). It reads a JSON file on standard input and prints a local JSON review. It makes no requests, stores nothing, awards no score and changes no answer or publication status. It cannot issue or validate a signed evidence receipt.

## Try a synthetic example

From the repository root with the locked dependencies installed and Node 24.18.0, run the following. The identifiers and claims are invented.

```sh
node --import tsx scripts/observatory-review.mts <<'JSON'
{
  "focus": "10.5555/replication.study",
  "observations": [
    {
      "key": "example-contrast",
      "kind": "replication",
      "source": "https://metascienceobservatory.org/replications-database",
      "observed": "2026-12-16",
      "version": "example edition",
      "original": "10.5555/original.study",
      "comparison": "10.5555/replication.study",
      "status": "available",
      "stage": "human_reviewed",
      "upstream": "example:contrast",
      "label": "inconclusive",
      "claim": {
        "experiment": "experiment A",
        "sample": "adult cohort",
        "arm": "intervention versus control",
        "outcome": "recall",
        "time": "delayed",
        "analysis": "prespecified comparison"
      }
    }
  ]
}
JSON
```

The example returns one pair with one effect, action `inspect` and `forrtProvided: false`. To search an existing file, set `focus` to a public DOI from either side of the pair or omit it to list everything. A result of `no_local_observation` describes only this file.

## Prepare the input

Read the [replication database](https://metascienceobservatory.org/replications-database) or [published findings](https://metascienceobservatory.org/scaling-forensic-metascience/findings/papers). Use only public bibliographic information. Leave private questions, user identities, unpublished findings, complete tool responses and credentials out. Keep the file and output outside version control. Text fields are reproduced in the report. Treat them as untrusted data.

- Use one stable local `key` per observed effect, never a row number alone. Record the source page, date, version and source-qualified upstream effect ID when available. Use null for a missing ID or label. Keep the source's coding separate from your own check. Stage can be `provisional`, `human_reviewed`, `responded` or `unknown`.
- For a published concern use `kind: "finding"`, omit `comparison`, and supply the public paper page under `https://metascienceobservatory.org/scaling-forensic-metascience/findings/papers/` with each slash in the DOI replaced by two hyphens. Findings stay in `records`. They cannot create replication pairs.
- When a search did not run, found no match, failed, or confirmed a withdrawal, use `not_run`, `no_match`, `unavailable` or `withdrawn` as the status. Keep the identity, source, version, key and observation date. Omit the claim, stage, upstream ID, label and check. For a DOI-only search without a known hit, omit the comparison and use the replication table or the findings index URL. Record any later specific hit under a separate key. Do not infer withdrawal from an inaccessible page.
- To compare an existing AskRigor FORRT lookup, supply the normalized `data.relationships` array as top-level `forrt`. Include no envelope or session data. This is a shape check only. Relationships with no matching ordered DOI pair and reproductions go into `unmatched`. A repeated hash with inconsistent contents is rejected.
- Input limits are 4 MiB, 5,000 observations and 2,000 FORRT links. Bad input exits with a generic error. The command does not echo the malformed document.

### Preserve the displayed statistics

A replication can include this optional `figures` object. Use strings for displayed values and normalized correlations so the precision survives. Omit unknown quantities. A normalized correlation and a standardized mean difference can refer to different contrasts or samples. Compare the methods before interpreting a difference.

```json
{
  "original": { "metric": "d", "value": "0.40", "normalizedR": "0.1961", "n": 120 },
  "comparison": { "metric": "r", "normalizedR": "0.18", "n": 140 }
}
```

Use the optional `response` field for a short public response locator or update on either kind of record. A change to the supplied figures or response reopens that claim even if the label and version stay the same. Keep the reviewer's assessment of a reply in the separate check.

## Record the independent read

Look up both titles, authors and dates, then read the methods, results, notices and any replies. Check the exact population, contrast, outcome, time and analysis. A shared dataset can underlie several reports. An extension in a new population can test a different question.

An available record may include a `check` like this one.

```json
{
  "identity": "matched",
  "scope": "matched",
  "location": "Results, participant flow",
  "finding": "The two counts describe different groups.",
  "impact": "Explain both denominators.",
  "reply": "No reply checked",
  "correction": "Updates not yet checked",
  "independence": "One sample",
  "counts": [
    { "name": "stopped participating", "part": 12, "total": 208 },
    { "name": "outside observed cases", "part": 8, "total": 208 }
  ]
}
```

Identity can be `matched`, `mismatch` or `unknown`. Scope can be `matched`, `different` or `unknown`. An unresolved or mismatched check puts the record on hold and removes it from pair comparison. Only the reviewer can establish a match. The program computes percentages from explicit integer counts, rounded once to one decimal place. It cannot tell which count an author used.

## Follow changes

Append observations in order, oldest first, and keep the original file. For changed DOIs use a new key and preserve the old link. A digest covers normalized source fields, including the recorded version, excluding the observation date, local key and reviewer notes. It covers the supplied record only. On a revision or withdrawal, read the affected claim again. Put the returned digest in the fresh check's `forDigest` field. A previously held link stays held until reviewed again. Use the record's top-level `check` as the current note. The snapshots preserve old notes, even when stale.

`pairs` is a comparison list. Within a pair, only exactly equal claim fields group together. Review the keys, all conflicting labels, `recheck` flags and `upstreamConflicts`. Different spellings can split the same effect and identical descriptions can hide differences. Never count records or index links as independent studies. Cite the papers and relevant notices for the substantive result, and credit each index for discovery. Preserve the [upstream attribution](https://metascienceobservatory.org/sources) and terms, including Wallrich, Röseler and colleagues, FORRT Library of Replication Attempts (2026), DOI 10.17605/OSF.IO/9R62X, CC BY 4.0, when applicable.

# Checking a study’s printed numbers

Use this when an apparent difference could change the answer. For example, the abstract and Results may give different counts for the same follow-up, or a table may give percentages for people who answered an item while its header gives everyone enrolled.

**Keep the first reading.** Record which group, outcome, units, analysis population and time point the claim concerns. Check the original page, column order and notes. If the same quantity appears elsewhere, compare it before looking for outside commentary. A later Metascience Observatory observation can identify a claim to test against the original. Distinguish reproducing that observation from finding it independently. A search with no match says nothing about whether the paper was screened.

## Request a comparison

This is an optional development feature. The [table facts setting](table-facts.md) must be `dev` for both acquisition and comparison, and both calls must be eligible. Ordinary accounts, off mode and the table experiment’s trial mode do not receive the feature. An otherwise valid handle issued without study checks cannot be upgraded. Continue any remaining text pages without study_checks; if the comparison still matters, acquire the same source while eligible in dev mode, read it to the end, and use its new handle and matching hash. Refused comparisons do not consume a page. No extra tool is needed.

Read all text pages first. Use `continue_open_full_text` with the same `document_handle`. Copy `source_content_sha256` from its coverage receipt. Put the following object inside `later_inputs`, replacing the illustrative hash and block ID. Suppose the printed text says “5/8 (72%)” exactly once in that block.

```json
{
  "study_checks": {
    "source_content_sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "checks": [{
      "kind": "fraction_rate",
      "same_basis_verified": true,
      "method_verified": true,
      "refs": [
        { "block_id": "direct_000001_aaaaaaaaaaaa", "printed": "5/8" },
        { "block_id": "direct_000001_aaaaaaaaaaaa", "printed": "72" }
      ]
    }]
  }
}
```

The result would flag a disagreement and give 62.5% as the calculation. It cannot decide which printed number needs correcting. A continuation repeats one real text segment for context. The source coverage count and the audit requirement stay unchanged.

Use one to four checks with two to twelve references each. Copy the exact printed number as a string, including trailing zeros and excluding the percent sign. Give a `block_id` for text or a `table_id` and zero-based `cell` for a structured table. The optional `start` identifies the beginning of that literal in UTF-16 units from zero in the entire block or cell. Alternatively, supply `occurrence`, the one-based position in the ordered list of **exact substring** occurrences in that entire block or cell (including overlaps and substrings of longer numbers; those still fail the numeric boundary check). Supply one whenever the same characters occur more than once. If both are supplied they must select the same position. A successful result returns the resolved UTF-16 offset; a conflicting or absent occurrence is refused, never guessed. `ambiguous_numeric_occurrence_boundary` means the selected exact occurrence is not safely bounded, for example occurrence 1 of `12` in `Of 112 patients, 12 responded`. Recheck the occurrence number or exact offset; the server does not silently select occurrence 2. For a block split between pages, concatenate its segments in order with no extra separator first. For example, in a cell containing `5 (63)`, the positions are 0 and 3.

Confirm the same basis and method only after checking meaning and roles. The service verifies the literal, source and arithmetic. It cannot decide if two quantities actually belong together. Each comparison concerns a single indexed copy. Compare earlier reports separately and preserve their version details.

| Kind | References in order | Interpretation |
|---|---|---|
| `fraction_rate` | One complete fraction, percentage | The printed denominator is fixed. |
| `rate` | Count, percentage, column size | Use the column size as an upper bound. |
| `pooled_rate` | Three rate triples or three complete fraction/percentage pairs, overall and then the two groups | Counts and group bases must add to the overall numbers. The pairs fix all three denominators; never substitute smaller bases. |
| `partition_rate` | Count, percentage, counts of all remaining categories | The denominator is the sum of the selected count and its complements. |
| `repeated_count` | Two counts | The same count in two places. |
| `repeated_fraction` | Two complete fractions, or count, total, complete fraction | Compares counts only with the same positive denominator. |
| `interval` | Estimate, lower limit, upper limit | For conventional two-sided intervals expected to contain the estimate; a hyphen or en dash may separate the two exact selected limits in the same block or cell. If the dash is separated from the lower limit by whitespace but touches the upper number, it may be its sign; the check skips rather than treating it as a separator. |
| `mean_difference` | First mean, second mean, reported difference | First minus second on the original scale, with printed rounding. A mean may be followed by a complete ± spread; select the mean, not the spread. |
| `coverage` | Total, then the parts | Checks whether the category counts exhaust that total; a colon and space can introduce the explicitly selected first part followed by prose. |

For `pooled_rate`, `partition_rate` and `coverage`, set `partition_verified` to true only after confirming disjoint, exhaustive parts. A question allowing multiple responses may fail that condition. All rate checks require unweighted percentages. A dot followed by three digits can be ambiguous. Use `decimal_point_verified` only after verifying the decimal convention. For an exact decimal comma such as `37,5`, confirm the source convention with `decimal_comma_verified: true`. Never declare both conventions true in one check: `conflicting_decimal_conventions` leaves the comparison open. Never guess `1,234` as either a decimal or a thousand. A grouped number such as `1 200` may be two numbers in prose, so it is also skipped. Numbers touching letters (including Chinese and Japanese counters such as `45例`) remain unsupported; do not alter their printed text. An explicitly conflicting table convention still prevents a calculation. A dot and space between counts may instead be a split decimal. Only after confirming the exact stop in the source, set the selected count reference’s `sentence_stop_verified` to `"before"` or `"after"` according to which side touches that stop. Otherwise the check returns `unconfirmed_sentence_stop`. A possible broken three-digit group still skips, as do partial decimal tokens; the declaration is no general boundary override. Unsupported separators, partial expressions, overlapping locations and changed source versions can all lead to a skip.

## Interpret the response

The `study_checks.results` array follows request order. Completed comparisons include their literal evidence locations. `compatible` means the selected calculation agrees within the modeled precision. `rounding_boundary` records an exact half-unit. `skip` means no comparison was established. `review` identifies a disagreement to inspect. The skip detail distinguishes `literal_not_at_position` (correct the exact location), `unsupported_numeric_form` (the printed form cannot be read), `ambiguous_numeric_form` (more than one numeric reading), and `ambiguous_numeric_neighbour` (possibly part of a larger expression). Do not guess. Check each review `detail`, including the distinction between an estimate outside the displayed limits and one that stays outside after rounding.

For rates, `at_total` retains the check against the stated or reconstructed base. `possible_total` is the inclusive range of whole response bases consistent with the shown precision and any required group sums. A null range means none met those conditions. A possible smaller base does not prove that people were missing. A mismatching rate may also have `precision_note: "within_one_last_digit"`: the exact gap exceeds half a unit, but is no more than one unit of the last printed digit (for example, 2/3 printed as 66.6%). Truncation or another small reporting difference is possible; the outcome remains review, not agreement. In the final answer, explain the effect of an unresolved difference without silently replacing data or inferring misconduct. A compatible comparison cannot validate the remainder of a study.

The service makes no external request for this comparison, takes no new copy of the paper, and saves no additional review record. It uses the existing expiring handle. A changed version needs its own reading. The checks do not grant an audit receipt, change evidence scores, block finalization or establish the accuracy of the underlying observations.

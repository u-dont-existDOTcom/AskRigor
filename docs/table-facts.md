# Figures from a paper’s tables

Owner answer 516a, 12 December 2026. On an enabled paper read, AskRigor indexes the paper’s table cells. The automatic warning compares a printed percentage with its count and stated total. AskRigor performs other arithmetic only on cells chosen by the AI.

For comparisons across an abstract, the Results and tables, see [checking a study’s printed numbers](reviewed-study-checks.md). This optional development feature uses the same full-text handle.

## Reading the table

The two paper-reading tools return tables in `table_facts.tables`. Each entry has a document-bound `table_id`, the block’s `first_cell`, and `row_first_cells` alongside `rows`. Add a cell’s place in the displayed row (starting at 0) to that row’s first ID. A spanning cell counts once. If a row continues on another page, its first ID there belongs to the first cell shown on that page. Optional `spans` entries give cell ID, row span and column span. `more_table_cells` means another continuation can deliver more of the index. If the next cell cannot fit beside even the shortest available source context, the reader reports that limit and ends the index. The source receipt continues to count source segments independently.

The index reads JATS and tables within the identity-verified article in admitted HTML. It preserves rows, columns, linked footnotes and headers. Image-only tables, unsupported markup, ambiguous HTML article binding and work limits can prevent indexing. The affected table or index carries its limit. PDF and supplied plain-text copies have no cell index. IDs incorporate the acquired copy’s content hash and table location.

For the warning, the percentage must be printed with the count, or identified by a percent sign in an associated header. The total must be printed with the fraction or stated by an associated size header. An unresolved size suppresses that check. AskRigor compares integers at the printed precision. A value exactly on a rounding boundary produces no warning. A different denominator, such as respondents with available data, can explain a warning.

## Asking for a figure

Use an array in `later_inputs.table_figures` on `acquire_open_full_text` or `continue_open_full_text`. Copy the ID from this paper’s index. For example, a two-group difference uses this shape.

```json
{"table_figures":[{"kind":"risk_difference","table_id":"tbl_001_ab915d5ff6eb","groups":[{"events":{"cell":4,"value":37},"total":{"cell":5,"value":"137.0"}},{"events":{"cell":7,"value":19},"total":{"cell":8,"value":149}}]}]}
```

Give the number you read in every reference. AskRigor compares it with the number in the indexed cell as exact decimals. Use a JSON number or a decimal string of up to 2,000 characters. A string preserves digits that a JSON number parser might round. A mismatch gives a note with the cell’s ID, labels, text and the number AskRigor found. A wrong cell holding the same number passes. The quoted labels and text in the result are then the only guard.

By default the whole cell must read as one number. In a compound cell such as `37/137`, give `{"cell":4,"value":37,"token":0}` to select the first number. Supported compound forms are a fraction, a number followed by a parenthesized number with an optional percent sign, a fraction with a parenthesized percentage and a symbolic size declaration. Linked footnote marks are removed only for numeric reading. The displayed quotation keeps them. The existing number reader uses Unicode decimal digits and the table’s decimal convention. Ambiguous separators and unresolved numeric superscripts yield a note.

| Requested kind | Cells to declare | Arithmetic |
| --- | --- | --- |
| `group_size_sum`, `partition_sum` | Two to eleven `parts` and a `total` | Sum and difference from the stated total |
| `one_group_proportion` | One group with `events` and `total` | Proportion with Wilson interval and an additional Clopper–Pearson interval at zero or all events |
| `risk_difference` | Two groups in comparison order | First proportion minus second, Newcombe method 10 interval |
| `risk_ratio` | Two groups | First proportion divided by second, Katz or Koopman interval |
| `odds_ratio` | Two groups | First odds divided by second, Woolf or exact conditional interval |
| `ordered_score_statistic` | Three or four groups, each with a `score`, in increasing score order | Cochran–Armitage z and two-sided p, or an exact conditional p for sparse expected counts |
| `direction_changes` | Three or four groups, each with a `score`, in increasing score order | Direction reversals between successive proportions, ignoring ties |
| `difference_of_risk_differences` | Four groups, first pair followed by second pair | First difference minus second difference, MOVER interval |
| `ratio_of_risk_ratios`, `ratio_of_odds_ratios` | Four groups in the same pair order | First ratio divided by second ratio, log-scale interval and two-sided p |

Intervals are two-sided 95%. Statistical routines and their references are in `packages/sources/src/publisher-table-statistics.ts`. Sparse and boundary cases use that draft’s method limits. The result quotes each cell with its role, numeric value, row, column and available labels. A label is empty when the paper supplies none. A refusal is a note for that request. Scientific interpretation, including whether a comparison makes sense, stays with the reading AI.

### Method references

| Calculation | Published method |
| --- | --- |
| Proportion | Wilson (1927), JASA 22, 209–212. Clopper and Pearson (1934), Biometrika 26, 404–413. |
| Difference between proportions | Newcombe (1998), Statistics in Medicine 17, 873–890, method 10. |
| Ratio of proportions | Katz et al. (1978), Biometrics 34, 469–474. Koopman (1984), Biometrics 40, 513–517. |
| Odds ratio | Woolf (1955), Annals of Human Genetics 19, 251–253. Cornfield (1956), Proceedings of the Third Berkeley Symposium 4, 135–148. |
| Ordered trend | Cochran (1954), Biometrics 10, 417–451. Armitage (1955), Biometrics 11, 375–386. |
| Comparisons of differences and ratios | Zou and Donner (2008), Statistics in Medicine 27, 1693–1702. Altman and Bland (2003), BMJ 326, 219. |

## Bounds and retention

A call accepts one to four requests. Each names at most twelve cell references in one table. Table IDs are at most 64 characters. Kinds and role names come from the fixed choices above. Indexed cell IDs run from 0 through 19,999. Larger IDs yield a missing-cell note. An explicit token is numbered from 0 through 99. Counts run through one billion. Scores have at most 15 digits and 15 decimal places, with magnitude at most one billion. If space runs short, long quotations in mismatch notes end with an ellipsis. Oversized figures can receive a note when the reading page has insufficient space.

The index shares the paper’s 2.5 million work steps across tables. Each requested figure has its own allowance. Exact odds and trend routines retain their own stopping limits. The index permits up to 300 tables, 20,000 cells per table and 200,000 per document. The grid limits are 5,000 rows, 500 columns and spans of 1,000. A cell at the index’s 2,000-character clipping boundary cannot supply an operand. Automatic warnings are bounded to 2,000 per table and 20,000 per paper.

The switch accepts `off` (default), `trial` and `dev`. Mode `on` acts as off. Acquisition checks the caller’s account. Continuation uses an enabled handle while the switch is enabled. Table data shares the existing one-hour in-memory document handle. A request after source exhaustion repeats one real source segment for compatibility with reading clients. Its coverage count and exhausted status stay the same. The paper-reading tools send the index and figure results to the calling client. Figure requests perform no provider or model call.

The recorded public replay list is in `scripts/table-facts-replay-papers.json`. Replaying those papers requires a Europe PMC fetch. The script’s synthetic mode measures the invented papers offline.

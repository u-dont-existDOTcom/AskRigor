# Table facts when a paper is read (W48, build 1)

When the switch is on for a caller, `acquire_open_full_text` and `continue_open_full_text` add a runtime-only field,
`table_facts` (version `table_facts/1`), beside the source text. It lists every table found in the paper's markup, each
with one status, and the arithmetic facts its cells allow, each tied to the cells it used. It is arithmetic on what the
table prints: it never says whether a result is important, real or significant, and it never replaces reading the paper.

The published tool list is unchanged (`tests/fixtures/frozen-tool-lists`): the field is added by the runtime output
schemas only. The final check is unchanged. Nothing new is stored.

Plan and checklist: `docs/superpowers/plans/2026-12-10-table-facts-build-1.md`.

## The switch

`ASKRIGOR_TABLE_FACTS` in `runtime.env`, read by `tableFactsModeFromEnv()` (`apps/research-mcp/src/config.ts`):

- `off`: the default. Unset, empty or any value not listed here is off.
- `trial`: a dev account (`ASKRIGOR_DEV_ACCOUNT_KEYS`) while its test window has `tableFacts` on
  (`manage_research_access` action `set_research_trial`, `later_inputs.researchTrial.tableFacts`). The window lives in
  the process's memory.
- `dev`: every dev account.
- `on` acts as off in this build. Turning the facts on for every account is a later decision.

The decision is made once, at acquisition, from the caller's account (`callAccountKey`, `isDevAccount`) and
`switchHolds`. When it does not hold, the table parser is never called and the result is byte for byte today's.
Continuation adds facts only for a handle acquired with them, and only while the switch is not `off`; nothing else about
continuation changes (no new account check).

**State.** The facts of a document are planned once, at acquisition, into pages. The pages still to deliver live in the
document handle's memory (each page kept as the JSON text it was checked as) and expire with the handle. Nothing is
written to a database, a file or a log.

**Rollback.** Set `ASKRIGOR_TABLE_FACTS=off`, or remove it, and recreate `research-mcp`. Nothing needs undoing: no
migration, no stored data, no tool-list change. Recreating the service also drops every handle held in memory.

A parsing or arithmetic failure is reported on the affected table or document. Its source text is still delivered.

## Where tables come from

- **JATS XML** (Europe PMC, PMC): `packages/sources/src/publisher-table-index.ts`, before the text is flattened. Body,
  back matter, appendices, `floats-group`, `table-wrap-group`, `alternatives` and nested tables are each found once.
  Image-only wrappers are `unavailable`; OASIS (CALS) tables and malformed or overlapping spans are refused with
  `unsupported_table_structure`.
- **HTML** admitted by the candidate route (`candidate-full-text.ts`): parsed with parse5 7.3.0 (pinned exactly in
  `packages/sources/package.json`), the parser the HTML standard's tree construction describes, so a table's rows,
  spans and nesting are read as a browser would read them. The candidate route keeps the admitted page's markup only
  when the switch holds (`keepHtmlMarkup`); otherwise its runtime object is the same as before.
- **PDF text, supplied text and plain text** have no table markup: their field says `markup_unavailable`.

**Binding an HTML table to the article.** A table belongs to the admitted article only when markup places it inside the
admitted article's element (2.2). Every table the page holds is still found and listed; those that do not belong are
refused with `article_table_binding_unestablished`:

- the admitted article's element is the one outermost `article` whose own markup passes the identity check. Nested
  articles supply neither identity evidence nor tables to the enclosing paper. Their tables get
  `outside_admitted_article` when the enclosing paper is identified. The check uses the
  same `extractHtmlText` and `verifyArticleIdentity` functions via `htmlFragmentIdentifiesArticle`. This holds when the page
  has one `article` element too: a table outside it (an `aside`, a `div` or a `section` beside it) is refused (detail
  `outside_admitted_article`);
- when markup shows no admitted article, every table is refused: the page has no `article` element (detail
  `no_article_element`), its `article` elements all fail the identity check (detail `article_element_not_identified`),
  or more than one passes it (detail `several_articles_in_page`). Whether such a page should instead be bound some
  other way is an open question for the owner (below);
- the admitted text was one embedded block of the page (candidate extraction `embedded_block`): every table is refused
  (detail `admitted_text_is_an_embedded_block`);
- a table inside a region the text extractor leaves out (`script`, `style`, `template`, `noscript`, `nav`, `footer`, or
  an element marked `hidden`, `aria-hidden="true"` or `display:none`) is refused (detail `outside_admitted_text`).

The reader indexes cells, spans, header cells and footnote links (JATS `xref` to a table `fn`, HTML `a href="#id"` to
an element of the page). Each table gets a stable locator and ID `tbl_NNN_<first 12 hex of sha256>`. Its metadata includes
the section path and any notes, label or caption (HTML `caption` or enclosing `figcaption`). Captions and cells quote the paper. A table is
anchored to its source block: the table block with exactly its text, or else the one block that holds that text (for
HTML, its caption); when no block or several blocks hold it, it has no anchor.

## Reading numbers

`publisher-table-numbers.ts`. Digits of any script are read. The decimal mark is decided per table from its own cells;
a separator followed by anything other than exactly three digits fixes it as the decimal mark for the whole table.
With no deciding token, a token such as `1,234` or `1.234` is refused with `ambiguous_numeric_token`, and so is a header
size written with such a token. A digit in a superscript or reference without a note link makes a sized header
ambiguous. Markup line breaks separate numeric tokens. An invisible Unicode format character (a direction
mark, a zero-width space) beside a number is ignored for numeric reading; one that stands between two digits stays a
boundary, so two numbers are never joined into one. The cell quotation retains them. The document's language attribute is not used.

**Which headers head a cell** (`publisher-table-index.ts`, `associateHeaders`, for JATS and HTML alike): a `headers`
attribute's IDs when the cell has one; otherwise the column headers above it and the row headers to its left, scanned as
the HTML standard's algorithm for assigning header cells scans: a block of header cells that the scan has passed, once a
data cell follows it, hides every header further on with the same position and width. So a header row repeated above
each row group (each `tbody`) heads that group only.

**Roles** come only from this closed list of symbols: `x/n`; `x (p%)`; `x (p)` under a header holding a percent sign;
`N = k` or `n = k` in a header; sibling columns headed exactly `n` and `N`. Anything else is
`statistical_role_unestablished`, returned with the cell's form; a blank cell, a dash and words are returned so too
(`cell_form` `blank`, `dash`, `text`), each at its own position.

**Group sizes.** A header holding `N = k` gives size k to every cell it heads (3.2). When two headers along the same
axis both give a cell a size, the nearer one gives it only when the farther one is a spanning parent whose columns (or
rows) each carry a sized child header below (or to the right of) it: the spanning total of 4.1. Otherwise the cell is
refused, with `conflicting_denominators` when the sizes differ and `ambiguous_cell_association` when they agree (detail
`several_size_headers`). A sized subheading row inside a group's column, for example, is refused, not read as replacing
the group's size.

**Which axis holds the groups.** The axis whose headers give sizes; when headers on both axes give sizes, no comparison
is made (`comparison_unestablished`, detail `group_axis_unestablished`). With sizes in no header: sibling `n` and `N`
columns make the columns groups; otherwise the count cells decide it (in practice `x/n` cells, the only form that
carries its own total). When two or more sit in one row the columns are the groups, when two or more sit in one column
the rows are, and when both happen no comparison is made. This rule is not in the task's text, which only says groups
are the columns (or rows) with a group size; it is an open question for the owner (below).

**Groups, order and subgroups** come only from structure, in both orientations:

- groups: the columns (or rows) under group headers; ordered levels only when the headers are numbers or
  non-overlapping ranges in strictly rising or falling order;
- subgroups (3.3): two spanning headers (spanning columns when groups are columns, spanning rows when groups are rows)
  whose child group headers are identical once their `N = k` parts are removed; or, with groups as columns, two row
  groups (separate `tbody`) with identical row labels; or, with groups as rows, two row groups whose group rows are
  identical once their `N = k` parts are removed. More than two such subgroups give no comparison
  (`comparison_unestablished`, detail `more_than_two_subgroups`). A `colgroup` element is not read;
- partitions (4.1): with groups as columns, rows in their own `tbody` or under one spanning row label; with groups as
  rows, columns under one spanning column header that heads counts.

**Assumptions.** Every fact lists the assumptions it needs, each `established`, `not_established` or `contradicted`:
independent groups; one count per person; a yes-or-no outcome; the same follow-up in each group; disjoint subgroups;
ordered levels of one exposure; rows that are separate categories of one variable. Markup establishes almost none of
them, so in this build most are `not_established`. That is expected.

**Known misreadings.** These forms pass the symbol checks. Reading the paper is necessary to tell what the cells mean.

- an `n` that means something else (a number of samples, eyes or doses)
- a date such as `3/12` read as 3 of 12
- counts of eyes or episodes rather than people
- a Total column compared with one of its own groups
- a mean and standard deviation under an `n (%)` header read as a count and a percentage
- subgroup sizes in row headers used as the sizes of the comparison groups
- a plain space before exactly three digits read as a thousands mark. For example, `12/50 100` is read as 12 of 50,100
- percentages taken over the people with data, which show as a mismatch in `percentage_check` that is no error
- "Group 1, 2, 3" read as ordered levels
- a placebo column with no number left out of an order
- visits of the same people read as independent groups
- a baseline table getting comparisons nobody needs

## The facts

`publisher-table-facts.ts` and `publisher-table-statistics.ts`. Exact whole numbers or exact fractions wherever possible
(BigInt), stable floating point for distributions. Every interval is two-sided 95%, z = 1.959963984540054. No
pseudo-count (0.5 or any other) is ever added. A value that is not a finite number is typed:
`{"kind":"infinite","sign":1}` or `{"kind":"undefined"}`, never NaN or Infinity.

| Metric | Method (`method` value) | Reference |
| --- | --- | --- |
| `percentage_check` | exact fraction against the printed percentage (`exact_fraction`) | |
| `group_size_sum`, `partition_sum` | exact sums (`exact_fraction`) | |
| `one_group_proportion` | Wilson (`wilson_1927`); Clopper-Pearson (`clopper_pearson_1934`), closed form at 0 and n | Wilson 1927, JASA 22:209-212; Clopper and Pearson 1934, Biometrika 26:404-413 |
| `risk_difference` | Newcombe method 10 (`newcombe_1998_method_10`) | Newcombe 1998, Stat Med 17:873-890 |
| `risk_ratio` | Katz log (`katz_1978`); Koopman score (`koopman_1984`) | Katz et al. 1978, Biometrics 34:469-474; Koopman 1984, Biometrics 40:513-517 |
| `odds_ratio` | Woolf (`woolf_1955`); exact conditional (`exact_conditional_cornfield_1956`) | Woolf 1955, Ann Hum Genet 19:251-253; Cornfield 1956, Proc. Third Berkeley Symp. 4:135-148 |
| `ordered_score_statistic` | Cochran-Armitage (`cochran_armitage_1954_1955`); exact conditional (`exact_conditional_cochran_armitage`) | Cochran 1954, Biometrics 10:417-451; Armitage 1955, Biometrics 11:375-386 |
| `direction_changes` | integer cross-multiplication (`integer_cross_multiplication`) | |
| `difference_of_risk_differences`, `ratio_of_risk_ratios`, `ratio_of_odds_ratios` | MOVER (`mover_zou_donner_2008`); Altman-Bland (`altman_bland_2003`) | Zou and Donner 2008, Stat Med 27:1693-1702; Altman and Bland 2003, BMJ 326:219 |

The Wilson and Newcombe lines are copies of `apps/research-mcp/src/difference-range.ts` (the sources package cannot
import from the app); `tests/table-facts-statistics.test.ts` checks both give the same results.

**Checked outside the code.** The expected values in the tests were checked outside the implementation, with SciPy
(`scipy.stats.contingency.odds_ratio(kind="conditional")`) and statsmodels (`proportion_confint` with `wilson` and
`beta`, `confint_proportions_2indep` with `score`, `ratio`, no correction): for example Koopman for 0/17 against 7/19 is 0 to 0.5283575, and the exact conditional
odds ratio for the same table 0 to 0.6189905.

Each fact carries its metric, method, inputs (the cells, with their roles), operands, value, interval and level, and its
assumptions. No fact uses a verdict word: the score test across ordered levels is named `ordered_score_statistic`, its
exact version `exact_conditional_cochran_armitage`, so that no metric or method name carries "trend", which the task
lists among verdict words.

When the calculated percentage falls outside the rounding interval of the printed percentage, each pairwise effect,
ordered score, direction-change count and interaction that uses the cell carries `percentage_mismatch_checks`.
This array contains the `fact_id` of each disagreeing input cell's `percentage_check`. Values on either rounding
boundary count as `edge`. The field is absent when none of the effect's inputs has an `outside` check.

**Reason codes** (`TABLE_FACT_REASONS`): `ambiguous_numeric_token`, `ambiguous_cell_association`,
`article_table_binding_unestablished`, `statistical_role_unestablished`, `denominator_unavailable`,
`conflicting_denominators`, `units_incompatible`, `partition_unestablished`, `ordered_axis_unestablished`,
`comparison_unestablished`, `group_limit`, `dependent_observations`, `invalid_count`, `boundary_counts`,
`sparse_cells`, `undefined_ratio`, `unsupported_table_structure`, `markup_unavailable`, `computation_limit`,
`output_budget`.

**Table statuses:** `facts_computed`, `no_fact_allowed`, `refused`, `unavailable`, `limit_reached`, `failed`. Every
table found has exactly one, and the counts add up to `tables_found`. The document's own status is `incomplete` when a
table is `limit_reached` or `failed`, a calculation reaches its limit, the binding check reaches its article limit,
or table enumeration stops early.

These names stay out of the final check's report vocabulary (`apps/research-mcp/src/check-report-vocabulary.ts`): the
runtime-only `table_facts` field and the table facts sources are not reports, and adding their words (such as `text`,
`range`, `blank`, `dash`) would change what a stopped report masks. `scripts/generate-check-report-vocabulary.mts`
leaves them out, so the generated vocabulary is the same as before this build.

## Delivery

`apps/research-mcp/src/actions/table-facts-delivery.ts`. The whole delivery is planned at acquisition, page by page,
inside the existing 34,000-byte page budget: every byte the field adds is counted with the source text, so a page with
facts holds fewer source segments. The source text, its hashes, the coverage receipt and what `exhausted` means do not
change.

- The first page carries a table index with order, status and counts, plus label, page and output-budget flag when
  available. Its serialized array takes at most 2,000 bytes. `index_more` counts the other tables.
- For a table with zero computed facts, the entry in `tables` contains `table_id`, `status`, the `refusals` count
  and, where available, `label`, `reason` and `detail`. Refusal records travel in the page's separate `refusals`
  array and identify the table by `table_id`. The planner budgets this compact entry directly. A table with any
  computed fact keeps its full entry and cells. If that entry is larger than every eligible page's room, the planner
  tries it with `cells: []` and `cells_omitted: "output_budget"`. Only this fallback counts as omitted cells.
- A table's entries are due on the page that completes its source block; a table with no such block (an HTML table
  with no caption, whose text is not a block) is due on the last source page (5.3). Earlier entries can move to later
  source pages.
- The room a table's entries have is the most that any page from its due page on leaves beside that page's own
  segments; a page's room is never cut by a long segment elsewhere in the document.
- `delivery` counts tables, facts and refusals delivered and remaining, apart from the source text's counts.
- No page is added after the last source page: the source text's pages and what `exhausted` means stay as they are
  (5.4). The last page reserves up to 2,000 incremental JSON bytes for `undelivered` and `undelivered_more`
  together. The list names tables with entries left or cells omitted. The remainder counts other affected tables,
  missing table entries, facts and refusals. If even the remainder cannot fit beside the source segment,
  only the running delivery totals are shown. With many tables at the end of a paper (or in a
  `floats-group`, or HTML tables with no caption) this can be most of the facts: six 10-row tables of three groups at
  the end of a short text deliver only part of their 900 facts in the tests. How to deliver them is an open question for the owner
  (below).
- A table whose facts fail the page schema (a value that is not a finite number, for example) is `failed` alone, with
  detail `processing_error`; the other tables are still delivered.

## Limits

A computation limit on even one cell or metric makes the document `incomplete`. A table can still report
`facts_computed` for the facts it produced. Its refusals identify the calculations that reached a limit.

| Limit | Value | Past it |
| --- | --- | --- |
| Work per paper | 2,500,000 steps shared across tables | A known table that runs out of work is `limit_reached` with `computation_limit` and detail `document_work`. Completed facts survive. If enumeration stops first, the document reports `incomplete` and `computation_limit`. On the invented two-group table under a sized spanning header, 100 rows use 51,534 steps, 200 use 101,643 and 1,000 use 464,385. The 1,000-row table reaches the 2,000-fact limit. A table whose every row is its own sized group with one count column (a list of sites) still uses work that grows with the square of its rows: 200 rows use 14% of the allowance, 400 rows 46% and 600 rows 95%. From about 640 such rows the table uses the whole allowance before its first fact and gives none. |
| HTML input length / nesting for the table reader | 1,048,576 UTF-16 code units / 128 open elements | The size check and one tokenizer pass precede tree construction. Unmatched or omitted end tags can make the nesting count conservative. The parser also checks its actual open-element stack. A refusal here leaves the source available and the inventory incomplete. |
| HTML article elements per page, including nested articles | 32 | All tables are refused with `article_table_binding_unestablished` and detail `article_binding_limit`. The document is incomplete. The count is checked before reading any article for identity. Within the limit, only outermost articles are candidates. |
| Tables per document | 300 | counted in `tables_beyond_limit` and as `limit_reached` |
| Cells per table / per document | 20,000 / 200,000 | `limit_reached` (`computation_limit`) |
| Rows / columns per table | 5,000 / 500 | `limit_reached` (`computation_limit`) |
| Row or column span | 1,000 | `unsupported_table_structure` |
| Cell text / caption length in UTF-16 code units | 2,000 / 4,000 | cut |
| Notes per table | 100 | cut |
| Facts per table / per document | 2,000 / 20,000 | Filling the last slot stops further calculation for that table. Its status is `limit_reached` with detail `facts_per_table` or `facts_per_document`. |
| A count or group size | 1,000,000,000 | `computation_limit` (detail `magnitude_limit`) |
| A level's score for the ordered score statistic | 15 significant digits, 15 decimals, at most 1,000,000,000 | `computation_limit` (detail `magnitude_limit`) |
| Exact conditional score work | 2,000,000 units | `computation_limit`; never falls back to the approximate test |
| Exact conditional odds-ratio support | 1,000,000 values | `computation_limit` |
| Exact score p written as a fraction | denominator of at most 64 digits | the fraction is left out, the decimal stays |
| First-page index array | 2,000 serialized UTF-8 bytes | `index_more` |
| Last-page undelivered report | 2,000 incremental UTF-8 bytes, or the remaining room if smaller | `undelivered_more` summarizes the remainder when it fits. |

The counter covers markup traversal, grid slots, header lookups by row and column, numeric tokens, statistics and
source-block anchoring. One visited item or loop iteration normally costs one step. String scans and exact arithmetic
also debit work by length or estimated integer width. Library parsing, primitive string and math operations, and
serialization run synchronously. The step allowance sets a deterministic stopping point for the instrumented work.

`tests/table-facts-limits.test.ts` pins the production settings and exercises structural boundaries with small grids.
`tests/table-facts-work.test.ts`, `tests/table-facts-anchors.test.ts` and the statistics, HTML, delivery and table fixture
tests exercise the work, numeric, binding and output limits.

## Replay and time

`scripts/table-facts-replay.mts` (not part of `npm run verify` or CI):

- `--select` applies the committed rule in `scripts/table-facts-replay-papers.json` through Europe PMC's free search and
  writes the PMC numbers into that file. It checks the markup for tables before computing any facts. A failed request
  or an unfinished search leaves the list unselected. Commit the selected list before the replay.
- with no flag it replays the committed list: each paper fetched once (free, no key, at most one request a second) and
  read twice from the same bytes through the real acquire and continue chain, facts off and on.
- `--synthetic [--pairs 30]` runs the same measurement on invented papers with no network. Its times are times on
  invented papers on one machine, never production times.

It prints only PMC numbers, counts, reason codes, bytes, pages and times. A table "has a role established" when it has a
fact, or a refusal that is only given after a symbol established a cell's role.
The offline full-text fetch allows 90 seconds and up to two further attempts after a transient failure. Requests,
including HTTP retries, start at least a second apart. Once a paper has been fetched, both timed readings use those
bytes alone. The one-in-four coverage calculation counts tables with a whole-number token in a data cell and reports
how many of those same tables produced a fact. The token count cannot establish what a number measures.

## Open questions for the owner

1. **Facts still due when the text ends.** No page follows the last source page, so those entries are counted and
   listed as `output_budget`. Options: (a) facts-only continuation pages after the text, with their own cursor, which
   changes what clients expect once `exhausted` is true; (b) placing such entries on earlier pages that have room, which
   departs from 5.3's "on the page holding the table's source block"; (c) keep this build's `output_budget`.
   In the review fixture, facts averaged about 735 bytes each. One 10-row, three-group table generated about 110 KB of
   facts. Six such tables followed by 40 paragraphs took 4 pages with facts off and 25 with facts on. Should a more
   compact fact representation be considered as part of this decision?
2. **HTML pages that show no admitted article.** Every table is refused today (`no_article_element`,
   `article_element_not_identified`, or `several_articles_in_page`). Options: keep refusing; bind to `main` when the page has one; bind the whole page
   when it holds no other region.
3. **The group axis from `x/n` cells alone.** Is the rule above (cells sharing a row make the columns groups, cells
   sharing a column make the rows groups, both give no comparison) acceptable, or should tables with no sized header get
   no comparisons at all? For example, a table with Death (5/100 and 8/100) and Stroke (3/100 and 6/100) has
   count cells along both axes. It gets single-group facts but no group comparisons (`group_axis_unestablished`).
4. **Which headers apply across row groups?** The header-block scan applies to both HTML and JATS. With overall sizes
   137 and 149 in the `thead`, and sizes 67 and 74 in the first header row of the first `tbody`, the adjacent rows
   form one header block. The first group receives `conflicting_denominators` (detail `several_size_headers`). The next
   `tbody` has the same structure, but its own sizes 70 and 75 apply after the intervening data rows. Its counts produce
   facts, and the two groups yield no interaction. Should this scan apply across the `thead`/`tbody` boundary?

## Tests

`tests/table-facts.test.ts` (fixtures A to H, JATS and HTML, groups as columns and as rows),
`tests/table-facts-statistics.test.ts`, `tests/table-facts-html.test.ts` (HTML binding and the candidate route),
`tests/table-facts-delivery.test.ts` (pages, budget and undelivered counts through the real executor),
`tests/table-facts-tool-chain.test.ts` (fixture I, the real tool chain, with the method audit and the final check).
Every table and number in them is invented and built by code (`tests/helpers/table-facts-fixtures.ts`).

# Table facts when a paper is read (W48, build 1)

When the switch is on for a caller, `acquire_open_full_text` and `continue_open_full_text` add a runtime-only field,
`table_facts` (version `table_facts/1`), beside the source text. It lists every table found in the paper's markup, each
with one status, and the arithmetic facts its cells allow, each tied to the cells it used. It is arithmetic on what the
table prints: it never says whether a result is important, real or significant, and it never replaces reading the paper.

The published tool list is unchanged (`tests/fixtures/frozen-tool-lists`): the field is added by the runtime output
schemas only. The final check is unchanged. Nothing new is stored.

Plan and checklist: `superpowers/plans/2026-12-10-table-facts-build-1.md`.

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

A parsing or arithmetic failure never costs the paper: the field says `failed` with its reason and the source text is
delivered as it is today.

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

**Binding an HTML table to the article.** A table belongs to the admitted article only when markup places it there:

- the page was admitted whole and holds at most one `article` element: the whole page;
- the page holds two or more `article` elements: the one whose own markup alone passes today's identity check (the same
  `extractHtmlText` and `verifyArticleIdentity` check, `htmlFragmentIdentifiesArticle`), when exactly one does. A table
  outside it is refused with `article_table_binding_unestablished` (detail `outside_admitted_article`); when none or
  several pass, every table is refused (detail `several_articles_in_page`);
- the admitted text was one embedded block of the page (candidate extraction `embedded_block`): every table is refused
  (detail `admitted_text_is_an_embedded_block`);
- a table inside a region the text extractor leaves out (`script`, `style`, `template`, `noscript`, `nav`, `footer`, or
  an element marked `hidden`, `aria-hidden="true"` or `display:none`) is refused (detail `outside_admitted_text`).

Each table keeps its cells, spans, header cells, footnote links (JATS `xref` to a table `fn`; HTML `a href="#id"` to an
element of the page), label, caption (HTML: `caption`, or the enclosing `figcaption`), notes, section path and a stable
locator, and gets the ID `tbl_NNN_<first 12 hex of sha256>`. Captions and cells are quotations of the paper. A table is
anchored to its source block: the table block with exactly its text, or else the one block that holds that text (for
HTML, its caption); when no block or several blocks hold it, it has no anchor.

## Reading numbers

`publisher-table-numbers.ts`. Digits of any script are read. The decimal mark is decided per table from its own cells;
a separator followed by anything other than exactly three digits fixes it as the decimal mark for the whole table.
With no deciding token, a token such as `1,234` or `1.234` is refused with `ambiguous_numeric_token`, and so is a header
size written with such a token. The document's language attribute is not used.

**Roles** come only from this closed list of symbols: `x/n`; `x (p%)`; `x (p)` under a header holding a percent sign;
`N = k` or `n = k` in a header; sibling columns headed exactly `n` and `N`. Anything else is
`statistical_role_unestablished`. **Groups, order and subgroups** come only from structure (columns under group headers;
ordered levels only when the headers are numbers or non-overlapping ranges in strictly rising or falling order;
subgroups only from identical child headers or identical row labels in separate row groups).

**Assumptions.** Every fact lists the assumptions it needs, each `established`, `not_established` or `contradicted`:
independent groups; one count per person; a yes-or-no outcome; the same follow-up in each group; disjoint subgroups;
ordered levels of one exposure; rows that are separate categories of one variable. Markup establishes almost none of
them, so in this build most are `not_established`. That is expected.

**Known misfires.** These pass every symbol check and can still be wrong; the assumption list is how the AI, and later
the wording check, sees them:

- an `n` that means something else (a number of samples, eyes or doses);
- a date such as `3/12` read as 3 of 12;
- counts of eyes or episodes rather than people;
- percentages taken over the people with data, which show as a mismatch in `percentage_check` that is no error;
- "Group 1, 2, 3" read as ordered levels;
- a placebo column with no number left out of an order;
- visits of the same people read as independent groups;
- a baseline table getting comparisons nobody needs.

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
| `trend_test` | Cochran-Armitage (`cochran_armitage_1954_1955`); exact conditional trend (`exact_conditional_trend`) | Cochran 1954, Biometrics 10:417-451; Armitage 1955, Biometrics 11:375-386 |
| `direction_changes` | integer cross-multiplication (`integer_cross_multiplication`) | |
| `difference_of_risk_differences`, `ratio_of_risk_ratios`, `ratio_of_odds_ratios` | MOVER (`mover_zou_donner_2008`); Altman-Bland (`altman_bland_2003`) | Zou and Donner 2008, Stat Med 27:1693-1702; Altman and Bland 2003, BMJ 326:219 |

The Wilson and Newcombe lines are copies of `apps/research-mcp/src/difference-range.ts` (the sources package cannot
import from the app); `tests/table-facts-statistics.test.ts` checks both give the same results.

**Checked outside the code.** The expected values in the tests were checked outside the implementation, with SciPy
(`scipy.stats.contingency.odds_ratio(kind="conditional")`) and statsmodels (`proportion_confint` with `wilson` and
`beta`, `confint_proportions_2indep` with `score`, `ratio`, no correction): for example Koopman for 0/17 against 7/19 is 0 to 0.5283575, and the exact conditional
odds ratio for the same table 0 to 0.6189905.

Each fact carries its metric, method, inputs (the cells, with their roles), operands, value, interval and level, and its
assumptions. No fact uses a verdict word.

**Reason codes** (`TABLE_FACT_REASONS`): `ambiguous_numeric_token`, `ambiguous_cell_association`,
`article_table_binding_unestablished`, `statistical_role_unestablished`, `denominator_unavailable`,
`conflicting_denominators`, `units_incompatible`, `partition_unestablished`, `ordered_axis_unestablished`,
`comparison_unestablished`, `group_limit`, `dependent_observations`, `invalid_count`, `boundary_counts`,
`sparse_cells`, `undefined_ratio`, `unsupported_table_structure`, `markup_unavailable`, `computation_limit`,
`output_budget`.

**Table statuses:** `facts_computed`, `no_fact_allowed`, `refused`, `unavailable`, `limit_reached`, `failed`. Every
table found has exactly one, and the counts add up to `tables_found`.

## Delivery

`apps/research-mcp/src/actions/table-facts-delivery.ts`. The whole delivery is planned at acquisition, page by page,
inside the existing 34,000-byte page budget: every byte the field adds is counted with the source text, so a page with
facts holds fewer source segments. The source text, its hashes, the coverage receipt and what `exhausted` means do not
change.

- The first page carries an index of every table (ID, order, label, status, counts, page) of at most 2,000 bytes, then
  `index_more` ("and k more").
- A table's entries are due on the page that completes its source block (with no block: the last page); what does not
  fit moves to later pages.
- `delivery` counts tables, facts and refusals delivered and remaining, apart from the source text's counts.
- What can never fit a page is listed under `undelivered` with reason `output_budget`, and counted.

## Limits

| Limit | Value | Past it |
| --- | --- | --- |
| Tables per document | 300 | counted in `tables_beyond_limit` and as `limit_reached` |
| Cells per table / per document | 20,000 / 200,000 | `limit_reached` (`computation_limit`) |
| Rows / columns per table | 5,000 / 500 | `limit_reached` (`computation_limit`) |
| Row or column span | 1,000 | `unsupported_table_structure` |
| Cell text / caption characters | 2,000 / 4,000 | cut |
| Notes per table | 100 | cut |
| Facts per table / per document | 2,000 / 20,000 | `limit_reached`, counted |
| A count or group size | 1,000,000,000 | `computation_limit` (detail `magnitude_limit`) |
| Exact conditional trend work | 2,000,000 units | `computation_limit`; never falls back to the approximate test |
| Exact conditional odds-ratio support | 1,000,000 values | `computation_limit` |
| Exact trend p written as a fraction | denominator of at most 64 digits | the fraction is left out, the decimal stays |
| First-page index | 2,000 bytes | `index_more` |

Tests in `tests/table-facts.test.ts` ("limits hold on hostile input") show they hold on hostile input in bounded time.

## Replay and time

`scripts/table-facts-replay.mts` (not part of `npm run verify` or CI):

- `--select` applies the committed rule in `scripts/table-facts-replay-papers.json` through Europe PMC's free search and
  writes the PMC numbers into that file; commit the list before any replay.
- with no flag it replays the committed list: each paper fetched once (free, no key, at most one request a second) and
  read twice from the same bytes through the real acquire and continue chain, facts off and on.
- `--synthetic [--pairs 30]` runs the same measurement on invented papers with no network. Its times are times on
  invented papers on one machine, never production times.

It prints only PMC numbers, counts, reason codes, bytes, pages and times. A table "has a role established" when it has a
fact, or a refusal that is only given after a symbol established a cell's role.

## Tests

`tests/table-facts.test.ts` (fixtures A to H, JATS and HTML), `tests/table-facts-statistics.test.ts`,
`tests/table-facts-html.test.ts` (HTML binding and the candidate route), `tests/table-facts-tool-chain.test.ts`
(fixture I, the real tool chain). Every table and number in them is invented and built by code
(`tests/helpers/table-facts-fixtures.ts`).

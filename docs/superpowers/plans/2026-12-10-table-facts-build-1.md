# W48 table facts when a paper is read (build 1)

## Current build round, 12 December 2026

Owner answer 516a replaces the automatic arithmetic in the original build below. Keep table discovery, document binding, numeric reading and statistical methods. Deliver only a disagreement outside a printed percentage’s rounding band automatically. Expose a compact cell index. Accept declared cell roles in the two reading tools’ later inputs. Give each requested figure or refusal separately. Keep the cell index with the expiring document handle so a request can follow the last source page.

Test the behavior on JATS and admitted HTML, including unrelated baseline groups, study lists, other fields and writing systems. Compare complete serialized reading results with the pre-draft and draft-head fixtures. Exercise the full tool chain, bound each call, and check the frozen catalogs. Run the affected tests and the full deterministic gate offline. Claude reviews the working-tree diff. Protocol wording and dependency alignment have their own review.

## Original build, 10 December 2026

1. Branch from main at 578cc6fd. Keep the checklist of points 1 to 9 beside the work; no pull request is opened from this
   build, so the checklist lives in the build's report.
2. Find every table in the JATS markup before it is flattened (`packages/sources/src/publisher-table-index.ts`): body,
   back matter, appendices, floats-group, table-wrap-group, alternatives and nested tables, each with one status.
   Image-only wrappers are unavailable; OASIS (CALS) tables and malformed or overlapping spans are refused with
   `unsupported_table_structure`. Keep cells, spans, headers, footnote links, labels, captions, notes and a stable
   locator. Find HTML tables of the page the candidate route admitted with parse5 7.3.0 (pinned exactly), and bind
   each to the admitted article only when markup places it inside the admitted article's element: the one `article`
   element whose own markup passes today's identity check. Tables in regions the text extractor leaves out, in an
   embedded-block admission, outside the admitted article, or in a page whose markup shows no admitted article are
   refused with `article_table_binding_unestablished`. PDF and supplied copies get `markup_unavailable`.
3. Read numbers in any script with the table's own decimal mark decided from its cells
   (`publisher-table-numbers.ts`); refuse undecidable tokens with `ambiguous_numeric_token`. Establish roles only from
   the closed list of symbols (x/n; x (p%); x (p) under a percent header; N = k and n = k in headers; sibling columns
   headed exactly n and N), groups and subgroups only from structure (groups as columns and as rows), and list every
   assumption as not established.
   Known misfires, which the assumption list is there to show: "n" meaning something else; a date such as 3/12 read as
   3 of 12; counts of eyes or episodes rather than people; percentages taken over the people with data, which show as a
   mismatch that is no error; "Group 1, 2, 3" read as ordered levels; a placebo column with no number left out of an
   order; visits of the same people read as independent groups; a baseline table getting comparisons nobody needs.
4. Compute the facts with the methods of point 4 (`publisher-table-statistics.ts`, `publisher-table-facts.ts`), each
   with its metric, method, inputs, operands, value, interval and assumptions, and no verdict words. Check every
   expected value of point 7 against values computed outside the implementation.
5. Return the facts in a runtime-only `table_facts` field (version `table_facts/1`) of `acquire_open_full_text` and
   `continue_open_full_text`, planned page by page at acquisition inside the existing 34,000-byte page budget
   (`apps/research-mcp/src/actions/table-facts-delivery.ts`), with a first-page index of at most 2,000 bytes and a
   delivery count kept apart from the source text's. Published schemas stay byte for byte, and so does the final
   check's report vocabulary. No page is added after the last source page: what is still due there is counted as
   `output_budget`, and how to deliver it is an open question for the owner.
6. Gate it behind `ASKRIGOR_TABLE_FACTS` (off, trial, dev; on acts as off), decided at acquisition from the caller's
   account; with it off the parser is never called and the result is today's. Add `tableFacts` to the test windows.
   Document the switch in `infra/living-evidence-production/README.md` and `docs/table-facts.md`.
7. Test fixtures A to I on invented tables, built by code, through the parser and through the real tool chain.
8. Write `scripts/table-facts-replay.mts` and its committed list of PMC numbers, chosen by the written rule before any
   result is seen; time the chain with the switch off and on on invented papers. Where Europe PMC cannot be reached,
   the list stays unselected and the replay is "not run: no network". Document the limits (tables, cells, magnitude,
   exact-test work, output) in `docs/table-facts.md` and test that they hold on hostile input.
9. Run the tests that reference every changed name, the complete gate and the private-map check; read the final diff
   and do the lesson closeout.

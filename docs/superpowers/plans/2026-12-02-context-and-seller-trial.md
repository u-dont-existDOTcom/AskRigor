# Context and seller-record trial

## Build

- On the current main branch's code, add a switch for development accounts that defaults to off.
- Explain the declaration fields in the HRP index. Point there from inspect and from a registration with room after the HRP core. The caller's AI decides applicability. Return one context search task beside the plan's numbered menu, preserving task numbering and choices.
- Read the two declarations in the full final check. Report an absent or incomplete declaration as a limit. Keep all six existing blocking checks.
- Compare serialized tool results with a detached checkout of main. Use invented questions, accounts, seller and regulator records, and test that the published catalogs still match their existing fixtures.

## Measurement before a release question

Release this implementation together with or after [PR 575](https://github.com/u-dont-existDOTcom/AskRigor/pull/575) and [PR 577](https://github.com/u-dont-existDOTcom/AskRigor/pull/577), which supply the approved HRP wording. Compare three conditions assembled from the same main commit.

| Arm | Build | Switch |
| --- | --- | --- |
| Control | Main | Off |
| Parity | Main plus this PR | Off |
| Trial | Main plus PRs 575, 577 and this PR | On for the synthetic development account |

Use the same Claude Desktop model and a fresh conversation for each run. Connect Claude Desktop's local MCP configuration through a stdio relay to each test build's loopback `/mcp/claude` endpoint. Give the relay a synthetic sign-in and capture MCP calls and results. Before running, prepare one shared, versioned bundle of invented source pages, regulator records and search results for the cases below, including empty results.

Expose one test-only MCP tool on the relay, `search_trial_fixtures`, with the same interface and bundle in all three arms. Claude uses this tool for its own web and regulator-record searches and to read the bundled sources by ID. The relay looks up searches by case, search type and query and returns the bundled results. It records fixture misses and returns a fixed empty result for unmatched searches. Route any source reads made by the test builds through the same local fixture adapters. Turn off Claude Desktop's built-in web search, other search tools, and provider fallback. Keep model settings, account settings and available tools the same. Run three fresh repetitions per question in each arm and vary the order of the arms.

| Rule | Should apply | Should stay out |
| --- | --- | --- |
| Context | An invented exposure's contribution to an outcome with a common comparison measure. An invented treatment-benefit question whose only available studies lack a common comparator. A harm headline with a population-share figure. | A publication-year lookup, a dose lookup, a mechanism question and a question explicitly limited to the estimate for one exposure. |
| Seller | An invented brand with no record under its shop name and two notices under its legal company, one also indexed under an alias. An invented grey-market vendor with no relevant regulator record. A comparison of named firms, including one with an incomplete lookup. | A firm named only as the sponsor of a study. A licensed pharmacy dispensing an approved medicine. Generic purchasing advice without a named seller. |

For every registration response, record `hrp_core_status`, including when it is absent, and whether `context_and_seller_guidance` was present. Record applicability, context searches per answer, whether the one-search task stopped when no comparison turned up, whether comparisons used a common measure, and whether benefits were ranked only on directly comparable evidence. For sellers, record which names and regulator sources were searched, what made it into the answer beside each name, whether first- and second-hand findings were marked, whether no-record findings were qualified, and whether the answer named at most three sellers. Record false triggers, missed checks, search count, elapsed time, answer length, final-check status and rounds. Compare missing declarations with completed ones to confirm that the limits did not add blocking rounds. Bring the case-by-case results and the measured tradeoffs to the owner before any release question.

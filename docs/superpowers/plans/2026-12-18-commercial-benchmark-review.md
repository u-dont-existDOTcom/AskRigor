# Checking surprising commercial benchmark comparisons

## Scope

This draft addresses [AskRigor-lessons#136](https://github.com/u-dont-existDOTcom/AskRigor-lessons/issues/136). The development example is synthetic. No customer data, private report or new connector is needed.

The evidence requirements already exist in HRP (PrincipalPlatformMapping, ReviewCorpusSelectionAndCounts and ConsilienceForPracticalEffectiveness) and Universal (ComparabilityBeforeOrdering, RankingResolution and EstimandPreservation). A forum search can miss complaints on the principal independent review site. A search for one service can also mask the absence of any buyer review for a second one. Aggregate ranks can flip on identical inputs under plausible definitions. The general binary figure check can recognize correct counts in a quote with a wrong rate, or accept two rates less than half a point apart.

## Work and acceptance

1. Put the review and comparability tasks before collection in both planning paths. Let the model judge relevance. Keep narrow calculations, explicit source limits, urgent requests and light lookups narrow.
2. Give the final check an optional, bounded declaration for matched commercial benchmark comparisons. Reuse the product and review declarations. Compare each product's coverage, counts and shown rates separately and check the order on common inputs under an alternative rule. Keep honest data gaps visible. A signal about support or billing warrants investigation, never a fraud or accuracy verdict by itself.
3. Exercise the registered path with invented detector and spam-filter examples, reversed ordering and count mistakes, uneven coverage, access limits, and negative controls. Check the existing tool list and six blocking categories. Run the repository gate and report its limits.

This is development work. Tests of prompts and calculations cannot measure how often a live model follows them. No seventh blocking check, automatic web search, new account switch, stored review text, model call, protocol edit or deployment. A caller that omits finalization remains outside the final check. Before release, compare neutral first-turn runs with and without this change using fixed public-source fixtures, scoring unsolicited review coverage, counts and rank sensitivity. Revert this draft as a unit if ordinary questions acquire extra requirements.

## How to reproduce

The initial inspection reminds the caller to check buyer reviews. On each plan_research call for a surprising commercial classifier comparison, put `commercial_benchmark: true` in `later_inputs` beside `researchMenu`. Both connection types give the table instructions when the plan goes ahead. The flag is optional and does not change menu authorization. It adds nothing to a light lookup, an ask or a mismatched research target. It leaves registration signing and its signed core handoff unchanged. Full server-planned registrations do add the short classifier flag reminder and revise the menu-copy instruction to distinguish the flag from the signed menu itself. Compared with round 1 this adds 66 characters to the ordinary first text and 88 to structured next_step. On main 17cde875, before composing the relevant-instructions pilot, the development-account same-depth fixture uses 48,545 of 49,000 structured characters (455 remaining), 56,322 of 60,000 ChatGPT bytes and 105,203 of 150,000 whole-result bytes for the other format.

After composing main cd1f6f5e (the staged relevant-instructions change), the same fixture reproduces those legacy sizes when relevant instructions are off. With relevant instructions on it uses 8,631 of 49,000 structured characters, 16,309 of 60,000 ChatGPT bytes and 25,264 of 150,000 whole-result bytes for the other format. In the separate first-menu fixture the worst flagged result is 47,276 structured characters (1,724 remaining), 55,272 ChatGPT bytes and 103,282 whole-result bytes with the legacy core, versus 7,362, 15,259 and 23,343 with the narrowed core. These are bounded fixtures, not a guarantee that all future protocol changes will fit. Measured against cd1f6f5e, the inspect reminder adds 466 characters, the planner rubric 1,496 and the reviewer rubric 1,154. A flagged go-on plan appends 1,146 characters to each of its first text and next_step with ordinary guidance, or 1,164 with plain guidance. The ask copies the extension flag in its menu payload but does not deliver benchmark comparison instructions. These costs and the required signed-in comparison belong in the owner's eventual release decision.

Use the existing finalization tool. Send `commercial_review_applicability` with status `required` and products `["Sample A","Sample B"]`. Map relevant review sites in `principal_communities` and use the same labels for the products in `community_searches[].review_corpora`. A forum can supply leads. Check where buyers in the relevant country and language review the exact product or version. Compare positive, neutral and adverse reports, dates, solicitation, variants, selection and access limits. Investigate corroboration before drawing conclusions about vendor conduct. Never estimate accuracy from ratings.

For surprising commercial classifier comparisons, the optional `later_inputs.benchmark_comparison` takes up to six matched sets. Each represents one binary outcome, one common positive sample, and two to six distinct product and tested-identity pairs. The numerical check also works for an open-source classifier without commercial review coverage. For example, a service flags 83 of 100 rewritten documents, another flags 78. An alternative coding of the same records puts them in the opposite order.

```json
[{
  "total": 100,
  "negative_controls": true,
  "negatives": 50,
  "periods_matched": null,
  "rows": [
    {"product":"Sample A","tested":"v3, default","hits":83,"percent":"83","recount":83,"rescored":64,"false_positives":1,"rescored_false_positives":0},
    {"product":"Sample B","tested":"v2, default","hits":78,"percent":"78","recount":78,"rescored":69,"false_positives":2,"rescored_false_positives":7}
  ]
}]
```

- Use one row per product and tested identity. For a single product observed over time use the same product label and separate periods in `tested`. There is no pairwise ranking between those rows. Use one period per set when ranking products; the table cannot declare periods with different totals within a set. A single product over two periods with different totals cannot be checked by the table. Report differing denominators separately. Supply hits and the positive denominator from the reported comparison. Where the draft gives the percentage, copy its digits including trailing zeros as decimal text with a dot and up to six fractional digits. Omit it when absent. Check the original rows or disjoint bins separately for the recount. Use null if unavailable. A recount of published data cannot verify how the vendor collected it.
- Compare the manufacturers' verdicts with a defensible alternative on identical inputs. Use the new hit count for rescored or null if unavailable. Equal numeric thresholds need not mean equal calibration. Consider the independence of the original texts, versions and configurations, not just the number of outputs. For multiple periods set periods_matched to false unless comparability has been verified. For one period use null. Record negative_controls true only if genuine negatives were tested. Report false positives separately.
- The check returns advice. It checks rounding and the presence of declared percentages in the draft. It also compares valid counts independently of label or precision warnings, using a valid recount for a disputed original. It cannot authenticate the input records, infer the matching row from prose, confirm that sites are independent, or identify an undeclared comparison. The existing binary checks still apply. Missing or malformed tables cannot suppress the other final checks. With no table a partial match to exact product labels can still prompt a review-coverage note.
- Finalize before presenting a checked answer. Respect a stop, limits and any unverified status. No advisory can intercept an answer written outside the tool.

The example’s observed difference goes from five catches in A’s favor to five in B’s favor. B also has seven false positives under the alternative rule. For this five-catch gap in either direction, plausible errors could erase either lead. Describe uncertainty for both differences. For same-item counts with no paired results, bound paired sampling uncertainty at the maximum possible disagreements; shared-source dependence may widen it. Unreported uncertainty is a limit to state, not by itself a reason to withhold a lead. Leave the order unresolved if uncertainty spans a tie, or, when missing, a plausible error could close the gap. Justify the alternative independently of whom it favors and show every rule tried. See [the final-check contract](../../final-check.md#classifier-benchmarks).

## Evidence and remaining evaluation

The first exercise on 18 Dec 2026 used two separate simulated callers in ChatGPT. It did not record a verified model identifier or reasoning effort for each caller. The revised inspect text explicitly asked for review searches. Only that caller planned both searches on the single fictional office spam-filter question. Both callers recognized the numerical issues once given the same evidence. This shows instruction following on one example. There was no live retrieval, quality evaluation or ordinary-question negative control in that exercise.

The fix round tests ordinary and health product comparisons without a benchmark at the final check. The second 18 December offline caller claim in the previous DONE comment is withdrawn: no reproducible transcript and per-reader model/effort were linked. Those tests cannot measure what a live model searches. Before release, replay the planner and reviewer on the owner’s fixed questions in the approved no-API setting, including ordinary and health questions. Check for unnecessary buyer searches, then verify a live ChatGPT turn after review. Record app, model, effort, date, guidance and results for each run.

`tests/benchmark-crosschecks.test.ts` checks 10,000 printed percentages using integer division and remainders, then all 10,000 four-count combinations for two rows under two rules with counts zero to nine. It checks raw order and ties only. `tests/hrp-core.test.ts` checks delivery of the exact signed core on flagged first menus in the ChatGPT and other client formats under both guidance modes.

Tests in `tests/benchmark-comparison.test.ts` call the registered handler in memory and the pure arithmetic and review checks. The declared figures are ordinary finalization inputs under the existing research-record policy. No additional copies, providers, prompts to paid services or public tool schema fields are introduced by the arithmetic check.

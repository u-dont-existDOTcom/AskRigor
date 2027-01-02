# Budget-constrained decision-relevant result extraction
**Completed 2027-01-02. Both rule variants preserve substantial quality gains under tight matched limits. The compact rule is faster but recovers slightly less target detail than constrained original; neither dominates. No production adoption.**

## Owner outcome and design

Get the best later-answer evidence into the first answer efficiently. Previous [held-out validation](../heldout-extraction-20270102/RESULT.md) recovered target score 7.5/9 from 0.5/9 at 650-word shared limit but used ~40% more realized words and ~28% more reader elapsed than ordinary. This is a **development refinement on the same three known cases**, not fresh held-out validation. These are exact scientific source-block projections from archived benchmark research failures, not original personal-chat traces. No new research or Atlas access.

The new comparison adds a constrained-original arm, in addition to matched ordinary vs compact, to distinguish applying a cap from modifying the rule. Two fresh Sol High (gpt-6.2-sol high) independent runs per case per arm, 18 readers total. Three caps, rounded up to next ten from prior ordinary case mean: H1 240, H2 240, H3 270; each shared by all three current arms. Common instruction exact predecessor except the limit, source packet/question/key hashes match predecessor frozen manifest. Original arm appends the exact 48-word previous instruction; compact arm appends [34-word allocation instruction](compact.txt) emphasizing replacement rather than growth and actual results/meaning. All writers saw their assigned packet and question only, no grade, prior answer, previous context or condition comparisons. No web, AskRigor, Atlas, memory or external source calls, no extraneous extraction pass or revision. All 18 first answers fit their assigned cap and passed exact hash verification. Model settings and maximum answer allowances matched; no provider token/compute control or claim. Random dispatch, elapsed based on input verification to first saved draft.

Two independent fresh Sol High blind graders for each case used unchanged prior six-block rubrics. 101/108 block grades agree, all 18 target ratings and all error/unsupported flags agree. Disagreements are seven half-vs-full non-target ratings, principally whether qualification must be explicit or is conveyed in context: healthy-person vs higher-risk applicability, nonrandom baseline susceptibility vs randomized drug comparisons within strata, and uncertainty around adjusted safety risk. Preserve both raw scores, strict literal and lenient range. No flags in any arm. No actual clinical outcome measured.

## Quality

| Case | Ordinary target (2 runs) | Original constrained | Compact |
|---|---|---|---|
| H1 hospitalization outcome restriction | 0, 0 | .5, .5 | .5, .5 |
| H2 MRI protocol-dependent finding frequency | .5, .5 | 1, 1 | .5, 1 |
| H3 antibiotic composite and susceptibility comparisons | 0, 0 | 1, 1 | 1, 1 |
| **Target total /6** | **1 (16.7%)** | **5 (83.3%)** | **4.5 (75%)** |
| Full target recoveries | 0/6 | 4/6 | 3/6 |
| Complete omissions | 4/6 | 0/6 | 0/6 |

The constrained ordinary H2 drafts mentioned protocol variability without measured subgroup contrast. Both current graders award .5 per literal half criterion; predecessor graders had awarded zero to generic scope. Prior vs current baseline grades are therefore not strict causal comparators. Both rule treatments recover measured comparison for both H2 drafts; one compact draft left out heterogeneity. All extraction drafts for H1 mention both estimates but do not fully explain broader all-cause positive-test outcome and why respiratory restriction better addresses decision, reproducing partial target scoring. In H3 all original/compact drafts recover primary composite, opposite directions by susceptibility and distinct clinical-only outcome; both ordinary drafts omit composite. Thus constrained versions improve every case relative to current ordinary, target +4/6 original and +3.5/6 compact.

| Whole answer | Ordinary | Original constrained | Compact |
|---|---:|---:|---:|
| Strict grader total /36 | 22 | 27.5 | 27.5 |
| Lenient grader total /36 | 23.5 | 28.5 | 28.5 |
| Strict non-target /30 | 21 | 22.5 | 23 |
| Lenient non-target /30 | 22.5 | 23.5 | 24 |
| Flagged material errors | 0 | 0 | 0 |
| Flagged unsupported claims | 0 | 0 | 0 |

Whole-answer gains vs ordinary 5–5.5 points out of 36, or 13.9–15.3 percentage points. Compact and original constrained tie on total under both graders; original has advantage .5 on target, compact .5 on non-target. No countervailing aggregate non-target loss compared to capped ordinary. Small selected sample, two runs per case arm and only three cases. H1 partial remains interpretation failure; do not claim full repair.

## Realized cost

| Case | Ordinary words / sec | Original constrained words / sec | Compact words / sec |
|---|---:|---:|---:|
| H1 | 196 / 18.59 | 217 / 28.03 | 214 / 20.85 |
| H2 | 182 / 10.90 | 207.5 / 14.25 | 211 / 14.97 |
| H3 | 206.5 / 23.39 | 230.5 / 25.26 | 242 / 23.94 |
| **Mean** | **194.83 / 17.63** | **218.33 / 22.51** | **222.33 / 19.92** |

Totals 1,169 ordinary, 1,310 original, 1,334 compact words. Cap 250 on average; none exceeded. Versus matched ordinary, original +12.1% actual words and +27.7% elapsed; compact +14.1% words and +13.0% elapsed. Compact vs constrained original +1.8% actual words but −11.5% elapsed, especially H1; short rule alone did not reduce actual word count. Realized budget still not exactly neutral. Both arms substantially shorter than previous 650-word repair mean 344.89 words (original −36.7%, compact −35.5%) and mean elapsed 24.67s (original −8.7%, compact −19.3%); cross-experiment descriptive only, sample/condition differ. Previous 650-word original target 7.5/9=83.3%, current constrained original 5/6=83.3%; compact 75%. The old ordinary 650-word mean 246.44 words, 19.32s; compact below old answer length (−9.8%) and similar elapsed (+3.1%) descriptively, not same-condition comparison. Provider compute not exposed and concurrency/load may affect elapsed, particularly on small sample.

## Decision

Both variants pass predeclared development signal: target gain in at least two (all three) recurring cases, no offsetting non-target loss or flagged material errors. The original rule itself works under the shorter cap; compact wording is **not necessary** for recovering evidence with less permitted space. Compact rule is a plausible latency/coverage tradeoff, but neither dominates. It retains most target improvement, ties total and has faster mean; it sacrifices one full target and uses slightly more words than constrained original. Retain both as candidates, favor compact for next efficiency-focused held-out test while including original constrained as comparator if feasible; no global adoption, no claim of actual budget neutrality. Do not arbitrarily force short replies for genuinely complex questions. Next prospectively freeze **fresh mixed need/no-need cases** with identical evidence packets, distinguish whether the rule should activate, and compare conditional compact (only when decision-relevant measured distinctions exist) with ordinary and unchanged original/compact if budget permits; measure recovery, non-target harm, false activations and realized costs, preserve exact word budgets. If quality loses when not needed, restrict trigger rather than add blanket instruction. No production changes or Atlas access. Original personal question traces remain unavailable; this comparison reuses benchmark failure cases. 

## Audit repository and private archive

Five focused runner tests passed (normal, changed packet/instruction, exceeding dynamic cap, existing answer). All 18 receipt hashes and actual cap checks verified; no invalid/excluded runs. Six blind grading outputs and disagreement reconciliation preserved. The 167-entry private archive transferred to the authorized owner laptop and verified via SHA-256 94c2684246a0aa1e6e3d37d8a77a0bd062b9233215b2b8d86e70da8f40ab5d28; directory mode 700, archive mode 600. It contains exact projected packets, prior frozen provenance/aggregate, caps and maps, unchanged rubric, all first drafts and receipts, score files and reproducible code. Duplicate inputs/blind views reconstruct from frozen inputs/maps. Only sanitized design, instruction/code and anonymous aggregate/report published on isolated development branch. 

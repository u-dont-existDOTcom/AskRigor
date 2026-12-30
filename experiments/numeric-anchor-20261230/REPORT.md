# Numerical source anchoring: ten-case archived replay and blind answer comparison
## Decision
Do not enable a new required answer-verification pass. Deterministic typed-number anchoring made the first retrieved passage more likely to contain a historically missed source fact than budget-matched lexical retrieval, but failed to improve broader recall. The actual offline repairs gained 0.5/104 points (0.48 percentage points) in independent blind regrading, all attributable to the one case with a paper also used during development. The other nine cases tied. It added 26.63 seconds per answer before any required fresh finalizer call. Even source-supported local edits can lose useful information.

## Setup
Owner-requested continuation of the question-centered matrix and qualifier trials (stacked on PR #927, parent b968a93b6a2da6cab0befff1ce00ee6614c72d57). Reversible offline experiment, not an active AskRigor runtime or protocol change. Four previous qualifier cases used for development; exact source-to-answer numerical clause retrieval prototyped and frozen before retrieval on ten earlier eligible archives. The independent custodian chose all available earlier ordinary baselines satisfying archived checked-answer identity, retained source packets and existing independent frozen keys/grades; N1/N2 had no original retained source/key corpus, I2 was previously used as known-target development, M/Q cases excluded. C1 shares a published source with development Q4 but addresses a different question, so sensitivity excluding C1 predeclared. No new answer-key research or paid inference. Original menus, searches, source readings and baseline drafts identical by construction; not newly run or timed online. Same model family, not a provider comparison.

Archive sources: R1–R4 original source index and manifest; C1–C4 identified exact archived full text and explicitly named external source readings, not a synthetic trace; I1/I3 actual per-call trace. All ten checked passing draft bytes equal actual returned finalizer checked answer and submitted answer draft. External returned text is not necessarily full text. All raw source data, keys and answers kept private. Code does structural matching only, not semantic truth. Source blocks with repeated IDs disambiguated by original block index. Source packet hash + exact block offsets/quoted substring verified.

Frozen ranker identifies effect-related numeric clauses from actual draft, normalizes decimal punctuation including middle dot, negative signs, counts, percent/percentage points, unit types, removes URL/identifier/year-like anchors, splits comparative clauses, uses lexical context and type-compatible numeric values. Select at most 12 anchors, up to 3 passages of up to 1000 characters per anchor, overlap/near-duplicate suppression in both rankers. Same automatic anchors/window index, BM25-style lexical baseline vs lexical + inverse-frequency typed numeric match. No answer keys or grade-derived probes. 98 of 142 eligible anchors, 2,004 source blocks, 5,134 windows, 294 hits per arm. Independently source-verified old omissions (30 atoms, 26 locatable). Strict full containment of independently frozen span including packet hash, block ID/index and exact text; atoms are diagnostic, not scoring units. Known dev Q4 exact two p-values top1 in both automatic-query arms, not selected by previous semantic probe. Q1 prior estimate not found either arm; deficient subgroup 22-study count lexical top3 only.

Two independent key-blind checkers saw only question, baseline, top1 numerical passage per anchor (identical exact passages shown once; maximum 12), local source-bound patch limit three. All ten candidates changed. Two other evaluators separately applied identical original frozen keys to randomized U/V exact answer pairs, blinded to arms, prior grades and timing; grade identities/hash verified before unseal. Independent nonblind review of all patch quotes and source scope, distinct from grading. Offline candidate edits did not re-enter the original AskRigor session's finalizer; no candidate claimed officially passing. Prospective current workflow latency/quality costs require fresh trial if this ever warrants promotion.

## Retrieval results (prior-history omitted facts)
Historical ordinary grades 93/104 (89.42%): 22 partial blocks, 0 absent, 0 historically graded material errors. 30 atomic omitted details in these blocks, 26 locatable in available retained source text; four not located in eligible archive (not evidence research never found/read them). 19/22 partial blocks have at least one locatable omitted detail, 18/22 have all omitted details locatable.

| Retrieval | Lexical | Numeric |
|---|---:|---:|
| Top1 of 26 locatable atoms | 2 (7.69%) | 5 (19.23%) |
| Top3 of 26 locatable atoms | 7 (26.92%) | 6 (23.08%) |
| Top1 of 18 locatable numeric/statistical atoms | 2 | 4 |
| Top3 of 18 locatable numeric/statistical atoms | 5 | 5 |
| Top1 partial blocks with all missing atoms | 0/22 | 2/22 |
| Top3 partial blocks with all missing atoms | 3/22 | 2/22 |
| Top1 excluding C1 (24 locatable atoms) | 2 | 4 |
| Top3 excluding C1 (24 locatable atoms) | 7 | 5 |

The all-30 denominator is lexical 2/30 top1 and 7/30 top3 vs numeric 5/30 top1 and 6/30 top3. Local index+rank mean 0.323s lexical, 0.315s numerical; no meaningful throughput difference. First result improvement, not robust broader recall. In a separately labeled POST-HOC selection diagnostic, removing the 12-anchor cap and near-identical draft-clause suppression increases anchors from 98 to 142: lexical 3/26 top1 and 7/26 top3, numeric 6/26 top1 and 7/26 top3; union 8/26 top1 or 9/26 top3 (double per-anchor passage budget for union, not equal-budget superiority). Additional retrieval subsecond (mean 0.389s lexical/0.392s numeric). More anchors or bringing both methods together fails to cover most actual omissions; selection cap alone is not cause.

## Blind paired answer completeness
The original historical grade (93/104) is NOT the new blind rating of the exact same draft (96/104); assessor differences are real. Use within-current-blind-pair comparison only, not historic-vs-new candidate comparison.

| Case | Shared ordinary | + numeric candidate | Baseline seconds | Added retrieval + checker seconds | Patches |
|---|---:|---:|---:|---:|---:|
| R1 | 10/10 | 10/10 | 355.846 | 28.451 | 3 |
| R2 | 9.5/10 | 9.5/10 | 355.688 | 26.563 | 3 |
| R3 | 8.5/10 | 8.5/10 | 315.604 | 22.891 | 3 |
| R4 | 10/10 | 10/10 | 413.171 | 27.162 | 3 |
| C1 | 9.5/10 | 10/10 | 477.407 | 21.272 | 3 |
| C2 | 8.5/10 | 8.5/10 | 289.455 | 29.736 | 1 |
| C3 | 8.5/10 | 8.5/10 | 409.735 | 20.424 | 3 |
| C4 | 9.5/10 | 9.5/10 | 387.709 | 21.830 | 3 |
| I1 | 10/12 | 10/12 | 484.391 | 37.800 | 3 |
| I3 | 12/12 | 12/12 | 492.084 | 30.199 | 3 |
| Total | 96/104 (92.308%) | 96.5/104 (92.788%) | | | 28 |
| Mean | | | 398.109 | 26.633 | |

+0.5 points, +0.481 pp, 1 win, 9 ties, 0 losses; 1 graded block improved, none degraded. Removing C1: 86.5/94 both. The single fresh-to-this-checker improvement clarified the Macnamara growth-mindset meta-analysis's publication-bias-adjusted estimate was no longer statistically significant, not only attenuated. Source overlap with the development case prevents treating it as clean independent generalization, even though separate question and key. New blind evaluators sometimes flagged unscored claims not resolvable from the key; those are not established errors. Separate source-scope review of all 28 patches: 18 directly supported & material, 8 supported but minor, 2 unresolved preservation/interpretation concerns, no direct factual contradiction identified within that patch scope. C3 reported correct mean effects but omitted log-response-ratio metric, making interpretation ambiguous; I1 replaced a valid baseline control mean (~11 hours/week) with follow-up figures and lost baseline comparison. Do not silently repair or rescore either after unblind. Source quote verification does not enforce retention or scale.

Baseline mean 398.109s (6m38s), local numeric stage mean 0.315s, semantic checker mean 26.318s, observed added 26.633s (+6.69%). Arithmetic lower-bound effective mean 424.742s (7m05s), **not measured live end-to-end**: excludes fresh official finalizer for each of the 10 changed answers, packet/network/serialization overhead and potential retry/fallback. The older live four-case semantic verifier was +17.39% with rechecks; no direct latency superiority claim because offline and live designs differ.

## Why most missed facts remained missed
The misses often were sample/stratum/arm counts, study-design details, unsupported-vs-null distinction, sensitivity or generalizability boundaries rather than wrong effect sizes. A post-draft numerical query presupposes that the underlying result is already expressed and provides enough contextual tokens. It cannot reliably recover omitted outcomes, missed analyses, or a neighboring qualifier if the query selects a similar number from a different study/table. More automatic clauses marginally raised recall, not enough. Of the historical omitted atoms, 26/30 had locatable source evidence but only five reached the numerical top1 packet actually reviewed. Even direct support for refinements outside the key is not the same as recovering the specific question-relevant omitted fact.

## Recommendation and next experiment
Keep current production workflow unchanged. Keep typed numerical indexing as a cheap optional lookup primitive; do not impose post-draft checking based solely on any numeric match or count of patches. Retire repeated standalone post-draft verifier variations absent a stronger mechanism. If further testing is desired, target **coverage at the reading-to-answer interface**, with question-identified missing outcome/analysis slots and source-identified full result record (estimate, precision, scale/unit, denominator, comparison, subgroup/time and material scope) kept together when actually present. Test the simplest in-place source-linked answer-writing aid on archived difficult failures versus original workflow and on new independent keys if promising; not another large matrix or unconditional recheck. Preserve original source-backed clauses and measurement scales; use candidate editing and real finalizer only when warranted. The arbitrary numeric retrieval scoring weights and cap are experimental choices, no established optimal configuration. All-archive convenience sample, overlapping studies, heterogeneous archived schemas, strict span-level recall, noisy grading, and offline timing limit inference.

## Reproducibility and handoff
Draft branch gpt/numeric-anchor-20261230; frozen implementation checkpoint dc39d1d4f69cf806f230440a4f8fbd0f40a02025; retrieval milestone 1d1b248a1989c45f5ee3202ef9a6dd4f2de13afd. 12 hermetic unit tests passed. audit.py reconstructs each local patch from exact retrieved original spans and candidate hashes, checks 588 returned spans, frozen hashes and timing. blind_pair.py randomly seals identities; aggregate.py verifies every original blind input/key hash and each key block score sum. Independent custody/recall and patch review; separate blind graders and independent exact-byte replay. Custodian frozen ground truth SHA 7c48d8440179fd518951204892372662d3b9accba6afbefa03ad620d2ebe499c, recall SHA 87a31969d8350db1592b10742866521d611ec4693a99213de9104a68853bd55f, semantic patch review SHA 3f2ffb0d55ee133e8fe9df1d4c7bb2a7075751905e079e825b267792e854b2ff. No raw source/keys/answers/grades in Git. Exact checksum-verified private artifacts in owner device trial directory:
- evaluation-results.tar.gz: 7895e9c83c413e485bd8bce20855a8025d8d901571c6b90a2a84ccf6010a8ef6 (source-span target, scorer, recall, patch review)
- frozen-retrieval-checker-20261230.tar.gz: 9f1cb961efa473c391a4493ccbe881630e6cbf222c6b47b2009f25f4b41b2482 (frozen retrieval, checker, anonymous pair/sealed mapping, code, timing)
- blind-grades-20261230.tar.gz: 1a2ac4e21618f96370ece47d04ae244f2466f943aaf545e671ae08bf6fb61b49 (blind grades, unsealed aggregate, post-hoc diagnostic code/summary).
Original archives and checksum-verified compact source/keys stored on owner-authorized device under private AskRigor anchoring corpus directory; no publication or sharing of raw research. User outcome satisfied: tested stated priorities, compared identical archived ordinary workflow and exact source-conditioned numeric variant with retrieval, answer scores and measured latency; not authorized to change production on inconclusive evidence.

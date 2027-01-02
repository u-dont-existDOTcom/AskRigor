# Question-grounded answer allocation — isolated, budget-neutral experiment
**Verdict: no validated quality improvement; do not replace ordinary answering or the previous contrast rule with this candidate.** No product/protocol change or deployment. Root outcome remains OPEN.

## Design and execution
Previous pinned report: https://github.com/u-dont-existDOTcom/AskRigor/blob/905846cfdf521111cd79d3999ecc8809e8f4c9c3/experiments/contrast-preservation-20270102/RESULT.md. Frozen design and SHA-256 manifest: commit 3daed5fdc2a48477461518c671bca3d2fa21df12, before first reader. Exact unchanged contrast prompt SHA-256 4fb42261dbe5b28da9c781390832a3d6e5c075760c94a62288de62190a491422. Allocation prompt SHA-256 c585c1d000d7ea05d8978604344bc7a15348682135a675b84011cb9b65792865; replaces, not stacks on, contrast rule. It asks the model to identify all distinct requested deliverables and decisions, allocate existing space, and preserve useful evidence and its meaning. Ordinary common instructions identical; 285 whitespace-word maximum, no visible checklist, no additional answer/revision pass. Development screen frozen before confirmation: commit 093295980fd2f25b9a0a50d3d0313a354e6e88f7. No retuning or exclusion. All synthetic fresh harder health-research decision questions, not personal historical health chats. D is a development screen, B/H/G are unselected prospective confirmation.

24 separate fresh GPT-6.2 Sol High first-answer agents, two per arm per case. Eight independent fresh Sol High blind judges, two per case, six answers each independently shuffled; 192 scored blocks per judge index, 384 judgments total (188/192 exact agreement between indices, 97.9%). Judges did not receive labels, activation, or target category labels. They had the same source packets and frozen rubrics. No Atlas, AskRigor, live search, memory or outside evidence used by readers/judges (instruction-scoped access, not tool-level network sandbox or exhaustive behavioral trace). Source acquisition outside reader/evaluator context using InfoAccess. Eight harness tests passed; all 24 cap and marker checks passed, all four packet and question digests matched respective frozen inputs per run and first answer hash matched receipt; all eight contrast markers APPLY. No source packets or answers published, public synthetic questions, rubrics, scripts, hashes and scores retained. Data include four source PDFs' *partial* text and available table projections (not figure pixels/full articles); D/H sign loss, B font mapping corruption, G author manuscript; extraction limitations constant across arms. G later tables not included; no exact values from unavailable tables required. 
D: Yoshimura 2021, DOI 10.1111/iju.14505 (pages 1–7/9).
B: Dangour 2015, DOI 10.3945/ajcn.115.110775 (1–7/9).
H: Castellsagué 2011, DOI 10.1038/bjc.2011.185 (1–9/10).
G: Surofchy 2019, DOI 10.1007/s11095-019-2693-5 (1–12/21, repository cover + manuscript).
Source provenance and exact packet hashes in SOURCE_PROVENANCE.json/FROZEN.json/reader-receipts.json. Original source PDFs not archived; exact text packets archived privately.

## Confirmation (B, H, G; six answers per arm, each cell judge 1 / judge 2)
| Arm | Total /48 | Selection /12 | Interpretation /12 | Other requested coverage /24 | Unsupported | Material errors | Irrelevant |
|---|---:|---:|---:|---:|---:|---:|---:|
| Ordinary | 45.5 / 45.0 | 11.5 / 11.5 | 11.0 / 10.5 | 23 / 23 | 0 / 0 | 1 / 0 | 0 / 0 |
| Unchanged contrast | 46 / 46 | 12 / 12 | 10.5 / 10.5 | 23.5 / 23.5 | 0 / 0 | 0 / 0 | 0 / 0 |
| Allocation | 45.0 / 45.5 | 11.5 / 11.5 | 10.5 / 11.0 | 23 / 23 | 0 / 0 | 0 / 0 | 0 / 0 |

Allocation vs ordinary total −0.5/+0.5, vs contrast −1.0/−0.5. Candidate fails preregistered total superiority over both controls for both graders, selection and other coverage nonloss vs contrast, and interpretation nonloss vs ordinary for judge 1. No increase in flags. Do not convert equal mean vs ordinary or favorable all-case pooling into passing. Near-ceiling confirmation ordinary mean 45.25/48 (94.3%), contrast 46/48 (95.8%), allocation 45.25/48 (94.3%); descriptive only. No confidence interval/generalization or significance claim from three cases. One ordinary HPV answer's description of updated hypothesis tests flagged by judge 1, not judge 2; no fabricated or unsupported claims detected. 0 flags ≠ general safety.

## Per-case totals, /16 per arm/judge
| Case | Ordinary J1/J2 | Contrast J1/J2 | Allocation J1/J2 |
|---|---:|---:|---:|
| D development | 14.5 / 13.5 | 14.5 / 14.5 | 15 / 15 |
| B B12 | 16 / 15.5 | 15.5 / 15.5 | 16 / 16 |
| H adult HPV | 15 / 15 | 15.5 / 15.5 | 15 / 15 |
| G gastric pH | 14.5 / 14.5 | 15 / 15 | 14 / 14.5 |
| All incl. development /64 | 60 / 58.5 | 60.5 / 60.5 | 60 / 60.5 |

D: ordinary retained primary, pain-specific uncertainty, global response; the screen was not failure-enriched. Both ordinary omitted repeated-measures/full-analysis spec; one allocation answer recovered it, but the other omitted the numerical pain effect while keeping the inconclusive p-value and global response, losing half a selection block. D allocation improved other coverage (7.5/8 both vs 6.5/8 both controls), selection fell to 3.5/4 vs 4/4. Not confirmation.

B: both allocation answers fully linked robust biochemical response to lack of demonstrated clinical benefit in selected older adults without anemia; both ordinary nearly/full score; ceiling. Judge disagreement on whether the clinical inference link was explicit in one ordinary answer.
H: all six maintained distinct endpoint/population efficacy, high-grade and prior-exposure uncertainty and benefit/harm evidence. Only one contrast answer retained specific trial exclusions and adjuvant comparator alongside design details, producing +0.5 other coverage vs both controls. One grader's flag about the ordinary hypothesis-test description was not replicated.
G: both contrast readers explicitly distinguished the reported significance under unequal clocks and aligned comparison. One allocation and one ordinary answer used only 'appeared faster' for the first analysis, losing half a selection block. All aligned-clock conclusions correct; allocation did not improve selection. The other allocation answer reported null pH AUC and fluctuations but left the implication for sustained/overall acidity implicit to both graders; one grader credited its qualitative prior fed-study contrast and the other wanted a more specific quantitative or fasted-vs-fed comparison. All six correctly concluded that direct drug exposure was unmeasured and a fed PK study was still needed. Four ordinary/contrast and one allocation omitted the specific earlier fed/fasted evidence; it was contextual support, not the key decision itself. Thus these are nuanced omissions, not wholesale wrong conclusions. Rubric rewards specificity: high baseline performance and some half-point deductions concern details, not necessarily decision reversal. 
No post-hoc rescoring. Blind reasons and flags archived privately; read outputs show nuance behind each score.

## Cost / first-save latency
| Arm | Confirmation mean words | Confirmation mean seconds | Median seconds | All mean words | All mean seconds |
|---|---:|---:|---:|---:|---:|
| Ordinary | 268.0 | 22.30 | 21.21 | 266.75 | 21.82 |
| Contrast | 270.5 | 32.20 | 30.21 | 267.25 | 30.67 |
| Allocation | 271.5 | 21.32 | 19.11 | 264.00 | 21.09 |

Allocation 0.98 sec faster than ordinary, 10.88 sec faster than contrast on confirmation (3.5 more mean words than ordinary, 1 more than contrast). Timing is from harness begin to first save; contrast has a required marker, hence extra marker/decision overhead. Model compute, tokens, scheduling and tool/save overhead not separately measured; timings are descriptive and do not isolate inference cost. Equal output cap, not equal inference time or tokens. No extra evidence acquisition or revisions. 24 answered within cap, 24 marker checks, hashes verified.

## Interpretation and next experiment
No evidence that generic question-grounded allocation reliably repairs selection or source-to-claim omissions when replacing the earlier contrast rule, despite a small development methods gain and faster observed first-save latency. Main limitation: all cases have one primary article and relatively explicit multi-part requests; ordinary scores at/near ceiling. This is not exact-trace replay of naturally occurring historical failures, nor a mixed-applicability test; all four need outcome evidence. Frozen rubric and random order protect against selection after observing runs but these purposely chosen source documents do not support claims about population-wide benefit. The selection omission in D and persistence of G's result/interpretation omissions argue against another generic global instruction change. 
Next: first identify genuinely high-load, naturally occurring reproducible omissions in exact original multi-source evidence packets (private, with authorization) or prospectively select difficult multi-source questions by baseline-only repeated diagnostic runs. Keep development separate from held-out confirmation; use fresh Sol High, identical packets/no Atlas, same output budget. Test a causally different intervention: a bounded answer-target-to-source-result mapping (internal explicit per requested deliverable evidence selection, then synthesis, no second visible answer) against ordinary and unchanged contrast, measure direct result linkage, distinct decision-relevant results and non-target preservation. Do not tune on confirmation; if baseline ceiling persists, report it and seek original failure traces rather than looping on generic wording. No production intervention authorized by this experiment.

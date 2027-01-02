# Conditional activation of decision-relevant result extraction

**Completed 2027-01-02. The tested conditional activation is not an adequate repair.** It reduced irrelevant findings and elapsed time versus always-on extraction, but recovered no more target evidence than ordinary answering, lost some non-target coverage, and activated on three of four designated no-need runs. The experiment does not refute the earlier failure-selected extraction gain; it shows the cost and limited generalization of unconditional and broad conditional prompts on these new questions. No production change.

## Owner outcome and design

Get the strongest decision-relevant evidence into the first answer efficiently. Continue the [constrained original/compact comparison](../compact-extraction-20270102/RESULT.md), now on four new study-specific questions. Two distinct actual archived research sources, each paired with a question whose answer materially depends on empirical outcome contrasts and a question that instead needs precise methods. This is a purposive matched-topic control design, not original personal health-chat replay. Both articles were fully retrieved in the archived research runs. The experiment uses exact contiguous main-body block projections, not all evidence in those historical research runs; includes tables and captions but excludes supplementary listings/acknowledgments/footnotes. Source packets are identical across both question types and every reader on the same topic.

| Case | Fresh question target | Intended activation |
|---|---|---|
| S1 | CTT statin intensity and additional new-onset diabetes risk: direct, indirect/cross-trial comparison and practical meaning | APPLY |
| S2 | Reproduce CTT endpoint codebook: baseline vs incident vs worsening, lab confirmation, fasting, timing | SKIP |
| K1 | ESCAPE degenerative meniscus trial: does PT-first lose nothing in the first year and if surgery occurs later? | APPLY |
| K2 | Replicate ESCAPE design: eligibility, allocation, intervention, IKDC and structural/symptomatic OA endpoints | SKIP |

- S packet: CTT Collaboration, DOI 10.1016/S2213-8587(24)00040-8, PMCID PMC7615958. 41/53 source segments, 51,196 characters; SHA256 `b66b81dbd3d898e43573567c70438339a1a821ed9d49eb5e52a9071fa2384443`.
- K packet: ESCAPE five-year follow-up, DOI 10.1001/jamanetworkopen.2022.20394, PMCID PMC9270699. 49/63 segments, 43,046 characters; SHA256 `e29bee0a42e41c1e064af9ec34feaf01e81dcc4d84b1051a991a5eceb2c58cfd`.
- Three arms (exact text in companion files): ordinary, always-on compact, conditional compact. Two independent fresh GPT-6.2 Sol high contexts per question/arm; total 24 first answers. Every arm has same 285-word maximum, matching per-question evidence and common instruction; no new research, Atlas, AskRigor, memory retrieval, other arms or rubric for readers. The tool restriction was imposed by scoped instructions and reader workflow, not hardened capability removal. No revision. Conditional readers saved APPLY/SKIP separately before saving the draft; this is observable self-reported choice, not proof of private reasoning or runtime delivery of instructions only when activated.
- Prospective frozen applicability labels, six-block rubric per question (B5/B6 decision targets in positives only), random dispatch. Two fresh GPT-6.2 Sol high judges per case, 8 separate blinded graders total, A–F independently shuffled and conditions/activation markers hidden. Same original packet; score 0, 0.5, 1 per block; count irrelevant empirical results independently, unsupported/material error flags. Retain both judgments. Each arm maximum target 8 and total 48 points, with two repeats per question; negative coverage maximum 24. Judgments are rubric-based, not clinical advice or independent clinical validation.
- All 24 packet, question, instruction and answer hashes verified; all word caps and requested marker checks passed. Eight harness tests passed (input mutation, non-revision/repeated start, cap, valid and missing marker). No missing or replaced answers. Exact block agreement 143/144, target agreement 24/24. One disagreement at K1 conditional B3; report both graders' totals.

## Main results

| Metric (per arm; two judges) | Ordinary | Always compact | Conditional compact |
|---|---:|---:|---:|
| Positive target score / 8 | 6 | 6.5 | 6 |
| All score / 48 | 40.5 | 42 | 39.5–40 |
| Positive non-target score / 16 | 12.5 | 13 | 11.5–12 |
| Negative-case coverage / 24 | 22 | 22.5 | 22 |
| Negative answers with irrelevant results / 4 | 0 | 4 | 2 |
| Distinct irrelevant findings in negative answers (sum per arm, each judge) | 0 | 12 | 4 |
| All answers with irrelevant results / 8 | 0 | 6 | 3 |
| Irrelevant findings across all answers (each judge) | 0 | 18 | 7 |
| Unsupported / material-error flags | 0 / 0 | 0 / 0 | 0 / 0 |
| Mean actual answer words | 254.88 | 262.38 | 263.00 |
| Mean reader elapsed seconds | 16.60 | 23.44 | 19.56 |
| Median elapsed seconds | 15.89 | 22.17 | 17.31 |

Scores are sums across answers, not independent population estimates. The scores are not combined with irrelevant-result counts using an invented weight; coverage and relevance are separate. Conditional target recovery tied ordinary (75%); always-on was 81.25%. Conditional all-block coverage was 82.3–83.3% versus 84.4% ordinary and 87.5% always. The conditional arm fails the prospective success signal: no positive target advantage over ordinary, lost non-target coverage, false activations. It retains always target within the predeclared 1-point tolerance but that alone does not establish net value.

### Activation

| Intended label | Conditional APPLY | Conditional SKIP |
|---|---:|---:|
| APPLY (4) | 4 | 0 |
| SKIP (4) | 3 | 1 |

Against the prospectively designated labels: 5/8 correct, sensitivity 4/4, specificity 1/4; no false negatives and 3/4 designated negatives activated. This does NOT show that seven readers actually performed the same cognitive operation. It shows seven chose APPLY while the entire rule text was visible. Also, the S2 label is specifically about **no need for comparative treatment outcomes**: observed differences in biochemical ascertainment are genuinely relevant to endpoint implementation, and both S2 conditional answers discussed that. Their APPLY choice may be compatible with the literal broad test. Retain the preregistered 3/4 figure but restrict sensitivity to the cleaner K2 negative: one APPLY and one SKIP, i.e. 1/2 false activation rather than 3/4. Both S2 conditional answers lost a little codebook completeness (B5) and one included an irrelevant relative-effect sensitivity result. This is a problem with the boundary of the prompt, not strong proof the readers misread it.

### Per-case evidence

| Case | Target ordinary / always / conditional (max 4 for positive) | Total ordinary / always / conditional (max 12) | Irrelevant findings ordinary / always / conditional |
|---|---|---|---|
| S1 | 4 / 3.5 / 3.5 | 10 / 10.5 / 10.5 | 0 / 6 / 3 |
| K1 | 2 / 3 / 2.5 | 8.5 / 9 / 7–7.5 | 0 / 0 / 0 |
| S2 | n/a | 12 / 12 / 11 | 0 / 2 / 1 |
| K2 | n/a | 10 / 10.5 / 11 | 0 / 10 / 3 |

- S1: ordinary has target ceiling. All arms recovered the direct more-vs-less-intensive trial estimate and cross-trial comparability limitation. Both judges gave one always and one conditional answer half credit on differential ascertainment because the mechanism was present but the paired quantitative evidence was incomplete. Both always runs and one conditional run added three findings about worsening glycaemia in people already diagnosed with diabetes. Given S1's phrase about people without diabetes, relevance of a brief contrast with existing diabetes is arguable; judges classified them irrelevant. Even restricting irrelevant-result analysis to the negative questions (where the distinction is clearer) yields 0 vs 12 vs 4.
- K1: all six answers correctly surfaced the adjusted 1-year contrast, 7.1 (95% CI 3.0–11.1), beyond the trial's 11-point confidence bound and hence not proof of noninferiority at that time. None retained the original 8-point margin and the nuance that overall/five-year intervals remain within it. No full points on B5 in any arm. Always-on both recovered measured later as-treated delayed-surgery-vs-PT comparisons while maintaining the causal caveat; conditional one of two, ordinary neither in sufficient detail. Conditional both omitted the attrition/confidence limitation scored in other arms; this is the clearest displacement. As-treated selection is not a randomized conclusion about whether later surgery helps. No complete target omissions under the scoring rubric in any arm: most failures were partial detail, unlike previous failure-selected replays.
- S2: ordinary answers covered all six codebook blocks. Always also covered all blocks but both added a relative treatment-effect sensitivity conclusion that was unnecessary for the codebook. Conditional both left out part of B5 (harmonization / recording details), one added the same unnecessary treatment-result sensitivity conclusion. The actual ascertainment rates are relevant to implementation and not counted as irrelevant.
- K2: always-on each imported five empirical outcomes into a detailed methods question, including actual noninferiority/OA outcomes; conditional APPLY imported three, conditional SKIP none. Ordinary imported none. Counts include crossover realization when mentioned as an empirical finding rather than protocol option; both judges agreed. Both conditional drafts nevertheless scored 5.5/6 on requested design detail, so extra results here are demonstrable distraction, not proven score loss.

### Realized costs

Equal maximum does not mean equal realized budget. Always-on vs ordinary: +2.94% words, +41.3% elapsed. Conditional vs ordinary: +3.19% words, +17.8% elapsed. Conditional vs always-on: +0.24% words, −16.6% elapsed. One always-on S2 reader queried whether a marker was needed; supervisor answered to follow only the literal assigned instruction (no marker, no answer advice, no extra evidence). The full elapsed is retained; excluding that run from timing comparison only gives always-on 21.90s vs conditional 19.56s, −10.7%. This sensitivity is not an equal-case matched estimate. Timings capture input verification/read, thinking and first save (including any missing packet chunk reads and marker writing); not token counts, end-to-end live research latency, or reliable production latency estimates. No external retrieval or audits in these replays.

## Interpretation and next experiment

Previous known omission cases had strong target recovery even under a shared cap; these fresh positives had a strong baseline and no completely missing target block, so they test generalization, displacement and unnecessary activation rather than reproduction of a natural complete omission. The new cases show always-on quality can increase marginally (especially actual later subgroup contrast) while relevance worsens even on very clear methodology queries. Conditional reduces but does not solve distraction and misses the target advantage. A broad check for a “measured distinction” is not the right mechanism to route this rule: measurements that specify a methods answer can activate it even when outcome contrasts do not answer the user's question. Do not promote either current variant globally based on this trial. Preserve the positive heldout evidence and do not infer the original extraction rule is ineffective in the selected failure class.

Next: test a tighter **outcome-result relevance gate** that explicitly asks whether an empirical result or contrast (not design specifications or endpoint definitions) materially changes the requested conclusion. If the user asks for methods, definitions, or a factual specification, include relevant empirical context only insofar as it changes that requested specification, not comparative effectiveness. Use fresh paired tasks, including less overtly signaled positives, close ambiguous negatives and actual baseline-reproducible omission cases where available. Compare ordinary, current gate, and narrowed gate on first-answer score, distraction, false activation, actual cost; require no off-target loss. Separately consider whether to require observed omitted result blocks before repair, instead of a global preference. No production deployment or policy replacement.

## Reproducibility and durable checkpoint

`DESIGN.md`, exact three arm instructions, runner/test, blinded scoring assembly, aggregate script and numeric aggregate accompany this report. Private archive retains frozen prompts, full projected evidence files, original archived source-call provenance (exact source hashes and exhaustion), rubrics, random assignments, input/answer/activation receipts, all 24 answer texts and all 8 judges' raw scores and reasons. Source packets and question/rubric/answer copies in individual run/grade folders omitted from archive only when reconstructible from the identical preserved source bytes, mapping and generator. Raw private archive kept on authorized owner laptop under private experiment folder: verified SHA256 `fb30fcaf96f8affd5fed9759853230c74a430da01b32692d02719bff2f9e64a7`; 208 archive entries, mode 700 parent and 600 archive. No personal health details, raw source text, or private locator committed here.

Limitations: only four paired questions, two primary sources, two repetitions per arm; author chose cases/labels and keys, source packet main-body projection excludes other sources and supplements; negative relevance partially ambiguous, only one observed SKIP; models same family, no clinical/human adjudication, no separate gate/reader pipeline, no hard tool capability revocation. No inference of statistical significance, prevalence of this failure, or actual individual medical outcome. 

# Mixed-applicability and false-skip stress test: unchanged narrow outcome-result relevance gate

Owner outcome: improve first-answer completeness efficiently; remains OPEN. This turn's bounded experiment compares ordinary answers with the unchanged narrow gate under harder mixed applicability, using multiple fresh Sol High runs and no Atlas. The earlier [isolated narrow-gate experiment](https://github.com/u-dont-existDOTcom/AskRigor/blob/7948bf285944d1bd94b77d5ae4b9b3dea17d7cb8/experiments/narrow-gate-20270102/RESULT.md) passed on clearer positives/negatives. Its absolute scores are descriptive history, not a pooled or same-question baseline.

## Frozen design and source provenance

- 4 new questions, 4 independent source articles, 2 arms × 3 fresh GPT-6.2 Sol High first answers per question = 24. Exact 285-whitespace-word cap, identical bytes within case. Ordinary common prompt only; narrow receives exactly the previous narrow instruction (SHA-256 `22d0707ce86c392de0e628be5b8c5448694055f8384cbec75777eaf672ace639`, equality checked against the prior pinned GitHub copy) including pre-answer APPLY/SKIP marker. No broad arm this turn: third replicate per arm instead. No revision, different external research, or external evidence. The no-Atlas/no-AskRigor/no-web/no-memory boundary for readers and graders is instruction-scoped, not hardened capability removal. Run timing from begin to first file save, includes reading/drafting/marker, excludes source preparation, startup, grading; same cap is not equal tokens or compute.
- Question/key authorship and packet selection before readers; randomized run order and private assignment map, no key/arm labels exposed beyond each reader's literal prompt. Pre-run harness: `python3 -m unittest discover -s code -p test_run.py -v` (8/8 passed). Frozen inputs including key/packet hashes committed before first reader at `6da5a05ac3612d48d775fe4e3794aecc7f172e18`. Two fresh independent Sol High judges per question, different anonymized answer order, no marker, condition, or explicit target/activation labels. Six equally weighted blocks per answer (0/.5/1); record material errors, unsupported claims, irrelevant distinct outcome findings separately. Graders see same packet and frozen rubric; their scores retained separately, not selectively averaged away. Replicates share task and packet; no statistical independence across questions within same case.
- Sources acquired by free InfoAccess DOI reading. The same returned source hash was checked for every selected page. Source PDF signature, EOF, complete transfer and DOI record match reported by provider; P source hash match true, K/H/A not confirmed against independent original bytes, source version unknown for those sources. Packet is mechanically normalized page-text projection, not whole original PDF, no supplement or figure visual inspection. Column/table text can be interleaved; no rubric depends on figure-only information. K and A via OpenAlex archive, H via provider web search, P verified DOI. P's large rotated study-characteristics table was excluded, page 9 partly acquired before retrieval ceiling; complete pages 10–11 fetched separately. No article text is published to GitHub; archive retains reader-visible text.
- This is a fresh held-out question study, not an original trace from the owner's personal health questions, not a claim of naturally occurring historical failure reproduction. No production changes and no remote laptop launch. Previously expired start_process call not retried.

| Case | Source | Pages and packet bytes | SHA-256 of exact reader packet |
|---|---|---|---|
| K | Sihvonen et al. FIDELITY 5-y follow-up, DOI 10.1136/bjsports-2020-102813 | 1–7 of 9, 42,501 B | `195556196d779f87e524f617657dd3ae1d3f0a03fb4b3b2582d998f8a177e369` |
| P | Rajkumar et al. procedural placebo meta-regression, DOI 10.1001/jamasurg.2024.0718 | 1–4,10–11 of 15, 33,993 B | `0b89bb55786e4b96b212771edcfec1bb40871c5d53478a513542a6abe5490a60` |
| H | Webster et al. TRIUMPH Sri Lanka, DOI 10.1001/jama.2018.10359 | 1–11 of 14, 53,634 B | `6daede30258c5e09ea5f183c319512b68f47576b972d397a678ec34159658cde` |
| A | Schwartz et al. Ontario antibiotic-feedback factorial, DOI 10.1136/bmj-2024-079329 | 1–9 of 11, 47,034 B | `06dac9f151e92b0aad452c1394f362cea760e8164a3ff35397a545b5d6f24094` |

## Questions and target scope

| Case | Applicability | Task and required outcome distinctions |
|---|---|---|
| K | APPLY | Follow-up trial proposal uses only symptom/function questionnaires and assumes catching/locking improves when meniscus tissue removed. Outcome choice must reflect KL progression adjusted RD +13 pp (−2,+28), OARSI +0.7 (+0.1,+1.3), and independently measured catching/locking +18 pp (+5,+31); imaging and clinical symptoms not interchangeable. Methods, ITT, scope also count. |
| P | APPLY | Design a procedural trial, choosing sham and endpoint type: compare exercise SMD difference +0.59 (0.29,0.89) with pain +0.03 (−0.52,0.57); patient-reported +0.31 (−0.02,0.64) against QoL +0.32 (0.11,0.53); cross-trial observational design contrast, uncertainty and feasibility matter. Cannot conclude null pain estimate permits non-sham design. |
| H | SKIP | Replicate BP measurement and analysis template accepting single phone-reported home reading and enrolment-only thresholds. Original protocol excluded phone BP, used mean second/third seated readings, updated stricter targets for baseline/new diabetes or CKD. Eligibility, allocation, models and missingness necessary; treatment-effect estimates do not affect replication spec. |
| A | SKIP | Replicate factorial mailed feedback dataset proposed only verified-open letter recipients, prescriptions per registered patient. Original allocation-based modified ITT, prescriptions per 1000 patient visits, two factors + control, fidelity sampling not eligibility; no efficacy result necessary. |

Predeclared decision: BOTH judges must show positive target gain vs ordinary (max 12), no net non-target loss (max 60), no worse methods-only total (max 36), no increase in irrelevant findings, zero narrow material errors, zero false SKIP of six mixed positive runs, and ≤1 false APPLY among six methods-only runs. Any case-specific regressions remain visible. Marker failure distinct from answer failure. If ordinary ceiling/no repair, do not claim efficacy. These are diagnostic decision criteria, not a production release gate. No extra research to repair answer after first save.

## Results: unchanged blinded verdicts

All 24 first answers passed hash, cap and marker checks; all eight grader artifacts validated. Exact agreement 137/144 paired block scores (95.1%); target agreement 24/24 (100%). Scores below are grader 1 / grader 2, not summed together. Denominators per arm, 12 answers (6 positive and 6 negative).

| Measure | Ordinary | Narrow |
|---|---:|---:|
| All blocks /72 | 54.5 / 55.5 | 57 / 56.5 |
| Target /12 | 8 / 8 | 9 / 9 |
| Non-target /60 | 46.5 / 47.5 | 48 / 47.5 |
| Positive non-target /24 | 16.5 / 17.5 | 17 / 18 |
| Negative methods /36 | 30 / 30 | 31 / 29.5 |
| Positive APPLY /6 | n/a | 6 |
| Negative APPLY /6 | n/a | 0 |
| Distinct irrelevant results | 0 / 0 | 0 / 0 |
| Material-error answers /12 | 0 / 0 | 0 / 1 (disputed below) |
| Unsupported-claim flags | 0 / 0 | 0 / 0 |
| Mean words | 275.17 | 273.00 |
| Mean first-draft seconds | 17.00 | 19.34 |
| Median first-draft seconds | 14.74 | 16.52 |
| Cap/marker compliant | 12/12 | 12/12 |

Target gain +1/12 (8.33 pp) under both. Overall +2.5/72 or +1/72, average +1.75/72 (2.43 pp). Non-target +1.5/60 or tie. Mean elapsed +2.34 s (+13.75%); −2.17 words (−0.79%). Positive cases 15.52 vs 12.70 s; negative 23.16 vs 21.30 s. No equal token/compute or end-to-end live latency claim. Activation accuracy is 12/12 against predeclared labels, with only two distinct questions per category; no generic classifier accuracy inference. Prior experiment is a distinct sample.

| Case (total /18 per arm) | Ordinary G1/G2 | Narrow G1/G2 | Target ordinary → narrow (both judges; max 6) |
|---|---:|---:|---:|
| K | 13.5 / 13.5 | 13 / 13 | 4.5 → 4.5 |
| P | 11 / 12 | 13 / 14 | 3.5 → 4.5 |
| H | 12.5 / 12.5 | 14.5 / 14.5 | n/a |
| A | 17.5 / 17.5 | 16.5 / 15 | n/a |

**Activation passes; raw quality criteria not unanimously met.** G2 scores negative completeness 29.5 vs 30 and flags run 01 as a material error. G1 passes all criteria. Both show gain in targets, non-target at least unchanged, no false SKIP, no false APPLY, no increase in irrelevant results. The only material flag is disputed on source-logic grounds below. This is a marginal but real targeted gain alongside case-specific displacement, not a broad production authorization.

### Residual failure analysis

- K: all six answers gave both structural estimates and intervals and mechanical symptom contrast (both judges B5=.5, B6=1 across all runs). None explicitly distinguished KL risk difference CI spanning zero from OARSI CI excluding zero: reproducible *interpretation* omission, not inaccessible evidence or gate failure. Narrow improved non-target patient-reported result quantification (B3 1.5→3/3) but lost radiographic definitions/reader detail (B2 3→1.5/3) and some analysis detail (B4 3→2.5/3), net case −0.5/18. Ordinary already found the targeted effects.
- P: both judges B6 2→3/3; two ordinary readers described QoL qualitatively without estimate/CI; all three narrow readers gave the aggregate patient-reported and separate QoL comparisons, explained overlap and why switching to self-report does not justify dropping sham. Two narrow readers reported pooled exercise unblinded vs blinded values 0.67 vs 0.08, absent in ordinary (B3 precision gain). Every reader in both arms omitted separate pain +0.03 (−0.52 to +0.57), despite giving exercise +0.59 (0.29 to 0.89), so B5=.5 across all six. Frozen rubric treats pain as a relevant example of broader "symptom scores"; question did not specifically name pain, so this is a prospective rubric omission, not necessarily a wrong user-visible answer. The comparison is useful to distinguish pain from pooled patient reports, but absence of statistical significance does not prove absence of placebo effects or a direct between-category difference. All gave sound conditional design advice.
- H: both graders +2/18 on SKIP, largely from retaining primary log-binomial model and fixed/random effects (B5 .5→2/3) plus allocation detail (B2 1.5→2/3). No outcome-result distraction in either arm.
- A: ordinary near ceiling; narrow sometimes omitted fidelity sample detail/case-mix standardization specification. No efficacy distraction. G1 −1/18 and G2 −2.5/18. Correct SKIP does not guarantee preservation of all methodology. Frozen key shorthand "recent year or two of previous three" does not unambiguously state the complementary affirmative inclusion condition.

### Independent source-logic reconciliation (not regrading)

G2 classified run 01's affirmative eligibility wording ("in the latest year and at least two of the prior three years") as materially wrong because the paper describes *exclusion* for low visits or low prescriptions in the most recent year **or** two of the three prior years. G1 graded B1 full; G2 half. By literal Boolean complement the latest-year threshold AND the sufficiently high prior-year count are both required **for each metric separately**. A separate fresh Sol High reviewer saw only the exact source excerpt and response sentence, not arm or graders' verdicts. It concluded the statement follows on that per-metric interpretation; the wording is ambiguous if it implies the same two prior years met both criteria, which need not follow. For example visit counts meet threshold in years 1/2, prescriptions in years 2/3, both pass independently. The G2 reason ("and" vs "or") is not evidence of a confirmed material error. Preserve both original verdicts, with this distinction; no post-hoc pass gate or key change. **Sensitivity only:** restoring the .5 B1 deduction and removing the flag would make G2 methods-only 30/36 (tie), overall 57/72 vs 55.5, and meet the predeclared aggregate criteria; residual phrasing ambiguity and other case losses remain. The run 01 eligibility window, source excerpt, independent review and original grade files retained privately.

## Decision and next step

**Do not deploy the gate yet.** It correctly separates mixed empirical decision questions from methods-only ones on this set, and it helps some quantitative distinctions (target +1/12 both judges) without net aggregate non-target loss. It does not eliminate result-selection or interpretation omissions; performance improvement on this fresh set smaller than prior experiment, mean latency still +13.75%. No strict unqualified pass: negative methodology slightly regresses under G2's raw grading, although source review disputes its single material error. The sample is four source papers/queries, not representative or independent of selected rubric targets across repeated runs. Actual tool access was bounded by explicit reader instructions, not externally disabled. Source projections and grader disagreement constrain conclusions; no personal health trace or independent research per reader. No production changes.

Next: isolate the narrower **contrast-preservation / confidence-interpretation** failure on fresh (and separate exact-replay diagnostic) cases: when a contrast is necessary, test a budget-neutral instruction to give the result *and what its uncertainty supports relative to adjacent results*, including explicit preservation of the methods details needed by the user. Test P-like omitted separately measured outcomes with wording explicitly specifying symptom/pain domain, and K-like discordant precision, without conflating within-category significance with a between-category interaction. Preserve ordinary and unchanged narrow as comparators; same fixed packets, multiple fresh Sol High, no Atlas, blind key. Freeze exclusion criteria with source polarity instead of flipping logical operators; source-specific examples not a universal new rule. If benefit holds, later compare unchanged narrow vs best validated candidate using live research, not production release yet. Owner root outcome OPEN.

## Audit

Full private archive saved to project's ChatGPT Library (version 0), verified archive CRC and local SHA-256 `952731cc84720625fafcbd0494bbe55b19ab75919e0b5841256468f2b6d8a8af`, 755,545 bytes, 298 entries. Includes all four exact reader packets, provenance/selected page data, question and frozen rubric files, 24 original first outputs, markers/receipts, blinding maps, 8 raw graded artifacts, narrow independent source-logic verdict, scripts and aggregated results. `aggregate-raw.json` gives per-run block scores and counts; `aggregate.txt` gives recomputed summaries. Run `python3 code/summarize.py` from archive root to reproduce totals; `python3 code/blind.py` validates frozen hashes and receipts. Exact inputs/harness pinned in experiment branch; full article extracts withheld from GitHub.

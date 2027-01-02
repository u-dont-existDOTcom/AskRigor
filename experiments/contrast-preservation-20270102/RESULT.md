# Isolated contrast-preservation and calibrated interpretation experiment

**Decision: predeclared comparison against unchanged narrow passes; no demonstrated held-out target advantage over ordinary answering. No production change.** Root owner outcome OPEN: improve first-answer quality efficiently. This experiment followed the [mixed-gate stress test](https://github.com/u-dont-existDOTcom/AskRigor/blob/972a19415a7bdbc539a00086436fc8f0346501ab/experiments/mixed-gate-20270102/RESULT.md). The two previously failing cases were recovered byte for byte from the retained audit ZIP; two distinct new questions were frozen before first answers. No original personal health question was used; questions are research-methods hypotheticals, not medical advice.

## Design and integrity

- Ordinary, unchanged narrow, modified contrast-preservation rule; 4 cases × 3 arms × 2 independent fresh GPT-6.2 Sol High first answers = 24. All 24 actually completed; no revision/replacement. Identical question and source packet bytes per case, common 285 whitespace-word ceiling, no further evidence/Atlas/AskRigor/web/memory retrieval for readers and judges (instruction-scoped, not capability-level enforcement). Eight fresh independent blind judges, two per case, different anonymous order, frozen six-block rubric (0/.5/1), target/activation/arm not disclosed. All original adjudications preserved. Source acquisition separated from answering.
- Predeclared design, prompts, source metadata/hashes, harness and key hashes committed before reader launch at `073a87538e8fc5adfac24a258389eff9041ef415` and read back. All eight harness unit tests passed. All 24 packets, questions, instructions and answer hashes verified, caps passed (max 284), all 16 rule markers APPLY, none SKIP (all cases intentionally APPLY). Reader receipts: `reader-receipts.json`. No negative applicability case: this is isolated selection/interpretation, not another activation validation.
- The exact unchanged narrow wording matches previous pinned bytes SHA-256 22d0707ce86c392de0e628be5b8c5448694055f8384cbec75777eaf672ace639. Modified SHA-256 4fb42261dbe5b28da9c781390832a3d6e5c075760c94a62288de62190a491422. Identical activation criterion and marker; only extraction instruction replaced. Same maximum answer length, no bonus step. Not equal inference tokens; observed wall seconds from packet load to first save, excluding startup, acquisition and grading.

| Case | Status and question | Source DOI | PDF projection / packet bytes | Reader packet SHA-256 |
|---|---|---|---|---|
| K | Exact diagnostic: FIDELITY structural vs patient-reported outcomes, catching/locking | 10.1136/bjsports-2020-102813 | original 1–7 of 9, 42501 | 195556196d779f87e524f617657dd3ae1d3f0a03fb4b3b2582d998f8a177e369 |
| P | Exact diagnostic: sham/no-sham estimates across outcome categories | 10.1001/jamasurg.2024.0718 | original 1–4,10–11 of 15, 33993 | 0b89bb55786e4b96b212771edcfec1bb40871c5d53478a513542a6abe5490a60 |
| X | Fresh: cognitive functional therapy vs group exercise/education; disability vs pain; completer claim | 10.1136/bjsports-2019-100780 | 1–7 of 9, 49721 | 8203f867a707c7144aa6d9fedf5aa0c15f0d75227e601de310ba7ac3a7570cad |
| Y | Fresh: DAPA-HF background glucose-lowering treatment; interaction vs subgroup significance; relative vs absolute insulin benefit | 10.2337/dc20-1402 | 1–9 of 18, 11892 | 79ce68f4a0eec517e304d779eaac6af2fc8b57051644d8700b406ed2604347f0 |

Original diagnostic archive SHA-256 952731cc84720625fafcbd0494bbe55b19ab75919e0b5841256468f2b6d8a8af; materialized from its retained exact Library version, verified. X/Y free InfoAccess DOI page text and table projection, whitespace runs collapsed; same returned source hash throughout all selected pages, signature/EOF/transfer/DOI match reported, independent source hash not confirmed, source version unknown (Y repository manuscript warns of potential version differences). Selected pages, not complete PDFs or supplementation; no figure-only facts scored. Raw article text and answers stay in private audit.

## Results (both graders individually)

Each entry is judge 1 / judge 2, per arm, not averages. Diagnostic and fresh subsets each max target 8, non-target 16, total 24. Combined max target 16, non-target 32, total 48. Eight answers per arm.

| Subset and score | Ordinary | Unchanged narrow | Modified contrast |
|---|---:|---:|---:|
| Diagnostic target /8 | 6 / 6 | 6.5 / 6.5 | 6.5 / 7.5 |
| Diagnostic non-target /16 | 10 / 10 | 11 / 11.5 | 12 / 12.5 |
| Diagnostic total /24 | 16 / 16 | 17.5 / 18 | 18.5 / 20 |
| **Fresh target /8** | **8 / 8** | **7.5 / 7.5** | **8 / 8** |
| Fresh non-target /16 | 13.5 / 13 | 11 / 11 | 13.5 / 13.5 |
| Fresh total /24 | 21.5 / 21 | 18.5 / 18.5 | 21.5 / 21.5 |
| Combined target /16 | 14 / 14 | 14 / 14 | 14.5 / 15.5 |
| Combined non-target /32 | 23.5 / 23 | 22 / 22.5 | 25.5 / 26 |
| Combined total /48 | 37.5 / 37 | 36 / 36.5 | 40 / 41.5 |

| Case | Ordinary target /4; total /12 | Narrow target /4; total /12 | Contrast target /4; total /12 |
|---|---|---|---|
| K | 3/3; 8/8 | 3.5/3.5; 9.5/9.5 | 3.5/3.5; 10/10 |
| P | 3/3; 8/8 | 3/3; 8/8.5 | 3/4; 8.5/10 |
| X | 4/4; 12/11.5 | 4/4; 10/10 | 4/4; 10.5/10.5 |
| Y | 4/4; 9.5/9.5 | 3.5/3.5; 8.5/8.5 | 4/4; 11/11 |

No unsupported claims, material errors, or irrelevant empirical findings recorded by either grader in any arm. Exact block agreement 139/144; target agreement 46/48. Disagreement retained, not adjudicated into forced consensus. All activation markers expected APPLY. Predeclared fresh-vs-narrow criterion passes: +0.5/8 target each, +2.5/16 non-target each, no added flags, correct markers. This is only the stated relative criterion. Ordinary fresh target was already ceiling; relative improvement recovers a deficit introduced by the unchanged narrow instruction, not a new target improvement vs ordinary. Modified fresh total is equal to ordinary for judge 1, +0.5 for judge 2. X itself regresses in non-target vs ordinary (missing arm counts and/or comparator dose/assessment). Two fresh cases, two replicates per condition; not a statistical generalization.

## What changed and what did not

- **K:** both modified and unchanged narrow recovered full structural uncertainty interpretation once out of two, versus neither ordinary run. All supplied the two radiographic estimates, and one run per conditional arm still treated their uncertainty together rather than differentiating the interval including zero from the positive OARSI interval. The historical universal failure did not reproduce universally in the contemporary unchanged control; do not attribute the new partial recovery to the modified wording. Modified restored an additional radiographic method detail in one run; population coverage remains incomplete.
- **P:** actual pain estimate +0.03 (95% CI −0.52 to 0.57) was absent in both ordinary and both unchanged narrow answers; present with interval in BOTH modified answers, along with exercise +0.59 (0.29 to 0.89). This is direct evidence of improved result selection on an exact diagnostic replay, no new sources. Both gave the broad caution against inferring category differences from significance alone. Judge 1 gave B5 partial because neither explained the specific pain interval's uncertainty or its implication; judge 2 gave full because correct intervals, general warning and sham recommendation conveyed it. Both raw grades remain. The original question asked symptom scores, not pain explicitly; recovery is informative, not proof all natural questions need it.
- **X:** all six answers gave both primary outcome contrasts and sensitivity/completer interpretation at full target credit. Ordinary had stronger coverage of methodological replication details. Explicit question requested both outcomes and robustness, helping explain ceiling; not a harder omission case despite mixed-method complexity.
- **Y:** all six gave HRs and intervals plus interaction P=.39 and the insulin NNT, time and absolute/relative distinction. The sole unchanged-narrow half-credit target was for not explicitly stating that nonsignificant interaction does not prove equivalence. Both ordinary and modified answered that limitation. Thus the +0.5 fresh target is calibration detail, not recovered missing estimate. Narrow missed other methods; modified recovered much of this coverage. No universal claim about drug effectiveness or treatment instructions is implied.

| Cost metric | Ordinary | Narrow | Contrast |
|---|---:|---:|---:|
| Mean words (cap 285) | 270.12 | 270.12 | 269.25 |
| Mean first-save seconds | 18.11 | 21.14 | 22.60 |
| Median first-save seconds | 14.94 | 17.31 | 18.81 |
| Fresh mean seconds | 20.35 | 24.12 | 20.91 |
| Diagnostic mean seconds | 15.88 | 18.16 | 24.29 |

The word ceiling is preserved; overall mean wall time increases 1.46 seconds vs narrow and 4.49 vs ordinary, while fresh mean decreases vs narrow. Small heterogeneous run sample and scheduling overhead; not a validated runtime/tokens claim.

## Decision and next experiment

Keep contrast-preservation as a development candidate, not deployed or shown superior to ordinary on fresh target extraction. The recurring bottleneck is *allocation of limited answer space to all requested parts* rather than activation or simply collecting more estimates: ordinary was at target ceiling on explicit questions, while the extra prioritization could displace methodological details. The modified instruction improved selection on a previously reproducible omission, but interpretation still intermittent. Further wording alone is unlikely to establish the owner's outcome.

Next: isolate question-grounded answer allocation (compact in-scope checklist of requested decision and methodological parts, then fill with source-supported contrasts under unchanged answer budget, no extra final text/Atlas). Compare ordinary, unchanged contrast candidate, and this allocation alternative on new harder mixed questions with genuine baseline selection omissions; use a separate development screen and unselected confirmation set, not answer-key hints, equal packets and multiple fresh Sol High runs. Score separate selection and interpretation plus all requested methods, and compare explicitly to ordinary; verify latency, no extra research. Do not alter production until direct advantage demonstrated.

Reproduce with `python3 code/test_run.py`, then `python3 code/setup.py` on a fresh directory with exact frozen inputs (private audit), fresh readers, `python3 code/blind.py`, then independent judges and `python3 code/summarize.py`. Public numeric files and harness are not a substitute for private original evidence.


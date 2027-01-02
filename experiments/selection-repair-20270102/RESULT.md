# Isolated repair of reproducible evidence-selection omissions
**Completed 2027-01-02. Development signal positive on primary omission; secondary result inconclusive; matched allowance, not equal realized cost. No production adoption.**

## What was tested

Parent owner goal: best later-answer evidence in the first answer efficiently. User requested an isolated budget-neutral repair using multiple fresh Sol High runs, identical evidence packets and no Atlas. This follow-up uses the two exact experimental inputs from the [prior recurrence test](../exact-trace-recurrence-20261231/RESULT.md). They are incident-derived reconstructed health questions, not the original model-visible personal-conversation traces. The previous private archive was verified (SHA-256 6c9c9ab961d1e615309a98a958b5994a5761fd9d1bc602c493b74ae00ed00e5d); ordinary text reads recovered the exact packets, questions, common prompt and keys, each matching the prior manifest byte for byte. Original evidence availability is unchanged.

Three fresh gpt-6.2-sol high runs per arm per case (12 independent readers, no conversation fork). Every run read the same case packet and question and used the same common 650-word instruction; the repair appends only [one source-agnostic rule](candidate.txt) to identify question-relevant measured distinctions including tested comparisons/interaction results and reserve space for their actual findings/limits before general synthesis. No separate extraction output, extra search or revision. No source-specific target clues, previous answers, prior grades or keys in writer instructions. No Atlas, AskRigor, web, memory, or external evidence. Same model/effort/word budget, actual provider tokens not exposed or controlled. Randomized session dispatch; elapsed includes input tool/read/synthesis to saved first answer, not grading or setup. All twelve receipts and frozen outputs verified; five integrity tests passed (normal, mutated packet, mutated instruction, over-limit answer, pre-existing answer). The prior C1 recurrence was 0/3 full, 3/3 zero; C3 1/3 full, 2/3 half.

## Results

Independent fresh Sol High graders received the frozen question/packet/key and anonymized first answers in different order. Both independently graded six answers per case; 72 block ratings per grader, 70/72 exact agreement (97.2%). All 60 non-target ratings per grader agreed and were full. No material errors or unsupported claims flagged. No separate external extraction output or second answer revision. Scores out of 1 for target and six for whole answer.

| Case / arm | Target, each run | Target total / 3 | All blocks / 18 |
|---|---|---:|---:|
| Primary C1 ordinary | 0, 0, 0 | 0 | 15 |
| Primary C1 repair | .5, 1, 1 | 2.5 | 17.5 |
| Secondary C3 ordinary, strict | .5, .5, .5 | 1.5 | 16.5 |
| Secondary C3 ordinary, scientific-core reading | 1, .5, 1 | 2.5 | 17.5 |
| Secondary C3 repair (both graders) | .5, 1, .5 | 2 | 17 |

Primary C1 (medical crowdsourcing, B6): both graders found that all three baseline answers missed the separately measured competition moderation of content-to-selection associations; the repair found the result in two full-credit cases, and the third reported the modeled variables and mixed interactions but missed the direction. This is selection/perceived-helpfulness evidence, not evidence of clinical benefit. Other blocks were 15/15 in each arm and all previously incident-targeted blocks retained. Fresh baseline reproduced the prior 3/3 complete omission. Full target credit improved from 0/3 to 2/3; complete omission fell from 3/3 to 0/3. The repair still missed part of the target once.

C3 (seaweed arsenic, B3): both graders scored repair .5, 1, .5. The two grader disagreements concern two baseline drafts: both explicitly conveyed the dominant arsenic category and negligible measured inorganic arsenic for nori and kombu, but omitted explicit brown-kombu/group-total context. One grader counted the scientific core as full, another read the frozen full criterion literally as also requiring that contextual distinction. Reconciliation retains both and labels the strict scores primary; the frozen key's half category does not exactly specify this intermediate combination. On the scientific-core interpretation, baseline outscored repair by .5/3; on strict wording repair gained .5/3. No consistent secondary benefit, and the initially recurring category-versus-subtype omission persisted in two candidate drafts. Do not equate this with a scientific falsehood.

Combined: strict baseline 31.5/36 vs candidate 34.5/36 (+3, +8.33 percentage points); scientific-core baseline 32.5/36 vs candidate 34.5/36 (+2, +5.56 pp). Target-only strict 1.5/6 vs 4.5/6, scientific-core 2.5/6 vs 4.5/6; combined non-target 30/30 in both arms. Independent judgment ranges preserved in [raw aggregate](aggregate-raw.json).

## Realized cost

| Case | Baseline mean words | Repair mean words | Baseline mean elapsed | Repair mean elapsed |
|---|---:|---:|---:|---:|
| C1 | 219.67 | 278.00 (+26.6%) | 13.34 s | 20.73 s (+55.5%) |
| C3 | 410.67 | 425.33 (+3.6%) | 22.14 s | 21.18 s (-4.3%) |
| Combined | 315.17 | 351.67 (+11.6%) | 17.74 s | 20.96 s (+18.2%) |

Total words 1,891 vs 2,110; answer length cap not binding. Reader-stage means are across 6 runs per arm; different concurrent session load may affect elapsed. Not a token/compute measurement and not equivalent to live research latency. Candidate costs more in realized length and time, especially exactly where it helps; nominal allowance was budget-neutral, realized cost was not. These are small selected development cases, not population-level estimates or a causal estimate of cost.

## Decision and precise next action

The preregistered development signal passes: C1 full in >=2/3 and improved over reproducible baseline, combined targets gain under either grading interpretation, no other block loss or new error flags. Unlike broad retention/checklist experiments, this specific instruction attacks the reproduced selection omission with a concrete improvement at fixed evidence. But C3 did not improve reliably, and the primary case incurred appreciable time/length cost. **Do not adopt globally or call this a true realized-budget-neutral repair.** Keep as a candidate. Next: prospectively freeze fresh held-out omissions (ideally verified naturally occurring personal health first-answer failures with actual pre-answer tool payloads; otherwise clearly label test-derived traces). Test the same single rule against multiple fresh identical-input Sol High baselines, with prospective target relevance and separately measured recovery, other-block losses, error flags, elapsed and words. If genuine held-out benefit, run a compact/triggered allocation variant requiring reallocation of existing answer space and compare realized costs; no generic global checklist or production change yet. The prior unresolved personal-chat evidence boundary remains unchanged. No Atlas access. No missing portions reconstructed.

## Audit and durable checkpoint

Private audit archive (original frozen packets/questions/common/key, all 12 first answers, instructions, manifests, start/finish receipts, blind mapping and raw four grader outputs, scoring reconciliation, design, scripts and aggregate) transferred to the authorized owner laptop, directory mode 700 and archive mode 600, SHA-256 verified: 2ade2e8044a82c4a96e33f8b652008ba6e19f29338caca2344d9f5fd1a3f2fb9; archive listing 113 entries. Duplicate packet/question and blinded-answer copies are reconstructible exactly from the preserved inputs and mapping; the private archive README describes this. Only deidentified per-block metrics and experiment design/code committed to the isolated development branch. The original archive remains intact. Five focused runner tests passed. This is experimental evidence, not a deployment or production fix.

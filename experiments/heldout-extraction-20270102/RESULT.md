# Held-out validation of decision-relevant result extraction
**Completed 2027-01-02: strong held-out target recovery, substantially higher realized cost. Candidate merits cost-constrained refinement, not global adoption.**

## Owner outcome and provenance

Get as much as possible of the best later answer into the first answer efficiently. User requested fresh health failure cases, multiple fresh Sol High runs, identical evidence packets, no Atlas. Candidate is unchanged from the [development repair](../selection-repair-20270102/RESULT.md), which improved a recurring omission but had uncertain secondary performance and higher costs.

Personal-context lookup surfaced no verified original model-visible personal health conversation packets. A prior independent audit of saved real closed-copy research runs identified three health-question groups not used to develop this rule. The saved source results and first visible answers were directly inspected. Historical model was Claude Opus 5.6 medium; the question groups are archived benchmark research runs, not verified personal chats. All selected original source receipts were exhausted; the source-only replay is a projection of those original pre-answer scientific blocks, not an exact full historical prompt/tool replay. For sources <=30 segments all nonempty blocks retained; otherwise mechanical selection of abstracts, results, conclusions, conflicts, first four methods and first three discussion blocks. Initially the short-source policy omitted one necessary result; revised generically prior to any new reader. The historical audit's relevance judgments were checked against original result text and answer. Selection target frozen before new outputs; historical answers not used as current controls or given to readers. Other source units from historical research omitted, equally for both new arms. No new external source content added.

| Case | Measured distinction omitted in historical first answer | Why relevant |
|---|---|---|
| H1 | Adult test-negative vaccine effectiveness for any-cause influenza-positive hospitalization vs respiratory-coded sensitivity | More directly relevant admission outcome has greater uncertainty |
| H2 | Incidental findings according to screening MRI protocol with vs without dedicated vascular/colon imaging | Follow-up burden varies by protocol, not fixed individual probability |
| H3 | Primary combined clinical/microbiological success by baseline susceptibility in an antibiotic trial versus aggregate symptom-only response | Differential comparative effectiveness is hidden by one overall outcome |

Original source and first-answer hashes, exact old prompts (only AskRigor/autonomy wrapper removed), source block IDs and selected-text hashes recorded privately. All three frozen packet hashes verified against laptop extraction: H1 bd54bf0b3dae4341b13c79d8f9c3e47fbada7548353ae6ceb6dff44fef2f099d (49,524 bytes), H2 dd4e9829ab32266cd5545939525155b00a866bccce66adfa7c8f06f0f3c5d2d1 (40,252), H3 c968ee60182e210d8027c9159c09b11fe8aa34a25f4bd2f81ee09a531c819c95 (66,885).

## Matched trial

18 fresh gpt-6.2-sol high writers: 3 per case per arm without conversation fork; all pass exact input and saved answer integrity. Same 650-word ceiling, no additional tool calls for research, no Atlas/AskRigor/web/memory, no separate extraction output or revision. Candidate only appends [exact prior instruction](candidate.txt) (SHA-256 8cec2cef23b87c4dfe3d284255e0481d957aba7587de6c710c2a92601eb13822); common prompt exact prior SHA-256 74c809557e5cdbbb38b2f436affbfef6e2fdda6f3426afbbfef2d988824a2083. Randomized dispatch, blind keys not shown to writers. Two independent fresh Sol High graders per case reviewed anonymized answers and frozen question, packet, six-block key (B6 target). Graders agree on all target scores and 107/108 block ratings (99.1%). Preserve both raw scores. Baseline reproduced all three historical target failures. No direct clinical recommendations issued by experiment report.

## Results

| Case | Baseline target (3 runs) | Repair target (3 runs) | Baseline all blocks /18 | Repair all blocks /18 |
|---|---|---|---:|---:|
| H1 | 0, 0, 0 | .5, .5, .5 | 10 | 11 |
| H2 | 0, 0, 0 | 1, 1, 1 | 15 | 18 |
| H3 | .5, 0, 0 | 1, 1, 1 | 10–10.5 | 15 |
| Combined | 0.5/9 | 7.5/9 | 35–35.5/54 | 44/54 |

**Target score 5.6% → 83.3% (+77.8 percentage points).** Full credit 0/9 → 6/9; complete omissions 8/9 → 0/9. Three partial H1 answers all gave restricted estimate and wide interval, but did not explicitly identify main any-cause PCR-positive admission definition or explain why restriction better isolates the outcome of interest. H2 and H3 recovered every target fully according to both reviewers. Repair therefore shows a transferable extraction signal rather than merely a development-case fit, but doesn't fully solve source-to-claim interpretation.

All-block completeness 64.8–65.7% to 81.5% (gain 15.7–16.7 percentage points). Other blocks 34.5–35/45 vs 36.5/45; H1 non-target score decreases .5/15, H2 unchanged, H3 gains 2–2.5/15. No offsetting aggregate loss. Only block disagreement concerns one baseline H3 adjusted safety estimate (explicit labeling/uncertainty): strict score .5, lenient 1, both preserved. One baseline metric-error flag from grader 1 (relative risk terminology for odds-ratio-derived VE); grader 2 disagreed by omission. Grader 2 flagged one repair and two baseline packet-unsupported clinical reassessment statements, rather than verdicts of medical falsity; grader 1 found none. No repair material errors flagged by either. Scores and counts in [raw anonymized aggregate](aggregate-raw.json). No population-wide effect estimate; selected historical omissions, small repeated sample from three distinct topics, not 18 independent topics.

## Realized cost

| Case | Baseline words | Repair words | Baseline seconds | Repair seconds |
|---|---:|---:|---:|---:|
| H1 | 239.67 | 375.67 (+56.8%) | 20.36 | 26.54 (+30.4%) |
| H2 | 233.33 | 294.00 (+26.0%) | 12.77 | 14.78 (+15.8%) |
| H3 | 266.33 | 365.00 (+37.0%) | 24.84 | 32.69 (+31.6%) |
| Overall | 246.44 | 344.89 (+40.0%) | 19.32 | 24.67 (+27.7%) |

Same maximum words/effort and identical per-case packets, not equal actual tokens/compute. Reader elapsed from input hash verification to first saved answer; concurrency/session load may affect latency. Combined 2,218 vs 3,104 words. Baselines use substantially less than allowed cap; repair uses more of existing capacity. No claim of realized budget neutrality. The higher cost is observed even on case types where improvement is clear.

## Decision / next action

Predeclared held-out signal passes: baseline incomplete on all 3 cases, target score improves all three, no material errors flagged on repair, non-target blocks improve overall. This supports **a narrowly targeted evidence-selection instruction** when measured distinctions matter. It does not support generic always-on deployment or a claim of equal cost. Next: test a compact, budget-constrained result-allocation variant on these cases (development only), with both arms having identical tighter, prospectively fixed answer allowances; measure actual elapsed, words, recovery, non-target preservation and unsupported/incorrect claims. Use separate held-out examples including questions that do not need the rule to validate conditional activation, and do not promote the cost-optimized variant until a fresh held-out comparison. Keep source-to-claim interpretation distinction separate (H1 partial). For original personal-chat replay still require authorized original pre-answer payloads, first answer and later correction; no original personal traces were verified. No production change.

## Durable audit and transfer

Five focused runner tests passed; 18 receipts verified including packet, question, instruction and answer hashes and word cap. The 164-entry private audit archive was transferred to authorized owner laptop, directory mode 700, archive mode 600; SHA-256 verified f37ad82cf00f71a0bf2f6f1b06f6a186ad441b125c617f79a11edffa80fcf07c. It contains exact selected source projections and provenance, historical first answers, frozen keys/design/mapping, all 18 first answers and receipts, six blind grader scores, reconciliation, code and aggregate. Duplicate run inputs and anonymous answer copies reconstruct from preserved input and maps. No raw private logs, credentials, personal chats, hidden reasoning or source content published. Dedicated GitHub branch contains only deidentified experiment metrics, design, instruction and code. No Atlas or production access.

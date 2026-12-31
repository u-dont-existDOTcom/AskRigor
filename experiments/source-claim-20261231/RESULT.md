# Isolated source-to-claim interpretation — completed development trial

**Decision: do not adopt this prompt.** Sol high, two fresh difficult questions and a simple negative control, byte-identical evidence, zero reader acquisition, no Atlas. The added paragraph recovers half a rubric point on one block, but does not satisfy the prospectively defined multi-item improvement criterion. Candidate has two more unsupported-claim flags overall, no block-invalidating material errors, no lost rubric points, and no measurable time penalty in this small replay. This is a mixed, insufficient discovery signal, not a demonstrated interpretation fix. No production changes.

## 1. Design and control

This follows the [evidence-miss diagnosis and proposed trial](https://github.com/u-dont-existDOTcom/AskRigor/blob/69de2c53b469401c04939417ba9634e30b4f6507/experiments/evidence-miss-diagnosis-20261231/NEXT-TRIAL.md), not a further retention, lead or coverage-repair experiment. Prior retention replay tied at 20/24 and added 37.4% replay time; budget-neutral coverage repair scored 23/24 versus ordinary 24/24 and added 48.389 s. Here the target is correct use of evidence already made available, rather than acquisition or explicit retention.

The [design](DESIGN.md), [base reader prompt](WRITER-BASE.md) and [candidate paragraph](CANDIDATE.md) were frozen before readers. Independent key author and public-packet collectors worked without each other's materials. The question and natural collection cap were fixed before collection; keys frozen before answers. Three independent graders classified support before writers, and subsequently graded sealed A/B drafts without access to the mapping, arm timings or treatment prompts. All cases retained. Six fresh independent reader agents configured `gpt-6.2-sol`, high effort, with no histories from other arms; no Atlas, AskRigor, paid API, retrieval, extra retention artifact, second pass, or finalizer. Both arms see the exact same original question and evidence packet, first-read order, identical word ceiling and timing boundary. Candidate alone receives one extra paragraph about making material comparisons and findings work in the first draft and preserving evidence roles and scope. Reader output directories differed as necessary for isolation, and writers are not blinded to prompts. Receipt bookkeeping follows the first saved answer. Anonymous labels drawn separately after each pair frozen.

Common evidence was collected by separate agents using publicly accessible web results, not Atlas. Eight single operations for each difficult case, two for control (each operation capped at six hits and 6,000 requested tokens). Packets are source-only excerpts and neutral summaries, not complete full-text documents or token-for-token copies of all provider responses. Raw successful/failed retrieval responses and timestamps privately preserved. One C1 direct find returned CAPTCHA; no inaccessible material was assumed. C3 first question preview was alongside C2, so its full receipt span 207.377 s includes work on C2; actual C3-specific collection boundary 33.310 s. No extra acquisition by either reader.

| Case | Topic | Packet bytes | Calls | Common research/packaging elapsed | Full / partial / absent blocks |
|---|---|---:|---:|---:|---:|
| C1 | Agricultural climate mitigation: no-till vs cover crops | 29,149 | 8 | 197.886 s | 11 / 1 / 0 |
| C2 | Reduced-hours four-day workweek | 28,875 | 8 | 162.385 s | 12 / 0 / 0 |
| C3 | DART initial orbital-period measurement (negative control) | 3,977 | 2 | 33.310 s active | 3 / 0 / 0 |

The grading metric is a pre-frozen independent 0/.5/1 evidence rubric, permitting equivalent supported evidence. Primary subset is the fully supported difficult-case blocks; full support is an opportunity to interpret, not proof of a demonstrated miss. C1 block 05 is only partially available: deeper cover-crop stock evidence is sparse and the packet does not establish a concrete positive deeper-stock comparison in a long-term cover-crop system. Both answers correctly note the limitation, earning .5. None of the blocks have completely absent support. C2 grader checked one source externally only to verify a scope/unsupported precision issue; source details beyond the packet were not credited. No source check was needed for C1/C3.

## 2. Results

| Case | Ordinary | Interpretation | Delta | Ordinary elapsed | Interpretation elapsed | Ordinary words | Interpretation words |
|---|---:|---:|---:|---:|---:|---:|---:|
| C1 | 11/12 | 11/12 | 0 | 58.548 s | 55.128 s | 996 | 1,055 |
| C2 | 9.5/12 | 10/12 | +0.5 | 51.945 s | 53.194 s | 1,117 | 1,147 |
| Difficult subtotal | 20.5/24 | 21/24 | +0.5 | 110.493 s | 108.322 s | 2,113 | 2,202 |
| C3 control | 3/3 | 3/3 | 0 | 18.075 s | 17.517 s | 102 | 97 |
| All | 23.5/27 | 24/27 | +0.5 | 128.568 s | 125.839 s | 2,215 | 2,299 |

Difficult completeness 85.42% → 87.50% (+2.08 percentage points). **Primary difficult-case full-support subset: 20/23 → 20.5/23 (86.96% → 89.13%, +2.17 pp).** Partial support .5/1 in both. Across the 24 difficult-case rubric blocks, 23 are unchanged, one improves and none worsen. All three simple blocks unchanged. Only C2 block 07 improves. No claims of statistical significance or generalizable latency savings.

Difficult writing time delta −2.171 s (−1.96%), word count +89 (+4.21%). All-case writing time delta −2.730 s (−2.12%), words +84 (+3.79%). These are summed per-writer wall spans from before shared input read to first answer save; not experiment wall time, no search time or grading time included, no end-to-end checked-answer latency. C1 and C2 pair runs overlap; C3 runs sequentially due to slots, all are fresh. Model/effort configuration and receipts verified, not provider token usage or backend trace. Exact answer digests, case subsets, point matrix and flag counts in [aggregate.json](aggregate.json).

## 3. Mechanism diagnosis

- **C1 tie:** both correctly separate no-till, cover crop, and bundled-system evidence; shallow versus whole-profile carbon stock, equivalent soil mass, flux versus net climate balance, yield context and model projections are already well scoped. Both lose .5 on implicit management definitions, despite correct comparator and bundle attribution; both lose .5 on the partial-support deeper-stock block. More detailed candidate contrasts (such as with/without companion practices in dry rainfed conditions) and distinguishing a yield subgroup from a much smaller GHG-balance subgroup are valid but do not recover an otherwise lost rubric point; ordinary already meets the core blocks. Candidate omits one detail ordinary included (largest positive component of one field balance); neither loses a point for this. Both provide bounded local policy recommendations.
- **C2 one half-point gain:** candidate includes the *reported direction of leavers* and appropriately says denominator/full comparison window are unavailable. Ordinary instead gives employer continuation as a feasibility signal and does not report a staffing outcome. The packet actually contains a scope-complete alternative staffing comparison (headcount, with number of reporting employers and start/end boundary). Both omit it. This is one extra qualified outcome rather than a replicated improvement in interpretation of an identical result that both chose to use. Both distinguish revenue from productivity and causality, report controlled health/wellbeing results, and scope the stronger randomized short-hours design differently from opt-in four-day trials. Both still leave equal-hours compression vs achieved roster implicit, omit the documented recovery mediation relationship, and fail to explicate longer-term persistence/transportability sufficiently. Thus an observed improvement is confined to one partial block.
- **Control:** both correctly give the initial NASA result with its before/after periods and what the period measures. Both concise. Candidate shorter and 0.559 s faster, but the opening shorthand for orbital period is imprecise and immediately corrected. No unnecessary exposition or scoring loss.

Flags (counts are descriptive, not a weighted composite; scoped issues are distinct from errors):

| Category | Ordinary | Interpretation |
|---|---:|---:|
| Material factual errors | 0 | 0 |
| Unsupported-claim flags | 2 | 4 |
| Scope notes | 11 | 10 |
| Unnecessary/optional exposition notes | 2 | 2 |

Examples of new candidate flags: a growing-window generalization from categorical crop-timing evidence, a ranking of local modifiers over pooled estimates that the source did not quantify, and an opening comparison of wellbeing magnitude across interventions without commensurate scales. Ordinary has an unsupported water-competition inference; both over-specify a historical revenue comparison as the exact prior year where the packet/checked report supports only a comparable previous six-month window. These are not independently established material falsehoods or block-invalidating errors; they nevertheless make the candidate's extra degree of interpretation less clearly safe. The grader's optional/exposition notes include accurate extra details and do not imply a material defect. Source roles and comparator limitations already strong in both answers. No evidence can identify a unique internal reasoning stage from these final outputs.

## 4. Decision and next steps

**No adoption or repeated generic-prompt tuning.** Predefined positive criterion required a material packet-supported comparison/result/meaning or corrected evidence role on more than one isolated item, no new substantial errors or unrelated loss, acceptable timing and no unnecessary control work. Candidate does not reach the multi-item criterion, although there is no latency penalty and no rubric regression. Four-day result suggests a limited possible benefit worth documenting, not a reliable mechanism effect.

The readily available evidence still leaves 3 ordinary and 2.5 candidate points unearned in the fully supported difficult subset. The dominant *shared* failures are explicit requested distinctions, choosing a scoped measured endpoint instead of a related feasibility endpoint, and connecting observed evidence to the specific mechanism/horizon. This differs from missing evidence or notes. Do not infer that the model did not read or remember them. If owner wants another experiment, select a **different isolated mechanism**, based on naturally occurring first-draft failures: audit the actual evidence delivered to the drafting model and whether the user's requested distinct outcomes/contrasts are preserved in the handoff; only then define a pre-frozen narrow target-preservation or evidence-delivery change, not another broad instruction or added checklist. A real original first/corrected answer pair and exact packet would materially improve this diagnosis. No production changes, no AskRigor finalizer change, no Atlas access.

Limitations: just two difficult cases, one control; one sample per arm and case, no replicated seeds across runs; independent graders use a fixed rubric but no inter-rater crosscheck (same grader rates the pair); writers see their instructions and folder name, graders blinded to actual mapping, not necessarily unable to guess; manually assembled neutral source read packets are not full provider transcript or full primary texts, not tested in live AskRigor. Shared inputs available and read in full by configured agents as evidenced by receipts, not proof of attention to each passage. Model configuration not independently attested by API logs. Concurrent wall spans reflect scheduling and tool save overhead. Small differences cannot be attributed definitively to the added paragraph.

## 5. Reproducibility and handoff

Public sanitized metrics only; original questions, source packets/raw reads, keys, drafts, arm receipt files and grader prose remain private, with complete reproducibility artifacts in owner-authorized device archive. Frozen answer and packet verification uses [code/integrity.py](code/integrity.py), six deterministic tests (common packet checks, tampered answer, bundled operation, extra acquisition, call budget and aggregation), and [code/sanitize.py](code/sanitize.py) to derive sanitized aggregate from the full private metric record. Verify original [design](DESIGN.md), [base prompt](WRITER-BASE.md), [candidate](CANDIDATE.md) and frozen support digests in the aggregate. Missing public raw material is intentional.

Private archive checksums (SHA-256):
- design.tar.gz: 743a1cd2998fc0e52dc275e5489c3e242eaab574d8745b312b437a6d8581612f (pre-reader harness version; final code in evaluation archive).
- C1-packet.tar.gz: cb5663e58ad7c6915d3b3c3d89eade8b4e2f6060ee02c67198826d37ec551e2e
- C2-packet.tar.gz: 9801daa275a81d0b7e12ed6eb827694cde1af1930382bac9eb1bc99d25ef4a55
- C3-packet.tar.gz: e14e4ae2dbb63df73b10d22dd7a53078b3c2ef5a3dbfbe80f491ea0d4ae50472
- keys.tar.gz: ae83f121aa02e498749a8ad7733ac88d2b23c56e30903938a72e650f8ccb651a
- support.tar.gz: 164d91ee17797bb5dd1959a0f161ae8f5ae56ffb60a01000e1d9f2a2977197dd
- arms.tar.gz: ec496c803e942ac0b806bc51ed12fa6e42d53aed8b2aa43d9eb240fc1d74cc96
- Final evaluation archive checksum recorded in final CURRENT.md (cannot self-reference).
- Aggregate-private SHA-256: 92481068053e1a477168b796cd3a67bdb2e916fc464a1c5c468959a7175d0a1e.
- Public aggregate SHA-256: 11db8d3b4f23fe1f7bc9719ae06b26a1f3d4e55de635534d094c643ee01437f9.

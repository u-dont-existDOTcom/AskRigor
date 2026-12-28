# Matched live obligation-first result review experiment (2026-12-28)

**Decision:** improvement on one of four fresh existing key cases, with a tie between checkers: 6/12 strict full requirements in the ordinary direct draft vs 7/12 with GPT and 7/12 with Claude; every other block partial. Both restored a material comparative null outcome. The checkers took effectively the same time (17.4–17.6 s incremental including mechanical application), nearly doubling the answer-generation portion. Do not turn either checker into a default or release gate on this pilot. Keep the experimental caller-local option and investigate more specific denominator/result extraction, decision-rationale coverage and earlier source audit reuse.

## Design and provenance

Owner-authorized follow-up to the [prior targeted pilot](2026-12-28-targeted-claim-completeness-pilot.md) and [original full-check trial](2026-12-28-live-claim-completeness-trial.md), on isolated draft PR #910. Four previously unused existing keys for the claim-completeness comparisons were selected before any generation, from a separate earlier rules-as-questions benchmark; none repeats the prior K/S or A/B/C cases. Four separate fixed primary-study packets were actually read through the registered localhost development MCP, including all returned main-text and table blocks, to exhaustion (D 38/38; E 69/69; F 68/68; G 57/57). The underlying fixed-packet case questions, answer keys, source manifests and draft hashes were frozen privately before the relevant stages. Only public paper text and question went to inference providers, never the answer keys. Article discovery, independent additional sources, community research, treatment comparison, exhaustive protocol/supplement discovery and the actual user-facing product surface were intentionally not exercised. This is a live development component comparison, not full current production AskRigor or a clinical validation.

Ordinary comparator (B): one current-style direct answer from subscription Codex, actual gpt-6.2-sol high, no check. T: the **identical** B draft plus fresh independent gpt-6.2-sol high result-class/obligation-first checker, followed by existing anchored patch helper. C: the **identical** B draft plus the same checker prompt and same primary-paper evidence in actual first-party Claude CLI receipt claude-opus-5-6, followed by the same helper. The check asks the model to inventory explicit obligations, relevant primary/secondary outcomes, harms/mortality, null results, denominators/effect sizes/uncertainty, relevant funding/limits and unanswered questions before inspecting the frozen draft; only material evidenced minimal fixes or explicit unresolved are emitted. No wholesale rewrite; no new runtime code/schema/tool changes, no mandatory gate. Exact frozen prompts are in the [trial plan](../superpowers/plans/2026-12-28-obligation-first-result-review-trial.md), checkpoint d0d161d88cbbb683b66cd6bd5db312f88b2a5124; existing local helper and strict normalizer from 729b9fd5b/c080f0adc unchanged.

The anonymized three-way outputs were frozen before the independent key graders saw them; mappings withheld until grade hashes independently frozen. Each of the 3 original required key blocks per case is graded full, partial or missing; no fractional weights or new criteria. The graders reviewed only blinded answers and corresponding keys, not provider logs, labels or prompts. Raw prompts, responses, source packets, keys, model logs, exact receipts, grade reports, audits/corrections and sealed identities stay in the owner's restricted local trial directory, not git.

## Blind quality

| Case | Ordinary F/P/M | GPT F/P/M | Claude F/P/M | Effect |
|---|---:|---:|---:|---|
| D | 2/1/0 | 2/1/0 | 2/1/0 | Added details, but all missed normalized detection/operation burdens and predominance of small aneurysms |
| E | 2/1/0 | 2/1/0 | 2/1/0 | All retained a different six-month abstinence endpoint, not the precise keyed point measure; all omitted exact birthweight group means |
| F | 1/2/0 | 2/1/0 | 2/1/0 | Both restored comparative falls null with exact uncertainty, not just extra prose; all omitted affirmative alternative rationale for exercise |
| G | 1/2/0 | 1/2/0 | 1/2/0 | Both enriched developer/implementer-role detail, but random sampling and exact wellbeing scale magnitude still absent |
| Total | 6/6/0 | 7/5/0 | 7/5/0 | +1 strict full block each; 50.0% → 58.3% (8.3 percentage points) |

Under the G grader's broader primary-efficacy interpretation rather than strict sampling+allocation wording, totals become 7/12 vs 8/12 vs 8/12, same matched difference. E's broader outcome-conclusion-only interpretation could also count its shared partial as full, with no differential gain. All three preserved central primary findings, no named needless objections and no key-substantiated dangerous overstatement. No formerly full block became incomplete. The keys alone cannot independently adjudicate all ancillary facts; D Claude's wording about long-term quality-of-life effects is possibly too broad, and some ancillary additions in other cases exceed key scope. This is **not** a complete entailment or clinical correctness certification. Strict mechanical provenance is not semantic truth.

| Case | GPT accepted edits / exact references / unresolved | Claude accepted edits / exact references / unresolved |
|---|---:|---:|
| D | 2/3/0 | 2/2/2 |
| E | 4/6/0 | 2/4/1 |
| F | 1/2/0 | 1/3/0 |
| G | 2/3/0 | 2/5/0 |
| Total | 9/14/0 | 7/14/3 |

All 16 proposed patches and all 28 exact references structurally accepted, zero invalid/rejected or remapped references. Independent replay matched final answer bytes exactly, preserving text outside accepted patch anchors; no no-edit case. GPT all four structurally_bound; Claude D/E incomplete (explicit unresolved), F/G structurally_bound. GPT's declared complete coverage was **not** independent evidence that its omissions were all resolved: blind keys demonstrate residual gaps. Claude's explicit unresolved are not fabricated answers. One patch can improve partial coverage without satisfying a composite full block.

## Measured latency

Seconds from actual calls. Ordinary is direct-answer model wall time; GPT and Claude columns isolate the additional checker and mechanical application, derived serial sums using each identical direct draft. GPT continuous B→T→apply elapsed measured separately. Claude ran after the shared draft was frozen and was sequentially subject to read-only account checks, so its serial sums are not end-to-end observed wall-clock. Model startup and inference captured, manual transfer/grading/account-check waiting excluded.

| Case | B | GPT checker | GPT apply | GPT B+check+apply | Claude checker | Claude apply | Claude B+check+apply |
|---|---:|---:|---:|---:|---:|---:|---:|
| D | 18.199 | 13.891 | .445 | 32.535 | 18.772 | .419 | 37.390 |
| E | 18.355 | 26.214 | .436 | 45.005 | 19.995 | .424 | 38.774 |
| F | 18.910 | 11.685 | .743 | 31.338 | 13.152 | .603 | 32.665 |
| G | 17.455 | 15.842 | .419 | 33.716 | 16.292 | .578 | 34.325 |
| Mean | 18.230 | 16.908 | .511 | 35.649 | 17.053 | .506 | 35.788 |

Observed GPT B→T→apply wall: 32.539, 45.009, 31.341, 33.719 s; mean 35.652. Additional mean +17.419 s GPT vs +17.558 s Claude; ~95.6%/~96.3% of direct generation time. Mean difference 0.139 s between checked arms is not meaningful for n=4. No statistical claim, one sample per case. Previous different-case targeted pilot full answer mean ~49.342/39.629 s GPT/Claude; previous full reconciler substantially slower, nonmatched comparison only.

Actual shared stage receipts, in seconds:

| Case | Retrieval (acquire + continuation) | Audit generation model | Audit calls incl rejected retries | Plan B/dev | Finalizer B/T/C |
|---|---:|---:|---:|---:|---:|
| D | 5.168 + .086 | 197.934 | .475 + .095 | .068/.052 | .623/.109/.083 |
| E | 2.437 + .074 + .055 | 223.782 | .097 + .061 + .076 | .081/.048 | .081/.069/.067 |
| F | 6.201 + .089 + .052 | 232.258 | .064 + .118 + .075 | .063/.053 | .071/.100/.067 |
| G | 1.119 + .056 | 207.260 | .123 + .104 | .074/.048 | .067/.068/.067 |
| Mean | 3.834 | 215.309 | .322 | .072/.050 | .211/.087/.071 |

One-time inspect .106/.073 s off/dev, not allocated. Summing the measured shared components and each serial arm's stages: B 237.976 s; T 255.250 s; C 255.375 s per case on average. These are **component sums**, not observed whole-workflow elapsed; stage concurrency, manual audit corrections and operator waiting are excluded, and source discovery/community workflow was omitted. Shared method audit generation is visibly the dominant measured component; extra checker cost ~7.3% over these measured sums. Ordinary comparator is not a claim that current production user response latency equals these figures.

## Actual source and final-check outcomes

Four full-text coverage receipts. Shared source-linked study audits: four raw audit outputs initially rejected, not quietly passed; D/F reported counts spelled out failed required numeric field; E exceeded 30 reported figures and had wrong opaque block ID; G wrong opaque source block. Read actual source passages and fixed explicitly: D exact printed table entry; E remove two derived rather than reported figure rows, correct ethics-approval block, then retry using actual printed arm counts as worked-out addition; F remove two word-form figure rows after the normalized spelling was refused (retain original figures/domain evidence privately, never add unsupported numeric proof); G source-read manual exact ID corrections on three occurrences in that block, not fuzzy substitution. E/F first correction rejected; both then passed second corrected call. Original rejections, correction metadata, source evidence and final receipts preserved. 4/4 source_linked_study_audit_validated after corrections, no validator relaxation. Structured audit numeric completeness limitations remain.

For each arm the exact complete frozen answer was forwarded to finalize_research after changing only the source-reading status note to the actual validated receipt; no substantive post-grade edits. All 12 actual localhost finalizer results ready_with_limits, answer_checked=true, exactly two verified receipts and zero rejected; none full ready. Same source/method limits and missing community/intervention identity scope were surfaced, with legal limitations of caller AI reading separated from server rule checks. Study method audit does not itself prove answer completeness. This trial does not establish a production escalation policy or readiness.

## Provider boundary and costs

GPT actual gpt-6.2-sol high subscription Codex (no paid API fallback). Claude actual claude-opus-5-6 receipt, four first-party non-Fast CLI calls, independent one-turn each, --max-turns 1 and --max-budget-usd 1, no tools/API key, no provider substitution; exact same checker packet as GPT. Sum CLI cost estimates $0.756296 ($0.137828, $0.221420, $0.216884, $0.180164); these are estimated usage envelopes, not charged dollars. Read-only login usage checked before and between calls and final refresh: all-model weekly usage displayed 97%, spent $10.27 unchanged, balance $0.00, auto-reload Off throughout. No displayed additional charge, no top-up or account change. This does not establish more included capacity or future billing behavior. Existing subscription-only production adapter unchanged.

## Next work and disposition

The class-first prompt did recover a specific material null outcome on F for both families, and slightly improved disclosure on G, but shared blind failures indicate that another generic checker is not enough. Test explicit question-linked numeric obligations/denominators, calculate rates only from actually printed source inputs, distinguish point vs continuous outcomes, extract group means and scale values, and check whether the answer explicitly addresses alternative decision rationale. Check existing audit support first rather than duplicate expensive model reading. Preserve exact anchors and opt-in scope; independently blind on further unused keys. No production adoption, deploy, merge, full suite or release claim undertaken. No runtime code changed by this follow-up; the exercised existing helper remains prior unit-tested code, not a new test-suite rerun.

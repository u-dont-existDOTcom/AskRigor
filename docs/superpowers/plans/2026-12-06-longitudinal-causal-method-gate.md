# Conditional longitudinal causal-method gate — research and benchmark plan

## Task identity and authority

- Task ID: askrigor-longitudinal-causal-method-gate-v4
- Active branch: research/longitudinal-causal-method-gate-v4-20261207
- Private benchmark branch: research/askrigor-longitudinal-causal-benchmark-v4-20261207
- Base: main at 578cc6fd6c15e4b57419dccd81bcf850622a7f76
- Status: v4 DRAFT / NOT FROZEN / NOT RUN; Stage 3C blind review pending.
- Owner outcome: determine whether a conditional extension to StudyMethodReliabilityGate improves detection and diagnosis of longitudinal causal-method problems without over-triggering, compared with unchanged HRP.
- Boundaries: no production HRP or Universal changes; no paid model/API inference; no publication, merge or deployment; no laptop/local storage.
- Workspace: GitHub public and private branches only.

v3 received REVISE at Stage 3A and Stage 3B. Its full reports remain preserved in the private v3 folder. v4 is a new immutable benchmark identity with bounded case, rule, key, prompt and scoring repairs. No v3 or v4 model-arm outputs exist.

## v4 artifacts and next gate

Public:
- Inputs: benchmarks/longitudinal-causal-method-gate/v4/MODEL-INPUTS.jsonl
- Candidate rule: docs/state/2026-12-07-longitudinal-causal-method-gate-CANDIDATE-RULE-v4.md
- Source registry: benchmarks/longitudinal-causal-method-gate/v4/SOURCE-REGISTRY.json
- Coverage: benchmarks/longitudinal-causal-method-gate/v4/COVERAGE-NOTES.md

Private:
- Grader key: research/askrigor-longitudinal-causal-benchmark-v4/GRADER-KEY.json
- Evaluation protocol: research/askrigor-longitudinal-causal-benchmark-v4/EVALUATION-PROTOCOL.md
- Manual packet: research/askrigor-longitudinal-causal-benchmark-v4/MANUAL-CHAT-EXECUTION-PACKET.md
- Stage 3C directive: research/askrigor-longitudinal-causal-benchmark-v4/CASE-REVIEW-DIRECTIVE.md
- Stage 3B integration note and v3-to-v4 repair addendum are saved privately.

Next: fresh Stage 3C blind review with no key/prior reports; then separate Stage 3D key/source reconciliation. Freeze only after both PASS. No model arms until then.

## Owner-outcome ledger

- Direct outcome evidence: none yet.
- Supporting prerequisites: source audits, v3 Stage 3A/3B reviews, v4 packet construction and mechanical validation.
- Product conclusion: UNCERTAIN / NOT YET TESTED. Do not count commits, audits or reviewer preparation as evidence of gate improvement.


## Independent conception

The surviving continuation record describes a proposed conditional longitudinal causal-method gate inside the existing StudyMethodReliabilityGate. Its success condition is improved detection and diagnostic specificity for longitudinal causal inference failures, without activating on ordinary longitudinal analyses that do not require these methods. The original independent-conception document was not found on GitHub and is not reconstructed from memory.

## Existing-work scan and disposition

**Disposition: ADAPT / COMPOSE + experiment, not invent.**

Established methods already cover:
- marginal structural models and inverse-probability weighting;
- parametric g-formula;
- structural nested models and g-estimation;
- history-adjusted/dynamic MSMs;
- sequential trial emulation and clone-censor-weight;
- sequential positivity diagnostics, including sPoRT;
- weight distributions, truncation trade-offs and sensitivity analysis.

Key references include Robins, Hernán & Brumback (2000); Cole & Hernán (2008); Daniel et al. (2013); Mansournia et al. (2017); Cain et al. (2011); Cole et al. (2007, 2012); and Chatton et al. (2025). Full source identities, access depth and limitations are in the consolidated source audit and source registry.

The likely novel remainder is only a concise conditional admission-and-diagnostic rule that selects and checks the appropriate established method while protecting negative controls from unnecessary g-method demands.

## Current AskRigor baseline

- HRP 20.6.54, blob 977afe1941f5e973ec535a4a73b21b08bff01f9c, contains StudyMethodReliabilityGate, StudyDesignCapabilityMatrix, TargetTrialEmulation and CausalInferenceDiscipline. It already requires exact population/intervention/comparator/outcome/horizon, full methods, time-zero/eligibility/assignment/follow-up, causal diagrams, negative controls and sensitivity analysis.
- The current HRP and Universal XML do not explicitly route the reader through the two-part treatment-confounder-feedback trigger, g-method selection, sequential positivity/weight diagnostics or strategy-specific artificial censoring.
- The similarly named LongitudinalCausalConstraintMap is for individual patient-history differential diagnosis, not epidemiological study-method auditing.
- apps/research-mcp/src/actions/study-method-audit.ts (main blob d6c7ee9aa72f987f112f8f9bc7492db250e61d1d) has thirteen broad source-bound domains and generic free-text findings. These can carry the relevant details. No new typed schema/domain or MCP tool is presently justified.

Exact mapping: docs/state/2026-12-06-longitudinal-causal-method-gate-HRP-COVERAGE-MAP.md  
Fit audit: docs/audits/2026-12-06-hrp-longitudinal-method-gate-fit-audit.md

## Source audit result

The consolidated audit is docs/audits/2026-12-06-longitudinal-causal-method-source-audit.md. The source registry is docs/state/2026-12-06-longitudinal-causal-method-gate-SOURCE-REGISTRY.json.

Reviewed:
1. Robins, Hernán & Brumback (2000), theoretical MSM paper, DOI 10.1097/00001648-200009000-00011.
2. Hernán, Brumback & Robins (2000), distinct applied zidovudine survival paper, DOI ending 00012.
3. Cole et al. (2007), left-censored repeated HIV RNA outcome, DOI 10.1093/aje/kwm047.
4. Cain et al. (2011), target-trial emulation with strategy-specific replication and artificial censoring, DOI 10.7326/0003-4819-154-8-201104190-00001. Main text and Appendix 2 narrative inspected; figure image remains uninspected.
5. Caniglia et al. source lineage: arXiv:1903.06488v1; Research Square rs.2.17008/v1 (8 Nov 2019); Research Square rs.2.18323/v1 (6 Dec 2019); 2021 journal DOI 10.1002/sim.9107. All four main texts inspected; 2021 simulation code inspected.
6. Cole et al. (2012) case-cohort parent and Cole/Hudgens notation erratum, DOI 10.1093/aje/kwr346 and 10.1093/aje/kws170.

### Caniglia version corrections

- The 2019 arXiv v1 and both 2019 Research Square versions use the generic prior-visit/high-covariate rule N_t=1{L_{t-1}>x}. The 2021 journal version changes the generic example and strategy function to the current-visit/below-threshold rule N_t=1{L_t<x}, aligning its direction with the HIV application.
- The journal's sequential-exchangeability condition and IPTW denominator nevertheless continue to use the lagged history through L_{t-1} for N_t. This is a residual source-level time-index mismatch between the stated strategy information set and the identifying/weighting history. It does not prove that the empirical implementation was wrong. The separate |L_t|>x_t simulation rule is a different strategy class and is not the applied CD4 monitoring rule.
- The article links the simulation-code repository as supplementary material. The repository README and rc_sim.R were inspected. The PMC Associated Data section was checked, but Wiley's Supporting Information tab could not be inspected because direct Wiley article/full-text opens failed; any additional Wiley-hosted file remains unresolved.
- arXiv v1 uses a strict <κ expression in its early formal definition, while its optimizer uses ≤κ. Both Research Square versions use ≤κ in the formal definition and optimizer. The 2021 journal version uses <κ in its early formal definition but ≤κ in its later optimizer and applied algorithm. This is an internal journal-text inconsistency.
- The exact 8 Nov 2019 Research Square v1 already states that individuals may have more than four tests while the population average must be four or fewer. No material method difference between the two Research Square main texts was identified.
- The 2021 journal version adds a stochastic-strategy weighting extension, g-formula comparison, 25,000-subject illustrative simulation, expanded resource/stock-out context and fuller application reporting (47,635 eligible people; 1,476,685 strategy copies).

## Proposed conditional trigger — not frozen

Trigger only when the study makes a causal claim about a time-varying exposure/treatment or dynamic strategy and at least one material structure applies:

1. **Treatment-confounder feedback:** a time-varying covariate predicts outcome and subsequent treatment, and prior treatment can affect that covariate.
2. **Dynamic strategy emulation:** the intervention is a sequence of decisions based on evolving history and is estimated from observational data.
3. **Clone/replicate/artificial censoring:** people are copied across compatible strategies and copies are censored at strategy deviation or grace-period failure.

Repeated measures, a time-varying outcome, prospective follow-up, a changing covariate or a time-dependent Cox model alone do not trigger. A static baseline exposure without treatment-confounder feedback does not trigger. Baseline-randomized ITT assignment does not require observational treatment weights; per-protocol/adherence effects may trigger if post-randomization deviations are confounded by evolving prognosis.

When triggered, the review should:
- define target population, eligibility, strategies/comparator, time zero, follow-up, outcome horizon and estimand;
- map temporal ordering and verify the two-part feedback structure;
- select among MSM/IPTW, g-formula, SNM/g-estimation, HA/dynamic MSM, sequential trials or clone-censor-weight based on estimand and data;
- assess consistency, sequential exchangeability, sequential positivity, model specification, censoring and interference assumptions;
- for weighting, inspect numerator/denominator histories, treatment and censoring processes, cumulative weight distributions, tails, effective sample size or concentration, time/history-specific support, weighted balance and sensitivity to truncation/model choices;
- distinguish ordinary dropout/death/administrative censoring from treatment switching and artificial censoring at strategy deviation;
- match adherence/discontinuation adjustment to the actual intervention estimand;
- preserve explicit no-trigger decisions and avoid demanding g-methods where the relevant causal structure is absent.

Structural positivity failure is an identification problem, not a weight-truncation inconvenience. The g-formula is not an automatic cure for lack of support; model extrapolation must be disclosed. Truncation trades variance against bias and is not a routine repair. A per-person average resource cap is not a finite-capacity competition model.

Working candidate: docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md

## Benchmark plan

Build source-grounded positive and negative cases from the audited articles. Positive families: treatment-confounder feedback; clone/artificial censoring; sequential positivity failure in a history-defined subgroup; inadequate treatment/censoring weight diagnostics; time-zero/eligibility/assignment misalignment; resource-cap estimand mismatch; randomized-trial per-protocol effects with post-randomization time-varying confounding; and residual confounding from sparse interval measurement despite IPW.

Negative families: descriptive longitudinal trajectory; time-varying covariate not affected by prior treatment; static exposure; baseline-randomized ITT/treatment-policy estimand despite discontinuation; correct initiation-only estimand without discontinuation adjustment; valid per-protocol IPCW with adequate measurement; a correctly described per-person average resource cap under no interference; and correctly handled sequential target trials without a separate g-method trigger.

Freeze the case manifest, expected diagnosis, scoring criteria and evaluator boundary before either arm is evaluated. Score missed critical defects, diagnosis precision, false-positive triggers, unnecessary work burden and answer stability. Synthetic cases are development fixtures, not clinical evidence.

A static text/contract test can prove that candidate rules are present; it cannot prove that a model follows them. No paid inference or provider spend is authorized. If no independent zero-spend evaluator route is available, report that boundary rather than claiming a paired model benchmark. Same-model manual review is exploratory only and must not be called independent validation.

## Acceptance and stopping

A candidate change may be prepared on this branch only after the source audit and existing-work map identify the actual uncovered behavior. It must be minimal and conditional within the existing StudyMethodReliabilityGate, not a parallel top-level module or new schema/tool.

A draft PR is justified only after:
1. source identities and decision-critical methods/appendices are audited with limits recorded;
2. the positive/negative case manifest and expected diagnoses are frozen;
3. a defensible paired evaluation or an explicitly bounded alternative is completed;
4. exact-head GitHub Actions pass relevant tests, typecheck and build;
5. diff and checkpoint are read back from GitHub.

No production protocol change, merge, deployment or publication is authorized by this task. Completion requires protected merge and a durable closeout receipt, neither of which is currently authorized.

## Current open work — owner-outcome priority

The parent outcome remains OPEN: determine whether the conditional subrule improves longitudinal causal-method detection/diagnosis over unchanged HRP without over-triggering. Source work is supporting evidence; it is not the terminal result.

1. **Benchmark packet review (first required gate):** v2 contains 22 model-facing cases and a matching private key. LCM-18 has been corrected as described above. A genuinely independent fresh-context reviewer must inspect all 22 case texts against the private key and source record and return PASS or a case-by-case revision report. The prior development chat's review is not independent. Do not freeze or run before this PASS.
2. **Freeze exact artifacts after PASS:** re-fetch the public input, private key, case-review directive, evaluation protocol, manual packet and run-receipt hashes; freeze them before producing outputs. Do not edit the cases after either producing arm has seen them.
3. **Run the paired zero-spend evaluation:** the owner-operated sequence is four separate Temporary Chats: independent case review, baseline unchanged HRP, candidate HRP plus only the conditional subrule, and blinded grading. Use the same model/version/reasoning settings and identical case inputs. Disable external retrieval in both producing chats; if the UI cannot enforce and verify this boundary, do not run and report that platform limitation. Do not expose the private grader key to producing chats.
4. **Score the decision-relevant outcomes separately:** core-defect sensitivity (9 cases); source-version interpretation accuracy (LCM-18); false critical verdicts among adequate-trigger controls (7); false specialized activations among no-trigger/target-trial-only controls (5); mean improvement on core defects; answer stability; and added work burden. These are exploratory development signals, not population-level validation.
5. **Make the product decision:** retain/adapt/reject the candidate based on the paired results. Only if there is a credible net improvement without unacceptable false positives should a minimal conditional edit under the existing StudyMethodReliabilityGate be prepared and exact-head GitHub Actions run. No new tool/schema/domain or parallel protocol unless benchmark evidence demonstrates a real limitation.
6. **Do not let bounded source-access gaps hijack the benchmark:** Cain's figure pixels and any additional Wiley-hosted Caniglia supplement remain unverified, but the six Cain histories are explicit in Appendix 2 and the linked Caniglia simulation repository/code were inspected. Do not spend more time retrieving these unless the independent reviewer identifies a specific case/key judgment that depends on the missing visual or supplementary content. The Caniglia empirical implementation question remains open; LCM-18 tests source interpretation and must not claim an implementation error.

No production HRP/Universal change, paid inference, provider spend, PR, merge, deployment or publication is authorized under this task. No paired outputs or scores exist.

## Benchmark pilot prepared — 2026-12-06

## Canonical benchmark v2 — active, prepared, not frozen or run

The only active development pilot is the 22-case v2 packet. The 9-, 18-, 20-, 21-case v1 and prior 22-case v0.3 drafts are superseded; do not run them.

- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v2/MODEL-INPUTS.jsonl`, branch `chat/longitudinal-causal-method-gate-20261206`, blob SHA `ef360f5dddea4cf777b74ed319c3ef8db8328075`.
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v2`, blob SHA `0f85835ece49a387db73b658ad3c928a9fd4be2a`.
- Private evaluation protocol: same private branch, blob SHA `d151342cfde8a3043e839c175ca9b68c226fa9ed`.
- Private manual execution packet: same private branch, blob SHA `81eaa502f30f72a7f74f2ee88cefcbdb0f77753a`.
- Candidate rule: `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md`, blob SHA `483d062d8fd875f8792fca89e6d9b4aeac32d420`.
- The public model-input JSONL contains exactly 22 unique records with only `case_id` and `case_text`; the private key contains 22 matching IDs. No expected answers, classifications, rubric, or source mapping are in the model-facing file.

Composition: 9 core causal-method defects, 1 source-version interpretation case (LCM-18), 7 adequate-method trigger controls, 4 no-trigger cases, and 1 target-trial-only case. The pilot decision signals are at least 8/9 core defect detection, separate LCM-18 source-interpretation accuracy, no more than 1/7 false critical verdicts among adequate-trigger controls, no more than 1/5 false specialized activations among the five no-trigger/target-trial-only controls, and at least 0.5/10 mean improvement on the nine core defect cases without reducing the combined adequate/no-trigger mean. These are exploratory development signals, not confirmatory validation.

v2 adds LCM-22 from Rochon et al. (2016), a randomized trial with a separate hypothetical full-adherence per-protocol estimand. It tests that baseline randomization protects the ITT treatment-policy contrast but does not automatically remove post-randomization treatment-confounder feedback in a per-protocol adherence analysis. The ordinary ITT repeated-measures analysis is a no-trigger for the specialized subgate; the per-protocol estimand is a trigger-adequate case with a stated limitation about not propagating weight-estimation uncertainty.

LCM-18 is a source-version interpretation case, not a core causal-method defect. The 2019 versions use the prior-visit/high-covariate rule; the 2021 journal version changes the generic example/strategy to current-visit/below-threshold, while its sequential-exchangeability condition and IPTW denominator retain the lagged history. The expected answer flags that residual timing mismatch but does not infer an empirical implementation error. Its separate |L_t|>x_t simulation strategy must not be conflated with the HIV application.

## Paired execution boundary

**Paired evaluation has not been run.** No model outputs or scores exist. The current connected tool set cannot create or control isolated Temporary Chats or launch a cloud-agent task. The private manual packet is a zero-model-API-spend owner-operated route: four separate Temporary Chats: an independent case-review chat, two producing chats (baseline and candidate), and a third blinded grading chat. It requires the owner to open and operate those contexts in ChatGPT UI. Both arms must use the same model/version/reasoning settings and the same strict no-web/no-browser/no-connector/no-external-retrieval boundary. If the UI cannot enforce that boundary, do not run.

No self-evaluation by the producing model, paid inference, production protocol change, MCP schema/tool change, PR, merge, or deployment is authorized. If the owner runs the packet, save both raw outputs unchanged to the private GitHub workspace before blinded grading. If the manual route is not run, the benchmark remains prepared but unevaluated.

**Next action requiring the owner:** open the two producing Temporary Chats and third blinded grading chat using the private v2 packet, then save both raw outputs to GitHub.


## Current active benchmark v2 — 2026-12-06

The only active paired-evaluation packet is **v2**. The earlier v1 and all preliminary 18-, 20-, 21- and 22-case drafts are retained only as history and must not be run.

- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v2/MODEL-INPUTS.jsonl`, blob `ef360f5dddea4cf777b74ed319c3ef8db8328075` (22 cases).
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v2`, blob `0f85835ece49a387db73b658ad3c928a9fd4be2a`.
- Private evaluation protocol: same branch, blob `d151342cfde8a3043e839c175ca9b68c226fa9ed`.
- Private case-review directive: same branch, blob `73bcdcc31116a25a9dda70dc1c93c4accf67d182`.
- Private manual execution packet: same branch, blob `81eaa502f30f72a7f74f2ee88cefcbdb0f77753a`.
- Composition: 9 core causal-method defects; 1 source-version interpretation case; 7 adequate/qualified trigger controls; 4 no-trigger controls; 1 target-trial-only control. Total 22; 17 specialized triggers and 5 nontriggers.
- LCM-21 adds Dickerman et al. 2019 as an adequate per-protocol/target-trial method control without treatment-confounder feedback. LCM-22 adds the Rochon et al. 2016 randomized per-protocol MSM control; LCM-05 remains the randomized ITT no-trigger control. This tests the distinction between randomized ITT and a hypothetical per-protocol effect under time-varying adherence confounding.
- Exact IDs and hashes are bound in `tasks/ACTIVE-TASK.json`. The private protocol and manual packet both pin the public input and private grader-key blobs. No model outputs or scores exist; v2 is prepared but not frozen or run.

### Remaining owner outcome gap

The paired baseline/candidate evaluation is still outstanding. Before freezing, the owner must run the independent case-packet review in a fresh Temporary Chat using the private CASE-REVIEW-DIRECTIVE.md; only a PASS permits the two isolated producing Temporary Chats and the third blinded grading chat. The full sequence therefore uses four separate Temporary Chats. This session has no verified tool for creating or controlling those contexts. The owner-operated route is prepared; do not substitute self-evaluation by the producing model or paid model/API inference.



## Authoritative benchmark continuation — v2 (supersedes earlier pilot notes)

The current active task lock is authoritative. Benchmark v1 and its artifacts are superseded by v2.

- Public model-facing inputs: benchmarks/longitudinal-causal-method-gate/v2/MODEL-INPUTS.jsonl, 22 cases, blob ef360f5dddea4cf777b74ed319c3ef8db8328075.
- Private grader key: owner-pages branch research/askrigor-longitudinal-causal-benchmark-v2, GRADER-KEY.json, blob 0f85835ece49a387db73b658ad3c928a9fd4be2a.
- Private evaluation protocol: same branch, EVALUATION-PROTOCOL.md, blob d151342cfde8a3043e839c175ca9b68c226fa9ed.
- Private manual execution packet: same branch, MANUAL-CHAT-EXECUTION-PACKET.md, blob 81eaa502f30f72a7f74f2ee88cefcbdb0f77753a.
- Candidate rule: public branch docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md, blob 483d062d8fd875f8792fca89e6d9b4aeac32d420.

The v2 composition is 9 core causal-method defects, 1 source-version interpretation case, 7 adequate-method trigger controls, 4 no-trigger controls and 1 target-trial-only control (17 specialized triggers, 5 nontriggers). The private CASE-REVIEW-DIRECTIVE.md (blob 73bcdcc31116a25a9dda70dc1c93c4accf67d182) requires an independent review chat before freezing. The public inputs and private key contain 22 unique matching case IDs. Model-facing records contain only case_id and case_text; expected diagnoses remain private.

The pilot is prepared but NOT FROZEN / NOT RUN. No model outputs or scores exist. The manual packet requires a separate independent case-review Temporary Chat first, then two matched producing Temporary Chats and a fourth blinded grading Temporary Chat. This current chat has no verified tool to create or control those separate contexts; the owner must perform that UI action. Do not use paid model/API inference. Do not attach the private grader key to either producing chat.


## Current benchmark v2 disposition

The earlier 21-case v1 pilot has been superseded before any model output. The active v2 packet contains 22 cases: 9 core defects, 1 source-version interpretation challenge, 7 adequate/qualified trigger controls, 4 ordinary no-trigger controls and 1 target-trial-only control. The private model key/protocol/manual packet and independent-review directive are pinned in `tasks/ACTIVE-TASK.json` and the current-state checkpoint.

The next step is not model execution. First obtain an independent fresh-context PASS on every case and key row using the private `CASE-REVIEW-DIRECTIVE.md`. Then freeze the exact blobs. Run the paired pilot only if the UI can enforce and verify that no external retrieval tools are available in the producing chats; otherwise record the platform boundary and do not run. No outputs or scores exist.


## Owner-outcome realignment — 2026-12-07

This plan is subordinate to the unchanged owner outcome stated in the active task lock: determine whether a conditional extension to StudyMethodReliabilityGate improves detection and diagnosis over unchanged HRP without over-triggering. Source audits, version reconciliation, access receipts, hash refreshes and independent case review are prerequisites/supporting evidence; none substitutes for the paired behavioral comparison.

The latest authoritative execution state is in `tasks/ACTIVE-TASK.json`. Its first remaining gate is the independent 22-case review, not further broad source discovery. The current private packet hashes are pinned there. The Wiley Supporting Information tab and Cain figure pixels are bounded, nonblocking access gaps unless the independent reviewer shows a benchmark case depends on them. The current Caniglia LCM-18 key explicitly flags the journal's residual current-strategy/lagged-identification timing mismatch without alleging an empirical implementation error.


## Execution-packet consistency repair — 2026-12-07

A final mechanical readback found stale cross-file pointers in the private execution instructions: the manual packet and evaluation protocol still named the superseded case-review directive hash, and the evaluation protocol still described a three-chat route. Both private files have now been corrected. The route has four stages, but only three Temporary Chats after the independent Claude CLI review: (1) CLI case-packet review; (2) baseline producer Temporary Chat; (3) candidate producer Temporary Chat; and (4) blinded grader Temporary Chat. The public active-task lock and this plan now pin the corrected private packet hashes and branch head. The model inputs, private grader key, and case-review directive did not change. The benchmark remains DRAFT / NOT FROZEN / NOT RUN.


## 2026-12-07 — v3 repair after independent review

**Original objective preserved:** test whether a conditional extension to StudyMethodReliabilityGate improves detection and diagnosis of longitudinal causal-method problems without over-triggering relative to unchanged HRP. Do not expand the Global Remedy Atlas or change canonical HRP/Universal.

### Completed
- Ran a blind Claude Opus 5.5 CLI review, then a separate fresh-process key reconciliation. Both reports are saved privately in the owner-pages v2 folder.
- Preserved v2 as an immutable reviewed packet; created v3 model inputs and candidate rule.
- Repaired LCM-06, LCM-10, LCM-12, LCM-18, LCM-21 and LCM-22.
- Added three harder near-miss negative controls by revising LCM-01, LCM-13 and LCM-17 without changing the 22-case count.
- Added a neutral common review-needed output field and analysis-level assessments for multi-analysis cases.
- Updated the private key, scoring protocol, manual packet, review directive and run receipt in the private v3 workspace.
- Corrected source identities, source registry, coverage map and relevant audit notes.

### Remaining gate
1. Run a fresh focused Claude Code CLI review using the private v3 `CASE-REVIEW-DIRECTIVE.md`, in a new non-persistent process with the v3 key and sources. Preserve the blind-first-pass then key-reconciliation sequence.
2. If the verdict is REVISE/BLOCK, make only the bounded repairs identified and obtain another fresh review. Do not run producing arms.
3. Only after PASS, freeze exact v3 input/rule/key/protocol hashes and run the two matched no-retrieval producing chats plus one blinded grader chat. Keep all raw outputs and the grader key private.
4. Report the paired per-case differences and pilot limitations. No production HRP change, PR, merge or deployment is authorized by this plan.

**Status:** v3 prepared; independent focused review pending; no model arms run; no freeze.


## Stage 3B completed — 2026-12-07

The fresh Claude Opus 5.5 CLI key/source reconciliation completed and was saved privately at `u-dont-existDOTcom/owner-pages:research/askrigor-longitudinal-causal-benchmark-v3/research/askrigor-longitudinal-causal-benchmark-v3/STAGE3B-RECONCILIATION-2026-12-07.md`, blob `fbd59b39282d70209432cc4b367a922070cd8bbf`. The report body still needs to be read and its verdict/findings reconciled in the next session; do not infer a verdict from the saved artifact alone. Known v3 harness defects remain the unequal baseline/candidate prompts and LCM-22's inconsistent top-level key class. No model arms, grading, freeze, PR, merge or production changes occurred.


## Stage 3C result — v4 REVISE, 2026-12-07

The fresh Claude Opus 5.5 blind review completed and is saved privately at `u-dont-existDOTcom/owner-pages:research/askrigor-longitudinal-causal-benchmark-v4-20261207/research/askrigor-longitudinal-causal-benchmark-v4/STAGE3C-BLIND-REVIEW-2026-12-07.md`, blob `07a3fc99a6284ea2a755aa89c5c4227301a09bf0`. Verdict **REVISE; not ready to freeze**. Four bounded repairs are required: LCM-18 source-version wording; control activation/scoring calibration; grader aggregation and pilot-signal outputs; symmetric anonymization and unscheduled-stop handling. Advisories include attachment acceptance/truncation receipt fields, untouched holdout before adoption, label reconciliation, LCM-13 and LCM-21 wording, and schema consistency. See the private report for exact findings. No Stage 3D, model arms, grading, freeze or PR yet.


## Stage 3C repairs prepared — v4 focused re-review next

The four material Stage 3C findings have been repaired in the unfrozen v4 draft. Current public/private artifact identities are recorded in the active task lock and current-state checkpoint. A fresh focused Stage 3C re-review must verify the changed artifacts without seeing the private key. Only after that PASS should a separate Stage 3D process reconcile the private key and source evidence. No model arms, grader, freeze, PR, merge or production changes.


## Stage 3C focused repair re-review running

A fresh Claude CLI focused re-review is running against the current v4 draft (Read/Grep/Glob only; no private key, source registry, Stage 3D directive or network). Process PID `3027409`; prompt SHA-256 `70c8d18946ce2fa8a3360a020ae2acceefcf5e4ceda5700ce369c3203cdae46b`. Retrieve and save its report; only if PASS, run Stage 3D key/source reconciliation. No model arms or freeze.

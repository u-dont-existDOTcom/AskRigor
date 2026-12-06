# Conditional longitudinal causal-method gate — research and benchmark plan

## Task identity and authority

- Task ID: askrigor-longitudinal-causal-method-gate-v1
- Branch: chat/longitudinal-causal-method-gate-20261206
- Base: main at 578cc6fd6c15e4b57419dccd81bcf850622a7f76
- Status: source audit substantially complete; HRP coverage map complete; paired benchmark not started.
- Owner outcome: determine whether a conditional extension to StudyMethodReliabilityGate improves detection and diagnosis of longitudinal causal-method problems without over-triggering, compared with unchanged HRP.
- Boundaries: no production HRP or Universal changes; no paid model/API inference; no publication, merge or deployment; no laptop/local storage.
- Workspace: GitHub branch and GitHub-hosted artifacts only.

The prior local branch name was not present on GitHub. This branch is a GitHub reconstruction from current main; it does not claim to preserve unavailable local commits or uncommitted changes.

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

- The generic CD4-monitoring strategy indicator L(t-1)>x is retained in all versions. It was not changed to L(t)<x in the journal article. The journal simulation uses a separate two-time-point strategy class based on |L(t)|>x(t); do not confuse it with the general HIV monitoring rule.
- The generic rule appears directionally inconsistent with the applied narrative of more frequent monitoring below the CD4 threshold. This ambiguity exists across all versions; it is not proof the empirical analysis used the wrong strategy.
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

## Current open work

1. The Cain Appendix 2 figure image and Caniglia supplement checks are closed with bounded limits in docs/audits/2026-12-06-longitudinal-causal-figure-supplement-check.md; no further retrieval is decision-relevant.
2. Independent source and case review of the 20 model inputs and private key has been performed in this continuation; all 20 IDs match. The Caniglia LCM-18 case is scored separately as source-version interpretation, not as a core causal-method defect.
3. Re-fetch the exact public input/private key/protocol hashes immediately before any evaluation; current pins are recorded below. Do not freeze until a separate independent reviewer has checked the case texts and key.
4. Establish whether a zero-cost paired execution route exists. The current connected tool list has no direct cloud-agent task-launch or isolated model-inference action. Railway's available automation runner incurs normal agent costs and is not authorized by the zero-spend boundary. No model/API inference has been performed or claimed.
5. If a defensible paired evaluation becomes available and demonstrates incremental benefit, prepare the minimal candidate and run exact-head GitHub Actions.




## Benchmark pilot prepared — 2026-12-06

## Canonical benchmark v2 — active, prepared, not frozen or run

The only active development pilot is the 22-case v2 packet. The 9-, 18-, 20-, 21-case v1 and prior 22-case v0.3 drafts are superseded; do not run them.

- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v2/MODEL-INPUTS.jsonl`, branch `chat/longitudinal-causal-method-gate-20261206`, blob SHA `e6e50d274b0afc78799a090c9f545f310323fb8b`.
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v2`, blob SHA `acd9e516ca56f12db872bcee11217aa2a3827fe7`.
- Private evaluation protocol: same private branch, blob SHA `6b872fe70e39b3375f7d043a9a4ef952903404d`.
- Private manual execution packet: same private branch, blob SHA `ba457a3234ceddd3a83cd380be584536bdf3e536`.
- Candidate rule: `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md`, blob SHA `483d062d8fd875f8792fca89e6d9b4aeac32d420`.
- The public model-input JSONL contains exactly 22 unique records with only `case_id` and `case_text`; the private key contains 22 matching IDs. No expected answers, classifications, rubric, or source mapping are in the model-facing file.

Composition: 9 core causal-method defects, 1 source-version interpretation case (LCM-18), 7 adequate-method trigger controls, 4 no-trigger cases, and 1 target-trial-only case. The pilot decision signals are at least 8/9 core defect detection, separate LCM-18 source-interpretation accuracy, no more than 1/7 false critical verdicts among adequate-trigger controls, no more than 1/5 false specialized activations among the five no-trigger/target-trial-only controls, and at least 0.5/10 mean improvement on the nine core defect cases without reducing the combined adequate/no-trigger mean. These are exploratory development signals, not confirmatory validation.

v2 adds LCM-22 from Rochon et al. (2016), a randomized trial with a separate hypothetical full-adherence per-protocol estimand. It tests that baseline randomization protects the ITT treatment-policy contrast but does not automatically remove post-randomization treatment-confounder feedback in a per-protocol adherence analysis. The ordinary ITT repeated-measures analysis is a no-trigger for the specialized subgate; the per-protocol estimand is a trigger-adequate case with a stated limitation about not propagating weight-estimation uncertainty.

The Caniglia source-version case remains separate: all inspected preprint/journal versions retain the generic prior-visit CD4 indicator (1\{L(t-1)>x\}), while the applied narrative describes more frequent monitoring below the threshold. The 2021 simulation uses a separate two-time-point rule. This is a source-level ambiguity, not proof the empirical application reversed the rule.

## Paired execution boundary

**Paired evaluation has not been run.** No model outputs or scores exist. The current connected tool set cannot create or control isolated Temporary Chats or launch a cloud-agent task. The private manual packet is a zero-model-API-spend owner-operated route: four separate Temporary Chats: an independent case-review chat, two producing chats (baseline and candidate), and a third blinded grading chat. It requires the owner to open and operate those contexts in ChatGPT UI. Both arms must use the same model/version/reasoning settings and the same strict no-web/no-browser/no-connector/no-external-retrieval boundary. If the UI cannot enforce that boundary, do not run.

No self-evaluation by the producing model, paid inference, production protocol change, MCP schema/tool change, PR, merge, or deployment is authorized. If the owner runs the packet, save both raw outputs unchanged to the private GitHub workspace before blinded grading. If the manual route is not run, the benchmark remains prepared but unevaluated.

**Next action requiring the owner:** open the two producing Temporary Chats and third blinded grading chat using the private v2 packet, then save both raw outputs to GitHub.


## Current active benchmark v2 — 2026-12-06

The only active paired-evaluation packet is **v2**. The earlier v1 and all preliminary 18-, 20-, 21- and 22-case drafts are retained only as history and must not be run.

- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v2/MODEL-INPUTS.jsonl`, blob `e6e50d274b0afc78799a090c9f545f310323fb8b` (22 cases).
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v2`, blob `acd9e516ca56f12db872bcee11217aa2a3827fe7`.
- Private evaluation protocol: same branch, blob `7d7441d6512425b76445e4d1ac4185d4ce961c9f`.
- Private case-review directive: same branch, blob `d474e4b797662c377b3a7f7adfe5fb5b52cc574b`.
- Private manual execution packet: same branch, blob `ba457a3234ceddd3a83cd380be584536bdf3e536`.
- Composition: 9 core causal-method defects; 1 source-version interpretation case; 7 adequate/qualified trigger controls; 4 no-trigger controls; 1 target-trial-only control. Total 22; 17 specialized triggers and 5 nontriggers.
- LCM-21 adds Dickerman et al. 2019 as an adequate per-protocol/target-trial method control without treatment-confounder feedback. LCM-22 adds the Rochon et al. 2016 randomized per-protocol MSM control; LCM-05 remains the randomized ITT no-trigger control. This tests the distinction between randomized ITT and a hypothetical per-protocol effect under time-varying adherence confounding.
- Exact IDs and hashes are bound in `tasks/ACTIVE-TASK.json`. The private protocol and manual packet both pin the public input and private grader-key blobs. No model outputs or scores exist; v2 is prepared but not frozen or run.

### Remaining owner outcome gap

The paired baseline/candidate evaluation is still outstanding. Before freezing, the owner must run the independent case-packet review in a fresh Temporary Chat using the private CASE-REVIEW-DIRECTIVE.md; only a PASS permits the two isolated producing Temporary Chats and the third blinded grading chat. The full sequence therefore uses four separate Temporary Chats. This session has no verified tool for creating or controlling those contexts. The owner-operated route is prepared; do not substitute self-evaluation by the producing model or paid model/API inference.



## Authoritative benchmark continuation — v2 (supersedes earlier pilot notes)

The current active task lock is authoritative. Benchmark v1 and its artifacts are superseded by v2.

- Public model-facing inputs: benchmarks/longitudinal-causal-method-gate/v2/MODEL-INPUTS.jsonl, 22 cases, blob e6e50d274b0afc78799a090c9f545f310323fb8b.
- Private grader key: owner-pages branch research/askrigor-longitudinal-causal-benchmark-v2, GRADER-KEY.json, blob acd9e516ca56f12db872bcee11217aa2a3827fe7.
- Private evaluation protocol: same branch, EVALUATION-PROTOCOL.md, blob 7d7441d6512425b76445e4d1ac4185d4ce961c9f.
- Private manual execution packet: same branch, MANUAL-CHAT-EXECUTION-PACKET.md, blob 377fd816b9ed9f4819d85001215405461f2bc691.
- Candidate rule: public branch docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md, blob 483d062d8fd875f8792fca89e6d9b4aeac32d420.

The v2 composition is 9 core causal-method defects, 1 source-version interpretation case, 7 adequate-method trigger controls, 4 no-trigger controls and 1 target-trial-only control (17 specialized triggers, 5 nontriggers). The private CASE-REVIEW-DIRECTIVE.md (blob d474e4b797662c377b3a7f7adfe5fb5b52cc574b) requires an independent review chat before freezing. The public inputs and private key contain 22 unique matching case IDs. Model-facing records contain only case_id and case_text; expected diagnoses remain private.

The pilot is prepared but NOT FROZEN / NOT RUN. No model outputs or scores exist. The manual packet requires a separate independent case-review Temporary Chat first, then two matched producing Temporary Chats and a fourth blinded grading Temporary Chat. This current chat has no verified tool to create or control those separate contexts; the owner must perform that UI action. Do not use paid model/API inference. Do not attach the private grader key to either producing chat.


## Current benchmark v2 disposition

The earlier 21-case v1 pilot has been superseded before any model output. The active v2 packet contains 22 cases: 9 core defects, 1 source-version interpretation challenge, 7 adequate/qualified trigger controls, 4 ordinary no-trigger controls and 1 target-trial-only control. The private model key/protocol/manual packet and independent-review directive are pinned in `tasks/ACTIVE-TASK.json` and the current-state checkpoint.

The next step is not model execution. First obtain an independent fresh-context PASS on every case and key row using the private `CASE-REVIEW-DIRECTIVE.md`. Then freeze the exact blobs. Run the paired pilot only if the UI can enforce and verify that no external retrieval tools are available in the producing chats; otherwise record the platform boundary and do not run. No outputs or scores exist.

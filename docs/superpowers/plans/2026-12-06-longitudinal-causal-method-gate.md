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

The canonical 21-case semisynthetic development pilot is saved:
- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl` (current blob SHA `bf69ef4ee66a18d8a4084672bf600709b80a2c44`)
- Public instructions: `benchmarks/longitudinal-causal-method-gate/v1/README.md`
- Private grader key and scoring rubric: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v1`, `research/askrigor-longitudinal-causal-benchmark-v1/GRADER-KEY.json` (blob SHA `b3600bd3494e658352a884f88f13ab1da5f5a356`)
- Private paired-evaluation protocol: same branch, `EVALUATION-PROTOCOL.md` (blob SHA `b8e7e90d3e541eea7bacb540a64f8244556726e0`)

The pilot contains 9 core source-grounded defect cases, 1 source-version interpretation case, 6 cases where the specialized review should trigger but find no material defect, 4 no-trigger controls, and 1 no-trigger case that still requires the ordinary target-trial audit. The model-facing file contains only case IDs and neutral prompts; it contains no expected labels, rubric or source mappings. The private key is in the private owner-pages repository. The exact public input blob was read back and parsed as 21 unique JSONL cases. The private key contains a one-to-one set of 21 expected classifications; LCM-18 is scored separately as source-version interpretation. The public input and private key IDs were rechecked after the latest edits; they match one-to-one. The private evaluation protocol now pins the current public input SHA `bf69ef4ee66a18d8a4084672bf600709b80a2c44`.

The 21-case sample is deliberately exploratory and cannot estimate low false-positive rates precisely. A separate preliminary 18-case packet created during this continuation is explicitly superseded and must not be used. Predeclared pilot signals are in the private key: detect at least 8/9 defect cases; no more than 1/6 false critical verdicts on adequate-trigger cases; no more than 1/5 false specialized activations on no-trigger cases; and at least 0.5/10 mean improvement on the nine core defect cases without reducing the combined negative-control mean. These are development signals, not confirmatory acceptance criteria. Any pilot-driven candidate revision requires a new untouched holdout.

The candidate draft now includes explicit three-way outcomes (no trigger / trigger but adequate / trigger with material issue), the D-only sequential-trial boundary, and anti-overtrigger rules for cloning, truncation, initiation-only estimands, case-cohort weights and average resource caps.

**Paired evaluation has not been run.** The current connected tool set has no callable action for creating and operating isolated Temporary Chats or launching a cloud-agent task. A manual owner-operated zero-model-API-spend route is prepared in the private packet; it requires the owner to open two producing Temporary Chats and a third blinded grading chat. This chat cannot create or control those contexts. Do not substitute self-evaluation by the producing model or use paid inference.



## Canonical benchmark v1 reconciliation — 2026-12-06

The only active development pilot is the 21-case v1 packet:
- Public model-input blob: bf69ef4ee66a18d8a4084672bf600709b80a2c44
- Private grader-key blob: b3600bd3494e658352a884f88f13ab1da5f5a356
- Private evaluation-protocol blob: b8e7e90d3e541eea7bacb540a64f8244556726e0
- Model-input IDs and grader-key IDs match exactly, 21/21. The model-facing file contains only case_id and case_text.

Composition: 9 core method/reporting defects; 1 source-version interpretation case; 6 adequate/qualified trigger cases; 4 no-trigger controls; and 1 target-trial-only control. There are 16 specialized triggers (9 core defects, 1 source-version interpretation, 6 adequate-method controls) and 5 nontriggers. Trigger status is distinct from whether the method is defective.

A separate 22-case v0.3 draft was created during continuation and is explicitly superseded; do not use it. The public v1 README and paired-run directive now point to the canonical v1 packet and private grader key.

The Caniglia version audit was corrected: all inspected versions retain the generic prior-visit indicator L(t-1)>x. The 2021 journal version does not replace that generic CD4 rule with a current-visit below-threshold rule; its simulation section contains a separate two-time-point rule. The source-level mismatch is between the generic formula and applied narrative, not a proven change between preprint and journal or proof of a reversed empirical implementation.

Paired execution remains NOT RUN because no zero-cost independent model-inference route with two isolated identical-configuration arms is available in the current connected tool set. No paid inference is authorized.


## Manual paired-run packet and remaining boundary

The exact owner-operated zero-model-API-spend packet is stored in private owner-pages branch research/askrigor-longitudinal-causal-benchmark-v1 at MANUAL-CHAT-EXECUTION-PACKET.md (blob SHA b35e1c2d4a96c757e1f10357fa3181d048063864). It pins the exact public inputs and standalone candidate rule (`docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md`, blob `483d062d8fd875f8792fca89e6d9b4aeac32d420`), gives baseline and candidate prompts, requires matched model/reasoning/tool settings, separates the private grader key from both producing chats, and specifies a third blinded grading chat.

No independent-review-v1 file exists; do not claim one was completed. The prior v0.1 review is not a review of this v1 packet. The v1 packet remains DRAFT / NOT FROZEN / NOT RUN. The current public model-input blob is bf69ef4ee66a18d8a4084672bf600709b80a2c44, the private grader-key blob is b3600bd3494e658352a884f88f13ab1da5f5a356, and the private evaluation-protocol blob is b8e7e90d3e541eea7bacb540a64f8244556726e0. The active task lock binds these exact identities.

**Next action requiring the owner:** open the two producing Temporary Chats, follow the private packet, save both outputs unchanged, then open the third blinded grading chat. If the user does not run those chats, the benchmark remains prepared but unevaluated. No model outputs or scores exist. No paid inference, production protocol changes, PR, merge or deployment are authorized.

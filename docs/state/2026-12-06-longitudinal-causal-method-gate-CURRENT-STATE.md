# Longitudinal causal-method gate — current state

- Task: askrigor-longitudinal-causal-method-gate-v1
- Status: INCOMPLETE — primary-source audit substantially complete; HRP coverage map saved; paired benchmark not started.
- Branch: chat/longitudinal-causal-method-gate-20261206
- Base: main at 578cc6fd6c15e4b57419dccd81bcf850622a7f76
- Plan: docs/superpowers/plans/2026-12-06-longitudinal-causal-method-gate.md
- Source registry: docs/state/2026-12-06-longitudinal-causal-method-gate-SOURCE-REGISTRY.json
- Consolidated source audit: docs/audits/2026-12-06-longitudinal-causal-method-source-audit.md
- HRP coverage map: docs/state/2026-12-06-longitudinal-causal-method-gate-HRP-COVERAGE-MAP.md
- Fit audit: docs/audits/2026-12-06-hrp-longitudinal-method-gate-fit-audit.md
- Candidate draft: docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md
- Workspace: GitHub only. No laptop storage or local worktree.

## Owner outcome

Determine whether a conditional longitudinal causal-method gate improves detection and diagnosis without over-triggering compared with unchanged HRP.

## Verified source work

- Robins, Hernán & Brumback (2000), the foundational MSM methods paper (DOI 10.1097/00001648-200009000-00011), and the distinct applied zidovudine survival companion (DOI ending 00012) were separately identified and fully inspected. The two articles are not interchangeable.
- The theoretical paper establishes the two-part treatment-confounder-feedback trigger: a time-varying covariate predicts outcome and later treatment, and prior treatment affects the later covariate. It explains why conventional adjustment can be biased and presents MSM/IPTW and SNM/g-estimation with their assumptions.
- The applied 2000 zidovudine paper was fully inspected, including weight formulas, empirical weight distributions, method comparison, discussion, assumptions and SAS appendix. It reports 2,178 men, 143,194 person-months, stabilized treatment/censoring weights, and the contrast between crude, baseline-adjusted and MSM estimates. It did not perform a weight-truncation analysis; stabilized versus unstabilized weights were compared.
- Cole et al. (2007), DOI 10.1093/aje/kwm047, full nine-page article inspected through discussion, limitations and robust-variance appendix. It reports weight probability/range diagnostics, percentile distributions and truncation sensitivity, plus dropout sensitivity. The publisher PDF endpoint was access-restricted; the complete article was inspected via a full-text mirror.
- Cain et al. (2011), DOI 10.7326/0003-4819-154-8-201104190-00001, main article and Appendix 2 narrative inspected in the PMC-indexed author manuscript. The Appendix 2 figure image remains uninspected. The audit records the 20,971 eligible cohort, 8,392 later outcome subset, six-month grace period, strategy-specific copies/artificial censoring, original-cohort weight fitting, separate pre/post-CD4 threshold models, truncation at 10, and initiation-only estimand.
- Cole et al. (2012) case-cohort parent and Appendices 1–2 inspected; Cole/Hudgens erratum is a notation correction and explicitly states no consequences for results or simulations. Case-cohort sampling weights are distinct from treatment/censoring weights.
- Four Caniglia source records are distinct: arXiv:1903.06488v1; Research Square DOI 10.21203/rs.2.17008/v1 (8 Nov 2019); Research Square DOI 10.21203/rs.2.18323/v1 (6 Dec 2019); and 2021 journal article DOI 10.1002/sim.9107. All four main texts were inspected separately.
- The 2021 journal version adds a stochastic-strategy weighting extension, a g-formula comparison, a 25,000-subject illustrative simulation, expanded resource/stock-out context and fuller application reporting (47,635 eligible people; 1,476,685 strategy copies). The author-associated public R simulation repository and its README/rc_sim.R were inspected.
- **Correction to earlier notes:** the generic monitoring strategy indicator L(t-1)>x remains in the 2021 journal version, just as in both Research Square versions. It was not changed to L(t)<x. The journal simulation separately uses a two-time-point rule based on |L(t)|>x(t); that is not a correction to the general CD4 monitoring rule. The generic indicator appears directionally inconsistent with the applied narrative of more frequent monitoring below the CD4 threshold, but this is a source-level ambiguity across all versions, not proof of a wrong empirical implementation.
- **Resource-cap correction:** arXiv v1 uses a strict <κ expression in its early formal definition; its optimizer uses ≤κ. Both Research Square versions use ≤κ in formal definition and optimizer. The 2021 journal version writes <κ in its early formal definition but ≤κ in its later optimizer and applied algorithm (four or fewer measurements). This is an internal journal-text inconsistency, not a clean method change.
- The exact 8 Nov Research Square v1 already says an individual may have more than four tests while the population average must be four or fewer. No material difference between the two Research Square main texts was identified.

Detailed audits:
- docs/audits/2026-12-06-longitudinal-causal-method-source-audit.md
- docs/audits/2026-12-06-hernan-2000-zidovudine-survival-application-audit.md
- docs/audits/2026-12-06-cain-2011-appendix2-longitudinal-method-audit.md
- docs/audits/2026-12-06-cole-hudgens-2012-case-cohort-msm-audit.md
- docs/audits/2026-12-06-caniglia-preprint-version-comparison.md
- docs/audits/2026-12-06-caniglia-2019-2021-dynamic-msm-version-comparison.md
- docs/audits/2026-12-06-caniglia-journal-simulation-code-audit.md
- docs/audits/2026-12-06-hrp-longitudinal-method-gate-fit-audit.md
- docs/audits/2026-12-06-rct-per-protocol-longitudinal-causal-source-audit.md

## Existing-work and architecture result

Disposition: ADAPT/COMPOSE + experiment, not invent.

Established methods already cover:
- MSM/IPTW;
- parametric g-formula;
- SNM/g-estimation;
- history-adjusted/dynamic MSMs;
- sequential trial emulation and clone-censor-weight;
- sequential positivity diagnostics (including sPoRT);
- treatment/censoring weight diagnostics and truncation trade-offs.

Current HRP already covers broad study-method review, design capability, target-trial alignment and general causal discipline. It does not explicitly route the reader through the two-part treatment-confounder-feedback trigger, g-method selection, sequential positivity/weight diagnostics, or strategy-specific artificial censoring. The similarly named LongitudinalCausalConstraintMap is for an individual clinical history, not an epidemiological study-method audit.

The existing StudyMethodAudit action has thirteen broad evidence-linked domains and free-text findings. It can carry the method-specific details; no new typed schema/domain or tool is presently justified.

The narrow candidate is one conditional subrule within StudyMethodReliabilityGate. It must not activate for repeated measures alone, static exposure, descriptive trajectories, or randomized ITT/treatment-policy assignment where the effect of adherence is not the target. A randomized-trial per-protocol/hypothetical estimand may trigger when post-randomization deviations create time-varying selection/confounding; sparse measurement can leave residual confounding even with IPW. Initiation-only estimands do not automatically require discontinuation adjustment. Structural positivity failure is an identification problem, not a weight-truncation inconvenience. A per-person average resource cap is not a finite-capacity competition model.

## Benchmark status

A candidate case set exists as working material but is not frozen. No paired model runs, blinded scoring or model-behavior claims have been made.

Positive cases should cover:
- actual treatment-confounder feedback;
- strategy-compatible cloning and artificial censoring;
- sequential positivity failure in a history-defined subgroup;
- treatment/censoring weight diagnostics and sensitivity;
- time-zero/eligibility/assignment misalignment;
- resource-cap estimand mismatch.

Negative cases should cover:
- longitudinal descriptive outcome trajectories;
- time-varying covariates not affected by prior treatment;
- static baseline exposure;
- baseline-randomized ITT assignment without observational treatment weighting;
- correct initiation-only estimand without discontinuation adjustment;
- a per-person average cap correctly described as no-interference/no-competition.

The next decisive step is to independently review the source-grounded pilot packet and freeze the case manifest, expected diagnoses, scoring and evaluator boundary before either arm is evaluated. The canonical v1 pilot contains 20 cases: 10 trigger-defect, 5 trigger-adequate, 4 no-trigger, and 1 no-trigger/ordinary-target-trial-only. The public model-input file is `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl`; its current Git blob SHA is `c46116aa09162d203b893c7b59874b4c0b72a4d9`. The private grader key is on owner-pages branch `research/askrigor-longitudinal-causal-benchmark-v1`, blob SHA `b3600bd3494e658352a884f88f13ab1da5f5a356`; the private evaluation protocol blob SHA is `846dfe81de859ca45d98daf14fa706ffda51a5b0`. The earlier 18-case draft created during this continuation is explicitly marked superseded in its public files and private key; do not use it. A static text/contract test can establish that the candidate contains the required rules; it cannot establish that a model follows them. No paid inference or provider spend is authorized. Any same-model manual smoke must be labelled exploratory, not independent validation.

## Remaining work

1. Inspect the Cain Appendix 2 figure if it adds information not in the narrative; otherwise record the limitation and proceed.
2. Decide whether Caniglia supplemental material adds any method-critical content beyond the full journal text and inspected simulation code; no supplementary evidence is currently needed to establish the main method.
3. Freeze positive/negative benchmark cases, expected diagnoses, scoring and evaluator boundary.
4. Run a bounded paired evaluation against unchanged HRP only through an authorized zero-spend route; if no independent route exists, report that boundary rather than claiming a paired model benchmark.
5. Only if results demonstrate incremental benefit, prepare a minimal candidate protocol edit on this branch and run exact-head GitHub Actions.

## Boundaries

No production HRP/Universal mutation, paid inference, merge, deployment, publication, or laptop/local storage. No PR yet. The owner outcome remains OPEN until a defensible benchmark and reviewable result exist.

## Resume instruction

Read tasks/ACTIVE-TASK.json, this checkpoint, the source registry, consolidated source audit, HRP coverage map, fit audit and candidate draft from this branch. Continue with source-grounded positive/negative benchmark case construction. Do not use laptop storage.


## Randomized-trial per-protocol boundary

Young et al. 2019 and Xuan et al. 2024 are now audited in `docs/audits/2026-12-06-rct-per-protocol-longitudinal-causal-source-audit.md`. They establish the important distinction that baseline randomization protects the ITT/treatment-policy estimand, not automatically a hypothetical per-protocol estimand after nonrandom deviations. When deviations are associated with time-varying prognostic factors that affect outcomes and may be affected by prior treatment, naive censor-at-deviation/per-protocol analyses can be biased; IPCW/g-methods require adequate measurement and an untestable no-unmeasured-confounding assumption. The public candidate and pilot now include a matched per-protocol positive case and ITT negative control.

## Superseded private benchmark drafts

The earlier private `owner-pages` v0.1/v0.2 case packets in branch `research/longitudinal-causal-method-gate-20261206` are retained for provenance only and must not be used for evaluation. The active benchmark is now v1, with public model inputs in `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl` and the private grader/evaluation protocol in `owner-pages` branch `research/askrigor-longitudinal-causal-benchmark-v1`. The active lock is authoritative for these paths and identities.

## Additional source-grounded structure-separation case

Dickerman et al. (2019), “Avoidable flaws in observational analyses: an application to statins and cancer” (DOI 10.1038/s41591-019-0597-x), has now been retrieved as a complete 25-page accepted-version PDF and passed AskRigor's 13-domain source-linked study-method audit. The full audit is saved at `docs/audits/2026-12-06-dickerman-2019-sequential-trial-per-protocol-audit.md`.

This is a particularly useful benchmark case:
- It emulates 194 sequential monthly trials, with dynamic statin initiation/continuation strategies.
- Its per-protocol analysis censors deviations and uses time-varying nonstabilized inverse-probability weights, truncated at the 99th percentile.
- It also demonstrates severe immortal-time/selection bias from classifying people by observed postbaseline treatment duration.
- But it does **not** demonstrate that prior statin exposure caused the time-varying covariates in the per-protocol weights. It must not be cited as proof of treatment-confounder feedback.

The candidate draft and source registry now include this as a positive case for sequential trial emulation, dynamic strategy/per-protocol weighting and immortal-time-bias detection, and a negative control for unsupported treatment-confounder-feedback claims. This directly tests whether the proposed gate can distinguish related but non-equivalent causal structures.



## Benchmark pilot prepared

- Public model-input file: benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl
- Public instructions: benchmarks/longitudinal-causal-method-gate/v1/README.md
- Private grader key: u-dont-existDOTcom/owner-pages, research/askrigor-longitudinal-causal-benchmark-v1/GRADER-KEY.json
- Private evaluation protocol: u-dont-existDOTcom/owner-pages, research/askrigor-longitudinal-causal-benchmark-v1/EVALUATION-PROTOCOL.md
- Readback verified: 21 unique JSONL case IDs; model-facing fields contain only case_id and case_text, with no expected labels or grader metadata. Corrected a duplicated instruction sentence in LCM-18; current model-input Git blob SHA is `c46116aa09162d203b893c7b59874b4c0b72a4d9`, also bound in the private evaluation protocol.
- Composition: 10 trigger-defect cases, 5 trigger-but-adequate cases, 4 no-trigger cases, and 1 sequential-trial case that stays under ordinary target-trial review but does not activate the specialized g-method subgate.
- The pilot is exploratory only. The scoring and predeclared pilot signals are private. No model outputs have been generated or scored.

## Current run boundary

The available connected tools provide GitHub, AskRigor research/audit actions, and Railway cloud-agent status/model-list actions, but no callable cloud-agent task-launch action or other direct model-inference action for running two isolated, identical-configuration HRP arms. Railway lists ChatGPT and Anthropic model options, but listing models does not establish a zero-cost execution route. The zero-spend boundary remains active. Do not use paid inference or claim a paired evaluation from the current model's self-review. Next step is to obtain a verified zero-cost independent execution route, then run both arms on the frozen model-input file with the private grader withheld.


## Superseded private packet workspace

The earlier private packet branch `owner-pages:research/longitudinal-causal-method-gate-20261206` is retained as provenance only and is not the active evaluation packet. Its v0.1/v0.2 case files must not be used for scoring.

The canonical benchmark is the 20-case public model-input JSONL at `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl`, with the private grader key and evaluation protocol in `owner-pages:research/askrigor-longitudinal-causal-benchmark-v1`. The active task lock points to this canonical pair.

## Additional negative-control source

Coffman et al. (2016), “To condition or not condition? Analysing ‘change’ in longitudinal randomised controlled trials” (DOI 10.1136/bmjopen-2016-013096; PMCID PMC5223669), has been read to exhaustion and passed the source-linked 13-domain audit. Its Group Medical Clinics example is a baseline-randomized two-arm trial with repeated LDL measurements at fixed follow-up times, analyzed with ANCOVA, LDA and cLDA. The estimand is the randomized treatment-policy contrast; no dynamic treatment strategy or per-protocol adherence effect is targeted.

This is now a named negative-control case: the proposed g-method subgate must not activate merely because the study is longitudinal or measures outcomes repeatedly. Audit: `docs/audits/2026-12-06-coffman-2016-longitudinal-rct-negative-control-audit.md`. The candidate draft and source registry have been updated.


## Runtime HRP verification

Loaded live AskRigor HRP index/core and relevant sections under runtime manifest HRP 20.6.54 (revision 2026-12-03; SHA-256 `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad`). Confirmed the protocol includes ResearchQuestionAndEstimandGate as well as existing study-method, target-trial, causal-inference and individual-case longitudinal rules. The Dickerman et al. 2019 statin/cancer source audit is a boundary case: it uses sequential trial emulation and per-protocol IP weighting but does not explicitly establish treatment-confounder feedback.

AskRigor's research planner was unavailable for this turn because the account had reached its daily 20-call planning limit; no plan_research action was exposed by the connected tool list. The Atlas search found three unreviewed leads (P-1329 to P-1331) for the Dickerman paper. The paper itself was independently read from the UCL accepted manuscript; the Atlas cards remain marked not checked by supervisors and are not treated as established findings.


## Cain figure and Caniglia supplement access decision

The Appendix 2 figure image itself remains inaccessible through the current web route, but the full appendix text enumerates all six hypothetical participant histories and the exact clone/censor consequences. The figure is not method-critical for the gate; the bounded limitation is recorded in docs/audits/2026-12-06-longitudinal-causal-figure-supplement-check.md. The Caniglia 2021 publisher page lists no separate supporting-information file; the public simulation code repository has been audited. No further retrieval is needed unless a new question depends on the missing figure image or supplement.

## Current authoritative benchmark integrity

- Public model-input blob: bf69ef4ee66a18d8a4084672bf600709b80a2c44.
- Private grader-key blob: b3600bd3494e658352a884f88f13ab1da5f5a356.
- Private evaluation-protocol blob: 846dfe81de859ca45d98daf14fa706ffda51a5b0.
- 21 unique input IDs and 21 unique key IDs match one-to-one; input records expose only case_id and case_text; no answer/grader fields are present. The Caniglia LCM-18 source-version interpretation case is scored separately from the 9 core method defects; it is not counted as a causal-method defect.
- Composition: 9 core trigger-defect, 1 trigger-source-interpretation (not a core causal-method defect), 5 trigger-adequate, 4 no-trigger and 1 no-trigger-target-trial-only.
- The pilot remains not frozen/not run; no model outputs or scores exist.


## LCM-18 source-version correction

The public model-input case LCM-18 and private grader key were reconciled with the complete Caniglia version audit. All inspected versions retain the generic prior-visit indicator L(t-1)>x; the 2021 journal version does **not** replace it with a current-visit below-threshold indicator. The journal's separate two-time-point simulation uses a different rule and must not be conflated with the generic CD4 monitoring example. The remaining issue is a source-level mismatch between the generic notation and the applied narrative, not proof that the empirical implementation was reversed.

The corrected model-input blob is c46116aa09162d203b893c7b59874b4c0b72a4d9, and the private evaluation protocol was updated to bind that exact blob. The public input and private grader each contain 20 matching unique IDs; the input records expose only case_id and case_text. No model outputs have been observed, so the pilot remains unrun.


## Preliminary packet supersession

The separate 18-case draft under `docs/benchmarks/longitudinal-causal-method-gate-20261206/` and its private key under owner-pages branch `research/longitudinal-causal-benchmark-20261206` are superseded. Their files now say so explicitly. The separate 22-case v0.3 draft on owner-pages branch `research/longitudinal-causal-method-gate-v0.3` is also superseded. The only active pilot is the 20-case v1 packet under `benchmarks/longitudinal-causal-method-gate/v1/` with its matching private grader key and evaluation protocol.


## Canonical benchmark v1 — prepared, not frozen or run

The earlier 11-, 18- and 22-case drafts are superseded. The current canonical pilot is:

- Public model inputs only: `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl` on this AskRigor branch; 21 unique JSONL cases, blob SHA `c46116aa09162d203b893c7b59874b4c0b72a4d9`.
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v1`, file `GRADER-KEY.json`, blob SHA `510b8030f82ea926346e419f09b0a0958532334e`.
- Private evaluation protocol: same branch, `EVALUATION-PROTOCOL.md`, blob SHA `e190383e76e5c7bfd224d54e46c565a2cb1bebf6`.
- Counts: 9 core trigger-defect, 1 trigger-source-interpretation, 5 trigger-adequate, 4 no-trigger, 1 no-trigger-target-trial-only. Total 20.
- Model input/key case IDs match exactly from LCM-01 to LCM-20. The public JSONL contains only `case_id` and `case_text`; no expected labels, source mappings or grader fields were found.
- The protocol now requires no web, browser, repository, connector, file-search or other external retrieval in either arm; only the case-specific text and neutral instruction may be supplied.

The packet remains DRAFT / NOT FROZEN. No model outputs have been observed and no paired run has been performed. The available connected tools do not expose a verified zero-cost route for isolated same-model inference with exact configuration matching. Do not use paid model/API inference or self-evaluation by the producing model. Independent review of the exact case texts and key remains a prerequisite to freezing.

The superseded 18-case and 22-case private drafts are retained only as history and must not be mixed with benchmark v1.


## Additional randomized-trial positive case: full-adherence per-protocol MSM

Rochon et al. (2016), CALERIE randomized trial, has been read to exhaustion and passed the source-linked 13-domain audit. It shows why the trigger cannot be restricted to observational cohorts:
- The ordinary ITT treatment-policy contrast remains a conventional repeated-measures RCT analysis.
- The distinct full-adherence per-protocol estimand has post-randomization treatment-confounder feedback: prior calorie restriction affects evolving percent weight loss, which predicts future adherence and outcomes.
- The paper uses stabilized weights for the continuous %WL adherence process and separate early-discontinuation/censoring weights.

This pairs with Coffman et al. (2016): both are baseline-randomized longitudinal studies, but the g-method subgate is required only for the per-protocol/full-adherence estimand in Rochon, not for the repeated-measures ITT contrast in Coffman. Audit: `docs/audits/2026-12-06-rochon-2016-rct-adherence-msm-audit.md`. The candidate draft and source registry now include it.


## Final model-input and grader identity readback

The active task lock, public JSONL input, private grader key and private evaluation protocol have been reconciled to the same v1 benchmark. Current blobs: model inputs `c46116aa09162d203b893c7b59874b4c0b72a4d9`; private grader key `510b8030f82ea926346e419f09b0a0958532334e`; private evaluation protocol `e190383e76e5c7bfd224d54e46c565a2cb1bebf6`. The protocol binds the exact current model-input blob and the exact private grader-key blob. It also records the LCM-18 correction and clarifies LCM-11/12's time-varying feedback and case-cohort sampling details. The 20 input IDs match the 20 grader-key IDs; model-facing records contain only case_id and case_text. The pilot remains draft/not frozen/not run.



## Final benchmark v1 readback and supersession correction

The canonical active pilot is the 20-case v1 packet:
- Public model-input blob: bf69ef4ee66a18d8a4084672bf600709b80a2c44.
- Private grader-key blob: b3600bd3494e658352a884f88f13ab1da5f5a356.
- Private evaluation-protocol blob: 846dfe81de859ca45d98daf14fa706ffda51a5b0.
- Exact case IDs match 20/20; model-facing records expose only case_id and case_text.

Composition: 9 core method/reporting defects; 1 source-version interpretation case; 5 adequate/qualified trigger cases; 4 no-trigger controls; 1 target-trial-only control. This is 15 specialized triggers and 5 nontriggers. Trigger status is distinct from defect status.

The separate 22-case v0.3 private draft created during continuation is superseded and must not be used. The public v1 README and paired-run directive have been restored to the canonical v1 packet. The active task lock points to v1.

Caniglia correction: all inspected versions retain the generic prior-visit indicator L(t-1)>x. The journal does not change the generic CD4 rule to current-visit L(t)<x; its simulation has a separate two-time-point rule. The remaining source-level mismatch is between the generic expression and the applied below-threshold monitoring narrative, not a demonstrated preprint-to-journal correction or proof of reversed empirical implementation.

The pilot remains draft/not frozen/not run. No model outputs or scores exist. The manual execution packet is `MANUAL-CHAT-EXECUTION-PACKET.md` in the private benchmark workspace. No paid inference is authorized, and no automated zero-cost paired-inference route is available in the connected tool set; a manual three-Temporary-Chat packet is prepared in the private benchmark workspace and requires owner UI action.


The latest model-input revision adds explicit positivity/identification assumptions and diagnostics to the adequate-trigger controls LCM-07, LCM-11 and LCM-15. The exact public model-input blob and private evaluation-protocol pin were updated together; no model output has been observed, so the pilot remains unrun and un-frozen.



## Latest benchmark input/protocol pin

The 20-case v1 model-input file was refined to make positivity/identification assumptions and diagnostics explicit in adequate-trigger controls LCM-07, LCM-11 and LCM-15. The private key and protocol were updated in lockstep. Current readback:
- Model inputs: bf69ef4ee66a18d8a4084672bf600709b80a2c44.
- Private grader key: b3600bd3494e658352a884f88f13ab1da5f5a356.
- Private evaluation protocol: 846dfe81de859ca45d98daf14fa706ffda51a5b0.
- 20 input IDs and 20 grader IDs match exactly.
No outputs have been observed; the benchmark remains not frozen/not run.


## Additional case added before any evaluation output

LCM-21 was added from the completed Dickerman et al. 2019 source audit. It tests the distinction between sequential trial/per-protocol strategy emulation (which should trigger the conditional review) and treatment-confounder feedback (which the source does not establish). It also tests whether a reviewer separates the main sequential-trial/per-protocol analyses from the paper's flawed post-baseline treatment-duration comparison that demonstrates immortal-time/selection bias.

The pilot is now 21 cases: 9 core causal-method defects, 1 source-version interpretation case, 6 adequate-method trigger controls, 4 no-trigger cases and 1 target-trial-only case. The exact public input, private grader key and private evaluation protocol hashes are bound in tasks/ACTIVE-TASK.json. No model output has been generated; the packet remains not frozen/not run.

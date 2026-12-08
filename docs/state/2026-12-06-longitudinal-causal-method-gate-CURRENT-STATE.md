# Longitudinal causal-method gate — current state

- Task ID: `askrigor-longitudinal-causal-method-gate-v4`
- Status: `ACTIVE — v4 DRAFT / NOT FROZEN / NOT RUN; Stage 3C blind review pending`
- Branch: `research/longitudinal-causal-method-gate-v4-20261207`
- Base: `main` at `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
- Active lock: `tasks/ACTIVE-TASK.json`
- Plan: `docs/superpowers/plans/2026-12-06-longitudinal-causal-method-gate.md`
- v4 model inputs: `benchmarks/longitudinal-causal-method-gate/v4/MODEL-INPUTS.jsonl`
- v4 candidate rule: `docs/state/2026-12-07-longitudinal-causal-method-gate-CANDIDATE-RULE-v4.md`
- v4 source registry: `benchmarks/longitudinal-causal-method-gate/v4/SOURCE-REGISTRY.json`
- v4 coverage notes: `benchmarks/longitudinal-causal-method-gate/v4/COVERAGE-NOTES.md`
- Private v4 workspace: `u-dont-existDOTcom/owner-pages:research/askrigor-longitudinal-causal-benchmark-v4-20261207/research/askrigor-longitudinal-causal-benchmark-v4/`
- Workspace: GitHub artifacts only; no laptop worktree or local storage.

## Owner outcome

Determine whether a conditional extension to the existing `StudyMethodReliabilityGate` improves detection and diagnosis of longitudinal causal-method problems without over-triggering, compared with unchanged HRP.

## Authority and boundaries

- No production HRP or Universal changes.
- No paid model/API inference or provider spend.
- No MCP schema/tool changes, PR, merge, deployment or publication under this task.
- v3 remains preserved as historical and received REVISE at Stage 3A and Stage 3B.
- v4 is a new immutable benchmark identity; any changes after review/freeze require a new version.
- No model-arm outputs or grader outputs exist. The product outcome remains UNCERTAIN / NOT YET TESTED.



## Current v4 status — 2026-12-07

**Active benchmark: v4, DRAFT / NOT FROZEN / NOT RUN.** The owner outcome is unchanged: determine whether a conditional addition to the existing StudyMethodReliabilityGate improves longitudinal causal-method detection and diagnosis without over-triggering, compared with unchanged HRP.

### v3 review result

- Stage 3A blind review: REVISE.
- Stage 3B private key/source reconciliation: **REVISE; not ready to freeze**. Report saved privately at `owner-pages/research/askrigor-longitudinal-causal-benchmark-v3/STAGE3B-RECONCILIATION-2026-12-07.md`, blob `fbd59b39282d70209432cc4b367a922070cd8bbf`.
- Main defects: baseline/candidate prompt asymmetry; Project Instructions widened the tested object and created a router/Forum Signal interaction; LCM-14 trigger ambiguity; LCM-22 key aggregation contradiction; LCM-13 weak no-trigger; LCM-01/18 key tolerance; incomplete grader prompt and case-text access.
- v3 is preserved as historical and remains unfit for freeze. No v3 model outputs exist.

### v4 repairs completed

- New public branch: `research/longitudinal-causal-method-gate-v4-20261207`.
- New private branch: `research/askrigor-longitudinal-causal-benchmark-v4-20261207`.
- 22 unique model-input cases retained.
- LCM-01, 13, 14, 18 and 22 revised as recorded in the private v3-to-v4 addendum.
- Candidate rule now states scope AND material structure explicitly; feedback requires all three links; target-estimand-required structures trigger even when misimplemented; method selection remains open.
- Baseline and candidate share one byte-identical producer prompt; only the additional rule attachment differs.
- Project Instructions are excluded from both arms. The benchmark is explicitly closed-book and gate-level; HRP AccessibleFullTextFirst retrieval behavior and full-router behavior are outside this test.
- Grader now receives case texts, has an exact prompt and model/settings, and uses analysis-level averaging for LCM-21/22 with consistent top-level aggregation.
- Source registry taskId corrected to v4; Martin audit misreference removed; Ravussin correction DOI recorded; Dickerman variance-method audit omission disclosed.
- Public input/rule/source/coverage blobs: `a1e4dc15753d51863b30a2a353a62c0aeaabf9a8`, `0b5f065cabdbcb8b983684b92f414d1abe572c5c`, `55b093a23c019c30e97c7f3a4c0214d5155d5a19`, `76d7b914836290fba404fb9e5a70bab4e7f53f18`.
- Private key/protocol/manual packet/receipt/directive blobs are pinned in the active task lock.

### Next gate

Run a fresh Stage 3C blind review using only the v4 inputs, rule, coverage notes, manual packet, evaluation protocol, HRP and Universal. The reviewer must not see the private key or Stage 1/2/3A/3B reports. If Stage 3C passes, run a separate Stage 3D key/source reconciliation with the private key. No model arms, freeze, PR, merge or production changes until both return PASS.

### Owner outcome progress

No paired baseline/candidate evidence exists. Benchmark preparation and independent review are prerequisites, not evidence that the gate improves AskRigor. The product outcome remains UNCERTAIN / NOT YET TESTED.

## Source audit completed to date

1. **Robins, Hernán & Brumback (2000)**: theoretical MSM paper (DOI `10.1097/00001648-200009000-00011`) and distinct applied zidovudine survival paper (DOI ending `00012`) separately identified and inspected. The theory paper defines treatment-confounder feedback: a time-varying covariate predicts later treatment and outcome, and prior treatment can affect that covariate.
2. **Cole et al. (2007)**: HAART and left-censored HIV RNA (DOI `10.1093/aje/kwm047`), full article inspected through discussion and robust-variance appendix. The audit distinguishes assay left-censoring from dropout/death/therapy censoring and records IPTC weight construction, distributions and sensitivity analyses.
3. **Cain et al. (2011)**: dynamic ART initiation (DOI `10.7326/0003-4819-154-8-201104190-00001`), main text and Appendix 2 narrative inspected. The audit records eligibility/time zero, six-month grace period, copies per compatible CD4 strategy, strategy-deviation artificial censoring, original-cohort weight fitting and truncation. Appendix figure image remains uninspected.
4. **Cole et al. (2012)** case-cohort parent and Appendices 1–2 inspected. The Cole/Hudgens erratum corrects weighted partial-likelihood notation and explicitly states no result or simulation consequence. Case-cohort sampling weights are distinct from causal treatment/censoring weights.
5. **Caniglia et al. (2019–2021)**: four records kept distinct—arXiv:1903.06488v1; Research Square DOI `10.21203/rs.2.17008/v1` (8 Nov 2019); Research Square DOI `10.21203/rs.2.18323/v1` (6 Dec 2019); and 2021 journal DOI `10.1002/sim.9107`. The 2019 versions use the prior-visit/high-covariate rule; the 2021 journal version changes the generic example and strategy function to current-visit/below-threshold. However, its sequential-exchangeability condition and IPTW denominator still use the lagged history through L_{t-1} for N_t, leaving a residual source-level time-index mismatch. This does not prove an empirical implementation error. The journal's separate |L_t|>x_t simulation is a different strategy class. The simulation-code repository and script were inspected; the Wiley Supporting Information tab could not be inspected because direct Wiley article/full-text opens failed, so any additional Wiley-hosted file remains unresolved. The resource constraint is expected average use per person, not real finite-capacity competition under the no-interference assumption.
6. **Dickerman et al. (2019)**: full 25-page accepted-version PDF inspected and 13-domain source-linked audit validated. Sequential trial emulation, per-protocol artificial censoring, time-varying nonstabilized weights and immortal-time/selection bias are covered. The article does not establish that prior statin exposure caused the time-varying covariates; do not infer treatment-confounder feedback from the mere use of time-varying weights.
7. **Rochon et al. (2016), CALERIE RCT**: full article inspected and 13-domain audit validated. The ordinary ITT treatment-policy analysis is a repeated-measures RCT analysis; the distinct full-adherence per-protocol estimand has treatment-confounder feedback because prior/current CR affects evolving % weight loss, which predicts future adherence and outcomes. Separate stabilized weights address continuous adherence and early discontinuation.
8. **Coffman et al. (2016)**: full methods article inspected and 13-domain audit validated. Its baseline-randomized repeated-LDL example is a no-trigger control for the specialized g-method subrule: repeated measures alone do not require MSMs/g-methods.

Detailed source audits are in `docs/audits/`; the source registry records exact identities, access depth and SHA-256 provenance.

## Existing-work and HRP fit

Disposition: **ADAPT/COMPOSE + experiment**, not invent.

Current HRP already covers broad study-method review, study-design capability, target-trial alignment and general causal discipline. It does not explicitly route the reader through the two-part treatment-confounder-feedback condition, g-method selection, sequential positivity/weight diagnostics or strategy-specific artificial censoring. The similarly named `LongitudinalCausalConstraintMap` governs an individual clinical history, not an epidemiological study-method audit.

The existing `StudyMethodAudit` action has thirteen broad evidence-linked domains and free-text findings. It can carry method-specific details; no new typed schema/domain or tool is presently justified.

The candidate rule is one conditional subrule under the existing `StudyMethodReliabilityGate`. It does not trigger for repeated measures alone, static exposure, descriptive trajectories or randomized ITT/treatment-policy assignment where adherence is not the target. It does trigger for a randomized per-protocol/full-adherence estimand when post-randomization adherence/deviation is confounded by evolving covariates affected by prior treatment. Initiation-only estimands do not automatically require discontinuation adjustment. Structural positivity failure is an identification problem, not a weight-truncation inconvenience.

Fit audit: `docs/audits/2026-12-06-hrp-longitudinal-method-gate-fit-audit.md`.

## Active benchmark v2 — prepared, not frozen or run

<badge>NOT RUN</badge>

- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v2/MODEL-INPUTS.jsonl`
  - Git blob SHA: `ef360f5dddea4cf777b74ed319c3ef8db8328075`
  - 22 unique JSONL records; each exposes only `case_id` and `case_text`.
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v2`, `GRADER-KEY.json`
  - Git blob SHA: `0f85835ece49a387db73b658ad3c928a9fd4be2a`
- Private evaluation protocol: same private branch, `EVALUATION-PROTOCOL.md`
  - Git blob SHA: `d151342cfde8a3043e839c175ca9b68c226fa9ed`
- Private manual execution packet Git blob SHA: `81eaa502f30f72a7f74f2ee88cefcbdb0f77753a`
- Private manual execution packet: same private branch, `MANUAL-CHAT-EXECUTION-PACKET.md`
  - Git blob SHA: `81eaa502f30f72a7f74f2ee88cefcbdb0f77753a`
- Candidate rule: `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md`, blob `483d062d8fd875f8792fca89e6d9b4aeac32d420`.
- Composition: 9 core causal-method defects; 1 source-version interpretation; 7 adequate-method triggers; 4 no-trigger cases; 1 target-trial-only case. Total 22; 17 specialized triggers and 5 nontriggers. Trigger status and defect status are separate.
- v2 adds LCM-22 from Rochon et al. (2016), which tests the distinction between baseline-randomized ITT and a full-adherence per-protocol estimand with treatment-confounder feedback. v1 remains unchanged as history.

No model outputs or scores exist. The manual packet requires four separate Temporary Chats: first an independent case-review chat, then two isolated producing chats (baseline and candidate), then a fourth blinded grading chat. This session has no verified tool for creating or controlling those separate contexts. The owner must operate them in the ChatGPT UI and save the review report and raw outputs to GitHub. Do not substitute self-evaluation by the producing model or use paid inference.

## Remaining work

1. **Owner-only paired execution:** open the two producing Temporary Chats and third blinded grading chat using the private v2 packet; save outputs unchanged.
2. After outputs are frozen, grade with the private key and report defect sensitivity, source-interpretation accuracy, adequate-trigger precision, no-trigger specificity, false critical claims and added-work burden separately.
3. Reconcile interface failures separately from semantic misses. If the pilot suggests benefit, construct a larger untouched holdout before claiming validation.
4. If the candidate demonstrates incremental benefit without over-triggering, prepare a minimal protocol edit and run exact-head GitHub Actions. Otherwise revise or reject the candidate.

No production protocol change, PR, merge or deployment is authorized now.


## Current authoritative benchmark — v2

The earlier v1 pilot and its artifacts are superseded. The active task lock now binds the v2 packet:

- Public model inputs: benchmarks/longitudinal-causal-method-gate/v2/MODEL-INPUTS.jsonl, blob ef360f5dddea4cf777b74ed319c3ef8db8328075.
- Private grader key: owner-pages branch research/askrigor-longitudinal-causal-benchmark-v2, GRADER-KEY.json, blob 0f85835ece49a387db73b658ad3c928a9fd4be2a.
- Private evaluation protocol: same branch, EVALUATION-PROTOCOL.md, blob d151342cfde8a3043e839c175ca9b68c226fa9ed.
- Private case-review directive: same branch, CASE-REVIEW-DIRECTIVE.md, blob 73bcdcc31116a25a9dda70dc1c93c4accf67d182.
- Private manual execution packet: same branch, MANUAL-CHAT-EXECUTION-PACKET.md, blob 81eaa502f30f72a7f74f2ee88cefcbdb0f77753a.
- Candidate rule: public branch docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md, blob 483d062d8fd875f8792fca89e6d9b4aeac32d420.

The v2 pilot has 22 cases: 9 core causal-method defects, 1 source-version interpretation case, 7 adequate-method trigger controls, 4 no-trigger controls and 1 target-trial-only control (17 specialized triggers, 5 nontriggers). The model-input and grader-key case IDs match one-to-one; model-facing records contain only case_id and case_text. The private grader key is not in the public repository.

## Execution boundary

The manual zero-model-API-spend route is prepared but not executed. Before either producing arm runs, the packet requires an independent case-packet review using the private `CASE-REVIEW-DIRECTIVE.md` in a fresh Temporary Chat. The review must PASS and its report must be saved privately. Only then should the owner open two matched producing Temporary Chats (baseline and candidate) and a fourth blinded grading Temporary Chat, following the private manual packet. This chat has no verified tool to create or control those separate contexts. No model outputs or scores exist. The packet remains NOT FROZEN / NOT RUN. No paid model/API inference is authorized.

The next required owner action is the independent review chat. If it returns PASS, run the two producing chats and the blinded grader, saving raw outputs in private owner-pages. The producing chats must not receive the private grader key. The grading chat receives anonymized outputs and the private key only after both outputs are frozen. Same-model-family review/grading is a separate context, not an independent model-family replication; disclose that limitation.


The mandatory independent case-review directive is pinned at `CASE-REVIEW-DIRECTIVE.md`, private v2 branch blob `73bcdcc31116a25a9dda70dc1c93c4accf67d182`. The manual sequence is four Temporary Chats: independent case review, baseline arm, candidate arm, blinded grader. No model outputs exist; the reviewer must PASS before the producing arms are run.


## Latest authoritative v2 pre-run gate — 2026-12-06

The active benchmark is now the **22-case v2 pilot**, superseding the earlier v1 21-case packet before any model output was generated. The exact public model-input blob is `ef360f5dddea4cf777b74ed319c3ef8db8328075`; the private grader key is `0f85835ece49a387db73b658ad3c928a9fd4be2a`; the private evaluation protocol is `d151342cfde8a3043e839c175ca9b68c226fa9ed`; the private manual execution packet is `81eaa502f30f72a7f74f2ee88cefcbdb0f77753a`; the independent case-review directive is `73bcdcc31116a25a9dda70dc1c93c4accf67d182`; and the private run-receipt template is `606c8125821028f722660783f9b6f9e74dcbf2e4`. The private benchmark workspace is pinned at commit `145a6c62edb0097687b1ec92054c20fd5489bf18`.

Composition: 22 cases; 17 trigger cases (9 core method defects, 1 source-version interpretation challenge, 7 adequate/qualified trigger controls) and 5 no-trigger controls (4 ordinary no-trigger cases plus 1 target-trial-only control). The 22 input IDs and private key rows have matching counts. The model-input file contains only case IDs and case text; the expected findings remain private.

**Status: DRAFT / NOT FROZEN / NOT RUN.** A separate fresh-context reviewer must first audit every case against the private key and source record using `CASE-REVIEW-DIRECTIVE.md`, and return PASS. Only then may the exact blobs be frozen. After that, the owner may run the four-Temporary-Chat paired pilot only if the interface can disable and verify web, browser, connector, repository, file-search and all other external retrieval in the producing chats. If that boundary cannot be enforced, do not run. This assistant cannot create or control the required separate chats. No model outputs, scores or paired results exist.


## Source-reacquisition and supplement check — 2026-12-06 22:35 UTC

- Added a separate foundational-theory audit for Robins, Hernán & Brumback (2000), DOI 10.1097/00001648-200009000-00011, at `docs/audits/2026-12-06-hernan-2000-foundational-msm-theory-audit.md`. This closes the previous ambiguity where the companion zidovudine application had an audit but the foundational theory paper did not have its own dedicated audit artifact.
- Rechecked the Cain et al. (2011) live PMC article. Appendix 2 is present in the full text and the complete six-person strategy-compatibility narratives are available. The Appendix Figure's own image page was identified, but the image pixels have not been inspected; retain this as a narrow open item, not a claim that Appendix 2 is unaudited.
- Rechecked Caniglia et al. (2021) publisher/PubMed pages. No separate supporting-information link appeared in the accessible records or targeted search. Supplement availability remains unconfirmed; do not infer that no supplement exists.
- Rechecked the Cole/Hudgens correction in live PMC and OUP records. It corrects the displayed weighted partial-likelihood notation in the case-cohort and full-cohort expressions and explicitly states no consequences for results or simulations.
- Re-acquisition through AskRigor's full-text route was not uniformly successful: Robins theory and Caniglia returned partial text; Cole 2007 publisher PDF was fetch-blocked (a full-PDF public copy was independently located by web index); Cain PMC route returned a timeout/identity mismatch despite live PMC text being readable; the erratum route returned abstract-only despite the full correction text being readable on live PMC/OUP. These are acquisition-route limitations, not evidence that the prior full-text audits are false. Exact route receipts remain in the research session; no unseen text was used.
- Atlas lexical search for the exact longitudinal-causal-method research target returned no stored frontier match. This is not evidence that no relevant Atlas findings or external literature exist; earlier Atlas findings must still be considered separately.
- AskRigor's research-planning action was unavailable in this session's exposed action set, so no formal AskRigor plan receipt is claimed. The source-by-source audit and access ledger above is the executed work plan for this continuation.


## Caniglia source correction and benchmark repair — 2026-12-06

A direct read of the 2021 journal author manuscript (PMC9017598) disproved the prior comparison's claim that the journal version retained the 2019 generic CD4 rule. The correct lineage is:
- arXiv v1 (14 Feb 2019), Research Square rs.2.17008/v1 (8 Nov 2019), and Research Square rs.2.18323/v1 (6 Dec 2019) use the generic prior-visit rule (N_t=1\{L_{t-1}>x\}).
- The 2021 journal version changes the generic rule to (N_t=1\{L_t<x\}). Its notation defines (L_t) as the covariate at time t, and the strategy function maps history through (L_t) and prior monitoring to (N_t). The applied HIV strategy also calls for more frequent monitoring below the CD4 threshold. The journal's sequential-exchangeability condition and IPTW denominator nevertheless retain the lagged history through L_{t-1} for N_t, leaving a residual time-index mismatch with the strategy function. This does not prove that the empirical implementation was wrong.
- The journal's separate two-time-point illustrative simulation uses (|L_t|>x_t), a different strategy class. It must not be conflated with the clinical CD4-threshold application.

The comparison audit now records this correction and the journal's supplement status. The article explicitly points to the R simulation code as supplementary material; the GitHub repository and script were inspected. No separate standalone web appendix/PDF was listed in the accessible PMC Associated Data or Wiley article record. The evidence supports "code repository identified; no additional separate supplement located", not an absolute claim that no supplement exists.

**Benchmark consequence:** LCM-18's previous public case text and private expected answer incorrectly asserted that the 2021 journal version retained the 2019 formula. Since no model outputs exist and v2 is still discovery/development (not frozen validation), both the public case and private grader key have been corrected in place. New public model-input blob: `ef360f5dddea4cf777b74ed319c3ef8db8328075`. New private grader-key blob: `0f85835ece49a387db73b658ad3c928a9fd4be2a`. Case count and composition remain 22 / 17 trigger / 5 nontrigger; LCM-18 remains the single source-version interpretation case. All packet hashes and the active task lock must be refreshed before any independent review or freeze. No model outputs have been generated.


## Refreshed v2 benchmark identities — 2026-12-06

After the LCM-18 source correction, the public and private v2 artifacts and all dependent instructions were updated before any model outputs existed. Current identities read back from GitHub:

- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v2/MODEL-INPUTS.jsonl`, blob `ef360f5dddea4cf777b74ed319c3ef8db8328075`.
- Private grader key: `GRADER-KEY.json`, blob `0f85835ece49a387db73b658ad3c928a9fd4be2a`.
- Private case-review directive: blob `73bcdcc31116a25a9dda70dc1c93c4accf67d182`.
- Private evaluation protocol: blob `d151342cfde8a3043e839c175ca9b68c226fa9ed`.
- Private manual execution packet: blob `81eaa502f30f72a7f74f2ee88cefcbdb0f77753a`.
- Private run-receipt template: blob `606c8125821028f722660783f9b6f9e74dcbf2e4`.
- Private benchmark branch head: `1cd6c0a3b9b5d4472d976398e640e7f3f260104a`.

The active task lock was refreshed to these identities. Case count/composition are unchanged. The benchmark remains DRAFT / NOT FROZEN / NOT RUN; no outputs exist. Independent case review must use the refreshed directive and exact blobs.


## Final Caniglia timing reconciliation and refreshed packet — 2026-12-06

The primary-source comparison now identifies the exact residual issue:
- The 2019 arXiv and both 2019 Research Square versions use (N_t=1\{L_{t-1}>x\}). Their strategy function, sequential-exchangeability condition and weight denominator all use lagged covariate history for (N_t). The generic inequality direction conflicts with the applied clinical description of more frequent monitoring below the CD4 threshold.
- The 2021 journal version changes the generic example to (N_t=1\{L_t<x\}), and defines the strategy function over history through (L_t). This aligns the generic rule's direction with the applied below-threshold monitoring schedule.
- However, the journal's sequential-exchangeability condition (equation 3) and IPTW denominator in Section 3 still use (\bar L_{t-1}) for (N_t). The strategy's stated information set and the identifying/weighting history are therefore not fully aligned in the text. This is a genuine source-level timing ambiguity, but it does not prove that the empirical application was implemented incorrectly.
- The journal's separate two-time-point simulation rule ( |L_t|>x_t ) is a different strategy family and must not be conflated with the applied CD4 monitoring rule.

LCM-18's public prompt, private key, independent review directive, evaluation protocol, manual execution packet, and run-receipt template have all been updated again to test this exact distinction. Current artifact identities:
- Model inputs: `ef360f5dddea4cf777b74ed319c3ef8db8328075`.
- Private grader key: `0f85835ece49a387db73b658ad3c928a9fd4be2a`.
- Case-review directive: `73bcdcc31116a25a9dda70dc1c93c4accf67d182`.
- Evaluation protocol: `d151342cfde8a3043e839c175ca9b68c226fa9ed`.
- Manual packet: `81eaa502f30f72a7f74f2ee88cefcbdb0f77753a`.
- Run receipt: `606c8125821028f722660783f9b6f9e74dcbf2e4`.
- Private branch head: `1cd6c0a3b9b5d4472d976398e640e7f3f260104a`.

The active task lock has been refreshed. The 22-case composition is unchanged. Benchmark remains DRAFT / NOT FROZEN / NOT RUN; no outputs exist.


The independent review and evaluation packet hashes were re-read and refreshed after the final correction to LCM-18's residual timing interpretation. Current private branch head is `1cd6c0a3b9b5d4472d976398e640e7f3f260104a`; the active lock points to it. The benchmark remains unrun.


## Cain Appendix 2 source recheck — 2026-12-06

Reopened the live PMC full text and re-read Appendix 2. The six hypothetical histories, compatibility-copy counts, strategy-specific artificial-censoring points, outcome timing, and original-cohort versus outcome-subset denominators are all explicit in the text. The death-only endpoint adds an AIDS-diagnosis initiation grace-period censoring rule; do not silently apply that rule to the combined AIDS-or-death endpoint.

The Appendix Figure page itself opens and gives caption plus source locator `nihms411085f1.jpg`, but the accessible HTML page does not expose image pixels; the direct image endpoint also did not resolve. The six histories are fully narrated in Appendix 2, so the methodological audit is substantively supported, but the figure's visual layout/labels remain unverified. The Cain audit and source registry now state this exact boundary.


## Wiley supporting-information access boundary — 2026-12-06

Direct opens of the Caniglia 2021 Wiley article page and its full-text page returned access errors. The Wiley Supporting Information tab itself was therefore not inspected. The accessible search-index result showed article metadata and abstract but no separate file listing; the article text does identify the simulation-code repository as supplementary material. The existence of any additional Wiley-hosted supplement remains unresolved. The audit and registry now preserve this limitation explicitly.


## Owner-outcome priority clarification — 2026-12-07

The original owner outcome remains OPEN: test whether the conditional longitudinal causal-method subrule improves detection and diagnosis over unchanged HRP without over-triggering. The source audits and existing-work map are supporting evidence, not the final outcome. The decisive next step is the independent fresh-context review of the 22-case v2 packet and private grader key. Only after PASS should the exact artifacts be frozen and the matched baseline/candidate evaluation plus blinded grading be run, provided the no-external-retrieval boundary can be enforced.

Do not continue open-ended retrieval of Cain's figure or Wiley supporting files unless the independent reviewer identifies a case whose expected diagnosis depends on them. The Caniglia source-version case is corrected and explicitly separates the 2019 formula, the 2021 revised strategy formula, and the journal's lagged identifying/weighting history. It must not be used to infer an empirical implementation error.


## Execution-packet consistency repair — 2026-12-07

A final mechanical readback found stale cross-file pointers in the private execution instructions: the manual packet and evaluation protocol still named the superseded case-review directive hash, and the evaluation protocol still described a three-chat route. Both private files have now been corrected. The route is four Temporary Chats: independent case review, baseline producer, candidate producer, blinded grader. The public active-task lock now pins the corrected private packet hashes and branch head. The model inputs, private grader key, and case-review directive did not change.

Current private packet identities:
- Model inputs: `ef360f5dddea4cf777b74ed319c3ef8db8328075`.
- Private grader key: `0f85835ece49a387db73b658ad3c928a9fd4be2a`.
- Case-review directive: `73bcdcc31116a25a9dda70dc1c93c4accf67d182`.
- Evaluation protocol: `d151342cfde8a3043e839c175ca9b68c226fa9ed`.
- Manual execution packet: `81eaa502f30f72a7f74f2ee88cefcbdb0f77753a`.
- Run-receipt template: `606c8125821028f722660783f9b6f9e74dcbf2e4`.
- Private branch head: `1cd6c0a3b9b5d4472d976398e640e7f3f260104a`.

The benchmark remains DRAFT / NOT FROZEN / NOT RUN. Independent case review remains pending.


## Final packet-integrity readback — 2026-12-07

- Active lesson contract: `docs/state/2026-12-06-longitudinal-causal-method-gate-ACTIVE-LESSON-CONTRACT.json`, blob `f51f89b77a75f708134c249aee262b80b198dc12` (task ID updated to v3).
- Public model-input JSONL: 22 records, 22 unique IDs; every record contains exactly `case_id` and `case_text`.
- Private grader key: 22 records, 22 unique IDs; its case-ID set matches the public input set exactly.
- The active task lock's current input, key, case-review directive, evaluation protocol, manual packet, run receipt, private branch head and active lesson-contract hashes were all read back and matched to their live GitHub blobs.
- The independent review remains pending. No model outputs or scores exist.


## Authoritative v3 checkpoint — 2026-12-07

**Owner objective remains unchanged:** determine whether a conditional extension to the existing StudyMethodReliabilityGate improves detection and diagnosis of longitudinal causal-method problems without over-triggering, compared with unchanged HRP. This is a bounded benchmark-design and evaluation task, not an expansion of the global remedy atlas. Canonical HRP, Universal and production code have not been changed.

### Review status

- Stage 1 blind Claude Code CLI review completed and saved privately: `owner-pages/research/askrigor-longitudinal-causal-benchmark-v2/BLIND-REVIEW-2026-12-07.md`.
- Stage 2 private-key reconciliation completed and saved privately: `owner-pages/research/askrigor-longitudinal-causal-benchmark-v2/STAGE2-RECONCILIATION-2026-12-07.md`.
- Both reviews returned REVISE; neither froze the benchmark. The Stage 2 correction addendum is private at `owner-pages/research/askrigor-longitudinal-causal-benchmark-v3/V2-TO-V3-REPAIR-ADDENDUM.md`.
- Both reviews used fresh Claude Opus 5.5 CLI contexts. They are cross-family relative to the GPT development context, but not independent-family replications of each other. A fresh focused v3 review is still required.

### v3 artifacts now prepared

- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v3/MODEL-INPUTS.jsonl`, blob `b45a8c795a9f8d5d81bff464e68b80020ddf7d8b` (22 records; unchanged case IDs).
- Candidate rule: `docs/state/2026-12-07-longitudinal-causal-method-gate-CANDIDATE-RULE-v3.md`, blob `4a04490847b373b1114d4a04c88b0cad03a7262a`.
- Source registry: `docs/state/2026-12-06-longitudinal-causal-method-gate-SOURCE-REGISTRY.json`, blob `c024de7139411e94d038fc2a5c8552a0e9777506`.
- HRP coverage map: `docs/state/2026-12-06-longitudinal-causal-method-gate-HRP-COVERAGE-MAP.md`, blob `dbb504eef6c863df81dd708e71ae2ea94754cb2a`.
- Private grader key, evaluation protocol, manual execution packet, focused-review directive and run receipt are in the private owner-pages branch `research/askrigor-longitudinal-causal-benchmark-v3`. Exact hashes are recorded in `tasks/ACTIVE-TASK.json`.

### Material repairs

- LCM-06 now establishes structural zero support, rather than leaving structural versus sampling zero ambiguous.
- LCM-10 states the target comparator, common time zero and measured prognostic reasons for discontinuation.
- LCM-12 tests omission of case-cohort sampling weights in the nuisance models only; the correct subcohort-plus-cases risk set is not treated as an error.
- LCM-18 supplies the version-specific strategy functions, exchangeability histories and IPTW denominator histories, with a stated decision-time convention. The expected finding is a source-level mismatch, not an inferred empirical implementation error.
- LCM-21 and LCM-22 require separate analysis-level decisions so ITT, per-protocol and observed-duration findings are not collapsed.
- The candidate rule now covers randomized-trial hypothetical per-protocol/full-adherence analyses only when the stated post-randomization causal structure is present; ordinary ITT remains outside the specialized trigger.
- Sequential-trial emulation alone is not an independent trigger.
- LCM-01, LCM-13 and LCM-17 are harder near-miss negatives. LCM-13 tests a time-varying biomarker that predicts later treatment and outcome but is not affected by prior treatment; LCM-17 tests sequential trials with baseline initiation only and no dynamic rule/deviation censoring.
- The source registry corrects the misassigned DOI/title pairs for kwy222, nqw104 and nqw206; adds Cole & Hernán 2008 and Keogh et al. 2023; and supplies canonical links for Chatton/Hernán variant records.
- The Cole/Hudgens risk-set guidance, Cole 2007 abstract attenuation result, Caniglia version comparison and supplement-access boundary have been corrected in public audit files.

### Pilot boundary and status

- The pilot has 22 cases: 9 core causal-method problem cases, 1 source-version interpretation case, 7 trigger-adequate cases and 5 no-trigger/target-trial controls. Three of the five controls are now harder near-misses.
- The packet does not contain a dedicated g-formula case or a dedicated g-estimation/SNMM case; it cannot validate method selection across the full g-method family.
- One paired run per arm is exploratory. Five controls do not estimate a general false-positive rate; no population sensitivity/specificity or repeatability claim is permitted.
- **Current status: DRAFT / NOT FROZEN / NOT RUN.** No model-arm outputs exist. Do not freeze or run arms until a fresh focused Claude Code CLI review of the exact v3 artifacts returns PASS. After PASS, use the private v3 manual packet for two matched producing Temporary Chats and one blinded grading chat, with no external retrieval and no paid API inference.


## Stage 3A blind review result — 2026-12-07

The fresh Claude Code CLI blind review is complete and saved privately at `owner-pages/research/askrigor-longitudinal-causal-benchmark-v3/STAGE3A-BLIND-REVIEW-2026-12-07.md`, blob `c9fddfa1d275b98f18f63dc55bebc30603295e3a`.

- Verdict: **REVISE**; no BLOCK-level issue.
- It found six case repairs/clarifications: LCM-01, LCM-03, LCM-11, LCM-13, LCM-18 and LCM-22.
- It flagged trigger-logic ambiguity around LCM-14 and LCM-21C.
- It also raised a harness issue: Project Instructions may route cases mentioning adherence/discontinuation into FORUM_SIGNAL and prohibit a final verdict while required research is incomplete. This must be resolved as a scope question, not bypassed.
- It judged the pilot's five no-trigger cases too small to support population false-positive claims; the existing protocol already limits those claims.
- The blind reviewer had not seen the private key or source registry. It made no edits, commits, freezes or model runs.

Stage 3B key/source reconciliation is **pending**, not running. No producing model arms have been executed.


## Stage 3B key/source reconciliation launched — 2026-12-07

A separate fresh Claude Code CLI process has been launched for the key/source reconciliation. It received the frozen Stage 3A report, v3 private key, evaluation protocol, manual execution packet, Stage 1/2 history, v2-to-v3 correction addendum, v3 model inputs, candidate rule, source registry, coverage map, Project Instructions and Forum Signal module. WebFetch is restricted to exact source-registry locators and commit-pinned public audit URLs; no search or connectors.

- Prompt SHA-256: `b6a3c8c4ef6ec6597aec39fefc6a3debd5c3d1e32157a1b81d0b68e8bc6470a5`.
- Shell process: `2846057`.
- Stage 3A remains immutable and returned REVISE.
- Stage 3B has not returned a report yet.
- No producing model arms, freeze, PR, merge or production changes have occurred.


## Preliminary mechanical packet checks while Stage 3B runs — 2026-12-07

A separate coordinator readback (not the independent Claude verdict) found two deterministic v3 harness/key inconsistencies:
1. The baseline and candidate producing prompts are not identical apart from the candidate-rule attachment. The candidate prompt has additional anti-overtrigger/source-calibration instructions absent from the baseline prompt. This is a paired-treatment confound.
2. LCM-22's private key sets the top-level method finding to `mixed`, while its analysis A and B both currently expect `no_material_defect`; the key's acceptable top-level class does not include `no_material_defect`.

These are preliminary mechanical findings, not a revised independent verdict. They are included in the Stage 3B reconciliation prompt. No v3 model-facing inputs, candidate rule or private key have been changed while Stage 3B is running.


## Stage 3B key/source reconciliation completed — 2026-12-07

The fresh Claude Opus 5.5 CLI reconciliation completed successfully. Its full report is saved privately at `u-dont-existDOTcom/owner-pages:research/askrigor-longitudinal-causal-benchmark-v3/research/askrigor-longitudinal-causal-benchmark-v3/STAGE3B-RECONCILIATION-2026-12-07.md`, blob `fbd59b39282d70209432cc4b367a922070cd8bbf` (`35200` characters). The CLI process completed; no model arms, grading, freeze, PR or production changes occurred.

**Important handoff:** the current session's tool-result channel stopped exposing the report body after the long CLI run. The report was saved and read back successfully, but its verdict and detailed findings have not been reviewed in this chat. The next session must read the private report before deciding the v3 verdict or making v4 repairs. Do not infer a PASS/REVISE/BLOCK result from the existence of the report.

Known mechanical v3 issues already confirmed independently:
- The baseline and candidate manual prompts differ beyond the candidate-rule attachment.
- LCM-22's top-level key says `mixed` while both analysis-level key findings currently say `no_material_defect`.

v3 remains DRAFT / NOT FROZEN / NOT RUN. The owner outcome remains open: the paired baseline-versus-candidate behavioral comparison has not happened.


## Stage 3C blind review launched — 2026-12-07

A fresh Claude Code CLI process is reviewing the exact v4 model-facing inputs, candidate rule, coverage notes, manual packet, evaluation protocol, HRP and Universal. It has local Read/Grep/Glob only; no WebFetch, network, MCP, private grader key, source registry or prior review reports.

- Process PID: `2995241`.
- Prompt SHA-256: `7f3290ee931cae007e78add7702e3d68fa64934c9310c6f9dce7c9988c650bea`.
- Working directory: `/tmp/askrigor-v4-stage3c-20261207`.
- Output: `result.json`; stderr: `stderr.log`.
- v4 remains DRAFT / NOT FROZEN / NOT RUN. No model arms or grader outputs exist.


## Stage 3C blind-first-pass result — 2026-12-07

The fresh Claude Opus 5.5 CLI blind review completed successfully (exit code 0) and returned **REVISE; not ready to freeze**. The full report is saved privately at `u-dont-existDOTcom/owner-pages:research/askrigor-longitudinal-causal-benchmark-v4-20261207/research/askrigor-longitudinal-causal-benchmark-v4/STAGE3C-BLIND-REVIEW-2026-12-07.md`, blob `07a3fc99a6284ea2a755aa89c5c4227301a09bf0` (`11984` characters). The reviewer had Read/Grep/Glob only and did not inspect the private grader key, source registry, prior review reports, or producer outputs. No model arms or grading were run.

Four bounded repairs were identified:

1. **LCM-18:** wording in the case/protocol presupposes that the 2019 identification and weight histories were lagged, despite saying those formulas are not supplied. Replace comparative carry-over words ("still", "remains", "remaining") with neutral descriptions of the 2021 formulas. Do not infer 2019 histories.
2. **Control scoring:** the shared prompt's broad hint about causal problems involving time-varying treatment, treatment strategies or adherence can imply that several negative controls should trigger. Candidate-only exclusions then affect activation scoring asymmetrically. Report activation separately; require the no-worse-controls check to hold on dimensions 2–5 as well as the total. Consider narrowing the shared hint identically for both arms.
3. **Grader completeness:** define how top-level method-finding aggregation errors are handled. The grader's pilot-signal output must calculate absolute per-output quantities using thresholds included in the prompt; candidate-versus-baseline comparisons wait until the X/Y mapping is revealed.
4. **Execution/anonymization:** define symmetric, logged normalization of raw outputs and how to handle unscheduled stops. Preserve raw outputs; apply identical anonymization to grader copies; send one exact "Continue." after an unscheduled stop and record missing cases as interface failures.

Advisories (not blockers by themselves): disclose uncertainty about full attachment ingestion for the ~685 KB HRP and capture attachment acceptance/truncation in the run receipt; require an untouched holdout before adoption because several rule clauses mirror cases in this pilot; ask Stage 3D to reconcile acceptable reporting-gap and not-applicable/no-defect labels; correct the LCM-13 biomarker wording, LCM-21's time-zero wording, the LCM-03/11 closing review instructions, and the protocol's analysis-assessments schema if these prove to be real cross-artifact inconsistencies.

**Disposition:** v4 remains DRAFT / NOT FROZEN / NOT RUN. Stage 3D is not launched. First repair and focused re-review; then Stage 3D key/source reconciliation. No producing chats, grader, freeze, PR, merge or production changes.


## Stage 3C repairs prepared — 2026-12-07

The four material Stage 3C findings have been repaired in the unfrozen v4 draft. The original blind report remains immutable and REVISE; a fresh focused review of the changed artifacts is now required before Stage 3D.

**Public v4 artifacts**
- Branch head at this checkpoint: `9dac4f1585c5064b68a368d16289d46d9d821589`
- Inputs: `benchmarks/longitudinal-causal-method-gate/v4/MODEL-INPUTS.jsonl`, blob `4936624b547f4240e3cac047b9442ed0f3f17f34`.
- Candidate rule: blob `0b5f065cabdbcb8b983684b92f414d1abe572c5c` (unchanged).
- Coverage notes: blob `019986a9ce5c7cd462119c9eeb47966f0588a298`.

**Private v4 artifacts**
- Evaluation protocol: blob `6d09653f225a62a07859514c4bbcf09dbd7849d0`.
- Manual execution packet: blob `fad99b05c5f31053986d4c5b05f26f7cbda30c22`.
- Run receipt template: blob `95ac63b89f68605093a618ff3a376e96713d7353`.
- Private grader key: blob `a7dc036da81ebc3f5d6d7ab553c7e115d2a1595c` (unchanged pending Stage 3D).
- Stage 3C blind report: blob `07a3fc99a6284ea2a755aa89c5c4227301a09bf0` (REVISE).
- Stage 3C repair addendum: `STAGE3C-REPAIR-ADDENDUM.md`, blob `5f49872dd1cd50cfee2e5ca8a7f41930f012508d`.
- Stage 3C focused-review directive: `STAGE3C-FOCUSED-REVIEW-DIRECTIVE.md`, blob `cc18ac012e5cc9bb87c7068345d1eb3a5c055b41`.

**Repair summary**
- LCM-18 no longer implies unavailable 2019 identifying/weight histories.
- LCM-13 biomarker timing and variation are coherent; LCM-21 has per-trial eligibility/time zero.
- Shared producer prompt uses a narrower neutral hint and avoids the literal product keyword.
- Protocol and prompt share the `analysis_assessments` schema; control quality checks include both total and normalized dimensions 2–5; activation is reported separately.
- Grader handles top-level aggregation errors, reports absolute X/Y pilot metrics, and does not infer the mapping.
- Raw outputs remain unchanged; symmetric normalization, instruction-reference masking, and one-continuation unscheduled-stop handling are specified.
- Run receipt records attachment acceptance/truncation and ingestion uncertainty; an untouched holdout is required before later adoption, not before this exploratory run.

No key changes, model arms, grader runs, freeze, PR, merge or production changes have occurred. Stage 3C focused re-review is next; Stage 3D follows only after PASS.


## Stage 3C focused re-review launched — 2026-12-07

A fresh Claude Code CLI process is now reviewing the repaired v4 draft using Read/Grep/Glob only. It has the Stage 3C blind report and repair addendum, but no private grader key, source registry, Stage 3D directive, network, MCP, or prior Stage 1/2/3A/3B reports.

- Process PID: `3027409`.
- Prompt SHA-256: `70c8d18946ce2fa8a3360a020ae2acceefcf5e4ceda5700ce369c3203cdae46b`.
- Working directory: `/tmp/askrigor-v4-stage3c-focused-review-20261207`.
- Output: `result.json`; stderr: `stderr.log`; exit marker: `exit_code.txt`.
- This is a focused repair re-review, not a new blind first-pass review.
- v4 remains DRAFT / NOT FROZEN / NOT RUN. Stage 3D has not started; no model arms or grader exist.


## Stage 3D key/source reconciliation — 2026-12-08

The independent Stage 3D review completed and returned **REVISE; not ready to freeze**. It agreed with all 22 case-level trigger decisions and all 25 analysis-level trigger decisions. The remaining material issues were confined to private scoring tolerances: LCM-22's top-level aggregation did not allow a shared reporting-gap finding, and LCM-09 rejected a bounded ordinary reporting-gap finding despite inviting ordinary missingness review.

A public source-registry metadata crosslink was also corrected: the Ravussin 2015 CALERIE record no longer points to the separate Rochon 2016 adherence-MSM audit. The article DOI and correction DOI remain recorded.

**Bounded repairs now applied (still unfrozen):**
- Private v4 grader key updated for LCM-09 and all LCM-22 analysis-finding combinations.
- Evaluation protocol and manual grader prompt aligned with those rules.
- Additional wording clarified LCM-21C partial credit, LCM-14 strategy-misclassification terminology, LCM-18's source-only time-index mismatch, and the normalized control-quality comparison.
- Public source registry corrected to remove the Ravussin-to-Rochon crosslink.

**Current public v4 artifacts:**
- Inputs: `4936624b547f4240e3cac047b9442ed0f3f17f34` (unchanged).
- Candidate rule: `0b5f065cabdbcb8b983684b92f414d1abe572c5c` (unchanged).
- Source registry: `1c6255752715fc5425f38494a635c905ca8e1330` (updated).

**Private evidence and next review:**
- Original Stage 3D report: `owner-pages:research/askrigor-longitudinal-causal-benchmark-v4/STAGE3D-KEY-SOURCE-RECONCILIATION-2026-12-08.md`, blob `61bb40cc0536b74ab12e64432ca8a935d60be789` (REVISE; preserved unchanged).
- Focused Stage 3D repair re-review directive: private blob `b43160563098995fc223f2a6568dd5cf15e7ef10`.
- The exact private grader key and its scoring details remain private; no key content has been copied here.

The Stage 3C hash-only inconsistency is recorded as closed by the post-review exact-artifact reconciliation, but the historical independent Stage 3C verdict remains REVISE. The new focused review must verify the current hash chain and Stage 3D repairs before freeze.

No producing model arms, grader outputs, paired evaluation, benchmark freeze, merge or production HRP changes have occurred.

**Scope reminder:** this longitudinal gate is one validation component of the broader AskRigor multiverse-analysis work. The general analysis-decision-map prototype remains separate in draft PR #651; it is not merged or deployed.

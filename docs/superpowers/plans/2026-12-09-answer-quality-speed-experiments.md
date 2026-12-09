# Answer quality, research routing and latency experiments — revised after independent review

**Status:** revised design/diagnostic plan; no runtime changes or deployment.  
**Owner request:** 9 December 2026.  
**Baseline:** AskRigor main `578cc6fd6c15e4b57419dccd81bcf850622a7f76`; this plan is on a draft task branch.  
**Independent review:** Claude Opus 5.5 reviewed the original plan at `d789f24a` against main, read the cited implementation and design decisions, made no edits and ran no tests. This revision reconciles that review with the source and owner decisions.

## 1. Goal and observed comparison

The goal is not to make AskRigor longer or more elaborate. It is to make its answer at least as useful as a strong ordinary AI answer, with no loss of decision-relevant evidence, accuracy, safety, context, clarity or presentation, while reducing avoidable latency.

The stroke comparison exposed distinct failures:

1. **First-screen target failure in the ordinary answer.** It opened with a list of ischemic-stroke symptoms, then a separate list of hemorrhagic-stroke symptoms. The requested differences were not made clear until later. The first screen should have directly compared the types, separated shared symptoms from clues that shift suspicion, and said that symptoms cannot reliably diagnose the subtype.
2. **Presentation advantage in the ordinary answer.** Its two mechanism illustrations (blocked blood flow versus bleeding from a ruptured vessel) helped explain the difference. AskRigor did not provide equivalent visuals.
3. **AskRigor's evidential advantage.** It added likelihood ratios, diagnostic-accuracy estimates, limitations of clinical scores, and a methodological inconsistency in one cohort's reported accuracy. Those are useful additions worth preserving.
4. **Answer-target defect in AskRigor.** Its opening was ambiguous: it began with "Yes" but framed the answer as inability to distinguish. The accurate distinction is: symptoms do differ statistically, but do not reliably distinguish the subtype in an individual.
5. **Useful questions in the ordinary answer.** It ended with five questions about onset, headache, vomiting/consciousness/seizures, laterality and elapsed time. These came from the ordinary answer, not from prior user context. Treat them as a content target for a relevant individual-case scenario, not as conversation context AskRigor should have "preserved". For an individual case, use the existing first-look/HRP rules to ask only questions whose answers materially change urgency or the next step.
6. **Research assurance limitation.** The AskRigor run's final check did not pass and its findings card was rejected. It is an illustrative failure case, not a validated benchmark result.

For comparison questions, the first visible substantive section should answer the relation asked. The first-screen regression should test the actual requested relationship (difference, similarity, ranking, cause, trade-off), not merely the presence of a heading or a table. For this stroke example, it should distinguish shared signs from statistical clues, distinguish symptoms from measured signs and background risk factors, state the imaging limitation, and retain urgent safety guidance.

This is a candidate reviewer/rubric and regression-test requirement first. HRP already contains answer-first and reader-question guidance; do not create a parallel protocol or change canonical HRP without the required owner decision.

## 2. Current architecture — verified baseline, not a blank slate

Claude's most important correction is valid: AskRigor already has a draft reviewer, adaptive research planner, research lanes, first-look handling, a final-check panel and a strict local runner. The first step is to diagnose why these existing components did not produce the desired answer, not rebuild them.

### Existing draft reviewer

On developer accounts, `finalize_research` can call AskRigor's own Opus reviewer. It receives the person's words (when supplied), the research target and the answer draft; it can make up to two web searches and return up to three gaps. Its current rubric already asks whether the first lines directly answer what the person most wants to know. The result is an advisory note; it does not change the final-check status, receipts, next steps or findings card.

Verified constraints in the current implementation:

- Developer accounts only; caller-owned AI readings suppress the server reviewer.
- The review is keyed by the account and question/draft identity and is reused for an hour. The reviewer has a daily call limit and a USD 3 daily cap within the owner's existing USD 7 combined daily ceiling for planner, meaning judge and reviewer.
- Drafts above 24,000 characters are skipped. Light lookups are not reviewed. Other skip conditions include daily/account limits, timeout, refusal, error and unreadable output.
- The reviewer is not run while full research remains pending. It may therefore be absent from the final complete draft if the earlier check was pending.
- The review input is only today's date, the passed question/replies, research target and draft. It does not receive source receipts, the full earlier conversation or other answer context.
- The rubric does not explicitly test comparison structure, visual presentation or the order of urgent safety information.
- The review outcome is not included in the seven-day research-call record, so existing records cannot by themselves establish whether the review ran or whether the AI followed it.

Relevant source locations: `apps/research-mcp/src/research-reviewer.ts`, `apps/research-mcp/src/register-tools.ts`, `packages/evidence-repository/src/research-call-record.ts`.

### Reviewer instruction-precedence hypothesis

The reviewer note says to revise the draft for its gaps and check the revised draft once more. The ordinary first-pass guidance says to give the checked draft word for word and permits only certain kinds of changes; the note's gaps are often classified as missing rather than wrong. On a repeat pass, the final-check guidance says to make remaining fixes without another check.

This creates a plausible instruction-precedence conflict: the model may deliver the checked draft without incorporating an advisory gap, even though the reviewer asked for a revision. This is a **hypothesis about model behavior**, not yet a demonstrated cause of the stroke answer. Test it by replaying the exact finalizer result and reviewer note to GPT and Claude, recording whether each revises and whether the revised draft is checked.

The reviewer is intentionally advisory. Owner decisions 193a, 195a and 217b limit the final check to six blocking checks. Owner decision 301a introduced the review as advice and says the AI revises once and checks again. A single bounded revision to carry out that existing intent is different from adding a new blocking check or making the server withhold an answer. Do not add a seventh gate or make reviewer findings server-blocking.

### Existing research planner and lanes

AskRigor already has an adaptive planner on developer accounts. Its planning result includes the interpreted question, steering choice, lane, tasks, `could_change`, discovery searches and whether the person said to continue. The subsequent `plan_research` operation prices and orders tasks and applies the ask/go-on behavior; it is not another model-planning call. Non-developer accounts use framing guidance and the answering AI's own screening/menu rather than the developer-account planner call.

Existing lanes include research, light, aside and a first-look trial. The first-look trial is for an individual situation where a fact only the person can supply could materially change urgency or the leading next step. It asks one to three questions and does no research that turn; urgent-now cases receive only the urgent action. It is not the right lane for a general question comparing stroke subtypes.

The menu is intentionally not shown in every case. Depending on the actual result, it may be omitted because the lane is light/aside/first-look, the person already said to go on, the account is not in the developer trial, the planner did not run, or the current balanced-style flow proceeds without waiting for a menu. Diagnose the actual result before calling the menu missing or adding another menu.

Relevant source locations: `apps/research-mcp/src/research-planner.ts`, `apps/research-mcp/src/research-steering.ts`, `apps/research-mcp/src/first-look.ts`, `apps/research-mcp/src/register-tools.ts`, `docs/design-decisions.md`.

### Final-check and delivery boundary

AskRigor's connector finalizer can inspect the draft and display a check line/panel, but it cannot see or hold back the exact answer the person ultimately reads. That is an existing owner decision. The local strict runner can enforce exact equality between the checked draft and the delivered message, but it is a separate local Codex workflow and the owner has placed that runner work last. Do not claim the connector can guarantee that the delivered answer equals the checked draft.

Surface behavior matters. A draft emitted as visible text before a later tool call may already have reached the person on a streaming surface. ChatGPT's connector flow generally withholds the final answer until the turn completes; Claude may expose text between tool calls. Test these surfaces separately. A reviewer that runs before the final answer is not automatically a reviewer that runs before every visible partial message.

The final-check panel currently renders in ChatGPT and Claude, with a data-image CSP allowance. It is not the same as an illustration beside the answer and is not available in the same way on Codex or Gemini. AskRigor's result does not currently carry an answer image.

### Existing latency and assurance mechanisms

- Research call records already keep per-tool `durationMs`, tool, outcome, code, planner `planNext` and `planLane`; retention is seven days. They do not record reviewer outcome or model thinking time.
- The error log retains slow-call rows over ten seconds for thirty days.
- Planner and reviewer have existing hourly caching and daily call/cost limits. These can invalidate paired experiments if not controlled.
- The finalizer already skips an unchanged repeat check after a pass. Do not propose that again as a new optimization.
- Full-text handles already have bounded TTL/capacity, but there is no general cross-acquisition DOI cache or search-result cache. A new persistent cache would be a data-retention change, not a free optimization.
- Prior timing work says model steps, not source waits, dominated some full-depth runs. Measure before assuming that parallel source retrieval is the bottleneck.
- Some backends are deliberately serialized: InfoAccess study-library requests are one at a time, and Reddit thread reading is one at a time. Parallelizing requests against those queues previously produced busy responses.

## 3. First diagnostic: determine what happened in the stroke run

Do not change the reviewer or planner until the observed failure stage is identified.

Recover, if the available private session/call-record route permits:

1. The exact prompt and relevant prior turns.
2. The `register_plain_answer` result and whether the planner ran, its lane, tasks, `could_change` fields, menu/ask decision and any first-look result.
3. The research call-record rows and their timestamps/durations, plus the finalizer count and check statuses.
4. Whether the reviewer ran, was skipped, or was suppressed; its exact gaps; whether the answering AI revised; whether a revised draft was submitted to `finalize_research`; and what final text was shown.
5. Whether the finalizer was still pending, returned not-ready, or returned ready-with-limits, and why.
6. The surface and whether any visible text appeared before the final tool call.

Classify the outcome as one of:
- planner did not run / wrong lane / plan did not ask for useful work;
- reviewer did not run / was skipped / ran on an incomplete draft;
- reviewer named the relevant gap but the answering AI did not act on it;
- reviewer failed to identify the gap;
- the finalizer or another instruction contradicted the review;
- answer changed after the check or was displayed before the last check;
- output lacked a usable visual route.

If the exact transcript or record is unavailable, say so and use a synthetic replay. Do not infer the review ran from the existence of reviewer code, and do not infer that it failed to run from the answer alone.

## 4. Reviewer experiments — fix the existing path first

Do not create a second reviewer or reviewer-authored answer. Do not use repeated full rewrites. Owner decisions 382a/383a arose from runner experiments where rewrite/trim rounds repeatedly introduced faults; they are a strong warning against multi-round rewriting. They do not cancel the more specific 301a decision for one advisory review and one bounded revision.

Test these variants offline on frozen drafts:

- **R0 — current behavior:** existing reviewer note and current first/repeat-pass guidance.
- **R1 — instruction-precedence repair:** clarify that an actionable reviewer gap is an allowed answer-content correction, including a missing comparison point; preserve the six blocking checks, keep the review advisory, and use at most the one additional finalizer call already intended by 301a. No second review call.
- **R2 — targeted rubric addition:** add an advisory question about whether the first screen performs the requested relation (difference/similarity/ranking/cause/trade-off), and whether shared features are separated from discriminating features. Do not add generic demands for length or more sources.
- **R3 — compact answer contract:** test whether the existing planner output can provide the writer/reviewer with the requested relation, first-screen points, must-include evidence and any genuinely necessary individual-case questions. Add nothing if the current planner already supplies enough information.
- **R4 — current reviewer with no change:** replay the same finalizer output to GPT and Claude to measure whether the model naturally follows the note.

For each replay, record: review ran/skipped and reason; lane; whether the reviewer named the known gap; whether the AI changed the draft; whether it submitted the changed draft for the one permitted check; whether the final text contains the correction; and wall time. Keep the reviewer advisory. Do not add an owner-facing claim that the answer was enforced or checked word-for-word unless the actual surface/runner proves it.

A reviewer finding should be carried forward only when it changes what the person should take away. It must not produce a longer answer just to satisfy a checklist.

## 5. Research-depth routing — diagnose the existing planner

Do not add a new adaptive-depth classifier or restore a mandatory user-facing planner menu.

Use a small diagnostic corpus spanning:
- simple definitions and terminology (should not over-research);
- focused factual comparisons;
- broad or contested evidence questions;
- personal/individual-case questions where one fact only the person can supply changes urgency or the next step;
- questions with multiple potentially conclusion-changing cohorts or populations;
- questions where a user has already authorized continuation.

For each case, capture the actual planner output, lane, menu decision, tasks, `could_change`, discovery searches, whether the person was asked, and whether the answer's precision matched the question. Compare that with a blinded human/independent reviewer judgment of what evidence was needed. Identify whether the failure is a model judgment error, missing task in the planner rubric, a lane/eligibility issue, a UI/flow issue, or a misleading expectation about when menus appear.

A new evidence-demand or answer contract is justified only if a measured failure shows that the existing plan does not carry a needed distinction. Prefer extending the existing planner output or passing a compact summary through existing `later_inputs`; do not add a separate model-planning call or tool-list change without evidence and owner approval.

For individual cases, respect the existing first-look logic. Ask only for facts the person alone can provide when materially different answers change urgency or the next step. Do not turn a general comparison question into a diagnostic interview.

## 6. Research discovery and parallel work

The Chinese cohort illustrates why we cannot omit a candidate study merely because a systematic review exists. The optimization is **parallel discovery followed by cheap screening and conditional depth**, not guessing which studies are irrelevant.

### Initial discovery

Where source systems are independent and support it, search in parallel across relevant families such as PubMed, Europe PMC/OpenAlex, ClinicalTrials.gov and current guidelines. Deduplicate records and preserve provider identity, date, population, region, design and reference standard. If useful, implement server-side fan-out inside an existing tool path rather than adding a new public tool; confirm that the chosen `later_inputs` route actually invokes the work before relying on it.

### Screening

Screen every returned candidate at least by title/abstract or the best available metadata. Record a short decision and its reason. A candidate that adds a distinct population, subtype, geography, setting, time period, outcome, comparator or external validation receives at least an abstract read even when a systematic review exists. Do not drop it just because it is a cohort or because a review already exists.

Use the planner's `could_change` as prioritization evidence, not as an automatic deletion rule. Deep-read and method-audit sources when they could change the direction, magnitude, uncertainty, applicability or safety of a material claim. A source not read in full remains a lead or bounded source, and the answer must state the coverage limitation when decision-relevant.

### Backend concurrency

Do not parallelize requests against a backend known to serialize them. Keep InfoAccess full-text requests and Reddit thread reads one at a time unless a measured backend change proves safe concurrency. Parallelize across genuinely independent backends, with per-provider limits, deduplication, failure isolation and an overall deadline. Do not let a failed optional lane hold up independent completed work.

Community evidence follows HRP's trigger; latency is not a reason to deselect it when firsthand experience, implementation, tolerability, adherence, real-world outcomes or harms could change a practical answer. For this general stroke-subtype diagnostic-accuracy question, community anecdotes did not provide diagnostic-accuracy evidence and were not decision-relevant.

## 7. Visuals — separate feasibility and content design

The owner explicitly wants AskRigor to retain the ordinary answer's useful graphics. For the stroke regression, the target is a paired, clearly labelled mechanism illustration: ischemic blockage and hemorrhagic bleeding, accompanied by the first-screen comparison. It must not substitute for the text, source evidence or urgent safety message.

Before implementation, verify what each surface can actually render:
- ChatGPT connector answer;
- Claude connector answer;
- Codex/strict runner;
- Gemini connector.

The existing final-check panel's data-image support is not proof that an image appears beside the answer. Test a minimal original schematic in each supported surface. Prefer a constrained, accessible SVG/template over a search result when it is accurate and materially useful. Any anatomy must be clinician-checked; generated or illustrative anatomy must be labelled as illustrative. No arbitrary third-party image retrieval that leaks sensitive health topics without a separate privacy review.

The 19 November first-screen visual design was for the local runner's page; its chat/plugin version specified a text line, not an embedded image. Do not misrepresent that decision as approval for all connector surfaces. The owner's current request authorizes investigating paired graphics for this comparison; broader user-visible rollout still needs the appropriate release decision.

## 8. Latency measurement and caching

First establish where elapsed time is spent. Use existing per-tool call durations and slow-call logs. For local/offline experiments, measure wall time around each stage without persisting user content. Separate:
- model/planning time;
- search/provider wait;
- abstract screening;
- full-text acquisition;
- method audit;
- reviewer;
- revision and second finalizer call;
- visual rendering;
- total end-to-end time.

The current research-call record does not capture model thinking time or reviewer outcome. Adding those fields or retaining new stage-level records changes stored data and requires a privacy-map review and owner decision. Do not add persistent telemetry in this experiment before that decision. A local benchmark trace with synthetic/frozen cases is the first option.

Do not add a cross-user full-text cache or search cache now. Existing full-text handles have a bounded TTL/capacity; a cross-acquisition cache is new retained data and needs a separate decision. Do not propose the unchanged-repeat-final-check optimization again; it already exists.

The existing reviewer/planner hourly caches and daily caps must be controlled in benchmarks. Record whether each ran, returned cached output, skipped and why, or was paused. Use distinct authorized dev accounts or sufficient spacing between same-question runs; do not consume caps invisibly or alter the settings during an experiment.

## 9. Smallest fair benchmark

Use existing evaluation infrastructure where possible. Keep the stroke case as a DEVELOPMENT regression; it shaped the proposed fixes and cannot by itself validate generalization. Use held-out comparison and non-comparison prompts for confirmation.

### Arms

- **P — Plain AI reference:** same question, context, model and effort without AskRigor.
- **A — Current AskRigor:** current dev-account planner/reviewer settings, with cache, trial, learn mode, pause state, build and protocol versions recorded.
- **R — A plus the single reviewer change that wins offline:** no new reviewer, no blocking check, no tool-list change.
- **S — A plus server-side discovery fan-out:** only if measurements show source waiting is material and the backend supports it.
- **R+S — combined confirmation:** only if R and S independently improve the result without crossing any hard quality floor.

Do not use a six-arm stacked comparison where every added feature is measured only after all prior features. Do not make visuals a live arm until surface feasibility and owner approval; test visuals separately. Test first-look separately on genuinely individualized cases, not on the general stroke comparison.

### Controls and outcomes

Pin model/version/effort, protocol version, source access, dev-account status, reviewer/planner trial arm, learn mode, pause switch, findings-card setting, and account caps. Account for hourly caches and time-of-day/provider latency. Keep the plain AI answer and AskRigor answer paired on identical input.

Blind grading should assess each dimension separately:
- exact question/relationship answered;
- first-screen target match;
- material factual/safety accuracy;
- decision-relevant evidence and limitations;
- source/claim support;
- preservation of user context and relevant follow-up questions;
- clarity and accessibility;
- visual accuracy/usefulness;
- latency and tool/model call counts.

Hard quality floors: no material safety/factual error; no loss of key decision-relevant point; correct target and relation; required evidence and uncertainty survive; first-screen comparison is present for comparison prompts; user-specific relevant context is preserved; visuals are accurate and non-misleading. A speed gain cannot compensate for failing a floor.

Use the existing blind evaluation tooling and grading scale where compatible. Do not derive the key points solely from the plain AI answer, which would bias the benchmark toward its structure. Use multiple case types and held-out confirmation cases. Report paired per-case outcomes, median/p90 elapsed time where comparable, provider/tool waits, call counts, skipped/cached calls and the reason for each. ChatGPT and Claude surfaces have different streaming behavior; do not report a single cross-surface "time to first useful answer" as if it meant the same thing.

## 10. Owner decisions and boundaries

No production behavior, deployment, publication, spend, privacy policy, tool list or canonical HRP change is authorized by this plan.

The following require an owner decision before the corresponding live/user-visible change:
- making reviewer findings mandatory or adding a blocking check;
- enabling reviewer/planner on all accounts or exceeding existing spend caps;
- new persistent review outcomes, screening reasons or stage-timing records;
- adding or changing canonical HRP/Universal rules;
- a new visual presentation or image source on a user-facing surface;
- a change that makes answers slower/shorter or materially changes what users see;
- use of additional ChatGPT subscription quota for live benchmarking;
- a new public tool or tool-list change.

Within current authority, safe next work includes source diagnosis, offline replay of existing reviewer messages, synthetic regression tests, planner-output inspection, and zero-spend local benchmark preparation. Pure time-saving parallelism across independent backends may be prototyped without changing user-visible content, provided existing provider concurrency limits and privacy rules are preserved.

## 11. Revised execution sequence

1. **Diagnose the actual stroke run** from available transcript/session/call records. If unavailable, explicitly record the missing evidence and use a synthetic replay; do not guess.
2. **Replay the current reviewer/final-check messages offline** to test the instruction-precedence hypothesis on GPT and Claude. Compare R0 with the smallest wording repair. Preserve the current advisory/no-new-blocking-check boundary.
3. **Inspect actual planner outputs** on a small diagnostic set. Determine why a menu appears, does not appear or asks a low-value question before changing the planner.
4. **Add stroke regression tests** for first-screen comparison, shared versus distinguishing symptoms, correct "yes, tendencies / no, reliable individual diagnosis" framing, symptom/sign/risk-factor distinction, urgent safety, and the two requested mechanism graphics. Keep the five follow-up questions as a separate individual-case test, with first-look applicability judged correctly.
5. **Measure existing model and tool time** with ephemeral local traces. Only design persistent telemetry if existing evidence is insufficient and the owner approves its data boundary.
6. **Prototype source discovery fan-out only if measurements justify it**, respecting serial backends and screening every candidate before deprioritizing.
7. **Run the smallest paired benchmark P/A/R, then S and R+S only if justified.** Use held-out cases for confirmation.
8. **Run visual feasibility per surface** with checked, original schematics; bring the user-visible proposal to the owner before release.
9. **Have Claude independently review the revised plan and any implementation diff.** Keep diagnostic review separate from blind answer grading.
10. **Present measured trade-offs and exact owner decisions.** Do not deploy or merge a user-visible/tradeoff change without the required approval.

## 12. Claude review disposition

The independent review's main findings are adopted:

- **Adopt:** reviewer and planner already exist; diagnose before rebuilding.
- **Adopt:** test the conflicting reviewer/pass guidance; record whether a revision actually occurred.
- **Adopt:** distinguish a checked draft from an enforced delivered answer; only the strict local runner can enforce exact output equality.
- **Adopt with qualification:** avoid multi-round rewrites, but retain the single bounded revision already described in owner decision 301a. Runner decisions 382a/383a are a caution against repeated rewrite loops, not a cancellation of 301a.
- **Adopt:** control planner/reviewer caches, trial settings and daily caps in the benchmark.
- **Adopt:** inspect first-look applicability and the existing planner/menu before changing routing.
- **Adopt:** respect serialized InfoAccess and Reddit backends; measure model time before building fan-out.
- **Adopt:** treat visuals as a surface-specific feasibility study, not assume the final-check panel places them beside the answer.
- **Adopt:** include a plain-AI reference arm and separate visual feasibility from the core latency comparison.
- **Adopt:** do not introduce new stored telemetry or cross-acquisition caches without owner approval.
- **Defer:** any blocking reviewer, all-account rollout, canonical HRP change, new persistent data, new tool list or user-visible visual release pending the relevant owner decision.

Claude's review was diagnostic only: it made no changes and ran no tests. The revised plan is not implementation validation.

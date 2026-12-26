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

## 13. Existing parallel work discovered after the first revision

A further source/PR inventory found several directly relevant existing owner-approved or owner-requested work items that the original and first revised plan did not account for. This plan must use them as existing candidates and avoid building duplicates.

### First-screen visuals and graphics

- **Issue #489 — Adaptive answer-first visual summaries** is the existing umbrella for substantive answers whose most decision-relevant findings should be understandable in the first viewport. It already names the relevant HRP rules and proposes choosing a visualization per question, preserving absolute effects, comparators, uncertainty, population/time horizon and causal symmetry. It explicitly says no decorative fixed graph template, no hover-only essential facts, and accessible text alternatives.
- **PR #490 — Evidence graphics regression fixtures** is an open draft containing source-bound and synthetic graph manifests, a structural checker and eight tests. Its own description correctly limits the evidence: deterministic fixtures do not prove autonomous retrieval quality, rendered accessibility or independent visual review. It has not changed runtime or been deployed.
- **Owner's 19 November first-screen design v2** proposes a two-tier answer-first summary. For comparison questions, Tier 1 states which option wins for what and by how much; Tier 2 uses a table and marks whether the evidence is directly comparable. The design was for the local runner's page; the chat mock was explicitly unfinished and chat/plugin output was described as text. It is not proof that inline graphics are available in connector answers.

For the current stroke case, the user's explicit visual preference is a paired mechanism illustration (ischemic blockage and hemorrhagic bleeding) alongside a first-screen comparison. This is a case-specific design target, not an instruction to put a generic graphic in every answer. The owner has explicitly asked that AskRigor include these graphics for this comparison; that authorizes a dev-only feasibility prototype and evaluation. It does not authorize a broad rollout, arbitrary third-party image sourcing or a claim that every answer needs a graphic. Use #489 as the owner-requested product scope and #490 as the existing test work. Do not open another visual issue or create a parallel visual contract. Verify each surface separately; the final-check panel's data-image capability is not proof that an image can be shown inline beside a connector answer.

### Whole-answer review and repair

- **PR #591 — Owner-first sense check** is an open draft with a substantial implementation of the W17 sense-check pilot. It includes a first reader, independent second reader, exact input binding, a single focused repair check, writer dispositions, explicit partial/unavailable states, no raw draft retention in history, and tests. It runs only after the ordinary final check passes and authorized research is complete; tests cover both pending research and ordinary-not-ready cases. Both pilot switches remain off by default; the PR has not been merged or deployed. Its stated boundary is advisory and does not add a seventh ordinary stopping check.
- Its repair protocol is materially different from the existing 301a draft reviewer. It requires the previous full draft, previous result and per-finding writer responses; it can prepare the exact repair packet without consuming the repair attempt; then one reader checks whether earlier findings were resolved/disputed/unresolved and whether edits created new material issues. It expressly prohibits another review loop. This is the closest existing implementation candidate for the user's concern that a reviewer should not merely criticize but should help the writer correct the answer before it is shown.
- **PR #594 — Draft structure trial** is also open and draft. It adds an owner-approved single-account trial of planner/writer guidance and caller-provided review of likely follow-up questions. It is relevant to answer structure and reader questions, but does not replace the evidence reviewer or establish that the comparison is first-screened correctly.

Do not invent R1/R2 from scratch. Compare at least:
- existing 301a reviewer as currently implemented;
- the W17 sense-check in #591 (as a development candidate, not live capability);
- the structure guidance trial in #594;
- a compact first-screen answer contract grounded in #489 and existing HRP OutputFormatting.

The exact failure must be diagnosed before choosing among them. In particular, distinguish: reviewer not run; review run on an incomplete draft; correct gap found but not followed; a conflict between pass guidance and reviewer advice; the final answer shown before review; or the answer changed after check. These are different defects and require different fixes.

### Existing diagnosis-before-new-rule issue

AskRigor issue #366 already records the owner's requirement to inventory existing controls and locate the first failed boundary before proposing a new rule. Its December 6 comment documents a second regression where a new generic rule was proposed before checking existing HRP controls and prior issues. Treat #366 as an active meta-regression: no duplicate reviewer, planner, first-screen or visual rule is to be proposed until existing implementation, open PRs and owner decisions have been inspected.

### Revised experimental comparison

Use a small, non-stacked set rather than the earlier six-arm proposal:

- **P — Plain AI:** reference answer at the same model/effort/context.
- **A — Current AskRigor:** pin the actual account, planner/reviewer switches, caches, caps, trial/learn/pause state, HRP/Universal versions and surface.
- **B — A + existing 301a reviewer:** current reviewer path, with the instruction-precedence replay isolated offline first.
- **C — A + W17 sense-check candidate (#591):** only on the existing authorized development account and within the branch's declared switch/cost/privacy boundary; compare the actual first/second/repair flow, not a newly invented reviewer.
- **D — A + structure/first-screen guidance candidate (#594 / #489):** compare with and without the structure guidance, measuring whether the answer begins with the requested relation and preserves context.
- **Visual feasibility — separate:** test #490's source-bound graphic criteria and paired stroke schematic on each surface. Do not combine this with the reviewer arms until image rendering and user-visible approval are established.

A combined candidate is tested only after its components independently show value and pass the hard quality floors. Keep the stroke case as development data; use held-out comparisons and unrelated question types for confirmation.

### New safe next steps

1. Read and reconcile #591's implementation/design against the actual main-branch reviewer and finalizer; note the branch is based on an older main and cannot be merged blindly.
2. Recover the exact current stroke run if an authorized transcript/call-record route exists. If it does not, mark that evidence unavailable and use a synthetic replay; do not confuse the November stroke-emergency case in owner-pages with this December ischemic-versus-hemorrhagic comparison.
3. Replay the exact 301a review note together with first-pass and repeat-pass finalizer messages, testing whether GPT and Claude revise, whether the revision is resubmitted, and whether any changed draft is checked. This is the lowest-cost discriminating test for the precedence hypothesis.
4. Inspect #594's structure trial and #489/#490 visual work before authoring any additional tests or prompts.
5. Use the existing evaluation tooling and local/frozen synthetic inputs first. Do not run new paid API calls, use extra ChatGPT quota, change switches, expand account eligibility, add stored telemetry or expose visuals to users without the relevant explicit approval.
6. Only after these steps choose the smallest implementation slice. Prefer fixing the exact failing instruction or invocation boundary over adding a new model call or rewriting the entire answer.


### Candidate branch freshness and review boundary

The existing candidate branches are not based on current main (currently 578cc6fd):
- #591 is based on e158cbb6 (3 December).
- #594 is based on 7c6aa895 (2 December).
- #490 is based on 6a7db605 (November).

Treat these as design/implementation references, not merge-ready candidates. Any adaptation must first integrate current main and resolve conflicts through the owning PR workflow; do not cherry-pick a large branch or imply its tests ran against today's tree.

PR #591 also has an unresolved CodeQL review thread on tests/sense-check-repair.test.ts:153. The fixture currently contains one newline, so the single-replacement expression may be sufficient for that exact fixture, but the static finding has not been dispositioned. Fix it or document a grounded false-positive rationale before treating #591 as ready.

The #591 sense-check is not a magic post-output editor. It still depends on the caller holding the answer draft until the check/repair is complete and submitting the revised draft. It provides a structured, one-time review of the actual repair; it does not guarantee that a connector's final visible text exactly equals the checked draft. The local strict runner has the stronger exact-output boundary, but it is a separate owner workflow and remains last in priority.

## 14. Stroke fixture and reviewer-gating finding

The exact three-page ordinary-answer PDF was reopened. It has two mechanism illustrations (one ischemic, one hemorrhagic), separate symptom lists, and a comparison table only after the second subtype section. This confirms the user's first-screen criticism: the opening says the patterns differ but does not show the actual differences. The table later distinguishes headache, vomiting and loss of consciousness as more common with hemorrhage; the two illustrations explain the mechanisms.

A deidentified development fixture has now been saved at:
- evaluation/answer-quality/stroke-subtype-comparison.json

The fixture requires the direct answer to be “yes, patterns differ statistically, but symptoms overlap and cannot reliably identify subtype in an individual”; shared features versus clues more associated with hemorrhage; immediate imaging/emergency guidance; and two paired mechanism schematics. It makes the five patient-specific questions conditional on an individual-case context, rather than a generic mandatory questionnaire. JSON was fetched back from GitHub and parsed successfully. It is development data, not a held-out case.

A further implementation comparison found a concrete difference between the current 301a reviewer and W17 sense-check:

- The current 301a reviewer is started before the ordinary final check's other waits and its existing test explicitly expects a reviewer note even when the ordinary check is not_ready. The reviewer is once per question/hour, keyed to the person's words rather than the draft. Therefore, when a draft is not_ready or later materially revised, the review may have examined a draft that is not the final ready draft, and it will not independently review the revised version. This behavior is verified in current source/tests; whether it caused this stroke result is still unproven.
- W17 sense-check in #591 runs only after authorized research is complete and the ordinary final check is ready/ready_with_limits. Its tests explicitly cover research_pending and ordinary_not_ready as unavailable without consuming the review attempt. It then supports one focused repair check on the revised answer, with writer dispositions and no repeat loop.

This makes W17 a more promising candidate for a controlled comparison than simply changing the wording of 301a. It does not prove it will improve the answer or solve visible-output timing; it remains a draft, switches off, and its exact delivery boundary depends on the calling AI.

The stroke AskRigor run is **not a valid paired benchmark**: its final check was not_ready, its findings card was rejected, and the plain-answer baseline was registered after research rather than before it. Treat it as a DEVELOPMENT regression only. Do not report it as a successful AskRigor-vs-plain-AI comparison. A new paired run must register the plain answer before research and pass the ordinary gate.

Still unverified: whether the 301a reviewer actually ran on this stroke draft, what gaps it returned, whether the model followed the note, and whether the final visible answer exactly matched the checked answer_draft. The current conversation record does not expose those underlying call-record details. Do not infer them from the answer alone.

## 15. Reuse the existing W18 answer-quality trial and benchmark harness

PR #594's underlying plan (30 November, W18) already tested planner/writer guidance intended to improve answer structure, contested-question balance and likely follow-up handling. Its first blinded comparison used three fictional questions with fixed source records:
- On two contested questions, the trial answer supplied useful follow-up information, but the blind reviewer preferred the existing guidance because it produced stronger tests of competing explanations.
- On a simple lookup, the answers tied.
- This was a small development comparison, not evidence of general superiority. The owner's single-account live trial remains pending.
- 26 December 2026, W118: #594 is not taken into this build. Blind preference count: existing guidance 2 of 3, trial guidance 0 of 3, tie 1 of 3. The trial is not validated; the owner’s trial remains pending and no new trial is authorized here.

This result matters for the current task: do not assume that another planner menu or more explicit "strongest case" wording will improve answers. The owner already rejected unnecessary clarification menus. Use the approved W18 planner/writer guidance trial as one candidate and measure whether it improves the exact first-screen comparison and context-preservation failures. Do not rebuild it or present the small fictional comparison as validation.

PR #594's plan also records the owner's approval of three decisions: planner/writer guidance, a separate HRP follow-up rule, and caller-AI review for one selected trial account. The separate HRP follow-up rule is tracked in PR #619. This does not authorize a new general-purpose menu, all-account rollout or a new protocol rule.

### Existing benchmark tooling

Reuse, rather than rebuild, the existing evaluation harness:
- evaluation/instruction-optimization/questions.json already separates DEVELOPMENT from HELD_OUT cases.
- evaluation/instruction-optimization/runner/run-claude.mjs runs a chosen git ref against a local AskRigor server and records the final answer, transcript, wall time, turn count, tool calls/order/timings, tokens, protocol loads and finalizer receipts.
- evaluation/instruction-optimization/judge/judge-claude.mjs provides blinded paired answer grading, with a clean judge session and optional citation spot-checks.

These tools are Claude Code based, so they establish a Claude-surface benchmark, not the exact ChatGPT app behavior in the supplied PDF. The existing harness can be extended only if needed; first check whether its current metrics and judge criteria already cover the outcome. Add first-screen relation fidelity, visual accuracy/accessibility and personalization only as explicit separate grading dimensions; do not collapse them into a single overall winner.

The stroke fixture created in this task is DEVELOPMENT-only because it directly shaped the changes. It must not be moved into HELD_OUT. Use unrelated held-out comparisons for confirmation after the candidate design is frozen. If a GPT/Codex runner is used, report it as a distinct surface and do not pool its timing with Claude's.

For speed analysis, derive the model/turn portion from the existing runner's wall time and observed tool-call timings where the timestamps permit. Treat the difference as an estimate, not exact model-thinking time. Do not add persistent telemetry to the production call record for this experiment.

## 16. Confirmed execution failures in the actual stroke run

The current conversation's exact AskRigor finalizer call and its inputs provide several concrete findings beyond the general design hypotheses:

1. **The opening answer contradicted the question.** The submitted draft opened: “Correction: my initial ‘Yes’ was misleading. The direct answer is no: symptoms cannot reliably distinguish ischemic from hemorrhagic stroke before imaging.” But the question asks whether symptoms differ, and the draft itself later says headache, vomiting and reduced consciousness are more associated with hemorrhage. The correct distinction is “Yes, typical patterns differ statistically; no, symptoms do not reliably identify subtype in an individual.” This is a direct target/relation failure, not merely a presentation preference. The existing 301a reviewer rubric explicitly checks for a flat “no” where evidence partly supports the claim, so its actual run/outcome would be highly informative.
2. **The original question was not passed as asked-context.** The finalizer call's later_inputs did not include asked. Its review bundle therefore had no original user wording and fell back to research_target. The PDF's ordinary answer includes a limb-recovery context and five questions; the exact provenance of that context (same conversation versus other context) is not established by the three-page PDF. The caller did not pass the original wording needed for the reviewer/planner to preserve whatever context was in this conversation. Do not invent or send memory content as asked.
3. **The plain-answer baseline was registered after research.** The receipt order shows searches, full-text reads and forum reads before the plain_answer receipt. That violates the required pre-research registration and means this run's plain-answer comparison is not a valid baseline comparison.
4. **The finalizer result was not captured completely by the caller.** The assistant's tool wrapper printed selected fields but omitted the complete notes/instruction/reviewer outcome. The actual reviewer result and exact note are therefore not present in the preserved run record. We cannot now establish from this chat whether the reviewer ran, what it said, or whether the model followed it. Treat this as an observability/caller-output failure; do not claim the reviewer failed or succeeded.
5. **The ordinary answer's first screen delayed the comparison.** The PDF's first page gives a brief “yes” but then lists ischemic symptoms. It does not identify the actual distinguishing tendencies until the comparison table on page 2, after the hemorrhagic list. The paired mechanism illustrations are useful, but they do not repair the missing first-screen comparison.
6. **The AskRigor run did not pass its ordinary final check.** Its final status was not_ready and its findings card was rejected. It is not a successful checked answer and cannot support a quality-superiority claim.

These confirmed defects should become separate regression assertions: direct answer target fidelity; pass asked exactly when available; register plain answer before any research; preserve the full finalizer/reviewer outcome in the run's visible/diagnostic record without storing private raw content; comparison on the first screen; paired graphics when explicitly requested and supported; and never present a not_ready answer as fully checked.

The account inspection currently shows ACTIVE FREE_CONTRIBUTOR access and that plain-answer comparison is enabled. It does not expose whether the account key is on the developer allowlist or whether the optional reviewer was configured. The next-step text says the planner is active on this account, but that alone does not prove the 301a reviewer ran. Preserve this uncertainty until the exact reviewer outcome can be recovered or a new authorized run captures it.

The baseline-order failure is already detectable in the server: registeredPlainAnswer compares the signed plain-answer receipt with the earliest research receipt and returns status after_research when it was issued too late. The caller must preserve and report that status; do not add a duplicate blocking gate. The current run's late receipt is therefore an instruction-following failure by the caller, not evidence that the server accepted a valid pre-research baseline.

The asked-context omission is likewise a caller failure against the inspect result's explicit instruction. The initial registration path supports later_inputs.asked and reports whether the planner received the person's words; the finalizer's reviewer bundle falls back to research_target when asked is absent. The first diagnostic is to inspect the original register_plain_answer result (including its from_asked status) if recoverable. A future regression should assert that the caller passes the available current-conversation messages in order, and that the finalizer receives the same asked text. Do not pass prior-chat memory as asked, and do not add raw chat storage.

### Additional confirmed caller-wrapper failure

The actual AskRigor call in this conversation was invoked through a functions.exec wrapper. After calling finalize_research, the wrapper printed a hand-selected subset of the returned object. It omitted the finalizer's notes and instruction fields, where the 301a reviewer note is delivered, as well as any explicit reviewer/sense-check outcome field. The writer therefore could not act on any reviewer note that may have been returned, even if the reviewer ran. This is a confirmed defect in this run's orchestration, independent of whether the account was eligible for the optional reviewer.

This is not evidence that the native AskRigor connector drops its own tool result: the wrapper is a separate caller layer. For all future benchmark/research calls, either invoke the AskRigor tool directly or forward the complete user-actionable finalizer fields (status, instruction, notes, limits, next steps, reviewer/sense-check outcome and check line) to the writing model. Do not persist raw private answer text or notes in a public repo. Add a harness regression that fails if a wrapper filters out actionable finalizer notes/instructions. This should be checked before attributing the failure to reviewer design or model reasoning.

## 17. Adaptive depth and parallelism — concrete candidate, not a new planner

The current account inspection returned steering style balanced, check-back 10 minutes, adjustment detail flagged, and learn-menu-choices off. The owner's 21 November decision 399b deliberately removed the wait for a first menu in balanced style: research proceeds, opening with how the question was interpreted and how long it may take. Guided style still asks before every long task. A menu can still appear when a genuinely decision-changing fact is missing, a named question/replan occurs, or a later menu exceeds the check-back threshold. Therefore, a missing first menu on this account is expected behavior, not by itself a bug. Do not restore a mandatory menu.

The current planner already returns a lane, task list, discovery searches and a per-task could_change judgment. The W18 trial shows that more explicit planner/writer instructions did not automatically improve contested answers. The better hypothesis to test is not “add another planner call” but **make depth decisions after a cheap evidence reconnaissance, then deepen only what the screened evidence could change**.

Candidate sequence using existing tools and current policy:

1. **Question contract (internal, no user form):** capture the exact requested relation (difference, similarity, ranking, cause, mechanism, practical choice), population/context, comparator, outcome and horizon, plus the precision the question actually asks for. For the stroke case: compare typical symptom patterns, separate common symptoms from clues that shift suspicion, and answer whether symptoms diagnose subtype. It does not ask for a full treatment review or a patient diagnosis.
2. **Cheap breadth discovery:** run independent source-family searches concurrently where supported (for example PubMed and Europe PMC, plus guidelines and ClinicalTrials.gov when they can add independent candidates). Deduplicate. Do not add another model-planning turn merely to distribute work.
3. **Candidate screen:** screen every plausible returned cohort/review at title/abstract or best available metadata. Record whether it adds a distinct population, subtype, setting, time period, comparator, reference standard, outcome or external validation. A systematic review does not automatically make a cohort redundant. The Chinese cohort in this case was worth screening and reading because it reported feature associations; full-text review then found its subarachnoid exclusion, no external validation and prose/table accuracy discrepancies.
4. **Conditional depth:** full-text read and method-audit candidates that could change the direction, magnitude, uncertainty, applicability or safety of a material claim. Do not pay for a full audit of a duplicate or a source that cannot affect the answer after screening; preserve the reason and caveat if relevant. A candidate with a distinct population/subtype/external validation gets at least an abstract read even if not promoted to full text.
5. **Community lane:** follow the actual HRP trigger. For this specific stroke-subtype diagnostic-accuracy question, the user agreed community anecdotes were not useful: patient reports do not establish subtype-specific diagnostic accuracy or denominators. Future runs of this same general question may mark community evidence not relevant with that explicit reason, rather than spending time reading anecdotes. Do not generalize this to treatment experience, harms, adherence or implementation questions where firsthand reports can matter.
6. **Stop:** stop when the requested comparison is answered, each decision-changing claim is supported or explicitly bounded, and further sources are unlikely to change direction, magnitude, uncertainty, applicability or safety. Do not stop just because a final check passed; the final check's six integrity rules are not a research-completeness test.

### Parallelism constraints

- Parallelize independent metadata searches across different providers when their APIs and server limits support it. Prefer one orchestrated fan-out over multiple model/tool round-trips if the same result can be returned in one call.
- Screen the merged, deduplicated candidate set before deep reading. Do not use the systematic review as a reason to skip the Chinese cohort or any distinct candidate before screening.
- Respect known serialization: InfoAccess full-text library requests and Reddit thread reads are one at a time unless measured changes prove concurrency safe. Do not create busy responses by firing concurrent requests at a serial backend.
- After acquisition, independent method audits may be scheduled concurrently only if the audit service supports it and output sizes/host limits allow. Otherwise serialize them.
- Do not delegate every source to another model by default. Existing measurements say model work can dominate; additional agents can increase cost and coordination time even if they run concurrently.
- Community research is optional only when policy says it is not decision-relevant; do not skip it merely to improve a latency number.

### Time evidence from this run

The signed receipt timestamps span 20 minutes 45 seconds between the first research receipt (2026-12-09 00:39:38 UTC) and the late plain-answer registration (01:00:23 UTC). This is a verified receipt span, not total end-to-end answer latency and not a clean research-time measurement, because the plain answer should have been registered before the first search. There is no reliable per-stage timing for this run. Use the existing local benchmark runner's wall-time, turn, token and tool-call timing metrics to measure the next runs; do not invent a speedup estimate.

### Benchmark harness smoke test

The existing Claude evaluation runner was exercised in setup-only mode against current main (commit 48919464). The first attempt correctly refused to create a worktree in system temporary storage. After checking the authorized HDD mount (/mnt/hdd, 55 GB free at the time), the runner was directed to its approved workspace under /mnt/hdd/storage/joel/development-worktrees/AskRigor/answer-quality-speed-runner. It then:
- created a linked worktree on the HDD;
- installed dependencies because the worktree's package lock differed;
- built successfully;
- started the AskRigor server on localhost;
- passed the health check and returned 35 tools from MCP tools/list;
- stopped the server and confirmed the port closed.

No Claude model call, API inference, research run, deployment or production change occurred. This verifies the harness can be prepared on the authorized workspace; it does not validate answer quality or benchmark timing.

## 19. Benchmark harness boundary and trial enablement

The existing runner's setup-only smoke test is successful on current main, but its default server environment is deliberately allowlisted. It does not currently pass the W17 sense-check pilot switches or the W18 answer-quality trial switch. Therefore setup-only success does not mean those trials are enabled or runnable.

Before using the runner for candidate comparisons:
- extend only the local runner's explicit server-environment allowlist for the exact already-approved trial flags, or use a separate local server configuration with the same allowlist; do not pass arbitrary environment variables or secrets;
- verify the selected account is eligible for the specific trial and that its switch is actually active in the server process;
- keep the W17 Venice/server reader off unless the existing owner-approved credit and privacy conditions are satisfied; a no-API caller-only simulation is not equivalent to the independent two-company W17 design;
- W18's caller review can be tested only on the selected developer account and only with its approved trial flag;
- label run surfaces correctly: run-claude's claude-app surface is a Claude connector-like test, not the ChatGPT/GPT-6.2 app. The local strict runner is a separate Codex surface and enforces a different delivery boundary. Never pool their quality or latency results as though they were the same client.

A small local-runner flag/allowlist change is a candidate implementation task, but it must be reviewed and tested before using it for live benchmark runs. It changes no public MCP tool list and must not enable a pilot outside the already approved account/switch boundary.

## 20. First visual prototype created

A development-only paired mechanism prototype has been added to this branch:
- `evaluation/answer-quality/assets/ischemic-mechanism.svg`
- `evaluation/answer-quality/assets/hemorrhagic-mechanism.svg`
- `evaluation/answer-quality/stroke-subtype-visual-preview.md` (GitHub-renderable preview)
- `evaluation/answer-quality/stroke-subtype-visual-preview.html` (responsive local preview)

The schematics use labelled vessel/clot and vessel-rupture/leak diagrams, alt text, and an explicit not-to-scale limitation. The preview puts the correct direct answer and emergency/imaging caveat first, then the actual shared-versus-hemorrhage-associated symptom comparison, then the paired mechanism diagrams. It does not replace the full evidence answer or include unsupported symptom-frequency charts.

This is an asset/layout prototype only. It is not yet integrated into the AskRigor final-check panel or connector answer, and has not been deployed. The responsive browser check is done (9 Dec 2026, `evaluation/answer-quality/visual-verification.md`): it found and fixed broken image paths in the HTML preview, a clipped footer, a hemorrhage diagram whose break and blood flow did not match, unlabelled tissue, and labels too small on a phone. Next is a dev-only panel feasibility prototype. A structured visual-summary output field or other public tool-schema change remains outside scope until the owner approves that interface change.

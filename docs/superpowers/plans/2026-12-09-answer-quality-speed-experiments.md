# Answer quality, review timing, research-depth routing and latency experiments

**Status: design/experiment proposal; no production behavior changes.**  
**Owner request:** 9 December 2026.  
**Baseline:** AskRigor `main` at `578cc6fd6c15e4b57419dccd81bcf850622a7f76`.  
**Purpose:** make an AskRigor answer at least as useful as a strong ordinary AI answer, while reducing avoidable latency and preserving decision-relevant research quality.

## 1. What this task is fixing

The stroke comparison exposed four distinct failure classes:

1. **Target/order failure.** The ordinary answer spent its first screen listing ischemic symptoms, then hemorrhagic symptoms, and only later compared them. The user asked for differences. The direct comparison belonged first.
2. **Presentation loss.** The ordinary answer used two useful mechanism illustrations (blocked artery versus ruptured vessel). AskRigor supplied more evidence but no equivalent visuals and lost five useful follow-up questions relevant to limb recovery.
3. **Reviewer timing/authority failure.** A reviewer that runs after the answer has already been emitted cannot repair that answer. A final-check note is not a repair. The answer reviewer must operate on a draft before delivery, return actionable changes, and cause the writer to revise before the user sees the final answer.
4. **Latency/research allocation failure.** AskRigor performed more work than this question needed, but one cannot know in advance that a particular cohort is irrelevant without screening it. The goal is not to skip potentially conclusion-changing evidence; it is to parallelize discovery and screen cheaply before paying the full-text/method-audit cost.

The previous AskRigor stroke run also had a non-passing final check and a malformed/rejected findings card. It is an illustrative case, not a completed benchmark result.

## 2. Non-negotiable output contract

For comparison questions, the first visible screen must answer the comparison before background exposition.

- Lead with the direct relation asked: difference, similarity, ranking, cause, trade-off, etc.
- Put the discriminating features in the first table/structured comparison.
- Separate shared features from features that shift suspicion; do not present two symptom lists as the comparison.
- Label uncertainty and distinguish symptoms, measured signs and background risk factors.
- Expand each side only after the comparison.
- Preserve useful graphics when they improve comprehension. For this stroke example, provide one mechanism illustration for ischemic stroke and one for hemorrhagic stroke, followed by the comparison. Graphics are supportive, never substitutes for text, citations or safety guidance.
- Preserve relevant personalization and follow-up questions from the conversation. For this case, the five questions about onset, headache, vomiting/consciousness/seizure, laterality and elapsed time were useful; they must not be dropped merely because the research path is deeper.
- Put urgent safety instructions before nonurgent detail when the situation requires it.

This is a semantic requirement. A simple heading or keyword check is not enough. Build a small, language-independent test set of comparison prompts and have a model judge whether the first substantive screen actually compares the requested objects on the requested dimension. Keep a few exact mechanical checks for placement/structure, but do not pretend they certify relevance.

## 3. Answer reviewer: move it before delivery

### Failure in the current shape

A reviewer invoked only after the answer has been printed can identify defects but cannot repair the delivered answer. Repeating a critique or putting a warning after the answer does not close that gap.

### Candidate designs

**R1 — Draft → reviewer → writer repair → final check (recommended first experiment).**

1. The answer model prepares a complete draft internally.
2. A pre-delivery reviewer receives the question, relevant conversation context, draft, source/receipt map and concise rubric.
3. It returns only prioritized, actionable defects: exact draft span, why it fails, required change, evidence needed, and severity. It must distinguish target mismatch, unsupported claim, missing comparison, lost personalization, poor ordering, and presentation issue.
4. The writer revises the full answer (not just the flagged sentence) while preserving valid content.
5. Run the existing exact final checks on the revised answer. The finalizer's checked draft must be the one delivered.
6. Bound the loop: one repair pass by default; a second only when the first introduces or leaves a material defect and new evidence or a concrete correction can resolve it. If unresolved, deliver a clearly bounded answer with the limitation, not an endless critique loop.

Advantages: preserves the existing model's authorship and voice; reviewer becomes diagnostic input before delivery.  
Risks: adds latency and model calls; writer may ignore the repair; reviewer may over-edit or introduce unsupported claims.  
Controls: severity ordering, span-level patches, preserve/do-not-change notes, re-check revised claims, log what was accepted/rejected and why.

**R2 — Reviewer returns a patch-ready revised draft.**

The reviewer receives the draft and returns a complete revised answer plus a compact change ledger. The writer checks the revision against source receipts and user intent before delivery.

Advantages: fewer writer/reviewer turns and potentially lower latency.  
Risks: reviewer becomes a second author; greater risk of unsupported additions, changed meaning, or loss of personalization. Do not deliver its draft without writer/source reconciliation.

**R3 — Joint answer plan and reviewer rubric before drafting.**

Before source retrieval, generate a small answer contract: exact target, requested relation, first-screen payload, evidence questions, user-specific context to preserve, safety priority, and likely output components (table, diagrams, follow-up questions). The writer drafts against it; a reviewer checks contract coverage before finalization.

Advantages: prevents structural omissions before they occur; may reduce rework.  
Risks: another planner can add latency or become a bureaucratic form. Keep it internal and short; no user-facing menu or clarification unless a genuine information gap changes the answer.

**R4 — Single-model self-review.**

The answer model checks its own draft against a compact rubric before delivery.

Advantages: lowest coordination cost; useful as a baseline.  
Risks: same-context anchoring and weak independence; likely misses the same errors that produced the draft. Use as an experimental baseline, not assumed equivalent to R1/R2.

### Critical product boundary

No design may claim that AskRigor can edit a message after the client has already displayed it. The supported sequence must be: draft exists in model context → review tool call → revision → final check → final user-visible answer. If a client cannot support this sequence or the model ignores the instruction, record that surface-specific limitation and do not claim repair occurred.

## 4. Research-depth routing: improve the existing adaptive system, do not add another user menu

The owner reports that adaptive depth already exists but model routing is poor, and that the planner menu often asks unnecessary questions or does not help users. Do not restore a mandatory menu or require clarification by default.

### Candidate routing approaches

**D1 — Evidence-demand classifier (recommended first experiment).**

Before searching, the model emits a compact internal plan with:
- exact question/decision and answer type;
- claims that must be established;
- what would change the answer;
- minimum evidence needed for each claim;
- likely source families;
- whether primary studies, full text, methods audit, community evidence, current sources, calculations or visuals are decision-relevant;
- a stop condition for each lane.

Server validates shape, ordering and declared scope; it does not pretend to judge the semantic applicability of the plan. The writer owns that judgment.

**D2 — Uncertainty/decision-impact routing.**

Route by the cost of being wrong and the uncertainty that could change the answer, not by topic labels or a crude "health = deep" rule. Use a short answer for stable definitions; focused evidence for a factual distinction; deeper work when the answer is contested, quantitative, high-stakes, individualized, time-sensitive, or when initial evidence conflicts.

**D3 — Progressive evidence with a cheap screen.**

Search multiple independent source families in parallel. Screen titles/abstracts/snippets first. Promote only decision-relevant candidates to full-text retrieval and method audit. Do not infer irrelevance from the source's category or from the existence of a systematic review.

**D4 — Existing planner vs no planner.**

Compare the current planner, a compact internal D1/D2 plan, and no separate planning call. The planner must not ask the user a question unless the missing answer would materially change the plan or conclusion and cannot be handled with explicit alternatives.

The experiment should select among D1, D2 and D3, and test whether a short hybrid beats each alone. Preserve the current planner as a baseline, not as a presumed winner.

## 5. Parallel work: discover broadly, screen cheaply, deepen conditionally

The Chinese cohort illustrates the issue: we cannot know it does not change the conclusion until we screen it. The correct optimization is not to omit it in advance.

For a focused diagnostic comparison, a parallel execution graph could be:

- **Lane A — evidence synthesis:** systematic reviews/guidelines on symptom differences and clinical scores.
- **Lane B — primary diagnostic studies:** contemporary cohorts, likelihood-ratio studies and validation studies, including regionally relevant populations.
- **Lane C — syndrome-specific distinctions:** intracerebral versus subarachnoid hemorrhage, where that distinction could change the symptom comparison.
- **Lane D — answer architecture:** draft the direct comparison structure, common symptoms, differentiating clues, safety message, visuals and personalization slots without making unsupported factual claims.
- **Lane E — optional community evidence:** only when firsthand experience could change practical interpretation, tolerability, implementation or user decisions. Not required for this acute diagnostic-accuracy question unless a specific experiential question emerges.

All initial searches run concurrently where source/tool independence permits. Merge deduplicated candidate records, then screen relevance and risk of changing the answer. Retrieve full text in parallel for the short-listed studies. Audit the decisive sources concurrently after acquisition. The synthesis waits only for evidence lanes that could materially change its claims; a failed optional lane does not hold up independent work.

Use a **decision-impact screen**, not a hard source-count rule:
- Does the source address the exact population, subtype, symptom, comparator and diagnostic reference standard?
- Could it change the direction, magnitude, uncertainty, applicability or safety of a claim?
- Does it add a distinct syndrome/population/time period or merely duplicate a better source?
- Is it primary evidence, a synthesis, guidance, or anecdote?
- What is lost if it is not read in full?

A systematic review does not automatically make every cohort redundant: a cohort may add newer evidence, a distinct population, subtype, setting, or an external-validation result. Conversely, an old cohort may be safely deprioritized after its abstract and review coverage are checked. Preserve the screening decision and its reason.

## 6. Visuals: recover the value of the ordinary answer

The ordinary answer's two diagrams made the mechanisms immediately understandable. AskRigor should not lose that advantage.

Candidate implementations, in order:
1. **Existing image/search or illustration capability**, if the runtime exposes a reliable licensed/usable source and the exact visual is relevant.
2. **Small original schematic SVGs** for simple mechanisms and comparisons, generated from a constrained template with text labels and accessible alt text. This avoids image-search latency and licensing ambiguity, but must be visually checked and must not invent anatomy.
3. **No visual** when it adds no information, would delay an urgent answer, or risks misleading the reader.

For the stroke case: a paired ischemic/hemorrhagic mechanism diagram, placed beside or just below the first-screen comparison. Do not require a generic image for every answer. Test whether visuals improve comprehension and recall without obscuring the text.

## 7. Speed instrumentation and caching

Measure the stages separately rather than using one total elapsed time:
- first useful answer;
- planner/routing;
- each search family;
- abstract/title screening;
- full-text acquisition;
- method audit;
- community lane;
- visual retrieval/generation;
- reviewer;
- writer repair;
- final check;
- total end-to-end.

Record call count, wall time, token/cost where observable, cache hit/miss, result reuse, retries, and whether each operation changed the answer. Keep privacy-safe task identifiers; never log raw user health details, answer bodies or source text beyond existing consent and retention rules.

Candidate latency optimizations:
- parallelize independent searches and acquisitions;
- deduplicate overlapping queries before dispatch;
- cache source identity and immutable full-text acquisition by DOI/version/hash, with explicit freshness and retraction/version checks;
- reuse the same acquired source across reviewer and writer rather than re-fetching;
- avoid repeating a final check when the exact draft, receipts and declarations are unchanged;
- run focused reviewer passes on changed spans after a repair, while carrying forward unaffected findings; re-review the whole answer only when the meaning or global structure changed;
- avoid optional community research when it cannot change the answer;
- defer visuals until the direct answer and essential safety content are ready, but include them before final delivery when useful;
- batch protocol retrieval by version and load only task-triggered sections, preserving all declared mandatory gates.

Do not weaken full-text/method-audit requirements for a source whose findings are decisive. Do not assume a cache hit is valid across a new version, correction, retraction or changed question.

## 8. Benchmark design

Use the same fixed prompts, context, model, effort, tool permissions, source access and answer-delivery surface for every arm. Randomize arm order; use fresh conversations where required. Save exact outputs, timestamps, call traces and tool receipts. Grade answers blind under randomized arm labels. Have Claude independently review the plan and the frozen benchmark protocol before implementation and grading.

### Arms

- **A — Current AskRigor:** current adaptive depth, current answer/reviewer/final-check sequence.
- **B — R1 pre-delivery independent reviewer:** current research routing, draft-review-revise-final sequence.
- **C — R1 + D1/D2 hybrid routing:** internal evidence-demand plan plus pre-delivery reviewer.
- **D — C + parallel discovery/progressive screening:** independent search lanes concurrently, then conditional deep reads.
- **E — D + visuals:** add relevant paired schematics when they materially help.
- **F — R4 self-review baseline:** same as current workflow with one self-review pass, to estimate the value of independence.

Run a small pilot first (3–5 prompts) to detect implementation and timing defects. Then run a broader paired set with at least:
- direct comparison questions;
- simple definitions (to catch over-research);
- factual but nontrivial questions;
- contested evidence questions;
- high-stakes triage questions;
- personalized questions with prior context;
- questions where the initial evidence is incomplete or contradictory;
- questions where a second study genuinely changes the estimate or applicability.

The stroke case is a fixed regression case. It must require the comparison on the first screen, preserve the two mechanism visuals or equivalent schematics, preserve the five relevant follow-up questions, distinguish symptoms from risk markers/signs, and never claim symptoms diagnose subtype.

### Outcomes

**Hard quality floors (no latency gain can compensate for failure):**
- direct answer matches exact target and relation;
- first-screen comparison is present when comparison requested;
- no material factual/safety error or unsupported quantitative claim;
- key evidence and uncertainty survive;
- user-specific relevant context is preserved;
- no material key point worse than current AskRigor;
- citations/links and required final checks are valid;
- any visual is accurate, relevant, accessible and non-misleading.

**Efficiency outcomes:**
- median and p90 time to first useful answer;
- median and p90 total answer latency;
- total tool calls and model calls;
- full-text reads and audits;
- repeated calls and unchanged final-check calls;
- wall time by stage;
- provider cost where observable.

**Reader outcomes:**
- blind key-point scoring: met / partial / missed / contradicted;
- first-screen target match;
- clarity and accessibility;
- usefulness of graphics;
- preservation of personalization;
- reader comprehension, where a short user test is feasible.

Report per-case results and paired differences, not just averages. Keep quality dimensions separate; a single composite score can hide a critical regression. Do not choose a winner if the hard quality floors fail or the benchmark lacks enough representative cases.

## 9. Implementation sequence

1. **Recover and inspect current live architecture** around research planner, draft reviewer, final-check caller, image/visual outputs, caching and latency telemetry. Confirm current branch/main state and all owner constraints.
2. **Claude review of this plan** (blind to implementation advocacy): find missing failure modes, invalid assumptions, overbuilt controls, latency risks, benchmark leakage, privacy risks and simpler alternatives. Reconcile findings before code.
3. **Create a synthetic fixture set** including the stroke regression and targeted first-screen/repair tests.
4. **Prototype the lowest-risk arm first:** R1 pre-delivery review loop, preserving existing final-check semantics. No production deployment.
5. **Add stage timing and parallel discovery** with explicit dependency graph and failure isolation.
6. **Prototype internal evidence-demand routing** without a user-facing planner menu or unnecessary questions.
7. **Add graphics only through a verified supported route**; compare SVG schematics against retrieved imagery and no-image.
8. **Run pilot, repair implementation defects, then paired blind benchmark.**
9. **Claude reviews code and results independently.** Keep plan review, code review and blind answer grading distinct.
10. **Present the measured trade-offs and exact release recommendation.** Any change that can make answers slower/shorter or changes clinical/scientific method requires the owner's decision before release; development branches and tests may proceed.

## 10. Boundaries and open questions

- No production setting, deployment, publication, spending, tool-list change, privacy change or clinical-method change is authorized by this plan.
- Use existing approved zero-spend routes; no new paid model API inference. A Claude Code session on the owner's existing plan is an acceptable independent reviewer if available and authorized.
- Do not make the planner menu user-visible or ask routine clarification questions as a proxy for better planning.
- Do not let the reviewer become a post-delivery critic. The exact final answer shown to the user must be the reviewed/revised version.
- Do not omit a candidate cohort before a cheap screen establishes it cannot materially change the answer.
- Do not make graphics mandatory when they do not help.
- The first implementation target is the ChatGPT app / Claude connector / Codex plugin paths supported by the existing project; confirm surface-specific behavior rather than generalizing from one client.

## 11. Decision requested after experiment

Choose the best quality-preserving combination based on measured paired results. If two designs have indistinguishable quality, prefer the lower-latency and lower-call design. If a faster design loses a material key point, reject it. If the reviewer improves structure but adds unacceptable latency, test a cheap pre-draft answer contract plus a single targeted reviewer pass before dropping review altogether.

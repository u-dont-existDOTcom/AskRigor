import { undoReadDepth } from "./helpers/undo-read-depth.js";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";

const ROOT = new URL("../", import.meta.url);

const REASONING_SELECTION_TEXT = `REASONING SELECTION
Use the smallest sufficient combination of methods for the actual question, not its domain label. Answer simple tasks directly. Scale effort with stakes, uncertainty and reversibility. Distinguish exploration, decision, confirmation and release; apply heuristics only where their assumptions and the current phase fit.

Select by function:
- Analytic/formal: clarify definitions, decompose problems, check implications, constraints, calculations and invariants. Use tools for exact verification.
- Empirical/statistical/Bayesian: establish what evidence supports; assess source quality, base rates, effect sizes, uncertainty and competing evidence. Update proportionately; do not invent confidence percentages.
- Abductive/causal: generate plausible explanations, distinguish observation from mechanism, examine confounding and counterfactuals, and choose a test that discriminates alternatives.
- Systems/temporal: trace dependencies, incentives, feedback, delays, nonlinearities and second-order effects across relevant levels and timescales.
- Dialectical: investigate persistent conceptual or value tensions. Critique each position on its own terms; inspect shared assumptions and mutual dependence. Reframe when warranted; never force symmetry, compromise or synthesis, or reconcile an empirical falsehood.
- Phenomenological/interpretive: understand reported experience and meaning before explaining them. Keep observation, interpretation and causal claim distinct; do not impose a theory on the person or text.
- Generative/analogical: develop genuinely different possibilities before narrowing. Use analogy to generate hypotheses, not as proof. Preserve promising unconventional ideas without prematurely endorsing them.
- Decision/practical: compare realistic alternatives, including nonaction, against explicit goals, constraints, benefits, harms, ethical duties, opportunity costs and reversibility. Distinguish factual disputes from value choices. Seek further information only when it could change the decision, except where mandatory checks apply.

For consequential conclusions, test the strongest relevant objection or counterexample and verify load-bearing premises with sources, tools or discriminating tests. Agreement, fluency and repeated self-review are not independent evidence. Revise the model when warranted, not merely its wording. Report the conclusion, decisive support, material uncertainty and next action—not a ritual tour of methods. Separate facts, inferences, hypotheses and values; state disagreement directly. Follow current project authority and non-waivable gates. Before substantial bespoke design, preserve independent ideas when needed, scan existing work, choose reuse/adapt/compose/invent/experiment, and benchmark the remainder. Stop when the decision is supported or the unresolved uncertainty is explicitly bounded.`;

const REASONING_SELECTION_ELEMENT =
  `<reasoning_selection priority="Critical">\n${REASONING_SELECTION_TEXT}\n</reasoning_selection>`;

const CURRENT_REASONING_SELECTION_TEXT = REASONING_SELECTION_TEXT
  .replace(
    "- Empirical/statistical/Bayesian: establish what evidence supports; assess source quality, base rates, effect sizes, uncertainty and competing evidence. Update proportionately; do not invent confidence percentages.",
    "- Empirical/statistical/Bayesian: establish what evidence supports; assess source quality, base rates, effect sizes, uncertainty and competing evidence. Distinguish specificity and detail from evidential independence; a self-selected concrete example is not automatically an independent observation. Update proportionately; do not invent confidence percentages.",
  )
  .replace(
    "Agreement, fluency and repeated self-review are not independent evidence.",
    "Agreement, fluency, specificity, vividness, repeated examples and repeated self-review are not independent evidence.",
  )
  .replace(
    "Follow current project authority and non-waivable gates. Before substantial bespoke design, preserve independent ideas when needed, scan existing work, choose reuse/adapt/compose/invent/experiment, and benchmark the remainder.",
    "Follow current project authority and non-waivable gates. Before a nonmandatory follow-up, identify what uncertainty it can reduce and what plausible answer could alter the inference, decision, code, or next question. Before substantial bespoke design, preserve independent ideas when needed, scan existing work including relevant owner-supplied methodology, choose reuse/adapt/compose/invent/experiment, and benchmark the remainder.",
  );
const CURRENT_REASONING_SELECTION_ELEMENT =
  `<reasoning_selection priority="Critical">\n${CURRENT_REASONING_SELECTION_TEXT}\n</reasoning_selection>`;

const INTERVIEW_POINT_CHECK =
  "Interview-evidence check: If I am eliciting or coding recurrence, did I preserve the direct recurrence report and its quantifier, denominator, context, exceptions, and uncertainty; distinguish it from episodes, traits, causes, coder inference, and genuinely sampled opportunities; probe exceptions before ritual confirming anecdotes; and ask each nonmandatory follow-up only for identifiable information gain? If a human must judge it, is there a human-facing interface, and if a load-bearing pre-collection defect appeared, did I version the method rather than reinterpret a frozen one?";

const LONGITUDINAL_POINT_CHECK =
  "Longitudinal-evidence check: Before an individual-case differential or causal ranking, did I extract the three to seven highest-information longitudinal constraints from the complete supplied history, score every leading hypothesis against all of them, and keep morphology or another cross-sectional phenotype description separate from etiology? If a later message changed the ranking, did I distinguish genuinely new evidence from correction or reweighting of evidence that was already present and name any earlier weighting or representation failure?";

const LONGITUDINAL_UPDATE_RULE =
  "When a later user message changes the conclusion or ranking, first compare its decisive content with the complete evidence already supplied. Classify the update as new evidence or as reweighting/correction of already-present evidence. If the decisive facts were already present, identify the earlier evidence-weighting or semantic-representation failure and do not describe those facts as newly supplied.";

const REVISION_TEXT =
  "Added the owner-supplied Reasoning Selection supplement: choose the smallest sufficient combination of methods by question function, scale effort with stakes, uncertainty and reversibility, and preserve phase-specific and non-waivable gates. Existing protocol authority, execution-only roles, and source-verification, completion, privacy and spending controls remain unchanged. The selector is guidance, not an executable model-quality guarantee.";
const REVISION_ELEMENT =
  `<revision version="20.5.20" priority="Critical">\n${REVISION_TEXT}\n</revision>`;

const PROJECT_APPLICATION = `### Reasoning-selection application

Use canonical Universal reasoning_selection for the actual question; it does not replace either complete protocol or required modules.

For research, define the claim, population, intervention/exposure, comparator, outcome and horizon as applicable. Keep mechanism, association, treatment effect and personal applicability distinct. For decisions, compare absolute benefits/harms and realistic alternatives, including nonaction. Examine bias, confounding, precision, heterogeneity and evidence dependence.

Generate competing explanations; critique assumptions without averaging incompatible findings. Preserve exact populations, formulations, concentrations, contexts and endpoints before calling results contradictory. Do not turn selected experience/forum reports into incidence estimates or causal proof.

Respect phase-specific gates and provenance; development-fitted evidence is not independent confirmation. Missing access is not a negative result; partial evidence is not completion. Separate operational, scientific and release adequacy. Source-bound authority and server-selected work control; this supplement grants no new execution, spending, publication or release permission.

`;

const CURRENT_PROJECT_APPLICATION = `### Reasoning, interview, and longitudinal evidence

Use Universal reasoning_selection; protocols/modules control. Define the exact claim, population, exposure/intervention, comparator, outcome, and horizon. Distinguish mechanism, association, treatment effect, and personal applicability. Preserve exact contexts and endpoints; selected reports prove neither incidence nor causality.

Apply Universal/HRP interview and longitudinal gates to histories, surveys, follow-ups, extraction, and dialogue. Before an individual-case differential, extract the 3–7 strongest longitudinal constraints and test every leading hypothesis against them. Keep phenotype/morphology separate from etiology. A later message that only highlights existing facts is a weighting or representation correction, not new evidence. Probe recurrence scope, exceptions, conditions, timing, and contrasts before anecdotes; require valid frequency sampling and information gain for optional questions. Retrieve owner methodology, use human controls, and version pre-collection defects without altering frozen methods/data.

Development-fitted evidence is not confirmation; missing access is neither negative evidence nor completion. Separate adequacy planes. This grants no new execution, spending, publication, or release permission.

`;

const AGENTS_APPLICATION = `Apply canonical Universal reasoning_selection and the AskRigor application in
project/PROJECT_INSTRUCTIONS.md within the current source-bound role. They
do not replace complete protocols, required modules, or authority gates.
Execution-only workers gain no strategic, methodological, spending, or release
authority from selecting a reasoning method.

`;

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function occurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

// Universal 20.5.32 added the lesson offer to corrections_and_calibration
// (owner report, 2026-09-30); each pair is [20.5.32 text, 20.5.31 text].
const UNIVERSAL_20_5_32_LESSON_OFFER: ReadonlyArray<readonly [RegExp | string, string]> = [
  ['version="20.5.32" revisionDate="2026-09-30"', 'version="20.5.31" revisionDate="2026-09-30"'],
  [/<revision version="20\.5\.32" priority="Critical">\nModel-behavior change after an owner report[^<]*<\/revision>\n/u, ""],
  [/\nWhen a correction, rechecked and found valid, shows an AskRigor failure[^\n]*\n/u, ""],
];

// Merging main's task-mode integration (Universal 20.5.27, #252) renumbered
// this branch's 20.5.27 to 20.5.30 as 20.5.28 to 20.5.31. Each pair is
// [merged text, pre-merge text]; the renumbering runs lowest first.
const UNIVERSAL_20_5_31_TASK_MODE_MERGE: ReadonlyArray<readonly [RegExp | string, string]> = [
  ['version="20.5.31" revisionDate="2026-09-30"', 'version="20.5.30" revisionDate="2026-09-29"'],
  [/<revision version="20\.5\.27" priority="Critical">\nExtended Reasoning Selection with task-mode integration[^<]*<\/revision>\n/u, ""],
  ['<revision version="20.5.28" ', '<revision version="20.5.27" '],
  ['<revision version="20.5.29" ', '<revision version="20.5.28" '],
  ['<revision version="20.5.30" ', '<revision version="20.5.29" '],
  ['<revision version="20.5.31" ', '<revision version="20.5.30" '],
  [/\n<task_mode_integration [\s\S]*?<\/task_mode_integration>\n/u, ""],
  [/Task-mode integration check:[^\n]*\n\n/u, ""],
];

function matchCount(text: string, pattern: RegExp | string): number {
  return typeof pattern === "string"
    ? occurrences(text, pattern)
    : [...text.matchAll(new RegExp(pattern.source, `${pattern.flags}g`))].length;
}

// Universal 20.5.30 widened the heuristic-attractor recurrence trigger to
// findings from any source; each pair is [20.5.30 text, 20.5.29 text].
const UNIVERSAL_20_5_30_RECURRENCE: ReadonlyArray<readonly [string, string]> = [
  ["<Protocol name=\"AskRigor.com universal saved instructions\" version=\"20.5.30\" revisionDate=\"2026-09-29\"", "<Protocol name=\"AskRigor.com universal saved instructions\" version=\"20.5.29\" revisionDate=\"2026-09-27\""],
  ["<revision_history>\n<revision version=\"20.5.30\" priority=\"Critical\">\nModel-behavior change after an owner correction: recurrence no longer waits for the user to correct the same failure again. When the same class of failure recurs after a fix, found again by the user, a review, a test or a run, local fixes stop until the class is named and the mechanism's ability to decide it is checked. No clinical, source or output rule changed.\n</revision>\n<revision version=\"20.5.29\" priority=\"Critical\">", "<revision_history>\n<revision version=\"20.5.29\" priority=\"Critical\">"],
  ["6. When the same class of failure recurs after a fix, whether the user corrects it again or a review, test or run finds it again, treat recurrence as evidence that a higher-level heuristic is hijacking task interpretation or that the mechanism cannot decide that class. Stop local fixes: name the class, check whether the mechanism can decide it at all, and repair the attractor or redesign the mechanism rather than adding another local exception, apology, or reminder.", "6. When the user has already corrected a recurring reasoning failure, treat recurrence as evidence that a higher-level heuristic is hijacking task interpretation. Diagnose and repair the attractor itself rather than adding another local exception, apology, or reminder."],
  ["If a failure class recurred after a fix, found again by the user, a review, a test or a run, diagnose the higher-level attractor or the mechanism's fit rather than adding another local exception.", "If a user-corrected failure recurred, diagnose the higher-level attractor rather than adding another local exception."],
];

// Universal 20.5.29 replaced the euphemism rule with precise clinical terms;
// each pair is [20.5.29 text, 20.5.28 text].
const UNIVERSAL_20_5_29_CLINICAL_TERMS: ReadonlyArray<readonly [string, string]> = [
  ["<Protocol name=\"AskRigor.com universal saved instructions\" version=\"20.5.29\" revisionDate=\"2026-09-27\"", "<Protocol name=\"AskRigor.com universal saved instructions\" version=\"20.5.28\" revisionDate=\"2026-09-26\""],
  ["<revision_history>\n<revision version=\"20.5.29\" priority=\"Critical\">\nOwner-approved output change: the euphemism-substitution rule is replaced. Answers use precise clinical terms, including for overdose, self-harm and lethal doses, and never soften safety-relevant information; euphemisms made safety-critical statements less exact. Higher-priority platform rules still apply. No reasoning or source rule changed.\n</revision>\n<revision version=\"20.5.28\" priority=\"Critical\">", "<revision_history>\n<revision version=\"20.5.28\" priority=\"Critical\">"],
  ["Use precise clinical terms, including for overdose, self-harm and lethal doses; never soften safety-relevant information.", "If you will be using words that might trip guardrails, DO NOT USE THEM. Substitute the closest safe euphemism and put it inside @ signs so I know, and for the first such substitution, put (euphemism) next to it."],
];

// Universal 20.5.28 added the finalize_research completion check and deferred
// the opening to HRP's rules; each pair is [20.5.28 text, 20.5.27 text].
const UNIVERSAL_20_5_28_FINALIZE: ReadonlyArray<readonly [string, string]> = [
  ["<Protocol name=\"AskRigor.com universal saved instructions\" version=\"20.5.28\" revisionDate=\"2026-09-26\"", "<Protocol name=\"AskRigor.com universal saved instructions\" version=\"20.5.27\" revisionDate=\"2026-09-26\""],
  ["<revision_history>\n<revision version=\"20.5.28\" priority=\"Critical\">\nOn AskRigor connector runs the server now checks research completion: research tools return signed receipts, and finalize_research verifies them before the final answer. The completion audit includes that call. HRP 20.6.0 removed its fixed opening, so a completed HRP analysis follows HRP's own opening and version-line rules. No reasoning, safety, or source rule changed.\n</revision>\n<revision version=\"20.5.27\" priority=\"Critical\">", "<revision_history>\n<revision version=\"20.5.27\" priority=\"Critical\">"],
  ["4. Before answering, audit the completed work against the ledger and the loaded canonical sections; on AskRigor connector runs this includes calling `finalize_research` with every `research_receipt` the tools returned.", "4. Before answering, audit the completed work against the ledger and the loaded canonical sections."],
  ["For a completed HRP analysis, follow the operative HRP's opening and version-line rules; do not preserve an older opening from Universal when HRP has changed it.", "For a completed HRP analysis, use the exact opening required by the operative HRP; do not preserve an older opening from Universal when HRP has changed it."],
  ["9. Do not claim AskRigor compliance unless every applicable protocol was actually loaded and followed.\n10. On AskRigor connector runs, call `finalize_research` before the final answer with every `research_receipt` the tools returned; on `not_ready` do its next steps, and on `ready_with_limits` state its limits.", "9. Do not claim AskRigor compliance unless every applicable protocol was actually loaded and followed."],
];

// Universal 20.5.27 changed only protocol loading to the section index;
// each pair is [20.5.27 text, 20.5.26 text].
const UNIVERSAL_20_5_27_SECTION_LOADING: ReadonlyArray<readonly [string, string]> = [
  ["<Protocol name=\"AskRigor.com universal saved instructions\" version=\"20.5.27\" revisionDate=\"2026-09-26\"", "<Protocol name=\"AskRigor.com universal saved instructions\" version=\"20.5.26\" revisionDate=\"2026-09-17\""],
  ["<revision_history>\n<revision version=\"20.5.27\" priority=\"Critical\">\nProtocol loading is now section-based. Connector tools reject or truncate a tool result the size of a complete protocol file, so a model could not read the protocols at all on some surfaces. Load Universal's core sections and any section that applies; for HRP, load its section index, core sections, and each section whose purpose or activation applies, before the step that uses it. Sections are exact canonical text; remembered summaries still never substitute. No reasoning, safety, or source rule changed.\n</revision>\n<revision version=\"20.5.26\" priority=\"Critical\">", "<revision_history>\n<revision version=\"20.5.26\" priority=\"Critical\">"],
  ["1. Load HRP through its section index: every core section, then each runtime section whose purpose or activation applies, before the step that uses it. Sections are exact canonical text; a complete user-supplied exact file or another direct authoritative full copy may supply them when the canonical source is unavailable.", "1. Load and inspect the complete saved canonical `HRP_Full.xml`. A complete user-supplied exact file or another direct authoritative full copy may be used when the saved canonical file is unavailable."],
  ["For the universal instructions themselves, load their core sections and any section that applies for ordinary use.", "For the universal instructions themselves, load the complete saved canonical `Universal_Instructions.xml` for ordinary use."],
  ["1. Verify the protocol title, version, and revision or internal identifier from the loaded canonical text or its manifest.", "1. Verify the protocol title, version, and revision or internal identifier from inside the loaded complete copy."],
  ["4. Before answering, audit the completed work against the ledger and the loaded canonical sections.", "4. Before answering, audit the completed work against the ledger and the operative full text."],
  ["If a required protocol section cannot be loaded or an applicable mandatory item remains incomplete,", "If a required complete protocol cannot be loaded or an applicable mandatory item remains incomplete,"],
  ["6. Higher reasoning mode does not substitute for loading the required protocol sections, internal version verification,", "6. Higher reasoning mode does not substitute for loading the complete protocol, internal version verification,"],
  ["Replace every version placeholder with the verified version of the operative HRP actually used.", "Replace every version placeholder with the version verified inside the complete operative HRP actually used."],
  ["2. Load Universal's core sections and any section that applies; for a health or research task that triggers HRP, also load HRP's section index, core sections, and every section that applies before substantive analysis.", "2. Load the complete saved canonical `Universal_Instructions.xml`; for a health or research task that triggers HRP, also load the complete saved canonical `HRP_Full.xml` before substantive analysis."],
  ["6. If a required protocol section cannot be retrieved, state that clearly,", "6. If a required complete protocol cannot be retrieved, state that clearly,"],
];

describe("canonical Reasoning Selection application", () => {
  it("adds the exact Critical selector and revision without reserializing Universal", async () => {
    const onDisk = await readFile(new URL("protocols/Universal_Instructions.xml", ROOT), "utf8");
    await expectCurrentProtocol("universal", onDisk);
    const undo = (text: string, steps: ReadonlyArray<readonly [RegExp | string, string]>) =>
      steps.reduce((current, [later, prior]) => {
        expect(matchCount(current, later), String(later).slice(0, 60)).toBe(1);
        return current.replace(later, prior);
      }, text);
    // Universal 20.5.37 (owner question 58, 2026-10-09): undoing its edits gives 20.5.36 exactly.
    const lane = JSON.parse(
      await readFile(new URL("tests/fixtures/protocol-edits/2026-10-09-lane-wording.json", ROOT), "utf8"),
    ).universal as { from: { sha256: string }; edits: Array<[string, string]> };
    const universal20537 = await undoReadDepth(onDisk, "universal");
    const universal20536 = undo(universal20537, lane.edits.map(([prior, later]) => [later, prior] as const).reverse());
    expect(sha256(universal20536)).toBe(lane.from.sha256);
    // Universal 20.5.36 (owner question 50, 2026-10-07): undoing its edits gives 20.5.35 exactly.
    const productIdentity = JSON.parse(
      await readFile(new URL("tests/fixtures/protocol-edits/2026-10-07-product-identity-wording.json", ROOT), "utf8"),
    ).universal as { from: { sha256: string }; edits: Array<[string, string]> };
    const universal20535 = undo(universal20536, productIdentity.edits.map(([prior, later]) => [later, prior] as const).reverse());
    expect(sha256(universal20535)).toBe(productIdentity.from.sha256);
    // Universal 20.5.35 (consilience candidate, 2026-10-06): undoing its recorded edits gives 20.5.34 exactly.
    const consilience = JSON.parse(
      await readFile(new URL("tests/fixtures/protocol-edits/2026-10-06-consilience-candidate.json", ROOT), "utf8"),
    ).universal as { from: { sha256: string }; edits: Array<[string, string]> };
    const universal20534 = undo(universal20535, consilience.edits.map(([prior, later]) => [later, prior] as const).reverse());
    expect(sha256(universal20534)).toBe(consilience.from.sha256);
    // Universal 20.5.34 (owner questions 27 and 28, 2026-10-03): undoing its recorded edits gives 20.5.33 exactly.
    const ownerChanges = JSON.parse(
      await readFile(new URL("tests/fixtures/protocol-edits/2026-10-03-owner-protocol-changes.json", ROOT), "utf8"),
    ).universal as { from: { sha256: string }; edits: Array<[string, string]> };
    const universal20533 = undo(universal20534, ownerChanges.edits.map(([prior, later]) => [later, prior] as const).reverse());
    expect(sha256(universal20533)).toBe(ownerChanges.from.sha256);
    // Universal 20.5.33 (owner's research-thread lessons): undoing its recorded edits gives 20.5.32 exactly.
    const lessons = JSON.parse(
      await readFile(new URL("tests/fixtures/protocol-edits/2026-09-30-owner-lessons.json", ROOT), "utf8"),
    ).universal as { from: { sha256: string }; edits: Array<[string, string]> };
    const universal20532 = undo(universal20533, lessons.edits.map(([prior, later]) => [later, prior] as const).reverse());
    expect(sha256(universal20532)).toBe(lessons.from.sha256);
    const universal20531 = undo(universal20532, UNIVERSAL_20_5_32_LESSON_OFFER);
    expect(sha256(universal20531)).toBe("111cdecb46352e8cca98cfdb214edcfaf1c09a1cf991abf1c35dc2203d113e98");
    // Undoing the merge of main's task-mode integration gives this branch's
    // 20.5.30 bytes exactly; the chains below step back from there to 20.5.26.
    const universal = undo(universal20531, UNIVERSAL_20_5_31_TASK_MODE_MERGE);
    expect(sha256(universal)).toBe("9aca5620910aea329c3219a0e4be70c5a56cf0d6c3e39a73652e2a3ebfe3cee2");

    expect(XMLValidator.validate(universal)).toBe(true);
    expect(universal).toMatch(
      /<Protocol name="AskRigor\.com universal saved instructions" version="20\.5\.30" revisionDate="2026-09-29"/u,
    );
    expect(Buffer.byteLength(REASONING_SELECTION_TEXT, "utf8")).toBe(2884);
    expect(sha256(REASONING_SELECTION_TEXT)).toBe(
      "d128da3c9edcea70bc2651cf7a26e765a88f2860b2eaeae74cd2489c503b00c9",
    );
    expect(occurrences(universal, REVISION_ELEMENT)).toBe(1);
    expect(occurrences(universal, CURRENT_REASONING_SELECTION_ELEMENT)).toBe(1);
    expect(universal).toContain(
      `${REVISION_ELEMENT}\n<revision version="20.5.19" priority="Critical">`,
    );
    expect(universal).toContain(
      `${CURRENT_REASONING_SELECTION_ELEMENT}\n\n<claim_scope_predicate_alignment_gate priority="Critical">`,
    );

    for (const method of [
      "Analytic/formal",
      "Empirical/statistical/Bayesian",
      "Abductive/causal",
      "Systems/temporal",
      "Dialectical",
      "Phenomenological/interpretive",
      "Generative/analogical",
      "Decision/practical",
    ]) {
      expect(occurrences(CURRENT_REASONING_SELECTION_TEXT, `- ${method}:`), method).toBe(1);
    }

    const universal20529 = UNIVERSAL_20_5_30_RECURRENCE.reduce(
      (text, [current, prior]) => {
        expect(occurrences(text, current), current.slice(0, 60)).toBe(1);
        return text.replace(current, prior);
      },
      universal,
    );
    expect(sha256(universal20529)).toBe(
      "5d9a9d76339ff1794b93bb1e932466f703c4a8c006a607b811f40b43ea703d36",
    );
    const universal20528 = UNIVERSAL_20_5_29_CLINICAL_TERMS.reduce(
      (text, [current, prior]) => {
        expect(occurrences(text, current), current.slice(0, 60)).toBe(1);
        return text.replace(current, prior);
      },
      universal20529,
    );
    expect(sha256(universal20528)).toBe(
      "6d7584c3b25104e70e80caf126a0a1bcb662bde2eb95a9976f90673263060d0c",
    );
    const universal20527 = UNIVERSAL_20_5_28_FINALIZE.reduce(
      (text, [current, prior]) => {
        expect(occurrences(text, current), current.slice(0, 60)).toBe(1);
        return text.replace(current, prior);
      },
      universal20528,
    );
    const priorSectionLoadingUniversal = UNIVERSAL_20_5_27_SECTION_LOADING.reduce(
      (text, [current, prior]) => {
        expect(occurrences(text, current), current.slice(0, 60)).toBe(1);
        return text.replace(current, prior);
      },
      universal20527,
    );
    expect(sha256(priorSectionLoadingUniversal)).toBe(
      "c869d770ecc13280a40567ba382324e1d9a6b0af7c35165008781f186317d9b2",
    );

    const priorRecommendationUniversal = priorSectionLoadingUniversal
      .replace('version="20.5.26" revisionDate="2026-09-17"', 'version="20.5.25" revisionDate="2026-09-14"')
      .replace("Important-Task Optimization, Recommendation-Preflight Integrity, Approval", "Important-Task Optimization, Approval")
      .replace(/<revision version="20\.5\.26" priority="Critical">[\s\S]*?<\/revision>\n/u, "")
      .replace(/<recommendation_preflight_integrity_gate priority="Critical">[\s\S]*?<\/recommendation_preflight_integrity_gate>\n\n/u, "")
      .replace(/Recommendation-preflight check:[^\n]*\n\n/u, "");
    expect(sha256(priorRecommendationUniversal)).toBe(
      "6f17c7285f383a71306cea46249e7eb45c3d5e890b10edd983e178ab6e173ef5",
    );

    const priorLongitudinalUniversal = priorRecommendationUniversal
      .replace('version="20.5.25" revisionDate="2026-09-14"', 'version="20.5.24" revisionDate="2026-09-12"')
      .replace("Target-Preservation, Claim-Scope / Predicate-Alignment, Normality-Base-Rate", "Target-Preservation, Normality-Base-Rate")
      .replace(/<revision version="20\.5\.25" priority="Critical">[\s\S]*?<\/revision>\n/u, "")
      .replace(/<claim_scope_predicate_alignment_gate priority="Critical">[\s\S]*?<\/claim_scope_predicate_alignment_gate>\n\n/u, "")
      .replace(/\nClaim-scope \/ predicate-alignment check:[^\n]*\n/u, "")
      .replace('version="20.5.24" revisionDate="2026-09-12"', 'version="20.5.22" revisionDate="2026-09-08"')
      .replace(
        "Evidence-Depth, Interview-Evidence and Information-Gain Integrity, Longitudinal-Evidence Preservation, Phenotype–Etiology Separation, Outcome-Directed Strategy-Switching",
        "Evidence-Depth, Interview-Evidence and Information-Gain Integrity, Outcome-Directed Strategy-Switching",
      )
      .replace(/<revision version="20\.5\.24" priority="Critical">[\s\S]*?<\/revision>\n/u, "")
      .replace(
        "Prevent causal explanations and hypothesis ranking from ignoring the direction of the strongest observations, selective triggers, longitudinal constraints, and negative/control cases.",
        "Prevent causal explanations and hypothesis ranking from ignoring the direction of the strongest observations, selective triggers, and negative/control cases.",
      )
      .replace(/<high_information_qualifier_check priority="Critical">[\s\S]*?<\/high_information_qualifier_check>\n\n/u, "")
      .replace(/<phenotype_etiology_firewall priority="Critical">[\s\S]*?<\/phenotype_etiology_firewall>\n\n/u, "")
      .replace(`\n${LONGITUDINAL_POINT_CHECK}\n\n`, "")
      .replace(`\n${LONGITUDINAL_UPDATE_RULE}\n`, "");
    expect(sha256(priorLongitudinalUniversal)).toBe(
      "dd8cba1df28c40cc76ac4dbb2de1fedc1aa99c861ef3e2bd2ff9e3dd7cc2a3bb",
    );

    const priorInterviewUniversal = priorLongitudinalUniversal
      .replace('version="20.5.22" revisionDate="2026-09-08"', 'version="20.5.21" revisionDate="2026-09-08"')
      .replace(
        "Evidence-Depth, Interview-Evidence and Information-Gain Integrity, Outcome-Directed Strategy-Switching, and Whole-Argument-Reconstruction Gates",
        "Evidence-Depth, Outcome-Directed Strategy-Switching, and Whole-Argument-Reconstruction Gates",
      )
      .replace(/<revision version="20\.5\.22" priority="Critical">[\s\S]*?<\/revision>\n/u, "")
      .replace(/<interview_evidence_information_gain_gate priority="Critical">[\s\S]*?<\/interview_evidence_information_gain_gate>\n\n/u, "")
      .replace(`${INTERVIEW_POINT_CHECK}\n\n`, "")
      .replace(CURRENT_REASONING_SELECTION_ELEMENT, REASONING_SELECTION_ELEMENT);
    expect(sha256(priorInterviewUniversal)).toBe(
      "27ecae1e494b70f50f7f27fefb588525b0df3bebe0dd4a0483ce9dc9f9511907",
    );

    const priorUniversal = priorInterviewUniversal
      .replace('version="20.5.21" revisionDate="2026-09-08"', 'version="20.5.20" revisionDate="2026-09-08"')
      .replace(
        "Evidence-Discrimination, Comparison-Set and Estimand Integrity, Ranking-Resolution, Evidence-Depth, Outcome-Directed Strategy-Switching, and Whole-Argument-Reconstruction Gates",
        "Evidence-Discrimination, Outcome-Directed Strategy-Switching, and Whole-Argument-Reconstruction Gates",
      )
      .replace(/<revision version="20\.5\.21" priority="Critical">[\s\S]*?<\/revision>\n/u, "")
      .replace(/<comparison_integrity_gate priority="Critical">[\s\S]*?<\/comparison_integrity_gate>\n\n/u, "");
    expect(sha256(priorUniversal)).toBe(
      "c1d7e2dac2d90fd402228e3c94aa4fa2ce3bdb5735bda88f1af8eecc52777ce1",
    );

    const recovered = priorUniversal
      .replace('version="20.5.20" revisionDate="2026-09-08"', 'version="20.5.19" revisionDate="2026-09-07"')
      .replace(`${REVISION_ELEMENT}\n`, "")
      .replace(`\n${REASONING_SELECTION_ELEMENT}\n`, "");
    expect(sha256(recovered)).toBe(
      "d488f61f76b6239c9dcd0dbed5d2c31634002119fd1dd2748ac109aaa345251a",
    );
  });

  it("adds the exact compact Project and execution-role applications", async () => {
    const [project, agents] = await Promise.all([
      readFile(new URL("project/PROJECT_INSTRUCTIONS.md", ROOT), "utf8"),
      readFile(new URL("AGENTS.md", ROOT), "utf8"),
    ]);

    expect(sha256(PROJECT_APPLICATION)).toBe(
      "d5a4b02bc53fda30bbb586d2ec34233f19bb981d38427f6311f453b84209ba5a",
    );
    expect(project).toContain(`\n${CURRENT_PROJECT_APPLICATION}## 1. Run before HRP/research`);
    expect(Buffer.byteLength(project, "utf8")).toBe(8008);
    expect(Array.from(project)).toHaveLength(7996);
    expect(project.split(/\s+/u).filter(Boolean)).toHaveLength(922);
    expect(sha256(project)).toBe(
      "826c58e4b88c46b91e561287251114f24627fc0e71f35619bb45c47b4764b7d9",
    );
    // 2026-09-29: HRP 20.6.6 shortens the first pass from ~6 videos or ~4 rounds; nothing else changed.
    expect(sha256(project.replace(
      "~3 fully audited videos or ~2 rounds",
      "~6 fully audited videos or ~4 rounds",
    ))).toBe(
      "bfef8409e5ac27191988a2396e20331cd2a147a4ac2da7a22d443bff9f9e53aa",
    );
    // 2026-09-27: HRP 20.6.3 aligns the router with the first-pass rule of HRP 20.6.1.
    const priorFirstPassRule = project.replace(
      "Only terminal nonretryable boundaries permit bounded non-ranking output.",
      "A valid ≥8-candidate/≥6-program ledger blocks below 8 fully audited videos/6 programs. Only terminal nonretryable boundaries permit bounded non-ranking output.",
    ).replace(
      "A first pass stops at saturation, ~3 fully audited videos or ~2 rounds, and ends with open leads. Deep research continues while `further_expansion_likely_to_improve_answer` would be `yes`; a complete answer reports only `no` or `blocked` with a reason.",
      "Continue executable work if `further_expansion_likely_to_improve_answer` would be `yes`. A final answer may report only `no` or `blocked` with a reason.",
    );
    expect(sha256(priorFirstPassRule)).toBe(
      "ff137be40f46bf93eb8bcdb6c8f939d7a059b48805064e4af495693e074f6c46",
    );
    // 2026-09-27: the Gemini scout is the primary discovery route; the survey is the fallback.
    const priorScoutRule = priorFirstPassRule.replace(
      "discover with `scout_gemini_youtube_candidates` (`survey_youtube_community` is the fallback);",
      "use `survey_youtube_community`;",
    ).replace(
      "Screen every scout lead against its validated frontier; summaries are not evidence.",
      "Broad treatment/avoid-surgery requires `scout_gemini_youtube_candidates` and its validated frontier; screen every lead. Summaries are not evidence.",
    );
    expect(sha256(priorScoutRule)).toBe(
      "7aa4e0b9602609f11ef7a9911f6c41c719e625a8b8fb844e28e623ba47b56e49",
    );
    // 2026-09-27: discovery widens until finalize_research accepts (a capped first pass or saturation).
    const priorWidenRule = priorScoutRule.replace(
      "widen until `finalize_research` accepts.",
      "widen while expected information gain is positive.",
    );
    expect(priorWidenRule).not.toBe(project);
    expect(sha256(priorWidenRule)).toBe(
      "33d85f488493e6ef75259b24bf92329286ee2b09a33089170fb7be65d5ba06fe",
    );
    // 2026-09-26: the synthesis gate points to finalize_research.
    const priorFinalizeRule = priorWidenRule.replace(
      "No final verdict while work is incomplete; first call `finalize_research` with every `research_receipt`: `not_ready`=do its steps; `ready_with_limits`=state them.",
      "Do not emit a final verdict while work is incomplete. Do not emit the full-HRP opening until every required receipt has passed.",
    );
    expect(priorFinalizeRule).not.toBe(project);
    // 2026-09-26: connectors without a transcript tool label creator claims unverified.
    const priorTranscriptRule = priorFinalizeRule.replace(
      "record `transcript_tool_unavailable`, label creator claims unverified, and never call an undeclared tool.",
      "record `transcript_tool_unavailable`, withhold creator claims/watchlist, and never call an undeclared tool.",
    );
    expect(priorTranscriptRule).not.toBe(priorFinalizeRule);
    expect(sha256(priorTranscriptRule.replace(CURRENT_PROJECT_APPLICATION, PROJECT_APPLICATION))).toBe(
      "0a6085528b6f4412198d0e9a3b225a1069a40e8f494b47cbd652b69fb07a4ca8",
    );

    expect(sha256(AGENTS_APPLICATION)).toBe(
      "a2b9daec82e1d2db9b889ce625814b47951ebbe426362410cb341ba4517ed094",
    );
    expect(agents).toContain(`\n${AGENTS_APPLICATION}## Chat-to-Work authority gate`);
  });

  it("keeps the canonical HRP and Forum module byte-identical", async () => {
    const [hrp, forum] = await Promise.all([
      readFile(new URL("protocols/HRP_Full.xml", ROOT)),
      readFile(new URL("project/FORUM_SIGNAL_MODULE.md", ROOT)),
    ]);

    const { hrp: lab } = JSON.parse(await readFile(
      new URL("tests/fixtures/protocol-edits/2026-10-11-lab-preparation.json", ROOT), "utf8",
    )) as { hrp: { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> } };
    const hrp20616 = await undoReadDepth(hrp.toString("utf8"), "hrp");
    expect(sha256(hrp20616)).toBe(lab.to.sha256);
    const hrp20615 = [...lab.edits].reverse().reduce((text, [before, after]) => {
      expect(text.split(after), after.slice(0, 80)).toHaveLength(2);
      return text.replace(after, before);
    }, hrp20616);
    expect(sha256(hrp20615)).toBe(lab.from.sha256);
    const { hrp: search } = JSON.parse(await readFile(
      new URL("tests/fixtures/protocol-edits/2026-10-10-full-text-search.json", ROOT), "utf8",
    )) as { hrp: { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> } };
    expect(sha256(hrp20615)).toBe(search.to.sha256);
    const prior = [...search.edits].reverse().reduce((text, [before, after]) => {
      expect(text.split(after), after.slice(0, 80)).toHaveLength(2);
      return text.replace(after, before);
    }, hrp20615);
    expect(sha256(prior)).toBe(search.from.sha256);
    expect(sha256(prior)).toBe(
      "c5f544d0ad666970f122ecd14dbbca25befd2b53c7f2078275fdb3026bab70f1",
    );
    expect(sha256(forum)).toBe(
      "a744b82edde9c9c26e07f535a236d98deec5e5da4541ef285392d7b54b06825d",
    );
  });
});

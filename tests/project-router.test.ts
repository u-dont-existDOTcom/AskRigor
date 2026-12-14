import { readFile, readdir } from "node:fs/promises";

import { describe, expect, it } from "vitest";

const rootFile = (path: string) => new URL(`../${path}`, import.meta.url);

async function projectFile(path: string): Promise<string> {
  try {
    return await readFile(rootFile(`project/${path}`), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw error;
  }
}

describe("AskRigor ChatGPT Project router", () => {
  it("ships the exact copy-ready Project package alongside governance metadata", async () => {
    let files: string[] = [];
    try {
      files = await readdir(rootFile("project"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }

    const repositoryControlFiles = new Set([
      "AGENTS.md",
      "DEVELOPMENT_INHERITANCE.md",
      "GPT_WORKER_RULES.md",
      "CODEX-CURRENT-STATE.md",
      "CUSTOM_GPT_ACTION_MODULE.md",
      "CUSTOM_GPT_CONTROLLED_INSTRUCTIONS.md"
    ]);
    expect(files.filter((file) => !repositoryControlFiles.has(file)).sort()).toEqual([
      "FORUM_SIGNAL_MODULE.md",
      "LESSON_CAPTURE_MODULE.md",
      "PROJECT_INSTRUCTIONS.md",
      "README.md"
    ]);
    expect(files.filter((file) => repositoryControlFiles.has(file)).sort()).toEqual([
      "AGENTS.md",
      "CODEX-CURRENT-STATE.md",
      "CUSTOM_GPT_ACTION_MODULE.md",
      "CUSTOM_GPT_CONTROLLED_INSTRUCTIONS.md",
      "DEVELOPMENT_INHERITANCE.md",
      "GPT_WORKER_RULES.md"
    ]);

    const readme = await projectFile("README.md");
    expect(readme).toContain(
      "`AGENTS.md`, `CODEX-CURRENT-STATE.md`, `DEVELOPMENT_INHERITANCE.md` and `GPT_WORKER_RULES.md` are for repository maintenance only. Leave them out of both installations."
    );
    expect(readme).toContain(
      "`CUSTOM_GPT_ACTION_MODULE.md` is retained for historical/technical MCP projection context"
    );
    expect(readme).toContain(
      "`CUSTOM_GPT_CONTROLLED_INSTRUCTIONS.md` is the dedicated Custom GPT generator source"
    );
  });

  it("uses a compact pre-HRP router with an irreversible sensitive trigger", async () => {
    const instructions = await projectFile("PROJECT_INSTRUCTIONS.md");
    const words = instructions.split(/\s+/).filter(Boolean);

    expect(words.length).toBeGreaterThan(100);
    expect(words.length).toBeLessThan(930);
    expect(Array.from(instructions).length).toBeLessThanOrEqual(8000);
    expect(instructions).not.toMatch(/<\/?(?:Protocol|Purpose|Research)/);
    expect(instructions).toContain(`### Reasoning, interview, and longitudinal evidence

Use Universal reasoning_selection; protocols/modules control. Define the exact claim, population, exposure/intervention, comparator, outcome, and horizon. Distinguish mechanism, association, treatment effect, and personal applicability. Preserve exact contexts and endpoints; selected reports prove neither incidence nor causality.

Apply Universal/HRP interview and longitudinal gates to histories, surveys, follow-ups, extraction, and dialogue. Before an individual-case differential, extract the 3–7 strongest longitudinal constraints and test every leading hypothesis against them. Keep phenotype/morphology separate from etiology. A later message that only highlights existing facts is a weighting or representation correction, not new evidence. Probe recurrence scope, exceptions, conditions, timing, and contrasts before anecdotes; require valid frequency sampling and information gain for optional questions. Retrieve owner methodology, use human controls, and version pre-collection defects without altering frozen methods/data.

Development-fitted evidence is not confirmation; missing access is neither negative evidence nor completion. Separate adequacy planes. This grants no new execution, spending, publication, or release permission.`);
    expect(instructions).toContain("Run before HRP/research");
    for (const trigger of [
      "firsthand experience",
      "implementation differences",
      "treatment tolerability",
      "real-world outcomes",
      "adherence",
      "harms",
      "discontinuation",
      "patient decision-making"
    ]) {
      expect(instructions).toContain(trigger);
    }
    expect(instructions).toContain("If uncertain, require it");
    expect(instructions).toContain("REQUIRED cannot become NOT REQUIRED");
    for (const explicitRequiredExample of [
      "treatment alternatives",
      "avoiding replacement",
      "avoiding joint replacement",
      "avoiding surgery",
    ]) {
      expect(instructions).toContain(explicitRequiredExample);
    }
    for (const implicitDecisionBoundary of [
      "personal or practical treatment decision",
      "good idea for me",
      "now versus wait or delay",
      "even if alternatives are unstated",
      "population-level",
      "A request to exclude forums limits execution, not applicability",
      "simple definition or terminology",
      "pure chemistry or mechanism with no real-world outcome or safety claim",
      "emergency triage before stabilization",
      "no meaningful user-experience corpus",
      "Omitted alternatives are not a nontrigger",
    ]) {
      expect(instructions).toContain(implicitDecisionBoundary);
    }
    expect(instructions).toContain(
      "`HRP-complete` requires per-program formal retrieval and passed receipts."
    );
    expect(instructions).toContain("No final verdict while work is incomplete; first call `finalize_research` with every `research_receipt`");
    expect(instructions).toContain("or `incomplete` directional/bidirectional field");
    expect(instructions).toContain("`youtube_synthesis_lock: pass`");
    expect(instructions).toContain("selected discussion audits' `synthesis_lock: pass`");
    expect(instructions).toContain("Review usable records from partial corpora and label them partial");
    expect(instructions).toContain("not evidence eligibility");
    expect(instructions).toContain("If `get_youtube_transcript` is unavailable");
    expect(instructions).toContain("`transcript_tool_unavailable`");
    expect(instructions).toContain("never call an undeclared tool");
  });

  it("permanently blocks the exact hip/RCT early-synthesis failure", async () => {
    const instructions = await projectFile("PROJECT_INSTRUCTIONS.md");

    expect(instructions).toContain(
      "@AskRigor best way to fix an old hip that barely works and hurts"
    );
    expect(instructions).toContain("Finding an excellent RCT does not satisfy or deselect FORUM_SIGNAL");
    expect(instructions).toContain("`survey_youtube_community`");
    expect(instructions).toContain("`audit_youtube_video_community`");
    expect(instructions).toContain("No final verdict while work is incomplete");
    expect(instructions).toContain("`ready_with_limits`=state them.");
    expect(instructions).toContain("synthesis_lock: pass");
  });

  it("automatically continues adaptive YouTube work while information gain remains positive", async () => {
    const instructions = await projectFile("PROJECT_INSTRUCTIONS.md");

    expect(instructions).toContain("up to three materially different candidates per batch");
    expect(instructions).toContain("`continuation_recommended: true`");
    expect(instructions).toContain(
      "That field is authoritative for immediate automatic resubmission"
    );
    expect(instructions).toContain(
      "false tokens are deferred recovery state"
    );
    expect(instructions).toContain("widen until `finalize_research` accepts");
    expect(instructions).toContain("needs no ceremonial user approval");
    expect(instructions).toContain(
      "A first pass stops at saturation, ~3 fully audited videos or ~2 rounds, and ends with open leads."
    );
    expect(instructions).toContain(
      "Deep research continues while `further_expansion_likely_to_improve_answer` would be `yes`"
    );
    expect(instructions).toContain("a complete answer reports only `no` or `blocked` with a reason.");
    expect(instructions).not.toContain("≥8-candidate");
  });

  it("blocks broad treatment synthesis until selection breadth and per-video depth both pass", async () => {
    const [instructions, module] = await Promise.all([
      projectFile("PROJECT_INSTRUCTIONS.md"),
      projectFile("FORUM_SIGNAL_MODULE.md")
    ]);

    for (const required of [
      "inventory materially distinct treatment classes",
      "Do not pool “exercise,” PT, diet, injections, or conservative care",
      "two or three videos cannot establish coverage",
      "never caller labels",
      "opaque Action handle",
      "never combine skipped/restarted counts",
      "all three treatment locks",
      "`assess_treatment_landscape_coverage`",
      "`assessor_tool_unavailable`",
      "Videos actually audited"
    ]) {
      expect(instructions).toContain(required);
    }
    for (const required of [
      "treatment-space inventory",
      "per discovery batch",
      "Stop discovery at saturation, not at a count",
      "Two or three videos cannot establish broad coverage",
      "ten renamed or redundant videos cannot repair",
      "assess_treatment_landscape_coverage",
      "selection_coverage_lock",
      "per_video_depth_lock",
      "treatment_classes_with_no_selected_video",
      "treatment_classes_with_no_formal_evidence_follow_up",
      "program_fingerprints_with_no_formal_evidence_follow_up",
      "unresolved_new_program_hypotheses_from_all_discovery_batches",
      "uncovered_material_treatment_classes",
      "eventual_standard_treatment_search",
      "bounded non-ranking answer",
      "Videos actually audited",
      "program not described"
    ]) {
      expect(module).toContain(required);
    }
    expect(module).toContain("caller corpus-size/scope labels cannot deactivate");
    expect(module).toContain("contiguous chain from the first page through exhaustion");
    expect(module).toContain("Reject caller-editable provider cursors");
  });

  it("defines a directional, bidirectional Forum Signal receipt for HRP synthesis", async () => {
    const module = await projectFile("FORUM_SIGNAL_MODULE.md");

    for (const direction of ["benefit", "no_effect", "harm", "discontinuation"]) {
      expect(module).toContain(`${direction}: complete | no_material_reports | incomplete`);
    }
    expect(module).toContain(
      "community_to_formal: complete | no_material_transferable_hypotheses | incomplete"
    );
    expect(module).toContain(
      "formal_to_community: complete | no_material_discriminators | incomplete"
    );
    expect(module).toContain("youtube_synthesis_lock: pass | block");
    expect(module).toContain("confidence_effect: <explicit text>");
    expect(module.toLowerCase()).toContain("query-bounded comment search is discovery-only");
    expect(module).toContain("person × treatment episode");
    expect(module).toContain("This receipt is an input to HRP synthesis, not a treatment verdict");
    expect(module).toContain("Partial corpus coverage never makes the retrieved records ineligible");
    expect(module).toContain("partial_corpora_reviewed: yes | not_applicable");
    expect(module).toContain("If `get_youtube_transcript` is unavailable");
    expect(module).toContain("`transcript_tool_unavailable`");
    expect(module).toContain("never call an undeclared tool");
  });

  it("defines intervention-level independent evidence weighting without formal-evidence erasure", async () => {
    const module = await projectFile("FORUM_SIGNAL_MODULE.md");

    for (const field of [
      "intervention_signal:",
      "reported_outcome:",
      "diagnosis_alignment: confirmed | likely | uncertain | mismatched",
      "community_signal: promising | mixed | weak | concerning | indeterminate",
      "formal_relationship: corroborated | contradicted | support_not_located | outcome_mismatch",
      "risk_cost_reversibility:",
      "opportunity_cost: low | moderate | high | uncertain",
      "actionability: reasonable_time_bounded_trial | clinician_supervised_trial | insufficient_basis | avoid",
      "measurement_and_stop_rules:"
    ]) {
      expect(module).toContain(field);
    }
    expect(module).toContain(
      "`support_not_located` is an evidence gap, not evidence that the reports are false"
    );
    expect(module).toContain(
      "Formal contradiction requires materially aligned population, intervention, comparator, outcome, and timeframe"
    );
    expect(module).toContain("structural reversal, permanent cure, or causality");
    expect(module).toContain("Translate “cured” into the specific evidenced outcome");
    expect(module).toContain("must not delay urgent diagnosis or time-sensitive effective care");
  });

  it("requires deep-enough YouTube acquisition, clickable video receipts, and adaptive saturation", async () => {
    const module = await projectFile("FORUM_SIGNAL_MODULE.md");

    for (const required of [
      "`survey_youtube_community`",
      "`audit_youtube_video_community`",
      "provider_reported_comments",
      "top_level_comments_retrieved_cumulative",
      "replies_retrieved_cumulative",
      "records_retrieved_cumulative",
      "records_returned_for_analysis",
      "Videos worth watching",
      "canonical title link",
      "decision usefulness, novelty, and exact match",
      "failure, harm, discontinuation",
      "two consecutive wider expansions",
      "one creator or discussion pool",
      "elapsed time is not evidence saturation",
      "further_expansion_likely_to_improve_answer: yes | no | blocked",
      "continue until the first pass stops; what remains then becomes the open leads of a provisional answer",
      "a complete answer may contain only `no` or `blocked`",
      "Normal Project chat is the primary YouTube pagination workflow",
      "Deep Research does not make YouTube pagination faster"
    ]) {
      expect(module.toLowerCase()).toContain(required.toLowerCase());
    }
    expect(module).toContain("at least 300");
    expect(module).toContain("fewer than 300");
    expect(module).toContain("`insufficient_depth`");
    expect(module).toContain("`retrieved` does not mean persisted or user-downloadable");
  });

  it("emits the expansion report and lawful deeper-literature handoff", async () => {
    const module = await projectFile("FORUM_SIGNAL_MODULE.md");

    for (const field of [
      "youtube_expansion_report:",
      "deeper_expansion_performed: yes | no",
      "deeper_calls:",
      "wider_expansion_performed: yes | no",
      "wider_searches:",
      "material_new_information:",
      "stopping_reason:",
      "deeper_literature_handoff:",
      "unresolved_claims:",
      "population_intervention_outcomes:",
      "synonyms_and_searches_run:",
      "papers_and_identifiers_inspected:",
      "missing_evidence:"
    ]) {
      expect(module).toContain(field);
    }
    expect(module).not.toMatch(/sci[- ]?(?:bot|hub)/i);
  });

  it("makes formal non-erasure universal without leaking a held-out answer", async () => {
    const module = await projectFile("FORUM_SIGNAL_MODULE.md");

    expect(module).toContain("`support_not_located` is an evidence gap");
    expect(module).toContain("cannot alone downgrade the observed community signal");
    expect(module).toContain("steelman without inflation");
    expect(module).toContain("A reasonable trial needs baseline measurement");
    expect(module).not.toContain("gelatin, keto, or swimming");
  });

  it("explains the one-time manual Project installation boundary", async () => {
    const readme = await projectFile("README.md");

    expect(readme).toContain("ChatGPT Project instructions");
    expect(readme).toContain("PROJECT_INSTRUCTIONS.md");
    expect(readme).toContain("FORUM_SIGNAL_MODULE.md");
    expect(readme).toContain("does not update an existing ChatGPT Project automatically");
    expect(readme).toContain("refresh the AskRigor developer-mode connection");
    expect(readme).toContain("survey_youtube_community");
    expect(readme).toContain("audit_youtube_video_community");
    expect(readme).toMatch(/start a new chat/i);
  });

  it("distinguishes the MCP Project package from the Custom GPT Action and existing chats", async () => {
    const readme = await projectFile("README.md");

    expect(readme).toContain("## ChatGPT Project with MCP");
    expect(readme).toContain("This MCP Project package is the read-only research integration.");
    expect(readme).toContain("The lesson submission Action is not an MCP tool");
    expect(readme).toContain("## Custom GPT with research and lesson Actions");
    expect(readme).toContain("`../docs/custom-gpt-instructions.md`");
    expect(readme).toContain("keep Knowledge empty");
    expect(readme).toContain("Action authentication and import are separate from the MCP Project connection.");
    expect(readme).toContain("Existing chats do not acquire the new standing-consent behavior");
    expect(readme).toContain("consent from an old chat never carries into a new one");
  });

  it("routes validated criticism to a separate lesson module without mixing it into HRP", async () => {
    const instructions = await projectFile("PROJECT_INSTRUCTIONS.md");
    const lessonHook = instructions.indexOf("## 5. Lesson capture hook");

    expect(lessonHook).toBeGreaterThan(-1);
    expect(instructions.slice(lessonHook)).toContain(
      "Read `LESSON_CAPTURE_MODULE.md` completely",
    );
    expect(instructions.slice(lessonHook)).toContain(
      "only after AskRigor rechecks and validates the user's concrete criticism"
    );
    expect(instructions.slice(lessonHook)).toContain(
      "Follow it for lesson handling; it does not change the HRP ledger."
    );
    expect(instructions.slice(0, lessonHook)).not.toContain("LESSON_CAPTURE_MODULE.md");
    expect(instructions).not.toContain("Submit this anonymized lesson to improve AskRigor?");
    expect(instructions.split(/\s+/).filter(Boolean).length).toBeLessThan(930);
  });
});

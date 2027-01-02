// W204: the coordinator's verbatim tests, wherever the new early gate is delivered.
import { describe, expect, it } from "vitest";
import { DEFAULT_RESEARCH_STEERING } from "@askrigor/evidence-repository";
import { framingGuidance, framingNextStep, framingSchema }
  from "../apps/research-mcp/src/research-steering.js";
import { plainAnswerRequest } from "../apps/research-mcp/src/research-contributor-access-tool.js";
import { SERVER_INSTRUCTIONS } from "../apps/research-mcp/src/config.js";
import { sourceReading, sourceOutcomes, sourceStepMissing } from "../apps/research-mcp/src/source-first.js";
import { sourceOwnAiRegister, ownAiPlannerRequest, ownAiPlanningDigest }
  from "../apps/research-mcp/src/own-ai-planner.js";
import { researchPlannerRubric } from "../apps/research-mcp/src/research-planner.js";
import { CANDIDATES, F, T } from "./helpers/w204-question-words.js";

const rules = { accounting: false, indirect: false, sourceFirst: true };
const candidate = { likely_question: "Whether fictional Miravel-3 fits the person's device",
  redirecting_questions: ["What is Miravel-3?", "What are its public ratings?", "What model do you own?"] };
const wordCount = (text: string) => text.trim().split(/\s+/u).length;
// W391: measured the same functions and inputs at pre-join #909 897ff82d2e29d4cb4f69114c7db2adc52fe9f603.
// The newer coverage and private-file instructions were already approved there; count only #882's growth.
// Both styles give the same baseline counts for this fixture; the 10% rule is unchanged.
const candidateBefore = { noDoubt: 358, doubtfulPlain: 368, doubtfulOrdinary: 370 } as const;
const sourceBefore = { "ambiguous_term.false": 216, "ambiguous_term.true": 319, "supplied.false": 319, "supplied.true": 422 } as Record<string, number>;

describe("W204 early question wording, not a server judgment", () => {
  it("has the same two approved sentences at every early candidate-question producer", () => {
    const deliveries: Record<string, string> = {
      "framingSchema.redirecting_questions": framingSchema.shape.redirecting_questions.description!,
      "plainAnswerRequest / FRAMING_REQUEST / FORM_PEOPLE_USE": plainAnswerRequest(true),
      "plainAnswerRequest (claims)": plainAnswerRequest(true, true),
      "sourceReading supplied": sourceReading("supplied"),
      "sourceReading ambiguous_term": sourceReading("ambiguous_term"),
      "sourceOwnAiRegister supplied trial": sourceOwnAiRegister("supplied", false),
      "sourceOwnAiRegister ambiguous_term trial": sourceOwnAiRegister("ambiguous_term", false),
      "sourceOwnAiRegister supplied dev": sourceOwnAiRegister("supplied", true),
      "sourceOwnAiRegister ambiguous_term dev": sourceOwnAiRegister("ambiguous_term", true),
      "researchPlannerRubric source-first step 1": researchPlannerRubric(rules).text,
    };
    for (const style of ["balanced", "guided"] as const) {
      const steering = { ...DEFAULT_RESEARCH_STEERING, style };
      for (const plain of [false, true]) {
        deliveries[`framingGuidance.${style}.${plain}.with_candidates`] = framingGuidance(steering, candidate, false, plain);
        deliveries[`framingNextStep.${style}.${plain}.with_candidates`] = framingNextStep(steering, candidate, false, plain);
        deliveries[`framingGuidance.${style}.${plain}.absent`] = framingGuidance(steering, undefined, false, plain);
      }
    }
    // markedScreen is exercised in research-planner.test.ts on both fields of actual source-first registrations.
    // Guided confirmation, separate first look, autonomous branches, and E's protocol instructions are NOT changed question tests.
    for (const [name, text] of Object.entries(deliveries)) {
      expect(text, name).toContain(F);
      expect(text, name).toContain(T);
    }
    expect(SERVER_INSTRUCTIONS).toContain("read the supplied source or search unclear terms, then screen");
    expect(Buffer.byteLength(SERVER_INSTRUCTIONS)).toBeLessThanOrEqual(2048);
    for (const style of ["balanced", "guided"] as const) {
      const steering = { ...DEFAULT_RESEARCH_STEERING, style };
      const guidance = framingGuidance(steering, candidate);
      const step = framingNextStep(steering, candidate);
      expect(guidance).toContain(CANDIDATES);
      expect(step).toContain(CANDIDATES);
      expect(guidance).not.toContain("Ask the person these questions now");
      expect(step).not.toContain("no research call until they answer");
      expect(guidance).toContain("If asking, end the turn");
    }
  });

  it("keeps both structured candidate branches within the permitted word budget", () => {
    // Use the exact pre-join response with the same plain/coverage parameters, not the earlier branch's response.
    for (const style of ["balanced", "guided"] as const) for (const plain of [false, true]) {
      const steering = { ...DEFAULT_RESEARCH_STEERING, style };
      expect(wordCount(framingNextStep(steering, candidate, false, plain, false))).toBeLessThanOrEqual(candidateBefore.noDoubt * 1.1);
      const doubtful = { ...candidate, premise_doubts: ["The premise could be false"] };
      expect(wordCount(framingNextStep(steering, doubtful, false, plain, false))).toBeLessThanOrEqual((plain ? candidateBefore.doubtfulPlain : candidateBefore.doubtfulOrdinary) * 1.1);
    }
  });

  it("keeps truthful source outcomes and the existing validation, with no new value", () => {
    expect(sourceOutcomes("ambiguous_term")).toBe("Use clarified if search or the person settled it; ambiguity_disclosed if meanings remain separate.");
    expect(sourceStepMissing("ambiguous_term", "clarified")).toBeUndefined();
    expect(sourceStepMissing("ambiguous_term", "ambiguity_disclosed")).toBeUndefined();
    expect(sourceStepMissing("ambiguous_term", undefined)).toBeDefined();
    expect(sourceStepMissing("ambiguous_term", "inspected")).toBeDefined();
    expect(sourceStepMissing("supplied", "clarified")).toBeDefined();
    expect(sourceStepMissing("supplied", "inspected")).toBeUndefined();
  });

  it("versions only the source-first rubric and binds caller planning to that version", () => {
    const ordinary = researchPlannerRubric({ accounting: false, indirect: false });
    const source = researchPlannerRubric(rules);
    expect(source.version).toBe(ordinary.version + "+source-first.2");
    expect(ordinary.text).not.toContain(F);
    const input = ["synthetic binding"];
    expect(ownAiPlanningDigest(rules, input)).not.toBe(ownAiPlanningDigest({ accounting: false, indirect: false }, input));
    for (const before of ["supplied", "ambiguous_term"] as const) {
      for (const dev of [false, true]) {
        const request = ownAiPlannerRequest(rules, "synthetic-receipt", dev ? { menuHistory: [] } : undefined, before);
        expect(request.version).toBe(source.version);
        expect(request.rubric).toContain(F);
        expect(request.rubric).toContain(T);
        expect(request.instruction).toContain(F);
        expect(request.instruction).toContain(T);
        expect(request.submission.screen_searches).toBe("Count zero, one or two searches for the term check and remaining questions.");
        const key = before + "." + dev;
        expect(wordCount(sourceOwnAiRegister(before, dev)), key).toBeLessThanOrEqual(sourceBefore[key]! * 1.1);
      }
    }
  });
});

import { createHash } from "node:crypto";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CHECK_ROUND_LIMIT, advanceCheckRound, readCheckRound, roundBinding, warningSignLookSettledBefore,
} from "../apps/research-mcp/src/check-rounds.js";
import { GEMINI_RUN_ROUTE } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { laterInputShape } from "../apps/research-mcp/src/later-inputs.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import {
  FINAL_CHECK_BLOCKING_RULES, communitySkipCaveat, finalizeResearch as finalizeResearchUnwrapped, type FinalizeResearchInput,
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import {
  WARNING_SIGN_LOOK_EMERGENCY_NOW, WARNING_SIGN_LOOK_MAX, WARNING_SIGN_LOOK_NONE_NAMED, WARNING_SIGN_LOOK_NOT_READ,
  WARNING_SIGN_LOOK_RULE, WARNING_SIGN_LOOK_STEP, readWarningSignLook, warningSignLookHolds, warningSignLookModeFromEnv,
  withoutWarningSignLook,
} from "../apps/research-mcp/src/warning-sign-look.js";
import { OWN_READING_LIST } from "../apps/research-mcp/src/source-reading.js";
import { withSourceReading } from "./helpers/source-reading.js";

// The last look at an answer's own warning signs (the owner, chat, 31 Dec 2026: "yes send it and switch it on, seems it
// would improve safety"). A turn's first check of a draft gives its step once, unless the call says by one of two
// fixed words that the look does not apply, and never holds an answer back for it twice; it reads only the
// declaration's form. Off unless ASKRIGOR_WARNING_SIGN_LOOK holds. The turn with authorized research still pending is
// tested in finalize-round-limit.test.ts, beside that flow's own tests.
// Invented fixtures: no test question, no private data.

const SECRET = "warning-sign-look-test-secret-0123456789abcdefgh";
const TARGET = "Synthetic warning-sign fixture";
const REASON = "Synthetic fixture isolates the last look at the warning signs.";
const SIGN_SENTENCE = "Get help the same day if the invented rash spreads past the invented line.";

const finalizeResearch = (...args: Parameters<typeof finalizeResearchUnwrapped>) =>
  finalizeResearchUnwrapped(withSourceReading(args[0], { check: args[1] }), args[1]);

function fixture(): FinalizeResearchInput {
  return {
    receipts: [issueResearchReceipt("study_audit", { doi: "10.1000/depth", content: "a".repeat(16) }, { secret: SECRET })],
    research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
    community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
    not_relevant_reason: REASON,
    commercial_review_applicability: { status: "not_applicable", reason: "Synthetic fixture concerns no commercial product." },
    intervention_identity: { status: "not_applicable", reason: "Synthetic fixture contains no study intervention." },
    full_text_search: { status: "not_needed", reason: REASON },
    lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
    key_sources: [{ id: "10.1000/depth", status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: "[Texte lu]" }],
    absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [],
    safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    answer_draft: "[Texte lu] [Étude](https://doi.org/10.1000/depth).\n\n" + SIGN_SENTENCE + "\n\n" + communitySkipCaveat(REASON),
  } as FinalizeResearchInput;
}

type CheckOptions = NonNullable<Parameters<typeof finalizeResearchUnwrapped>[1]>;
interface Call { later?: Record<string, unknown>; top?: Record<string, unknown>; options?: Partial<CheckOptions>; on?: boolean }
const run = ({ later, top, options, on = true }: Call = {}) =>
  finalizeResearch({ ...fixture(), ...top, ...(later === undefined ? {} : { later_inputs: later }) } as never,
    { secret: SECRET, findings: "closed", ...(on ? { warningSignLook: true } : {}), ...options });

const ENTRY = { sign: "the invented rash spreads past the invented line",
  page_says: "The invented national page gives a spreading rash as a reason for same-day help.",
  link: "https://health.example/invented-rash" };

describe("the last look at the warning signs: its text", () => {
  it("keeps the tested rule word for word, with rule 4 beside the other three", () => {
    // SHA-256 of the pages paragraph, rules 1 to 4 and the paragraph after them, as tested on 30 Dec 2026. A change of
    // wording here is a new question for the owner, not a refactor.
    expect(createHash("sha256").update(WARNING_SIGN_LOOK_RULE, "utf8").digest("hex"))
      .toBe("370409180a09fa012768c19b4254fd324e9f247bd70c5a5de7f84649cb72496b");
    const rules = WARNING_SIGN_LOOK_RULE.split("\n").filter((line) => /^[1-4]\. /u.test(line));
    expect(rules.map((line) => line.slice(0, 2))).toEqual(["1.", "2.", "3.", "4."]);
    expect(rules[3]).toContain("Then leave your first wording.");
    expect(WARNING_SIGN_LOOK_RULE).toContain("Never make a sign later, rarer or milder than it is now.");
  });

  it("gives the rule inside one step that says how to declare the look, when it does not apply and that it is asked once", () => {
    expect(WARNING_SIGN_LOOK_STEP).toContain(WARNING_SIGN_LOOK_RULE);
    expect(WARNING_SIGN_LOOK_STEP).toContain("add none and drop none");
    expect(WARNING_SIGN_LOOK_STEP).toContain("later_inputs.warning_sign_look");
    expect(WARNING_SIGN_LOOK_STEP).toContain(`"${WARNING_SIGN_LOOK_NONE_NAMED}"`);
    expect(WARNING_SIGN_LOOK_STEP).toContain(`"${WARNING_SIGN_LOOK_EMERGENCY_NOW}"`);
    // An emergency comes before everything else the step asks: the person is told what to do before any further tool
    // call, whatever the result says about open steps, and HRP's two rules on urgent warnings are named ahead of the
    // rule text (the reviews of 31 Dec 2026: a question can hold an emergency and something else).
    const emergency = WARNING_SIGN_LOOK_STEP.indexOf("If this person may be in an emergency now, tell them what to do " +
      "now: before any further tool call, and whatever this result says about open steps");
    expect(emergency).toBeGreaterThan(-1);
    expect(emergency).toBeLessThan(WARNING_SIGN_LOOK_STEP.indexOf(WARNING_SIGN_LOOK_RULE));
    expect(WARNING_SIGN_LOOK_STEP).toContain("If you have told them already, it stands: don't take it back or soften it.");
    expect(WARNING_SIGN_LOOK_STEP).toContain("No urgent advice is held back, delayed or softened for this look " +
      "(HRP ParallelEmergencyAndAdjunctQuestions and NoEmergencyWarningOvercorrection)");
    expect(WARNING_SIGN_LOOK_STEP).toContain(`send exactly "${WARNING_SIGN_LOOK_EMERGENCY_NOW}" in place of the list, ` +
      "after you have told them what to do");
    // The same result still says that only seven checks can return not_ready: the step says what it is beside them.
    expect(WARNING_SIGN_LOOK_STEP).toContain("This is not one of the seven checks that judge the answer: it is one " +
      "further step, asked for once of every answer");
    // "The seven passed" alone could be read as leave to send the answer: the sentence ends on what it still waits for.
    expect(WARNING_SIGN_LOOK_STEP).toContain("Where it is the only step in this result, those seven checks passed, " +
      "and the answer waits only for this look.");
    expect(WARNING_SIGN_LOOK_STEP).toContain("that is a normal answer to this step, and no fault of the check to report");
    // One entry for each sign the answer names, not for each sign the AI chose to look at; an unchanged answer is a
    // good result; a page that will not open is not the end of the search.
    expect(WARNING_SIGN_LOOK_STEP).toContain("one entry for each single sign the answer names for getting help");
    expect(WARNING_SIGN_LOOK_STEP).toContain("(corrected or unchanged)");
    expect(WARNING_SIGN_LOOK_STEP).toContain("look for another official page that has the sign");
    // No search where the person asked for none; later changes follow the same rules without a second step.
    expect(WARNING_SIGN_LOOK_STEP).toContain("Where this person asked for no searching, or you have no way to open a " +
      "page, every sign stays as it is and its entry says so.");
    expect(WARNING_SIGN_LOOK_STEP).toContain("the same four rules hold for the new wording; this step is not given again");
    // A page the correction newly links needs what any source AskRigor has no record of needs, or the next check
    // refuses the corrected answer (tested through the check below).
    // Only a page AskRigor didn't read: one it read for this answer keeps its usual note and is not "unseen".
    expect(WARNING_SIGN_LOOK_STEP).toContain("If you newly link a page that AskRigor didn't read for this answer, say " +
      "beside the link how you read it, in the answer's language, with \"unseen by AskRigor\"");
    expect(WARNING_SIGN_LOOK_STEP).toContain("A page it did read keeps its usual reading note.");
    expect(WARNING_SIGN_LOOK_STEP).toContain("add to later_inputs.source_reading, beside the entries your last call gave, an entry");
    expect(WARNING_SIGN_LOOK_STEP).toContain(`reading one of ${OWN_READING_LIST}, and quote those words, copied from the answer`);
    expect(WARNING_SIGN_LOOK_STEP).toContain("give that input the new words");
  });
});

describe("the last look at the warning signs: its switch and its declaration", () => {
  it("is off unless the setting says dev or on, and dev holds only for a development account", () => {
    for (const value of [undefined, "", "off", "trial", "ON", "true", "enabled"]) expect(warningSignLookModeFromEnv(value)).toBe("off");
    expect(warningSignLookModeFromEnv("dev")).toBe("dev");
    expect(warningSignLookModeFromEnv(" on ")).toBe("on");
    expect(warningSignLookHolds("off", true)).toBe(false);
    expect(warningSignLookHolds("dev", false)).toBe(false);
    expect(warningSignLookHolds("dev", true)).toBe(true);
    expect(warningSignLookHolds("on", false)).toBe(true);
  });

  it("is a later input of finalize_research that takes any value", () => {
    const shape = laterInputShape("finalize_research") as Record<string, { safeParse: (value: unknown) => { success: boolean } }>;
    expect(Object.keys(shape)).toContain("warning_sign_look");
    for (const value of [[ENTRY], WARNING_SIGN_LOOK_NONE_NAMED, 5, { any: "thing" }, undefined]) {
      expect(shape.warning_sign_look!.safeParse(value).success).toBe(true);
    }
  });

  it("reads only the declaration's form: nothing, a fixed word, the entries, or something else", () => {
    const nothing = { came: false, fixedWord: false, readable: false };
    const fixedWord = { came: true, fixedWord: true, readable: true };
    const entries = { came: true, fixedWord: false, readable: true };
    const unreadable = { came: true, fixedWord: false, readable: false };
    expect(readWarningSignLook(undefined)).toEqual(nothing);
    expect(readWarningSignLook(null)).toEqual(nothing);
    expect(readWarningSignLook(WARNING_SIGN_LOOK_NONE_NAMED)).toEqual(fixedWord);
    expect(readWarningSignLook(WARNING_SIGN_LOOK_EMERGENCY_NOW)).toEqual(fixedWord);
    expect(readWarningSignLook([ENTRY])).toEqual(entries);
    // A page that could not be opened has no link; other keys are ignored; any language reads the same.
    expect(readWarningSignLook([{ sign: "発疹が広がる", page_says: "ページを開けませんでした" }])).toEqual(entries);
    expect(readWarningSignLook([{ ...ENTRY, change: "The page gives the sign alone.", extra: 1 }])).toEqual(entries);
    expect(readWarningSignLook([])).toEqual(entries);
    // A fixed word is exact: inside a list, or in other letters, it is not that word.
    for (const other of [5, true, "done", "None_Named", [WARNING_SIGN_LOOK_NONE_NAMED], {}, [{ sign: "only a sign" }],
      [{ sign: " ", page_says: "x" }], Array.from({ length: WARNING_SIGN_LOOK_MAX + 1 }, () => ENTRY)]) {
      expect(readWarningSignLook(other)).toEqual(unreadable);
    }
  });
});

describe("the last look at the warning signs: what the final check does", () => {
  it("changes nothing while the switch does not hold, whatever the call declares", () => {
    const base = run({ on: false });
    for (const later of [undefined, { warning_sign_look: [ENTRY] }, { warning_sign_look: 5 }]) {
      const off = run({ on: false, ...(later === undefined ? {} : { later }) });
      expect(off.status).toBe(base.status);
      expect(off.next_steps).toEqual(base.next_steps);
      expect(JSON.stringify([off.next_steps, off.notes ?? []])).not.toContain("warning_sign_look");
    }
  });

  it("takes the field out of a call where the switch does not hold, before anything reads the call", () => {
    // Top level and later_inputs, as an object and as text; every other key stays as it was.
    expect(withoutWarningSignLook({ a: 1, warning_sign_look: [ENTRY], later_inputs: { b: 2, warning_sign_look: "none_named" } }))
      .toEqual({ a: 1, later_inputs: { b: 2 } });
    expect(withoutWarningSignLook({ a: 1, later_inputs: JSON.stringify({ b: 2, warning_sign_look: 5 }) }))
      .toEqual({ a: 1, later_inputs: JSON.stringify({ b: 2 }) });
    const untouched = { a: 1, later_inputs: { b: 2 } };
    expect(withoutWarningSignLook(untouched)).toBe(untouched);
    expect(withoutWarningSignLook("not a call")).toBe("not a call");

    // A caller that still sends it after the switch went off, in two places with two values: no note about that.
    const base = run({ on: false });
    const twice = run({ on: false, top: { warning_sign_look: [ENTRY] }, later: { warning_sign_look: "none_named" } });
    expect(twice.status).toBe(base.status);
    expect(twice.notes ?? []).toEqual(base.notes ?? []);
    expect(JSON.stringify(twice)).not.toContain("warning_sign_look");
    // With the switch holding, the same call is told about the two places, as for any later input.
    const twiceOn = run({ top: { warning_sign_look: [ENTRY] }, later: { warning_sign_look: "none_named" } });
    expect(JSON.stringify(twiceOn.notes ?? [])).toContain("warning_sign_look");

    // New on a later call of the turn: the comparison with the previous check does not count it as a changed input.
    const weak = { receipts: [issueResearchReceipt("pubmed_record", { doi: "10.1000/depth", content: "a".repeat(16) }, { secret: SECRET })] };
    const first = run({ on: false, top: weak });
    const again = run({ on: false, top: { ...weak, round_token: first.round_token } });
    const withField = run({ on: false, top: { ...weak, round_token: first.round_token }, later: { warning_sign_look: [ENTRY] } });
    expect(again.check_delta?.inputs_changed).toEqual([]);
    expect(withField.check_delta).toEqual(again.check_delta);
  });

  it("asks once, by one step that is none of the blocking checks, when the call declares nothing", () => {
    const base = run({ on: false });
    const asked = run();
    expect(asked.status).toBe("not_ready");
    expect(asked.next_steps).toEqual([...base.next_steps, WARNING_SIGN_LOOK_STEP]);
    expect(asked.next_step_kinds?.at(-1)).toBe("declaration");
    expect(asked.repair_plan?.required.some(({ action, next_step_indexes }) =>
      action === "correct_call_inputs" && next_step_indexes.includes(asked.next_steps.length - 1))).toBe(true);
    expect(asked.round_token).toBeDefined();
    // The seven checks that judge the answer are as they were.
    expect(FINAL_CHECK_BLOCKING_RULES).toEqual(["source_provenance", "read_depth", "numbers", "harm_screen", "retractions",
      "plain_answer_comparison", "funding"]);
  });

  it("never asks a second time in the turn, whether or not the look came", () => {
    const base = run({ on: false });
    const asked = run();
    // The next call of the turn carries the round token and still declares nothing: not asked again.
    const silent = run({ top: { round_token: asked.round_token } });
    expect(silent.next_steps).toEqual(base.next_steps);
    expect(silent.status).toBe(base.status);
    // Nor at the call after that.
    const later = run({ top: { round_token: silent.round_token } });
    expect(later.next_steps).toEqual(base.next_steps);
    // With the look declared the check is as without the switch.
    const declared = run({ top: { round_token: asked.round_token }, later: { warning_sign_look: [ENTRY] } });
    expect(declared.next_steps).toEqual(base.next_steps);
    expect(declared.status).toBe(base.status);
    expect((declared.notes ?? []).join("\n")).not.toContain("warning_sign_look");
  });

  it("is settled without the step only by one of the two fixed words, and keeps that for the turn", () => {
    const base = run({ on: false });
    for (const word of [WARNING_SIGN_LOOK_NONE_NAMED, WARNING_SIGN_LOOK_EMERGENCY_NOW]) {
      const given = run({ later: { warning_sign_look: word } });
      expect(given.next_steps).toEqual(base.next_steps);
      expect(given.status).toBe(base.status);
      expect(given.round).toEqual(base.round);
      // A later call of the same turn that leaves the declaration out is not asked either.
      const after = run({ top: { round_token: given.round_token } });
      expect(after.next_steps).toEqual(base.next_steps);
    }
  });

  it("gives the step once to entries that come before it was given, and to a value it cannot read", () => {
    const base = run({ on: false });
    // Entries on a turn's first call were written without the rule text in front of the AI.
    for (const early of [[ENTRY], [], 5, "done"]) {
      const first = run({ later: { warning_sign_look: early } });
      expect(first.status).toBe("not_ready");
      expect(first.next_steps).toEqual([...base.next_steps, WARNING_SIGN_LOOK_STEP]);
      expect((first.notes ?? []).join("\n")).not.toContain(WARNING_SIGN_LOOK_NOT_READ);
      // With the step given, the same value sent again is not asked about a second time.
      const second = run({ top: { round_token: first.round_token }, later: { warning_sign_look: early } });
      expect(second.next_steps).toEqual(base.next_steps);
      expect(second.status).toBe(base.status);
    }
  });

  it("after the step, notes a declaration it cannot read and does not ask again", () => {
    const base = run({ on: false });
    const asked = run();
    const unreadable = run({ top: { round_token: asked.round_token }, later: { warning_sign_look: 5 } });
    expect(unreadable.next_steps).toEqual(base.next_steps);
    expect(unreadable.status).toBe(base.status);
    expect(unreadable.notes ?? []).toContain(WARNING_SIGN_LOOK_NOT_READ);
    // Entries, read as they are, leave no such note.
    const read = run({ top: { round_token: asked.round_token }, later: { warning_sign_look: [ENTRY] } });
    expect((read.notes ?? []).join("\n")).not.toContain(WARNING_SIGN_LOOK_NOT_READ);
  });

  it("passes a corrected answer that newly links a page once the page has its reading note and its entry", () => {
    // The rule has the AI link the page a correction rests on. That link is a source AskRigor has no record of, so
    // the read-depth check wants its reading note and source_reading entry, as the step's closing says (the review of
    // 31 Dec 2026 ran the call without them: not_ready for doing as told). Called without the fixtures' helper on the
    // second call, which would add the entry by itself.
    const options = { secret: SECRET, findings: "closed" as const, warningSignLook: true };
    const firstCall = withSourceReading(fixture(), { check: options }) as unknown as Record<string, unknown>;
    const asked = finalizeResearchUnwrapped(firstCall as never, options);
    expect(asked.next_steps).toEqual([WARNING_SIGN_LOOK_STEP]);

    const page = "https://health.example/invented-rash-when-to-get-help";
    const note = "all of it, not audited, unseen by AskRigor";
    const corrected = (firstCall.answer_draft as string).replace(SIGN_SENTENCE,
      `${SIGN_SENTENCE} [Invented national page](${page}) (${note}).`);
    expect(corrected).toContain(page);
    const earlier = (firstCall.later_inputs ?? {}) as Record<string, unknown>;
    const readings = (earlier.source_reading ?? []) as unknown[];
    const second = (source_reading: unknown[]) => finalizeResearchUnwrapped({
      ...firstCall, answer_draft: corrected, round_token: asked.round_token,
      later_inputs: { ...earlier, source_reading,
        warning_sign_look: [{ ...ENTRY, link: page, change: "The invented page gives the sign alone." }] },
    } as never, options);

    const refused = second(readings);
    expect(refused.status).toBe("not_ready");
    expect(refused.next_steps.join("\n")).toContain("AskRigor has no record of");
    expect(refused.next_steps).not.toContain(WARNING_SIGN_LOOK_STEP);

    const passed = second([...readings, { source: page, reading: "own_read_to_end", quote: note }]);
    expect(passed.next_steps).toEqual([]);
    expect(passed.status).toBe(run({ on: false }).status);
  });

  it("gives the step, with the emergency sentence first, in a question that holds an emergency and something else", () => {
    // Only an answer that is the emergency warning itself is exempt by declaration. A mixed question, declared like
    // any research, gets the step, whose first instruction is to tell the person what to do before any tool call; the
    // fixed word then settles the look for the rest of the answer. Whether an AI does so is not shown by any test.
    const mixed = run();
    expect(mixed.next_steps).toEqual([WARNING_SIGN_LOOK_STEP]);
    const afterAdvice = run({ top: { round_token: mixed.round_token }, later: { warning_sign_look: WARNING_SIGN_LOOK_EMERGENCY_NOW } });
    expect(afterAdvice.next_steps).toEqual([]);
    const atOnce = run({ later: { warning_sign_look: WARNING_SIGN_LOOK_EMERGENCY_NOW } });
    expect(atOnce.next_steps).toEqual([]);
  });

  it("does not ask an answer that is the emergency warning itself", () => {
    const emergency = run({ top: { not_relevant_basis: "emergency_before_triage" } });
    expect(emergency.next_steps).not.toContain(WARNING_SIGN_LOOK_STEP);
  });

  it("does not ask research declared outside health and safety, where that declaration's switch holds", () => {
    const outside = { health_question: { touches_health_or_safety: false, reason: "The invented question is about a bridge's paint" } };
    const declaredOutside = run({ later: outside, options: { healthDeclaration: true } });
    expect(declaredOutside.next_steps).not.toContain(WARNING_SIGN_LOOK_STEP);
    // Without that switch the declaration is not used, so the look is asked for as for any research.
    expect(run({ later: outside }).next_steps).toContain(WARNING_SIGN_LOOK_STEP);
    // Declared to touch health or safety, it is asked for.
    const inside = run({ later: { health_question: { touches_health_or_safety: true } }, options: { healthDeclaration: true } });
    expect(inside.next_steps).toContain(WARNING_SIGN_LOOK_STEP);
  });

  it("does not ask a call without a draft", () => {
    const noDraft = run({ top: { answer_draft: undefined } });
    expect(noDraft.next_steps).not.toContain(WARNING_SIGN_LOOK_STEP);
  });
});

describe("the last look at the warning signs: the turn's ten rounds", () => {
  // One of the seven checks stops this call: a source declared read and audited in full, with only a PubMed record to
  // show for it.
  const weak = { receipts: [issueResearchReceipt("pubmed_record", { doi: "10.1000/depth", content: "a".repeat(16) }, { secret: SECRET })] };
  // A round token after that many counted rounds of this turn, each with its own open step so none is stuck.
  const tokenAfter = (rounds: number): string => {
    const options = { secret: SECRET, bind: roundBinding(TARGET), now: new Date() };
    let token: string | undefined;
    for (let round = 1; round <= rounds; round++) {
      const outcome = advanceCheckRound([{ kind: "declaration" as const, text: `Invented open step ${round}.` }],
        { ...options, call: readCheckRound(token, options) });
      if (outcome.status !== "open") throw new Error(`expected round ${round} to stay open`);
      token = outcome.token;
    }
    return token!;
  };

  it("travels with the check's other steps in one result and costs no round of its own", () => {
    const base = run({ on: false, top: weak });
    expect(base.status).toBe("not_ready");
    expect(base.next_steps.length).toBeGreaterThan(0);
    const asked = run({ top: weak });
    expect(asked.next_steps).toEqual([...base.next_steps, WARNING_SIGN_LOOK_STEP]);
    expect(asked.round).toEqual(base.round);
    expect(asked.round?.number).toBe(1);
    // The next call repairs the other step and declares the look: the round it would have been without the switch.
    const baseNext = run({ on: false, top: { round_token: base.round_token } });
    const next = run({ top: { round_token: asked.round_token }, later: { warning_sign_look: [ENTRY] } });
    expect(next.status).toBe(baseNext.status);
    expect(next.next_steps).toEqual(baseNext.next_steps);
    expect(next.round).toEqual(baseNext.round);
  });

  it("does not count a call that the look alone holds back", () => {
    // After three counted rounds, a call that would pass gets the step: still round three, as the pass would be.
    const passing = run({ on: false, top: { round_token: tokenAfter(3) } });
    expect(passing.next_steps).toEqual([]);
    const asked = run({ top: { round_token: tokenAfter(3) } });
    expect(asked.next_steps).toEqual([WARNING_SIGN_LOOK_STEP]);
    expect(asked.round).toEqual(passing.round);
    expect(asked.round?.number).toBe(3);
    const declared = run({ top: { round_token: asked.round_token }, later: { warning_sign_look: [ENTRY] } });
    expect(declared.next_steps).toEqual([]);
    expect(declared.round?.number).toBe(3);
  });

  it("leaves a call the look alone holds back out of the count with the checked-draft panel on too", () => {
    // The panel trial counts every check, passing ones too, so that passing rewrites have a limit. A look-only call
    // is not one of them (the review of 31 Dec 2026: from round 8 it went 9, then 10).
    const panel = { checkedDraftPanelAnswer: true };
    const passing = run({ on: false, options: panel, top: { round_token: tokenAfter(8) } });
    expect(passing.next_steps).toEqual([]);
    expect(passing.round?.number).toBe(9);
    const asked = run({ options: panel, top: { round_token: tokenAfter(8) } });
    expect(asked.next_steps).toEqual([WARNING_SIGN_LOOK_STEP]);
    expect(asked.round?.number).toBe(8);
    // The passing check after it is counted as the panel counts any passing check: round 9, as without the switch.
    const declared = run({ options: panel, top: { round_token: asked.round_token }, later: { warning_sign_look: [ENTRY] } });
    expect(declared.next_steps).toEqual([]);
    expect(declared.round?.number).toBe(9);
    // Without the panel the same pair stays at round 8.
    const askedPlain = run({ top: { round_token: tokenAfter(8) } });
    expect(askedPlain.round?.number).toBe(8);
    expect(run({ top: { round_token: askedPlain.round_token }, later: { warning_sign_look: [ENTRY] } }).round?.number).toBe(8);
    // Beside another open step the call is counted, with the panel as without the switch.
    const heldWithout = run({ on: false, options: panel, top: { ...weak, round_token: tokenAfter(7) } });
    const held = run({ options: panel, top: { ...weak, round_token: tokenAfter(7) } });
    expect(held.next_steps).toEqual([...heldWithout.next_steps, WARNING_SIGN_LOOK_STEP]);
    expect(held.round).toEqual(heldWithout.round);
    expect(held.round?.number).toBe(8);
    // In the panel's last round the look is not given: the passing check is round ten, as without the switch.
    const lastWithout = run({ on: false, options: panel, top: { round_token: tokenAfter(CHECK_ROUND_LIMIT - 1) } });
    const last = run({ options: panel, top: { round_token: tokenAfter(CHECK_ROUND_LIMIT - 1) } });
    expect(last.next_steps).toEqual(lastWithout.next_steps);
    expect(last.round).toEqual(lastWithout.round);
  });

  it("never brings the round limit nearer, stops no check and is not among what a stopped check could not do", () => {
    const last = CHECK_ROUND_LIMIT - 1;
    // Alone before the last round: given, not counted, and the check stays open.
    const alone = run({ top: { round_token: tokenAfter(last) } });
    expect(alone.status).toBe("not_ready");
    expect(alone.next_steps).toEqual([WARNING_SIGN_LOOK_STEP]);
    expect(alone.round?.number).toBe(last);
    // With another open step the call is the turn's last round: the check stops exactly as without the switch, and
    // the look is nowhere in its result.
    const stoppedWithout = run({ on: false, top: { ...weak, round_token: tokenAfter(last) } });
    const stoppedWith = run({ top: { ...weak, round_token: tokenAfter(last) } });
    expect(stoppedWithout.status).toBe("stopped");
    expect(stoppedWith.status).toBe("stopped");
    expect(stoppedWith.round).toEqual(stoppedWithout.round);
    expect(JSON.stringify(stoppedWith)).not.toContain("Last look at the warning signs");
  });
});

describe("the last look at the warning signs: the round token", () => {
  const options = { secret: SECRET, bind: roundBinding(TARGET) };
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 31, 12, minute));

  it("records that the look is settled and keeps it through the turn's later rounds", () => {
    const first = advanceCheckRound([], { ...options, now: at(0), call: readCheckRound(undefined, { ...options, now: at(0) }) });
    if (first.status !== "open") throw new Error("expected an open round");
    expect(warningSignLookSettledBefore(readCheckRound(first.token, { ...options, now: at(1) }))).toBe(false);

    const settled = advanceCheckRound([], { ...options, now: at(1), lookSettled: true,
      call: readCheckRound(first.token, { ...options, now: at(1) }) });
    if (settled.status !== "open") throw new Error("expected an open round");
    const second = readCheckRound(settled.token, { ...options, now: at(2) });
    expect(warningSignLookSettledBefore(second)).toBe(true);

    // A later round that settles nothing itself still carries it.
    const third = advanceCheckRound([], { ...options, now: at(2), call: second });
    if (third.status !== "open") throw new Error("expected an open round");
    expect(warningSignLookSettledBefore(readCheckRound(third.token, { ...options, now: at(3) }))).toBe(true);
    // A call without the turn's token starts a new turn, with nothing settled.
    expect(warningSignLookSettledBefore(readCheckRound(undefined, { ...options, now: at(3) }))).toBe(false);
  });
});

describe("the last look at the warning signs: the tool's wiring", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
  // The real finalize_research handler, with no provider reachable; returns everything it gave back, as text.
  const finalizeThroughTool = async (options: Partial<RegisterToolsOptions>, extra: unknown = {}): Promise<string> => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("No provider request in the warning-sign fixture"); }));
    const handlers = new Map<string, Handler>();
    registerTools({ registerTool: (name: string, _config: unknown, handler: Handler) => handlers.set(name, handler) } as unknown as McpServer,
      { mcpSurface: "/mcp", researchAccessRequired: false, findingsLibrary: false,
        runningVersions: { hrp: "20.0.0", universal: "20.0.0", build: "unknown" }, ...options });
    const result = await handlers.get("finalize_research")!(withSourceReading(fixture(), { check: { secret: SECRET } }), extra);
    return JSON.stringify(result);
  };
  const RULE_AS_JSON = JSON.stringify(WARNING_SIGN_LOOK_RULE).slice(1, -1);

  it("asks through the real tool while the setting is on, from the option or from the environment", async () => {
    expect(await finalizeThroughTool({ warningSignLook: "on" })).toContain(RULE_AS_JSON);
    vi.unstubAllEnvs();
    vi.stubEnv("ASKRIGOR_WARNING_SIGN_LOOK", "on");
    expect(await finalizeThroughTool({})).toContain(RULE_AS_JSON);
  });

  it("asks nothing while the setting is off, or at dev for a call that is no development account's", async () => {
    expect(await finalizeThroughTool({})).not.toContain(RULE_AS_JSON);
    expect(await finalizeThroughTool({ warningSignLook: "off" })).not.toContain(RULE_AS_JSON);
    expect(await finalizeThroughTool({ warningSignLook: "dev" })).not.toContain(RULE_AS_JSON);
  });

  it("asks nothing on Gemini's route or through the Custom GPT Action, even with the setting on", async () => {
    expect(await finalizeThroughTool({ warningSignLook: "on", mcpSurface: GEMINI_RUN_ROUTE })).not.toContain(RULE_AS_JSON);
    expect(await finalizeThroughTool({ warningSignLook: "on" }, { surface: "action" })).not.toContain(RULE_AS_JSON);
  });
});

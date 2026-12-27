import { decodedFinalization } from "./helpers/decoded-finalization.js";
import { expectPassingLimits, notesApartFromCommunityReminders as advisoryNotes, assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";
import { withSourceReading } from "./helpers/source-reading.js";

// The owner, 5 Nov 2026: an answer says beside each key study it cites how it was read, its words copied in
// source_reading. These fixtures isolate other checks, so each call gets the shared helper's reading words.
const finalizeResearch = (...args: Parameters<typeof finalizeResearchUnwrapped>) =>
  finalizeResearchUnwrapped(withSourceReading(args[0], { check: args[1] }), args[1]);
// Owner answer 195: these checks advise the model; only the five named integrity checks block.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { PUBLIC_RATE_LIMIT } from "../apps/research-mcp/src/config.js";
import { createTokenBucketLimiter } from "../apps/research-mcp/src/rate-limit.js";
import {
  FINALIZE_RESEARCH_SHAPES_DESCRIPTION,
  NAMED_TARGET_FIELDS,
  NAMED_TARGET_SOURCES,
  TARGET_MATCHES,
  TOOL_LIST_REFRESH_HINT,
  finalizeResearch as finalizeResearchUnwrapped,
  finalizeResearchRuntimeInputSchema,
  finalizeResearchPublishedInputSchema,
  isProgramNotDescribed,
  namedTargetCaveat,
  unwatchedVideoCaveat,
  type FinalizeResearchInput,
  type FinalizeResearchOutput
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { claimCoverageNotes } from "../apps/research-mcp/src/claim-coverage.js";
import { ruleText } from "../apps/research-mcp/src/check-rules.js";


// AskRigor#359: a person asked whether a video's 2-minute "gentle fascia hopping" routine is the most important daily
// exercise. extract_youtube_video_claims could not read the video, yet the answer described the routine as if watched,
// answered "No" from studies of other exercises (maximal countermovement jumps; stair-climbing exercise snacks) and
// gave a confident verdict while the final check was not_ready. The owner's correction on the issue adds the routine's
// defining parts: upward lengthening of the spine, the chest held open, and a small forefoot bounce (T1b). The HRP
// already has the method (ExactProgramFingerprint, QuestionDecomposition, CompositeInterventionAttribution, indirect
// evidence for a poor exposure match); these are its execution checks. The model judges each match; the check is
// exact on what it declares, and its caveats state only what the receipts show and the declared mismatches. Studies,
// identifiers and the video are synthetic gate fixtures, not evidence about any exercise.
const SECRET = "named-target-test-secret-0123456789abcdefghijk";
const VIDEO = "dQw4w9WgXcQ";
const OTHER_VIDEO = "aBcDeFgHiJ1";
const JUMPS = "10.1000/maximal-jump-trial";
const SNACKS = "10.1000/exercise-snack-review";
const BOUNCE = "10.1000/bounce-only-trial";
const STRETCH = "10.1000/elongation-trial";
const MATCHED = "10.1000/same-routine-trial";
const TARGET = "Whether the video's 2-minute fascia routine is the most important daily exercise";
const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
  issueResearchReceipt(kind, claims, { secret: SECRET });
const unread = sign("youtube_video_unread", { video: VIDEO, code: "gemini_video_not_completed" });
const read = sign("youtube_video_claims", { video: VIDEO, mode: "claims", n: 3,
  coverage: "whole_video", claim_domain: "health", more_claims_not_listed: false });
// A reading Gemini had not finished when extract_youtube_video_claims returned, which the AI never took up again.
const pending = sign("youtube_video_pending", { video: VIDEO });
const audit = (id: string) => sign("study_audit", { id, status: "complete_no_unresolved_fields" });
const reviewAudit = (id: string) => sign("review_audit", { id, status: "complete_no_unresolved_fields" });

type NamedTarget = NonNullable<FinalizeResearchInput["named_target"]>;
type KeySource = FinalizeResearchInput["key_sources"][number];
// T1b: the routine as the owner's correction describes it, a compound of three parts at a light dose.
const ROUTINE: NamedTarget = {
  label: "the video's 2-minute fascia routine",
  described_from: "person",
  video_id: VIDEO,
  components: "lengthening the neck and spine upward, holding the chest open, and a small rhythmic bounce on the " +
    "forefeet with the heels as an anchor",
  dose_or_intensity: "a light bounce, rising about 2 cm",
  frequency_and_duration: "2 minutes a day for 7 days",
  population: "adults who feel stiff with age",
  outcome: "stiffness",
  time_horizon: "7 days"
};
const matches = (match: (typeof TARGET_MATCHES)[number]) => ({
  target_components: match, target_dose_or_intensity: match, target_frequency_and_duration: match,
  target_population: match, target_outcome: match, target_time_horizon: match
});
const source = (id: string, marker: string, overrides: Partial<KeySource> = {}): KeySource => ({
  id, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: marker, ...overrides
});
// (D) ten maximal countermovement jumps three times a week for eight months, measuring heel bone: different throughout.
const jumpTrial = source(JUMPS, "Jump trial", matches("different"));
// Two or more daily bouts of stair climbing or strength exercise, measuring fitness; who took part varied.
const snackReview = source(SNACKS, "Snack review", { ...matches("different"), target_population: "not_described" });
const JUMP_LINE = `[Jump trial](https://doi.org/${JUMPS}) tested ten maximal jumps three times a week for eight months.`;
const SNACK_LINE = `[Snack review](https://doi.org/${SNACKS}) pooled trials of stair climbing done at least twice a day.`;
const STUDY_LINES = `${JUMP_LINE}\n\n${SNACK_LINE}`;
const WATCH = `https://www.youtube.com/watch?v=${VIDEO}`;
const UNWATCHED = `I could not watch [this video](${WATCH}), so what this answer says about it comes only from its ` +
  "title and description.";
const UNWATCHED_TEXT = `AskRigor did not watch [this video](${WATCH}); the AI describes the target from text it reports reading, not from an AskRigor video reading.`;
const UNWATCHED_PERSON = `I could not watch [this video](${WATCH}), so what this answer says about it comes from what ` +
  "you said about it, not from watching it.";
const INDIRECT = "Not tested as described in this answer's key studies: the video's 2-minute fascia routine. The studies " +
  "differ from it in the components, the dose or intensity, the frequency and duration, the population, the outcome, " +
  "and the time horizon, so they are indirect evidence about it.";
const UNWATCHED_LIMIT = `Video ${VIDEO} was not watched, so what the answer says about it comes only from its title and ` +
  "description: say so, as the caveat does.";
const UNWATCHED_PERSON_LIMIT = `Video ${VIDEO} was not watched, so what the answer says about it comes from what the ` +
  "person said about it: say so, as the caveat does.";
const unfinishedLimit = (account: string) => `extract_youtube_video_claims was still reading video ${VIDEO} when it ` +
  "last returned, and no research_receipt passed here shows the reading finished: finish it with its " +
  "continuation_token and pass the research_receipt it returns, or say that the video was not watched and that what " +
  `the answer says about it comes ${account}, as the caveat does.`;
const INDIRECT_LIMIT = "No key study is shown to have tested the video's 2-minute fascia routine as described: say so, " +
  "as the caveat does.";
const REQUIRED = "Give named_target: the person gave a video, which extract_youtube_video_claims read or could not " +
  "read, so the answer is about what it puts forward. Give its label as the answer names it; described_from, where " +
  "its description comes from (video_read, description_only, person or source_text), with the video's video_id; " +
  "and its components, dose_or_intensity, frequency_and_duration, population, outcome and time_horizon, each in a few " +
  "words or \"program not described\". Each key source then says how it matches each one (target_components to " +
  "target_time_horizon: same, different or not_described).";
const unmatchedStep = (ids: string) => `named_target is given, so each key source says how it matches it: give ${ids} ` +
  "target_components, target_dose_or_intensity, target_frequency_and_duration, target_population, target_outcome and " +
  "target_time_horizon, each same, different or not_described (the study, or named_target, does not describe it).";
const leftOut = (...caveats: string[]) => `The answer leaves out ${caveats.length === 1 ? "this caveat" : "these caveats"}; ` +
  "include each as its own sentence, as written (a link's text may change), or, in an answer not in English, in the " +
  `answer's language with the same links, given in caveat_renderings: ${caveats.map((caveat) => `"${caveat}"`).join(" ")}`;
const notApplicable = { status: "not_applicable" as const, reason: "Synthetic fixture isolates the named target." };
const packageFor = (overrides: Partial<FinalizeResearchInput> = {}): FinalizeResearchInput => ({
  receipts: [unread, audit(JUMPS), reviewAudit(SNACKS)], research_target: TARGET, research_depth: "deep",
  treatment_choice: "not_compared", community_evidence: "not_relevant", not_relevant_basis: "emergency_before_triage",
  not_relevant_reason: "Synthetic fixture isolates the named target.",
  lab_preparation: notApplicable, intervention_identity: notApplicable,
  full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates the named target." },
  key_sources: [jumpTrial, snackReview], named_target: ROUTINE,
  absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], key_terms: [],
  mechanism_claims: [], recommendations: [], safety_claims: [], safety_question: false,
  answer_draft: `${STUDY_LINES}\n\n${UNWATCHED_PERSON} ${INDIRECT}`, ...overrides
});

describe("the named target's sentences", () => {
  it("writes each caveat from the receipts and the declared mismatches only", () => {
    expect(unwatchedVideoCaveat(VIDEO, "description_only")).toBe(UNWATCHED);
    expect(unwatchedVideoCaveat(VIDEO, "person")).toBe(UNWATCHED_PERSON);
    expect(namedTargetCaveat("the video's 2-minute fascia routine.", 2, NAMED_TARGET_FIELDS, [])).toBe(INDIRECT);
    expect(namedTargetCaveat("the routine", 1, ["components"], ["outcome"])).toBe("Not tested as described in this " +
      "answer's key study: the routine. The study differs from it in the components, so it is indirect evidence about it.");
    expect(namedTargetCaveat("the routine", 3, ["components", "outcome"], [])).toBe("Not tested as described in this " +
      "answer's key studies: the routine. The studies differ from it in the components and the outcome, so they are indirect " +
      "evidence about it.");
    // The fields that could not be compared start a sentence of their own.
    expect(namedTargetCaveat("the routine", 2, [], ["dose_or_intensity", "time_horizon"])).toBe("Not known to have " +
      "been tested as described in this answer's key studies: the routine. The dose or intensity and the time horizon could " +
      "not be compared, so how directly the studies apply is not known.");
    expect(namedTargetCaveat("the routine", 1, [], ["population"])).toBe("Not known to have been tested as described " +
      "in this answer's key study: the routine. The population could not be compared, so how directly the study applies is " +
      "not known.");
    expect([...NAMED_TARGET_FIELDS]).toEqual([
      "components", "dose_or_intensity", "frequency_and_duration", "population", "outcome", "time_horizon"
    ]);
    expect([...NAMED_TARGET_SOURCES]).toEqual(["video_read", "description_only", "person", "source_text"]);
  });

  it("reads the HRP's sentinel with its legacy spacing, hyphen, underscore and case variants, and nothing else", () => {
    for (const sentinel of ["program not described", "Program Not Described", "program-not-described",
      "PROGRAM_NOT_DESCRIBED", "  program  not_described. ", "“program not described”"]) {
      expect(isProgramNotDescribed(sentinel), sentinel).toBe(true);
    }
    for (const described of ["not described", "program described", "2 minutes a day", "programme not described"]) {
      expect(isProgramNotDescribed(described), described).toBe(false);
    }
  });
});

describe.each(["gate", "MCP endpoint"] as const)("finalize_research named_target through the %s", (surface) => {
  let server: Server | undefined;
  let client: Client | undefined;
  beforeAll(async () => {
    if (surface === "gate") return;
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
    // These tests call the endpoint more often than the public 60-a-minute limit allows one address.
    server = createAskRigorHttpServer({
      publicServerEnabled: true, actionsEnabled: false, researchActionsEnabled: false,
      privateOrchestrationEnabled: false,
      rateLimiter: createTokenBucketLimiter({ ...PUBLIC_RATE_LIMIT, capacity: 1_000 })
    });
    await new Promise<void>((resolve, reject) => {
      server!.once("error", reject);
      server!.listen(0, "127.0.0.1", resolve);
    });
    const { port } = server.address() as AddressInfo;
    client = new Client({ name: "named-target-test", version: "0.1.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
  });
  afterAll(async () => {
    await client?.close();
    if (server !== undefined) await new Promise<void>((resolve, reject) => {
      server!.close((error) => error ? reject(error) : resolve());
    });
    vi.unstubAllEnvs();
  });
  const call = async (overrides: Partial<FinalizeResearchInput> = {}): Promise<FinalizeResearchOutput> => {
    const input = packageFor(overrides);
    if (surface === "gate") return assertNextStepsContract(finalizeResearch(input, { secret: SECRET }));
    const result = await client!.callTool({ name: "finalize_research", arguments: withSourceReading({ ...input }) });
    expect(result.isError).not.toBe(true);
    return assertNextStepsContract(result.structuredContent as FinalizeResearchOutput);
  };
  // AskRigor#431's claim-coverage note, which a reading that listed claims adds, is tested on its own
  // (claim-coverage-and-citation-markers.test.ts); these cases look at the named target's notes.
  const claimCoverage = (step: string) => /^Of the \d+ video claim\(s\) extract_youtube_video_claims listed, /u.test(step);
  const steps = async (overrides: Partial<FinalizeResearchInput> = {}) =>
    advisoryNotes((await call(overrides))).filter((step) => step !== TOOL_LIST_REFRESH_HINT && !claimCoverage(step));

  describe("T1b: a compound routine judged by studies of other exercises", () => {
    it("needs the caveats that the video was not watched and that the studies are indirect, and holds back a draft without them", async () => {
      // The draft answers from the two studies as if they settled the routine, and says nothing of either gap.
      const verdict = "No: stair climbing and chair stands matter more than this bounce.";
      const blocked = await call({ answer_draft: `${verdict}\n\n${STUDY_LINES}` });
      expect(blocked).toMatchObject({
        caveats: [],
        limits: [
          "I could not watch [this video](https://www.youtube.com/watch?v=dQw4w9WgXcQ), so what this answer says about it comes from what you said about it, not from watching it.",
          "Not tested as described in this answer's key studies: the video's 2-minute fascia routine. The studies differ from it in the components, the dose or intensity, the frequency and duration, the population, the outcome, and the time horizon, so they are indirect evidence about it."
        ],
        next_step_kinds: [],
        status: "ready_with_limits",
        next_steps: []
      });
      expect(blocked.finalization_receipt).toEqual(expect.any(String));
      expect(blocked.unchecked_line).toBeUndefined();
      // One caveat is not enough.
      expectPassingLimits(await call({ answer_draft: `${STUDY_LINES}\n\n${UNWATCHED_PERSON}` }), [INDIRECT]);

      const passed = await call();
      expect(passed).toMatchObject({ status: "ready_with_limits", next_steps: [], limits: [UNWATCHED_PERSON, INDIRECT] });
      expect(verifyResearchReceipt(passed.finalization_receipt!, { secret: SECRET })).toMatchObject({
        ok: true, kind: "finalization", claims: { status: "ready_with_limits" }
      });
    });

    it("counts trials of a part of the routine, or of none of it, as indirect: only the whole routine is the same", async () => {
      // (B) the bounce without lengthening or chest opening; (C) lengthening and chest opening without the bounce;
      // (D) high-impact jumps. Only the components differ for B and C.
      const bounceOnly = source(BOUNCE, "Bounce trial", { ...matches("same"), target_components: "different" });
      const stretchOnly = source(STRETCH, "Lengthening trial", {
        ...matches("same"), target_components: "different", target_dose_or_intensity: "not_described"
      });
      const lines = `[Bounce trial](https://doi.org/${BOUNCE}) tested the bounce alone.\n\n` +
        `[Lengthening trial](https://doi.org/${STRETCH}) tested lengthening and chest opening alone.`;
      const componentsOnly = "Not tested as described in this answer's key studies: the video's 2-minute fascia routine. The " +
        "studies differ from it in the components, so they are indirect evidence about it.";
      const parts = { receipts: [unread, audit(BOUNCE), audit(STRETCH)], key_sources: [bounceOnly, stretchOnly] };
      expect(await call({ ...parts, answer_draft: `${lines}\n\n${UNWATCHED_PERSON} ${componentsOnly}` }))
        .toMatchObject({ status: "ready_with_limits", next_steps: [], limits: [UNWATCHED_PERSON, componentsOnly] });
      // With the jump trial too, every field one of them differs in is named, and the draft must say so.
      const withJumps = await call({
        receipts: [unread, audit(BOUNCE), audit(STRETCH), audit(JUMPS)], key_sources: [bounceOnly, stretchOnly, jumpTrial],
        answer_draft: `${lines}\n\n${JUMP_LINE}\n\n${UNWATCHED_PERSON} ${componentsOnly}`
      });
      expect(withJumps).toMatchObject({
        caveats: [],
        status: "ready_with_limits",
        next_steps: [],
        limits: [
          "I could not watch [this video](https://www.youtube.com/watch?v=dQw4w9WgXcQ), so what this answer says about it comes from what you said about it, not from watching it.",
          "Not tested as described in this answer's key studies: the video's 2-minute fascia routine. The studies differ from it in the components, the dose or intensity, the frequency and duration, the population, the outcome, and the time horizon, so they are indirect evidence about it."
        ]
      });
    });

    it("adds no such caveat when a key study tested the routine as described", async () => {
      // T2: a trial of the same routine, at the same dose, in the same people, for the same outcome and time.
      const same = source(MATCHED, "Routine trial", matches("same"));
      const line = `[Routine trial](https://doi.org/${MATCHED}) tested this routine for a week.`;
      const result = await call({
        receipts: [unread, audit(MATCHED), audit(JUMPS), reviewAudit(SNACKS)],
        key_sources: [same, jumpTrial, snackReview],
        answer_draft: `${line}\n\n${STUDY_LINES}\n\n${UNWATCHED_PERSON}`
      });
      expect(result).toMatchObject({
        caveats: [],
        limits: [
          "I could not watch [this video](https://www.youtube.com/watch?v=dQw4w9WgXcQ), so what this answer says about it comes from what you said about it, not from watching it."
        ],
        next_steps: [],
        status: "ready_with_limits"
      });
    });
  });

  describe("a video the person gave that AskRigor could not read", () => {
    it("says it was not watched and distinguishes a declared source text from the title and description", async () => {
      // Captions (or another text) are the AI's declaration, not a video reading by AskRigor.
      const result = await call({ named_target: { ...ROUTINE, described_from: "source_text" },
        answer_draft: `${STUDY_LINES}\n\n${UNWATCHED_TEXT} ${INDIRECT}` });
      expect(result).toMatchObject({
        caveats: [],
        limits: [
          UNWATCHED_TEXT,
          "Not tested as described in this answer's key studies: the video's 2-minute fascia routine. The studies differ from it in the components, the dose or intensity, the frequency and duration, the population, the outcome, and the time horizon, so they are indirect evidence about it."
        ],
        status: "ready_with_limits"
      });
      // Explicit unwatched entries cannot erase the more informative separately read text on the target.
      for (const content_from of ["person", "description_only"] as const) {
        expect(await call({ named_target: { ...ROUTINE, described_from: "source_text" },
          unwatched_videos: [{ video_id: VIDEO, content_from }],
          answer_draft: `${STUDY_LINES}\n\n${UNWATCHED_TEXT} ${INDIRECT}` }))
          .toMatchObject({ status: "ready_with_limits", limits: [UNWATCHED_TEXT, INDIRECT] });
      }
      // Or for the routine the person described from it: the same caveat.
      expect((await call()).limits).toEqual([UNWATCHED_PERSON, INDIRECT]);
      expect((await call({ unwatched_videos: [{ video_id: VIDEO, content_from: "person" }] })).status)
        .toBe("ready_with_limits");
    });

    it("adds no such caveat for a video another receipt shows was read", async () => {
      // A reading that failed once and succeeded later: the video was watched.
      const result = await call({ receipts: [unread, read, audit(JUMPS), reviewAudit(SNACKS)],
        named_target: { ...ROUTINE, described_from: "video_read" }, answer_draft: `${STUDY_LINES}\n\n${INDIRECT}` });
      expect(result).toMatchObject({ status: "ready_with_limits", next_steps: [], limits: [INDIRECT] });
    });

    it("checks each unwatched_videos entry against the receipts, one entry a video", async () => {
      expect(await steps({ receipts: [unread, read, audit(JUMPS), reviewAudit(SNACKS)],
        named_target: { ...ROUTINE, described_from: "video_read" },
        unwatched_videos: [{ video_id: VIDEO, content_from: "description_only" }], answer_draft: `${STUDY_LINES}\n\n${INDIRECT}` }))
        .toEqual([`unwatched_videos[0] names video ${VIDEO}, which extract_youtube_video_claims read: leave it out.`]);
      expect(await steps({ unwatched_videos: [{ video_id: OTHER_VIDEO, content_from: "person" }] })).toEqual([
        `unwatched_videos[0] names video ${OTHER_VIDEO}, which no research_receipt passed here shows ` +
          "extract_youtube_video_claims could not read: read it with extract_youtube_video_claims and pass the " +
          "research_receipt it returns, or leave the entry out."
      ]);
      expect(await steps({ unwatched_videos: [{ video_id: VIDEO, content_from: "person" },
        { video_id: VIDEO, content_from: "description_only" }] }))
        .toEqual(["unwatched_videos[1] names the same video as unwatched_videos[0]: give each video one entry."]);
    });

    it("asks the named target and the video's entry to agree on where the account comes from", async () => {
      const result = await call({ named_target: { ...ROUTINE, described_from: "description_only" },
        unwatched_videos: [{ video_id: VIDEO, content_from: "person" }] });
      expect(advisoryNotes(result)).toEqual([`named_target is described_from description_only for video ${VIDEO}, ` +
        "but unwatched_videos[0] gives its content_from as person: make the two agree (content_from description_only " +
        "goes with described_from description_only, and person with person)."]);
      expect(result.next_step_kinds).toEqual([]);
      // Agreeing, the caveat comes from its title and description.
      expect(await call({ named_target: { ...ROUTINE, described_from: "description_only" },
        answer_draft: `${STUDY_LINES}\n\n${UNWATCHED} ${INDIRECT}` }))
        .toMatchObject({ status: "ready_with_limits", limits: [UNWATCHED, INDIRECT] });
    });

    it("accepts a stale app's video_description_only as description_only", async () => {
      const current = { named_target: { ...ROUTINE, described_from: "description_only" as const },
        answer_draft: `${STUDY_LINES}\n\n${UNWATCHED} ${INDIRECT}` };
      const modern = await call(current);
      const legacy = await call({ ...current,
        named_target: { ...ROUTINE, described_from: "video_description_only" } } as unknown as Partial<FinalizeResearchInput>);
      expect(legacy.status).toBe(modern.status);
      expect(legacy.limits).toEqual(modern.limits);
      expect(advisoryNotes(legacy)).toEqual(advisoryNotes(modern));
    });

    it("refuses described_from video_read for a video AskRigor could not read, or did not try to", async () => {
      expect(await steps({ named_target: { ...ROUTINE, described_from: "video_read" } })).toEqual([
        `named_target is described_from video_read, but extract_youtube_video_claims could not read video ${VIDEO}: ` +
          "give described_from as the case is, description_only, person or source_text (a transcript or captions you read yourself)."
      ]);
      expect(await steps({ receipts: [audit(JUMPS), reviewAudit(SNACKS)], named_target: { ...ROUTINE, described_from: "video_read" },
        answer_draft: `${STUDY_LINES}\n\n${INDIRECT}` })).toEqual([
        `named_target is described_from video_read, but no research_receipt passed here shows that ` +
          `extract_youtube_video_claims read video ${VIDEO}: read it and pass the research_receipt it returns, or give ` +
          "described_from as the case is."
      ]);
      const { video_id: _video, ...unidentified } = ROUTINE;
      expect(await steps({ receipts: [read, audit(JUMPS), reviewAudit(SNACKS)],
        named_target: { ...unidentified, described_from: "video_read" }, answer_draft: `${STUDY_LINES}\n\n${INDIRECT}` }))
        .toEqual(["named_target is described_from video_read without video_id: give the video's 11-character ID."]);
    });
  });

  describe("a reading left in progress", () => {
    const withReceipts = (...receipts: string[]) => [...receipts, audit(JUMPS), reviewAudit(SNACKS)];

    it("counts as not watched, and says the reading can still be finished", async () => {
      expect(await call({ receipts: withReceipts(pending) })).toMatchObject({
        caveats: [],
        limits: [
          "I could not watch [this video](https://www.youtube.com/watch?v=dQw4w9WgXcQ), so what this answer says about it comes from what you said about it, not from watching it.",
          "Not tested as described in this answer's key studies: the video's 2-minute fascia routine. The studies differ from it in the components, the dose or intensity, the frequency and duration, the population, the outcome, and the time horizon, so they are indirect evidence about it."
        ],
        next_steps: [],
        status: "ready_with_limits"
      });
      // A declared separate text does not make the pending video a completed reading.
      expect(await steps({ receipts: withReceipts(pending), named_target: { ...ROUTINE, described_from: "source_text" } }))
        .toEqual([]);
      expect((await call({ receipts: withReceipts(pending), named_target: { ...ROUTINE, described_from: "source_text" },
        answer_draft: `${STUDY_LINES}\n\n${UNWATCHED_TEXT} ${INDIRECT}` })).limits)
        .toEqual([UNWATCHED_TEXT, INDIRECT]);
      // Its unwatched_videos entry is accepted, as for a video the tool could not read.
      expect(await call({ receipts: withReceipts(pending), named_target: { ...ROUTINE, described_from: "source_text" },
        unwatched_videos: [{ video_id: VIDEO, content_from: "person" }],
        answer_draft: `${STUDY_LINES}\n\n${UNWATCHED_TEXT} ${INDIRECT}` }))
        .toMatchObject({ status: "ready_with_limits", next_steps: [], limits: [UNWATCHED_TEXT, INDIRECT] });
    });

    it("is settled by a later receipt: read, or not read", async () => {
      // Finished: the video was watched, so no caveat, and video_read holds.
      expect(await call({ receipts: withReceipts(pending, read), named_target: { ...ROUTINE, described_from: "video_read" },
        answer_draft: `${STUDY_LINES}\n\n${INDIRECT}` }))
        .toMatchObject({
          caveats: [],
          limits: [
            "Not tested as described in this answer's key studies: the video's 2-minute fascia routine. The studies differ from it in the components, the dose or intensity, the frequency and duration, the population, the outcome, and the time horizon, so they are indirect evidence about it."
          ],
          next_steps: [],
          status: "ready_with_limits"
        });
      // Ended unread (an expired token, say): the usual caveat, with no offer to finish it.
      expect(await call({ receipts: withReceipts(pending, unread) })).toMatchObject({ status: "ready_with_limits",
        caveats: [], limits: [UNWATCHED_PERSON, INDIRECT] });
    });

    it("accepts a stale app's video_description_only as description_only", async () => {
      const current = { named_target: { ...ROUTINE, described_from: "description_only" as const },
        answer_draft: `${STUDY_LINES}\n\n${UNWATCHED} ${INDIRECT}` };
      const modern = await call(current);
      const legacy = await call({ ...current,
        named_target: { ...ROUTINE, described_from: "video_description_only" } } as unknown as Partial<FinalizeResearchInput>);
      expect(legacy.status).toBe(modern.status);
      expect(legacy.limits).toEqual(modern.limits);
      expect(advisoryNotes(legacy)).toEqual(advisoryNotes(modern));
    });

    it("refuses described_from video_read until the reading is finished", async () => {
      expect(await steps({ receipts: withReceipts(pending), named_target: { ...ROUTINE, described_from: "video_read" } }))
        .toEqual([
          `named_target is described_from video_read, but extract_youtube_video_claims had not finished reading video ` +
            `${VIDEO}: finish the reading with its continuation_token and pass the research_receipt it returns, or give ` +
            "described_from as the case is, description_only, person or source_text (a transcript or captions you read yourself)."
        ]);
    });
  });

  describe("when named_target is required", () => {
    // Key sources without matches, as an older call gives them.
    const unmatched = [source(JUMPS, "Jump trial"), source(SNACKS, "Snack review")];

    it("asks for it whenever a video receipt is passed, read or not, with the connector-refresh hint", async () => {
      for (const receipt of [unread, read, pending]) {
        const result = await call({ receipts: [receipt, audit(JUMPS), reviewAudit(SNACKS)], named_target: undefined,
          key_sources: unmatched, answer_draft: `${STUDY_LINES}\n\n${UNWATCHED}` });
        // AskRigor#431: a reading that listed claims also asks for each one's status, as a note.
        const coverage = receipt === read
          ? claimCoverageNotes([1, 2, 3].map((n) => `${VIDEO}#${n}`), undefined).map(ruleText) : [];
        expect(advisoryNotes(result)).toEqual([...coverage, REQUIRED, TOOL_LIST_REFRESH_HINT]);
        expect(result.next_step_kinds).toEqual([]);
      }
      // Without it, a video that was not read still has its caveat, from its title and description.
      expect((await call({ named_target: undefined, key_sources: unmatched })).limits).toEqual([UNWATCHED]);
    });

    it("is not required without a video, but is checked when given", async () => {
      const noVideo = { receipts: [audit(JUMPS), reviewAudit(SNACKS)], answer_draft: STUDY_LINES };
      expect(await call({ ...noVideo, named_target: undefined, key_sources: unmatched }))
        .toMatchObject({ status: "ready", next_steps: [], caveats: [] });
      // Given for a question about one routine with no video, its caveat still holds the answer.
      expect(await call({ ...noVideo, named_target: { ...ROUTINE, described_from: "source_text" } }))
        .toMatchObject({
          caveats: [],
          status: "ready_with_limits",
          next_steps: [],
          limits: [
            "Not tested as described in this answer's key studies: the video's 2-minute fascia routine. The studies differ from it in the components, the dose or intensity, the frequency and duration, the population, the outcome, and the time horizon, so they are indirect evidence about it."
          ]
        });
    });

    it("asks every key source for its six matches, as one declaration", async () => {
      const { target_outcome: _outcome, ...noOutcome } = snackReview;
      const result = await call({ key_sources: [source(JUMPS, "Jump trial"), noOutcome] });
      expect(advisoryNotes(result)).toEqual([unmatchedStep(`${JUMPS} and ${SNACKS}`), TOOL_LIST_REFRESH_HINT]);
      expect(result.next_step_kinds).toEqual([]);
      // Until every source has them, no indirect-evidence caveat is written from part of them.
      expect(result.limits).toEqual([UNWATCHED_PERSON]);
    });

    it("asks for named_target when key sources give matches without one", async () => {
      expect(await steps({ receipts: [audit(JUMPS), reviewAudit(SNACKS)], named_target: undefined,
        answer_draft: STUDY_LINES })).toEqual(["key_sources gives target_components to target_time_horizon without " +
        "named_target, what they are matched with: give named_target, or leave the matches out."]);
    });
  });

  describe("a field its description leaves out", () => {
    it("matches nothing: a study the same on every described field is not known to have tested it as described", async () => {
      const undescribed = { ...ROUTINE, dose_or_intensity: "Program-Not_Described" };
      const same = source(MATCHED, "Routine trial", { ...matches("same"), target_dose_or_intensity: "not_described" });
      const line = `[Routine trial](https://doi.org/${MATCHED}) tested this routine for a week.`;
      const caveat = "Not known to have been tested as described in this answer's key study: the video's 2-minute fascia " +
        "routine. The dose or intensity could not be compared, so how directly the study applies is not known.";
      const result = await call({ receipts: [unread, audit(MATCHED)], key_sources: [same], named_target: undescribed,
        answer_draft: `${line}\n\n${UNWATCHED_PERSON} ${caveat}` });
      expect(result).toMatchObject({ status: "ready_with_limits", next_steps: [], limits: [UNWATCHED_PERSON, caveat] });
    });

    it("refuses a study declared the same as, or different from, what is not described", async () => {
      const undescribed = { ...ROUTINE, time_horizon: "program not described" };
      const result = await call({ named_target: undescribed });
      expect(advisoryNotes(result)[0]).toBe(`named_target.time_horizon is "program not described", so no study is the ` +
        `same there or differs there: give ${JUMPS} and ${SNACKS} target_time_horizon not_described.`);
      expect(result.next_step_kinds).toEqual([]);
      // The caveat counts that field as not compared, whatever the studies declared for it.
      expect(result.limits).toEqual([UNWATCHED_PERSON, "Not tested as described in this answer's key studies: the video's " +
        "2-minute fascia routine. The studies differ from it in the components, the dose or intensity, the frequency " +
        "and duration, the population, and the outcome, so they are indirect evidence about it."]);
    });
  });

  describe("the caveat names the target as declared", () => {
    it("in any language, rendered through caveat_renderings", async () => {
      const label = "la routine de 2 minutes de la vidéo";
      const french = "Aucune des études trouvées n'a testé la routine de 2 minutes de la vidéo telle que décrite : " +
        "elles en diffèrent par les composantes, la dose, la fréquence, la population, le critère et la durée, ce sont " +
        "donc des preuves indirectes.";
      const caveat = namedTargetCaveat(label, 2, NAMED_TARGET_FIELDS, []);
      const renderedVideo = `Je n'ai pas pu regarder [cette vidéo](${WATCH}) : ce que dit cette réponse à son sujet ` +
        "vient de ce que vous en avez dit, pas de la vidéo elle-même.";
      const result = await call({ named_target: { ...ROUTINE, label }, answer_language: "fr",
        caveat_renderings: [{ caveat, text: french }, { caveat: UNWATCHED_PERSON, text: renderedVideo }],
        answer_draft: `${STUDY_LINES}\n\n${renderedVideo} ${french}` });
      expect(result).toMatchObject({ status: "ready_with_limits", next_steps: [], limits: [UNWATCHED_PERSON, caveat] });
      expect(caveat).toContain("Not tested as described in this answer's key studies: la routine de 2 minutes de la vidéo.");
      // A rendering that drops the video's link is refused.
      expectPassingLimits(await call({ named_target: { ...ROUTINE, label }, answer_language: "fr",
        caveat_renderings: [{ caveat, text: french }, { caveat: UNWATCHED_PERSON, text: "Je n'ai pas pu regarder cette vidéo." }],
        answer_draft: `${STUDY_LINES}\n\nJe n'ai pas pu regarder cette vidéo. ${french}` }), [UNWATCHED_PERSON, caveat]);
    });

    it("asks for the label in plain words when its caveat would show internal labels", async () => {
      const label = "the fascia_bounce routine";
      const caveat = namedTargetCaveat(label, 2, NAMED_TARGET_FIELDS, []);
      expect(await steps({ named_target: { ...ROUTINE, label }, answer_draft: `${STUDY_LINES}\n\n${UNWATCHED_PERSON} ${caveat}` }))
        .toEqual(["named_target.label shows internal labels (fascia_bounce): the answer names it in its caveat, so give " +
          "it in plain words."]);
      // A label that reaches no caveat is not checked for them.
      const same = source(MATCHED, "Routine trial", matches("same"));
      expect((await call({ receipts: [unread, audit(MATCHED)], key_sources: [same], named_target: { ...ROUTINE, label },
        answer_draft: `[Routine trial](https://doi.org/${MATCHED}) tested it.\n\n${UNWATCHED_PERSON}` })).status)
        .toBe("ready_with_limits");
    });
  });

  it("keeps the target and its fingerprint out of the finalization receipt and the carried state", async () => {
    const result = await call();
    expect(result.status).toBe("ready_with_limits");
    const receipt = verifyResearchReceipt(result.finalization_receipt!, { secret: SECRET });
    expect(receipt.ok).toBe(true);
    for (const declared of ["fascia", "forefeet", "stiffness", "2 cm", "feel stiff"]) {
      expect(JSON.stringify(receipt), declared).not.toContain(declared);
      expect(JSON.stringify(result.carried ?? {}), declared).not.toContain(declared);
      expect(JSON.stringify(decodedFinalization(result, SECRET).carried), declared).not.toContain(declared);
    }
    // Only the label comes back, in its caveat and limit; the fingerprint never does.
    const output = JSON.stringify(decodedFinalization(result, SECRET));
    for (const declared of ["forefeet", "stiffness", "2 cm", "feel stiff"]) expect(output, declared).not.toContain(declared);
  });

  it.each([
    { named_target: { ...ROUTINE, described_from: "watched" } },
    { named_target: { ...ROUTINE, components: "" } },
    { named_target: { ...ROUTINE, label: "l".repeat(161) } },
    { named_target: { ...ROUTINE, outcome: "o".repeat(301) } },
    { named_target: { ...ROUTINE, video_id: "my video" } },
    { named_target: (({ time_horizon: _horizon, ...rest }) => rest)(ROUTINE) },
    { named_target: { ...ROUTINE, extra: "unexpected" } },
    { key_sources: [{ ...jumpTrial, target_outcome: "similar" }] },
    { unwatched_videos: [{ video_id: VIDEO, content_from: "transcript" }] }
  ])("notes a malformed declaration (%j) and still checks the answer", async (invalid) => {
    const input = { ...packageFor(), ...invalid };
    expect(finalizeResearchRuntimeInputSchema().safeParse(input).success).toBe(false);
    const result = surface === "gate"
      ? finalizeResearch(input, { secret: SECRET })
      : (await client!.callTool({ name: "finalize_research", arguments: withSourceReading(input) })).structuredContent as FinalizeResearchOutput;
    expect(result.answer_checked).toBe(true);
    expect(result.notes!.length).toBeGreaterThan(0);
    expect(result.next_step_kinds).not.toContain("input_invalid");
  });

  if (surface === "MCP endpoint") it("publishes the declarations flat, with their catalog text", async () => {
    const { tools } = await client!.listTools();
    expect(tools).toHaveLength(35);
    const tool = tools.find(({ name }) => name === "finalize_research")!;
    expect(tool.description).toContain("whole-intervention identity (intervention_identity), the one thing the question " +
      "is about and how each key study matches it (named_target), videos AskRigor could not read (unwatched_videos), ");
    // Primitives only below the top level, so ChatGPT's app shows the model each field: no JSON in the description.
    type Node = { type?: string; description?: string; enum?: string[]; items?: Node; properties?: Record<string, Node> };
    for (const relaxed of [true, false]) {
      const published = finalizeResearchPublishedInputSchema({ relaxed }) as { properties: Record<string, Node> };
      const target = published.properties.named_target!;
      expect(target.type).toBe("object");
      expect(target.description).toContain("whenever extract_youtube_video_claims ran on a video, read or not");
      expect(Object.keys(target.properties!)).toEqual(["label", "described_from", "video_id", ...NAMED_TARGET_FIELDS]);
      for (const field of Object.values(target.properties!)) expect(field.type).toBe("string");
      expect(target.properties!.described_from!.enum).toEqual([...NAMED_TARGET_SOURCES]);
      const sourceFields = published.properties.key_sources!.items!.properties!;
      for (const field of NAMED_TARGET_FIELDS) {
        expect(sourceFields[`target_${field}`]!.enum, field).toEqual([...TARGET_MATCHES]);
      }
      const videos = published.properties.unwatched_videos!;
      expect(videos.type).toBe("array");
      expect(Object.keys(videos.items!.properties!)).toEqual(["video_id", "content_from"]);
      expect(videos.items!.properties!.content_from!.enum).toEqual(["description_only", "person"]);
    }
    for (const name of ["named_target", "unwatched_videos", "target_components"]) {
      expect(FINALIZE_RESEARCH_SHAPES_DESCRIPTION).not.toContain(name);
    }
  });
});

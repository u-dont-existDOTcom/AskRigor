import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { untraceableCitationMarkers, untraceableCitationNote } from "../apps/research-mcp/src/citation-markers.js";
import { ruleText } from "../apps/research-mcp/src/check-rules.js";
import { claimCoverageNotes, extractedClaimIds, videoClaimId } from "../apps/research-mcp/src/claim-coverage.js";
import {
  communitySkipCaveat, finalizeResearch as finalizeResearchUnwrapped, type FinalizeResearchInput,
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { videoAdvice } from "../apps/research-mcp/src/source-attribution.js";
import { issueResearchReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { withSourceReading } from "./helpers/source-reading.js";

// AskRigor#431: a ChatGPT run fact-checked a video whose 22 claims were listed, answered a few, cited with markers no
// reader could follow and never called finalize_research. Both new checks are exact and notes only: the final check's
// blocking checks stay six (owner answers 193a, 195a and 217b).

const SECRET = "claim-coverage-test-secret-0123456789abcdefghij";
const VIDEO = "Zx3_synth-1";
const OTHER = "Qq9-synthAB";
const notes = (rules: ReturnType<typeof claimCoverageNotes>) => rules.map(ruleText);

afterEach(() => { vi.useRealTimers(); });

describe("the claims each extraction listed", () => {
  it("are video#1 to video#n of each video's latest reading in claims mode, from the receipts alone", () => {
    expect(videoClaimId(VIDEO, 3)).toBe(`${VIDEO}#3`);
    expect(extractedClaimIds([
      { kind: "youtube_video_claims", claims: { video: VIDEO, mode: "claims", n: "2", t: "100" } },
      { kind: "youtube_video_claims", claims: { video: VIDEO, mode: "claims", n: "3", t: "200" } },
      { kind: "youtube_video_claims", claims: { video: OTHER, mode: "moment", n: "1", t: "300" } },
      { kind: "youtube_video_unread", claims: { video: OTHER, code: "youtube_video_too_long" } },
      { kind: "youtube_video_claims", claims: { video: OTHER, mode: "claims", n: "0", t: "400" } },
      { kind: "study_audit", claims: { doi: "10.5555/x" } },
    ])).toEqual([`${VIDEO}#1`, `${VIDEO}#2`, `${VIDEO}#3`]);
  });

  it("each need a status: a missing one or not_addressed is a note that the answer must call itself partial", () => {
    const expected = [1, 2, 3, 4].map((n) => videoClaimId(VIDEO, n));
    expect(claimCoverageNotes(expected, [
      { claim_id: `${VIDEO}#1`, status: "assessed" },
      { claim_id: `${VIDEO}#2`, status: "limited", reason: "Only animal studies were found." },
      { claim_id: `${VIDEO}#3`, status: "unresolved" },
      { claim_id: `${VIDEO}#4`, status: "assessed" },
    ])).toEqual([]);
    expect(notes(claimCoverageNotes(expected, [
      { claim_id: `${VIDEO}#1`, status: "assessed" },
      { claim_id: `${VIDEO}#3`, status: "not_addressed" },
    ]))).toEqual([`Of the 4 video claim(s) extract_youtube_video_claims listed, 2 have no status in ` +
      `later_inputs.claim_coverage (${VIDEO}#2, ${VIDEO}#4), and 1 are declared not_addressed (${VIDEO}#3). Account for ` +
      "each claim in the answer, assessed, limited with its reason, or unresolved, and give each id's status in " +
      "later_inputs.claim_coverage; while any claim is not addressed, the answer must call itself partial, at its start, " +
      "and say which claims it did not assess."]);
    // Without any declaration every listed claim lacks a status; a long list is shortened.
    const many = Array.from({ length: 22 }, (_, index) => videoClaimId(VIDEO, index + 1));
    expect(notes(claimCoverageNotes(many, undefined))[0]).toContain(`22 have no status in later_inputs.claim_coverage ` +
      `(${many.slice(0, 12).join(", ")} and 10 more)`);
  });

  it("are the only ids a declaration may name, and a limited claim gives its reason", () => {
    expect(notes(claimCoverageNotes([`${VIDEO}#1`], [
      { claim_id: `${VIDEO}#1`, status: "limited" },
      { claim_id: `${OTHER}#7`, status: "assessed" },
    ]))).toEqual([
      `later_inputs.claim_coverage names ${OTHER}#7, which no extract_youtube_video_claims receipt passed here lists: ` +
        "leave them out, or pass the receipt of the reading that listed them.",
      "claim_coverage[0] is limited without a reason: give each limit's reason in a few words.",
    ]);
  });
});

describe("the app's own citation markers", () => {
  it("are found exactly, run together or apart, and nothing else is", () => {
    expect(untraceableCitationMarkers("As shown 【turn0search3】 and citeturn2view1turn0news12, and again turn0search3."))
      .toEqual(["turn0search3", "turn2view1", "turn0news12"]);
    for (const text of ["We return to search 3 later.", "Turn 0 search 3", "turnaround", "Saturn's view", undefined]) {
      expect(untraceableCitationMarkers(text)).toEqual([]);
    }
    expect(ruleText(untraceableCitationNote("A claim turn1search0.")!)).toBe("The draft holds the app's own citation " +
      "markers (turn1search0), which no reader can open: replace each with its source's link before the answer is given. " +
      "Give the source_reading entry for that link when the final check asks for it.");
    expect(untraceableCitationNote("A claim [Study](https://doi.org/10.5555/x).")).toBeUndefined();
  });
});

// The final check itself: both come back as notes, never as steps that hold the answer back.
const finalizeResearch = (...args: Parameters<typeof finalizeResearchUnwrapped>) =>
  finalizeResearchUnwrapped(withSourceReading(args[0], { check: args[1] }), args[1]);

function fixture(overrides: Partial<FinalizeResearchInput> & { later_inputs?: Record<string, unknown> } = {}): FinalizeResearchInput {
  return {
    receipts: [
      issueResearchReceipt("study_audit", { doi: "10.1000/depth", content: "a".repeat(16) }, { secret: SECRET }),
      issueResearchReceipt("youtube_video_claims", { video: VIDEO, mode: "claims", n: 3 }, { secret: SECRET }),
    ],
    research_target: "Synthetic video fact-check", research_depth: "deep", treatment_choice: "not_compared",
    community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
    not_relevant_reason: "Synthetic fixture isolates the claim-coverage note.",
    commercial_review_applicability: { status: "not_applicable", reason: "Synthetic fixture concerns no commercial product." },
    intervention_identity: { status: "not_applicable", reason: "Synthetic fixture contains no study intervention." },
    full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates the claim-coverage note." },
    lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
    key_sources: [{ id: "10.1000/depth", status: "validated", read_depth: "full_text_audited", answer_marker: "[Texte lu]" }],
    absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [],
    safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    answer_draft: "[Texte lu] [Étude](https://doi.org/10.1000/depth).\n\n" +
      communitySkipCaveat("Synthetic fixture isolates the claim-coverage note."),
    ...overrides,
  } as FinalizeResearchInput;
}

describe("finalize_research (AskRigor#431)", () => {
  it("keeps the newest list in each domain and requires distinct statuses even for the same video", () => {
    const original = fixture();
    const receipts = [...original.receipts, issueResearchReceipt("youtube_video_claims",
      { video: VIDEO, mode: "claims", claim_domain: "other", n: 2 }, { secret: SECRET })];
    const check = (ids: string[]) => finalizeResearch({ ...original, receipts, later_inputs: {
      claim_coverage: ids.map((claim_id) => ({ claim_id, status: "assessed" })),
    } } as never, { secret: SECRET, findings: "closed" });
    const health = [1, 2, 3].map((i) => `${VIDEO}#${i}`);
    const broader = [1, 2].map((i) => `${VIDEO}:other#${i}`);
    const missingHealth = check(broader);
    expect(missingHealth.notes?.join("\n")).toContain(`3 have no status in later_inputs.claim_coverage (${health.join(", ")})`);
    expect(check(health).notes?.join("\n")).toContain(`2 have no status in later_inputs.claim_coverage (${broader.join(", ")})`);
    const all = check([...health, ...broader]);
    expect(all.notes?.join("\n")).not.toContain("claim_coverage");
    expect(all.status).toBe(missingHealth.status);
    expect(missingHealth.next_steps.join("\n")).not.toContain("claim_coverage");
    expect(extractedClaimIds([
      { kind: "youtube_video_claims", claims: { video: VIDEO, mode: "claims", n: "3", t: "1" } },
      { kind: "youtube_video_claims", claims: { video: VIDEO, mode: "claims", claim_domain: "other", n: "2", t: "2" } },
      { kind: "youtube_video_claims", claims: { video: VIDEO, mode: "claims", claim_domain: "other", n: "0", t: "3" } },
    ])).toEqual(health);
  });

  it("notes the claims with no status, and holds nothing back for them", () => {
    const result = finalizeResearch({ ...fixture(), later_inputs: {
      claim_coverage: [{ claim_id: `${VIDEO}#1`, status: "assessed" }, { claim_id: `${VIDEO}#3`, status: "not_addressed" }],
    } } as never, { secret: SECRET, findings: "closed" });
    const coverage = (result.notes ?? []).find((note) => note.startsWith("Of the 3 video claim(s)"));
    expect(coverage).toContain(`1 have no status in later_inputs.claim_coverage (${VIDEO}#2), and 1 are declared ` +
      `not_addressed (${VIDEO}#3)`);
    expect(result.next_steps.join("\n")).not.toContain("claim_coverage");
    const covered = finalizeResearch({ ...fixture(), later_inputs: {
      claim_coverage: [1, 2, 3].map((n) => ({ claim_id: `${VIDEO}#${n}`, status: "assessed" })),
    } } as never, { secret: SECRET, findings: "closed" });
    expect((covered.notes ?? []).join("\n")).not.toContain("video claim(s)");
    expect(covered.status).toBe(result.status);
  });

  it("notes the app's citation markers in the draft, and holds nothing back for them", () => {
    const clean = finalizeResearch(fixture(), { secret: SECRET, findings: "closed" });
    const marked = finalizeResearch(fixture({
      answer_draft: "[Texte lu] [Étude](https://doi.org/10.1000/depth) turn0search3.\n\n" +
        communitySkipCaveat("Synthetic fixture isolates the claim-coverage note."),
    }), { secret: SECRET, findings: "closed" });
    expect((marked.notes ?? []).join("\n")).toContain("The draft holds the app's own citation markers (turn0search3)");
    expect((clean.notes ?? []).join("\n")).not.toContain("citation markers");
    expect(marked.next_steps.join("\n")).not.toContain("citation markers");
    expect(marked.status).toBe(clean.status);
  });
});

it("uses the two approved link-parser additions at their exact versions, with local footnote types", () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const pkg = read("../apps/research-mcp/package.json");
  const lock = read("../package-lock.json").packages;
  const approved = { "markdown-it-footnote": "4.0.0", parse5: "8.0.1" };
  expect(pkg.dependencies).toEqual({
    "@askrigor/contracts": "0.1.0", "@askrigor/evidence-repository": "0.1.0",
    "@askrigor/protocol": "0.1.0", "@askrigor/sources": "0.1.0", "markdown-it": "15.0.3", ...approved
  });
  expect(pkg.devDependencies).toEqual({ "@types/markdown-it": "14.2.0" });
  for (const [name, version] of Object.entries(approved)) {
    expect(pkg.dependencies[name]).toBe(version);
    expect(lock[`node_modules/${name}`].version).toBe(version);
  }
  expect(lock["apps/research-mcp"].dependencies).toEqual(pkg.dependencies);
  expect(lock["apps/research-mcp"].devDependencies).toEqual(pkg.devDependencies);
  expect(pkg.devDependencies).not.toHaveProperty("@types/markdown-it-footnote");
  expect(lock).not.toHaveProperty("node_modules/@types/markdown-it-footnote");
});

describe("ARL-0137: advice belongs to a speaker and a particular passage", () => {
  const rejection = { speaker: "creator", start: "06:30", quote: "Je déconseille ce trajet le soir.",
    position: "advises_against" };
  const study = { speaker: "creator", start: "02:00", quote: "L’étude a évalué ce trajet.",
    position: "reports_only" };
  const correct = { ...rejection, claim_id: VIDEO + "#2", answer_quote: "The host advises against this route at night." };
  const wrong = { ...correct, position: "recommends", answer_quote: "The host recommends the route." };
  const receipt = (rows: Parameters<typeof videoAdvice>[0], t = 20) =>
    issueResearchReceipt("youtube_video_claims", { video: VIDEO, mode: "claims", n: rows.length, t,
      ...videoAdvice(rows) }, { secret: SECRET });
  const check = (entries: unknown, sentence = correct.answer_quote, videos = [receipt([study, rejection])]) => {
    const original = fixture();
    return finalizeResearch({ ...original, receipts: [original.receipts[0]!, ...videos],
      answer_draft: original.answer_draft + "\n\nThe study examined the route. " + sentence,
      later_inputs: { claim_coverage: [1, 2].map(index => ({ claim_id: VIDEO + "#" + index, status: "assessed" })),
        source_attributions: entries },
    } as never, { secret: SECRET, findings: "closed" });
  };
  const feedback = (result: ReturnType<typeof check>) =>
    (result.notes ?? []).filter(note => note.includes("source_attributions")).join("\n");

  it("flags a recommendation inferred from a reported study and preserves an explicit rejection", () => {
    const good = check([correct]);
    expect(feedback(good)).toBe("");
    expect(good.receipts_verified).toBe(2);
    const bad = check([{ ...wrong, ...study, position: "recommends", claim_id: VIDEO + "#1" }], wrong.answer_quote);
    expect(feedback(bad)).toContain("Do not turn a reported finding into advice");
    expect(bad.status).toBe(good.status);
    expect(bad.next_steps).toEqual(good.next_steps);
    expect(bad.next_steps.join(" ")).not.toContain("source_attributions");
    expect(feedback(check([wrong], wrong.answer_quote))).toContain("direction");
    const endorsement = { ...rejection, quote: "Je recommande cette ligne.", position: "recommends" };
    expect(feedback(check([{ ...wrong, ...endorsement }], wrong.answer_quote,
      [receipt([study, endorsement])]))).toBe("");
    expect(feedback(check(undefined))).toContain("Recheck any advice");
    expect(feedback(check([]))).toBe("");
  });

  it("uses the answer check's whole sentence and quote comparison, not raw substrings", () => {
    const answer_quote = "The guide advises against the coastal road after dark.";
    for (const sentence of [
      "The guide **advises against** the coastal road after dark.",
      "The guide advises against the coastal road\nafter dark.",
      "The guide advises  against the coastal road after dark.",
    ]) expect(feedback(check([{ ...correct, answer_quote }], sentence))).toBe("");
    const french = "Le guide déconseille ce trajet.";
    expect(feedback(check([{ ...correct, answer_quote: french }], french.normalize("NFD")))).toBe("");
    const spoken = { ...rejection, quote: "Je déconseille d’emprunter ce trajet." };
    expect(feedback(check([{ ...correct, quote: spoken.quote.replace("’", "'").normalize("NFD") }],
      undefined, [receipt([study, spoken])]))).toBe("");
    expect(feedback(check([{ ...correct, answer_quote: "a" }]))).toContain("does not match the draft");
  });

  it("checks the draft, speaker, quote, time, domain and newest reading, without echoing source words", () => {
    for (const edit of [{ speaker: "guest" }, { quote: "verbatim-private-placeholder" },
      { start: "06:31" }, { claim_id: VIDEO + ":other#2" }, { answer_quote: "A different sentence." }]) {
      const note = feedback(check([{ ...correct, ...edit }]));
      expect(note).toContain("source_attributions[0]");
      expect(note).not.toContain("verbatim-private-placeholder");
    }
    const earlier = receipt([study, rejection]);
    const later = receipt([study, { ...rejection, position: "recommends" }], 30);
    for (const videos of [[earlier, later], [later, earlier], [earlier, receipt([], 30)]]) {
      expect(feedback(check([correct], undefined, videos))).toContain("latest video reading");
    }
    expect(feedback(check([correct], undefined, [receipt([study, { ...rejection, time_outside_video: true }])])))
      .toContain("latest video reading");
    expect(feedback(check([correct], undefined, [receipt([study, { ...rejection, speaker: "unclear" }])])))
      .toContain("latest video reading");
    expect(feedback(check([correct], undefined, [fixture().receipts[1]!]))).toContain("latest video reading");
  });

  it("checks a non-video declaration against the draft without implying an independent reading", () => {
    const passage = { speaker: "Author", locator: "Travel notes, page 9", position: "advises_against",
      source_position: "advises_against", quote: "Évitez ce trajet.", answer_quote: "The author writes “Évitez ce trajet.”" };
    const good = check([passage], passage.answer_quote);
    expect(feedback(good)).toBe("");
    for (const source_position of ["recommends", "reports_only", "unclear"]) {
      expect(feedback(check([{ ...passage, source_position }], passage.answer_quote))).toContain("Preserve any rejection");
    }
    expect(feedback(check([{ ...passage, quote: "A different passage." }], passage.answer_quote))).toContain("passage");
    for (const malformed of [null, {}, [{}], [null], Array(81).fill(passage)]) {
      const result = check(malformed, passage.answer_quote);
      expect(feedback(result)).toContain("source_attributions");
      expect(result.status).toBe(good.status);
    }
  });

  it("fits a full forty-claim reading in an ordinary receipt with no quotations", () => {
    const all = Array.from({ length: 40 }, (_, index) => ({ ...rejection, quote: rejection.quote + index }));
    const signed = receipt(all);
    expect(signed.length).toBeLessThan(2048);
    expect(signed).not.toContain("trajet");
    const verified = verifyResearchReceipt(signed, { secret: SECRET });
    expect(verified).toMatchObject({ ok: true, claims: { advice: videoAdvice(all).advice } });
  });
});

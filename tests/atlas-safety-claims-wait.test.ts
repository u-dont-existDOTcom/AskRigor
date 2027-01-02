import { describe, expect, it } from "vitest";

import {
  InMemoryAtlasPageSource,
  InMemoryAtlasPublicationStore,
  InMemoryHeldYouTubeFindingsStore,
  RESEARCH_USE_NOTICE_VERSION,
} from "@askrigor/evidence-repository";

import { AtlasKeptReview } from "../apps/research-mcp/src/atlas/kept-review.js";
import { NOT_CHECKED_LABEL, loadAtlasFinding, loadAtlasFindings } from "../apps/research-mcp/src/atlas/page-data.js";
import { renderAtlasFinding } from "../apps/research-mcp/src/atlas/pages.js";
import { AtlasCardPublisher, QUICK_ANSWER_TEST_WAITING } from "../apps/research-mcp/src/atlas/publication.js";
import {
  findingsCardDigest,
  findingsCardSchema,
  safetyClaimFindingsFromReceipt,
} from "../apps/research-mcp/src/findings/card.js";
import { GitHubFindingsQueue } from "../apps/research-mcp/src/findings/github-findings.js";
import { DEFAULT_FINDINGS_REPOSITORY } from "../apps/research-mcp/src/findings/runtime.js";
import { FindingsSaveService, type FindingsSaveAccount } from "../apps/research-mcp/src/findings/service.js";
import { GEMINI_FINAL_CHECK_INPUT } from "../apps/research-mcp/src/gemini-final-check.js";
import {
  finalizeResearch as finalizeResearchUnwrapped,
  type FinalizeResearchInput,
  type FinalizeResearchOutput,
} from "../apps/research-mcp/src/research-finalization-gate.js";
import {
  RESEARCH_RECEIPT_MAX_CHARACTERS,
  issueResearchReceipt,
  researchTargetDigest,
  verifyResearchReceipt,
} from "../apps/research-mcp/src/research-receipts.js";
import { withCommunitySkip } from "./helpers/community-skip.js";
import { FakeGitHub } from "./helpers/fake-github-findings.js";
import { assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";
import { withSourceReading } from "./helpers/source-reading.js";
import { decodedFinalization } from "./helpers/decoded-finalization.js";

// Owner answer 490a with 2b (10 Dec 2026): while saved findings show on the Atlas at once
// (ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS), "a finding the AI declares as a safety claim (safe or unsafe, for a use or a
// group) waits for the daily quick-answer test, as every finding does today". The final check ties a card's finding to
// the answer's declared safety_claims by quote positions and signs the tied places (`sfy`); the save maps them to the
// stored card; the publisher keeps a tied finding for the test. Benefit and harm alike, no word list. Everything here is
// invented: the velorin cream, the Tessaly rash, the trial and its DOI (10.0000/ marks synthetic identifiers).
// Plan: docs/superpowers/plans/2026-12-10-show-at-once-safety-claims-wait.md.

// The owner, 5 Nov 2026: an answer says beside each key study it cites how it was read, its words copied in
// source_reading. These fixtures isolate other checks, so each call gets the shared helper's reading words.
const finalizeResearch = (...args: Parameters<typeof finalizeResearchUnwrapped>) =>
  finalizeResearchUnwrapped(withSourceReading(args[0], { check: args[1] }), args[1]);

const SECRET = "atlas-safety-claims-wait-secret-0123456789abcdef";
// One clock for the receipts, the final check, the save and the publisher, read once.
const NOW = new Date();
const clock = () => NOW;
const DOI = "10.0000/synthetic-velorin-a";
const TARGET = "Synthetic safety-claim tie fixture";
const audit = issueResearchReceipt("study_audit", { id: DOI, status: "complete_no_unresolved_fields" },
  { secret: SECRET, now: clock });

// The answer's sentences. Each is its own paragraph, except the two about children, which share one.
const SAFE_IN_PREGNANCY = "An invented cream, velorin, is safe to use during pregnancy.";
const CLEARS_RASH = "In the invented trial, velorin cleared the Tessaly rash sooner than a plain cream did.";
const STINGS = "In the same trial, velorin stung the skin more often than a plain cream did.";
const UNSAFE_FOR_CHILDREN = "Velorin is unsafe for children under six.";
const NO_CHILD_DOSE = "Its leaflet gives no dose for them.";
const LEAFLET_WARNING = "The velorin leaflet warns of severe skin reactions.";
const DRAFT = [SAFE_IN_PREGNANCY, CLEARS_RASH, STINGS, `${UNSAFE_FOR_CHILDREN} ${NO_CHILD_DOSE}`, LEAFLET_WARNING,
  `[Study](https://doi.org/${DOI})`].join("\n\n");

type SafetyClaim = NonNullable<FinalizeResearchInput["safety_claims"]>[number];
type Harm = NonNullable<FinalizeResearchInput["harm_screen"]>[number];
const SAFE_CLAIM: SafetyClaim = {
  quote: SAFE_IN_PREGNANCY, direction: "safety", exposure: "velorin cream used during pregnancy", basis: "not_quantified",
};
const UNSAFE_CLAIM: SafetyClaim = {
  quote: UNSAFE_FOR_CHILDREN, direction: "harm", exposure: "velorin cream on the skin of children under six",
  basis: "not_quantified",
};
// A declared safety sentence the answer doesn't show.
const UNSHOWN_CLAIM: SafetyClaim = {
  quote: "Velorin is safe near the eyes.", direction: "safety", exposure: "velorin cream near the eyes",
  basis: "not_quantified",
};
// With safety statements the serious-harm screen is required (owner answer 128b); the leaflet's warning is its search.
const LEAFLET: Harm = {
  harm: "severe skin reactions", state: "label_warning", sources_searched: ["label"], answer_quote: LEAFLET_WARNING,
};

/** What sets one finding apart from another here; the rest is the same for every finding. */
interface FindingFields {
  claim: string;
  applies_to: string;
  why_not_usual: string;
  kind: string;
  direction: string;
}
const finding = (answerQuote: string, fields: FindingFields) => ({
  certainty: "low",
  sources: [DOI],
  tags: ["full_text_read"],
  what_would_change_it: "A second invented trial of similar size.",
  subject: "Velorin cream",
  subject_type: "product",
  numbers: [],
  answer_quote: answerQuote,
  ...fields,
});
const SAFE = finding(SAFE_IN_PREGNANCY, {
  claim: "An invented cream, velorin, is safe to use during pregnancy, as the invented trial reports it.",
  applies_to: "Pregnant adults with the invented Tessaly rash",
  why_not_usual: "Quick answers say no cream has been studied in pregnancy.",
  kind: "harm", direction: "no_effect",
});
const BENEFIT = finding(CLEARS_RASH, {
  claim: "In the invented trial, velorin cleared the Tessaly rash sooner than a plain cream did.",
  applies_to: "Adults with the invented Tessaly rash",
  why_not_usual: "Quick answers call velorin a moisturiser that does nothing for the rash.",
  kind: "effect", direction: "benefit",
});
const HARM = finding(STINGS, {
  claim: "In the invented trial, velorin stung the skin more often than a plain cream did.",
  applies_to: "Adults with the invented Tessaly rash",
  why_not_usual: "Quick answers say velorin has no side effects.",
  kind: "harm", direction: "harm",
});
const UNSAFE = finding(UNSAFE_FOR_CHILDREN, {
  claim: "Velorin is unsafe for children under six.",
  applies_to: "Children under six with the invented Tessaly rash",
  why_not_usual: "Quick answers give the adult use for children too.",
  kind: "harm", direction: "harm",
});
// A longer passage holding the safety sentence, and the paragraph's other sentence alone.
const PASSAGE = finding(`${UNSAFE_FOR_CHILDREN} ${NO_CHILD_DOSE}`, {
  claim: "Velorin is unsafe for children under six, and its leaflet gives no dose for them.",
  applies_to: "Children under six with the invented Tessaly rash",
  why_not_usual: "Quick answers give the adult use for children too.",
  kind: "harm", direction: "harm",
});
const NO_DOSE = finding(NO_CHILD_DOSE, {
  claim: "The velorin leaflet gives no dose for children under six.",
  applies_to: "Children under six with the invented Tessaly rash",
  why_not_usual: "Quick answers give an adult dose for children.",
  kind: "harm", direction: "descriptive",
});

const cardOf = (...findings: object[]) => ({
  question: "Is the invented velorin cream safe, and does it clear the invented Tessaly rash?",
  usual_answer: "Velorin is a gentle moisturiser that is fine for anyone and does little for the rash.",
  findings,
  public_value: {
    scope: "public",
    who_else: "People with the invented Tessaly rash and parents of children with it",
    what_it_changes: "It says what the invented trial found of velorin, for whom, and where it is unsafe.",
  },
  topic: { key: "tessaly-rash", label: "Tessaly rash" },
  open_leads: [],
});

const notApplicable = { status: "not_applicable" as const, reason: "Synthetic fixture isolates the safety-claim tie." };
const request = (card: object, safetyClaims: SafetyClaim[] | undefined, draft: string): FinalizeResearchInput => ({
  lab_preparation: notApplicable, commercial_review_applicability: notApplicable, intervention_identity: notApplicable,
  full_text_search: { status: "not_needed", reason: "Synthetic fixtures isolate the safety-claim tie." },
  receipts: [audit],
  research_target: TARGET, research_depth: "deep",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: "Isolates the safety-claim tie with synthetic receipts and text.",
  treatment_choice: "not_compared",
  key_sources: [{ read_depth: "full_text_audited", answer_marker: "Study", id: DOI, status: "validated" }],
  answer_draft: draft,
  absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [],
  safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
  ...(safetyClaims === undefined ? {} : { safety_claims: safetyClaims }),
  ...(safetyClaims === undefined || safetyClaims.length === 0 ? {} : { harm_screen: [LEAFLET] }),
  findings_card: findingsCardSchema.parse(card),
});
const OPTIONS = { secret: SECRET, findings: "save" as const, now: clock };
/**
 * The final check of a free contributor's answer with this card, its caveats carried as the answer would carry them.
 * safety_claims undefined leaves the declaration out.
 */
function check(card: object, safetyClaims: SafetyClaim[] | undefined, draft = DRAFT): FinalizeResearchOutput {
  const input = withCommunitySkip(request(card, safetyClaims, draft));
  const first = finalizeResearch(input, OPTIONS);
  return assertNextStepsContract(finalizeResearch({
    ...input, answer_draft: [input.answer_draft, ...first.caveats].join("\n\n"),
  }, OPTIONS));
}
const claimsOf = (receipt: string) => {
  const verified = verifyResearchReceipt(receipt, { secret: SECRET, now: clock });
  if (!verified.ok) throw new Error(`The receipt does not verify: ${verified.reason}`);
  return verified.claims;
};
/** The tied places a passing check signed. */
const tiedPlaces = (result: FinalizeResearchOutput) => {
  expect(result.finalization_receipt, JSON.stringify(result.next_steps)).toBeDefined();
  return claimsOf(result.finalization_receipt!).sfy;
};

// The save and the publisher -----------------------------------------------------------------------------------------

const FREE: FindingsSaveAccount = { mode: "FREE_CONTRIBUTOR", noticeVersion: RESEARCH_USE_NOTICE_VERSION };
const PROTOCOLS = [{ name: "HRP", version: "20.6.32", sha256: "a".repeat(64) }];

/** The findings library with the Atlas publisher, saved findings shown on the pages or not, and the store's calls. */
function library(showOnPages: boolean) {
  const github = new FakeGitHub();
  const publications = new InMemoryAtlasPublicationStore();
  const held = new InMemoryHeldYouTubeFindingsStore({ now: clock });
  const calls: Array<{ call: "publish" | "keep"; input: unknown }> = [];
  const publish = publications.publish.bind(publications);
  const keep = publications.keep.bind(publications);
  publications.publish = async (input) => { calls.push({ call: "publish", input }); return await publish(input); };
  publications.keep = async (input) => { calls.push({ call: "keep", input }); return await keep(input); };
  const service = new FindingsSaveService({
    receiptSecret: () => SECRET,
    limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
    queue: new GitHubFindingsQueue({
      tokenProvider: { getToken: async () => "findings-token-fixture" },
      fetch: github.fetch,
      repository: DEFAULT_FINDINGS_REPOSITORY,
    }),
    protocols: async () => PROTOCOLS,
    version: "0.1.0",
    build: "0123abc",
    now: clock,
    held,
    publisher: new AtlasCardPublisher({ store: publications, now: clock, showOnPages }),
  });
  const save = async (card: object, receipt: string, thread = "1") => {
    const saved = await service.save({
      findings_card: card, contributor: thread.padStart(64, "0"), finalization_receipt: receipt,
    }, { surface: "/mcp/claude", toolCatalogSha256: "c".repeat(64), account: FREE });
    await service.publicationsSettled();
    await service.heldSettled();
    return saved;
  };
  /** Checks the answer with this card and saves the card with the check's receipt. */
  const checkAndSave = async (card: object, safetyClaims: SafetyClaim[] | undefined, draft = DRAFT) => {
    const result = check(card, safetyClaims, draft);
    expect(result.finalization_receipt, JSON.stringify(result.next_steps)).toBeDefined();
    return await save(card, result.finalization_receipt!);
  };
  return { github, publications, held, calls, save, checkAndSave };
}

/** A finalization receipt signed directly for this card, as an older check or one with these claims would sign it. */
const signedReceipt = (card: object, claims: Record<string, string | string[]> = {}) => {
  const parsed = findingsCardSchema.parse(card);
  return issueResearchReceipt("finalization", {
    status: "ready", depth: "standard", target: researchTargetDigest(TARGET), findings: findingsCardDigest(parsed),
    bases: parsed.findings.map(() => "full_text_audit"), ...claims,
  }, { secret: SECRET, now: clock });
};

/**
 * What became of each of a stored card's findings, by its number: "waits" (published unreviewed with no route and kept
 * with the quick-answer test's reason, as with the setting off), "shows" (shown at once, as such, and not kept), or the
 * publication's state when it isn't unreviewed (held, withdrawn).
 */
async function outcomes(publications: InMemoryAtlasPublicationStore, cardNumber = 42): Promise<Record<number, string>> {
  const kept = new Map((await publications.inspectKept()).map((view) => [view.publicationNumber, view.reason]));
  const rows = [...await publications.inspect({ cardNumbers: [cardNumber] })]
    .sort((left, right) => left.findingNumber - right.findingNumber);
  return Object.fromEntries(rows.map(({ publicationNumber, findingNumber, state }) => {
    const shownBy = publications.shownByOf(publicationNumber);
    const outcome = state !== "unreviewed" ? state
      : kept.get(publicationNumber) === QUICK_ANSWER_TEST_WAITING && shownBy === null ? "waits"
        : !kept.has(publicationNumber) && shownBy === "automatic_showing" ? "shows"
          : `unexpected: kept ${String(kept.get(publicationNumber))}, shown by ${String(shownBy)}`;
    return [findingNumber, outcome];
  }));
}
const publicationOf = async (publications: InMemoryAtlasPublicationStore, findingNumber: number, cardNumber = 42) =>
  (await publications.inspect({ cardNumbers: [cardNumber] })).find((row) => row.findingNumber === findingNumber)!
    .publicationNumber;
const unreviewedList = async (publications: InMemoryAtlasPublicationStore) =>
  (await loadAtlasFindings(new InMemoryAtlasPageSource({ publications }), { filter: "unreviewed" })).findings
    .map(({ publicationNumber }) => publicationNumber);

// The final check ----------------------------------------------------------------------------------------------------

describe("the final check signs the findings tied to a declared safety claim (owner answer 490a with 2b)", () => {
  it("ties a finding whose sentence is a declared safety claim of direction safety", () => {
    const result = check(cardOf(SAFE), [SAFE_CLAIM]);
    expect(result.findings_card).toEqual({ status: "checked", problems: [], beyond_quick_answer: 1, public_value: "public" });
    expect(tiedPlaces(result)).toEqual(["1"]);
  });

  it("ties a finding whose sentence is a declared safety claim of direction harm, as it ties a safety one", () => {
    expect(tiedPlaces(check(cardOf(UNSAFE), [UNSAFE_CLAIM]))).toEqual(["1"]);
  });

  it("ties no benefit or harm finding whose sentence no safety claim declares, whatever its kind or direction", () => {
    expect(tiedPlaces(check(cardOf(BENEFIT), [SAFE_CLAIM]))).toEqual([]);
    expect(tiedPlaces(check(cardOf(HARM), [UNSAFE_CLAIM]))).toEqual([]);
  });

  it("ties one finding of two by its place on the card", () => {
    expect(tiedPlaces(check(cardOf(BENEFIT, SAFE), [SAFE_CLAIM]))).toEqual(["2"]);
  });

  it("ties a longer passage that holds the safety sentence, but not the paragraph's other sentence alone", () => {
    expect(tiedPlaces(check(cardOf(PASSAGE, NO_DOSE), [UNSAFE_CLAIM]))).toEqual(["1"]);
  });

  it("ties every finding when a declared safety sentence can't be found in the answer, which still passes", () => {
    const result = check(cardOf(BENEFIT, HARM), [SAFE_CLAIM, UNSHOWN_CLAIM]);
    expect(result.findings_card).toMatchObject({ status: "checked", problems: [] });
    expect(tiedPlaces(result)).toEqual(["1", "2"]);
  });

  it("ties every finding of an answer that declares no safety_claims, and none of one that declares an empty list", () => {
    expect(tiedPlaces(check(cardOf(BENEFIT, HARM), undefined))).toEqual(["1", "2"]);
    expect(tiedPlaces(check(cardOf(BENEFIT, HARM), []))).toEqual([]);
  });

  it("waits when parsing drops a safety declaration, even if another declaration survives", () => {
    const { basis: _basis, ...incomplete } = SAFE_CLAIM;
    for (const claims of [[incomplete], [UNSAFE_CLAIM, incomplete]]) {
      const result = check(cardOf(SAFE, BENEFIT), claims as SafetyClaim[]);
      expect(tiedPlaces(result)).toEqual(["1", "2"]);
    }
  });

  it("waits when the parser discards a misplaced safety list beside an empty top-level list", () => {
    const input = withCommunitySkip(request(cardOf(SAFE, BENEFIT), [], DRAFT));
    const misplaced = { ...input, later_inputs: { safety_claims: [SAFE_CLAIM] } };
    const first = finalizeResearch(misplaced, OPTIONS);
    const result = finalizeResearch({ ...misplaced, answer_draft: [input.answer_draft, ...first.caveats].join("\n\n") }, OPTIONS);
    expect(tiedPlaces(result)).toEqual(["1", "2"]);
  });

  // The review of 12 Dec 2026 (finding 2): a later_inputs that arrives as text or as a list is dropped whole, so a safety
  // list inside it was lost without a trace. A declaration is complete only as a top-level list kept whole, beside a
  // later_inputs that is absent, null or a plain object without a safety list of its own.
  /** The final check of a card of two findings with this top-level safety list and this later_inputs, as given. */
  const checkWithLater = (topLevelClaims: SafetyClaim[] | undefined, laterInputs: unknown) => {
    const base = withCommunitySkip(request(cardOf(SAFE, BENEFIT), topLevelClaims, DRAFT));
    // The reading entries go at the top level, so the fixture keeps later_inputs exactly as given.
    const call = (draft: string) => finalizeResearchUnwrapped(withSourceReading(
      { ...base, answer_draft: draft, later_inputs: laterInputs }, { topLevel: true, check: OPTIONS }), OPTIONS);
    return call([base.answer_draft, ...call(base.answer_draft!).caveats].join("\n\n"));
  };

  it("waits when a safety list sits inside a later_inputs sent as text or as a list, beside an empty top-level list", () => {
    const text = checkWithLater([], JSON.stringify({ safety_claims: [SAFE_CLAIM] }));
    expect(text.notes?.join(" ")).toContain("later_inputs: dropped");
    expect(tiedPlaces(text)).toEqual(["1", "2"]);
    const list = checkWithLater([], [{ safety_claims: [SAFE_CLAIM] }]);
    expect(list.notes?.join(" ")).toContain("later_inputs: dropped");
    expect(tiedPlaces(list)).toEqual(["1", "2"]);
  });

  it("waits whenever later_inputs carries a safety list of its own, or the top-level list is left out", () => {
    // In a later_inputs object, beside an empty top-level list (GPT's case), even when that list is empty too.
    expect(tiedPlaces(checkWithLater([], { safety_claims: [SAFE_CLAIM] }))).toEqual(["1", "2"]);
    expect(tiedPlaces(checkWithLater([], { safety_claims: [] }))).toEqual(["1", "2"]);
    // With no top-level list, in any form of later_inputs.
    for (const later of [{ safety_claims: [SAFE_CLAIM] }, JSON.stringify({ safety_claims: [SAFE_CLAIM] }), null]) {
      expect(tiedPlaces(checkWithLater(undefined, later)), JSON.stringify(later)).toEqual(["1", "2"]);
    }
    // A complete declaration beside a later_inputs that is null or holds other inputs ties as declared.
    expect(tiedPlaces(checkWithLater([SAFE_CLAIM], null))).toEqual(["1"]);
    expect(tiedPlaces(checkWithLater([SAFE_CLAIM], { findings_save: "on" }))).toEqual(["1"]);
    expect(tiedPlaces(checkWithLater([], null))).toEqual([]);
  });

  it("waits when a safety declaration was truncated at the list limit", () => {
    const claims = [...Array<SafetyClaim>(20).fill(UNSAFE_CLAIM), SAFE_CLAIM];
    expect(tiedPlaces(check(cardOf(SAFE, BENEFIT), claims))).toEqual(["1", "2"]);
  });

  it("preserves the tie at a link when its label also occurs as plain text", () => {
    const label = "Velorin is safe in this trial";
    const target = "velorin-target-reference";
    const card = cardOf({ ...SAFE, answer_quote: target }, BENEFIT);
    for (const copy of ["", ` ${label}.`]) {
      const draft = `The trial reported [${label}](${target}).${copy}\n\n${DRAFT}`;
      const result = check(card, [{ ...SAFE_CLAIM, quote: label }], draft);
      expect(result.findings_card).toMatchObject({ status: "checked" });
      expect(tiedPlaces(result), copy).toEqual(["1"]);
    }
  });

  it("leaves a finding found by one link's target untied from a safety quote in another link's text, apart", () => {
    // The review of 12 Dec 2026 (finding 3): quotes found in one paragraph only in different link forms tied, even
    // clearly apart. Now their places are compared as any others: each link counts as one place.
    const label = "Velorin is safe in this trial";
    const draft = `The trial page is [here](velorin-trial-target). Much later, the leaflet says [${label}](leaflet-ref).` +
      `\n\n${DRAFT}`;
    const result = check(cardOf({ ...SAFE, answer_quote: "velorin-trial-target" }, BENEFIT),
      [{ ...SAFE_CLAIM, quote: label }], draft);
    expect(result.findings_card).toMatchObject({ status: "checked" });
    expect(tiedPlaces(result)).toEqual([]);
  });

  it("leaves disjoint quotes in identical link text and target untied", () => {
    const draft = `The trial used [velorin:control](velorin:control).\n\n${DRAFT}`;
    expect(tiedPlaces(check(cardOf({ ...SAFE, answer_quote: "control" }),
      [{ ...SAFE_CLAIM, quote: "velorin" }], draft))).toEqual([]);
  });

  it("waits for every finding when the declared words occur only inside another word", () => {
    const result = check(cardOf(UNSAFE, BENEFIT), [{ ...SAFE_CLAIM, quote: "Safe for children under six." }]);
    expect(result.notes?.join(" ")).toContain("safety_claims[0]");
    expect(tiedPlaces(result)).toEqual(["1", "2"]);
  });

  it("uses a link edge as a word boundary at that occurrence only", () => {
    const draft = `Velorin remains stable[7](citation) in storage. Other samples were unstable.\n\n${DRAFT}`;
    const card = cardOf({ ...SAFE, answer_quote: "remains stable" }, { ...HARM, answer_quote: "samples were unstable" }, BENEFIT);
    const result = check(card, [{ ...SAFE_CLAIM, quote: "stable" }], draft);
    expect(tiedPlaces(result)).toEqual(["1"]);
  });

  it("handles repeated whole-word occurrences and keeps the finding in the last occurrence", () => {
    const repeated = "In this group";
    const last = "the final observation held";
    const draft = `${(`${repeated}. `).repeat(128)}${repeated}, ${last}.\n\n${DRAFT}`;
    const result = check(cardOf({ ...SAFE, answer_quote: `${repeated}, ${last}` }, BENEFIT),
      [{ ...SAFE_CLAIM, quote: repeated }], draft);
    expect(tiedPlaces(result)).toEqual(["1"]);
  });

  it("keeps overlapping copies of one quote out of per-occurrence span lists", () => {
    // The 128 overlapping matches make one continuous interval. Measure peak list length, independent of GC timing.
    const quote = "星星";
    const draft = `${"星".repeat(129)}.\n\n${DRAFT}`;
    const spanOfQuoteLength = (value: unknown): boolean => Array.isArray(value) && value.length === 2 &&
      Number.isInteger(value[0]) && value[1] === value[0] + quote.length;
    const push = Array.prototype.push;
    let longestList = 0;
    let result: FinalizeResearchOutput;
    try {
      Array.prototype.push = function (...items) {
        const length = Reflect.apply(push, this, items);
        if (spanOfQuoteLength(items[0]) && spanOfQuoteLength(this[0])) longestList = Math.max(longestList, length);
        return length;
      };
      result = check(cardOf({ ...SAFE, answer_quote: quote }, BENEFIT), [{ ...SAFE_CLAIM, quote }], draft);
    } finally {
      Array.prototype.push = push;
    }
    expect(longestList).toBeLessThan(128);
    expect(tiedPlaces(result)).toEqual(["1"]);
  });

  it("searches a paragraph for a long safety quote a bounded number of times, however many findings share it", () => {
    // The review of 12 Dec 2026 (finding 1): a card of five findings, 20 safety quotes of about 1,000 letters and one
    // paragraph holding the findings' sentences, a run of 30,000 of one letter and the 20 quotes as whole words kept the
    // final check busy for 6 to 7 seconds. Each pair of quotes searched the paragraph again, and each search compared
    // the whole quote at every place in the run. Counted, not timed: each search for one of the long quotes, through
    // String.prototype.indexOf, which the occurrence search uses.
    const words = Array.from({ length: 20 }, (_, index) => "a".repeat(1_000 - index));
    const sentences = [SAFE_IN_PREGNANCY, CLEARS_RASH, STINGS, UNSAFE_FOR_CHILDREN, NO_CHILD_DOSE].join(" ");
    const draft = `${sentences} ${"a".repeat(30_000)} ${words.join(" ")}.\n\n${DRAFT}`;
    const indexOf = String.prototype.indexOf;
    let searches = 0;
    let result: FinalizeResearchOutput;
    try {
      String.prototype.indexOf = function (this: string, ...args: Parameters<typeof indexOf>) {
        if (typeof args[0] === "string" && args[0].length >= 900) searches += 1;
        return Reflect.apply(indexOf, this, args);
      };
      result = check(cardOf(SAFE, BENEFIT, HARM, UNSAFE, NO_DOSE), words.map((quote) => ({ ...SAFE_CLAIM, quote })), draft);
    } finally {
      String.prototype.indexOf = indexOf;
    }
    expect(tiedPlaces(result)).toEqual([]);
    // 6,800 searches over the two checks as fixed; 80,286,400 before (both counted on 12 Dec 2026).
    expect(searches).toBeLessThan(20_000);
  }, 120_000);

  it("signs the tie only with a checked card, which a rejected card's receipt doesn't sign", () => {
    const rejected = check(cardOf({ ...BENEFIT, answer_quote: "A sentence the answer never gives." }), [SAFE_CLAIM]);
    expect(rejected.findings_card).toMatchObject({ status: "rejected" });
    expect(rejected.finalization_receipt).toBeDefined();
    const claims = claimsOf(rejected.finalization_receipt!);
    expect(claims).not.toHaveProperty("findings");
    expect(claims).not.toHaveProperty("sfy");
  });

  it("changes nothing else in the result: the same answer gives the same status, steps, notes and card check", () => {
    const tied = check(cardOf(SAFE), [SAFE_CLAIM]);
    const untied = check(cardOf({ ...SAFE, answer_quote: CLEARS_RASH }), [SAFE_CLAIM]);
    expect([tiedPlaces(tied), tiedPlaces(untied)]).toEqual([["1"], []]);
    const seen = ({ status, next_steps, next_step_kinds, notes, caveats, limits, findings_card }: FinalizeResearchOutput) =>
      ({ status, next_steps, next_step_kinds, notes, caveats, limits, findings_card });
    expect(seen(tied)).toEqual(seen(untied));
    // No new field: the tie is in the receipt only.
    // Inspect the visible fields and decoded state/round; a random MAC or compressed
    // token can happen to spell the three-letter receipt claim.
    const { visible, carried, round } = decodedFinalization({ ...tied, finalization_receipt: undefined }, SECRET);
    expect(JSON.stringify({ visible, carried, round })).not.toMatch(/sfy|safety_claim_findings/u);
  });
});

// Showing at once, with the setting on --------------------------------------------------------------------------------

describe("saved findings shown at once, while a finding tied to a safety claim waits (setting on)", () => {
  it("keeps a safety claim for the quick-answer test: published unreviewed, kept, off the list, listed by list_kept", async () => {
    const h = library(true);
    await expect(h.checkAndSave(cardOf(SAFE), [SAFE_CLAIM])).resolves.toMatchObject({ status: "saved", card_id: "ARF-0042" });
    expect(await outcomes(h.publications)).toEqual({ 1: "waits" });
    const waiting = await publicationOf(h.publications, 1);
    const [row] = await h.publications.inspect({ cardNumbers: [42] });
    expect(row).toMatchObject({ publicationNumber: waiting, state: "unreviewed" });
    expect(await h.publications.inspectKept()).toEqual([
      expect.objectContaining({ publicationNumber: waiting, state: "unreviewed", reason: QUICK_ANSWER_TEST_WAITING }),
    ]);
    // Not on the pages' list of findings not checked by supervisors yet.
    expect(await unreviewedList(h.publications)).not.toContain(waiting);
    // The daily test's step 1 finds it (docs/atlas-quick-answer-test.md).
    const listed = await new AtlasKeptReview({ publications: h.publications, now: clock }).run({ action: "list_kept" });
    expect(listed.kept?.items).toEqual([
      expect.objectContaining({ publication: waiting, state: "unreviewed", kept: true, reason: QUICK_ANSWER_TEST_WAITING }),
    ]);
    // It keeps its own page and its place in the research lookup, as every finding waiting for the test does.
    const source = new InMemoryAtlasPageSource({ publications: h.publications });
    expect((await loadAtlasFinding(source, waiting))?.finding.kept).toBe(true);
    expect((await loadAtlasFindings(source, { includeKept: true })).findings.map(({ publicationNumber }) =>
      publicationNumber)).toContain(waiting);
  });

  it("shows a benefit finding at once, as shown automatically and labelled not checked by supervisors yet", async () => {
    const h = library(true);
    await h.checkAndSave(cardOf(BENEFIT), [SAFE_CLAIM]);
    expect(await outcomes(h.publications)).toEqual({ 1: "shows" });
    const shown = await publicationOf(h.publications, 1);
    expect(h.publications.shownByOf(shown)).toBe("automatic_showing");
    expect(await h.publications.inspectKept()).toEqual([]);
    expect(await unreviewedList(h.publications)).toContain(shown);
    const page = renderAtlasFinding((await loadAtlasFinding(new InMemoryAtlasPageSource({ publications: h.publications }),
      shown))!);
    expect(page).toContain(NOT_CHECKED_LABEL);
    expect(NOT_CHECKED_LABEL).toBe("Not checked by supervisors yet");
  });

  it("shows a harm finding at once when its sentence is no declared safety claim", async () => {
    const h = library(true);
    await h.checkAndSave(cardOf(HARM), [UNSAFE_CLAIM]);
    expect(await outcomes(h.publications)).toEqual({ 1: "shows" });
  });

  it("keeps a harm-direction safety claim for the test, as it keeps a safety one", async () => {
    const h = library(true);
    await h.checkAndSave(cardOf(UNSAFE), [UNSAFE_CLAIM]);
    expect(await outcomes(h.publications)).toEqual({ 1: "waits" });
  });

  it("keeps the tied finding of a card and shows the other", async () => {
    const h = library(true);
    await h.checkAndSave(cardOf(BENEFIT, SAFE), [SAFE_CLAIM]);
    expect(await outcomes(h.publications)).toEqual({ 1: "shows", 2: "waits" });
  });

  it("publishes a mixed card and its waiting state atomically on failure and receipt retry", async () => {
    const h = library(true);
    const card = cardOf(BENEFIT, SAFE);
    const receipt = signedReceipt(card, { sfy: ["2"] });
    const publish = h.publications.publish.bind(h.publications);
    const keep = h.publications.keep.bind(h.publications);
    // Fail the write that records the initial wait. A split implementation reaches keep after publication.
    let failWrite = true;
    let firstVisible: string[] | undefined;
    h.publications.keep = async (input) => {
      if (failWrite) throw new Error("injected waiting write failure");
      return keep(input);
    };
    h.publications.publish = async (input) => {
      if (failWrite && input.keepNewUnshownFor !== undefined) {
        throw new Error("injected waiting write failure");
      }
      const rows = await publish(input);
      firstVisible ??= await unreviewedList(h.publications);
      return rows;
    };
    await h.save(card, receipt);
    expect(await unreviewedList(h.publications)).toEqual([]);
    expect(await h.publications.inspectKept()).toEqual([]);
    failWrite = false;
    await h.save(card, receipt);
    const shown = await publicationOf(h.publications, 1);
    const waiting = await publicationOf(h.publications, 2);
    expect(firstVisible).toEqual([shown]);
    expect(await unreviewedList(h.publications)).toEqual([shown]);
    expect(await h.publications.inspectKept()).toMatchObject([{ publicationNumber: waiting, reason: QUICK_ANSWER_TEST_WAITING }]);
    await h.publications.keep({ publicationNumbers: [waiting], atlasNumbers: [], keep: false, reason: null,
      at: NOW.toISOString(), route: { by: "owner_action" } });
    await h.save(card, receipt);
    expect(await h.publications.inspectKept()).toEqual([]);
    expect(h.publications.shownByOf(waiting)).toBe("owner_action");
  });

  it("keeps a longer passage that only partly overlaps the safety sentence (the cost the owner accepted)", async () => {
    const h = library(true);
    await h.checkAndSave(cardOf(PASSAGE, NO_DOSE), [UNSAFE_CLAIM]);
    expect(await outcomes(h.publications)).toEqual({ 1: "waits", 2: "shows" });
  });

  it("keeps every finding when a declared safety sentence can't be found in the answer", async () => {
    const h = library(true);
    await h.checkAndSave(cardOf(BENEFIT, HARM), [SAFE_CLAIM, UNSHOWN_CLAIM]);
    expect(await outcomes(h.publications)).toEqual({ 1: "waits", 2: "waits" });
  });

  it("shows every finding of an answer with no safety claims", async () => {
    const h = library(true);
    await h.checkAndSave(cardOf(BENEFIT, HARM), []);
    expect(await outcomes(h.publications)).toEqual({ 1: "shows", 2: "shows" });
  });

  it("withdraws a replaced card as before, and keeps the corrected card's tied finding while its other shows", async () => {
    const h = library(true);
    await h.checkAndSave(cardOf(BENEFIT), [SAFE_CLAIM]);
    expect(await outcomes(h.publications)).toEqual({ 1: "shows" });
    const corrected = cardOf(SAFE, { ...BENEFIT, claim: `${BENEFIT.claim} It held at the trial's end too.` });
    await expect(h.checkAndSave(corrected, [SAFE_CLAIM])).resolves.toMatchObject({ status: "saved", card_id: "ARF-0043",
      replaced_count: 1 });
    const [old] = await h.publications.inspect({ cardNumbers: [42] });
    expect(old).toMatchObject({ state: "withdrawn", withdrawnBecause: "card_replaced" });
    expect(await outcomes(h.publications, 43)).toEqual({ 1: "waits", 2: "shows" });
  });
});

// The save's receipts ------------------------------------------------------------------------------------------------

describe("what the save reads of the receipt's tie", () => {
  it("keeps every finding of a card whose receipt is from before the tie was signed", async () => {
    const h = library(true);
    const card = cardOf(SAFE, BENEFIT);
    await expect(h.save(card, signedReceipt(card))).resolves.toMatchObject({ status: "saved" });
    expect(await outcomes(h.publications)).toEqual({ 1: "waits", 2: "waits" });
  });

  it("keeps every finding when the signed places don't read as places on the card", async () => {
    for (const sfy of [["3"], ["0"], ["x"], ["1", "12"]]) {
      const h = library(true);
      const card = cardOf(SAFE, BENEFIT);
      await h.save(card, signedReceipt(card, { sfy }));
      expect(await outcomes(h.publications), JSON.stringify(sfy)).toEqual({ 1: "waits", 2: "waits" });
    }
    expect(safetyClaimFindingsFromReceipt(undefined, 2)).toBeUndefined();
    expect(safetyClaimFindingsFromReceipt([], 2)).toEqual(new Set());
    expect(safetyClaimFindingsFromReceipt(["2"], 2)).toEqual(new Set([1]));
    expect(safetyClaimFindingsFromReceipt("1", 2)).toEqual(new Set([0]));
  });

  it("maps the tie past a finding drawn from YouTube comments, which is left out of the stored card and held", async () => {
    const commented = "People commenting on velorin videos reported less itching after a week.";
    const youtube = { ...BENEFIT, claim: commented, answer_quote: commented };
    const h = library(true);
    const card = cardOf(BENEFIT, youtube, SAFE);
    // The check's places: the second is held as drawn from YouTube comments, the third is tied.
    await expect(h.save(card, signedReceipt(card, { held: ["2"], sfy: ["3"] }))).resolves.toMatchObject({
      status: "saved", card_id: "ARF-0042" });
    // The stored card holds the first and the third, as its findings 1 and 2: its second waits.
    expect(await outcomes(h.publications)).toEqual({ 1: "shows", 2: "waits" });
    const [second] = (await h.publications.inspect({ cardNumbers: [42] })).filter(({ findingNumber }) => findingNumber === 2);
    expect(second!.published?.claim).toBe(SAFE.claim);
    expect(h.held.snapshot().map(({ cardNumber, findingNumber, claim }) => [cardNumber, findingNumber, claim]))
      .toEqual([[42, 2, youtube.claim]]);
  });
});

// With the setting off -----------------------------------------------------------------------------------------------

describe("with the setting off, nothing new shows", () => {
  it("keeps every finding for the test with the same store calls, whatever the receipt signs", async () => {
    const callsFor = async (claims: Record<string, string | string[]>) => {
      const h = library(false);
      const card = cardOf(SAFE, BENEFIT);
      await expect(h.save(card, signedReceipt(card, claims))).resolves.toMatchObject({ status: "saved" });
      expect(await outcomes(h.publications), JSON.stringify(claims)).toEqual({ 1: "waits", 2: "waits" });
      return h.calls;
    };
    const tied = await callsFor({ sfy: ["1"] });
    expect(await callsFor({ sfy: [] })).toEqual(tied);
    expect(await callsFor({})).toEqual(tied);
    // One publication of the card's findings with no route, then one keeping of all of them, as on main.
    expect(tied.map(({ call }) => call)).toEqual(["publish", "keep"]);
    expect(JSON.stringify(tied[0]!.input)).not.toContain("shownBy");
    expect(tied[1]!.input).toMatchObject({ atlasNumbers: [], keep: true, reason: QUICK_ANSWER_TEST_WAITING,
      at: NOW.toISOString() });
    expect([...(tied[1]!.input as { publicationNumbers: string[] }).publicationNumbers].sort()).toEqual(["P-1001", "P-1002"]);
  });

  it("keeps the findings of a checked answer with a safety claim and without one alike", async () => {
    const h = library(false);
    await h.checkAndSave(cardOf(BENEFIT, SAFE), [SAFE_CLAIM]);
    expect(await outcomes(h.publications)).toEqual({ 1: "waits", 2: "waits" });
    expect(await unreviewedList(h.publications)).toEqual([]);
  });
});

// The receipt's size -------------------------------------------------------------------------------------------------

/**
 * A finalization receipt's claims at the size a large, realistic save reaches: a five-finding card whose findings each
 * cite ten sources, give three backing lines with their sections at full length, twenty forum threads and three named
 * videos, built on twenty Atlas findings; sfy as given.
 */
function largeFinalizationClaims(sfy: string[] | undefined): Record<string, string | string[]> {
  const findings = [1, 2, 3, 4, 5];
  const section = "Results: adverse events by group over the first twelve weeks of follow-up, table";
  return {
    status: "ready_with_limits", community: "researched", receipts: "84", videos: "6", depth: "deep",
    target: researchTargetDigest(TARGET), coverage: "none", open_leads: "6", validated: "20", leads: "10",
    limits: "9", unverified: "0", answer: "a".repeat(64), findings: "b".repeat(64),
    bases: findings.map(() => "full_text_audit.bounded_absence.forum_read"),
    ...(sfy === undefined ? {} : { sfy }),
    atlas: Array.from({ length: 20 }, (_, index) => `F-${1001 + index}:contradicts`),
    rd: findings.flatMap((finding) => Array.from({ length: 10 }, (_, place) =>
      `${finding}.${place + 1}:full_text_audited:internally_inconsistent`)),
    bl: findings.flatMap((finding) => [1, 2, 3].map((line) => `${finding}.${line}:ff:full_text`)),
    bs: findings.flatMap((finding) => [1, 2, 3].flatMap((line) =>
      ["s", "c"].map((which) => `${finding}.${line}.${which}:${section}`))),
    ft: findings.flatMap((finding) => Array.from({ length: 20 }, (_, place) =>
      `${finding}.${place + 1}:VelorinRashSupport`)),
    fl: findings.flatMap((finding) => Array.from({ length: 20 }, (_, place) => `${finding}.${place + 1}`)),
    nv: findings.flatMap((finding) => [1, 2, 3].map((video) => `${finding}.velorin${finding}v${video}ab`)),
  };
}

describe("the receipt's size", () => {
  it("fits a five-finding card with every finding tied, from the final check itself", () => {
    const result = check(cardOf(BENEFIT, HARM, SAFE, UNSAFE, NO_DOSE), undefined);
    expect(tiedPlaces(result)).toEqual(["1", "2", "3", "4", "5"]);
    expect(result.finalization_receipt!.length).toBeLessThanOrEqual(RESEARCH_RECEIPT_MAX_CHARACTERS);
  });

  it("fits a large, realistic receipt, to which the tie adds 14 characters at most", () => {
    const sign = (sfy: string[] | undefined) =>
      issueResearchReceipt("finalization", largeFinalizationClaims(sfy), { secret: SECRET, now: clock });
    const tied = sign(["1", "2", "3", "4", "5"]);
    // Measured with the receipt code of this build: 10,609 characters of 32,768.
    expect(tied.length).toBeLessThanOrEqual(RESEARCH_RECEIPT_MAX_CHARACTERS);
    expect(tied.length - sign(undefined).length).toBe(",sfy=1+2+3+4+5".length);
    expect(sign([]).length - sign(undefined).length).toBe(",sfy=+".length);
    expect(safetyClaimFindingsFromReceipt(claimsOf(tied).sfy, 5)).toEqual(new Set([0, 1, 2, 3, 4]));
    expect(safetyClaimFindingsFromReceipt(claimsOf(sign([])).sfy, 5)).toEqual(new Set());
  });
});

// Where nothing changes ----------------------------------------------------------------------------------------------

describe("where nothing changes", () => {
  // The frozen tool lists are compared byte for byte by tests/frozen-tool-lists.test.ts: no input or output changes.

  it("shows a finding that names a person at once, as any other (owner answer 352b)", async () => {
    const named = "Dr. Imra Velt, an invented dermatologist, reports that velorin eased the rash in her clinic.";
    const person = { ...BENEFIT, claim: named, answer_quote: named };
    const h = library(true);
    const card = cardOf(person, BENEFIT);
    await h.save(card, signedReceipt(card, { sfy: [] }));
    expect(await outcomes(h.publications)).toEqual({ 1: "shows", 2: "shows" });
  });

  it("still holds a held finding, tied or not, and keeps nothing held", async () => {
    const h = library(true);
    const card = cardOf({ ...SAFE, why_not_usual: "As ARF-0142 also found." }, BENEFIT);
    await h.save(card, signedReceipt(card, { sfy: ["1"] }));
    expect(await outcomes(h.publications)).toEqual({ 1: "held", 2: "shows" });
    const [held] = (await h.publications.inspect({ cardNumbers: [42] })).filter(({ findingNumber }) => findingNumber === 1);
    expect(held).toMatchObject({ heldBecause: ["card_reference"] });
    expect(h.publications.shownByOf(held!.publicationNumber)).toBeNull();
    expect(await h.publications.inspectKept()).toEqual([]);
  });

  it("leaves Gemini's final check as it is: it takes no findings card and no safety claims, so it signs no tie", () => {
    expect(Object.keys(GEMINI_FINAL_CHECK_INPUT.shape).sort())
      .toEqual(["answer_draft", "key_sources", "receipts", "run", "sections"]);
  });
});


it("lists a missing earlier checked finding only for a later turn of the same development research", () => {
  const options = { ...OPTIONS, openWork: true, plainAnswer: { account: "synthetic", note: false } };
  const input = withCommunitySkip(request(cardOf(BENEFIT, HARM), [], DRAFT));
  const first = finalizeResearch(input, options);
  expect(first.findings_card.status).toBe("checked");
  expect(first.carried?.work_findings?.current).toHaveLength(2);
  const next = { ...withCommunitySkip(request(cardOf(BENEFIT), [], DRAFT.replace(STINGS, ""))),
    carried_state: first.carry_forward };
  const missing = "An earlier checked finding has no matching quote. Check for a paraphrase, an omission or a statement taken back.";
  const notes = (result: FinalizeResearchOutput) => result.notes?.join("\n") ?? "";
  const missingResult = finalizeResearch(next, options);
  expect(["ready", "ready_with_limits"]).toContain(missingResult.status);
  expect(notes(missingResult)).toContain(missing);
  for (const answer_draft of [DRAFT, DRAFT.replace(STINGS, "- **" + STINGS + "**")]) {
    const restored = finalizeResearch({ ...next, answer_draft }, options);
    expect(["ready", "ready_with_limits"]).toContain(restored.status);
    expect(notes(restored)).not.toContain(missing);
  }
  const corrected = { ...next, corrections: [{ retracted: STINGS, change: "The earlier claim was withdrawn." }] };
  const correctedResult = finalizeResearch(corrected, options);
  expect(["ready", "ready_with_limits"]).toContain(correctedResult.status);
  expect(notes(correctedResult)).not.toContain(missing);
  const sameRoundResult = finalizeResearch({ ...next, round_token: first.round_token }, options);
  expect(["ready", "ready_with_limits"]).toContain(sameRoundResult.status);
  expect(notes(sameRoundResult)).not.toContain(missing);
  expect(notes(finalizeResearch(next, { ...options, plainAnswer: { account: "other", note: false } }))).not.toContain(missing);
  expect(notes(finalizeResearch({ ...next, carried_state: first.carry_forward + "X" }, options))).not.toContain(missing);
});

it("keeps a two-sentence French finding quiet through list and emphasis changes", () => {
  const options = { ...OPTIONS, openWork: true, plainAnswer: { account: "synthetic-fr", note: false } };
  const french = "Dans cet essai fictif, la crème piquait davantage. Les résultats restent incertains.";
  const first = finalizeResearch(withCommunitySkip(request(cardOf(BENEFIT, { ...HARM, answer_quote: french }),
    [], DRAFT.replace(STINGS, french))), options);
  expect(first.findings_card.status).toBe("checked");
  expect(first.carried?.work_findings?.current).toHaveLength(2);
  const next = { ...withCommunitySkip(request(cardOf(BENEFIT), [],
    DRAFT.replace(STINGS, "- **Dans cet essai fictif, la crème piquait davantage.** Les résultats restent incertains."))),
    carried_state: first.carry_forward };
  const result = finalizeResearch(next, options);
  expect(["ready", "ready_with_limits"]).toContain(result.status);
  expect(result.notes?.join("\n") ?? "").not.toContain("earlier checked finding");
  const omitted = finalizeResearch({ ...next, answer_draft: DRAFT.replace(STINGS, "") }, options);
  expect(["ready", "ready_with_limits"]).toContain(omitted.status);
  const line = omitted.notes?.find((note) => note.includes("An earlier checked finding has no matching quote."));
  expect(line).toContain("Check for a paraphrase, an omission or a statement taken back.");
  expect(line).not.toContain(french);
});

// Owner answer 195: these checks advise the model; only the five named integrity checks block.
import {
  advisoryNotes as allNotes, assertNextStepsContract, COMMUNITY_WITHOUT_RECEIPT,
  notesApartFromCommunityReminders as advisoryNotes
} from "./helpers/finalize-next-steps-contract.js";
import { atlasLookupFixture } from "./helpers/atlas-lookup-fixture.js";
import { withSourceReading } from "./helpers/source-reading.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  finalizeResearch, finalizeResearchRuntimeInputSchema, forumThreadDigest, TOOL_LIST_REFRESH_HINT,
  type FinalizeResearchInput
} from "../apps/research-mcp/src/research-finalization-gate.js";
import {
  discoveryQueryDigest, issueResearchReceipt, researchTargetDigest, verifyResearchReceipt
} from "../apps/research-mcp/src/research-receipts.js";
import { forumPageDigest, forumSiteDigest } from "../apps/research-mcp/src/forum-thread-links.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { FIRST_PASS_OPEN_CHECKS_GUIDANCE } from "../apps/research-mcp/src/final-check-messages.js";

const SECRET = "community-report-identity-test-secret-0123456789";
const TARGET = "Form A and form B community reports";
const DOI = "10.1000/forms";
const QUOTE = "The reports describe form A compared with form B.";
const FINDINGS = {
  benefit_reports: "One person reported improvement.", no_effect_reports: "One reported no change.",
  adverse_reports: "No harms were reported.", effect_on_answer: "These reports cannot establish an effect."
};
type Search = NonNullable<FinalizeResearchInput["community_searches"]>[number];
type Identity = NonNullable<Search["report_identity"]>[number];
type Claim = NonNullable<FinalizeResearchInput["comparison_claims"]>[number];
const identity = (overrides: Partial<Identity> = {}): Identity => ({
  exposure: "form A", reports_read: 4, firsthand_exact: 1, exposure_unclear: 1,
  other_exposure: 1, not_firsthand: 1, measured_after: 0, ...overrides
});
const claim = (a: number | null = 1, b: number | null = 1, unitA: string | null = "mg", unitB: string | null = "mg"): Claim => ({
  quote: QUOTE, arms: [{ exposure: "form A", dose: a, unit: unitA }, { exposure: "form B", dose: b, unit: unitB }],
  same_people: true
});
const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
  issueResearchReceipt(kind, claims, { secret: SECRET });
function base(overrides: Partial<FinalizeResearchInput> = {}): FinalizeResearchInput {
  const searches: Search[] = ["Mineral Forum", "Longevity Forum"].map((community, i) => ({
    community, platform: "forum", queries: [TARGET], threads_read: [{ url: `https://forum${i}.example/forms` }],
    thread_selection: "all_found", report_identity: [identity()], ...FINDINGS, answer_quotes: { ...FINDINGS }
  }));
  return {
    receipts: [atlasLookupFixture(TARGET, { secret: SECRET }), sign("study_audit", { id: DOI, status: "complete_no_unresolved_fields" }),
      sign("treatment_coverage", { boundary: "ledger_consistent_for_synthesis", lock: "pass", broad: true,
        target: researchTargetDigest(TARGET) })],
    research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared", community_evidence: "researched",
    full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates declarations, not source searches." },
    lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
    commercial_review_applicability: { status: "not_applicable", reason: "Synthetic comparisons do not concern a commercial product." },
    intervention_identity: { status: "not_applicable", reason: "No coded or multi-ingredient study intervention." },
    key_sources: [{ id: DOI, status: "validated", funding: "lesser_tie" as const, read_depth: "partial_text", answer_marker: "Study" }],
    principal_communities: searches.map(({ community: name, platform }) => ({ name, platform })),
    community_searches: searches, absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [],
    mechanism_claims: [], recommendations: [],
    answer_draft: `[Study](https://doi.org/${DOI}) describes the exposures. ${QUOTE}\n\n` + searches.map((s) =>
      `On [${s.community}](${s.threads_read[0]!.url}): ${Object.values(FINDINGS).join(" ")}`).join("\n\n"),
    ...overrides
  };
}
// An answer that compares the forms lists each plausible class of treatment, searched by name (owner answer 153a): here
// one class, searched in PubMed and reported in a sentence of its own.
const CLASS_QUERY = "mineral forms supplementation";
const CLASS_SENTENCE = "A PubMed search for mineral forms found only the study above.";
function compared(overrides: Partial<FinalizeResearchInput> = {}): FinalizeResearchInput {
  const input = base({ treatment_choice: "compared", ...overrides });
  return {
    ...input,
    receipts: [...input.receipts, sign("literature_search", { src: "pubmed", q: discoveryQueryDigest([CLASS_QUERY]), ret: 1, n: 1 })],
    option_classes: [{ option_class: "mineral forms", state: "researched", search_query: CLASS_QUERY, answer_quote: CLASS_SENTENCE }],
    answer_draft: `${input.answer_draft}\n\n${CLASS_SENTENCE}`,
    // AskRigor#527: the fixture isolates the comparison declarations, so it declares no open request.
    open_discovery: { open: false }
  };
}
const run = (input: FinalizeResearchInput) =>
  assertNextStepsContract(finalizeResearch(withSourceReading(input, { check: { secret: SECRET } }), { secret: SECRET }));
const checked = (input: FinalizeResearchInput) => {
  const first = run(input);
  return run({ ...input, answer_draft: `${input.answer_draft}\n\n${first.caveats.join(" ")}` });
};
// An emergency before triage skips the community search with no caveat; no_real_world_outcome would add one (owner
// question 125), and with it a limit.
const noForum = () => base({
  community_evidence: "not_relevant", not_relevant_basis: "emergency_before_triage",
  not_relevant_reason: "Synthetic emergency before triage.",
  principal_communities: undefined, community_searches: undefined
});
const zeroCaveat = "No one in this community described their own use of what was asked about, so its reports are not evidence about it. Community: Mineral Forum. Asked about: form A.";
const sumStep = "report_identity for form A in Mineral Forum does not add up: the four classes must add up to reports_read, and measured_after cannot exceed firsthand_exact.";
const doseLimit = "The comparison of form A with form B rests on reports whose doses differ or were not given; say it cannot show which works better.";
const missingDose = "Reports comparing two options did not give both doses, so they cannot show which works better at the same dose: form A; form B.";

afterEach(() => vi.unstubAllEnvs());

it("W145: a passing first-pass wire keeps an existing community gap, repair note and unopened source without generating new copies", async () => {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
  const unopened = "10.1000/w145-unopened";
  const retry = "10.1000/w145-retry";
  const input = base({ research_depth: "first_pass" });
  input.community_searches!.push({
    community: "Unreached Example Forum", platform: "forum", queries: [TARGET], threads_read: [],
    url: "https://unreached.example/", access_boundary: "blocked"
  });
  input.receipts.push(sign("full_text_lead", { doi: unopened, state: "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH" }),
    sign("full_text_route_failure", { doi: retry, pmcid: "PMC9990001", routes: ["europe_pmc"],
      http: ["500"], state: "PROVIDER_UNAVAILABLE", t: "1" }));
  input.key_sources.push({ id: unopened, answer_marker: "Unopened paper", status: "lead_only", funding: "lesser_tie", read_depth: "partial_text" },
    { id: retry, answer_marker: "Retry paper", status: "lead_only", funding: "lesser_tie", read_depth: "partial_text" });
  input.answer_draft += `\n\n[Unopened paper](https://doi.org/${unopened}) and [Retry paper](https://doi.org/${retry}) remain leads, not audited evidence.`;
  const syntheticPrivate = "Invented private name Rowan Example and an invented personal report";
  const longPrivate = (syntheticPrivate + " " + "private example ".repeat(7)).trim();
  const leads = [
    { direction: "community" as const, topic: "Unreached Example Forum", why: "Could alter the account of reports." },
    { direction: "studies" as const, topic: "Unopened paper", why: "Could overturn the comparison." },
    { direction: "studies" as const, topic: "Retry paper", why: "Could change confidence." },
    { direction: "studies" as const, topic: "Trivial detail", why: "Only trivia." },
    { direction: "studies" as const, topic: longPrivate, why: "A synthetic personal detail, not a finding." },
    { direction: "studies" as const, topic: "長期の研究", why: "結論が変わる可能性がある。" },
  ];
  const checkedInput = { ...input, answer_draft: input.answer_draft + "\n\n" + run(input).caveats.join(" ") };
  const server = createAskRigorServer("standard");
  const client = new Client({ name: "w145-gaps", version: "1" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const call = (fields: Partial<FinalizeResearchInput>) => client.callTool({ name: "finalize_research",
      arguments: withSourceReading({ ...checkedInput, ...fields }, { check: { secret: SECRET } }) });
    const ordinary = await call({});
    const withLeads = await call({ open_leads: leads });
    for (const response of [ordinary, withLeads]) {
      const result = response.structuredContent!;
      expect(result.status, JSON.stringify(result.next_steps)).toBe("ready_with_limits");
      expect(result.next_steps).toEqual([]);
      const limits = result.limits as string[];
      const notes = result.notes as string[];
      const text = response.content.flatMap(block => block.type === "text" ? [block.text] : [])[0]!;
      expect(limits).toContain("A community not read here: Unreached Example Forum. Reports there are not included.");
      expect(limits.some(limit => limit.includes(unopened) && limit.includes("no open copy"))).toBe(true);
      expect(notes.some(note => note.includes(retry) && note.includes("call acquire_open_full_text again"))).toBe(true);
      expect(notes.filter(note => note === FIRST_PASS_OPEN_CHECKS_GUIDANCE)).toHaveLength(1);
      expect(text.split("\n").filter(line => line === "- " + FIRST_PASS_OPEN_CHECKS_GUIDANCE)).toHaveLength(1);
      expect(FIRST_PASS_OPEN_CHECKS_GUIDANCE).not.toContain("Unreached Example Forum");
      expect(FIRST_PASS_OPEN_CHECKS_GUIDANCE).not.toContain(unopened);
      expect(FIRST_PASS_OPEN_CHECKS_GUIDANCE).not.toContain(retry);
      expect(FIRST_PASS_OPEN_CHECKS_GUIDANCE).not.toContain(syntheticPrivate);
      expect(FIRST_PASS_OPEN_CHECKS_GUIDANCE).toContain("explain each gap only once");
      expect(JSON.stringify(limits)).not.toContain(syntheticPrivate);
      expect(JSON.stringify(notes)).not.toContain(syntheticPrivate);
    }
    expect(withLeads.structuredContent!.limits).toEqual(ordinary.structuredContent!.limits);
    expect(withLeads.structuredContent!.notes).toEqual(ordinary.structuredContent!.notes);
    expect(withLeads.structuredContent!.research_plan).toMatchObject({ open_leads: leads });
  } finally {
    await client.close();
    await server.close();
  }
});

describe("forum report identity", () => {
  it("asks for the declaration and the connector refresh once", () => {
    const input = base();
    delete input.community_searches![0]!.report_identity;
    const result = checked(input);
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result)).toEqual([
      "community_searches for Mineral Forum reads threads without report_identity: for each exposure the answer draws on, count the reports you read: firsthand use of exactly it, form not stated, something else, and advice or hearsay, with how many gave a measurement after the change.",
      TOOL_LIST_REFRESH_HINT
    ]);
  });
  it.each([
    { reports_read: 3 }, { measured_after: 2 }, { firsthand_exact: 0, reports_read: 2 }
  ])("rejects inconsistent counts without emitting their line or zero caveat: %j", (counts) => {
    const input = base();
    input.community_searches![0]!.report_identity = [identity(counts)];
    const result = checked(input);
    expect(advisoryNotes(result)).toEqual([sumStep]);
    expect(result.must_report.some((line) => line.startsWith("Mineral Forum, form A:"))).toBe(false);
    expect(result.limits).not.toContain(zeroCaveat);
  });
  it("reports the exact count line, including zero measurements", () => {
    const result = checked(base());
    expect(result.status, advisoryNotes(result).join("\n")).toBe("ready_with_limits");
    expect(result.must_report).toContain("Mineral Forum, form A: 4 report(s) read; 1 firsthand report(s) of exactly this, 0 with a measurement after the change; 1 that don't say which form or product, 1 about something else and 1 advice or hearsay, not counted.");
    expect(result.limits).not.toContain(zeroCaveat);
  });
  it("requires the zero-firsthand limit and caveat, including all-zero reports", () => {
    const input = base();
    input.community_searches![0]!.report_identity = [identity({ reports_read: 0, firsthand_exact: 0,
      exposure_unclear: 0, other_exposure: 0, not_firsthand: 0 })];
    const first = run(input);
    expect(first.status).toBe("ready_with_limits");
    expect(first.limits).toContain(zeroCaveat);
    expect(first.limits).toContain(zeroCaveat);
    expect(first.must_report).toContain("Mineral Forum, form A: 0 report(s) read; 0 firsthand report(s) of exactly this, 0 with a measurement after the change; 0 that don't say which form or product, 0 about something else and 0 advice or hearsay, not counted.");
    expect(checked(input).status).toBe("ready_with_limits");
  });
  it("does not require report identity when no thread was read", () => {
    const input = base();
    input.community_searches![0] = { community: "Mineral Forum", platform: "forum", queries: [TARGET],
      threads_read: [], url: "https://forum0.example/", access_boundary: "retrieval_failed" };
    expect(checked(input).status).toBe("ready_with_limits");
  });
  it("keeps review sites on review_corpora and item_identity", () => {
    const input = base();
    input.community_searches![0]!.platform = "review_site";
    input.principal_communities![0]!.platform = "review_site";
    input.community_searches![0]!.review_corpora = [{ product: "form A", reviews_read: 4, selection: "all",
      outcome_search: { queries: [TARGET], directions: ["benefit", "no_effect", "worse"] },
      item_identity: { exact_product: 4, variant_unresolved: 0, other_variant_excluded: 0 } }];
    const result = checked(input);
    expect(advisoryNotes(result)).toContain("community_searches for Mineral Forum gives report_identity, which is for threads outside review sites: review sites use review_corpora.");
    expect(result.must_report.some((line) => line.startsWith("Mineral Forum, form A: 4 report(s) read;"))).toBe(false);
    delete input.community_searches![0]!.report_identity;
    expect(advisoryNotes(checked(input)).some((step) => step.includes("report_identity"))).toBe(false);
  });
});

describe("comparisons with declared doses", () => {
  it("requires the declaration with a compared answer and threads read, and accepts an empty list", () => {
    const input = compared();
    expect(advisoryNotes(checked(input))).toEqual([
      "Give comparison_claims: each comparison the answer draws from forum reports, with both sides' daily doses as numbers, or an empty list if it draws none.", TOOL_LIST_REFRESH_HINT
    ]);
    expect(checked({ ...input, comparison_claims: [] }).status).toBe("ready_with_limits");
  });
  it("does not require comparisons for an uncompared answer, absent draft, unread threads or review sites alone", () => {
    expect(checked(base()).status).toBe("ready_with_limits");
    const absentDraft = run(base({ treatment_choice: "compared", answer_draft: undefined }));
    expect(advisoryNotes(absentDraft).some((step) => step.includes("comparison_claims"))).toBe(false);
    for (const platform of ["forum", "review_site"] as const) {
      const input = compared();
      for (const s of input.community_searches!) {
        s.platform = platform;
        if (platform === "forum") s.threads_read = [];
      }
      expect(advisoryNotes(run(input)).some((step) => step.includes("comparison_claims"))).toBe(false);
    }
  });
  it("checks the comparison quote against the shown answer", () => {
    const input = base({ comparison_claims: [{ ...claim(), quote: "A sentence absent from the answer." }] });
    expect(advisoryNotes(checked(input))).toEqual([
      "comparison_claims[0] gives text the answer does not show: copy each sentence exactly from answer_draft."
    ]);
  });
  it.each([
    [1, 1, "mg", "mg"], [1, 1000, "g", "mg"], [2, 2, "capsules", "capsules"],
    [2, 2, " Capsules ", "CAPSULES"], [1000, 1, "mcg", "mg"], [1000, 1, "µg", "mg"],
    [1000, 1, "μg", "mg"], [1000, 1, "ug", "mg"], [0, 0, "g", "mg"],
    [1, 1 + 5e-10, "mg", "mg"]
  ] as const)("accepts comparable daily doses %s %s %s %s", (a, b, unitA, unitB) => {
    const result = checked(base({ comparison_claims: [claim(a, b, unitA, unitB)] }));
    expect(result.status, advisoryNotes(result).join("\n")).toBe("ready_with_limits");
    expect(result.limits).not.toContain(doseLimit);
    expect(result.limits.some((line) => line.startsWith("Reports comparing two options"))).toBe(false);
  });
  it.each([[0.9, 6, "mg", "mg"], [2, 2, "IU", "mg"], [1, 1 + 2e-9, "mg", "mg"]] as const)(
    "requires the exact caveat for different doses %s %s %s %s", (a, b, unitA, unitB) => {
      const input = base({ comparison_claims: [claim(a, b, unitA, unitB)] });
      const first = run(input);
      expect(first.status).toBe("ready_with_limits");
      expect(first.limits).toContain(`Reports comparing two options changed the dose as well, so they cannot show which works better: form A at ${a} ${unitA}; form B at ${b} ${unitB}.`);
      expect(first.limits).toContain(`Reports comparing two options changed the dose as well, so they cannot show which works better: form A at ${a} ${unitA}; form B at ${b} ${unitB}.`);
      expect(checked(input).status).toBe("ready_with_limits");
    }
  );
  it.each([[null, 1, "mg", "mg"], [1, null, "mg", "mg"], [1, 1, null, "mg"], [1, 1, "mg", null]] as const)(
    "requires the missing-dose caveat for %j %j %j %j", (a, b, unitA, unitB) => {
      const result = checked(base({ comparison_claims: [claim(a, b, unitA, unitB)] }));
      expect(result.status, advisoryNotes(result).join("\n")).toBe("ready_with_limits");
      expect(result.limits).toContain(missingDose);
      expect(result.limits).toContain(missingDose);
    }
  );
  it("requires the same-people caveat and deduplicates repeated comparison caveats", () => {
    const c = { ...claim(null, 1), same_people: false };
    const result = checked(base({ comparison_claims: [c, c] }));
    expect(result.status, advisoryNotes(result).join("\n")).toBe("ready_with_limits");
    expect(result.limits).toContain("Reports comparing two options did not come from people who used both, so they are not a direct comparison of the two: form A; form B.");
    const direct = "Reports comparing two options did not come from people who used both, so they are not a direct comparison of the two: form A; form B.";
    expect(result.limits.filter((line) => line === direct)).toEqual([direct]);
    expect(result.limits.filter((line) => line === missingDose)).toEqual([missingDose]);
  });
  it("checks quoted comparisons in other languages with the same numeric rules", () => {
    const quote = "この報告は二つの形態を比較しています。";
    const input = base({ comparison_claims: [{ ...claim(1, 1000, "g", "mg"), quote }] });
    input.answer_draft += `\n\n${quote}`;
    expect(checked(input).status).toBe("ready_with_limits");
  });
});

describe("communities named by the user and the visible check line", () => {
  // Pins existing behavior that predates this change.
  it("keeps two general forums from standing in for a declared principal specialist forum", () => {
    const specialist = { name: "経路研究会", platform: "forum" as const };
    const address = "https://specialist.example/";
    const input = base();
    input.principal_communities!.unshift(specialist);
    const searchNote = `Search ${specialist.name}, the community listed first, with your web search and record it in ` +
      "community_searches, or the access boundary that stops you.";
    const omitted = checked(input);
    expect(advisoryNotes(omitted)).toContain(searchNote);
    expect(omitted.next_steps).toEqual([]);

    input.community_searches!.push({ community: specialist.name, platform: specialist.platform,
      queries: ["投与 経験"], threads_read: [], url: address, access_boundary: "blocked" });
    const withStopAt = (site: string) => checked({ ...input, receipts: [...input.receipts,
      sign("forum_page_unread", { u: forumThreadDigest(site), sd: forumSiteDigest(site)!, s: "blocked" })] });
    const blockedLimit = `A community that blocked access: ${specialist.name}. Reports there are not included.`;
    const wrongSite = withStopAt("https://unrelated.example/");
    expect(wrongSite.limits).toContain(`A community not read here: ${specialist.name}. Reports there are not included.`);
    expect(wrongSite.limits).not.toContain(blockedLimit);

    const rightSite = withStopAt(address);
    expect(rightSite.limits).toContain(blockedLimit);
    expect(advisoryNotes(rightSite)).not.toContain(searchNote);
  });

  it("requires each named forum once even when the dominant and independent communities were searched", () => {
    const input = base();
    input.principal_communities!.push({ name: "Named Forum", platform: "forum", named_by_user: true },
      { name: "Named Forum", platform: "forum", named_by_user: true });
    const step = "The user named Named Forum: search it with your web search and record it in community_searches, or the access boundary that stops you.";
    expect(advisoryNotes(checked(input))).toEqual([step, TOOL_LIST_REFRESH_HINT]);
    input.community_searches!.push({ ...input.community_searches![0]!, community: "Named Forum",
      threads_read: [{ url: "https://named.example/forms" }] });
    input.answer_draft += `\n\nOn [Named Forum](https://named.example/forms): ${Object.values(FINDINGS).join(" ")}`;
    expect(checked(input).status).toBe("ready_with_limits");
  });
  it("counts a platform the user names, such as Reddit, as searched when a community on it was (22 Oct, o355 keto thread)", () => {
    const input = base();
    input.principal_communities!.push({ name: "Reddit", platform: "reddit", named_by_user: true });
    const step = (name: string) => `The user named ${name}: search it with your web search and record it in ` +
      "community_searches, or the access boundary that stops you.";
    expect(advisoryNotes(checked(input))).toContain(step("Reddit"));
    // A Reddit search is recorded by its subreddit, so the search of r/Supplements is the search of Reddit.
    const thread = "https://www.reddit.com/r/Supplements/comments/abc123/form_a_and_form_b/";
    input.principal_communities!.push({ name: "r/Supplements", platform: "reddit" });
    input.community_searches!.push({ ...input.community_searches![0]!, community: "r/Supplements", platform: "reddit",
      threads_read: [{ url: thread }] });
    input.answer_draft += `\n\nOn [r/Supplements](${thread}): ${Object.values(FINDINGS).join(" ")}`;
    expect(advisoryNotes(checked(input))).not.toContain(step("Reddit"));
    // A subreddit the user names is still a community of its own, and another platform's name is not Reddit's.
    input.principal_communities!.push({ name: "r/Nootropics", platform: "reddit", named_by_user: true },
      { name: "Facebook", platform: "facebook", named_by_user: true });
    expect(advisoryNotes(checked(input))).toEqual(expect.arrayContaining([step("r/Nootropics"), step("Facebook")]));
  });
  // #394's run: the panel said "Reports there are not included" of communities the answer used. q120-sleep-inside-outside's
  // second turn declared a busy read as a second, blocked entry beside four threads read there, and q135-low-stakes
  // declared a thread read and retrieval_failed in one entry.
  it("gives a community the reader read here a limit for its unread pages, not one leaving out its reports", () => {
    const read = (url: string) => sign("forum_thread_read", { u: forumThreadDigest(url), n: 1_500, v: "page" });
    const boundaries = (input: FinalizeResearchInput): FinalizeResearchInput => {
      const [first, second] = input.community_searches!;
      return { ...input, community_searches: [{ ...first!, access_boundary: "retrieval_failed" }, second!,
        { community: second!.community, platform: "forum", queries: [TARGET], threads_read: [], access_boundary: "blocked",
          url: "https://forum1.example/" }] };
    };
    const plain = base();
    const readHere = boundaries({ ...plain, receipts: [...plain.receipts,
      ...plain.community_searches!.map(({ threads_read }) => read(threads_read[0]!.url))] });
    const result = checked(readHere);
    expect(result.status, advisoryNotes(result).join("\n")).toBe("ready_with_limits");
    expect(result.limits).toContain("Some pages of a community were not read here: Mineral Forum. Reports on " +
      "those pages are not included.");
    expect(result.limits).toContain("Some pages of a community were not read here: Longevity Forum. Reports on those " +
      "pages are not included.");
    expect(result.limits.join(" ")).not.toContain("Reports there are not included");
    // A thread declared read without the reader's receipt no longer stands for the reader's attempt (the review of #421):
    // with no receipt of the reader stopped at their sites, the boundaries' limits say only which pages weren't read.
    const declared = checked(boundaries(base()));
    expect(declared.limits).toContain("Some pages of a community were not read here: Mineral Forum. Reports on those " +
      "pages are not included.");
    expect(declared.limits).toContain("Some pages of a community were not read here: Longevity Forum. Reports on those " +
      "pages are not included.");
    expect(declared.limits.join(" ")).not.toContain("blocked access");
    // With the reader's own stop at each site on record, fitting each boundary, they stand as declared.
    const stopped = (url: string, state: string) => sign("forum_page_unread", { u: forumThreadDigest(url), s: state,
      sd: forumSiteDigest(url)! });
    const backed = boundaries(base());
    backed.receipts = [...backed.receipts, stopped("https://forum0.example/other", "unavailable"),
      stopped("https://forum1.example/other", "robots_disallowed")];
    const stands = checked(backed);
    expect(stands.limits).toContain("Some pages of a community I read could not be retrieved: Mineral Forum. Reports on those pages are not included.");
    expect(stands.limits).toContain("Some pages of a community I read blocked access: Longevity Forum. Reports on those pages are not included.");
  });
  // The owner regressions on #412's build (judged 6 Nov 2026): r324-bacopa-rates' result said a LongeCity thread's
  // reports came from the AI's own web search, which AskRigor could not verify, though the reader read it: the site sent
  // the reader on from the topic link to viewtopic.php, and the read receipt then signed only where it landed. Since
  // #414 the read signs the link it was given too (ur), so the community declared by that link is read here.
  it("takes a community's thread by the link the site sent the reader on from, with no own-web-search limit", () => {
    const asked = "https://www.longecity.org/forum/topic/23628-synthetic-strange-experience/";
    const landed = "https://www.longecity.org/forum/viewtopic.php?t=1023628";
    const read = (claims: Record<string, string>) => sign("forum_thread_read", { n: 1_500, v: "page", e: "1", ...claims });
    const withLongecity = (receipt: string): FinalizeResearchInput => {
      const input = base();
      const [first, second] = input.community_searches!;
      return { ...input, receipts: [...input.receipts, receipt, read({ u: forumThreadDigest(second!.threads_read[0]!.url) })],
        community_searches: [{ ...first!, threads_read: [{ url: asked }] }, second!],
        answer_draft: input.answer_draft!.replace(first!.threads_read[0]!.url, asked) };
    };
    const ownSearch = "Reports from this community come from my own web search, which AskRigor could not verify. " +
      "Community: Mineral Forum.";
    const redirected = checked(withLongecity(read({ u: forumThreadDigest(landed), ur: forumThreadDigest(asked) })));
    expect(redirected.status, advisoryNotes(redirected).join("\n")).toMatch(/^ready/u);
    expect(redirected.limits.join("\n")).not.toContain("my own web search");
    // Without the link given in its receipt, as on #412's build, the thread has no receipt.
    expect(checked(withLongecity(read({ u: forumThreadDigest(landed) }))).limits).toContain(ownSearch);
  });
  // The owner regressions on #412's build (judged 6 Nov 2026): q135-urgent-treatment declared National Snakebite Support
  // blocked, though no read of it was tried, and its limit said "A community that blocked access". A forum's or a patient
  // organization's declared boundary that says a read was tried, for a community with nothing read, rests on the reader's
  // attempt at its site.
  it("rests a declared block on the reader's attempt at the site, and says only 'not read here' without one", () => {
    const site = "https://www.snakebite-support.example.org/";
    const withEntry = (boundary: string, platform: Search["platform"], receipts: string[] = []): FinalizeResearchInput => {
      const input = base();
      return { ...input, receipts: [...input.receipts, ...receipts], community_searches: [...input.community_searches!,
        { community: "Synthetic Snakebite Support", platform, queries: [TARGET], threads_read: [], url: site,
          access_boundary: boundary as Search["access_boundary"] }] };
    };
    const notRead = "A community not read here: Synthetic Snakebite Support. Reports there are not included.";
    const untriedNote = (boundary: string) => "community_searches for Synthetic Snakebite Support declares access_boundary " +
      `${boundary}, but no receipt in this call shows AskRigor's reader tried its site: try one of its pages with ` +
      "read_forum_thread, which signs what stops it, and pass that research_receipt; if no read of it was tried, leave " +
      "it out of community_searches and name it in open_leads as a community not reached.";
    const stopped = (state: string, page = `${site}forum/stories`) => sign("forum_page_unread", { u: forumThreadDigest(page),
      s: state, sd: forumSiteDigest(page)! });
    // Each boundary with what backs it, and a stop it doesn't fit (the review of #421: any receipt backed any boundary;
    // then, a 403 or a challenge backed login_required, and the short-page guess backed it too).
    const cases = [
      ["blocked", "A community that blocked access:", ["blocked", "robots_disallowed"], "login_required"],
      ["login_required", "A community that needs a login to read:", ["login_required"], "blocked"],
      ["login_required", "A community that needs a login to read:", ["login_required"], "needs_a_browser"],
      ["retrieval_failed", "A community whose pages could not be retrieved:", ["unavailable", "not_found", "needs_a_browser"],
        "robots_disallowed"]
    ] as const;
    for (const [boundary, caveat, fitting, unfitting] of cases) {
      for (const platform of ["patient_organization", "forum"] as const) {
        const untried = checked(withEntry(boundary, platform));
        expect(untried.status, boundary).toBe("ready_with_limits");
        expect(untried.limits, boundary).toContain(notRead);
        expect(untried.limits.join("\n"), boundary).not.toContain(`${caveat} Synthetic Snakebite Support`);
        expect(advisoryNotes(untried), boundary).toContain(untriedNote(boundary));
        // A page of its site the reader tried and was stopped at in a way that fits the boundary backs it.
        for (const state of fitting) {
          const tried = checked(withEntry(boundary, platform, [stopped(state)]));
          expect(tried.limits, `${boundary} ${state}`).toContain(`${caveat} Synthetic Snakebite Support. Reports there are not included.`);
          expect(tried.limits, `${boundary} ${state}`).not.toContain(notRead);
          expect(advisoryNotes(tried).join("\n"), `${boundary} ${state}`).not.toContain("Synthetic Snakebite Support declares");
        }
        // A stop that doesn't fit it backs nothing, and the note names the stop.
        const mismatched = checked(withEntry(boundary, platform, [stopped(unfitting)]));
        expect(mismatched.limits, boundary).toContain(notRead);
        expect(advisoryNotes(mismatched), boundary).toContain("community_searches for Synthetic Snakebite Support declares " +
          `access_boundary ${boundary}, but AskRigor's reader was stopped at its site only as ${unfitting}, which that ` +
          "boundary doesn't fit: give the boundary that fits (blocked for blocked or robots_disallowed; login_required for " +
          "login_required; retrieval_failed for unavailable, not_found or needs_a_browser), or try another of its pages.");
      }
    }
    const refused = stopped("blocked");
    // A thread declared from the AI's own search beside the boundary doesn't stand for the reader's attempt; its limit
    // then names only the pages not read (the review of #421).
    const withThread = withEntry("blocked", "patient_organization");
    withThread.community_searches!.at(-1)!.threads_read = [{ url: `${site}stories/1` }];
    const ownSearch = checked(withThread);
    expect(ownSearch.limits).toContain("Some pages of a community were not read here: Synthetic Snakebite Support. " +
      "Reports on those pages are not included.");
    expect(advisoryNotes(ownSearch)).toContain(untriedNote("blocked"));
    // Its declared thread needs the reader's receipt too, as any declared thread does, unless the reader's own refusal
    // at the site is on record.
    const unreceipted = (result: ReturnType<typeof checked>) => allNotes(result)
      .filter((note) => COMMUNITY_WITHOUT_RECEIPT.test(note) && note.includes("Synthetic Snakebite Support"));
    expect(unreceipted(ownSearch)).toHaveLength(1);
    withThread.receipts = [...withThread.receipts, refused];
    const backedBlock = checked(withThread);
    expect(backedBlock.limits).toContain("Some pages of a community I read blocked access: Synthetic Snakebite Support. Reports " +
      "on those pages are not included.");
    expect(unreceipted(backedBlock)).toEqual([]);
    // A forum hosted as a subdomain of one service is its own site: another forum there backs nothing.
    const hosted = (forum: string) => sign("forum_page_unread", { u: forumThreadDigest(`https://${forum}.forums.example/t/1`),
      s: "blocked", sd: forumSiteDigest(`https://${forum}.forums.example/t/1`)! });
    const onService = withEntry("blocked", "forum", [hosted("other")]);
    onService.community_searches!.at(-1)!.url = "https://snakebite.forums.example/";
    expect(checked(onService).limits).toContain(notRead);
    onService.receipts = [...onService.receipts, hosted("snakebite")];
    expect(checked(onService).limits).not.toContain(notRead);
    // Another site's refusal backs nothing; nothing is asked where the page reader isn't made to read, or of a boundary
    // that says no read was tried.
    const elsewhere = sign("forum_page_unread", { u: forumThreadDigest("https://other.example.net/t/1"), s: "blocked",
      sd: forumSiteDigest("https://other.example.net/t/1")! });
    expect(checked(withEntry("blocked", "forum", [elsewhere])).limits).toContain(notRead);
    for (const [boundary, platform] of [["login_required", "facebook"], ["no_relevant_results", "forum"],
      ["not_found", "patient_organization"], ["no_web_search", "forum"]] as const) {
      const input = withEntry(boundary, platform);
      if (platform === "facebook") input.community_searches!.at(-1)!.url = "https://www.facebook.com/groups/synthetic.snakebite/";
      if (boundary === "not_found") delete input.community_searches!.at(-1)!.url;
      expect(advisoryNotes(checked(input)).join("\n"), boundary).not.toContain("tried its site");
    }
  });
  it.each([
    ["forum", "https://reviews.example/a", "共同体"],
    ["patient_organization", "https://support.example/a", "共同体"],
    ["review_site", "https://shop.example/a", "共同体"],
    ["other", "https://other.example/a", "共同体"],
    ["facebook", "https://facebook.com/groups/synthetic", "共同体"],
    ["telegram", "https://t.me/synthetic", "共同体"],
    ["discord", "https://discord.gg/synthetic", "共同体"],
    ["reddit", "https://www.reddit.com/r/synthetic/", "r/synthetic"],
  ] as const)("requires a verified fitting stop for each failure on %s", (platform, url, community) => {
    const cases = [
      ["blocked", "blocked", "A community that blocked access:"],
      ["login_required", "login_required", "A community that needs a login to read:"],
      ["retrieval_failed", "unavailable", "A community whose pages could not be retrieved:"]
    ] as const;
    const stop = (state: string, page = url, expired = false) => issueResearchReceipt("forum_page_unread",
      { u: forumThreadDigest(page), w: forumPageDigest(page), sd: forumSiteDigest(page)!, s: state }, {
        secret: SECRET, ...(expired ? { now: () => new Date("2000-01-01") } : {})
      });
    for (const [access_boundary, state, start] of cases) {
      const input = (receipts: string[]) => {
        const current = base();
        return { ...current, receipts: [...current.receipts, ...receipts], community_searches: [
          ...current.community_searches!, { community, platform, url, queries: ["検索"], threads_read: [], access_boundary }
        ] };
      };
      const notRead = `A community not read here: ${community}. Reports there are not included.`;
      const reason = `${start} ${community}. Reports there are not included.`;
      const valid = stop(state);
      // A fixed suffix can decode to the original signature at a particular second. Change a non-padding character.
      const tampered = valid.slice(0, -4) + (valid.at(-4) === "x" ? "y" : "x") + "xxx";
      expect(verifyResearchReceipt(tampered, { secret: SECRET }).ok).toBe(false);
      for (const invalid of [[], [stop(state, "https://unrelated.example/a")], [stop("unsupported")],
        [stop(state, url, true)], [tampered]]) {
        const result = checked(input(invalid));
        expect(result.status).toBe("ready_with_limits");
        expect(result.next_steps).toEqual([]);
        expect(result.limits).toContain(notRead);
        expect(result.limits).not.toContain(reason);
      }
      if (["facebook", "telegram", "discord", "reddit"].includes(platform)) {
        const otherPage = new URL(url);
        otherPage.pathname = otherPage.pathname.replace("synthetic", "different");
        expect(checked(input([stop(state, otherPage.href)])).limits).toContain(notRead);
      }
      expect(checked(input([valid])).limits).toContain(reason);
      expect(checked(input([valid])).limits).not.toContain(notRead);
    }
  });

  // 5 Nov 2026, l34 on #412's build: the declared link was the one asked for, and the reader landed on another. Since
  // #417, a read signs the link it was given (`ur`) only when that is the same thread at the same site, here the site's
  // other host; a redirect to another page or site vouches for nothing but where it landed.
  it("matches a thread declared by the link asked for, and counts it once", () => {
    const plain = base();
    const asked = plain.community_searches!.map(({ threads_read }) => threads_read[0]!.url);
    const landed = asked.map((url) => url.replace("https://", "https://talk."));
    const reads = asked.map((url, index) => sign("forum_thread_read",
      { u: forumThreadDigest(landed[index]!), ur: forumThreadDigest(url), n: 1_500, v: "page" }));
    const result = checked({ ...plain, receipts: [...plain.receipts, ...reads] });
    expect(result.limits.join(" ")).not.toContain("come from my own web search");
    const forumNote = advisoryNotes(result).find((note) => note.startsWith("Forum evidence rests on"));
    const declaredThreads = new Set(plain.community_searches!.flatMap(({ threads_read }) => threads_read.map(({ url }) => url)));
    if (forumNote !== undefined) expect(forumNote).toContain(`rests on ${declaredThreads.size} thread`);
    // Without the asked link, the same declarations are the AI's own web search.
    const unsigned = asked.map((_, index) => sign("forum_thread_read", { u: forumThreadDigest(landed[index]!), n: 1_500, v: "page" }));
    expect(checked({ ...plain, receipts: [...plain.receipts, ...unsigned] }).limits.join(" ")).toContain("come from my own web search");
  });
  it("records a named community that cannot be found without an address, as no discussion pool (22 Oct, book cases)", () => {
    const ghost: Search = { community: "Ghost Forum", platform: "forum", queries: ["Ghost Forum form A"], threads_read: [],
      access_boundary: "not_found" };
    const input = base();
    input.principal_communities!.push({ name: "Ghost Forum", platform: "forum", named_by_user: true });
    input.community_searches!.push(ghost);
    const result = checked(input);
    expect(advisoryNotes(result).join("\n")).not.toMatch(/records an access boundary but no url|The user named Ghost Forum/u);
    expect(result.limits).toContain("A community I could not find: Ghost Forum. Reports there are not included.");
    expect(result.limits).toContain("A community I could not find: Ghost Forum. Reports there are not included.");
    expect(result.status, advisoryNotes(result).join("\n")).toBe("ready_with_limits");
    // Found is not not_found: an address or a thread read contradicts it.
    const withAddress = base();
    withAddress.principal_communities!.push({ name: "Ghost Forum", platform: "forum", named_by_user: true });
    withAddress.community_searches!.push({ ...ghost, url: "https://ghost.example/" });
    expect(advisoryNotes(checked(withAddress))).toContain("community_searches for Ghost Forum gives access_boundary not_found " +
      "with an address: a community with an address was found, so record what stopped the search instead, or the " +
      "threads and what they showed.");
    // A community that could not be found is no discussion pool of its own: with one found forum, that one is alone.
    const alone = base();
    alone.principal_communities = [{ name: "Mineral Forum", platform: "forum" }, { name: "Ghost Forum", platform: "forum", named_by_user: true }];
    alone.community_searches = [alone.community_searches![0]!, ghost];
    expect(advisoryNotes(checked(alone))).toContain("principal_communities lists one community: name an independent one " +
      "(another platform, forum or discussion pool) and search it, or give single_community_reason.");
  });
  it("accepts a recorded access boundary for a named forum", () => {
    const input = base();
    input.principal_communities!.push({ name: "Named Forum", platform: "forum", named_by_user: true });
    input.community_searches!.push({ community: "Named Forum", platform: "forum", queries: [TARGET],
      threads_read: [], url: "https://named.example/", access_boundary: "login_required" });
    expect(checked(input).status).toBe("ready_with_limits");
  });
  it("runs YouTube discovery checks when the user names it after two searched forums", () => {
    const input = base();
    input.principal_communities!.push({ name: "YouTube", platform: "youtube", named_by_user: true });
    expect(advisoryNotes(checked(input))).toContain(
      "Find community videos with scout_gemini_youtube_candidates (survey_youtube_community only if the scout is unavailable), audit each material video, and pass the remedies its comments name back to the scout as rediscovery_leads (a video or creator as video:<id>)."
    );
  });
  it("returns the fixed ready line without requiring it in the draft, caveats or receipt", () => {
    const result = checked(noForum());
    expect(result.status).toBe("ready");
    expect(result.check_line).toBe("AskRigor checked a draft of this answer.");
    expect(result.caveats).toEqual([]);
    const receipt = verifyResearchReceipt(result.finalization_receipt!, { secret: SECRET });
    expect(receipt.ok).toBe(true);
    if (receipt.ok) expect(receipt.claims).not.toHaveProperty("check_line");
    expect(noForum().answer_draft).not.toContain(result.check_line);
  });
  it("returns the limited line separately, and omits it for not_ready and unavailable receipts", () => {
    const result = checked(base());
    expect(result.status, advisoryNotes(result).join("\n")).toBe("ready_with_limits");
    expect(result.check_line).toBe("AskRigor checked a draft of this answer, with the limits it found.");
    expect(result.caveats).not.toContain(result.check_line);
    const notReady = run(base());
    expect(notReady.status).toBe("ready_with_limits");
    expect(notReady.check_line).toBe("AskRigor checked a draft of this answer, with the limits it found.");
    expect(finalizeResearch(base(), { secret: undefined })).not.toHaveProperty("check_line");
  });
  it("appends the exact instruction after the caveat and must-report lines in the MCP text result", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
    const server = createAskRigorServer();
    const client = new Client({ name: "community-report-identity-test", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const input = base();
      const result = await client.callTool({ name: "finalize_research", arguments: withSourceReading({
        ...input, answer_draft: `${input.answer_draft}\n\n${run(input).caveats.join(" ")}`
      }) });
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toMatchObject({ status: "ready_with_limits",
        check_line: "AskRigor checked a draft of this answer, with the limits it found." });
      const text = (result.content as Array<{ text: string }>)[0]!.text;
      const ending = "End the answer with this line, as written (in the answer's language when the answer is not in English): AskRigor checked a draft of this answer, with the limits it found.";
      expect(text).toContain(`\n${ending}`);
      expect(text).toContain("\n[1] ");
      expect(text.indexOf(ending)).toBeGreaterThan(text.lastIndexOf("The answer must report:"));
      expect(text.indexOf(ending)).toBeGreaterThan(text.lastIndexOf("\n[1] "));
      // The lanes keep their instruction for the model; the one-line panel shows none of them (owner question 108).
      expect(text).toContain("Then copy the sentences that report it into the entry's answer_quotes.");
      expect(result._meta).toBeUndefined();
    } finally {
      await client.close();
      await server.close();
    }
  });
});

describe("strict declaration schemas", () => {
  it.each([
    { report_identity: [] }, { report_identity: Array.from({ length: 5 }, () => identity()) },
    { report_identity: [identity({ reports_read: -1 })] }, { report_identity: [identity({ measured_after: 0.5 })] },
    { report_identity: [{ ...identity(), unexpected: true }] }, { report_identity: [identity({ exposure: " " })] },
    { report_identity: [identity({ exposure: "a".repeat(201) })] }
  ])("rejects invalid report identity %j", (overrides) => {
    const input = base();
    Object.assign(input.community_searches![0]!, overrides);
    expect(finalizeResearchRuntimeInputSchema().safeParse(input).success).toBe(false);
  });
  // ChatGPT's app shows report_identity only as "unknown", and lesson #30's 2026-10-16 regression sent one object.
  const single = (value: unknown): FinalizeResearchInput => {
    const input = base();
    (input.community_searches![0] as Record<string, unknown>).report_identity = value;
    return input;
  };
  const shown = (input: FinalizeResearchInput) => ({ ...input, answer_draft: `${input.answer_draft}\n\n${run(base()).caveats.join(" ")}` });
  const withoutReceipt = ({ finalization_receipt: _receipt, carry_forward: _token, round_token: _roundToken, carried, ...rest }: ReturnType<typeof finalizeResearch>) => {
    const { issued_at: _issued, turn: _turn, ...state } = carried ?? {};
    return { ...rest, carried: state };
  };
  it("accepts one report identity object and checks it as a list of one", () => {
    expect(finalizeResearchRuntimeInputSchema().parse(single(identity())).community_searches![0]!.report_identity).toEqual([identity()]);
    expect(withoutReceipt(run(shown(single(identity()))))).toEqual(withoutReceipt(run(shown(base()))));
    expect(advisoryNotes(run(shown(single(identity({ reports_read: 3 })))))).toEqual([sumStep]);
  });
  it.each([{ ...identity(), unexpected: true }, identity({ reports_read: -1 }), identity({ exposure: " " })])(
    "rejects an invalid single report identity %j", (value) => {
      expect(finalizeResearchRuntimeInputSchema().safeParse(single(value)).success).toBe(false);
    });
  it("accepts one report identity object at the MCP endpoint, whose published schema allows it", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
    const server = createAskRigorServer();
    const client = new Client({ name: "community-report-identity-single-test", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const tool = (await client.listTools()).tools.find(({ name }) => name === "finalize_research")!;
      const published = (tool.inputSchema as { properties: { community_searches: { items: { properties: {
        report_identity: { anyOf?: unknown; type?: string; description?: string } } } } } }).properties.community_searches.items.properties.report_identity;
      expect(published.anyOf).toBeUndefined();
      expect(published.type).toBeUndefined();
      expect(published.description).toContain("Outside review sites");
      const result = await client.callTool({ name: "finalize_research", arguments: withSourceReading({ ...shown(single(identity())) }) });
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toMatchObject({ status: "ready_with_limits" });
    } finally {
      await client.close();
      await server.close();
    }
  });
  it.each([
    { ...claim(), arms: [claim().arms[0]] }, { ...claim(), arms: [...claim().arms, claim().arms[0]] },
    { ...claim(), unexpected: true }, { ...claim(), arms: [{ ...claim().arms[0], dose: -1 }, claim().arms[1]] },
    { ...claim(), arms: [{ ...claim().arms[0], unit: " " }, claim().arms[1]] },
    { ...claim(), arms: [{ ...claim().arms[0], unexpected: true }, claim().arms[1]] }
  ])("rejects invalid comparison %j", (invalid) => {
    expect(finalizeResearchRuntimeInputSchema().safeParse({ ...base(), comparison_claims: [invalid] }).success).toBe(false);
  });
  it("bounds comparison claims at twelve and trims exposure and unit labels", () => {
    expect(finalizeResearchRuntimeInputSchema().safeParse(base({ comparison_claims: Array.from({ length: 13 }, () => claim()) })).success).toBe(false);
    const input = base({ comparison_claims: [claim(1, 1, " mg ", "mg")] });
    input.community_searches![0]!.report_identity![0]!.exposure = " form A ";
    const parsed = finalizeResearchRuntimeInputSchema().parse(input);
    expect(parsed.community_searches![0]!.report_identity![0]!.exposure).toBe("form A");
    expect(parsed.comparison_claims![0]!.arms[0]!.unit).toBe("mg");
  });
});


describe("27 Oct user-supplied community report regressions", () => {
  it.each(["b-book-reviews", "l27"])("%s: supplied reports stay included without requiring an unfound site's address", () => {
    const input = base();
    input.commercial_review_applicability = { status: "required", products: ["Synthetic book"] };
    input.shopping = { status: "not_requested" };
    input.principal_communities!.push({ name: "Synthetic Readers", platform: "review_site", named_by_user: true });
    input.community_searches!.push({ community: "Synthetic Readers", platform: "review_site", queries: ["synthetic review selection"],
      threads_read: [], access_boundary: "supplied_by_user",
      review_corpora: [{ product: "Synthetic book", reviews_read: 2, selection: "other_partial", item_identity: { exact_product: 2, variant_unresolved: 0, other_variant_excluded: 0 }, outcome_search: { queries: ["synthetic outcomes"], directions: ["benefit", "no_effect", "worse"] } }] });
    const result = checked(input);
    expect(result.status, advisoryNotes(result).join("\n")).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    expect(result.limits).toContain("Reports the user pasted from a community AskRigor did not search itself: Synthetic Readers.");
    expect(result.limits.join(" ")).not.toContain("not included");
    expect(result.limits.join(" ")).not.toContain("could not find");
  });

  it("l27: linked supplied reports do not become the model's own web search", () => {
    const input = base();
    input.principal_communities!.push({ name: "Synthetic Supplied Forum", platform: "forum", named_by_user: true });
    input.community_searches!.push({ community: "Synthetic Supplied Forum", platform: "forum", queries: ["synthetic supplied reports"],
      threads_read: [{ url: "https://supplied.example/reports" }], access_boundary: "supplied_by_user",
      thread_selection: "all_found", report_identity: [identity()], ...FINDINGS, answer_quotes: { ...FINDINGS } });
    input.answer_draft += `\n\n[Supplied reports](https://supplied.example/reports): ${Object.values(FINDINGS).join(" ")}`;
    const result = checked(input);
    expect(result.status, advisoryNotes(result).join("\n")).toBe("ready_with_limits");
    expect(result.limits).toContain("Reports the user pasted from a community AskRigor did not search itself: Synthetic Supplied Forum.");
    const ownSearch = result.limits.filter((text) => text.includes("my own web search")).join(" ");
    expect(ownSearch).not.toContain("Synthetic Supplied Forum");
    expect(result.limits.join(" ")).not.toContain("not included");
  });
});

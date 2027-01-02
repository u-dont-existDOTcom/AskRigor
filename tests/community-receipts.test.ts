import { describe, expect, it } from "vitest";
import { communityReadingNotes } from "../apps/research-mcp/src/community-reading.js";

import {
  communitySkipCaveat, finalizeResearch, forumThreadDigest, type FinalizeResearchOutput
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { forumPageDigest } from "../apps/research-mcp/src/forum-thread-links.js";
import { discoveryQueryDigest, issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { advisoryNotes, assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";

// The free Claude test of 5 Nov 2026: the answer declared a subreddit it never searched or read, and passed. An entry of
// community_searches rests on the AI's word, made for its own web search, and community checks are notes (owner answers
// 193a and 195a), so nothing asked for a receipt. Where AskRigor's own forum tools reach a community, one declared
// searched or read now needs this call's receipt for it, matched exactly; a note, since the sources check holds key
// sources, whose threads already need their read receipts there. Every community, thread and receipt here is invented.
const SECRET = "community-receipts-test-secret-0123456789abc";
const TARGET = "Leaves of a synthetic shrub for sleep";
const DOI = "10.1000/receipts-trial";
const AUDITED = "full text read, methods audited by AskRigor";
const REASON = "Synthetic fixture isolates the community receipts.";
const NOT_APPLICABLE = { status: "not_applicable" as const, reason: REASON };
const THREAD = "https://www.reddit.com/r/herbalism/comments/q8x2zz/shrub_leaf_tea_for_sleep/";
const FORUM_THREAD = "https://forum.example.org/t/shrub-leaf-tea/9081";
const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
  issueResearchReceipt(kind, claims, { secret: SECRET });
const audit = sign("study_audit", { doi: DOI, content: "a".repeat(16) });
const read = (url: string) => sign("forum_thread_read", { u: forumThreadDigest(url), n: 12, v: "reddit" });
const redditSearch = (claims: Record<string, unknown>) =>
  sign("forum_search", { q: discoveryQueryDigest(["shrub leaf tea sleep"]), u: [], ...claims } as never);
const FINDINGS = {
  benefit_reports: "Two reported sleeping longer.", no_effect_reports: "One noticed no change.",
  adverse_reports: "None reported harms.", effect_on_answer: "These few reports cannot establish an effect."
};
type Entry = Record<string, unknown>;
const entry = (community: string, platform: string, extra: Entry = {}): Entry => ({
  community, platform, queries: ["shrub leaf tea sleep"], thread_selection: "all_found",
  report_identity: [{ exposure: "leaf tea", reports_read: 3, firsthand_exact: 2, exposure_unclear: 0,
    other_exposure: 0, not_firsthand: 1, measured_after: 0 }], ...FINDINGS, ...extra
});
const input = (searches: Entry[], receipts: string[] = []) => ({
  receipts: [audit, ...receipts], research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "emergency_before_triage", not_relevant_reason: REASON,
  commercial_review_applicability: NOT_APPLICABLE, intervention_identity: NOT_APPLICABLE, lab_preparation: NOT_APPLICABLE,
  full_text_search: { status: "not_needed", reason: REASON },
  key_sources: [{ id: DOI, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: "Trial" }],
  absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], key_terms: [],
  safety_claims: [], safety_question: false, mechanism_claims: [], recommendations: [],
  community_searches: searches,
  answer_draft: `[Trial](https://doi.org/${DOI}) (${AUDITED}) tested the leaves' extract.\n\n${communitySkipCaveat(REASON)}`,
  later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED }] }
});
const check = (searches: Entry[], receipts: string[] = []) =>
  assertNextStepsContract(finalizeResearch(input(searches, receipts), { secret: SECRET }));
const receiptNotes = (result: FinalizeResearchOutput) =>
  advisoryNotes(result).filter((note) => / declares (?:it searched|threads read), but no receipt/u.test(note));

// Each note, word for word.
const unsearchedSubreddit = (name: string, subreddit: string) => `community_searches for ${name} declares it ` +
  "searched, but no receipt in this call shows AskRigor searched or read it: search it with search_reddit_threads " +
  `(subreddit ${subreddit}) and read its threads with read_forum_thread, passing their research_receipts, or leave it ` +
  "out of community_searches and don't present it as searched.";
const unreadForum = (name: string) => `community_searches for ${name} declares threads read, but no receipt in this ` +
  "call shows AskRigor read any of them: read them with read_forum_thread and pass their research_receipts, or leave " +
  "the community out of community_searches and don't present it as read.";

describe("a community declared searched or read needs this call's receipt for it", () => {
  it("notes a subreddit declared searched with nothing found that no search here covered, and blocks nothing", () => {
    const placeholder = entry("r/herbalism", "reddit", { access_boundary: "no_relevant_results" });
    const result = check([placeholder]);
    expect(receiptNotes(result)).toEqual([unsearchedSubreddit("r/herbalism", "herbalism")]);
    expect(result.status).toBe("ready");
    expect(result.next_steps).toEqual([]);
    expect(result.round).toEqual({ number: 1, limit: 10 });
    // A search limited to that subreddit, signed by search_reddit_threads, is its receipt; one of another is not.
    expect(receiptNotes(check([placeholder], [redditSearch({ sr: "herbalism" })]))).toEqual([]);
    expect(receiptNotes(check([placeholder], [redditSearch({ sr: "herbs" })])))
      .toEqual([unsearchedSubreddit("r/herbalism", "herbalism")]);
    expect(receiptNotes(check([placeholder], [redditSearch({})])))
      .toEqual([unsearchedSubreddit("r/herbalism", "herbalism")]);
  });

  it("notes a subreddit whose declared threads no receipt shows, and takes a read or a listing as one", () => {
    const declared = entry("r/herbalism", "reddit", { threads_read: [{ url: THREAD }] });
    expect(receiptNotes(check([declared]))).toEqual([unsearchedSubreddit("r/herbalism", "herbalism")]);
    expect(receiptNotes(check([declared], [read(THREAD)]))).toEqual([]);
    // Any link to the same thread is the thread.
    expect(receiptNotes(check([declared], [read(THREAD.replace("www.", "old."))]))).toEqual([]);
    expect(receiptNotes(check([declared], [redditSearch({ u: [forumThreadDigest(THREAD)] })]))).toEqual([]);
  });

  it("notes another forum's threads declared read that the reader never read", () => {
    const forum = entry("Shrub Forum", "forum", { threads_read: [{ url: FORUM_THREAD }] });
    expect(receiptNotes(check([forum]))).toEqual([unreadForum("Shrub Forum")]);
    expect(receiptNotes(check([forum], [read(FORUM_THREAD)]))).toEqual([]);
  });

  it("counts a signed general web page only when the reader declares a community discussion", () => {
    const article = "https://journal.example.net/briefs/transport-policy";
    const articleRead = sign("forum_thread_read", { u: forumThreadDigest(article), w: forumPageDigest(article),
      v: "page", n: 1731, pv: "0", pa: "0", e: "1" });
    const search = entry("Shrub Forum", "forum", { access_boundary: "no_relevant_results", url: "https://forum.example.org/" });
    const notes = advisoryNotes(check([search], [articleRead])).join("\n");
    expect(notes).toContain("No forum thread was read.");
    expect(notes).not.toContain("community_leads is missing: this research read");

    const threadRead = sign("forum_thread_read", { u: forumThreadDigest(FORUM_THREAD), w: forumPageDigest(FORUM_THREAD),
      v: "page", n: 1623, pv: "0", pa: "0", e: "1" });
    const declared = entry("Shrub Forum", "forum", { threads_read: [{ url: FORUM_THREAD }] });
    const discussion = advisoryNotes(check([declared], [articleRead, threadRead])).join("\n");
    expect(discussion).toContain("Forum evidence rests on 1 thread read in 1 community.");
    expect(discussion).not.toContain("Forum evidence rests on 2 threads");
  });

  // The review of 5 Nov 2026: a subreddit is read from its name exactly, in any case, with its address or a slash before
  // it, and a search the host answered WEBSITE_FORMAT_CHANGED is a search of its subreddit.
  it("reads a subreddit's name in any case, with its reddit.com address or a slash before it", () => {
    for (const name of ["reddit.com/r/herbalism", "R/Herbalism", "/r/herbalism", "https://www.reddit.com/r/Herbalism/",
      "old.reddit.com/r/herbalism"]) {
      const placeholder = entry(name, "reddit", { access_boundary: "no_relevant_results" });
      expect(receiptNotes(check([placeholder])), name).toEqual([unsearchedSubreddit(name, "herbalism")]);
      expect(receiptNotes(check([placeholder], [redditSearch({ sr: "herbalism" })])), name).toEqual([]);
      expect(advisoryNotes(check([placeholder])).join("\n"), name).not.toContain("by its subreddit, as r/<name>");
    }
    // A bare name is not a subreddit: "Reddit" alone names the site, so no search of a subreddit is asked for.
    expect(receiptNotes(check([entry("Reddit", "reddit", { access_boundary: "no_relevant_results" })]))).toEqual([]);
  });

  // The recheck of 5 Nov 2026: the host answers WEBSITE_FORMAT_CHANGED both when Reddit finds nothing and when the
  // reader is broken, so that answer shows only that AskRigor couldn't search there, never that nothing was found.
  it("takes a search the host answered WEBSITE_FORMAT_CHANGED as one AskRigor couldn't make, and as nothing else", () => {
    const placeholder = entry("r/herbalism", "reddit", { access_boundary: "no_relevant_results" });
    const changed = redditSearch({ sr: "herbalism", h: "format_changed" });
    expect(receiptNotes(check([placeholder], [changed]))).toEqual([]);
    expect(advisoryNotes(check([placeholder], [changed]))).toContain("community_searches for r/herbalism declares it " +
      "searched with nothing relevant found, but AskRigor's reader couldn't search it: its host answered " +
      "WEBSITE_FORMAT_CHANGED, as it does when Reddit finds nothing and when the reader is broken. Search it again with " +
      "other words (subreddit herbalism); if that fails too, give its access_boundary as retrieval_failed and say in the " +
      "answer that the reader couldn't search it.");
    // Declared as a search that failed, it asks nothing; a search that worked there settles it too.
    const failed = entry("r/herbalism", "reddit", { access_boundary: "retrieval_failed" });
    expect(advisoryNotes(check([failed], [changed])).join("\n")).not.toContain("r/herbalism declares");
    expect(advisoryNotes(check([placeholder], [changed, redditSearch({ sr: "herbalism" })])).join("\n"))
      .not.toContain("r/herbalism declares");
    // It lists no thread, so threads declared read still need their own receipts, and it counts in no search total.
    const declared = entry("r/herbalism", "reddit", { threads_read: [{ url: THREAD }] });
    expect(receiptNotes(check([declared], [changed]))).toEqual([unsearchedSubreddit("r/herbalism", "herbalism")]);
    expect(advisoryNotes(check([declared], [changed])).join("\n")).not.toContain("AskRigor's searches found");
  });

  it("asks nothing where the reader can't reach, nothing was read, or the site refused access", () => {
    const quiet = [
      entry("Shrub Lovers", "facebook", { threads_read: [{ url: "https://www.facebook.com/groups/shrublovers/posts/1" }] }),
      // Platform other covers sites the reader can't open, read through the AI's own search (the review of 5 Nov 2026).
      entry("Xiaohongshu", "other", { threads_read: [{ url: "https://www.xiaohongshu.com/explore/64b1c2d3e4f5a6b7c8d9e0f1" }] }),
      entry("Shrub Forum", "forum", { access_boundary: "no_relevant_results", url: "https://forum.example.org/" }),
      entry("r/shrubs", "reddit", { access_boundary: "login_required" }),
      entry("r/sleep", "reddit", { access_boundary: "blocked" }),
      entry("Elsewhere", "forum", { access_boundary: "not_found" })
    ];
    for (const one of quiet) expect(receiptNotes(check([one])), String(one.community)).toEqual([]);
  });

  it.each([undefined, "not_checked", "no_stake_found", "paper_doesnt_say", "lesser_tie"])(
    "exempts a verified forum thread from study funding declarations (%s)", funding => {
      const words = "part of the text read";
      const result = finalizeResearch({ ...input([], [read(THREAD)]),
        key_sources: [...input([]).key_sources, { id: THREAD, status: "lead_only", funding,
          read_depth: "partial_text", answer_marker: "Thread" }],
        answer_draft: `${input([]).answer_draft}\n\n[Thread](${THREAD}) (${words}) describes the tea.`,
        later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED },
          { source: THREAD, reading: "partial_text", quote: words }], funding_recommendations: [{
          recommendation: "community observations", sources: [THREAD], independent_search: "not_searched" }] }
      }, { secret: SECRET });
      expect(result.next_steps).toEqual([]);
      expect(result.status).toBe("ready");
      expect(result.limits.join(" ")).not.toMatch(/Who paid|who paid|No study cited|No count of trials run by interested parties|The count of trials run by/u);
      expect(result.study_funding_count).toBeUndefined();
    });

  // W382: run the real gate on a signed ordinary forum thread for both status
  // values and both verified reading depths; status is not a study audit/lead.
  it.each([
    ["validated", "full_text_read", "1"],
    ["validated", "partial_text", "0"],
    ["lead_only", "full_text_read", "1"],
    ["lead_only", "partial_text", "0"],
  ] as const)("accepts a forum key row with %s and %s, without funding", (status, depth, end) => {
    const receipt = sign("forum_thread_read", { u: forumThreadDigest(FORUM_THREAD),
      w: forumPageDigest(FORUM_THREAD), n: 1800, v: "page", pv: "0", pa: "0", e: end });
    const quote = depth === "full_text_read" ? "full text read" : "part of the text read";
    const result = assertNextStepsContract(finalizeResearch({
      ...input([], [receipt]),
      key_sources: [...input([]).key_sources, { id: FORUM_THREAD, status, read_depth: depth, answer_marker: "Thread" }],
      answer_draft: `${input([]).answer_draft}\n\n[Thread](${FORUM_THREAD}) (${quote}) describes the tea.`,
      later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED },
        { source: FORUM_THREAD, reading: depth, quote }] },
    }, { secret: SECRET }));
    const observed = result.source_reading?.find(row => row.source === FORUM_THREAD);
    console.log("W382_FORUM_GATE", JSON.stringify({ status, depth, result: result.status, next_steps: result.next_steps,
      reading: observed, limits: result.limits, funding_count: result.study_funding_count ?? null }));
    expect(result.status).toBe("ready");
    expect(result.next_steps).toEqual([]);
    expect(observed).toMatchObject({ reading: depth, shown: true });
    expect(result.study_funding_count).toBeUndefined();
    expect(result.limits.join(" ")).not.toMatch(/Who paid|who paid|No study cited/u);
  });

  // The third check of 5 Nov 2026: a thread key source with no read_depth took any reading, an audit among them. A
  // thread's read receipt is its verified reading: read to its end, the plain full reading; part-way, part of it; and
  // never a method audit or an abstract.
  it("reads a forum thread key source as its read receipt signs, and holds its reading to that", () => {
    const words = { full_text_read: "full text read", partial_text: "part of the text read", full_text_audited: AUDITED };
    const thread = (reading: keyof typeof words, receipts: string | string[], depth?: string) => assertNextStepsContract(finalizeResearch({
      ...input([], typeof receipts === "string" ? [receipts] : receipts),
      key_sources: [...input([]).key_sources, { id: THREAD, status: "lead_only", funding: "lesser_tie", answer_marker: "Thread",
        ...(depth === undefined ? {} : { read_depth: depth }) }],
      answer_draft: `${input([]).answer_draft}\n\n[Thread](${THREAD}) (${words[reading]}) describes the tea.`,
      later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED },
        { source: THREAD, reading, quote: words[reading] }] }
    }, { secret: SECRET }));
    const toEnd = sign("forum_thread_read", { u: forumThreadDigest(THREAD), n: 12, v: "reddit", e: "1" });
    const partWay = sign("forum_thread_read", { u: forumThreadDigest(THREAD), n: 12, v: "reddit", e: "0" });
    const step = (given: string, verified: string, label: string) => `source_reading gives ${THREAD} the reading ` +
      `${given} (${given === "full_text_audited" ? AUDITED : given === "full_text_read" ? "full text read, not audited" : "part of the text read, not audited"}), ` +
      `more than this call's receipts show: this check verifies ${verified} (${label}). Remove the source_reading entry ` +
      `claiming ${given} for ${THREAD}, or change its reading to ${verified}, with the answer's words saying so, in its ` +
      "language, copied into its quote.";
    // An audit claimed of a thread, read_depth left out: it claims more than the thread's read, under read_depth.
    const audited = thread("full_text_audited", toEnd);
    expect(audited.status).toBe("not_ready");
    expect(audited.next_steps).toEqual([step("full_text_audited", "full_text_read", "full text read, not audited")]);
    // Read to its end, it is fully read, and shown.
    const plain = thread("full_text_read", toEnd);
    expect(plain.next_steps).toEqual([]);
    expect(plain.source_reading).toContainEqual({ source: THREAD, name: `"Thread" (${THREAD})`, reading: "full_text_read",
      shown: true });
    // A receipt from before the reader said counts as part-way, the under-claim (the fourth check of 5 Nov 2026).
    expect(thread("full_text_read", read(THREAD)).next_steps)
      .toEqual([step("full_text_read", "partial_text", "part of the text read, not audited")]);
    expect(thread("partial_text", read(THREAD)).next_steps).toEqual([]);
    expect(thread("full_text_read", toEnd, "full_text_read").next_steps).toEqual([]);
    // Read part-way, it is part read: a full reading claims more, and read_depth full_text_read is refused.
    expect(thread("full_text_read", partWay).next_steps).toEqual([step("full_text_read", "partial_text", "part of the text read, not audited")]);
    expect(thread("partial_text", partWay).next_steps).toEqual([]);
    const redditPart = (claims: Record<string, string>) =>
      sign("forum_thread_read", { u: forumThreadDigest(THREAD), n: 4, v: "reddit", ...claims });
    const firstCursor = "a".repeat(16);
    const lastCursor = "b".repeat(16);
    const start = redditPart({ e: "0", nm: firstCursor });
    const middle = redditPart({ e: "0", m: firstCursor, nm: lastCursor });
    const last = redditPart({ e: "1", m: lastCursor });
    // A last page establishes an endpoint, but cannot vouch for preceding pages supplied to this check.
    for (const incomplete of [[last], [start, last], [middle, last]]) {
      expect(thread("full_text_read", incomplete).next_steps).toEqual([
        step("full_text_read", "partial_text", "part of the text read, not audited")
      ]);
      expect(thread("partial_text", incomplete).next_steps).toEqual([]);
    }
    expect(thread("full_text_read", [last, middle, start]).next_steps).toEqual([]);
    expect(thread("partial_text", partWay, "full_text_read").next_steps).toEqual([`Key source ${THREAD} cannot support ` +
      "read_depth full_text_read with these receipts; give read_depth partial_text or another lower value reflecting what " +
      "was read, or pass its matching research_receipt."]);
    // A method audit can never be a thread's read_depth.
    expect(thread("full_text_read", toEnd, "full_text_audited").next_steps).toEqual([`Key source ${THREAD} cannot support ` +
      "read_depth full_text_audited with these receipts; give read_depth full_text_read, or pass its matching research_receipt."]);
  });

  // The owner regressions on #412's build (judged 6 Nov 2026): r376-later-phase read both pages of a thread, its second at
  // ?p=2, and was asked for partial_text. Each way of stitching separate page reads into a whole let a part pass as the
  // whole (the review of #421: a run from page 2, a last page read alone, a post's link sharing page 1's digest, a page
  // whose rel="prev" the reader couldn't follow). So a forum thread is read in full only by one read of a page with
  // nothing before it and nothing after it: a whole thread on one page. A thread of several pages is part read, however
  // many of its pages were read, and the step says so.
  it("reads a forum thread in full only from one page with nothing before or after it", () => {
    const cite = (id: string, receipts: string[], depth = "full_text_read") =>
      assertNextStepsContract(finalizeResearch({ ...input([], receipts),
        key_sources: [...input([]).key_sources, { id, status: "lead_only", funding: "lesser_tie" as const, read_depth: depth, answer_marker: "Thread" }],
        answer_draft: `${input([]).answer_draft}\n\n[Thread](${id}) (${depth === "full_text_read" ? "full text read"
          : "part of the text read"}) describes the tea.`,
        later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED },
          { source: id, reading: depth, quote: depth === "full_text_read" ? "full text read" : "part of the text read" }] }
      }, { secret: SECRET }));
    const page = (url: string, claims: Record<string, string>) => sign("forum_thread_read",
      { u: forumThreadDigest(url), w: forumPageDigest(url), n: 2_000, v: "page", ...claims });
    // Worded by what was seen (the review of #421): a one-page topic may link an adjacent topic with rel tags too.
    const severalPages = (id: string) => `Key source ${id}'s page marks a page before or after it, so AskRigor counts ` +
      "it as part read: give read_depth partial_text.";
    const first = "https://forum.example.org/health-fitness/q1234567-synthetic-weight-question";
    const second = `${first}?p=2`;
    // A whole thread on one page, read to its end: read in full.
    expect(cite(first, [page(first, { pv: "0", pa: "0", e: "1" })]).next_steps).toEqual([]);
    // Both pages of a two-page thread, read one after the other: part read, and the step asks for partial_text.
    const both = [page(first, { pv: "0", pa: "1", e: "0" }), page(second, { pv: "1", pa: "0", e: "1" })];
    expect(cite(first, both).next_steps).toContain(severalPages(first));
    expect(cite(second, both).next_steps).toContain(severalPages(second));
    expect(cite(first, both, "partial_text").next_steps).toEqual([]);
    // A later page read alone, its page before marked or picked by its link: part read.
    expect(cite(second, [page(second, { pv: "1", pa: "0", e: "1" })]).next_steps).toContain(severalPages(second));
    const topic = "https://forum.example.org/viewtopic.php?t=4242";
    expect(cite(topic, [page(`${topic}&start=60`, { pv: "1", pa: "0", e: "1" })]).next_steps).toContain(severalPages(topic));
    // A page cut at the size limit, or a receipt from before pv: part read, under the plain step.
    const refused = `Key source ${first} cannot support read_depth full_text_read with these receipts; give read_depth ` +
      "partial_text or another lower value reflecting what was read, or pass its matching research_receipt.";
    expect(cite(first, [page(first, { pv: "0", pa: "0", e: "0" })]).next_steps).toContain(refused);
    expect(cite(first, [page(first, { e: "1" })]).next_steps).toContain(refused);
  });

  // The follow-up of 5 Nov 2026 (l34 on #412's build): a thread the site sent the reader on from to another of its pages
  // is that thread, by the link given (`ur`), so an answer citing the link given has its receipt.
  it("takes a key source thread by the link the site sent the reader on from", () => {
    const asked = "https://www.longecity.org/forum/topic/63977-synthetic-topic/";
    const landed = "https://www.longecity.org/forum/viewtopic.php?t=1063977";
    const redirected = sign("forum_thread_read", { u: forumThreadDigest(landed), ur: forumThreadDigest(asked),
      w: forumPageDigest(landed), pv: "0", pa: "0", n: 1_500, v: "page", e: "1" });
    const cite = (receipts: string[]) => assertNextStepsContract(finalizeResearch({ ...input([], receipts),
      key_sources: [...input([]).key_sources, { id: asked, status: "lead_only", funding: "no_stake_found" as const, read_depth: "full_text_read",
        answer_marker: "Thread" }],
      answer_draft: `${input([]).answer_draft}\n\n[Thread](${asked}) (full text read) describes the tea.`,
      later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED },
        { source: asked, reading: "full_text_read", quote: "full text read" }] }
    }, { secret: SECRET }));
    expect(cite([redirected]).next_steps).toEqual([]);
    // Sent on to the thread's second page (start=30), it is the same thread, but one of several pages: part read.
    const laterPage = "https://www.longecity.org/forum/viewtopic.php?t=1063977&start=30";
    const second = sign("forum_thread_read", { u: forumThreadDigest(laterPage), ur: forumThreadDigest(asked),
      w: forumPageDigest(laterPage), pv: "1", pa: "0", n: 1_500, v: "page", e: "1" });
    expect(cite([second]).next_steps[0]).toBe(`Key source ${asked}'s page marks a page before or after it, so AskRigor ` +
      "counts it as part read: give read_depth partial_text.");
    // Without the link given in its receipt, the asked link has no receipt (and so no reading either).
    const unsigned = sign("forum_thread_read", { u: forumThreadDigest(landed), w: forumPageDigest(landed), pv: "0",
      pa: "0", n: 1_500, v: "page", e: "1" });
    // Compared as a prefix, not a pattern built from the link (CodeQL: a link is no regular expression).
    const unreceipted = `Key source ${asked} has no receipt showing it was found or looked up`;
    expect(cite([unsigned]).next_steps[0]?.slice(0, unreceipted.length)).toBe(unreceipted);
  });

  it("still holds a thread given as a key source to its read receipt, under the sources check", () => {
    const result = check([]);
    const asSource = assertNextStepsContract(finalizeResearch({ ...input([]), key_sources: [
      ...input([]).key_sources, { id: THREAD, status: "lead_only", funding: "lesser_tie" as const, read_depth: "partial_text", answer_marker: "Thread" }],
      answer_draft: `${input([]).answer_draft}\n\n[Thread](${THREAD}) (part of the text read) describes the tea.`,
      later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED },
        { source: THREAD, reading: "partial_text", quote: "part of the text read" }] }
    }, { secret: SECRET }));
    expect(result.status).toBe("ready");
    expect(asSource.status).toBe("not_ready");
    const unreceipted = `Key source ${THREAD} has no receipt showing it was found or looked up`;
    expect(asSource.next_steps).toHaveLength(1);
    expect(asSource.next_steps[0]?.slice(0, unreceipted.length)).toBe(unreceipted);
  });
});

it("binds reviewed and used counts to the exact returned result", () => {
  const video = "localVideoX";
  const page = FORUM_THREAD;
  const receipts = [
    { index: 0, kind: "youtube_video_audit" as const, claims: { video, records: "400", ret: "5" } },
    { index: 1, kind: "forum_thread_read" as const, claims: { v: "page", w: forumPageDigest(page) } },
  ];
  const watched = { source: `video:${video}`, receipt_index: 0, records_read: 3, reports_used: 1 };
  const read = { source: page, receipt_index: 1, records_read: 2, reports_used: 1 };
  expect(communityReadingNotes([watched, read], receipts)).toEqual([
    "community_reading[0] verifies 5 returned records. The reading AI reports reviewing 3 records and using 1 eligible firsthand reports. Those counts refer to the blind sample only; deliberately sought leads stay separate.",
    "community_reading[1] verifies one web page with no verified record count. The reading AI reports reviewing 2 records and using 1 eligible firsthand reports.",
  ]);
  expect(communityReadingNotes([{ ...watched, records_read: 400 }, { ...read, source: `${page}?page=2` }], receipts))
    .toEqual(["community_reading[0] counts more reports than records reviewed, or more records reviewed than this result returned.",
      "community_reading[1] does not match the source covered by its receipt."]);
});

it("accepts only the largest declared raw snapshot receipt, covering its distinct delivered prefix", () => {
  const video = "localVideoX", snapshot = "fixture-snapshot";
  const receipts = [
    { index: 0, kind: "youtube_comments_read" as const, claims: { video, snapshot, records: "50" } },
    { index: 1, kind: "youtube_comments_read" as const, claims: { video, snapshot, records: "745" } },
    { index: 2, kind: "youtube_comments_read" as const, claims: { video, snapshot, records: "745" } },
  ];
  const early = { source: `video:${video}`, receipt_index: 0, records_read: 50, reports_used: 4 };
  const latest = { ...early, receipt_index: 1, records_read: 745, reports_used: 12 };
  expect(communityReadingNotes([latest], receipts)).toEqual([
    "community_reading[0] verifies 745 returned records. The reading AI reports reviewing 745 records and using 12 eligible firsthand reports."
  ]);
  expect(communityReadingNotes([early, latest, { ...latest, receipt_index: 2 }], receipts)).toEqual([
    "community_reading[0] is covered by a later snapshot receipt already declared. Count it once.",
    "community_reading[1] verifies 745 returned records. The reading AI reports reviewing 745 records and using 12 eligible firsthand reports.",
    "community_reading[2] repeats a snapshot already declared. Count it once; use the latest page receipt."
  ]);
  expect(communityReadingNotes([{ ...latest, records_read: 746 }], receipts)[0]).toContain("more records reviewed");
});

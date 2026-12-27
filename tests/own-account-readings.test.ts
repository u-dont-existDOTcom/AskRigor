import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { afterEach, describe, expect, it, vi } from "vitest";

import { FINAL_CHECK_PANEL_RENDER_SOURCE } from "../apps/research-mcp/src/final-check-panel.js";
import { GEMINI_FINAL_CHECK_INPUT } from "../apps/research-mcp/src/gemini-final-check.js";
import { askRigorAddress, checkOwnAccountReadings, draftLinks } from "../apps/research-mcp/src/own-account-readings.js";
import {
  communitySkipCaveat, finalizeResearch, forumThreadDigest, type FinalizeResearchOutput
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { sourceLinkProse } from "../apps/research-mcp/src/source-link-prose.js";
import { BRACKET_FORM } from "../apps/research-mcp/src/full-protocol.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import {
  ANSWER_READING_LABELS, OWN_READING_LABELS, OWN_READINGS, ownBracketWords
} from "../apps/research-mcp/src/source-reading.js";
import { bareAddressCases, supplementalBareAddressCases, type BareAddressCase } from "./fixtures/bare-address-round2.js";
import { SOURCE_READING_SHAPE_NOTE } from "../apps/research-mcp/src/later-inputs.js";
import { advisoryNotes, assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";

// W55 point 5 and 8 (owner answer 493: 1c and 3b, 10 Dec 2026). A link no verified receipt ties to a source, and a
// ChatGPT source marker, each need the AI's own account of how it was read: an entry in later_inputs.source_reading,
// {source, reading, quote}, whose quote the draft shows, or the read-depth check holds the answer back. The studies,
// links, markers, pages and receipts are invented fixtures, not evidence about anything.
const SECRET = "own-account-readings-test-secret-0123456789ab";
const TARGET = "Invented sources the answer links";
const DOI = "10.1000/own-account-trial";
const REASON = "Invented fixture isolates readings without receipts.";
const NOT_APPLICABLE = { status: "not_applicable" as const, reason: REASON };
const AUDITED = "full text read, methods audited by AskRigor";
const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
  issueResearchReceipt(kind, claims, { secret: SECRET });
const audit = sign("study_audit", { doi: DOI, content: "a".repeat(16) });
const draft = (...paragraphs: string[]) => [...paragraphs, communitySkipCaveat(REASON)].join("\n\n");
const STUDY = `[Trial](https://doi.org/${DOI}) (${AUDITED}) compared two routines.`;
const KEY_ENTRY = { source: DOI, reading: "full_text_audited", quote: AUDITED };
const input = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  receipts: [audit], research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: REASON, commercial_review_applicability: NOT_APPLICABLE, intervention_identity: NOT_APPLICABLE,
  full_text_search: { status: "not_needed", reason: REASON }, lab_preparation: NOT_APPLICABLE,
  key_sources: [{ id: DOI, status: "validated", read_depth: "full_text_audited", answer_marker: "Trial", funding: "no_stake_found" }],
  absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], key_terms: [],
  safety_claims: [], safety_question: false, mechanism_claims: [], recommendations: [],
  answer_draft: draft(STUDY),
  later_inputs: { source_reading: [KEY_ENTRY] },
  ...overrides
});
const check = (overrides: Record<string, unknown> = {}) =>
  assertNextStepsContract(finalizeResearch(input(overrides), { secret: SECRET }));
const withEntries = (...entries: Array<Record<string, unknown>>) => ({ source_reading: [KEY_ENTRY, ...entries] });
const ownSteps = (result: FinalizeResearchOutput) => result.next_steps.filter((step) => step.includes("has no record of"));
// 1c's one step is a blocking step (next_steps, with its kind answer_draft); that its rule is read_depth is shown below,
// with the findings ledger, which names each blocking step's rule.
const held = (result: FinalizeResearchOutput) => {
  expect(result.status).toBe("not_ready");
  expect(ownSteps(result)).toHaveLength(1);
  expect(result.next_step_kinds![result.next_steps.indexOf(ownSteps(result)[0]!)]).toBe("answer_draft");
  return ownSteps(result)[0]!;
};
const needsAngles = (result: FinalizeResearchOutput) => {
  const step = held(result);
  expect(step).toContain("put the exact address in angle brackets");
  expect(step).not.toContain("unseen by AskRigor");
  return step;
};
const passes = (result: FinalizeResearchOutput) => {
  expect(result.status).not.toBe("not_ready");
  expect(result.next_steps).toEqual([]);
};

// Gemini's final check takes these inputs at 578cc6fd, and still does: 1c adds none, so it doesn't reach Gemini.
const GEMINI_INPUT_KEYS = ["answer_draft", "run", "receipts", "key_sources", "sections"];

const SHOP = "https://shop.example.com/products/invented-capsules";
const BLOG = "https://blog.example.org/2025/what-i-tried";
const READ_TO_END = "all of it, not audited, unseen by AskRigor";
const SEARCH_ONLY = "search result only, unseen by AskRigor";

describe("1c holds a source AskRigor has no record of until the answer says how it was read", () => {
  it("holds a draft with two links no receipt ties, naming both and the three fields", () => {
    const step = held(check({ answer_draft: draft(STUDY, `A [shop page](${SHOP}) sells it.`,
      `A [blog](${BLOG}) describes a routine.`) }));
    expect(step).toContain(SHOP);
    expect(step).toContain(BLOG);
    expect(step).toContain("The answer uses 2 sources AskRigor has no record of");
    expect(step).toContain("an entry {source, reading, quote}");
    for (const reading of OWN_READINGS) expect(step).toContain(`${reading} (${OWN_READING_LABELS[reading]})`);
  });

  it("holds it under the read_depth rule, one of the six that stop an answer", () => {
    const result = finalizeResearch(input({ answer_draft: draft(STUDY, `A [blog](${BLOG}) describes a routine.`) }),
      { secret: SECRET, findingsLedger: { account: "acct-own" } });
    expect(result.check_findings!.findings).toEqual(expect.arrayContaining([expect.objectContaining({
      stop: "read_depth", text: expect.stringContaining(`The answer uses a source AskRigor has no record of: ${BLOG}.`) })]));
  });

  it("keeps distinct unrecorded page fragments separate when one reading has contradictory fields", () => {
    const entry = { source: BLOG + "#A", reading: "own_read_to_end", quote: READ_TO_END };
    const answer_draft = draft(STUDY, `A [blog](${entry.source}) (${READ_TO_END}) describes a routine.`);
    const conflict = { ...entry, answer_quote: SEARCH_ONLY };
    passes(check({ answer_draft, later_inputs: withEntries(entry, { ...conflict, source: BLOG + "#B" }) }));
    const step = held(check({ answer_draft, later_inputs: withEntries(entry, conflict) }));
    expect(step).toContain("quote and answer_quote disagree");
    expect(step).not.toContain(SEARCH_ONLY);
  });

  it("passes the same draft once each has an entry whose quote it shows", () => {
    const result = check({
      answer_draft: draft(STUDY, `A [shop page](${SHOP}) (${SEARCH_ONLY}) sells it.`,
        `A [blog](${BLOG}) (${READ_TO_END}) describes a routine.`),
      later_inputs: withEntries({ source: SHOP, reading: "own_search_result", quote: SEARCH_ONLY },
        { source: BLOG, reading: "own_read_to_end", quote: READ_TO_END })
    });
    passes(result);
    expect(result.own_reading).toEqual({ linked: 3, read: 1, readings: [
      { source: SHOP, kind: "link", reading: "own_search_result" },
      { source: BLOG, kind: "link", reading: "own_read_to_end" }] });
  });

  it("holds an entry whose quote the draft doesn't show", () => {
    const step = held(check({
      answer_draft: draft(STUDY, `A [blog](${BLOG}) describes a routine.`),
      later_inputs: withEntries({ source: BLOG, reading: "own_read_to_end", quote: READ_TO_END })
    }));
    expect(step).toContain(`${BLOG} (its entry's quote is not in the answer)`);
  });

  it("holds a ChatGPT source marker with no reading, and passes it with one", () => {
    const marked = draft(STUDY, "A routine helped some people citeturn0search3.");
    expect(held(check({ answer_draft: marked }))).toContain("turn0search3");
    const said = draft(STUDY, `A routine helped some people citeturn0search3 (${SEARCH_ONLY}).`);
    passes(check({ answer_draft: said,
      later_inputs: withEntries({ source: "turn0search3", reading: "own_search_result", quote: SEARCH_ONLY }) }));
  });

  describe("AskRigor's own addresses", () => {
    afterEach(() => { vi.unstubAllEnvs(); });
    it("doesn't count AskRigor's own addresses or the Atlas's", () => {
      vi.stubEnv("ASKRIGOR_ATLAS_PUBLIC_ORIGIN", "https://atlas.invented.example");
      const result = check({ answer_draft: draft(STUDY, "See the [Atlas finding](https://askrigor.com/atlas/f/123), " +
        "[the connector](https://mcp.askrigor.com/mcp) and [the page](https://atlas.invented.example/f/9).") });
      passes(result);
      expect(result.own_reading).toEqual({ linked: 1, read: 1, readings: [] });
      expect(askRigorAddress("https://askrigor.com/atlas")).toBe(true);
      expect(askRigorAddress("https://notaskrigor.com/atlas")).toBe(false);
    });
  });

  it("leaves key sources as they were: a cited key source with no entry is held by its own step, not 1c's", () => {
    const result = check({ later_inputs: {} });
    expect(result.status).toBe("not_ready");
    expect(ownSteps(result)).toEqual([]);
    expect(result.next_steps.some((step) => step.startsWith(`Key source ${DOI} is cited in the answer without saying`)))
      .toBe(true);
  });
});

describe("1c's costs, shown", () => {
  it("passes a source named without a link and with no reading: the gap the owner accepted", () => {
    passes(check({ answer_draft: draft(STUDY, "A blog post by an invented coach describes a routine.") }));
  });

  it.each([
    ["block quote", "> [Report](" + BLOG + ") " + READ_TO_END],
    ["full reference", "[Report][1] " + READ_TO_END + "\n\n[1]: " + BLOG],
    ["collapsed reference", "[Report][] " + READ_TO_END + "\n\n[report]: <" + BLOG + '> "Title"'],
    ["shortcut reference", "[Report] " + READ_TO_END + "\n\n[Report]: " + BLOG],
    ["footnote", "Report[^1]. " + READ_TO_END + "\n\n[^1]: " + BLOG],
    ["footnote with prose", "Report[^1].\n\n[^1]: See [report](" + BLOG + "). " + READ_TO_END],
    ["HTML anchor", "<p>As <a title='other href=x' HREF='" + BLOG + "'>the report</a> explains. " + READ_TO_END + "</p>"]
  ])("holds and counts a %s link, then accepts its displayed reading", (_, body) => {
    const answer_draft = draft(STUDY, body!);
    const missing = check({ answer_draft });
    expect(held(missing)).toContain(BLOG);
    expect(missing.own_reading).toMatchObject({ linked: 2, read: 1 });
    const fixed = check({ answer_draft, later_inputs: withEntries({ source: BLOG, reading: "own_read_to_end",
      quote: READ_TO_END }) });
    passes(fixed);
    expect(fixed.own_reading?.readings).toEqual([{ source: BLOG, kind: "link", reading: "own_read_to_end" }]);
  });

  it("omits images, code, schemeless addresses and unused definitions", () => {
    const body = ["![report](" + BLOG + ")", "\x60" + BLOG + "\x60", "www.shop.example/page",
      "~~~html\n<a href='" + BLOG + "'>report</a>\n~~~", "[unused]: " + BLOG,
      "[^unused]: See [here](" + BLOG + ")."].join("\n\n");
    expect(check({ answer_draft: draft(STUDY, body) }).own_reading).toEqual({ linked: 1, read: 1, readings: [] });
  });

  it("asks a reading for a shop page, a link that is not evidence", () => {
    expect(held(check({ answer_draft: draft(STUDY, `You can buy it [here](${SHOP}).`) }))).toContain(SHOP);
  });

  it("passes readings given only in a closing paragraph, since where they sit is not checked", () => {
    passes(check({
      answer_draft: draft(STUDY, `A [blog](${BLOG}) describes a routine.`, `How each source was read: ${READ_TO_END}.`),
      later_inputs: withEntries({ source: BLOG, reading: "own_read_to_end", quote: READ_TO_END })
    }));
  });

  it("accepts 200 entries including the key source and names the first link beyond the cap", () => {
    const entries = Array.from({ length: 200 }, (_, index) => ({ source: "https://site.example/" + index,
      reading: "own_search_result", quote: SEARCH_ONLY }));
    const many = (n: number) => check({ answer_draft: draft(STUDY, entries.slice(0, n).map(({ source }) =>
      "[Page](" + source + ")").join(" "), SEARCH_ONLY), later_inputs: withEntries(...entries.slice(0, n)) });
    passes(many(199));
    const over = many(200);
    expect(held(over)).toContain(entries[199]!.source);
    expect(over.notes).toContain("source_reading: kept at most 200 items to stay within the list's size limit.");
  });

  it("accepts a 2,000-character link and holds one character more", () => {
    const exact = BLOG.padEnd(2_000, "a");
    const long = (source: string) => check({ answer_draft: draft(STUDY, "[Page](" + source + ") " + SEARCH_ONLY),
      later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
    passes(long(exact));
    const step = held(long(exact + "a"));
    expect(step).toContain(exact.slice(0, 160) + "…");
    expect(step).toContain("address exceeds 2000 characters; use a shorter exact source link in answer_draft");
    expect(step).not.toContain(exact + "a");
  });

  it("keeps the existing size note for a non-link source id", () => {
    const result = check({ later_inputs: withEntries({ source: "x".repeat(301), reading: "own_search_result",
      quote: SEARCH_ONLY }) });
    expect(result.notes).toContain("source_reading[1].source: dropped: needs at most 300 characters.");
  });

  it("accepts an unopened source with a declared reading", () => {
    const words = "not read for this answer, unseen by AskRigor";
    const result = check({ answer_draft: draft(STUDY, "[Page](" + BLOG + ") " + words),
      later_inputs: withEntries({ source: BLOG, reading: "own_not_opened", quote: words }) });
    passes(result);
    expect(render(result).join("\n")).toContain(BLOG + ", not read for this answer");
  });

  it("reports a summary separately from a search result using the declaration and the translated note", () => {
    const quote = "résumé de l’éditeur uniquement, non vu par AskRigor";
    const result = check({ answer_draft: draft(STUDY, `[Rapport](${BLOG}) (${quote}).`),
      later_inputs: withEntries({ source: BLOG, reading: "own_summary", quote }) });
    passes(result);
    expect(render(result)).toContain(`What the AI says it read: ${BLOG}, only a summary of it, unseen by AskRigor.`);
  });

  it("refuses examined for a search result alone", () => {
    expect(held(check({ answer_draft: draft(STUDY, "[Page](" + BLOG + ") " + SEARCH_ONLY),
      later_inputs: withEntries({ source: BLOG, reading: "own_search_result_examined", quote: SEARCH_ONLY }) })))
      .toContain(BLOG);
  });

  it("directs alternate addresses to the recorded address and asks for the fetched trial receipt", () => {
    const trial = "https://clinicaltrials.gov/study/NCT01234567";
    const step = held(check({ answer_draft: draft(STUDY, "[Publisher](" + BLOG + ") and [trial](" + trial + ").") }));
    expect(step).toContain("use the address AskRigor's result gave");
    expect(step).toContain("fetch_clinical_trial");
    expect(step).toContain("pass the research_receipt from fetch_clinical_trial");
    expect(step).toContain(BRACKET_FORM);
  });

  it("keeps the deepest shown reading for a repeated link in either order and notes the choice", () => {
    const entries = [{ source: BLOG, reading: "own_search_result", quote: SEARCH_ONLY },
      { source: BLOG, reading: "own_read_to_end", quote: READ_TO_END },
      { source: BLOG, reading: "own_read_to_end_examined", quote: "words absent from this answer" }];
    for (const ordered of [entries, entries.toReversed()]) {
      const result = check({ answer_draft: draft(STUDY, BLOG, SEARCH_ONLY, BLOG, READ_TO_END),
        later_inputs: withEntries(...ordered) });
      passes(result);
      expect(result.own_reading?.readings).toEqual([{ source: BLOG, kind: "link", reading: "own_read_to_end" }]);
      expect(advisoryNotes(result)).toContain("source_reading gives multiple entries for " + BLOG +
        ". The check kept the deepest reading shown in the answer: own_read_to_end.");
    }
  });

  it("asks to replace a source marker and declare the replacement link in the same round", () => {
    const marked = check({ answer_draft: draft(STUDY, "See citeturn0search3.") });
    expect(held(marked)).toContain("Replace each ChatGPT source marker with its source's link and give the entry for that link.");
    expect(held(marked)).not.toContain("link or marker exactly");
    passes(check({ answer_draft: draft(STUDY, BLOG, SEARCH_ONLY),
      later_inputs: withEntries({ source: BLOG, reading: "own_search_result", quote: SEARCH_ONLY }) }));
  });

  it.each(["によると", "”", "،"])("uses main's bare-address handling before adjacent prose or punctuation %s", (suffix) => {
    const answer_draft = draft(STUDY, "See " + BLOG + suffix + " " + SEARCH_ONLY);
    const unresolved = check({ answer_draft });
    const step = suffix === "によると" ? needsAngles(unresolved) : held(unresolved);
    expect(step).toContain(BLOG);
    expect(unresolved.own_reading?.linked).toBe(2);
    const result = check({ answer_draft, later_inputs: withEntries({ source: BLOG, reading: "own_search_result", quote: SEARCH_ONLY }) });
    passes(result);
    expect(result.own_reading?.readings.map(({ source }) => source)).toEqual([BLOG]);
  });

  it.each(["https://example.com/docs/_v1_/guide", "https://example.com/a*b*c",
    "https://example.com/x?var=_one_&y=two", "https://example.com/wiki/Foo_(bar)_and_(baz)"])(
    "preserves literal Markdown path characters through the actual final check: %s", (source) => {
      const answer_draft = draft(STUDY, `See ${source}. ${SEARCH_ONLY}`);
      expect(held(check({ answer_draft }))).toContain(source);
      const result = check({ answer_draft, later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
      passes(result);
      expect(result.own_reading?.readings).toEqual([{ source, kind: "link", reading: "own_search_result" }]);
    });

  // Round 3: replay the visible address and the actual signed-receipt final check on main.
  it.each([
    ["See https://en.wikipedia.org/wiki/Mercury\\_(planet) for more.", "https://en.wikipedia.org/wiki/Mercury_(planet)"],
    ["See https://example.org/q?a=1&amp;b=2 for more.", "https://example.org/q?a=1&b=2"],
    ["See https://example.org/\\~user/page for more.", "https://example.org/~user/page"],
    ["See https://example.org/a\\*b for more.", "https://example.org/a*b"],
    ["*See https://example.org/a\\*b* for more.", "https://example.org/a*b"],
    ["See https://example.org/a\\[b](c) for more.", "https://example.org/a[b](c)"]
  ])("decodes Markdown bare-address escapes as main does: %s", (body, source) => {
    expect(draftLinks(sourceLinkProse(body))).toEqual([source]);
    const result = check({ answer_draft: draft(STUDY, body, SEARCH_ONLY),
      later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
    passes(result);
    expect(result.own_reading?.readings).toEqual([{ source, kind: "link", reading: "own_search_result" }]);
  });

  it("decodes Markdown bare-address escapes as main does: an escaped star is not part of a closing run", () => {
    const body = "*See https://example.org/a\\** for more.";
    // The first star is text; the second closes emphasis. Main still trims a trailing literal star.
    expect(sourceLinkProse(body)[0]).toBe("See https://example.org/a* for more.");
    const source = "https://example.org/a";
    expect(draftLinks(sourceLinkProse(body))).toEqual([source]);
    const result = check({ answer_draft: draft(STUDY, body, SEARCH_ONLY),
      later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
    passes(result);
    expect(result.own_reading?.readings).toEqual([{ source, kind: "link", reading: "own_search_result" }]);
  });

  it.each([
    ["See https://example.org/a\\<mark> for more.", "See https://example.org/a<mark> for more.", "https://example.org/a"],
    ["*See https://example.org/a\\\\* for more.", "See https://example.org/a\\ for more.", "https://example.org/a\\"]
  ])("decodes Markdown bare-address escapes as main does at the span limit: %s", (body, visible, source) => {
    expect(sourceLinkProse(body)[0]).toBe(visible);
    expect(draftLinks(sourceLinkProse(body))).toEqual([source]);
    const result = check({ answer_draft: draft(STUDY, body, SEARCH_ONLY),
      later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
    passes(result);
    expect(result.own_reading?.readings).toEqual([{ source, kind: "link", reading: "own_search_result" }]);
  });

  it("pins main's accepted Latin prefix limit instead of adding a new cut test", () => {
    const short = "https://de.wikipedia.org/wiki/Auto";
    const long = short + "bahnbrücke";
    const result = check({ answer_draft: draft(STUDY, short, long, SEARCH_ONLY),
      later_inputs: withEntries({ source: short, reading: "own_search_result", quote: SEARCH_ONLY }) });
    passes(result);
    expect(result.own_reading?.readings.map(({ source }) => source)).toEqual([short]);
    expect(result.own_reading?.linked).toBe(2);
  });

  it.each(["https://example.com/München", "https://example.com/Santé", "https://example.com/ビタミンD",
    "https://example.com/カルシウム", "https://example.com/العربية"])(
    "accepts an exactly declared standalone non-ASCII address without rewriting: %s", (source) => {
      const answer_draft = draft(STUDY, source + " " + SEARCH_ONLY);
      held(check({ answer_draft }));
      passes(check({ answer_draft, later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) }));
    });

  it.each([
    ["根拠は", "https://clinicaltrials.gov/study/NCT01234567", "によると、"],
    ["见", "https://zh.example.org/法令", "指出该研究"],
    ["ดู ", "https://th.example.org/วิตามินดี", "ช่วยได้"],
    ["자세한 내용은 ", "https://example.org/page", "에서 확인하세요"]
  ])("uses main's exact declarations with no receipt in %s", (before, source, after) => {
    const answer_draft = draft(STUDY, before + source + after, SEARCH_ONLY);
    needsAngles(check({ answer_draft }));
    const result = check({ answer_draft, later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
    passes(result);
    expect(result.own_reading?.readings).toEqual([{ source, kind: "link", reading: "own_search_result" }]);
  });

  it("requests angle brackets for the fetched trial before Japanese prose without attributing an unseen reading", () => {
    const trial = "https://clinicaltrials.gov/study/NCT01234567";
    const receipts = [audit, sign("clinical_trial_record", { nct: "NCT01234567" })];
    const result = check({ receipts, answer_draft: draft(STUDY, "根拠は" + trial + "によると、") });
    expect(needsAngles(result)).toContain(trial);
    expect(result.own_reading?.readings).toEqual([]);
    expect(render(result).join(" ")).not.toContain(trial + ", ");
    const fixed = check({ receipts, answer_draft: draft(STUDY, "根拠は<" + trial + ">によると、") });
    passes(fixed);
    expect(fixed.own_reading).toEqual({ linked: 2, read: 2, readings: [] });
  });

  it("requests angle brackets for an audited PubMed link before Chinese prose", () => {
    const paper = "https://pubmed.ncbi.nlm.nih.gov/12345678/";
    const receipts = [audit, sign("study_audit", { pmid: "12345678", content: "b".repeat(16) })];
    expect(needsAngles(check({ receipts, answer_draft: draft(STUDY, "见" + paper + "指出该研究") }))).toContain(paper);
    const fixed = check({ receipts, answer_draft: draft(STUDY, "见<" + paper + ">指出该研究") });
    passes(fixed);
    expect(fixed.own_reading).toEqual({ linked: 2, read: 2, readings: [] });
  });

  it("does not use a receipt for a shorter, different NCT path", () => {
    const source = "https://clinicaltrials.gov/study/NCT01234567suffix";
    const receipts = [audit, sign("clinical_trial_record", { nct: "NCT01234567" })];
    const result = check({ receipts, answer_draft: draft(STUDY, "根拠は" + source + "によると、") });
    expect(needsAngles(result)).toContain(source);
    expect(result.own_reading).toEqual({ linked: 2, read: 1, readings: [] });
  });

  it("keeps main's ordinary full-stop reading of a receipted thread", () => {
    const source = "https://forum.example.org/t/invented-routine/42";
    const receipts = [audit, sign("forum_thread_read", { u: forumThreadDigest(source), n: 900, v: "page", e: "1",
      pv: "0", pa: "0" })];
    expect(forumThreadDigest(source + ".")).toBe(forumThreadDigest(source));
    const result = check({ receipts, answer_draft: draft(STUDY, source + ".") });
    passes(result);
    expect(result.own_reading).toEqual({ linked: 2, read: 2, readings: [] });
  });

  it.each(["Guillain–Barré_syndrome", "Ehlers–Danlos_syndromes", "Creutzfeldt–Jakob_disease",
    "Epstein–Barr_virus", "Stevens–Johnson_syndrome", "Mann–Whitney_U_test"])(
    "keeps main's whole Wikipedia en-dash address: %s", (title) => {
      const source = "https://en.wikipedia.org/wiki/" + title;
      const answer_draft = draft(STUDY, "See " + source + " for background.", SEARCH_ONLY);
      expect(held(check({ answer_draft }))).toContain(source);
      const result = check({ answer_draft, later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
      passes(result);
      expect(result.own_reading?.readings).toEqual([{ source, kind: "link", reading: "own_search_result" }]);
    });

  it.each(["—", "…", "،", "؟", "؛", "।", "。", "”"])(
    "preserves punctuation inside an explicit Markdown destination: %s", (mark) => {
      const source = "https://example.org/a" + mark + "b";
      const result = check({ answer_draft: draft(STUDY, `[Page](${source})`, SEARCH_ONLY),
        later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
      passes(result);
      expect(result.own_reading?.readings).toEqual([{ source, kind: "link", reading: "own_search_result" }]);
    });

  it.each(["_", "__", "**", "~~"])("lets Markdown pair a closing %s after a source", (mark) => {
    const source = "https://example.org/a";
    const body = mark + "Source: " + source + mark;
    expect(draftLinks(sourceLinkProse(body))).toEqual([source]);
    const result = check({ answer_draft: draft(STUDY, body, SEARCH_ONLY),
      later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
    passes(result);
    expect(result.own_reading?.readings).toEqual([{ source, kind: "link", reading: "own_search_result" }]);
  });

  it("keeps a literal final underscore or tilde and recognizes an italic PubMed address", () => {
    expect(draftLinks(sourceLinkProse("**_Source: https://example.org/a_**"))).toEqual(["https://example.org/a"]);
    for (const suffix of ["_", "__", "~", "~~"]) {
      const source = "https://example.org/a" + suffix;
      expect(draftLinks(sourceLinkProse(source))).toEqual([source]);
      const result = check({ answer_draft: draft(STUDY, source, SEARCH_ONLY),
        later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
      passes(result);
    }
    const paper = "https://pubmed.ncbi.nlm.nih.gov/12345678/";
    const receipts = [audit, sign("study_audit", { pmid: "12345678", content: "b".repeat(16) })];
    const result = check({ receipts, answer_draft: draft(STUDY, "_Source: " + paper + "_") });
    passes(result);
    expect(result.own_reading).toEqual({ linked: 2, read: 2, readings: [] });
  });

  it("trims clickable HTML href space and keeps neighboring HTML blocks separate", () => {
    const answer_draft = draft(STUDY, `<a href=" ${BLOG} ">Blog</a> ${SEARCH_ONLY}`);
    expect(held(check({ answer_draft }))).toContain(BLOG);
    passes(check({ answer_draft, later_inputs: withEntries({ source: BLOG, reading: "own_search_result", quote: SEARCH_ONLY }) }));
    expect(draftLinks(sourceLinkProse(`<section>${BLOG}</section><section>words</section>`))).toEqual([BLOG]);
  });

  it("does not reinterpret code, explicit link labels, or Markdown link destinations as bare sources", () => {
    expect(draftLinks(sourceLinkProse("See \`https://code.example/a*b*c\` and " +
      `[https://label.example/a*b*c](${BLOG}) and <https://angle.example/_x_>.`)))
      .toEqual([BLOG, "https://angle.example/_x_"]);
    expect(draftLinks(sourceLinkProse(`_${BLOG}_ and **${BLOG}**`))).toEqual([BLOG, BLOG]);
  });

  it("explains an overlong link and an unnecessary AskRigor declaration", () => {
    const long = "https://example.com/" + "x".repeat(2100);
    expect(held(check({ answer_draft: draft(STUDY, long) }))).toContain("address exceeds 2000 characters");
    const source = "https://askrigor.com/atlas/findings/P-1001";
    const result = check({ answer_draft: draft(STUDY, source, SEARCH_ONLY),
      later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
    passes(result);
    expect(advisoryNotes(result)).toContain(`source_reading gives ${source} the declared reading own_search_result, which is an AskRigor address and needs no entry: leave it out.`);
  });

  it("uses the declared boundary in a Unicode path and keeps exact mixed-script destinations intact", () => {
    const law = "https://law.example.org/法令";
    const prose = "によると";
    const checkLinks = (body: string, source: string) => check({ answer_draft: draft(STUDY, body, SEARCH_ONLY),
      later_inputs: withEntries({ source, reading: "own_search_result", quote: SEARCH_ONLY }) });
    for (const [body, source] of [[law + prose, law], [law + prose, law + prose],
      ["<" + law + prose + ">", law + prose], ["[法令](" + law + prose + ")", law + prose]] as const) {
      const result = checkLinks(body, source);
      passes(result);
      expect(result.own_reading?.readings.map((entry) => entry.source)).toEqual([source]);
    }
    expect(held(checkLinks("[法令](" + law + prose + ")", law))).toContain(law + prose);
  });

  it("counts distinct link addresses and identifies a partial reading in the panel", () => {
    expect(render(check())).toContain("AskRigor read part or all of the source at the checked draft's only link.");
    const unread = check({ key_sources: [], answer_draft: draft(BLOG, SEARCH_ONLY),
      later_inputs: { source_reading: [{ source: BLOG, reading: "own_search_result", quote: SEARCH_ONLY }] } });
    passes(unread);
    expect(render(unread)).toContain("AskRigor has no record of reading the source at the checked draft's only link.");
    const links = [BLOG, BLOG + "#part"];
    const result = check({ answer_draft: draft(STUDY, ...links, SEARCH_ONLY),
      later_inputs: withEntries(...links.map((source) => ({ source, reading: "own_search_result", quote: SEARCH_ONLY }))) });
    expect(render(result)).toContain("AskRigor read part or all of the sources at 1 of the checked draft's 3 links.");
  });

  it("speaks plainly when no linked source was read and gives bracket form even without key studies", () => {
    const result = check({ receipts: [], key_sources: [], answer_draft: draft(BLOG, SHOP, SEARCH_ONLY),
      later_inputs: { source_reading: [BLOG, SHOP].map((source) => ({ source, reading: "own_search_result", quote: SEARCH_ONLY })) } });
    passes(result);
    expect(render(result)).toContain("AskRigor has no record of reading the sources at the checked draft's 2 links.");
    const blocked = check({ receipts: [], key_sources: [], answer_draft: draft(BLOG), later_inputs: {} });
    expect(held(blocked).split(BRACKET_FORM)).toHaveLength(2);
  });

  it("names at most 60 sources in its step and counts the rest", () => {
    const links = Array.from({ length: 63 }, (_, index) => `https://site${index}.example.net/page`);
    const step = held(check({ answer_draft: draft(STUDY, links.map((link) => `[Page](${link})`).join(" ")) }));
    expect(step).toContain(`${links[59]}, and 3 more. For each`);
    expect(step).not.toContain(links[60]!);
  });

  it("adds these words per source, as the plan records", () => {
    for (const reading of OWN_READINGS) {
      expect(ownBracketWords(reading)).toMatch(/, unseen by AskRigor$/u);
    }
  });
});

// The repository has no DOM library; this shim, like the panel tests', rejects HTML assignment.
class Element {
  children: Element[] = [];
  hidden = false;
  private text = "";
  constructor(readonly tagName: string) {}
  get textContent(): string { return this.text + this.children.map((child) => child.textContent).join(""); }
  set textContent(value: string) { this.text = String(value); this.children = []; }
  set innerHTML(_value: string) { throw new Error("Result text must never be HTML"); }
  appendChild(child: Element): Element { this.children.push(child); return child; }
  replaceChildren(): void { this.children = []; this.text = ""; }
  setAttribute(): void {}
  addEventListener(): void {}
  all(tag: string): Element[] {
    return this.children.flatMap((child) => [...(child.tagName === tag ? [child] : []), ...child.all(tag)]);
  }
}
function render(result: FinalizeResearchOutput): string[] {
  const root = new Element("main");
  const document = { getElementById: (id: string) => id === "final-check-panel" ? root : null,
    createElement: (tag: string) => new Element(tag) };
  runInNewContext(`${FINAL_CHECK_PANEL_RENDER_SOURCE}\nrenderFinalCheck(document, result);`, { document, result, URL });
  return root.all("p").map(({ textContent }) => textContent);
}

describe("3b: examined, not audited, is a declaration unseen by AskRigor", () => {
  it("accepts an examined reading without checking it, and shows it apart as unseen by AskRigor", () => {
    const words = "part of it, examined, not audited, unseen by AskRigor";
    const result = check({
      answer_draft: draft(STUDY, `A [blog](${BLOG}) (${words}) describes a routine.`),
      later_inputs: withEntries({ source: BLOG, reading: "own_read_in_part_examined", quote: words })
    });
    passes(result);
    const shown = render(result);
    expect(shown).toContain("AskRigor read part or all of the sources at 1 of the checked draft's 2 links.");
    const apart = shown.find((line) => line.startsWith("What the AI says it read"));
    expect(apart).toBe("What the AI says it read: " +
      `${BLOG}, part of it, examined, not audited, unseen by AskRigor.`);
    // Nowhere else does the panel give the blog a reading, and nowhere is it said to be AskRigor's: that line is shown
    // once, and no other line names the blog. (Written without String.prototype.includes on the address, which code
    // scanning reads as a URL check, js/incomplete-url-substring-sanitization; this is a test's comparison of text.)
    expect(shown.filter((line) => line === apart)).toHaveLength(1);
    expect(shown.filter((line) => line !== apart).join("\n")).not.toContain(BLOG);
  });

  it("holds a link whose entry claims AskRigor audited it, as an own reading is the only kind such a link takes", () => {
    const result = check({
      answer_draft: draft(STUDY, `A [blog](${BLOG}) (${AUDITED}) describes a routine.`),
      later_inputs: withEntries({ source: BLOG, reading: "full_text_audited", quote: AUDITED })
    });
    expect(held(result)).toContain(BLOG);
    expect(advisoryNotes(result)).toContain(`source_reading names ${BLOG}, an unrecorded link or source marker: use only an own_* reading for this source, with the exact link or marker and the answer's words about its reading.`);
    expect(advisoryNotes(result)).not.toContain(`source_reading names ${BLOG}, which key_sources does not list: give each ` +
      "key source's id as key_sources gives it, or leave the entry out.");
    expect(held(result)).toContain("own_search_result");
  });

  it("holds a key source claimed audited with no audit receipt, as today", () => {
    // Pinned from main at 578cc6fd, with the W149 linked funding correction added.
    const result = check({ receipts: [sign("pubmed_record", { pmid: "31415926", doi: DOI, abs: "1" })] });
    expect(result.status).toBe("not_ready");
    expect(result.next_step_kinds).toEqual(["declaration", "answer_draft"]);
    expect(result.next_steps).toEqual([`Key source ${DOI} cannot support read_depth full_text_audited with these ` +
      "receipts; give read_depth partial_text or another lower value reflecting what was read, or pass its matching " +
      "research_receipt. If you choose a lower depth for this source, set its funding to not_checked; " +
      `keep both only by supplying the matching receipt.`, `source_reading gives ${DOI} the reading full_text_audited (${AUDITED}), more than this ` +
      "call's receipts show: they show abstract_only (abstract only, not audited). Remove the source_reading entry claiming " +
      `full_text_audited for ${DOI}, or change its reading to abstract_only, with the answer's words saying so, in its ` +
      "language, copied into its quote."]);
  });
});

describe("the rest of the entries", () => {
  it("names the three right fields when the AI guesses others", () => {
    const result = check({
      answer_draft: draft(STUDY, `A [blog](${BLOG}) (${READ_TO_END}) describes a routine.`),
      later_inputs: { source_reading: [KEY_ENTRY, { url: BLOG, depth: "own_read_to_end", text: READ_TO_END }] }
    });
    expect(result.status).toBe("not_ready");
    // The entry is left out, with a note per field, then the three right fields, once.
    expect(result.notes).toEqual(expect.arrayContaining(["source_reading[1].url: dropped an unknown field.",
      SOURCE_READING_SHAPE_NOTE]));
    expect(result.notes.filter((note) => note === SOURCE_READING_SHAPE_NOTE)).toHaveLength(1);
    expect(SOURCE_READING_SHAPE_NOTE).toContain("these three fields and no others: source (");
    expect(SOURCE_READING_SHAPE_NOTE).toContain("readings named in the final-check step or the invalid-reading note");
    expect(SOURCE_READING_SHAPE_NOTE).toContain("), and quote (");
    // And the step for the link, in the same result, names them too.
    expect(held(result)).toContain("an entry {source, reading, quote}");
    // An entry that parses gets no such note.
    expect(check().notes ?? []).not.toContain(SOURCE_READING_SHAPE_NOTE);
  });

  it("notes an entry for an unrecorded reading for a link AskRigor has a record of, and one for nothing in the draft", () => {
    const result = check({
      answer_draft: draft(STUDY),
      later_inputs: withEntries({ source: `https://doi.org/${DOI}`, reading: "own_read_to_end", quote: AUDITED },
        { source: BLOG, reading: "own_read_to_end", quote: AUDITED })
    });
    passes(result);
    expect(advisoryNotes(result)).toContain(`source_reading gives https://doi.org/${DOI} the declared reading ` +
      "own_read_to_end, but AskRigor has a record of it: say beside it the reading AskRigor's result names, and leave " +
      "the entry out.");
    expect(advisoryNotes(result)).toContain(`source_reading gives ${BLOG} the declared reading own_read_to_end, but the ` +
      "answer doesn't link it or hold it as a source marker: give the link or marker exactly as answer_draft has it, " +
      "or leave the entry out.");
  });

  // The review of W55's first build: an entry for an unrecorded reading for a key source's id was told the answer doesn't link it,
  // while the answer cites it as a key source. The note now says a key source takes the reading the result names.
  it("notes an entry for an unrecorded reading for a key source's id as one a key source can't take", () => {
    const result = check({ later_inputs: { source_reading: [{ source: DOI, reading: "own_read_to_end", quote: AUDITED }] } });
    expect(result.status).toBe("not_ready");
    expect(ownSteps(result)).toEqual([]);
    expect(result.next_steps).toEqual([expect.stringContaining(`Key source ${DOI} is cited in the answer without saying ` +
      "how it was read")]);
    const notes = advisoryNotes(result);
    expect(notes).toContain(`source_reading gives ${DOI} the declared reading own_read_to_end, but it is a key source, ` +
      "which needs a key-source reading: give it the reading finalize_research's result names for it, and " +
      "leave this entry out.");
    expect(notes.join(" ")).not.toContain("doesn't link it or hold it as a source marker");
  });

  it("counts a forum thread read here, a video a receipt names and a trial a search listed as recorded", () => {
    const thread = "https://forum.example.org/t/invented-routine/42";
    const video = "https://www.youtube.com/watch?v=Ab3dE6gH9jK";
    const trial = "https://clinicaltrials.gov/study/NCT01234567";
    const receipts = [audit, sign("forum_thread_read", { u: forumThreadDigest(thread), n: 900, v: "page", e: "1",
      pv: "0", pa: "0" }), sign("youtube_video_metadata", { video: "Ab3dE6gH9jK", access: "complete" }),
      sign("literature_search", { src: "ctgov", q: "x", ret: 1, ids: ["NCT01234567"] })];
    const result = check({ receipts, answer_draft: draft(STUDY, `A [thread](${thread}), a [video](${video}) and a ` +
      `[trial](${trial}) say so.`) });
    expect(ownSteps(result)).toEqual([]);
    // Only the audited paper and the thread contributed content.
    expect(result.own_reading).toMatchObject({ linked: 4, read: 2 });
  });

  it("counts only the exact fetched registration as read, without an unseen declaration", () => {
    const source = "https://clinicaltrials.gov/study/NCT01234567";
    const other = "https://clinicaltrials.gov/study/NCT01234568";
    const receipts = [audit, sign("clinical_trial_record", { nct: "NCT01234567" })];
    const result = check({ receipts, answer_draft: draft(STUDY, source, other) });
    expect(held(result)).toContain(other);
    expect(held(result)).not.toContain(source);
    expect(result.own_reading).toMatchObject({ linked: 3, read: 2 });
    const valid = check({ receipts, answer_draft: draft(STUDY, source) });
    passes(valid);
    expect(valid.own_reading).toEqual({ linked: 2, read: 2, readings: [] });
    const bad = check({ receipts: [audit, receipts[1]!.slice(0, -1)], answer_draft: draft(STUDY, source) });
    expect(held(bad)).toContain(source);
  });

  it.each(["https://classic.clinicaltrials.gov/ct2/show/", "https://clinicaltrials.gov/show/",
    "https://clinicaltrials.gov/ct2/show/record/"])("recognizes a fetched trial's alternate address %s", (base) => {
    const receipts = [audit, sign("clinical_trial_record", { nct: "NCT01234567" })];
    const result = check({ receipts, answer_draft: draft(STUDY, base + "NCT01234567") });
    passes(result);
    expect(result.own_reading).toEqual({ linked: 2, read: 2, readings: [] });
    const other = base + "NCT01234568";
    expect(held(check({ receipts, answer_draft: draft(STUDY, other) }))).toContain(other);
  });

  it("counts a paper as read from its abstract or deeper, even when a DOI lookup accompanied it", () => {
    const doiRecord = sign("doi_resolution", { doi: DOI });
    const pubmed = (abs: string) => sign("pubmed_record", { pmid: "31415926", doi: DOI, abs });
    for (const receipts of [[doiRecord], [doiRecord, pubmed("0")]]) {
      expect(check({ receipts }).own_reading).toMatchObject({ linked: 1, read: 0 });
    }
    expect(check({ receipts: [doiRecord, pubmed("1")] }).own_reading).toMatchObject({ linked: 1, read: 1 });
  });

  it("counts only the linked video whose comments a community audit returned", () => {
    const videos = ["Ab3dE6gH9jK", "Jk4Lm7Np2Qr"];
    const receipts = [audit, sign("youtube_community_audit", { videos, read: [videos[1]!] })];
    const result = check({ receipts, answer_draft: draft(STUDY, ...videos.map((id) => `https://youtu.be/${id}`)) });
    expect(result.own_reading).toMatchObject({ linked: 3, read: 2 });
  });
});

describe("any language and field", () => {
  it("keeps a bare Japanese address intact when its reading follows without a space", () => {
    const law = "https://law.example.org/法令/17";
    const quote = "検索結果のみ、AskRigorは未確認";
    const answer_draft = draft(STUDY, `法律の本文 ${law}（${quote}）によると必要です。参照先は${law}。以上。`);
    const missing = held(check({ answer_draft }));
    expect(missing).toContain(law);
    expect(missing).not.toContain(law + "（");
    expect(missing).not.toContain(law + "。以上。");
    const result = check({ answer_draft, later_inputs: withEntries({ source: law, reading: "own_search_result", quote }) });
    passes(result);
    expect(result.own_reading?.readings.map(({ source }) => source)).toEqual([law]);
  });

  it("takes a Japanese draft with its quotes, and a draft written right to left", () => {
    const ja = "検索結果のみ、AskRigorは未確認";
    passes(check({
      answer_draft: draft(STUDY, `[ブログ](${BLOG})（${ja}）はある習慣を紹介しています。`),
      later_inputs: withEntries({ source: BLOG, reading: "own_search_result", quote: ja })
    }));
    const he = "נקרא עד הסוף, לא נבדק, לא נצפה על ידי AskRigor";
    passes(check({
      answer_draft: draft(STUDY, `[בלוג](${BLOG}) (${he}) מתאר שגרה.`),
      later_inputs: withEntries({ source: BLOG, reading: "own_read_to_end", quote: he })
    }));
    expect(held(check({ answer_draft: draft(STUDY, `[בלוג](${BLOG}) מתאר שגרה.`) }))).toContain(BLOG);
  });

  it("asks the same of a law text and a company filing", () => {
    const law = "https://www.legislation.example.gov/acts/2024/17/section/3";
    const filing = "https://filings.example.com/archives/0001234567-25-000042/annual-report.htm";
    const step = held(check({ answer_draft: draft(STUDY, `The [act](${law}) requires it, and the company's ` +
      `[annual report](${filing}) says it sells it.`) }));
    expect(step).toContain(law);
    expect(step).toContain(filing);
  });
});

// Round 2: use real signed receipts and the actual finalization gate rather than a URL/receipt-store sketch.
describe("round 2 bare addresses", () => {
  const forum = "https://forum.example.org/t/invented-routine/42";
  const reddit = "https://www.reddit.com/r/supplements/comments/abc123/magnesium_and_sleep/";
  const publisherDOI = "10.1056/nejmoa2034577";
  const round2 = ({ name, body, declared }: BareAddressCase, added: readonly string[] = []) => {
    const receipts = [audit, sign("study_audit", { pmid: "12345678", content: "b".repeat(16) }),
      sign("study_audit", { doi: "10.1016/j.cell.2020.01.001", content: "c".repeat(16) }),
      sign("study_audit", { pmcid: "PMC1234567", content: "d".repeat(16) }),
      ...(!name.startsWith("1c ") ? [
        sign("literature_search", { src: "ctgov", q: "x", ret: 1, ids: ["NCT01234567"] }),
        ...(/^#(?:20|21|22) /u.test(name) ? [] : [sign("clinical_trial_record", { nct: "NCT01234567" })])
      ] : []),
      sign("youtube_video_metadata", { video: "dQw4w9WgXcQ", access: "complete" }),
      ...[forum, reddit, "https://forum.example.org/t/法令/42"].map((source) => sign("forum_thread_read", { u: forumThreadDigest(source),
        n: 900, v: "page", e: "1", pv: "0", pa: "0" }))];
    const entries = [...new Set([...declared, ...added])].map((source) =>
      ({ source, reading: "own_search_result", quote: SEARCH_ONLY }));
    const key = name.startsWith("#28 ");
    if (key) receipts.push(sign("study_audit", { doi: publisherDOI, content: "e".repeat(16) }));
    return check({ receipts, answer_draft: draft(STUDY, body, SEARCH_ONLY,
      ...(key ? ["Other study (" + AUDITED + ")."] : [])),
      later_inputs: withEntries(...entries, ...(key ? [{ source: publisherDOI, reading: "full_text_audited", quote: AUDITED }] : [])),
      ...(key ? { key_sources: [
        { id: DOI, status: "validated", funding: "lesser_tie", read_depth: "full_text_audited", answer_marker: "Trial" },
        { id: publisherDOI, status: "validated", funding: "lesser_tie", read_depth: "full_text_audited", answer_marker: "Other study" }
      ] } : {})
    });
  };

  // Pin main's resolver, not the discarded proposal. The only parser differences retained here
  // are the separately reviewed literal Markdown-path/construct handling.
  it.each([...bareAddressCases, ...supplementalBareAddressCases])("$name", (row) => {
    const result = round2(row);
    if (row.outcome === "pass") passes(result);
    else {
      const step = held(result);
      expect(step).toContain(row.stepPrefix);
      if (row.outcome === "angles") expect(step).toContain("put the exact address in angle brackets");
      else expect(step).not.toContain("put the exact address in angle brackets");
    }
    expect(result.own_reading?.linked ?? 0).toBe(row.linked);
    expect(result.own_reading?.read ?? 0).toBe(row.read);
    expect(result.own_reading?.readings.map(({ source }) => source) ?? []).toEqual(row.readings);
  });
});

describe("the links 1c reads", () => {
  it("takes a Markdown destination exactly and trims a bare candidate for the placement measure", () => {
    expect(draftLinks(["\u0002ブログ\u0003https://blog.example.org/a\u0004（検索結果のみ）",
      "See https://plain.example.net/b. Or \u0002https://label.example.com\u0003https://target.example.com/c\u0004."]))
      .toEqual(["https://blog.example.org/a", "https://plain.example.net/b", "https://target.example.com/c"]);
  });
});

describe("what 1c leaves unchanged", () => {
  it("keeps Gemini's final check: no new input, and its module doesn't read 1c", () => {
    expect(Object.keys(GEMINI_FINAL_CHECK_INPUT.shape)).toEqual(GEMINI_INPUT_KEYS);
    const source = readFileSync(new URL("../apps/research-mcp/src/gemini-final-check.ts", import.meta.url), "utf8");
    expect(source).not.toContain("own-account-readings");
    expect(source).not.toContain("source_reading");
  });

  it("gives a draft with no such link or marker the same steps, kinds and round as before 1c", () => {
    // Pinned from main at 578cc6fd, where these fixtures give these exactly.
    const ready = check();
    expect(ready.status).toBe("ready_with_limits");
    expect(ready.next_steps).toEqual([]);
    expect(ready.next_step_kinds).toEqual([]);
    expect(ready.round).toEqual({ number: 1, limit: 10 });
    const blocked = check({ later_inputs: {} });
    expect(blocked.next_step_kinds).toEqual(["answer_draft"]);
    expect(blocked.round).toEqual({ number: 1, limit: 10 });
    expect(blocked.next_steps).toEqual([`Key source ${DOI} is cited in the answer without saying how it was read ` +
      `(${AUDITED}): say so beside it, in the answer's language, and give later_inputs.source_reading an entry for it, ` +
      `with source ${DOI}, reading full_text_audited, and quote those words copied from answer_draft.`]);
  });

  it("counts nothing on a check without a draft", () => {
    expect(check({ answer_draft: undefined }).own_reading).toBeUndefined();
    expect(checkOwnAccountReadings({ draft: "No links.", lines: ["No links."], recordOf: () => ({ recorded: false, read: false }),
      shown: () => false, entries: [] })).toEqual({ notes: [], unrecorded: [] });
  });
});

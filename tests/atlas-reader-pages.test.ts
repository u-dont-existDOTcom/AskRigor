import { replaceAngleMarkup } from "../packages/sources/src/angle-markup.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AtlasClaimSourceRecord, AtlasPersonReading, AtlasPersonRemoval } from "@askrigor/evidence-repository";

import { atlasTrackersLine } from "../apps/research-mcp/src/atlas/lookup-tool.js";
import { atlasPageProblems } from "../apps/research-mcp/src/atlas/page-guard.js";
import { atlasReaderPlacement, searchTextsOf, withReaderTexts, type AtlasTopicModel, type ShownFinding } from "../apps/research-mcp/src/atlas/page-data.js";
import { ATLAS_CSS, ATLAS_READER_CSS, atlasReaderLayout, renderAtlasChanges, renderAtlasFinding, renderAtlasFindings, renderAtlasHome, renderAtlasMap, renderAtlasSearch, renderAtlasTopic } from "../apps/research-mcp/src/atlas/pages.js";
import { applyPersonClaims, parsePersonReply, personBundleOf, personDigestOf, personSentenceKey } from "../apps/research-mcp/src/atlas/person-claims.js";
import { quoteLine, researchSource, ruleReply, type PersonRule } from "./helpers/atlas-person-fixtures.js";
import {
  ATLAS_READER_TEXT_LIMITS,
  ATLAS_READER_TEXTS,
  atlasReaderText,
  readerFindingDigest,
  readerEvidenceDigest,
  readerTextProblems,
  readerSummaryKey,
  readerSummarySentences,
  type AtlasReaderText,
} from "../apps/research-mcp/src/atlas/reader-texts.js";
import { ATLAS_TRACKERS, trackersForTopic } from "../apps/research-mcp/src/atlas/trackers.js";
import { atlasReaderPagesEnabledFromEnv } from "../apps/research-mcp/src/config.js";

// The owner's direction 350a (18 Nov 2026) and his note of 1 Dec 2026 that the Atlas's finding pages "aren't readable
// or useful": with ASKRIGOR_ATLAS_READER_PAGES on, a finding's page leads with its reader text (the takeaway, how much,
// how sure and why, what was studied, what it shows and doesn't) and keeps the research record below it. Zentarine,
// Velmor syndrome and every identifier below P-1284 are invented.

function finding(overrides: Partial<ShownFinding> = {}): ShownFinding {
  return {
    publicationNumber: "P-1001",
    question: "What does the zentarine cohort contribute to the cumulative Velmor safety question?",
    usualAnswer: "Large studies are reassuring overall.",
    links: [],
    status: { kind: "unreviewed" },
    topic: { key: "velmor-syndrome", label: "Velmor syndrome" },
    claim: "In the zentarine cohort the association attenuated but remained above one; residual confounding prevents causal attribution.",
    certainty: "low",
    appliesTo: "Adults with Velmor syndrome in one registry.",
    kind: "harm",
    subject: "zentarine",
    subjectType: "supplement",
    direction: "harm",
    numbers: [],
    searches: [],
    sources: [{ identifiers: [{ scheme: "doi", value: "10.5555/zentarine.2025.1" }], title: "Zentarine and Velmor", year: 2025 }],
    whyNotUsual: "The sensitivity analysis narrows one explanation.",
    whatWouldChangeIt: "A replication with patient-level data.",
    verifiedBases: [],
    savedOn: "2026-11-30",
    researchCheckedOn: null,
    askrigorVersion: "0.1.0",
    contested: [],
    replacedBy: [],
    publishedAt: "2026-11-30T10:00:00.000Z",
    stateChangedAt: "2026-11-30T10:00:00.000Z",
    kept: false,
    research: [],
    forumSignal: null,
    namedVideos: [],
    aiReadings: null,
    challenge: null,
    shownBy: null,
    shownTestVerdict: null,
    ...overrides,
  } as ShownFinding;
}

const READER: AtlasReaderText = {
  title: "Zentarine users had slightly more Velmor flares in one study",
  question: "Does zentarine make Velmor syndrome worse?",
  howMuch: "About 3 in 100 users had a flare in a year, against 2 in 100 non-users. If zentarine were the cause, that " +
    "is 1 more person with a flare in 100.",
  howSureWhy: "One observational study; users may differ from non-users in ways the records miss.",
  who: "Adults with Velmor syndrome; not tested in children.",
  studied: "Records of 12,000 adults with Velmor syndrome in one registry, followed for a year.",
  means: "It shows a link, not that zentarine causes flares.",
  wouldChange: "A trial that gives zentarine to half the people at random.",
  numbersFrom: ["doi:10.5555/zentarine.2025.1"],
  written: "2026-12-01",
  checkedBy: "Written by one model and checked by another.",
};

describe("reader texts", () => {
  it("passes every shipped text through the exact checks, keyed by a publication number", () => {
    for (const [number, text] of Object.entries(ATLAS_READER_TEXTS)) {
      expect(number).toMatch(/^P-[1-9][0-9]{3,}$/u);
      expect(readerTextProblems(text), number).toEqual([]);
    }
  });

  it("W79: no digest-bound text retains a stale one-company review declaration", () => {
    const stale = Object.entries(ATLAS_READER_TEXTS).filter(([, text]) => text.findingDigest !== undefined &&
      /not yet read (?:again )?by another compan(?:y['’]s model|y)|no other company['’]s model has/iu.test(text.checkedBy))
      .map(([number]) => number);
    expect(stale).toEqual([]);
  });

  it("W79: the review history accepts 290 characters and refuses 291", () => {
    expect(ATLAS_READER_TEXT_LIMITS.checkedBy).toBe(290);
    expect(readerTextProblems({ ...READER, checkedBy: "x".repeat(290) })).toEqual([]);
    expect(readerTextProblems({ ...READER, checkedBy: "x".repeat(291) })).toEqual(["checkedBy: longer than 290 characters"]);
  });

  it("has a digest for every reviewed text except the 15 deliberately unbound entries", () => {
    expect(Object.keys(ATLAS_READER_TEXTS)).toHaveLength(57);
    expect(Object.entries(ATLAS_READER_TEXTS).filter(([, text]) => text.findingDigest === undefined)
      .map(([number]) => number).sort()).toEqual([
      "P-1014", "P-1031", "P-1032", "P-1093", "P-1153", "P-1169", "P-1185", "P-1218",
      "P-1244", "P-1245", "P-1246", "P-1247", "P-1248", "P-1284", "P-1353",
    ]);
  });

  it.each([
    ["a title over the word limit", { title: "one two three four five six seven eight nine ten eleven twelve thirteen" }],
    ["a title over the character limit", { title: "x".repeat(ATLAS_READER_TEXT_LIMITS.title + 1) }],
    ["a number in the title that the how-much line doesn't give", { title: "Zentarine doubled flares in 40 people" }],
    ["an empty question", { question: "" }],
    ["an untrimmed how-much line", { howMuch: " About 3 in 100." }],
    ["a text-direction control", { studied: "Records of 12,000 adults‮ in one registry." }],
    ["a zero-width space", { means: "It shows a link​, not a cause." }],
    ["contact details the pages never show", { means: "Write to zentarine.study@example.org for the data." }],
    ["a findings card's reference", { means: "As card ARF-0042 put it, a link." }],
    ["a YouTube link", { studied: "See youtube.com/watch?v=aaaaaaaaaaa for the study." }],
    ["a source that is not an identifier", { numbersFrom: ["https://example.org/paper"] }],
    ["no source for its numbers", { numbersFrom: [] }],
    ["a day not written YYYY-MM-DD", { written: "1 Dec 2026" }],
    ["an invalid finding digest", { findingDigest: "not-a-digest" }],
  ])("refuses %s", (_name, change) => {
    expect(readerTextProblems({ ...READER, ...change } as AtlasReaderText)).not.toEqual([]);
  });

  it("W143 admits only a bounded, nonempty fold with guarded labels and sentences", () => {
    const entry = { under: "Other result", text: "The invented study gave a second result." };
    const problems = (more: unknown) => readerTextProblems({ ...READER, more } as AtlasReaderText);
    expect(problems(undefined)).toEqual([]);
    expect(problems([entry])).toEqual([]);
    expect(problems(Array.from({ length: 12 }, () => entry))).toEqual([]);
    expect(problems(Array.from({ length: 13 }, () => entry))).toContain("more: 1 to 12 entries");
    for (const invalid of [null, {}, [], [null], [entry, {}], [{ ...entry, extra: "hidden" }]]) {
      expect(problems(invalid)).not.toEqual([]);
    }
    for (const field of ["under", "text"] as const) {
      for (const value of ["", " untrimmed", "trailing ", "Call study@example.org.", "As card ARF-0042 put it.",
        "See youtube.com/watch?v=aaaaaaaaaaa.", "Hidden\u200b control", "Control\u202e character"]) {
        expect(problems([{ ...entry, [field]: value }]), `${field}: ${value}`).not.toEqual([]);
      }
    }
    expect(problems([{ under: "x".repeat(60), text: "x".repeat(450) }])).toEqual([]);
    expect(problems([{ ...entry, under: "x".repeat(61) }])).toContain("more[0].under: longer than 60 characters");
    expect(problems([{ ...entry, text: "x".repeat(451) }])).toContain("more[0].text: longer than 450 characters");
    const total = Array.from({ length: 6 }, () => ({ under: "x".repeat(40), text: "x".repeat(360) }));
    expect(problems(total)).toEqual([]);
    expect(problems([{ ...total[0]!, text: "x".repeat(361) }, ...total.slice(1)])).toContain("more: longer than 2400 characters together");
  });

  it("W143 allows the six field limits and caps only folded summaries at 300 visible words", () => {
    const fields = { howMuchLine: 170, howMuch: 452, howSureWhy: 450, means: 720, who: 260, studied: 260 } as const;
    for (const [field, length] of Object.entries(fields)) {
      expect(readerTextProblems({ ...READER, [field]: "x".repeat(length) })).toEqual([]);
      expect(readerTextProblems({ ...READER, [field]: "x".repeat(length + 1) })).toContain(`${field}: longer than ${length} characters`);
    }
    const wordsOf = (count: number) => Array(count).fill("word").join(" ");
    const atLimit = { ...READER, more: [{ under: "Other detail", text: wordsOf(80) }],
      howMuchLine: wordsOf(30), howMuch: wordsOf(60), howSureWhy: wordsOf(55), means: wordsOf(85),
      who: wordsOf(35), studied: wordsOf(35) };
    expect(readerTextProblems(atLimit)).toEqual([]);
    const excess = { ...atLimit, means: wordsOf(86) };
    expect(readerTextProblems(excess)).toEqual(["visible text: more than 300 words"]);
    expect(readerTextProblems({ ...excess, more: undefined })).toEqual([]);
  });

  it("takes the sample as written, with a number in the title the how-much line gives", () => {
    expect(readerTextProblems(READER)).toEqual([]);
    expect(readerTextProblems({ ...READER, title: "3 in 100 zentarine users had a Velmor flare in a year" })).toEqual([]);
  });

  it("gives a finding no reader text unless one is written for it", () => {
    expect(atlasReaderText(finding())).toBeUndefined();
    expect(atlasReaderText(finding({ publicationNumber: "constructor" }))).toBeUndefined();
    expect(atlasReaderText(finding({ publicationNumber: "__proto__" }))).toBeUndefined();
  });
});

// Corrected public finding projection, checked against the 25 Dec digest; the held projection is from 24 Dec.
const BOUND_READER = finding({"publicationNumber":"P-1251","claim":"In two small trials in older, mostly male veterans, emotional awareness and expression therapy (EAET) eased pain more than CBT talk therapy; in the larger by 1.59 points of 10 at the end (95% CI 0.83-2.35) and 1.01 at 6 months (0.24-1.78). In a third trial, in fibromyalgia, mostly women, average pain (main result) didn't clearly differ at 6 months, though 3 of many other measures favored EAET, including pain halved (22.5% vs 8.3%). An EAET developer worked on all three.","certainty":"moderate","sources":[{"identifiers":[{"scheme":"doi","value":"10.1001/jamanetworkopen.2024.15842"}],"title":null,"year":null},{"identifiers":[{"scheme":"doi","value":"10.1093/pm/pnaa145"}],"title":null,"year":null},{"identifiers":[{"scheme":"doi","value":"10.1097/j.pain.0000000000001036"}],"title":null,"year":null}]});
const UNBOUND_READER = finding({"publicationNumber":"P-1284","claim":"In Daley's observational cohort, the aluminum–persistent asthma association attenuated but remained above one in fully vaccinated children without eczema; residual confounding prevents causal attribution.","certainty":"low","sources":[{"identifiers":[{"scheme":"doi","value":"10.1016/j.acap.2022.08.006"}],"title":null,"year":null}]});
const escaped = (text: string) => text.replaceAll("'", "&#39;");
const readerPage = (shown: ShownFinding) => renderAtlasFinding(withReaderTexts({
  finding: shown, siblings: [], participation: null, readerLayout: true,
}));
const readerList = (shown: ShownFinding) => renderAtlasTopic(withReaderTexts({ topic: shown.topic!,
  sections: [{ id: "effects", heading: "Effects", findings: [shown] }], connections: [], readerLayout: true,
} as unknown as AtlasTopicModel));

// The person-mark switch is represented by the same real sentence view as the HTTP routes, not an empty object.
const MARK_SINCE = "2026-12-01T00:00:00.000Z";
const MARK_NOW = new Date("2026-12-01T10:00:00.000Z");
const readingFor = (shown: ShownFinding, rule: PersonRule = () => undefined): AtlasPersonReading => {
  const bundle = personBundleOf(shown, []);
  const parsed = parsePersonReply(ruleReply(bundle, rule), shown, bundle);
  if (!parsed.ok) throw new Error(parsed.problem);
  return { publicationNumber: shown.publicationNumber, digest: personDigestOf(shown),
    sentences: parsed.sentences, readAt: MARK_NOW.toISOString(), model: "fixture", attemptDigest: null,
    attempts: 0, parked: false };
};
const personView = (shown: ShownFinding, reading: AtlasPersonReading | undefined, removals: AtlasPersonRemoval[] = []) =>
  applyPersonClaims(shown, { since: MARK_SINCE, now: MARK_NOW, reading, removals, removedNames: [] })!;
const plainView = (shown: ShownFinding = BOUND_READER) => personView(shown, readingFor(shown));
const readerSurfaces = (shown: ShownFinding) => [
  readerPage(shown),
  readerList(shown),
  renderAtlasFindings(withReaderTexts({ findings: [shown], before: null, filter: "all" })),
  renderAtlasHome(withReaderTexts({ picks: [], recentlyPublished: [shown], recentlyChecked: [],
    strongestChecked: [], contested: [], readerLayout: true })),
  renderAtlasSearch(withReaderTexts({ text: "EAET", message: null, readerLayout: true,
    results: { results: [{ finding: shown, foundIn: ["wording"] }], total: 1, page: 1, pages: 1 } })),
];
const MARKED_SENTENCE = "Dr Invented Qevrano sells the supplement through his shop.";
const markedRule: PersonRule = text => text === MARKED_SENTENCE
  ? "person|coi|-|-|-|n|n|n|-|Dr Invented Qevrano" : undefined;

describe("withReaderTexts", () => {
  // This is a test projection, not an authorization to bind a shipped text. The owner must run the offline
  // rebind script against the exact corrected public projection; no production evidence digest is supplied by tests.
  const boundText = ATLAS_READER_TEXTS["P-1251"]!;
  const savedEvidence = boundText.evidenceDigest;
  beforeAll(() => { boundText.evidenceDigest = readerEvidenceDigest(BOUND_READER); });
  afterAll(() => { if (savedEvidence === undefined) delete boundText.evidenceDigest; else boundText.evidenceDigest = savedEvidence; });
  it("attaches a written text to each finding in a model, and nothing else changes", () => {
    const shown = BOUND_READER;
    const model = { finding: shown, siblings: [finding()], participation: null };
    const attached = withReaderTexts(model);
    expect(attached.finding.reader).toBe(ATLAS_READER_TEXTS["P-1251"]);
    expect(attached.siblings[0]!.reader).toBeUndefined();
    expect({ ...attached.finding, reader: undefined }).toEqual({ ...shown, reader: undefined });
    expect(model.finding.reader).toBeUndefined();
  });

  it("attaches the text when the mark is on and the current reading is entirely plain", () => {
    const shown = plainView();
    expect(shown.personClaims).toMatchObject({ state: "read", banner: null, noindex: false });
    expect(shown.personClaims!.sentences.length).toBeGreaterThan(0);
    expect(shown.personClaims!.sentences.every(s => s.verdict === "plain" && s.label === "none" && !s.disputed)).toBe(true);
    expect(readerFindingDigest(shown)).toBe(ATLAS_READER_TEXTS["P-1251"]!.findingDigest);
    const attached = withReaderTexts({ finding: shown }).finding;
    expect(attached.reader).toBe(ATLAS_READER_TEXTS["P-1251"]);
    expect(attached.personClaims).toEqual(shown.personClaims);
    for (const html of readerSurfaces(shown)) {
      expect(html).toContain(escaped(ATLAS_READER_TEXTS["P-1251"]!.title));
      expect(html).toContain("Written by an AI, not yet reviewed by a person");
    }
    // Kept remains a visibility decision outside the shared sentence gate (tags still exclude it).
    expect(withReaderTexts({ finding: plainView({ ...BOUND_READER, kept: true }) }).finding.reader)
      .toBe(ATLAS_READER_TEXTS["P-1251"]);
  });

  it("W143 binds both layers, refuses old/stale bindings, and keeps the same person/source gate and short projections", () => {
    const raw = finding({ publicationNumber: "P-971043" });
    const catalog = ATLAS_READER_TEXTS as Record<string, AtlasReaderText>;
    const entries = [{ under: "Foldlabelword", text: "Foldsentenceword was reported in the invented study." },
      { under: "Another item", text: "The invented result was uncertain." }];
    const text: AtlasReaderText = { ...READER, more: entries, findingDigest: readerFindingDigest(raw) };
    const legacy = readerEvidenceDigest(raw);
    const binding = readerEvidenceDigest(raw, text);
    expect(readerEvidenceDigest(raw, READER)).toBe(legacy);
    expect(binding).not.toBe(legacy); // The earlier build knows only v2, so hides this summary.
    expect(catalog[raw.publicationNumber]).toBeUndefined();
    try {
      catalog[raw.publicationNumber] = { ...text, evidenceDigest: legacy };
      expect(atlasReaderText(raw)).toBeUndefined();
      catalog[raw.publicationNumber] = { ...text, evidenceDigest: binding };
      expect(atlasReaderText(raw)?.more).toEqual(entries);
      const read = plainView(raw);
      expect(withReaderTexts({ finding: read }).finding.reader?.more).toEqual(entries);
      const full = readerSurfaces(read);
      expect(full[0]).toContain("Foldlabelword");
      expect(full[0]).toContain("Foldsentenceword");
      for (const short of full.slice(1)) expect(short).not.toMatch(/Foldlabelword|Foldsentenceword/u);
      expect(full[0]!.match(/<meta[^>]+>/gu)?.join(" ")).not.toMatch(/Foldlabelword|Foldsentenceword/u);
      expect(searchTextsOf(read, true).find(part => part.field === "research")?.text).toContain("Foldlabelword\nFoldsentenceword");
      expect(JSON.stringify(searchTextsOf(read, false))).not.toContain("Foldlabelword");
      const markedRaw = { ...raw, whyNotUsual: MARKED_SENTENCE };
      const marked = personView(markedRaw, readingFor(markedRaw, markedRule));
      expect(withReaderTexts({ finding: marked }).finding.reader).toBeUndefined();
      expect(JSON.stringify(searchTextsOf(marked, true))).not.toContain("Foldlabelword");
      const retracted = { ...raw, sources: raw.sources.map(source => ({ ...source, retraction: "retracted" as const })) };
      expect(atlasReaderText(retracted)).toBeUndefined();
      expect(JSON.stringify(searchTextsOf(retracted, true))).not.toContain("Foldlabelword");
      const baseKey = readerSummaryKey(raw.publicationNumber, text);
      for (const more of [[{ ...entries[0]!, under: "Changed label" }, entries[1]!],
        [{ ...entries[0]!, text: "Changed sentence." }, entries[1]!], [...entries].reverse()]) {
        const changed = { ...text, more, evidenceDigest: binding };
        catalog[raw.publicationNumber] = changed;
        expect(readerSummaryKey(raw.publicationNumber, changed)).not.toBe(baseKey);
        expect(readerEvidenceDigest(raw, changed)).not.toBe(binding);
        expect(atlasReaderText(raw)).toBeUndefined();
        expect(JSON.stringify(searchTextsOf(raw, true))).not.toContain("Foldsentenceword");
        expect(readerPage(raw)).not.toContain("More from the studies");
      }
    } finally { delete catalog[raw.publicationNumber]; }
  });

  it("never attaches one to a finding that carries a person mark", () => {
    const raw = { ...BOUND_READER, whyNotUsual: MARKED_SENTENCE };
    const marked = personView(raw, readingFor(raw, markedRule));
    expect(marked.personClaims!.sentences.find(s => s.text === MARKED_SENTENCE)?.verdict).toBe("unverified");
    expect(readerFindingDigest(marked)).toBe(ATLAS_READER_TEXTS["P-1251"]!.findingDigest);
    expect(withReaderTexts({ finding: { ...marked, reader: ATLAS_READER_TEXTS["P-1251"] } }).finding.reader).toBeUndefined();
    expect(readerPage(marked)).toContain("Unverified claim");
  });

  it("withholds the text for an unread or stale reading, even if all visible sentences are plain", () => {
    const unread = personView(BOUND_READER, undefined);
    // A changed evidence year changes the personal reading digest, but not the reader text's binding or sentences.
    const stale = personView({ ...BOUND_READER, sources: BOUND_READER.sources.map((source, i) =>
      i === 0 ? { ...source, year: 2024 } : source) }, readingFor(BOUND_READER));
    expect(unread.personClaims?.state).toBe("unread");
    expect(unread.personClaims?.banner).not.toBeNull();
    expect(stale.personClaims).toMatchObject({ state: "stale", banner: null, noindex: false });
    expect(stale.personClaims!.sentences.every(s => s.verdict === "plain" && s.label === "none")).toBe(true);
    expect(readerFindingDigest(stale)).toBe(ATLAS_READER_TEXTS["P-1251"]!.findingDigest);
    for (const shown of [unread, stale]) {
      expect(withReaderTexts({ finding: { ...shown, reader: ATLAS_READER_TEXTS["P-1251"] } }).finding.reader).toBeUndefined();
    }
  });

  it("withholds the text even when a labelled organization quote shows plain", () => {
    const company = "Invented Zentara Ltd provided trial equipment.";
    const raw = { ...BOUND_READER, research: [researchSource("Invented trial", [quoteLine(company)])] };
    const shown = personView(raw, readingFor(raw, text => text === company
      ? "organization|coi|-|-|-|n|n|n|-|Invented Zentara Ltd" : undefined));
    expect(shown.personClaims!.sentences.find(s => s.text === company)).toMatchObject({ verdict: "plain", label: "organization" });
    expect(shown.personClaims).toMatchObject({ state: "read", banner: null, noindex: false });
    expect(readerFindingDigest(shown)).toBe(ATLAS_READER_TEXTS["P-1251"]!.findingDigest);
    expect(withReaderTexts({ finding: shown }).finding.reader).toBeUndefined();
  });

  it.each(["claim", "question", "usualAnswer", "appliesTo", "subject", "whyNotUsual", "whatWouldChangeIt"] as const)(
    "keeps the checked company's source note and links, not the reader text, in %s", field => {
      const company = "Invented Zentara Company sells its invented product.";
      const raw = finding({ publicationNumber: "P-971001", [field]: company });
      // Give this invented finding an otherwise eligible text. No shipped wording or binding is changed.
      const catalog = ATLAS_READER_TEXTS as Record<string, AtlasReaderText>;
      expect(catalog[raw.publicationNumber]).toBeUndefined();
      const bound = { ...READER, findingDigest: readerFindingDigest(raw), evidenceDigest: readerEvidenceDigest(raw) };
      catalog[raw.publicationNumber] = bound;
      try {
        expect(withReaderTexts({ finding: plainView(raw) }).finding.reader).toBe(bound);
        const reading = readingFor(raw, text => text === company
          ? "organization|other|-|-|-|n|n|n|-|Invented Zentara Company" : undefined);
        const entry = reading.sentences.find(sentence => sentence.key === personSentenceKey(company))!;
        expect(entry).toMatchObject({ label: "organization", kind: "other" });
        const record: AtlasClaimSourceRecord = {
          recordNumber: 1, publicationNumber: raw.publicationNumber, sentenceKey: entry.key,
          label: "organization", claimKind: "other", foldedNames: entry.foldedNames, evidenceKey: entry.evidence,
          sources: [{ name: "the company's own page", link: "https://example.test/invented-declaration" },
            { name: "the paper", link: "https://example.test/invented-paper" }],
          recordedAt: MARK_NOW.toISOString(), endedAt: null, endReason: null,
        };
        const shown = applyPersonClaims(raw, { since: MARK_SINCE, now: MARK_NOW, reading,
          removals: [], removedNames: [], claimSources: [record] })!;
        expect(shown.personClaims!.sentences.find(sentence => sentence.key === entry.key)).toMatchObject({
          verdict: "unverified", label: "organization", checkedByReviewers: true,
        });
        // Even if the binding matches the checked projection (including its decorated claim), the mark forbids attachment.
        const matching = { ...bound, findingDigest: readerFindingDigest(shown), evidenceDigest: readerEvidenceDigest(shown) };
        catalog[raw.publicationNumber] = matching;
        expect(atlasReaderText(shown)).toBe(matching);
        expect(withReaderTexts({ finding: { ...shown, reader: matching } }).finding.reader).toBeUndefined();
        const off = renderAtlasFinding({ finding: shown, siblings: [], participation: null });
        const on = readerPage(shown);
        const note = /<span class="person-note">Checked against .*?<\/span>/gu;
        const offNotes = off.match(note);
        expect(offNotes).toHaveLength(1);
        expect(on.match(note)).toEqual(offNotes);
        expect(offNotes![0]).toContain('href="https://example.test/invented-declaration" rel="nofollow noopener noreferrer">the company&#39;s own page</a>');
        expect(offNotes![0]).toContain('href="https://example.test/invented-paper" rel="nofollow noopener noreferrer">the paper</a>');
        expect(replaceAngleMarkup(offNotes![0]!, "", false)).toBe(
          "Checked against the company&#39;s own page and the paper by AskRigor&#39;s reviewers, AI included, on 1 December 2026.");
        for (const page of [off, on]) {
          expect(page).toContain(company);
          expect(page).not.toContain("It might be false");
          expect(page).not.toContain(escaped(READER.title));
        }
      } finally {
        delete catalog[raw.publicationNumber];
      }
    });

  it.each(["disputed", "taken_off"] as const)("withholds a text when a sentence is %s", (state) => {
    const raw = { ...BOUND_READER, whyNotUsual: "One trial measured a secondary outcome." };
    const removal: AtlasPersonRemoval = { publicationNumber: raw.publicationNumber, removalNumber: 1,
      sentenceKey: personSentenceKey(raw.whyNotUsual), state, changedAt: MARK_NOW.toISOString(), foldedNames: [] };
    const shown = personView(raw, readingFor(raw), [removal]);
    expect(shown.personClaims!.sentences.find(s => s.key === removal.sentenceKey)).toMatchObject(
      state === "disputed" ? { verdict: "plain", disputed: true } : { verdict: "taken_off" });
    expect(readerFindingDigest(shown)).toBe(ATLAS_READER_TEXTS["P-1251"]!.findingDigest);
    expect(withReaderTexts({ finding: shown }).finding.reader).toBeUndefined();
  });

  it.each([{ banner: "An outstanding person-claim notice." }, { noindex: true }, { readingDigest: null }])(
    "does not attach a text when the otherwise plain view has %j", change => {
      const shown = plainView();
      expect(withReaderTexts({ finding: { ...shown, personClaims: { ...shown.personClaims!, ...change } } })
        .finding.reader).toBeUndefined();
    });

  it("withholds the summary over a retracted trial, preserving correction links and research notices", () => {
    const raw: ShownFinding = { ...BOUND_READER,
      status: { kind: "contested", atlasNumber: "F-1001", checkedOn: "2026-11-30" },
      research: [{ ...researchSource("Invented corrected trial", [quoteLine("One result was corrected.")]),
        retraction: "corrected_or_updated" },
        { ...researchSource("Invented withdrawn trial", [quoteLine("A result was reported.")]), retraction: "retracted" }] };
    const shown = plainView(raw);
    const before = renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
    const after = readerPage(shown);
    expect(after).not.toContain(escaped(ATLAS_READER_TEXTS["P-1251"]!.title));
    for (const text of ['class="person-dispute"', 'class="status status-contested"',
      "This paper has been corrected or updated since it was published.", "This paper has been retracted."]) {
      expect(before).toContain(text);
      expect(after).toContain(text);
    }
  });

  it("covers all recorded counts, groups, follow-up, direction and source identity, including a lost number", () => {
    const n = { outcome: "Flares", better: "fewer" as const, option: "Invented medicine", optionEvents: 5,
      optionTotal: 40, comparator: "Dummy", comparatorEvents: 12, comparatorTotal: 41, followUp: "Four weeks",
      harmsNoneFound: false, source: BOUND_READER.sources[0]! };
    const raw = { ...BOUND_READER, numbers: [n] };
    const saved = boundText.evidenceDigest;
    boundText.evidenceDigest = readerEvidenceDigest(raw);
    try {
      expect(atlasReaderText(raw)).toBe(boundText);
      for (const changed of [{ ...raw, numbers: [] },
        ...[{ optionEvents: 12, comparatorEvents: 5 }, { optionTotal: 41 }, { followUp: "Six weeks" },
          { better: "more" as const }, { option: "Other medicine" }, { outcome: "Other outcome" },
          { source: null }, { harmsNoneFound: true }].map(change => ({ ...raw, numbers: [{ ...n, ...change }] }))]) {
        expect(readerFindingDigest(changed)).toBe(boundText.findingDigest);
        expect(atlasReaderText(changed)).toBeUndefined();
      }
    } finally { if (saved === undefined) delete boundText.evidenceDigest; else boundText.evidenceDigest = saved; }
  });

  it.each(["corrected_or_updated", "expression_of_concern"] as const)("puts a %s notice under the title unless the text is newer", status => {
    const source = BOUND_READER.sources[0]!;
    const notice = status === "corrected_or_updated" ? "One of the papers behind this summary has been corrected or updated since. The summary hasn&#39;t been checked again."
      : "The journal has raised concerns about one of the papers behind this summary.";
    for (const day of [undefined, boundText.written, "2099-01-01", "2000-01-01"]) {
      const raw = { ...BOUND_READER, sources: [{ ...source, retraction: status, retractionRecordedOn: day }, ...BOUND_READER.sources.slice(1)] };
      const html = readerPage(raw);
      expect(html).toContain(escaped(boundText.title));
      if (day === "2000-01-01") expect(html).not.toContain(notice);
      else {
        expect(html).toContain(notice);
        expect(html.indexOf(notice)).toBeGreaterThan(html.indexOf('<h1 class="takeaway">'));
        expect(html.indexOf(notice)).toBeLessThan(html.indexOf('id="glance"'));
      }
    }
    expect(atlasReaderText({ ...BOUND_READER, sources: [{ ...source, retraction: "retracted" }, ...BOUND_READER.sources.slice(1)] })).toBeUndefined();
  });

  it("removes a previously attached reader text when a changed finding is read again", () => {
    const attached = withReaderTexts({ finding: plainView() }).finding;
    expect(attached.reader).toBe(ATLAS_READER_TEXTS["P-1251"]);
    const changed = plainView({ ...BOUND_READER, claim: "The corrected claim is a different finding." });
    expect(withReaderTexts({ finding: { ...changed, reader: attached.reader } }).finding.reader).toBeUndefined();
  });

  it("uses a matching digest on both the page and the list", () => {
    const text = ATLAS_READER_TEXTS["P-1251"]!;
    expect(readerFindingDigest(BOUND_READER)).toBe(text.findingDigest);
    expect(readerPage(BOUND_READER)).toContain(escaped(text.title));
    expect(readerList(BOUND_READER)).toContain(escaped(text.title));
  });

  it.each([
    ["claim", { claim: "The corrected claim is a different finding." }],
    ["certainty", { certainty: "low" }],
    ["question", { question: "A different question?" }],
    ["population", { appliesTo: "A different population." }],
    ["dropped source", { sources: BOUND_READER.sources.slice(1) }],
    ["added source", { sources: [...BOUND_READER.sources, ...finding().sources] }],
  ] as const)("falls back on the page and list after a changed %s, even on a previously attached model", (_name, change) => {
    const text = ATLAS_READER_TEXTS["P-1251"]!;
    const shown = { ...withReaderTexts({ finding: BOUND_READER }).finding, ...change };
    expect(withReaderTexts({ finding: shown }).finding.reader).toBeUndefined();
    for (const html of [readerPage(shown), readerList(shown)]) {
      expect(html).toContain(escaped(shown.claim));
      expect(html).not.toContain(escaped(text.title));
      expect(html).not.toContain(escaped(text.howMuchLine!));
    }
  });

  it("ignores source order and identifier order", () => {
    const reordered = { ...BOUND_READER, sources: [...BOUND_READER.sources].reverse() };
    expect(readerFindingDigest(reordered)).toBe(readerFindingDigest(BOUND_READER));
    expect(readerPage(reordered)).toContain(escaped(ATLAS_READER_TEXTS["P-1251"]!.title));
    expect(readerList(reordered)).toContain(escaped(ATLAS_READER_TEXTS["P-1251"]!.title));
    const combined = { ...BOUND_READER, sources: [{ ...BOUND_READER.sources[0]!,
      identifiers: BOUND_READER.sources.flatMap(source => source.identifiers) }] };
    const reversed = { ...combined, sources: [{ ...combined.sources[0]!, identifiers: [...combined.sources[0]!.identifiers].reverse() }] };
    expect(readerFindingDigest(reversed)).toBe(readerFindingDigest(combined));
  });

  it("never displays an unbound entry and reports only its P number once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const text = ATLAS_READER_TEXTS["P-1284"]!;
      expect(text.findingDigest).toBeUndefined();
      for (const html of [readerPage(UNBOUND_READER), readerList(UNBOUND_READER)]) {
        expect(html).toContain(escaped(UNBOUND_READER.claim));
        expect(html).not.toContain(escaped(text.title));
        expect(html).not.toContain(escaped(text.howMuchLine!));
        expect(html).not.toContain("Atlas reader text unbound or changed");
      }
      expect(warn.mock.calls).toEqual([["Atlas reader text unbound or changed: P-1284"]]);
    } finally { warn.mockRestore(); }
  });

  it.each([{"publicationNumber":"P-1224","claim":"In a trial of 30 stomach-cancer patients, all on resveratrol-copper with chemotherapy, 77 in 100 had a severe side effect; the aim was to cut an expected 90 to 70. Per 100, against 208 earlier patients: severe diarrhoea 10 vs 18 and moderate or severe hand-foot soreness 13 vs 23, gaps that could be chance; severe low white cells 60 vs 19 and fever with it 30 vs 8, more than chance explains. Old records can't show resveratrol-copper caused any of this.","certainty":"very_low","sources":[{"identifiers":[{"scheme":"doi","value":"10.1007/s12032-022-01862-1"}],"title":null,"year":null}]},{"publicationNumber":"P-1041","claim":"No Clinacanthus cream on sale has been confirmed to match the one tested for shingles in 1995; a '5%' label alone wouldn't prove it","certainty":"low","sources":[{"identifiers":[{"scheme":"doi","value":"10.1111/j.1365-4362.1996.tb03699.x"}],"title":null,"year":null},{"identifiers":[{"scheme":"pmid","value":"8576675"}],"title":null,"year":null}]},{"publicationNumber":"P-1152","claim":"In one placebo-controlled trial in 108 adults with IBS of any type, the partially hydrolyzed guar gum Sunfiber (6 g a day) improved bloating, and a combined bloating-and-gas score, slightly more than a dummy powder over 12 weeks. Overall severity, the registered main outcome, did not improve significantly more, nor did pain, bowel-movement frequency or quality of life. Confidence is low: 29 of 59 on the dummy and 11 of 49 on the fiber dropped out, and one of the two funders sells guar fiber.","certainty":"low","sources":[{"identifiers":[{"scheme":"doi","value":"10.1186/s12986-016-0070-5"}],"title":null,"year":null}]}])("reattaches the reviewed entry $publicationNumber on page and list", (record) => {
    const shown = finding(record as Partial<ShownFinding>);
    const text = ATLAS_READER_TEXTS[record.publicationNumber]!;
    expect(text.findingDigest).toBe(readerFindingDigest(shown));
    const prior = text.evidenceDigest;
    text.evidenceDigest = readerEvidenceDigest(shown);
    try {
      expect(readerPage(shown)).toContain(escaped(text.title));
      expect(readerList(shown)).toContain(escaped(text.title));
    } finally { if (prior === undefined) delete text.evidenceDigest; else text.evidenceDigest = prior; }
  });

  it("is off unless ASKRIGOR_ATLAS_READER_PAGES is enabled", () => {
    expect(atlasReaderPagesEnabledFromEnv(undefined)).toBe(false);
    expect(atlasReaderPagesEnabledFromEnv("on")).toBe(false);
    expect(atlasReaderPagesEnabledFromEnv(" enabled ")).toBe(true);
  });
});

describe("W117 final owner review", () => {
  it("has 39 eligible, 3 held and 15 unbound texts; held ones stay hidden even with both exact bindings", () => {
    const entries = Object.entries(ATLAS_READER_TEXTS);
    expect(entries.filter(([, text]) => text.held !== undefined).map(([number]) => number).sort())
      .toEqual(["P-1006", "P-1176", "P-1349"]);
    expect(entries.filter(([, text]) => text.held === undefined && text.findingDigest && text.evidenceDigest)).toHaveLength(39);
    expect(entries.filter(([, text]) => text.held === undefined && !text.evidenceDigest)).toHaveLength(15);
    const catalog = ATLAS_READER_TEXTS as Record<string, AtlasReaderText>;
    for (const [number, text] of entries.filter(([, text]) => text.held !== undefined)) {
      expect(text.findingDigest).toMatch(/^[a-f0-9]{64}$/u);
      expect(text.evidenceDigest).toMatch(/^[a-f0-9]{64}$/u);
      const shown = finding({ publicationNumber: number });
      const bound = { ...text, findingDigest: readerFindingDigest(shown), evidenceDigest: readerEvidenceDigest(shown) };
      catalog[number] = bound;
      try {
        expect(atlasReaderText(shown)).toBeUndefined();
        expect(withReaderTexts({ finding: { ...shown, reader: bound } }).finding.reader).toBeUndefined();
        for (const html of readerSurfaces(shown)) {
          expect(html).not.toContain(escaped(text.title));
          expect(html).not.toContain(escaped(text.question));
          expect(html).not.toContain(escaped(text.held!));
        }
        expect(readerSummarySentences(number, bound)).toEqual([]);
        const { held: _held, ...cleared } = bound;
        expect(readerSummaryKey(number, cleared)).toBe(readerSummaryKey(number, bound));
        catalog[number] = cleared;
        expect(atlasReaderText(shown)).toBe(cleared);
      } finally { catalog[number] = text; }
    }
  });

  it("retains the complete five approved replacements within the declared length limit", () => {
    const statements = [
      ["P-1194", "howMuch", "Counting only people still on treatment, no apnea at all (fewer than 5 breathing stops or shallow breaths an hour, the mildest not counted): 24 in 100"],
      ["P-1216", "howMuch", "from 223 to 263 ng/dL in the blood, still just under 270, where that study's normal range starts"],
      ["P-1343", "means", "Until the table is corrected, don't quote 15 or 18 as the true total, and don't use either to work out how many also had other complaints."],
      ["P-1347", "howMuch", "by more than 0.10 mmol/L, which the study counted as a clear rise. That isn't the same as a normal level: below 0.66 counts as low"],
      ["P-1228", "howMuch", "people who post may differ from those who don't"],
    ] as const;
    for (const [number, field, words] of statements) {
      const text = ATLAS_READER_TEXTS[number]!;
      expect(text[field]).toContain(words);
      expect(readerTextProblems(text)).toEqual([]);
      expect(readerSummaryKey(number, { ...text, [field]: text[field] + " Changed." })).not.toBe(readerSummaryKey(number, text));
      expect(readerSummaryKey(number, { ...text, evidenceDigest: "a".repeat(64) })).toBe(readerSummaryKey(number, text));
    }
    expect(ATLAS_READER_TEXT_LIMITS.howMuch).toBe(452);
    expect(readerTextProblems({ ...READER, howMuch: "x".repeat(453) })).toContain("howMuch: longer than 452 characters");
  });
});

describe("a finding's page in the reader layout", () => {
  const page = (shown: ShownFinding, readerLayout = true) =>
    renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout });

  it("leads with the takeaway, the label, and the finding at a glance, and keeps the research record below", () => {
    const html = page(finding({ reader: READER }));
    expect(atlasPageProblems(html)).toEqual([]);
    const order = ["The question</span> Does zentarine make Velmor syndrome worse?",
      `<h1 class="takeaway">${READER.title}</h1>`, "Written by an AI, not yet reviewed by a person", "At a glance",
      "How much</dt><dd>About 3 in 100 users", "How sure</dt>", "<strong>Low</strong>: One observational study",
      "Who it applies to</dt><dd>Adults with Velmor syndrome; not tested in children.",
      "What was studied</dt><dd>Records of 12,000 adults", "Numbers from:",
      "What it shows, and what it doesn’t", "What would change it</h2>\n<p>A trial that gives zentarine",
      "Research record — for checking the finding", "In the zentarine cohort the association attenuated",
      "Whom it applies to</dt><dd>Adults with Velmor syndrome in one registry.",
      "What would change it</dt><dd>A replication with patient-level data.", "Sources", "How this page was made"];
    let at = -1;
    for (const text of order) {
      const next = html.indexOf(text, at + 1);
      expect(next, text).toBeGreaterThan(at);
      at = next;
    }
    expect(html).toContain('<a href="https://doi.org/10.5555/zentarine.2025.1">');
    expect(html).toContain("The plain-words summary at the top was written on");
    expect(html).toContain("<title>Zentarine users had slightly more Velmor flares in one study | AskRigor Atlas</title>");
    // Two of four steps filled for a low grade, hidden from screen readers, which read the word.
    expect(html.match(/sure-step sure-on/gu)).toHaveLength(2);
    expect(html).toContain('<span class="sure-steps" aria-hidden="true">');
  });

  it("keeps the claim as the title of a finding with no reader text, and its counts as how much", () => {
    const html = page(finding({
      numbers: [{ outcome: "Velmor flare", better: "fewer", option: "zentarine", optionEvents: 6, optionTotal: 200,
        comparator: "no zentarine", comparatorEvents: 4, comparatorTotal: 200, followUp: "one year", harmsNoneFound: false,
        source: null }],
    }));
    expect(atlasPageProblems(html)).toEqual([]);
    expect(html).toContain('<h1 class="claim">In the zentarine cohort');
    expect(html).toContain('How much</dt><dd><p class="big-line"><span class="cue cue-low">Possibly</span> Velmor flare: 3 in 100 with zentarine, 2 in 100 with no zentarine, over one year.</p>');
    expect(html).not.toContain("Numbers from:");
    expect(html).toContain("Research record — for checking the finding");
    expect(html).not.toContain("More about this finding");
  });

  it.each([
    [[], "What was searched"],
    [["bounded_absence"], "What was searched"],
    [["zero_record_search"], "What was searched, and found nothing"],
  ] as const)("uses the right search heading for verified bases %j", (bases, heading) => {
    const html = page(finding({ searches: [{ database: "pubmed", query: "invented zentarine", dateRange: null }],
      verifiedBases: [...bases] }));
    expect(html).toContain(`<summary><h2>${heading}</h2></summary>`);
    expect(html).toContain("invented zentarine");
    if (heading === "What was searched") expect(html).not.toContain("What was searched, and found nothing");
  });

  it("says plainly when a finding with no reader text gives no counts", () => {
    expect(page(finding())).toContain("This finding gives no counts for each group");
  });

  it("escapes a reader text's words", () => {
    const html = page(finding({ reader: { ...READER, means: "A <b>link</b> & \"no\" cause <img src=x onerror=alert(1)>" } }));
    expect(html).toContain("A &lt;b&gt;link&lt;/b&gt; &amp; &quot;no&quot; cause &lt;img src=x onerror=alert(1)&gt;");
    expect(atlasPageProblems(html)).toEqual([]);
  });

  it("is the page as before while the reader layout is off", () => {
    const html = page(finding({ reader: READER }), false);
    expect(html).toContain('<h1 class="claim">In the zentarine cohort');
    expect(html).not.toContain("At a glance");
    expect(html).not.toContain(READER.title);
  });

  it("keeps the whole status block for a contested finding", () => {
    const html = page(finding({ reader: READER, status: { kind: "contested", atlasNumber: "F-1001", checkedOn: "2026-11-20" } }));
    expect(html).toContain('<div class="status status-contested">');
    expect(html).toContain("Another accepted finding disagrees.");
  });
});

describe("the sites that track a topic's research", () => {
  it("lists each tracker by an https address and exact topic keys", () => {
    for (const tracker of ATLAS_TRACKERS) {
      expect(tracker.url).toMatch(/^https:\/\/[^\s]+$/u);
      for (const key of tracker.topics) expect(key).toMatch(/^[a-z0-9][a-z0-9._-]{0,199}$/u);
      expect(tracker.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    }
    expect(trackersForTopic("irritable-bowel-syndrome").map(({ id }) => id)).toEqual(["ipak-live-culture-map"]);
    expect(trackersForTopic("long-covid-persistent-fatigue").map(({ id }) => id)).toEqual(["c19early"]);
    expect(trackersForTopic("velmor-syndrome")).toEqual([]);
    expect(trackersForTopic(null)).toEqual([]);
  });

  it("shows them on a covered topic's page and its findings' pages in the reader layout only", () => {
    const shown = finding({ topic: { key: "irritable-bowel-syndrome", label: "Irritable bowel syndrome" } });
    const topic: AtlasTopicModel = { topic: shown.topic!, sections: [{ id: "effects", heading: "Effects", findings: [shown] }],
      connections: [] } as unknown as AtlasTopicModel;
    const on = renderAtlasTopic({ ...topic, readerLayout: true });
    expect(on).toContain("Others who track this research");
    expect(on).toContain('<a href="https://ipakedu.online/LiveActiveCultureAsMedicine" rel="noopener noreferrer">');
    expect(atlasPageProblems(on)).toEqual([]);
    expect(renderAtlasTopic(topic)).not.toContain("Others who track this research");
    const findingPage = renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
    expect(findingPage).toContain("Live Culture Evidence Map (IPAK-EDU)");
  });

  it("names them once in the research lookup's words, for the asked topic and the returned findings' topics", () => {
    const finding = (key: string | null) => ({ topic: key === null ? null : { key, label: key } }) as never;
    const line = atlasTrackersLine({ topic_key: "irritable-bowel-syndrome",
      findings: [finding("bile-acid-diarrhea"), finding("long-covid-persistent-fatigue"), finding(null)],
      topic_leads: [{ topic_key: "irritable-bowel-syndrome", findings: [], has_more: false }] });
    expect(line.match(/Live Culture Evidence Map/gu)).toHaveLength(1);
    expect(line).toContain("c19early.org (https://c19early.org/)");
    expect(line).toContain("read and judge each study you rely on yourself");
    expect(atlasTrackersLine({ topic_key: "velmor-syndrome", findings: [], topic_leads: [] })).toBe("");
  });
});

// The Atlas's next design (1 Dec 2026), the parts that don't wait for the owner's question 453: one big how-much line with
// the fixed word for how sure, links to each part, the day of the research at the top, the research record folded, the
// studies side by side (route A, every number checked against the text's sentences) and the numbers drawn from counts.

const STUDIES: NonNullable<AtlasReaderText["studies"]> = {
  scale: "the change in the flare rate",
  rows: [
    { name: "Registry study", source: "doi:10.5555/zentarine.2025.1", design: "observational", people: 12000,
      results: [{ group: "Adults with Velmor syndrome", finding: "higher", percent: 50, low: 10, high: 104 }] },
    { name: "Small trial", source: "doi:10.5555/zentarine.2025.2", design: "randomized", people: 300,
      results: [{ group: "Adults given zentarine at random", finding: "no_difference", percent: 8, low: -20, high: 45 }] },
  ],
};

const READER_WITH_STUDIES: AtlasReaderText = {
  ...READER,
  howMuchLine: "1 more person with a flare in 100, if zentarine were the cause",
  means: "It shows a link, not that zentarine causes flares: flares were 50% higher (range 10% to 104%) in the " +
    "registry of 12,000, and 8% higher in a trial of 300 (range 20% lower to 45% higher).",
  numbersFrom: ["doi:10.5555/zentarine.2025.1", "doi:10.5555/zentarine.2025.2"],
  studies: STUDIES,
};

describe("a reader text's big line and study rows", () => {
  it("takes a big line and study rows whose numbers are all in the text's sentences", () => {
    expect(readerTextProblems(READER_WITH_STUDIES)).toEqual([]);
    expect(readerTextProblems(ATLAS_READER_TEXTS["P-1284"]!)).toEqual([]);
  });

  it("W143 permits numeric support in fold sentences but never in a label alone or as support for a title/big line", () => {
    const folded = { ...READER_WITH_STUDIES, more: [{ under: "Study results", text: READER_WITH_STUDIES.means }],
      means: "It shows a link, not a cause." };
    expect(readerTextProblems(folded)).toEqual([]);
    expect(readerTextProblems({ ...folded, title: "Flares were 50% higher" })).toContain('title: the number 50 is not in the "how much" line');
    expect(readerTextProblems({ ...folded, howMuchLine: "Flares were 50% higher" })).toContain('howMuchLine: the number 50 is not in the "how much" line');
    expect(readerTextProblems({ ...folded, more: [{ under: "50%", text: "A result was reported." }] }))
      .toContain("studies.rows[0].results[0].percent: the number 50 is not in the text's sentences");
  });

  const withRow = (change: Partial<AtlasReaderText["studies"] extends infer S ? S extends { rows: Array<infer R> } ? R : never : never>,
    result?: Partial<NonNullable<AtlasReaderText["studies"]>["rows"][number]["results"][number]>): AtlasReaderText => ({
    ...READER_WITH_STUDIES,
    studies: { ...STUDIES, rows: [{ ...STUDIES.rows[0]!, ...change,
      results: [{ ...STUDIES.rows[0]!.results[0]!, ...result }] }, STUDIES.rows[1]!] },
  });

  it.each([
    ["a big line with a number the how-much line doesn't give", { ...READER_WITH_STUDIES, howMuchLine: "7 more in 100" }],
    ["a big line over its limit", { ...READER_WITH_STUDIES, howMuchLine: "x".repeat(ATLAS_READER_TEXT_LIMITS.howMuchLine + 1) }],
    ["a study size the sentences don't give", withRow({ people: 12500 })],
    ["a middle value the sentences don't give", withRow({}, { percent: 51 })],
    ["a range end the sentences don't give", withRow({}, { low: 11 })],
    ["a number in a group's words the sentences don't give", withRow({}, { group: "Adults over 65" })],
    ["a study that isn't one of the text's sources", withRow({ source: "doi:10.5555/other.1" })],
    ["a range without its middle value", withRow({}, { percent: undefined, finding: "no_difference" })],
    ["a range with one end", withRow({}, { high: undefined })],
    ["a middle value outside its range", withRow({}, { percent: 10, low: 50, high: 104 })],
    ["higher with no number", withRow({}, { percent: undefined, low: undefined, high: undefined })],
    ["a lower result with a higher number", withRow({}, { finding: "lower", low: undefined, high: undefined })],
    ["a value off the scale", withRow({}, { percent: 1000, high: 1004 })],
    ["an unknown design", withRow({ design: "case report" as never })],
    ["no rows", { ...READER_WITH_STUDIES, studies: { ...STUDIES, rows: [] } }],
  ])("refuses %s", (_name, text) => {
    expect(readerTextProblems(text as AtlasReaderText)).not.toEqual([]);
  });
});

describe("a finding's page in the reader layout, next version", () => {
  const page = (shown: ShownFinding) => renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });

  it("leads with one big how-much line, the fixed word for how sure, links to each part and the day of the research", () => {
    const html = page(finding({ reader: READER_WITH_STUDIES }));
    expect(atlasPageProblems(html)).toEqual([]);
    expect(html).toContain('<p class="big-line"><span class="cue cue-low">Possibly</span> 1 more person with a flare in 100, if zentarine were the cause</p>');
    expect(html).toContain('<nav class="jump-links" aria-label="On this page">');
    for (const [id, label] of [["glance", "At a glance"], ["studies", "The studies"], ["means", "What it shows"],
      ["change", "What would change it"], ["sources", "Sources"]]) {
      expect(html).toContain(`<li><a href="#${id}">${label}</a></li>`);
      expect(html).toMatch(new RegExp(`id="${id}"`, "u"));
    }
    expect(html).not.toContain('href="#numbers"');
    expect(html.indexOf("Research done <time")).toBeGreaterThan(html.indexOf('<h2 id="glance">'));
    expect(html.indexOf("Research done <time")).toBeLessThan(html.indexOf("How much</dt>"));
  });

  it("gives each grade its fixed word, and none when high", () => {
    const cue = (certainty: ShownFinding["certainty"]) => page(finding({ reader: READER_WITH_STUDIES, certainty }))
      .match(/<p class="big-line">(?:<span class="cue [^"]+">([^<]+)<\/span> )?/u)?.[1];
    expect(cue("high")).toBeUndefined();
    expect(cue("moderate")).toBe("Probably");
    expect(cue("low")).toBe("Possibly");
    expect(cue("very_low")).toBe("Unclear");
  });

  it("says when a checked finding's research was last checked", () => {
    const html = page(finding({ reader: READER, status: { kind: "checked", atlasNumber: "F-1001", checkedOn: "2026-11-20" },
      researchCheckedOn: "2026-11-18" }));
    expect(html).toContain('<p class="research-day">Research last checked <time datetime="2026-11-18">18 Nov 2026</time></p>');
  });

  it("folds the research record, the sources and how the page was made, keeping their words", () => {
    const html = page(finding({ reader: READER_WITH_STUDIES }));
    expect(html).toContain('<details class="fold" id="recorded">\n<summary><h2>Research record — for checking the finding</h2></summary>');
    expect(html).toContain('<details class="fold" id="sources">\n<summary><h2>Sources (2)</h2></summary>');
    expect(html).toContain('<details class="fold made" id="made">\n<summary><h2>How this page was made</h2></summary>');
    expect(html).toContain("In the zentarine cohort the association attenuated");
    expect(html).not.toMatch(/<details[^>]* open/u);
  });

  it("W143 places a closed native fold after the glance and before the chart, with change last", () => {
    const text = { ...READER_WITH_STUDIES, more: [{ under: "Other result & limits", text: "A result in the invented study." },
      { under: "Follow-up", text: "The study reported a further detail." }] };
    const rendered = page(finding({ reader: text }));
    const start = rendered.indexOf('<details class="fold reader-more" id="more">');
    const end = rendered.indexOf("</details>", start);
    const fold = rendered.slice(start, end);
    expect(start).toBeGreaterThan(rendered.indexOf("What was studied</dt>"));
    expect(end).toBeLessThan(rendered.indexOf('id="studies"'));
    expect(end).toBeLessThan(rendered.indexOf('id="recorded"'));
    expect(fold).toContain("<summary><h2>More from the studies</h2></summary>");
    expect(fold).toContain("<p><strong>Other result &amp; limits</strong> A result in the invented study.</p>");
    expect(fold).toContain("<p><strong>Follow-up</strong> The study reported a further detail.</p>");
    expect(fold.trimEnd().endsWith(`<p><strong>What would change this</strong> ${text.wouldChange}</p>`)).toBe(true);
    expect(rendered).not.toContain('id="change"');
    expect(rendered).not.toContain('href="#change"');
    expect(rendered).toContain('href="#more">More from the studies');
    expect(rendered.split(text.wouldChange)).toHaveLength(2);
    expect(rendered).not.toMatch(/<script|<details[^>]* open/iu);
    expect(atlasPageProblems(rendered)).toEqual([]);
    const oldPage = page(finding({ reader: READER_WITH_STUDIES }));
    expect(oldPage).not.toContain('id="more"');
    expect(oldPage).toContain('<h2 id="change">What would change it</h2>');
    expect(oldPage).toContain('href="#change"');
  });

  it("draws every study's result on one scale when each has a number", () => {
    const html = page(finding({ reader: READER_WITH_STUDIES }));
    expect(html).toContain("The studies, side by side");
    expect(html.match(/<svg class="study-mark"/gu)).toHaveLength(2);
    expect(html).toContain('<circle class="mark mark-randomized"');
    expect(html).toContain('<rect class="mark mark-observational"');
    expect(html).toContain('<svg class="study-axis"');
    expect(html).toContain("Adults with Velmor syndrome: estimated 50% higher, reported range 10% to 104% higher");
    expect(html).toContain("Adults given zentarine at random: estimated 8% higher, reported range 20% lower to 45% higher. The range includes a decrease, no change, and an increase.</span>");
    expect(html.match(/<svg class="size-bar"/gu)).toHaveLength(2);
    expect(html).toContain("12,000 people");
  });

  it.each([
    [-0.1, 20, "0.1% lower to 20% higher", "The range includes a decrease, no change, and an increase."],
    [0.1, 20, "0.1% to 20% higher", "The range spans increases only; their size is uncertain."],
    [-0.1, 0.2, "0.1% lower to 0.2% higher", "The range includes a decrease, no change, and an increase."],
    [0, 20, "no difference to 20% higher", "The range includes no change and an increase."],
  ])("leads with the estimate and range at %s to %s, without a zero-based verdict", (low, high, words, interpretation) => {
    const percent = high === 20 ? 8 : 0.1;
    const studies = { ...STUDIES, rows: [STUDIES.rows[0]!, { ...STUDIES.rows[1]!,
      results: [{ group: "Trial participants", finding: "higher" as const, percent, low, high }] }] };
    const reader = { ...READER_WITH_STUDIES, studies,
      means: READER_WITH_STUDIES.means + " The trial reports " + percent + "%, " + low + "% to " + high + "%." };
    expect(readerTextProblems(reader)).toEqual([]);
    const html = page(finding({ reader }));
    expect(html).toContain(`Trial participants: estimated ${percent}% higher, reported range ${words}. ${interpretation}</span>`);
    expect(html).toContain("the range of effect sizes that fit the data, allowing for chance and assuming the study’s statistical method is right");
    expect(html).toContain("The line cannot tell you whether the study was biased.");
    expect(html).not.toContain("true value probably lies");
  });

  it("draws no study when one has no number, so none looks absent, and keeps every result in words", () => {
    const studies = { ...STUDIES, rows: [STUDIES.rows[0]!, { ...STUDIES.rows[1]!,
      results: [{ group: "Adults given zentarine at random", finding: "no_difference" as const }] }] };
    const html = page(finding({ reader: { ...READER_WITH_STUDIES, studies } }));
    expect(html).not.toContain('<svg class="study-mark"');
    expect(html).not.toContain('<svg class="study-axis"');
    expect(html).toContain("They aren’t drawn on a scale");
    expect(html).toContain("Adults with Velmor syndrome: estimated 50% higher, reported range 10% to 104% higher");
    expect(html).toContain("Adults given zentarine at random: the study reported no clear difference; its estimate isn’t on this page");
  });

  it("shows P-1284's two studies side by side in words: the Danish study's asthma number isn't on the page", () => {
    const html = page(finding({ publicationNumber: "P-1284", reader: ATLAS_READER_TEXTS["P-1284"] }));
    expect(atlasPageProblems(html)).toEqual([]);
    expect(html).not.toContain('<svg class="study-mark"');
    expect(html).toContain("about 327,000 people");
    expect(html).toContain("1,224,176 people");
    expect(html).toContain("Children without eczema, vaccinated on time (188,593): estimated 12% higher, reported range 1% to 24% higher");
    expect(html).toContain("All children with eczema: estimated 26% higher, reported range 7% to 49% higher");
    expect(html).toContain("Children with eczema, vaccinated on time: the study reported no clear difference; its estimate isn’t on this page");
    expect(html).toContain("All children: the study reported no clear difference; its estimate isn’t on this page");
    expect(html.match(/<svg class="size-bar"/gu)).toHaveLength(2);
  });

  it("draws a finding's counts: each group as a bar out of 100 and the difference with its range", () => {
    const html = page(finding({
      numbers: [{ outcome: "Velmor flare", better: "fewer", option: "zentarine", optionEvents: 6, optionTotal: 200,
        comparator: "no zentarine", comparatorEvents: 4, comparatorTotal: 200, followUp: "one year", harmsNoneFound: false,
        source: null }],
    }));
    expect(atlasPageProblems(html)).toEqual([]);
    expect(html).toContain('<li><a href="#numbers">The numbers</a></li>');
    expect(html).toContain('<figure class="counts-chart">');
    expect(html).toContain('<rect class="bar-fill" x="0" y="0" width="3" height="8"/>');
    expect(html).toContain('<rect class="bar-fill" x="0" y="0" width="2" height="8"/>');
    expect(html).toContain("1 more in 100 with zentarine (range");
    expect(html).toContain("No number needed to treat or harm is shown, because the range runs from ");
    expect(html).toContain("out of 100 and so includes no difference.");
    expect(html).toContain('class="bar-name">Estimated difference</span>');
    expect(html).toContain('<details class="fold" id="numbers-detail">\n<summary><h3>The counts, and how the range is worked out</h3></summary>');
  });

  it("renders every shipped reader text with nothing the last check refuses", () => {
    for (const [number, text] of Object.entries(ATLAS_READER_TEXTS)) {
      expect(atlasPageProblems(page(finding({ publicationNumber: number, reader: text }))), number).toEqual([]);
    }
  });

  it("lists a finding by its takeaway with its how-much line and fixed word", () => {
    const topic = { topic: { key: "velmor-syndrome", label: "Velmor syndrome" },
      sections: [{ id: "effects", heading: "Effects", findings: [finding({ reader: READER_WITH_STUDIES })] }],
      connections: [] } as unknown as AtlasTopicModel;
    const html = renderAtlasTopic({ ...topic, readerLayout: true });
    expect(html).toContain('<p class="finding-howmuch"><span class="cue cue-low">Possibly</span> 1 more person with a flare in 100, if zentarine were the cause</p>');
  });
});

describe("a finding's recorded counts beside its reader text", () => {
  const page = (shown: ShownFinding) => renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
  const counts = (optionEvents: number, comparatorEvents: number) => [{ outcome: "Velmor flare", better: "fewer" as const,
    option: "zentarine", optionEvents, optionTotal: 200, comparator: "no zentarine", comparatorEvents, comparatorTotal: 200,
    followUp: "one year", harmsNoneFound: false, source: null }];

  it("draws them up front when the text gives the same people out of 100", () => {
    const html = page(finding({ reader: READER, numbers: counts(6, 4) }));
    expect(html).toContain('<section aria-labelledby="numbers">\n<h2 id="numbers">The numbers</h2>');
    expect(html).toContain('<figure class="counts-chart">');
  });

  it("W143 uses matching folded counts after the fold, not for a people picture at a glance", () => {
    const text = { ...READER, more: [{ under: "Other counts", text: "There were 9 of 200 and 4 of 200 recorded flares." }] };
    const rendered = page(finding({ reader: text, certainty: "moderate", numbers: counts(9, 4) }));
    expect(rendered).toContain('<section aria-labelledby="numbers">');
    expect(rendered).not.toContain('class="people-picture"');
    expect(rendered.indexOf('id="more"')).toBeLessThan(rendered.indexOf('id="numbers"'));
  });

  it("folds them as the record's, and says so, when the text's figures differ", () => {
    const html = page(finding({ reader: READER, numbers: counts(9, 4) }));
    expect(atlasPageProblems(html)).toEqual([]);
    expect(html).not.toContain('<h2 id="numbers">The numbers</h2>');
    expect(html).toContain('<details class="fold" id="numbers">\n<summary><h2>The counts the research recorded</h2></summary>');
    expect(html).toContain("which the summary at the top doesn’t give");
    expect(html).toContain('<li><a href="#numbers">The numbers</a></li>');
  });
});

// The owner's answer 453 (2 Dec 2026): pictures of people only at moderate or high certainty (2a); and TheNNT's "1 in N"
// beside a figure whose range leaves out no difference.
describe("pictures of people and the 1-in-N line", () => {
  const page = (shown: ShownFinding) => renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
  const figureOf = (optionEvents: number, comparatorEvents: number, better: "more" | "fewer" = "fewer") => [{
    outcome: "Velmor flare", better, option: "zentarine", optionEvents, optionTotal: 200, comparator: "no zentarine",
    comparatorEvents, comparatorTotal: 200, followUp: "one year", harmsNoneFound: false, source: null }];

  it("draws 100 people per group at moderate or high certainty, filled for those who had the outcome", () => {
    for (const certainty of ["moderate", "high"] as const) {
      const html = page(finding({ certainty, numbers: figureOf(60, 20) }));
      expect(atlasPageProblems(html)).toEqual([]);
      expect(html.match(/<svg class="people-grid"/gu)).toHaveLength(2);
      expect(html.match(/class="person person-had"/gu)).toHaveLength(30 + 10);
      expect(html.match(/class="person"/gu)).toHaveLength(70 + 90);
      expect(html).toContain("<strong>30 in 100</strong> with zentarine");
      expect(html).toContain("Each square is one person out of 100; filled squares had Velmor flare, over one year.");
    }
  });

  it("uses the supplied singular and plural in every reader count label, including the folded detail", () => {
    const text = { ...READER, counted: ATLAS_READER_TEXTS["P-1276"]!.counted!,
      howMuch: "30.5 in 100 against 10.5 in 100; 61 of 200 and 21 of 200 offices." };
    expect(text.counted).toEqual({ singular: "office", plural: "offices" });
    const html = page(finding({ reader: text, certainty: "moderate", numbers: figureOf(61, 21) }));
    expect(atlasPageProblems(html)).toEqual([]);
    expect(html).toContain("Each square is one office out of 100");
    expect(html).toContain("rounded to whole offices");
    expect(html).toContain("offices out of 100 in each group");
    expect(html).toContain("Offices with the outcome");
    expect(html).toContain("<strong>1 in 5</strong> more offices had Velmor flare");
    expect(html).toContain("About 1 in 5 more offices had this outcome");
    expect(html).not.toContain("People with the outcome");
    expect(html).not.toContain("more people had");
    const old = renderAtlasFinding({ finding: finding({ reader: text, numbers: figureOf(61, 21) }), siblings: [], participation: null, readerLayout: false });
    expect(old).toContain("People with the outcome");
    expect(readerTextProblems({ ...READER, counted: { singular: "", plural: "offices" } })).not.toEqual([]);
    expect(readerTextProblems({ ...READER, counted: { singular: "office", plural: "" } })).not.toEqual([]);
  });

  it("explains unclear counts rather than calling the result unclear, including offices and equal zero rates", () => {
    const uncertain = figureOf(6, 4, "more");
    const text = { ...READER, counted: { singular: "office", plural: "offices" } };
    const offices = page(finding({ reader: text, certainty: "moderate", numbers: uncertain }));
    expect(offices.match(/out of 100 offices and so includes no difference/g)).toHaveLength(2);
    expect(offices).not.toContain('class="nnt-kind');
    expect(offices).not.toContain("0 fewer");
    for (const readerLayout of [false, true]) {
      const zero = renderAtlasFinding({ finding: finding({ numbers: figureOf(0, 0) }), siblings: [], participation: null, readerLayout });
      expect(zero).toContain("The two groups’ rates are the same, so there is no number needed to treat or harm.");
      expect(zero).not.toContain("0 fewer");
      expect(zero).not.toContain('class="nnt-kind');
      const tiny = renderAtlasFinding({ finding: finding({ numbers: [{ ...uncertain[0]!, optionEvents: 501, comparatorEvents: 500,
        optionTotal: 1_000_000, comparatorTotal: 1_000_000 }] }), siblings: [], participation: null, readerLayout });
      expect(tiny).toContain("0.0001 more");
      expect(tiny).not.toContain("0 fewer");
    }
  });

  it("draws no people at low or very low certainty, or when the checked text gives other numbers", () => {
    for (const certainty of ["low", "very_low"] as const) {
      expect(page(finding({ certainty, numbers: figureOf(60, 20) }))).not.toContain("people-grid");
    }
    expect(page(finding({ certainty: "moderate", reader: READER, numbers: figureOf(60, 20) }))).not.toContain("people-grid");
    expect(page(finding({ certainty: "moderate", reader: READER, numbers: figureOf(6, 4) }))).toContain("people-grid");
  });

  it("says when the squares are rounded to whole people", () => {
    expect(page(finding({ certainty: "high", numbers: figureOf(7, 3) }))).toContain("over one year, rounded to whole people.");
  });

  it("gives 1 in N, as a benefit or a harm, only when the range leaves out no difference", () => {
    const harm = page(finding({ certainty: "high", numbers: figureOf(60, 20) }));
    expect(harm).toContain('<span class="nnt-kind nnt-harm">Harm</span> <strong>1 in 5</strong> more people had Velmor flare with zentarine than with no zentarine.');
    const benefit = page(finding({ certainty: "moderate", numbers: figureOf(60, 20, "more") }));
    expect(benefit).toContain('<span class="nnt-kind nnt-benefit">Benefit</span> <strong>1 in 5</strong>');
    for (const certainty of ["low", "very_low", null] as const) {
      const weak = page(finding({ certainty, numbers: figureOf(60, 20) }));
      expect(weak).not.toContain('class="nnt-kind');
      expect(weak).toContain("<strong>1 in 5</strong> more people had Velmor flare");
      expect(weak).not.toContain("<strong>Number needed to harm:");
      expect(weak).toContain("only when that range leaves out no difference and the finding is rated moderate or high.");
      const original = renderAtlasFinding({ finding: finding({ certainty, numbers: figureOf(60, 20) }), siblings: [], participation: null, readerLayout: false });
      expect(original).toContain("only when that range leaves out no difference.");
      expect(original).not.toContain("and the finding is rated moderate or high.");
    }
    expect(page(finding({ numbers: figureOf(6, 4) }))).not.toContain("nnt-line");
  });
});

describe("W76 point 1: reader lead review and recorded verification are distinct", () => {
  const status = { kind: "lead", atlasNumber: "F-1001", checkedOn: "2026-11-20" } as const;
  const missing = "None of AskRigor’s own checks of the research behind it is on record yet.";
  it("says what is missing from the record, not that evidence is missing", () => {
    const html = readerPage(finding({ status }));
    expect(html).toContain("Lead: finding reviewed, no AskRigor research check on record");
    expect(html).not.toContain("research not yet verified");
    expect(html).toContain("AskRigor kept this finding as a lead on <time");
    expect(html).toContain(missing);
    expect(html).not.toContain("no verified basis backs it yet");
    for (const words of ["full text", "something is absent", "correction", "forum threads", "search that found no records"]) {
      expect(html.slice(html.indexOf('id="made"'))).toContain(words);
    }
  });
  it("reports a recorded paper correction without saying it caused the lead", () => {
    const research = [{ ...researchSource("Invented paper", []), retraction: "corrected_or_updated" as const }];
    const html = readerPage(finding({ status, research }));
    expect(html).toContain("A paper was corrected or updated.");
    expect(html).toContain("This paper has been corrected or updated since it was published.");
    expect(readerPage(finding({ status }))).not.toContain("A paper was corrected or updated.");
    const older = readerPage(finding({ status, verifiedBases: ["full_text_audit"] }));
    expect(older).not.toContain(missing);
    expect(older).not.toContain("no AskRigor research check on record");
    const off = renderAtlasFinding({ finding: finding({ status, research }), siblings: [], participation: null });
    expect(off).toContain("Its review process uses AI. No verified basis backs it yet.");
    expect(off).not.toContain(missing);
    expect(off).not.toContain("no AskRigor research check on record");
  });
});

it.each([
  ["bounded_absence", "nothing supporting it was found in the searches shown",
    "the searches shown found no records of what the finding says is missing"],
  ["forum_read", "forum threads read in full by AskRigor", "forum threads read by AskRigor"],
] as const)("W85: reader-only wording for %s", (basis, previous, current) => {
  const shown = finding({ verifiedBases: [basis] });
  const on = renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
  const off = renderAtlasFinding({ finding: shown, siblings: [], participation: null });
  expect(on).toContain(`<dt>What the research verified</dt><dd>${current}</dd>`);
  expect(on).not.toContain(`<dt>What the research verified</dt><dd>${previous}</dd>`);
  expect(off).toContain(`<dt>What the research verified</dt><dd>${previous}</dd>`);
  expect(off).not.toContain(`<dt>What the research verified</dt><dd>${current}</dd>`);
});

it("W76 point 2: says whose rating it is without GRADE jargon in the reader glance", () => {
  const shown = finding({ reader: READER });
  const on = renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
  const off = renderAtlasFinding({ finding: shown, siblings: [], participation: null });
  expect(on).toContain('<span class="aside">(AskRigor’s rating)</span>');
  expect(on).not.toContain("not formal GRADE");
  expect(off).toContain("not formal GRADE");
});

describe("W76 point 3: optional certainty object", () => {
  const scope = "the trial cannot establish that zentarine prevents flares";
  const scoped = { ...READER_WITH_STUDIES, sureOf: scope };
  const page = (shown: ShownFinding) => renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
  it.each(["high", "moderate", "low", "very_low"] as const)("renders the result before one scoped rating for %s", certainty => {
    const grade = { high: "High", moderate: "Moderate", low: "Low", very_low: "Very low" }[certainty];
    const html = page(finding({ certainty, reader: scoped }));
    const question = `How sure are we that ${scope}? <strong>${grade}</strong>`;
    expect(html).toContain(question);
    expect(html).toContain(`name="description" content="${grade} certainty that ${scope}.`);
    expect(html.indexOf(question)).toBeGreaterThan(html.indexOf(READER_WITH_STUDIES.howMuchLine!));
    expect(html).not.toMatch(/<span class="cue /u);
    expect(html.match(new RegExp(`<strong>${grade}</strong>`, "gu"))).toHaveLength(1);
    expect(html).toContain("Why this rating");
    expect(html).toContain(READER.howSureWhy);
  });
  it("keeps the same object on lists, search results and sibling cards without a bare cue", () => {
    const shown = finding({ certainty: "very_low", reader: scoped });
    const htmls = [
      renderAtlasFindings({ findings: [shown], before: null, filter: "all" }),
      renderAtlasSearch({ text: "invented", message: null, readerLayout: true,
        results: { results: [{ finding: shown, foundIn: ["wording"] }], total: 1, page: 1, pages: 1 } }),
      renderAtlasFinding({ finding: finding(), siblings: [shown], participation: null, readerLayout: true }),
    ];
    for (const html of htmls) {
      expect(html).toContain(`How sure that ${scope}: Very low`);
      expect(html).not.toContain("How sure: Very low");
      expect(html).not.toContain('class="cue cue-very-low"');
    }
  });
  it("keeps the old cue when the object is absent and does not manufacture a rating", () => {
    expect(page(finding({ reader: READER_WITH_STUDIES }))).toContain('cue-low">Possibly');
    expect(page(finding({ certainty: null, reader: scoped }))).not.toContain("How sure are we that");
    expect(renderAtlasFinding({ finding: finding({ reader: scoped }), siblings: [], participation: null })).not.toContain(scope);
  });
  it.each(["", " space", "x".repeat(101), "a\u202E b", "a\u200B b", "mail a@example.com", "ARF-0042", "youtube.com/watch?v=aaaaaaaaaaa", null, 123])(
    "refuses an invalid optional value %j", sureOf => {
      expect(readerTextProblems({ ...READER, sureOf } as AtlasReaderText)).not.toEqual([]);
    });
  it("accepts multilingual text and escapes markup; the field does not supply chart numbers", () => {
    expect(readerTextProblems({ ...READER, sureOf: "மருந்து உதவுகிறதா என்பது தெளிவாகவில்லை" })).toEqual([]);
    expect(readerTextProblems({ ...READER, sureOf: "字".repeat(100) })).toEqual([]);
    expect(page(finding({ reader: { ...scoped, sureOf: "<é> & the finding" } }))).toContain("How sure are we that &lt;é&gt; &amp; the finding?");
    const withNewNumber = { ...scoped, sureOf: "the effect in 999 people", studies: { ...STUDIES,
      rows: [{ ...STUDIES.rows[0]!, people: 999 }] } };
    expect(readerTextProblems(withNewNumber)).not.toEqual([]);
  });
  it("never exposes the object from a stale or marked personal reading, including a re-walk", () => {
    const raw = finding({ publicationNumber: "P-971076", whyNotUsual: MARKED_SENTENCE });
    const catalog = ATLAS_READER_TEXTS as Record<string, AtlasReaderText>;
    const bound = { ...scoped, findingDigest: readerFindingDigest(raw), evidenceDigest: readerEvidenceDigest(raw) };
    catalog[raw.publicationNumber] = bound;
    try {
      expect(readerPage(plainView(raw))).toContain(scope);
      const marked = personView(raw, readingFor(raw, markedRule));
      const unread = personView(raw, undefined);
      const stale = personView({ ...raw, sources: raw.sources.map(s => ({ ...s, year: 2024 })) }, readingFor(raw));
      for (const shown of [marked, unread, stale]) {
        expect(withReaderTexts({ finding: { ...shown, reader: bound } }).finding.reader).toBeUndefined();
        expect(readerPage(shown)).not.toContain(scope);
      }
    } finally { delete catalog[raw.publicationNumber]; }
  });
});

it("W76 point 4: a checked page does not mean a certain result", () => {
  const shown = finding({ status: { kind: "checked", atlasNumber: "F-1001", checkedOn: "2026-11-20" }, reader: READER });
  const on = renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
  const off = renderAtlasFinding({ finding: shown, siblings: [], participation: null });
  expect(on).toContain('<span class="badge badge-page-checked">Finding checked</span>');
  expect(on).toContain('AskRigor accepted this finding on <time datetime="2026-11-20">20 Nov 2026</time>. Its review process uses AI. That doesn’t make the result certain.');
  expect(on).not.toContain("Checked by supervisors");
  expect(on).toContain("<strong>Low</strong>");
  expect(off).toContain("Checked by supervisors");
  expect(off).not.toContain("That doesn’t make the result certain");
});

it("W291: each reviewed finding state gives the same finding-level line above and in How this page was made", () => {
  const date = '<time datetime="2026-11-20">20 Nov 2026</time>';
  const accepted = `AskRigor accepted this finding on ${date}. Its review process uses AI.`;
  const lead = `AskRigor kept this finding as a lead on ${date}. Its review process uses AI.`;
  const states = [
    ["checked", `${accepted} That doesn’t make the result certain.`],
    ["lead", lead],
    ["superseded", `${accepted} A newer finding replaces it.`],
    ["contested", `${accepted} Another accepted finding disagrees.`],
  ] as const;
  for (const [kind, line] of states) {
    for (const reader of [undefined, READER]) {
      const shown = finding({
        status: { kind, atlasNumber: "F-1001", checkedOn: "2026-11-20" },
        ...(reader === undefined ? {} : { reader }),
        researchCheckedOn: "2026-11-30",
        contested: kind === "contested" ? [{ atlasNumber: "F-1002", publicationNumber: "P-1002", disagreement: "population" }] : [],
        replacedBy: kind === "superseded" ? [{ atlasNumber: "F-1003", publicationNumber: "P-1003" }] : [],
      });
      const model = { finding: shown, siblings: [], participation: null };
      const on = renderAtlasFinding({ ...model, readerLayout: true });
      const made = on.indexOf('id="made"');
      expect(on.slice(0, made)).toContain(line);
      expect(on.slice(made)).toContain(line);
      expect(on.slice(made)).toContain(kind === "lead" ? "Finding reviewed" : "Finding checked");
      expect(on).toContain("Research last checked");
      if (reader !== undefined) expect(on.slice(made)).toContain(reader.checkedBy);
      if (kind === "superseded") expect(on).toContain('href="/atlas/findings/P-1003"');
      if (kind === "contested") {
        expect(on).toContain('href="/atlas/findings/P-1002"');
        expect(on).toContain("disagrees with it on who was studied.");
      }
      const off = renderAtlasFinding({ ...model, readerLayout: false });
      expect(off).not.toContain("AI included");
      expect(off).toContain(kind === "lead" ? lead : accepted);
      expect(off).not.toContain("AskRigor’s owner checked it on");
      expect(off).not.toContain("AskRigor’s owner reviewed it on");
    }
  }
  const unreviewed = renderAtlasFinding({ finding: finding(), siblings: [], participation: null, readerLayout: true });
  expect(unreviewed).toContain("Written by an AI, not yet reviewed by a person");
  expect(unreviewed).not.toContain("AI included");
  expect(unreviewed).not.toContain("Its review process uses AI.");
});

it("W76 point 4: list, map and history use the same finding-review label only with the switch on", () => {
  const shown = finding({ status: { kind: "checked", atlasNumber: "F-1001", checkedOn: "2026-11-20" } });
  for (const draw of [
    () => readerList(shown),
    () => renderAtlasMap({ topics: [{ topic: shown.topic, count: 1, findings: [{ finding: shown,
      points: { total: 2, checked: 2, certainty: 0, numbers: 0, sources: 0, recent: 0 } }] }], newSince: "2026-11-01" }),
    () => renderAtlasChanges({ entries: [{ at: "2026-11-20", kind: "accepted", atlasNumber: "F-1001",
      finding: shown, labelBefore: null, labelAfter: "checked", note: null }] }),
  ]) {
    expect(atlasReaderLayout.run(true, draw)).toContain('<p class="badge badge-page-checked">Finding checked</p>');
    expect(atlasReaderLayout.run(false, draw)).toContain('<p class="badge badge-checked">Checked by supervisors</p>');
    expect(atlasReaderLayout.run(false, draw)).not.toContain("Finding checked");
  }
});

it("distinguishes checked findings from accepted leads in reader history", () => {
  for (const labelAfter of ["checked", "lead"] as const) {
    const shown = finding({ status: { kind: labelAfter, atlasNumber: "F-1001", checkedOn: "2026-11-20" } });
    const draw = () => renderAtlasChanges({ entries: [{ at: "2026-11-20", kind: "accepted", atlasNumber: "F-1001",
      finding: shown, labelBefore: null, labelAfter, note: null }] });
    const on = atlasReaderLayout.run(true, draw);
    expect(on).toContain(`20 Nov 2026</time> · ${labelAfter === "lead" ? "Finding reviewed and kept as a lead" : "Finding checked"}</p>`);
    expect(on).not.toContain("Reviewed by supervisors and kept as a lead");
    if (labelAfter === "lead") {
      expect(on).toContain('<p class="badge badge-lead">Lead</p>');
      expect(atlasReaderLayout.run(false, draw)).toContain("Reviewed by supervisors and kept as a lead");
    }
  }
});

it("W85: Finding checked uses the reader-only neutral badge and meets text contrast in both themes", () => {
  expect(ATLAS_READER_CSS).toContain(".badge-page-checked { background: var(--quiet-surface); color: var(--quiet); }");
  expect(ATLAS_CSS).not.toContain(".badge-page-checked");
  expect(ATLAS_CSS).toContain(".badge-checked { background: var(--checked-surface); color: var(--checked); }");
  const foregrounds = [...ATLAS_READER_CSS.matchAll(/--quiet: #([0-9a-f]{6});/gu)].map((m) => m[1]!);
  const backgrounds = [...ATLAS_READER_CSS.matchAll(/--quiet-surface: #([0-9a-f]{6});/gu)].map((m) => m[1]!);
  const luminance = (hex: string) => [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  expect(foregrounds).toHaveLength(2);
  expect(backgrounds).toHaveLength(2);
  for (const [i, foreground] of foregrounds.entries()) {
    const a = luminance(foreground), b = luminance(backgrounds[i]!);
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});

describe("W76 point 5: sources behind the numbers and the record", () => {
  const show = (shown: ShownFinding) => renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
  const sourceSection = (html: string) => html.slice(html.indexOf('id="sources"'), html.indexOf('id="made"'));
  it("uses names, merges a known source's identifiers, labels summary-only papers, and keeps every valid link", () => {
    const shown = finding({ reader: { ...READER, numbersFrom: ["pmid:12345678", "doi:10.5555/zentarine.2025.1", "pmid:12345678",
      "pmcid:PMC1234567", "nct:NCT12345678", "doi:10.5555/other.1", "https://invalid.example", "toString:123"] },
      sources: [
        { title: "Zentarine & Velmor", year: 2025, identifiers: [{ scheme: "doi", value: "10.5555/zentarine.2025.1" }, { scheme: "pmid", value: "12345678" }] },
        { title: " ", year: null, identifiers: [{ scheme: "pmid", value: "12345678" }, { scheme: "pmcid", value: "PMC1234567" }] },
        { title: " ", year: 2024, identifiers: [{ scheme: "pmid", value: "98765432" }] },
        { title: "<img src=x>", year: null, identifiers: [{ scheme: "doi", value: "10.5555/record.1" }] },
        { title: "Unlinked", year: null, identifiers: [{ scheme: "doi", value: "javascript:alert(1)" }] },
      ] });
    const html = show(shown);
    const sources = sourceSection(html);
    expect(sources).toContain("Sources (5)");
    expect(sources).toContain('Zentarine &amp; Velmor (2025)</a>');
    expect(html.slice(html.indexOf("Numbers from:"), html.indexOf("</section>", html.indexOf("Numbers from:")))).toContain("Zentarine &amp; Velmor (2025)");
    for (const [label, href] of [
      ["PubMed record 98765432 (2024)", "https://pubmed.ncbi.nlm.nih.gov/98765432/"],
      ["PubMed Central record PMC1234567", "https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/"],
      ["ClinicalTrials.gov record NCT12345678", "https://clinicaltrials.gov/study/NCT12345678"],
      ["DOI record 10.5555/other.1", "https://doi.org/10.5555/other.1"],
      ["&lt;img src=x&gt;", "https://doi.org/10.5555/record.1"],
    ]) expect(sources).toContain(`<a href="${href}">${label}</a>`);
    expect(sources.match(/used for the summary above/gu)).toHaveLength(2);
    expect(sources.match(/href="https:\/\/pubmed.ncbi.nlm.nih.gov\/12345678\//gu)).toHaveLength(1);
    expect(sources).not.toContain("Unlinked");
    expect(html).not.toContain("invalid.example");
    expect(atlasPageProblems(html)).toEqual([]);
    const legacy = renderAtlasFinding({ finding: shown, siblings: [], participation: null });
    expect(legacy).not.toContain("used for the summary above");
    expect(legacy).not.toContain("10.5555/other.1");
  });
  it("does not add summary-only links when the plain text was held", () => {
    const changed = { ...BOUND_READER, claim: BOUND_READER.claim + " Changed." };
    const page = readerPage(changed);
    expect(page).not.toContain("used for the summary above");
    expect(page).not.toContain("Numbers from:");
  });
});

it("W76 point 6: the record marks the quick answer as an example, without inventing a test", () => {
  const example = "Example of a quick answer that misses something (not AskRigor’s advice)";
  const shown = finding({ reader: READER });
  const on = renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout: true });
  const off = renderAtlasFinding({ finding: shown, siblings: [], participation: null });
  expect(on).toContain("Research record — for checking the finding");
  expect(on).toContain(`<dt>${example}</dt><dd>Large studies are reassuring overall.</dd>`);
  expect(on).toContain("The sensitivity analysis narrows one explanation.");
  expect(on).not.toContain("A separate AI found that a quick AI answer misses it.");
  expect(readerPage({ ...shown, shownBy: "quick_answer_test", shownTestVerdict: "pass" })).toContain("A separate AI found that a quick AI answer misses it.");
  expect(off).not.toContain(example);
  expect(off).toContain("Large studies are reassuring overall.");
});

it("W76 point 7: keep the medical line unless every declared place is known and non-health", () => {
  const society = { categoryKey: "society-and-history", subcategoryKey: "society-and-history" };
  const health = { categoryKey: "health", subcategoryKey: "sleep" };
  const unknown = { categoryKey: "invented", subcategoryKey: "invented" };
  const itemNumber = "P-1001";
  const medical = "The Atlas is not medical advice.";
  const shown = finding({ reader: READER });
  const draw = (stored: Parameters<typeof atlasReaderPlacement>[1], readerLayout = true) =>
    renderAtlasFinding({ finding: shown, siblings: [], participation: null, readerLayout,
      placement: atlasReaderPlacement([itemNumber], stored) });
  const onlySociety = new Map([[itemNumber, { itemNumber, ...society }]]);
  expect(draw(onlySociety)).not.toContain(medical);
  expect(draw(onlySociety, false)).toContain(medical);
  for (const storage of [
    new Map(),
    new Map([[itemNumber, { itemNumber, ...health }]]),
    new Map([[itemNumber, { itemNumber, ...society, alsoIn: [health] }]]),
    new Map([[itemNumber, { itemNumber, ...society, alsoIn: [unknown] }]]),
    new Map([[itemNumber, { itemNumber, ...society, automatic: true, alsoIn: [unknown] }]]),
    new Map([[itemNumber, { itemNumber, ...unknown, automatic: true, alsoIn: [society] }]]),
    new Map([[itemNumber, { itemNumber, ...society, cleared: true }]]),
    new Map([[itemNumber, { itemNumber, ...unknown }]]),
  ]) {
    const html = draw(storage);
    expect(html).toContain(medical);
    expect(html).toContain('id="help"');
  }
});

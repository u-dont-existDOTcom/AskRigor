import { describe, expect, it } from "vitest";

import { atlasTrackersLine } from "../apps/research-mcp/src/atlas/lookup-tool.js";
import { atlasPageProblems } from "../apps/research-mcp/src/atlas/page-guard.js";
import { withReaderTexts, type AtlasTopicModel, type ShownFinding } from "../apps/research-mcp/src/atlas/page-data.js";
import { renderAtlasFinding, renderAtlasTopic } from "../apps/research-mcp/src/atlas/pages.js";
import {
  ATLAS_READER_TEXT_LIMITS,
  ATLAS_READER_TEXTS,
  atlasReaderText,
  readerTextProblems,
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
      expect(atlasReaderText(number)).toBe(text);
    }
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
  ])("refuses %s", (_name, change) => {
    expect(readerTextProblems({ ...READER, ...change } as AtlasReaderText)).not.toEqual([]);
  });

  it("takes the sample as written, with a number in the title the how-much line gives", () => {
    expect(readerTextProblems(READER)).toEqual([]);
    expect(readerTextProblems({ ...READER, title: "3 in 100 zentarine users had a Velmor flare in a year" })).toEqual([]);
  });

  it("gives a finding no reader text unless one is written for it", () => {
    expect(atlasReaderText("P-1001")).toBeUndefined();
    expect(atlasReaderText("constructor")).toBeUndefined();
    expect(atlasReaderText("__proto__")).toBeUndefined();
  });
});

describe("withReaderTexts", () => {
  it("attaches a written text to each finding in a model, and nothing else changes", () => {
    const shown = finding({ publicationNumber: "P-1284" });
    const model = { finding: shown, siblings: [finding()], participation: null };
    const attached = withReaderTexts(model);
    expect(attached.finding.reader).toBe(ATLAS_READER_TEXTS["P-1284"]);
    expect(attached.siblings[0]!.reader).toBeUndefined();
    expect({ ...attached.finding, reader: undefined }).toEqual({ ...shown, reader: undefined });
    expect(model.finding.reader).toBeUndefined();
  });

  it("never attaches one to a finding that carries a person mark", () => {
    const marked = finding({ publicationNumber: "P-1284", personClaims: {} as ShownFinding["personClaims"] });
    expect(withReaderTexts({ finding: marked }).finding.reader).toBeUndefined();
  });

  it("is off unless ASKRIGOR_ATLAS_READER_PAGES is enabled", () => {
    expect(atlasReaderPagesEnabledFromEnv(undefined)).toBe(false);
    expect(atlasReaderPagesEnabledFromEnv("on")).toBe(false);
    expect(atlasReaderPagesEnabledFromEnv(" enabled ")).toBe(true);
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
      "The finding as the research recorded it", "In the zentarine cohort the association attenuated",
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
    expect(html).toContain("How much</dt><dd>Velmor flare: 3 in 100 with zentarine, 2 in 100 with no zentarine, over one year.");
    expect(html).not.toContain("Numbers from:");
    expect(html).not.toContain("The finding as the research recorded it");
    expect(html).toContain("More about this finding");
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
    expect(html).toContain("Another checked finding disagrees with it.");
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

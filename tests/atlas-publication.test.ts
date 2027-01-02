import { describe, expect, it } from "vitest";

import {
  EARLIER_RESEARCH_USE_NOTICE_VERSIONS,
  InMemoryAtlasPublicationStore,
  InMemoryAtlasPageSource,
  InMemoryAtlasCanonicalStore,
  PostgresAtlasPublicationStore,
  RESEARCH_USE_NOTICE_VERSION,
  type AtlasIntentView,
  type AtlasPublicationStore,
} from "@askrigor/evidence-repository";

import { loadAtlasFinding } from "../apps/research-mcp/src/atlas/page-data.js";
import { renderAtlasFinding } from "../apps/research-mcp/src/atlas/pages.js";
import {
  AtlasCardPublisher,
  QUICK_ANSWER_TEST_WAITING,
  accountPublicationProblems,
  cardPublicationProblems,
  decidedPublicationDraft,
  decidedPublicationState,
  drawnFromYouTubeComments,
  planCardPublication,
  publicationHoldReasons,
  publishedFindingOf,
  reconcileCardPublications,
  withCardContext,
} from "../apps/research-mcp/src/atlas/publication.js";
import {
  findingsCardDigest,
  findingsSavedLine,
  findingsCardSchema,
  withoutYouTubeData,
  type StoredFinding,
} from "../apps/research-mcp/src/findings/card.js";
import { savedFindingReport } from "../apps/research-mcp/src/findings/saved-status.js";
import { parseMarker } from "../apps/research-mcp/src/findings/github-findings.js";
import { GitHubFindingsQueue } from "../apps/research-mcp/src/findings/github-findings.js";
import {
  DEFAULT_FINDINGS_REPOSITORY,
  createAtlasPublicationStoreFromEnv,
} from "../apps/research-mcp/src/findings/runtime.js";
import {
  FindingsSaveService,
  type FindingsRecord,
  type FindingsSaveAccount,
  type FindingsSaveContext,
} from "../apps/research-mcp/src/findings/service.js";
import type { AtlasSourceTitleLookup } from "../apps/research-mcp/src/findings/source-checks.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { LOW_DOSE_CARD, VELMOR_CARD } from "./helpers/atlas-scenario.js";
import { FakeGitHub } from "./helpers/fake-github-findings.js";

// Decision 171, section 4B: which saved cards and findings the Atlas publishes, what it publishes of each, and the save
// path's publisher, which never holds back or fails a save. Every rule is an exact check.

const SECRET = "atlas-publication-test-secret-0123456789";
const NOW = new Date("2026-11-04T09:00:00.000Z");
const PROTOCOLS = [{ name: "HRP", version: "20.6.32", sha256: "a".repeat(64) }];
const FREE: FindingsSaveAccount = { mode: "FREE_CONTRIBUTOR", noticeVersion: RESEARCH_USE_NOTICE_VERSION };

/**
 * A stored record of a card, as the library saves it, with the bases a receipt signed for each finding; olderFindings
 * are stored as a card saved before owner answer 170 could hold them.
 */
function recordOf(card: object, bases: string[][] = [], savedAt = NOW.toISOString(),
  olderFindings: StoredFinding[] = []): FindingsRecord {
  const parsed = findingsCardSchema.parse(card);
  const stored = withoutYouTubeData(parsed);
  return {
    schema: "askrigor.findings-card.v1",
    card: {
      ...stored.card,
      findings: [...stored.card.findings.map((finding, index) => (bases[index] ?? []).length === 0 ? finding
        : { ...finding, verified_bases: bases[index] as StoredFinding["verified_bases"] }), ...olderFindings],
    },
    card_sha256: findingsCardDigest(parsed),
    stamp: {
      saved_at: savedAt,
      askrigor_version: "0.1.0",
      askrigor_build: "0123abc",
      protocols: PROTOCOLS,
      tool_catalog_sha256: "c".repeat(64),
      surface: "/mcp/claude",
      reported_model_unverified: "Example Model 2026-08-06",
      research: { finalized_at: savedAt, depth: "standard", status: "ready" },
    },
  };
}

describe("what the Atlas publishes of a finding", () => {
  it("publishes a source-free documented search only with a signed zero-record basis and search scope", () => {
    const record = recordOf(VELMOR_CARD);
    const finding: StoredFinding = { ...record.card.findings[0]!, kind: "nothing_found", direction: "descriptive",
      claim: "The exact model name returned zero PubMed records.", sources: [], numbers: [],
      searches: [{ database: "pubmed", query: '"invented model X"[Title/Abstract]' }],
      verified_bases: ["bounded_absence", "zero_record_search"] };
    const withFinding = (entry: StoredFinding) => ({ ...record, card: { ...record.card, findings: [entry] } });
    const valid = planCardPublication({ record: withFinding(finding), setAside: false, route: { route: "save", account: FREE } });
    expect(valid.drafts).toHaveLength(1);
    expect(valid.drafts[0]!.published).toMatchObject({ sources: [], searches: finding.searches,
      verified_bases: ["bounded_absence", "zero_record_search"], kind: "nothing_found", direction: "descriptive" });
    for (const invalid of [{ ...finding, verified_bases: ["bounded_absence" as const] },
      { ...finding, verified_bases: ["zero_record_search" as const] }, { ...finding, verified_bases: [] }, { ...finding, searches: [] },
      { ...finding, direction: "no_effect" as const }, { ...finding, kind: "effect" as const }]) {
      expect(planCardPublication({ record: withFinding(invalid), setAside: false,
        route: { route: "save", account: FREE } }).drafts).toEqual([]);
    }
  });

  it("projects an owner's topic only when the stored card declares none, without changing the card", () => {
    const record = recordOf(VELMOR_CARD);
    const { topic: declared, ...card } = record.card;
    const older = { ...record, card };
    const ownerTopic = { key: "medicinal-plants.overlooked-clinical-leads",
      label: "Overlooked medicinal plants with human clinical evidence" };
    expect(publishedFindingOf(older, 1, ownerTopic)?.topic).toEqual(ownerTopic);
    expect(publishedFindingOf(record, 1, ownerTopic)?.topic).toEqual(declared);
    expect(older.card).not.toHaveProperty("topic");
  });

  it("keeps an ISBN ending in X on a decided card when the owner adds a topic", () => {
    const record = recordOf(VELMOR_CARD);
    const { topic: _topic, ...card } = record.card;
    const identifier = "ISBN 0-8044-2957-X";
    const book = { kind: "book" as const, identifier, edition_or_version: "Second edition", locator: "page 14",
      passage: "The reading room opened in spring.", claim: "The reading room opened in spring.",
      evidence: { passage: "unread" as const } };
    const publish = (issuer: string) => planCardPublication({
      record: { ...record, card: { ...card, findings: [
        { ...card.findings[0]!, record_citations: [{ ...book, issuer }] },
      ] } },
      setAside: false, route: { route: "owner", paidPrivate: false },
      ownerTopic: { key: "reading-rooms", label: "Reading rooms" },
      decided: new Map([[1, { state: "accepted" as const, atlasNumber: "F-1001" }]]),
    }).drafts[0];
    expect(publish("Cedar Press")).toMatchObject({ state: "accepted", heldBecause: null,
      published: { record_citations: [{ identifier }] } });
    expect(publish("Cedar Press 555-123-4567")).toMatchObject({ state: "held", heldBecause: ["phone_number"] });
  });

  it("projects the card's topic and the finding's fields, with raw counts, and nothing that ties it to a person", () => {
    const record = recordOf(VELMOR_CARD, [["full_text_audit"], []]);
    const effect = publishedFindingOf(record, 1)!;
    expect(effect).toEqual({
      schema: "askrigor.atlas-publication.v1",
      topic: { key: "velmor-syndrome", label: "Velmor syndrome" },
      claim: VELMOR_CARD.findings[0]!.claim,
      certainty: "moderate",
      applies_to: "Adults with Velmor syndrome",
      kind: "effect",
      subject: "zentarine",
      subject_type: "supplement",
      direction: "benefit",
      numbers: [
        { outcome: "tremor score halved", better: "more", option: "zentarine 20 mg", option_events: 60, option_total: 240,
          comparator: "placebo", comparator_events: 36, comparator_total: 240, follow_up: "12 weeks" },
        { outcome: "nausea", better: "fewer", option: "zentarine 20 mg", option_events: 24, option_total: 240,
          comparator: "placebo", comparator_events: 12, comparator_total: 240, follow_up: "12 weeks" },
      ],
      searches: null,
      sources: ["10.0000/synthetic-velmor-a"],
      why_not_usual: VELMOR_CARD.findings[0]!.why_not_usual,
      what_would_change_it: VELMOR_CARD.findings[0]!.what_would_change_it,
      verified_bases: ["full_text_audit"],
      saved_on: "2026-11-04",
      askrigor_version: "0.1.0",
    });
    const nothingFound = publishedFindingOf(record, 2)!;
    expect(nothingFound).toMatchObject({ kind: "nothing_found", direction: "descriptive", numbers: null,
      searches: [{ database: "pubmed", query: "zentarine voice tremor" }], verified_bases: [] });
    const text = JSON.stringify([effect, nothingFound]);
    for (const absent of [VELMOR_CARD.findings[0]!.answer_quote, "/mcp/claude", "Example Model", record.card_sha256,
      "ARF-", "answer_quote", "nnt", "nnh", "0123abc", PROTOCOLS[0]!.sha256]) {
      expect(text).not.toContain(absent);
    }
    expect(publishedFindingOf(record, 3)).toBeUndefined();
    expect(publishedFindingOf(record, 0)).toBeUndefined();
  });

  it("keeps an older card's missing fields apart from declared empty ones, and an unknown version as unknown", () => {
    const { topic: _topic, ...card } = LOW_DOSE_CARD;
    const { kind: _kind, subject: _subject, subject_type: _type, direction: _direction, numbers: _numbers, ...finding } =
      LOW_DOSE_CARD.findings[0]!;
    const record = recordOf({ ...card, findings: [finding] });
    expect(publishedFindingOf({ ...record, stamp: { ...record.stamp, askrigor_version: "0.1.0 (local)" } }, 1))
      .toMatchObject({ topic: null, kind: null, subject: null, subject_type: null, direction: null, numbers: null,
        searches: null, askrigor_version: "unknown" });
  });
});

describe("what the Atlas publishes of a finding's texts (review 171, issue 3)", () => {
  it("writes them without text-direction controls, which could show reversed text as an address no check reads", () => {
    const reversed = [..."jane@example.com"].reverse().join("");
    const card = structuredClone(VELMOR_CARD) as typeof VELMOR_CARD & { findings: Array<{ claim: string }> };
    card.findings[0]!.claim = `${card.findings[0]!.claim} Write \u202E${reversed}\u202C.`;
    const published = publishedFindingOf(recordOf(card), 1)!;
    expect(published.claim.endsWith(` Write ${reversed}.`)).toBe(true);
    expect(published.claim).not.toMatch(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/u);
  });
});

describe("which findings and cards are published", () => {
  const finding = (overrides: Partial<StoredFinding> = {}): StoredFinding => ({
    ...recordOf(VELMOR_CARD).card.findings[0]!,
    ...overrides,
  });

  it("leaves out a finding drawn from YouTube comments by any of withoutYouTubeData's markers", () => {
    expect(drawnFromYouTubeComments(finding())).toBe(false);
    expect(drawnFromYouTubeComments(finding({ youtube_videos: 1 }))).toBe(true);
    expect(drawnFromYouTubeComments(finding({ sources: ["10.0000/synthetic-velmor-a", "zentarineV1"] }))).toBe(true);
    expect(drawnFromYouTubeComments(finding({ tags: ["community_checked"] }))).toBe(true);
    expect(drawnFromYouTubeComments(finding({ verified_bases: ["full_text_audit", "comment_audit"] }))).toBe(true);
  });

  it("publishes at the save only a free contributor's card under the current notice", () => {
    expect(accountPublicationProblems(FREE)).toEqual([]);
    expect(accountPublicationProblems(undefined)).toEqual(["not_free_contributor"]);
    expect(accountPublicationProblems({ ...FREE, mode: "PAID_PRIVATE", noticeVersion: null })).toEqual(["not_free_contributor"]);
    for (const earlier of [...EARLIER_RESEARCH_USE_NOTICE_VERSIONS.slice(0, -1), null]) {
      expect(accountPublicationProblems({ ...FREE, noticeVersion: earlier })).toEqual(["notice_not_current"]);
    }
    const record = recordOf(VELMOR_CARD);
    expect(cardPublicationProblems(record, false, { route: "save", account: FREE })).toEqual([]);
    expect(cardPublicationProblems(record, true, { route: "save", account: FREE })).toEqual(["set_aside"]);
    for (const publicValue of [undefined, { scope: "personal_only" as const }]) {
      const { public_value: _value, ...card } = record.card;
      expect(cardPublicationProblems({ ...record, card: publicValue === undefined ? card : { ...card, public_value: publicValue } },
        false, { route: "save", account: FREE })).toEqual(["not_public"]);
    }
    // The owner's choice of a card is the consent for the owner's own cards: no notice check, but never a paid
    // private card, whose findings wait for acceptance.
    expect(cardPublicationProblems(record, false, { route: "owner", paidPrivate: false })).toEqual([]);
    expect(cardPublicationProblems(record, false, { route: "owner", paidPrivate: true })).toEqual(["not_free_contributor"]);
    expect(cardPublicationProblems(record, true, { route: "owner", paidPrivate: false })).toEqual(["set_aside"]);
    // A card saved before the public_value declaration existed: the owner naming it is the choice (182a); a card that
    // declared its findings personal only stays out even then.
    const { public_value: _declared, ...undeclared } = record.card;
    expect(cardPublicationProblems({ ...record, card: undeclared }, false, { route: "owner", paidPrivate: false })).toEqual([]);
    expect(cardPublicationProblems({ ...record, card: { ...undeclared, public_value: { scope: "personal_only" as const } } },
      false, { route: "owner", paidPrivate: false })).toEqual(["not_public"]);
  });

  it("holds a finding whose published text holds contact details, a card reference or a YouTube link", () => {
    const base = publishedFindingOf(recordOf(VELMOR_CARD), 1)!;
    expect(publicationHoldReasons(base)).toEqual([]);
    expect(publicationHoldReasons({ ...base, claim: `${base.claim} Write to jane.doe@example.org.` })).toEqual(["email_address"]);
    expect(publicationHoldReasons({ ...base, applies_to: "Adults who call +33 6 12 34 56 78" })).toEqual(["phone_number"]);
    expect(publicationHoldReasons({ ...base, subject: "zentarine (@zentarine_shop)" })).toEqual(["messaging_handle"]);
    expect(publicationHoldReasons({ ...base, why_not_usual: "As ARF-0142 also found." })).toEqual(["card_reference"]);
    expect(publicationHoldReasons({ ...base, what_would_change_it: "A talk on youtube.com shows it." })).toEqual(["youtube_link"]);
    expect(publicationHoldReasons({ ...base, topic: { key: "call-555-123-4567", label: "Velmor" } })).toEqual(["phone_number"]);
    expect(publicationHoldReasons({ ...base, numbers: [{ ...base.numbers![0]!, follow_up: "055 123 4567" }] }))
      .toEqual(["phone_number"]);
    // A source is an identifier, not text, and a gene such as ARF-6 is no card.
    expect(publicationHoldReasons({ ...base, sources: ["10.1002/(SICI)1097-0258(19980430)17:8<857::AID-SIM777>3.0.CO;2-E"],
      claim: `${base.claim} ARF-6 is a gene.` })).toEqual([]);
    expect(publicationHoldReasons({ ...base, claim: "Écrivez à jean@exemple.fr ou appelez le 06 12 34 56 78." }))
      .toEqual(["email_address", "phone_number"]);
  });

  it("plans a card: shown, held, left out, and an owner's decided finding in its decided state", () => {
    const card = {
      ...VELMOR_CARD,
      findings: [
        VELMOR_CARD.findings[0]!,
        { ...VELMOR_CARD.findings[1]!, claim: "Zentarine may ease the voice tremor; ask Dr Velm on 020 7946 0958." },
      ],
    };
    // A card saved before owner answer 170 may still hold a finding drawn from YouTube comments.
    const older = { ...recordOf(VELMOR_CARD).card.findings[0]!, claim: "Zentarine helped in audited comments.",
      tags: ["community_checked" as const] };
    const record = recordOf(card, [], NOW.toISOString(), [older]);
    const plan = planCardPublication({ record, setAside: false, route: { route: "save", account: FREE } });
    expect(plan.problems).toEqual([]);
    expect(plan.drafts.map(({ findingNumber, state, heldBecause }) => [findingNumber, state, heldBecause])).toEqual([
      [1, "unreviewed", null],
      [2, "held", ["phone_number"]],
    ]);
    expect(plan.leftOut).toEqual([{ findingNumber: 3, reason: "youtube_comments" }]);
    const decided = planCardPublication({ record, setAside: false, route: { route: "owner", paidPrivate: false },
      decided: new Map([[1, { state: "accepted" as const, atlasNumber: "F-1001" }],
        [2, { state: "rejected" as const, atlasNumber: null }]]) });
    expect(decided.drafts).toMatchObject([{ findingNumber: 1, state: "accepted", atlasNumber: "F-1001", heldBecause: null }]);
    expect(decided.leftOut).toEqual([{ findingNumber: 2, reason: "rejected" }, { findingNumber: 3, reason: "youtube_comments" }]);
    expect(planCardPublication({ record, setAside: true, route: { route: "save", account: FREE } }))
      .toEqual({ problems: ["set_aside"], drafts: [], leftOut: [] });
  });

  it("publishes an unreviewed finding with its card's question, usual answer and source titles, a decided one too", () => {
    const record = recordOf(VELMOR_CARD);
    const [first, second] = VELMOR_CARD.findings.map(({ sources }) => sources[0]!);
    const titles = new Map([
      [first!, { title: "An invented trial of zentarine\u202e in Velmor syndrome", year: 2025 }],
      // Provider text that holds what the pages never show is left out, not held.
      [second!, { title: "Write to someone@example.org for the protocol", year: 2024 }],
    ]);
    const plan = planCardPublication({ record, setAside: false, route: { route: "save", account: FREE }, sourceTitles: titles });
    expect(plan.drafts.map(({ state }) => state)).toEqual(["unreviewed", "unreviewed"]);
    expect(plan.drafts[0]!.published).toEqual({ ...publishedFindingOf(record, 1), schema: "askrigor.atlas-publication.v2",
      question: VELMOR_CARD.question, usual_answer: VELMOR_CARD.usual_answer,
      source_details: [{ source: first, title: "An invented trial of zentarine in Velmor syndrome", year: 2025 }] });
    expect(plan.drafts[1]!.published).not.toHaveProperty("source_details");
    expect(plan.drafts[1]!.published).toMatchObject({ question: VELMOR_CARD.question });
    // Without a lookup, the context alone.
    expect(planCardPublication({ record, setAside: false, route: { route: "save", account: FREE } }).drafts[0]!.published)
      .toEqual(withCardContext(publishedFindingOf(record, 1)!, record));
    // A decided finding's page shows its F number's version, but its publication goes the same way (the review of 5
    // November, finding 3), so one resting on its forum signal alone, which makes no version 1, gets its page too.
    const decided = planCardPublication({ record, setAside: false, route: { route: "owner", paidPrivate: false },
      decided: new Map([[1, { state: "accepted" as const, atlasNumber: "F-1001" }]]), sourceTitles: titles });
    expect(decided.drafts.map(({ state, published }) => [state, published.schema]))
      .toEqual([["accepted", "askrigor.atlas-publication.v2"], ["unreviewed", "askrigor.atlas-publication.v2"]]);
    expect(decided.drafts[0]!.published).toEqual(plan.drafts[0]!.published);
  });

  it("holds the card's findings when its question or usual answer holds what the pages never show", () => {
    for (const [field, text, reason] of [
      ["question", "Should I take zentarine? Reply to me at jane.doe@example.org", "email_address"],
      ["usual_answer", "Ask the clinic on 020 7946 0958 for zentarine.", "phone_number"],
      ["question", "Is zentarine as good as ARF-0142 says?", "card_reference"],
    ] as const) {
      const plan = planCardPublication({ record: recordOf({ ...VELMOR_CARD, [field]: text }), setAside: false,
        route: { route: "save", account: FREE } });
      expect(plan.drafts.map(({ state, heldBecause }) => [state, heldBecause]), field)
        .toEqual([["held", [reason]], ["held", [reason]]]);
    }
  });

  it("publishes version 1's fields when the card's context does not fit a publication", () => {
    const record = recordOf(VELMOR_CARD);
    const long = { ...record, card: { ...record.card, usual_answer: "x ".repeat(250).trim() } };
    const plan = planCardPublication({ record: long, setAside: false, route: { route: "save", account: FREE } });
    expect(plan.drafts[0]!.published).toEqual(publishedFindingOf(long, 1));
    // A title too long, or with no year Crossref could give, is left out or kept without its year.
    const [source] = VELMOR_CARD.findings[0]!.sources;
    const titled = withCardContext(publishedFindingOf(record, 1)!, record, new Map([[source!, { title: "t".repeat(501), year: 2025 }]]));
    expect(titled).not.toHaveProperty("source_details");
    expect(withCardContext(publishedFindingOf(record, 1)!, record, new Map([[source!, { title: "A trial", year: 99 }]])))
      .toMatchObject({ source_details: [{ source, title: "A trial", year: null }] });
  });

  it("gives a decided finding's publication its state from the decision and the F number's intents", () => {
    const intent = (intentKind: AtlasIntentView["intentKind"], status: AtlasIntentView["status"], payload: object) =>
      ({ intentKind, publicNumber: "F-1001", status, payload }) as unknown as AtlasIntentView;
    const accept = (edited: boolean) => intent("accept", "COMPLETED", { kind: "accept", editedAtAcceptance: edited });
    const decision = { itemKind: "finding" as const, decision: "accepted" as const, publicNumber: "F-1001" };
    expect(decidedPublicationState(decision, [accept(false)])).toEqual({ state: "accepted", atlasNumber: "F-1001" });
    expect(decidedPublicationState(decision, [accept(true)])).toEqual({ state: "edited", atlasNumber: "F-1001" });
    expect(decidedPublicationState(decision, [accept(false), intent("revise", "PENDING", { kind: "revise" })]))
      .toEqual({ state: "edited", atlasNumber: "F-1001" });
    expect(decidedPublicationState(decision, [accept(false), intent("revise", "FAILED", { kind: "revise" })]))
      .toEqual({ state: "accepted", atlasNumber: "F-1001" });
    expect(decidedPublicationState({ ...decision, decision: "rechecked" }, [accept(false)]))
      .toEqual({ state: "accepted", atlasNumber: "F-1001" });
    expect(decidedPublicationState({ itemKind: "finding", decision: "rejected", publicNumber: null }, []))
      .toEqual({ state: "rejected", atlasNumber: null });
    expect(decidedPublicationState({ ...decision, itemKind: "open_lead" }, [])).toBeUndefined();
  });
});

describe("publishing at the save", () => {
  const CONTEXT = (account?: FindingsSaveAccount): FindingsSaveContext =>
    ({ surface: "/mcp/claude", toolCatalogSha256: "c".repeat(64), ...(account === undefined ? {} : { account }) });

  function harness(store: AtlasPublicationStore = new InMemoryAtlasPublicationStore(), sourceTitles?: AtlasSourceTitleLookup,
    publisher: { showOnPages?: boolean } = {}) {
    const github = new FakeGitHub();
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
      now: () => NOW,
      publisher: new AtlasCardPublisher({ store, now: () => NOW, ...(sourceTitles === undefined ? {} : { sourceTitles }),
        ...publisher }),
    });
    const save = (card: object, account: FindingsSaveAccount | undefined, thread = "1", receiptClaims: object = {}, onPublication?: FindingsSaveContext["onPublication"]) => {
      const parsed = findingsCardSchema.parse(card);
      return service.save({
        findings_card: card,
        contributor: thread.padStart(64, "0"),
        finalization_receipt: issueResearchReceipt("finalization", {
          status: "ready", depth: "standard", target: "0123456789ab", findings: findingsCardDigest(parsed),
          bases: parsed.findings.map(() => "full_text_audit"), ...receiptClaims,
        }, { secret: SECRET, now: () => NOW }),
      }, { ...CONTEXT(account), ...(onPublication === undefined ? {} : { onPublication }) });
    };
    return { github, service, store, save };
  }

  const markerOf = (body: string) => parseMarker(body, "askrigor-findings-card", (value) => value);

  it("publishes a free contributor's card right after its save, and its marker says so", async () => {
    const h = harness();
    await expect(h.save(VELMOR_CARD, FREE)).resolves.toMatchObject({ status: "saved", card_id: "ARF-0042" });
    await h.service.publicationsSettled();
    const rows = await h.store.inspect({});
    expect(rows.map(({ publicationNumber, cardNumber, findingNumber, state }) =>
      [publicationNumber, cardNumber, findingNumber, state])).toEqual([["P-1002", 42, 2, "unreviewed"],
      ["P-1001", 42, 1, "unreviewed"]]);
    const stored = JSON.parse(/(`{3,})json\n([\s\S]*?)\n\1/u.exec(h.github.issue(42).body)![2]!) as FindingsRecord;
    expect(rows[0]!.cardSha256).toBe(stored.card_sha256);
    // Version 2: the card's question and usual answer with the fields (no title lookup in this harness).
    expect(rows[1]!.published).toEqual(withCardContext(publishedFindingOf(stored, 1)!, stored));
    expect(rows[1]!.published).toMatchObject({ schema: "askrigor.atlas-publication.v2", question: VELMOR_CARD.question,
      usual_answer: VELMOR_CARD.usual_answer });
    expect(rows[1]!.published).not.toHaveProperty("source_details");
    expect(markerOf(h.github.issue(42).body)).toMatchObject({ atlas_publish: true });
    expect(markerOf(h.github.issue(42).body)).not.toHaveProperty("paid_private");
  });

  it("shows the signed funding flag on the Atlas card and stores only the fixed value", async () => {
    const publications = new InMemoryAtlasPublicationStore();
    const h = harness(publications);
    await expect(h.save(VELMOR_CARD, FREE, "1", { ff: ["1:interested_party_only", "2:funding_not_checked"] }))
      .resolves.toMatchObject({ status: "saved" });
    await h.service.publicationsSettled();
    const stored = JSON.parse(/(`{3,})json\n([\s\S]*?)\n\1/u.exec(h.github.issue(42).body)![2]!) as FindingsRecord;
    expect(stored.card.findings.map((finding) => finding.funding_flag)).toEqual(["interested_party_only", "funding_not_checked"]);
    const privateQuote = "Synthetic private funding quote";
    const privateRegistry = { search_query: "Synthetic private query", party: "Synthetic Funding Party" };
    // The caller-facing card schema cannot smuggle the private declarations or a caller-chosen flag into a card.
    for (const extra of [{ funding_quote: privateQuote }, { funding_recommendations: [privateRegistry] },
      { funding_flag: "interested_party_only" }]) {
      expect(findingsCardSchema.safeParse({
        ...VELMOR_CARD, findings: [{ ...VELMOR_CARD.findings[0], ...extra }],
      }).success).toBe(false);
    }
    expect(findingsCardSchema.safeParse({ ...VELMOR_CARD, funding_recommendations: [privateRegistry] }).success).toBe(false);
    const rows = await publications.inspect({});
    expect(rows.map(row => row.published?.funding_flag).sort()).toEqual(["funding_not_checked", "interested_party_only"]);
    for (const omitted of ["funding_quote", "funding_recommendations", "registry_count", "against_interest", "independent_search"]) {
      expect(JSON.stringify(stored.card)).not.toContain(omitted);
      expect(JSON.stringify(rows.map(row => row.published))).not.toContain(omitted);
    }
    const source = new InMemoryAtlasPageSource({ publications, canonical: new InMemoryAtlasCanonicalStore() });
    for (const [number, expected] of [["P-1001", "Only studies from interested parties, by the AI's own count"], ["P-1002", "Who paid wasn't checked"]]) {
      const finding = (await loadAtlasFinding(source, number!))!;
      const html = renderAtlasFinding(finding);
      expect(html).toContain(expected!.replaceAll("'", "&#39;"));
      for (const value of [privateQuote, privateRegistry.search_query, privateRegistry.party]) expect(html).not.toContain(value);
    }
  });

  it("W263 A5: Atlas uses the declaration-aware missing-funding label", async () => {
    const publications = new InMemoryAtlasPublicationStore();
    const h = harness(publications);
    await expect(h.save(VELMOR_CARD, FREE, "1", { ff: ["1:funding_not_reported"] }))
      .resolves.toMatchObject({ status: "saved" });
    await h.service.publicationsSettled();
    const source = new InMemoryAtlasPageSource({ publications, canonical: new InMemoryAtlasCanonicalStore() });
    const finding = (await loadAtlasFinding(source, "P-1001"))!;
    expect(renderAtlasFinding(finding)).toContain("No statement of who paid found in some papers");
  });

  it("shows that independence was not established for a finding signed independence_unconfirmed", async () => {
    const publications = new InMemoryAtlasPublicationStore();
    const h = harness(publications);
    await h.save(VELMOR_CARD, FREE, "1", { ff: ["1:independence_unconfirmed"] });
    await h.service.publicationsSettled();
    const source = new InMemoryAtlasPageSource({ publications, canonical: new InMemoryAtlasCanonicalStore() });
    const finding = (await loadAtlasFinding(source, "P-1001"))!;
    expect(renderAtlasFinding(finding)).toContain("No study shown to be independent");
  });

  it("looks the card's sources up for their titles once, and publishes without them when the lookup fails", async () => {
    const asked: string[][] = [];
    const titled = new InMemoryAtlasPublicationStore();
    const lookup = async (sources: readonly string[]) => {
      asked.push([...sources]);
      return new Map([[sources[0]!, { title: "An invented trial", year: 2025 }]]);
    };
    const h = harness(titled, lookup);
    await h.save(VELMOR_CARD, FREE);
    await h.service.publicationsSettled();
    expect(asked).toEqual([VELMOR_CARD.findings.map(({ sources }) => sources[0]!)]);
    const [second, first] = await titled.inspect({});
    expect(first!.published).toMatchObject({ schema: "askrigor.atlas-publication.v2",
      source_details: [{ source: VELMOR_CARD.findings[0]!.sources[0], title: "An invented trial", year: 2025 }] });
    expect(second!.published).not.toHaveProperty("source_details");

    const failing = harness(new InMemoryAtlasPublicationStore(), async () => { throw new Error("provider down"); });
    await expect(failing.save(VELMOR_CARD, FREE)).resolves.toMatchObject({ status: "saved" });
    await failing.service.publicationsSettled();
    expect((await failing.store.inspect({})).map(({ state, published }) => [state, published?.schema]))
      .toEqual([["unreviewed", "askrigor.atlas-publication.v2"], ["unreviewed", "askrigor.atlas-publication.v2"]]);
    // No lookup for a card that does not publish.
    asked.length = 0;
    const paid = harness(new InMemoryAtlasPublicationStore(), lookup);
    await paid.save(VELMOR_CARD, { mode: "PAID_PRIVATE", noticeVersion: null });
    await paid.service.publicationsSettled();
    expect(asked).toEqual([]);
  });

  it("keeps every kind of space a card was written with, from the save to its publication, in any language", async () => {
    // No-break, narrow no-break, thin and ideographic spaces, as AI-written text often holds them (2 Nov 2026: some
    // findings reached the library with their words run together; the library and the Atlas keep what they are sent).
    const spaced = {
      claim: "Over 16\u00A0weeks, colds occurred in 71\u202Fof\u202F145 Yestimun\u2009900\u00A0mg participants.",
      applies_to: "Adultes de 18\u00A0à\u00A065\u00A0ans\u202F; 成人\u3000(16\u00A0週間)",
      why_not_usual: "Взрослые\u00A0люди и\u202Fдети: 16\u00A0недель.",
    };
    const card = { ...VELMOR_CARD, findings: [{ ...VELMOR_CARD.findings[0]!, ...spaced }, VELMOR_CARD.findings[1]!] };
    const h = harness();
    await expect(h.save(card, FREE)).resolves.toMatchObject({ status: "saved" });
    await h.service.publicationsSettled();
    const stored = JSON.parse(/(`{3,})json\n([\s\S]*?)\n\1/u.exec(h.github.issue(42).body)![2]!) as FindingsRecord;
    expect(stored.card.findings[0]).toMatchObject(spaced);
    const published = (await h.store.inspect({})).find(({ findingNumber }) => findingNumber === 1)!.published!;
    expect([published.claim, published.applies_to, published.why_not_usual])
      .toEqual([spaced.claim, spaced.applies_to, spaced.why_not_usual]);
  });

  // Owner answer 240a: the AI that did the research can't fairly judge its own card, so a saved finding stays off the
  // pages until a separate AI's quick-answer test shows it. It is still there for AskRigor's research.
  it("keeps a saved finding for research until the quick-answer test shows it", async () => {
    const h = harness();
    await h.save(VELMOR_CARD, FREE);
    await h.service.publicationsSettled();
    expect(await h.store.inspectKept()).toEqual([
      expect.objectContaining({ publicationNumber: "P-1001", state: "unreviewed", reason: QUICK_ANSWER_TEST_WAITING }),
      expect.objectContaining({ publicationNumber: "P-1002", state: "unreviewed", reason: QUICK_ANSWER_TEST_WAITING }),
    ]);
    await h.store.keep({ publicationNumbers: ["P-1001"], atlasNumbers: [], keep: false, reason: null, at: NOW.toISOString(),
      route: { by: "owner_action" } });
    expect((await h.store.inspectKept()).map(({ publicationNumber }) => publicationNumber)).toEqual(["P-1002"]);
    // With the setting off, nothing says it was shown at once (Codex's review of 17 Nov 2026, finding 4): the one still
    // kept has no route, and the one the owner's showing showed again, saying so, was shown by the owner's action.
    const store = h.store as InMemoryAtlasPublicationStore;
    expect([store.shownByOf("P-1001"), store.shownByOf("P-1002")]).toEqual(["owner_action", null]);
  });

  it("shows a saved finding at once, unreviewed, while saved findings show on the pages (the owner, 17 Nov 2026)", async () => {
    const h = harness(undefined, undefined, { showOnPages: true });
    let kept = 0;
    const keep = h.store.keep.bind(h.store);
    h.store.keep = async (input) => { kept += 1; return await keep(input); };
    // The receipt ties none of the card's findings to a declared safety claim (owner answer 490a with 2b: sfy, an empty
    // list); one from before the tie was signed keeps every finding for the quick-answer test.
    await expect(h.save(VELMOR_CARD, FREE, "1", { sfy: [] })).resolves.toMatchObject({ status: "saved", card_id: "ARF-0042" });
    await h.service.publicationsSettled();
    expect((await h.store.inspect({})).map(({ publicationNumber, state }) => [publicationNumber, state]))
      .toEqual([["P-1002", "unreviewed"], ["P-1001", "unreviewed"]]);
    expect(await h.store.inspectKept()).toEqual([]);
    expect(kept).toBe(0);
    // Each is stored as shown at once, so its page says so after the setting is turned off (Codex's review of 17 Nov
    // 2026, finding 4).
    const store = h.store as InMemoryAtlasPublicationStore;
    expect([store.shownByOf("P-1001"), store.shownByOf("P-1002")]).toEqual(["automatic_showing", "automatic_showing"]);
    // The owner's own actions are as before: keep_for_research keeps it, and show_on_pages shows it again.
    await h.store.keep({ publicationNumbers: ["P-1001"], atlasNumbers: [], keep: true, reason: "owner's choice",
      at: NOW.toISOString() });
    expect((await h.store.inspectKept()).map(({ publicationNumber }) => publicationNumber)).toEqual(["P-1001"]);
  });

  it("still holds what is held, and publishes nothing of a paid private card, while saved findings show", async () => {
    const reference = { ...VELMOR_CARD, findings: [{ ...VELMOR_CARD.findings[0]!, why_not_usual: "As ARF-0142 also found." }] };
    const held = harness(undefined, undefined, { showOnPages: true });
    await held.save(reference, FREE);
    await held.service.publicationsSettled();
    expect((await held.store.inspect({})).map(({ state, heldBecause }) => [state, heldBecause]))
      .toEqual([["held", ["card_reference"]]]);
    // A held finding didn't reach the pages, so it is not stored as shown at once.
    expect((held.store as InMemoryAtlasPublicationStore).shownByOf("P-1001")).toBeNull();
    expect(await held.store.inspectKept()).toEqual([]);
    const paid = harness(undefined, undefined, { showOnPages: true });
    await expect(paid.save(VELMOR_CARD, { mode: "PAID_PRIVATE", noticeVersion: null })).resolves.toMatchObject({ status: "saved" });
    await paid.service.publicationsSettled();
    expect(await paid.store.inspect({})).toEqual([]);
  });

  it("keeps nothing that is held, and a failed keep changes nothing about the save", async () => {
    const h = harness();
    const reference = { ...VELMOR_CARD, findings: [{ ...VELMOR_CARD.findings[0]!, why_not_usual: "As ARF-0142 also found." }] };
    await h.save(reference, FREE);
    await h.service.publicationsSettled();
    expect((await h.store.inspect({})).map(({ state }) => state)).toEqual(["held"]);
    expect(await h.store.inspectKept()).toEqual([]);
    const failing = harness();
    failing.store.keep = async () => { throw new Error("synthetic failure"); };
    await expect(failing.save(VELMOR_CARD, FREE)).resolves.toMatchObject({ status: "saved" });
    await failing.service.publicationsSettled();
  });

  it("publishes nothing for a paid private, earlier-notice or unknown account, and marks a paid private card", async () => {
    for (const [account, paid] of [
      [{ mode: "PAID_PRIVATE", noticeVersion: null }, true],
      [{ ...FREE, noticeVersion: EARLIER_RESEARCH_USE_NOTICE_VERSIONS.at(-2)! }, false],
      [undefined, false],
    ] as Array<[FindingsSaveAccount | undefined, boolean]>) {
      const h = harness();
      await expect(h.save(VELMOR_CARD, account)).resolves.toMatchObject({ status: "saved" });
      await h.service.publicationsSettled();
      expect(await h.store.inspect({}), JSON.stringify(account)).toEqual([]);
      const marker = markerOf(h.github.issue(42).body)!;
      expect(marker).not.toHaveProperty("atlas_publish");
      expect(marker.paid_private === true).toBe(paid);
    }
  });

  it("reports known outcomes without links for development, earlier notice and joined cards", async () => {
    for (const [account, expected] of [
      [{ ...FREE, requiresSupervisorReview: true as const }, "awaiting supervisor review"],
      [{ ...FREE, noticeVersion: EARLIER_RESEARCH_USE_NOTICE_VERSIONS.at(-2)! }, "publication notice not covered"],
    ] as const) {
      const h = harness();
      const report = savedFindingReport(undefined, "https://example.org");
      await h.save(LOW_DOSE_CARD, account, "1", {}, report.observe);
      await h.service.publicationsSettled();
      const line = findingsSavedLine("ARF-0042", report.finish("ARF-0042", 1));
      expect(line).toContain(expected);
      expect(line).not.toContain("visibility not confirmed");
      expect(line).not.toContain("https://");
    }
    const h = harness();
    await h.save(LOW_DOSE_CARD, FREE);
    await h.service.publicationsSettled();
    const source = new InMemoryAtlasPageSource({ publications: h.store });
    const own = savedFindingReport(source, "https://example.org");
    await expect(h.save(LOW_DOSE_CARD, FREE, "1", { limits: 1 }, own.observe))
      .resolves.toMatchObject({ status: "existing_card", card_id: "ARF-0042" });
    await h.service.publicationsSettled();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(findingsSavedLine("ARF-0042", own.finish("ARF-0042", 1))).toContain(
      "public at https://example.org/atlas/findings/P-1001");
    for (const limits of [1, 2]) {
      const other = savedFindingReport(source, "https://example.org");
      await h.save(LOW_DOSE_CARD, FREE, "2", { target: "ba9876543210", limits }, other.observe);
      await h.service.publicationsSettled();
      const line = findingsSavedLine("ARF-0042", other.finish("ARF-0042", 1));
      expect(line).toContain("joined an existing card; no new publication; visibility not confirmed");
      expect(line).not.toContain("https://");
    }
    expect((await h.store.inspect({})).map(({ publicationNumber }) => publicationNumber)).toEqual(["P-1001"]);
  });

  it("reports a pending record as awaiting review while keeping it off public pages", async () => {
    const record = recordOf(VELMOR_CARD);
    record.card.findings[0]!.record_citations = [{
      kind: "book", identifier: "Invented library history", edition_or_version: "First edition",
      locator: "Chapter two", passage: "The reading room opened in May.", claim: "The room opened in spring.",
      evidence: { passage: "unread" },
    }];
    record.card.findings[1] = { ...record.card.findings[1]!, tags: ["community_checked"] };
    const rows: unknown[] = [];
    const store = new InMemoryAtlasPublicationStore();
    await new AtlasCardPublisher({ store, showOnPages: true }).afterSave({
      record, issueNumber: 42, kind: "created", setAside: false, replacedCards: [], account: FREE,
      onNotPublished: (values) => rows.push(...values)
    });
    expect(await store.inspect({})).toEqual([]);
    expect(rows).toEqual([
      { findingNumber: 1, reason: "supervisor_review_required" },
      { findingNumber: 2, reason: "youtube_comments" },
    ]);
  });

  it("reports the plan's left-out position apart from published rows", async () => {
    const record = recordOf(VELMOR_CARD);
    record.card.findings[1] = { ...record.card.findings[1]!, tags: ["community_checked"] };
    const rows: unknown[] = [];
    await new AtlasCardPublisher({ store: new InMemoryAtlasPublicationStore() }).afterSave({
      record, issueNumber: 42, kind: "created", setAside: false, replacedCards: [], account: FREE,
      onNotPublished: (values) => rows.push(...values)
    });
    expect(rows).toEqual([{ findingNumber: 2, reason: "youtube_comments" }]);
  });

  it("publishes a retried save once, and nothing for a later save joining an open card", async () => {
    const h = harness();
    const parsed = findingsCardSchema.parse(LOW_DOSE_CARD);
    const receipt = issueResearchReceipt("finalization", {
      status: "ready", depth: "standard", target: "0123456789ab", findings: findingsCardDigest(parsed), bases: ["full_text_audit"],
    }, { secret: SECRET, now: () => NOW });
    const input = { findings_card: LOW_DOSE_CARD, contributor: "1".padStart(64, "0"), finalization_receipt: receipt };
    await h.service.save(input, CONTEXT(FREE));
    await h.service.save(input, CONTEXT(FREE));
    await h.service.publicationsSettled();
    expect((await h.store.inspect({})).map(({ publicationNumber }) => publicationNumber)).toEqual(["P-1001"]);
    // Another person's save of the same question and claims joins ARF-0042 as a later save: its findings are the
    // card's, published once.
    await expect(h.save(LOW_DOSE_CARD, FREE, "2", { target: "ba9876543210" })).resolves.toMatchObject({
      status: "existing_card", card_id: "ARF-0042", occurrence_count: 2 });
    await h.service.publicationsSettled();
    expect((await h.store.inspect({})).map(({ publicationNumber }) => publicationNumber)).toEqual(["P-1001"]);
  });

  it("withdraws the unreviewed publications of a card the same research thread replaces", async () => {
    const h = harness();
    await h.save(LOW_DOSE_CARD, FREE);
    const corrected = {
      ...LOW_DOSE_CARD,
      findings: [{ ...LOW_DOSE_CARD.findings[0]!, claim: `${LOW_DOSE_CARD.findings[0]!.claim} It held at 24 weeks too.` }],
    };
    await expect(h.save(corrected, FREE)).resolves.toMatchObject({ status: "saved", card_id: "ARF-0043", replaced_count: 1 });
    await h.service.publicationsSettled();
    expect((await h.store.inspect({})).map(({ publicationNumber, cardNumber, state, withdrawnBecause }) =>
      [publicationNumber, cardNumber, state, withdrawnBecause])).toEqual([
      ["P-1002", 43, "unreviewed", null],
      ["P-1001", 42, "withdrawn", "card_replaced"],
    ]);
  });

  it("never fails or holds back a save when publishing fails or hangs", async () => {
    const failing = new InMemoryAtlasPublicationStore();
    failing.publish = async () => { throw new Error("database unavailable"); };
    const h = harness(failing);
    await expect(h.save(VELMOR_CARD, FREE)).resolves.toMatchObject({ status: "saved", card_id: "ARF-0042" });
    await h.service.publicationsSettled();
    expect(await failing.inspect({})).toEqual([]);

    const hanging = new InMemoryAtlasPublicationStore();
    hanging.publish = () => new Promise(() => undefined);
    const slow = harness(hanging);
    const started = Date.now();
    await expect(slow.save(VELMOR_CARD, FREE)).resolves.toMatchObject({ status: "saved" });
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it("publishes nothing of a set-aside card when its save is retried", async () => {
    const failing = new InMemoryAtlasPublicationStore();
    const publish = failing.publish.bind(failing);
    let fail = true;
    failing.publish = async (input) => {
      if (fail) throw new Error("database unavailable");
      return publish(input);
    };
    const h = harness(failing);
    const parsed = findingsCardSchema.parse(LOW_DOSE_CARD);
    const input = {
      findings_card: LOW_DOSE_CARD,
      contributor: "1".padStart(64, "0"),
      finalization_receipt: issueResearchReceipt("finalization", {
        status: "ready", depth: "standard", target: "0123456789ab", findings: findingsCardDigest(parsed),
        bases: ["full_text_audit"],
      }, { secret: SECRET, now: () => NOW }),
    };
    await h.service.save(input, CONTEXT(FREE));
    await h.service.publicationsSettled();
    h.github.issue(42).labels.push({ name: "set-aside" });
    fail = false;
    await h.service.save(input, CONTEXT(FREE));
    await h.service.publicationsSettled();
    expect(await failing.inspect({})).toEqual([]);
  });
});

describe("keeping a card's publications in line with its decisions", () => {
  it("moves each decided finding's publication and erases the fields of an F number being erased", async () => {
    const store = new InMemoryAtlasPublicationStore();
    const record = recordOf(VELMOR_CARD, [["full_text_audit"], []]);
    const plan = planCardPublication({ record, setAside: false, route: { route: "save", account: FREE } });
    await store.publish({ cardNumber: 42, cardSha256: record.card_sha256, findings: plan.drafts,
      publishedAt: NOW.toISOString(), revive: false });
    const decision = (itemNumber: number, decided: "accepted" | "rejected", publicNumber: string | null) => ({
      cardNumber: 42, itemKind: "finding" as const, itemNumber, decision: decided, publicNumber, cardSha256: "d".repeat(64),
      ownerReason: null, intentId: null, decidedAt: NOW.toISOString(), intent: null,
    });
    const intents = [
      { intentKind: "accept", publicNumber: "F-1001", status: "COMPLETED", payload: { kind: "accept", editedAtAcceptance: true } },
      { intentKind: "erase", publicNumber: "F-1001", status: "PENDING", payload: { kind: "erase" } },
    ] as unknown as AtlasIntentView[];
    const asked: string[][] = [];
    const changed = await reconcileCardPublications({
      store,
      cardNumber: 42,
      decisions: [decision(1, "accepted", "F-1001"), decision(2, "rejected", null)],
      intentsOf: async (numbers) => { asked.push([...numbers]); return intents; },
      at: "2026-11-05T09:00:00.000Z",
    });
    expect(asked).toEqual([["F-1001"]]);
    expect(changed.map(({ publicationNumber, state, published: fields }) => [publicationNumber, state, fields === null]))
      .toEqual([["P-1001", "edited", false], ["P-1002", "rejected", false], ["P-1001", "edited", true]]);
    // In line now: nothing more changes.
    expect(await reconcileCardPublications({
      store, cardNumber: 42, decisions: [decision(1, "accepted", "F-1001"), decision(2, "rejected", null)],
      intentsOf: async () => intents, at: "2026-11-05T09:00:00.000Z",
    })).toEqual([]);
  });
});

describe("publishing an accepted finding whose card has no publication of it", () => {
  const AT = "2026-11-05T09:00:00.000Z";
  const decision = (itemNumber: number, decided: "accepted" | "accepted_as_lead" | "rejected", publicNumber: string | null) => ({
    cardNumber: 42, itemKind: "finding" as const, itemNumber, decision: decided, publicNumber, cardSha256: "d".repeat(64),
    ownerReason: null, intentId: null, decidedAt: NOW.toISOString(), intent: null,
  });
  const edited = [{ intentKind: "accept", publicNumber: "F-1002", status: "PENDING",
    payload: { kind: "accept", editedAtAcceptance: true } }] as unknown as AtlasIntentView[];
  const rows = async (store: InMemoryAtlasPublicationStore) => (await store.inspect({}))
    .map(({ publicationNumber, cardNumber, cardSha256, findingNumber, state, atlasNumber, published }) =>
      [publicationNumber, cardNumber, cardSha256, findingNumber, state, atlasNumber, published?.claim ?? null]);

  it("publishes it in its decided state, accepted or edited with its F number, and nothing for a rejection", async () => {
    // A paid private card, or one of the owner's older cards, which nothing published at its save.
    const record = recordOf(VELMOR_CARD, [["full_text_audit"], []]);
    const store = new InMemoryAtlasPublicationStore();
    const decisions = [decision(1, "accepted", "F-1001"), decision(2, "accepted", "F-1002")];
    const changed = await reconcileCardPublications({
      store, cardNumber: 42, decisions, intentsOf: async () => edited, at: AT, card: { record, setAside: false },
    });
    expect(changed.map(({ publicationNumber, state, atlasNumber }) => [publicationNumber, state, atlasNumber]))
      .toEqual([["P-1001", "accepted", "F-1001"], ["P-1002", "edited", "F-1002"]]);
    expect(await rows(store)).toEqual([
      ["P-1002", 42, record.card_sha256, 2, "edited", "F-1002", VELMOR_CARD.findings[1]!.claim],
      ["P-1001", 42, record.card_sha256, 1, "accepted", "F-1001", VELMOR_CARD.findings[0]!.claim],
    ]);
    // Published once: the next read of the card changes nothing.
    expect(await reconcileCardPublications({
      store, cardNumber: 42, decisions, intentsOf: async () => edited, at: AT, card: { record, setAside: false },
    })).toEqual([]);

    // A rejection publishes nothing; a lead accepted as one is published, and its page shows it as a lead.
    const other = new InMemoryAtlasPublicationStore();
    expect(await reconcileCardPublications({
      store: other, cardNumber: 42, decisions: [decision(1, "rejected", null), decision(2, "accepted_as_lead", "F-1003")],
      intentsOf: async () => [], at: AT, card: { record, setAside: false },
    })).toMatchObject([{ publicationNumber: "P-1001", findingNumber: 2, state: "accepted", atlasNumber: "F-1003" }]);
    expect((await other.inspect({})).map(({ findingNumber }) => findingNumber)).toEqual([2]);
  });

  it("publishes nothing for a set-aside card, a finding drawn from YouTube comments, one with a publication in any state, or without the card", async () => {
    const record = recordOf(VELMOR_CARD, [["full_text_audit"], []], NOW.toISOString(),
      [{ ...recordOf(VELMOR_CARD).card.findings[0]!, claim: "Backed by video comments.", youtube_videos: 2 }]);
    const decisions = [decision(3, "accepted", "F-1009")];
    const store = new InMemoryAtlasPublicationStore();
    // The third finding rests on YouTube comments, which are never published (owner answers 170 and 173).
    expect(await reconcileCardPublications({
      store, cardNumber: 42, decisions, intentsOf: async () => [], at: AT, card: { record, setAside: false },
    })).toEqual([]);
    // A set-aside card stays off the pages, and without the card nothing is published.
    for (const card of [{ record, setAside: true }, undefined]) {
      expect(await reconcileCardPublications({
        store, cardNumber: 42, decisions: [decision(1, "accepted", "F-1001")], intentsOf: async () => [], at: AT,
        ...(card === undefined ? {} : { card }),
      })).toEqual([]);
    }
    expect(await store.inspect({})).toEqual([]);
    // A finding the owner unpublished stays unpublished when it is accepted.
    const plan = planCardPublication({ record, setAside: false, route: { route: "save", account: FREE } });
    await store.publish({ cardNumber: 42, cardSha256: record.card_sha256, findings: plan.drafts, publishedAt: AT,
      revive: false });
    await store.withdraw({ reason: "owner_unpublished", publicationNumbers: ["P-1001"], ownerReason: "Wrong.",
      withdrawnAt: AT });
    expect(await reconcileCardPublications({
      store, cardNumber: 42, decisions: [decision(1, "accepted", "F-1001")], intentsOf: async () => [], at: AT,
      card: { record, setAside: false },
    })).toEqual([]);
    expect((await store.inspect({ publicationNumbers: ["P-1001"] }))[0]).toMatchObject({ state: "withdrawn",
      withdrawnBecause: "owner_unpublished" });
  });

  it("drafts a decided finding's publication only for an accepted or edited one that can be published", () => {
    const record = recordOf(VELMOR_CARD, [["full_text_audit"], []]);
    expect(decidedPublicationDraft(record, 1, { state: "accepted", atlasNumber: "F-1001" })).toMatchObject({
      findingNumber: 1, state: "accepted", atlasNumber: "F-1001", heldBecause: null,
      published: { claim: VELMOR_CARD.findings[0]!.claim },
    });
    expect(decidedPublicationDraft(record, 1, { state: "rejected", atlasNumber: null })).toBeUndefined();
    expect(decidedPublicationDraft(record, 9, { state: "accepted", atlasNumber: "F-1001" })).toBeUndefined();
  });
});

describe("the runtime's publication store", () => {
  it("exists only while the owner's Atlas actions are open and the review database is configured", async () => {
    const review = {
      ASKRIGOR_RESEARCH_REVIEW_ENABLED: "true",
      ASKRIGOR_RESEARCH_REVIEW_DATABASE_URL: "postgres://review@127.0.0.1:5432/askrigor_living_evidence",
    };
    expect(createAtlasPublicationStoreFromEnv({ ...review })).toBeUndefined();
    expect(createAtlasPublicationStoreFromEnv({ ...review, ASKRIGOR_ATLAS_REVIEW: "disabled" })).toBeUndefined();
    expect(createAtlasPublicationStoreFromEnv({ ASKRIGOR_ATLAS_REVIEW: "enabled" })).toBeUndefined();
    expect(createAtlasPublicationStoreFromEnv({ ...review, ASKRIGOR_ATLAS_REVIEW: "enabled",
      ASKRIGOR_RESEARCH_REVIEW_DATABASE_URL: "https://not-postgres.example" })).toBeUndefined();
    const store = createAtlasPublicationStoreFromEnv({ ...review, ASKRIGOR_ATLAS_REVIEW: "enabled" });
    expect(store).toBeInstanceOf(PostgresAtlasPublicationStore);
    expect(store!.schema).toBe("living_evidence");
    await store!.close();
  });
});

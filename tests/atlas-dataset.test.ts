import { describe, expect, it } from "vitest";
import {
  atlasMortalityDatasetSchema, atlasMortalityDatasetLinks, ATLAS_CALLER_DATASET_NOTICE,
} from "../packages/evidence-repository/src/atlas-dataset.js";

// Invented fixture counts, dates, hashes and code combination. No live data.
const fixture = () => ({
  family: "nchs_multiple_cause_mortality_public_use",
  year: 2020,
  revision_date: "2022-02-12",
  archive_sha256: "a".repeat(64),
  analysis_script_sha256: "b".repeat(64),
  analysis: "caller_computed",
  metrics: [{
    residency: "us_residents", age_years: { minimum: 25, maximum: 60 },
    all_of: [{
      cause_field: "any_underlying_entity_record",
      any_of: [{ mode: "exact", code: "A123" }],
    }, {
      cause_field: "underlying",
      any_of: [{ mode: "category", code: "B23" }, { mode: "exact", code: "C456" }],
    }],
    records_in_scope: 1000, matching_records: 2,
  }, {
    residency: "us_residents", age_years: { minimum: 25, maximum: 60 },
    all_of: [{ cause_field: "entity_axis", any_of: [{ mode: "exact", code: "A123" }] }],
    records_in_scope: 1000, matching_records: 5,
  }, {
    residency: "us_residents", age_years: { minimum: 25, maximum: 60 },
    all_of: [{ cause_field: "record_axis", any_of: [{ mode: "exact", code: "A123" }] }],
    records_in_scope: 1000, matching_records: 4,
  }],
});

describe("typed public mortality archive provenance", () => {
  it("admits only aggregate queries with caller-computed provenance and derives source links", () => {
    const result = atlasMortalityDatasetSchema.parse(fixture());
    expect(result.metrics[0]?.matching_records).toBe(2);
    expect(result.metrics.slice(1).map(row => [row.all_of[0]?.cause_field, row.matching_records]))
      .toEqual([["entity_axis", 5], ["record_axis", 4]]);
    expect(atlasMortalityDatasetLinks(result)).toEqual({
      archive: "https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Datasets/DVS/mortality/mort2020us.zip",
      layout: "https://www.cdc.gov/nchs/data/dvs/multiple-cause-record-layout-2020.pdf",
    });
    expect(ATLAS_CALLER_DATASET_NOTICE).toContain("not independently verified");
    expect(ATLAS_CALLER_DATASET_NOTICE).toContain("not causal deaths");
  });

  it("refuses arbitrary URLs, asserted verification, malformed hashes, and personal metadata", () => {
    for (const bad of [
      { ...fixture(), source_url: "http://127.0.0.1/private" },
      { ...fixture(), analysis: "server_verified" },
      { ...fixture(), archive_sha256: "not-a-sha256" },
      { ...fixture(), contributor: "invented personal identifier" },
      { ...fixture(), revision_date: "20220212" },
      { ...fixture(), year: "2020" },
    ]) expect(atlasMortalityDatasetSchema.safeParse(bad).success).toBe(false);
    expect(() => atlasMortalityDatasetLinks({ year: 42 })).toThrow();
  });

  it("rejects impossible counts, inconsistent denominators, invalid code and scope shapes", () => {
    const input = fixture();
    const row = input.metrics[0]!;
    for (const badRow of [
      { ...row, matching_records: 1001 },
      { ...row, matching_records: -1 },
      { ...row, all_of: [] },
      { ...row, age_years: { minimum: 60, maximum: 25 } },
      { ...row, all_of: [{ cause_field: "underlying", any_of: [{ mode: "category", code: "B234" }] }] },
      { ...row, all_of: [{ cause_field: "underlying", any_of: [{ mode: "exact", code: "secret-data" }] }] },
      { ...row, all_of: [{ cause_field: "any_axis", any_of: [{ mode: "exact", code: "A123" }] }] },
      { ...row, person_id: "synthetic-id" },
    ]) expect(atlasMortalityDatasetSchema.safeParse({ ...input, metrics: [badRow] }).success).toBe(false);
    expect(atlasMortalityDatasetSchema.safeParse({ ...input, metrics: [row, { ...row, records_in_scope: 999 }] }).success).toBe(false);
  });
});

import { findingsCardDigest, laterFindingsCardSchema, withoutYouTubeData } from "../apps/research-mcp/src/findings/card.js";
import { researchBehindProblems, type ResearchBehindContext } from "../apps/research-mcp/src/findings/research-behind.js";
import { canonicalResearchOf, researchKeeping, planCardPublication, publishedFindingOf, decidedPublicationDraft } from "../apps/research-mcp/src/atlas/publication.js";
import { findingsCardFingerprint } from "../apps/research-mcp/src/findings/card.js";
import { cardIssueBody } from "../apps/research-mcp/src/findings/github-findings.js";
import { parseFindingsRecordBody } from "../apps/research-mcp/src/findings/github-findings-review.js";
import { communityState } from "../apps/research-mcp/src/findings/acceptance-checks.js";
import { InMemoryAtlasPageSource, InMemoryAtlasPublicationStore, RESEARCH_USE_NOTICE_VERSION, atlasPublishedFindingSchema,
  InMemoryAtlasReviewStore, InMemoryAtlasCanonicalStore, InMemoryAtlasPromotionStore, AtlasFindingPromotionRunner,
  prepareAtlasFindingIntent, atlasAcceptIntentSchema, atlasRevisionConflict, deterministicUuid, sha256 } from "@askrigor/evidence-repository";
import { loadAtlasFinding } from "../apps/research-mcp/src/atlas/page-data.js";
import { renderAtlasFinding, atlasPageProblems } from "../apps/research-mcp/src/atlas/pages.js";
import type { FindingsRecord } from "../apps/research-mcp/src/findings/service.js";

const syntheticCard = () => laterFindingsCardSchema.parse({
  question: "How many records matched the code combination?",
  usual_answer: "The archive requires a calculation.",
  public_value: { scope: "public", who_else: "Mortality researchers", what_it_changes: "Shows the scope of the coding result." },
  topic: { key: "record-coding", label: "Record coding" },
  findings: [{
    claim: "The synthetic archive contains two matching certificates.",
    answer_quote: "The synthetic archive contains two matching certificates.",
    certainty: "low", applies_to: "The specified archive and age range",
    why_not_usual: "The aggregate requires filtering the archive.",
    what_would_change_it: "An independent rerun.", kind: "correction",
    subject: "Certificate coding", subject_type: "test", direction: "descriptive",
    tags: [], sources: [], dataset_evidence: fixture(),
  }],
});
const researchBehindContext: ResearchBehindContext = {
  sameSource: (a, b) => a === b, keySource: () => false,
  threadRead: () => false, comparableThread: (url) => url, threadCapacity: () => undefined,
  literatureSearched: () => false, zeroResultSearch: () => false,
  datasetLinksShown: () => true,
};

describe("dataset finding carrier and admission boundary", () => {
  it("preserves the dataset in the card and binds it to the checked digest", () => {
    const card = syntheticCard();
    expect(researchBehindProblems(card, researchBehindContext)).toEqual([]);
    const stored = withoutYouTubeData(card).card;
    expect(stored.findings[0]?.dataset_evidence).toEqual(card.findings[0]?.dataset_evidence);
    expect(stored.findings[0]?.verified_bases).toBeUndefined();
    const changed = structuredClone(card);
    changed.findings[0]!.dataset_evidence!.metrics[0]!.matching_records = 3;
    expect(findingsCardDigest(changed)).not.toBe(findingsCardDigest(card));
    const changedAxis = structuredClone(card);
    changedAxis.findings[0]!.dataset_evidence!.metrics[1]!.all_of[0]!.cause_field = "record_axis";
    expect(findingsCardDigest(changedAxis)).not.toBe(findingsCardDigest(card));
  });

  it("requires the declarations and refuses mixing study, forum, and dataset evidence", () => {
    const card = syntheticCard();
    expect(researchBehindProblems(card, { ...researchBehindContext, datasetLinksShown: () => false }))
      .toEqual([expect.stringContaining("both archive and record layout links")]);
    for (const patch of [
      { sources: ["10.0000/synthetic"] }, { certainty: "high" as const },
      { direction: "harm" as const }, { tags: ["full_text_read" as const] },
      { draws_on_youtube_comments: true }, { named_videos: ["https://www.youtube.com/watch?v=aaaaaaaaaaa"] },
    ]) {
      const changed = { ...card, findings: [{ ...card.findings[0]!, ...patch }] };
      expect(researchBehindProblems(changed, researchBehindContext)).toContainEqual(expect.stringContaining("separate low-certainty"));
    }
    const { dataset_evidence: _dataset, ...finding } = card.findings[0]!;
    expect(researchBehindProblems({ findings: [finding] }, researchBehindContext))
      .toContainEqual(expect.stringContaining("sources is empty"));
  });

  it("round trips the stored record, and publishes only a provisional owner-approved result", async () => {
    const card = syntheticCard();
    const savedAt = "2026-12-28T00:00:00Z";
    const record: FindingsRecord = {
      schema: "askrigor.findings-card.v1", card: withoutYouTubeData(card).card,
      card_sha256: findingsCardDigest(card),
      stamp: { saved_at: savedAt, askrigor_version: "fixture", askrigor_build: "0123456",
        protocols: [{ name: "HRP", version: "fixture", sha256: "b".repeat(64) }],
        tool_catalog_sha256: "c".repeat(64), surface: "/mcp/claude",
        research: { finalized_at: savedAt, depth: "standard", status: "ready" } },
    };
    const metadata = { fingerprint: findingsCardFingerprint(record.card), receipt_sha256: "d".repeat(64),
      saved_at: savedAt };
    const checked = parseFindingsRecordBody(cardIssueBody(record, metadata), "card");
    expect(typeof checked).toBe("object");
    if (checked === undefined || checked === "tampered") throw new Error("stored card did not round-trip");
    expect(checked.record.card.findings[0]?.dataset_evidence).toEqual(card.findings[0]?.dataset_evidence);
    expect(publishedFindingOf(checked.record, 1)).toBeUndefined(); // v1 cannot hide dataset provenance.
    const plan = planCardPublication({ record: checked.record, setAside: false,
      route: { route: "owner", paidPrivate: false } });
    expect(plan.problems).toEqual([]);
    expect(plan.drafts).toHaveLength(1);
    const draft = plan.drafts[0]!;
    expect(draft).toMatchObject({ state: "unreviewed", atlasNumber: null, published: {
      schema: "askrigor.atlas-publication.v3", verified_bases: [], sources: [], dataset_evidence: card.findings[0]?.dataset_evidence,
    } });
    expect(planCardPublication({ record: checked.record, setAside: false,
      route: { route: "save", account: { mode: "FREE_CONTRIBUTOR", noticeVersion: RESEARCH_USE_NOTICE_VERSION } } }).drafts)
      .toEqual([]);
    expect(planCardPublication({ record: checked.record, setAside: false,
      route: { route: "owner", paidPrivate: true } }).drafts).toEqual([]);
    expect(planCardPublication({ record: checked.record, setAside: false,
      route: { route: "owner", paidPrivate: false, supervisorReviewRequired: true } }).drafts).toEqual([]);
    const stored = checked.record.card.findings[0]!;
    expect(communityState({ ...stored, sources: ["10.0000/invented"] })).toMatchObject({
      state: "caller_dataset_unverified", refused: true,
    });
    expect(communityState(stored)).toMatchObject({ state: "caller_dataset_unverified", refused: false });
    expect(decidedPublicationDraft(checked.record, 1, { state: "accepted", atlasNumber: "F-1001" }))
      .toMatchObject({ published: { dataset_evidence: stored.dataset_evidence } });
    expect(atlasPublishedFindingSchema.safeParse({ ...draft.published, sources: ["10.0000/invented"] }).success).toBe(false);
    expect(atlasPublishedFindingSchema.safeParse({ ...draft.published, verified_bases: ["full_text_audit"] }).success).toBe(false);

    const store = new InMemoryAtlasPublicationStore();
    const input = { cardNumber: 42, cardSha256: checked.record.card_sha256,
      findings: [draft], publishedAt: savedAt, revive: true };
    await expect(store.publish(input)).rejects.toThrow();
    await expect(store.publish({ ...input, findings: [{ ...draft, state: "accepted", atlasNumber: "F-1001" }] })).rejects.toThrow();
    const [row] = await store.publish({ ...input, findings: [{ ...draft, shownBy: "owner_action" }] });
    const page = await loadAtlasFinding(new InMemoryAtlasPageSource({ publications: store }), row!.publicationNumber);
    expect(page).toBeDefined();
    const html = renderAtlasFinding(page!);
    for (const text of ["Caller-computed", "not independently verified", "2 of 1,000 certificates",
       "A123 (exact code)", "B23 (category)", "C456 (exact code)", "mort2020us.zip",
       "Entity-axis fields only", "Record-axis fields only", "5 of 1,000 certificates", "4 of 1,000 certificates",
       "multiple-cause-record-layout-2020.pdf", fixture().archive_sha256]) expect(html).toContain(text);
    expect(html).toContain("noindex");
    expect(atlasPageProblems(html)).toEqual([]);

    // A hash-bound supervisor decision may retain the dataset as a canonical lead, never as a checked finding.
    const canonical = new InMemoryAtlasCanonicalStore();
    const review = new InMemoryAtlasReviewStore();
    const runner = new AtlasFindingPromotionRunner(new InMemoryAtlasPromotionStore(review, canonical), { now: () => savedAt });
    const research = canonicalResearchOf(stored, []);
    expect(research?.dataset_evidence).toEqual(stored.dataset_evidence);
    expect(researchKeeping(research!, () => false)?.dataset_evidence).toEqual(stored.dataset_evidence);
    const wordingKey = sha256("synthetic-dataset-wording");
    const content = {
      wording: stored.claim, appliesTo: stored.applies_to, certainty: stored.certainty,
      usualAnswer: checked.record.card.usual_answer, whyNotUsual: stored.why_not_usual,
      whatWouldChangeIt: stored.what_would_change_it, whoElse: null, whatItChanges: null,
      tags: [], verifiedBases: [], numbers: [], kind: "correction", direction: "descriptive",
      subject: stored.subject, subjectType: stored.subject_type, research,
    };
    const payload = { schema: "askrigor.atlas-finding-intent.v1", kind: "accept",
      entryKind: "lead", leadOrigin: "unverified_finding", editedAtAcceptance: false,
      topic: { key: "record-coding", label: "Record coding" }, question: checked.record.card.question,
      content, sources: [], wordingKeys: { card: wordingKey, accepted: wordingKey },
      researchCheckedOn: savedAt.slice(0,10), madeWith: {
        askrigorVersion: "fixture", build: "0123456", depth: "standard", status: "ready",
        protocols: [{ name: "HRP", version: "fixture", sha256: "b".repeat(64) }],
      },
    };
    expect(atlasAcceptIntentSchema.safeParse({ ...payload, entryKind: "finding", leadOrigin: null,
      content: { ...content, verifiedBases: ["full_text_audit"] } }).success).toBe(false);
    const decision = await review.decide({ reviewerRole: "primary", cardNumber: 42, itemKind: "finding",
      itemNumber: 1, decision: "accepted_as_lead", cardSha256: checked.record.card_sha256,
      ownerReason: null, decidedAt: savedAt, intent: {
        intentId: deterministicUuid("synthetic-dataset-lead"), ...prepareAtlasFindingIntent(payload)
      }, recheckedPublicNumber: null });
    const promoted = await runner.promoteAccepted();
    expect(promoted.failed).toEqual([]);
    const state = await canonical.readAtlasState({ publicNumbers: [decision.publicNumber!] });
    expect(state.findings[0]?.versions.at(-1)?.content.research?.dataset_evidence).toEqual(stored.dataset_evidence);
    expect(state.findings[0]?.entryKind).toBe("lead");
    expect(atlasRevisionConflict(state.findings[0]!, { ...state.findings[0]!.versions.at(-1)!.content,
      research: { ...research!, dataset_evidence: { ...research!.dataset_evidence!, year: 2021 } } }, 0)).toBe("sources");
    // A fresh publication from an accepted lead has reviewed status but must retain the explicit warning.
    const reviewedStore = new InMemoryAtlasPublicationStore();
    const [reviewedRow] = await reviewedStore.publish({ ...input, findings: [{
      ...decidedPublicationDraft(checked.record, 1, { state: "accepted", atlasNumber: decision.publicNumber })!,
      shownBy: "owner_action",
    }] });
    const reviewed = await loadAtlasFinding(new InMemoryAtlasPageSource({
      publications: reviewedStore, canonical, review }), reviewedRow!.publicationNumber);
    expect(reviewed?.finding.status.kind).toBe("lead");
    const reviewedHtml = renderAtlasFinding(reviewed!);
    expect(reviewedHtml).toContain("not independently verified");
    expect(reviewedHtml).toContain("2 of 1,000 certificates");
    expect(reviewedHtml).toContain("Entity-axis fields only");
    expect(reviewedHtml).toContain("Record-axis fields only");
    expect(reviewedHtml).not.toContain('content="noindex');

  });
});

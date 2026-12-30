import { integrityAssessment } from "./helpers/publication-integrity.js";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { EventEmitter } from "node:events";
import { createServer } from "node:net";
import { Pool, type Client } from "pg";

import { afterEach, describe, expect, it, vi } from "vitest";

// The package the tool imports, so the stores' errors are the classes the tool recognizes.
import {
  ATLAS_ERASED_TEXT,
  atlasErasedContent,
  checkedAtlasRecordCitationSchema,
  AtlasFindingPromotionRunner,
  InMemoryAtlasCanonicalStore,
  InMemoryAtlasPromotionStore,
  InMemoryAtlasReviewStore,
  InMemoryAtlasPublicationStore,
  InMemoryAtlasPageSource,
  RESEARCH_USE_NOTICE_VERSION,
  PostgresAtlasReviewStore,
  PostgresAtlasPublicationStore,
  atlasPublishedFindingSchema,
  stableJson,
  deterministicUuid,
  prepareAtlasFindingIntent,
  sha256,
  type AtlasResearch,
  type AtlasClassificationStore,
} from "@askrigor/evidence-repository";

import type { ForumPage } from "@askrigor/sources";
import { loadAtlasChanges, loadAtlasFinding, loadAtlasFindings, type ShownFinding, type AtlasFindingModel } from "../apps/research-mcp/src/atlas/page-data.js";
import { renderAtlasChanges, renderAtlasFinding } from "../apps/research-mcp/src/atlas/pages.js";
import { ATLAS_READER_TEXTS, atlasReaderText, readerEvidenceDigest, readerFindingDigest, type AtlasReaderText } from "../apps/research-mcp/src/atlas/reader-texts.js";
import { withLaterInputs } from "../apps/research-mcp/src/later-inputs.js";
import { AtlasCardPublisher } from "../apps/research-mcp/src/atlas/publication.js";
import { exactForumReadUrlDigest, forumPageDigest, forumTextDigest } from "../apps/research-mcp/src/forum-thread-links.js";
import { tagsOf } from "../apps/research-mcp/src/atlas/classification.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import { clientResultBytes, forTextClients, resultForClient } from "../apps/research-mcp/src/tool-result.js";
import { AtlasReview, ATLAS_FAILURE_EXPLANATIONS } from "../apps/research-mcp/src/findings/atlas-review.js";
import { findingsCardDigest, laterFindingsCardSchema, storedCardWithoutYouTubeFindings, type StoredFindingsCard } from "../apps/research-mcp/src/findings/card.js";
import { GitHubFindingsReview } from "../apps/research-mcp/src/findings/github-findings-review.js";
import { GitHubFindingsQueue } from "../apps/research-mcp/src/findings/github-findings.js";
import { DEFAULT_FINDINGS_REPOSITORY } from "../apps/research-mcp/src/findings/runtime.js";
import { FindingsSaveService } from "../apps/research-mcp/src/findings/service.js";
import { AtlasSourceCheckCache } from "../apps/research-mcp/src/findings/source-checks.js";
import {
  createResearchContributionReviewHandler,
  researchContributionReviewInputSchema,
  researchContributionReviewOutputSchema,
  researchContributionReviewRuntimeOutputSchema,
} from "../apps/research-mcp/src/research-contribution-review-tool.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { LOW_DOSE_CARD, VELMOR_CARD } from "./helpers/atlas-scenario.js";
import { FakeGitHub, FINDINGS_ISSUES_ROOT } from "./helpers/fake-github-findings.js";

// The owner's findings actions on review_research_contribution (Atlas phase 2 design, sections 1, 2 and 7): the short
// call shapes, the input rules, owner authorization on every action, the switch, a strict output that never claims a
// canonical write, and every check that refuses or flags a decision. Hermetic: GitHub is in memory and the providers
// answer from the recorded fixtures. The cards are the organization draft's invented Velmor examples.

const SECRET = "atlas-review-tool-test-secret-0123456789";
const OWNER = "auth0|atlas-review-owner";
const PROTOCOLS = [{ name: "HRP", version: "20.6.32", sha256: sha256("synthetic-hrp") }];
const PROVIDERS = {
  crossref: { mailto: "maintainer@example.test" },
  pubmed: { tool: "askrigor-tests", email: "maintainer@example.test" },
};
const fixture = (path: string) => readFile(new URL(`fixtures/${path}`, import.meta.url), "utf8");

const TREMOR = {
  outcome: "tremor score halved", better: "more", option: "zentarine 20 mg", option_events: 60, option_total: 240,
  comparator: "placebo", comparator_events: 36, comparator_total: 240, follow_up: "12 weeks", nnt: 10,
};
const NAUSEA = {
  outcome: "nausea", better: "fewer", option: "zentarine 20 mg", option_events: 24, option_total: 240,
  comparator: "placebo", comparator_events: 12, comparator_total: 240, follow_up: "12 weeks", nnh: 20,
};
const LOW_DOSE = {
  outcome: "tremor score halved", better: "more", option: "zentarine 5 mg", option_events: 20, option_total: 100,
  comparator: "placebo", comparator_events: 19, comparator_total: 100, follow_up: "12 weeks",
};
/** The low-dose card, cited by its DOI instead of its PMID, so only Crossref is asked. */
const DOI_CARD = {
  ...LOW_DOSE_CARD,
  findings: [{ ...LOW_DOSE_CARD.findings[0]!, sources: ["10.0000/synthetic-velmor-c"] }],
};
/** The same card as one saved before the Atlas fields (phase 3): no topic, and no kind, subject, direction or numbers. */
const OLDER_CARD = (() => {
  const { topic: _topic, ...card } = DOI_CARD;
  const { kind: _kind, subject: _subject, subject_type: _type, direction: _direction, numbers: _numbers, ...finding } =
    DOI_CARD.findings[0]!;
  return { ...card, findings: [finding] };
})();
const LOW_DOSE_FIELDS = { kind: "effect", subject: "zentarine", subjectType: "supplement", direction: "no_effect" };

type Respond = () => Response | Promise<Response>;

/** The providers answer from the recorded fixtures; a route can be replaced, and anything unrouted gets a 404. */
async function stubProviders(overrides: Record<string, Respond> = {}): Promise<string[]> {
  const work = JSON.parse(await fixture("crossref/work-no-marker.json")) as { message: Record<string, unknown> };
  const crossrefWork = (doi: string) => () => new Response(JSON.stringify({ ...work, message: { ...work.message, DOI: doi } }));
  const retracted = JSON.parse(await fixture("crossref/work-retracted.json")) as { message: Record<string, unknown> };
  const pubmed = await fixture("pubmed/efetch-record.xml");
  const routes: Record<string, Respond> = {
    "crossref 10.0000/synthetic-velmor-a": crossrefWork("10.0000/synthetic-velmor-a"),
    "crossref 10.0000/synthetic-velmor-b": crossrefWork("10.0000/synthetic-velmor-b"),
    "crossref 10.0000/synthetic-velmor-c": crossrefWork("10.0000/synthetic-velmor-c"),
    "crossref 10.1234/recorded.example": crossrefWork("10.1234/recorded.example"),
    "crossref 10.0000/synthetic-retracted": () => new Response(JSON.stringify({
      ...retracted, message: { ...retracted.message, DOI: "10.0000/synthetic-retracted" } })),
    "pubmed 40123456": () => new Response(pubmed),
    ...overrides,
  };
  const requests: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    const key = url.hostname === "api.crossref.org"
      ? `crossref ${decodeURIComponent(url.pathname.replace(/^\/works\//u, ""))}`
      : url.hostname === "eutils.ncbi.nlm.nih.gov" ? `pubmed ${url.searchParams.get("id")}` : `other ${url.hostname}`;
    requests.push(key);
    const respond = routes[key];
    return respond === undefined ? new Response("not routed", { status: 404 }) : respond();
  }));
  return requests;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function owner(subject = OWNER, scopes = ["cases:review"]) {
  return {
    authInfo: {
      token: "synthetic-token",
      clientId: "synthetic-client",
      scopes,
      expiresAt: Math.floor(Date.now() / 1_000) + 600,
      extra: { subject },
    },
  };
}

interface Reply {
  isError: boolean;
  text: string;
  structured: Record<string, any>;
}

/** The library, GitHub, the stores, the runner and the owner's tool, with one clock. */
function harness(options: { enabled?: boolean; configured?: boolean; additionalReviewer?: string;
  publish?: boolean; readRecordPage?: (url: string) => Promise<ForumPage>; publications?: PostgresAtlasPublicationStore; classifications?: AtlasClassificationStore; warnings?: boolean } = {}) {
  let instant = Date.parse("2026-11-04T09:00:00.000Z");
  const clock = () => new Date(instant);
  const github = new FakeGitHub();
  const tokenProvider = { getToken: async () => "synthetic-findings-token" };
  const publications = options.readRecordPage === undefined && !options.publish ? undefined : new InMemoryAtlasPublicationStore();
  const library = new FindingsSaveService({
    ...(publications === undefined ? {} : { publisher: new AtlasCardPublisher({ store: publications, showOnPages: true, now: clock }) }),
    ...(options.readRecordPage === undefined ? {} : { readRecordPage: options.readRecordPage }),
    receiptSecret: () => SECRET,
    limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
    queue: new GitHubFindingsQueue({ tokenProvider, fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
    protocols: async () => PROTOCOLS,
    version: "0.1.0",
    build: "0123abc",
    now: clock,
  });
  const review = new InMemoryAtlasReviewStore();
  const canonical = new InMemoryAtlasCanonicalStore({ now: () => clock().toISOString() });
  const runner = new AtlasFindingPromotionRunner(new InMemoryAtlasPromotionStore(review, canonical),
    { now: () => clock().toISOString() });
  let sequence = 0;
  const atlas = new AtlasReview({
    ...(publications === undefined ? {} : { publications }),
    store: review,
    reader: canonical,
    ...(options.classifications && {classifications:options.classifications,atlasReaderPages:true}),
    ...(options.publications && { publications: options.publications,
      placements: { listPlacements: async () => [], setPlacements: vi.fn() } }),
    inbox: new GitHubFindingsReview({ tokenProvider, fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
    version: "0.1.0",
    build: "0123abc",
    protocols: async () => PROTOCOLS,
    now: clock,
    newIntentId: () => deterministicUuid(`atlas-review-tool-test:${sequence++}`),
    sourceCheckCache: new AtlasSourceCheckCache(),
  });
  const handler = createResearchContributionReviewHandler({
    allowedReviewerSubjects: new Set([OWNER]),
    ...(options.additionalReviewer === undefined ? {} : {
      additionalFindingsReviewerSubjects: new Set([options.additionalReviewer]),
    }),
    resourceMetadataUrl: new URL("https://mcp.askrigor.test/.well-known/oauth-protected-resource"),
    atlas: {
      enabled: options.enabled ?? true,
      ...(options.configured === false ? {} : { review: atlas }),
      providers: () => PROVIDERS,
    },
  });
  const wire = withLaterInputs("review_research_contribution", researchContributionReviewInputSchema, handler,
    undefined, { handler: "validates" }).execute;
  const delivered = forTextClients("review_research_contribution", wire);
  let contributor = 0;
  return {
    github,
    review,
    publications,
    clock,
    publicationsSettled: () => library.publicationsSettled(),
    canonical,
    later: (minutes: number) => { instant += minutes * 60_000; },
    async callWire(input: Record<string, unknown>, auth: unknown = owner()): Promise<Reply> {
      const result = await wire(input, auth as never);
      return { isError: result.isError === true,
        text: (result.content as Array<{ text: string }>).map(({ text }) => text).join("\n"),
        structured: (result.structuredContent ?? {}) as Record<string, any> };
    },
    // The same guidance scope and client-specific delivery wrapper used by the registered MCP tool.
    async callDelivered(input: Record<string, unknown>, auth: unknown = owner()): Promise<Reply> {
      const result = await delivered(input, auth as never);
      return { isError: result.isError === true,
        text: (result.content as Array<{ text: string }>).map(({ text }) => text).join("\n"),
        structured: (result.structuredContent ?? {}) as Record<string, any> };
    },
    async callRaw(input: Record<string, unknown>, auth: unknown = owner()) { return handler(input, auth as never); },
    async call(input: Record<string, unknown>, auth: unknown = owner()): Promise<Reply> {
      const result = await handler(input, auth as never);
      const schema = options.warnings || input.action === "list_unplaced" || input.action === "inspect_finding" && options.publications
        ? researchContributionReviewRuntimeOutputSchema : researchContributionReviewOutputSchema;
      const structured = schema.parse(result.structuredContent) as Record<string, any>;
      expect(structured.canonicalEvidenceChangedByThisCall).toBe(false);
      return {
        isError: result.isError === true,
        text: (result.content as Array<{ text: string }>).map(({ text }) => text).join("\n"),
        structured,
      };
    },
    async save(card: object, bases: string[] = ["full_text_audit"], atlas: string[] = [],
      claims: Record<string, string | string[]> = {}) {
      contributor += 1;
      // The card's later shape, which takes the research behind each finding (owner answer 252a).
      const parsed = laterFindingsCardSchema.parse(card);
      // Each save is another person's research thread.
      const key = contributor.toString(16).padStart(64, "0");
      return library.save({
        findings_card: card,
        contributor: key,
        finalization_receipt: issueResearchReceipt("finalization", {
          status: "ready", depth: "standard", target: key.slice(0, 12), findings: findingsCardDigest(parsed), bases, ...(atlas.length === 0 ? {} : { atlas }),
          ...claims,
        }, { secret: SECRET, now: clock }),
      }, { surface: "/mcp/claude", toolCatalogSha256: "c".repeat(64),
        ...(publications === undefined ? {} : { account: {
          mode: "FREE_CONTRIBUTOR", noticeVersion: RESEARCH_USE_NOTICE_VERSION,
        } }),
      });
    },
    async promote() {
      const run = await runner.promoteAccepted();
      return run;
    },
  };
}

type Harness = ReturnType<typeof harness>;

const RECORD_PAGE = "https://cedar-registry.example/reading-room";
const RECORD_PASSAGE = "The western reading room opened on the first Monday of spring.";
const RECORD_TEXT = ["Cedar Register Archive.", "Second edition.", RECORD_PASSAGE].join("\n");
const RECORD = {
  kind: "archival_record", identifier: "Cedar Register Archive", edition_or_version: "Second edition",
  issuer: "Invented Cedar Archive", locator: "Appendix C, entry Cedar", passage: RECORD_PASSAGE,
  claim: "The western reading room opened in spring.",
};

const RECORD_CARD = {
  ...DOI_CARD,
  usual_answer: "The opening season is not generally stated.",
  public_value: {
    scope: "public",
    who_else: "Readers looking up the reading room opening",
    what_it_changes: "Points to a passage recording the opening season.",
  },
  topic: { key: "cedar-reading-room", label: "Cedar reading room" },
};

function recordFixture(changes: { readText?: string; rereadText?: string; wholeCase?: boolean; question?: string; wording?: string } = {}) {
  const reader = vi.fn(async (url: string): Promise<ForumPage> => ({
    url, access_state: "read", page_text: changes.rereadText ?? changes.readText ?? RECORD_TEXT, truncated: false,
  }));
  const h = harness({ readRecordPage: reader });
  const readReceipt = issueResearchReceipt("forum_thread_read", {
    v: "page", w: forumPageDigest(RECORD_PAGE), wu: exactForumReadUrlDigest(RECORD_PAGE),
    tx: forumTextDigest(changes.readText ?? RECORD_TEXT),
  }, { secret: SECRET, now: h.clock });
  const save = (citation: Record<string, unknown> = {}) => h.save({
    ...(changes.wholeCase ? RECORD_CARD : DOI_CARD),
    question: changes.question ?? "When did the Cedar reading room open?",
    findings: [{ ...DOI_CARD.findings[0]!, claim: changes.wording ?? RECORD.claim, answer_quote: changes.wording ?? RECORD.claim, sources: [],
      ...(changes.wholeCase ? {
        applies_to: "The western reading room of the Cedar institution",
        why_not_usual: "The opening season is stated in this record.",
        what_would_change_it: "An earlier dated record giving a different opening season.",
        subject: "Cedar reading room access", subject_type: "practice",
      } : {}),
      tags: [], kind: "correction", direction: "descriptive", numbers: [],
      record_citations: [{ ...RECORD, url: RECORD_PAGE, read_receipt: readReceipt, ...citation }],
    }],
  }, ["none"]);
  const inspect = () => h.call({ action: "inspect_finding", card: "ARF-0042", finding: 1 });
  const accept = (cardSha256: string) => h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256 });
  return { h, reader, readReceipt, save, inspect, accept };
}

describe("Atlas record citations through private save, owner review and promotion", () => {
  it.each([
    { kind: "official_report", found: true }, { kind: "official_report", found: false },
    { kind: "book", found: true }, { kind: "book", found: false },
    { kind: "archival_record", found: true }, { kind: "archival_record", found: false },
  ])("W97 whole $kind citation, matched=$found", async ({ kind, found }) => {
    const identifier = kind === "official_report" ? "Cedar reading-room annual report"
      : kind === "book" ? "Cedar reading-room history" : RECORD.identifier;
    const readText = [identifier + ".", "Second edition.", found ? RECORD_PASSAGE
      : "The reading room opens later than the eastern wing."].join("\n");
    const { h, save, inspect, accept } = recordFixture({ readText, wholeCase: true });
    await expect(save({ kind, identifier })).resolves.toMatchObject({ status: "saved" });
    const preview = await inspect();
    expect(preview.structured.checks).toMatchObject({ sourceStatus: "passed", wouldBecome: found ? "checked" : "lead" });
    const label = found ? "This checks whether the passage was present, not whether it supports the claim."
      : "AskRigor did not find a whole-line or whole-sentence match on the page it read.";
    expect(preview.text).toContain(label);
    expect(preview.structured.checks.bases).toEqual([]);
    expect(preview.structured.card.items[0].bases).toEqual([]);
    expect(preview.text).toContain(found ? "receipt bases: none; matched record passage)"
      : "receipt bases: none; no matched record passage)");
    expect(preview.structured.card.items[0].subject).toBe("Cedar reading room access");
    console.log("W97_WHOLE_REVIEW " + JSON.stringify({ kind, found, ...preview }));
    expect(await h.publications!.inspect({})).toEqual([]);
    await accept(preview.structured.card.cardSha256);
    expect((await h.promote()).result.status).toBe("promoted");
    const version = h.canonical.snapshot().versions[0]!;
    expect(version.content.research?.record_citations).toMatchObject([{ kind, evidence: { passage: found ? "found" : "not_found" } }]);
    const [row] = await h.publications!.inspect({});
    const pages = new InMemoryAtlasPageSource({ publications: h.publications!, canonical: h.canonical });
    const model = row === undefined ? undefined : await loadAtlasFinding(pages, row.publicationNumber);
    if (!model) {
      expect(found).toBe(false);
      console.log("W97_PUBLIC_RECORD " + JSON.stringify({ kind, found, publicPage: false, record: version.content.research?.record_citations }));
    } else {
      const html = renderAtlasFinding(model);
      const section = html.match(/<section aria-labelledby="record-citations">[\s\S]*?<\/section>/u)?.[0];
      expect(section).toContain(label);
      expect(section).toContain(RECORD_PASSAGE);
      expect(section).toContain("Issuer and record identity unverified.");
      console.log("W97_PUBLIC_RECORD " + JSON.stringify({ kind, found, section }));
    }
  });

  it("accepts a record-only finding after matching its passage and preserves the evidence of the read", async () => {
    const { h, reader, readReceipt, save, inspect, accept } = recordFixture();
    await expect(save()).resolves.toMatchObject({ status: "saved" });
    const preview = await inspect();
    expect(preview.structured.checks, preview.text).toMatchObject({ sourceStatus: "passed", wouldBecome: "checked" });
    expect(preview.text).toContain("Passage found on the page AskRigor read. Edition or version as that page states it.");
    expect(preview.text).toContain("The researcher supplied the location in the citation. Issuer and record identity unverified.");
    expect(preview.text).toContain(RECORD.issuer);
    expect(preview.text).toContain("receipt bases: none; matched record passage");
    expect(preview.structured.checks.bases).toEqual([]);
    expect((await accept(preview.structured.card.cardSha256)).structured).toMatchObject({ outcome: "finding_queued" });
    expect((await h.promote()).result.status).toBe("promoted");
    const [version] = h.canonical.snapshot().versions;
    expect(version!.content.research?.record_citations).toMatchObject([{ ...RECORD, evidence: {
      passage: "found", edition_as_stated_on_page: true, receipt: { receipt_sha256: sha256(readReceipt),
        text_digest: forumTextDigest(RECORD_TEXT), page_digest: forumPageDigest(RECORD_PAGE) },
    } }]);
    expect(JSON.stringify(h.canonical.snapshot())).not.toContain(readReceipt);
    expect(reader).toHaveBeenCalledExactlyOnceWith(RECORD_PAGE);
  });

  it("accepts and labels the researcher’s edition and issuer when the page cannot verify them", async () => {
    const { h, save, inspect, accept } = recordFixture({ readText: `Cedar Register Archive.\n${RECORD_PASSAGE}` });
    await expect(save({ kind: "book" })).resolves.toMatchObject({ status: "saved" });
    const preview = await inspect();
    expect(preview.text).toContain("Passage found on the page AskRigor read. Edition or version unverified.");
    expect(preview.text).toContain("Issuer and record identity unverified.");
    expect((await accept(preview.structured.card.cardSha256)).structured).toMatchObject({ outcome: "finding_queued" });
    expect((await h.promote()).result.status).toBe("promoted");
    expect(h.canonical.snapshot().versions[0]!.content.research?.record_citations).toMatchObject([
      { kind: "book", edition_or_version: "Second edition", evidence: { passage: "found", edition_as_stated_on_page: false } },
    ]);
  });

  it.each([
    { name: "missing", readText: "Cedar Register Archive.\nThe reading room opens later than the eastern wing.",
      label: "AskRigor did not find a whole-line or whole-sentence match on the page it read.", status: "not_found" },
    { name: "changed", rereadText: RECORD_TEXT.replace("Second edition", "Third edition"),
      label: "The page changed since AskRigor read it.", status: "page_changed" },
  ])("labels a $name passage without turning it into verified support", async ({ label, status, ...text }) => {
    const { h, save, inspect, accept } = recordFixture(text);
    await expect(save({ kind: "official_report" })).resolves.toMatchObject({ status: "saved" });
    const preview = await inspect();
    expect(preview.text).toContain(label);
    expect(preview.structured.checks).toMatchObject({ sourceStatus: "passed", wouldBecome: "lead" });
    expect((await accept(preview.structured.card.cardSha256)).structured).toMatchObject({ outcome: "finding_queued" });
    expect((await h.promote()).result.status).toBe("promoted");
    expect(h.canonical.snapshot().versions[0]!.content.research?.record_citations).toMatchObject([
      { evidence: { passage: status } },
    ]);
  });

  it("keeps a researcher quotation with an unread label and does not fetch a URL the receipt did not sign", async () => {
    const { save, inspect, reader } = recordFixture();
    await expect(save({ url: RECORD_PAGE + "?utm_source=invented" })).resolves.toMatchObject({ status: "saved" });
    expect((await inspect()).text).toContain("Quoted by the researcher. AskRigor could not read this source.");
    expect(reader).not.toHaveBeenCalled();
  });

  it("refuses a stored citation with a video host even when the address is disguised", () => {
    const record = { ...RECORD, evidence: { passage: "unread" } };
    expect(checkedAtlasRecordCitationSchema.safeParse(record).success).toBe(true);
    for (const link of ["https://youtu.be/SampleIdQ42", "https://youtube%2Ecom/watch?v=SampleIdQ42",
      "https://you\u200btube.com/watch?v=SampleIdQ42", "https://ｙｏｕｔｕｂｅ.com/watch?v=SampleIdQ42"]) {
      expect(checkedAtlasRecordCitationSchema.safeParse({ ...record, passage: RECORD_PASSAGE + " " + link }).success)
        .toBe(false);
    }
  });

  it("preserves safe record evidence on the retained finding when an older card loses a comment finding", () => {
    const citation = checkedAtlasRecordCitationSchema.parse({ ...RECORD, evidence: { passage: "unread" } });
    const card = { ...DOI_CARD, findings: [
      { ...DOI_CARD.findings[0]!, youtube_videos: 1 },
      { ...DOI_CARD.findings[0]!, record_citations: [citation] },
    ] } as StoredFindingsCard;
    const result = storedCardWithoutYouTubeFindings(card);
    expect(result.kept).toEqual([1]);
    expect(result.card.findings[0]!.record_citations).toEqual([citation]);
    expect(result.card.findings[0]!.record_citations![0]).not.toBe(citation);
  });

  it("waits for a safe exact excerpt before saving any finding, then accepts the corrected card", async () => {
    const { h, reader, readReceipt } = recordFixture();
    const card = (passage: string) => ({
      ...DOI_CARD,
      findings: [DOI_CARD.findings[0]!, {
        ...DOI_CARD.findings[0]!, claim: RECORD.claim, answer_quote: RECORD.claim, sources: [], tags: [],
        kind: "correction", direction: "descriptive", numbers: [],
        record_citations: [{ ...RECORD, passage, url: RECORD_PAGE, read_receipt: readReceipt }],
      }],
    });
    const save = (passage: string) => h.save(card(passage), ["full_text_audit", "none"]);
    await expect(save(RECORD_PASSAGE + " See https://www.youtube.com/watch?v=SampleIdQ42"))
      .resolves.toEqual({ status: "privacy_rejected", retryable: false, reason_code: "unsafe_card" });
    expect(reader).not.toHaveBeenCalled();
    expect(h.github.writes).toEqual([]);
    expect(await h.publications!.inspect({})).toEqual([]);
    await expect(save(RECORD_PASSAGE)).resolves.toMatchObject({ status: "saved" });
    expect(reader).toHaveBeenCalledExactlyOnceWith(RECORD_PAGE);
    const saved = h.github.issue(42).body;
    expect(saved).toContain(DOI_CARD.findings[0]!.claim);
    expect(saved).toContain(RECORD_PASSAGE);
    expect(saved).not.toContain("SampleIdQ42");
  });

  it.each([
    ["identifier", "https://youtu.be/SampleIdQ42"],
    ["edition_or_version", "https://www.youtube%2Ecom/watch?v=SampleIdQ42"],
    ["issuer", "https://www.ｙｏｕｔｕｂｅ.com/watch?v=SampleIdQ42"],
    ["locator", "[Reader](https://youtu.be/SampleIdQ42)"],
    ["claim", "See youtu\u200bbe.com for this entry."],
    ["passage", "See youtube-nocookie.com/embed/SampleIdQ42."],
  ])("keeps video links out of the record's %s even without a signed read", async (field, value) => {
    const { h, reader, save } = recordFixture();
    await expect(save({ [field]: value, url: undefined, read_receipt: undefined }))
      .resolves.toMatchObject({ status: "privacy_rejected" });
    expect(reader).not.toHaveBeenCalled();
    expect(h.github.writes).toEqual([]);
  });

  it.each(["ISBN 978-0-306-40615-7", "ISBN 0-306-40615-2", "ISBN 0-8044-2957-X"])(
    "keeps the exact checked book identifier %s through acceptance", async (identifier) => {
      const { h, save, inspect, accept } = recordFixture();
      expect((await save({ kind: "book", identifier })).status).toBe("saved");
      const preview = await inspect();
      expect(preview.text).toContain(identifier);
      const accepted = await accept(preview.structured.card.cardSha256);
      expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
      expect((await h.promote()).result.status).toBe("promoted");
      expect(h.canonical.snapshot().versions[0]!.content.research?.record_citations?.[0]?.identifier).toBe(identifier);
      const rows = await h.publications!.inspect({});
      const pages = new InMemoryAtlasPageSource({ publications: h.publications!, canonical: h.canonical });
      const shown = await loadAtlasFinding(pages, rows[0]!.publicationNumber);
      expect(renderAtlasFinding(shown!)).toContain(`<h3>${identifier}</h3>`);
    },
  );

  it("keeps the telephone screen outside the exact book identifier and on invalid check digits", async () => {
    const { h, reader, save } = recordFixture();
    for (const change of [
      { identifier: "ISBN 978-0-306-40615-7" },
      { kind: "book", identifier: "ISBN 978-0-306-40615-8" },
      { kind: "book", identifier: "ISBN 978-0-306-40615-X" },
      { kind: "book", identifier: "ISBN 0-8044-2958-X" },
      { kind: "book", identifier: "ISBN 977-0-306-40615-7" },
      { kind: "book", identifier: "ISBN 0-306-40615-3" },
      { kind: "book", identifier: "ISBN 978-0-306-40615-7 and 555-123-4567" },
      { kind: "book", identifier: "ISBN 978-0-306-40615-7", issuer: "555-123-4567" },
      { kind: "book", identifier: "ISBN 0-8044-2957-X", issuer: "Cedar Press @cedar_archive" },
      { issuer: "Cedar Press ５５５-１２３-４５６７" },
      { locator: "Appendix @cedar_archive" },
      { passage: "The archive lists ５５５-１２３-４５６７." },
    ]) expect((await save(change)).status).toBe("privacy_rejected");
    expect(reader).not.toHaveBeenCalled();
    expect(h.github.writes).toEqual([]);
  });

  it("refuses a record with contact details before any reread or storage", async () => {
    const { h, reader, save } = recordFixture();
    await expect(save({ passage: "Contact the invented archivist at private@example.test to obtain the register." }))
      .resolves.toMatchObject({ status: "privacy_rejected" });
    expect(reader).not.toHaveBeenCalled();
    expect(await h.publications!.inspect({})).toEqual([]);
    expect(await h.review.inspectIntents(null)).toEqual([]);
  });

  it("counts a repeated passage once on first acceptance and shows its matched receipt", async () => {
    const { h, readReceipt, inspect, accept } = recordFixture();
    const result = await h.save({ ...DOI_CARD, question: "When did the Cedar reading room open?",
      findings: [{ ...DOI_CARD.findings[0]!, claim: RECORD.claim, answer_quote: RECORD.claim, sources: [],
        tags: [], kind: "correction", direction: "descriptive", numbers: [],
        record_citations: [RECORD, { ...RECORD, url: RECORD_PAGE, read_receipt: readReceipt },
          { ...RECORD, identifier: "Birch Archive" }],
      }], }, ["none"]);
    expect(result.status).toBe("saved");
    const preview = await inspect();
    expect((await accept(preview.structured.card.cardSha256)).structured.outcome).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const selected = h.canonical.snapshot().versions[0]!.content.research!.record_citations!;
    expect(selected.map(r => [r.identifier, r.evidence.passage])).toEqual([
      [RECORD.identifier, "found"], ["Birch Archive", "unread"],
    ]);
  });

  it("keeps the matched passage when three later citations are unread", async () => {
    const { h, save, inspect, accept } = recordFixture();
    expect((await save()).status).toBe("saved");
    await accept((await inspect()).structured.card.cardSha256);
    expect((await h.promote()).result.status).toBe("promoted");
    h.later(1);
    const initial = h.canonical.snapshot().versions[0]!.content.research!.record_citations!;
    expect(initial.map(r => r.evidence.passage)).toEqual(["found"]);
    const result = await h.save({ ...DOI_CARD, question: "When did the Cedar reading room open?",
      findings: [{ ...DOI_CARD.findings[0]!, claim: RECORD.claim, answer_quote: RECORD.claim, sources: [],
        tags: [], kind: "correction", direction: "descriptive", numbers: [],
        record_citations: ["Birch", "Pine", "Willow"].map(tree =>
          ({ ...RECORD, identifier: tree + " Archive", passage: "The western reading room opened in spring." })),
      }], }, ["none"]);
    expect(result.status).toBe("saved");
    const recheck = await h.call({ action: "inspect_finding", card: "ARF-0043", finding: 1 });
    expect(recheck.structured.checks, recheck.text).toMatchObject({ wouldBecome: "recheck", recheckOf: "F-1001" });
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1,
      cardSha256: recheck.structured.card.cardSha256 });
    expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const versions = h.canonical.snapshot().versions;
    expect(versions).toHaveLength(2);
    expect(versions[0]!.content.research!.record_citations).toEqual(initial);
    const selected = versions[1]!.content.research!.record_citations!;
    expect(selected.map(r => r.identifier)).toEqual([RECORD.identifier, "Birch Archive", "Pine Archive"]);
    expect(selected[0]).toEqual(initial[0]);
    const rows = await h.publications!.inspect({});
    const pages = new InMemoryAtlasPageSource({ publications: h.publications!, canonical: h.canonical });
    const shown = await loadAtlasFinding(pages, rows[0]!.publicationNumber);
    expect(shown?.finding.status.kind).toBe("checked");
    expect(shown?.finding.recordCitations?.map(r => r.identifier)).toEqual(selected.map(r => r.identifier));
  });

  it("lets the reviewer and writer link matched records even without a separate paper", async () => {
    const { h, readReceipt, save, inspect, accept } = recordFixture();
    await save();
    await accept((await inspect()).structured.card.cardSha256);
    expect((await h.promote()).result.status).toBe("promoted");
    h.later(1);
    const claim = "The western reading room opened on a Monday in spring.";
    await h.save({ ...DOI_CARD, question: "Which day did the western reading room open?",
      findings: [{ ...DOI_CARD.findings[0]!, claim, answer_quote: claim, sources: [], tags: [],
        kind: "correction", direction: "descriptive", numbers: [],
        record_citations: [{ ...RECORD, claim, url: RECORD_PAGE, read_receipt: readReceipt }] }],
    }, ["none"]);
    const cardSha256 = await inspected(h, "ARF-0043", 1);
    const other = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1, cardSha256 });
    expect(other.structured.outcome, other.text).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const linked = await h.call({ action: "link_findings", atlasNumber: "F-1002", relation: "narrows", to: "F-1001",
      rationale: "The second finding adds the weekday of the opening." });
    expect(linked.structured.outcome, linked.text).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
  });

  it("waits for owner approval even with automatic showing enabled", async () => {
    const { h, save, inspect, accept } = recordFixture();
    await expect(save()).resolves.toMatchObject({ status: "saved" });
    await h.publicationsSettled();
    const preview = await inspect();
    expect(preview.text).toContain(RECORD_PASSAGE);
    expect(await h.publications!.inspect({})).toEqual([]);
    expect(h.canonical.snapshot().versions).toEqual([]);
    const pages = new InMemoryAtlasPageSource({ publications: h.publications!, canonical: h.canonical });
    expect((await loadAtlasFindings(pages)).findings).toEqual([]);
    await accept(preview.structured.card.cardSha256);
    expect((await loadAtlasFindings(pages)).findings).toEqual([]);
    expect((await h.promote()).result.status).toBe("promoted");
    const rows = await h.publications!.inspect({});
    expect(rows).toMatchObject([
      { state: "accepted", published: { record_citations: [{ identifier: RECORD.identifier }] } },
    ]);
    const model = await loadAtlasFinding(pages, rows[0]!.publicationNumber);
    expect(model?.finding.status.kind).toBe("checked");
    const html = renderAtlasFinding(model!);
    expect(html).toContain(RECORD_PASSAGE);
    expect(html).toContain("Passage found on the page AskRigor read.");
    expect(html).toContain("Receipt SHA-256");
  });

  it("renders all three record evidence states, digest labels and escaped passage text on a public page", async () => {
    const { h, save, inspect, accept } = recordFixture();
    await save();
    await accept((await inspect()).structured.card.cardSha256);
    expect((await h.promote()).result.status).toBe("promoted");
    const [row] = await h.publications!.inspect({});
    const pages = new InMemoryAtlasPageSource({ publications: h.publications!, canonical: h.canonical });
    const model = (await loadAtlasFinding(pages, row!.publicationNumber))!;
    const found = model.finding.recordCitations![0]!;
    if (found.evidence.passage !== "found") throw new Error("Expected a matched record");
    const receipt = found.evidence.receipt;
    // Exercise the renderer's independent escaping seam even for a string that the earlier privacy screen rejects.
    const html = renderAtlasFinding({ ...model, finding: { ...model.finding, recordCitations: [
      { ...found, evidence: { ...found.evidence, locator_matches_section: true } },
      { ...found, identifier: "Missing register", passage: "An invented <script> & quotation.",
        evidence: { passage: "not_found", receipt } },
      { ...found, identifier: "Unread register", evidence: { passage: "unread" } },
    ] } });
    const readerHtml = renderAtlasFinding({...model, readerLayout:true});
    expect(readerHtml.match(/<section aria-labelledby="record-citations">/gu)).toHaveLength(1);
    expect(readerHtml).toContain("Reports, books and archival records");
    expect(readerHtml).toContain("Passage found on the page AskRigor read. Edition or version as that page states it.");
    const section = html.split('<section aria-labelledby="record-citations">')[1]!.split("</section>")[0]!;
    expect(section).toContain("Reports, books and archival records");
    expect(section).toContain("Passage found on the page AskRigor read. Edition or version as that page states it.");
    expect(section).toContain("AskRigor did not find a whole-line or whole-sentence match on the page it read.");
    expect(section).toContain("AskRigor could not read this source.");
    expect(section.match(/Issuer and record identity unverified\./gu)).toHaveLength(3);
    expect(section).toContain("The location given in the citation matches the page section.");
    expect(section.match(/The researcher supplied the location in the citation\./gu)).toHaveLength(2);
    expect(section.match(/<summary>Fingerprints of the text that was read<\/summary>/gu)).toHaveLength(2);
    for (const digest of [receipt.receipt_sha256, receipt.page_digest, receipt.text_digest]) {
      expect(section.split(digest)).toHaveLength(3);
    }
    expect(section).toContain("An invented &lt;script&gt; &amp; quotation.");
    expect(section).not.toContain("<script>");
  });
});

// W394, owner answer 598a: independent copies of the approved identity and the
// fixed public address. All citation text, receipts and surrounding findings are synthetic.
const WITHDRAWAL_QUESTION = "In the medicine withdrawals we traced, who took the first recorded step to remove the medicine?";
const WITHDRAWAL_CLAIM = "In 41 cases of a medicine leaving the market, we looked for the earliest decision, advice or request on record to withdraw it. It came from the authority that oversees medicines in 13 of 19 EU safety withdrawals from 2002–2011, and from the maker in 5. In a second list of 22 later EU or US cases, some withdrawn for too little benefit, it was 13 and 7. The rest were unclear. AIs did the sorting; no person has checked it. This can't show how many harmful medicines stay on sale.";
const WITHDRAWAL_IDENTIFIER = "In the withdrawals we traced, regulators acted first more often than the makers";
const WITHDRAWAL_EDITION = "Fourth edition, 29 December 2026";
const WITHDRAWAL_HREF = "https://github.com/u-dont-existDOTcom/AskRigor/blob/dc903a4e80c48c9020b682d303aab85424904ddd/docs/research/medicine-withdrawals-who-acted-first/report.md";
const WITHDRAWAL_LABEL = "Open AskRigor's report: fourth edition, 29 December 2026";
const WITHDRAWAL_DISCLOSURE = "<p>AIs did the sorting; no person has checked it.</p>";
const W394_PERSON: NonNullable<ShownFinding["personClaims"]> = {
  state: "read", readingDigest: sha256("invented-reading"), contentDigest: sha256("invented-content"),
  contextKeys: [], banner: null, noindex: false, neutralTitle: null, neutralDescription: null,
  segments: {}, machine: {}, sentences: [],
};

async function ordinaryRecordFixture() {
  const { h, save, inspect, accept } = recordFixture();
  await save();
  await accept((await inspect()).structured.card.cardSha256);
  expect((await h.promote()).result.status).toBe("promoted");
  const [row] = await h.publications!.inspect({});
  const source = new InMemoryAtlasPageSource({ publications: h.publications!, canonical: h.canonical });
  return (await loadAtlasFinding(source, row!.publicationNumber))!;
}

async function withdrawalFixture() {
  const passage = "An invented register records the first step in each case.";
  const { h, save, inspect, accept } = recordFixture({
    question: WITHDRAWAL_QUESTION, wording: "An invented register records the first step.",
    readText: [WITHDRAWAL_IDENTIFIER, WITHDRAWAL_EDITION, passage].join("\n"),
  });
  const saved = await save({ identifier: WITHDRAWAL_IDENTIFIER, edition_or_version: WITHDRAWAL_EDITION,
    passage, claim: "An invented register records the first step." });
  expect(saved, JSON.stringify(saved)).toMatchObject({ status: "saved" });
  const preview = await inspect();
  expect(preview.structured.checks).toMatchObject({ sourceStatus: "passed", wouldBecome: "checked" });
  expect((await accept(preview.structured.card.cardSha256)).structured).toMatchObject({ outcome: "finding_queued" });
  expect((await h.promote()).result.status).toBe("promoted");
  const [row] = await h.publications!.inspect({});
  const source = new InMemoryAtlasPageSource({ publications: h.publications!, canonical: h.canonical });
  const stored = (await loadAtlasFinding(source, row!.publicationNumber))!;
  // The approved wording currently trips the unchanged pre-save privacy screen. This is a synthetic
  // renderer seam, NOT an end-to-end acceptance of that wording or a change to any privacy gate.
  const model = { ...stored, finding: { ...stored.finding, claim: WITHDRAWAL_CLAIM } };
  const record = model.finding.recordCitations![0]!;
  expect(stored.finding).toMatchObject({ question: WITHDRAWAL_QUESTION, status: { kind: "checked" } });
  expect(record).toMatchObject({ identifier: WITHDRAWAL_IDENTIFIER, edition_or_version: WITHDRAWAL_EDITION,
    evidence: { passage: "found" } });
  return { h, source, model, record };
}

function withdrawalHtml(model: AtlasFindingModel, finding: ShownFinding = model.finding): string[] {
  return [false, true].map(readerLayout => renderAtlasFinding({ ...model, finding, readerLayout }));
}
function noWithdrawalLink(model: AtlasFindingModel, finding: ShownFinding = model.finding) {
  for (const html of withdrawalHtml(model, finding)) {
    expect(html).not.toContain(WITHDRAWAL_HREF);
    expect(html).not.toContain(WITHDRAWAL_LABEL);
    expect(html).not.toContain(WITHDRAWAL_DISCLOSURE);
  }
}

describe("W394 fixed withdrawal report companion", () => {
  it("shows exactly one link and separate disclosure inside the matched article in both layouts", async () => {
    const { model, record } = await withdrawalFixture();
    const original = await ordinaryRecordFixture();
    const neighbours = [original.finding.recordCitations![0]!, record, { ...record, identifier: "Invented neighbouring report" }];
    for (const html of withdrawalHtml(model, { ...model.finding, recordCitations: neighbours })) {
      expect(html.split(WITHDRAWAL_HREF)).toHaveLength(2);
      expect(html.split(WITHDRAWAL_DISCLOSURE)).toHaveLength(2);
      const article = html.split("<article><h3>" + WITHDRAWAL_IDENTIFIER + "</h3>")[1]!.split("</article>")[0]!;
      const issuer = article.indexOf("Issuer supplied by the researcher");
      const link = article.indexOf('<a href="' + WITHDRAWAL_HREF + '" rel="noreferrer noopener">' + WITHDRAWAL_LABEL + "</a>");
      expect(issuer).toBeGreaterThanOrEqual(0);
      expect(link).toBeGreaterThan(issuer);
      expect(article.indexOf(WITHDRAWAL_DISCLOSURE)).toBeGreaterThan(link);
      expect(article.indexOf("Fingerprints of the text that was read")).toBeGreaterThan(link);
    }
    // A new reading can change all fingerprints. Neither the receipt nor a text digest is a saved key.
    if (record.evidence.passage !== "found") throw new Error("Expected found");
    const reread = { ...record, evidence: { ...record.evidence, receipt: {
      receipt_sha256: "a".repeat(64), page_digest: "b".repeat(16), text_digest: "c".repeat(32),
    } } };
    for (const html of withdrawalHtml(model, { ...model.finding, recordCitations: [reread], personClaims: W394_PERSON })) {
      expect(html.split(WITHDRAWAL_HREF)).toHaveLength(2);
    }
  });

  it("refuses each single identity, state, passage or person-claim difference", async () => {
    const { model, record } = await withdrawalFixture();
    const f = model.finding;
    if (record.evidence.passage !== "found") throw new Error("Expected found");
    const receipt = record.evidence.receipt;
    const cases: Array<[string, Partial<ShownFinding>]> = [
      ["question", { question: WITHDRAWAL_QUESTION + " " }],
      ["claim", { claim: WITHDRAWAL_CLAIM + "." }],
      ["title", { recordCitations: [{ ...record, identifier: record.identifier + "." }] }],
      ["edition", { recordCitations: [{ ...record, edition_or_version: record.edition_or_version + "." }] }],
      ["not found", { recordCitations: [{ ...record, evidence: { passage: "not_found", receipt } }] }],
      ["page changed", { recordCitations: [{ ...record, evidence: { passage: "page_changed", receipt } }] }],
      ["read not confirmed", { recordCitations: [{ ...record, evidence: { passage: "read_not_confirmed", receipt } }] }],
      ["unread source", { recordCitations: [{ ...record, evidence: { passage: "unread" } }] }],
      ["two matching records", { recordCitations: [record, { ...record, locator: "Invented second locator" }] }],
      ["second matching record unread", { recordCitations: [record, { ...record, evidence: { passage: "unread" } }] }],
      ["no records", { recordCitations: [] }],
      ["waiting for owner", { status: { kind: "unreviewed" } }],
      ...(["lead", "contested", "superseded"] as const).map(kind =>
        [kind, { status: { kind, atlasNumber: "F-1001", checkedOn: "2026-01-01" } }] as [string, Partial<ShownFinding>]),
      ["stale person reading", { personClaims: { ...W394_PERSON, state: "stale" } }],
      ["unread person reading", { personClaims: { ...W394_PERSON, state: "unread" } }],
      ["waiting person reading", { personClaims: { ...W394_PERSON, banner: "Invented waiting notice" } }],
      ["marked claim", { personClaims: { ...W394_PERSON, segments: { claim: [{ type: "note", text: "Invented mark" }] } } }],
      ["withheld claim", { personClaims: { ...W394_PERSON, machine: { claim: "Invented withheld text" } } }],
      ["marked record", { recordCitationsMarked: [0] }],
      ["record mark in segments", { personClaims: { ...W394_PERSON, segments: {
        "recordCitations.0.passage": [{ type: "note", text: "Invented mark" }],
      } } }],
      ["withheld record", { personClaims: { ...W394_PERSON, machine: { "recordCitations.0.passage": "Invented withheld text" } } }],
    ];
    for (const [reason, change] of cases) {
      for (const html of withdrawalHtml(model, { ...f, ...change })) {
        expect(html, reason).not.toContain(WITHDRAWAL_LABEL);
        expect(html, reason).not.toContain(WITHDRAWAL_HREF);
        expect(html, reason).not.toContain(WITHDRAWAL_DISCLOSURE);
      }
    }
  });

  it("never makes a caller address a link, even inside the matched record", async () => {
    const { model, record } = await withdrawalFixture();
    const caller = "https://invented.example/private-address";
    for (const field of ["identifier", "edition_or_version", "issuer", "locator", "passage", "claim"] as const) {
      for (const html of withdrawalHtml(model, { ...model.finding, recordCitations: [{ ...record, [field]: caller }] })) {
        expect(html).toContain(caller);
        expect(html).not.toContain('href="' + caller);
        expect(html.includes(WITHDRAWAL_HREF)).toBe(!["identifier", "edition_or_version"].includes(field));
      }
    }
  });

  it("pins the accepted report's actual Git bytes, not the current working file or a caller address", async () => {
    const { model } = await withdrawalFixture();
    for (const html of withdrawalHtml(model)) {
      const link = html.match(/<a href="([^"]+)"[^>]*>Open AskRigor's report: fourth edition, 29 December 2026<\/a>/u);
      expect(link?.[1]).toBe(WITHDRAWAL_HREF);
      const url = new URL(link![1]!);
      const path = url.pathname.match(/^\/u-dont-existDOTcom\/AskRigor\/blob\/([a-f0-9]{40})\/(.+)$/u);
      expect(path).not.toBeNull();
      const bytes = execFileSync("git", ["show", path![1]! + ":" + path![2]!]);
      expect(sha256(bytes)).toBe("310f61a74fd6f7e123ec2644cb041975a2f725083a1518314551a436ea3d1b2c");
    }
  });

  it("leaves the existing unrelated record fixture byte-for-byte unchanged in both layouts", async () => {
    const original = await ordinaryRecordFixture();
    const html = withdrawalHtml(original);
    // Full-page SHA-256 at dc903a4e8, before the companion was introduced.
    expect(html.map(body => sha256(body))).toEqual([
      "9d63276cef8f08730a105128e51a193fd64891a05b83dc5b992a35a1041a71eb",
      "79c4bdf383e508f8fb0bf9602c8e69f58c833df9fa12f92b0df59b6ac740487d",
    ]);
    noWithdrawalLink(original);
  });

  it("removes the companion when the stored research is erased and never shows a withdrawn page", async () => {
    const { h, source, model } = await withdrawalFixture();
    for (const html of withdrawalHtml(model)) expect(html).toContain(WITHDRAWAL_HREF);
    const version = h.canonical.snapshot().versions[0]!;
    expect(version.content.research?.record_citations).toHaveLength(1);
    const erased = atlasErasedContent({ ...version.content, research: { ...version.content.research!,
      record_citations: model.finding.recordCitations! } });
    expect(erased.research).toBeUndefined();
    // Even with the approved wording still supplied to the renderer, no record means no companion.
    noWithdrawalLink(model, { ...model.finding, recordCitations: erased.research?.record_citations ?? [] });
    const withdrawn = await h.call({ action: "withdraw_finding", atlasNumber: "F-1001", version: 1,
      note: "Invented withdrawal", eraseWording: true });
    expect(withdrawn.isError).toBe(false);
    expect((await h.promote()).result.status).toBe("promoted");
    expect((await h.promote()).result.status).toBe("promoted");
    expect(h.canonical.snapshot().versions[0]!.content.research).toBeUndefined();
    expect(await loadAtlasFinding(source, model.finding.publicationNumber)).toBeUndefined();
  });
});

async function inspected(h: Harness, card: string, finding: number): Promise<string> {
  const reply = await h.call({ action: "inspect_finding", card, finding });
  expect(reply.structured.outcome, reply.text).toBe("finding_inspected");
  return reply.structured.card.cardSha256 as string;
}

/** Saves the low-dose card (DOI) as ARF-0042, accepts its finding as F-1001 and promotes it. */
async function acceptedLowDose(h: Harness) {
  await h.save(DOI_CARD);
  const cardSha256 = await inspected(h, "ARF-0042", 1);
  const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
    topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE] });
  expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
  expect((await h.promote()).result.status).toBe("promoted");
  return cardSha256;
}

describe("W357: an owner rating correction after acceptance", () => {
  it("refuses rating at acceptance, records dated old and new ratings, unbinds reader text and reads on #861", async () => {
    await stubProviders();
    const helper = "auth0|atlas-review-helper";
    const h = harness({ publish: true, additionalReviewer: helper });
    await expect(h.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, certainty: "moderate" }] }))
      .resolves.toMatchObject({ status: "saved" });
    await h.publicationsSettled();
    const card = { card: "ARF-0042", finding: 1 };
    const cardSha256 = await inspected(h, card.card, card.finding);
    const acceptance = { ...card, cardSha256, topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE] };
    const correction = { rating: "low", ratingDecidedByOwner: true };
    const refusal = "Accept the finding first, then correct its rating with edit_finding and a public note.";
    for (const input of [
      { action: "accept_finding", ...acceptance, later_inputs: correction },
      { action: "accept_finding", ...acceptance, later_inputs: { rating: "not_a_rating" } },
      { action: "edit_finding", ...acceptance, wording: DOI_CARD.findings[0]!.claim, later_inputs: correction },
      { action: "edit_finding", ...card, version: 1, note: "A public note.", later_inputs: correction },
    ]) {
      const result = await h.callWire(input);
      expect(result.isError).toBe(true);
      expect(result.text).toBe(refusal);
    }
    expect(await h.review.inspectIntents(null)).toEqual([]);
    expect(h.canonical.snapshot().versions).toEqual([]);

    const accepted = await h.callWire({ action: "accept_finding", ...acceptance });
    expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
    const edit = { action: "edit_finding", atlasNumber: "F-1001", version: 1 };
    const waiting = await h.callWire({ ...edit, note: "A public note.", later_inputs: correction });
    expect(waiting.structured.ok, waiting.text).toBe(false);
    expect(await h.review.inspectIntents(null)).toHaveLength(1);
    expect((await h.promote()).result.status).toBe("promoted");

    const [row] = await h.publications!.inspect({});
    expect(row).toBeDefined();
    const publication = row!.publicationNumber;
    // This older-form receipt deliberately has no signed safety-claim map. The publication is held for
    // the quick-answer test even after acceptance; the owner must show it before it can be on the list.
    expect(h.publications!.isKept(publication)).toBe(true);
    const shown = await h.callWire({ action: "show_on_pages", later_inputs: { items: [publication], shown_by: "owner" } });
    expect(shown.structured.outcome, shown.text).toBe("shown_on_pages");
    expect(h.publications!.isKept(publication)).toBe(false);
    const pages = new InMemoryAtlasPageSource({ publications: h.publications!, canonical: h.canonical });
    const before = (await loadAtlasFinding(pages, publication))!.finding;
    expect((await loadAtlasChanges(pages)).entries).toContainEqual(expect.objectContaining({
      kind: "accepted", atlasNumber: "F-1001",
    }));
    expect(before.certainty).toBe("moderate");
    const inspectedFinding = await h.callDelivered({ action: "inspect_finding", atlasNumber: "F-1001" });
    expect(inspectedFinding.isError).toBe(false);
    expect(inspectedFinding.text).toContain("The owner decides ratings, not the AI.");
    expect(inspectedFinding.text).toContain("Only the main reviewer login can correct this accepted finding's rating, using edit_finding");
    expect(inspectedFinding.text).toContain("Current stored rating: Moderate.");
    const instructions = (inspectedFinding.structured.ai_guidance as string[]).join(" ");
    expect(instructions).toContain("The owner decides ratings, not the AI.");
    expect(instructions).toContain("Only the main reviewer login can correct this accepted finding's rating, using edit_finding");
    expect(instructions).toContain("later_inputs.rating (high, moderate, low, very_low)");
    expect(instructions).toContain("later_inputs.ratingDecidedByOwner: true");
    expect(instructions).toContain("Current stored rating: Moderate.");
    const original = h.canonical.snapshot().versions[0]!.content;
    const note = "The owner judged the evidence less certain.";
    const priorIntents = await h.review.inspectIntents(null);
    const delegated = await h.callWire({ ...edit, note, later_inputs: correction }, owner(helper));
    expect(delegated.isError).toBe(true);
    expect(delegated.text).toContain("requires the main reviewer login");
    expect(delegated.text).not.toContain("give ratingDecidedByOwner");
    expect(await h.review.inspectIntents(null)).toEqual(priorIntents);
    for (const [input, auth] of [
      [{ ...edit, later_inputs: correction }, owner()],
      [{ ...edit, correction: false, later_inputs: correction }, owner()],
      [{ ...edit, note, later_inputs: { rating: "low" } }, owner()],
      [{ ...edit, note, later_inputs: { ...correction, rating: "extreme" } }, owner()],
      [{ ...edit, note, later_inputs: { ...correction, rating: "moderate" } }, owner()],
      [{ ...edit, note, later_inputs: { ratingDecidedByOwner: true } }, owner()],
      [{ ...edit, version: 2, note, later_inputs: correction }, owner()],
      [{ ...edit, note: "x".repeat(600), later_inputs: correction }, owner()],
      [{ ...edit, note: "Please contact person@example.invalid.", later_inputs: correction }, owner()],
    ] as const) {
      const result = await h.callWire(input, auth);
      expect(result.structured.ok, result.text).toBe(false);
      expect(await h.review.inspectIntents(null)).toEqual(priorIntents);
    }
    expect(h.canonical.snapshot().versions).toHaveLength(1);

    const text: AtlasReaderText = {
      title: "The lower dose made little difference to tremor",
      question: "Does the lower dose help?",
      howMuch: "In the invented trial, tremor scores halved for 20 in 100 on zentarine and 19 in 100 on placebo.",
      howSureWhy: "One invented trial.", who: "Adults with Velmor syndrome.",
      studied: "A trial of 200 adults.", means: "The measured difference was small.",
      wouldChange: "Another trial with a clear result.", numbersFrom: ["doi:10.0000/synthetic-velmor-c"],
      written: "2026-11-04", checkedBy: "Synthetic regression."
    };
    const catalog = ATLAS_READER_TEXTS as Record<string, AtlasReaderText>;
    const savedText = catalog[publication];
    try {
      const bound = { ...text, findingDigest: readerFindingDigest(before), evidenceDigest: readerEvidenceDigest(before, text) };
      catalog[publication] = bound;
      expect(atlasReaderText(before)).toEqual(bound);
      h.later(1);
      const revised = await h.callDelivered({ ...edit, correction: false, note, later_inputs: correction });
      expect(revised.structured.outcome, revised.text).toBe("finding_queued");
      expect(revised.text).toContain("Rating: Moderate to Low");
      expect(revised.structured.ai_guidance.join(" ")).toContain("Rating: Moderate to Low");
      expect(h.canonical.snapshot().versions).toHaveLength(1);
      expect((await h.promote()).result.status).toBe("promoted");
      for (const selector of [{ atlasNumber: "F-1001" }, card]) {
        const inspected = await h.callDelivered({ action: "inspect_finding", ...selector });
        expect(inspected.structured.ok, inspected.text).toBe(true);
        expect(inspected.text).toContain("Current stored rating: Low.");
        expect(inspected.structured.ai_guidance.join(" ")).toContain("Current stored rating: Low.");
        expect(inspected.structured.ai_guidance.join(" ")).toContain("The owner decides ratings, not the AI.");
      }
      const after = (await loadAtlasFinding(pages, publication))!.finding;
      expect(after.claim).toBe(before.claim);
      expect(after.certainty).toBe("low");
      expect(h.canonical.snapshot().versions[1]!.content).toEqual({ ...original, certainty: "low" });
      expect(readerFindingDigest(after)).not.toBe(bound.findingDigest);
      expect(readerEvidenceDigest(after, text)).not.toBe(bound.evidenceDigest);
      expect(atlasReaderText(after)).toBeUndefined();
      const firstChanges = await loadAtlasChanges(pages);
      expect(firstChanges.entries).toContainEqual(expect.objectContaining({
        kind: "corrected", atlasNumber: "F-1001", at: h.clock().toISOString(), note: "Rating: Moderate to Low. " + note,
      }));
      expect(renderAtlasChanges(firstChanges)).toContain("Rating: Moderate to Low. " + note);

      h.later(1);
      const wording = original.wording + " A second trial is needed.";
      const combined = await h.callWire({ ...edit, version: 2, wording,
        note: "The owner corrected the wording and rating.", later_inputs: { ...correction, rating: "very_low" } });
      expect(combined.structured.outcome, combined.text).toBe("finding_queued");
      expect((await h.promote()).result.status).toBe("promoted");
      const last = (await loadAtlasFinding(pages, publication))!.finding;
      expect(last).toMatchObject({ claim: wording, certainty: "very_low" });
      const finalChanges = await loadAtlasChanges(pages);
      expect(finalChanges.entries).toContainEqual(expect.objectContaining({
        kind: "corrected", atlasNumber: "F-1001", at: h.clock().toISOString(),
        note: "Rating: Low to Very low. The owner corrected the wording and rating.",
      }));
      const changesHtml = renderAtlasChanges(finalChanges);
      expect(changesHtml).toContain("Rating: Moderate to Low. " + note);
      expect(changesHtml).toContain("Rating: Low to Very low. The owner corrected the wording and rating.");
      expect(atlasReaderText(last)).toBeUndefined();
    } finally {
      if (savedText === undefined) delete catalog[publication];
      else catalog[publication] = savedText;
    }

    // Use the actual old schemas, writer and reader, not an approximation of their accepted JSON.
    const archiveRoot = mkdtempSync(resolve(".w357-rollback-"));
    try {
      const archive = join(archiveRoot, "release.tar");
      execFileSync("git", ["archive", "--output", archive, "a16b947aefffa45e53c007514e781806f7de869b",
        "apps/research-mcp", "packages", "protocols", "tsconfig.base.json"]);
      execFileSync("tar", ["-xf", archive, "-C", archiveRoot]);
      const old: typeof import("../packages/evidence-repository/src/atlas-findings.js") =
        await import(/* @vite-ignore */ join(archiveRoot, "packages/evidence-repository/src/atlas-findings.ts"));
      const oldCanonical = new old.InMemoryAtlasCanonicalStore({ now: () => h.clock().toISOString() });
      const intents = (await h.review.inspectIntents(["F-1001"])).sort((a, b) => a.queuePosition - b.queuePosition);
      expect(intents.map(i => i.intentKind)).toEqual(["accept", "revise", "revise"]);
      for (const i of intents) {
        expect(i.status).toBe("COMPLETED");
        const stored = { intentId: i.intentId, intentKind: i.intentKind, publicNumber: i.publicNumber,
          payload: JSON.parse(JSON.stringify(i.payload)) as unknown, payloadSha256: i.payloadSha256, createdAt: i.createdAt };
        expect(old.prepareStoredAtlasIntent(stored).payload).toEqual(stored.payload);
        await oldCanonical.contributeAtlasFinding(stored);
      }
      const state = await oldCanonical.readAtlasState({ publicNumbers: ["F-1001"] });
      expect(state.findings[0]!.versions.map(v => v.content)).toEqual(
        h.canonical.snapshot().versions.map(v => v.content));
      expect(state.findings[0]!.versions.map(v => v.content.certainty)).toEqual(["moderate", "low", "very_low"]);
      expect(oldCanonical.snapshot().changes).toEqual(h.canonical.snapshot().changes);
      const oldPages: typeof import("../packages/evidence-repository/src/atlas-pages.js") =
        await import(/* @vite-ignore */ join(archiveRoot, "packages/evidence-repository/src/atlas-pages.ts"));
      const oldProjection: typeof import("../apps/research-mcp/src/atlas/page-data.js") =
        await import(/* @vite-ignore */ join(archiveRoot, "apps/research-mcp/src/atlas/page-data.ts"));
      const oldSource = new oldPages.InMemoryAtlasPageSource({ publications: h.publications!, canonical: oldCanonical });
      expect((await oldProjection.loadAtlasFinding(oldSource, publication))!.finding).toMatchObject({
        certainty: "very_low", claim: original.wording + " A second trial is needed.",
      });
    } finally {
      rmSync(archiveRoot, { recursive: true, force: true });
    }
  }, 30_000);

  it("corrects a rated lead only after a re-check establishes a checked finding", async () => {
    await stubProviders();
    const h = harness();
    const card = { ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, certainty: "moderate" }] };
    await h.save(card, ["none"]);
    const accept = async (id: string) => h.call({ action: "accept_finding", card: id, finding: 1,
      cardSha256: await inspected(h, id, 1), topicKey: "velmor-syndrome", numbers: id === "ARF-0042" ? [LOW_DOSE] : [] });
    expect((await accept("ARF-0042")).structured.outcome).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const inspect = () => h.callDelivered({ action: "inspect_finding", atlasNumber: "F-1001" });
    const correct = (version: number) => h.callWire({ action: "edit_finding", atlasNumber: "F-1001", version,
      note: "The owner corrected the rating.", later_inputs: { rating: "low", ratingDecidedByOwner: true } });
    const lead = await inspect();
    expect(lead.structured.atlas).toMatchObject({ entryKind: "lead", label: "lead", version: 1 });
    expect(lead.text).not.toContain("The owner decides ratings, not the AI.");
    expect((lead.structured.ai_guidance ?? []).join(" ")).not.toContain("later_inputs.rating");
    expect((await correct(1)).isError).toBe(true);
    expect(await h.review.inspectIntents(["F-1001"])).toHaveLength(1);

    await h.save(card, ["full_text_audit"]);
    const rechecked = await accept("ARF-0043");
    expect(rechecked.structured.outcome, rechecked.text).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const checked = await inspect();
    expect(checked.structured.atlas).toMatchObject({ entryKind: "lead", label: "checked", version: 2 });
    expect(checked.structured.ai_guidance.join(" ")).toContain("The owner decides ratings, not the AI.");
    expect(checked.text).toContain("Current stored rating: Moderate.");
    const corrected = await correct(2);
    expect(corrected.structured.outcome, corrected.text).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const after = await inspect();
    expect(after.structured.atlas).toMatchObject({ entryKind: "lead", label: "checked", version: 3 });
    expect(after.text).toContain("Current stored rating: Low.");
    expect(h.canonical.snapshot().versions.map(v => v.content.certainty)).toEqual(["moderate", "moderate", "low"]);
  });

  it("keeps the first of two concurrent rating corrections and records the second version conflict", async () => {
    await stubProviders();
    const h = harness();
    const card = { ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, certainty: "moderate" }] };
    await h.save(card);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    expect((await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-syndrome", numbers: [LOW_DOSE] })).structured.outcome).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const original = h.canonical.snapshot();

    // Both calls read the same empty revision queue before either can record; don't depend on scheduler timing.
    const read = h.review.inspectIntents.bind(h.review);
    let readers = 0;
    let release!: () => void;
    const bothRead = new Promise<void>(resolve => { release = resolve; });
    const spy = vi.spyOn(h.review, "inspectIntents").mockImplementation(async numbers => {
      const snapshot = await read(numbers);
      if (numbers?.includes("F-1001") && readers < 2) {
        if (++readers === 2) release();
        await bothRead;
      }
      return snapshot;
    });
    try {
      const correction = (rating: "low" | "very_low", note: string) => h.callWire({
        action: "edit_finding", atlasNumber: "F-1001", version: 1, note,
        later_inputs: { rating, ratingDecidedByOwner: true },
      });
      const replies = await Promise.all([
        correction("low", "The owner chose the first proposed rating."),
        correction("very_low", "The owner chose the other proposed rating."),
      ]);
      expect(readers).toBe(2);
      for (const reply of replies) expect(reply.structured.outcome, reply.text).toBe("finding_queued");
    } finally { spy.mockRestore(); }

    const queued = (await h.review.inspectIntents(["F-1001"]))
      .filter(intent => intent.intentKind === "revise").sort((a, b) => a.queuePosition - b.queuePosition);
    expect(queued.map(intent => intent.status)).toEqual(["PENDING", "PENDING"]);
    expect(new Set(queued.map(intent => intent.payloadSha256)).size).toBe(2);
    expect(h.canonical.snapshot()).toEqual(original);
    const [first, second] = queued;
    if (first?.payload?.kind !== "revise" || second?.payload?.kind !== "revise") throw new Error("Expected two revisions");
    const firstRun = await h.promote();
    expect(firstRun.result.status).toBe("promoted");
    const afterFirst = h.canonical.snapshot();
    expect(afterFirst.versions.map(v => v.content)).toEqual([
      original.versions[0]!.content, { ...original.versions[0]!.content, certainty: first.payload.content.certainty },
    ]);
    expect(afterFirst.changes.at(-1)).toMatchObject({ changeKind: "corrected", publicNote: first.payload.note });

    const secondRun = await h.promote();
    expect(secondRun.result.status).toBe("no_pending_promotion");
    expect(secondRun.failed).toEqual([expect.objectContaining({ intentId: second.intentId, failureCode: "ATLAS_VERSION_STALE" })]);
    expect(h.canonical.snapshot()).toEqual(afterFirst);
    const recorded = await h.review.inspectIntents(["F-1001"]);
    expect(recorded).toContainEqual(expect.objectContaining({ intentId: first.intentId, status: "COMPLETED", payload: first.payload }));
    expect(recorded).toContainEqual(expect.objectContaining({ intentId: second.intentId, status: "FAILED",
      failureCode: "ATLAS_VERSION_STALE", payload: second.payload, payloadSha256: second.payloadSha256 }));
    const afterBoth = await h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
    expect(afterBoth.structured.atlas).toMatchObject({ version: 2 });
    expect(afterBoth.text).toContain("Refused by the writer: revise (ATLAS_VERSION_STALE:");
  });
});

describe("the findings actions' calls", () => {
  it("keeps earlier search-only decisions readable through inspection, lists, removal and forgetting", async () => {
    const config = { connectionString: "postgres://review@127.0.0.1/synthetic" };
    const intents = new PostgresAtlasReviewStore(config);
    const publications = new PostgresAtlasPublicationStore(config);
    const h = harness({ publications });
    const at = "2026-11-04T09:00:00.000Z";
    const claim = "The exact PubMed model-name search returned zero records.";
    const searches = [{ database: "pubmed", query: "synthetic model" }];
    const old = { ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, claim, answer_quote: claim, sources: [],
      tags: ["documented_absence"], kind: "nothing_found", direction: "descriptive", numbers: [], searches }] };
    const basis = ["bounded_absence"];
    const payload = {
      schema: "askrigor.atlas-finding-intent.v1", kind: "accept", entryKind: "finding", leadOrigin: null,
      editedAtAcceptance: false, topic: { key: "model-name", label: "Model name" }, question: old.question,
      content: { wording: claim, appliesTo: "Adults", certainty: "low", usualAnswer: "Unknown.",
        whyNotUsual: "Reports a search.", whatWouldChangeIt: "A new trial.", whoElse: null, whatItChanges: null,
        tags: ["documented_absence"], verifiedBases: basis, numbers: [], kind: "nothing_found", subject: "Model",
        subjectType: "product", direction: "descriptive", searchScope: searches },
      sources: [], wordingKeys: { card: sha256(claim), accepted: sha256(claim) }, researchCheckedOn: "2026-11-04",
      madeWith: { askrigorVersion: "0.1.0", build: "unknown", protocols: PROTOCOLS, depth: "deep", status: "ready" },
    };
    const row = { intent_id: deterministicUuid("old-search"), queue_position: 1, intent_kind: "accept",
      public_number: "F-1001", payload_json: payload, payload_sha256: sha256(stableJson(payload)), owner_reason: null,
      status: "COMPLETED", created_at: at, completed_at: at, receipt_json: null, receipt_sha256: null,
      failure_code: null, failed_at: null, retry_of_intent_id: null, texts_erased_at: null };
    const published = { schema: "askrigor.atlas-publication.v1", topic: payload.topic, claim, certainty: "low",
      applies_to: "Adults", kind: "nothing_found", subject: "Model", subject_type: "product", direction: "descriptive",
      numbers: [], searches, sources: [], why_not_usual: payload.content.whyNotUsual,
      what_would_change_it: payload.content.whatWouldChangeIt, verified_bases: basis,
      saved_on: "2026-11-04", askrigor_version: "0.1.0" };
    const page = { publication_number: "P-1001", card_number: 42, card_sha256: sha256("old-card"), finding_number: 1,
      published_json: published, state: "accepted", atlas_number: row.public_number, held_because: null,
      withdrawn_because: null, owner_reason: null, published_at: at, state_changed_at: at,
      card_forgotten_at: null, texts_erased_at: null };
    // Exercise both PostgreSQL decoders. Only their database responses are synthetic.
    Object.assign(intents, { pool: { query: async () => ({ rows: [row] }) } });
    const query = vi.fn(async (sql: string) => ({ rows: /inspect_atlas_(kept|challenge)/u.test(sql) ? [] : [page] }));
    Object.assign(publications, { pool: { query } });
    expect(() => prepareAtlasFindingIntent(payload)).toThrow();
    expect(atlasPublishedFindingSchema.safeParse(published).success).toBe(false);
    const [stored] = await intents.inspectIntents(null);
    expect(stored!.payload).toEqual(payload);
    await h.canonical.contributeAtlasFinding(stored!);
    vi.spyOn(h.review, "inspectIntents").mockImplementation(numbers => intents.inspectIntents(numbers));
    await h.save(old, basis);
    const inspected = await h.call({ action: "inspect_finding", atlasNumber: row.public_number });
    expect(inspected.text).toContain("accepted under the earlier search rule");
    expect(inspected.structured.atlas.earlierSearchRule).toBe(true);
    expect((await publications.inspect({ limit: 10 }))[0]?.published).toEqual(published);
    const list = await h.call({ action: "list_publications" });
    expect(list.isError, list.text).toBe(false);
    const placements = await h.call({ action: "list_unplaced" });
    expect(placements.structured.placements.unplaced, placements.text).toMatchObject([{ publication: "P-1001", claim }]);
    const forgotten = await h.call({ action: "forget_card", card: "ARF-0042" });
    expect(forgotten.isError, forgotten.text).toBe(false);
    expect(query.mock.calls.some(([sql]) => sql.includes("withdraw_atlas_publications"))).toBe(true);
    expect(await publications.withdraw({ reason: "owner_unpublished", publicationNumbers: ["P-1001"],
      ownerReason: "Synthetic removal", withdrawnAt: at })).toMatchObject([{ published }]);
    expect(await publications.eraseTexts(row.public_number, at)).toMatchObject([{ published }]);
    expect(basis).toEqual(["bounded_absence"]);
    row.payload_sha256 = sha256("wrong");
    await expect(intents.inspectIntents(null)).rejects.toThrow("ATLAS_INTENT_PAYLOAD_SHA256_MISMATCH");
  });

  it("explains missing zero-record proof for an earlier source-free search at inspection and acceptance", async () => {
    const h = harness();
    const claim = "The exact model-name search returned zero records.";
    await h.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, claim, answer_quote: claim, sources: [],
      tags: ["documented_absence"], kind: "nothing_found", direction: "descriptive", numbers: [],
      searches: [{ database: "pubmed", query: "synthetic model" }],
    }] }, ["bounded_absence"]);
    const target = { card: "ARF-0042", finding: 1 };
    const inspect = await h.call({ action: "inspect_finding", ...target });
    const accept = await h.call({ action: "accept_finding", ...target, cardSha256: inspect.structured.card.cardSha256 });
    for (const reply of [inspect, accept]) {
      expect(reply.structured.checks, reply.text).toMatchObject({ wouldBecome: "zero_record_proof_missing",
        problems: [{ code: "zero_record_proof_missing" }] });
      expect(reply.text).toContain("proof that all declared searches returned zero records");
      expect(reply.text).not.toContain("community evidence");
    }
    expect(await h.review.inspectIntents(null)).toEqual([]);
  });

  it("accepts and promotes a source-free verified search without inventing a study", async () => {
    await stubProviders();
    const h = harness();
    const searches = [{ database: "pubmed", query: '"invented model Y"[Title/Abstract]' }];
    await h.save({ ...DOI_CARD, question: "Is the invented device model Y indexed in PubMed?", findings: [{
      ...DOI_CARD.findings[0]!, claim: "The exact PubMed model-name search returned zero records.",
      answer_quote: "The exact PubMed model-name search returned zero records.", sources: [],
      tags: ["documented_absence"], kind: "nothing_found", direction: "descriptive", numbers: [], searches,
    }] }, ["bounded_absence.zero_record_search"]);
    const check = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 1 });
    expect(check.structured, check.text).toMatchObject({ checks: { community: "none", wouldBecome: "checked", problems: [] } });
    expect(check.text).toContain("with 1 search that found nothing");
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256: check.structured.card.cardSha256 });
    expect(accepted.structured, accepted.text).toMatchObject({ outcome: "finding_queued", atlas: { entryKind: "finding" } });
    expect(accepted.text).toContain("with 1 search that found nothing");
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect(intent!.payload).toMatchObject({ sources: [], content: { verifiedBases: ["bounded_absence", "zero_record_search"], searchScope: searches } });
    expect((await h.promote()).result.status).toBe("promoted");
    const refused = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      kind: "effect", direction: "benefit", correction: false });
    expect(refused.structured.outcome).toBe("checks_not_passed");
    expect(refused.text).toContain("withdraw");
    expect(await h.review.inspectIntents(["F-1001"])).toHaveLength(1);
    const revised = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      subject: "invented model Y", correction: false });
    expect(revised.text).toContain("with 1 search that found nothing");
  });

  it("takes the phone flow's short calls: inspect, then accept with the hash, the card giving the topic, numbers and fields", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD);
    const inspect = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 1 });
    expect(inspect.structured).toMatchObject({
      ok: true,
      outcome: "finding_inspected",
      card: { card: "ARF-0042", state: "open", saves: 1, topic: { key: "velmor-syndrome", label: "Velmor syndrome" },
        items: [{ item: "finding", number: 1, wouldBecome: "checked", bases: ["full_text_audit"], save: "card",
          decision: null, kind: "effect", subject: "zentarine", subjectType: "supplement", direction: "no_effect",
          numbers: 1, searches: [] }] },
      checks: { item: "ARF-0042 finding 1", wouldBecome: "checked", community: "none", sourceStatus: "passed",
        sources: [{ source: "10.0000/synthetic-velmor-c", outcome: "checked", provider: "crossref", retraction: "none_found" }],
        numbers: [], privacy: [], problems: [], needsConfirmation: [] },
    });
    const cardSha256 = inspect.structured.card.cardSha256;
    expect(inspect.text).toContain(`cardSha256 ${cardSha256}`);
    expect(inspect.text).toContain("\nDeclared: of kind effect, direction no_effect, about zentarine (supplement); " +
      "numbers: 1 two-group figure.\n");
    expect(inspect.text).toContain("Next: accept_finding needs this cardSha256; it takes the card's topic (Velmor " +
      "syndrome) and its numbers block, kind, subject, subject type and direction unless you send others.");
    // Atlas phase 3: the card's topic, numbers block, kind, subject, subject type and direction, by default.
    const accept = await h.call({ action: "accept_finding", card: "arf-0042", finding: 1, cardSha256 });
    expect(accept.isError).toBe(false);
    expect(accept.text).toBe("Accepted ARF-0042 finding 1 as F-1001, a checked finding, of kind effect, direction " +
      "no_effect, about zentarine (supplement), filed under Velmor syndrome (new topic), the card's topic. The Atlas " +
      "writer stores it within about 5 minutes; nothing is public until the Atlas pages exist.");
    expect(accept.structured).toMatchObject({
      ok: true, outcome: "finding_queued",
      atlas: { atlasNumber: "F-1001", entryKind: "finding", labelAfter: "checked",
        topic: { key: "velmor-syndrome", label: "Velmor syndrome", isNew: true },
        kind: "effect", subject: "zentarine", subjectType: "supplement", direction: "no_effect",
        intent: { kind: "accept", status: "PENDING", failureCode: null } },
    });
    // The intent holds no card reference, hash or quote: the card binding lives on the decision row only.
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect(intent!.payload).toMatchObject({ topic: { key: "velmor-syndrome", label: "Velmor syndrome" },
      content: { kind: "effect", subject: "zentarine", subjectType: "supplement", direction: "no_effect",
        numbers: [LOW_DOSE] } });
    expect(intent!.payload).not.toHaveProperty("content.searchScope");
    expect(JSON.stringify(intent!.payload)).not.toMatch(/ARF-|answer_quote|cardSha256/u);
    expect(JSON.stringify(intent!.payload)).not.toContain(cardSha256);
    expect(await h.review.inspectCards([42])).toMatchObject([{ decision: "accepted", publicNumber: "F-1001", cardSha256 }]);
    // GitHub shows the decision, and the card, every finding decided, is closed as reviewed.
    expect(h.github.comments.get(42)!.at(-1)!.body).toContain("Finding 1: accepted as F-1001, checked, 4 Nov 2026.");
    expect(h.github.issue(42)).toMatchObject({ state: "closed", state_reason: "completed" });
    // The same accept again records nothing new; the queued finding's status names its fields.
    const again = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256 });
    expect(again.structured.outcome).toBe("finding_queued");
    expect(again.structured.atlas).toMatchObject({ version: null, ...LOW_DOSE_FIELDS });
    expect(again.text).toMatch(/^ARF-0042 finding 1 was already accepted as F-1001, a checked finding, on 4 Nov 2026; nothing new was recorded\./u);
    expect(await h.review.inspectIntents(null)).toHaveLength(1);
  });

  // Owner answer 252a: the card names each figure's source and the research behind it; the Atlas's figure is the figure.
  it("accepts a finding whose card names its figures' sources and the research behind it, taking each figure alone", async () => {
    await stubProviders();
    const h = harness();
    const source = "10.0000/synthetic-velmor-c";
    await h.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, numbers: [{ ...LOW_DOSE, source }],
      backing: [{ source, sentence: "Tremor scores halved in 20 of 100 people on the invented low dose.",
        against: "The invented trial was small." }] }] }, ["full_text_audit"], [],
    { rd: ["1.1:full_text_audited:-"], bl: ["1.1:fu:full_text"] });
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256 });
    expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect((intent!.payload as { content: { numbers: unknown[] } }).content.numbers).toEqual([LOW_DOSE]);
    expect((await h.promote()).result.status).toBe("promoted");
  });

  // Owner answers 254a and 255a: the version keeps the research behind the finding, and a finding resting on its forum
  // signal alone, the threads AskRigor's reader read, is accepted as a finding, not a lead, with no study source.
  it("keeps the research behind a finding with its version, and accepts a forum-only finding as a finding", async () => {
    await stubProviders();
    const h = harness();
    const source = "10.0000/synthetic-velmor-c";
    const sentence = "Tremor scores halved in 20 of 100 people on the invented low dose.";
    await h.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, numbers: [{ ...LOW_DOSE, source }],
      backing: [{ source, sentence, against: "The invented trial was small." }] }] }, ["full_text_audit"], [],
    { rd: ["1.1:full_text_audited:consistent"], bl: ["1.1:fu:full_text"] });
    const quoted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256: await inspected(h, "ARF-0042", 1) });
    expect(quoted.structured.outcome, quoted.text).toBe("finding_queued");
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect((intent!.payload as { content: { research: unknown } }).content.research).toEqual({
      backing: [{ source, sentence, text: "full_text", against: "The invented trial was small." }],
      source_reading: [{ source, read: "full_text_audited", figures: "consistent" }],
      figure_sources: [source],
    });
    expect((await h.promote()).result.status).toBe("promoted");
    expect(h.canonical.snapshot().versions.map(({ content }) => content.research?.figure_sources)).toEqual([[source]]);

    const forum = { threads: ["https://www.reddit.com/r/InventedVelmor/comments/xyz789/a_title/"],
      people: { better: 4, no_change: 1, worse: 0, mixed: 0 }, report_quality: { detailed: 2, measured: 1, bare: 2 },
      mechanism: "It may calm the invented pathway.", studies: "support_not_located" };
    await h.save({ ...DOI_CARD, question: "Do people with Velmor syndrome report less tremor on a warm bath?",
      findings: [{ ...DOI_CARD.findings[0]!, claim: "People with Velmor syndrome on invented forums report less tremor " +
        "after a warm bath.", answer_quote: "People on invented forums report less tremor after a warm bath.", sources: [],
      tags: [], kind: "overlooked_option", subject: "warm bath", subject_type: "practice", direction: "benefit", numbers: [],
      forum_signal: forum }] }, ["forum_read"], [], { ft: ["1.1:inventedvelmor"] });
    const check = await h.call({ action: "inspect_finding", card: "ARF-0043", finding: 1 });
    expect(check.structured, check.text).toMatchObject({ checks: { community: "forum_only", wouldBecome: "checked" } });
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1,
      cardSha256: check.structured.card.cardSha256 });
    expect(accepted.structured, accepted.text).toMatchObject({ outcome: "finding_queued",
      atlas: { atlasNumber: "F-1002", entryKind: "finding", labelAfter: "checked" } });
    const [forumIntent] = await h.review.inspectIntents(["F-1002"]);
    expect(forumIntent!.payload).toMatchObject({ entryKind: "finding", sources: [],
      content: { verifiedBases: ["forum_read"], research: { forum_signal: { communities: ["r/inventedvelmor"],
        threads_read: 1, threads: [], people: forum.people, studies: "support_not_located" } } } });
    expect((await h.promote()).result.status).toBe("promoted");
  });

  // Owner answer 311a (15 Nov 2026): a card from a check whose AI readings the calling app made says so in its stamp,
  // from the receipt's signed claim. The version an accept stores keeps it with the research behind the finding, alone
  // when the finding carries none, and a revision keeps it, so the accepted finding's page can say who did what.
  it("keeps with the version that the calling app made the final check's AI readings", async () => {
    await stubProviders();
    const h = harness();
    const source = "10.0000/synthetic-velmor-c";
    const sentence = "Tremor scores halved in 20 of 100 people on the invented low dose.";
    await h.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, numbers: [{ ...LOW_DOSE, source }],
      backing: [{ source, sentence, against: "The invented trial was small." }] }] }, ["full_text_audit"], [],
    { rd: ["1.1:full_text_audited:consistent"], bl: ["1.1:fu:full_text"], ar: "caller" });
    // The owner sees it before deciding.
    const shown = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 1 });
    expect(shown.text).toContain("\nAI readings: the app that ran this research made the final check's AI readings; " +
      "AskRigor's server checked the sources. The finding's page will say so.\n");
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256: await inspected(h, "ARF-0042", 1) });
    expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect((intent!.payload as { content: { research: unknown } }).content.research).toEqual({
      backing: [{ source, sentence, text: "full_text", against: "The invented trial was small." }],
      source_reading: [{ source, read: "full_text_audited", figures: "consistent" }],
      figure_sources: [source],
      ai_readings: "caller",
    });
    expect((await h.promote()).result.status).toBe("promoted");
    expect(h.canonical.snapshot().versions.map(({ content }) => content.research?.ai_readings)).toEqual(["caller"]);
    // A revision keeps it.
    const revised = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      appliesTo: "Adults with Velmor syndrome, in one small invented trial", note: "Said the trial was small." });
    expect(revised.structured.outcome, revised.text).toBe("finding_queued");
    const revision = (await h.review.inspectIntents(["F-1001"])).find(({ intentKind }) => intentKind === "revise");
    expect((revision!.payload as { content: { research: AtlasResearch } }).content.research.ai_readings).toBe("caller");
    // A card with none of the research behind it: the version's research holds the mark alone. The same card from a
    // check AskRigor's server read keeps no research at all.
    await h.save({ ...DOI_CARD, question: "Does a second invented dose of Velmor medicine ease tremor?" },
      ["full_text_audit"], [], { ar: "caller" });
    const bare = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1,
      cardSha256: await inspected(h, "ARF-0043", 1) });
    expect(bare.structured.outcome, bare.text).toBe("finding_queued");
    const [bareIntent] = await h.review.inspectIntents(["F-1002"]);
    expect((bareIntent!.payload as { content: { research: unknown } }).content.research).toEqual({ ai_readings: "caller" });
    await h.save({ ...DOI_CARD, question: "Does a third invented dose of Velmor medicine ease tremor?" });
    const plain = await h.call({ action: "accept_finding", card: "ARF-0044", finding: 1,
      cardSha256: await inspected(h, "ARF-0044", 1) });
    expect(plain.structured.outcome, plain.text).toBe("finding_queued");
    const [plainIntent] = await h.review.inspectIntents(["F-1003"]);
    expect((plainIntent!.payload as { content: object }).content).not.toHaveProperty("research");
    expect((await h.call({ action: "inspect_finding", card: "ARF-0044", finding: 1 })).text).not.toContain("AI readings:");
  });

  // The review of 5 November, finding 4: the research a version keeps holds only the sources the owner accepts, so a
  // source dropped at acceptance (a retracted one, say) or at a revision never shows with the finding.
  it("keeps only the accepted sources' research, at acceptance and at a revision", async () => {
    await stubProviders();
    const h = harness();
    const kept = "10.0000/synthetic-velmor-c";
    const other = "10.0000/synthetic-velmor-a";
    const dropped = "10.0000/synthetic-retracted";
    const line = (source: string, sentence: string) => ({ source, sentence, against: "The invented trial was small." });
    await h.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, sources: [kept, other, dropped],
      numbers: [{ ...LOW_DOSE, source: dropped }],
      backing: [line(kept, "Tremor scores halved in 20 of 100 people on the invented low dose."),
        line(other, "Tremor scores fell in a second invented trial of the low dose."),
        line(dropped, "Tremor scores fell by half in the retracted invented trial.")] }] }, ["full_text_audit"], [],
    { rd: ["1.1:full_text_audited:-", "1.2:abstract_only:-", "1.3:full_text_audited:-"],
      bl: ["1.1:fu:full_text", "1.2:fu:abstract", "1.3:fu:full_text"] });
    const edited = await h.call({ action: "edit_finding", card: "ARF-0042", finding: 1,
      cardSha256: await inspected(h, "ARF-0042", 1), topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome",
      numbers: [LOW_DOSE], sources: [kept, other] });
    expect(edited.structured.outcome, edited.text).toBe("finding_queued");
    expect(await h.review.inspectCards([42])).toMatchObject([{ reviewerRole: "primary" }]);
    const [accepted] = await h.review.inspectIntents(["F-1001"]);
    const research = (accepted!.payload as { content: { research: AtlasResearch } }).content.research;
    expect(research.backing!.map(({ source }) => source)).toEqual([kept, other]);
    expect(research.source_reading).toEqual([{ source: kept, read: "full_text_audited" }, { source: other, read: "abstract_only" }]);
    // The figure came from the dropped study, so it names no source.
    expect(research).not.toHaveProperty("figure_sources");
    expect(JSON.stringify(accepted!.payload)).not.toContain("retracted invented trial");
    expect((await h.promote()).result.status).toBe("promoted");
    // A revision that keeps one source leaves the other's research out of the new version.
    const revised = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, sources: [kept],
      note: "Kept the trial AskRigor read in full." });
    expect(revised.structured.outcome, revised.text).toBe("finding_queued");
    const revision = (await h.review.inspectIntents(["F-1001"])).find(({ intentKind }) => intentKind === "revise");
    expect((revision!.payload as { content: { research: AtlasResearch } }).content.research).toEqual({
      backing: [{ ...line(kept, "Tremor scores halved in 20 of 100 people on the invented low dose."), text: "full_text" }],
      source_reading: [{ source: kept, read: "full_text_audited" }],
    });
  });

  it("refuses a call without cardSha256, a topicLabel without its key, and any field its action does not take", async () => {
    const h = harness();
    const base = { action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256: "a".repeat(64),
      topicKey: "velmor-syndrome", numbers: [] };
    const { cardSha256: _left, ...without } = base;
    const reply = await h.call(without);
    expect(reply.structured).toMatchObject({ ok: false, error: { code: "invalid_request" } });
    expect(reply.text).toContain("cardSha256: accept_finding needs cardSha256");
    // Atlas phase 3: the topic and the numbers may come from the card, so the call may leave them out; a label alone
    // names no topic.
    const { topicKey: _key, numbers: _numbers, ...short } = base;
    expect(researchContributionReviewInputSchema.safeParse(short).success).toBe(true);
    const label = await h.call({ ...short, topicLabel: "Velmor syndrome" });
    expect(label.text).toContain("topicLabel: topicLabel goes with topicKey");
    for (const input of [
      { action: "withdraw_finding", atlasNumber: "F-1001", version: 1, note: "Wrong.", kind: "effect" },
      { action: "reject_finding", card: "ARF-0042", finding: 1, reason: "No.", direction: "harm" },
      { action: "link_findings", atlasNumber: "F-1001", relation: "same_as", to: "F-1002", rationale: "x",
        subject: "zentarine" },
      { ...base, kind: "anecdote" },
      { ...base, subjectType: "person" },
      { ...base, direction: "unclear" },
      { ...base, subject: "x".repeat(121) },
      { action: "list_findings", card: "ARF-0042" },
      { action: "inspect_finding", card: "ARF-0042", atlasNumber: "F-1001" },
      { action: "inspect_finding" },
      { ...base, lead: 1 },
      { ...base, wording: "Edited." },
      { ...base, action: "edit_finding" },
      { action: "edit_finding", atlasNumber: "F-1001", version: 1, wording: "A fix." },
      { action: "reject_finding", card: "ARF-0042", finding: 1 },
      { action: "withdraw_finding", atlasNumber: "F-1001", note: "Wrong." },
      { action: "link_findings", atlasNumber: "F-1001", relation: "contradicts", to: "F-1002" },
      { action: "link_findings", atlasNumber: "F-1001", relation: "same_as", to: "F-1002", rationale: "x", note: "y" },
      { action: "inspect", card: "ARF-0042" },
      { ...base, proposalId: "11111111-1111-4111-8111-111111111111" },
      { ...base, card: "F-1001" },
      { ...base, finding: 6 },
    ]) {
      expect((await h.call(input)).structured.error?.code, JSON.stringify(input)).toBe("invalid_request");
    }
    // The request schema publishes every field flat, for ChatGPT's app.
    expect(researchContributionReviewInputSchema.safeParse({ action: "edit_finding", atlasNumber: "f-1001", version: 2,
      wording: "A fix.", correction: false }).success).toBe(true);
  });

  it("authorizes the owner before any findings action reads or writes anything", async () => {
    const h = harness();
    const fetchSpy = vi.fn(async () => new Response("never", { status: 500 }));
    vi.stubGlobal("fetch", fetchSpy);
    const calls: Array<Record<string, unknown>> = [
      { action: "list_findings" },
      { action: "inspect_finding", card: "ARF-0042", finding: 1 },
      { action: "inspect_finding", atlasNumber: "F-1001" },
      { action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256: "a".repeat(64), topicKey: "x", numbers: [] },
      { action: "edit_finding", atlasNumber: "F-1001", version: 1, wording: "A fix.", note: "Corrected." },
      { action: "reject_finding", card: "ARF-0042", lead: 1, reason: "Not general." },
      { action: "withdraw_finding", atlasNumber: "F-1001", version: 1, note: "Wrong." },
      { action: "link_findings", atlasNumber: "F-1001", relation: "same_as", to: "F-1002", rationale: "Same." },
      { action: "edit_finding", atlasNumber: "F-1001", version: 2, eraseWording: true },
      { action: "forget_card", card: "ARF-0042" },
    ];
    for (const input of calls) {
      expect((await h.call(input, {})).structured.error?.code).toBe("authorization_required");
      expect((await h.call(input, owner("auth0|someone-else"))).structured.error?.code).toBe("owner_reviewer_required");
      expect((await h.call(input, owner(OWNER, ["research:use"]))).structured.error?.code).toBe("insufficient_scope");
    }
    expect(h.github.writes).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("admits an explicitly configured findings reviewer without granting unrelated owner actions", async () => {
    const additional = "auth0|synthetic-findings-reviewer";
    const h = harness({ additionalReviewer: additional });
    expect((await h.call({ action: "list_findings" }, owner(additional))).isError).toBe(false);
    expect((await h.call({ action: "list_findings" }, owner(additional, ["research:use"]))).structured.error?.code)
      .toBe("insufficient_scope");
    expect((await h.call({ action: "list_findings" }, owner("auth0|unlisted"))).structured.error?.code)
      .toBe("owner_reviewer_required");
    for (const input of [
      { action: "list_shared_answers" },
      { action: "inspect" },
      { action: "forget_card", card: "ARF-0042" },
      { action: "edit_finding", atlasNumber: "F-1001", version: 2, eraseWording: true },
      { action: "publish_cards" },
    ]) {
      expect((await h.call(input, owner(additional))).structured.error?.code).toBe("owner_reviewer_required");
    }
    expect((await h.call({ action: "list_findings" }, owner())).isError).toBe(false);
    expect(h.github.writes).toEqual([]);
  });

  it("lets the additional reviewer make a real hash-bound acceptance, not merely read the queue", async () => {
    await stubProviders();
    const additional = "auth0|synthetic-findings-reviewer";
    const h = harness({ additionalReviewer: additional });
    await h.save(DOI_CARD);
    const shown = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 1 }, owner(additional));
    expect(shown.structured.outcome).toBe("finding_inspected");
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256: shown.structured.card.cardSha256 }, owner(additional));
    expect(accepted.structured).toMatchObject({
      ok: true, outcome: "finding_queued", atlas: { labelAfter: "checked" },
    });
    expect((await h.promote()).result.status).toBe("promoted");
    expect(await h.review.inspectCards([42])).toMatchObject([{ decision: "accepted", reviewerRole: "findings_only" }]);
    for (const focus of [{}, { finding: 1 }]) {
      const inspected = await h.call({ action: "inspect_finding", card: "ARF-0042", ...focus });
      expect(inspected.text).toContain("by the findings-only reviewer login");
    }
    expect(JSON.stringify(await h.review.inspectIntents(null))).not.toContain("findings_only");
    expect(JSON.stringify(h.github.comments.get(42))).not.toContain("findings_only");
    expect(researchContributionReviewInputSchema.safeParse({ action: "accept_finding", card: "ARF-0042",
      finding: 1, cardSha256: shown.structured.card.cardSha256, reviewerRole: "primary" }).success).toBe(false);
  });

  it("W74 reports an uncertain Atlas write and inspects the actual decision before any repeat", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD);
    const decide = h.review.decide.bind(h.review);
    const spy = vi.spyOn(h.review, "decide").mockImplementationOnce(async (request) => {
      await decide(request);
      throw new Error("synthetic response lost after write");
    });
    const result = await h.call({ action: "reject_finding", card: "ARF-0042", finding: 1, reason: "Synthetic rejection." });
    console.log("W74 Atlas uncertain bytes", Buffer.byteLength(JSON.stringify(result)));
    expect(result.structured.error.code).toBe("review_service_unavailable");
    expect(result.text).toContain("unknown whether a change was recorded");
    expect(result.text).toContain("inspect_finding");
    expect(result.text).not.toContain("nothing was recorded");
    const next = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 1 });
    expect(next.structured.ok).toBe(true);
    expect(JSON.stringify(next)).toContain("rejected");
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["ECONNREFUSED", "The Atlas review database could not be reached."],
    ["ETIMEDOUT", "The Atlas review timed out."],
    ["XX000", "The Atlas review hit an unexpected fault."],
  ])("describes unexpected review faults without leaking error text (%s)", async (code, words) => {
    const h = harness();
    const secret = "synthetic raw diagnostic text";
    vi.spyOn(h.canonical, "readAtlasState").mockRejectedValueOnce(Object.assign(new Error(secret), {code}));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
      expect(result.structured.error.code).toBe("review_service_unavailable");
      expect(result.text).toContain(words);
      expect(result.text).toContain("error log");
      expect(result.text).not.toContain(secret);
      expect(log).toHaveBeenCalled();
      expect(JSON.stringify(log.mock.calls)).not.toContain(secret);
    } finally { log.mockRestore(); }
  });

  it.each([
    ["timeout exceeded when trying to connect", "The Atlas review timed out."],
    ["Connection terminated due to connection timeout", "The Atlas review timed out."],
    ["timeout expired", "The Atlas review timed out."],
    ["Query read timeout", "The Atlas review timed out."],
    ["Connection terminated unexpectedly", "The Atlas review database could not be reached."],
    ["Connection terminated", "The Atlas review database could not be reached."],
    ["Client has encountered a connection error and is not queryable", "The Atlas review database could not be reached."],
    ["Synthetic text says Query read timeout", "The Atlas review hit an unexpected fault."],
    ["Connection terminated unexpectedly in synthetic text", "The Atlas review hit an unexpected fault."],
  ])("classifies only the exact code-free pg error message (%s)", async (message, words) => {
    const h = harness();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      vi.spyOn(h.canonical, "readAtlasState").mockRejectedValueOnce(new Error(message));
      const result = await h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
      expect(result.text).toContain(words);
      expect(result.text).not.toContain(message);
      expect(JSON.stringify(log.mock.calls)).not.toContain(message);
    } finally { log.mockRestore(); }
  });

  it("classifies real pg pool checkout timeout and refused loopback connection", async () => {
    // Exercise pg-pool itself with a held client. No PostgreSQL server or external connection is needed.
    class LocalClient extends EventEmitter {
      _queryable = true;
      connect(ready: () => void) { ready(); }
      end(done: () => void) { done(); }
    }
    const heldPool = new Pool({ max: 1, connectionTimeoutMillis: 50, Client: LocalClient as unknown as typeof Client });
    const held = await heldPool.connect();
    const h = harness();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const timeout = await heldPool.connect().catch((error: unknown) => error);
      expect(timeout).toBeInstanceOf(Error);
      expect(timeout).toMatchObject({ message: "timeout exceeded when trying to connect" });
      expect(timeout).not.toHaveProperty("code");
      vi.spyOn(h.canonical, "readAtlasState").mockRejectedValueOnce(timeout);
      expect((await h.call({ action: "inspect_finding", atlasNumber: "F-1001" })).text).toContain("The Atlas review timed out.");

      // Reserve an ephemeral port and close it before the real pg client tries to connect.
      const server = createServer();
      await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
      const address = server.address();
      if (address === null || typeof address === "string") throw new Error("Expected loopback TCP address");
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      const refusedPool = new Pool({ host: "127.0.0.1", port: address.port, user: "synthetic", password: "synthetic",
        database: "synthetic", ssl: false, connectionTimeoutMillis: 1000 });
      try {
        const refused = await refusedPool.connect().catch((error: unknown) => error);
        expect(refused).toMatchObject({ code: "ECONNREFUSED" });
        vi.spyOn(h.canonical, "readAtlasState").mockRejectedValueOnce(refused);
        expect((await h.call({ action: "inspect_finding", atlasNumber: "F-1001" })).text).toContain("The Atlas review database could not be reached.");
      } finally { await refusedPool.end(); }
    } finally {
      held.release();
      await heldPool.end();
      log.mockRestore();
    }
  });

  it("logs real code positions and bounded diagnostic names, never multiline error or cause messages", async () => {
    const h = harness();
    const fakeFrame = "    at syntheticSecret (/synthetic-secret.ts:123:4)";
    const cause = Object.assign(new Error("synthetic cause\n" + fakeFrame, { cause: new Error("synthetic deeper cause") }), { code: "CAUSE_TEST" });
    const error = Object.assign(new Error("synthetic private sentence\n" + fakeFrame + "\nsynthetic tail", { cause }), {
      name: "synthetic private class sentence", code: "synthetic private code sentence",
    });
    expect(error.stack).toContain(fakeFrame);
    vi.spyOn(h.canonical, "readAtlasState").mockRejectedValueOnce(error);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
      expect(result.text).toContain("error log");
      const diagnostic = log.mock.calls.find(c => c[0] === "Atlas review error:")?.[3];
      expect(diagnostic).toMatchObject({
        name: "other", code: "other",
        positions: expect.arrayContaining([expect.objectContaining({
          file: expect.stringContaining("atlas-review-tool.test.ts"), line: expect.any(Number),
        })]),
        cause: { name: "Error", code: "CAUSE_TEST", positions: expect.arrayContaining([
          expect.objectContaining({ file: expect.stringContaining("atlas-review-tool.test.ts"), line: expect.any(Number) }),
        ]) },
      });
      expect(diagnostic.positions.length).toBeLessThanOrEqual(5);
      expect(diagnostic.cause.positions.length).toBeLessThanOrEqual(5);
      expect(diagnostic.cause).not.toHaveProperty("cause");
      const logged = JSON.stringify(log.mock.calls);
      for (const text of ["synthetic private", "synthetic cause", "synthetic tail", "syntheticSecret", "synthetic-secret.ts", "synthetic deeper"]) {
        expect(logged).not.toContain(text);
        expect(result.text).not.toContain(text);
      }
      error.stack = "unexpected stack prefix\n" + fakeFrame;
      vi.spyOn(h.canonical, "readAtlasState").mockRejectedValueOnce(error);
      await h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
      expect(log.mock.calls.filter(c => c[0] === "Atlas review error:").at(-1)?.[3]).toMatchObject({ positions: [] });
    } finally { log.mockRestore(); }
  });

  it("answers atlas_review_closed while the switch is off, and review_service_unavailable when not configured", async () => {
    const closed = harness({ enabled: false });
    const unconfigured = harness({ configured: false });
    for (const input of [
      { action: "list_findings" },
      { action: "inspect_finding", atlasNumber: "F-1001" },
      { action: "reject_finding", card: "ARF-0042", finding: 1, reason: "Not general." },
      { action: "forget_card", card: "ARF-0042" },
    ]) {
      expect((await closed.call(input)).structured).toMatchObject({ ok: false, error: { code: "atlas_review_closed" } });
      expect((await unconfigured.call(input)).structured.error?.code).toBe("review_service_unavailable");
    }
    // The proposal actions are unaffected by the switch: with no proposal service they answer as before.
    expect((await closed.call({ action: "inspect" })).structured.error?.code).toBe("review_service_unavailable");
    expect(closed.github.writes).toEqual([]);
  });

  it("takes eraseWording and forget_card by their own rules (decision 7), recording nothing for a refused call", async () => {
    await stubProviders();
    const h = harness();
    await acceptedLowDose(h);
    // An erasure alone takes no note or correction; forget_card takes the card and confirm only, never a reason.
    for (const input of [
      { action: "edit_finding", atlasNumber: "F-1001", version: 1, eraseWording: true, note: "Made general." },
      { action: "edit_finding", atlasNumber: "F-1001", version: 1, eraseWording: true, correction: false },
      { action: "edit_finding", atlasNumber: "F-1001", version: 1, eraseWording: false },
      { action: "forget_card" },
      { action: "forget_card", card: "ARF-0042", finding: 1 },
      { action: "forget_card", card: "ARF-0042", reason: "Asked by email." },
      { action: "forget_card", atlasNumber: "F-1001" },
    ]) {
      expect((await h.call(input)).structured.error?.code, JSON.stringify(input)).toBe("invalid_request");
    }
    // A finding not withdrawn yet needs the withdrawal's note, which the erasure then removes.
    const noNote = await h.call({ action: "withdraw_finding", atlasNumber: "F-1001", version: 1, eraseWording: true });
    expect(noNote.structured.error?.code).toBe("invalid_request");
    expect(noNote.text).toContain("F-1001 is not withdrawn yet: withdraw_finding needs its public note");
    // One version has no earlier version to erase.
    const nothing = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, eraseWording: true });
    expect(nothing.structured).toMatchObject({ ok: false, outcome: "checks_not_passed",
      checks: { problems: [expect.objectContaining({ code: "nothing_changed" })] } });
    expect(await h.review.inspectIntents(null)).toEqual([]);
  });
});

describe("what binds a decision to the card the owner inspected", () => {
  it("refuses a stale hash, a later save, a missing card or item, and a decision already made", async () => {
    await stubProviders();
    const h = harness();
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const cardSha256 = await inspected(h, "ARF-0042", 2);
    const accept = (input: Record<string, unknown> = {}) => h.call({ action: "accept_finding", card: "ARF-0042",
      finding: 2, cardSha256, topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [], ...input });
    expect((await accept({ cardSha256: "b".repeat(64) })).structured.error?.code).toBe("card_changed");
    expect((await h.call({ action: "inspect_finding", card: "ARF-0077" })).structured.error?.code).toBe("card_not_found");
    expect((await accept({ finding: 5 })).structured.error?.code).toBe("item_not_found");
    expect((await accept({ finding: undefined, lead: 3 })).structured.error?.code).toBe("item_not_found");

    // Another person's save of the same question and claims joins the card: the hash the owner saw no longer holds.
    await h.save({ ...VELMOR_CARD, findings: VELMOR_CARD.findings.map((finding) => ({ ...finding, certainty: "low" })) },
      ["none", "none"]);
    const changed = await accept();
    expect(changed.structured.error?.code).toBe("card_changed");
    expect(changed.text).toContain("changed since it was inspected");
    const fresh = await inspected(h, "ARF-0042", 2);
    const lead = await accept({ cardSha256: fresh });
    expect(lead.text).toMatch(/^Accepted ARF-0042 finding 2 as a lead, F-1001, of kind nothing_found, direction descriptive, about zentarine \(supplement\), with 1 search: it has no verified basis\. Filed under Velmor syndrome \(new topic\)\./u);
    expect(lead.structured.atlas).toMatchObject({ entryKind: "lead", labelAfter: "lead" });

    // A decision is final: rejecting the accepted item, or accepting it with other wording, conflicts.
    const conflict = await h.call({ action: "reject_finding", card: "ARF-0042", finding: 2, reason: "Changed my mind." });
    expect(conflict.structured.error?.code).toBe("decision_conflict");
    const edit = await h.call({ action: "edit_finding", card: "ARF-0042", finding: 2, cardSha256: fresh,
      topicKey: "velmor-syndrome", numbers: [], wording: "Zentarine may ease the voice tremor too." });
    expect(edit.structured.error?.code).toBe("decision_conflict");
    expect(edit.text).toContain("use edit_finding with atlasNumber F-1001");
    // A tampered record cannot be reviewed.
    const issue = h.github.issue(42);
    issue.body = issue.body.replace(/"saved_at": "[^"]+"/u, "\"saved_at\": \"2026-01-01T00:00:00.000Z\"");
    expect((await h.call({ action: "inspect_finding", card: "ARF-0042" })).structured.error?.code).toBe("card_not_found");
  });

  it("rejects an item with the owner's private reason, and posts no reason to GitHub", async () => {
    await stubProviders();
    const h = harness();
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const reply = await h.call({ action: "reject_finding", card: "ARF-0042", finding: 2,
      reason: "Too speculative for the Atlas." });
    expect(reply.structured).toMatchObject({ ok: true, outcome: "finding_rejected" });
    expect(reply.text).toBe("Rejected ARF-0042 finding 2; nothing from it is written to the Atlas, and your reason " +
      "stays private, on the decision.");
    expect(await h.review.inspectCards([42])).toMatchObject([{ itemNumber: 2, decision: "rejected",
      reviewerRole: "primary", ownerReason: "Too speculative for the Atlas.", publicNumber: null, intent: null }]);
    expect((await h.call({ action: "list_findings" })).text).toContain("Finding 2 decided by the main reviewer login.");
    const comments = h.github.comments.get(42)!.map(({ body }) => body);
    expect(comments.at(-1)).toContain("Finding 2: rejected, 4 Nov 2026.");
    expect(comments.join("\n")).not.toContain("speculative");
    expect(await h.review.inspectIntents(null)).toEqual([]);
    // Rejecting it again records nothing new; the card stays open until finding 1 has a decision.
    expect((await h.call({ action: "reject_finding", card: "ARF-0042", finding: 2, reason: "Again." })).text)
      .toMatch(/^ARF-0042 finding 2 was already rejected on 4 Nov 2026/u);
    expect(h.github.issue(42).state).toBe("open");
    // An open lead can be accepted as a lead, with no sources or numbers.
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const lead = await h.call({ action: "accept_finding", card: "ARF-0042", lead: 1, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [] });
    expect(lead.text).toMatch(/^Accepted ARF-0042 open lead 1 as a lead, F-1001: an open lead of the card\./u);
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect(intent!.payload).toMatchObject({ entryKind: "lead", leadOrigin: "open_lead", sources: [],
      content: { wording: "Doses above 20 mg", certainty: null, numbers: [], tags: [] } });
  });
});

describe("the checks before acceptance", () => {
  it("names each problem with the numbers, the privacy screen, the topic and community evidence, and records nothing", async () => {
    await stubProviders();
    const h = harness();
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const accept = (input: Record<string, unknown>) => h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256, topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [TREMOR, NAUSEA], ...input });
    const wrong = await accept({ numbers: [{ ...TREMOR, nnt: 9 }, NAUSEA] });
    expect(wrong.structured).toMatchObject({ ok: false, outcome: "checks_not_passed" });
    expect(wrong.structured.checks.numbers.map(({ at, code }: { at: string; code: string }) => `${at} ${code}`))
      .toEqual(["numbers[0] not_reciprocal_rounded_up", "numbers[0] number_needed_not_shown"]);
    expect(wrong.text).toContain("which rounds up to 10");
    expect(wrong.isError).toBe(false);
    expect((await accept({ numbers: [TREMOR] })).structured.checks.numbers.map(({ code }: { code: string }) => code))
      .toEqual(["harms_missing"]);
    // A key that is not the card's and not in the Atlas needs its label; the card's key takes the card's label.
    expect((await accept({ topicKey: "velmor-tremor", topicLabel: undefined })).structured.checks.problems)
      .toEqual([expect.objectContaining({ code: "topic_label_missing" })]);
    expect((await accept({ topicLabel: undefined, numbers: [{ ...TREMOR, nnt: 9 }, NAUSEA] })).structured.checks.problems)
      .toEqual([]);
    const privacy = await accept({ topicLabel: "My Velmor diagnosis, see ARF-0042" });
    expect(privacy.structured.checks.privacy).toEqual(expect.arrayContaining([
      { field: "topicLabel", reasonCode: "card_reference" },
    ]));
    // Edited wording passes the same screen.
    const edited = await h.call({ action: "edit_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [],
      wording: "I was diagnosed with Velmor syndrome and zentarine helped me." });
    expect(edited.structured.checks.privacy).toEqual([{ field: "wording", reasonCode: "personal_narrative" }]);
    // A card whose only finding rests on the audited comments' video is not saved as a card (owner answer 170; its
    // finding is held apart, owner answer 173), so it never reaches the review as a card; the community_only check
    // stays for cards stored before.
    expect(await h.save({ ...LOW_DOSE_CARD, question: "Does zentarine help in daily life?",
      findings: [{ ...LOW_DOSE_CARD.findings[0]!, sources: ["zentarineV1"], tags: ["community_checked"] }] },
      ["comment_audit"])).toMatchObject({ status: "youtube_findings_only" });
    expect(await h.review.inspectIntents(null)).toEqual([]);
    expect(await h.review.inspectCards([42, 43])).toEqual([]);
  });

  it("refuses a source no provider has, and waits on one that cannot be reached, recording nothing", async () => {
    await stubProviders({ "crossref 10.0000/synthetic-velmor-c": () => { throw new TypeError("fetch failed"); } });
    const h = harness();
    await h.save(DOI_CARD);
    const inspect = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 1 });
    expect(inspect.structured.checks).toMatchObject({ sourceStatus: "try_again_later",
      sources: [{ outcome: "unavailable", errorCode: expect.stringMatching(/^crossref_/u) }] });
    const cardSha256 = inspect.structured.card.cardSha256;
    const accept = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE] });
    expect(accept.structured).toMatchObject({ ok: false, outcome: "try_again_later", retry: { reason: "provider_unavailable" } });
    expect(accept.isError).toBe(false);
    expect(accept.text).toContain("Try again in a few minutes; nothing was recorded.");

    await stubProviders({ "crossref 10.0000/synthetic-velmor-c": () => new Response("missing", { status: 404 }) });
    const refused = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE] });
    expect(refused.structured).toMatchObject({ outcome: "checks_not_passed", checks: { sourceStatus: "refused",
      problems: [expect.objectContaining({ code: "source_refused" })] } });
    expect(await h.review.inspectIntents(null)).toEqual([]);
  });

  it("asks the owner to confirm a retracted source, then binds it as context only", async () => {
    await stubProviders();
    const h = harness();
    await h.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!,
      sources: ["10.0000/synthetic-velmor-c", "10.0000/synthetic-retracted"] }] });
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const accept = { action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256, topicKey: "velmor-syndrome",
      topicLabel: "Velmor syndrome", numbers: [LOW_DOSE] };
    const flagged = await h.call(accept);
    expect(flagged.structured).toMatchObject({ ok: false, outcome: "needs_confirmation",
      checks: { needsConfirmation: [expect.stringContaining("stays unresolved context, not proven unusable")] } });
    expect(flagged.text).toContain("send the same call with confirm: true");
    expect((await h.call({ ...accept, confirm: true })).structured.outcome).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const bindings = h.canonical.snapshot().bindings.map(({ locator, polarity, capabilityCeiling }) =>
      [locator, polarity, capabilityCeiling]);
    expect(bindings).toEqual([
      ["doi:10.0000/synthetic-velmor-c", "supports", "can_support"],
      ["doi:10.0000/synthetic-retracted", "context_only", "uncertain"],
    ]);
    expect(h.canonical.snapshot().sourceChecks.map(({ check }) => [check.retractionStatus, check.ownerConfirmed]))
      .toEqual([["none_found", false], ["retracted", true]]);
  });

  it("records a later card with the same question and claim as a re-check of the stored finding", async () => {
    await stubProviders();
    const h = harness();
    await acceptedLowDose(h);
    // The card is closed, so the same findings from someone else start a new card.
    await h.save(DOI_CARD, ["bounded_absence"]);
    const inspect = await h.call({ action: "inspect_finding", card: "ARF-0043", finding: 1 });
    expect(inspect.structured.checks).toMatchObject({ wouldBecome: "recheck", recheckOf: "F-1001" });
    expect(inspect.text).toContain("would be a re-check of F-1001");
    const recheck = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1,
      cardSha256: inspect.structured.card.cardSha256, topicKey: "velmor-syndrome", numbers: [] });
    expect(recheck.text).toMatch(/^Recorded ARF-0043 finding 1 as a re-check of F-1001, with the research of 2026-11-04, which brings a verified basis \(bounded_absence\)\./u);
    expect(await h.review.inspectCards([43])).toMatchObject([{ decision: "rechecked", publicNumber: "F-1001" }]);
    expect((await h.promote()).result.status).toBe("promoted");
    expect(h.canonical.snapshot().changes.map(({ changeKind }) => changeKind)).toEqual(["accepted", "rechecked"]);
    // Editing a re-check's wording would make a second finding of the same claim: it is refused.
    await h.save(DOI_CARD, ["full_text_audit"]);
    const third = await inspected(h, "ARF-0044", 1);
    const edit = await h.call({ action: "edit_finding", card: "ARF-0044", finding: 1, cardSha256: third,
      topicKey: "velmor-syndrome", numbers: [], appliesTo: "Adults" });
    expect(edit.structured.error?.code).toBe("decision_conflict");
  });

  const absenceSearches = [
    { database: "pubmed", query: "invented device OR novel instrument",
      date_range: { start: "2016-01-01", end: "2026-10-20" } },
    { database: "europepmc", query: "invented device" },
  ];
  const zeroBasis = ["bounded_absence.zero_record_search"];
  const absenceCard = (searches: object[], sourceFree = false) => ({
    ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!,
      claim: "No trial of the invented device was found.", answer_quote: "No trial of the invented device was found.",
      sources: sourceFree ? [] : DOI_CARD.findings[0]!.sources, numbers: [], tags: ["documented_absence"],
      kind: "nothing_found", direction: "descriptive", searches }],
  });
  async function acceptAbsence(h: Harness, searches: object[] = absenceSearches, bases = zeroBasis, sourceFree = false) {
    await h.save(absenceCard(searches, sourceFree), bases);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256 });
    expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
  }

  it.each([
    { name: "query", searches: [{ ...absenceSearches[0]!, query: "another device" }, absenceSearches[1]!], bases: zeroBasis },
    { name: "database", searches: [{ ...absenceSearches[0]!, database: "ctgov" }, absenceSearches[1]!], bases: zeroBasis },
    { name: "range", searches: [{ ...absenceSearches[0]!, date_range: { start: "2017-01-01", end: "2026-10-20" } },
      absenceSearches[1]!], bases: zeroBasis },
    { name: "missing searches", searches: [], bases: ["bounded_absence"] },
    { name: "records", searches: absenceSearches, bases: ["bounded_absence"] },
  ])("holds the same claim when the $name differs in all three review actions; records nothing", async ({ name, searches, bases }) => {
    await stubProviders();
    const h = harness();
    await acceptAbsence(h);
    h.later(1);
    await h.save(absenceCard(searches), bases);
    const listed = await h.call({ action: "list_findings" });
    const inspected = await h.call({ action: "inspect_finding", card: "ARF-0043", finding: 1 });
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1,
      cardSha256: inspected.structured.card.cardSha256 });
    for (const result of [listed, inspected, accepted]) {
      expect(result.text).toContain("held");
      expect(result.text).toContain("F-1001");
      expect(result.text).toContain("withdraw");
      expect(result.text).toContain(name === "records" ? "zero-record" : "searches");
    }
    expect(accepted.structured.outcome).toBe("checks_not_passed");
    expect(await h.review.inspectCards([43])).toEqual([]);
    expect(await h.review.inspectIntents(["F-1001"])).toHaveLength(1);
    const expected = name === "records" ? "held_zero_proof_missing" : "held_searches_differ";
    expect(listed.structured.findings.cards[0].items[0]).toMatchObject({ wouldBecome: expected, recheckOf: "F-1001" });
    expect(inspected.structured.checks).toMatchObject({ wouldBecome: expected, recheckOf: "F-1001" });
    expect(inspected.structured.card.items[0]).toMatchObject({ wouldBecome: expected, recheckOf: "F-1001" });
    expect(accepted.structured.checks).toMatchObject({ wouldBecome: expected, recheckOf: "F-1001" });
  });

  it("holds a new search when the accepted claim had no searches", async () => {
    await stubProviders();
    const h = harness();
    await acceptAbsence(h, [], ["bounded_absence"]);
    h.later(1);
    await h.save(absenceCard(absenceSearches), zeroBasis);
    const listed = await h.call({ action: "list_findings" });
    const inspected = await h.call({ action: "inspect_finding", card: "ARF-0043", finding: 1 });
    const refused = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1,
      cardSha256: inspected.structured.card.cardSha256 });
    const expected = "held because it matches F-1001, but the stored finding names no searches, so this card cannot renew its date. " +
      "To use this card, withdraw F-1001 and accept this item as its own finding.";
    for (const result of [listed, inspected, refused]) {
      expect(result.text).toContain(expected);
      expect(result.text).not.toContain("To renew the date, run the stored finding's own searches again");
    }
    expect(listed.structured.findings.cards[0].items[0]).toMatchObject({ wouldBecome: "held_searches_differ", recheckOf: "F-1001" });
    expect(inspected.structured.checks).toMatchObject({ wouldBecome: "held_searches_differ", recheckOf: "F-1001" });
    expect(refused.structured.checks).toMatchObject({ wouldBecome: "held_searches_differ", recheckOf: "F-1001" });
    expect(await h.review.inspectCards([43])).toEqual([]);
  });

  it("compares a matching pending item only once the earlier finding is stored", async () => {
    await stubProviders();
    const h = harness();
    await h.save(absenceCard(absenceSearches), zeroBasis);
    const firstSha = await inspected(h, "ARF-0042", 1);
    await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256: firstSha });
    h.later(1);
    await h.save(absenceCard([{ ...absenceSearches[0]!, query: "another device" }]), zeroBasis);
    const nextSha = await inspected(h, "ARF-0043", 1);
    const result = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1, cardSha256: nextSha });
    expect(result.structured.retry).toMatchObject({ reason: "writer_pending" });
    expect(result.text).toContain("can be compared with it");
    expect(result.text).not.toContain("is its re-check");
    expect((await h.promote()).result.status).toBe("promoted");
    expect((await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1, cardSha256: nextSha })).text)
      .toContain("held because it matches F-1001");
  });

  it.each([true, false])("accepts the same search set after normalisation, and retains or adds the proof (already zero: %s)", async alreadyZero => {
    await stubProviders();
    const h = harness();
    await acceptAbsence(h, absenceSearches, alreadyZero ? zeroBasis : ["bounded_absence"], alreadyZero);
    h.later(1);
    await h.save(absenceCard([absenceSearches[1]!, { ...absenceSearches[0]!, query: "invented device  or  novel instrument" }, absenceSearches[1]!], alreadyZero), zeroBasis);
    const listed = await h.call({ action: "list_findings" });
    const inspected = await h.call({ action: "inspect_finding", card: "ARF-0043", finding: 1 });
    expect(listed.text).toContain("a re-check of F-1001");
    expect(inspected.text).toContain("a re-check of F-1001");
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1,
      cardSha256: inspected.structured.card.cardSha256 });
    expect(accepted.text).toContain("as a re-check of F-1001");
    const recheck = (await h.review.inspectIntents(["F-1001"])).at(-1)!;
    expect(recheck.payload).toMatchObject({ kind: "recheck", verifiedBases: ["bounded_absence", "zero_record_search"] });
    expect(Object.keys(recheck.payload).sort()).toEqual(["schema", "kind", "publicNumber", "cardWordingKey",
      "verifiedBases", "sources", "researchCheckedOn", "madeWith"].sort());
    expect((await h.promote()).result.status).toBe("promoted");
    expect(h.canonical.snapshot().versions.at(-1)!.content.verifiedBases).toContain("zero_record_search");
  });

  it("holds an erased search instead of trying to re-run its marker", async () => {
    await stubProviders();
    const h = harness();
    await acceptAbsence(h);
    await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, subject: "invented device",
      note: "General subject.", eraseWording: true });
    expect((await h.promote()).result.status).toBe("promoted");
    expect((await h.promote()).result.status).toBe("promoted");
    h.later(1);
    await h.save(absenceCard(absenceSearches), zeroBasis);
    const listed = await h.call({ action: "list_findings" });
    const inspected = await h.call({ action: "inspect_finding", card: "ARF-0043", finding: 1 });
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1,
      cardSha256: inspected.structured.card.cardSha256 });
    for (const reply of [listed, inspected, accepted]) {
      expect(reply.text).toContain("held");
      expect(reply.text).toContain("erased");
      expect(reply.text).toContain("withdraw");
      expect(reply.text).not.toContain("run the stored finding");
    }
    expect(await h.review.inspectCards([43])).toEqual([]);
  });

  it("accepts with the owner's wording before acceptance, and keeps its card wording key", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const wording = "In a second invented trial, zentarine 5 mg halved the tremor score in 20 of 100 against 19 of 100 " +
      "on placebo over 12 weeks.";
    const reply = await h.call({ action: "edit_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE], wording });
    expect(reply.text).toContain("a checked finding with your wording");
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    const payload = intent!.payload as { editedAtAcceptance: boolean; content: { wording: string };
      wordingKeys: { card: string; accepted: string } };
    expect(payload.editedAtAcceptance).toBe(true);
    expect(payload.content.wording).toBe(wording);
    expect(payload.wordingKeys.card).not.toBe(payload.wordingKeys.accepted);
  });
});

describe("the card's Atlas fields at acceptance (phase 3 design, section 5)", () => {
  it("takes the owner's topic, subject and direction over the card's, keeping the card's kind, type and numbers", async () => {
    await stubProviders();
    const h = harness();
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-tremor", topicLabel: "Velmor tremor", subject: "zentarine 20 mg", direction: "mixed",
      confirm: true });
    expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
    expect(accepted.text).toMatch(/^Accepted ARF-0042 finding 1 as F-1001, a checked finding, of kind effect, direction mixed, about zentarine 20 mg \(supplement\), filed under Velmor tremor \(new topic\)\. The Atlas writer/u);
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect(intent!.payload).toMatchObject({ topic: { key: "velmor-tremor", label: "Velmor tremor" },
      content: { kind: "effect", subject: "zentarine 20 mg", subjectType: "supplement", direction: "mixed",
        numbers: [TREMOR, NAUSEA] } });
    expect((await h.promote()).result.status).toBe("promoted");
    const stored = await h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
    expect(stored.structured.atlas).toMatchObject({ kind: "effect", subject: "zentarine 20 mg", subjectType: "supplement",
      direction: "mixed" });
    expect(stored.text).toContain(". It is of kind effect, direction mixed, about zentarine 20 mg (supplement).");
    expect(h.canonical.snapshot().claims.map(({ claimType }) => claimType)).toEqual(["effect"]);
  });

  it("asks a card saved before the fields for its topic, numbers, kind, subject, type and direction (choice 2)", async () => {
    await stubProviders();
    const h = harness();
    await h.save(OLDER_CARD);
    const inspect = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 1 });
    expect(inspect.structured.card).toMatchObject({ topic: null, items: [{ kind: null, subject: null, subjectType: null,
      direction: null, numbers: null, searches: [] }] });
    expect(inspect.text).toContain("\nDeclared: nothing, as a card saved before the Atlas fields.\n");
    expect(inspect.text).toContain("Next: accept_finding needs this cardSha256, a topicKey (and topicLabel for a new " +
      "topic), the numbers the wording gives (an empty list if none) and the kind, subject, subjectType and direction " +
      "you declare.");
    const cardSha256 = inspect.structured.card.cardSha256;
    const bare = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256 });
    expect(bare.structured).toMatchObject({ ok: false, outcome: "checks_not_passed" });
    expect(bare.structured.checks.problems.map(({ code }: { code: string }) => code))
      .toEqual(["topic_missing", "numbers_missing", "card_fields_missing"]);
    expect(bare.text).toContain("ARF-0042 declares no topic, as a card saved before the Atlas fields: give topicKey");
    expect(bare.text).toContain("ARF-0042 finding 1 has no kind, subject, subjectType and direction, as its card was " +
      "saved before the Atlas fields: declare each: kind (effect, harm, overlooked_option, correction, nothing_found or " +
      "tested_vs_sold); subject (what it is about, as people know it, such as zentarine); subjectType (condition, " +
      "symptom, test, treatment, supplement, product, food or practice); direction (benefit, harm, no_effect, mixed or " +
      "descriptive).");
    const declared = { action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256, topicKey: "velmor-syndrome",
      topicLabel: "Velmor syndrome", numbers: [LOW_DOSE] };
    const partial = await h.call({ ...declared, kind: "effect", subject: "zentarine" });
    expect(partial.structured.checks.problems).toEqual([expect.objectContaining({ code: "card_fields_missing",
      message: expect.stringContaining("ARF-0042 finding 1 has no subjectType and direction, as its card") })]);
    expect(await h.review.inspectIntents(null)).toEqual([]);
    expect(await h.review.inspectCards([42])).toEqual([]);
    const accepted = await h.call({ ...declared, ...LOW_DOSE_FIELDS });
    expect(accepted.text).toBe("Accepted ARF-0042 finding 1 as F-1001, a checked finding, of kind effect, direction " +
      "no_effect, about zentarine (supplement), filed under Velmor syndrome (new topic). The Atlas writer stores it " +
      "within about 5 minutes; nothing is public until the Atlas pages exist.");
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect(intent!.payload).toMatchObject({ content: { ...LOW_DOSE_FIELDS, numbers: [LOW_DOSE] } });
  });

  it("refuses a search that found nothing with a direction, and keeps its searches only while it stays nothing_found", async () => {
    await stubProviders();
    const h = harness();
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const inspect = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 2 });
    expect(inspect.structured.card.items[1]).toMatchObject({ kind: "nothing_found", direction: "descriptive",
      numbers: 0, searches: [{ database: "pubmed", query: "zentarine voice tremor" }] });
    expect(inspect.text).toContain("; searches: pubmed \"zentarine voice tremor\".");
    expect(inspect.text).toContain("with 1 search;");
    expect(inspect.text).not.toContain("with 1 search that found nothing");
    const cardSha256 = inspect.structured.card.cardSha256;
    const contradicts = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 2, cardSha256,
      direction: "benefit" });
    expect(contradicts.structured.checks.problems).toEqual([expect.objectContaining({ code: "card_fields_contradict" })]);
    expect(contradicts.text).toContain("ARF-0042 finding 2 is of kind nothing_found with direction benefit: a search " +
      "that found nothing has direction descriptive. A study that found no difference is of kind effect or harm, with " +
      "direction no_effect.");
    const kept = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 2, cardSha256 });
    expect(kept.text).toMatch(/^Accepted ARF-0042 finding 2 as a lead, F-1001, of kind nothing_found, direction descriptive, about zentarine \(supplement\), with 1 search: /u);
    const [stored] = await h.review.inspectIntents(["F-1001"]);
    expect(stored!.payload).toMatchObject({ content: { kind: "nothing_found", direction: "descriptive",
      searchScope: [{ database: "pubmed", query: "zentarine voice tremor" }] } });
    // The same finding on another question's card, accepted as an effect: its searches are not carried.
    h.later(1);
    await h.save({ ...VELMOR_CARD, question: "Does zentarine ease the voice tremor of Velmor syndrome?" }, ["none", "none"]);
    const other = await inspected(h, "ARF-0043", 2);
    const effect = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 2, cardSha256: other,
      kind: "effect", direction: "benefit" });
    expect(effect.structured.outcome, effect.text).toBe("finding_queued");
    const [changed] = await h.review.inspectIntents(["F-1002"]);
    expect(changed!.payload).toMatchObject({ content: { kind: "effect", direction: "benefit", numbers: [] } });
    expect(changed!.payload).not.toHaveProperty("content.searchScope");
  });

  it("screens the subject and each search's query as it screens every stored text", async () => {
    await stubProviders();
    const h = harness();
    // The library's save screens every card text; acceptance also refuses a card reference, which the save does not
    // look for, so a query naming a card is stored and then refused here.
    const saved = await h.save({ ...VELMOR_CARD, findings: [VELMOR_CARD.findings[0]!, { ...VELMOR_CARD.findings[1]!,
      searches: [{ database: "pubmed", query: "zentarine voice tremor ARF-0042" }] }] }, ["full_text_audit", "none"]);
    expect(saved.status).toBe("saved");
    const inspect = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 2 });
    expect(inspect.structured.checks.privacy).toEqual([{ field: "searchScope[0].query", reasonCode: "card_reference" }]);
    const cardSha256 = inspect.structured.card.cardSha256;
    const query = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 2, cardSha256 });
    expect(query.structured.checks.privacy).toEqual([{ field: "searchScope[0].query", reasonCode: "card_reference" }]);
    const subject = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      subject: "zentarine, as on ARF-0042", confirm: true });
    expect(subject.structured.checks.privacy).toEqual(expect.arrayContaining([
      { field: "subject", reasonCode: "card_reference" }]));
    expect(await h.review.inspectIntents(null)).toEqual([]);
  });

  it("screens the topic key the call sends, read as words, and refuses a card reference in it (review finding 4)", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const accept = (topicKey: string) => h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey, topicLabel: "Velmor syndrome" });
    expect((await accept("555_867_5309")).structured.checks.privacy)
      .toEqual([{ field: "topicKey", reasonCode: "direct_identifier" }]);
    expect((await accept("arf-0042")).structured.checks.privacy)
      .toEqual([{ field: "topicKey", reasonCode: "card_reference" }]);
    expect(await h.review.inspectIntents(null)).toEqual([]);
    expect((await accept("velmor-syndrome")).structured.outcome).toBe("finding_queued");
  });

  it("takes no field on an open lead, and names the ones a re-check does not take", async () => {
    await stubProviders();
    const h = harness();
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const lead = await h.call({ action: "accept_finding", card: "ARF-0042", lead: 1, cardSha256, kind: "effect" });
    expect(lead.structured.checks.problems).toEqual([expect.objectContaining({ code: "open_lead_fields",
      message: "An open lead holds only its wording and whom it applies to: leave kind out." })]);
    // An open lead takes the card's topic and stores no field.
    const plain = await h.call({ action: "accept_finding", card: "ARF-0042", lead: 1, cardSha256 });
    expect(plain.text).toMatch(/^Accepted ARF-0042 open lead 1 as a lead, F-1001: an open lead of the card\. Filed under Velmor syndrome \(new topic\), the card's topic\./u);
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    for (const field of ["kind", "subject", "subjectType", "direction", "searchScope"]) {
      expect(intent!.payload, field).not.toHaveProperty(`content.${field}`);
    }
    // Nor does a correction of it take one.
    expect((await h.promote()).result.status).toBe("promoted");
    const corrected = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, kind: "effect",
      note: "Declared as an effect." });
    expect(corrected.structured.checks.problems).toEqual(expect.arrayContaining([expect.objectContaining({
      code: "open_lead_fields", message: "An open lead holds only its wording and whom it applies to: leave kind out." })]));

    const r = harness();
    await acceptedLowDose(r);
    await r.save(DOI_CARD, ["bounded_absence"]);
    const recheckSha = await inspected(r, "ARF-0043", 1);
    const recheck = await r.call({ action: "accept_finding", card: "ARF-0043", finding: 1, cardSha256: recheckSha,
      direction: "benefit" });
    expect(recheck.text).toMatch(/^Recorded ARF-0043 finding 1 as a re-check of F-1001/u);
    expect(recheck.text).toContain(" F-1001 keeps its own kind, subject, subject type and direction; change them with " +
      "edit_finding.");
  });

  it("makes a field-only correction with eraseWording a new version, on one version or more (review finding 1)", async () => {
    await stubProviders();
    const h = harness();
    // A subject that names a person, as the card declared it.
    await h.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, subject: "Dr Roe's zentarine protocol" }] });
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    expect((await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256 })).structured.outcome)
      .toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    // On a finding with one version: the new subject makes version 2, and version 1's wording is erased behind it.
    const one = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, subject: "zentarine",
      note: "The subject named a person.", eraseWording: true });
    expect(one.structured.outcome, one.text).toBe("finding_queued");
    expect(one.text).toMatch(/^Queued a correction of F-1001: version 2, with your note, which the Atlas dates, of kind effect, direction no_effect, about zentarine \(supplement\); then the wording of version 1 is erased \(decision 7\)/u);
    const queued = await h.review.inspectIntents(["F-1001"]);
    expect(queued.map(({ intentKind }) => intentKind)).toEqual(["accept", "revise", "erase"]);
    expect(queued[1]!.payload).toMatchObject({ kind: "revise", version: 1, content: { subject: "zentarine" } });
    expect(queued[2]!.payload).toMatchObject({ kind: "erase", version: 2, scope: "earlier_versions" });
    expect((await h.promote()).result.status).toBe("promoted");
    expect((await h.promote()).result.status).toBe("promoted");
    const subjects = () => h.canonical.snapshot().versions.map(({ versionNumber, content }) => [versionNumber, content.subject]);
    expect(subjects()).toEqual([[1, ATLAS_ERASED_TEXT], [2, "zentarine"]]);

    // On a finding with more versions, the same call makes the next version and erases every one before it.
    const other = harness();
    await other.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, subject: "Dr Roe's zentarine protocol" }] });
    const otherSha = await inspected(other, "ARF-0042", 1);
    await other.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256: otherSha });
    expect((await other.promote()).result.status).toBe("promoted");
    await other.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, correction: false,
      whatWouldChangeIt: "A larger trial of 5 mg." });
    expect((await other.promote()).result.status).toBe("promoted");
    const two = await other.call({ action: "edit_finding", atlasNumber: "F-1001", version: 2, subject: "zentarine",
      note: "The subject named a person.", eraseWording: true });
    expect(two.text).toMatch(/^Queued a correction of F-1001: version 3, /u);
    expect((await other.review.inspectIntents(["F-1001"])).map(({ intentKind }) => intentKind))
      .toEqual(["accept", "revise", "revise", "erase"]);
    expect((await other.promote()).result.status).toBe("promoted");
    expect((await other.promote()).result.status).toBe("promoted");
    expect(other.canonical.snapshot().versions.map(({ versionNumber, content }) => [versionNumber, content.subject]))
      .toEqual([[1, ATLAS_ERASED_TEXT], [2, ATLAS_ERASED_TEXT], [3, "zentarine"]]);
  });

  it("takes the queries out of a general version made with eraseWording, keeping each search's database (review finding 2)", async () => {
    await stubProviders();
    const h = harness();
    await h.save({ ...VELMOR_CARD, findings: [VELMOR_CARD.findings[0]!, { ...VELMOR_CARD.findings[1]!,
      searches: [{ database: "pubmed", query: "zentarine voice tremor Jane Roe case" }] }] }, ["full_text_audit", "none"]);
    const cardSha256 = await inspected(h, "ARF-0042", 2);
    expect((await h.call({ action: "accept_finding", card: "ARF-0042", finding: 2, cardSha256 })).structured.outcome)
      .toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const general = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      wording: "No trial measured whether zentarine eases the voice tremor of Velmor syndrome.",
      note: "Reworded in general terms.", eraseWording: true });
    expect(general.structured.outcome, general.text).toBe("finding_queued");
    expect(general.text).toContain(` Version 2 keeps its searches' databases, and their queries read as ` +
      `"${ATLAS_ERASED_TEXT}" as an erased version's do: a query can identify a person as a wording can.`);
    const revise = (await h.review.inspectIntents(["F-1001"])).find(({ intentKind }) => intentKind === "revise")!;
    expect(revise.payload).toMatchObject({ content: { kind: "nothing_found",
      searchScope: [{ database: "pubmed", query: ATLAS_ERASED_TEXT }] } });
    expect(JSON.stringify(revise.payload)).not.toContain("Jane Roe");
    expect((await h.promote()).result.status).toBe("promoted");
    expect((await h.promote()).result.status).toBe("promoted");
    expect(h.canonical.snapshot().versions.map(({ content }) => content.searchScope)).toEqual([
      [{ database: "pubmed", query: ATLAS_ERASED_TEXT }], [{ database: "pubmed", query: ATLAS_ERASED_TEXT }]]);
    expect(JSON.stringify(h.canonical.snapshot())).not.toContain("Jane Roe");
    // A wording fix without eraseWording keeps the queries as the final check bound them.
    const plain = harness();
    await plain.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const plainSha = await inspected(plain, "ARF-0042", 2);
    await plain.call({ action: "accept_finding", card: "ARF-0042", finding: 2, cardSha256: plainSha });
    expect((await plain.promote()).result.status).toBe("promoted");
    const fixed = await plain.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, correction: false,
      wording: "No trial measured whether zentarine eases the voice tremor of Velmor syndrome." });
    expect(fixed.text).not.toContain("queries read as");
    expect((await plain.review.inspectIntents(["F-1001"])).at(-1)!.payload).toMatchObject({ content: {
      searchScope: [{ database: "pubmed", query: "zentarine voice tremor" }] } });
  });

  it("carries a search's date range from the card to the Atlas, and through an erasure (review finding 8)", async () => {
    await stubProviders();
    const h = harness();
    const range = { start: "2015-01-01", end: "2026-10-22" };
    await h.save({ ...VELMOR_CARD, findings: [VELMOR_CARD.findings[0]!, { ...VELMOR_CARD.findings[1]!,
      searches: [{ database: "pubmed", query: "zentarine voice tremor", date_range: range }] }] }, ["full_text_audit", "none"]);
    const inspect = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 2 });
    expect(inspect.structured.card.items[1].searches)
      .toEqual([{ database: "pubmed", query: "zentarine voice tremor", dateRange: range }]);
    expect(inspect.text).toContain("; searches: pubmed \"zentarine voice tremor\" (2015-01-01 to 2026-10-22).");
    await h.call({ action: "accept_finding", card: "ARF-0042", finding: 2, cardSha256: inspect.structured.card.cardSha256 });
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect(intent!.payload).toMatchObject({ content: {
      searchScope: [{ database: "pubmed", query: "zentarine voice tremor", dateRange: range }] } });
    expect((await h.promote()).result.status).toBe("promoted");
    // A general version made with eraseWording keeps the range with the database (review finding 2).
    await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      wording: "No trial measured the voice tremor of Velmor syndrome.", note: "General.", eraseWording: true });
    const revise = (await h.review.inspectIntents(["F-1001"])).find(({ intentKind }) => intentKind === "revise")!;
    expect(revise.payload).toMatchObject({ content: {
      searchScope: [{ database: "pubmed", query: ATLAS_ERASED_TEXT, dateRange: range }] } });
  });

  it("saves and accepts a search for PubMed records by their numbers, which name records, not people (review finding 11)", async () => {
    await stubProviders();
    const h = harness();
    const query = "zentarine AND (40123456[uid] OR 40123457[pmid])";
    const saved = await h.save({ ...VELMOR_CARD, findings: [VELMOR_CARD.findings[0]!, { ...VELMOR_CARD.findings[1]!,
      searches: [{ database: "pubmed", query }] }] }, ["full_text_audit", "none"]);
    expect(saved.status).toBe("saved");
    const inspect = await h.call({ action: "inspect_finding", card: "ARF-0042", finding: 2 });
    expect(inspect.structured.checks.privacy).toEqual([]);
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 2,
      cardSha256: inspect.structured.card.cardSha256 });
    expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect(intent!.payload).toMatchObject({ content: { searchScope: [{ database: "pubmed", query }] } });
    expect((await h.promote()).result.status).toBe("promoted");
    // The same number in a wording is read as before.
    const edit = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, correction: false,
      wording: "No trial of zentarine for the voice tremor was found, as 40123456[uid] showed." });
    expect(edit.structured.checks.privacy).toEqual([{ field: "wording", reasonCode: "direct_identifier" }]);
  });

  it("corrects a finding's fields after acceptance, all four or none, without changing a search into an effect", async () => {
    await stubProviders();
    const h = harness();
    await acceptedLowDose(h);
    const direction = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, direction: "benefit",
      note: "The trial's own analysis favours 5 mg." });
    expect(direction.text).toBe("Queued a correction of F-1001: version 2, with your note, which the Atlas dates, of " +
      "kind effect, direction benefit, about zentarine (supplement). The Atlas writer stores it within about 5 minutes.");
    const [, revise] = await h.review.inspectIntents(["F-1001"]);
    expect(revise!.payload).toMatchObject({ kind: "revise", content: { ...LOW_DOSE_FIELDS, direction: "benefit" } });
    expect((await h.promote()).result.status).toBe("promoted");

    // A finding accepted before the fields keeps none of them until a correction declares all four.
    const phase2 = prepareAtlasFindingIntent({
      schema: "askrigor.atlas-finding-intent.v1", kind: "accept", entryKind: "finding", leadOrigin: null,
      editedAtAcceptance: false, topic: { key: "velmor-syndrome", label: null },
      question: "Does zentarine cause nausea in Velmor syndrome?",
      content: { wording: "Nausea affected 24 of 240 adults on zentarine 20 mg against 12 of 240 on placebo over 12 weeks.",
        appliesTo: "Adults with Velmor syndrome", certainty: "low", usualAnswer: "It is well tolerated.",
        whyNotUsual: "Quick answers call it well tolerated.", whatWouldChangeIt: "A longer trial.", whoElse: null,
        whatItChanges: null, tags: [], verifiedBases: ["full_text_audit"], numbers: [] },
      sources: [{ kind: "study", identifiers: [{ scheme: "doi", value: "10.0000/synthetic-velmor-b" }], check: {
        provider: "crossref", title: "An invented nausea report", publishedYear: 2025, retractionStatus: "none_found",
        notices: [], ownerConfirmed: false, envelopeSha256: sha256("phase-2-envelope"),
        checkedAt: "2026-11-04T09:00:00.000Z" } }],
      wordingKeys: { card: sha256("phase-2-card"), accepted: sha256("phase-2-card") },
      researchCheckedOn: "2026-10-30",
      madeWith: { askrigorVersion: "0.1.0", build: "0123abc", protocols: PROTOCOLS, depth: "standard", status: "ready" },
    });
    const decided = await h.review.decide({ reviewerRole: "primary", cardNumber: 900, itemKind: "finding", itemNumber: 1, decision: "accepted",
      cardSha256: sha256("phase-2-card-record"), ownerReason: null, decidedAt: "2026-11-04T09:00:00.000Z",
      intent: { intentId: deterministicUuid("phase-2-accept"), ...phase2 }, recheckedPublicNumber: null });
    expect(decided.publicNumber).toBe("F-1002");
    expect((await h.promote()).result.status).toBe("promoted");
    const some = await h.call({ action: "edit_finding", atlasNumber: "F-1002", version: 1, kind: "harm",
      note: "Declared as a harm." });
    expect(some.structured.checks.problems).toEqual([expect.objectContaining({ code: "card_fields_missing",
      message: "F-1002 has no subject, subjectType and direction: declare each: subject (what it is about, as people " +
        "know it, such as zentarine); subjectType (condition, symptom, test, treatment, supplement, product, food or " +
        "practice); direction (benefit, harm, no_effect, mixed or descriptive)." })]);
    const all = await h.call({ action: "edit_finding", atlasNumber: "F-1002", version: 1, kind: "harm",
      subject: "zentarine", subjectType: "supplement", direction: "harm", correction: false });
    expect(all.text).toMatch(/^Queued a wording fix of F-1002: version 2, of kind harm, direction harm, about zentarine \(supplement\)\./u);
    expect((await h.promote()).result.status).toBe("promoted");
    expect((await h.call({ action: "inspect_finding", atlasNumber: "F-1002" })).structured.atlas)
      .toMatchObject({ version: 2, kind: "harm", direction: "harm" });

    // A search that found nothing keeps its searches through a wording fix and cannot become another kind.
    h.later(1);
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const velmor = await inspected(h, "ARF-0043", 2);
    expect((await h.call({ action: "accept_finding", card: "ARF-0043", finding: 2, cardSha256: velmor }))
      .structured.outcome).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    await h.call({ action: "edit_finding", atlasNumber: "F-1003", version: 1,
      appliesTo: "Adults with Velmor syndrome and a voice tremor, in trials so far", correction: false });
    const fix = (await h.review.inspectIntents(["F-1003"])).at(-1)!;
    expect(fix.payload).toMatchObject({ kind: "revise", content: { kind: "nothing_found",
      searchScope: [{ database: "pubmed", query: "zentarine voice tremor" }] } });
    expect((await h.promote()).result.status).toBe("promoted");
    const effect = await h.call({ action: "edit_finding", atlasNumber: "F-1003", version: 2, kind: "effect", direction: "benefit",
      note: "A trial has since measured the voice tremor." });
    expect(effect.structured.outcome).toBe("checks_not_passed");
    expect(effect.text).toContain("withdraw");
    expect(await h.review.inspectIntents([ "F-1003" ])).toHaveLength(2);

  });
});

describe("changes to an accepted finding", () => {
  it("does not turn an effect into an absence or remove its last source", async () => {
    await stubProviders();
    const h = harness();
    await acceptedLowDose(h);
    const result = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      correction: false, kind: "nothing_found", direction: "descriptive", numbers: [] });
    expect(result.structured.outcome, result.text).toBe("checks_not_passed");
    expect(result.text).toContain("withdraw");
    const emptySources = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      correction: false, sources: [], wording: "A claim without its original source.", numbers: [] });
    expect(emptySources.isError).toBe(true);
    expect(emptySources.text).toContain("sources");
    expect(await h.review.inspectIntents(["F-1001"])).toHaveLength(1);

  });

  it("corrects a finding by its latest version, waits while a change is queued, and refuses a stale version", async () => {
    await stubProviders();
    const h = harness();
    await acceptedLowDose(h);
    const fix = { action: "edit_finding", atlasNumber: "F-1001", version: 1,
      appliesTo: "Adults with Velmor syndrome taking 5 mg", note: "It applies to the 5 mg dose only." };
    expect((await h.call({ ...fix, version: 2 })).structured.error?.code).toBe("version_stale");
    const queued = await h.call(fix);
    expect(queued.structured).toMatchObject({ ok: true, outcome: "finding_queued",
      atlas: { atlasNumber: "F-1001", version: 1, intent: { kind: "revise", status: "PENDING" } } });
    expect(queued.text).toBe("Queued a correction of F-1001: version 2, with your note, which the Atlas dates. The " +
      "Atlas writer stores it within about 5 minutes.");
    // The same correction again is the one queued; another change waits until it is stored.
    expect((await h.call(fix)).text).toContain("already waits for the Atlas writer; nothing new was recorded");
    expect((await h.call({ action: "withdraw_finding", atlasNumber: "F-1001", version: 1, note: "Wrong." })).structured)
      .toMatchObject({ ok: false, outcome: "try_again_later", retry: { reason: "writer_pending" } });
    expect((await h.call({ ...fix, appliesTo: "Adults", note: "Broader." })).structured.outcome).toBe("try_again_later");
    expect((await h.promote()).result.status).toBe("promoted");
    const stored = await h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
    expect(stored.structured.atlas).toMatchObject({ version: 2, label: "checked" });
    expect(h.canonical.snapshot().changes.at(-1)).toMatchObject({ changeKind: "corrected",
      publicNote: "It applies to the 5 mg dose only." });
    // Nothing changed is not a new version; a wording fix needs no note.
    expect((await h.call({ ...fix, version: 2 })).structured.checks.problems)
      .toEqual([expect.objectContaining({ code: "nothing_changed" })]);
    const wordingFix = await h.call({ action: "edit_finding", card: "ARF-0042", finding: 1, version: 2,
      whyNotUsual: "Quick answers treat every dose of zentarine as the same.", correction: false });
    expect(wordingFix.text).toMatch(/^Queued a wording fix of F-1001: version 3\./u);
  });

  it("withdraws a finding, which returns the finding it contradicted to checked", async () => {
    await stubProviders();
    const h = harness();
    await acceptedLowDose(h);
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const cardSha256 = await inspected(h, "ARF-0043", 1);
    await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1, cardSha256, topicKey: "velmor-syndrome",
      numbers: [TREMOR, NAUSEA], confirm: true });
    expect((await h.promote()).result.status).toBe("promoted");
    const link = await h.call({ action: "link_findings", atlasNumber: "F-1001", relation: "contradicts", to: "F-1002",
      disagreement: "dose", rationale: "The invented trials used 5 mg and 20 mg." });
    expect(link.text).toBe("Queued the link F-1001 contradicts F-1002 (they disagree on dose). Once the Atlas writer " +
      "stores it, within about 5 minutes, F-1001 and F-1002 both read as contested.");
    expect((await h.promote()).result.status).toBe("promoted");
    const withdraw = await h.call({ action: "withdraw_finding", atlasNumber: "F-1002", version: 1,
      note: "The invented trial was retracted." });
    expect(withdraw.text).toBe("Queued the withdrawal of F-1002: version 2 marks it withdrawn, with your note, which " +
      "the Atlas dates. Then F-1001 returns to checked. The Atlas writer stores it within about 5 minutes.");
    expect((await h.promote()).result.status).toBe("promoted");
    expect((await h.call({ action: "inspect_finding", atlasNumber: "F-1001" })).structured.atlas.label).toBe("checked");
    expect((await h.call({ action: "inspect_finding", atlasNumber: "F-1002" })).structured.atlas.label).toBe("withdrawn");
    expect((await h.call({ action: "withdraw_finding", atlasNumber: "F-1002", version: 2, note: "Again." }))
      .structured.error?.code).toBe("decision_conflict");
    expect((await h.call({ action: "withdraw_finding", atlasNumber: "F-1999", version: 1, note: "No such." }))
      .structured.error?.code).toBe("finding_not_found");
  });

  it("names a link's problems with the code the writer would record, and withdraws a link", async () => {
    await stubProviders();
    const h = harness();
    await acceptedLowDose(h);
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const cardSha256 = await inspected(h, "ARF-0043", 2);
    await h.call({ action: "accept_finding", card: "ARF-0043", finding: 2, cardSha256, topicKey: "velmor-syndrome",
      numbers: [] });
    expect((await h.promote()).result.status).toBe("promoted");
    // F-1002 is a lead: it takes no part in same_as.
    const lead = await h.call({ action: "link_findings", atlasNumber: "F-1001", relation: "same_as", to: "F-1002",
      rationale: "The same claim." });
    expect(lead.structured).toMatchObject({ ok: false, outcome: "checks_not_passed",
      checks: { links: [{ code: "lead_in_link", writerCode: "ATLAS_LINK_LEAD" }] } });
    expect(lead.text).toContain("(the writer would record ATLAS_LINK_LEAD)");
    // As the older side of replaces, a lead may take part; then the pair is taken.
    const replaces = await h.call({ action: "link_findings", atlasNumber: "F-1001", relation: "replaces", to: "F-1002",
      rationale: "The trial supersedes the untested claim." });
    expect(replaces.structured.outcome, replaces.text).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const taken = await h.call({ action: "link_findings", atlasNumber: "F-1002", relation: "narrows", to: "F-1001",
      rationale: "Narrower." });
    expect(taken.structured.checks.links).toEqual([expect.objectContaining({ code: "lead_in_link" }),
      expect.objectContaining({ code: "pair_already_linked", writerCode: "ATLAS_LINK_PAIR_TAKEN" })]);
    const unlink = await h.call({ action: "link_findings", atlasNumber: "F-1002", relation: "unlink", to: "F-1001",
      note: "The two concern different tremors." });
    expect(unlink.text).toMatch(/^Queued the withdrawal of the link F-1001 replaces F-1002\./u);
    expect((await h.promote()).result.status).toBe("promoted");
    const again = await h.call({ action: "link_findings", atlasNumber: "F-1001", relation: "replaces", to: "F-1002",
      rationale: "Again." });
    expect(again.structured.checks.links).toEqual([expect.objectContaining({ code: "link_stored_before",
      writerCode: "ATLAS_LINK_ALREADY_RECORDED" })]);
  });
});

describe("list_findings", () => {
  it("lists the cards beyond a quick answer first, then the oldest, with what each undecided item would become", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD, ["none"]);
    h.later(1);
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const listed = await h.call({ action: "list_findings" });
    expect(listed.structured.findings).toMatchObject({ refused: [], waitingForWriter: 0, nextCursor: null,
      unreadableCards: [] });
    expect(listed.structured.findings.cards.map(({ card, beyondQuickAnswer, publicValue }: Record<string, unknown>) =>
      [card, beyondQuickAnswer, publicValue])).toEqual([["ARF-0043", true, "public"], ["ARF-0042", false, "public"]]);
    expect(listed.structured.findings.cards[0].items.map(({ item, number, wouldBecome }: Record<string, unknown>) =>
      `${item} ${number} ${wouldBecome}`)).toEqual(["finding 1 checked", "finding 2 lead", "lead 1 lead"]);
    expect(listed.structured.findings.cards[1].items).toEqual([{ item: "finding", number: 1,
      text: DOI_CARD.findings[0]!.claim, certainty: "low", kind: "effect", wouldBecome: "lead", recheckOf: null }]);
    expect(listed.text).toContain(`  Finding 1: ${DOI_CARD.findings[0]!.claim} (low, effect) -> a lead only`);
    expect(listed.text.split("\n")[0]).toBe(`ARF-0043 (beyond a quick answer), saved 2026-11-04: ${VELMOR_CARD.question}`);
    // A decided item leaves its card's list.
    await h.call({ action: "reject_finding", card: "ARF-0043", lead: 1, reason: "Too vague." });
    expect((await h.call({ action: "list_findings" })).structured.findings.cards[0].items
      .map(({ item }: { item: string }) => item)).toEqual(["finding", "finding"]);
  });

  it("joins a source to the study record the Atlas already holds, with that record's kind", async () => {
    await stubProviders();
    const h = harness();
    // Another writer stored the paper as a review: a new study record of it would conflict, so the review's is used.
    h.canonical.seedSourceFamily({ familyId: deterministicUuid("seeded-review"), sourceKind: "review",
      identityHash: sha256("seeded"), displayTitle: "A review", identifiers: [{ scheme: "doi", value: "10.0000/synthetic-velmor-c" }] });
    await acceptedLowDose(h);
    expect(h.canonical.snapshot().sourceFamilies.map(({ sourceKind, displayTitle }) => [sourceKind, displayTitle]))
      .toEqual([["review", "A review"]]);
    expect(h.canonical.snapshot().bindings.map(({ locator }) => locator)).toEqual(["doi:10.0000/synthetic-velmor-c"]);
  });

  it("pages ten cards at a time, and shows a card's undecided items only", async () => {
    await stubProviders();
    const h = harness();
    for (let index = 0; index < 11; index += 1) {
      h.later(1);
      await h.save({ ...DOI_CARD, question: `Does zentarine help case ${index + 1}?` }, ["none"]);
    }
    const first = await h.call({ action: "list_findings" });
    expect(first.structured.findings.cards).toHaveLength(10);
    expect(first.structured.findings.cards[0].card).toBe("ARF-0042");
    const cursor = first.structured.findings.nextCursor;
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/u);
    expect(first.text).toContain("More cards wait: call list_findings with the nextCursor.");
    const second = await h.call({ action: "list_findings", cursor });
    expect(second.structured.findings.cards.map(({ card }: { card: string }) => card)).toEqual(["ARF-0052"]);
    expect(second.structured.findings.nextCursor).toBeNull();
    expect((await h.call({ action: "list_findings", cursor: "bm90LWEtY3Vyc29y" })).structured.error?.code)
      .toBe("invalid_request");
  });

  it("names an intent the writer refused, with its code in plain words", async () => {
    await stubProviders();
    const h = harness();
    await acceptedLowDose(h);
    // The owner withdraws F-1001 at version 1 while a correction makes version 2 first: the withdrawal is refused.
    await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1, appliesTo: "Adults on 5 mg",
      note: "It applies to 5 mg only." });
    const stale = prepareAtlasFindingIntent({ schema: "askrigor.atlas-finding-intent.v1", kind: "withdraw",
      publicNumber: "F-1001", version: 1, note: "Withdrawn.",
      decidedWith: { askrigorVersion: "0.1.0", build: "0123abc", protocols: PROTOCOLS } });
    await h.review.recordIntent({
      intentId: deterministicUuid("stale-withdrawal"), intentKind: "withdraw", publicNumber: "F-1001",
      payload: stale.payload, payloadSha256: stale.payloadSha256, ownerReason: null,
      createdAt: "2026-11-04T10:00:00.000Z", retryOfIntentId: null,
    });
    const run = await h.promote();
    expect(run.result.status).toBe("promoted");
    const refused = await h.promote();
    expect(refused.failed.map(({ failureCode }) => failureCode)).toEqual(["ATLAS_VERSION_STALE"]);
    const listed = await h.call({ action: "list_findings" });
    expect(listed.structured.findings.refused).toEqual([expect.objectContaining({ atlasNumber: "F-1001",
      kind: "withdraw", failureCode: "ATLAS_VERSION_STALE", explanation: ATLAS_FAILURE_EXPLANATIONS.ATLAS_VERSION_STALE + "; this withdrawal did not take the finding down; ask for the withdrawal again" })]);
    expect(listed.text.split("\n")[0]).toBe("The Atlas writer refused F-1001's withdraw with ATLAS_VERSION_STALE: the " +
      "version sent was not the finding's latest, or an earlier queued change it depended on failed; inspect the finding again; this withdrawal did not take the finding down; ask for the withdrawal again.");
    const inspect = await h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
    expect(inspect.text).toContain("Refused by the writer: withdraw (ATLAS_VERSION_STALE:");
    // The owner sends the withdrawal again with the latest version: it is the refused one's retry, and leaves the list.
    const retry = await h.call({ action: "withdraw_finding", atlasNumber: "F-1001", version: 2, note: "Withdrawn." });
    expect(retry.structured.outcome).toBe("finding_queued");
    expect((await h.call({ action: "list_findings" })).structured.findings.refused).toEqual([]);
    expect((await h.promote()).result.status).toBe("promoted");
    const repaired = await h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
    expect(repaired.text).not.toContain("Refused by the writer");
    expect(repaired.structured.atlas.intents).not.toContainEqual(expect.objectContaining({ status: "FAILED" }));
  });

  it("names an unreadable refused accept on both card inspections", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE] });
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    h.review.failIntent(intent!.intentId, "CANONICAL_VALUE_INVALID", "2026-11-04T10:00:00.000Z");
    const inspectIntents = h.review.inspectIntents.bind(h.review);
    vi.spyOn(h.review, "inspectIntents").mockImplementation(async (numbers) =>
      (await inspectIntents(numbers)).map((row) => row.intentId === intent!.intentId ? { ...row, payload: null } : row));
    for (const focus of [{}, { finding: 1 }]) {
      const reply = await h.call({ action: "inspect_finding", card: "ARF-0042", ...focus });
      expect(reply.text).toContain("CANONICAL_VALUE_INVALID");
      expect(reply.text).toContain("Accept its card item again");
    }
  });

  it("posts a decision GitHub missed on the next inspect", async () => {
    await stubProviders();
    const h = harness();
    await h.save(VELMOR_CARD, ["full_text_audit", "none"]);
    const cardSha256 = await inspected(h, "ARF-0042", 2);
    h.github.failWhen = ({ method, url }) => method === "POST" && url === `${FINDINGS_ISSUES_ROOT}/42/comments` ? 502 : undefined;
    const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 2, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [] });
    expect(accepted.structured.outcome).toBe("finding_queued");
    expect(accepted.text).toContain("GitHub was not updated yet; the next list or inspect posts the decision to the card.");
    expect(h.github.comments.get(42) ?? []).toEqual([]);
    h.github.failWhen = undefined;
    const inspect = await h.call({ action: "inspect_finding", card: "ARF-0042" });
    expect(inspect.structured.card.githubSynced).toBe(true);
    expect(h.github.comments.get(42)!.map(({ body }) => body.split("\n")[2]))
      .toEqual(["Finding 2: accepted as F-1001, a lead, 4 Nov 2026."]);
    await h.call({ action: "inspect_finding", card: "ARF-0042" });
    expect(h.github.comments.get(42)).toHaveLength(1);
  });
});


describe("Atlas reuse saved on the findings card", () => {
  it("shows only the exact relationships signed by the final check, including later saves, without linking findings", async () => {
    const h = harness();
    const first = await h.save(DOI_CARD, ["full_text_audit"], ["P-1001:updates"]);
    expect(first.status).toBe("saved");
    const second = await h.save(DOI_CARD, ["full_text_audit"], ["F-1002:contradicts"]);
    expect(second.status).toBe("existing_card");
    const inspected = await h.call({ action: "inspect_finding", card: first.card_id });
    expect(inspected.structured.card.atlasBasis).toEqual([
      { number: "P-1001", relation: "updates" }, { number: "F-1002", relation: "contradicts" },
    ]);
    expect(inspected.text).toContain("P-1001 (updates)");
    expect((await h.canonical.readAtlasState({})).links).toEqual([]);
  });
});

describe("claim-specific retraction use through Atlas review and promotion (ARL-0107)", () => {
  it.each([
    ["usable_with_limits", "not_established_for_claim", "supports", "can_support"],
    ["unresolved", "unresolved", "context_only", "uncertain"],
    ["unusable", "confirmed_unusable_for_claim", "context_only", "cannot_support"],
  ] as const)("binds %s without dropping the retraction record", async (claim_use, material_defect, polarity, capability) => {
    await stubProviders();
    const h = harness();
    const card = { ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, sources: ["10.0000/synthetic-retracted"] }] };
    await h.save(card);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    const review = integrityAssessment({ assessed_claim: card.findings[0]!.claim, claim_use, material_defect });
    const reply = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE], confirm: true,
      integrityReviews: [review] });
    expect(reply.structured.outcome, JSON.stringify(reply.structured)).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    expect(h.canonical.snapshot().bindings).toMatchObject([{ polarity, capabilityCeiling: capability,
      limitations: expect.arrayContaining(["retracted", "publication_integrity_use:" + claim_use]) }]);
    expect(h.canonical.snapshot().sourceChecks[0]!.check.retractionStatus).toBe("retracted");
    const [intent] = await h.review.inspectIntents(["F-1001"]);
    expect((intent!.payload as any).sources[0].integrityAssessment).toEqual(review);
  });
  it("rejects assessments for another claim, source or checked status", async () => {
    await stubProviders();
    const h = harness();
    await h.save({ ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, sources: ["10.0000/synthetic-retracted"] }] });
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    for (const wrong of [{ assessed_claim: "A different conclusion." }, { source_identifier: "10.0000/other" },
      { publication_status: "corrected_or_updated" as const }]) {
      const reply = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
        topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE], confirm: true,
        integrityReviews: [integrityAssessment({ assessed_claim: DOI_CARD.findings[0]!.claim, ...wrong })] });
      expect(reply.structured.outcome).toBe("checks_not_passed");
      expect(reply.structured.checks.problems).toContainEqual(expect.objectContaining({ code: "source_conflict" }));
    }
    expect(await h.review.inspectIntents(null)).toEqual([]);
  });
  it("binds a re-check integrity assessment to the latest stored wording, not the old card", async () => {
    await stubProviders();
    const h = harness();
    const card = { ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, sources: ["10.0000/synthetic-retracted"] }] };
    await h.save(card);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    expect((await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE], confirm: true })).structured.outcome)
      .toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const wording = card.findings[0]!.claim + " This is specific to the invented trial.";
    const edit = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      wording, note: "Clarify the finding.", confirm: true });
    expect(edit.structured.outcome, edit.text).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    await h.save(card, ["bounded_absence"]);
    const nextSha = await inspected(h, "ARF-0043", 1);
    const before = await h.review.inspectIntents(null);
    const request = { action: "accept_finding", card: "ARF-0043", finding: 1, cardSha256: nextSha, confirm: true };
    const refused = await h.call({ ...request,
      integrityReviews: [integrityAssessment({ assessed_claim: card.findings[0]!.claim })] });
    expect(refused.structured.outcome, refused.text).toBe("checks_not_passed");
    expect(refused.structured.checks.problems).toContainEqual(expect.objectContaining({
      code: "source_conflict", message: expect.stringContaining("latest wording of F-1001") }));
    expect(await h.review.inspectIntents(null)).toEqual(before);
    const correct = await h.call({ ...request, integrityReviews: [integrityAssessment({ assessed_claim: wording })] });
    expect(correct.structured.outcome, correct.text).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
  });
  it("accepts an integrity-only revision and erases its claim-bearing review with withdrawn wording", async () => {
    await stubProviders();
    const h = harness();
    const card = { ...DOI_CARD, findings: [{ ...DOI_CARD.findings[0]!, sources: ["10.0000/synthetic-retracted"] }] };
    await h.save(card);
    const cardSha256 = await inspected(h, "ARF-0042", 1);
    await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256,
      topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE], confirm: true });
    await h.promote();
    const revision = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      note: "The specific publication dispute has now been assessed.", confirm: true,
      integrityReviews: [integrityAssessment({ assessed_claim: card.findings[0]!.claim })] });
    expect(revision.structured.outcome, JSON.stringify(revision.structured)).toBe("finding_queued");
    expect((await h.promote()).result.status).toBe("promoted");
    const withdrawn = await h.call({ action: "withdraw_finding", atlasNumber: "F-1001", version: 2,
      note: "Remove claim-bearing wording.", eraseWording: true });
    expect(withdrawn.isError).toBe(false);
    await h.promote();
    // Erasure is a separate queued intent after the withdrawal.
    await h.promote();
    const intents = await h.review.inspectIntents(["F-1001"]);
    expect(JSON.stringify(intents)).not.toContain('"integrityAssessment"');
  });
});


it("W57 gives the owner the exact held tag list and its verdict during finding inspection",async()=>{
  await stubProviders();
  const list=[{name:"Invented withheld name",other_names:["Invented alias"]}];
  const h=harness({classifications:{save:async()=>{},effective:async()=>[],inspect:async()=>[],
    inspectTagReadings:async()=>[{findingNumber:1,publicationNumber:"P-1001",declared:list,reading:{tags:list,label:"person"},override:null}]} as AtlasClassificationStore});
  await h.save(DOI_CARD);
  const result=await h.call({action:"inspect_finding",card:"ARF-0042",finding:1});
  expect(result.text).toContain("Invented withheld name");
  expect(result.text).toContain("Invented alias");
  expect(result.text).toContain("verdict: person");
});

it("W113 G: measures the largest valid five-finding tag inspection at the client wire boundary", async () => {
  await stubProviders();
  // Valid distinct four-byte Han characters, exercising the code-point limits, not merely ASCII.
  let cp = 0x20000;
  const name = (length: number) => String.fromCodePoint(cp++).repeat(length);
  const list = () => Array.from({ length: 5 }, () => ({ name: name(40),
    other_names: Array.from({ length: 10 }, () => name(60)) }));
  const rows = Array.from({ length: 5 }, (_, i) => ({ findingNumber: i + 1, publicationNumber: `P-${990001+i}`,
    declared: list(), reading: { tags: list(), label: "person" }, override: list() }));
  for (const row of rows) for (const tags of [row.declared, row.reading.tags, row.override]) {
    const problems: string[] = [];
    expect(tagsOf(tags, problems)).toEqual(tags);
    expect(problems).toEqual([]);
  }
  const h = harness({ classifications: { save: async () => {}, effective: async () => [], inspect: async () => [],
    inspectTagReadings: async () => rows } as AtlasClassificationStore });
  const card = { ...DOI_CARD, findings: Array.from({ length: 5 }, (_, i) => ({ ...DOI_CARD.findings[0]!,
    claim: `Invented distinct result ${String.fromCharCode(65+i)} in a synthetic trial.` })) };
  await h.save(card);
  const selector = { card: "ARF-0042" };
  const maxes: Array<{chatGpt:boolean; pages:number; visible:number; wire:number}> = [];
  for (const chatGpt of [true,false]) {
    const auth = {...owner(), ...(chatGpt ? {_meta:{"openai/test":true}} : {})};
    let request: Record<string,unknown> = {action:"inspect_finding",...selector};
    let start = 0, view = "", pages = 0, visible = 0, wire = 0;
    const fragments: string[] = [];
    for (;;) {
      const raw = await h.callRaw(request,auth);
      const data = researchContributionReviewRuntimeOutputSchema.parse(raw.structuredContent);
      expect(data.ok).toBe(true);
      expect(data.outcome).toBe("finding_inspected");
      expect(data.canonicalEvidenceChangedByThisCall).toBe(false);
      const page = data.inspectionPage!;
      expect(page).toBeDefined();
      visible = Math.max(visible,clientResultBytes(raw));
      wire = Math.max(wire,Buffer.byteLength(JSON.stringify(resultForClient("review_research_contribution",raw,chatGpt))));
      expect(visible).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES-1024);
      expect(wire).toBeLessThanOrEqual(chatGpt ? MCP_RESULT_MAX_BYTES-1024 : 150_000);
      expect(page.byteStart).toBe(start);
      if (pages === 0) view=page.viewSha256;
      expect(page.viewSha256).toBe(view);
      expect(Buffer.byteLength(page.json)).toBe(page.byteEndExclusive-start);
      fragments.push(page.json);
      start=page.byteEndExclusive;
      pages++;
      expect(pages).toBeLessThan(30);
      if (page.nextCall === undefined) {expect(start).toBe(page.totalBytes);break;}
      const {later_inputs,...ordinary}=page.nextCall;
      expect(ordinary).toEqual({action:"inspect_finding",...selector});
      request={...ordinary,...later_inputs};
      if(pages===1) {
        const bad=await h.callRaw({...request,reviewPage:{...later_inputs.reviewPage,byteStart:start+1}},auth);
        expect(bad.isError).toBe(true);
        const original=rows[0]!.declared[0]!.name;
        rows[0]!.declared[0]!.name=name(40);
        try {
          const stale=await h.callRaw(request,auth);
          expect(stale.structuredContent?.error).toMatchObject({code:"payload_mismatch"});
        } finally {rows[0]!.declared[0]!.name=original;}
      }
    }
    const joined=fragments.join("");
    expect(sha256(joined)).toBe(view);
    const {selector: selected,result:raw}=JSON.parse(joined);
    expect(selected).toEqual(selector);
    expect(raw.structuredContent.outcome).toBe("finding_inspected");
    expect(raw.structuredContent.card.items.filter((item:{item:string})=>item.item==="finding")).toHaveLength(5);
    const text=raw.content[0].text;
    for(const row of rows) for(const tags of [row.declared,row.reading.tags,row.override]) expect(text).toContain(JSON.stringify(tags));
    expect(clientResultBytes(raw)).toBeGreaterThan(MCP_RESULT_MAX_BYTES);
    maxes.push({chatGpt,pages,visible,wire});
  }
  console.info("W113 G paged largest inspection",JSON.stringify(maxes));
});

it("adds, replaces and removes official warnings only by accepted version, with distinct reader and chooser", async () => {
  vi.stubEnv("ASKRIGOR_OFFICIAL_WARNINGS", "enabled");
  await stubProviders();
  const h = harness({ warnings: true });
  const original = { entries: [{ status: "not_looked_for" }], read_by: "ai", chosen_by: "person" };
  await h.save(DOI_CARD);
  const sha = await inspected(h, "ARF-0042", 1);
  const refused = await h.call({ action: "edit_finding", card: "ARF-0042", finding: 1, cardSha256: sha, official_warnings: original });
  expect(refused.text).toMatch(/review the finding first, then add the warnings/i);
  const accepted = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256: sha,
    topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome", numbers: [LOW_DOSE] });
  expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
  expect((await h.promote()).result.status).toBe("promoted");
  const edit = (version: number, official_warnings: unknown) => h.call({ action: "edit_finding", atlasNumber: "F-1001",
    version, note: "Official warnings declaration corrected.", official_warnings });
  const inspect = () => h.call({ action: "inspect_finding", atlasNumber: "F-1001" });
  const unauthorized = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
    note: "Not authorized", official_warnings: original }, owner("auth0|other"));
  expect(unauthorized.isError).toBe(true);
  const added = await edit(1, original);
  expect(added.structured.outcome, added.text).toBe("finding_queued");
  expect((await h.promote()).result.status).toBe("promoted");
  expect((await inspect()).structured.atlas.officialWarnings).toEqual({ entries: original.entries, reviewer: { read_by: "ai", chosen_by: "person" } });
  const replacement = { entries: [{ status: "none_found", where: "Example regulator" }], read_by: "person", chosen_by: "ai" };
  expect((await edit(1, replacement)).isError).toBe(true);
  const replaced = await edit(2, replacement);
  expect(replaced.structured.outcome, replaced.text).toBe("finding_queued");
  expect((await h.promote()).result.status).toBe("promoted");
  expect((await inspect()).structured.atlas.officialWarnings).toEqual({ entries: replacement.entries, reviewer: { read_by: "person", chosen_by: "ai" } });
  vi.stubEnv("ASKRIGOR_OFFICIAL_WARNINGS", "off");
  const before = h.canonical.snapshot();
  for (const value of [original, null, {entries:[{status:"invalid"}]}]) {
    const denied = await edit(3, value);
    expect(denied.isError).toBe(true);
    expect(denied.text).toContain("Official warnings are switched off; leave them out of this edit.");
    expect(h.canonical.snapshot()).toEqual(before);
  }
  const ordinary = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 3,
    appliesTo: "Adults in the invented trial.", correction: false });
  expect(ordinary.structured.outcome, ordinary.text).toBe("finding_queued");
  expect((await h.promote()).result.status).toBe("promoted");
  expect((await inspect()).structured.atlas.officialWarnings).toEqual({ entries: replacement.entries, reviewer: { read_by: "person", chosen_by: "ai" } });
  // Simulate a historical declaration that still satisfies the stored shape but fails today's display validation.
  const reader = h.canonical.readAtlasState.bind(h.canonical);
  const spy = vi.spyOn(h.canonical, "readAtlasState").mockImplementation(async query => {
    const state = await reader(query);
    return {...state, findings: state.findings.map(f => ({...f, versions: f.versions.map(v => ({
      ...v, content: {...v.content, research: {...v.content.research,
        official_warnings: {entries: [{status: "none_found" as const, where: "Contact example@medicine.example"}]}}},
    }))}))};
  });
  try {
    const hidden = await inspect();
    expect(hidden.text).toContain("F-1001: saved official warnings are not displayed");
    expect(hidden.text).toContain("contact-details check");
    expect(hidden.text).not.toContain("example@medicine.example");
    expect(hidden.text).toContain("the declaration can be corrected or removed only while official warnings are on");
    expect(hidden.text).not.toContain("Inspect and correct or remove the declaration");
    const delivered = await h.callDelivered({ action: "inspect_finding", atlasNumber: "F-1001" });
    expect(delivered.structured.ai_guidance.join(" ")).toContain("only while official warnings are on");
    vi.stubEnv("ASKRIGOR_OFFICIAL_WARNINGS", "enabled");
    const enabled = await inspect();
    expect(enabled.text).toContain("Inspect and correct or remove the declaration");
    expect(enabled.text).not.toContain("only while official warnings are on");
  } finally { spy.mockRestore(); }
  vi.stubEnv("ASKRIGOR_OFFICIAL_WARNINGS", "enabled");
  const removed = await edit(4, null);
  expect(removed.structured.outcome, removed.text).toBe("finding_queued");
  expect((await h.promote()).result.status).toBe("promoted");
  expect((await inspect()).structured.atlas).not.toHaveProperty("officialWarnings");
});

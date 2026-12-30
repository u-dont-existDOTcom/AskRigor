import { request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  AtlasFindingPromotionRunner,
  InMemoryAtlasCanonicalStore,
  InMemoryAtlasGlanceRows,
  InMemoryAtlasPageSource,
  InMemoryAtlasPlacements,
  InMemoryAtlasPromotionStore,
  InMemoryAtlasPublicationStore,
  InMemoryAtlasReports,
  InMemoryAtlasReviewStore,
  PostgresAtlasPageSource,
  RESEARCH_USE_NOTICE_VERSION,
  deterministicUuid,
  prepareAtlasFindingIntent,
  sha256,
  type AtlasClaimSourceStore,
  type AtlasPageSource,
  type AtlasPublicationRoute,
  type AtlasPublicationStore,
  type AtlasReviewStore,
} from "@askrigor/evidence-repository";

import {
  AtlasChangeSignal,
  announcingClaimSourceStore,
  announcingPublicationStore,
  announcingReviewStore,
} from "../apps/research-mcp/src/atlas/change-signal.js";
import { glanceOf, loadAtlasHealth, loadAtlasSubcategory, renderAtlasHealth, renderAtlasSubcategory }
  from "../apps/research-mcp/src/atlas/health-pages.js";
import { HEALTH, ATLAS_CATEGORIES, ATLAS_READER_CATEGORIES, ATLAS_PLACE_KEYS, atlasPlaceOf, categoryOf, subcategoryOf } from "../apps/research-mcp/src/atlas/health-tree.js";
import { AtlasPlacementReview } from "../apps/research-mcp/src/atlas/placement-review.js";
import { ATLAS_MAP_TOPIC_FINDINGS, NOT_CHECKED_LABEL, sourceIdentifierOf, loadAtlasFindings, loadAtlasHome, loadAtlasMap, loadAtlasSearch,
  loadAtlasTopics, loadAtlasTopic, loadAtlasSearchIndex, searchAtlasIndex, searchTextsOf, type AtlasSearchIndex,
  type ShownFinding } from "../apps/research-mcp/src/atlas/page-data.js";
import { AI_LABEL, ATLAS_CSS, NEEDS_CHECKING_LABEL, atlasStylesheetPath, atlasPageProblems, clusterLayout, escapeHtml, findingPath, mapRadius, percent, sourceLink,
  renderAtlasMap, renderAtlasNotFound, renderAtlasSearch, renderAtlasFindings, renderAtlasTopic, wrapWords } from "../apps/research-mcp/src/atlas/pages.js";
import { STRENGTH_RULE, claimStrength } from "../apps/research-mcp/src/atlas/strength.js";
import { atlasSearchMatch, atlasSearchQuery, atlasSearchWords, atlasSearchFold, foldAtlasSearchTexts,
  type AtlasSearchText } from "../apps/research-mcp/src/atlas/search.js";
import {
  ATLAS_PAGE_HEADERS,
  AtlasPageCache,
  atlasRouteOf,
  createAtlasPagesHandler,
  createAtlasPagesHandlerFromEnv,
  type AtlasPagesHandler,
  type RenderedAtlasPage,
} from "../apps/research-mcp/src/atlas/pages-http.js";
import { AtlasCardPublisher, planCardPublication, publishedFindingOf } from "../apps/research-mcp/src/atlas/publication.js";
import { AtlasKeptReview } from "../apps/research-mcp/src/atlas/kept-review.js";
import { challengeMarker } from "../apps/research-mcp/src/atlas/challenge-review.js";
import {
  CHALLENGES_PATH, KEPT_FOR_RESEARCH_LINE, QUICK_ANSWER_MISSES_IT, SHOWN_AS_A_CHALLENGE, renderAtlasFinding
} from "../apps/research-mcp/src/atlas/pages.js";
import { loadAtlasChallenges, loadAtlasFinding, loadAtlasSitemap } from "../apps/research-mcp/src/atlas/page-data.js";
import { ATLAS_READER_TEXTS, readerEvidenceDigest, readerFindingDigest, readerSummaryNotices, type AtlasReaderText } from "../apps/research-mcp/src/atlas/reader-texts.js";
import { atlasPagesEnabledFromEnv, atlasShowSavedFindingsFromEnv } from "../apps/research-mcp/src/config.js";
import {
  findingsCardDigest,
  findingsCardSchema,
  withoutYouTubeData,
  type StoredFinding,
} from "../apps/research-mcp/src/findings/card.js";
import type { FindingsRecord, FindingsSaveAccount } from "../apps/research-mcp/src/findings/service.js";
import { createTokenBucketLimiter } from "../apps/research-mcp/src/rate-limit.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { CARD as HIP_CARD } from "./helpers/findings-fixtures.js";
import { withClearedTags } from "./helpers/atlas-person-fixtures.js";
import { LOW_DOSE_CARD, VELMOR_CARD } from "./helpers/atlas-scenario.js";

// Decision 171, section 4C: the public Atlas pages, rendered on the server from the publications (part B) and the
// accepted findings (phase 2). Everything here is synthetic: Velmor syndrome, zentarine, the trials and their
// identifiers (10.0000/ marks synthetic DOIs) are invented.

const FREE: FindingsSaveAccount = { mode: "FREE_CONTRIBUTOR", noticeVersion: RESEARCH_USE_NOTICE_VERSION };
const SAVED_AT = "2026-11-04T09:00:00.000Z";
const CSP = "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; " +
  "base-uri 'none'; object-src 'none'";

/** An accepted finding's usual answer, which its page shows (plan 2026-11-02-atlas-finding-pages-in-context.md). */
const CANONICAL_USUAL_ANSWER = "CANONICALUSUALANSWER a quick answer calls it gentle.";

/** What no page may ever hold. */
const NEVER = {
  answerQuote: "ANSWERQUOTESENTINEL the answer's own sentence",
  surface: "/mcp/claude",
  model: "Example Model 2026-08-06",
  build: "0123abc",
  ownerReason: "OWNERREASONSENTINEL it overstates the trial",
  heldEmail: "zentarine.trials@example.com",
  rejected: "REJECTEDSENTINEL",
  unpublished: "UNPUBLISHEDSENTINEL",
  pending: "PENDINGSENTINEL",
  cardWording: "CARDWORDINGSENTINEL",
  withdrawnClaim: "WITHDRAWNCLAIMSENTINEL",
  videoFinding: "VIDEOFINDINGSENTINEL",
  olderVideoFinding: "OLDERVIDEOSENTINEL",
  video: "dQw4w9WgXcQ",
  whoElse: "WHOELSESENTINEL",
  whatItChanges: "WHATITCHANGESSENTINEL",
} as const;

function recordOf(card: object, options: { cardNumber?: number; olderFindings?: StoredFinding[] } = {}): FindingsRecord {
  const parsed = findingsCardSchema.parse(card);
  const stored = withoutYouTubeData(parsed);
  return {
    schema: "askrigor.findings-card.v1",
    card: { ...stored.card, findings: [...stored.card.findings, ...(options.olderFindings ?? [])] },
    card_sha256: findingsCardDigest(parsed),
    stamp: {
      saved_at: SAVED_AT,
      askrigor_version: "0.1.0",
      askrigor_build: NEVER.build,
      protocols: [{ name: "HRP", version: "20.6.32", sha256: "a".repeat(64) }],
      tool_catalog_sha256: "c".repeat(64),
      surface: NEVER.surface,
      reported_model_unverified: NEVER.model,
      research: { finalized_at: SAVED_AT, depth: "standard", status: "ready" },
    },
  };
}

/** A card of one finding: VELMOR_CARD's first, with its claim and anything else replaced. */
function oneFindingCard(claim: string, overrides: Record<string, unknown> = {}) {
  return { ...VELMOR_CARD, findings: [{ ...VELMOR_CARD.findings[0]!, claim, ...overrides }] };
}

const MADE_WITH = {
  askrigorVersion: "0.2.0",
  build: "unknown",
  protocols: [{ name: "HRP", version: "20.6.32", sha256: sha256("synthetic-hrp") }],
  depth: "standard",
  status: "complete",
};
const DECIDED_WITH = { askrigorVersion: "0.2.0", build: "unknown", protocols: MADE_WITH.protocols };
const TREMOR = {
  outcome: "tremor score halved", better: "more", option: "zentarine 20 mg", option_events: 60, option_total: 240,
  comparator: "placebo", comparator_events: 36, comparator_total: 240, follow_up: "12 weeks", nnt: 10,
};

/** An accept intent's payload, as the owner's accept_finding records it. */
function acceptPayload(options: {
  wording: string;
  cardWording?: string;
  topicLabel?: string;
  numbers?: unknown[];
  identifiers?: Array<{ scheme: string; value: string }>;
  lead?: boolean;
  certainty?: string;
}) {
  const accepted = sha256(`accepted:${options.wording}`);
  const lead = options.lead === true;
  return {
    schema: "askrigor.atlas-finding-intent.v1",
    kind: "accept",
    entryKind: lead ? "lead" : "finding",
    leadOrigin: lead ? "unverified_finding" : null,
    editedAtAcceptance: options.cardWording !== undefined,
    topic: { key: "velmor-syndrome", label: options.topicLabel ?? "Velmor syndrome (invented)" },
    question: "Does zentarine ease the hand tremor of Velmor syndrome in adults?",
    content: {
      wording: options.wording,
      appliesTo: "Adults with Velmor syndrome",
      certainty: options.certainty ?? "moderate",
      usualAnswer: CANONICAL_USUAL_ANSWER,
      whyNotUsual: "Quick answers miss the trial's numbers.",
      whatWouldChangeIt: "A second trial of similar size.",
      whoElse: `${NEVER.whoElse} adults weighing zentarine.`,
      whatItChanges: `${NEVER.whatItChanges} the dose matters.`,
      tags: [],
      verifiedBases: lead ? [] : ["full_text_audit"],
      numbers: options.numbers ?? [],
      kind: "effect",
      subject: "zentarine",
      subjectType: "supplement",
      direction: "benefit",
    },
    sources: [{
      kind: "study",
      identifiers: options.identifiers ?? [{ scheme: "doi", value: `10.0000/synthetic-${sha256(options.wording).slice(0, 8)}` }],
      check: {
        provider: "crossref", title: "An invented trial", publishedYear: 2025, retractionStatus: "none_found",
        notices: [], ownerConfirmed: false, envelopeSha256: sha256(`envelope:${options.wording}`),
        checkedAt: "2026-11-04T08:00:00.000Z",
      },
    }],
    wordingKeys: {
      card: options.cardWording === undefined ? accepted : sha256(`card:${options.cardWording}`),
      accepted,
    },
    researchCheckedOn: "2026-11-03",
    madeWith: MADE_WITH,
  };
}

/** The Atlas in memory: publications, the owner's review store, the canonical store and its runner. */
function atlas() {
  const publications = new InMemoryAtlasPublicationStore();
  const review = new InMemoryAtlasReviewStore();
  const canonical = new InMemoryAtlasCanonicalStore();
  let instant = Date.parse("2026-11-04T10:00:00.000Z");
  const tick = () => new Date(instant += 60_000).toISOString();
  const runner = new AtlasFindingPromotionRunner(new InMemoryAtlasPromotionStore(review, canonical), { now: tick });
  let sequence = 0;
  const intentId = () => deterministicUuid(`atlas-pages-test:${sequence++}`);
  const promote = async () => {
    const run = await runner.promoteAccepted();
    expect(run.failed).toEqual([]);
    expect(run.result.status).toBe("promoted");
  };
  /** Accepts a finding into the canonical Atlas; returns its F number. */
  const accept = async (cardNumber: number, payload: ReturnType<typeof acceptPayload>) => {
    const prepared = prepareAtlasFindingIntent(payload);
    const decided = await review.decide({
      reviewerRole: "primary",
      cardNumber, itemKind: "finding", itemNumber: 1, decision: payload.entryKind === "lead" ? "accepted_as_lead" : "accepted",
      cardSha256: sha256(`card:${cardNumber}`), ownerReason: null, decidedAt: tick(),
      intent: { intentId: intentId(), ...prepared }, recheckedPublicNumber: null,
    });
    await promote();
    return decided.publicNumber!;
  };
  /** Records and applies a later intent: a link, a withdrawal. */
  const record = async (payload: Record<string, unknown>) => {
    const prepared = prepareAtlasFindingIntent({ schema: "askrigor.atlas-finding-intent.v1", ...payload });
    const intent = prepared.payload;
    if (intent.kind === "accept" || intent.kind === "recheck") throw new Error("not recorded this way");
    await review.recordIntent({
      intentId: intentId(), intentKind: intent.kind, publicNumber: intent.publicNumber, payload: intent,
      payloadSha256: prepared.payloadSha256, ownerReason: null, createdAt: tick(), retryOfIntentId: null,
    });
    await promote();
  };
  /** Publishes a card's eligible findings as the save path does; returns the publications by finding number. */
  const publish = async (cardNumber: number, record: FindingsRecord, store: AtlasPublicationStore = publications) => {
    const plan = planCardPublication({ record, setAside: false, route: { route: "save", account: FREE } });
    expect(plan.problems).toEqual([]);
    const rows = await store.publish({
      cardNumber, cardSha256: record.card_sha256, findings: plan.drafts, publishedAt: tick(), revive: false,
    });
    return { rows, leftOut: plan.leftOut };
  };
  return { publications, review, canonical, tick, accept, record, publish };
}

/**
 * The fixture every page test reads: unreviewed, edited, accepted, contested, lead, held, rejected, unpublished,
 * pending and withdrawn-after-acceptance findings, with what must never show in each.
 */
async function fixture() {
  const store = atlas();
  const p = (rows: Awaited<ReturnType<typeof store.publish>>["rows"], finding = 1) =>
    rows.find(({ findingNumber }) => findingNumber === finding)!.publicationNumber;

  // An unreviewed card of two findings (an effect with numbers, a search that found nothing); its third finding, drawn
  // from a video's comments, never reaches the stored card, and an older stored finding backed by videos is left out.
  const main = await store.publish(4242, recordOf({
    ...VELMOR_CARD,
    findings: [
      { ...VELMOR_CARD.findings[0]!, answer_quote: NEVER.answerQuote },
      VELMOR_CARD.findings[1]!,
      { ...VELMOR_CARD.findings[0]!, claim: `${NEVER.videoFinding} from comments.`, sources: [NEVER.video],
        tags: ["community_checked"] },
    ],
  }, {
    olderFindings: [{ ...recordOf(VELMOR_CARD).card.findings[0]!, claim: `${NEVER.olderVideoFinding} older.`,
      youtube_videos: 2 }],
  }));
  expect(main.leftOut).toEqual([{ findingNumber: 3, reason: "youtube_comments" }]);
  const effect = p(main.rows, 1);
  const nothingFound = p(main.rows, 2);

  // Another topic, unreviewed.
  const hip = p((await store.publish(4300, recordOf(HIP_CARD))).rows);

  // Edited at acceptance: the card's wording is replaced by the owner's.
  const editedCard = await store.publish(4244, recordOf(oneFindingCard(
    `${NEVER.cardWording}: zentarine 20 mg halved the tremor score in 60 of 240 against 36 of 240 on placebo.`)));
  const editedWording = "Accepted wording: in one invented trial, zentarine 20 mg halved the tremor score in 60 of 240 " +
    "against 36 of 240 on placebo over 12 weeks.";
  const editedNumber = await store.accept(4244, acceptPayload({
    wording: editedWording,
    cardWording: "card",
    numbers: [TREMOR],
    identifiers: [{ scheme: "doi", value: "10.0000/synthetic-velmor-a" }, { scheme: "pmid", value: "40123456" }],
  }));
  await store.publications.decide({ cardNumber: 4244, findingNumber: 1, state: "edited", atlasNumber: editedNumber,
    decidedAt: store.tick() });

  // Accepted as the card gives it.
  const lowDose = p((await store.publish(4243, recordOf(LOW_DOSE_CARD))).rows);
  const lowDoseNumber = await store.accept(4243, acceptPayload({
    wording: LOW_DOSE_CARD.findings[0]!.claim, certainty: "low",
    identifiers: [{ scheme: "pmid", value: "40123456" }],
  }));
  await store.publications.decide({ cardNumber: 4243, findingNumber: 1, state: "accepted", atlasNumber: lowDoseNumber,
    decidedAt: store.tick() });

  // The two contradict each other on the dose: both are contested.
  await store.record({ kind: "link", publicNumber: editedNumber, relation: "contradicts", toPublicNumber: lowDoseNumber,
    disagreement: "dose", rationale: "LINKRATIONALESENTINEL the doses differ.", decidedWith: DECIDED_WITH });

  // A lead: reviewed, no verified basis.
  const leadClaim = "LEADCLAIM zentarine may ease the voice tremor, though no trial measured it.";
  const lead = p((await store.publish(4247, recordOf(oneFindingCard(leadClaim)))).rows);
  const leadNumber = await store.accept(4247, acceptPayload({ wording: leadClaim, lead: true }));
  await store.publications.decide({ cardNumber: 4247, findingNumber: 1, state: "accepted", atlasNumber: leadNumber,
    decidedAt: store.tick() });

  // Withdrawn after acceptance, with a public note.
  const withdrawnClaim = `${NEVER.withdrawnClaim} zentarine cured the tremor in every adult.`;
  const withdrawn = p((await store.publish(4246, recordOf(oneFindingCard(withdrawnClaim)))).rows);
  const withdrawnNumber = await store.accept(4246, acceptPayload({ wording: withdrawnClaim }));
  await store.publications.decide({ cardNumber: 4246, findingNumber: 1, state: "accepted", atlasNumber: withdrawnNumber,
    decidedAt: store.tick() });
  await store.record({ kind: "withdraw", publicNumber: withdrawnNumber, version: 1,
    note: "WITHDRAWNNOTE A later audit found the counts were misread.", decidedWith: DECIDED_WITH });

  // Held: its claim holds an email address.
  const heldCard = await store.publish(4248, recordOf(oneFindingCard(`Write to ${NEVER.heldEmail} for the protocol.`)));
  expect(heldCard.rows[0]!.state).toBe("held");
  // Rejected.
  const rejected = p((await store.publish(4249, recordOf(oneFindingCard(`${NEVER.rejected} zentarine claim.`)))).rows);
  await store.publications.decide({ cardNumber: 4249, findingNumber: 1, state: "rejected", atlasNumber: null,
    decidedAt: store.tick() });
  // Unpublished by the owner, with a private reason.
  const unpublished = p((await store.publish(4250, recordOf(oneFindingCard(`${NEVER.unpublished} zentarine claim.`)))).rows);
  await store.publications.withdraw({ reason: "owner_unpublished", publicationNumbers: [unpublished],
    ownerReason: NEVER.ownerReason, withdrawnAt: store.tick() });
  // Accepted, but its F number is not written yet (the promotion timer has not run).
  const pending = p((await store.publish(4251, recordOf(oneFindingCard(`${NEVER.pending} zentarine claim.`)))).rows);
  await store.publications.decide({ cardNumber: 4251, findingNumber: 1, state: "accepted", atlasNumber: "F-1999",
    decidedAt: store.tick() });

  const source = new InMemoryAtlasPageSource({ publications: store.publications, canonical: store.canonical });
  return {
    store,
    source,
    shown: { effect, nothingFound, hip, edited: p(editedCard.rows), lowDose, lead },
    hidden: { held: p(heldCard.rows), rejected, unpublished, pending, withdrawn },
    numbers: { edited: editedNumber, lowDose: lowDoseNumber, lead: leadNumber, withdrawn: withdrawnNumber },
    editedWording,
  };
}

// Serving -----------------------------------------------------------------------------------------------------------

const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

async function serve(handler: AtlasPagesHandler): Promise<string> {
  const server = createAskRigorHttpServer({ publicServerEnabled: false, atlasPagesHandler: handler });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  closers.push(() => new Promise<void>((resolve, reject) => server.close((error) => error === undefined ? resolve() : reject(error))));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function pages(source: AtlasPageSource, options: Partial<Parameters<typeof createAtlasPagesHandler>[0]> = {}) {
  return createAtlasPagesHandler({ enabled: true, source, signal: new AtlasChangeSignal(), ...options });
}

async function text(base: string, path: string, init?: RequestInit) {
  const response = await fetch(`${base}${path}`, init);
  return { response, body: await response.text() };
}

/** A raw request, for what fetch will not send (a GET with a body). */
function raw(base: string, path: string, headers: Record<string, string>, body?: string) {
  return new Promise<{ status: number; headers: Record<string, string | string[] | undefined> }>((resolve, reject) => {
    const url = new URL(base);
    const outgoing = httpRequest({ host: url.hostname, port: url.port, path, method: "GET", headers }, (response) => {
      response.resume();
      response.on("end", () => resolve({ status: response.statusCode!, headers: response.headers }));
    });
    outgoing.on("error", reject);
    outgoing.end(body);
  });
}

function expectPageHeaders(response: Response) {
  expect(ATLAS_PAGE_HEADERS["Content-Security-Policy"]).toBe(CSP);
  expect(response.headers.get("content-security-policy")).toBe(CSP);
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  expect(response.headers.get("x-frame-options")).toBe("DENY");
  expect(response.headers.get("set-cookie")).toBeNull();
}

// Rendering ---------------------------------------------------------------------------------------------------------

it("links to Support AskRigor in the shared Atlas footer", () => {
  const html = renderAtlasNotFound();
  const footer = /<footer\b[^>]*>([\s\S]*?)<\/footer>/u.exec(html)?.[1];
  expect(footer).toContain('<a href="https://askrigor.com/support">Support AskRigor</a>');
});

it.each([
  ["front page", "/atlas", 200],
  ["findings list", "/atlas/findings", 200],
  ["finding page", "finding", 200],
  ["not-found page", "/atlas/findings/P-999999", 404],
] as const)("offers crisis help on the %s", async (_name, path, status) => {
  const { source, shown } = await fixture();
  const base = await serve(pages(source));
  const { response, body } = await text(base, path === "finding" ? `/atlas/findings/${shown.effect}` : path);
  expect(response.status).toBe(status);
  const nav = /<nav aria-label="Atlas navigation"><ul class="nav-list">([\s\S]*?)<\/ul><\/nav>/u.exec(body)?.[1];
  expect(nav?.trimEnd()).toMatch(/<li><a href="https:\/\/askrigor\.com\/">AskRigor home<\/a><\/li>\s*<li><a href="#help">Crisis help<\/a><\/li>$/u);
  expect(body.match(/id="help"/gu)).toHaveLength(1);
  const box = /<aside id="help" class="shell" tabindex="-1" aria-label="Crisis help">([\s\S]*?)<\/aside>/u.exec(body);
  expect(box?.[0]).toBe('<aside id="help" class="shell" tabindex="-1" aria-label="Crisis help">' +
    '<p class="notice">If you are thinking about suicide or hurting yourself, you don’t have to face it alone: ' +
    '<a href="https://www.iasp.info/crisis-centres-helplines/" rel="noreferrer">look for a helpline in your country</a>. ' +
    'If you are in immediate danger, call your local emergency number or go to the nearest hospital.</p></aside>');
  expect(box?.[1]).not.toMatch(/\d/u);
  expect(box!.index).toBeGreaterThan(body.indexOf("</main>"));
  expect(box!.index + box![0].length).toBeLessThan(body.indexOf("<footer"));
});

describe("the finding pages", () => {
  it("show an unreviewed finding with the exact label, its numbers worked out and its sources as built links", async () => {
    const { source, shown } = await fixture();
    const base = await serve(pages(source));
    const { response, body } = await text(base, `/atlas/findings/${shown.effect}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(body).toContain(`<p class="status-label">${NOT_CHECKED_LABEL}</p>`);
    expect(NOT_CHECKED_LABEL).toBe("Not checked by supervisors yet");
    expect(body).toContain(escapeHtml(VELMOR_CARD.findings[0]!.claim));
    // Each group's count and size, the rates and the numbers needed, worked out from the counts.
    for (const fragment of [
      "<strong>tremor score halved</strong>, over 12 weeks (more is better)",
      "<td>60 of 240</td><td>25</td>", "<td>36 of 240</td><td>15</td>",
      "<strong>Number needed to treat: 10</strong>",
      "About 1 in 10 more people had this outcome with zentarine 20 mg than with placebo.",
      "<strong>nausea</strong>, over 12 weeks (fewer is better)",
      "<td>24 of 240</td><td>10</td>", "<td>12 of 240</td><td>5</td>",
      "<strong>Number needed to harm: 20</strong>",
    ]) {
      expect(body).toContain(fragment);
    }
    expect(body).toContain("<dt>How sure</dt><dd>Moderate");
    expect(body).toContain("<dt>Whom it applies to</dt><dd>Adults with Velmor syndrome</dd>");
    expect(body).toContain("<dt>Kind</dt><dd>An effect</dd>");
    expect(body).toContain("<dt>Subject</dt><dd>zentarine (supplement)</dd>");
    expect(body).toContain("<dt>Direction</dt><dd>Benefit</dd>");
    expect(body).toContain(escapeHtml(VELMOR_CARD.findings[0]!.why_not_usual));
    expect(body).toContain(escapeHtml(VELMOR_CARD.findings[0]!.what_would_change_it));
    expect(body).toContain('<a href="https://doi.org/10.0000/synthetic-velmor-a">DOI 10.0000/synthetic-velmor-a</a>');
    expect(body).toContain('Saved <time datetime="2026-11-04">4 Nov 2026</time>');
    expect(body).toContain("AskRigor 0.1.0");
    expect(body).toContain('<a href="/atlas/topics/velmor-syndrome">Velmor syndrome</a>');
    expect(body).not.toContain("Atlas number");

    const searched = await text(base, `/atlas/findings/${shown.nothingFound}`);
    expect(searched.body).toContain('<h2 id="searches">What was searched</h2>');
    expect(searched.body).not.toContain("What was searched, and found nothing");
    expect(searched.body).toContain("<strong>PubMed</strong>: <code>zentarine voice tremor</code>");
    expect(searched.body).toContain("<dt>Kind</dt><dd>Searched for, nothing found</dd>");
    expect(searched.body).not.toContain("The numbers");
  });

  it("show an accepted or edited finding as its F number's current version, never the card's wording", async () => {
    const { source, shown, numbers, editedWording } = await fixture();
    const base = await serve(pages(source));
    const edited = await text(base, `/atlas/findings/${shown.edited}`);
    expect(edited.response.status).toBe(200);
    expect(edited.body).toContain(escapeHtml(editedWording));
    expect(edited.body).not.toContain(NEVER.cardWording);
    expect(edited.body).not.toContain(`<p class="status-label">${NOT_CHECKED_LABEL}</p>`);
    expect(edited.body).toContain(`Atlas number ${numbers.edited}`);
    expect(edited.body).toMatch(/Checked by supervisors <time datetime="2026-11-04">4 Nov 2026<\/time>/u);
    expect(edited.body).toContain('Research last checked <time datetime="2026-11-03">3 Nov 2026</time>');
    // The canonical version's sources, one family with both its identifiers, and its own numbers and version.
    expect(edited.body).toContain('<a href="https://doi.org/10.0000/synthetic-velmor-a">DOI 10.0000/synthetic-velmor-a</a> · ' +
      '<a href="https://pubmed.ncbi.nlm.nih.gov/40123456/">PMID 40123456</a>');
    expect(edited.body).toContain("<strong>Number needed to treat: 10</strong>");
    expect(edited.body).toContain("AskRigor 0.2.0");
    // The canonical topic, with its accepted label.
    expect(edited.body).toContain('<a href="/atlas/topics/velmor-syndrome">Velmor syndrome (invented)</a>');
    // Contested: it names the other finding, its page and what they disagree on.
    expect(edited.body).toContain('<p class="status-label">Contested</p>');
    expect(edited.body).toContain(`<a href="/atlas/findings/${shown.lowDose}">${shown.lowDose}</a> disagrees with it on the dose.`);
    const lowDose = await text(base, `/atlas/findings/${shown.lowDose}`);
    expect(lowDose.body).toContain(`<a href="/atlas/findings/${shown.edited}">${shown.edited}</a> disagrees with it on the dose.`);
    expect(lowDose.body).toContain("<dt>How sure</dt><dd>Low");

    const lead = await text(base, `/atlas/findings/${shown.lead}`);
    expect(lead.body).toContain('<p class="status-label">Lead</p>');
    expect(lead.body).toContain("AskRigor kept this finding as a lead on <time");
    expect(lead.body).toContain("Its review process uses AI. No verified basis backs it yet.");
    expect(lead.body).toContain(`Atlas number ${numbers.lead}`);
  });

  it("open with the question its research answered, then the usual answer and the card's other findings", async () => {
    const { source, shown } = await fixture();
    const base = await serve(pages(source));
    const { body } = await text(base, `/atlas/findings/${shown.effect}`);
    const at = (fragment: string) => {
      const index = body.indexOf(fragment);
      expect(index, fragment).toBeGreaterThan(-1);
      return index;
    };
    const status = at(`<p class="status-label">${NOT_CHECKED_LABEL}</p>`);
    const question = at(`<p class="question"><span class="eyebrow">The question</span> ${escapeHtml(VELMOR_CARD.question)}</p>`);
    const claim = at(`<h1 class="claim">${escapeHtml(VELMOR_CARD.findings[0]!.claim)}</h1>`);
    const usual = at(`<p>What a quick, ordinary answer would say: ${escapeHtml(VELMOR_CARD.usual_answer)}</p>`);
    at(`<p><strong>Why this finding isn’t it:</strong> ${escapeHtml(VELMOR_CARD.findings[0]!.why_not_usual)}</p>`);
    const research = at('<h2 id="card-findings">What this research found</h2>');
    const sources = at('<h2 id="sources">Sources</h2>');
    expect([status < question, question < claim, claim < usual, usual < research, research < sources]).toEqual(Array(5).fill(true));
    // The card's two published findings, in order: this one marked, the other linked with its label. Its third, drawn
    // from comments, was never published.
    at("2 findings from the same research are published here. Each has its own page.");
    at(`<li aria-current="page"><p class="badge badge-unreviewed">${NOT_CHECKED_LABEL}</p><p class="ai-label">${AI_LABEL}</p>\n` +
      '<p class="finding-claim">' +
      `<strong>This finding:</strong> ${escapeHtml(VELMOR_CARD.findings[0]!.claim)}</p>`);
    at(`<p class="finding-claim"><a href="/atlas/findings/${shown.nothingFound}">${escapeHtml(VELMOR_CARD.findings[1]!.claim)}</a></p>`);
    at("<p class=\"meta\">How sure: Very low</p>");
    const other = (await text(base, `/atlas/findings/${shown.nothingFound}`)).body;
    expect(other).toContain(`<a href="/atlas/findings/${shown.effect}">${escapeHtml(VELMOR_CARD.findings[0]!.claim)}</a>`);
    expect(other).toContain(`<strong>This finding:</strong> ${escapeHtml(VELMOR_CARD.findings[1]!.claim)}`);
    // A card of one published finding has no such list.
    expect((await text(base, `/atlas/findings/${shown.hip}`)).body).not.toContain("What this research found");
    // An accepted finding shows its accepted version's question and usual answer, never its card's.
    const edited = (await text(base, `/atlas/findings/${shown.edited}`)).body;
    expect(edited).toContain('<span class="eyebrow">The question</span> Does zentarine ease the hand tremor of Velmor ' +
      "syndrome in adults?</p>");
    expect(edited).toContain(`What a quick, ordinary answer would say: ${CANONICAL_USUAL_ANSWER}`);
    expect(edited).toContain("<strong>Why this finding isn’t it:</strong> Quick answers miss the trial&#39;s numbers.");
    expect(edited).not.toContain(escapeHtml(VELMOR_CARD.usual_answer));
  });

  it("list only a card's shown findings beside it: never a held, rejected or unpublished one", async () => {
    const store = atlas();
    const card = { ...VELMOR_CARD, findings: [
      VELMOR_CARD.findings[0]!,
      { ...VELMOR_CARD.findings[1]!, claim: "Zentarine may ease the voice tremor; ask Dr Velm on 020 7946 0958." },
      { ...VELMOR_CARD.findings[1]!, claim: "UNPUBLISHEDSIBLING a third finding the owner took down." },
      { ...VELMOR_CARD.findings[1]!, claim: "REJECTEDSIBLING a fourth finding the owner rejected." },
    ] };
    const { rows } = await store.publish(6100, recordOf(card));
    const number = (finding: number) => rows.find(({ findingNumber }) => findingNumber === finding)!.publicationNumber;
    expect(rows.map(({ state }) => state)).toEqual(["unreviewed", "held", "unreviewed", "unreviewed"]);
    await store.publications.withdraw({ reason: "owner_unpublished", publicationNumbers: [number(3)], ownerReason: "Not now.",
      withdrawnAt: store.tick() });
    await store.publications.decide({ cardNumber: 6100, findingNumber: 4, state: "rejected", atlasNumber: null,
      decidedAt: store.tick() });
    const source = new InMemoryAtlasPageSource({ publications: store.publications });
    expect(await source.read((reads) => reads.listCardSiblings([number(1)]))).toEqual([]);
    // Only the siblings must show; the held one is listed beside its shown sibling.
    expect(await source.read((reads) => reads.listCardSiblings([number(2)])))
      .toEqual([{ publicationNumber: number(2), siblingNumber: number(1) }]);
    const base = await serve(pages(source));
    const page = (await text(base, `/atlas/findings/${number(1)}`)).body;
    expect(page).not.toContain("What this research found");
    for (const absent of ["020 7946 0958", "UNPUBLISHEDSIBLING", "REJECTEDSIBLING"]) expect(page).not.toContain(absent);
  });

  it("say when a finding was published without its question, and show its topic instead", async () => {
    const store = atlas();
    const older = async (cardNumber: number, card: object) => {
      const record = recordOf(card);
      return (await store.publications.publish({ cardNumber, cardSha256: record.card_sha256, publishedAt: store.tick(),
        revive: false, findings: [{ findingNumber: 1, state: "unreviewed", atlasNumber: null, heldBecause: null,
          published: publishedFindingOf(record, 1)! }] }))[0]!.publicationNumber;
    };
    const filed = await older(5001, oneFindingCard("An older finding, published before its question was."));
    const { topic: _topic, ...topicless } = oneFindingCard("An older finding with no topic either.");
    const loose = await older(5002, topicless);
    const base = await serve(pages(new InMemoryAtlasPageSource({ publications: store.publications })));
    const page = (await text(base, `/atlas/findings/${filed}`)).body;
    expect(page).toContain('<p class="question question-missing">This finding was published without the question its ' +
      'research answered. Its topic: <a href="/atlas/topics/velmor-syndrome">Velmor syndrome</a>.</p>');
    expect(page).not.toContain('<h2 id="usual">The usual answer</h2>');
    expect(page).toContain('<h2 id="usual">Why this isn’t the usual answer</h2>');
    expect(page).toContain(`<p class="status-label">${NOT_CHECKED_LABEL}</p>`);
    expect((await text(base, `/atlas/findings/${loose}`)).body).toContain("This finding was published without the question " +
      "its research answered, and without a topic.");
    const list = (await text(base, "/atlas/findings")).body;
    expect(list).toContain('<p class="finding-question">Published without its question</p>');
    expect(list).toContain('<p class="finding-question">Published without its question or a topic</p>');
  });

  it("show each source by its title and year, then its identifier links", async () => {
    const { source, store, shown } = await fixture();
    const base = await serve(pages(source));
    // An accepted finding's source, by its newest public-record check.
    expect((await text(base, `/atlas/findings/${shown.edited}`)).body).toContain('<li><cite>An invented trial</cite> (2025). ' +
      '<a href="https://doi.org/10.0000/synthetic-velmor-a">DOI 10.0000/synthetic-velmor-a</a> · ' +
      '<a href="https://pubmed.ncbi.nlm.nih.gov/40123456/">PMID 40123456</a></li>');
    // An unreviewed finding's sources, by the titles published with it; one with no title keeps its identifier alone.
    const record = recordOf({ ...oneFindingCard("A finding with a titled source and an untitled one."),
      findings: [{ ...oneFindingCard("A finding with a titled source and an untitled one.").findings[0]!,
        sources: ["10.0000/synthetic-titled", "PMID: 40999999"] }] });
    const plan = planCardPublication({ record, setAside: false, route: { route: "save", account: FREE },
      sourceTitles: new Map([["10.0000/synthetic-titled", { title: "Quarnelle <b>and</b> the tremor: a trial", year: 2019 }]]) });
    const [row] = await store.publications.publish({ cardNumber: 6001, cardSha256: record.card_sha256, findings: plan.drafts,
      publishedAt: store.tick(), revive: false });
    const page = (await text(base, `/atlas/findings/${row!.publicationNumber}`)).body;
    expect(page).toContain('<li><cite>Quarnelle &lt;b&gt;and&lt;/b&gt; the tremor: a trial</cite> (2019). ' +
      '<a href="https://doi.org/10.0000/synthetic-titled">DOI 10.0000/synthetic-titled</a></li>');
    expect(page).toContain('<li><a href="https://pubmed.ncbi.nlm.nih.gov/40999999/">PMID 40999999</a></li>');
    // Search reads the titles the page shows.
    const found = (await text(base, "/atlas/search?q=quarnelle")).body;
    expect(found).toContain(`href="/atlas/findings/${row!.publicationNumber}"`);
    expect(found).toContain("Found in the sources.");
  });

  it("show every kind of space a finding was published with, and search across it", async () => {
    const store = atlas();
    const claim = "Over 16\u00A0weeks, colds occurred in 71\u202Fof\u202F145 participants; 成人\u300016\u00A0週間; " +
      "Взрослые\u00A0люди\u2009и дети.";
    const { rows } = await store.publish(6200, recordOf(oneFindingCard(claim)));
    const source = new InMemoryAtlasPageSource({ publications: store.publications });
    const base = await serve(pages(source));
    expect((await text(base, `/atlas/findings/${rows[0]!.publicationNumber}`)).body).toContain(`<h1 class="claim">${claim}</h1>`);
    for (const words of ["16 weeks", "71 of 145", "Взрослые люди"]) {
      expect((await loadAtlasSearch(source, { search: atlasSearchQuery(words).query! })).results
        .map(({ finding }) => finding.publicationNumber), words)
        .toEqual([rows[0]!.publicationNumber]);
    }
  });

  it("escape every text, and hold no script tag", async () => {
    const store = atlas();
    const claim = `<script>alert("x")</script> & 'zentarine' <b>bold</b>`;
    const { rows } = await store.publish(4400, recordOf({
      ...oneFindingCard(claim, { applies_to: `Adults "quoted" <i>here</i>` }),
      topic: { key: "velmor-syndrome", label: "Velmor <em>syndrome</em>" },
    }));
    const base = await serve(pages(new InMemoryAtlasPageSource({ publications: store.publications })));
    for (const path of ["/atlas", `/atlas/findings/${rows[0]!.publicationNumber}`, "/atlas/topics/velmor-syndrome",
      "/atlas/changes"]) {
      const { body } = await text(base, path);
      expect(body, path).not.toMatch(/<script/iu);
      expect(body, path).not.toContain("<b>bold</b>");
      expect(body, path).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;zentarine&#39; &lt;b&gt;bold&lt;/b&gt;");
      expect(atlasPageProblems(body), path).toEqual([]);
    }
    const page = (await text(base, `/atlas/findings/${rows[0]!.publicationNumber}`)).body;
    expect(page).toContain("Adults &quot;quoted&quot; &lt;i&gt;here&lt;/i&gt;");
    expect(page).toContain("Velmor &lt;em&gt;syndrome&lt;/em&gt;");
    expect(escapeHtml(`<a href="x" onclick='y'>&`)).toBe("&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;");
  });

  it("never show held, rejected or withdrawn publications, one whose F number is not written, or a withdrawn finding", async () => {
    const { source, hidden } = await fixture();
    const base = await serve(pages(source));
    for (const [name, number] of Object.entries(hidden)) {
      const { response, body } = await text(base, `/atlas/findings/${number}`);
      expect(response.status, name).toBe(404);
      expect(body, name).toContain("<h1>Not found</h1>");
    }
    const everything = (await Promise.all(["/atlas", "/atlas/topics/velmor-syndrome", "/atlas/changes"]
      .map(async (path) => (await text(base, path)).body))).join("\n");
    for (const absent of [NEVER.heldEmail, NEVER.rejected, NEVER.unpublished, NEVER.pending, NEVER.withdrawnClaim,
      ...Object.values(hidden).map((number) => `/atlas/findings/${number}"`)]) {
      expect(everything).not.toContain(absent);
    }
  });

  it.each([false, true])("answers 503 only for a live first acceptance waiting for its canonical write (readerPages=%s)", async readerPages => {
    const store = atlas();
    const make = async (card: number, state: "accepted" | "edited" = "accepted") => {
      const record = recordOf(oneFindingCard(`WAITINGWORDS ${card} zentarine claim.`));
      const [row] = (await store.publish(card, record)).rows;
      const intent = prepareAtlasFindingIntent(acceptPayload({
        wording: `WAITINGCANONICAL ${card} zentarine claim.`,
        ...(state === "edited" ? { cardWording: record.card.findings[0]!.claim } : {}),
      }));
      const decision = await store.review.decide({
        reviewerRole: "primary", cardNumber: card, itemKind: "finding", itemNumber: 1,
        decision: "accepted", cardSha256: record.card_sha256, ownerReason: null, decidedAt: store.tick(),
        intent: { intentId: deterministicUuid(`pending-page-${card}`), ...intent }, recheckedPublicNumber: null,
      });
      await store.publications.decide({ cardNumber: card, findingNumber: 1, state, atlasNumber: decision.publicNumber!,
        decidedAt: store.tick() });
      return { number: row!.publicationNumber, atlas: decision.publicNumber!, intent: decision.intentId! };
    };
    const pending = await make(8001);
    const edited = await make(8002, "edited");
    const failed = await make(8003);
    store.review.failIntent(failed.intent, "SOURCE_IDENTIFIER_CONFLICT", store.tick());
    const forgotten = await make(8004);
    await store.review.forgetCards([8004], store.tick());
    await store.publications.withdraw({ reason: "card_forgotten", cardNumbers: [8004], withdrawnAt: store.tick() });
    const erased = await make(8005);
    await store.publications.eraseTexts(erased.atlas, store.tick());
    const unpublished = await make(8006);
    await store.publications.withdraw({ reason: "owner_unpublished", publicationNumbers: [unpublished.number],
      ownerReason: "Invented reason.", withdrawnAt: store.tick() });
    const held = (await store.publish(8007, recordOf(oneFindingCard("Contact help@example.test for the trial.")))).rows[0]!;
    expect(held.state).toBe("held");
    const unknown = (await store.publish(8008, recordOf(oneFindingCard("WAITINGWORDS unknown.")))).rows[0]!;
    await store.publications.decide({ cardNumber: 8008, findingNumber: 1, state: "accepted", atlasNumber: "F-9999",
      decidedAt: store.tick() });
    const source = new InMemoryAtlasPageSource({
      publications: store.publications, canonical: store.canonical, review: store.review,
    });
    const base = await serve(pages(source, { readerPages }));
    const sentence = "This finding isn&#39;t up yet. Please check back in a few minutes.";
    for (const item of [pending, edited]) {
      const path = `/atlas/findings/${item.number}`;
      const { response, body } = await text(base, path);
      expect.soft(response.status).toBe(503);
      expect.soft(response.headers.get("retry-after")).toBe("300");
      expect.soft(body).toContain(sentence);
      expect(body).toContain('<li><a href="#help">Crisis help</a></li>');
      expect(body.match(/id="help"/gu)).toHaveLength(1);
      const help = /<aside id="help" class="shell" tabindex="-1" aria-label="Crisis help">([\s\S]*?)<\/aside>/u.exec(body);
      expect(help?.[0]).toBe('<aside id="help" class="shell" tabindex="-1" aria-label="Crisis help">' +
        '<p class="notice">If you are thinking about suicide or hurting yourself, you don’t have to face it alone: ' +
        '<a href="https://www.iasp.info/crisis-centres-helplines/" rel="noreferrer">look for a helpline in your country</a>. ' +
        'If you are in immediate danger, call your local emergency number or go to the nearest hospital.</p></aside>');
      for (const forbidden of ["WAITINGWORDS", "WAITINGCANONICAL", "zentarine", "Velmor",
        "An invented trial", "10.0000/", item.atlas, AI_LABEL, NEEDS_CHECKING_LABEL]) {
        expect(body).not.toContain(forbidden);
      }
      const head = await text(base, path, { method: "HEAD" });
      expect.soft(head.response.status).toBe(503);
      expect.soft(head.response.headers.get("retry-after")).toBe("300");
      expect(head.body).toBe("");
    }
    for (const number of [failed.number, forgotten.number, erased.number, unpublished.number,
      held.publicationNumber, unknown.publicationNumber, "P-9999"]) {
      const { response, body } = await text(base, `/atlas/findings/${number}`);
      expect(response.status, number).toBe(404);
      expect(response.headers.get("retry-after"), number).toBeNull();
      expect(body).not.toContain(sentence);
      expect(body).not.toContain("WAITINGWORDS");
    }
    for (const path of ["/atlas", "/atlas/findings", "/atlas/search?q=WAITINGWORDS", "/atlas/map"]) {
      const { body } = await text(base, path);
      expect(body).not.toContain(sentence);
      expect(body).not.toContain("WAITINGWORDS");
      expect(body).not.toContain(`/atlas/findings/${pending.number}"`);
    }
  });

  it("put none of the forbidden items on any page", async () => {
    const { source, store, shown, hidden } = await fixture();
    const base = await serve(pages(source));
    const paths = ["/atlas", "/atlas/changes", "/atlas/topics/velmor-syndrome", "/atlas/topics/hip-osteoarthritis",
      ...[...Object.values(shown), ...Object.values(hidden)].map((number) => `/atlas/findings/${number}`), "/atlas/nowhere"];
    const digests = store.publications.allRows().flatMap(({ cardSha256 }) => cardSha256 === null ? [] : [cardSha256]);
    for (const path of paths) {
      const { body } = await text(base, path);
      for (const absent of [...Object.values(NEVER), ...digests, "ARF-", "4242", "4244", "answer_quote", "LINKRATIONALESENTINEL"]) {
        expect(body, `${path} holds ${absent}`).not.toContain(absent);
      }
      // No account, contributor, chat, surface, model or YouTube, in any case.
      expect(body, path).not.toMatch(/youtu|claude|chatgpt|\bgpt\b|contributor|account|\bchat\b|model|surface/iu);
      expect(body, path).not.toMatch(/<script|<iframe|\sstyle=|\son[a-z]+=/iu);
      expect(body, path).toContain('method="get" action="/atlas/search"');
      expect(atlasPageProblems(body), path).toEqual([]);
    }
  });
});

describe("the home, topic and changes pages", () => {
  it("list each finding under the question its research answered, wherever findings are listed", async () => {
    const { source } = await fixture();
    const base = await serve(pages(source));
    const card = `<p class="finding-question">Question: ${escapeHtml(VELMOR_CARD.question)}</p>`;
    const accepted = '<p class="finding-question">Question: Does zentarine ease the hand tremor of Velmor syndrome in adults?</p>';
    for (const path of ["/atlas", "/atlas/findings", "/atlas/topics/velmor-syndrome", "/atlas/search?q=zentarine", "/atlas/map"]) {
      const { body } = await text(base, path);
      expect(body, path).toContain(card);
      expect(body, path).toContain(accepted);
      // The question comes between the label and the finding.
      expect(body, path).toMatch(new RegExp(`<p class="badge badge-unreviewed">${NOT_CHECKED_LABEL}</p><p class="ai-label">` +
        `${AI_LABEL}</p>\\n<p class="finding-question">`, "u"));
    }
  });

  it("lead the home page with recently published, recently checked and contested findings, and no picks yet", async () => {
    const { source, shown } = await fixture();
    const base = await serve(pages(source));
    const { body } = await text(base, "/atlas");
    expect(body).toContain('<h2 id="recently-published">Recently published</h2>');
    expect(body).toContain('<h2 id="recently-checked">Recently checked</h2>');
    expect(body).toContain('<h2 id="contested">Contested</h2>');
    expect(body).toContain("These two checked findings disagree on the dose.");
    expect(body).not.toContain("Most important now");
    const published = body.slice(body.indexOf('id="recently-published"'), body.indexOf('id="recently-checked"'));
    const checked = body.slice(body.indexOf('id="recently-checked"'), body.indexOf('id="contested"'));
    for (const number of [shown.effect, shown.nothingFound, shown.hip, shown.edited, shown.lowDose]) {
      expect(published).toContain(`/atlas/findings/${number}"`);
    }
    expect(published).toContain(`<p class="badge badge-unreviewed">${NOT_CHECKED_LABEL}</p>`);
    for (const number of [shown.edited, shown.lowDose]) expect(checked).toContain(`/atlas/findings/${number}"`);
    for (const number of [shown.effect, shown.hip]) expect(checked).not.toContain(`/atlas/findings/${number}"`);
    // A lead never goes in a lane.
    expect(body).not.toContain(`/atlas/findings/${shown.lead}"`);
  });

  // AskRigor#477 stage 2, Codex's re-review (P2): with public dossiers off, a topic page's query is read as before:
  // ?page=2 and ?after= are not parsed, and the page answers exactly as the topic's own page.
  it("answer an existing topic's ?page=2 and the topics list's ?after= as their plain pages while dossiers are off",
    async () => {
      const { source } = await fixture();
      const base = await serve(pages(source));
      for (const [path, query] of [["/atlas/topics/velmor-syndrome", "?page=2"], ["/atlas/topics/velmor-syndrome",
        "?page=999"], ["/atlas/topics", "?after=velmor-syndrome"]] as const) {
        const plain = await text(base, path);
        const paged = await text(base, `${path}${query}`);
        expect(plain.response.status, path).toBe(200);
        expect(paged.response.status, `${path}${query}`).toBe(200);
        expect(paged.body, `${path}${query}`).toBe(plain.body);
      }
    });

  it("list a topic's findings by section, accepted ones under their canonical topic, and 404 an empty topic", async () => {
    const { source, shown } = await fixture();
    const base = await serve(pages(source));
    const velmor = await text(base, "/atlas/topics/velmor-syndrome");
    expect(velmor.response.status).toBe(200);
    expect(velmor.body).toContain("<h1>Velmor syndrome (invented)</h1>");
    const options = velmor.body.slice(velmor.body.indexOf('id="part-options"'), velmor.body.indexOf('id="part-nothing_found"'));
    // Checked findings first, the unreviewed one after them.
    expect(options.indexOf(shown.edited)).toBeGreaterThan(-1);
    expect(options.indexOf(shown.edited)).toBeLessThan(options.indexOf(shown.effect));
    expect(velmor.body.slice(velmor.body.indexOf('id="part-nothing_found"'))).toContain(shown.nothingFound);
    expect(velmor.body.slice(velmor.body.indexOf('id="part-leads"'))).toContain(shown.lead);
    expect(velmor.body).not.toContain(shown.hip);
    const hip = await text(base, "/atlas/topics/hip-osteoarthritis");
    expect(hip.body).toContain("<h1>Hip osteoarthritis</h1>");
    expect(hip.body).toContain(`/atlas/findings/${shown.hip}"`);
    expect(hip.body).not.toContain(shown.effect);
    expect((await text(base, "/atlas/topics/no-such-topic")).response.status).toBe(404);
  });

  it("list what changed, newest first: publications, checks, relabels and a withdrawal with its public note", async () => {
    const { source, shown, numbers } = await fixture();
    const base = await serve(pages(source));
    const { body } = await text(base, "/atlas/changes");
    expect(body).toContain("<h1>What changed</h1>");
    expect(body).toContain("Checked by supervisors");
    expect(body).toContain("Label changed from checked to contested");
    expect(body).toContain(`${numbers.withdrawn} was withdrawn after it was checked, and left these pages.`);
    expect(body).toContain("WITHDRAWNNOTE A later audit found the counts were misread.");
    expect(body).toContain(`/atlas/findings/${shown.effect}"`);
    // Newest first.
    const times = [...body.matchAll(/<time datetime="(\d{4}-\d{2}-\d{2})">/gu)].map((match) => match[1]!);
    expect(times).toEqual([...times].sort().reverse());
  });
});

// Identifiers, numbers and the page check ---------------------------------------------------------------------------

describe("source links and figures", () => {
  it("build each source's link from its identifier alone, and leave out anything that is not one", () => {
    expect(sourceIdentifierOf("10.1002/ART.41142")).toEqual({ scheme: "doi", value: "10.1002/art.41142" });
    expect(sourceIdentifierOf("https://doi.org/10.1002/art.41142")).toEqual({ scheme: "doi", value: "10.1002/art.41142" });
    expect(sourceIdentifierOf("doi: 10.1002/art.41142")).toEqual({ scheme: "doi", value: "10.1002/art.41142" });
    expect(sourceIdentifierOf("PMID: 40123456")).toEqual({ scheme: "pmid", value: "40123456" });
    expect(sourceIdentifierOf("40123456")).toEqual({ scheme: "pmid", value: "40123456" });
    expect(sourceIdentifierOf("pmc7654321")).toEqual({ scheme: "pmcid", value: "PMC7654321" });
    expect(sourceIdentifierOf("nct01234567")).toEqual({ scheme: "nct", value: "NCT01234567" });
    for (const other of [NEVER.video, "https://example.com/paper", "javascript:alert(1)", "12345678901", "", "pmid 0"]) {
      expect(sourceIdentifierOf(other), other).toBeUndefined();
    }
    expect(sourceLink({ scheme: "doi", value: "10.1000/a(b)<c>\"d#e?f" })).toEqual({
      href: "https://doi.org/10.1000/a(b)%3Cc%3E%22d%23e%3Ff",
      text: "DOI 10.1000/a(b)<c>\"d#e?f",
    });
    expect(sourceLink({ scheme: "pmid", value: "40123456" })?.href).toBe("https://pubmed.ncbi.nlm.nih.gov/40123456/");
    expect(sourceLink({ scheme: "pmcid", value: "PMC7654321" })?.href).toBe("https://pmc.ncbi.nlm.nih.gov/articles/PMC7654321/");
    expect(sourceLink({ scheme: "nct", value: "NCT01234567" })?.href).toBe("https://clinicaltrials.gov/study/NCT01234567");
    expect(sourceLink({ scheme: "doi", value: "https://evil.example/10.1000/x" })).toBeUndefined();
    expect(sourceLink({ scheme: "url", value: "https://evil.example" })).toBeUndefined();
  });

  it("show each group out of 100 with the difference's range, and a number needed only when it is clear (225a)", async () => {
    expect([percent(30, 120), percent(1, 3), percent(1, 120), percent(0, 50), percent(50, 50)])
      .toEqual(["25%", "33.3%", "0.8%", "0%", "100%"]);
    const store = atlas();
    const { rows } = await store.publish(4500, recordOf(oneFindingCard("Fewer relapses on zentarine in an invented trial.", {
      numbers: [
        { outcome: "relapse", better: "fewer", option: "zentarine", option_events: 36, option_total: 240,
          comparator: "placebo", comparator_events: 60, comparator_total: 240, follow_up: "52 weeks", harms_none_found: true },
        { outcome: "response", better: "more", option: "zentarine", option_events: 20, option_total: 100,
          comparator: "placebo", comparator_events: 20, comparator_total: 100, follow_up: "52 weeks" },
        // 18 of 120 against 30 of 120: the range runs from 20 fewer to 0.2 more, so no clear difference.
        { outcome: "infection", better: "fewer", option: "zentarine", option_events: 18, option_total: 120,
          comparator: "placebo", comparator_events: 30, comparator_total: 120, follow_up: "52 weeks" },
      ],
    })));
    const base = await serve(pages(new InMemoryAtlasPageSource({ publications: store.publications })));
    const { body } = await text(base, `/atlas/findings/${rows[0]!.publicationNumber}`);
    expect(body).toContain("<td>36 of 240</td><td>15</td>");
    expect(body).toContain("<th scope=\"col\">Out of 100</th>");
    expect(body).toContain("<p>Estimated difference: 10 fewer out of 100 with zentarine than with placebo (95% range: 17.1 fewer to " +
      "2.8 fewer).</p>");
    expect(body).toContain("<strong>Number needed to treat: 10</strong>. About 1 in 10 fewer people had this outcome " +
      "with zentarine than with placebo.");
    expect(body).toContain("No harms were found over the same follow-up.");
    expect(body).toContain("The two groups’ rates are the same, so there is no number needed to treat or harm.");
    expect(body).toContain("(95% range: 20 fewer to 0.2 more).</p>\n<p>No number needed to treat or harm is shown, because the range runs from " +
      "20 fewer to 0.2 more out of 100 and so includes no difference.</p>");
    expect(body).toContain("it treats the groups as independent, so it does not allow for a crossover or clustered design");
  });

  it("refuse to serve a page that holds a script, a card reference or a YouTube link", () => {
    expect(atlasPageProblems("<p>fine</p>")).toEqual([]);
    expect(atlasPageProblems("<SCRIPT src=x>")).toEqual(["script"]);
    expect(atlasPageProblems("see arf-0042")).toEqual(["card_reference"]);
    expect(atlasPageProblems("https://youtu.be/x and www.youtube.com")).toEqual(["youtube_link"]);
  });
});

// Routes, headers and the switch --------------------------------------------------------------------------------------

describe("search engines and the AI label (owner answer 224a)", () => {
  const NOINDEX = '<meta name="robots" content="noindex">';

  it("keep unreviewed findings out of search engines and label them, and index what a person reviewed", async () => {
    const { source, shown } = await fixture();
    const base = await serve(pages(source));
    const unreviewed = (await text(base, `/atlas/findings/${shown.effect}`)).body;
    expect(unreviewed).toContain(NOINDEX);
    expect(unreviewed).toContain(`<p class="ai-label">${AI_LABEL}.</p>`);
    expect(AI_LABEL).toBe("Written by an AI, not yet reviewed by a person");
    const reviewed = (await text(base, `/atlas/findings/${shown.edited}`)).body;
    expect(reviewed).not.toContain(NOINDEX);
    expect(reviewed).not.toContain(`<p class="ai-label">${AI_LABEL}.</p>`);
    // A list holding a reviewed finding is indexed; one of unreviewed findings only is not. Searches never are.
    expect((await text(base, "/atlas/findings")).body).not.toContain(NOINDEX);
    expect((await text(base, "/atlas/findings?filter=unreviewed")).body).toContain(NOINDEX);
    expect((await text(base, "/atlas/findings?filter=checked")).body).not.toContain(NOINDEX);
    expect((await text(base, "/atlas/topics/hip-osteoarthritis")).body).toContain(NOINDEX);
    expect((await text(base, "/atlas/topics/velmor-syndrome")).body).not.toContain(NOINDEX);
    expect((await text(base, "/atlas/topics")).body).not.toContain(NOINDEX);
    expect((await text(base, "/atlas/search?q=zentarine")).body).toContain(NOINDEX);
    // Every unreviewed finding a list shows carries the label.
    const list = (await text(base, "/atlas/findings?filter=unreviewed")).body;
    expect(list.match(/class="badge badge-unreviewed"/gu)!.length).toBe(list.match(/class="ai-label"/gu)!.length);
    // With only unreviewed findings, the home page and the map are kept out too.
    const store = atlas();
    await store.publish(7300, recordOf(VELMOR_CARD));
    const fresh = await serve(pages(new InMemoryAtlasPageSource({ publications: store.publications })));
    for (const path of ["/atlas", "/atlas/map", "/atlas/findings"]) {
      expect((await text(fresh, path)).body, path).toContain(NOINDEX);
    }
  });

  it("drops a cached reader title when a canonical source is recorded as retracted", async () => {
    const fixtureData = await fixture();
    const publicationNumber = fixtureData.shown.edited;
    const finding = (await loadAtlasFinding(fixtureData.source, publicationNumber))!.finding;
    const catalog = ATLAS_READER_TEXTS as Record<string, AtlasReaderText>;
    const previous = catalog[publicationNumber];
    const title = "An invented cached summary";
    catalog[publicationNumber] = { findingDigest: readerFindingDigest(finding), evidenceDigest: readerEvidenceDigest(finding),
      title, question: "What happened?", howMuch: "It was uncertain.", howSureWhy: "A small trial.",
      who: "Adults.", studied: "An invented study.", means: "A tentative result.", wouldChange: "A bigger trial.",
      numbersFrom: ["doi:10.5555/invented"], written: "2026-12-25", checkedBy: "Fixture." };
    let retracted = false;
    let now = Date.parse("2026-12-26T10:00:00.000Z");
    const signal = new AtlasChangeSignal();
    const source: AtlasPageSource = { read: work => fixtureData.source.read(reads => work({ ...reads,
      readFindings: async numbers => (await reads.readFindings(numbers)).map(row => retracted && finding.status.kind !== "unreviewed" && row.atlasNumber === finding.status.atlasNumber
        ? { ...row, sources: row.sources.map(src => ({ ...src, retraction: "retracted" as const, retractionRecordedOn: "2026-12-26" })) }
        : row)
    })) };
    try {
      const base = await serve(pages(source, { readerPages: true, signal, now: () => now }));
      const path = "/atlas/findings/" + publicationNumber;
      expect((await text(base, path)).body).toContain(title);
      retracted = true;
      signal.announce();
      expect((await text(base, path)).body).not.toContain(title);
      expect((await text(base, path)).body).toContain(finding.claim);
      // A change made outside this process arrives on expiry, not an imaginary cross-process signal.
      retracted = false;
      signal.announce();
      expect((await text(base, path)).body).toContain(title);
      retracted = true;
      now += 59_000;
      // This is the known existing cross-process cache window; no local signal was sent.
      expect((await text(base, path)).body).toContain(title);
      now += 2_000;
      expect((await text(base, path)).body).not.toContain(title);
    } finally { if (previous === undefined) delete catalog[publicationNumber]; else catalog[publicationNumber] = previous; }
  });

  it("includes the written date only for a visible evidence-bound reader summary", async () => {
    const { source, shown } = await fixture();
    const finding = (await loadAtlasFinding(source, shown.edited))!.finding;
    const catalog = ATLAS_READER_TEXTS as Record<string, AtlasReaderText>;
    const previous = catalog[shown.edited];
    catalog[shown.edited] = { findingDigest: readerFindingDigest(finding), evidenceDigest: readerEvidenceDigest(finding),
      title: "An invented result", question: "What happened?", howMuch: "It was uncertain.", howSureWhy: "A small trial.",
      who: "Adults.", studied: "An invented study.", means: "A tentative result.", wouldChange: "A bigger trial.",
      numbersFrom: ["doi:10.5555/invented"], written: "2026-12-25", checkedBy: "Fixture." };
    try {
      const path = "/atlas/findings/" + shown.edited;
      expect((await loadAtlasSitemap(source, true)).find(x => x.path === path)?.lastModified).toBe("2026-12-25");
      expect((await loadAtlasSitemap(source, false)).find(x => x.path === path)?.lastModified).not.toBe("2026-12-25");
      delete catalog[shown.edited]!.evidenceDigest;
      expect((await loadAtlasSitemap(source, true)).find(x => x.path === path)?.lastModified).not.toBe("2026-12-25");
    } finally { if (previous === undefined) delete catalog[shown.edited]; else catalog[shown.edited] = previous; }
  });

  it("list in the sitemap only reviewed findings and the pages that hold them", async () => {
    const { source, shown, numbers } = await fixture();
    const base = await serve(pages(source));
    const { response, body } = await text(base, "/atlas/sitemap.xml");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/xml; charset=utf-8");
    expect(body.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
      .toBe(true);
    const locations = [...body.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((match) => match[1]);
    expect(locations).toEqual([
      "https://askrigor.com/atlas/topics", "https://askrigor.com/atlas", "https://askrigor.com/atlas/changes",
      "https://askrigor.com/atlas/topics/velmor-syndrome",
      ...[shown.edited, shown.lowDose, shown.lead].sort((left, right) => Number(left.slice(2)) - Number(right.slice(2)))
        .map((number) => `https://askrigor.com/atlas/findings/${number}`),
    ]);
    for (const number of [shown.effect, shown.nothingFound, shown.hip]) expect(body).not.toContain(`/findings/${number}<`);
    expect(body).toContain("<lastmod>2026-11-04</lastmod>");
    expect(body).not.toMatch(/ARF-|youtu|F-1\d{3}/u);
    expect(numbers.edited).toMatch(/^F-/u);
    expect((await fetch(`${base}/atlas/sitemap.xml`, { method: "HEAD" })).status).toBe(200);
    // Nothing reviewed yet: the topics index alone.
    const store = atlas();
    await store.publish(7400, recordOf(VELMOR_CARD));
    const fresh = await serve(pages(new InMemoryAtlasPageSource({ publications: store.publications })));
    expect([...(await text(fresh, "/atlas/sitemap.xml")).body.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((match) => match[1]))
      .toEqual(["https://askrigor.com/atlas/topics"]);
  });
});

describe("the routes", () => {
  it.each([undefined, "disabled", "true", "ENABLED", " enabled "])(
    "keeps research requests off when the environment switch is %s", async (setting) => {
      const base = await serve(createAtlasPagesHandlerFromEnv({
        ASKRIGOR_ATLAS_PAGES: "enabled",
        ASKRIGOR_ATLAS_RESEARCH_REQUESTS: setting,
      }));
      const path = "/atlas/research-requests";
      const missing = await text(base, "/atlas/unknown-page");
      expect(missing.response.status).toBe(404);
      for (const method of ["GET", "HEAD", "POST"]) {
        const hidden = await text(base, path, { method });
        expect(hidden.response.status).toBe(404);
        expect(hidden.body).toBe(method === "HEAD" ? "" : missing.body);
      }
      const search = await text(base, "/atlas/search");
      expect(search.response.status).toBe(200);
      expect(search.body).not.toContain(path);
      expect(missing.body).not.toContain(path);
      expect(atlasRouteOf(path)).toBeUndefined();
    });

  it("enables the route and shared navigation from the environment", async () => {
    const base = await serve(createAtlasPagesHandlerFromEnv({
      ASKRIGOR_ATLAS_PAGES: "enabled",
      ASKRIGOR_ATLAS_RESEARCH_REQUESTS: "enabled",
      // A configured reader is required. Neither this fixed page nor the empty search reads it.
      ASKRIGOR_LIVING_EVIDENCE_REUSE_ENABLED: "true",
      ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL: "postgres://reader@127.0.0.1:1/askrigor",
    }));
    const path = "/atlas/research-requests";
    const [request, search] = await Promise.all([text(base, path), text(base, "/atlas/search")]);
    expect(request.response.status).toBe(200);
    expect(request.body).toContain(`href="${path}" aria-current="page"`);
    expect(search.response.status).toBe(200);
    expect(search.body).toContain(`href="${path}">Proposed new studies`);
  });

  it("lists proposed research separately from findings and accepts no web submissions", async () => {
    const { source } = await fixture();
    const base = await serve(pages(source, { researchRequests: true }));
    const off = await serve(pages(source));
    const path = "/atlas/research-requests";
    const [home, homeOff] = await Promise.all([text(base, "/atlas"), text(off, "/atlas")]);
    const nav = `<li><a href="${path}">Proposed new studies</a></li>\n`;
    expect(home.body).toContain(nav);
    expect(homeOff.body).toBe(home.body.replace(nav, ""));
    const { response, body } = await text(base, path + "?question=PRIVATE_REQUEST_SENTINEL");
    expect(response.status).toBe(200);
    expectPageHeaders(response);
    expect(body).toContain("<h1>Proposed new studies</h1>");
    expect(body).toContain("RR-0001");
    expect(body).toContain("Proposed");
    expect(body).toContain("not established findings");
    expect(body).toContain("A listing does not mean a study has been approved, funded or started. " +
      "AskRigor doesn't fund or carry out this research: these are ideas for the research community to take up, with no guarantee that anyone will.</p>");
    expect(body).not.toMatch(/mailto:/iu);
    expect(body).not.toMatch(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/iu);
    expect(body).toContain("New study proposals through AskRigor aren't open yet. They will come from checked AskRigor research.");
    expect(body.indexOf("The Atlas does not collect research funds through this page.")).toBeLessThan(body.indexOf("Study proposals"));
    expect(body).not.toContain("Propose a question");
    expect(body).toContain('<a href="https://askrigor.com/add">add AskRigor to your AI</a>');
    expect(body).toContain("This is a research design sketch, not an exposure protocol or an invitation to self-experiment. No particular compound, effect or safety claim is assumed to have been established. A qualified team would need to assess feasibility, safety, ethics and statistical power before testing.");
    expect(body).toContain("researchidea.org/share");
    expect(body).not.toContain("PRIVATE_REQUEST_SENTINEL");
    expect(body).not.toContain("<form action=\"/atlas/research-requests");
    expect(atlasPageProblems(body)).toEqual([]);
    const head = await fetch(base + path, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    const post = await fetch(base + path, { method: "POST", body: "private question" });
    expect(post.status).toBe(405);
    expect(post.headers.get("allow")).toBe("GET, HEAD");
    const atlasOff = await serve(pages(source, { enabled: false, researchRequests: true }));
    expect((await text(atlasOff, path)).response.status).toBe(404);
    expect(atlasRouteOf(path, false, true)).toEqual({ kind: "research-requests" });
  });

  it("answer each page and the stylesheet, and 404 every other path under /atlas", async () => {
    const { source, shown } = await fixture();
    const base = await serve(pages(source));
    for (const path of ["/atlas", "/atlas/changes", "/atlas/topics/velmor-syndrome", `/atlas/findings/${shown.effect}`,
      `/atlas/findings/${shown.effect}?utm=1`]) {
      const { response } = await text(base, path);
      expect(response.status, path).toBe(200);
      expectPageHeaders(response);
    }
    const css = await text(base, "/atlas/atlas.css");
    expect(css.response.status).toBe(200);
    expect(css.response.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect(css.body).toBe(ATLAS_CSS);
    expect(css.body).toContain("@media (max-width: 40rem)");
    expect(css.body).not.toMatch(/https?:\/\//u);
    expectPageHeaders(css.response);
    for (const path of ["/atlas/", "/atlas/findings/P-12", "/atlas/findings/p-1001",
      "/atlas/findings/F-1001", "/atlas/findings/P-1001/", "/atlas/topics/", "/atlas/topics/Velmor", "/atlas/x",
      "/atlas/atlas.js", "/atlas/changes/new", "/atlas/findings/P-9999"]) {
      const { response, body } = await text(base, path);
      expect(response.status, path).toBe(404);
      expect(body, path).toContain('<a href="/atlas">Go to the Atlas home</a>');
      // An error page has no canonical link, and does not repeat the address it was asked for.
      expect(body, path).not.toContain('rel="canonical"');
      expectPageHeaders(response);
    }
    expect(atlasRouteOf("/atlas")).toEqual({ kind: "home" });
    expect(atlasRouteOf("/atlas/findings/P-1001")).toEqual({ kind: "finding", publicationNumber: "P-1001" });
    expect(atlasRouteOf("/atlas/topics/hip.osteo_arthritis-2")).toEqual({ kind: "topic", topicKey: "hip.osteo_arthritis-2" });
    expect(atlasRouteOf("/atlasx")).toBeUndefined();
  });

  it("carry the pages' headers on every response, set no cookie, and answer HEAD, other methods and bodies", async () => {
    const { source } = await fixture();
    const base = await serve(pages(source));
    const head = await fetch(`${base}/atlas`, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    expectPageHeaders(head);
    for (const path of ["/atlas", "/atlas/atlas.css"]) {
      const post = await fetch(`${base}${path}`, { method: "POST", body: "x" });
      expect(post.status, path).toBe(405);
      expect(post.headers.get("allow")).toBe("GET, HEAD");
      expectPageHeaders(post);
    }
    const withBody = await raw(base, "/atlas", { "content-length": "4" }, "abcd");
    expect(withBody.status).toBe(400);
    expect(withBody.headers["content-security-policy"]).toBe(CSP);
    // A target the server refuses before routing still gets the pages' headers.
    const refused = await text(base, "/atlas/caf%C3%A9");
    expect(refused.response.status).toBe(404);
    expectPageHeaders(refused.response);
    // Other paths are untouched.
    const other = await fetch(`${base}/atlasx`);
    expect(other.status).toBe(404);
    expect(other.headers.get("content-security-policy")).toBeNull();
  });

  it("answer 404 everywhere under /atlas until ASKRIGOR_ATLAS_PAGES=enabled", async () => {
    expect(atlasPagesEnabledFromEnv("enabled")).toBe(true);
    expect(atlasPagesEnabledFromEnv(" enabled ")).toBe(true);
    for (const value of [undefined, "", "true", "ENABLED", "disabled", "1"]) expect(atlasPagesEnabledFromEnv(value)).toBe(false);
    // The owner, 17 Nov 2026: saved findings show at once only while ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled.
    expect(atlasShowSavedFindingsFromEnv("enabled")).toBe(true);
    expect(atlasShowSavedFindingsFromEnv(" enabled ")).toBe(true);
    for (const value of [undefined, "", "true", "ENABLED", "on", "1"]) expect(atlasShowSavedFindingsFromEnv(value)).toBe(false);
    const { source } = await fixture();
    const off = await serve(createAtlasPagesHandler({ enabled: false, source, signal: new AtlasChangeSignal() }));
    for (const path of ["/atlas", "/atlas/atlas.css", "/atlas/changes", "/atlas/findings/P-1001"]) {
      const { response, body } = await text(off, path);
      expect(response.status, path).toBe(404);
      expect(body).toBe("Not found\n");
      expectPageHeaders(response);
    }
    const fromEnv = await serve(createAtlasPagesHandlerFromEnv({}));
    expect((await text(fromEnv, "/atlas")).response.status).toBe(404);
    // Switched on without the reader's configuration: the pages answer 503, and the server runs on.
    const unconfigured = await serve(createAtlasPagesHandlerFromEnv({ ASKRIGOR_ATLAS_PAGES: "enabled" }));
    const unavailable = await text(unconfigured, "/atlas");
    expect(unavailable.response.status).toBe(503);
    expect(unavailable.body).toContain("The Atlas is unavailable right now");
    expectPageHeaders(unavailable.response);
    expect((await text(unconfigured, "/atlas/atlas.css")).response.status).toBe(200);
    expect((await fetch(`${unconfigured}/healthz`)).status).toBe(200);
  });

  it("answer 503 without caching when the database fails", async () => {
    let fail = true;
    const { source } = await fixture();
    const flaky: AtlasPageSource = { read: (work) => fail ? Promise.reject(new Error("connection refused")) : source.read(work) };
    const base = await serve(pages(flaky));
    const failed = await text(base, "/atlas");
    expect(failed.response.status).toBe(503);
    expect(failed.body).not.toContain("connection refused");
    expectPageHeaders(failed.response);
    fail = false;
    expect((await text(base, "/atlas")).response.status).toBe(200);
  });
});

// The rate limit and the cache ---------------------------------------------------------------------------------------

describe("the rate limit", () => {
  it("limits each address's page requests, as the evidence-gap page does, and never the stylesheet", async () => {
    const { source } = await fixture();
    const rateLimiter = createTokenBucketLimiter({ capacity: 2, refillTokensPerMinute: 0, maxKeys: 10, idleTtlMs: 60_000 });
    const base = await serve(pages(source, { rateLimiter }));
    expect((await text(base, "/atlas")).response.status).toBe(200);
    expect((await text(base, "/atlas/changes")).response.status).toBe(200);
    const limited = await text(base, "/atlas");
    expect(limited.response.status).toBe(429);
    expect(limited.response.headers.get("retry-after")).toBe("60");
    expect(limited.body).toContain("Too many requests");
    expectPageHeaders(limited.response);
    expect((await text(base, "/atlas/atlas.css")).response.status).toBe(200);
    expect(rateLimiter.size).toBe(1);
  });
});

describe("the page cache", () => {
  /** A source that counts each page's snapshot. */
  function counted(source: AtlasPageSource) {
    const counter = { reads: 0 };
    const wrapped: AtlasPageSource = { read: (work) => { counter.reads += 1; return source.read(work); } };
    return { counter, wrapped };
  }

  it("keeps a rendered page for 60 seconds, then renders it again", async () => {
    const { source } = await fixture();
    const { counter, wrapped } = counted(source);
    let now = 1_000_000;
    const base = await serve(pages(wrapped, { now: () => now }));
    await text(base, "/atlas");
    await text(base, "/atlas");
    expect(counter.reads).toBe(1);
    now += 59_000;
    await text(base, "/atlas");
    expect(counter.reads).toBe(1);
    now += 2_000;
    await text(base, "/atlas");
    expect(counter.reads).toBe(2);
  });

  it("drops every page when a publication or an accepted finding changes in this process", async () => {
    const { source, store, shown } = await fixture();
    const { counter, wrapped } = counted(source);
    const signal = new AtlasChangeSignal();
    const base = await serve(pages(wrapped, { signal }));
    expect((await text(base, `/atlas/findings/${shown.effect}`)).response.status).toBe(200);
    expect((await text(base, "/atlas")).body).toContain(`/atlas/findings/${shown.effect}"`);
    expect(counter.reads).toBe(2);
    // The owner unpublishes it through the runtime's store, which announces the write.
    const publications = announcingPublicationStore(store.publications, signal);
    await publications.withdraw({ reason: "owner_unpublished", publicationNumbers: [shown.effect],
      ownerReason: "Private reason.", withdrawnAt: store.tick() });
    expect((await text(base, `/atlas/findings/${shown.effect}`)).response.status).toBe(404);
    expect((await text(base, "/atlas")).body).not.toContain(`/atlas/findings/${shown.effect}"`);
    expect(counter.reads).toBe(4);
    // A save that publishes, and an owner's decision, drop it too.
    await text(base, "/atlas");
    await store.publish(4600, recordOf(oneFindingCard("A newly saved zentarine finding.")), publications);
    expect((await text(base, "/atlas")).body).toContain("A newly saved zentarine finding.");
    const review = announcingReviewStore(store.review, signal);
    await review.forgetCards([4600], store.tick());
    await text(base, "/atlas");
    expect(counter.reads).toBe(6);
  });

  it("drops every cached page after a claim source record or removal, but not a listing", async () => {
    const { source, shown } = await fixture();
    const { counter, wrapped } = counted(source);
    const signal = new AtlasChangeSignal();
    const base = await serve(pages(wrapped, { signal, now: () => 1_000_000 }));
    const readPages = async () => {
      expect((await text(base, `/atlas/findings/${shown.effect}`)).response.status).toBe(200);
      expect((await text(base, "/atlas")).response.status).toBe(200);
    };
    const inner = {
      recordClaimSource: vi.fn<AtlasClaimSourceStore["recordClaimSource"]>().mockResolvedValue("recorded"),
      removeClaimSource: vi.fn<AtlasClaimSourceStore["removeClaimSource"]>().mockResolvedValue(true),
      listClaimSources: vi.fn<AtlasClaimSourceStore["listClaimSources"]>().mockResolvedValue([]),
    };
    const store = announcingClaimSourceStore(inner, signal);
    const input: Parameters<AtlasClaimSourceStore["recordClaimSource"]>[0] = {
      publicationNumber: shown.effect, sentenceKey: "a".repeat(64), readingDigest: "b".repeat(64),
      label: "organization", claimKind: "other", foldedNames: ["invented company"], evidenceKey: "c".repeat(64),
      sources: [{ name: "the paper", link: "https://example.test/paper" }],
      recordedAt: SAVED_AT, details: [{ place: "Declaration", words: "Invented words.", part: "Invented words." }],
    };
    await readPages();
    expect(counter.reads).toBe(2);
    expect(await store.listClaimSources()).toEqual([]);
    await readPages();
    expect(counter.reads).toBe(2);
    expect(await store.recordClaimSource(input)).toBe("recorded");
    expect(inner.recordClaimSource).toHaveBeenCalledWith(input);
    await readPages();
    expect.soft(counter.reads, "record clears both pages").toBe(4);
    expect(await store.removeClaimSource(input.publicationNumber, input.sentenceKey, SAVED_AT)).toBe(true);
    expect(inner.removeClaimSource).toHaveBeenCalledWith(input.publicationNumber, input.sentenceKey, SAVED_AT);
    await readPages();
    expect.soft(counter.reads, "removal clears both pages").toBe(6);
    inner.removeClaimSource.mockRejectedValueOnce(new Error("synthetic failure"));
    await expect(store.removeClaimSource(input.publicationNumber, input.sentenceKey, SAVED_AT)).rejects.toThrow("synthetic failure");
    await readPages();
    expect.soft(counter.reads, "failed write clears both pages").toBe(8);
  });

  it("is bounded in pages and bytes, renders a path once at a time, and keeps no render begun before a change", async () => {
    const cache = new AtlasPageCache({ ttlMs: 60_000, maxEntries: 2, maxBytes: 1_000 });
    const renders: string[] = [];
    const page = (key: string, html = key) => async (): Promise<RenderedAtlasPage> => {
      renders.push(key);
      return { status: 200, html };
    };
    await cache.get("/a", page("/a"));
    await cache.get("/b", page("/b"));
    await cache.get("/a", page("/a"));
    // /b is now the least recently used, so a third page drops it.
    await cache.get("/c", page("/c"));
    expect(cache.size).toBe(2);
    await cache.get("/a", page("/a"));
    await cache.get("/b", page("/b"));
    expect(renders).toEqual(["/a", "/b", "/c", "/b"]);
    // A page above the bound is served and not kept; pages are dropped until the total fits.
    expect((await cache.get("/big", page("/big", "x".repeat(1_001)))).html).toHaveLength(1_001);
    expect(cache.size).toBe(2);
    await cache.get("/h1", page("/h1", "y".repeat(600)));
    await cache.get("/h2", page("/h2", "z".repeat(600)));
    expect(cache.size).toBe(1);
    expect(cache.bytes).toBe(600);

    // One render per path at a time.
    let release!: (html: string) => void;
    let slowRenders = 0;
    const slow = () => {
      slowRenders += 1;
      return new Promise<RenderedAtlasPage>((resolve) => {
        release = (html) => resolve({ status: 200, html });
      });
    };
    const first = cache.get("/slow", slow);
    const second = cache.get("/slow", slow);
    release("slow");
    expect(await Promise.all([first, second])).toEqual([{ status: 200, html: "slow" }, { status: 200, html: "slow" }]);
    expect(slowRenders).toBe(1);

    // A render that began before a change answers its own request and is not kept.
    const stale = cache.get("/stale", slow);
    cache.clear();
    release("stale");
    expect(await stale).toEqual({ status: 200, html: "stale" });
    expect(cache.size).toBe(0);
    const again = cache.get("/stale", slow);
    release("again");
    expect(await again).toEqual({ status: 200, html: "again" });
    expect(slowRenders).toBe(3);
    expect(cache.size).toBe(1);
  });

  it("announces only the stores' writes", async () => {
    const signal = new AtlasChangeSignal();
    let announced = 0;
    signal.subscribe(() => { announced += 1; });
    const store = atlas();
    const publications = announcingPublicationStore(store.publications, signal);
    await publications.inspect({});
    expect(announced).toBe(0);
    const record = recordOf(oneFindingCard("An announced zentarine finding."));
    await store.publish(4700, record, publications);
    expect(announced).toBe(1);
    await publications.decide({ cardNumber: 4700, findingNumber: 1, state: "rejected", atlasNumber: null, decidedAt: store.tick() });
    await publications.markEdited("F-1001", store.tick());
    await publications.eraseTexts("F-1001", store.tick());
    await publications.withdraw({ reason: "card_set_aside", cardNumbers: [4700], withdrawnAt: store.tick() });
    expect(announced).toBe(5);
    // A failed write announces too: dropping the cache is never wrong.
    await expect(publications.withdraw({ reason: "card_set_aside", cardNumbers: [], withdrawnAt: store.tick() })).rejects.toThrow();
    expect(announced).toBe(6);
    const review: AtlasReviewStore = announcingReviewStore(store.review, signal);
    await review.inspectCards([4700]);
    await review.inspectIntents(null);
    expect(announced).toBe(6);
    await review.forgetCards([4700], store.tick());
    expect(announced).toBe(7);
    // A listener's failure never reaches the write.
    signal.subscribe(() => { throw new Error("listener"); });
    await publications.withdraw({ reason: "card_set_aside", cardNumbers: [4700], withdrawnAt: store.tick() });
    expect(announced).toBe(8);
  });
});

describe("W117 source status run", () => {
  it("keeps an October correction through January rechecks, but shows a new January correction after clearing", async () => {
    const f = await fixture();
    const original = f.store.canonical.snapshot();
    const accepted = original.findings.find(row => row.publicNumber === f.numbers.edited)!;
    const version = original.versions.find(row => row.findingId === accepted.findingId)!;
    const binding = original.bindings.find(row => row.claimVersionId === version.claimVersionId)!;
    const familyId = original.sourceVersions.find(row => row.versionId === binding.sourceVersionId)!.familyId;
    const initial = original.sourceChecks.find(row => row.familyId === familyId)!;
    const correction = (day: string, status: typeof initial.check.retractionStatus, title: string) => ({
      ...initial, check: { ...initial.check, checkedAt: `${day}T12:00:00Z`, retractionStatus: status, title },
    });
    const october = correction("2026-10-03", "corrected_or_updated", "October title");
    const january = correction("2027-01-04", "corrected_or_updated", "January title");
    const summary = { ...ATLAS_READER_TEXTS["P-1251"]!, written: "2026-12-01" };
    for (const cleared of [false, true]) {
      // Deliberately insert times out of order, and preserve other source families.
      const sourceChecks = [january, ...(cleared ? [correction("2026-11-10", "none_found", "Cleared")] : []), october,
        ...original.sourceChecks.filter(row => row.familyId !== initial.familyId)];
      const spy = vi.spyOn(f.store.canonical, "snapshot").mockReturnValue({ ...original, sourceChecks });
      try {
        const shown = (await loadAtlasFinding(f.source, f.shown.edited))!.finding;
        const paper = shown.sources.find(s => s.title === "January title");
        expect(paper?.retractionRecordedOn).toBe(cleared ? "2027-01-04" : "2026-10-03");
        expect(readerSummaryNotices(shown, summary).some(s => s.includes("corrected or updated since"))).toBe(cleared);
      } finally { spy.mockRestore(); }
    }
  });
});

// PostgreSQL ----------------------------------------------------------------------------------------------------------

describe("the pages' PostgreSQL reads", () => {
  function recorded(rowsFor: (sql: string) => unknown[], failOn?: RegExp) {
    const source = new PostgresAtlasPageSource({ connectionString: "postgres://reader@127.0.0.1/askrigor" });
    const calls: Array<{ sql: string; values: unknown[] | undefined }> = [];
    let released = 0;
    const client = {
      query: async (sql: string, values?: unknown[]) => {
        const normalized = sql.replace(/\s+/gu, " ").trim();
        calls.push({ sql: normalized, values });
        if (failOn?.test(normalized) === true) throw new Error("statement failed");
        return { rows: rowsFor(normalized), rowCount: 0 };
      },
      release: () => { released += 1; },
    };
    (source as unknown as { pool: { connect: () => Promise<typeof client> } }).pool = { connect: async () => client };
    return { source, calls, released: () => released };
  }

  const published = {
    schema: "askrigor.atlas-publication.v1", topic: { key: "velmor-syndrome", label: "Velmor syndrome" },
    claim: "An invented claim.", certainty: "moderate", applies_to: "Adults", kind: null, subject: null, subject_type: null,
    direction: null, numbers: null, searches: null, sources: ["10.0000/synthetic-a"], why_not_usual: "Why.",
    what_would_change_it: "What.", verified_bases: [], saved_on: "2026-11-04", askrigor_version: "0.1.0",
  };

  it.each([false, true])("renders a source-free search on its own page and names a zero only when verified (%s)", async (zero) => {
    const earlier = { ...published, kind: "nothing_found", direction: "descriptive", sources: [],
      searches: [{ database: "pubmed", query: "synthetic model" }],
      verified_bases: zero ? ["bounded_absence", "zero_record_search"] : ["bounded_absence"],
      claim: "The exact PubMed model-name search returned zero records." };
    const { source } = recorded((sql) => sql.startsWith("SELECT listed.publication_number, listed.state,") ? [
      { publication_number: "P-1001", state: "unreviewed", atlas_number: null, published_json: earlier,
        published_at: new Date("2026-11-04T09:00:00Z"), state_changed_at: new Date("2026-11-04T09:00:00Z"), kept: false,
        shown_by: "automatic_showing" },
    ] : []);
    const base = await serve(pages(source));
    const list = await text(base, "/atlas/findings");
    expect(list.response.status).toBe(200);
    expect(list.body).toContain(`<a href="/atlas/findings/P-1001">${earlier.claim}</a>`);
    const detail = await text(base, "/atlas/findings/P-1001");
    expect(detail.response.status).toBe(200);
    expect(detail.body).toContain(earlier.claim);
    expect(detail.body).toContain("<strong>PubMed</strong>: <code>synthetic model</code>");
    expect(detail.body).toContain(zero ? '<h2 id="searches">What was searched, and found nothing</h2>'
      : '<h2 id="searches">What was searched</h2>');
    if (!zero) expect(detail.body).not.toContain("What was searched, and found nothing");
    expect(detail.body).toContain("<dt>What the research verified</dt><dd>nothing supporting it was found in the searches shown");
    expect(detail.body).toContain(NOT_CHECKED_LABEL);
    const [row] = await source.read((reads) => reads.listPublications({ limit: 1 }));
    expect(row?.published).toEqual(earlier);
  });

  it("read in one read-only snapshot through the reader, selecting no column that names a card or the owner's reasons", async () => {
    const { source, calls, released } = recorded((sql) => sql.includes("FROM atlas_publications") ? [
      { publication_number: "P-1001", state: "unreviewed", atlas_number: null, published_json: published,
        published_at: new Date("2026-11-04T09:00:00Z"), state_changed_at: new Date("2026-11-04T09:00:00Z"), kept: false,
        shown_by: "automatic_showing" },
      // One that does not read as the schema has it is left out.
      { publication_number: "P-1002", state: "unreviewed", atlas_number: null, published_json: { claim: "x" },
        published_at: new Date("2026-11-04T09:00:00Z"), state_changed_at: new Date("2026-11-04T09:00:00Z") },
    ] : []);
    const result = await source.read(async (reads) => ({
      publications: await reads.listPublications({ topicKey: "velmor-syndrome", order: "changed", limit: 20 }),
      findings: await reads.readFindings(["F-1001"]),
      contradictions: await reads.listContradictions(10),
      changes: await reads.listChanges(10),
    }));
    expect(result.publications).toEqual([{
      publicationNumber: "P-1001", state: "unreviewed", atlasNumber: null, published,
      publishedAt: "2026-11-04T09:00:00.000Z", stateChangedAt: "2026-11-04T09:00:00.000Z", kept: false, challenge: null,
      shownBy: "automatic_showing", shownTestVerdict: null,
    }]);
    expect(result.findings).toEqual([]);
    expect(calls.slice(0, 3).map(({ sql }) => sql)).toEqual([
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
      "SET LOCAL search_path TO living_evidence, public",
      "SET LOCAL TIME ZONE 'UTC'",
    ]);
    expect(calls.at(-1)!.sql).toBe("COMMIT");
    expect(released()).toBe(1);
    const select = calls.find(({ sql }) => sql.includes("FROM atlas_publications"))!;
    // kept (owner answers 229a and 231a): whether it is kept for research, never the owner's reason for it; a
    // challenge mark's usual view, source and verdict (the owner, 6 Nov 2026), never who marked it; and how it reached
    // the pages (migration 0041).
    expect(select.sql).toMatch(/^SELECT listed\.publication_number, listed\.state, listed\.atlas_number, listed\.published_json, listed\.published_at, listed\.state_changed_at, listed\.kept_for_research_at IS NOT NULL AS kept, listed\.challenge_usual_view, listed\.challenge_source_url, listed\.challenge_source_label, listed\.challenge_verdict, listed\.shown_by, listed\.shown_test_verdict, listed\.display_topic_key, listed\.display_topic_label, listed\.caller_topic_key, listed\.caller_topic_label, listed\.caller_topic_review_sha256 FROM atlas_publications listed WHERE/u);
    expect(select.sql).not.toContain("challenge_marked_by");
    expect(select.sql).toContain("ORDER BY listed.state_changed_at DESC");
    expect(select.values).toEqual([null, null, null, "velmor-syndrome", 20, null, false, false, false]);
    await source.read((reads) => reads.listPublications({ before: "P-1001", limit: 20 }));
    const cursorRead = calls.filter(({ sql }) => sql.includes("FROM atlas_publications")).at(-1)!;
    expect(cursorRead.sql).toContain("listed.published_at");
    expect(cursorRead.sql).toContain("substring(anchor.publication_number FROM 3)::bigint");
    expect(cursorRead.values).toEqual([null, null, null, null, 20, "P-1001", false, false, false]);
    for (const { sql } of calls) {
      expect(sql).not.toMatch(/card_number|card_sha256|owner_reason|kept_reason|held_because|withdrawn_because|finding_number|card_forgotten_at|texts_erased_at|'held'|'rejected'|'withdrawn'/u);
      expect(sql).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|nextval)\b|inspect_atlas_publications|atlas_card_decisions|atlas_finding_intents/u);
    }
  });

  it("find a finding's card siblings inside the read, selecting only their numbers", async () => {
    const { source, calls } = recorded((sql) => sql.includes("JOIN atlas_publications sibling") ? [
      { publication_number: "P-1001", sibling_number: "P-1002" },
      { publication_number: "P-1001", sibling_number: "ARF-0042" },
    ] : []);
    expect(await source.read((reads) => reads.listCardSiblings(["P-1001", "P-1001"])))
      .toEqual([{ publicationNumber: "P-1001", siblingNumber: "P-1002" }]);
    const read = calls.find(({ sql }) => sql.includes("JOIN atlas_publications sibling"))!;
    expect(read.sql).toMatch(/^SELECT listed\.publication_number, sibling\.publication_number AS sibling_number FROM atlas_publications listed JOIN/u);
    expect(read.sql).toContain("ON sibling.card_sha256 = listed.card_sha256 AND sibling.publication_number <> listed.publication_number");
    expect(read.sql).toContain("AND listed.card_sha256 IS NOT NULL");
    expect(read.sql).toContain("AND ((sibling.state = 'unreviewed' AND sibling.published_json IS NOT NULL) OR " +
      "sibling.state IN ('accepted', 'edited'))");
    expect(read.sql).not.toMatch(/finding_number|card_number/u);
    expect(read.values).toEqual([["P-1001"]]);
    expect(await source.read((reads) => reads.listCardSiblings([]))).toEqual([]);
    await expect(source.read((reads) => reads.listCardSiblings(["F-1001"]))).rejects.toThrow("ATLAS_PAGE_QUERY_INVALID");
    await expect(source.read((reads) => reads.listCardSiblings(Array.from({ length: 501 }, (_, index) => `P-${1001 + index}`))))
      .rejects.toThrow("ATLAS_PAGE_QUERY_INVALID");
  });

  it("roll back and release the connection when a read fails, and refuse a query that is not valid", async () => {
    const { source, calls, released } = recorded(() => [], /FROM atlas_finding_changes recorded JOIN/u);
    await expect(source.read((reads) => reads.listChanges(5))).rejects.toThrow("statement failed");
    expect(calls.at(-1)!.sql).toBe("ROLLBACK");
    expect(released()).toBe(1);
    const valid = recorded(() => []);
    await expect(valid.source.read((reads) => reads.listPublications({ limit: 0 }))).rejects.toThrow("ATLAS_PAGE_QUERY_INVALID");
    await expect(valid.source.read((reads) => reads.listPublications({ limit: 5, topicKey: "Not a key" })))
      .rejects.toThrow("ATLAS_PAGE_QUERY_INVALID");
    await expect(valid.source.read((reads) => reads.readFindings(["P-1001"]))).rejects.toThrow("ATLAS_PAGE_QUERY_INVALID");
    await expect(valid.source.read((reads) => reads.listPublications({ before: "P-1001'", limit: 20 })))
      .rejects.toThrow("ATLAS_PAGE_QUERY_INVALID");
  });
});

describe("Atlas navigation (183b)", () => {
  const ids = (body: string) => [...body.matchAll(/class="finding-claim"><a href="\/atlas\/findings\/(P-\d+)"/gu)]
    .map((match) => match[1]);

  it("lists every shown publication and uses the home lane's contested definition", async () => {
    const f = await fixture();
    const base = await serve(pages(f.source));
    const all = await text(base, "/atlas/findings");
    expect(ids(all.body)).toEqual(Object.values(f.shown).sort((a, b) => Number(b.slice(2)) - Number(a.slice(2))));
    expect(all.body).toContain(f.editedWording);
    for (const value of Object.values(NEVER)) expect(all.body).not.toContain(value);
    const checked = await text(base, "/atlas/findings?filter=checked");
    expect(ids(checked.body)).toEqual([f.shown.lead, f.shown.lowDose, f.shown.edited]);
    const unreviewed = await text(base, "/atlas/findings?filter=unreviewed");
    expect(ids(unreviewed.body)).toEqual([f.shown.hip, f.shown.nothingFound, f.shown.effect]);
    expect(unreviewed.body).toContain(NOT_CHECKED_LABEL);
    const contested = await text(base, "/atlas/findings?filter=contested");
    expect(ids(contested.body)).toEqual([f.shown.lowDose, f.shown.edited]);
    const home = await text(base, "/atlas");
    expect(ids(home.body.slice(home.body.indexOf('<h2 id="contested">'))).sort()).toEqual(ids(contested.body).sort());
    expect(ids((await text(base, "/atlas/findings?filter=unknown&before=bad")).body)).toEqual(ids(all.body));
    const topics = await text(base, "/atlas/topics");
    expect(topics.body).toContain('href="/atlas/topics/velmor-syndrome">Velmor syndrome (invented)</a> — 5 findings');
    expect(topics.body).toContain('href="/atlas/topics/hip-osteoarthritis">Hip osteoarthritis</a> — 1 finding');
    expect(topics.body.indexOf('>Hip osteoarthritis</a>')).toBeLessThan(topics.body.indexOf('>Velmor syndrome (invented)</a>'));
  });

  it("pages equal-time publications without skipping or repeating and scans beyond 500 for topics and search", async () => {
    const store = atlas();
    const draft = planCardPublication({ record: recordOf(oneFindingCard("ordinary word")), setAside: false,
      route: { route: "save", account: FREE } }).drafts[0]!;
    for (let index = 0; index < 525; index += 1) {
      await store.publications.publish({ cardNumber: 10_000 + index, cardSha256: sha256(`page:${index}`),
        findings: [{ ...draft, published: { ...draft.published!, claim: index === 0 ? "distant needle" : `ordinary word ${index}`,
          topic: index === 0 ? null : { key: "many", label: "Many findings" } } }],
        publishedAt: SAVED_AT, revive: false });
    }
    const source = new InMemoryAtlasPageSource({ publications: store.publications });
    const first = await loadAtlasFindings(source);
    expect(first.findings).toHaveLength(20);
    expect(first.findings[0]!.publicationNumber).toBe("P-1525");
    expect(first.before).toBe("P-1506");
    const next = await loadAtlasFindings(source, { before: first.before! });
    expect(next.findings[0]!.publicationNumber).toBe("P-1505");
    expect(next.findings.some((finding) => first.findings.some((other) => finding.publicationNumber === other.publicationNumber)))
      .toBe(false);
    const last = await loadAtlasFindings(source, { before: "P-1006" });
    expect(last.findings).toHaveLength(5);
    expect(last.before).toBeNull();
    const topics = await loadAtlasTopics(source);
    expect(topics).toEqual({ topics: [{ key: "many", label: "Many findings", count: 524 }], withoutTopic: 1 });
    const found = await loadAtlasSearch(source, { search: atlasSearchQuery("distant needle").query! });
    expect(found.results.map(({ finding }) => finding.publicationNumber)).toEqual(["P-1001"]);
    expect(found.total).toBe(1);
    const base = await serve(pages(source));
    const all = await text(base, "/atlas/findings");
    expect(all.body).toContain('rel="next" href="/atlas/findings?filter=all&amp;before=P-1506"');
    const second = await text(base, "/atlas/findings?filter=unreviewed&before=P-1506");
    expect(ids(second.body)[0]).toBe("P-1505");
    expect(second.body).toContain('filter=unreviewed&amp;before=P-1486');
    const search = await text(base, "/atlas/search?q=ordinary");
    expect(search.body).toContain("524 findings match, page 1 of 27.");
    const older = /rel="next" href="([^"]+)"/u.exec(search.body)![1]!.replace(/&amp;/gu, "&");
    expect(older).toMatch(/&page=2$/u);
    const nextResults = await text(base, older);
    expect(ids(nextResults.body)[0]).toBe("P-1505");
    expect(nextResults.body).toContain('rel="prev" href="/atlas/search?q=%6f%72%64%69%6e%61%72%79"');
    expect(ids((await text(base, "/atlas/search?q=ordinary&page=27")).body)).toEqual(["P-1005", "P-1004", "P-1003", "P-1002"]);
    expect((await text(base, "/atlas/topics")).body).toContain("1 finding has no topic (older cards)");
  });

  it("matches Unicode words in each public field, with full case folding and accents", async () => {
    expect(atlasSearchWords("ÉCOLE, Straße; ΜΆΪΟΣ/ς　ЯБЛОКО。研究、東京！किताब")).toEqual([
      "ecole", "strasse", "μαιοσ", "σ", "яблоко", "研究", "東京", "किताब",
    ]);
    expect(atlasSearchWords("ﬃ ＣＡＦÉ e\u0301" )).toEqual(["ffi", "cafe", "e"]);
    expect(atlasSearchQuery("x".repeat(300)).query).not.toBeNull();
    expect(atlasSearchQuery(Array.from({ length: 20 }, (_, i) => `w${i}`).join(" ")).query).not.toBeNull();
    const f = await fixture();
    const p = await f.store.publish(9990, recordOf(oneFindingCard("École Straße ΜΆΪΟΣ ЯБЛОКО 研究、東京", {
      subject: "Café", applies_to: "ДЕТИ",
    })));
    const base = await serve(pages(f.source));
    for (const query of ["ecole STRASSE", "μαϊοσ яблоко", "研究 東京", "cafe дети", "hand adults", "velmor"]) {
      const result = await text(base, `/atlas/search?q=${encodeURIComponent(query)}`);
      expect(result.response.status, query).toBe(200);
      expect(ids(result.body).length, query).toBeGreaterThan(0);
      if (query !== "hand adults" && query !== "velmor") expect(ids(result.body)).toContain(p.rows[0]!.publicationNumber);
    }
    // Part of a longer word matches too (plan 2026-11-02), after whole-word matches.
    expect(ids((await text(base, "/atlas/search?q=ecol")).body)).toEqual([p.rows[0]!.publicationNumber]);
    expect(ids((await text(base, "/atlas/search?q=ecole%20absent")).body)).toEqual([]);
    // Matching canonical questions does not fall back to the private card or stale edited wording.
    expect(ids((await text(base, "/atlas/search?q=hand")).body)).toContain(f.shown.edited);
    expect(ids((await text(base, `/atlas/search?q=${NEVER.cardWording}`)).body)).toEqual([]);
    const main = await text(base, "/atlas/search?q=zentarine");
    for (const id of Object.values(f.hidden)) expect(ids(main.body)).not.toContain(id);
  });

  it("handles empty, long, too-many-word and hostile queries as escaped forms, without retaining them", async () => {
    const f = await fixture();
    let reads = 0;
    const source: AtlasPageSource = { read: async (work) => { reads += 1; return f.source.read(work); } };
    const base = await serve(pages(source));
    for (const query of ["", "  ...　", "x".repeat(301), Array.from({ length: 21 }, (_, index) => `w${index}`).join(" ")]) {
      const page = await text(base, `/atlas/search?q=${encodeURIComponent(query)}`);
      expect(page.response.status).toBe(200);
      expect(page.body).toContain('role="status"');
      expect(page.body).not.toContain("x".repeat(301));
    }
    expect(reads).toBe(0);
    const hostile = '<script>alert("x")</script> \' ARF-1234 youtube.com';
    const page = await text(base, `/atlas/search?q=${encodeURIComponent(hostile)}`);
    expect(page.response.status).toBe(200);
    expect(page.body).toContain("&#60;&#115;&#99;&#114;&#105;&#112;&#116;&#62;");
    expect(page.body).toContain("&#34;");
    expect(page.body).toContain("&#39;");
    expect(page.body).not.toMatch(/<script|\son[a-z]+=|<iframe/iu);
    expect(atlasPageProblems(page.body)).toEqual([]);
    expect(page.response.headers.get("cache-control")).toBe("private, no-store");
    expect(page.response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(page.response.headers.getSetCookie()).toEqual([]);
    // Page 2 renders a pager link back, with the query as percent-encoded bytes only.
    const pageTwo = await text(base, `/atlas/search?q=${encodeURIComponent(hostile)}&page=2`);
    expect(pageTwo.body).toMatch(/<a rel="prev" href="\/atlas\/search\?q=(?:%[0-9a-f]{2})+">Previous results<\/a>/u);
    expect(pageTwo.body).not.toMatch(/<script|\son[a-z]+=|<iframe/iu);
    expect(atlasPageProblems(pageTwo.body)).toEqual([]);
    // Searches match against the findings' public text, read once and kept like a page; the query is never kept.
    await text(base, `/atlas/search?q=${encodeURIComponent(hostile)}`);
    expect(reads).toBe(1);
  });

  it("keys cached lists by the bounded filter and cursor, never by unrelated parameters, and invalidates them", async () => {
    const f = await fixture();
    let reads = 0;
    const source: AtlasPageSource = { read: async (work) => { reads += 1; return f.source.read(work); } };
    const signal = new AtlasChangeSignal();
    const base = await serve(pages(source, { signal, cache: { maxEntries: 2 } }));
    await text(base, "/atlas/findings");
    await text(base, "/atlas/findings?filter=nonsense&unused=anything");
    expect(reads).toBe(1);
    await text(base, "/atlas/findings?filter=checked");
    await text(base, "/atlas/findings?filter=checked&before=P-1004");
    expect(reads).toBe(3);
    await text(base, "/atlas/findings"); // Evicted by the existing cache limit.
    expect(reads).toBe(4);
    await text(base, "/atlas/topics");
    await text(base, "/atlas/topics?unused=anything");
    expect(reads).toBe(5);
    signal.announce();
    await text(base, "/atlas/topics");
    expect(reads).toBe(6);
  });

  it("puts navigation and a labelled GET search on every page, with HEAD, the unchanged CSP and rate limits", async () => {
    const f = await fixture();
    const base = await serve(pages(f.source));
    for (const path of ["/atlas", "/atlas/changes", "/atlas/findings", "/atlas/topics", "/atlas/map", "/atlas/search?q=velmor",
      "/atlas/topics/velmor-syndrome", `/atlas/findings/${f.shown.edited}`, "/atlas/unknown"]) {
      const page = await text(base, path);
      const header = page.body.slice(page.body.indexOf("<header"), page.body.indexOf("</header>"));
      expect(header).toMatch(/href="\/atlas\/findings"(?: aria-current="page")?>All findings<\/a>/u);
      expect(header).toMatch(/href="\/atlas\/topics"(?: aria-current="page")?>Topics<\/a>/u);
      expect(header).toMatch(/href="\/atlas\/map"(?: aria-current="page")?>Findings map<\/a>/u);
      expect(header).toContain('role="search" method="get" action="/atlas/search"');
      expect(header).toContain('<label for="atlas-header-query">Search existing findings</label>');
      expect(header).toContain('<a href="https://askrigor.com/add">Add AskRigor to your AI</a>');
      expect(header).toContain('<a href="https://askrigor.com/">AskRigor home</a>');
      expect(page.body).toContain("This searches findings already in the Atlas.");
      expect(page.response.headers.get("content-security-policy")).toBe(CSP);
      expect(page.body).not.toMatch(/<script|\son[a-z]+=|\sstyle=|<foreignObject/iu);
      const head = await text(base, path, { method: "HEAD" });
      expect(head.response.status).toBe(page.response.status);
      expect(head.body).toBe("");
      expect(head.response.headers.get("content-security-policy")).toBe(CSP);
    }
    const limited = await serve(pages(f.source, { rateLimiter: createTokenBucketLimiter({
      capacity: 1, refillTokensPerMinute: 0, maxKeys: 2, idleTtlMs: 60_000,
    }) }));
    expect((await text(limited, "/atlas/search?q=velmor")).response.status).toBe(200);
    expect((await text(limited, "/atlas/findings")).response.status).toBe(429);
    for (const path of ["/atlas/findings", "/atlas/topics", "/atlas/map", "/atlas/search"]) {
      expect((await text(base, path, { method: "POST" })).response.status).toBe(405);
    }
  });

  it("draws questions, certainty groups, all four links and open leads, with the same linked text below", async () => {
    const f = await fixture();
    await f.store.publish(9992, recordOf(oneFindingCard("Another checked finding.")));
    const extra = await f.store.accept(9992, acceptPayload({ wording: "Another checked finding." }));
    await f.store.publications.decide({ cardNumber: 9992, findingNumber: 1, state: "accepted", atlasNumber: extra,
      decidedAt: f.store.tick() });
    await f.store.publish(9993, recordOf(oneFindingCard("An earlier checked finding.")));
    const earlier = await f.store.accept(9993, acceptPayload({ wording: "An earlier checked finding." }));
    await f.store.publications.decide({ cardNumber: 9993, findingNumber: 1, state: "accepted", atlasNumber: earlier,
      decidedAt: f.store.tick() });
    for (const [from, relation, to] of [[f.numbers.edited, "same_as", extra],
      [extra, "narrows", f.numbers.lowDose], [f.numbers.edited, "replaces", earlier]] as const) {
      await f.store.record({ kind: "link", publicNumber: from, relation, toPublicNumber: to,
        disagreement: null, rationale: "PRIVATERATIONALE", decidedWith: DECIDED_WITH });
    }
    const model = (await loadAtlasTopic(f.source, "velmor-syndrome"))!;
    expect(model.connections.map(({ relation }) => relation).sort()).toEqual(["contradicts", "narrows", "replaces", "same_as"]);
    const body = renderAtlasTopic(model);
    const svg = body.slice(body.indexOf("<svg"), body.lastIndexOf("</svg>") + 6);
    const alternative = body.slice(body.indexOf('<h3 id="map-text">'), body.indexOf('<section aria-labelledby="part-'));
    for (const relation of ["same as", "narrows", "contradicts", "replaces"]) {
      expect(svg).toContain(relation);
      expect(alternative).toContain(relation);
    }
    expect(svg).toContain('class="map-edge"');
    expect(svg).toContain("Not checked yet");
    expect(svg).toContain("Open leads");
    expect(svg).toContain("Q1: Does zentarine ease the hand tremor");
    expect(alternative).toContain("Does zentarine ease the hand tremor");
    expect(alternative).toContain("Certainty: Moderate");
    expect(body).not.toContain("PRIVATERATIONALE");
    for (const finding of model.sections.flatMap(({ findings }) => findings)) {
      expect(svg).toContain(`href="/atlas/findings/${finding.publicationNumber}"`);
      expect(alternative).toContain(`href="/atlas/findings/${finding.publicationNumber}"`);
    }
  });

  it("keeps empty and single-finding maps simple and bounds each SVG for many findings", async () => {
    const f = await fixture();
    const single = (await loadAtlasTopic(f.source, "hip-osteoarthritis"))!;
    // Its one finding carries its card's question: one panel of questions, one of findings.
    expect(renderAtlasTopic(single).match(/<svg /gu)).toHaveLength(2);
    const one = renderAtlasTopic({ ...single, sections: single.sections.map((section) => ({ ...section,
      findings: section.findings.map((finding) => ({ ...finding, question: null })) })) });
    expect(one.match(/<svg /gu)).toHaveLength(1);
    expect(one).not.toContain("Question not recorded");
    expect(one).toContain("Topic: Hip osteoarthritis");
    const empty = renderAtlasTopic({ ...single, sections: [], connections: [] });
    expect(empty).toContain('aria-label="No findings yet"');
    const seed = single.sections[0]!.findings[0]!;
    const findings: ShownFinding[] = Array.from({ length: 200 }, (_, index) => ({ ...seed,
      publicationNumber: `P-${2000 + index}`, claim: `Finding ${index} <tag> & quoted`, question: `Question ${index} <&>?`,
    }));
    const many = renderAtlasTopic({ ...single, sections: [{ id: "other", heading: "Other findings", findings }] });
    expect(many.match(/<svg /gu)).toHaveLength(34);
    for (const panel of many.matchAll(/<svg [\s\S]*?<\/svg>/gu)) {
      expect((panel[0].match(/class="map-node"/gu) ?? []).length).toBeLessThanOrEqual(12);
      expect(Number(/height="(\d+)"/u.exec(panel[0])![1])).toBeLessThanOrEqual(1121);
    }
    expect(many).toContain("Question 199 &lt;&amp;&gt;?");
    expect(many).toContain("Finding 199 &lt;tag&gt; &amp; quoted");
    expect(atlasPageProblems(many)).toEqual([]);
    expect(many).not.toMatch(/<script|<foreignObject|\son[a-z]+=|\sstyle=/iu);
  });

  it("names each node by its question or, published without one, its topic, and never cuts a label mid-word", async () => {
    const f = await fixture();
    const topic = (await loadAtlasTopic(f.source, "velmor-syndrome"))!;
    const findings = topic.sections.flatMap(({ findings }) => findings);
    const body = renderAtlasTopic(topic);
    expect(body).not.toContain("Question not recorded");
    // Findings with their card's question carry its Q number; one published without it is placed by its topic.
    const effect = findings.find(({ publicationNumber }) => publicationNumber === f.shown.effect)!;
    expect(body).toMatch(new RegExp(`">${f.shown.effect} · Q\\d+</text>`, "u"));
    const older = renderAtlasTopic({ ...topic, sections: topic.sections.map((section) => ({ ...section,
      findings: section.findings.map((finding) => finding.publicationNumber === effect.publicationNumber
        ? { ...finding, question: null } : finding) })) });
    expect(older).toContain(`<title>${effect.publicationNumber}: Topic: Velmor syndrome. ${escapeHtml(effect.claim)}.`);
    expect(older).toContain(`${effect.publicationNumber}: ${escapeHtml(effect.claim)}</a>.\nTopic: Velmor syndrome.`);
    expect(older).not.toContain("Question not recorded");
    // Every node's two lines are whole words of its finding, in order, the last with "…" when more is left.
    for (const finding of findings) {
      const node = new RegExp(`<a href="${findingPath(finding.publicationNumber)}">\\n<title>[^<]*</title>\\n<rect[^>]*/>\\n` +
        "<text[^>]*>[^<]*</text>\\n<text[^>]*>([^<]*)</text>\\n<text[^>]*>([^<]*)</text>", "u").exec(body);
      expect(node, finding.publicationNumber).not.toBeNull();
      const shown = [node![1]!, node![2]!].filter(Boolean).join(" ").replace(/…$/u, "");
      const claim = escapeHtml(finding.claim);
      expect(claim.startsWith(shown), `${finding.publicationNumber}: ${shown}`).toBe(true);
      expect(shown.length === claim.length || /^[\s\p{P}]/u.test(claim.slice(shown.length)) ||
        /[\s\p{P}]$/u.test(shown), `${finding.publicationNumber} ends mid-word: ${shown}`).toBe(true);
    }
  });

  it("wraps labels between words in any script, cutting only a word longer than a line", () => {
    expect(wrapWords("Supervised exercise therapy reduced pain more than usual care.", 19, 2))
      .toEqual(["Supervised exercise", "therapy reduced…"]);
    expect(wrapWords("Zentarine 20 mg halved the tremor score.", 19, 2)).toEqual(["Zentarine 20 mg", "halved the tremor…"]);
    expect(wrapWords("Short.", 19, 2)).toEqual(["Short."]);
    // A run with no spaces is cut where the line ends, and only then.
    expect(wrapWords("Over16weeks, clinicallyconfirmedcolds occurred", 19, 2)).toEqual(["Over16weeks,", "clinicallyconfirme…"]);
    // Chinese and Japanese take two columns a character and break between words; closing punctuation keeps its word.
    expect(wrapWords("泽他林减轻了成人的手部震颤，但恶心增加了。", 19, 2)).toEqual(["泽他林减轻了成人的", "手部震颤，但恶心…"]);
    expect(wrapWords("ゼンタリンは成人の手の震えを和らげたが、吐き気が増えた。", 19, 2)).toEqual(["ゼンタリンは成人の", "手の震えを和らげた…"]);
    // Thai, written without spaces between words, breaks between its words too.
    const thaiText = "เซนทารีนช่วยลดอาการสั่นของมือในผู้ใหญ่";
    const thai = wrapWords(thaiText, 19, 2);
    const words = [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(thaiText)].map(({ segment }) => segment);
    const boundaries = words.map((_, index) => words.slice(0, index + 1).join(""));
    expect(thai).toHaveLength(2);
    expect(boundaries).toContain(thai[0]);
    expect(boundaries).toContain(`${thai[0]}${thai[1]!.replace(/…$/u, "")}`);
    for (const text of ["Une étude inventée : la zentarine a réduit le tremblement de 30 %.", "Зентарин уменьшил тремор у взрослых.",
      "زنتارين خفف الرعشة لدى البالغين."]) {
      const lines = wrapWords(text, 19, 3);
      expect(lines.join(" ").replace(/…$/u, "").split(" ").every((word) => text.split(" ").includes(word) ||
        text.includes(word)), text).toBe(true);
      expect(lines.every((line) => Array.from(line).length <= 19), text).toBe(true);
    }
  });

  it("includes incoming links from other topics in their original direction, but no withdrawn endpoint", async () => {
    const f = await fixture();
    const published = await f.store.publish(9994, recordOf(oneFindingCard("An outside-topic finding.")));
    const external = await f.store.accept(9994, { ...acceptPayload({ wording: "An outside-topic finding." }),
      topic: { key: "outside", label: "Outside topic" } });
    await f.store.publications.decide({ cardNumber: 9994, findingNumber: 1, state: "accepted", atlasNumber: external,
      decidedAt: f.store.tick() });
    await f.store.record({ kind: "link", publicNumber: external, relation: "narrows", toPublicNumber: f.numbers.edited,
      disagreement: null, rationale: "Private rationale.", decidedWith: DECIDED_WITH });
    const topic = (await loadAtlasTopic(f.source, "velmor-syndrome"))!;
    expect(topic.connections).toContainEqual({
      from: { atlasNumber: external, publicationNumber: published.rows[0]!.publicationNumber },
      to: { atlasNumber: f.numbers.edited, publicationNumber: f.shown.edited }, relation: "narrows",
    });
    expect(topic.connections.filter(({ relation }) => relation === "contradicts")).toHaveLength(1);
    await f.store.record({ kind: "withdraw", publicNumber: external, version: 1,
      note: "Withdrawn outside-topic finding.", decidedWith: DECIDED_WITH });
    const after = (await loadAtlasTopic(f.source, "velmor-syndrome"))!;
    expect(after.connections.some(({ from, to }) => from.atlasNumber === external || to.atlasNumber === external)).toBe(false);
  });
});


// Full-text search and the findings map (plan docs/superpowers/plans/2026-11-02-atlas-full-text-search-and-findings-map.md)

describe("cross-topic inositol research collection", () => {
  const q = (text: string) => atlasSearchQuery(text).query!;

  it("joins D-chiro, scyllo and IP6 research by chemical family, without changing the original topics", async () => {
    const f = await fixture();
    const seed: Array<{ cardNumber: number; wording: string; key: string; label: string }> = [
      { cardNumber: 9701, wording: "D-chiro-inositol changed hormone measurements in ten invented participants.",
        key: "male-testosterone-supplements", label: "Male testosterone supplements" },
      { cardNumber: 9702, wording: "Phytate-rich food altered an invented mineral absorption outcome.",
        key: "ip6-phytic-acid", label: "IP6 (phytic acid): benefits and risks" },
      { cardNumber: 9703, wording: "Scyllo-inositol experimental study had a safety signal.",
        key: "inositol-adverse-reactions", label: "Inositol adverse reactions" },
    ];
    const publications: string[] = [];
    for (const item of seed) {
      const card = { ...oneFindingCard(item.wording), topic: { key: item.key, label: item.label } };
      const published = await f.store.publish(item.cardNumber, recordOf(card));
      publications.push(published.rows[0]!.publicationNumber);
    }
    const family = await loadAtlasTopic(f.source, "inositol");
    expect(family?.topic.label).toBe("Inositol: forms, benefits and risks");
    const grouped = family?.family?.groups ?? [];
    expect(grouped.flatMap((entry) => entry.findings.map((f) => f.publicationNumber)).sort()).toEqual([...publications].sort());
    expect(grouped.find((entry) => entry.key === "d-chiro")?.findings).toHaveLength(1);
    expect(grouped.find((entry) => entry.key === "scyllo")?.findings).toHaveLength(1);
    expect(grouped.find((entry) => entry.key === "ip6")?.findings).toHaveLength(1);
    const titleList = await loadAtlasTopics(f.source);
    expect(titleList.topics.find(({ key }) => key === "inositol")?.count).toBe(3);
    // A word-only search has a visible related-form result; an IP6-specific query is not expanded to every isomer.
    const broad = await loadAtlasSearch(f.source, { search: q("inositol") });
    for (const id of publications) expect(broad.results.some(({ finding }) => finding.publicationNumber === id)).toBe(true);
    expect(broad.results.find(({ finding }) => finding.publicationNumber === publications[1])?.relatedForm).toBe(true);
    const narrow = await loadAtlasSearch(f.source, { search: q("ip6") });
    expect(narrow.results.some(({ finding }) => finding.publicationNumber === publications[1])).toBe(true);
    expect(narrow.results.some(({ finding }) => finding.publicationNumber === publications[0])).toBe(false);
    const base = await serve(pages(f.source));
    const topic = await text(base, "/atlas/topics/inositol");
    expect(topic.response.status).toBe(200);
    expect(topic.body).toContain("Myo-inositol: psychiatric, metabolic and epilepsy evidence");
    // The research dossier is a real, source-linked page, not merely a list of 7 short findings.
    for (const claim of ["Which form has the best evidence", "25.0%", "26.8%",
      "4.1 visible motor seizures", "Testosterone 222.8", "2014",
      "Iron and zinc bioavailability", "D-pinitol", "PSSD forum benefits",
      "No Atlas finding"]) {
      // Some labels live inside study titles or source references. Check the rendered complete topic, not tool metadata.
      if (claim !== "No Atlas finding") expect(topic.body).toContain(claim);
    }
    expect(topic.body).toContain("No separate Atlas finding is filed");
    expect(topic.body).toContain("Primary studies and evidence boundaries");
    expect(topic.body).toContain("Safety and evidence limitations across forms");
    expect(topic.body).toContain("pubmed.ncbi.nlm.nih.gov/40920401/");
    expect(topic.body).toContain("pubmed.ncbi.nlm.nih.gov/39632506/");
    expect(topic.body).toContain("noindex");

    expect(topic.body).toContain("Research still to consolidate");
    for (const id of publications) expect(topic.body).toContain("/atlas/findings/" + id);
    expect((await text(base, "/atlas/search?q=inositol")).body).toContain("consolidated inositol overview");
    expect((await text(base, "/atlas/findings/" + publications[1])).body)
      .toContain('href="/atlas/topics/inositol"');
  });

  it("does not publish findings deliberately kept for research in the public family view", async () => {
    const f = await fixture();
    const result = await f.store.publish(9704, recordOf({ ...oneFindingCard("Myo-inositol has an experimental effect."),
      topic: { key: "inositol-epilepsy", label: "Inositol and epilepsy" } }));
    const publication = result.rows[0]!.publicationNumber;
    const keep = new AtlasKeptReview({ publications: f.store.publications, now: () => new Date("2026-11-04T12:00:00.000Z") });
    await keep.run({ action: "keep_for_research", items: [publication], reason: "research not yet curated" });
    const visible = await f.store.publish(9705, recordOf({ ...oneFindingCard("D-chiro-inositol was studied in a trial."),
      topic: { key: "inositol-hormones", label: "Inositol hormone research" } }));
    const visibleNumber = visible.rows[0]!.publicationNumber;
    const broad = await loadAtlasTopic(f.source, "inositol");
    expect(broad?.family?.groups.some((section) => section.findings.some((finding) => finding.publicationNumber === visibleNumber))).toBe(true);
    expect(broad?.family?.groups.some((section) => section.findings.some((finding) => finding.publicationNumber === publication))).toBe(false);
    const url = await serve(pages(f.source));
    expect((await text(url, "/atlas/topics/inositol")).body).not.toContain('href="/atlas/findings/' + publication + '"');
    expect((await loadAtlasSearch(f.source, { search: q("myo-inositol") })).results
      .some(({ finding }) => finding.publicationNumber === publication)).toBe(false);
  });
});

describe("full-text search", () => {
  const ids = (body: string) => [...body.matchAll(/class="finding-claim"><a href="\/atlas\/findings\/(P-\d+)"/gu)]
    .map((match) => match[1]);
  const q = (words: string) => atlasSearchQuery(words).query!;
  const wording = (text: string, rest: AtlasSearchText[] = []): AtlasSearchText[] => [{ field: "wording", text }, ...rest];
  const rank = (words: string, texts: AtlasSearchText[]) => atlasSearchMatch(q(words), texts)?.rank;

  it("matches inside longer words in any script, and a single letter or digit only on its own", () => {
    // Every example is synthetic; the words are examples, not a list the search holds.
    expect(rank("vitamin d", wording("Vitamin D3 lowered falls."))).toBe(0);
    expect(rank("vitamin d", wording("Vitamin B12 deficiency is common."))).toBeUndefined();
    expect(rank("vitamin", wording("Vitamins A and E."))).toBe(1);
    expect(rank("omega 3", wording("Omega-3 fatty acids."))).toBe(0);
    expect(rank("3", wording("60 of 240 adults."))).toBeUndefined();
    expect(rank("strasse", wording("Straße"))).toBe(0);
    expect(rank("ΒΙΤΑΜΙΝΗ", wording("η βιταμίνη D"))).toBe(0);
    expect(rank("витамин", wording("Витамины D и кальций"))).toBe(1);
    expect(rank("فيتامين", wording("فيتامين د يقلل السقوط"))).toBe(0);
    expect(rank("किताब", wording("यह किताब है"))).toBe(0);
    // Scripts written without spaces: a word inside a run, one character of a script without capitals, and a Latin
    // letter standing on its own among them (which also ends the run before it).
    expect(rank("维生素", wording("维生素D可以降低骨折风险"))).toBe(0);
    expect(rank("骨折", wording("维生素D可以降低骨折风险"))).toBe(1);
    expect(rank("维生素 d", wording("维生素D可以降低骨折风险"))).toBeDefined();
    expect(rank("铁", wording("补铁剂"))).toBe(1);
    expect(rank("ビタミン", wording("ビタミンDは転倒を減らした"))).toBeDefined();
    expect(rank("วิตามิน", wording("วิตามินดีช่วยลดการหกล้ม"))).toBe(1);
    expect(rank("ecole", wording("L'ÉCOLE"))).toBe(0);
    expect(rank("l", wording("L'ÉCOLE"))).toBe(0);
  });

  it("keeps short words and numbers precise: no number inside a longer one, no two-letter word inside a longer word", () => {
    // Every example is synthetic; the words are examples, not a list the search holds.
    expect(rank("50 mg", wording("500 mg of an invented option eased it."))).toBeUndefined();
    expect(atlasSearchMatch(q("50 mg"), wording("An invented option eased it.", [{ field: "numbers", text: "50 mg\nplacebo" }])))
      .toEqual({ rank: 2, asTyped: true, foundIn: ["numbers"] });
    expect(atlasSearchMatch(q("12 weeks"), wording("Over weeks of use.", [{ field: "sources", text: "PMID 40123456" },
      { field: "number", text: "P-1012\nF-1120" }]))).toBeUndefined();
    expect(rank("2026", wording("In 20261 invented trials."))).toBeUndefined();
    expect(rank("ms fatigue", wording("Fatigue symptoms eased."))).toBeUndefined();
    expect(atlasSearchMatch(q("MS fatigue"), wording("Fatigue eased.", [{ field: "applies_to", text: "Adults with MS" }])))
      .toEqual({ rank: 2, asTyped: false, foundIn: ["wording", "applies_to"] });
    expect(rank("ED", wording("Treated adults improved."))).toBeUndefined();
    expect(rank("ED", wording("Adults with ED improved."))).toBe(0);
    expect(rank("d3", wording("Vitamin D30 is invented."))).toBeUndefined();
    expect(rank("b12", wording("Vitamin B12 deficiency."))).toBe(0);
    // Three letters, or a script without capitals, may still sit inside a longer word.
    expect(rank("flu", wording("Influenza vaccines."))).toBe(1);
    expect(rank("铁", wording("补铁剂"))).toBe(1);
  });

  it("folds accents but keeps the marks that tell words apart", () => {
    expect(rank("cafe", wording("Café au lait"))).toBe(0);
    expect(rank("ไข้", wording("ไข่ไก่"))).toBeUndefined();
    expect(rank("ไข่", wording("ไข่ไก่"))).toBe(1);
    expect(rank("コーヒー", wording("コピーした資料"))).toBeUndefined();
    expect(rank("コピー", wording("コピーした資料"))).toBe(1);
  });

  it("needs every word somewhere, ranks the wording first and whole words before parts, and says where it found them", () => {
    const texts = wording("Zentarine halved the tremor score.", [
      { field: "why_not_usual", text: "Quick answers call it gentle." },
      { field: "sources", text: "PMID 40123456" },
    ]);
    expect(atlasSearchMatch(q("gentle"), texts)).toEqual({ rank: 2, asTyped: true, foundIn: ["why_not_usual"] });
    expect(atlasSearchMatch(q("tremor gentle"), texts)).toEqual({ rank: 2, asTyped: false, foundIn: ["wording", "why_not_usual"] });
    expect(atlasSearchMatch(q("gent"), texts)).toEqual({ rank: 3, asTyped: true, foundIn: ["why_not_usual"] });
    expect(atlasSearchMatch(q("score 40123456"), wording("A score.", [{ field: "sources", text: "PMID 401234567 and 40123456" }])))
      .toEqual({ rank: 2, asTyped: false, foundIn: ["wording", "sources"] });
    expect(atlasSearchMatch(q("nausea weeks"), wording("A claim.", [{ field: "numbers", text: "nausea\n12 weeks" }])))
      .toEqual({ rank: 2, asTyped: false, foundIn: ["numbers"] });
    expect(atlasSearchMatch(q("PMID  40123456"), texts)).toEqual({ rank: 2, asTyped: true, foundIn: ["sources"] });
    expect(atlasSearchMatch(q("40123456 pmid"), texts)).toEqual({ rank: 2, asTyped: false, foundIn: ["sources"] });
    expect(atlasSearchMatch(q("zentarine score"), texts)).toEqual({ rank: 0, asTyped: false, foundIn: ["wording"] });
    expect(atlasSearchMatch(q("zentar tremor"), texts)).toEqual({ rank: 1, asTyped: false, foundIn: ["wording"] });
    for (const quoted of ['"tremor score"', "«tremor score»", "„tremor score“", "「tremor score」"]) {
      expect(atlasSearchMatch(q(quoted), texts), quoted).toEqual({ rank: 0, asTyped: true, foundIn: ["wording"] });
    }
    expect(atlasSearchMatch(q("score tremor"), texts)).toEqual({ rank: 0, asTyped: false, foundIn: ["wording"] });
    expect(atlasSearchMatch(q("tremor absent"), texts)).toBeUndefined();
  });

  it("reads every text a finding's page shows and nothing it hides", async () => {
    const f = await fixture();
    const found = async (words: string) => (await loadAtlasSearch(f.source, { search: q(words) })).results
      .map(({ finding, foundIn }) => ({ number: finding.publicationNumber, foundIn }));
    // Further down the page: why it isn't the usual answer, what would change it, the numbers, the searches, sources.
    expect(await found("harms")).toEqual([{ number: f.shown.effect, foundIn: ["why_not_usual"] }]);
    // The usual answer: the card's for an unreviewed finding, the accepted version's for a checked one.
    expect((await found("tolerated")).map(({ number }) => number).sort()).toEqual([f.shown.effect, f.shown.nothingFound].sort());
    expect((await found("tolerated")).map(({ foundIn }) => foundIn)).toEqual([["usual_answer"], ["usual_answer"]]);
    expect((await found("CANONICALUSUALANSWER")).map(({ number }) => number).sort())
      .toEqual([f.shown.edited, f.shown.lowDose, f.shown.lead].sort());
    expect(await found("nausea")).toEqual([{ number: f.shown.effect, foundIn: ["wording"] }]);
    expect((await found("similar size")).map(({ number }) => number).sort())
      .toEqual([f.shown.edited, f.shown.effect, f.shown.lowDose, f.shown.lead].sort());
    // Both hold every word whole in their wording; the one whose search holds the words as typed comes first. "Found
    // in" names, for each word, the first part of the page where it matches best.
    expect(await found("zentarine voice tremor")).toEqual([
      { number: f.shown.nothingFound, foundIn: ["wording"] },
      { number: f.shown.lead, foundIn: ["wording"] },
    ]);
    expect((await found("pmid 40123456")).map(({ number }) => number).sort()).toEqual([f.shown.edited, f.shown.lowDose].sort());
    expect(await found(f.numbers.lowDose)).toEqual([{ number: f.shown.lowDose, foundIn: ["number"] }]);
    // P-1003 is two words, which an F number's digits can share; the number as typed comes first.
    expect((await found(f.shown.hip))[0]).toEqual({ number: f.shown.hip, foundIn: ["number"] });
    // Never a label the pages add, the card's or version's hidden texts, or a publication that does not show.
    expect(await found("moderate")).toEqual([]);
    for (const hidden of [NEVER.whoElse, NEVER.whatItChanges, NEVER.cardWording, NEVER.answerQuote,
      NEVER.videoFinding, NEVER.olderVideoFinding, NEVER.rejected, NEVER.unpublished, NEVER.pending, NEVER.withdrawnClaim,
      "LINKRATIONALESENTINEL", "WITHDRAWNNOTE", "zentarine.trials"]) {
      expect(await found(hidden), hidden).toEqual([]);
    }
    const edited = (await loadAtlasFindings(f.source)).findings.find(({ publicationNumber }) => publicationNumber === f.shown.edited)!;
    expect(searchTextsOf(edited).map(({ field }) => field)).toEqual(["wording", "question", "usual_answer", "applies_to",
      "subject", "topic", "why_not_usual", "what_would_change_it", "numbers", "sources", "number"]);
    expect(searchTextsOf(edited).find(({ field }) => field === "sources")!.text)
      .toBe("An invented trial\nDOI 10.0000/synthetic-velmor-a\nPMID 40123456");
  });

  it("W394 leaves every existing ordinary finding fixture byte-for-byte unchanged", async () => {
    const f = await fixture();
    const findings = (await loadAtlasFindings(f.source)).findings;
    const digests: string[][] = [];
    for (const finding of findings) {
      const model = (await loadAtlasFinding(f.source, finding.publicationNumber))!;
      digests.push([finding.publicationNumber, ...[false, true].map(readerLayout =>
        sha256(renderAtlasFinding({ ...model, readerLayout })))]);
    }
    // Full-page SHA-256 at dc903a4e8 (normal, reader), before the companion was introduced.
    expect(digests).toEqual([
      ["P-1006", "0cbbad2f13b7ebeffa5f04e7d9a1aaedf8dca2118320b6fe35dc06bb9fe81e4b", "d4fa3005edef55b62a18839c7e6d44b1a5a914147631c6b2cbfa0bf786afc9ca"],
      ["P-1005", "bddcd1dabf89e6a9ab15539321eecc099db9437d2c92450835468cf987ae7c4f", "11455255094d4e59509e6ec2563a4c6299035d5c19ae1d725e057e13580f422b"],
      ["P-1004", "bd53fa4a30d8e173b860ea362e54e23550c40035db2c50d3d3e769a3313107cb", "b966c229c2bf79b260aecfaa8ac23d92fccc43243a8c7cda94c496b563087744"],
      ["P-1003", "ac13c596bc0198ac87fc8c7a7ff4da0eef0c048e96951fc73a964b0849904e39", "59cededdc4fea6dde48f15fdf1e8588bd2f7aa46559db52693c6aceb0c14a807"],
      ["P-1002", "f06e258715fbed7b9d209ddb12d7e374c6cc55891bd9773ab052cf0dfdf0008d", "41fd44fa7d15d3350f4f46e99bc2b35d9784dde1284fed9fda36dbb89e1365e3"],
      ["P-1001", "99a5e2edbf9182ac76b8f946873d88100310dd98e9704ddf67a7994a2694bde4", "3afc8231dcb644f77e30bcd0aafe0a45826d9141898969289f81c794dc4092ce"],
    ]);
  });

  it("reads only text the pages show: each part of a finding's search text is on its page", async () => {
    const f = await fixture();
    const base = await serve(pages(f.source));
    for (const finding of (await loadAtlasFindings(f.source)).findings) {
      const page = (await text(base, findingPath(finding.publicationNumber))).body;
      for (const { field, text: value } of searchTextsOf(finding)) {
        for (const line of value.split("\n")) {
          expect(page, `${finding.publicationNumber} ${field}: ${line}`).toContain(escapeHtml(line));
        }
      }
    }
  });

  it("projects only shared current tags, uses exact folded names for taps, and respects switch-off", async () => {
    const f = await fixture();
    const {effect,hip,lowDose} = f.shown;
    const rows = [
      {itemNumber:effect,topicTags:[{name:"Diarrea",other_names:["Diarrhée","Диарея"]},{name:"Unique tag",other_names:[]}]},
      {itemNumber:hip,topicTags:[{name:"DIARRHÉE",other_names:["gastric"]}]},
      {itemNumber:lowDose,topicTags:[{name:"Unrelated",other_names:["gastric"]}]},
      {itemNumber:f.hidden.held,topicTags:[{name:"Unique tag",other_names:[]}]},
      {itemNumber:f.hidden.withdrawn,topicTags:[{name:"Unique tag",other_names:[]}]},
    ];
    const source = await withClearedTags(new InMemoryAtlasPageSource({publications:f.store.publications,canonical:f.store.canonical,
      topicTags:()=>rows}));
    const off = (await loadAtlasFinding(source,effect))!;
    expect(renderAtlasFinding(off)).not.toContain("Diarrea");
    const on = (await loadAtlasFinding(source,effect,{includeTags:true}))!;
    expect(on.topicTagLinks).toEqual(["Diarrea"]);
    const body = renderAtlasFinding({...on,readerLayout:true});
    expect(body).toContain("Diarrea");
    expect(body).not.toContain("Диарея");
    const tap = await loadAtlasFindings(source,{tag:{from:effect,name:"DIARREA"}});
    expect(tap.findings.map(r=>r.publicationNumber)).toEqual([hip]);
    expect(renderAtlasFindings(tap)).toContain("Other findings tagged Diarrea");
    const index = await loadAtlasSearchIndex(source,false,true);
    for (const alias of ["diarrea","diarrhee","ДИАРЕЯ"]) {
      const matches = searchAtlasIndex(index,{search:q(alias)});
      expect(matches.results.some(r=>r.finding.publicationNumber===effect && r.alsoCalled?.length)).toBe(true);
    }
    expect(searchAtlasIndex(index,{search:q("gas")}).results.some(r=>r.alsoCalled?.length)).toBe(false);
    expect(searchAtlasIndex(await loadAtlasSearchIndex(source),{search:q("диарея")}).total).toBe(0);
    expect(renderAtlasSearch({text:"диарея",message:null,results:searchAtlasIndex(index,{search:q("диарея")})}))
      .toContain("also called: Диарея");
    await f.store.publications.withdraw({publicationNumbers:[hip],reason:"owner_unpublished",ownerReason:"Synthetic withdrawal",withdrawnAt:f.store.tick()});
    expect((await loadAtlasFinding(source,effect,{includeTags:true}))?.topicTagLinks).toBeUndefined();
    expect((await loadAtlasFindings(source,{tag:{from:effect,name:"Diarrea"}})).findings).toEqual([]);
    const after = await loadAtlasSearchIndex(source,false,true);
    expect(searchAtlasIndex(after,{search:q("diarrhee")}).results.some(r=>r.finding.publicationNumber===hip)).toBe(false);
  });

  it("explains other-name search only on new reader pages", async () => {
    const f = await fixture();
    const source = await withClearedTags(new InMemoryAtlasPageSource({ publications: f.store.publications, canonical: f.store.canonical,
      topicTags: () => [{ itemNumber: f.shown.effect, topicTags: [{ name: "Invented tag", other_names: ["Readeraliasfixture"] }] }] }));
    const off = await serve(pages(source, { readerPages: false }));
    const on = await serve(pages(source, { readerPages: true }));
    const oldEnding = "what would change it, its sources and its number.</p>";
    const newEnding = "what would change it, its sources, its number and the other names an AI gave its topic.</p>";
    const extraLine = "<li>Other names count only as whole words, and findings found only by them come last.</li>";
    const paths = ["/atlas/search", "/atlas/search?q=zentarine", "/atlas/search?q=Readeraliasfixture"];
    const legacyPages = await Promise.all(paths.map(path => text(off, path)));
    const readerPages = await Promise.all(paths.map(path => text(on, path)));
    for (let i = 0; i < paths.length; i++) {
      const legacy = legacyPages[i]!, reader = readerPages[i]!;
      expect(legacy.response.status).toBe(200);
      expect(reader.response.status).toBe(200);
      expect(legacy.body).toContain(oldEnding);
      expect(legacy.body).not.toContain(newEnding);
      expect(legacy.body).not.toContain(extraLine);
      expect(reader.body).toContain(newEnding);
      expect(reader.body).not.toContain(oldEnding);
      expect(reader.body).toContain(extraLine);
    }
    // Apart from the reader-only W71 phone header, the empty search differs only by the two requested wording changes.
    const withoutPhoneHeader = readerPages[0]!.body
      .replace('class="site-header reader-header"', 'class="site-header"')
      .replace(/<div class="shell phone-header">[\s\S]*?<\/details><\/div>(?=<\/header>)/u, "");
    const onLink=`<link rel="stylesheet" href="${atlasStylesheetPath(true)}">`;
    const offLink=`<link rel="stylesheet" href="${atlasStylesheetPath(false)}">`;
    expect(withoutPhoneHeader.split(onLink)).toHaveLength(2);
    expect(legacyPages[0]!.body.split(offLink)).toHaveLength(2);
    expect(withoutPhoneHeader.replace(onLink,offLink).replace(newEnding, oldEnding).replace("\n" + extraLine, "")).toBe(legacyPages[0]!.body);
    expect(legacyPages[2]!.body).toContain("No findings match these words.");
    expect(readerPages[2]!.body).toContain("also called: Readeraliasfixture");
    expect(ids(readerPages[2]!.body)).toContain(f.shown.effect);
  });

  it("excludes kept findings even when the research projection includes their tags", async () => {
    const f=await fixture();
    const {effect,hip}=f.shown;
    const review=new AtlasKeptReview({publications:f.store.publications,now:()=>new Date("2026-11-04T12:00:00Z")});
    expect((await review.run({action:"keep_for_research",publication:hip,reason:"Synthetic test"})).ok).toBe(true);
    const tagged=await withClearedTags(new InMemoryAtlasPageSource({publications:f.store.publications,canonical:f.store.canonical,
      topicTags:()=>[{itemNumber:effect,topicTags:[{name:"Sharedtag",other_names:[]}]},
        {itemNumber:hip,topicTags:[{name:"Sharedtag",other_names:["Keptalias"]}]}]}));
    // Research reads may include kept rows; page eligibility is independently enforced.
    const source:AtlasPageSource={read:work=>tagged.read(reads=>work({...reads,
      listPublications:query=>reads.listPublications({...query,includeKept:true})}))};
    expect((await loadAtlasFinding(source,hip,{includeTags:true}))?.finding.kept).toBe(true);
    expect((await loadAtlasFinding(source,hip,{includeTags:true}))?.topicTagLinks).toBeUndefined();
    expect((await loadAtlasFinding(source,effect,{includeTags:true}))?.topicTagLinks).toBeUndefined();
    expect((await loadAtlasFindings(source,{tag:{from:effect,name:"Sharedtag"}})).findings).toEqual([]);
    const index=await loadAtlasSearchIndex(source,true,true);
    expect(index.entries.some(e=>e.finding.publicationNumber===hip && e.finding.kept)).toBe(true);
    expect(searchAtlasIndex(index,{search:q("Keptalias")}).total).toBe(0);
  });

  it("takes another finding's tag link off at the next HTTP request after withdrawal", async () => {
    const f=await fixture(), {effect,hip}=f.shown;
    const source=await withClearedTags(new InMemoryAtlasPageSource({publications:f.store.publications,canonical:f.store.canonical,
      topicTags:()=>[effect,hip].map(itemNumber=>({itemNumber,topicTags:[{name:"Withdrawaltesttag",other_names:[]}]}))}));
    const signal=new AtlasChangeSignal();
    const counter={reads:0};
    const wrapped:AtlasPageSource={read:work=>{counter.reads++;return source.read(work);}};
    const base=await serve(pages(wrapped,{signal,readerPages:true}));
    const path=findingPath(effect);
    expect((await text(base,path)).body).toContain("Withdrawaltesttag");
    expect((await text(base,path)).body).toContain("Withdrawaltesttag");
    expect(counter.reads).toBe(1);
    await announcingPublicationStore(f.store.publications,signal).withdraw({publicationNumbers:[hip],
      reason:"owner_unpublished",ownerReason:"Synthetic withdrawal",withdrawnAt:f.store.tick()});
    expect((await text(base,path)).body).not.toContain("Withdrawaltesttag");
    expect(counter.reads).toBe(2);
  });

  it("caches tag search and each filtered list until a change, and keeps ordinary search if tags fail", async () => {
    const f=await fixture(), {effect,hip}=f.shown;
    let tagsFail=false;
    const source=await withClearedTags(new InMemoryAtlasPageSource({publications:f.store.publications,canonical:f.store.canonical,
      topicTags:()=>{if(tagsFail) throw new Error("synthetic tag read failure"); return [effect,hip].map(itemNumber=>({
        itemNumber,topicTags:[{name:"Cachetag",other_names:["Cachealias"]}]}));}}));
    const counter={reads:0}, signal=new AtlasChangeSignal();
    const wrapped:AtlasPageSource={read:work=>{counter.reads++;return source.read(work);}};
    const base=await serve(pages(wrapped,{signal,readerPages:true}));
    expect((await text(base,"/atlas/search?q=Cachealias")).body).toContain("Cachealias");
    expect((await text(base,"/atlas/search?q=Cachetag")).body).toContain("also called");
    expect(counter.reads).toBe(1);
    const path=(from:string,tag:string)=>`/atlas/findings?from=${from}&tag=${tag}`;
    expect(ids((await text(base,path(effect,"Cachetag"))).body)).toContain(hip);
    expect(ids((await text(base,path(hip,"Cachetag"))).body)).toContain(effect);
    expect(ids((await text(base,path(effect,"Other"))).body)).not.toContain(hip);
    await text(base,path(effect,"Cachetag"));
    expect(counter.reads).toBe(4);
    tagsFail=true; signal.announce();
    const result=await text(base,"/atlas/search?q=zentarine");
    expect(result.response.status).toBe(200);
    expect(ids(result.body)).toContain(effect);
    expect(counter.reads).toBe(6);
    const failed=await text(base,path(effect,"Cachetag"));
    expect(failed.response.status).toBe(503);
    expect(failed.body).not.toContain("No other shown finding shares this tag.");
    // No change signal: the failed result must not have been cached as an empty successful list.
    tagsFail=false;
    const recovered=await text(base,path(effect,"Cachetag"));
    expect(recovered.response.status).toBe(200);
    expect(ids(recovered.body)).toContain(hip);
  });

  it("measures search cost before and after the tag index on 2,050 invented findings", async () => {
    const seed = (await loadAtlasFindings((await fixture()).source)).findings[0]!;
    const baseline:AtlasSearchIndex = {bytes:0,entries:Array.from({length:2050},(_,i)=>({
      finding:{...seed,publicationNumber:`P-${10000-i}`},
      texts:foldAtlasSearchTexts([{field:"wording",text:i%10===0?"An invented common ecstasy finding":"An invented common finding"}]),
    }))};
    const withNames:AtlasSearchIndex = {bytes:0,entries:baseline.entries.map((e,i)=>({...e,
      tagNames:[{name:i%2===0?"Ecstasy":"Écstasy",folded:atlasSearchFold("Ecstasy")}]}))};
    const search=q("common ecstasy");
    const measure = (index:AtlasSearchIndex) => {
      for(let i=0;i<5;i++) searchAtlasIndex(index,{search});
      const start=performance.now();
      for(let i=0;i<30;i++) searchAtlasIndex(index,{search});
      return (performance.now()-start)/30;
    };
    const before=measure(baseline),after=measure(withNames);
    console.info(`Atlas 2050 invented findings, ms per search: before=${before.toFixed(3)}, after=${after.toFixed(3)}`);
    expect(searchAtlasIndex(baseline,{search}).total).toBe(205);
    const result=searchAtlasIndex(withNames,{search});
    expect(result.total).toBe(2050);
    expect(result.results.every(r=>r.alsoCalled===undefined)).toBe(true);
    expect(searchAtlasIndex(withNames,{search,page:12}).results.every(r=>r.alsoCalled?.length)).toBe(true);
  });

  it.each([400, 2050])("measures the cached visibility read, warm/cold search and finding page on %i invented rows", async (count) => {
    const fixtureData=await fixture();
    const [seed]=await fixtureData.source.read(reads=>reads.listPublications({publicationNumbers:[fixtureData.shown.effect],limit:1}));
    const pubs=Array.from({length:count},(_,i)=>({...seed!,publicationNumber:`P-${10000-i}`}));
    const tagRows=pubs.map(({publicationNumber})=>({itemNumber:publicationNumber,
      topicTags:[{name:"Invented tag",other_names:["Ecstasy"]}]}));
    const source:AtlasPageSource=await withClearedTags({read:work=>fixtureData.source.read(reads=>work({...reads,
      listPublications:async query=>pubs.filter(p=>(query.before===undefined || Number(p.publicationNumber.slice(2))<Number(query.before.slice(2))) &&
        (query.publicationNumbers===undefined || query.publicationNumbers.includes(p.publicationNumber))).slice(0,query.limit),
      listTopicTags:async()=>tagRows,listCardSiblings:async()=>[],
    }))});
    const search=q("ecstasy");
    const measure=async<T,>(work:()=>Promise<T>)=>{
      const start=performance.now(), value=await work();
      return {ms:performance.now()-start,value};
    };
    const coldBefore=await measure(async()=>{const index=await loadAtlasSearchIndex(source);return {index,result:searchAtlasIndex(index,{search})};});
    const coldAfter=await measure(async()=>{const index=await loadAtlasSearchIndex(source,false,true,true);return {index,result:searchAtlasIndex(index,{search})};});
    const warmBefore=await measure(async()=>searchAtlasIndex(coldBefore.value.index,{search}));
    const warmAfter=await measure(async()=>searchAtlasIndex(coldAfter.value.index,{search}));
    const path=findingPath(pubs[0]!.publicationNumber);
    const off=await serve(pages(source)), on=await serve(pages(source,{readerPages:true}));
    const coldPageBefore=await measure(()=>text(off,path));
    const coldPageAfter=await measure(()=>text(on,path));
    const pageBefore=await measure(()=>text(off,path));
    const pageAfter=await measure(()=>text(on,path));
    console.info(`Atlas ${count} in-memory snapshot path ms`,JSON.stringify({
      coldBefore:coldBefore.ms,coldAfter:coldAfter.ms,warmBefore:warmBefore.ms,warmAfter:warmAfter.ms,
      coldPageBefore:coldPageBefore.ms,coldPageAfter:coldPageAfter.ms,pageBefore:pageBefore.ms,pageAfter:pageAfter.ms,
    }));
    expect(coldBefore.value.result.total).toBe(0);
    expect(coldAfter.value.result.total).toBe(count);
    expect(warmBefore.value.total).toBe(0);
    expect(warmAfter.value.total).toBe(count);
    expect(pageBefore.value.body).not.toContain("Invented tag");
    expect(pageAfter.value.body).toContain("Invented tag");
  },120_000);

  it("lists at most 100 pages of 20, says so, and never offers a page past them", async () => {
    const seed = (await loadAtlasFindings((await fixture()).source)).findings[0]!;
    const index: AtlasSearchIndex = { bytes: 0, entries: Array.from({ length: 2_050 }, (_, number) => ({
      finding: { ...seed, publicationNumber: `P-${10_000 - number}` },
      texts: foldAtlasSearchTexts([{ field: "wording", text: `An invented common finding ${number}.` }]),
    })) };
    const last = searchAtlasIndex(index, { search: q("common"), page: 100 });
    expect(last).toMatchObject({ total: 2_050, page: 100, pages: 100 });
    expect(last.results.map(({ finding }) => finding.publicationNumber)).toEqual(
      Array.from({ length: 20 }, (_, offset) => `P-${10_000 - 1_980 - offset}`));
    expect(() => searchAtlasIndex(index, { search: q("common"), page: 101 })).toThrow("ATLAS_SEARCH_PAGE_INVALID");
    const body = renderAtlasSearch({ text: "common", message: null, results: last });
    expect(body).toContain("2,050 findings match; the first 2,000 are listed, page 100 of 100. Add words to narrow the search.");
    expect(body).not.toContain('rel="next"');
    expect(body).toContain('<a rel="prev" href="/atlas/search?q=%63%6f%6d%6d%6f%6e&amp;page=99">Previous results</a>');
    const first = renderAtlasSearch({ text: "common", message: null, results: searchAtlasIndex(index, { search: q("common") }) });
    expect(first).toContain("page 1 of 100.");
    expect(first).toContain('<a rel="next" href="/atlas/search?q=%63%6f%6d%6d%6f%6e&amp;page=2">Next results</a>');
  });

  it("matches against the findings' text kept like a page: one read until a change or 60 seconds, within its size bound", async () => {
    const f = await fixture();
    let reads = 0;
    const source: AtlasPageSource = { read: async (work) => { reads += 1; return f.source.read(work); } };
    const signal = new AtlasChangeSignal();
    let now = Date.parse(SAVED_AT);
    const base = await serve(pages(source, { signal, now: () => now }));
    await Promise.all([text(base, "/atlas/search?q=zentarine"), text(base, "/atlas/search?q=placebo&page=2")]);
    expect(reads).toBe(1);
    now += 59_000;
    expect(ids((await text(base, "/atlas/search?q=harms")).body)).toEqual([f.shown.effect]);
    expect(reads).toBe(1);
    now += 2_000;
    await text(base, "/atlas/search?q=zentarine");
    expect(reads).toBe(2);
    signal.announce();
    await text(base, "/atlas/search?q=zentarine");
    expect(reads).toBe(3);
    const uncached = await serve(pages(source, { searchIndex: { maxBytes: 0 } }));
    await text(uncached, "/atlas/search?q=zentarine");
    await text(uncached, "/atlas/search?q=zentarine");
    expect(reads).toBe(5);
  });

  it("puts wording matches first, whole words before parts and newer before older, and pages by number", async () => {
    const store = atlas();
    const publish = async (cardNumber: number, claim: string, why = "Quick answers miss it.") =>
      (await store.publish(cardNumber, recordOf(oneFindingCard(claim, { why_not_usual: why })))).rows[0]!.publicationNumber;
    const elsewherePart = await publish(7001, "A finding about sleep.", "Magnesiumcitrat is what was sold.");
    const wordingWhole = await publish(7002, "Magnesium eased cramps in one invented trial.");
    const elsewhereWhole = await publish(7003, "A finding about cramps.", "Quick answers forget magnesium.");
    const wordingPart = await publish(7004, "Magnesiumcitrat eased cramps in one invented trial.");
    const newerWordingWhole = await publish(7005, "Magnesium did nothing for sleep in one invented trial.");
    const source = new InMemoryAtlasPageSource({ publications: store.publications });
    const results = await loadAtlasSearch(source, { search: q("magnesium") });
    expect(results.results.map(({ finding }) => finding.publicationNumber))
      .toEqual([newerWordingWhole, wordingWhole, wordingPart, elsewhereWhole, elsewherePart]);
    expect(results).toMatchObject({ total: 5, page: 1, pages: 1 });
    await expect(loadAtlasSearch(source, { search: q("magnesium"), page: 0 })).rejects.toThrow("ATLAS_SEARCH_PAGE_INVALID");
    await expect(loadAtlasSearch(source, { search: q("magnesium"), page: 101 })).rejects.toThrow("ATLAS_SEARCH_PAGE_INVALID");
    const base = await serve(pages(source));
    const page = await text(base, "/atlas/search?q=magnesium");
    expect(page.body).toContain('<p role="status">5 findings match.</p>');
    expect(page.body).toContain("Found in the wording.");
    expect(page.body).toContain("Found in why it isn’t the usual answer.");
    expect(page.body).not.toContain('rel="next"');
    expect(page.body).toContain("Search reads each finding’s whole text");
    expect(page.body).toContain("(for example, the D in vitamin D, MS or D3) counts only where it stands on its own, and a " +
      "number never counts inside a longer number (for example, 50 doesn’t find 500).");
    for (const odd of ["0", "abc", "101", "1e2", "-1", "2.5"]) {
      expect((await text(base, `/atlas/search?q=magnesium&page=${odd}`)).body).toContain("5 findings match.");
    }
    const beyond = await text(base, "/atlas/search?q=magnesium&page=3");
    expect(beyond.body).toContain("There are no results on this page.");
    expect(beyond.body).toContain('rel="prev" href="/atlas/search?q=%6d%61%67%6e%65%73%69%75%6d"');
    expect(beyond.response.headers.get("cache-control")).toBe("private, no-store");
    expect((await text(base, "/atlas/search?q=absentword")).body).toContain('<p role="status">No findings match these words.</p>');
  });
});

describe("claim strength (the owner, 2 Nov 2026)", () => {
  it("scores a claim by how sure, its kind and a clear difference, from declared fields alone", () => {
    const numbers = (optionEvents: number, optionTotal: number, comparatorEvents: number, comparatorTotal: number) =>
      [{ optionEvents, optionTotal, comparatorEvents, comparatorTotal }];
    expect(claimStrength({ certainty: "high", kind: "correction", numbers: [] }))
      .toEqual({ certainty: 3, kind: 2, difference: 0, total: 5 });
    expect(claimStrength({ certainty: "moderate", kind: "effect", numbers: numbers(60, 240, 36, 240) }))
      .toEqual({ certainty: 2, kind: 1, difference: 1, total: 4 });
    // A difference whose range includes no difference counts nothing; 10 out of 100 a point, at most 3.
    expect(claimStrength({ certainty: "low", kind: "harm", numbers: numbers(30, 120, 18, 120) }).difference).toBe(0);
    expect(claimStrength({ certainty: "very_low", kind: "overlooked_option", numbers: numbers(90, 100, 10, 100) }))
      .toEqual({ certainty: 0, kind: 2, difference: 3, total: 5 });
    expect(claimStrength({ certainty: null, kind: "nothing_found", numbers: [] }).total).toBe(0);
    expect(claimStrength({ certainty: "high", kind: null, numbers: [] }).total).toBe(3);
    expect(STRENGTH_RULE).toMatch(/^Stronger claims come first: /u);
  });

  it("leads the home page with reviewed findings only, and marks a strong unreviewed claim as needing checking", async () => {
    const f = await fixture();
    const home = await loadAtlasHome(f.source);
    expect(home.strongestChecked.map(({ publicationNumber }) => publicationNumber)).toEqual([f.shown.edited, f.shown.lowDose]);
    expect(home.strongestChecked.every(({ status }) => status.kind !== "unreviewed")).toBe(true);
    const base = await serve(pages(f.source));
    const body = (await text(base, "/atlas")).body;
    expect(body.indexOf('id="strongest-checked"')).toBeLessThan(body.indexOf('id="recently-published"'));
    expect(body).toContain(escapeHtml(STRENGTH_RULE));
    // A high-certainty correction, not reviewed yet, is strong: it is marked as needing checking.
    const store = atlas();
    const { rows } = await store.publish(7500, recordOf(oneFindingCard("Quick answers say zentarine is gentle; the trial " +
      "counted more nausea.", { certainty: "high", kind: "correction", numbers: undefined })));
    const strong = await serve(pages(new InMemoryAtlasPageSource({ publications: store.publications })));
    const page = (await text(strong, `/atlas/findings/${rows[0]!.publicationNumber}`)).body;
    expect(page).toContain(`<p class="badge badge-needs-checking">${NEEDS_CHECKING_LABEL}</p>`);
    expect(page).toContain("Its claim is strong, so it needs checking before anyone relies on it.");
    expect((await text(base, `/atlas/findings/${f.shown.effect}`)).body).not.toContain(NEEDS_CHECKING_LABEL);
  });
});

describe("the findings map", () => {
  const ON = new Date("2026-11-05T00:00:00.000Z");
  const numbersOf = (model: Awaited<ReturnType<typeof loadAtlasMap>>) => model.topics.map((topic) => ({
    topic: topic.topic?.key ?? null, count: topic.count,
    findings: topic.findings.map(({ finding, points }) => [finding.publicationNumber, points.total]),
  }));

  it("groups shown findings by topic with the stated points, leaving out leads and anything hidden", async () => {
    const f = await fixture();
    const model = await loadAtlasMap(f.source, ON);
    expect(model.newSince).toBe("2026-10-06");
    // Points: checked 2, certainty (high 2, moderate 1), counted results 1, two or more sources 1, new 1. The order is
    // the claims' strength first (edited and effect 4, lowDose 2, nothingFound 0), then points.
    expect(numbersOf(model)).toEqual([
      { topic: "velmor-syndrome", count: 4, findings: [[f.shown.edited, 5], [f.shown.effect, 3], [f.shown.lowDose, 3],
        [f.shown.nothingFound, 1]] },
      { topic: "hip-osteoarthritis", count: 1, findings: [[f.shown.hip, 2]] },
    ]);
    expect(model.topics[0]!.topic!.label).toBe("Velmor syndrome (invented)");
    expect(model.topics[0]!.findings[0]!.points).toEqual({ checked: 2, certainty: 1, numbers: 1, sources: 0, recent: 1, total: 5 });
    // Later, nothing is new.
    expect(numbersOf(await loadAtlasMap(f.source, new Date("2026-12-31T00:00:00.000Z")))[0]!.findings)
      .toEqual([[f.shown.edited, 4], [f.shown.effect, 2], [f.shown.lowDose, 2], [f.shown.nothingFound, 0]]);
  });

  it("leaves out a superseded finding and draws an F number shown by two publications once, by the newer", async () => {
    const f = await fixture();
    const earlier = (await f.store.publish(9996, recordOf(oneFindingCard("An earlier checked finding.")))).rows[0]!
      .publicationNumber;
    const earlierNumber = await f.store.accept(9996, acceptPayload({ wording: "An earlier checked finding." }));
    await f.store.publications.decide({ cardNumber: 9996, findingNumber: 1, state: "accepted", atlasNumber: earlierNumber,
      decidedAt: f.store.tick() });
    await f.store.record({ kind: "link", publicNumber: f.numbers.edited, relation: "replaces", toPublicNumber: earlierNumber,
      disagreement: null, rationale: "PRIVATERATIONALE", decidedWith: DECIDED_WITH });
    const again = (await f.store.publish(9997, recordOf(oneFindingCard("The low dose, checked again.")))).rows[0]!
      .publicationNumber;
    await f.store.publications.decide({ cardNumber: 9997, findingNumber: 1, state: "accepted", atlasNumber: f.numbers.lowDose,
      decidedAt: f.store.tick() });
    const listed = (await loadAtlasFindings(f.source)).findings;
    expect(listed.find(({ publicationNumber }) => publicationNumber === earlier)!.status.kind).toBe("superseded");
    expect(listed.filter(({ status }) => status.kind !== "unreviewed" && status.atlasNumber === f.numbers.lowDose)
      .map(({ publicationNumber }) => publicationNumber)).toEqual([again, f.shown.lowDose]);
    const drawn = (await loadAtlasMap(f.source, ON)).topics.flatMap(({ findings }) =>
      findings.map(({ finding }) => finding.publicationNumber));
    expect(drawn).not.toContain(earlier);
    expect(drawn).not.toContain(f.shown.lowDose);
    expect(drawn).toContain(again);
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it("orders topics by size with findings without a topic last, and caps each topic's circles", async () => {
    const store = atlas();
    const draft = planCardPublication({ record: recordOf(oneFindingCard("one finding")), setAside: false,
      route: { route: "save", account: FREE } }).drafts[0]!;
    const add = async (index: number, topic: { key: string; label: string } | null, sources = ["10.0000/synthetic-a"]) =>
      store.publications.publish({ cardNumber: 20_000 + index, cardSha256: sha256(`map:${index}`), findings: [{ ...draft,
        published: { ...draft.published!, claim: `Map finding ${index}.`, topic, sources } }], publishedAt: SAVED_AT, revive: false });
    for (let index = 0; index < ATLAS_MAP_TOPIC_FINDINGS + 1; index += 1) await add(index, { key: "big", label: "Big topic" });
    await add(100, null, ["10.0000/synthetic-a", "PMID: 40123456"]);
    await add(101, { key: "small", label: "A small topic" });
    await add(102, { key: "other", label: "Another small topic" });
    const model = await loadAtlasMap(new InMemoryAtlasPageSource({ publications: store.publications }), ON);
    expect(model.topics.map(({ topic, count, findings }) => [topic?.key ?? null, count, findings.length])).toEqual([
      ["big", 61, 60], ["small", 1, 1], ["other", 1, 1], [null, 1, 1],
    ]);
    expect(model.topics[3]!.findings[0]!.points).toMatchObject({ sources: 1 });
    const body = renderAtlasMap(model);
    expect(body).toContain("61 findings, 60 on the map: 60 not checked by supervisors yet.");
    expect(body).toContain('<a href="/atlas/topics/big">See all 61 on the topic’s page</a>');
    expect(body).toContain('<h3 id="map-topic-4"><a href="/atlas/findings">No topic (older cards)</a></h3>');
    for (const panel of body.matchAll(/<svg class="map-cluster"[\s\S]*?<\/svg>/gu)) {
      const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/u.exec(panel[0])!.map(Number);
      for (const circle of panel[0].matchAll(/<circle class="map-mark[^"]*" cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/gu)) {
        const [x, y, r] = circle.slice(1).map(Number) as [number, number, number];
        expect(x - r).toBeGreaterThanOrEqual(0);
        expect(y - r).toBeGreaterThanOrEqual(0);
        expect(x + r).toBeLessThanOrEqual(width!);
        expect(y + r).toBeLessThanOrEqual(height!);
      }
    }
  });

  it("lays out clusters deterministically, without overlaps, inside their extent", () => {
    for (const radii of [[mapRadius(0)], [mapRadius(7), mapRadius(0)],
      Array.from({ length: 60 }, (_, index) => mapRadius((index * 7) % 8))]) {
      const layout = clusterLayout(radii);
      expect(clusterLayout(radii)).toEqual(layout);
      expect(layout.centres[0]).toEqual({ x: 0, y: 0 });
      layout.centres.forEach((centre, index) => {
        expect(Math.hypot(centre.x, centre.y) + radii[index]!).toBeLessThanOrEqual(layout.extent + 1e-9);
        for (let other = 0; other < index; other += 1) {
          expect(Math.hypot(centre.x - layout.centres[other]!.x, centre.y - layout.centres[other]!.y))
            .toBeGreaterThanOrEqual(radii[index]! + radii[other]! + 4);
        }
      });
    }
    expect([0, 1, 7].map(mapRadius)).toEqual([8, 11.3, 22.6]);
  });

  it("states its rule and status in words, with every circle a link and the same links in the list", async () => {
    const f = await fixture();
    const body = renderAtlasMap(await loadAtlasMap(f.source, ON));
    for (const words of ["2 if supervisors checked it;", "2 if AskRigor rated it high certainty, 1 if moderate;",
      "1 if its page shows counted results for each group;", "1 if its page links to two or more sources;",
      "1 if it was published or checked in the last 30 days.",
      "The map is not a ranking of treatments and not a recommendation.",
      "Nothing in the rule depends on what a finding says", "nothing here is medical advice",
      `${NOT_CHECKED_LABEL}</li>`, "Checked by supervisors</li>", "Contested: another checked finding disagrees</li>",
      '<a href="#map-rule">How the map is drawn</a> · <a href="#map-list">Skip the map and read it as a list</a>',
      "A bigger circle is a finding the Atlas holds more about, not a treatment that works better.",
      "4 findings: 2 contested, 2 not checked by supervisors yet.",
      "On the map: 5 points (checked by supervisors +2, moderate certainty +1, counted results +1, new in the last 30 days +1).",
      "On the map: 1 point (new in the last 30 days +1)."]) {
      expect(body, words).toContain(words);
    }
    const map = body.slice(body.indexOf('<h2 id="map-topics">'), body.indexOf('<h2 id="map-list">'));
    const list = body.slice(body.indexOf('<h2 id="map-list">'));
    const links = (html: string) => [...html.matchAll(/href="\/atlas\/findings\/(P-\d+)"/gu)].map((match) => match[1]);
    expect(links(map)).toEqual([f.shown.edited, f.shown.effect, f.shown.lowDose, f.shown.nothingFound, f.shown.hip]);
    expect(links(list)).toEqual(links(map));
    expect(map).toContain('role="group" aria-labelledby="map-topic-1"');
    expect(map).toContain(`<title>${f.shown.effect}: ${escapeHtml(VELMOR_CARD.findings[0]!.claim)} (${NOT_CHECKED_LABEL}; 3 points)</title>`);
    expect(map).toMatch(/<title>P-\d+: [^<]+ \(Contested; 5 points\)<\/title>/u);
    expect(map).toContain('class="map-mark map-unreviewed"');
    expect(map).toContain('class="map-mark map-contested"');
    expect(map).toContain('class="map-hole"');
    expect(body).not.toContain(f.shown.lead);
    for (const value of Object.values(NEVER)) expect(body).not.toContain(value);
    expect(body).not.toMatch(/<script|<foreignObject|\son[a-z]+=|\sstyle=/iu);
    expect(atlasPageProblems(body)).toEqual([]);
    const ids = [...body.matchAll(/\sid="([^"]+)"/gu)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    const empty = renderAtlasMap({ topics: [], newSince: "2026-10-06" });
    expect(empty).toContain("<p>Nothing is published yet.</p>");
    expect(empty).toContain("The map is not a ranking of treatments and not a recommendation.");
    expect(ATLAS_CSS).toContain(".map-unreviewed { fill: var(--unreviewed-surface); stroke: var(--unreviewed);");
  });

  it("is served like the other pages: one route, the page policy, HEAD, the cache and its invalidation", async () => {
    const f = await fixture();
    expect(atlasRouteOf("/atlas/map")).toEqual({ kind: "map" });
    expect(atlasRouteOf("/atlas/map/extra")).toBeUndefined();
    let reads = 0;
    const source: AtlasPageSource = { read: async (work) => { reads += 1; return f.source.read(work); } };
    const signal = new AtlasChangeSignal();
    const base = await serve(pages(source, { signal, now: () => ON.getTime() }));
    const page = await text(base, "/atlas/map");
    expect(page.response.status).toBe(200);
    expectPageHeaders(page.response);
    expect(page.body).toContain('<a href="/atlas/map" aria-current="page">Findings map</a>');
    expect(page.body).toContain('<link rel="canonical" href="https://askrigor.com/atlas/map">');
    expect(page.body).toContain("On the map: 5 points");
    await text(base, "/atlas/map?unused=anything");
    expect(reads).toBe(1);
    signal.announce();
    await text(base, "/atlas/map");
    expect(reads).toBe(2);
    const head = await text(base, "/atlas/map", { method: "HEAD" });
    expect(head.response.status).toBe(200);
    expect(head.body).toBe("");
    expect((await text(base, "/atlas")).body).toContain('<a href="/atlas/map">See every finding on the findings map</a>');
    expect((await text(base, "/atlas/topics")).body).toContain('<a href="/atlas/map">See the topics on the findings map</a>');
  });
});

describe("the Health pages (owner answer 229a)", () => {
  const at = "2026-11-04T12:00:00.000Z";

  async function placed() {
    const { store, shown, hidden, numbers } = await fixture();
    const placements = new InMemoryAtlasPlacements();
    const source = new InMemoryAtlasPageSource({ publications: store.publications, canonical: store.canonical, placements });
    const before = await loadAtlasHealth(source);
    await placements.setPlacements([
      { itemNumber: shown.effect, categoryKey: "health", subcategoryKey: "sleep" },
      // An accepted finding sits there by its F number.
      { itemNumber: numbers.lowDose, categoryKey: "health", subcategoryKey: "sleep" },
      { itemNumber: shown.hip, categoryKey: "health", subcategoryKey: "joints-muscles-and-pain" },
      // A hidden publication, a number nothing shows and another category count nowhere under Health.
      { itemNumber: hidden.rejected, categoryKey: "health", subcategoryKey: "eyes" },
      { itemNumber: "P-9999", categoryKey: "health", subcategoryKey: "eyes" },
      { itemNumber: shown.nothingFound, categoryKey: "other", subcategoryKey: "sleep" },
    ], at);
    return { store, shown, numbers, placements, source, before };
  }

  it("lists all 22 subcategories with how many shown items each holds", async () => {
    const { source, before } = await placed();
    const model = await loadAtlasHealth(source);
    expect(model.subcategories.map(({ key }) => key)).toEqual(HEALTH.subcategories.map(({ key }) => key));
    expect(model.subcategories).toHaveLength(22);
    expect(Object.fromEntries(model.subcategories.filter(({ count }) => count > 0).map(({ key, count }) => [key, count])))
      .toEqual({ sleep: 2, "joints-muscles-and-pain": 1 });
    expect(before.unplaced - model.unplaced).toBe(3);
    const page = renderAtlasHealth(model);
    expect(page).toContain('<a href="/atlas/health/sleep">Sleep</a> <span class="meta">(2 items)</span>');
    expect(page).toContain('<li>Eyes <span class="meta">(nothing yet)</span></li>');
    expect(page).toContain('<a href="/atlas/health" aria-current="page">Health</a>');
  });

  it("lists a subcategory's findings, checked first; a key the tree doesn't have has no page", async () => {
    const { source, shown, numbers } = await placed();
    const sleep = (await loadAtlasSubcategory(source, "sleep"))!;
    expect(sleep.findings.map(({ publicationNumber, status }) =>
      status.kind === "unreviewed" ? publicationNumber : status.atlasNumber)).toEqual([numbers.lowDose, shown.effect]);
    const page = renderAtlasSubcategory(sleep);
    expect(page).toContain("<h1>Sleep</h1>");
    expect(page).not.toContain('content="noindex"');
    // At a glance first: the effect's clear two-group result, with its comparison and follow-up.
    const row = sleep.glance.encouraging.find(({ publicationNumber }) => publicationNumber === shown.effect)!;
    expect(row).toMatchObject({ kind: "controlled", comparison: "placebo", followUp: "12 weeks",
      result: "tremor score halved: 25 out of 100 with zentarine 20 mg (60 of 240) against 15 out of 100 (36 of 240)" });
    expect(page.indexOf("At a glance")).toBeGreaterThan(-1);
    expect(page.indexOf("At a glance")).toBeLessThan(page.indexOf("<h2>Findings</h2>"));
    expect(page).toContain("A controlled comparison");
    const eyes = (await loadAtlasSubcategory(source, "eyes"))!;
    expect(eyes.findings).toEqual([]);
    expect(renderAtlasSubcategory(eyes)).toContain("Nothing is here yet.");
    expect(await loadAtlasSubcategory(source, "colds")).toBeUndefined();
  });

  it("puts harms, no-effect findings and clear results the wrong way under what failed or harmed", () => {
    const base = { claim: "An invented claim.", certainty: "low", appliesTo: null, numbers: [], kind: "effect",
      direction: "benefit" };
    const counts = (optionEvents: number, comparatorEvents: number) => ({ outcome: "relapse", better: "fewer", option: "A",
      optionEvents, optionTotal: 100, comparator: "B", comparatorEvents, comparatorTotal: 100, followUp: "1 year",
      harmsNoneFound: false });
    const glance = glanceOf([
      { ...base, publicationNumber: "P-9001", kind: "harm", direction: "harm" },
      { ...base, publicationNumber: "P-9002", direction: "no_effect" },
      { ...base, publicationNumber: "P-9003", numbers: [counts(50, 20)] },
      // No clear difference: no row.
      { ...base, publicationNumber: "P-9004", numbers: [counts(11, 10)] },
      { ...base, publicationNumber: "P-9005", numbers: [counts(20, 50)] },
    ] as never, []);
    expect(glance.encouraging.map(({ publicationNumber }) => publicationNumber)).toEqual(["P-9005"]);
    expect(glance.failed.map(({ publicationNumber, kind }) => [publicationNumber, kind]))
      .toEqual([["P-9001", "harm"], ["P-9002", "no_effect"], ["P-9003", "controlled"]]);
  });

  it("serves /atlas/health and its subcategories, and routes nothing else there", async () => {
    const { source } = await placed();
    expect(atlasRouteOf("/atlas/health")).toEqual({ kind: "health" });
    expect(atlasRouteOf("/atlas/health/mens-health")).toEqual({ kind: "subcategory", subcategoryKey: "mens-health" });
    expect(atlasRouteOf("/atlas/health/Mens")).toBeUndefined();
    const base = await serve(pages(source));
    expect((await text(base, "/atlas/health")).response.status).toBe(200);
    const sleep = await text(base, "/atlas/health/sleep");
    expect(sleep.response.status).toBe(200);
    expect(sleep.body).toContain("<h1>Sleep</h1>");
    expect((await text(base, "/atlas/health/not-a-subcategory")).response.status).toBe(404);
  });

  it("does not expose reader place keys or labels to the original tree or placement review", async () => {
    const { store, placements, shown } = await placed();
    expect(ATLAS_CATEGORIES).toEqual([HEALTH]);
    expect(ATLAS_READER_CATEGORIES.map(({ key }) => key)).toEqual(["health", "society-and-history"]);
    expect(categoryOf("society-and-history")).toBeUndefined();
    expect(subcategoryOf("health", "diet-and-weight")?.label).toBe("Diet and weight");
    expect(atlasPlaceOf("health", "vaccines")).toBeUndefined();
    expect(atlasPlaceOf("health", "vaccines", true)?.label).toBe("Vaccines");
    expect(ATLAS_PLACE_KEYS).toHaveLength(22);
    const review = new AtlasPlacementReview({ placements, publications: store.publications, now: () => new Date(at) });
    const list = (await review.run({ action: "list_unplaced" })).placements!.subcategories;
    expect(list.map(({ key }) => key)).toEqual(ATLAS_PLACE_KEYS);
    expect(list).toContainEqual({ key: "diet-and-weight", label: "Diet and weight" });
    const before = await placements.listPlacements();
    expect(await review.run({ action: "place_items", placements: [{ item: shown.effect, subcategory: "vaccines" }] }))
      .toMatchObject({ ok: false });
    expect(await placements.listPlacements()).toEqual(before);
  });

  it("shows both ways into Health, then home and secondary places, only with reader pages enabled", async () => {
    const { source, shown, placements, numbers } = await placed();
    const review = new AtlasPlacementReview({ placements, now: () => new Date(at), readerPages: true });
    expect(await review.run({ action: "place_items", placements: [
      { item: shown.effect, subcategory: "vaccines", also_in: ["lungs-breathing-and-allergies", "society-and-history"] },
      { item: shown.hip, subcategory: "lungs-breathing-and-allergies" },
      { item: shown.nothingFound, subcategory: "society-and-history" },
      { item: numbers.lowDose, subcategory: "sleep", also_in: ["cancer"] },
    ] })).toMatchObject({ ok: true, placements: { changed: 4 } });
    const legacy = await serve(pages(source));
    const legacyHealth = (await text(legacy, "/atlas/health")).body;
    expect(legacyHealth).not.toContain("By kind");
    expect(legacyHealth).toContain("Diet and weight");
    const labels = (section: string) => [...section.matchAll(/<li>(?:<a href="[^"]+">)?([^<]+?)(?:<\/a>)? <span class="meta">/gu)]
      .map((match) => match[1]);
    expect(labels(legacyHealth)).toEqual([
      "Colds, flu and infections", "Dizziness, balance and ears", "Neck and back pain", "Joints, muscles and pain",
      "Diet and weight", "Blood sugar", "Heart and blood pressure", "Sleep", "Mental health and stress", "Gut health",
      "Women’s health", "Men’s health", "Strength and fitness", "Supplements", "Long-term illnesses",
      "Skin, hair and nails", "Eyes", "Brain and memory", "Bladder and kidneys", "Hospital care", "Toxins and detox",
      "Home and environment",
    ]);
    expect(legacyHealth).toContain('<meta name="description" content="Every health finding in the AskRigor Atlas, each under one subcategory.">');
    const legacyFinding = (await text(legacy, `/atlas/findings/${shown.effect}`)).body;
    expect(legacyFinding).not.toContain("Also in");
    expect(legacyFinding).not.toContain('href="/atlas/health/vaccines"');
    for (const path of ["/atlas/health/vaccines", "/atlas/health/lungs-breathing-and-allergies", "/atlas/society-and-history"]) {
      expect((await text(legacy, path)).response.status, path).toBe(404);
    }

    const enabled = await serve(pages(source, { readerPages: true }));
    const health = (await text(enabled, "/atlas/health")).body;
    expect(health).toContain('<meta name="description" content="Health findings and people’s own reports in the AskRigor Atlas, by problem or by kind of treatment, test or exposure.">');
    const [problems, kindsAndOther] = health.split("<h2>By kind</h2>");
    const [kinds, other] = kindsAndOther!.split("<h2>Other categories</h2>");
    expect(problems).toContain("<h2>By problem</h2>");
    expect(labels(problems!)).toEqual([
      "Bladder and kidneys", "Blood sugar", "Brain and memory", "Cancer", "Colds, flu and infections",
      "Dizziness, balance and ears", "Eyes", "Gut health", "Heart and blood pressure", "Home and environment",
      "Hospital care", "Joints, muscles and pain", "Long-term illnesses", "Lungs, breathing and allergies",
      "Men’s health", "Mental health and stress", "Neck and back pain", "Skin, hair and nails", "Sleep",
      "Strength and fitness", "Weight", "Women’s health",
    ]);
    expect(labels(kinds!)).toEqual([
      "Vaccines", "Supplements", "Medicines", "Herbs and plants", "Food and diet", "Practices and therapies",
      "Tests and screening", "Toxins and exposures",
    ]);
    expect(problems).toContain('href="/atlas/health/lungs-breathing-and-allergies">Lungs, breathing and allergies</a> <span class="meta">(2 items)');
    expect(problems).toContain('href="/atlas/health/cancer">Cancer</a> <span class="meta">(1 item)');
    expect(kinds).toContain('href="/atlas/health/vaccines">Vaccines</a>');
    expect(kinds).toContain('<li>Toxins and exposures <span class="meta">(nothing yet)</span></li>');
    expect(kinds).not.toContain('href="/atlas/health/toxins-and-detox"');
    expect(kinds).toContain('<li>Supplements <span class="meta">(nothing yet)</span></li>');
    expect(problems).not.toContain("Supplements");
    expect(problems).toContain("<li>Weight ");
    expect(health).not.toContain("Diet and weight");
    expect(kinds).not.toContain("Society and history");
    expect(other).toContain('href="/atlas/society-and-history">Society and history</a>');

    const lungPage = (await text(enabled, "/atlas/health/lungs-breathing-and-allergies")).body;
    expect(lungPage).not.toContain("<h2>Also about this, filed elsewhere</h2>");
    expect(lungPage).toContain(`href="/atlas/findings/${shown.hip}"`);
    expect(lungPage).toContain(`href="/atlas/findings/${shown.effect}"`);
    const society = await text(enabled, "/atlas/society-and-history");
    expect(society.response.status).toBe(200);
    expect(society.body).toContain('<p class="meta"><a href="/atlas">Atlas</a></p>');
    expect(society.body).not.toContain("<h2>Also about this, filed elsewhere</h2>");
    expect(society.body).toContain(`href="/atlas/findings/${shown.nothingFound}"`);
    expect(society.body).toContain(`href="/atlas/findings/${shown.effect}"`);
    expect((await text(enabled, "/atlas/health/society-and-history")).response.status).toBe(404);

    const finding = (await text(enabled, `/atlas/findings/${shown.effect}`)).body;
    expect(finding).toContain('<a href="/atlas/health">Health</a> › <a href="/atlas/health/vaccines">Vaccines</a>');
    expect(finding).toContain('Also in: <a href="/atlas/health/lungs-breathing-and-allergies">Lungs, breathing and allergies</a> · ' +
      '<a href="/atlas/society-and-history">Society and history</a>');
    const societyFinding = (await text(enabled, `/atlas/findings/${shown.nothingFound}`)).body;
    expect(societyFinding).toContain('<a href="/atlas">Atlas</a> › <a href="/atlas/society-and-history">Society and history</a>');
    const medical = "The Atlas is not medical advice.";
    for (const body of [society.body, societyFinding]) {
      expect(body).not.toContain(medical);
      expect(body).toContain("Its findings are written without the people whose research produced them.");
      expect(body).toContain('id="help"');
    }
    for (const body of [legacyFinding, health, lungPage, finding]) expect(body).toContain(medical);

    await review.run({ action: "place_items", placements: [{ item: shown.effect, subcategory: "vaccines" }] });
    expect((await placements.listPlacements()).find(({ itemNumber }) => itemNumber === shown.effect)?.alsoIn).toHaveLength(2);
    await review.run({ action: "place_items", placements: [{ item: shown.effect, subcategory: "vaccines", also_in: [] }] });
    expect((await placements.listPlacements()).find(({ itemNumber }) => itemNumber === shown.effect)?.alsoIn).toBeUndefined();
  });

  it("lists the first place per group as its own and keeps the home trail", async () => {
    const { source, shown, placements } = await placed();
    await placements.setPlacements([
      { itemNumber: shown.effect, categoryKey: "health", subcategoryKey: "lungs-breathing-and-allergies",
        alsoIn: [{ categoryKey: "health", subcategoryKey: "vaccines" }] },
      { itemNumber: shown.hip, categoryKey: "health", subcategoryKey: "gut-health",
        alsoIn: [{ categoryKey: "health", subcategoryKey: "supplements" }] },
      { itemNumber: shown.nothingFound, categoryKey: "health", subcategoryKey: "gut-health",
        alsoIn: [{ categoryKey: "health", subcategoryKey: "bladder-and-kidneys" }] },
    ], at);
    const reader = await serve(pages(source, { readerPages: true }));
    const health = (await text(reader, "/atlas/health")).body;
    const vaccines = (await text(reader, "/atlas/health/vaccines")).body;
    const finding = (await text(reader, `/atlas/findings/${shown.effect}`)).body;
    const homeLinks = (await text(reader, "/atlas")).body;
    expect(health).toContain('href="/atlas/health/vaccines">Vaccines</a> <span class="meta">(1 item)');
    expect(vaccines).toContain(`href="/atlas/findings/${shown.effect}"`);
    expect(vaccines).not.toContain("Also about this, filed elsewhere");
    expect(finding).toContain('href="/atlas/health/lungs-breathing-and-allergies">Lungs, breathing and allergies</a>');
    expect(finding).toContain('Also in: <a href="/atlas/health/vaccines">Vaccines</a>');
    expect(homeLinks).toContain("See the findings about society and history");
    const supplements = (await text(reader, "/atlas/health/supplements")).body;
    expect(supplements).toContain(`href="/atlas/findings/${shown.hip}"`);
    expect(supplements).not.toContain("Also about this, filed elsewhere");
    const bladder = (await text(reader, "/atlas/health/bladder-and-kidneys")).body;
    const [own, elsewhere] = bladder.split("<h2>Also about this, filed elsewhere</h2>");
    expect(own).not.toContain(`href="/atlas/findings/${shown.nothingFound}"`);
    expect(elsewhere).toContain(`href="/atlas/findings/${shown.nothingFound}"`);
  });

  it("links Society from the Atlas home only while reader pages are enabled", async () => {
    const { source } = await placed();
    const legacy = await serve(pages(source, { readerPages: false }));
    const reader = await serve(pages(source, { readerPages: true }));
    const link = '<a href="/atlas/society-and-history">See the findings about society and history</a>';
    expect((await text(legacy, "/atlas")).body).not.toContain(link);
    expect((await text(reader, "/atlas")).body).toContain(link);
  });

  it("shows Weight at the existing address, in the trail and in extra places only for readers", async () => {
    const { source, shown, placements } = await placed();
    await placements.setPlacements([
      { itemNumber: shown.effect, categoryKey: "health", subcategoryKey: "diet-and-weight" },
      { itemNumber: shown.hip, categoryKey: "health", subcategoryKey: "sleep",
        alsoIn: [{ categoryKey: "health", subcategoryKey: "diet-and-weight" }] },
    ], at);
    const legacy = await serve(pages(source));
    const reader = await serve(pages(source, { readerPages: true }));
    const path = "/atlas/health/diet-and-weight";
    expect((await text(legacy, path)).body).toContain("<h1>Diet and weight</h1>");
    const weight = (await text(reader, path)).body;
    expect(weight).toContain("<h1>Weight</h1>");
    expect(weight).toContain("<title>Weight | AskRigor Atlas</title>");
    expect(weight).toContain('content="Weight: findings in the AskRigor Atlas."');
    const link = '<a href="/atlas/health/diet-and-weight">Weight</a>';
    expect((await text(reader, "/atlas/health")).body).toContain(link);
    expect((await text(reader, `/atlas/findings/${shown.effect}`)).body).toContain(" › " + link);
    expect((await text(reader, `/atlas/findings/${shown.hip}`)).body).toContain("Also in: " + link);
  });

  it("keeps all 22 old Health addresses reachable with reader pages enabled", async () => {
    const { source } = await placed();
    const reader = await serve(pages(source, { readerPages: true }));
    expect(HEALTH.subcategories).toHaveLength(22);
    for (const { key } of HEALTH.subcategories) {
      const path = `/atlas/health/${key}`;
      expect((await text(reader, path)).response.status, path).toBe(200);
    }
  });

  it("uses a publication's home and secondary places before its accepted finding's", async () => {
    const { source, shown, numbers, placements } = await placed();
    await placements.setPlacements([
      { itemNumber: numbers.lowDose, categoryKey: "health", subcategoryKey: "sleep",
        alsoIn: [{ categoryKey: "health", subcategoryKey: "eyes" }] },
      { itemNumber: shown.lowDose, categoryKey: "health", subcategoryKey: "vaccines",
        alsoIn: [{ categoryKey: "health", subcategoryKey: "cancer" }] },
    ], at);
    const finding = await loadAtlasFinding(source, shown.lowDose, { includePlacement: true });
    expect(finding?.placement?.home.key).toBe("vaccines");
    expect(finding?.placement?.alsoIn.map(({ key }) => key)).toEqual(["cancer"]);
    expect((await loadAtlasSubcategory(source, "sleep", true))?.findings.map(({ publicationNumber }) => publicationNumber))
      .not.toContain(shown.lowDose);
    expect((await loadAtlasSubcategory(source, "eyes", true))?.filedElsewhere?.findings).toEqual([]);
    expect((await loadAtlasSubcategory(source, "cancer", true))?.findings)
      .toMatchObject([{ publicationNumber: shown.lowDose }]);
  });

  it("lists a secondary report under filed elsewhere and counts it on Health", async () => {
    const placements = new InMemoryAtlasPlacements();
    const reports = new InMemoryAtlasReports(placements);
    const publicId = await reports.submitReport("a".repeat(64), "form", {
      problem: "An invented irritation", tried: "An invented cream", whatHappened: "The irritation eased.",
    }, at);
    expect(await reports.decideReport({ publicId, verdict: "publish", aiWarning: null, reason: null, research: null,
      categoryKey: "health", subcategoryKey: "toxins-and-detox", at })).toBe("published");
    await placements.setPlacements([{ itemNumber: publicId, categoryKey: "health", subcategoryKey: "toxins-and-detox",
      alsoIn: [{ categoryKey: "health", subcategoryKey: "diet-and-weight" }, { categoryKey: "health", subcategoryKey: "sleep" }] }], at);
    const source = new InMemoryAtlasPageSource({ publications: new InMemoryAtlasPublicationStore(), placements, reports });
    const reader = await serve(pages(source, { readerPages: true }));
    const health = (await text(reader, "/atlas/health")).body;
    for (const [key, label] of [["sleep", "Sleep"], ["toxins-and-detox", "Toxins and exposures"]]) {
      expect(health).toContain(`href="/atlas/health/${key}">${label}</a> <span class="meta">(1 item)</span>`);
    }
    const sleep = (await text(reader, "/atlas/health/sleep")).body;
    const [home, elsewhere] = sleep.split("<h2>Also about this, filed elsewhere</h2>");
    const reportLink = `href="/atlas/reports/${publicId}"`;
    const weight = (await text(reader, "/atlas/health/diet-and-weight")).body;
    expect(weight).toContain(reportLink);
    expect(weight).not.toContain("Also about this, filed elsewhere");
    expect(home).not.toContain(reportLink);
    expect(elsewhere).toContain(reportLink);
    expect(elsewhere).toContain("<h3>People’s reports</h3>");
    expect(elsewhere).not.toContain("<h3>Findings</h3>");
    expect(sleep).toContain('content="noindex"');
    expect((await text(reader, `/atlas/reports/${publicId}`)).body)
      .toContain('href="/atlas/health/toxins-and-detox">Toxins and exposures</a>');
  });

  it("puts reader reports and glance rows in the new places, with unchanged old pages and a reviewer's move winning", async () => {
    const make = async (newPlaces:boolean) => {
      const placements=new InMemoryAtlasPlacements(), reports=new InMemoryAtlasReports(placements),
        glance=new InMemoryAtlasGlanceRows();
      const ids=[];
      for (const [problem,tried,legacy,readerPlaces] of [
        ["Synthetic cancer concern","Invented medicine","long-term-illnesses",{problem:"cancer",kind:"medicines"}],
        ["General wellbeing","Invented practice","sleep",{problem:null,kind:"practices-and-therapies"}],
      ] as const) {
        const publicId=await reports.submitReport("a".repeat(64),"form",{problem,tried,whatHappened:"The symptom eased."},at);
        ids.push(publicId);
        await reports.decideReport({publicId,verdict:"publish",aiWarning:null,reason:null,research:null,
          categoryKey:"health",subcategoryKey:legacy,at,...(newPlaces?{readerPlaces}:{})});
      }
      for (const [what,readerProblem] of [["Invented cancer trial","cancer"],["Invented lung trial","lungs-breathing-and-allergies"]]) {
        const id=await glance.propose({categoryKey:"health",subcategoryKey:"long-term-illnesses",rowClass:"lead",
          what:what!,result:"9 of 10 improved",comparison:null,followUp:null,limits:"No control group.",
          sources:["PMID: 12345678"],namesAPerson:false,...(newPlaces?{readerProblem}: {})},at);
        await glance.setState(id,"shown",at);
      }
      return {source:new InMemoryAtlasPageSource({publications:new InMemoryAtlasPublicationStore(),placements,reports,glance}),
        placements,reports,ids};
    };
    const old=await make(false), recent=await make(true);
    const oldBase=await serve(pages(old.source)), off=await serve(pages(recent.source));
    for (const path of ["/atlas/health","/atlas/health/long-term-illnesses","/atlas/health/sleep",...recent.ids.map(id=>`/atlas/reports/${id}`)])
      expect((await text(off,path)).body,path).toBe((await text(oldBase,path)).body);
    const [cancerReport,kindReport]=recent.ids, signal=new AtlasChangeSignal();
    const on=await serve(pages(recent.source,{readerPages:true,signal}));
    const count=(await loadAtlasHealth(recent.source,true)).subcategories;
    for (const [key,n] of [["cancer",2],["medicines",1],["practices-and-therapies",1],["lungs-breathing-and-allergies",1]])
      expect(count.find(p=>p.key===key)?.count,key).toBe(n);
    const cancer=(await text(on,"/atlas/health/cancer")).body;
    expect(cancer).toContain("Invented cancer trial");
    expect(cancer).toContain(`href="/atlas/reports/${cancerReport}"`);
    expect(cancer).not.toContain("Also about this, filed elsewhere");
    expect((await text(on,"/atlas/health/medicines")).body).toContain(`href="/atlas/reports/${cancerReport}"`);
    expect((await text(on,"/atlas/health/practices-and-therapies")).body).toContain(`href="/atlas/reports/${kindReport}"`);
    expect((await text(on,"/atlas/health")).body).toContain('href="/atlas/health/lungs-breathing-and-allergies"');
    expect((await text(on,"/atlas/health/lungs-breathing-and-allergies")).body).toContain("Invented lung trial");
    expect((await text(on,"/atlas/health/long-term-illnesses")).body).not.toContain("Invented cancer trial");
    const path=`/atlas/reports/${cancerReport}`;
    const report=(await text(on,path)).body;
    expect(report).toContain('href="/atlas/health/cancer">Cancer</a>');
    expect(report).toContain('Also in: <a href="/atlas/health/medicines">Medicines</a>');
    expect((await text(on,`/atlas/reports/${kindReport}`)).body).toContain('href="/atlas/health/practices-and-therapies">Practices and therapies</a>');
    // The owner's explicit move (including a same-group secondary place) supersedes the verdict.
    await recent.placements.setPlacements([{itemNumber:cancerReport!,categoryKey:"health",subcategoryKey:"sleep",
      alsoIn:[{categoryKey:"health",subcategoryKey:"eyes"}]}],at); signal.announce();
    expect((await text(on,path)).body).not.toContain('href="/atlas/health/cancer"');
    expect((await text(on,path)).body).toContain('href="/atlas/health/sleep">Sleep</a>');
    expect((await text(on,"/atlas/health/cancer")).body).not.toContain(`href="/atlas/reports/${cancerReport}"`);
    const eyes=(await text(on,"/atlas/health/eyes")).body.split("<h2>Also about this, filed elsewhere</h2>");
    expect(eyes[0]).not.toContain(`href="/atlas/reports/${cancerReport}"`);
    expect(eyes[1]).toContain(`href="/atlas/reports/${cancerReport}"`);
    await recent.placements.setPlacements([{itemNumber:cancerReport!,categoryKey:null,subcategoryKey:null}],at); signal.announce();
    expect((await text(on,path)).body).not.toContain("Also in:");
    expect((await text(on,"/atlas/health/sleep")).body).not.toContain(`href="/atlas/reports/${cancerReport}"`);
  });

  it("links a report's Society home and extra places only on reader pages; mirrors the PostgreSQL page-source shape", async () => {
    const placements = new InMemoryAtlasPlacements();
    const reports = new InMemoryAtlasReports(placements);
    const publicId = await reports.submitReport("a".repeat(64), "form", {
      problem: "An invented irritation", tried: "An invented cream", whatHappened: "The irritation eased.",
    }, at);
    expect(await reports.decideReport({ publicId, verdict: "publish", aiWarning: null, reason: null, research: null,
      categoryKey: "health", subcategoryKey: "sleep", at })).toBe("published");
    const source = new InMemoryAtlasPageSource({ publications: new InMemoryAtlasPublicationStore(), placements, reports });
    expect(await source.read((reads) => reads.listPlacements({ alsoIn: true, items: [publicId] })))
      .toEqual([{ itemNumber: publicId, categoryKey: "health", subcategoryKey: "sleep", alsoIn: [] }]);
    expect(await source.read((reads) => reads.listPlacements({ items: [publicId] })))
      .toEqual([{ itemNumber: publicId, categoryKey: "health", subcategoryKey: "sleep" }]);
    await placements.setPlacements([{ itemNumber: publicId, categoryKey: "society-and-history", subcategoryKey: "society-and-history",
      alsoIn: [{ categoryKey: "health", subcategoryKey: "sleep" }, { categoryKey: "health", subcategoryKey: "diet-and-weight" }] }], at);
    const legacy = await serve(pages(source));
    const reader = await serve(pages(source, { readerPages: true }));
    const path = `/atlas/reports/${publicId}`;
    expect((await text(legacy, path)).body).not.toContain("Also in:");
    expect((await text(legacy, path)).body).not.toContain('href="/atlas/society-and-history"');
    const page = (await text(reader, path)).body;
    expect(page).toContain('<a href="/atlas/society-and-history">Society and history</a>');
    expect(page).toContain('Also in: <a href="/atlas/health/sleep">Sleep</a> · <a href="/atlas/health/diet-and-weight">Weight</a>');
  });

  it("counts a Society-only home as placed without adding it to Health", async () => {
    const { source, shown, placements } = await placed();
    const before = await loadAtlasHealth(source, true);
    await placements.setPlacements([{ itemNumber: shown.nothingFound, categoryKey: "society-and-history",
      subcategoryKey: "society-and-history" }], at);
    const after = await loadAtlasHealth(source, true);
    expect(after.unplaced).toBe(before.unplaced - 1);
    expect(after.subcategories).toEqual(before.subcategories);
  });

  it("allows indexing when a reviewed finding is filed elsewhere and every home finding is unreviewed", async () => {
    const { source, shown, numbers, placements } = await placed();
    const home = { itemNumber: numbers.lowDose, categoryKey: "health", subcategoryKey: "cancer" };
    await placements.setPlacements([home], at);
    const onlyUnreviewed = (await loadAtlasSubcategory(source, "sleep", true))!;
    expect(onlyUnreviewed.findings.map(({ publicationNumber, status }) => [publicationNumber, status.kind]))
      .toEqual([[shown.effect, "unreviewed"]]);
    expect(renderAtlasSubcategory(onlyUnreviewed)).toContain('content="noindex"');

    await placements.setPlacements([{ ...home, alsoIn: [{ categoryKey: "health", subcategoryKey: "sleep" }] }], at);
    const withReviewedExtra = (await loadAtlasSubcategory(source, "sleep", true))!;
    expect(withReviewedExtra.findings).toEqual(onlyUnreviewed.findings);
    expect(withReviewedExtra.filedElsewhere?.findings).toMatchObject([
      { publicationNumber: shown.lowDose, status: { kind: "contested" } },
    ]);
    const rendered = renderAtlasSubcategory(withReviewedExtra);
    expect(rendered).not.toContain('content="noindex"');
    const [, secondary] = rendered.split("<h2>Also about this, filed elsewhere</h2>");
    expect(secondary).toContain("<h3>Findings</h3>");
    expect(secondary).not.toContain("<h3>People’s reports</h3>");
  });

  it("refuses invalid extra places with the entire batch intact", async () => {
    const { placements, shown } = await placed();
    const review = new AtlasPlacementReview({ placements, now: () => new Date(at), readerPages: true });
    const before = await placements.listPlacements();
    for (const [subcategory, also_in] of [
      ["sleep", ["sleep"]], ["sleep", ["eyes", "eyes"]], ["sleep", ["eyes", "cancer", "vaccines"]],
      ["sleep", ["unknown"]], [null, ["eyes"]],
    ] as const) {
      expect(await review.run({ action: "place_items", placements: [
        { item: shown.hip, subcategory: "vaccines" },
        { item: shown.effect, subcategory, also_in: [...also_in] },
      ] })).toMatchObject({ ok: false, error: { code: "invalid_request" } });
    }
    expect(await placements.listPlacements()).toEqual(before);
  });

  it("leaves a finding kept for AskRigor's research off Health, its rows at a glance and the unplaced list", async () => {
    const { store, shown, placements, source } = await placed();
    await store.publications.keep({ publicationNumbers: [shown.effect, shown.nothingFound], atlasNumbers: [], keep: true,
      reason: "owner answer 231a", at });
    const model = await loadAtlasHealth(source);
    expect(Object.fromEntries(model.subcategories.filter(({ count }) => count > 0).map(({ key, count }) => [key, count])))
      .toEqual({ sleep: 1, "joints-muscles-and-pain": 1 });
    const sleep = (await loadAtlasSubcategory(source, "sleep"))!;
    expect(sleep.findings.map(({ publicationNumber }) => publicationNumber)).not.toContain(shown.effect);
    expect(JSON.stringify(sleep.glance)).not.toContain(shown.effect);
    const review = new AtlasPlacementReview({ placements, publications: store.publications, now: () => new Date(at) });
    const listed = (await review.run({ action: "list_unplaced" })).placements!.unplaced.map(({ publication }) => publication);
    expect(listed).not.toContain(shown.nothingFound);
  });

  it("places items through the review and lists the shown publications that sit nowhere", async () => {
    const { store, shown, placements } = await placed();
    const review = new AtlasPlacementReview({ placements, publications: store.publications, now: () => new Date(at), readerPages: true });
    const unplaced = await review.run({ action: "list_unplaced" });
    expect(unplaced.outcome).toBe("unplaced_listed");
    const listed = unplaced.placements!.unplaced.map(({ publication }) => publication);
    expect(listed).not.toContain(shown.effect);
    expect(listed).not.toContain(shown.hip);
    expect(listed).toContain(shown.nothingFound);
    expect(unplaced.placements!.subcategories).toHaveLength(31);
    expect(unplaced.placements!.subcategories).toContainEqual({ key: "society-and-history", label: "Society and history" });

    const done = await review.run({ action: "place_items", placements: [
      { item: shown.nothingFound, subcategory: "brain-and-memory" }, { item: shown.hip, subcategory: null }] });
    expect(done).toMatchObject({ ok: true, outcome: "items_placed", placements: { changed: 2 } });
    expect(done.text).toContain(`${shown.nothingFound}: Health > Brain and memory`);
    expect(done.text).toContain(`${shown.hip}: out of the tree`);
    expect((await placements.listPlacements()).find(({ itemNumber }) => itemNumber === shown.hip)).toBeUndefined();

    for (const placements of [[], [{ item: shown.hip, subcategory: "colds" }],
      [{ item: shown.hip, subcategory: "sleep" }, { item: shown.hip, subcategory: "eyes" }]]) {
      const refused = await review.run({ action: "place_items", placements: placements as never });
      expect(refused).toMatchObject({ ok: false, error: { code: "invalid_request" } });
    }
  });
});

describe("findings kept for AskRigor's research only (owner answers 229a and 231a)", () => {
  const at = "2026-11-04T12:00:00.000Z";
  const numbersOf = (findings: readonly { publicationNumber: string }[]) => findings.map(({ publicationNumber }) => publicationNumber);

  it("keeps an unreviewed publication and an accepted finding off every list, in the lookup, with their own pages", async () => {
    const { store, source, shown, numbers } = await fixture();
    const review = new AtlasKeptReview({ publications: store.publications, now: () => new Date(at) });
    const before = numbersOf((await loadAtlasFindings(source)).findings);
    expect(before).toContain(shown.effect);
    expect(before).toContain(shown.lowDose);
    const kept = await review.run({ action: "keep_for_research", publication: shown.effect, atlasNumber: numbers.lowDose,
      reason: "owner answer 231a" });
    expect(kept).toMatchObject({ ok: true, outcome: "kept_for_research" });
    expect(kept.kept!.items.map(({ publication, kept: isKept }) => [publication, isKept]).sort())
      .toEqual([[shown.effect, true], [shown.lowDose, true]].sort());

    // Off the lists, the home page and the topics.
    const after = numbersOf((await loadAtlasFindings(source)).findings);
    expect(after).not.toContain(shown.effect);
    expect(after).not.toContain(shown.lowDose);
    const home = await loadAtlasHome(source);
    expect(JSON.stringify(home)).not.toContain(`"publicationNumber":"${shown.effect}"`);
    expect(JSON.stringify(await loadAtlasTopics(source))).toBeDefined();
    // Off search and the map, which read the same list; search finds them only for the research lookup.
    const search = atlasSearchQuery("similar size").query!;
    const searched = await loadAtlasSearch(source, { search });
    expect(numbersOf(searched.results.map(({ finding }) => finding))).not.toContain(shown.effect);
    expect(numbersOf(searched.results.map(({ finding }) => finding))).not.toContain(shown.lowDose);
    const onMap = (await loadAtlasMap(source, new Date(at))).topics.flatMap(({ findings }) => findings.map(({ finding }) => finding));
    expect(numbersOf(onMap)).not.toContain(shown.effect);
    expect(numbersOf(onMap)).not.toContain(shown.lowDose);
    const researched = (await loadAtlasSearch(source, { search, includeKept: true })).results.map(({ finding }) => finding);
    expect(researched.filter(({ kept: isKept }) => isKept).map(({ publicationNumber }) => publicationNumber).sort())
      .toEqual([shown.effect, shown.lowDose].sort());
    // In the research lookup's reads, marked kept.
    const lookup = (await loadAtlasFindings(source, { includeKept: true })).findings;
    expect(lookup.filter(({ kept: isKept }) => isKept).map(({ publicationNumber }) => publicationNumber).sort())
      .toEqual([shown.effect, shown.lowDose].sort());
    // Its own page stays, says why, and is kept out of search engines.
    const page = (await loadAtlasFinding(source, shown.effect))!;
    expect(page.finding.kept).toBe(true);
    const base = await serve(pages(source));
    const served = await text(base, `/atlas/findings/${shown.effect}`);
    expect(served.response.status).toBe(200);
    expect(served.body).toContain(escapeHtml(KEPT_FOR_RESEARCH_LINE));
    expect(served.body).toContain('<meta name="robots" content="noindex">');
    // A kept finding hasn't passed the quick-answer test, so its page doesn't say it did (owner answer 240a).
    expect(served.body).not.toContain("A separate AI found");
    expect((await text(base, "/atlas/findings")).body).not.toContain(`/atlas/findings/${shown.effect}"`);

    // Listed with its private reason, then shown again.
    expect((await review.run({ action: "list_kept" })).kept!.items.map(({ reason }) => reason))
      .toEqual(["owner answer 231a", "owner answer 231a"]);
    // Codex's fourth review of 17 Nov 2026 (P1): a showing says who acts.
    expect(await review.run({ action: "show_on_pages", items: [shown.effect, numbers.lowDose] }))
      .toMatchObject({ ok: false, error: { code: "invalid_request" } });
    expect(await review.run({ action: "show_on_pages", items: [shown.effect, numbers.lowDose], shown_by: "owner" }))
      .toMatchObject({ ok: true, outcome: "shown_on_pages" });
    expect(numbersOf((await loadAtlasFindings(source)).findings)).toContain(shown.effect);
  });

  it("leaves a kept finding off its card's other findings, and lists the shown ones on its own page", async () => {
    const store = atlas();
    const card = { ...VELMOR_CARD, findings: [VELMOR_CARD.findings[0]!,
      { ...VELMOR_CARD.findings[1]!, claim: "KEPTSIBLING a second finding, kept for research." }] };
    const [first, second] = (await store.publish(6200, recordOf(card))).rows.map(({ publicationNumber }) => publicationNumber);
    await store.publications.keep({ publicationNumbers: [second!], atlasNumbers: [], keep: true, reason: "owner answer 229a", at: store.tick() });
    const source = new InMemoryAtlasPageSource({ publications: store.publications });
    expect((await loadAtlasFinding(source, first!))!.siblings).toEqual([]);
    expect(numbersOf((await loadAtlasFinding(source, second!))!.siblings)).toEqual([first]);
  });

  it("brings an unpublished card back kept, refuses held and rejected ones, and needs the owner's reason", async () => {
    const { store, source, hidden } = await fixture();
    const review = new AtlasKeptReview({ publications: store.publications, now: () => new Date(at) });
    expect(await review.run({ action: "keep_for_research", items: [hidden.unpublished] }))
      .toMatchObject({ ok: false, error: { code: "invalid_request" } });
    const back = await review.run({ action: "keep_for_research", items: [hidden.unpublished], reason: "owner answer 229a" });
    expect(back.kept!.items).toMatchObject([{ publication: hidden.unpublished, state: "unreviewed", kept: true }]);
    expect(numbersOf((await loadAtlasFindings(source)).findings)).not.toContain(hidden.unpublished);
    expect(numbersOf((await loadAtlasFindings(source, { includeKept: true })).findings)).toContain(hidden.unpublished);
    for (const number of [hidden.held, hidden.rejected]) {
      const refused = await review.run({ action: "keep_for_research", items: [number], reason: "owner answer 231a" });
      expect(refused).toMatchObject({ ok: false, error: { code: "invalid_request" } });
      expect(refused.text).toContain("can't be kept for research");
    }
    expect((await loadAtlasFindings(source, { includeKept: true })).findings.map(({ publicationNumber }) => publicationNumber))
      .not.toContain(hidden.held);
  });
});

// The owner, 6 Nov 2026: "we should also have a section for results that challenge mainstream consensus even if it's
// available with a standard ai answer". A shown finding carrying a challenge mark is listed on its own section page with
// the usual view and its source beside it, and its page says it challenges the usual view; its status says, from the
// stored verdict, whether a quick AI answer may already give it.
describe("findings that challenge the usual view", () => {
  const MARK = {
    usualView: "Most guidelines advise zentarine at 40 mg a day for every adult with Velmor syndrome.",
    sourceUrl: "https://guidelines.example.org/velmor-syndrome/2025",
    sourceLabel: "Invented Velmor Society guideline (2025)",
    verdict: "fail" as const,
  };
  const USUAL_VIEW = `The usual view: Most guidelines advise zentarine at 40 mg a day for every adult with Velmor syndrome ` +
    `(<a href="${MARK.sourceUrl}" rel="nofollow noopener noreferrer">${MARK.sourceLabel}</a>).`;
  const marker = challengeMarker("auth0|owner");
  // Codex's review of 17 Nov 2026, finding 4, its re-review, and its third review, finding 2: the home page's
  // sentence, true whichever way a finding reached the pages, and when that isn't recorded, as for older findings.
  const HOME_ROUTES_SENTENCE = "Findings reach these pages in three ways: AskRigor’s owner publishes or shows them, a " +
    "separate AI’s quick-answer test shows them, or they show automatically once they have passed AskRigor’s checks. " +
    "Not every finding records which of these it was, older ones in particular, and a finding’s page says what that " +
    "test found only when the test is recorded for it. A finding is marked “Not checked by supervisors yet” until " +
    "AskRigor’s owner has reviewed it.";
  // The quick-answer test's own kept reason for a pass (docs/atlas-quick-answer-test.md, step 5).
  const TEST_PASSED = "owner answer 240a: quick-answer test, passed, waiting for the whole picture";
  /** Shows a finding as the quick-answer test does: kept with its pass, then shown on the pages, saying so. */
  const shownByTheTest = async (store: ReturnType<typeof atlas>, publication: string,
    verdict: "pass" | "headline" | "fail" = "pass") => {
    await store.publications.keep({ publicationNumbers: [publication], atlasNumbers: [], keep: true, reason: TEST_PASSED,
      at: store.tick() });
    await store.publications.keep({ publicationNumbers: [publication], atlasNumbers: [], keep: false, reason: null,
      at: store.tick(), route: { by: "quick_answer_test", verdict } });
  };
  const numbersOf = (findings: readonly { publicationNumber: string }[]) => findings.map(({ publicationNumber }) => publicationNumber);

  it("lists the shown marked findings on a section page, with the usual view, its source and their limits", async () => {
    const { store, source, shown } = await fixture();
    await store.publications.markChallenges({ publicationNumbers: [shown.effect], mark: MARK, markedBy: marker,
      at: store.tick() });
    await store.publications.markChallenges({ publicationNumbers: [shown.lowDose], mark: { ...MARK, verdict: "pass" },
      markedBy: marker, at: store.tick() });
    expect(numbersOf((await loadAtlasChallenges(source)).findings).sort()).toEqual([shown.effect, shown.lowDose].sort());
    const base = await serve(pages(source));
    const page = await text(base, CHALLENGES_PATH);
    expect(page.response.status).toBe(200);
    expect(page.body).toContain("<h1>Findings that challenge the usual view</h1>");
    expect(page.body).toContain('<meta name="robots" content="noindex">');
    expect(page.body).toContain(USUAL_VIEW);
    expect(page.body).toContain(`/atlas/findings/${shown.effect}"`);
    expect(page.body).toContain(`/atlas/findings/${shown.lowDose}"`);
    expect(page.body).not.toContain(`/atlas/findings/${shown.hip}"`);
    // Its limits: how sure, for whom, and what would change it.
    expect(page.body).toContain("How sure:");
    expect(page.body).toContain("What would change it:");
    // Never who marked it.
    expect(page.body).not.toContain(marker);
    // Linked from the home page and the findings index.
    expect((await text(base, "/atlas")).body).toContain(`href="${CHALLENGES_PATH}"`);
    expect((await text(base, "/atlas/findings")).body).toContain(`href="${CHALLENGES_PATH}"`);
    expect(atlasRouteOf(CHALLENGES_PATH)).toEqual({ kind: "challenges" });
  });

  it("says from the stored verdict whether a quick AI answer may already give a shown finding", async () => {
    const { store, source, shown } = await fixture();
    // The runtime's stores announce each write, which drops the pages' cache; these write to the store itself.
    const signal = new AtlasChangeSignal();
    const base = await serve(pages(source, { signal }));
    // Unmarked, a shown unreviewed finding says the test found a quick AI answer misses it only when its record says the
    // test showed it (Codex's re-review of 17 Nov 2026, finding 4): one whose route isn't recorded says nothing of it.
    const unrecorded = (await text(base, `/atlas/findings/${shown.hip}`)).body;
    expect(unrecorded).not.toContain(QUICK_ANSWER_MISSES_IT);
    expect(unrecorded).toContain("AskRigor’s owner has not reviewed it yet.");
    await shownByTheTest(store, shown.hip);
    signal.announce();
    const before = (await text(base, `/atlas/findings/${shown.hip}`)).body;
    expect(before).toContain(QUICK_ANSWER_MISSES_IT);
    expect(before).not.toContain("It challenges the usual view");
    await store.publications.markChallenges({ publicationNumbers: [shown.effect], mark: MARK, markedBy: marker,
      at: store.tick() });
    await store.publications.markChallenges({ publicationNumbers: [shown.hip], mark: { ...MARK, verdict: "pass" },
      markedBy: marker, at: store.tick() });
    signal.announce();
    const failed = (await text(base, `/atlas/findings/${shown.effect}`)).body;
    expect(failed).toContain(SHOWN_AS_A_CHALLENGE);
    expect(failed).not.toContain(QUICK_ANSWER_MISSES_IT);
    expect(failed).toContain('<h2 id="challenge">It challenges the usual view</h2>');
    expect(failed).toContain(USUAL_VIEW);
    expect(failed).toContain('<meta name="robots" content="noindex">');
    const passed = (await text(base, `/atlas/findings/${shown.hip}`)).body;
    expect(passed).toContain(QUICK_ANSWER_MISSES_IT);
    expect(passed).toContain('<h2 id="challenge">It challenges the usual view</h2>');
    // A headline is no pass either.
    await store.publications.markChallenges({ publicationNumbers: [shown.hip], mark: { ...MARK, verdict: "headline" },
      markedBy: marker, at: store.tick() });
    signal.announce();
    expect((await text(base, `/atlas/findings/${shown.hip}`)).body).toContain(SHOWN_AS_A_CHALLENGE);
  });

  // Codex's review of 17 Nov 2026, finding 4: a finding shown at once lost the setting's flag when the setting was
  // turned off, and its page said again that a separate AI had tested it. How it reached the pages is stored with it.
  it("reads how a finding reached the pages from its publication, so its page stays true when the setting is off", async () => {
    const { store, source, shown } = await fixture();
    const record = recordOf(oneFindingCard("SHOWNATONCE zentarine 20 mg cut relapse from 30 of 120 to 18 of 120 in one invented trial."));
    // Saved with a receipt that ties none of its findings to a declared safety claim (owner answer 490a with 2b), so it
    // shows at once; a receipt from before the tie was signed would keep it for the quick-answer test.
    await new AtlasCardPublisher({ store: store.publications, now: () => new Date(store.tick()), showOnPages: true })
      .afterSave({ record, issueNumber: 4400, kind: "created", setAside: false, replacedCards: [], account: FREE,
        safetyClaimFindings: [] });
    const [atOnce] = await store.publications.inspect({ cardNumbers: [4400] });
    expect(atOnce).toMatchObject({ state: "unreviewed" });
    // The pages run with the setting off: nothing in their options says saved findings show at once.
    const signal = new AtlasChangeSignal();
    const base = await serve(pages(source, { signal }));
    const page = (await text(base, `/atlas/findings/${atOnce!.publicationNumber}`)).body;
    expect(page).toContain("SHOWNATONCE");
    expect(page).toContain("AskRigor’s owner has not reviewed it yet.");
    expect(page).not.toContain(QUICK_ANSWER_MISSES_IT);
    // A finding the quick-answer test showed still says what the test found.
    await shownByTheTest(store, shown.hip);
    signal.announce();
    expect((await text(base, `/atlas/findings/${shown.hip}`)).body).toContain(QUICK_ANSWER_MISSES_IT);
    // A mark's stored verdict says what the test found of the one shown at once too.
    await store.publications.markChallenges({ publicationNumbers: [atOnce!.publicationNumber],
      mark: { ...MARK, verdict: "pass" }, markedBy: marker, at: store.tick() });
    signal.announce();
    expect((await text(base, `/atlas/findings/${atOnce!.publicationNumber}`)).body).toContain(QUICK_ANSWER_MISSES_IT);
    // The home page says how a finding reaches the pages truly for both routes.
    const home = (await text(base, "/atlas")).body;
    expect(home).not.toContain("A finding reaches these pages once a separate AI finds that a quick AI answer misses it");
    expect(home).toContain(HOME_ROUTES_SENTENCE);
  });

  // Codex's re-review of 17 Nov 2026, finding 4: the owner's publish_cards stored no route, and its page said the
  // quick-answer test had happened. Four routes are stored apart, and a page says the test happened only from the
  // record: the test's own showing, or a mark's stored verdict.
  it("says the quick-answer test happened only when the record says so, for each way a finding reached the pages", async () => {
    const store = atlas();
    const card = (claim: string) => recordOf(oneFindingCard(`${claim} zentarine 20 mg cut relapse from 30 of 120 to 18 ` +
      "of 120 in one invented trial."));
    const publish = async (cardNumber: number, claim: string, shownBy?: AtlasPublicationRoute) => {
      const record = card(claim);
      const plan = planCardPublication({ record, setAside: false, route: { route: "save", account: FREE } });
      const [row] = await store.publications.publish({ cardNumber, cardSha256: record.card_sha256, publishedAt: store.tick(),
        revive: false, findings: plan.drafts.map((draft) => shownBy === undefined ? draft : { ...draft, shownBy }) });
      return row!.publicationNumber;
    };
    const owner = await publish(4501, "OWNERROUTE", "owner_action");
    const automatic = await publish(4502, "AUTOMATICROUTE", "automatic_showing");
    const older = await publish(4503, "OLDERROUTE");
    const tested = await publish(4504, "TESTEDROUTE");
    await shownByTheTest(store, tested);
    // Kept with the test's own pass reason but shown by the owner, saying so: the owner's action, not the test's, since
    // nothing is read from a reason's text (Codex's third review of 17 Nov 2026, finding 2).
    const ownerShown = await publish(4505, "OWNERSHOWN");
    await store.publications.keep({ publicationNumbers: [ownerShown], atlasNumbers: [], keep: true, reason: TEST_PASSED,
      at: store.tick() });
    await store.publications.keep({ publicationNumbers: [ownerShown], atlasNumbers: [], keep: false, reason: null,
      at: store.tick(), route: { by: "owner_action" } });
    // Kept with that reason and shown by a showing that doesn't say, as an earlier image's: not recorded.
    const unsaid = await publish(4506, "UNSAIDSHOWN");
    await store.publications.keep({ publicationNumbers: [unsaid], atlasNumbers: [], keep: true, reason: TEST_PASSED,
      at: store.tick() });
    await store.publications.keep({ publicationNumbers: [unsaid], atlasNumbers: [], keep: false, reason: null,
      at: store.tick() });
    // Shown by the test with its verdict headline: the test is recorded, but it didn't find a quick answer misses it.
    const headline = await publish(4507, "HEADLINESHOWN");
    await shownByTheTest(store, headline, "headline");
    expect([owner, automatic, older, tested, ownerShown, unsaid, headline].map((number) =>
      store.publications.shownByOf(number))).toEqual(["owner_action", "automatic_showing", null, "quick_answer_test",
      "owner_action", null, "quick_answer_test"]);
    const source = new InMemoryAtlasPageSource({ publications: store.publications });
    const base = await serve(pages(source));
    for (const number of [owner, automatic, older, ownerShown, unsaid, headline]) {
      const page = (await text(base, `/atlas/findings/${number}`)).body;
      expect(page, number).toContain("AskRigor’s owner has not reviewed it yet.");
      expect(page, number).not.toContain(QUICK_ANSWER_MISSES_IT);
      expect(page, number).not.toContain(SHOWN_AS_A_CHALLENGE);
    }
    expect((await text(base, `/atlas/findings/${tested}`)).body).toContain(QUICK_ANSWER_MISSES_IT);
    expect((await text(base, "/atlas")).body).toContain(HOME_ROUTES_SENTENCE);
  });

  // The rollback regressions: an earlier image's publish_atlas_findings (0021's, which an earlier image's migrate puts
  // back) stores no route, and a later image may store one this build doesn't know. Neither reads as the test.
  it("reads a publication without a route, or with one it doesn't know, as not recorded, so it never claims the test", async () => {
    const store = atlas();
    const record = recordOf(oneFindingCard("ROLLBACKROUTE zentarine 20 mg cut relapse from 30 of 120 to 18 of 120."));
    const plan = planCardPublication({ record, setAside: false, route: { route: "save", account: FREE } });
    // Written as the earlier image writes it: no route, and not kept (automatic showing on that image).
    const [row] = await store.publications.publish({ cardNumber: 4510, cardSha256: record.card_sha256,
      publishedAt: store.tick(), revive: false, findings: plan.drafts });
    const source = new InMemoryAtlasPageSource({ publications: store.publications });
    const page = (await loadAtlasFinding(source, row!.publicationNumber))!;
    expect(page.finding.shownBy).toBeNull();
    expect(renderAtlasFinding(page)).not.toContain(QUICK_ANSWER_MISSES_IT);
    // The PostgreSQL reader takes only the routes it knows; any other value is not recorded.
    const reader = new PostgresAtlasPageSource({ connectionString: "postgres://reader@127.0.0.1/askrigor" });
    // The test's verdict is read only with the test's route (Codex's third review of 17 Nov 2026, finding 2).
    const rows = [
      ["automatic_showing", null, "automatic_showing", null], ["quick_answer_test", "pass", "quick_answer_test", "pass"],
      ["quick_answer_test", "fail", "quick_answer_test", "fail"], ["quick_answer_test", null, "quick_answer_test", null],
      ["quick_answer_test", "maybe", "quick_answer_test", null], ["owner_action", "pass", "owner_action", null],
      [null, null, null, null], ["a_later_route", "pass", null, null],
    ] as const;
    for (const [stored, verdict, read, readVerdict] of rows) {
      const client = {
        query: async (sql: string) => ({ rows: sql.includes("FROM atlas_publications") ? [{ publication_number: "P-1001",
          state: "unreviewed", atlas_number: null, published_json: row!.published, published_at: new Date(SAVED_AT),
          state_changed_at: new Date(SAVED_AT), kept: false, shown_by: stored, shown_test_verdict: verdict }] : [],
          rowCount: 0 }),
        release: () => undefined,
      };
      (reader as unknown as { pool: { connect: () => Promise<typeof client> } }).pool = { connect: async () => client };
      const listed = await reader.read((reads) => reads.listPublications({ publicationNumbers: ["P-1001"], limit: 1 }));
      expect([listed[0]?.shownBy, listed[0]?.shownTestVerdict], `${stored} ${verdict}`).toEqual([read, readVerdict]);
    }
  });

  it("keeps a finding kept for research off the section page, and clears a mark off the pages", async () => {
    const { store, source, shown } = await fixture();
    await store.publications.keep({ publicationNumbers: [shown.effect], atlasNumbers: [], keep: true,
      reason: "owner answer 240a", at: store.tick() });
    await store.publications.markChallenges({ publicationNumbers: [shown.effect], mark: MARK, markedBy: marker,
      at: store.tick() });
    // A pass, whose mark can be cleared while it shows.
    await store.publications.markChallenges({ publicationNumbers: [shown.hip], mark: { ...MARK, verdict: "pass" },
      markedBy: marker, at: store.tick() });
    expect(numbersOf((await loadAtlasChallenges(source)).findings)).toEqual([shown.hip]);
    const signal = new AtlasChangeSignal();
    const base = await serve(pages(source, { signal }));
    // Its own page still says it challenges the usual view, and nothing at all of the quick-answer test (R4, the review
    // of #422: the box said it, in other words than the status's).
    const kept = (await text(base, `/atlas/findings/${shown.effect}`)).body;
    expect(kept).toContain("It challenges the usual view");
    expect(kept).not.toContain("quick AI answer");
    await store.publications.markChallenges({ publicationNumbers: [shown.effect], mark: { ...MARK, verdict: "pass" },
      markedBy: marker, at: store.tick() });
    signal.announce();
    expect((await text(base, `/atlas/findings/${shown.effect}`)).body).not.toContain("quick AI answer");
    await store.publications.markChallenges({ publicationNumbers: [shown.hip], mark: null, markedBy: null,
      at: store.tick() });
    signal.announce();
    expect((await loadAtlasChallenges(source)).findings).toEqual([]);
    expect((await text(base, CHALLENGES_PATH)).body).toContain("No finding on these pages challenges the usual view yet.");
  });

  it.each([
    "https://www.youtube.com/watch?v=aaaaaaaaaaa",
    // R6 (the review of #422): a link a browser opens as YouTube, whatever its words.
    "https://youtube%2Ecom/watch?v=aaaaaaaaaaa",
    "https://ｙｏｕｔｕｂｅ.com/watch?v=aaaaaaaaaaa",
  ])("leaves out a mark whose link is %s, so it never stops a page", async (link) => {
    const { store, source, shown } = await fixture();
    // The review action refuses such a mark; one written to the store directly is left out of every page.
    await store.publications.markChallenges({ publicationNumbers: [shown.effect],
      mark: { ...MARK, sourceUrl: link }, markedBy: marker, at: store.tick() });
    expect((await loadAtlasChallenges(source)).findings).toEqual([]);
    expect((await loadAtlasFinding(source, shown.effect))!.finding.challenge).toBeNull();
    const base = await serve(pages(source));
    const page = await text(base, `/atlas/findings/${shown.effect}`);
    expect(page.response.status).toBe(200);
    expect(page.body).not.toContain("It challenges the usual view");
  });

  it("reads only marked publications in PostgreSQL when asked, never who marked them", async () => {
    const source = new PostgresAtlasPageSource({ connectionString: "postgres://reader@127.0.0.1/askrigor" });
    const calls: Array<{ sql: string; values: unknown[] | undefined }> = [];
    const client = {
      query: async (sql: string, values?: unknown[]) => {
        calls.push({ sql: sql.replace(/\s+/gu, " ").trim(), values });
        return { rows: sql.includes("FROM atlas_publications") ? [{ publication_number: "P-1001", state: "unreviewed",
          atlas_number: null, published_json: {
            schema: "askrigor.atlas-publication.v1", topic: null, claim: "An invented claim.", certainty: "moderate",
            applies_to: "Adults", kind: null, subject: null, subject_type: null, direction: null, numbers: null,
            searches: null, sources: ["10.0000/synthetic-a"], why_not_usual: "Why.", what_would_change_it: "What.",
            verified_bases: [], saved_on: "2026-11-04", askrigor_version: "0.1.0" },
          published_at: new Date(SAVED_AT), state_changed_at: new Date(SAVED_AT), kept: false,
          challenge_usual_view: MARK.usualView, challenge_source_url: MARK.sourceUrl,
          challenge_source_label: MARK.sourceLabel, challenge_verdict: MARK.verdict }] : [], rowCount: 0 };
      },
      release: () => undefined,
    };
    (source as unknown as { pool: { connect: () => Promise<typeof client> } }).pool = { connect: async () => client };
    const publications = await source.read((reads) => reads.listPublications({ challengedOnly: true, limit: 20 }));
    expect(publications.map(({ challenge }) => challenge)).toEqual([MARK]);
    const select = calls.find(({ sql }) => sql.includes("FROM atlas_publications"))!;
    expect(select.sql).toContain("AND (NOT $8::boolean OR listed.challenge_marked_at IS NOT NULL)");
    expect(select.sql).not.toContain("challenge_marked_by");
    expect(select.values).toEqual([null, null, null, null, 20, null, false, true, false]);
  });
});

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  AtlasFindingPromotionRunner,
  InMemoryAtlasCanonicalStore,
  InMemoryAtlasPageSource,
  InMemoryAtlasPromotionStore,
  InMemoryAtlasPublicationStore,
  InMemoryAtlasReviewStore,
  RESEARCH_USE_NOTICE_VERSION,
  deterministicUuid,
  sha256,
  stableJson,
  prepareStoredAtlasIntent,
  PostgresAtlasPublicationStore,
  PostgresAtlasPageSource,
  type AtlasPublicationView,
  type AtlasIntentView,
} from "@askrigor/evidence-repository";

import { CONTEXT_REASON, AtlasPublicationReview } from "../apps/research-mcp/src/atlas/publication-review.js";
import { loadAtlasFinding, loadAtlasTopic } from "../apps/research-mcp/src/atlas/page-data.js";
import { QUICK_ANSWER_MISSES_IT, renderAtlasFinding } from "../apps/research-mcp/src/atlas/pages.js";
import { AtlasCardPublisher, publishedFindingOf } from "../apps/research-mcp/src/atlas/publication.js";
import { AtlasReview } from "../apps/research-mcp/src/findings/atlas-review.js";
import { findingsCardDigest, findingsCardSchema, laterFindingsCardSchema, storedCardWithoutYouTubeFindings } from "../apps/research-mcp/src/findings/card.js";
import { GitHubFindingsReview, parseFindingsRecordBody } from "../apps/research-mcp/src/findings/github-findings-review.js";
import { GitHubFindingsQueue, type OccurrenceMetadata } from "../apps/research-mcp/src/findings/github-findings.js";
import { DEFAULT_FINDINGS_REPOSITORY } from "../apps/research-mcp/src/findings/runtime.js";
import {
  FindingsSaveService,
  type FindingsRecord,
  type FindingsSaveAccount,
} from "../apps/research-mcp/src/findings/service.js";
import { AtlasSourceCheckCache, type AtlasSourceTitleLookup } from "../apps/research-mcp/src/findings/source-checks.js";
import {
  createResearchContributionReviewHandler,
  researchContributionReviewInputSchema,
  researchContributionReviewOutputSchema,
  researchContributionReviewRuntimeOutputSchema,
} from "../apps/research-mcp/src/research-contribution-review-tool.js";
import { withLaterInputs } from "../apps/research-mcp/src/later-inputs.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { LOW_DOSE_CARD, VELMOR_CARD } from "./helpers/atlas-scenario.js";
import { FakeGitHub, type FakeIssue, type FakeComment } from "./helpers/fake-github-findings.js";

// Decision 171, sections 4B and 4F: the owner's publication actions on review_research_contribution (list, unpublish,
// publish chosen cards, set cards aside), with the findings actions' switch and owner authorization; and accepting,
// editing, rejecting, erasing and forgetting, which move the publications. Hermetic: GitHub, the stores and the
// providers are in memory.

const SECRET = "atlas-publication-review-test-secret-0123";
const OWNER = "auth0|atlas-publication-owner";
const PROTOCOLS = [{ name: "HRP", version: "20.6.32", sha256: sha256("synthetic-hrp") }];
const PROVIDERS = {
  crossref: { mailto: "maintainer@example.test" },
  pubmed: { tool: "askrigor-tests", email: "maintainer@example.test" },
};
const FREE: FindingsSaveAccount = { mode: "FREE_CONTRIBUTOR", noticeVersion: RESEARCH_USE_NOTICE_VERSION };
const PAID: FindingsSaveAccount = { mode: "PAID_PRIVATE", noticeVersion: null };
/** The low-dose card, cited by its DOI, so only Crossref is asked. */
const DOI_CARD = {
  ...LOW_DOSE_CARD,
  findings: [{ ...LOW_DOSE_CARD.findings[0]!, sources: ["10.0000/synthetic-velmor-c"] }],
};

async function stubProviders(): Promise<void> {
  const work = JSON.parse(await readFile(new URL("fixtures/crossref/work-no-marker.json", import.meta.url), "utf8")) as
    { message: Record<string, unknown> };
  vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    if (url.hostname !== "api.crossref.org") return new Response("not routed", { status: 404 });
    const doi = decodeURIComponent(url.pathname.replace(/^\/works\//u, ""));
    return new Response(JSON.stringify({ ...work, message: { ...work.message, DOI: doi } }));
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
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

function harness(options: {
  enabled?: boolean;
  publications?: boolean;
  showOnPages?: boolean;
  sourceTitles?: (providers: typeof PROVIDERS) => AtlasSourceTitleLookup;
} = {}) {
  let instant = Date.parse("2026-11-04T09:00:00.000Z");
  const clock = () => new Date(instant);
  const github = new FakeGitHub();
  const tokenProvider = { getToken: async () => "synthetic-findings-token" };
  const review = new InMemoryAtlasReviewStore();
  const publications = new InMemoryAtlasPublicationStore(review);
  const library = new FindingsSaveService({
    receiptSecret: () => SECRET,
    limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
    queue: new GitHubFindingsQueue({ tokenProvider, fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
    protocols: async () => PROTOCOLS,
    version: "0.1.0",
    build: "0123abc",
    now: clock,
    publisher: new AtlasCardPublisher({ store: publications, now: clock, showOnPages: options.showOnPages }),
  });
  const canonical = new InMemoryAtlasCanonicalStore({ now: () => clock().toISOString() });
  const runner = new AtlasFindingPromotionRunner(new InMemoryAtlasPromotionStore(review, canonical),
    { now: () => clock().toISOString() });
  let sequence = 0;
  const atlas = new AtlasReview({
    store: review,
    reader: canonical,
    inbox: new GitHubFindingsReview({ tokenProvider, fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
    version: "0.1.0",
    build: "0123abc",
    protocols: async () => PROTOCOLS,
    now: clock,
    newIntentId: () => deterministicUuid(`atlas-publication-review-test:${sequence++}`),
    sourceCheckCache: new AtlasSourceCheckCache(),
    ...(options.publications === false ? {} : { publications }),
    ...(options.sourceTitles === undefined ? {} : { sourceTitles: options.sourceTitles }),
  });
  const handler = createResearchContributionReviewHandler({
    allowedReviewerSubjects: new Set([OWNER]),
    resourceMetadataUrl: new URL("https://mcp.askrigor.test/.well-known/oauth-protected-resource"),
    atlas: { enabled: options.enabled ?? true, review: atlas, providers: () => PROVIDERS },
  });
  let contributor = 0;
  return {
    github,
    canonical,
    review,
    publications,
    library,
    later: (minutes: number) => { instant += minutes * 60_000; },
    async call(input: Record<string, unknown>, auth: unknown = owner()): Promise<Reply> {
      const wrapped = withLaterInputs("review_research_contribution", researchContributionReviewInputSchema,
        handler, undefined, { handler: "validates" });
      const result = await wrapped.execute(input, auth as never);
      // The runtime-only actions (keep_for_research, show_on_pages) answer in the runtime's own fields.
      const runtime = ["keep_for_research", "show_on_pages", "list_kept", "move_publication"].includes(String(input.action));
      const structured = (runtime ? researchContributionReviewRuntimeOutputSchema : researchContributionReviewOutputSchema)
        .parse(result.structuredContent) as Record<string, any>;
      expect(structured.canonicalEvidenceChangedByThisCall).toBe(false);
      return {
        isError: result.isError === true,
        text: (result.content as Array<{ text: string }>).map(({ text }) => text).join("\n"),
        structured,
      };
    },
    /**
     * Saves a card in another research thread; with account null, as a card saved before publishing began. With
     * `claims`, the card is read in its later shape and the receipt signs them too (its bases, say).
     */
    async save(card: object, account: FindingsSaveAccount | null = FREE, claims?: Record<string, unknown>) {
      contributor += 1;
      const parsed = claims === undefined ? findingsCardSchema.parse(card) : laterFindingsCardSchema.parse(card);
      const key = contributor.toString(16).padStart(64, "0");
      const saved = await library.save({
        findings_card: card,
        contributor: key,
        finalization_receipt: issueResearchReceipt("finalization", {
          status: "ready", depth: "standard", target: key.slice(0, 12), findings: findingsCardDigest(parsed),
          bases: parsed.findings.map((_, index) => index === 0 ? "full_text_audit" : "none"),
          ...claims,
        } as never, { secret: SECRET, now: clock }),
      }, { surface: "/mcp/claude", toolCatalogSha256: "c".repeat(64), ...(account === null ? {} : { account }) });
      await library.publicationsSettled();
      return saved;
    },
    promote: () => runner.promoteAccepted(),
  };
}

type Harness = ReturnType<typeof harness>;

async function cardSha256Of(h: Harness, card: string, finding: number): Promise<string> {
  const reply = await h.call({ action: "inspect_finding", card, finding });
  expect(reply.structured.outcome, reply.text).toBe("finding_inspected");
  return reply.structured.card.cardSha256 as string;
}

const states = async (h: Harness) => (await h.publications.inspect({}))
  .map(({ publicationNumber, cardNumber, findingNumber, state, atlasNumber }) =>
    [publicationNumber, cardNumber, findingNumber, state, atlasNumber]);

describe("the publication actions' access and input", () => {
  it("answers only the allowed owner, with the cases:review scope, and only while the Atlas review is open", async () => {
    const h = harness();
    for (const input of [
      { action: "list_publications" },
      { action: "unpublish_finding", publication: "P-1001", reason: "Wrong." },
      { action: "publish_cards", cards: ["ARF-0042"] },
      { action: "set_aside_cards", cards: ["ARF-0042"] },
      { action: "move_publication", publication: "P-1001", topicKey: "new-topic", topicLabel: "New topic" },
    ]) {
      expect((await h.call(input, {})).structured.error.code, input.action).toBe("authorization_required");
      expect((await h.call(input, owner(OWNER, ["research:use"]))).structured.error.code).toBe("insufficient_scope");
      expect((await h.call(input, owner("auth0|someone-else"))).structured.error.code).toBe("owner_reviewer_required");
      expect((await harness({ enabled: false }).call(input)).structured.error.code).toBe("atlas_review_closed");
      expect((await harness({ publications: false }).call(input)).structured.error.code).toBe("review_service_unavailable");
    }
    expect(h.github.writes).toEqual([]);
  });

  it("refuses each action's wrong fields before anything is read", async () => {
    const refused = (input: Record<string, unknown>) =>
      researchContributionReviewInputSchema.safeParse(input).success;
    expect(refused({ action: "list_publications", publicationState: "held" })).toBe(true);
    expect(refused({ action: "list_publications", card: "ARF-0042" })).toBe(false);
    expect(refused({ action: "list_publications", publicationState: "shown" })).toBe(false);
    expect(refused({ action: "unpublish_finding", publication: "P-1001" })).toBe(false);
    expect(refused({ action: "unpublish_finding", publication: "ARF-0042", reason: "Wrong." })).toBe(false);
    expect(refused({ action: "publish_cards" })).toBe(false);
    expect(refused({ action: "publish_cards", cards: Array.from({ length: 21 }, (_, index) => `ARF-${1000 + index}`) }))
      .toBe(false);
    expect(refused({ action: "set_aside_cards", cards: ["ARF-0042"], cardsFrom: "ARF-0042", cardsTo: "ARF-0043" })).toBe(false);
    expect(refused({ action: "set_aside_cards", cardsFrom: "ARF-0239" , cardsTo: "ARF-0116" })).toBe(false);
    expect(refused({ action: "set_aside_cards", cardsFrom: "ARF-0116" })).toBe(false);
    expect(refused({ action: "set_aside_cards", cardsFrom: "ARF-0001", cardsTo: "ARF-1001" })).toBe(false);
    expect(refused({ action: "set_aside_cards", cardsFrom: "ARF-0116", cardsTo: "ARF-0239" })).toBe(true);
    expect(refused({ action: "list_findings", includeSetAside: true })).toBe(true);
    expect(refused({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256: "a".repeat(64),
      includeSetAside: true })).toBe(false);
  });
});

describe("the publications through the owner's review", () => {
  it("moves existing P numbers without changing evidence, review history or visibility", async () => {
    const h = harness();
    await h.save(VELMOR_CARD);
    await h.save(DOI_CARD);
    const publications = ["P-1001", "P-1002", "P-1003"];
    const source = new InMemoryAtlasPageSource({ publications: h.publications });
    const shown = await h.call({ action: "show_on_pages", items: ["P-1001", "P-1002"], shown_by: "owner" });
    expect(shown.structured.ok).toBe(true);
    const previousRows = await h.publications.inspect({});
    const before = await Promise.all(publications.map((number) => loadAtlasFinding(source, number)));
    expect(before.every((page) => page?.finding.status.kind === "unreviewed")).toBe(true);
    expect(before.map((page) => page?.finding.kept)).toEqual([false, false, true]);
    const topic = { key: "synthetic-umbrella", label: "An umbrella topic" };
    const moveInput = (publication: string) => ({
      action: "move_publication", publication, topicKey: topic.key, topicLabel: topic.label,
    });
    const checkedMove = (publication: string, sha256: string, topicLabel = topic.label) => h.call({
      ...moveInput(publication), topicLabel,
      later_inputs: { topicPrivacyReview: { sha256, assessment: "no_identifiable_person_or_sensitive_claim" } },
    });
    const previews = [];
    for (const [index, publication] of publications.entries()) {
      const { structured } = await h.call(moveInput(publication));
      expect(structured).toMatchObject({
        ok: false, topicPrivacyPreview: { publication, topic, sha256: expect.stringMatching(/^[a-f0-9]{64}$/u) },
      });
      expect(await loadAtlasFinding(source, publication)).toEqual(before[index]);
      previews.push(structured.topicPrivacyPreview.sha256 as string);
    }
    expect((await checkedMove("P-1002", previews[0]!)).structured.error.code).toBe("invalid_request");
    expect((await checkedMove("P-1001", previews[0]!, "A changed topic")).structured.error.code).toBe("invalid_request");
    expect(await loadAtlasFinding(source, "P-1001")).toEqual(before[0]);
    for (const [index, publication] of publications.entries()) {
      expect((await checkedMove(publication, previews[index]!)).structured).toMatchObject({
        ok: true, outcome: "publication_topic_set", canonicalEvidenceChangedByThisCall: false,
      });
    }
    expect((await checkedMove("P-1001", previews[0]!)).structured.ok).toBe(true);
    expect(await h.publications.inspect({})).toEqual(previousRows);
    expect(await h.review.inspectIntents()).toEqual([]);
    for (const [index, publication] of publications.entries()) {
      const page = await loadAtlasFinding(source, publication);
      expect(page?.finding).toEqual({ ...before[index]!.finding, topic });
      expect(renderAtlasFinding(page!)).toContain(`/atlas/topics/${topic.key}`);
      expect(renderAtlasFinding(page!)).toContain("Not checked by supervisors yet");
    }
    const listed = (await loadAtlasTopic(source, topic.key))?.sections.flatMap(({ findings }) => findings);
    expect(listed?.map(({ publicationNumber }) => publicationNumber).sort()).toEqual(["P-1001", "P-1002"]);
    const kept = (await loadAtlasTopic(source, topic.key, { includeKept: true }))?.sections
      .flatMap(({ findings }) => findings);
    expect(kept?.map(({ publicationNumber }) => publicationNumber).sort()).toEqual(publications);

    expect((await h.call({ action: "move_publication", publication: "P-1001", topicKey: "partial" })).structured.ok)
      .toBe(false);
    expect((await h.call({ action: "move_publication", publication: "P-1001",
      topicKey: "bad-topic", topicLabel: "Please contact editor@example.test" })).structured.ok).toBe(false);
    const reserved = await h.call({ action: "move_publication", publication: "P-1001",
      topicKey: "inositol", topicLabel: "An unrelated editorial label" });
    expect(reserved.structured.error.code).toBe("invalid_request");
    expect(reserved.text).toContain("reserved for a curated Atlas collection");
    expect((await loadAtlasFinding(source, "P-1001"))?.finding.topic).toEqual(topic);
    expect((await h.call(moveInput("P-9999"))).structured.error.code).toBe("publication_not_found");
    expect((await h.call({ action: "move_publication", publication: "P-1001" })).structured.ok).toBe(true);
    expect((await loadAtlasFinding(source, "P-1001"))?.finding).toEqual(before[0]!.finding);
  });

  it("lists a saved free card's publications, which accepting, editing and rejecting then move", async () => {
    await stubProviders();
    const h = harness();
    await h.save(VELMOR_CARD);
    await h.save(DOI_CARD);
    const listed = await h.call({ action: "list_publications" });
    expect(listed.structured).toMatchObject({ ok: true, outcome: "publications_listed", publications: {
      items: [
        { publication: "P-1003", card: "ARF-0043", finding: 1, state: "unreviewed", atlasNumber: null },
        { publication: "P-1002", card: "ARF-0042", finding: 2, state: "unreviewed" },
        { publication: "P-1001", card: "ARF-0042", finding: 1, state: "unreviewed", publishedOn: "2026-11-04" },
      ],
      nextCursor: null,
      waitingToPublish: [],
    } });
    expect(listed.text).toContain("P-1001 (ARF-0042 finding 1), published, not checked by supervisors yet: In one invented");

    // Accepting finding 1 as the card gives it: accepted with its F number, the label gone.
    const accept = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256: await cardSha256Of(h, "ARF-0042", 1) });
    expect(accept.structured.outcome, accept.text).toBe("finding_queued");
    expect(accept.text).toContain("In the Atlas, publication P-1001 (ARF-0042 finding 1) is accepted as F-1001, without " +
      "the label.");
    // Accepting with the owner's wording: edited.
    const edit = await h.call({ action: "edit_finding", card: "ARF-0042", finding: 2,
      cardSha256: await cardSha256Of(h, "ARF-0042", 2), appliesTo: "Adults with Velmor syndrome and a voice tremor, in trials" });
    expect(edit.structured.outcome, edit.text).toBe("finding_queued");
    expect(edit.text).toContain("publication P-1002 (ARF-0042 finding 2) is edited: the pages show F-1002 in its latest " +
      "version.");
    const reject = await h.call({ action: "reject_finding", card: "ARF-0043", finding: 1, reason: "Too small a trial." });
    expect(reject.text).toContain("publication P-1003 (ARF-0043 finding 1) is rejected: it leaves the Atlas pages.");
    expect(await states(h)).toEqual([
      ["P-1003", 43, 1, "rejected", null],
      ["P-1002", 42, 2, "edited", "F-1002"],
      ["P-1001", 42, 1, "accepted", "F-1001"],
    ]);
    expect((await h.call({ action: "list_publications", publicationState: "accepted" })).structured.publications.items
      .map(({ publication }: { publication: string }) => publication)).toEqual(["P-1001"]);

    // A correction after acceptance moves the accepted publication to edited, and an erasure erases its fields.
    expect((await h.promote()).result.status).toBe("promoted");
    expect((await h.promote()).result.status).toBe("promoted");
    const corrected = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
      wording: "In one invented trial of 480 adults, zentarine 20 mg halved the tremor score in 60 of 240 against 36 of " +
        "240 on placebo over 12 weeks, a number needed to treat of 10; nausea affected 24 of 240 against 12 of 240, a " +
        "number needed to harm of 20.",
      note: "Said the trial size without the condition.", eraseWording: true });
    expect(corrected.structured.outcome, corrected.text).toBe("finding_queued");
    expect(corrected.text).toContain("publication P-1001 (ARF-0042 finding 1) is edited");
    expect(corrected.text).toContain("publication P-1001 (ARF-0042 finding 1) has its published fields erased.");
    const [p1001] = await h.publications.inspect({ publicationNumbers: ["P-1001"] });
    expect(p1001).toMatchObject({ state: "edited", published: null });
  });

  it("brings a publication the decision's own call left behind in line on the next read of the card", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD);
    const decide = h.publications.decide.bind(h.publications);
    h.publications.decide = async () => { throw new Error("database unavailable"); };
    const accept = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256: await cardSha256Of(h, "ARF-0042", 1) });
    expect(accept.structured.outcome, accept.text).toBe("finding_queued");
    expect(accept.text).not.toContain("In the Atlas");
    expect(await states(h)).toEqual([["P-1001", 42, 1, "unreviewed", null]]);
    h.publications.decide = decide;
    await h.call({ action: "inspect_finding", card: "ARF-0042" });
    expect(await states(h)).toEqual([["P-1001", 42, 1, "accepted", "F-1001"]]);
  });

  it("holds developer cards for a real decision even when automatic showing is on, isolating ordinary duplicates", async () => {
    await stubProviders();
    for (const developerFirst of [true, false]) {
      const h = harness({ showOnPages: true });
      const dev: FindingsSaveAccount = { ...FREE, requiresSupervisorReview: true };
      const first = await h.save(DOI_CARD, developerFirst ? dev : FREE, { sfy: [] });
      const second = await h.save(DOI_CARD, developerFirst ? FREE : dev, { sfy: [] });
      const devId = (developerFirst ? first : second).card_id!;
      const otherId = (developerFirst ? second : first).card_id!;
      expect(devId).not.toBe(otherId);
      const devNumber = Number(devId.slice(4));
      const otherNumber = Number(otherId.slice(4));
      expect((await h.publications.inspect({ cardNumbers: [devNumber] }))).toEqual([]);
      expect((await h.publications.inspect({ cardNumbers: [otherNumber] }))).toMatchObject([{ state: "unreviewed" }]);
      const listed = await h.call({ action: "list_publications" });
      expect(listed.structured.publications.waitingToPublish ?? []).not.toContain(devId);
      const direct = await h.call({ action: "publish_cards", shown_by: "owner", cards: [devId] });
      expect(direct.structured.publications.cards[0]).toMatchObject({
        outcome: "not_published", problems: ["supervisor_review_required"],
      });
      expect(await h.publications.inspect({ cardNumbers: [devNumber] })).toEqual([]);
      const accepted = await h.call({ action: "accept_finding", card: devId, finding: 1,
        cardSha256: await cardSha256Of(h, devId, 1) });
      expect(accepted.structured.outcome, accepted.text).toBe("finding_queued");
      expect((await h.promote()).result.status).toBe("promoted");
      const [checked] = await h.publications.inspect({ cardNumbers: [devNumber] });
      expect(checked).toMatchObject({ state: "accepted", atlasNumber: "F-1001" });
      expect(await h.publications.inspect({ cardNumbers: [otherNumber] })).toEqual([]);
      const afterAdoption = await h.call({ action: "list_publications" });
      expect(afterAdoption.structured.publications.waitingToPublish).toEqual([]);
      expect(afterAdoption.text).not.toContain("publishing did not complete");
      const duplicateRejected = await h.call({ action: "reject_finding", card: otherId, finding: 1,
        reason: "The ordinary contribution was not the reviewed card." });
      expect(duplicateRejected.structured.outcome).toBe("finding_rejected");
      expect(await h.publications.inspect({ cardNumbers: [devNumber] })).toMatchObject([
        { state: "accepted", atlasNumber: "F-1001" },
      ]);
      const page = renderAtlasFinding((await loadAtlasFinding(new InMemoryAtlasPageSource({
        publications: h.publications, canonical: h.canonical,
      }), checked!.publicationNumber))!);
      expect(page).toContain("Checked by supervisors");
      expect(page).not.toContain("AskRigor’s owner has not reviewed it yet.");
    }
  });

  it("refuses to revive and adopt together and enforces the 100-digest lookup limit", async () => {
    const h = harness({ showOnPages: true });
    await h.save(DOI_CARD, FREE, { sfy: [] });
    const [row] = await h.publications.inspect({});
    await expect(h.publications.publish({ cardNumber: 43, cardSha256: row!.cardSha256!,
      publishedAt: row!.publishedAt, revive: true, findings: [{ findingNumber: 1, state: "accepted",
        atlasNumber: "F-1001", heldBecause: null, shownBy: "owner_action", published: row!.published!,
        reviewedDuplicate: true }] })).rejects.toMatchObject({ code: "INPUT_INVALID" });
    await expect(h.publications.publishedPositions(Array(100).fill(row!.cardSha256))).resolves.toHaveLength(1);
    await expect(h.publications.publishedPositions(Array(101).fill(row!.cardSha256)))
      .rejects.toMatchObject({ code: "INPUT_INVALID" });
  });

  it("requires the matching inspection for a pre-0060 decision without a signed digest", async () => {
    await stubProviders();
    const h = harness({ showOnPages: true });
    const ordinary = await h.save(DOI_CARD, FREE, { sfy: [] });
    const dev = await h.save(DOI_CARD, { ...FREE, requiresSupervisorReview: true }, { sfy: [] });
    const hash = await cardSha256Of(h, dev.card_id!, 1);
    const decide = h.review.decide.bind(h.review);
    h.review.decide = ({ publicationSha256: _legacy, ...input }) => decide(input);
    const publish = h.publications.publish.bind(h.publications);
    h.publications.publish = (input) => publish({ ...input, inspectedCardSha256: "0".repeat(64) });
    const result = await h.call({ action: "accept_finding", card: dev.card_id, finding: 1, cardSha256: hash });
    expect(result.structured.outcome).toBe("finding_queued");
    expect(await states(h)).toEqual([["P-1001", Number(ordinary.card_id!.slice(4)), 1, "unreviewed", null]]);
    h.publications.publish = publish;
    await h.call({ action: "inspect_finding", card: dev.card_id });
    expect(await states(h)).toEqual([["P-1001", Number(dev.card_id!.slice(4)), 1, "accepted", "F-1001"]]);
  });

  it("adopts by signed content after a failed sync and a later occurrence on the open card", async () => {
    await stubProviders();
    const h = harness({ showOnPages: true });
    const ordinary = await h.save(DOI_CARD, FREE, { sfy: [] });
    const account = { ...FREE, requiresSupervisorReview: true };
    const dev = await h.save(DOI_CARD, account, { sfy: [] });
    const hash = await cardSha256Of(h, dev.card_id!, 1);
    const publish = h.publications.publish.bind(h.publications);
    h.publications.publish = async () => { throw new Error("synthetic temporary outage"); };
    h.github.failWhen = ({ method }) => method === "PATCH" ? 503 : undefined;
    const result = await h.call({ action: "accept_finding", card: dev.card_id, finding: 1, cardSha256: hash });
    expect(result.structured.outcome).toBe("finding_queued");
    delete h.github.failWhen;
    h.later(1);
    const later = await h.save(DOI_CARD, account, { sfy: [] });
    expect(later.card_id).toBe(dev.card_id);
    expect(h.github.comments.get(Number(dev.card_id!.slice(4)))?.some(({ body }) => body.includes("askrigor-findings-occurrence"))).toBe(true);
    expect(await states(h)).toEqual([["P-1001", Number(ordinary.card_id!.slice(4)), 1, "unreviewed", null]]);
    h.publications.publish = publish;
    expect(await cardSha256Of(h, dev.card_id!, 1)).not.toBe(hash);
    expect(await states(h)).toEqual([["P-1001", Number(dev.card_id!.slice(4)), 1, "accepted", "F-1001"]]);
  });

  it("publishes no developer finding when the reviewer rejects it", async () => {
    const h = harness({ showOnPages: true });
    const saved = await h.save(DOI_CARD, { ...FREE, requiresSupervisorReview: true });
    expect(saved.status).toBe("saved");
    const rejected = await h.call({ action: "reject_finding", card: saved.card_id, finding: 1, reason: "Unsupported claim." });
    expect(rejected.structured.outcome).toBe("finding_rejected");
    expect(await states(h)).toEqual([]);
  });

  it("publishes a paid private card's finding, or an older card's, when it is accepted or edited, and nothing for a rejection", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD, PAID);
    // Saved before publishing began, from what is now the owner's account: nothing was published at its save.
    await h.save(VELMOR_CARD, null);
    expect(await states(h)).toEqual([]);
    const accept = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256: await cardSha256Of(h, "ARF-0042", 1) });
    expect(accept.structured.outcome, accept.text).toBe("finding_queued");
    expect(accept.text).toContain("In the Atlas, publication P-1001 (ARF-0042 finding 1) is published as F-1001, " +
      "without the label, once the writer has stored it.");
    const edit = await h.call({ action: "edit_finding", card: "ARF-0043", finding: 2,
      cardSha256: await cardSha256Of(h, "ARF-0043", 2), appliesTo: "Adults with Velmor syndrome and a voice tremor, in trials" });
    expect(edit.structured.outcome, edit.text).toBe("finding_queued");
    expect(edit.text).toContain("publication P-1002 (ARF-0043 finding 2) is published with F-1002 in its latest version");
    const reject = await h.call({ action: "reject_finding", card: "ARF-0043", finding: 1, reason: "Too small a trial." });
    expect(reject.text).not.toContain("In the Atlas");
    expect(await states(h)).toEqual([
      ["P-1002", 43, 2, "edited", "F-1002"],
      ["P-1001", 42, 1, "accepted", "F-1001"],
    ]);
    // The next read of the cards publishes nothing twice.
    await h.call({ action: "inspect_finding", card: "ARF-0042" });
    await h.call({ action: "inspect_finding", card: "ARF-0043" });
    expect((await states(h)).length).toBe(2);
  });

  // The review of 5 November (finding 3): a decided finding's publication takes the same path as any other, so a paid
  // private card's finding resting on its forum signal alone, which makes no version 1, is published once accepted.
  it("publishes a paid private card's accepted forum-only finding as version 3", async () => {
    await stubProviders();
    const h = harness();
    const forum = { threads: ["https://www.reddit.com/r/InventedVelmor/comments/xyz789/a_title/"],
      people: { better: 4, no_change: 1, worse: 0, mixed: 0 }, report_quality: { detailed: 2, measured: 1, bare: 2 },
      studies: "support_not_located" };
    await h.save({ ...DOI_CARD, question: "Do people with Velmor syndrome report less tremor after a warm bath?",
      findings: [{ ...DOI_CARD.findings[0]!, claim: "People with Velmor syndrome on invented forums report less tremor " +
        "after a warm bath.", answer_quote: "People on invented forums report less tremor after a warm bath.", sources: [],
      tags: [], kind: "overlooked_option", subject: "warm bath", subject_type: "practice", direction: "benefit", numbers: [],
      forum_signal: forum }] }, PAID, { bases: ["forum_read"], ft: ["1.1:inventedvelmor"] });
    expect(await states(h)).toEqual([]);
    const accept = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256: await cardSha256Of(h, "ARF-0042", 1), topicKey: "velmor-syndrome", topicLabel: "Velmor syndrome" });
    expect(accept.structured.outcome, accept.text).toBe("finding_queued");
    expect(await states(h)).toEqual([["P-1001", 42, 1, "accepted", "F-1001"]]);
    const [publication] = await h.publications.inspect({});
    expect(publication!.published).toMatchObject({ schema: "askrigor.atlas-publication.v3", sources: [],
      forum_signal: { communities: ["r/inventedvelmor"], threads_read: 1, threads: ["https://www.reddit.com/comments/xyz789/"] } });
  });

  it("publishes an accepted finding the decision's own call could not publish on the next read of its card", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD, PAID);
    const publish = h.publications.publish.bind(h.publications);
    h.publications.publish = async () => { throw new Error("database unavailable"); };
    const accept = await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1,
      cardSha256: await cardSha256Of(h, "ARF-0042", 1) });
    expect(accept.structured.outcome, accept.text).toBe("finding_queued");
    expect(await states(h)).toEqual([]);
    h.publications.publish = publish;
    await h.call({ action: "inspect_finding", card: "ARF-0042" });
    expect(await states(h)).toEqual([["P-1001", 42, 1, "accepted", "F-1001"]]);
  });

  it("unpublishes one publication with the owner's private reason, and says so again without changing anything", async () => {
    const h = harness();
    await h.save(DOI_CARD);
    const unpublished = await h.call({ action: "unpublish_finding", publication: "p-1001", reason: "It overstates the trial." });
    expect(unpublished.structured).toMatchObject({ ok: true, outcome: "publication_withdrawn", publications: {
      items: [{ publication: "P-1001", state: "withdrawn", withdrawnBecause: "owner_unpublished" }] } });
    expect(unpublished.text).toBe("Unpublished P-1001 (ARF-0042 finding 1): it leaves the Atlas pages, and your reason " +
      "stays private.");
    expect(unpublished.text).not.toContain("overstates");
    expect((await h.call({ action: "unpublish_finding", publication: "P-1001", reason: "Again." })).text)
      .toBe("P-1001 (ARF-0042 finding 1) is already off the Atlas pages: you unpublished it. Nothing was changed.");
    const missing = await h.call({ action: "unpublish_finding", publication: "P-1999", reason: "Wrong." });
    expect(missing).toMatchObject({ isError: true, structured: { error: { code: "publication_not_found" } } });
  });

  it("publishes chosen cards: an older card, again idempotently, never a paid private, set-aside or missing one", async () => {
    const h = harness();
    // Saved before publishing began: no account checks were made at its save.
    await h.save(DOI_CARD, null);
    await h.save(VELMOR_CARD, PAID);
    expect(await states(h)).toEqual([]);
    const published = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042", "ARF-0043", "ARF-0099"] });
    expect(published.structured.publications.cards).toEqual([
      { card: "ARF-0042", outcome: "published", problems: [], leftOut: [], publications: ["P-1001"] },
      { card: "ARF-0043", outcome: "not_published", problems: ["not_free_contributor"], leftOut: [], publications: [] },
      { card: "ARF-0099", outcome: "not_a_card", problems: [], leftOut: [], publications: [] },
    ]);
    expect(published.text).toContain("ARF-0042: finding 1 published as P-1001 (published, not checked by supervisors yet).");
    expect(published.text).toContain("ARF-0043 is not published: it was saved in paid private mode, so its findings " +
      "wait for your acceptance.");
    expect((await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] })).structured.publications.cards[0])
      .toMatchObject({ outcome: "already_published", publications: ["P-1001"] });
    await h.call({ action: "set_aside_cards", cards: ["ARF-0042"] });
    expect((await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] })).structured.publications.cards[0])
      .toMatchObject({ outcome: "not_published", problems: ["set_aside"] });
  });

  // Codex's fifth review of 17 Nov 2026 (P1s): publish_cards says who acts, as show_on_pages does, and never assumes the
  // owner, and what the owner publishes is stored as his decision.
  it("refuses a publish_cards that doesn't say the owner acts, and stores the owner's as his decision", async () => {
    const h = harness();
    await h.save(DOI_CARD, null, {});
    for (const [extra, text] of [[{}, "publish_cards needs later_inputs.shown_by: owner, when AskRigor's owner " +
      "publishes them, which records his decision. Nothing was changed."], [{ shown_by: "quick_answer_test" },
      "publish_cards is AskRigor's owner's decision: only later_inputs.shown_by owner publishes cards. Nothing was " +
      "changed."]] as const) {
      const reply = await h.call({ action: "publish_cards", cards: ["ARF-0042"], ...extra });
      expect(reply.isError).toBe(true);
      expect(reply.text).toBe(text);
    }
    expect(await h.publications.inspect({})).toEqual([]);
    const published = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] });
    expect(published.text).toContain("ARF-0042: finding 1 published as P-1001 (published, not checked by supervisors yet).");
    expect(h.publications.shownByOf("P-1001")).toBe("owner_action");
    expect(h.publications.ownerDecisionOf("P-1001")).toMatchObject({ decision: "published" });
  });

  // Codex's fourth review of 17 Nov 2026 (P1s): the owner and the scheduled quick-answer test share one review login, so
  // a showing that didn't say who acted was taken for the owner's, and a later showing replaced his. Each showing now
  // says who acts, and the owner's decision is kept apart from the latest showing. Codex's sequence: the owner shows a
  // finding, it is kept again, and the test shows it.
  it("keeps the owner's decision to show a finding when it is kept again and the test shows it later", async () => {
    const h = harness();
    await h.save(VELMOR_CARD, FREE);
    expect((await h.publications.inspectKept()).map(({ publicationNumber }) => publicationNumber)).toEqual(["P-1001", "P-1002"]);
    // A showing that doesn't say who acts is refused, and changes nothing.
    const unsaid = await h.call({ action: "show_on_pages", items: ["P-1001"] });
    expect(unsaid.isError).toBe(true);
    expect(unsaid.text).toBe("show_on_pages needs later_inputs.shown_by: owner when AskRigor's owner shows them, or " +
      "quick_answer_test, with later_inputs.quick_answer_verdict, when the quick-answer test does. Nothing was changed.");
    expect(h.publications.isKept("P-1001")).toBe(true);
    // The owner shows P-1001.
    const owner = await h.call({ action: "show_on_pages", items: ["P-1001"], shown_by: "owner" });
    expect(owner.text).toContain("Each one kept until now is recorded as shown by AskRigor's owner, as his decision.");
    expect(h.publications.ownerDecisionOf("P-1001")).toEqual({ decision: "shown", decidedAt: "2026-11-04T09:00:00.000Z" });
    // It is kept again, and the test shows it with its verdict, and shows P-1002 too.
    h.later(5);
    await h.call({ action: "keep_for_research", reason: "owner answer 240a: quick-answer test, passed, waiting for the " +
      "whole picture", items: ["P-1001"] });
    const tested = await h.call({ action: "show_on_pages", items: ["P-1001", "P-1002"],
      shown_by: "quick_answer_test", quick_answer_verdict: "pass" });
    expect(tested.text).toContain("Each one kept until now is recorded as shown by the quick-answer test, with its verdict: pass.");
    expect([h.publications.shownByOf("P-1001"), h.publications.testVerdictOf("P-1001")]).toEqual(["quick_answer_test", "pass"]);
    // The owner's decision is stored apart, and the test's showing didn't replace it.
    expect(h.publications.ownerDecisionOf("P-1001")).toEqual({ decision: "shown", decidedAt: "2026-11-04T09:00:00.000Z" });
    expect(h.publications.ownerDecisionOf("P-1002")).toBeNull();
    // A later save of the same card changes neither the routes nor his decision.
    expect(await h.save(VELMOR_CARD, FREE)).toMatchObject({ status: "existing_card", card_id: "ARF-0042" });
    expect(h.publications.ownerDecisionOf("P-1001")).toEqual({ decision: "shown", decidedAt: "2026-11-04T09:00:00.000Z" });
    expect([h.publications.shownByOf("P-1002"), h.publications.testVerdictOf("P-1002")]).toEqual(["quick_answer_test", "pass"]);
  });

  it("refuses a showing that says who acts wrongly, and keeps who shows a finding to the showing itself", async () => {
    const h = harness();
    await h.save(VELMOR_CARD, FREE);
    for (const [laterInputs, text] of [
      [{ shown_by: "owner", quick_answer_verdict: "pass" }, "show_on_pages by the owner takes no " +
        "quick_answer_verdict: only the quick-answer test gives one. Nothing was changed."],
      [{ shown_by: "quick_answer_test" }, "show_on_pages by the quick-answer test needs " +
        "later_inputs.quick_answer_verdict: pass, headline or fail. Nothing was changed."],
      [{ quick_answer_verdict: "pass" }, "show_on_pages needs later_inputs.shown_by: owner when AskRigor's owner " +
        "shows them, or quick_answer_test, with later_inputs.quick_answer_verdict, when the quick-answer test does. " +
        "Nothing was changed."],
    ] as const) {
      const refused = await h.call({ action: "show_on_pages", items: ["P-1001"], ...laterInputs });
      expect(refused.isError, JSON.stringify(laterInputs)).toBe(true);
      expect(refused.text).toBe(text);
    }
    expect(h.publications.isKept("P-1001")).toBe(true);
    const wrongAction = await h.call({ action: "keep_for_research", reason: "owner answer 240a",
      items: ["P-1001"], shown_by: "owner" });
    expect(wrongAction.isError).toBe(true);
    expect(wrongAction.text).toContain("keep_for_research does not take shown_by");
  });

  // Codex's re-review of 17 Nov 2026, finding 4: publish_cards stored no route, and its page said the quick-answer test
  // had happened. The owner's publishing, and the publication an acceptance makes, are stored as the owner's action.
  it("stores what the owner publishes as the owner's action, and its page says nothing of the quick-answer test", async () => {
    await stubProviders();
    const h = harness();
    await h.save(DOI_CARD, null);
    await h.save(VELMOR_CARD, PAID);
    const published = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] });
    expect(published.structured.publications.cards[0]).toMatchObject({ outcome: "published", publications: ["P-1001"] });
    expect(h.publications.shownByOf("P-1001")).toBe("owner_action");
    const page = renderAtlasFinding((await loadAtlasFinding(new InMemoryAtlasPageSource({ publications: h.publications }),
      "P-1001"))!);
    expect(page).toContain("AskRigor’s owner has not reviewed it yet.");
    expect(page).not.toContain(QUICK_ANSWER_MISSES_IT);
    // A paid private card's finding the owner accepts is published by that decision: the owner's action too.
    const accept = await h.call({ action: "accept_finding", card: "ARF-0043", finding: 1,
      cardSha256: await cardSha256Of(h, "ARF-0043", 1) });
    expect(accept.structured.outcome, accept.text).toBe("finding_queued");
    const [decided] = await h.publications.inspect({ cardNumbers: [43] });
    expect(decided).toMatchObject({ state: "accepted" });
    expect(h.publications.shownByOf(decided!.publicationNumber)).toBe("owner_action");
  });

  it("files topicless publications under the owner's topic in place, keeping their P numbers", async () => {
    const h = harness();
    const { topic: _topic, ...card } = VELMOR_CARD;
    await h.save(card);
    const before = await h.publications.inspect({ cardNumbers: [42] });
    expect(before.map(({ published }) => published?.topic)).toEqual([null, null]);
    const withdraw = vi.spyOn(h.publications, "withdraw");
    const publish = vi.spyOn(h.publications, "publish");
    const topicKey = "medicinal-plants.overlooked-clinical-leads";
    const topicLabel = "Overlooked medicinal plants with human clinical evidence";
    const reply = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"], topicKey, topicLabel });
    expect(reply.isError, reply.text).toBe(false);
    const after = await h.publications.inspect({ cardNumbers: [42] });
    expect(after.map(({ publicationNumber }) => publicationNumber)).toEqual(before.map(({ publicationNumber }) => publicationNumber));
    expect(after.map(({ published }) => published?.topic)).toEqual([{ key: topicKey, label: topicLabel }, { key: topicKey, label: topicLabel }]);
    expect(after.map(({ publishedAt }) => publishedAt)).toEqual(before.map(({ publishedAt }) => publishedAt));
    expect(withdraw).toHaveBeenCalledWith(expect.objectContaining({ reason: "owner_unpublished",
      ownerReason: `filed under ${topicKey} (owner answer 191b)` }));
    expect(withdraw.mock.invocationCallOrder[0]).toBeLessThan(publish.mock.invocationCallOrder[0]!);
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ revive: true }));
    expect(reply.text).toContain("withdrawn as owner_unpublished");
    expect(reply.text).toContain("published again");
    expect(reply.text).toContain(topicLabel);
    expect(reply.text).toContain(topicKey);
    expect((await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"], topicKey, topicLabel })).isError).toBe(false);
    expect(withdraw).toHaveBeenCalledTimes(1);
  });

  it("adds its card's question, usual answer and source titles to an older publication under its own number", async () => {
    const asked: Array<{ providers: unknown; sources: string[] }> = [];
    const h = harness({ sourceTitles: (providers) => async (sources) => {
      asked.push({ providers, sources: [...sources] });
      return new Map([[sources[0]!, { title: "An invented trial", year: 2025 }]]);
    } });
    const { topic: _topic, ...card } = VELMOR_CARD;
    await h.save(card, null);
    // Published before the card's context was: version 1's fields, filed under the owner's topic (owner answer 191b).
    const stored = JSON.parse(/(`{3,})json\n([\s\S]*?)\n\1/u.exec(h.github.issue(42).body)![2]!) as FindingsRecord;
    const plants = { key: "plants", label: "Medicinal plants" };
    await h.publications.publish({ cardNumber: 42, cardSha256: stored.card_sha256, publishedAt: "2026-11-04T08:00:00.000Z",
      revive: false, findings: [1, 2].map((findingNumber) => ({ findingNumber, state: "unreviewed" as const, atlasNumber: null,
        heldBecause: null, published: { ...publishedFindingOf(stored, findingNumber)!, topic: plants } })) });
    const before = await h.publications.inspect({ cardNumbers: [42] });
    expect(before.map(({ published }) => published?.schema)).toEqual(["askrigor.atlas-publication.v1", "askrigor.atlas-publication.v1"]);
    const withdraw = vi.spyOn(h.publications, "withdraw");
    const reply = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] });
    expect(reply.isError, reply.text).toBe(false);
    expect(asked).toEqual([{ providers: PROVIDERS, sources: VELMOR_CARD.findings.map(({ sources }) => sources[0]!) }]);
    const after = await h.publications.inspect({ cardNumbers: [42] });
    expect(after.map(({ publicationNumber, state, publishedAt }) => [publicationNumber, state, publishedAt]))
      .toEqual(before.map(({ publicationNumber, publishedAt }) => [publicationNumber, "unreviewed", publishedAt]));
    for (const [index, row] of after.entries()) {
      // Every stored field stays, the owner's topic included, and the card's context joins them.
      const { schema: _schema, ...kept } = before[index]!.published!;
      expect(row.published).toMatchObject({ ...kept, schema: "askrigor.atlas-publication.v2", question: VELMOR_CARD.question,
        usual_answer: VELMOR_CARD.usual_answer, topic: plants });
    }
    expect(after.find(({ findingNumber }) => findingNumber === 1)!.published!.source_details)
      .toEqual([{ source: VELMOR_CARD.findings[0]!.sources[0], title: "An invented trial", year: 2025 }]);
    expect(withdraw).toHaveBeenCalledWith(expect.objectContaining({ reason: "owner_unpublished", ownerReason: CONTEXT_REASON,
      publicationNumbers: before.map(({ publicationNumber }) => publicationNumber).sort() }));
    expect(reply.text).toContain(`ARF-0042: P-1001 and P-1002 now show their card's question and usual answer`);
    // Once it is there, publish_cards changes nothing.
    expect((await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] })).structured.publications.cards[0])
      .toMatchObject({ outcome: "already_published" });
    expect(withdraw).toHaveBeenCalledTimes(1);
  });

  it("picks up a publication an interrupted call took down for its context, and leaves the others' fields", async () => {
    const h = harness();
    await h.save(DOI_CARD, null);
    const stored = JSON.parse(/(`{3,})json\n([\s\S]*?)\n\1/u.exec(h.github.issue(42).body)![2]!) as FindingsRecord;
    await h.publications.publish({ cardNumber: 42, cardSha256: stored.card_sha256, publishedAt: "2026-11-04T08:00:00.000Z",
      revive: false, findings: [{ findingNumber: 1, state: "unreviewed", atlasNumber: null, heldBecause: null,
        published: publishedFindingOf(stored, 1)! }] });
    await h.publications.withdraw({ reason: "owner_unpublished", publicationNumbers: ["P-1001"], ownerReason: CONTEXT_REASON,
      withdrawnAt: "2026-11-04T08:30:00.000Z" });
    expect(await states(h)).toEqual([["P-1001", 42, 1, "withdrawn", null]]);
    const reply = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] });
    expect(reply.isError, reply.text).toBe(false);
    expect(await states(h)).toEqual([["P-1001", 42, 1, "unreviewed", null]]);
    expect((await h.publications.inspect({}))[0]!.published).toMatchObject({ schema: "askrigor.atlas-publication.v2",
      question: DOI_CARD.question });
    // One unpublished for another reason stays down until the owner publishes it again by name.
    await h.publications.withdraw({ reason: "owner_unpublished", publicationNumbers: ["P-1001"], ownerReason: "Not now.",
      withdrawnAt: "2026-11-04T09:30:00.000Z" });
    await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] });
    expect((await h.publications.inspect({}))[0]!.published).toMatchObject({ schema: "askrigor.atlas-publication.v2" });
  });

  it("keeps an older publication's fields when its card's context holds what the pages never show", async () => {
    const parsed = findingsCardSchema.parse(VELMOR_CARD);
    const record: FindingsRecord = {
      schema: "askrigor.findings-card.v1",
      card: { ...parsed, question: "Does zentarine help? Write to jane.doe@example.org with your answer." } as never,
      card_sha256: findingsCardDigest(parsed),
      stamp: { saved_at: "2026-11-04T08:00:00.000Z", askrigor_version: "0.1.0", askrigor_build: "0123abc",
        protocols: PROTOCOLS, tool_catalog_sha256: "c".repeat(64), surface: "/mcp/claude",
        research: { finalized_at: "2026-11-04T08:00:00.000Z", depth: "standard", status: "ready" } },
    } as FindingsRecord;
    const publications = new InMemoryAtlasPublicationStore();
    await publications.publish({ cardNumber: 42, cardSha256: record.card_sha256, publishedAt: "2026-11-04T08:00:00.000Z",
      revive: false, findings: [{ findingNumber: 1, state: "unreviewed", atlasNumber: null, heldBecause: null,
        published: publishedFindingOf(record, 1)! }] });
    const withdraw = vi.spyOn(publications, "withdraw");
    const review = new AtlasPublicationReview({
      publications,
      store: { inspectCards: async () => [], inspectIntents: async () => [] },
      reader: new InMemoryAtlasCanonicalStore(),
      inbox: {
        readCard: async () => ({ status: "found", card: { number: 42, state: "open", labels: [],
          marks: { atlasPublish: false, paidPrivate: false }, record, occurrences: [], decisions: [] } }),
        openCards: async () => [],
        repositoryIssues: async () => [],
        setAside: async () => undefined,
      },
      now: () => new Date("2026-11-04T09:00:00.000Z"),
    });
    const result = await review.run({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] });
    expect(result.ok).toBe(true);
    expect(result.text).toContain("ARF-0042: P-1001 keeps its published fields: its card's question or usual answer holds " +
      "an email address, which the pages never show.");
    expect(withdraw).not.toHaveBeenCalled();
    // The older publication stays as it was; the finding not published before is held for the owner.
    expect((await publications.inspect({})).map(({ publicationNumber, state, published }) =>
      [publicationNumber, state, published?.schema])).toEqual([
      ["P-1002", "held", "askrigor.atlas-publication.v2"],
      ["P-1001", "unreviewed", "askrigor.atlas-publication.v1"],
    ]);
  });

  it("lists the cards that wait with the strongest claim first (the owner, 2 Nov 2026)", async () => {
    const h = harness();
    // Saved first: a low-certainty effect whose difference is not clear (strength 2).
    await h.save(DOI_CARD);
    // Saved second: a moderate effect with a clear difference of 10 out of 100 (strength 4).
    await h.save(VELMOR_CARD);
    const listed = await h.call({ action: "list_findings" });
    expect(listed.structured.findings.cards.map(({ card }: { card: string }) => card)).toEqual(["ARF-0043", "ARF-0042"]);
  });

  it("uses the owner's topic for an unpublished older card and keeps a declared topic", async () => {
    const h = harness();
    const { topic: _topic, ...card } = DOI_CARD;
    await h.save(card, null);
    await h.save(VELMOR_CARD, null);
    const reply = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042", "ARF-0043"],
      topicKey: "plants", topicLabel: "Medicinal plants" });
    expect(reply.isError, reply.text).toBe(false);
    expect((await h.publications.inspect({ cardNumbers: [42] }))[0]?.published?.topic)
      .toEqual({ key: "plants", label: "Medicinal plants" });
    expect((await h.publications.inspect({ cardNumbers: [43] })).every(({ published }) =>
      published?.topic?.key === VELMOR_CARD.topic.key)).toBe(true);
    expect(reply.text).toContain("ARF-0043 keeps its declared topic");
  });

  it("requires a new topic's label, reuses a stored topic's label, and validates topic inputs", async () => {
    const h = harness();
    const { topic: _topic, ...card } = DOI_CARD;
    await h.save(card, null);
    const call = (extra: object) => h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"], ...extra });
    for (const extra of [{ topicKey: "plants" }, { topicLabel: "Plants" },
      { topicKey: "Bad key", topicLabel: "Plants" }, { topicKey: "plants", topicLabel: "x".repeat(201) }]) {
      expect((await call(extra)).isError).toBe(true);
      expect(await h.publications.inspect({})).toEqual([]);
    }
    // Atlas findings and research frontiers use the same canonical topics table.
    h.canonical.seedTopic({ topicId: deterministicUuid("frontier-topic"), canonicalKey: "plants", label: "Stored plants" });
    const reply = await call({ topicKey: "plants", topicLabel: "Ignored replacement label" });
    expect(reply.isError, reply.text).toBe(false);
    expect(reply.text).toContain("Stored plants");
    expect((await h.publications.inspect({}))[0]?.published?.topic).toEqual({ key: "plants", label: "Stored plants" });
    expect((await call({ topicKey: "plants" })).isError).toBe(false);
  });

  it.each([
    ["plants", "See ARF-0042", "card_reference"],
    ["arf-0042", "Plants", "card_reference"],
    ["plants", "Write plants@example.test", "email_address"],
  ])("screens the owner's topic %s / %s as publication text", async (topicKey, topicLabel, heldBecause) => {
    const h = harness();
    const { topic: _topic, ...card } = DOI_CARD;
    await h.save(card, null);
    const reply = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"], topicKey, topicLabel });
    expect(reply.isError, reply.text).toBe(false);
    expect((await h.publications.inspect({}))[0]).toMatchObject({ state: "held", heldBecause: [heldBecause] });
  });

  it("sets cards aside by a range, withdrawing their publications, and the waiting list leaves them out", async () => {
    const h = harness();
    await h.save(VELMOR_CARD);
    await h.save(DOI_CARD);
    const setAside = await h.call({ action: "set_aside_cards", cardsFrom: "ARF-0042", cardsTo: "ARF-0044" });
    expect(setAside.structured).toMatchObject({ ok: true, outcome: "cards_set_aside" });
    expect(setAside.structured.publications.cards).toEqual([
      { card: "ARF-0042", outcome: "set_aside", problems: [], leftOut: [], publications: ["P-1001", "P-1002"] },
      { card: "ARF-0043", outcome: "set_aside", problems: [], leftOut: [], publications: ["P-1003"] },
      { card: "ARF-0044", outcome: "not_a_card", problems: [], leftOut: [], publications: [] },
    ]);
    expect(setAside.text).toContain("Set aside ARF-0042 and ARF-0043.");
    expect(h.github.issue(42).labels.map(({ name }) => name)).toContain("set-aside");
    expect((await states(h)).map(([, , , state]) => state)).toEqual(["withdrawn", "withdrawn", "withdrawn"]);
    // Again: nothing more to label or withdraw.
    const again = await h.call({ action: "set_aside_cards", cards: ["ARF-0042"] });
    expect(again.structured.publications.cards[0]).toMatchObject({ outcome: "already_set_aside", publications: [] });
    const list = await h.call({ action: "list_findings" });
    expect(list.structured.findings).toMatchObject({ cards: [], setAsideLeftOut: 2 });
    expect(list.text).toContain("2 set-aside cards are left out; list_findings with includeSetAside lists them.");
    const all = await h.call({ action: "list_findings", includeSetAside: true });
    expect(all.structured.findings.cards.map(({ card }: { card: string }) => card)).toEqual(["ARF-0042", "ARF-0043"]);
  });

  it("labels at most 50 cards a call and finishes on the next", async () => {
    const h = harness();
    for (let index = 0; index < 52; index += 1) {
      h.github.issues.push({
        number: 300 + index, title: "Synthetic card", state: "open", labels: [{ name: "findings-card" }],
        body: `Synthetic\n<!-- askrigor-findings-card:${Buffer.from(JSON.stringify({
          fingerprint: "f".repeat(64), receipt_sha256: "e".repeat(64), saved_at: "2026-10-20T09:00:00.000Z",
        })).toString("base64url")} -->`,
      });
    }
    const first = await h.call({ action: "set_aside_cards", cardsFrom: "ARF-0300", cardsTo: "ARF-0351" });
    expect(first.structured.publications.cards.filter(({ outcome }: { outcome: string }) => outcome === "set_aside"))
      .toHaveLength(50);
    expect(first.structured.publications.cards.filter(({ outcome }: { outcome: string }) => outcome === "waiting"))
      .toHaveLength(2);
    expect(first.text).toContain("2 more cards wait: this call labels at most 50, so send the same call again");
    const second = await h.call({ action: "set_aside_cards", cardsFrom: "ARF-0300", cardsTo: "ARF-0351" });
    expect(second.structured.publications.cards.filter(({ outcome }: { outcome: string }) => outcome === "set_aside")
      .map(({ card }: { card: string }) => card)).toEqual(["ARF-0350", "ARF-0351"]);
  });

  it("requires each publishable position for the same digest, even across card numbers", async () => {
    const h = harness();
    await h.save(VELMOR_CARD);
    const [first, second] = await h.publications.inspect({ cardNumbers: [42] });
    const positions = h.publications.publishedPositions.bind(h.publications);
    h.publications.publishedPositions = async () => [
      { cardSha256: first!.cardSha256!, findingNumber: first!.findingNumber },
      { cardSha256: "e".repeat(64), findingNumber: second!.findingNumber },
    ];
    expect((await h.call({ action: "list_publications" })).structured.publications.waitingToPublish).toEqual(["ARF-0042"]);
    h.publications.publishedPositions = positions;
    expect((await h.call({ action: "list_publications" })).structured.publications.waitingToPublish).toEqual([]);
  });

  it("lists a card whose publishing at its save failed, and publish_cards publishes it", async () => {
    const h = harness();
    const publish = h.publications.publish.bind(h.publications);
    h.publications.publish = async () => { throw new Error("database unavailable"); };
    await expect(h.save(DOI_CARD)).resolves.toMatchObject({ status: "saved", card_id: "ARF-0042" });
    h.publications.publish = publish;
    const listed = await h.call({ action: "list_publications" });
    expect(listed.structured.publications.waitingToPublish).toEqual(["ARF-0042"]);
    expect(listed.text).toContain("Saved for publishing but not published (its publishing did not complete): ARF-0042. " +
      "publish_cards publishes it.");
    await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0042"] });
    expect((await h.call({ action: "list_publications" })).structured.publications).toMatchObject({
      items: [{ publication: "P-1001", card: "ARF-0042" }], waitingToPublish: [] });
  });

  it("pages the list newest first", async () => {
    const h = harness();
    for (let index = 0; index < 22; index += 1) {
      await h.save({ ...DOI_CARD, question: `${DOI_CARD.question} Variant ${index + 1}.` });
    }
    const first = await h.call({ action: "list_publications" });
    expect(first.structured.publications.items).toHaveLength(20);
    expect(first.structured.publications.items[0].publication).toBe("P-1022");
    const second = await h.call({ action: "list_publications", cursor: first.structured.publications.nextCursor });
    expect(second.structured.publications.items.map(({ publication }: { publication: string }) => publication))
      .toEqual(["P-1002", "P-1001"]);
    expect(second.structured.publications).toMatchObject({ nextCursor: null, waitingToPublish: [] });
    expect((await h.call({ action: "list_publications", cursor: "not-a-cursor" })).structured.error.code)
      .toBe("invalid_request");
  });
});

describe("forgetting a card", () => {
  it.each([
    { original: PAID, later: FREE, source: "original paid-private card with an unmarked later save" },
    { original: FREE, later: PAID, source: "paid-private later save on an ordinary card" },
    { original: PAID, later: PAID, source: "two paid-private saves" },
  ])("keeps the paid-private restriction after refiling a $source", async ({ original, later }) => {
    const h = harness();
    await h.save(DOI_CARD, original);
    h.later(1);
    expect(await h.save(DOI_CARD, later)).toMatchObject({ status: "existing_card", card_id: "ARF-0042" });
    const forgotten = await h.call({ action: "forget_card", card: "ARF-0042", confirm: true });
    expect(forgotten.structured.forget.refiled).toEqual([{ from: "ARF-0042", card: "ARF-0043" }]);
    const published = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0043"] });
    expect(published.structured.publications.cards).toMatchObject([
      { card: "ARF-0043", outcome: "not_published", problems: ["not_free_contributor"], publications: [] },
    ]);
    expect(await h.publications.inspect({ cardNumbers: [43] })).toEqual([]);
  });

  it("does not add a paid-private restriction when both saves were ordinary", async () => {
    const h = harness();
    await h.save(DOI_CARD);
    h.later(1);
    await h.save(DOI_CARD);
    await h.call({ action: "forget_card", card: "ARF-0042", confirm: true });
    const published = await h.call({ action: "publish_cards", shown_by: "owner", cards: ["ARF-0043"] });
    expect(published.structured.publications.cards).toMatchObject([{ card: "ARF-0043", outcome: "published" }]);
  });

  it("withdraws its publications that are not accepted, erasing them, and keeps the accepted one", async () => {
    await stubProviders();
    const h = harness();
    await h.save(VELMOR_CARD);
    await h.call({ action: "accept_finding", card: "ARF-0042", finding: 1, cardSha256: await cardSha256Of(h, "ARF-0042", 1) });
    const forgotten = await h.call({ action: "forget_card", card: "ARF-0042" });
    expect(forgotten.structured.forget).toMatchObject({ publicationsWithdrawn: ["P-1002"], publicationsKept: ["P-1001"] });
    expect(forgotten.text).toContain("Its publication P-1002 leaves the Atlas pages, its published fields erased.");
    expect(forgotten.text).toContain("P-1001, which you accepted, stays published, without anything that ties it to the card.");
    const rows = await h.publications.inspect({});
    expect(rows.map(({ publicationNumber, state, cardSha256, published }) =>
      [publicationNumber, state, cardSha256, published === null])).toEqual([
      ["P-1002", "withdrawn", null, true],
      ["P-1001", "accepted", null, false],
    ]);
  });
});

// This suite specifies the older release only. #861 and later carry the actual funding writer and their own tests;
// do not expect that writer to hide or refuse the fields it is designed to write.
const hasFundingWriter = existsSync(new URL("../apps/research-mcp/src/study-funding.ts", import.meta.url));
describe.skipIf(hasFundingWriter)("rollback from #861's stored funding flags", () => {
  type Captured = {
    flags: string[];
    issue: FakeIssue;
    comments: FakeComment[];
    rows: AtlasPublicationView[];
    intents: AtlasIntentView[];
    acceptOutcome: string;
  };
  // A checked-citation shape admitted by #861; deliberately not admitted by #830.
  const recordCitation = { kind: "book", identifier: "ISBN 0-8044-2957-X", issuer: "Cedar Press",
    edition_or_version: "Second edition", locator: "page 14", passage: "The reading room opened in spring.",
    claim: "The reading room opened in spring.", evidence: { passage: "unread" } };

  async function captured(): Promise<Captured[]> {
    const fixture = JSON.parse(await readFile(new URL("fixtures/funding-rollback/861.json", import.meta.url), "utf8")) as
      { producer: string; groups: Captured[] };
    expect(fixture.producer).toBe("0db7bede461d74b02d55a644645456f6f01dc830");
    expect(fixture.groups.flatMap(({ flags }) => flags)).toEqual([
      "interested_party_only", "funding_not_checked", "funding_not_reported", "independence_unconfirmed",
    ]);
    return fixture.groups;
  }

  function seed(g: Captured, h: Harness) {
    h.github.issues.push(structuredClone(g.issue));
    h.github.comments.set(42, structuredClone(g.comments));
    return new GitHubFindingsReview({ tokenProvider: { getToken: async () => "synthetic-fixture-token" },
      fetch: h.github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY });
  }

  function readRecord(body: string, kind: "card" | "occurrence") {
    const result = parseFindingsRecordBody(body, kind);
    expect(result).not.toBe("tampered");
    expect(result).toBeDefined();
    if (result === undefined || result === "tampered") throw new Error("Unusable captured record");
    return result;
  }

  it("reads all four flags in the signed cards and occurrences, keeping each through a rewrite or publication", async () => {
    for (const g of await captured()) {
      const h = harness();
      const inbox = seed(g, h);
      expect((await inbox.openCards()).map(({ number }) => number)).toContain(42);
      expect((await inbox.readCard(42)).status).toBe("found");
      for (const [kind, body] of [["card", g.issue.body], ["occurrence", g.comments[0]!.body]] as const) {
        const parsed = readRecord(body, kind);
        const flags = kind === "card" ? g.flags : [...g.flags].reverse();
        parsed.record.card.findings.forEach((finding, index) => {
          expect(finding).toHaveProperty("funding_flag", flags[index]);
          expect(publishedFindingOf(parsed.record, index + 1)).toHaveProperty("funding_flag", flags[index]);
        });
        const rewritten = { ...parsed.record, card: storedCardWithoutYouTubeFindings(parsed.record.card).card };
        expect(rewritten).toEqual(parsed.record);
        if (kind === "card") {
          await inbox.rewriteCard(42, rewritten);
          expect(readRecord(h.github.issue(42).body, kind).record).toEqual(parsed.record);
        } else {
          await inbox.rewriteLaterSave(g.comments[0]!.id, rewritten, parsed.metadata as OccurrenceMetadata);
          expect(readRecord(h.github.comments.get(42)![0]!.body, kind).record).toEqual(parsed.record);
        }
        // Keep the original receipt, replacing only a field added by the newer writer.
        const flag = /"funding_flag": "[^"]+"/u;
        expect(body).toMatch(flag);
        for (const field of ['"funding_flag": "fifth_flag"',
          '"funding_flag": "' + flags[0] + '", "unlisted_field": true',
          '"funding_flag": "' + flags[0] + '", "record_citations": ' + JSON.stringify([recordCitation])]) {
          expect(parseFindingsRecordBody(body.replace(flag, field), kind)).toBe("tampered");
        }
      }
    }
  });

  it("reads the actual published rows and accepted intent, lists and renders, corrects then erases", async () => {
    await stubProviders();
    for (const g of await captured()) {
      const h = harness();
      seed(g, h);
      const [accepted] = g.intents;
      expect(g.acceptOutcome).toBe("finding_queued");
      expect(prepareStoredAtlasIntent(accepted!).payload).toEqual(accepted!.payload);
      expect(accepted!.payload).not.toHaveProperty("content.funding_flag");
      const payload = accepted!.payload;
      if (payload?.kind !== "accept") throw new Error("Expected the captured accept intent");
      for (const unexpected of [{ unlisted_field: true }, { research: { record_citations: [recordCitation] } }]) {
        const badPayload = { ...payload, content: { ...payload.content, ...unexpected } };
        expect(() => prepareStoredAtlasIntent({ ...accepted!, payload: badPayload,
          payloadSha256: sha256(stableJson(badPayload)) })).toThrow();
      }
      const ordered = [...g.rows].sort((a, b) => a.findingNumber - b.findingNumber);
      await h.publications.publish({ cardNumber: 42, cardSha256: ordered[0]!.cardSha256!,
        publishedAt: ordered[0]!.publishedAt, revive: false,
        findings: ordered.map((row) => ({ findingNumber: row.findingNumber, state: "unreviewed", atlasNumber: null,
          heldBecause: null, published: row.published!, shownBy: "automatic_showing" })),
      });
      expect(await h.publications.inspect({})).toEqual(g.rows);
      const listed = await h.call({ action: "list_publications" });
      expect(listed.structured.publications.items.map(({ publication }: { publication: string }) => publication))
        .toEqual(["P-1002", "P-1001"]);
      const source = new InMemoryAtlasPageSource({ publications: h.publications, canonical: h.canonical, review: h.review });
      for (const row of g.rows) {
        const model = await loadAtlasFinding(source, row.publicationNumber);
        expect(model?.finding.status.kind).toBe("unreviewed");
        const page = renderAtlasFinding(model!);
        expect(page).toContain("Not checked by supervisors yet");
        for (const term of ["funding_flag", ...g.flags]) {
          expect(page).not.toContain(term);
          expect(listed.text).not.toContain(term);
          expect(JSON.stringify(listed.structured)).not.toContain(term);
        }
      }
      // Re-create the stored decision with the actual producer's unchanged intent, not a new #830 intent.
      await h.review.decide({ reviewerRole: "primary", cardNumber: 42, itemKind: "finding", itemNumber: 1,
        decision: "accepted", cardSha256: await cardSha256Of(h, "ARF-0042", 1), ownerReason: null,
        decidedAt: accepted!.createdAt, recheckedPublicNumber: null, publicationSha256: ordered[0]!.cardSha256!,
        intent: { intentId: accepted!.intentId, payload: accepted!.payload!, payloadSha256: accepted!.payloadSha256 } });
      await h.publications.decide({ cardNumber: 42, findingNumber: 1, state: "accepted",
        atlasNumber: "F-1001", decidedAt: accepted!.createdAt });
      expect((await h.promote()).result.status).toBe("promoted");

      const corrected = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 1,
        appliesTo: "Adults with Velmor syndrome and voice tremor, in trials", note: "Clarify the population." });
      expect(corrected.structured.outcome, corrected.text).toBe("finding_queued");
      expect((await h.promote()).result.status).toBe("promoted");
      expect((await h.publications.inspect({ publicationNumbers: ["P-1001"] }))[0])
        .toMatchObject({ state: "edited", published: ordered[0]!.published });
      expect(await loadAtlasFinding(source, "P-1001")).toBeDefined();
      const erased = await h.call({ action: "edit_finding", atlasNumber: "F-1001", version: 2,
        appliesTo: "Adults with Velmor syndrome in trials", note: "Generalize the population.", eraseWording: true });
      expect(erased.structured.outcome, erased.text).toBe("finding_queued");
      expect((await h.publications.inspect({ publicationNumbers: ["P-1001"] }))[0])
        .toMatchObject({ state: "edited", published: null });
      expect((await h.promote()).result.status).toBe("promoted");
      expect((await h.promote()).result.status).toBe("promoted");
      expect((await h.publications.inspect({ publicationNumbers: ["P-1002"] }))[0]!.published)
        .toEqual(ordered[1]!.published);
      expect(await loadAtlasFinding(source, "P-1001")).toBeDefined();
    }
  });

  it("keeps the existing failure boundaries for unknown publication fields and record citations", async () => {
    const [g] = await captured();
    const rows = g!.rows.map((row) => ({
      publication_number: row.publicationNumber, card_number: row.cardNumber, card_sha256: row.cardSha256,
      finding_number: row.findingNumber, state: row.state, atlas_number: row.atlasNumber,
      published_json: row.published, held_because: row.heldBecause, withdrawn_because: row.withdrawnBecause,
      owner_reason: row.ownerReason, published_at: new Date(row.publishedAt), state_changed_at: new Date(row.stateChangedAt),
      card_forgotten_at: null, texts_erased_at: null, kept: false, shown_by: "automatic_showing",
    }));
    const store = new PostgresAtlasPublicationStore({ connectionString: "postgres://review@127.0.0.1/askrigor" });
    let results: Array<{ publication_number: string; [key: string]: unknown }> = rows;
    (store as unknown as { pool: unknown }).pool = { query: async () => ({ rows: results }) };
    const source = new PostgresAtlasPageSource({ connectionString: "postgres://review@127.0.0.1/askrigor" });
    (source as unknown as { pool: unknown }).pool = { connect: async () => ({
      query: async (sql: string, args?: unknown[]) => ({ rows: sql.includes("FROM atlas_publications listed")
        ? results.filter((row) => !Array.isArray(args?.[1]) || args[1].includes(row.publication_number)) : [] }),
      release() {},
    }) };
    expect(await store.inspect({})).toEqual(g!.rows);
    expect(await source.read((reads) => reads.listPublications({ limit: 10 }))).toHaveLength(2);
    for (const unexpected of [{ funding_flag: "fifth_flag" }, { unlisted_field: true }, { record_citations: [recordCitation] }]) {
      results = [{ ...rows[0]!, published_json: { ...rows[0]!.published_json, ...unexpected } }, rows[1]!];
      await expect(store.inspect({})).rejects.toThrow();
      expect((await source.read((reads) => reads.listPublications({ limit: 10 })))
        .map(({ publicationNumber }) => publicationNumber)).toEqual([rows[1]!.publication_number]);
      expect(await loadAtlasFinding(source, rows[0]!.publication_number)).toBeUndefined();
      results = [{ ...rows[0]!, state: "accepted", atlas_number: "F-1002",
        published_json: { ...rows[0]!.published_json, ...unexpected } }, rows[1]!];
      expect((await source.read((reads) => reads.listPublications({ limit: 10 })))[0])
        .toMatchObject({ publicationNumber: rows[0]!.publication_number, state: "accepted", published: null });
    }
  });

  it("does not take the flag from caller input or a newer signed receipt when it makes a new card", async () => {
    const h = harness({ showOnPages: true });
    expect(findingsCardSchema.safeParse({ ...VELMOR_CARD,
      findings: [{ ...VELMOR_CARD.findings[0]!, funding_flag: "funding_not_checked" }] }).success).toBe(false);
    const saved = await h.save(VELMOR_CARD, FREE, { bases: ["full_text_audit", "full_text_audit"],
      ff: ["1:funding_not_checked", "2:funding_not_reported"] });
    expect(saved.status).toBe("saved");
    expect(h.github.issue(42).body).not.toContain('"funding_flag"');
    const rows = await h.publications.inspect({});
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => !Object.hasOwn(row.published!, "funding_flag"))).toBe(true);
  });
});

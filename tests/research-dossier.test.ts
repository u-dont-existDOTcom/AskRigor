import { createHash } from "node:crypto";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  InMemoryAtlasCanonicalStore,
  InMemoryAtlasPageSource,
  InMemoryAtlasPersonClaims,
  InMemoryAtlasPublicationStore,
  InMemoryAtlasReviewStore,
  InMemoryResearchContributorAccessStore,
  InMemoryResearchDossierPublications,
  InMemoryResearchDossierStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
  deterministicUuid,
  sha256,
  type ResearchDossierStore,
} from "@askrigor/evidence-repository";

import { AtlasCardPublisher } from "../apps/research-mcp/src/atlas/publication.js";
import { loadAtlasFinding } from "../apps/research-mcp/src/atlas/page-data.js";
import { personBundleOf, personDigestOf, parsePersonReply } from "../apps/research-mcp/src/atlas/person-claims.js";
import { ruleReply } from "./helpers/atlas-person-fixtures.js";
import { AtlasReview } from "../apps/research-mcp/src/findings/atlas-review.js";
import * as dossierModule from "../apps/research-mcp/src/findings/dossier.js";
import {
  RESEARCH_DOSSIER_SHAPE,
  RESEARCH_DOSSIER_REQUEST,
  automaticDossierRequest,
  checkResearchDossier,
  researchDossierDigest,
  researchDossierFromCall,
  researchDossierInputSchema,
  researchDossierKey,
  researchDossierLine,
  saveResearchDossier,
  type ResearchDossierSaveRequest,
} from "../apps/research-mcp/src/findings/dossier.js";
import { publicDossierOf, publicSizeProblems, readPublicDossier } from "../apps/research-mcp/src/findings/dossier-publication.js";
import { GitHubFindingsReview } from "../apps/research-mcp/src/findings/github-findings-review.js";
import { GitHubFindingsQueue } from "../apps/research-mcp/src/findings/github-findings.js";
import { DEFAULT_FINDINGS_REPOSITORY } from "../apps/research-mcp/src/findings/runtime.js";
import { FindingsSaveService, findingsThreadKey } from "../apps/research-mcp/src/findings/service.js";
import { findingsCardDigest, findingsCardSchema } from "../apps/research-mcp/src/findings/card.js";
import { forumThreadDigest, forumPageDigest } from "../apps/research-mcp/src/forum-thread-links.js";
import { AtlasSourceCheckCache } from "../apps/research-mcp/src/findings/source-checks.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import {
  createResearchContributionReviewHandler,
  researchContributionReviewOutputSchema,
} from "../apps/research-mcp/src/research-contribution-review-tool.js";
import {
  FINAL_CHECK_BLOCKING_RULES,
  finalizeResearchInputSchema,
  plainAnswerClaimDigest,
} from "../apps/research-mcp/src/research-finalization-gate.js";
import {
  discoveryQueryDigest,
  issueResearchReceipt,
  plainAnswerAccountBinding,
  researchTargetDigest,
  verifyResearchReceipt,
} from "../apps/research-mcp/src/research-receipts.js";
import { VELMOR_CARD } from "./helpers/atlas-scenario.js";
import { communitySkipCaveat } from "./helpers/community-skip.js";
import { FakeGitHub } from "./helpers/fake-github-findings.js";
import { CARD } from "./helpers/findings-fixtures.js";
import { withSourceReading } from "./helpers/source-reading.js";

// AskRigor#477 stage 1 (owner answer 329a, 16 Nov 2026): a free contributor's research dossier, saved privately for
// the owner's review. Every study, form and figure here is invented; the identifiers are synthetic.

const SECRET = "research-dossier-test-secret-0123456789abcdef";
const NOW = new Date("2026-11-16T15:00:00.000Z");
const TARGET = "Inositol forms for mood, hormones and metabolic outcomes";
const TARGET_DIGEST = researchTargetDigest(TARGET);
const ANSWER = "The checked answer the person saw.";
const ANSWER_DIGEST = createHash("sha256").update(ANSWER, "utf8").digest("hex");
const ACCOUNT = "a".repeat(64);

const receipt = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Record<string, string | number | string[]>) =>
  issueResearchReceipt(kind, claims, { secret: SECRET, now: () => NOW });
const finalization = (claims: Record<string, string | number | string[]> = {}) =>
  receipt("finalization", { status: "ready", target: TARGET_DIGEST, answer: ANSWER_DIGEST, ...claims });

const RECEIPTS = [
  receipt("pubmed_record", { pmid: "11111111", doi: "10.1000/myo.trial", abs: "1" }),
  receipt("study_audit", { id: "PMC2222222", doi: "10.1000/dci.pilot", pmid: "22222222", status: "validated" }),
  receipt("pubmed_record", { pmid: "33333333", abs: "1" }),
  receipt("pubmed_record", { pmid: "44444444", abs: "1" }),
  receipt("pubmed_record", { pmid: "55555555", abs: "1" }),
  receipt("literature_search", {
    src: "pubmed", q: discoveryQueryDigest(["inositol randomized trial"]), ret: 20, n: 140,
    ids: ["11111111", "33333333", "55555555", "66666666"],
  }),
  receipt("literature_search", {
    src: "europepmc", q: discoveryQueryDigest(["d-chiro-inositol testosterone"]), ret: 5, n: 5, ids: ["PMC2222222"],
  }),
];

/**
 * The issue's complex topic: one unusual research lead (D-chiro-inositol and testosterone), four known studies, two
 * harms (scyllo-inositol infections, IP6 and minerals) and one negative trial, across four forms kept apart.
 */
function complexDossier(): Record<string, any> {
  return {
    scope: "public",
    value: {
      saves_work: "substantial",
      quick_answer: "Inositol may help some metabolic measures; ask a doctor.",
      adds: ["f1", "f3"],
      reason: "It compares four forms, their trials, two harms and a negative trial that one answer leaves out.",
    },
    question: "What do the different forms of inositol do, and what are their risks?",
    topic: { key: "inositol", name: "Inositol", other_names: ["IP6", "phytic acid"] },
    forms: ["myo-inositol", "D-chiro-inositol", "scyllo-inositol", "IP6"],
    searches: [
      { id: "q1", database: "pubmed", query: "inositol randomized trial" },
      { id: "q2", database: "europepmc", query: "d-chiro-inositol testosterone" },
    ],
    studies: [
      { id: "s1", identifiers: ["PMID 11111111"], kind: "human_trial", form: "myo-inositol", dose: "2 g a day",
        population: "Adults with a metabolic syndrome", comparator: "placebo", decision: "used" },
      { id: "s2", identifiers: ["10.1000/dci.pilot"], kind: "human_trial", form: "D-chiro-inositol",
        population: "Ten healthy men", design: "Uncontrolled pilot", decision: "used" },
      { id: "s3", identifiers: ["33333333"], kind: "human_trial", form: "scyllo-inositol", population: "Adults with a memory disorder",
        comparator: "placebo", decision: "used" },
      { id: "s4", identifiers: ["44444444"], kind: "human_trial", form: "IP6", population: "Adults eating a high-phytate diet",
        decision: "used" },
      { id: "s5", identifiers: ["55555555"], kind: "human_trial", form: "myo-inositol", population: "Adults with low mood",
        comparator: "placebo", decision: "used" },
      { id: "s6", identifiers: ["66666666"], kind: "animal", decision: "set_aside",
        decision_reason: "Found in the search and not read; an animal study." },
    ],
    results: [
      { id: "r1", study: "s1", outcome: "Fasting insulin improved", comparator: "placebo", follow_up: "12 weeks",
        direction: "benefit", certainty: "moderate", provenance: "reported",
        figure: { kind: "counts", option_events: 30, option_total: 50, comparator_events: 20, comparator_total: 50, nnt: 5 } },
      { id: "r2", study: "s2", outcome: "Testosterone rose", follow_up: "1 month", direction: "mixed", certainty: "low",
        provenance: "calculated", calculation: { operation: "percent_change", from: [6.17, 5] },
        figure: { kind: "value", value: 23.4, unit: "%", measure: "Mean change from baseline" } },
      { id: "r3", study: "s3", outcome: "Serious infections", comparator: "placebo", follow_up: "78 weeks",
        direction: "harm", certainty: "moderate", provenance: "reported",
        figure: { kind: "counts", option_events: 10, option_total: 100, comparator_events: 2, comparator_total: 100, nnh: 13 } },
      { id: "r4", study: "s4", outcome: "Iron absorption fell", direction: "harm", certainty: "low", provenance: "from_table",
        figure: { kind: "value", value: 18, unit: "%", measure: "Fall in iron absorption" } },
      { id: "r5", study: "s5", outcome: "Low mood improved", comparator: "placebo", follow_up: "6 weeks",
        direction: "no_difference", certainty: "low", provenance: "reported",
        figure: { kind: "counts", option_events: 12, option_total: 40, comparator_events: 12, comparator_total: 40 } },
    ],
    findings: [
      { id: "f1", claim: "In one uncontrolled pilot of ten men, D-chiro-inositol raised testosterone by about a quarter.",
        certainty: "low", kind: "overlooked_option", applies_to: "Healthy men", form: "D-chiro-inositol", rests_on: ["r2"],
        what_would_change_it: "A controlled trial", importance: "decision_changing" },
      { id: "f2", claim: "Myo-inositol 2 g a day improved fasting insulin against placebo over 12 weeks.",
        certainty: "moderate", kind: "helps", applies_to: "Adults with a metabolic syndrome", form: "myo-inositol",
        rests_on: ["r1"], what_would_change_it: "Larger trials with clinical outcomes", importance: "important" },
      { id: "f3", claim: "High-dose scyllo-inositol came with more serious infections than placebo.",
        certainty: "moderate", kind: "harms", applies_to: "Adults with a memory disorder", form: "scyllo-inositol",
        rests_on: ["r3"], what_would_change_it: "A trial at lower doses", importance: "decision_changing" },
      { id: "f4", claim: "IP6 lowered iron absorption in a high-phytate diet.", certainty: "low", kind: "harms",
        applies_to: "Adults eating a high-phytate diet", form: "IP6", rests_on: ["r4"],
        what_would_change_it: "Studies of supplements apart from diet", importance: "important" },
      { id: "f5", claim: "Myo-inositol did not improve low mood more than placebo in one six-week trial.",
        certainty: "low", kind: "no_difference", applies_to: "Adults with low mood", form: "myo-inositol",
        rests_on: ["r5"], what_would_change_it: "A larger trial", importance: "important" },
      { id: "f6", claim: "Whether scyllo-inositol helps mood is not known: the search found no trial of it.",
        certainty: "low", kind: "not_known", applies_to: "Adults with low mood", form: "scyllo-inositol",
        rests_on: ["q1"], what_would_change_it: "Any trial of it for mood", importance: "context" },
    ],
    coverage: {
      benefits: { status: "entries" },
      harms: { status: "entries" },
      null_results: { status: "entries" },
      conflicts: { status: "not_researched", reason: "No two studies measured the same outcome the same way." },
      mainstream_options: { status: "entries" },
      people_reports: { status: "none_found", search: "q1" },
    },
    open_trails: ["Controlled trials of D-chiro-inositol in men"],
  };
}

let versionSequence = 0;
function request(overrides: Partial<ResearchDossierSaveRequest> = {}): ResearchDossierSaveRequest {
  return {
    dossier: { given: true, value: complexDossier() },
    account: { mode: "FREE_CONTRIBUTOR", accountKey: ACCOUNT, findingsSave: true, noticeVersion: RESEARCH_USE_NOTICE_VERSION },
    callSavingOff: false,
    finalizationReceipt: finalization(),
    shortLookup: false,
    validatedSources: 5,
    receipts: RECEIPTS,
    atlasReuse: [],
    cardId: "ARF-0042",
    secret: SECRET,
    versions: { askrigor: "0.1.0", build: "0123abc", hrp: "20.6.42", universal: "20.5.46" },
    now: () => NOW,
    newVersionId: () => deterministicUuid(`research-dossier-test:${versionSequence++}`),
    ...overrides,
  };
}

const withDossier = (change: (dossier: Record<string, any>) => void) => {
  const dossier = complexDossier();
  change(dossier);
  return request({ dossier: { given: true, value: dossier } });
};

describe("a research dossier's record and its checks", () => {
  it("saves the complex topic whole, privately, and reads back exactly the version it wrote", async () => {
    const store = new InMemoryResearchDossierStore();
    const outcome = await saveResearchDossier(store, request());
    expect(outcome).toEqual({ disposition: {
      status: "saved", dossier_id: "ARD-0001", version: 1, visibility: "private_review",
      digest: expect.stringMatching(/^[a-f0-9]{16}$/u),
    } });
    const [version] = store.snapshot();
    expect(version).toMatchObject({ dossierNumber: "ARD-0001", versionNumber: 1, erased: false, events: ["submitted"],
      cardNumber: 42 });
    const read = await store.readVersion(ACCOUNT, version!.versionId);
    expect(researchDossierDigest(read!.payload)).toBe(read!.payloadSha256);
    expect(read!.payloadSha256!.slice(0, 16)).toBe(outcome!.disposition.digest);
    const payload = read!.payload as Record<string, any>;
    // The server's part: how each study was read, from this call's receipts; a PubMed record's aliases join a study.
    expect(payload.studies.map(({ id, read: depth }: { id: string; read: string }) => [id, depth])).toEqual([
      ["s1", "abstract"], ["s2", "full_text_audited"], ["s3", "abstract"], ["s4", "abstract"], ["s5", "abstract"],
      ["s6", "found_in_search"]]);
    expect(payload.studies[1].identifiers).toEqual([{ scheme: "doi", value: "10.1000/dci.pilot" },
      { scheme: "pmcid", value: "PMC2222222" }, { scheme: "pmid", value: "22222222" }]);
    expect(payload.searches.map(({ records_found }: { records_found: number }) => records_found)).toEqual([140, 5]);
    expect(payload.value).toMatchObject({ saves_work: "substantial", judged_by: "researching_ai" });
    expect(payload.stamp).toMatchObject({ card_number: 42, finalized_at: NOW.toISOString(), receipts_checked: 7,
      not_checked: ["papers_support_claims", "figures_match_papers", "value_judgement"] });
    // The stored dossier holds none of the answer, the person's words or anything outside the twelve parts.
    expect(Object.keys(payload).sort()).toEqual(["coverage", "findings", "forms", "open_trails", "question", "results",
      "schema", "searches", "stamp", "studies", "topic", "value"]);
    expect(JSON.stringify(payload)).not.toContain(ANSWER);
    expect(researchDossierLine(outcome!.disposition)).toBe("Research dossier ARD-0001 was saved privately for " +
      "AskRigor's owner to review (version 1); it is not public.");
  });

  it("reads back declared material findings privately and refuses a mismatched study receipt", async () => {
    const submitted = complexDossier();
    const store = new InMemoryResearchDossierStore();
    const accepted = await saveResearchDossier(store, request({ dossier: { given: true, value: submitted } }));
    expect(accepted?.disposition).toMatchObject({ status: "saved", visibility: "private_review" });
    expect(accepted?.disposition).not.toHaveProperty("publication");
    const [version] = store.snapshot();
    const readback = await store.readVersion(ACCOUNT, version!.versionId);
    expect(readback?.payload?.findings).toEqual(submitted.findings);
    expect(accepted?.disposition.digest).toBe(researchDossierDigest(readback!.payload).slice(0, 16));

    const refused = new InMemoryResearchDossierStore();
    const wrongPaper = receipt("study_audit", { id: "PMC7777777", doi: "10.1000/unrelated", status: "validated" });
    const mismatch = await saveResearchDossier(refused, request({
      dossier: { given: true, value: submitted }, receipts: [RECEIPTS[0]!, wrongPaper, ...RECEIPTS.slice(2)],
    }));
    expect(mismatch?.disposition).toMatchObject({ status: "insufficient", reason: "checks_failed",
      problems: expect.arrayContaining([{ path: "results[1].study", rule: "result_study_not_read" },
        { path: "findings[0]", rule: "finding_without_backing" }]) });
    expect(mismatch?.disposition).not.toHaveProperty("digest");
    expect(mismatch?.disposition).not.toHaveProperty("publication");
    expect(refused.snapshot()).toEqual([]);
  });

  it("reports whether a replayed dossier save is public with the receipt's certainty", async () => {
    const store = new InMemoryResearchDossierStore();
    await saveResearchDossier(store, request());
    const replay = (await saveResearchDossier(store, request()))!.disposition;
    expect(replay.status).toBe("duplicate");
    expect(researchDossierLine(replay)).toContain("it is not public.");
    const reviewerLine = researchDossierLine(replay, "reviewer");
    expect(reviewerLine).toContain("privately");
    expect(reviewerLine).toContain("it is not public.");
    expect(reviewerLine).not.toContain("owner to review");
    expect(researchDossierLine({
      ...replay, publication: { status: "not_published", reason: "not_publishable" },
    })).toContain("it is not public.");
    expect(researchDossierLine({
      ...replay, publication: { status: "unconfirmed", reason: "write_not_confirmed" },
    })).toContain("Public visibility of this version was not confirmed.");
  });

  it("keeps the saved dossier and unconfirmed publication distinct after an interrupted public write", () => {
    const line = researchDossierLine({
      status: "saved", dossier_id: "ARD-0001", version: 2, visibility: "private_review", digest: "a".repeat(16),
      publication: { status: "unconfirmed", reason: "write_not_confirmed" },
    });

    expect(line).toContain("saved privately");
    expect(line).toContain("Public visibility of this version was not confirmed.");
  });

  it("says not_sent when research that did work a quick answer cannot do sends none, and nothing after a short lookup", async () => {
    const store = new InMemoryResearchDossierStore();
    const missing = await saveResearchDossier(store, request({ dossier: { given: false } }));
    expect(missing?.disposition).toEqual({ status: "not_sent" });
    expect(missing?.note).toContain(RESEARCH_DOSSIER_SHAPE);
    expect(researchDossierLine(missing!.disposition)).toBe("No research dossier was saved: none was sent.");
    expect(await saveResearchDossier(store, request({ dossier: { given: false }, shortLookup: true }))).toBeUndefined();
    expect(await saveResearchDossier(store, request({ dossier: { given: false }, validatedSources: 0 }))).toBeUndefined();
    expect(store.snapshot()).toEqual([]);
  });

  it("flags a declared decision-changing finding with no card place without changing the save gate", async () => {
    const dossier = complexDossier();
    // Declare two independently material outcomes; the card covers only the second.
    for (const finding of dossier.findings) finding.importance = "context";
    dossier.findings[0].importance = "decision_changing";
    dossier.findings[0].card_finding = "none";
    dossier.findings[1].importance = "decision_changing";
    dossier.findings[1].card_finding = 1;
    const store = new InMemoryResearchDossierStore();
    const omitted = await saveResearchDossier(store, request({ cardFindings: 1, dossier: { given: true, value: dossier } }));
    expect(omitted?.disposition?.status).toBe("saved");
    expect(omitted?.note).toContain("Card coverage not established");
    expect(omitted?.note).toContain("findings[0].card_finding");
    expect(omitted?.note).not.toContain("findings[1].card_finding");
    expect(omitted?.note).not.toContain(dossier.findings[0].claim);
    expect(omitted?.note).toContain("Declared not on the saved card: findings[0].card_finding");
    expect(omitted?.note).toContain("This note reports the declarations; it does not change the checked answer or saved card, or authorize another check.");
    expect(omitted?.note).not.toContain("record what is not represented");
    const read = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
    expect(read?.payload?.findings).toHaveLength(dossier.findings.length);

    // Missing declaration is not proof of an omitted conclusion, but cannot establish coverage.
    delete dossier.findings[0].card_finding;
    const missing = await saveResearchDossier(store, request({ cardFindings: 1, dossier: { given: true, value: dossier } }));
    expect(missing?.note).toContain("No card place declared, so coverage is unknown: findings[0].card_finding");
    expect(missing?.note).not.toContain("Declared not on the saved card:");

    // A validated declared mapping is not a meaning judgment. No additional note merely for the mappings.
    dossier.findings[0].card_finding = 2;
    const mapped = await saveResearchDossier(store, request({ cardFindings: 2, dossier: { given: true, value: dossier } }));
    expect(mapped?.disposition?.status).toBe("saved");
    expect(mapped?.note).toBeUndefined();

    // A dossier may appropriately exist without a card; there is no card coverage promise to review.
    delete dossier.findings[0].card_finding;
    delete dossier.findings[1].card_finding;
    const noCard = await saveResearchDossier(store, request({ cardId: undefined, dossier: { given: true, value: dossier } }));
    expect(noCard?.disposition?.status).toBe("saved");
    expect(noCard?.note).toBeUndefined();
  });

  it("saves an otherwise valid dossier with an unresolvable declared card place, with or without a card", async () => {
    const dossier = complexDossier();
    dossier.findings[0].card_finding = 2;
    for (const options of [
      { cardFindings: 1 },
      { cardId: undefined, cardFindings: 0 },
      { cardId: undefined, cardFindings: undefined },
    ]) {
      const store = new InMemoryResearchDossierStore();
      const saved = await saveResearchDossier(store, request({ ...options, dossier: { given: true, value: dossier } }));
      expect(saved?.disposition).toMatchObject({ status: "saved" });
      expect(saved?.note).toContain("Card place did not resolve");
      expect(saved?.note).toContain("findings[0].card_finding");
      expect(saved?.note).not.toContain(dossier.findings[0].claim);
      const read = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
      expect(read?.payload?.findings).toHaveLength(dossier.findings.length);
    }
  });

  it("tells the AI to keep primary and secondary decision-changing findings and to declare their card places", async () => {
    const missing = await saveResearchDossier(new InMemoryResearchDossierStore(), request({ dossier: { given: false } }));
    expect(missing?.note).toContain("declare it for each decision-changing finding when also sending a card");
    expect(missing?.note).toContain("keep the primary result as well as distinct secondary results, including uncertain " +
      "adverse or unintended effects");
    expect(missing?.note).toContain("The limited card is not the whole dossier.");
  });

  it("refuses on value, scope, consent and an unpassed check, storing nothing", async () => {
    const store = new InMemoryResearchDossierStore();
    const some = await saveResearchDossier(store, request({ dossier: { given: true,
      value: { scope: "public", value: { saves_work: "some", reason: "Little beyond one answer." } } } }));
    expect(some?.disposition).toMatchObject({ status: "insufficient", reason: "value_not_substantial" });
    expect(researchDossierLine(some!.disposition)).toBe(
      "No research dossier was saved: this research was judged not to save a reader substantial work.");
    const personal = await saveResearchDossier(store, request({ dossier: { given: true,
      value: { ...complexDossier(), scope: "personal_only" } } }));
    expect(personal?.disposition).toEqual({ status: "private", reason: "personal_only" });
    const account = request().account!;
    for (const [overrides, reason] of [
      [{ account: { ...account, mode: "PAID_PRIVATE" as const, noticeVersion: null } }, "paid_private"],
      [{ account: { ...account, findingsSave: false } }, "saving_off"],
      [{ callSavingOff: true }, "call_saving_off"],
      [{ finalizationReceipt: finalization({ fs: "off" }) }, "call_saving_off"],
      [{ account: { ...account, noticeVersion: "free-contributor-v5-2026-11-05" } }, "notice_not_current"],
    ] as const) {
      expect((await saveResearchDossier(store, request(overrides)))?.disposition).toEqual({ status: "consent_blocked", reason });
    }
    expect((await saveResearchDossier(store, request({ account: undefined })))?.disposition)
      .toEqual({ status: "private", reason: "no_research_account" });
    expect((await saveResearchDossier(store, request({ finalizationReceipt: undefined })))?.disposition)
      .toEqual({ status: "insufficient", reason: "final_check_not_passed" });
    // A receipt signed with another secret is no passing check.
    const forged = issueResearchReceipt("finalization", { status: "ready", target: TARGET_DIGEST, answer: ANSWER_DIGEST },
      { secret: "another-secret-0123456789-0123456789-xyz", now: () => NOW });
    expect((await saveResearchDossier(store, request({ finalizationReceipt: forged })))?.disposition)
      .toEqual({ status: "insufficient", reason: "final_check_not_passed" });
    // Nothing is said of a dossier that never came, on consent grounds.
    expect(await saveResearchDossier(store, request({ dossier: { given: false }, callSavingOff: true }))).toBeUndefined();
    expect(store.snapshot()).toEqual([]);
  });

  it("checks receipt binding, searches, arithmetic, references, forms and coverage, naming paths and rules, never values", () => {
    const check = (change: (dossier: Record<string, any>) => void, receipts = RECEIPTS) => {
      const dossier = complexDossier();
      change(dossier);
      return checkResearchDossier(researchDossierInputSchema.parse(dossier), {
        receipts: receipts.map((token) => {
          const [, kind, encoded] = token.split("~");
          return { kind: kind!, claims: Object.fromEntries(encoded!.split(",").map((pair) => {
            const [key, value] = pair.split("=");
            const decoded = decodeURIComponent(value!);
            return [key!, key === "ids" ? decoded.split("+").map(decodeURIComponent) : decoded];
          })) };
        }),
        atlasSources: new Set(),
      }).problems;
    };
    expect(check(() => undefined)).toEqual([]);
    // A result and a conclusion resting on a study no receipt read here.
    expect(check((dossier) => { dossier.studies[0].identifiers = ["PMID 99999999"]; })).toEqual([
      { path: "results[0].study", rule: "result_study_not_read" },
      { path: "findings[1]", rule: "finding_without_backing" },
    ]);
    // A search this call did not run as declared.
    // (The coverage entry that names it is refused with it: the whole dossier is.)
    expect(check((dossier) => { dossier.searches[0].query = "inositol trial"; })).toEqual([
      { path: "searches[0]", rule: "search_not_in_receipts" },
      { path: "findings[5]", rule: "finding_without_backing" },
    ]);
    // Counts beyond a total, a number needed to treat that the counts don't give, and a calculation that doesn't add up.
    expect(check((dossier) => {
      dossier.results[0].figure.option_events = 51;
      dossier.results[2].figure.nnh = 12;
      dossier.results[1].calculation.from = [6.2, 5];
    })).toEqual([
      { path: "results[0].figure.option_events", rule: "counts_exceed_total" },
      { path: "results[0].figure.nnt", rule: "nnt_mismatch" },
      { path: "results[1].calculation", rule: "calculation_mismatch" },
      { path: "results[2].figure.nnh", rule: "nnh_mismatch" },
    ]);
    expect(check((dossier) => { dossier.results[4].figure.nnt = 3; })).toEqual([
      { path: "results[4].figure.nnt", rule: "no_difference_no_nnt" }]);
    expect(check((dossier) => { delete dossier.results[3].provenance; delete dossier.results[1].calculation; })).toEqual([
      { path: "results[1].calculation", rule: "calculation_missing" },
      { path: "results[3].provenance", rule: "provenance_missing" },
    ]);
    // Forms stay apart: a myo-inositol conclusion may not rest on a D-chiro-inositol result, and every form is listed.
    expect(check((dossier) => { dossier.findings[1].rests_on = ["r1", "r2"]; dossier.studies[3].form = "phytate"; })).toEqual([
      { path: "studies[3].form", rule: "form_not_listed" },
      { path: "findings[1].rests_on[1]", rule: "form_mismatch" },
      // The IP6 conclusion now rests on a study whose form reads otherwise.
      { path: "findings[3].rests_on[0]", rule: "form_mismatch" },
    ]);
    // References, ids, a set-aside study's reason and the coverage's own rules.
    expect(check((dossier) => {
      dossier.findings[0].rests_on = ["r9"];
      dossier.value.adds = ["f9"];
      dossier.results[0].id = "s1";
      delete dossier.studies[5].decision_reason;
      dossier.coverage.conflicts = { status: "not_researched" };
      dossier.coverage.people_reports = { status: "entries" };
    })).toEqual([
      { path: "results[0].id", rule: "duplicate_id" },
      { path: "studies[5].decision_reason", rule: "set_aside_reason_missing" },
      { path: "findings[0].rests_on[0]", rule: "unknown_reference" },
      { path: "findings[0]", rule: "finding_without_backing" },
      { path: "findings[1].rests_on[0]", rule: "unknown_reference" },
      { path: "findings[1]", rule: "finding_without_backing" },
      { path: "coverage.conflicts.reason", rule: "coverage_reason_missing" },
      { path: "coverage.people_reports", rule: "coverage_community_missing" },
      { path: "value.adds[0]", rule: "unknown_reference" },
    ]);
    // The dossier's privacy screen (the findings card's first), and no YouTube address.
    expect(check((dossier) => {
      dossier.findings[0].applies_to = "I was diagnosed with diabetes last year";
      dossier.open_trails = ["https://www.youtube.com/watch?v=dQw4w9WgXcQ"];
    })).toEqual([
      { path: "findings[0].applies_to", rule: "personal_narrative" },
      { path: "open_trails[0]", rule: "youtube_reference" },
    ]);
  });

  it("stores nothing of a long uncited dossier, or of one whose harm fails, and lists every problem", async () => {
    const store = new InMemoryResearchDossierStore();
    const uncited = complexDossier();
    uncited.studies = Array.from({ length: 30 }, (_, index) => ({ id: `u${index}`, identifiers: [`PMID ${90000000 + index}`],
      kind: "human_trial", decision: "used" }));
    uncited.results = uncited.studies.map(({ id }: { id: string }, index: number) => ({ id: `ur${index}`, study: id,
      outcome: "An outcome it reports at length", direction: "benefit", certainty: "high" }));
    uncited.findings = uncited.results.map(({ id }: { id: string }, index: number) => ({ id: `uf${index}`,
      claim: "A long claim with nothing behind it ".repeat(10).trim(), certainty: "high", kind: "helps",
      applies_to: "Everyone", rests_on: [id], what_would_change_it: "Nothing", importance: "decision_changing" }));
    uncited.value.adds = [];
    uncited.coverage.people_reports = { status: "not_researched", reason: "None looked for." };
    uncited.searches = [];
    const refused = await saveResearchDossier(store, request({ dossier: { given: true, value: uncited } }));
    expect(refused?.disposition.status).toBe("insufficient");
    expect(refused?.disposition.problems?.length).toBe(50);
    expect(refused?.disposition.problems?.[0]).toEqual({ path: "results[0].study", rule: "result_study_not_read" });
    expect(refused?.note).toContain("nothing of it was stored");
    // One harm resting on a study not read here stops the whole save: no one-sided record with its benefits only.
    const harm = await saveResearchDossier(store, withDossier((dossier) => { dossier.studies[2].identifiers = ["77777777"]; }));
    expect(harm?.disposition).toMatchObject({ status: "insufficient", problems: [
      { path: "results[2].study", rule: "result_study_not_read" }, { path: "findings[2]", rule: "finding_without_backing" }] });
    // A shape that doesn't parse names paths only.
    const shape = await saveResearchDossier(store, withDossier((dossier) => { dossier.findings[0].kind = "miracle"; }));
    expect(shape?.disposition).toMatchObject({ status: "insufficient", problems: [{ path: "findings[0].kind", rule: "shape" }] });
    expect(JSON.stringify(shape)).not.toContain("miracle");
    expect(store.snapshot()).toEqual([]);
  });

  it("replays a retry as its original version, appends new content, and never forks under concurrent saves", async () => {
    const store = new InMemoryResearchDossierStore();
    const first = await saveResearchDossier(store, request());
    expect(first?.disposition).toMatchObject({ status: "saved", dossier_id: "ARD-0001", version: 1 });
    // The same request again: its version, nothing written.
    expect((await saveResearchDossier(store, request()))?.disposition)
      .toMatchObject({ status: "duplicate", dossier_id: "ARD-0001", version: 1 });
    // New content for the same question appends version 2; the first request, retried late, still returns version 1.
    const second = await saveResearchDossier(store, withDossier((dossier) => { dossier.open_trails = ["Another trail"]; }));
    expect(second?.disposition).toMatchObject({ status: "saved", dossier_id: "ARD-0001", version: 2 });
    expect((await saveResearchDossier(store, request()))?.disposition)
      .toMatchObject({ status: "duplicate", dossier_id: "ARD-0001", version: 1 });
    // Another question on the same research target is its own dossier.
    const other = await saveResearchDossier(store, withDossier((dossier) => { dossier.question = "Is IP6 safe?"; }));
    expect(other?.disposition).toMatchObject({ status: "saved", dossier_id: "ARD-0002", version: 1 });
    // Two saves of one question at once: versions 3 and 4 of ARD-0001, one written alongside the other.
    const [left, right] = await Promise.all([
      saveResearchDossier(store, withDossier((dossier) => { dossier.open_trails = ["Left"]; })),
      saveResearchDossier(store, withDossier((dossier) => { dossier.open_trails = ["Right"]; })),
    ]);
    expect([left?.disposition.version, right?.disposition.version].sort()).toEqual([3, 4]);
    const versions = store.snapshot().filter(({ dossierNumber }) => dossierNumber === "ARD-0001");
    expect(versions.map(({ versionNumber }) => versionNumber)).toEqual([1, 2, 3, 4]);
    expect(versions.filter(({ writtenAlongside }) => writtenAlongside)).toHaveLength(1);
  });

  it("confirms only a version read back with its digest, and keeps the account's own versions to it", async () => {
    const inner = new InMemoryResearchDossierStore();
    const tampered: ResearchDossierStore = {
      privacyHistory: (input) => inner.privacyHistory(input),
      latestVersion: (account, key) => inner.latestVersion(account, key),
      append: (input) => inner.append(input),
      readVersion: async (account, id) => {
        const read = await inner.readVersion(account, id);
        return read === null ? null : { ...read, payload: { ...read.payload, question: "Changed in storage" } };
      },
    };
    expect((await saveResearchDossier(tampered, request()))?.disposition)
      .toEqual({ status: "unconfirmed", reason: "readback_mismatch" });
    const [version] = inner.snapshot();
    expect(await inner.readVersion("b".repeat(64), version!.versionId)).toBeNull();
    const refusing = new InMemoryResearchDossierStore({ eligible: () => false });
    await expect(refusing.privacyHistory({ accountKey: "a".repeat(64), threadKey: "b".repeat(64),
      runKey: "c".repeat(64), at: new Date(), marks: [{ rule: "personal_relation", path: "studies[0].design" }] }))
      .rejects.toThrow("RESEARCH_DOSSIER_ACCOUNT_REFUSED");
    expect((await saveResearchDossier(refusing, request()))?.disposition)
      .toEqual({ status: "consent_blocked", reason: "account_not_eligible" });
    // A store that fails before anything is written leaves nothing behind: unavailable, said in the answer.
    const failing: ResearchDossierStore = { ...tampered, latestVersion: async () => { throw new Error("down"); } };
    expect((await saveResearchDossier(failing, request()))?.disposition)
      .toEqual({ status: "unavailable", reason: "store_unavailable" });
  });

  it("withdraws pending versions on revocation and erases only the forgotten thread's dossiers, leaving no content", async () => {
    const store = new InMemoryResearchDossierStore();
    await saveResearchDossier(store, request());
    await saveResearchDossier(store, withDossier((dossier) => { dossier.open_trails = ["Second"]; }));
    const otherAccount = "c".repeat(64);
    await saveResearchDossier(store, request({ account: { ...request().account!, accountKey: otherAccount } }));
    expect(store.revoke(ACCOUNT, NOW)).toBe(2);
    expect(store.revoke(ACCOUNT, NOW)).toBe(0);
    // forget_card names the forgotten save's research thread: that dossier goes, every version of it, and another
    // account's dossier that recorded the same card number stays whole (Codex's review, finding 1).
    const thread = findingsThreadKey(SECRET, ACCOUNT, TARGET_DIGEST);
    expect(await store.eraseThread({ threadKey: thread, at: NOW })).toBe(2);
    expect(store.snapshot().map(({ dossierNumber, erased, events, identifiers }) => [dossierNumber, erased, events.at(-1), identifiers]))
      .toEqual([["ARD-0001", true, "erased", 0], ["ARD-0001", true, "erased", 0],
        ["ARD-0002", false, "submitted", expect.any(Number)]]);
    expect(store.snapshot().map(({ cardNumber }) => cardNumber)).toEqual([null, null, 42]);
    expect((await store.readVersion(otherAccount, store.snapshot()[2]!.versionId))?.payload).not.toBeNull();
    expect(await store.eraseThread({ threadKey: thread, at: NOW })).toBe(0);
    await expect(store.eraseThread({ threadKey: "not a thread", at: NOW })).rejects.toThrow("RESEARCH_DOSSIER_ERASE_INPUT_INVALID");
  });

  it("reads the dossier from later_inputs or the top level, and keys it by account, target and question", () => {
    expect(researchDossierFromCall({ later_inputs: { research_dossier: { a: 1 } } })).toEqual({ given: true, value: { a: 1 } });
    expect(researchDossierFromCall({ research_dossier: { b: 2 } })).toEqual({ given: true, value: { b: 2 } });
    expect(researchDossierFromCall({ later_inputs: {} })).toEqual({ given: false });
    const key = researchDossierKey(SECRET, ACCOUNT, TARGET_DIGEST, "What do the forms of inositol do?");
    expect(key).toMatch(/^[a-f0-9]{64}$/u);
    expect(researchDossierKey(SECRET, ACCOUNT, TARGET_DIGEST, "  what do the forms of INOSITOL do? ")).toBe(key);
    expect(researchDossierKey(SECRET, ACCOUNT, TARGET_DIGEST, "Is IP6 safe?")).not.toBe(key);
    expect(researchDossierKey(SECRET, "b".repeat(64), TARGET_DIGEST, "What do the forms of inositol do?")).not.toBe(key);
    expect(FINAL_CHECK_BLOCKING_RULES).toEqual(["source_provenance", "read_depth", "numbers", "harm_screen", "retractions",
      "plain_answer_comparison"]);
    expect(sha256("x")).toMatch(/^[a-f0-9]{64}$/u);
  });
});

// The first real dossier (16 Nov 2026): its AI met a shape failure on value.adds it read as "the format of its ids", then
// 13 form_not_listed and 17 form_mismatch problems, by path and rule only, and could not tell what either asked.
describe("problems the AI can act on: the ids' and the forms' rules, said in the shape and explained with each problem", () => {
  const FORM_NOT_LISTED = "once forms lists any, a study's or a finding's form must be one of them, written the same " +
    "way (capitals aside): add it to forms, or write it as listed";
  const FORM_MISMATCH = "a finding's form must be the form of every study it rests on, directly or through a result: " +
    "when its studies' forms differ, leave the finding's form out";

  it("says the ids' format and the forms' rules in the shape the AI is given", () => {
    expect(RESEARCH_DOSSIER_SHAPE).toContain("adds, the ids of up to 8 findings that save the most work");
    expect(RESEARCH_DOSSIER_SHAPE).toContain("Ids: each search, study, result and finding has its own, a lower-case " +
      "letter then up to 31 lower-case letters, digits, - or _ (s1, f2); adds, rests_on, study and search give these ids " +
      "exactly.");
    expect(RESEARCH_DOSSIER_SHAPE).toContain("Forms: list each form in forms; once it lists any, a study's form and a " +
      "finding's form, when given, are each one of them, written the same way; a finding's form is also the form of " +
      "every study it rests on that gives one, directly or through a result, so a finding across studies of different " +
      "forms leaves its form out.");
    expect(RESEARCH_DOSSIER_SHAPE).toContain("cite a paper or a trial by its DOI, PMID with its number (PMID 12345678), " +
      "PMCID or registry number with the registry's prefix (NCT01234567, ACTRN12620000032954, EudraCT 2010-012345-12), " +
      "with punctuation, not a bare space, before a number that follows it");
  });

  it("explains form_not_listed and form_mismatch once each, and a dossier corrected as they say is saved", async () => {
    // As the first real dossier wrote them: a form listed under one name and written under another.
    const named = (dossier: Record<string, any>) => {
      dossier.studies[0].form = "Myo-inositol powder";
      dossier.findings[1].form = "inositol";
    };
    const refused = await saveResearchDossier(new InMemoryResearchDossierStore(), withDossier(named));
    expect(refused?.disposition).toEqual({ status: "insufficient", reason: "checks_failed",
      problems: [
        { path: "studies[0].form", rule: "form_not_listed" },
        { path: "findings[1].form", rule: "form_not_listed" },
        { path: "findings[1].rests_on[0]", rule: "form_mismatch" },
      ],
      explanations: { form_not_listed: FORM_NOT_LISTED, form_mismatch: FORM_MISMATCH } });
    expect(refused?.note).toBe("Research dossier not saved, nothing of it was stored. form_not_listed at " +
      `studies[0].form, findings[1].form: ${FORM_NOT_LISTED}. form_mismatch at findings[1].rests_on[0]: ` +
      `${FORM_MISMATCH}. Correct them and send it again only with a final check already needed for this research; do ` +
      "not make another check solely to repair it.");
    // Done as the explanations say: the study's form added to forms, the finding's form left out.
    const corrected = await saveResearchDossier(new InMemoryResearchDossierStore(), withDossier((dossier) => {
      named(dossier);
      dossier.forms.push("Myo-inositol powder");
      delete dossier.findings[1].form;
    }));
    expect(corrected?.disposition.status).toBe("saved");
  });

  it("explains the ids' format with a shape problem, as adds met it, and never echoes the value", async () => {
    const refused = await saveResearchDossier(new InMemoryResearchDossierStore(), withDossier((dossier) => {
      dossier.value.adds = ["F1", "finding three"];
    }));
    expect(refused?.disposition).toMatchObject({ status: "insufficient",
      problems: [{ path: "value.adds[0]", rule: "shape" }, { path: "value.adds[1]", rule: "shape" }] });
    expect(refused?.disposition.explanations?.shape).toContain("an id, and each reference to one in adds, rests_on, " +
      "study or search, is a lower-case letter then up to 31 lower-case letters, digits, - or _");
    expect(JSON.stringify(refused)).not.toContain("finding three");
    const corrected = await saveResearchDossier(new InMemoryResearchDossierStore(), withDossier((dossier) => {
      dossier.value.adds = ["f1", "f3"];
    }));
    expect(corrected?.disposition.status).toBe("saved");
  });

  it("gives path-specific shape repairs, never the refused values or unknown key names", async () => {
    const store = new InMemoryResearchDossierStore();
    const refused = await saveResearchDossier(store, withDossier((dossier) => {
      dossier.findings[0].kind = "private-refused-value";
      dossier.results[0].figure.option_total = "private-incorrect-count";
      dossier.studies[0]["private-unknown-key"] = "private-extra-value";
    }));
    expect(refused?.disposition).toMatchObject({ status: "insufficient", reason: "checks_failed" });
    const shape = refused?.disposition?.explanations?.shape;
    expect(shape).toContain("findings[0].kind: use one of");
    expect(shape).toContain("helps");
    expect(shape).toContain("results[0].figure.option_total: expected number");
    expect(shape).toContain("studies[0]: remove fields not in the shape");
    expect(refused?.note).toContain("findings[0].kind: use one of");
    expect(JSON.stringify(refused)).not.toMatch(/private-(refused-value|incorrect-count|unknown-key|extra-value)/u);
    expect(store.snapshot()).toEqual([]);
  });

  it("reconciles unread and search receipt problems against exact tool data without authorizing extra checks", async () => {
    const store = new InMemoryResearchDossierStore();
    const dossier = complexDossier();
    const correctQuery = dossier.searches[0].query;
    const correctIdentifiers = dossier.studies[0].identifiers;
    dossier.searches[0].query = "A query that was never run";
    dossier.studies[0].identifiers = ["PMID 99999999"];
    const bad = await saveResearchDossier(store, request({ dossier: { given: true, value: dossier } }));
    expect(bad?.disposition).toMatchObject({ status: "insufficient", problems: expect.arrayContaining([
      { path: "searches[0]", rule: "search_not_in_receipts" }, { path: "results[0].study", rule: "result_study_not_read" },
    ]) });
    expect(bad?.disposition?.explanations?.search_not_in_receipts).toContain("exact tool-returned search data");
    expect(bad?.disposition?.explanations?.result_study_not_read).toContain("exact version");
    expect(bad?.note).toContain("Copy the original receipt strings from structured tool results");
    expect(bad?.note).toContain("do not make another check solely to repair it");
    expect(store.snapshot()).toEqual([]);
    // The fixture supplies the original structured evidence, not a fabricated receipt or re-created digest.
    dossier.searches[0].query = correctQuery;
    dossier.studies[0].identifiers = correctIdentifiers;
    const corrected = await saveResearchDossier(store, request({ dossier: { given: true, value: dossier } }));
    expect(corrected?.disposition?.status).toBe("saved");
    const read = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
    expect(researchDossierDigest(read!.payload)).toBe(read!.payloadSha256);
    expect(read?.payload?.studies).toEqual(expect.arrayContaining([expect.objectContaining({ id: "s1", read: "abstract" })]));
    expect(read?.payload?.searches).toEqual(expect.arrayContaining([expect.objectContaining({ query: correctQuery })]));
  });

  it("explains every rule the checks name, once, however many problems break it", async () => {
    const outcome = await saveResearchDossier(new InMemoryResearchDossierStore(), withDossier((dossier) => {
      dossier.findings[0].rests_on = ["r9", "community"];
      dossier.value.adds = ["f9"];
      dossier.results[0].id = "s1";
      dossier.results[0].figure.nnt = 7;
      dossier.results[1].calculation.from = [6.2, 5];
      dossier.results[2].figure.option_events = 101;
      delete dossier.results[3].provenance;
      delete dossier.studies[5].decision_reason;
      dossier.studies[2].identifiers = ["not an identifier"];
      dossier.searches[1].query = "a search not run";
      dossier.coverage.conflicts = { status: "not_researched" };
      dossier.coverage.people_reports = { status: "entries" };
      dossier.studies[3].form = "phytate";
      dossier.open_trails = ["I take it daily"];
    }));
    const disposition = outcome!.disposition!;
    const rules = [...new Set(disposition.problems!.map(({ rule }) => rule))];
    expect(rules.length).toBeGreaterThan(12);
    expect(Object.keys(disposition.explanations!).sort()).toEqual([...rules].sort());
    for (const rule of rules) {
      expect(disposition.explanations![rule], rule).toMatch(/^[a-z].{20,}$/u);
      expect(outcome!.note!.split(`${rule} at `).length - 1, rule).toBe(1);
    }
  });
});

describe("finalize_research saves the dossier of a free contributor's research", () => {
  const IDENTITY_SECRET = new TextEncoder().encode("synthetic-research-identity-secret-with-at-least-thirty-two-bytes");
  const QUOTE = "The liver clears this drug within a few hours.";
  const SKIP = communitySkipCaveat("How the body clears a drug, with no real-world outcome.");

  afterEach(() => {
    delete process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET;
  });

  async function accessService() {
    const store = new InMemoryResearchContributorAccessStore();
    const service = new ResearchContributorAccessService({ store, identitySecret: IDENTITY_SECRET });
    await service.acceptFreeContributor("auth0|free", {
      noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true,
      paidPrivateAlternativeAcknowledged: true,
    });
    return service;
  }

  function finalizeTool(options: RegisterToolsOptions, scopes = ["research:use"]) {
    let handler: ((input: unknown, extra?: unknown) => Promise<CallToolResult>) | undefined;
    registerTools({
      registerTool: (registered: string, _config: unknown, execute: typeof handler) => {
        if (registered === "finalize_research") handler = execute;
      },
    } as unknown as McpServer, { researchAccessRequired: true, mcpSurface: "/mcp/claude", ...options });
    return async (input: Record<string, unknown>) => handler!(withSourceReading(input), {
      authInfo: {
        token: "synthetic-token", clientId: "synthetic-client", scopes,
        expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject: "auth0|free" },
      },
    });
  }

  const call = (laterInputs: Record<string, unknown> = {}) => {
    const parsed = finalizeResearchInputSchema.parse({
      lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
      full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates the dossier save." },
      receipts: [issueResearchReceipt("study_audit", {
        id: "PMC10518852", doi: "10.1002/art.41142", status: "complete_no_unresolved_fields",
      }, { secret: SECRET })],
      community_evidence: "not_relevant",
      not_relevant_basis: "no_real_world_outcome", question_about: "other",
      commercial_review_applicability: { status: "not_applicable", reason: "Drug clearance involves nothing people buy." },
      not_relevant_reason: "How the body clears a drug, with no real-world outcome.",
      treatment_choice: "not_compared",
      research_target: "How the body clears a drug in adults",
      research_depth: "deep",
      intervention_identity: { status: "not_applicable", reason: "These key studies do not concern a coded product." },
      key_sources: [{ read_depth: "partial_text" as const, answer_marker: "Study", id: "PMC10518852", status: "validated" }],
      absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [],
      safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
      findings_card: { ...CARD, findings: [{ ...CARD.findings[0], answer_quote: QUOTE, sources: ["PMC10518852"], tags: ["full_text_read"] }] },
      answer_draft: `${QUOTE}\n\n[Study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10518852/)\n\n${SKIP}`,
    });
    return { ...parsed, ...(Object.keys(laterInputs).length === 0 ? {} : { later_inputs: laterInputs }) };
  };

  const DOSSIER = {
    scope: "public",
    value: { saves_work: "substantial", adds: ["f1"], reason: "It reads the clearance study in full." },
    question: "How quickly does the body clear this drug?",
    topic: { key: "drug-clearance", name: "Drug clearance" },
    studies: [{ id: "s1", identifiers: ["PMC10518852"], kind: "human_trial", population: "Adults", decision: "used" }],
    results: [{ id: "r1", study: "s1", outcome: "Cleared within hours", direction: "benefit", certainty: "moderate" }],
    findings: [{ id: "f1", claim: "The liver clears this drug within a few hours in adults.", certainty: "moderate",
      kind: "helps", applies_to: "Adults", rests_on: ["r1"], what_would_change_it: "A study in older adults",
      importance: "important" }],
    coverage: {
      benefits: { status: "entries" },
      harms: { status: "not_researched", reason: "The question asks only how fast it is cleared." },
      null_results: { status: "not_researched", reason: "The question asks only how fast it is cleared." },
      conflicts: { status: "not_researched", reason: "One study." },
      mainstream_options: { status: "not_researched", reason: "No options are compared." },
      people_reports: { status: "not_researched", reason: "No real-world outcome." },
    },
  };

  it("saves the dossier when finalize_research drops a malformed card with a declared place", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const store = new InMemoryResearchDossierStore();
    const access = await accessService();
    const finalize = finalizeTool({ researchContributorAccessService: access, findingsLibrary: true,
      researchDossiers: store,
      findingsKeep: async () => ({ status: "not_kept", reason: "not_available" }),
      findingsSave: async () => { throw new Error("The dropped card must not be saved"); },
    });
    const dossier = { ...DOSSIER, findings: [{ ...DOSSIER.findings[0], card_finding: 1 }] };
    const base = call({ research_dossier: dossier });
    const result = await finalize({ ...base, findings_card: { ...base.findings_card, findings: [{}] } });
    const structured = result.structuredContent as Record<string, any>;
    expect(structured.status).toBe("ready_with_limits");
    expect(structured.findings_card).toMatchObject({ status: "rejected",
      problems: expect.arrayContaining([expect.stringContaining("malformed findings card was dropped")]) });
    expect(structured.research_dossier).toMatchObject({ status: "saved", visibility: "private_review" });
    expect(structured.notes).toEqual(expect.arrayContaining([
      expect.stringContaining("Card place did not resolve: findings[0].card_finding"),
    ]));
    expect(store.snapshot()).toHaveLength(1);
    const read = await store.readVersion(access.accountKeyForSubject("auth0|free"), store.snapshot()[0]!.versionId);
    expect(read?.payload?.findings).toMatchObject([{ claim: dossier.findings[0]!.claim }]);
    expect(read?.payload).not.toHaveProperty("card_number");
  });

  it("does not save an unmarked dev dossier or change an earlier stored copy", async () => {
    const access = await accessService();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", access.accountKeyForSubject("auth0|free"));
    vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "dev");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const store = new InMemoryResearchDossierStore();
    const findingsSave = vi.fn<NonNullable<RegisterToolsOptions["findingsSave"]>>(async () => ({
      status: "saved", retryable: false, card_id: "ARF-0042", occurrence_count: 1,
    }));
    try {
      const finalize = finalizeTool({ researchContributorAccessService: access, findingsLibrary: true,
        researchDossiers: store, findingsSave });
      const first = await finalize(call({ research_dossier: DOSSIER, ai_readings: "caller" }));
      expect(first.structuredContent).toMatchObject({ status: "ready_with_limits", research_dossier: { status: "saved" } });
      const before = structuredClone(store.snapshot());
      expect(before).toHaveLength(1);
      const changed = { ...DOSSIER, question: "How quickly does the body clear this drug in adults?" };
      const unmarked = await finalize(call({ research_dossier: changed }));
      expect(unmarked.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [],
        findings_card: { saved: { status: "not_saved", reason: "call_saving_off" } },
        research_dossier: { status: "consent_blocked", reason: "call_saving_off" } });
      expect(unmarked.structuredContent).not.toHaveProperty("saved_line");
      expect(unmarked.structuredContent).not.toHaveProperty("ai_readings");
      expect(findingsSave).toHaveBeenCalledOnce();
      expect(store.snapshot()).toEqual(before);
      const signed = verifyResearchReceipt(String(unmarked.structuredContent?.finalization_receipt), { secret: SECRET });
      expect(signed.claims).toMatchObject({ fs: "off" });
      expect(signed.claims).not.toHaveProperty("ar");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each([
    ["ordinary account with dev", "dev", false],
    ["dev account with off", "off", true],
    ["dev account with unset", undefined, true],
    ["dev account with misspelt switch", "DEV", true],
  ] as const)("keeps card and dossier saving unchanged for %s", async (_label, mode, dev) => {
    const access = await accessService();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", dev ? access.accountKeyForSubject("auth0|free") : "");
    vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", mode);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const store = new InMemoryResearchDossierStore();
    const findingsSave = vi.fn<NonNullable<RegisterToolsOptions["findingsSave"]>>(async () => ({
      status: "saved", retryable: false, card_id: "ARF-0042", occurrence_count: 1,
    }));
    try {
      const finalize = finalizeTool({ researchContributorAccessService: access, findingsLibrary: true,
        findingsSave, researchDossiers: store,
        researchReviewer: { enabled: false, dailyCapUsd: 0, review: async () => { throw new Error("No external reviewer"); } },
        secondReader: { enabled: false, readAnswer: async () => { throw new Error("No external reader"); } },
        meaningJudge: { enabled: false, judge: async () => { throw new Error("No external judge"); } },
      });
      const result = await finalize(call({ research_dossier: DOSSIER }));
      expect(result.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [],
        findings_card: { saved: { status: "saved" } }, research_dossier: { status: "saved" } });
      expect(result.structuredContent).not.toHaveProperty("ai_readings");
      expect(result.structuredContent?.check_line).toBe("Checked with AskRigor's final check, with the limits it found.");
      const signed = verifyResearchReceipt(String(result.structuredContent?.finalization_receipt), { secret: SECRET });
      expect(signed.claims).not.toHaveProperty("fs");
      expect(signed.claims).not.toHaveProperty("ar");
      expect(findingsSave).toHaveBeenCalledOnce();
      expect(store.snapshot()).toHaveLength(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("suppresses owner guidance and copy preparation for a call marked saving off", async () => {
    const service = await accessService();
    const subject = "auth0|free";
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(subject));
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const store = new InMemoryResearchDossierStore();
    const findingsSave = vi.fn<NonNullable<RegisterToolsOptions["findingsSave"]>>(async () => ({
      status: "saved", retryable: false, card_id: "ARF-0042", occurrence_count: 1,
    }));
    // A missing card ID also hides the guidance. Observe the actual request to the dossier saver.
    const save = vi.spyOn(dossierModule, "saveResearchDossier");
    try {
      const finalize = finalizeTool({
        researchContributorAccessService: service, findingsLibrary: true, findingsSave, researchDossiers: store,
        atlasReviewEnabled: true, atlasReview: { run: vi.fn() } as unknown as AtlasReview,
        allowedReviewerSubjects: new Set([subject]),
        ownerDossiers: { inspectOwn: vi.fn(), publishOwn: vi.fn(), conflictCandidates: vi.fn() },
      }, ["research:use", "cases:review"]);
      const marked = await finalize(call({ research_dossier: DOSSIER, findings_save: "off" }));
      expect(marked.structuredContent).toMatchObject({
        status: "ready_with_limits",
        findings_card: { saved: { status: "not_saved", reason: "call_saving_off" } },
        research_dossier: { status: "consent_blocked", reason: "call_saving_off" },
      });
      expect(marked.structuredContent).not.toHaveProperty("owner_atlas_save");
      expect(JSON.stringify(marked.content)).not.toMatch(/inspect_own_dossier|publish_own_dossier|accept_finding/u);
      expect(save).toHaveBeenCalledExactlyOnceWith(store, expect.objectContaining({
        callSavingOff: true, prepareOwnerCopy: false,
      }));
      expect(findingsSave).not.toHaveBeenCalled();
      expect(store.snapshot()).toEqual([]);

      // Same reviewer, same dossier, only the per-call marker removed.
      const unmarked = await finalize(call({ research_dossier: DOSSIER }));
      expect(unmarked.structuredContent?.owner_atlas_save).toContain("publish_own_dossier");
      expect(save).toHaveBeenLastCalledWith(store, expect.objectContaining({
        callSavingOff: false, prepareOwnerCopy: true,
      }));
      expect(store.snapshot()).toHaveLength(1);
    } finally {
      save.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it("lets the answer pass but saves no dossier when a client omits youtube_use after seeing material", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const store = new InMemoryResearchDossierStore();
    const finalize = finalizeTool({ researchContributorAccessService: await accessService(), researchDossiers: store });
    const input = call({ research_dossier: DOSSIER });
    const details = issueResearchReceipt("youtube_video_metadata", { video: "fixture", access: "complete" }, { secret: SECRET });
    const result = await finalize({ ...input, receipts: [...input.receipts, details] });
    expect(result.structuredContent).toMatchObject({
      status: "ready_with_limits",
      research_dossier: { status: "insufficient", problems: [{ path: "findings[0].youtube_use", rule: "youtube_use_required" }] },
    });
    expect(JSON.stringify(result.content)).toContain("Correct this only at the next final check already needed.");
    expect(store.snapshot()).toEqual([]);
  });

  it("replaces one research's YouTube set with an empty set on another research through the same tool", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const store = new InMemoryResearchDossierStore();
    const finalize = finalizeTool({ researchContributorAccessService: await accessService(), researchDossiers: store });
    const save = vi.spyOn(dossierModule, "saveResearchDossier");
    try {
      const first = call({ research_dossier: DOSSIER });
      const details = issueResearchReceipt("youtube_video_metadata", { video: "fixture" }, { secret: SECRET });
      const refused = await finalize({ ...first, receipts: [...first.receipts, details] });
      expect(refused.structuredContent?.research_dossier).toMatchObject({ status: "insufficient" });
      expect(save.mock.calls.at(-1)?.[1].youtubeSources).toEqual(new Set(["details"]));
      const next = await finalize({ ...call({ research_dossier: DOSSIER }),
        research_target: "How the body clears another drug in adults" });
      expect(next.structuredContent?.research_dossier).toMatchObject({ status: "saved" });
      expect(save.mock.calls.at(-1)?.[1].youtubeSources).toEqual(new Set());
      expect(store.snapshot()).toHaveLength(1);
    } finally {
      save.mockRestore();
    }
  });

  it("saves a free contributor's dossier sent in later_inputs, ends the answer with its line, and changes no blocking check", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const store = new InMemoryResearchDossierStore();
    const finalize = finalizeTool({ researchContributorAccessService: await accessService(), researchDossiers: store });
    const result = await finalize(call({ research_dossier: DOSSIER }));
    expect(result.isError).not.toBe(true);
    const structured = result.structuredContent as Record<string, any>;
    expect(structured.status).toBe("ready_with_limits");
    expect(structured.research_dossier).toMatchObject({ status: "saved", dossier_id: "ARD-0001", version: 1,
      visibility: "private_review" });
    expect(structured.saved_line).toBe("Research dossier ARD-0001 was saved privately for AskRigor's owner to review " +
      "(version 1); it is not public.");
    const text = (result.content as Array<{ text: string }>)[0]!.text;
    expect(text).toContain(`end the answer with this line, as written (in the answer's language when the answer is not ` +
      `in English): ${structured.saved_line}`);
    const [version] = store.snapshot();
    const read = await store.readVersion((await accessService()).accountKeyForSubject("auth0|free"), version!.versionId);
    expect((read!.payload as Record<string, any>).studies[0].read).toBe("full_text_audited");
    // Sent again with the same answer: the same version, nothing new written.
    const again = await finalize(call({ research_dossier: DOSSIER }));
    expect((again.structuredContent as Record<string, any>).research_dossier)
      .toMatchObject({ status: "duplicate", dossier_id: "ARD-0001", version: 1 });
    expect(store.snapshot()).toHaveLength(1);
  });

  describe("automatic dossier publication through finalize_research", () => {
    // All claims and papers are invented. Only the connector handler can issue the finalization receipt.
    const claim = "The fictional velorin cream can irritate the skin.";
    const finding = "In the synthetic trial, velorin caused more skin irritation than plain cream.";
    const warning = "The fictional label warns of severe skin reactions.";
    const doi = "10.0000/synthetic-velorin";
    const query = "velorin irritation trial";
    const target = "Compare irritation with velorin and plain cream";
    const card = findingsCardSchema.parse({
      ...CARD, question: target, usual_answer: claim,
      findings: [{ ...CARD.findings[0], claim: finding, answer_quote: finding, sources: [doi], tags: ["full_text_read"],
        subject: "Velorin cream", subject_type: "product", kind: "harm", direction: "harm", applies_to: "Adults",
        why_not_usual: "The trial compares irritation against plain cream.",
        what_would_change_it: "A larger blinded trial." }],
      public_value: { scope: "public", who_else: "Adults comparing creams",
        what_it_changes: "Quantifies irritation relative to plain cream." },
      topic: { key: "velorin", label: "Velorin" }, open_leads: ["Longer follow-up"],
    });
    const complete = (work: "some" | "substantial" = "substantial") => ({
      scope: "public", names_living_people: false, question: target, topic: { key: "velorin", name: "Velorin" },
      value: { saves_work: work, quick_answer: "Skin irritation is a recognized concern with velorin.",
        confidence: "high", adds: ["f1"], reason: "Checks a familiar warning against the trial's actual group sizes." },
      searches: [{ id: "q1", database: "pubmed", query }],
      studies: [{ id: "s1", identifiers: [doi], kind: "human_trial", population: "Adults",
        participants: 100, comparator: "Plain cream", decision: "used" }],
      results: [{ id: "r1", study: "s1", outcome: "Irritation", comparator: "Plain cream", direction: "harm",
        certainty: "moderate", group_sizes: { option: 46, comparator: 48 } }],
      findings: [{ id: "f1", claim: finding, kind: "harms", certainty: "moderate", applies_to: "Adults",
        rests_on: ["r1"], importance: "important", what_would_change_it: "A larger blinded trial." }],
      coverage: { ...DOSSIER.coverage, harms: { status: "entries" },
        benefits: { status: "not_researched", reason: "Only irritation was compared." },
        mainstream_options: { status: "entries" },
        people_reports: { status: "not_researched", reason: "No community reports were evaluated." } },
      open_trails: ["Longer follow-up"],
      research_report:{executive_summary:"Synthetic trial compared irritation.",methods:["Compare the actual groups."],checks:["Count measured participants."],interpretation:"The warning remains relevant.",limitations:["A fictional trial."],source_refs:[{kind:"doi",value:doi,label:"Synthetic trial"}]},
    });

    async function runFixture(route: "off" | "owner" | "contributor", safety = false, delay = 0) {
      process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
      const service = await accessService();
      const accountKey = service.accountKeyForSubject("auth0|free");
      const epoch = deterministicUuid("automatic-finalization-grant");
      const started = Date.now() - 30_000;
      const registered = (account: string) => issueResearchReceipt("plain_answer", {
        target: researchTargetDigest(target), acct: plainAnswerAccountBinding(SECRET, account),
        claims: [plainAnswerClaimDigest(claim)], text: sha256(claim), t: started,
      }, { secret: SECRET, now: () => new Date(started) });
      const receipts = [registered(accountKey),
        issueResearchReceipt("atlas_lookup", { target: researchTargetDigest(target), t: started + 1_000 }, { secret: SECRET }),
        issueResearchReceipt("literature_search", { src: "pubmed", q: discoveryQueryDigest([query]), ret: 1, n: 1,
          ids: [doi], t: started + 2_000 }, { secret: SECRET }),
        issueResearchReceipt("study_audit", { id: doi, status: "complete_no_unresolved_fields",
          t: started + 3_000 }, { secret: SECRET })];
      const store = Object.assign(new InMemoryResearchDossierStore(), {
        publicationConsent: async (key: string) => key !== accountKey ? undefined : {
          route, epoch: route === "off" ? null : epoch, since: new Date(started - 1_000).toISOString(),
        },
      });
      const publications = new InMemoryResearchDossierPublications({ dossiers: store, project: publicDossierOf,
        sizesComplete: (payload) => {
          const copy = readPublicDossier(payload);
          return copy !== undefined && publicSizeProblems(copy).length === 0;
        } });
      const cards = new InMemoryAtlasPublicationStore();
      const queue = new FakeGitHub();
      const library = new FindingsSaveService({
        receiptSecret: () => SECRET,
        limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
        queue: new GitHubFindingsQueue({ tokenProvider: { getToken: async () => "synthetic-findings-token" },
          fetch: queue.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
        protocols: async () => [], version: "0.1.0", build: "0123abc",
        publisher: new AtlasCardPublisher({ store: cards, showOnPages: true }),
      });
      const reading = { refused: false };
      const finalize = finalizeTool({
        automaticDossiers: true, researchDossiers: store, researchDossierPublisher: publications,
        researchContributorAccessService: service, dossierPrivacyReading: true, findingsLibrary: true,
        researchPlanner: { enabled: true, lane: async () => undefined, plan: async () => ({
          planning: { status: "skipped", reason: "off" }, cached: false, costUsd: 0, milliseconds: 0 }),
          readDossierPrivacy: async () => reading.refused
            ? { status: "refuse", reason: "names_a_person", path: "topic.name" } : { status: "pass" } },
        atlasLookupSource: new InMemoryAtlasPageSource({ publications: cards }),
        ...(delay ? { findingsSaveDeadlineMilliseconds: 5 } : {}),
        findingsSave: async (input, context) => {
          if (delay) await new Promise(resolve => setTimeout(resolve, delay));
          return library.save(input, context);
        },
      });
      const run = async (dossier?: unknown, change: Record<string, unknown> = {}) => {
        const result = await finalize({
          ...call(), receipts, research_target: target, community_evidence: "researched",
          not_relevant_basis: undefined, not_relevant_reason: undefined,
          key_sources: [{ read_depth: "full_text_audited", answer_marker: "Study", id: doi, status: "validated" }],
          answer_draft: [finding, warning, `[Study](https://doi.org/${doi})`].join("\n\n"),
          plain_answer_comparison: [{ claim, outcome: "qualified", answer_quote: finding, sources: [doi] }],
          findings_card: card,
          ...(safety ? { safety_claims: [{ quote: finding, direction: "harm", exposure: "Velorin on skin",
            basis: "not_quantified" }], harm_screen: [{ harm: "severe skin reactions", state: "label_warning",
            sources_searched: ["label"], answer_quote: warning }] } : {}),
          ...(dossier === undefined ? {} : { later_inputs: { research_dossier: dossier } }),
          ...change,
        });
        await library.publicationsSettled();
        expect(result.isError).not.toBe(true);
        const value = result.structuredContent as Record<string, any>;
        expect(value.status, JSON.stringify(value.next_steps)).toMatch(/^ready(_with_limits)?$/u);
        const verified = verifyResearchReceipt(value.finalization_receipt, { secret: SECRET });
        expect(verified).toMatchObject({ ok: true, kind: "finalization", claims: { target: researchTargetDigest(target) } });
        return value;
      };
      return { run, publications, store, epoch, started, reading, queue, receipts, registered, service, accountKey,
        positions: () => cards.publishedPositions([findingsCardDigest(card)]) };
    }

    it.each(["contributor", "owner"] as const)("plans for a developer with %s permission", async route => {
      const { store, service, accountKey } = await runFixture(route);
      vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", accountKey);
      try {
        let manage: ((input: unknown, extra?: unknown) => Promise<CallToolResult>) | undefined;
        registerTools({
          registerTool: (name: string, _config: unknown, execute: typeof manage) => {
            if (name === "manage_research_access") manage = execute;
          },
        } as unknown as McpServer, { researchAccessRequired: true, mcpSurface: "/mcp/claude",
          researchContributorAccessService: service, automaticDossiers: true, researchDossiers: store });
        const result = await manage!({ action: "plan_research", later_inputs: { researchMenu: {
          research_target: target, steering_could_help: false, steering_choice: "none",
          tasks: [{ task: "Search velorin trials", kind: "study_search", could_change: "confidence" }],
        } } }, { authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
          expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject: "auth0|free" } } });
        expect(result.isError, JSON.stringify(result.content)).not.toBe(true);
        const instruction = route === "owner" ? automaticDossierRequest("owner") : RESEARCH_DOSSIER_REQUEST;
        expect(result.structuredContent).toMatchObject({ research_dossier_request: { instruction } });
        expect(JSON.stringify(result.content)).not.toContain(automaticDossierRequest("contributor"));
      } finally { vi.unstubAllEnvs(); }
    });

    it.each(["contributor", "owner"] as const)("finalizes for a developer with %s permission", async route => {
      const fixture = await runFixture(route);
      vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", fixture.accountKey);
      try {
        const {research_report: _report, ...legacyDossier} = complete();
        const result = await fixture.run(route === "contributor" ? legacyDossier : complete());
        expect(result.research_dossier.status).toBe("saved");
        const [version] = fixture.store.snapshot();
        const payload = fixture.store.versionPayload(version!.versionId);
        if (route === "contributor") {
          expect(fixture.publications.snapshot()).toEqual([]);
          // The database enqueues only versions with a current publication epoch.
          expect(payload).not.toHaveProperty("stamp.publication_epoch");
          expect(payload).not.toHaveProperty("stamp.research_started_at");
        } else {
          expect(payload).toMatchObject({ stamp: { publication_epoch: fixture.epoch } });
          expect(fixture.publications.snapshot()).toMatchObject([{ state: "shown", accepted: false }]);
        }
      } finally { vi.unstubAllEnvs(); }
    });

    it.each([
      { route: "owner", work: "some", safety: false, marks: [] },
      { route: "owner", work: "some", safety: true, marks: [1] },
      { route: "contributor", work: "substantial", safety: false, marks: [] },
    ] as const)("checks $work research on the $route route with safety=$safety before display", async ({
      route, work, safety, marks,
    }) => {
      const fixture = await runFixture(route, safety);
      const result = await fixture.run(complete(work));
      expect(result.findings_card.saved).toMatchObject({ status: "saved", card_id: "ARF-0042" });
      expect(result.research_dossier).toMatchObject({ status: "saved", version: 1,
        publication: safety ? { status: "held", hold_reasons: ["safety_review_pending"] }
          : { status: "unconfirmed", reason: "awaiting_anonymous_readback" } });
      if (!safety) expect(JSON.stringify(result.research_dossier)).not.toContain("D-1001");
      expect(result.saved_line).not.toContain("https://");
      expect(await fixture.positions()).toEqual([]);
      const [version] = fixture.store.snapshot();
      const payload = fixture.store.versionPayload(version!.versionId);
      expect(payload).toMatchObject({ scope: "public", value: { saves_work: work, confidence: "high" },
        studies: [{ participants: 100, read: "full_text_audited" }],
        results: [{ group_sizes: { option: 46, comparator: 48 } }],
        stamp: { publication_epoch: fixture.epoch, research_started_at: new Date(fixture.started).toISOString(),
          card_sha256: findingsCardDigest(card), card_number: 42, card_safety_findings: marks, privacy_reading: "pass" } });
      expect(fixture.publications.snapshot()).toMatchObject([{ state: safety ? "held" : "shown", accepted: false, versionNumber: 1 }]);
      const again = await fixture.run(complete(work));
      expect(again.research_dossier).toMatchObject({ status: "duplicate", version: 1 });
      expect(fixture.queue.issues).toHaveLength(1);
      expect(fixture.publications.snapshot()).toHaveLength(1);
      expect(await fixture.positions()).toEqual([]);
    });

    it("allows the foreground answer to time out while linking a late save to the same dossier", async () => {
      const fixture = await runFixture("owner", false, 35);
      const result = await fixture.run(complete("some"));
      expect(result.findings_card.saved).toMatchObject({ status: "unconfirmed" });
      const verified = verifyResearchReceipt(result.finalization_receipt, { secret: SECRET });
      expect(verified).toMatchObject({ ok: true, claims: { da: "paired" } });
      await vi.waitFor(() => expect(fixture.store.snapshot()).toHaveLength(1));
      const [version] = fixture.store.snapshot();
      expect(fixture.store.versionPayload(version!.versionId)).toMatchObject({
        stamp: { card_number: 42, card_sha256: findingsCardDigest(card) },
      });
      expect(await fixture.positions()).toEqual([]);
    });

    it("keeps a legacy contributor's dossier private and retains the standalone finding rule for routine work", async () => {
      const legacy = await runFixture("off");
      const {research_report: _report, ...legacyDossier} = complete();
      const saved = await legacy.run(legacyDossier);
      expect(saved.research_dossier).toMatchObject({ status: "saved", visibility: "private_review",
        publication: { status: "not_published" } });
      expect(legacy.publications.snapshot()).toEqual([]);
      expect(legacy.store.versionPayload(legacy.store.snapshot()[0]!.versionId)?.stamp).not.toHaveProperty("publication_epoch");
      expect(await legacy.positions()).toHaveLength(1);
      const contributor = await runFixture("contributor");
      const routine = await contributor.run(complete("some"));
      expect(routine.research_dossier).toMatchObject({ status: "insufficient", reason: "value_not_substantial" });
      expect(contributor.store.snapshot()).toEqual([]);
      expect(await contributor.positions()).toHaveLength(1);
    });

    it("repairs a missing dossier and a corrected privacy refusal on the original receipts without exposing a card", async () => {
      const fixture = await runFixture("contributor");
      const missing = await fixture.run();
      expect(missing.research_dossier).toMatchObject({ status: "not_sent", reason: "dossier_missing",
        problems: [{ path: "later_inputs.research_dossier", rule: "dossier_missing" }] });
      expect(missing.saved_line).toContain("same target and receipts");
      expect(missing.saved_line).toContain("Automatic dossier repair requested.");
      expect(missing.saved_line).not.toContain("https://");
      expect(await fixture.positions()).toEqual([]);
      const noReport = complete();
      Reflect.deleteProperty(noReport,"research_report");
      const incomplete = await fixture.run(noReport);
      expect(incomplete.research_dossier.problems).toContainEqual({path:"research_report",rule:"report_missing"});
      expect(fixture.publications.snapshot()).toEqual([]);
      const partial = complete();
      Reflect.deleteProperty(partial.results[0]!, "group_sizes");
      const sizes = await fixture.run(partial);
      expect(sizes.research_dossier.problems).toContainEqual({
        path: "results[0].group_sizes", rule: "comparison_sizes_missing" });
      fixture.reading.refused = true;
      const refused = await fixture.run(complete());
      expect(refused.saved_line).not.toContain("Automatic dossier repair requested.");
      expect(refused.research_dossier).toMatchObject({ status: "insufficient", reason: "privacy_reading",
        problems: [{ path: "topic.name", rule: "privacy_reading_names_a_person" }] });
      expect(fixture.store.snapshot()).toEqual([]);
      expect(fixture.publications.snapshot()).toEqual([]);
      expect(await fixture.positions()).toEqual([]);
      fixture.reading.refused = false;
      const corrected = await fixture.run(complete());
      expect(corrected.research_dossier).toMatchObject({ status: "saved", version: 1 });
      expect(fixture.store.versionPayload(fixture.store.snapshot()[0]!.versionId)?.stamp)
        .toMatchObject({ card_number: 42, card_sha256: findingsCardDigest(card) });
      expect(fixture.queue.issues).toHaveLength(1);
      expect(fixture.publications.snapshot()).toMatchObject([{ state: "shown", accepted: false }]);
      expect(await fixture.positions()).toEqual([]);
    });

    it("keeps the paired finding off the Atlas while a version is held and rechecks an amended version", async () => {
      const fixture = await runFixture("contributor");
      const first = complete();
      first.names_living_people = true;
      first.value.confidence = "moderate";
      const held = await fixture.run(first);
      expect(held.research_dossier).toMatchObject({ status: "saved", version: 1,
        publication: { status: "held", hold_reasons: ["not_high_confidence", "names_living_people"] } });
      expect(held.saved_line).not.toContain("https://");
      expect(fixture.publications.snapshot()).toMatchObject([{ state: "held", accepted: false }]);
      expect(await fixture.positions()).toEqual([]);
      const revised = await fixture.run(complete());
      expect(revised.research_dossier).toMatchObject({ status: "saved", version: 2,
        publication: { status: "unconfirmed", reason: "awaiting_anonymous_readback" } });
      expect(fixture.publications.snapshot()).toMatchObject([
        { state: "superseded", publicNumber: "D-1001", versionNumber: 1 },
        { state: "shown", publicNumber: "D-1001", versionNumber: 2, accepted: false },
      ]);
      expect(fixture.queue.issues).toHaveLength(1);
      expect(await fixture.positions()).toEqual([]);
    });

    it("keeps even an owner's personal and saving-off runs out of both stores", async () => {
      const fixture = await runFixture("owner");
      await fixture.run({ ...complete(), scope: "personal_only" });
      await fixture.run(undefined, { later_inputs: { findings_save: "off", research_dossier: complete() } });
      expect(fixture.queue.issues).toEqual([]);
      expect(fixture.store.snapshot()).toEqual([]);
      expect(fixture.publications.snapshot()).toEqual([]);
      expect(await fixture.positions()).toEqual([]);
    });

    it("rejects another account's signed registration even though the answer check passes", async () => {
      const fixture = await runFixture("owner");
      const result = await fixture.run(complete("some"), {
        receipts: [fixture.registered(ACCOUNT), ...fixture.receipts.slice(1)],
      });
      expect(result.research_dossier).toMatchObject({ status: "consent_blocked", reason: "no_prospective_registration" });
      expect(fixture.store.snapshot()).toEqual([]);
      expect(fixture.publications.snapshot()).toEqual([]);
      expect(await fixture.positions()).toEqual([]);
    });
  });

  it.each([
    { show: true, held: false, status: "public at https://askrigor.com/atlas/findings/P-1001" },
    // Kept findings still have direct pages. A missing listing must never be reported as private.
    { show: false, held: false, status: "public at https://askrigor.com/atlas/findings/P-1001 (omitted from Atlas lists)" },
    { show: true, held: true, status: "not shown on a public page" },
    { show: true, held: false, mark: true, status: "waiting for its privacy reading (will show if it passes)" },
    { show: true, held: true, mark: true, status: "not shown on a public page" },
    { show: true, held: false, mark: true, reading: "passed", status: "public at https://askrigor.com/atlas/findings/P-1001" },
    { show: true, held: false, mark: true, reading: "parked", status: "not shown on a public page" },
  ])("reports the saved finding ($status) independently of a private dossier", async ({ show, held, status, mark, reading }) => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const publications = new InMemoryAtlasPublicationStore();
    const library = new FindingsSaveService({
      receiptSecret: () => SECRET,
      limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
      queue: new GitHubFindingsQueue({ tokenProvider: { getToken: async () => "synthetic-findings-token" },
        fetch: new FakeGitHub().fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
      protocols: async () => [],
      version: "0.1.0", build: "0123abc",
      publisher: new AtlasCardPublisher({ store: publications, showOnPages: show }),
    });
    const dossiers = new InMemoryResearchDossierStore();
    const person = new InMemoryAtlasPersonClaims();
    const source = new InMemoryAtlasPageSource({ publications, ...(mark ? {
      personClaims: { since: "2026-11-21T00:00:00Z", store: person } } : {}) });
    const finalize = finalizeTool({ researchContributorAccessService: await accessService(), findingsLibrary: true,
      researchDossiers: dossiers, atlasLookupSource: source,
      findingsSave: async (input, context) => {
        const reports: Array<() => void> = [];
        const saved = await library.save(input, reading === undefined ? context : {
          ...context, onPublication: (card, rows) => { reports.push(() => context.onPublication?.(card, rows)); }
        });
        // Exercise the case where the background publisher and page read finish before the line is rendered.
        await library.publicationsSettled();
        if (reading !== undefined) {
          // The row is published, not held. Simulate the privacy reader finishing before the observer reads the page.
          const raw = await loadAtlasFinding(new InMemoryAtlasPageSource({ publications }), "P-1001");
          expect(raw?.finding.status.kind).toBe("unreviewed");
          const finding = raw!.finding;
          const digest = personDigestOf(finding);
          if (reading === "passed") {
            const bundle = personBundleOf(finding, []);
            const parsed = parsePersonReply(ruleReply(bundle, () => undefined), finding, bundle);
            if (!parsed.ok) throw new Error(parsed.problem);
            await person.saveReading({ publicationNumber: "P-1001", digest, sentences: parsed.sentences,
              model: "synthetic-privacy-reader", at: new Date().toISOString() });
          } else {
            expect(await person.recordFailure({ publicationNumber: "P-1001", digest,
              at: new Date().toISOString(), limit: 1, reason: "synthetic refusal" })).toMatchObject({ parked: true });
          }
          for (const report of reports) report();
        }
        await new Promise<void>((resolve) => setImmediate(resolve));
        return saved;
      },
    });
    const run = (withDossier: boolean) => {
      const request = call(withDossier ? { research_dossier: DOSSIER } : {});
      if (held) request.findings_card!.findings[0]!.why_not_usual = "As ARF-0142 also found.";
      return finalize(request);
    };
    const line = "Saved to AskRigor's findings library as ARF-0042. The finding — " + status +
      ", not yet checked by AskRigor's reviewers.";
    const result = await run(true);
    expect(result.structuredContent).toMatchObject({
      status: "ready_with_limits",
      saved_line: line + " Research dossier ARD-0001 was saved privately for AskRigor's owner to review " +
        "(version 1); it is not public.",
      research_dossier: { visibility: "private_review" },
    });
    expect(result.structuredContent?.findings_card).toMatchObject({ saved: { status: "saved", card_id: "ARF-0042" } });
    expect(JSON.stringify(result.content)).toContain(line);
    expect(JSON.stringify(result.content)).not.toContain("card_reference");
    if (held || reading === "parked") expect(JSON.stringify(result.content)).not.toContain("/atlas/findings/P-1001");
  });

  it("counts only a discussion classified by this final check, not an article retrieved by the forum reader", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const article = "https://journal.example.net/briefs/fictional-policy";
    const thread = "https://forum.example.org/t/fictional-policy/9081";
    const page = (url: string, complete: string) => issueResearchReceipt("forum_thread_read", {
      u: forumThreadDigest(url), w: forumPageDigest(url), v: "page", n: 100, e: complete,
    }, { secret: SECRET });
    const store = new InMemoryResearchDossierStore();
    const account = await accessService();
    const finalize = finalizeTool({ researchContributorAccessService: account, researchDossiers: store });
    const base = call();
    const discussion = { community: "Fictional Forum", platform: "forum", queries: ["fictional policy discussion"],
      thread_selection: "all_found", threads_read: [{ url: thread }],
      benefit_reports: "One person described an equipment change.", no_effect_reports: "None in the supplied page.",
      adverse_reports: "None in the supplied page.", effect_on_answer: "The partial thread cannot establish prevalence." };
    const dossier = { ...DOSSIER, coverage: { ...DOSSIER.coverage, people_reports: { status: "entries" } },
      community: { threads: [article, thread], people: { better: 1, no_change: 0, worse: 0, mixed: 0 },
        report_quality: { detailed: 1, measured: 0, bare: 0 } },
      open_trails: ["The discussion was only partly read; the rest is open."] };
    const input = { ...base, receipts: [...base.receipts, page(article, "1"), page(thread, "0")],
      community_searches: [discussion] };
    const refused = await finalize({ ...input, later_inputs: { research_dossier: dossier } });
    expect(refused.structuredContent?.research_dossier).toMatchObject({ status: "insufficient", problems: [
      { path: "community.threads[0]", rule: "community_thread_not_read" },
    ] });
    const explanation = (refused.structuredContent?.research_dossier as Record<string, any>)
      .explanations.community_thread_not_read;
    expect(explanation).toContain("community_searches[].threads_read[].url");
    expect(explanation).toContain("community_leads[].from");
    expect(explanation).toContain("later_inputs.findings_card.findings[].forum_signal.threads");
    expect(explanation).toContain("a verified reading receipt");
    expect(explanation).not.toContain("the final check declares");
    expect(store.snapshot()).toEqual([]);
    dossier.community.threads = [thread];
    const accepted = await finalize({ ...input, later_inputs: { research_dossier: dossier } });
    expect(accepted.structuredContent?.research_dossier).toMatchObject({ status: "saved" });
    const read = await store.readVersion(account.accountKeyForSubject("auth0|free"), store.snapshot()[0]!.versionId);
    expect(read?.payload?.community).toMatchObject({ threads_read: 1 });
    expect(read?.payload?.open_trails).toEqual(dossier.open_trails);
    expect(JSON.stringify(read?.payload)).not.toContain(article);
  });

  it("saves a dossier that cites a read discussion by the other link it was read at", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const thread = "https://forum.example.org/t/fictional-policy/9081";
    const givenLink = "https://forum.example.org/short/fp-9081";
    expect(forumThreadDigest(givenLink)).not.toBe(forumThreadDigest(thread));
    const read = issueResearchReceipt("forum_thread_read", {
      u: forumThreadDigest(thread), ur: forumThreadDigest(givenLink), w: forumPageDigest(thread), v: "page", n: 100, e: "0",
    }, { secret: SECRET });
    const store = new InMemoryResearchDossierStore();
    const finalize = finalizeTool({ researchContributorAccessService: await accessService(), researchDossiers: store });
    const base = call();
    const result = await finalize({ ...base, receipts: [...base.receipts, read],
      community_searches: [{ community: "Fictional Forum", platform: "forum", queries: ["fictional policy discussion"],
        thread_selection: "all_found", threads_read: [{ url: givenLink }],
        benefit_reports: "One person described an equipment change.", no_effect_reports: "None in the supplied page.",
        adverse_reports: "None in the supplied page.", effect_on_answer: "The partial thread cannot establish prevalence." }],
      later_inputs: { research_dossier: { ...DOSSIER,
        coverage: { ...DOSSIER.coverage, people_reports: { status: "entries" } },
        community: { threads: [givenLink], people: { better: 1, no_change: 0, worse: 0, mixed: 0 },
          report_quality: { detailed: 1, measured: 0, bare: 0 } },
        open_trails: ["The discussion was only partly read; the rest is open."] } } });
    expect(result.structuredContent?.research_dossier).toMatchObject({ status: "saved" });
  });

  // #546: fictional child-restraint-law data, not the report's real paper or estimates.
  async function materialFindingsCase(saveCard = true) {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const primary = "10.99999/fictional-restraint-fertility";
    const secondary = "10.99999/fictional-restraint-switching-working-paper";
    const unreadVersion = "10.99999/fictional-restraint-switching-journal";
    const primaryQuote = "The abstract reports an adjusted difference in the probability of a subsequent birth of minus 6 percentage points (95% interval minus 10 to minus 2) versus towns without the restraint rule; this is an association, not a proven cause.";
    const secondaryQuote = "The working paper reports a 12-point shift from seat belts to child seats versus towns without the restraint rule; method details remain incomplete.";
    const question = "Interpret the supplied fictional child-restraint policy estimates, including their limitations.";
    const reason = "The fixture interprets supplied model estimates, not new firsthand accounts.";
    const answer = `${primaryQuote} [Abstract](https://doi.org/${primary})\n\n${secondaryQuote} [Working paper](https://doi.org/${secondary})\n\n${communitySkipCaveat(reason)}`;
    const asReturned = [
      issueResearchReceipt("pubmed_record", { pmid: "90000111", doi: primary, abs: "1" }, { secret: SECRET }),
      issueResearchReceipt("full_text_lead", { doi: primary, state: "ABSTRACT_ONLY" }, { secret: SECRET }),
      issueResearchReceipt("study_audit", { id: secondary, doi: secondary, status: "complete_no_unresolved_fields" }, { secret: SECRET }),
    ];
    const card = {
      ...CARD, question, usual_answer: "A general answer might only mention restraint switching.",
      public_value: { scope: "public", who_else: "Readers evaluating child-restraint rules",
        what_it_changes: "The primary fertility association matters separately from substitution." },
      topic: { key: "fictional-restraint-policy", label: "Child-restraint policy" },
      open_leads: ["Read the eventual journal version separately."],
      findings: [
        { ...CARD.findings[0], claim: primaryQuote, answer_quote: primaryQuote, certainty: "low",
          applies_to: "Towns in the model", sources: [primary], tags: [], kind: "harm", subject: "Child-restraint rule",
          direction: "harm", numbers: [], why_not_usual: "Restraint changes are not the only result.",
          what_would_change_it: "Independent estimates and a full method audit." },
        { ...CARD.findings[0], claim: secondaryQuote, answer_quote: secondaryQuote, certainty: "moderate",
          applies_to: "Towns in the working paper", sources: [secondary], tags: ["full_text_read"], kind: "effect",
          subject: "Child-restraint rule", direction: "descriptive", numbers: [],
          why_not_usual: "The restraint switching is separately quantified.",
          what_would_change_it: "Independent data and the later publication's own reading." },
      ],
    };
    const dossier = {
      ...DOSSIER, question, topic: { key: "fictional-restraint-policy", name: "Child-restraint policy" },
      value: { saves_work: "substantial", adds: ["f1", "f2"], reason: "Two distinct model estimates and their limitations." },
      studies: [
        { id: "s1", identifiers: [primary], kind: "human_observational", decision: "used" },
        { id: "s2", identifiers: [secondary], kind: "human_observational", decision: "used" },
      ],
      results: [
        { id: "r1", study: "s1", outcome: "Subsequent birth", comparator: "Towns without the rule", direction: "harm",
          certainty: "low", figure: { kind: "value", value: -6, unit: "percentage points", measure: "adjusted difference" },
          provenance: "reported" },
        { id: "r2", study: "s2", outcome: "Restraint switching", comparator: "Towns without the rule", direction: "unclear",
          certainty: "moderate", figure: { kind: "value", value: 12, unit: "percentage points", measure: "difference" },
          provenance: "reported" },
      ],
      findings: [
        { id: "f1", claim: primaryQuote, certainty: "low", kind: "harms", applies_to: "Towns in the model", rests_on: ["r1"],
          what_would_change_it: "Independent estimates and a full method audit.", importance: "decision_changing", card_finding: 1 },
        { id: "f2", claim: secondaryQuote, certainty: "moderate", kind: "mixed", applies_to: "Towns in the working paper",
          rests_on: ["r2"], what_would_change_it: "The separately read publication.", importance: "decision_changing", card_finding: 2 },
      ],
      open_trails: ["Read the eventual journal version separately."],
    };
    const publications = new InMemoryAtlasPublicationStore();
    const github = new FakeGitHub();
    const library = new FindingsSaveService({
      receiptSecret: () => SECRET,
      limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
      queue: new GitHubFindingsQueue({ tokenProvider: { getToken: async () => "synthetic-findings-token" },
        fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
      protocols: async () => [], version: "0.1.0", build: "0123abc",
      publisher: new AtlasCardPublisher({ store: publications, showOnPages: true }),
    });
    const store = new InMemoryResearchDossierStore();
    const service = await accessService();
    const source = new InMemoryAtlasPageSource({ publications });
    const finalize = finalizeTool({ researchContributorAccessService: service, findingsLibrary: true,
      researchDossiers: store, atlasLookupSource: source,
      findingsKeep: async () => ({ status: "not_kept", reason: "not_available" }),
      findingsSave: async (input, context) => {
        if (!saveCard) return { status: "not_saved", reason_code: "queue_service_unavailable", retryable: false };
        const saved = await library.save(input, context);
        await library.publicationsSettled();
        return saved;
      } });
    const initial = {
      ...call(), research_target: question, not_relevant_reason: reason,
      commercial_review_applicability: { status: "not_applicable", reason: "This is interpretation of supplied policy estimates." },
      receipts: asReturned, key_sources: [
        { id: primary, status: "lead_only", read_depth: "abstract_only", answer_marker: "Abstract" },
        { id: secondary, status: "validated", read_depth: "full_text_audited", answer_marker: "Working paper" },
      ],
      answer_draft: answer, findings_card: card,
    };
    return { primaryQuote, secondaryQuote, unreadVersion, answer, asReturned, dossier, github, store, service, source, finalize, initial };
  }

  // W53: these two advisory mechanisms were built in separate drafts. Exercise both in the same passing call.
  it.each(["off", "dev"])("keeps material-card coverage and magnitude declarations advisory together (%s)", async (mode) => {
    vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", mode);
    try {
      const { primaryQuote, dossier, service, store, github, finalize, initial } = await materialFindingsCase();
      vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("auth0|free"));
      const card = { ...initial.findings_card, findings: [initial.findings_card.findings[1]!] };
      const omitted = { ...dossier, findings: [
        { ...dossier.findings[0]!, card_finding: "none" },
        { ...dossier.findings[1]!, card_finding: 1 },
      ] };
      const directionOnly = "The fictional working paper also reports shorter journeys.";
      const answer = initial.answer_draft + "\n\n" + directionOnly;
      const result = await finalize({ ...initial, answer_draft: answer, findings_card: card, later_inputs: {
        // W55: a dev check that saves must declare its app's readings; this fixture exercises the saving path.
        ...(mode === "dev" ? { ai_readings: "caller" } : {}),
        research_dossier: omitted, effect_review: { claims: [{
          source: initial.key_sources[1]!.id, claim: "shorter journeys", passage: directionOnly, state: "unresolved",
        }] },
      } });
      const checked = result.structuredContent as Record<string, any>;
      expect(checked.status).toBe("ready_with_limits");
      expect(checked.checked_answer).toBe(answer + "\n\nHow each study was read: abstract only; full text read, methods audited by AskRigor.");
      expect(checked.next_steps).toEqual([]);
      expect(checked.round).toMatchObject({ number: 1 });
      expect(checked.notes).toEqual(expect.arrayContaining([
        expect.stringContaining("Card coverage not established:"),
        expect.stringContaining("Effect magnitude review:"),
      ]));
      expect(checked.notes.find((n: string) => n.startsWith("Card coverage not established")))
        .toContain("or authorize another check.");
      expect(checked.notes.find((n: string) => n.startsWith("Effect magnitude review:")))
        .toContain("no change to this checked draft or additional check");
      expect(checked.findings_card).toMatchObject({ status: "checked", saved: { status: "saved" } });
      expect(checked.research_dossier).toMatchObject({ status: "saved", visibility: "private_review" });
      expect(github.issues[0]?.body).not.toContain(primaryQuote);
      expect(store.snapshot()).toHaveLength(1);
      if (process.env.ASKRIGOR_PRINT_W53_COMBINED === "1") console.log("W53-COMBINED " + JSON.stringify(result));
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("reports the omitted primary fertility finding after the #546 card passes; the dossier alone retains it", async () => {
    const { primaryQuote, secondaryQuote, dossier, github, store, service, source, finalize, initial } =
      await materialFindingsCase();
    const incompleteCard = { ...initial.findings_card, findings: [initial.findings_card.findings[1]!] };
    // The checked answer and the dossier declare both findings, but the card omits the primary one.
    const incompleteDossier = { ...dossier, findings: [
      { ...dossier.findings[0]!, card_finding: "none" },
      { ...dossier.findings[1]!, card_finding: 1 },
    ] };
    const result = await finalize({ ...initial, findings_card: incompleteCard,
      later_inputs: { research_dossier: incompleteDossier } });
    const passed = result.structuredContent as Record<string, any>;
    expect(passed.status).toBe("ready_with_limits");
    expect(passed.finalization_receipt).toBeTypeOf("string");
    expect(passed.findings_card).toMatchObject({ status: "checked", saved: { status: "saved" } });
    expect(passed.research_dossier).toMatchObject({ status: "saved", visibility: "private_review" });
    const note = passed.notes.find((n: string) => n.startsWith("Card coverage not established"));
    expect(note).toContain("Declared not on the saved card: findings[0].card_finding");
    expect(note).not.toContain("findings[1].card_finding");
    expect(note).toContain("does not change the checked answer or saved card, or authorize another check.");
    expect(passed.next_steps).toEqual([]);
    expect(passed.findings_card.problems.join(" ")).not.toContain("call finalize_research once more");
    expect(github.issues).toHaveLength(1);
    expect(github.issues[0]?.body).toContain(secondaryQuote);
    expect(github.issues[0]?.body).not.toContain(primaryQuote);
    const published = await loadAtlasFinding(source, "P-1001");
    expect(published?.finding.claim).toBe(secondaryQuote);
    expect(published?.siblings).toHaveLength(0);
    const read = await store.readVersion(service.accountKeyForSubject("auth0|free"), store.snapshot()[0]!.versionId);
    expect(researchDossierDigest(read!.payload)).toBe(read!.payloadSha256);
    expect(read?.payload?.findings).toMatchObject([
      { claim: primaryQuote, certainty: "low" }, { claim: secondaryQuote, certainty: "moderate" },
    ]);

    // Contrast a first pass with no card: only it receives the existing one-more-check reminder.
    const absent = await materialFindingsCase();
    const noCard = await absent.finalize({ ...absent.initial, findings_card: undefined, later_inputs: {
      research_dossier: { ...absent.dossier, findings: absent.dossier.findings.map(finding => ({ ...finding, card_finding: "none" })) },
    } });
    expect(noCard.structuredContent).toMatchObject({ status: "ready_with_limits", findings_card: { status: "absent" },
      research_dossier: { status: "saved" } });
    const missing = noCard.structuredContent as Record<string, any>;
    expect(missing.findings_card.problems.join(" ")).toContain("call finalize_research once more");
    expect(missing.notes.some((n: string) => n.startsWith("Card coverage not established"))).toBe(false);
    expect(absent.github.issues).toEqual([]);

    // A checked but unsaved card is not a saved card either, even with a known card count.
    const unsaved = await materialFindingsCase(false);
    const failedSave = await unsaved.finalize({ ...unsaved.initial, findings_card: incompleteCard,
      later_inputs: { research_dossier: incompleteDossier } });
    expect(failedSave.structuredContent).toMatchObject({ status: "ready_with_limits",
      findings_card: { status: "checked", saved: { status: "not_saved" } }, research_dossier: { status: "saved" } });
    expect((failedSave.structuredContent as Record<string, any>).notes
      .some((n: string) => n.startsWith("Card coverage not established"))).toBe(false);
    expect(unsaved.github.issues).toEqual([]);
  });

  it("preserves the two material findings and their own version depths across a card and dossier, with exact repair", async () => {
    const { primaryQuote, secondaryQuote, unreadVersion, answer, asReturned, dossier, github, store, service, source, finalize, initial } =
      await materialFindingsCase();
    // Intentionally tamper with the secondary receipt (do not create a replacement). This cannot pass.
    const forged = asReturned[2]!.replace("study_audit", "review_audit");
    const failed = await finalize({ ...initial, receipts: [asReturned[0], asReturned[1], forged],
      later_inputs: { research_dossier: dossier } });
    expect(failed.structuredContent?.status).toBe("not_ready");
    expect(failed.structuredContent?.finalization_receipt).toBeUndefined();
    expect(store.snapshot()).toEqual([]);
    expect(github.issues).toEqual([]);

    // The answer needs another check to restore the actual receipt, not a dossier-only retry.
    const badDossier = structuredClone(dossier);
    badDossier.studies[1]!.identifiers = [unreadVersion];
    const withoutCard = { ...initial, findings_card: undefined };
    const open = failed.structuredContent as Record<string, any>;
    const repairedRead = await finalize({ ...withoutCard, carried_state: open.carry_forward, round_token: open.round_token,
      later_inputs: { research_dossier: badDossier } });
    const checked = repairedRead.structuredContent as Record<string, any>;
    // Use the gate's generated reading caveats rather than claiming full access to the abstract.
    const caveats = (checked.caveats ?? []) as string[];
    const nextDraft = checked.status === "not_ready"
      ? [answer, ...caveats.filter((caveat) => !answer.includes(caveat))].join("\n\n") : answer;
    const pass = checked.status !== "not_ready" ? checked :
      (await finalize({ ...withoutCard, answer_draft: nextDraft, carried_state: checked.carry_forward,
        round_token: checked.round_token, later_inputs: { research_dossier: badDossier } })).structuredContent as Record<string, any>;
    expect(pass.status).toBe("ready_with_limits");
    expect(pass.research_dossier).toMatchObject({ status: "insufficient" });
    expect(pass.research_dossier.problems).toEqual(expect.arrayContaining([
      { path: "results[1].study", rule: "result_study_not_read" },
    ]));
    expect(pass.findings_card.problems.join(" ")).toContain("the card belongs to this answer");
    expect(store.snapshot()).toEqual([]);
    expect(github.issues).toEqual([]);

    // The existing missing-card reminder authorizes this check; repair the dossier with it and reuse exact evidence.
    const final = await finalize({ ...initial, answer_draft: nextDraft,
      carried_state: pass.carry_forward, round_token: pass.round_token, later_inputs: { research_dossier: dossier } });
    const result = final.structuredContent as Record<string, any>;
    expect(result.status).toBe("ready_with_limits");
    expect(result.findings_card).toMatchObject({ status: "checked", saved: { status: "saved" } });
    expect(result.research_dossier).toMatchObject({ status: "saved", visibility: "private_review" });
    expect(result.saved_line).toContain("it is not public");
    expect(store.snapshot()).toHaveLength(1);
    const read = await store.readVersion(service.accountKeyForSubject("auth0|free"), store.snapshot()[0]!.versionId);
    expect(researchDossierDigest(read!.payload)).toBe(read!.payloadSha256);
    expect(read?.payload?.findings).toMatchObject([{ claim: primaryQuote, certainty: "low" }, { claim: secondaryQuote, certainty: "moderate" }]);
    expect(read?.payload?.studies).toMatchObject([{ read: "abstract" }, { read: "full_text_audited" }]);
    expect(read?.payload?.open_trails).toEqual(dossier.open_trails);
    expect(github.issues).toHaveLength(1);
    expect(github.issues[0]?.body).toContain(primaryQuote);
    expect(github.issues[0]?.body).toContain(secondaryQuote);
    const first = await loadAtlasFinding(source, "P-1001");
    expect(first?.finding.status.kind).toBe("unreviewed");
    expect(first?.finding.claim).toBe(primaryQuote);
    expect(first?.finding.certainty).toBe("low");
    expect(first?.siblings).toHaveLength(1);
    expect(first?.siblings[0]?.claim).toBe(secondaryQuote);
  });

  it("asks for nothing and saves nothing without the dossiers' store, and refuses a dossier the checks fail", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const without = finalizeTool({ researchContributorAccessService: await accessService() });
    const plain = await without(call({ research_dossier: DOSSIER }));
    expect((plain.structuredContent as Record<string, any>).research_dossier).toBeUndefined();
    const store = new InMemoryResearchDossierStore();
    const finalize = finalizeTool({ researchContributorAccessService: await accessService(), researchDossiers: store });
    const bad = await finalize(call({ research_dossier: { ...DOSSIER, studies: [{ ...DOSSIER.studies[0], identifiers: ["PMID 12345678"] }] } }));
    const structured = bad.structuredContent as Record<string, any>;
    expect(structured.status).toBe("ready_with_limits");
    expect(structured.research_dossier).toMatchObject({ status: "insufficient", problems: [
      { path: "results[0].study", rule: "result_study_not_read" }, { path: "findings[0]", rule: "finding_without_backing" }] });
    expect(structured.notes.some((note: string) => note.startsWith("Research dossier not saved"))).toBe(true);
    expect(store.snapshot()).toEqual([]);
    // A short look-up that sends no dossier gets no line about one.
    const none = await finalize(call());
    expect((none.structuredContent as Record<string, any>).research_dossier).toBeUndefined();
  });
});

describe("forget_card erases the research thread's dossiers (AskRigor#477 stage 1)", () => {
  const OWNER = "auth0|research-dossier-owner";
  const ALICE = { contributor: "a".repeat(64), target: "a1a1a1a1a1a1" };

  it("erases the dossiers saved with the forgotten card's research thread, and leaves another thread's", async () => {
    const github = new FakeGitHub();
    const tokenProvider = { getToken: async () => "synthetic-findings-token" };
    const clock = () => NOW;
    const library = new FindingsSaveService({
      receiptSecret: () => SECRET,
      limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
      queue: new GitHubFindingsQueue({ tokenProvider, fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
      protocols: async () => [{ name: "HRP", version: "20.6.42", sha256: sha256("synthetic-hrp") }],
      version: "0.1.0",
      build: "0123abc",
      now: clock,
    });
    const card = findingsCardSchema.parse(VELMOR_CARD);
    const saved = await library.save({
      findings_card: VELMOR_CARD,
      contributor: ALICE.contributor,
      finalization_receipt: issueResearchReceipt("finalization", {
        status: "ready", depth: "standard", target: ALICE.target, findings: findingsCardDigest(card),
        bases: ["full_text_audit", "none"],
      }, { secret: SECRET, now: clock }),
    }, { surface: "/mcp/claude", toolCatalogSha256: "c".repeat(64) });
    expect(saved.card_id).toBe("ARF-0042");

    const dossiers = new InMemoryResearchDossierStore();
    let sequence = 0;
    const base = {
      inputSha256: "1".repeat(64), payload: { schema: "askrigor.research-dossier.v1" }, payloadSha256: "2".repeat(64),
      identifiers: [{ scheme: "pmid" as const, value: "11111111" }], expectedPreviousVersionId: null, at: NOW,
    };
    await dossiers.append({ ...base, accountKey: ALICE.contributor, dossierKey: "d".repeat(64),
      threadKey: findingsThreadKey(SECRET, ALICE.contributor, ALICE.target), requestKey: "3".repeat(64), cardNumber: null,
      versionId: deterministicUuid(`forget-dossier:${sequence++}`) });
    await dossiers.append({ ...base, accountKey: "b".repeat(64), dossierKey: "e".repeat(64),
      threadKey: findingsThreadKey(SECRET, "b".repeat(64), "b2b2b2b2b2b2"), requestKey: "4".repeat(64), cardNumber: null,
      versionId: deterministicUuid(`forget-dossier:${sequence++}`) });

    const atlas = new AtlasReview({
      store: new InMemoryAtlasReviewStore(),
      reader: new InMemoryAtlasCanonicalStore({ now: () => NOW.toISOString() }),
      inbox: new GitHubFindingsReview({ tokenProvider, fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
      version: "0.1.0",
      build: "0123abc",
      protocols: async () => [],
      now: clock,
      newIntentId: () => deterministicUuid(`forget-dossier-intent:${sequence++}`),
      sourceCheckCache: new AtlasSourceCheckCache(),
      dossiers,
    });
    const handler = createResearchContributionReviewHandler({
      allowedReviewerSubjects: new Set([OWNER]),
      atlas: { enabled: true, review: atlas, providers: () => ({}) as never },
    });
    const result = await handler({ action: "forget_card", card: "ARF-0042" }, {
      authInfo: { token: "t", clientId: "c", scopes: ["cases:review"], expiresAt: Math.floor(Date.now() / 1_000) + 600,
        extra: { subject: OWNER } },
    } as never);
    const structured = researchContributionReviewOutputSchema.parse(result.structuredContent) as Record<string, any>;
    expect(structured.ok).toBe(true);
    const text = (result.content as Array<{ text: string }>).map(({ text: line }) => line).join("\n");
    expect(text).toContain("1 version of its research dossier is erased too.");
    expect(dossiers.snapshot().map(({ dossierNumber, erased }) => [dossierNumber, erased]))
      .toEqual([["ARD-0001", true], ["ARD-0002", false]]);
  });
});

describe("the dossier store's input limits", () => {
  it("takes a dossier at its limits, whose studies' identifiers and aliases can pass 200, and refuses more than 400", async () => {
    const store = new InMemoryResearchDossierStore();
    const identifiers = Array.from({ length: 320 }, (_, index) => ({ scheme: "pmid" as const, value: String(10000000 + index) }));
    const base = {
      accountKey: ACCOUNT, dossierKey: "d".repeat(64), threadKey: "e".repeat(64), requestKey: "1".repeat(64),
      inputSha256: "2".repeat(64), payload: { schema: "askrigor.research-dossier.v1" }, payloadSha256: "3".repeat(64),
      cardNumber: null, expectedPreviousVersionId: null, at: NOW,
    };
    expect((await store.append({ ...base, identifiers, versionId: deterministicUuid("limits:1") })).outcome).toBe("inserted");
    await expect(store.append({ ...base, requestKey: "4".repeat(64), inputSha256: "5".repeat(64),
      identifiers: [...identifiers, ...identifiers.slice(0, 81)], versionId: deterministicUuid("limits:2") }))
      .rejects.toThrow("RESEARCH_DOSSIER_INPUT_INVALID");
  });
});

import { dossierReportBinding } from "../apps/research-mcp/src/findings/dossier-report.js";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  InMemoryResearchDossierStore, RESEARCH_USE_NOTICE_VERSION, deterministicUuid,
  type ResearchDossierPublisher,
} from "@askrigor/evidence-repository";
import {
  AUTOMATIC_DOSSIER_GUARDS, automaticDossierRequest, recheckAutomaticDossier, researchDossierDigest, saveResearchDossier,
  type ResearchDossierSaveRequest,
} from "../apps/research-mcp/src/findings/dossier.js";
import { archiveProgress, dossierPermission, pairedArchive } from "../apps/research-mcp/src/findings/automatic-publication.js";
import { publicDossierOf } from "../apps/research-mcp/src/findings/dossier-publication.js";
import { findingsThreadKey } from "../apps/research-mcp/src/findings/service.js";
import {
  discoveryQueryDigest, issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest,
  type ResearchReceiptClaims, type ResearchReceiptKind,
} from "../apps/research-mcp/src/research-receipts.js";

// Synthetic research only. None of these identifiers names a source we contacted.
const epoch = deterministicUuid("automatic-test-grant");
const versionId = deterministicUuid("automatic-test-version");
const accountKey = "c".repeat(64);
const secret = "automatic-dossier-fixture-secret-that-stays-local";
const target = researchTargetDigest("Two ways of taking a break");
const now = () => new Date("2026-12-20T12:00:00.000Z");
const ago = (seconds: number) => new Date(now().getTime() - seconds * 1000);
function sign(kind: ResearchReceiptKind, claims: ResearchReceiptClaims, seconds = 0) {
  return issueResearchReceipt(kind, claims, { secret, now: () => ago(seconds) });
}
const registration = (overrides: ResearchReceiptClaims = {}, seconds = 30) => sign("plain_answer", {
  target, acct: plainAnswerAccountBinding(secret, accountKey), claims: ["synthetic-claim"], ...overrides,
}, seconds);
const query = "break duration and attention";
const evidence = [
  sign("literature_search", { src: "pubmed", q: discoveryQueryDigest([query]), n: 2, ret: 2,
    ids: ["11111111", "22222222"], target }, 20),
  sign("pubmed_record", { pmid: "11111111", abs: "1" }, 10),
];
const finish = (overrides: ResearchReceiptClaims = {}) =>
  sign("finalization", { target, answer: "e".repeat(64), status: "ready", validated: 1, dossier_report: dossierReportBinding(dossier(), "Synthetic checked answer")!, ...overrides });

function dossier() {
  const gap = { status: "not_researched", reason: "Outside this comparison." };
  return {
    scope: "public",
    value: { saves_work: "substantial", quick_answer: "Breaks may improve attention.",
      adds: ["f1"], confidence: "high", reason: "Links a familiar null result to the tested comparison and sample." },
    question: "Did the longer break improve attention?",
    topic: { name: "Rest breaks", key: "rest-breaks", other_names: ["Pauses"], related: ["attention"] },
    names_living_people: false,
    searches: [{ id: "q1", database: "pubmed", query }],
    studies: [
      { id: "s1", kind: "human_trial", population: "Adults", participants: 80,
        identifiers: ["11111111"], decision: "used", comparator: "Shorter break" },
      { id: "s2", kind: "animal", identifiers: ["22222222"], decision: "set_aside",
        decision_reason: "Different population." },
    ],
    results: [{ id: "r1", study: "s1", outcome: "Attention", direction: "no_difference", certainty: "moderate",
      comparator: "Shorter break", group_sizes: { option: 37, comparator: 39 } }],
    findings: [{ id: "f1", kind: "no_difference", importance: "context", certainty: "moderate",
      applies_to: "Adults", population_key: "adults", claim: "No clear difference in attention was detected.",
      rests_on: ["r1"], what_would_change_it: "A larger trial with complete follow-up." }],
    coverage: { benefits: { status: "entries" }, null_results: { status: "entries" }, harms: gap,
      conflicts: gap, mainstream_options: gap, people_reports: gap },
    open_trails: ["Longer follow-up."],
    research_report: {executive_summary:"No clear difference in attention was detected.",methods:["Compare the measured result."],checks:["Check group sizes."],interpretation:"No clear difference was detected.",limitations:["Incomplete follow-up."],source_refs:[]},
  };
}

function request(overrides: Partial<ResearchDossierSaveRequest> = {}): ResearchDossierSaveRequest {
  return {
    automatic: "contributor", publicationEpoch: epoch, publicationSince: ago(40).toISOString(),
    dossier: { given: true, value: dossier() }, callSavingOff: false,
    account: { accountKey, mode: "FREE_CONTRIBUTOR", noticeVersion: RESEARCH_USE_NOTICE_VERSION, findingsSave: true },
    shortLookup: false, validatedSources: 1, finalizationReceipt: finish(),
    receipts: [registration(), ...evidence], secret, now, atlasReuse: [], cardId: undefined, commentsRead: false,
    privacyReading: async () => ({ status: "pass" }), versions: { askrigor: "1.0.0", build: "fixture" },
    newVersionId: () => versionId, ...overrides,
  };
}

describe("prospective research collection before publication", () => {
  it("keeps caller-computed dataset-only research on the dossier path, not a provisional paired card", () => {
    const value = {...dossier(), studies: [], dataset_reports: [{ id: "data", evidence: { test: true } }]};
    const input = { later_inputs: { research_dossier: value } };
    const permission = {route: "owner" as const, epoch, since: ago(40).toISOString()};
    expect(pairedArchive(permission, input, false)).toMatchObject({datasetOnly: true, defer: true});
    expect(pairedArchive(permission, {...input, later_inputs: {research_dossier: {...value, studies: [{}]}}}, false))
      .toMatchObject({datasetOnly: false, defer: true});
    expect(pairedArchive({route: "off"}, input, false)).toMatchObject({datasetOnly: false});
  });

  it("preserves the own-reader policy and fails closed if it is unavailable or changes during a granted run", async () => {
    const account = request().account!;
    const publicationConsent = vi.fn(async () => ({route: "owner" as const, epoch, since: ago(40).toISOString()}));
    const readerCommand = vi.fn(async () => ({status: "reader_enrolled"}));
    const store = Object.assign(new InMemoryResearchDossierStore(), { publicationConsent, readerCommand });
    expect(await dossierPermission(store, account, false)).toEqual({route: "off"});
    expect(publicationConsent).not.toHaveBeenCalled();
    readerCommand.mockResolvedValueOnce({status: "ordinary"});
    expect(await dossierPermission(store, account, false)).toMatchObject({route: "owner", epoch});
    readerCommand.mockRejectedValueOnce(new Error("unavailable"));
    expect(await dossierPermission(store, account, false)).toEqual({route: "unavailable"});
    const privacyReading = vi.fn(async () => ({status: "pass" as const}));
    expect((await saveResearchDossier(store, request({automatic: "owner", privacyReading})))?.disposition)
      .toMatchObject({status: "unavailable"});
    expect(privacyReading).not.toHaveBeenCalled();
    expect(store.versionPayload(versionId)).toBeUndefined();
  });

  it("ends the complete final-check line at a YouTube refusal, even with paired findings", async () => {
    const value = dossier();
    Object.assign(value.findings[0]!, { draws_on_youtube_comments: true });
    const refused = await saveResearchDossier(new InMemoryResearchDossierStore(),
      request({ dossier: { given: true, value }, commentsRead: true }));
    const line = "The answer check stands. A YouTube refusal is final for this research. Leave the dossier unsaved.";
    expect(refused?.note).toContain("A YouTube refusal is final");
    expect(archiveProgress(refused!.disposition, false)).toBe(line);
    expect(archiveProgress(refused!.disposition, true)).toBe(line + " Associated findings remain unpublished.");
    // The complete assessment can include a refusal past the response's 50 problems.
    expect(archiveProgress({ ...refused!.disposition, problems: [{ path: "studies", rule: "shape" }] }, false)).toBe(line);
    for (const rule of ["youtube_comment_material", "youtube_reference", "held_card_finding"]) {
      expect(archiveProgress({ status: "insufficient", reason: "checks_failed",
        problems: [{ path: "findings[1].draws_on_youtube_comments", rule }] }, false)).toBe(line);
    }
    expect(archiveProgress({ status: "insufficient", reason: "checks_failed",
      problems: [{ path: "studies", rule: "shape" }] }, false)).toContain("Return the corrected dossier");
  });

  it("retains useful routine work only for the designated owner, without changing the AI's assessment", async () => {
    const store = new InMemoryResearchDossierStore();
    const input = dossier();
    input.value.saves_work = "some";
    const submitted = { given: true as const, value: input };
    const ordinary = await saveResearchDossier(store, request({ dossier: submitted }));
    expect(ordinary?.disposition?.reason).toBe("value_not_substantial");
    const owner = await saveResearchDossier(store, request({ dossier: submitted, automatic: "owner" }));
    expect(owner?.disposition?.status).toBe("saved");
    const read = await store.readVersion(accountKey, versionId);
    expect(read?.payload).toMatchObject({ scope: "public", value: { saves_work: "some", adds: ["f1"] },
      stamp: { research_started_at: ago(30).toISOString(), publication_epoch: epoch, privacy_reading: "pass" } });
    input.value.saves_work = "none";
    expect((await saveResearchDossier(store, request({ dossier: submitted, automatic: "owner" })))?.disposition)
      .toMatchObject({ status: "insufficient", reason: "value_none" });
  });

  it("collects an ordinary synthesis without a novel finding, keeping the denominator and exclusions", async () => {
    const store = new InMemoryResearchDossierStore();
    const first = await saveResearchDossier(store, request());
    expect(first?.disposition?.status).toBe("saved");
    expect((await store.readVersion(accountKey, versionId))?.payload).toMatchObject({
      searches: [{ records_found: 2 }],
      studies: [{ read: "abstract", participants: 80 }, { read: "found_in_search", decision_reason: "Different population." }],
      results: [{ direction: "no_difference", group_sizes: { option: 37, comparator: 39 } }],
      findings: [{ importance: "context", rests_on: ["r1"] }],
    });
    expect((await saveResearchDossier(store, request()))?.disposition?.status).toBe("duplicate");
  });

  it("keeps only server-prepared exact card binding metadata in a held private dossier", async () => {
    const cardSha256 = "a".repeat(64);
    const receipt = finish({ findings: cardSha256 });
    const binding = { cardSha256, recordSha256: "b".repeat(64),
      receiptSha256: createHash("sha256").update(receipt).digest("hex"),
      thread: findingsThreadKey(secret, accountKey, target), safety: [1] };
    for (const prepared of [binding, {...binding, thread: "f".repeat(64)}, {...binding, receiptSha256: "f".repeat(64)},
      {...binding, cardSha256: "f".repeat(64)}, {...binding, safety: [6]}, undefined]) {
      const store = new InMemoryResearchDossierStore();
      const result = await saveResearchDossier(store, request({
        finalizationReceipt: receipt,
        resolveCard: async () => undefined,
        pendingCardBinding: () => prepared,
      }));
      expect(result?.disposition?.status).toBe("saved");
      const privatePayload = store.versionPayload(versionId)!;
      expect(privatePayload).toHaveProperty("stamp.card_pending", true);
      if (prepared === binding) {
        const { safety, ...expected } = binding;
        expect(privatePayload).toHaveProperty("stamp.pending_card", expected);
        expect(privatePayload).toHaveProperty("stamp.card_safety_findings", safety);
        expect(JSON.stringify(publicDossierOf(privatePayload))).not.toContain(binding.recordSha256);
        expect(JSON.stringify(publicDossierOf(privatePayload))).not.toContain(binding.receiptSha256);
      } else {
        expect(privatePayload).not.toHaveProperty("stamp.pending_card");
        expect(privatePayload).not.toHaveProperty("stamp.card_safety_findings");
      }
    }
  });

  it("replays a pending checked save without replacing its first recoverable record with a later timestamp", async () => {
    const store = new InMemoryResearchDossierStore();
    const cardSha256 = "a".repeat(64);
    const receipt = finish({ findings: cardSha256 });
    const binding = { cardSha256, recordSha256: "b".repeat(64),
      receiptSha256: createHash("sha256").update(receipt).digest("hex"),
      thread: findingsThreadKey(secret, accountKey, target), safety: [] };
    const pending = request({ finalizationReceipt: receipt, resolveCard: async () => undefined,
      pendingCardBinding: () => binding });
    expect((await saveResearchDossier(store, pending))?.disposition).toMatchObject({status: "saved", version: 1});
    expect((await saveResearchDossier(store, request({ ...pending,
      pendingCardBinding: () => ({ ...binding, recordSha256: "d".repeat(64) }),
      newVersionId: () => deterministicUuid("duplicate-pending"),
    })))?.disposition).toMatchObject({status: "duplicate", version: 1});
    expect(store.versionPayload(versionId)).toHaveProperty("stamp.pending_card.recordSha256", binding.recordSha256);
    const changed = finish({findings: "f".repeat(64)});
    expect((await saveResearchDossier(store, request({...pending, finalizationReceipt: changed,
      pendingCardBinding: () => ({ ...binding, cardSha256: "f".repeat(64),
        receiptSha256: createHash("sha256").update(changed).digest("hex") }),
      newVersionId: () => deterministicUuid("new-pending")})))?.disposition).toMatchObject({status: "saved", version: 2});
  });

  it("never replays an earlier private version through a newer grant", async () => {
    const store = new InMemoryResearchDossierStore();
    const unconsented = await saveResearchDossier(store, request({automatic:undefined,prepareOwnerCopy:true}));
    expect(unconsented?.disposition).toMatchObject({status:"consent_blocked",reason:"notice_not_current"});
    const {research_report: _report, ...legacy} = dossier();
    const first = await saveResearchDossier(store, request({ automatic: undefined, prepareOwnerCopy: true, dossier:{given:true,value:legacy} }));
    expect(first?.disposition).toMatchObject({ status: "saved", version: 1 });
    expect(store.versionPayload(versionId)).not.toHaveProperty("scope");
    const second = await saveResearchDossier(store, request({ newVersionId: () => deterministicUuid("next") }));
    expect(second?.disposition).toMatchObject({ status: "saved", version: 2 });
    const renewed = request({ publicationEpoch: deterministicUuid("renewed"), newVersionId: () => deterministicUuid("renewed-version") });
    expect((await saveResearchDossier(store, renewed))?.disposition).toMatchObject({ status: "saved", version: 3 });
    expect((await saveResearchDossier(store, renewed))?.disposition).toMatchObject({ status: "duplicate", version: 3 });
  });

  it("returns a repair with no raw material and makes an omitted dossier independent of a checked answer", async () => {
    const store = new InMemoryResearchDossierStore();
    const result = await saveResearchDossier(store, request({ dossier: { given: false } }));
    expect(result?.disposition).toMatchObject({ status: "not_sent", reason: "dossier_missing",
      problems: [{ path: "later_inputs.research_dossier", rule: "dossier_missing" }] });
    expect(result?.note).toContain("1 verified literature search");
    expect(result?.note).toContain("same target");
    expect(result?.note).not.toContain(query);
    expect(result?.note).not.toContain(accountKey);
    expect(result?.note).not.toContain(registration());
    expect(store.snapshot()).toEqual([]);
    expect(automaticDossierRequest("owner")).toContain("routine results");
    expect(automaticDossierRequest("contributor")).toContain("facts can all be familiar");
    expect(AUTOMATIC_DOSSIER_GUARDS).toContain("original target and receipts");
    expect(AUTOMATIC_DOSSIER_GUARDS).toContain("A YouTube refusal is final");
    expect(AUTOMATIC_DOSSIER_GUARDS).not.toContain("Never retry automatically");
  });

  it("never authorizes prior, foreign, post-hoc or unsigned registrations or grants", async () => {
    for (const overrides of [
      { receipts: evidence },
      { receipts: [registration({ acct: "another" }), ...evidence] },
      { receipts: [registration({ target: "another" }), ...evidence] },
      { receipts: [registration({}, 5), ...evidence] },
      { receipts: [registration() + "x", ...evidence] },
      { publicationSince: ago(25).toISOString() },
      { publicationSince: "invalid" },
      { publicationEpoch: undefined },
    ]) {
      const store = new InMemoryResearchDossierStore();
      expect((await saveResearchDossier(store, request(overrides)))?.disposition)
        .toMatchObject({ status: "consent_blocked", reason: "no_prospective_registration" });
      expect(store.snapshot()).toEqual([]);
    }
  });

  it("does not save a lookup, an evaluation, private research or a run without checked sources", async () => {
    const store = new InMemoryResearchDossierStore();
    for (const overrides of [
      { shortLookup: true }, { validatedSources: 0 }, { callSavingOff: true }, { finalizationReceipt: finish({ fs: "off" }) },
      { dossier: { given: true as const, value: { scope: "personal_only" } } },
      { account: { ...request().account!, mode: "PAID_PRIVATE" as const } },
      { account: { ...request().account!, findingsSave: false } },
    ]) {
      await saveResearchDossier(store, request({ ...overrides, automatic: "owner" }));
      expect(store.snapshot()).toHaveLength(0);
    }
  });

  it("locates missing evidence, incorrect denominators and unsupported value claims before any write", async () => {
    const store = new InMemoryResearchDossierStore();
    const cases: Array<[string, (input: ReturnType<typeof dossier>) => void]> = [
      ["value_incomplete", (d) => { d.value.adds = []; }],
      ["value_incomplete", (d) => { Reflect.deleteProperty(d.value, "reason"); }],
      ["unknown_reference", (d) => { d.value.adds = ["missing"]; }],
      ["comparison_sizes_missing", (d) => { Reflect.deleteProperty(d.results[0]!, "group_sizes"); }],
      ["outcome_larger_than_study", (d) => { d.results[0]!.group_sizes.option = 90; }],
      ["study_set_aside", (d) => { d.studies[0]!.decision = "set_aside"; d.studies[0]!.decision_reason = "Excluded."; }],
      ["finding_rests_on_unread_study", (d) => { d.studies[1]!.decision = "used"; }],
      ["search_not_in_receipts", (d) => { d.searches[0]!.query = "other search"; }],
    ];
    for (const [rule, alter] of cases) {
      const value = dossier();
      alter(value);
      const result = await saveResearchDossier(store, request({ dossier: { given: true, value } }));
      expect(result?.disposition?.problems?.map((p) => p.rule), rule).toContain(rule);
      expect(store.snapshot()).toHaveLength(0);
    }
  });

  it("repairs verified PubMed and DOI links on the server and reads the corrected text before saving", async () => {
    const store = new InMemoryResearchDossierStore();
    const input = dossier();
    const original = input.findings[0]!.claim;
    const reason = input.value.reason;
    const doi = "10.1234/breaks.81";
    input.studies[0]!.identifiers.push(doi);
    input.findings[0]!.claim += " https://pubmed.ncbi.nlm.nih.gov/11111111/";
    input.value.reason += " https://doi.org/" + doi;
    const privacyReading = vi.fn<NonNullable<ResearchDossierSaveRequest["privacyReading"]>>(async () => ({ status: "pass" }));
    const run = request({ dossier: { given: true, value: input }, privacyReading,
      receipts: [registration(), ...evidence, sign("pubmed_record", { pmid: "11111111", doi, abs: "1" }, 9)] });
    expect((await saveResearchDossier(store, run))?.disposition?.status).toBe("saved");
    expect(privacyReading).toHaveBeenCalledOnce();
    expect(privacyReading).toHaveBeenCalledWith(expect.arrayContaining([
      { path: "findings[0].claim", text: original + " PMID:11111111" },
      { path: "value.reason", text: reason + " DOI:" + doi },
    ]));
    expect(store.versionPayload(versionId)).toMatchObject({
      findings: [{ claim: original + " PMID:11111111", rests_on: ["r1"] }],
      value: { reason: reason + " DOI:" + doi }, stamp: { privacy_reading: "pass" },
    });
    expect(input.findings[0]!.claim).toContain("https://");
    expect((await saveResearchDossier(store, run))?.disposition?.status).toBe("duplicate");
  });

  it("does not change the question, unverifiable links, extensions or adjacent personal text", async () => {
    const store = new InMemoryResearchDossierStore();
    const pmid = "https://pubmed.ncbi.nlm.nih.gov/11111111/";
    const doi = "10.1234/breaks.81";
    const link = "https://doi.org/" + doi;
    const receipts = [registration(), ...evidence, sign("pubmed_record", { pmid: "11111111", doi, abs: "1" }, 9)];
    const privacyReading = vi.fn<NonNullable<ResearchDossierSaveRequest["privacyReading"]>>(async () => ({ status: "pass" }));
    for (const token of [
      pmid + "?q=example", pmid + "#name", pmid + "contact", pmid + ".", pmid + " 56", pmid + " (789)",
      pmid + " - 456", "123 " + pmid, pmid.replace("11111111", "011111111"), pmid.replace("pubmed", "pubm\u0435d"),
      pmid.replace(".gov", ".gov.example"), "prefix" + pmid, pmid.replace("11111111", "22222222"),
      link + "?tracking=1", link + "#extra", link + "2", link + "/extra", link + "%20", link + "\u200b",
      link.replace(".org", ".org:443"), link.replace("doi.org", "d\u03bfi.org"), "My diagnosis " + pmid,
    ]) {
      const input = dossier();
      input.studies[0]!.identifiers.push(doi);
      input.findings[0]!.claim += " " + token;
      const result = await saveResearchDossier(store, request({ dossier: { given: true, value: input }, receipts, privacyReading }));
      expect(result?.disposition?.status, token).toBe("insufficient");
    }
    const question = dossier();
    question.question += " " + pmid;
    const missing = dossier();
    missing.findings[0]!.claim += " " + link; // The receipt signed this DOI but no study declared it.
    for (const value of [question, missing]) {
      const result = await saveResearchDossier(store, request({ dossier: { given: true, value }, receipts, privacyReading }));
      expect(result?.disposition?.status).toBe("insufficient");
    }
    expect(privacyReading).not.toHaveBeenCalled();
    expect(store.snapshot()).toEqual([]);
  });

  it("never overrides an independent privacy refusal on the corrected dossier", async () => {
    const store = new InMemoryResearchDossierStore();
    const input = dossier();
    input.value.quick_answer += " https://pubmed.ncbi.nlm.nih.gov/11111111/";
    const privacyReading = vi.fn<NonNullable<ResearchDossierSaveRequest["privacyReading"]>>(async () =>
      ({ status: "refuse", path: "value.quick_answer", reason: "personal_health_story" }));
    const result = await saveResearchDossier(store, request({ dossier: { given: true, value: input }, privacyReading }));
    expect(result?.disposition?.reason).toBe("privacy_reading");
    expect(privacyReading).toHaveBeenCalledOnce();
    expect(store.snapshot()).toEqual([]);
  });


  it("recovers a transient privacy error and ambiguous write once with the identical checked version", async () => {
    const store = new InMemoryResearchDossierStore();
    const append = store.append.bind(store);
    const writes = vi.spyOn(store, "append").mockImplementationOnce(async (input) => {
      await append(input);
      throw new Error("reply lost after commit");
    });
    const reading = vi.fn().mockRejectedValueOnce(new Error("unavailable")).mockResolvedValue({ status: "pass" });
    const result = await saveResearchDossier(store, request({ privacyReading: reading }));
    expect(reading).toHaveBeenCalledTimes(2);
    expect(reading.mock.calls[0]).toEqual(reading.mock.calls[1]);
    expect(writes).toHaveBeenCalledTimes(2);
    expect(writes.mock.calls[0]).toEqual(writes.mock.calls[1]);
    expect(store.snapshot()).toHaveLength(1);
    expect(result?.disposition?.status).toBe("duplicate");
  });

  it("checks current permission again before repeating a failed reading", async () => {
    const store = Object.assign(new InMemoryResearchDossierStore(), {
      publicationConsent: async () => ({ route: "off" as const, epoch: null }),
    });
    const reading = vi.fn().mockResolvedValue({ status: "unavailable", reason: "timeout" });
    expect((await saveResearchDossier(store, request({ privacyReading: reading })))?.disposition?.status)
      .toBe("consent_blocked");
    expect(reading).toHaveBeenCalledTimes(1);
    expect(store.snapshot()).toEqual([]);
  });

  it("never retries a refusal, a disabled reader or a budget denial", async () => {
    for (const verdict of [{ status: "refuse", reason: "contact_details" },
      { status: "unavailable", reason: "daily_budget" }, { status: "unavailable", reason: "off" }]) {
      const store = new InMemoryResearchDossierStore();
      const reading = vi.fn().mockResolvedValue(verdict);
      await saveResearchDossier(store, request({ privacyReading: reading }));
      expect(reading).toHaveBeenCalledTimes(1);
      expect(store.snapshot()).toEqual([]);
    }
  });

  it("keeps a failed privacy reading out of storage, then checks the corrected version on the original receipts", async () => {
    const store = new InMemoryResearchDossierStore();
    const failed = await saveResearchDossier(store, request({ privacyReading: async () =>
      ({ status: "refuse", path: "question", reason: "personal_health_story" }) }));
    expect(failed?.disposition?.reason).toBe("privacy_reading");
    expect(failed?.note).toContain("verified false positive");
    expect(failed?.note).toContain("same target");
    const unavailable = await saveResearchDossier(store, request({ privacyReading: async () =>
      ({ status: "unavailable", reason: "error" }) }));
    expect(unavailable?.note).toContain("signed receipts");
    expect(unavailable?.note).not.toContain("solely");
    await saveResearchDossier(store, request({ privacyReading: undefined }));
    expect(store.snapshot()).toEqual([]);
    const fixed = dossier();
    fixed.question = "How did attention differ by break duration in adults?";
    expect((await saveResearchDossier(store, request({ dossier: { given: true, value: fixed } })))?.disposition?.status)
      .toBe("saved");
  });

  it("binds the checked findings to this version and rejects a different digest before saving", async () => {
    const store = new InMemoryResearchDossierStore();
    const cardSha256 = "f".repeat(64);
    const paired = request({ cardId: "ARF-0037", cardSha256, finalizationReceipt: finish({ findings: cardSha256 }) });
    expect((await saveResearchDossier(store, { ...paired, cardSha256: "a".repeat(64) }))?.disposition?.reason)
      .toBe("card_binding_unconfirmed");
    expect((await saveResearchDossier(store, paired))?.disposition?.status).toBe("saved");
    expect((await store.readVersion(accountKey, versionId))?.payload?.stamp)
      .toMatchObject({ card_number: 37, card_sha256: cardSha256 });
  });

  it("keeps a checked-empty safety list distinct from absent safety information", async () => {
    const cardSha256 = "b".repeat(64);
    for (const marks of [undefined, [], [1]]) {
      const store = new InMemoryResearchDossierStore();
      const input = request({ cardId: "ARF-0046", cardSha256, cardSafetyFindings: marks,
        finalizationReceipt: finish({ findings: cardSha256 }) });
      expect((await saveResearchDossier(store, input))?.disposition?.status).toBe("saved");
      const stamp = store.versionPayload(versionId)?.stamp;
      if (marks === undefined) expect(stamp).not.toHaveProperty("card_safety_findings");
      else expect(stamp).toMatchObject({ card_safety_findings: marks });
    }
    const store = new InMemoryResearchDossierStore();
    for (const invalid of [{ cardId: "ARF-0046" }, { cardSha256 }, { cardSafetyFindings: [] },
      { cardId: "ARF-0046", cardSha256, cardSafetyFindings: [0] }]) {
      const outcome = await saveResearchDossier(store, request({ ...invalid, finalizationReceipt: finish({ findings: cardSha256 }) }));
      expect(outcome?.disposition?.reason).toBe("card_binding_unconfirmed");
    }
    expect(store.snapshot()).toEqual([]);
  });

  it("rechecks a private version by exact identifier, digest and epoch without reconstructing research", async () => {
    const store = new InMemoryResearchDossierStore();
    await saveResearchDossier(store, request());
    const read = await store.readVersion(accountKey, versionId);
    expect(read?.payload).toBeTruthy();
    const publish = vi.fn<ResearchDossierPublisher["publish"]>(async () => ({
      outcome: "published" as const, publicNumber: "D-5213", state: "shown" as const, holdReasons: [], conflictsWith: [],
    }));
    const publisher = { publish, conflictCandidates: async () => [] };
    const retry = { accountKey, versionId, publicationEpoch: epoch, store, publisher, now,
      noticeVersion: RESEARCH_USE_NOTICE_VERSION, payloadSha256: researchDossierDigest(read!.payload) };
    for (const change of [{ payloadSha256: "b".repeat(64) }, { publicationEpoch: deterministicUuid("new grant") },
      { versionId: deterministicUuid("another version") }]) {
      expect((await recheckAutomaticDossier({ ...retry, ...change })).status).toBe("not_published");
    }
    const readback = vi.spyOn(store, "readVersion");
    readback.mockResolvedValueOnce({ ...read!, payloadSha256: "a".repeat(64) });
    expect((await recheckAutomaticDossier(retry)).status).toBe("not_published");
    readback.mockResolvedValueOnce({ ...read!, payload: { ...read!.payload, question: "Changed" } });
    expect((await recheckAutomaticDossier(retry)).status).toBe("not_published");
    readback.mockRejectedValueOnce(new Error("transient"));
    expect((await recheckAutomaticDossier(retry)).status).toBe("unconfirmed");
    readback.mockRestore();
    expect(publish).not.toHaveBeenCalled();
    expect((await recheckAutomaticDossier(retry)).status).toBe("shown");
    expect(publish).toHaveBeenCalledOnce();
    expect(publish.mock.calls[0]![0].payload).not.toHaveProperty("scope");
    const publicText = JSON.stringify(publish.mock.calls[0]![0].payload);
    expect(publicText).not.toContain(epoch);
    expect(publicText).not.toContain(accountKey);
    expect(publicText).not.toContain("automatic-test");
  });
});

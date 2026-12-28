import { afterEach, describe, expect, it, vi } from "vitest";
import type { AtlasPublicationView, DossierPublicationJob } from "@askrigor/evidence-repository";
import * as recording from "../apps/research-mcp/src/research-call-recording.js";
import * as publicationJobs from "../apps/research-mcp/src/findings/dossier-publication-jobs.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { AtlasReview } from "../apps/research-mcp/src/findings/atlas-review.js";
import { researchDossierDigest } from "../apps/research-mcp/src/findings/dossier.js";
import {
  recordMissingDossier, runDossierPublicationJob, startDossierPublicationJobs, type DossierPublicationWorker,
} from "../apps/research-mcp/src/findings/dossier-publication-jobs.js";

// #477. All versions, cards, settings and reader responses are invented. No provider or public page is contacted.
function scenario() {
  const stamp = { publication_epoch: "00000000-0000-4000-8000-000000000010", card_number: 83001, card_sha256: "a".repeat(64) };
  const payload = { scope: "public", stamp, topic: { key: "synthetic" } };
  const digest = researchDossierDigest(payload);
  const job: DossierPublicationJob = {
    lease: "00000000-0000-4000-8000-000000000008", versionId: "00000000-0000-4000-8000-000000000009",
    publicationEpoch: stamp.publication_epoch, versionNumber: 8, dossierNumber: "ARD-9953",
    accountKey: "b".repeat(64), dossierKey: "c".repeat(64), payloadSha256: digest, route: "contributor",
    noticeVersion: "synthetic", cardNumber: stamp.card_number, cardSha256: stamp.card_sha256, holdReasons: [],
    publicNumber: "D-9200", publicVersion: 2, publicState: "shown", topicKey: "synthetic", accepted: false,
  };
  const version = { payload, payloadSha256: digest, dossierNumber: job.dossierNumber, versionNumber: job.versionNumber };
  const row: AtlasPublicationView = {
    publicationNumber: "P-9201", cardNumber: stamp.card_number, cardSha256: stamp.card_sha256, findingNumber: 1,
    state: "unreviewed", atlasNumber: null, heldBecause: null, withdrawnBecause: null, ownerReason: null,
    publishedAt: "2026-12-20T10:00:00Z", stateChangedAt: "2026-12-20T10:00:00Z", cardForgottenAt: null,
    textsErasedAt: null, published: {
      schema: "askrigor.atlas-publication.v2", topic: null, claim: "Synthetic finding", question: "Synthetic question?",
      certainty: "high", applies_to: "Synthetic condition", kind: null, subject: null, subject_type: null,
      direction: null, numbers: null, searches: null, sources: ["Synthetic source"], usual_answer: "Synthetic answer",
      why_not_usual: "Synthetic reason", what_would_change_it: "Synthetic evidence", verified_bases: [],
      saved_on: "2026-12-20", askrigor_version: "synthetic",
    },
  };
  const deps = {
    jobs: {
      claim: vi.fn(async (): Promise<DossierPublicationJob | null> => job),
      confirm: vi.fn(async () => true),
      finish: vi.fn(async () => true),
      summary: vi.fn(async () => [{ stage: "page_missing" as const, count: 2, oldestSeconds: 91 }]),
    },
    store: {
      latestVersion: vi.fn(async () => ({ versionId: job.versionId, versionNumber: 8 })),
      readVersion: vi.fn(async () => version),
    },
    enabled: vi.fn(() => true),
    publish: vi.fn<DossierPublicationWorker["publish"]>(async () => ({ status: "shown", public_id: "D-9200" })),
    verify: vi.fn<NonNullable<DossierPublicationWorker["verify"]>>(async () => ({ status: "verified", url: "https://example.org" })),
    releaseCard: vi.fn<NonNullable<DossierPublicationWorker["releaseCard"]>>(async () => ({
      status: "published", findings: [row],
    })),
    verifyFinding: vi.fn<NonNullable<DossierPublicationWorker["verifyFinding"]>>(async () => ({
      status: "verified", url: "https://example.org/P-9201",
    })),
    onAlert: vi.fn(),
  } satisfies DossierPublicationWorker;
  return { deps, job, version, row };
}

afterEach(() => { vi.useRealTimers(); });

describe("server publication after the research client disconnects", () => {
  it("verifies the stored report before considering a standalone dataset dossier complete", async () => {
    const { deps, job, version } = scenario();
    const research_report = { methods: ["Synthetic method"] };
    const dataset_reports = [{ id: "data", evidence: { count: 5 } }];
    const payload = {...version.payload, stamp: {publication_epoch: job.publicationEpoch}, research_report, dataset_reports};
    const digest = researchDossierDigest(payload);
    Object.assign(job, {cardNumber: null, cardSha256: null, payloadSha256: digest});
    const worker = {...deps, store: {...deps.store, readVersion: async () => ({...version, payload, payloadSha256: digest})}};
    deps.verify.mockResolvedValueOnce({status: "mismatch"});
    expect(await runDossierPublicationJob(worker)).toBe("page_missing");
    expect(deps.verify).toHaveBeenCalledWith(expect.objectContaining({report: {research_report, dataset_reports}}));
    expect(await runDossierPublicationJob(worker)).toBe("verified");
    expect(deps.releaseCard).not.toHaveBeenCalled();
    expect(deps.verifyFinding).not.toHaveBeenCalled();
  });

  it.each(["contributor", "owner"] as const)("applies the developer review rule in the %s worker", async route => {
    const { deps, job, row } = scenario();
    job.route = route;
    const releasePairedCard = vi.fn(async () => ({ status: "published", findings: [row] }));
    // Capture the real HTTP worker callback. No listening socket, sweeps or database operations.
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", job.accountKey);
    vi.stubEnv("ASKRIGOR_RESEARCH_ACCESS_ENABLED", "true");
    vi.stubEnv("ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL", "postgresql://localhost:1/synthetic");
    vi.stubEnv("ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL", Buffer.alloc(32, 1).toString("base64url"));
    const sweep = vi.spyOn(recording, "startResearchCallRecordSweep").mockImplementation(() =>
      setInterval(() => {}, 60000).unref());
    const worker = vi.spyOn(publicationJobs, "startDossierPublicationJobs").mockReturnValue({ stop: vi.fn() });
    let server: ReturnType<typeof createAskRigorHttpServer> | undefined;
    try {
      server = createAskRigorHttpServer({ publicServerEnabled: true, automaticDossiers: true,
        researchDossiers: deps.store as never, researchDossierPublisher: { publish: vi.fn() } as never,
        atlasReview: { releasePairedCard } as never });
      expect(worker).toHaveBeenCalledOnce();
      const releaseCard = worker.mock.calls[0]![0].releaseCard!;
      const outcome = await runDossierPublicationJob({ ...deps, releaseCard });
      expect(deps.verify).toHaveBeenCalledOnce();
      if (route === "contributor") {
        expect(outcome).toBe("card_pending");
        expect(deps.onAlert).toHaveBeenCalledWith(expect.objectContaining({ stage: "card_held" }));
        expect(releasePairedCard).not.toHaveBeenCalled();
        expect(deps.verifyFinding).not.toHaveBeenCalled();
      } else {
        expect(outcome).toBe("verified");
        expect(releasePairedCard).toHaveBeenCalledOnce();
        expect(deps.verifyFinding).toHaveBeenCalledOnce();
      }
    } finally {
      server?.close();
      worker.mockRestore();
      sweep.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it("never even claims a job in an evaluation or when disabled", async () => {
    const { deps } = scenario();
    expect(await runDossierPublicationJob({ ...deps, blind: true })).toBe("idle");
    deps.enabled.mockReturnValue(false);
    expect(await runDossierPublicationJob(deps)).toBe("idle");
    expect(deps.jobs.claim).not.toHaveBeenCalled();
    expect(deps.verifyFinding).not.toHaveBeenCalled();
    expect(deps.verify).not.toHaveBeenCalled();
    expect(deps.publish).not.toHaveBeenCalled();
  });

  it("retries the same authorized version after a write loses its response, with no premature card release", async () => {
    const { deps, job } = scenario();
    job.publicState = undefined;
    job.route = "owner";
    deps.publish.mockRejectedValueOnce(new Error("synthetic private failure"));
    expect(await runDossierPublicationJob(deps)).toBe("retry");
    expect(await runDossierPublicationJob(deps)).toBe("readback");
    expect(deps.publish.mock.calls.map(([item]) => item.versionId)).toEqual([job.versionId, job.versionId]);
    expect(deps.releaseCard).not.toHaveBeenCalled();
    job.publicState = "shown";
    expect(await runDossierPublicationJob(deps)).toBe("verified");
    expect(deps.verify).toHaveBeenCalledWith(expect.objectContaining({
      publicNumber: "D-9200", versionNumber: 2, topicKey: "synthetic", accepted: false,
    }));
    expect(deps.releaseCard).toHaveBeenCalledOnce();
    expect(deps.publish).toHaveBeenCalledTimes(2);
  });

  it.each([
    { reasons: ["safety_review_pending"] },
    { reasons: ["not_high_confidence", "safety_review_pending"] },
    { reasons: ["safety_review_pending", "conflict_check_pending"] },
  ])("binds a late exact card without publishing the pending version held for $reasons", async ({ reasons }) => {
    const { deps, job, version } = scenario();
    const binding = {cardSha256: "a".repeat(64), recordSha256: "d".repeat(64), receiptSha256: "e".repeat(64), thread: "f".repeat(64)};
    const stamp = { publication_epoch: job.publicationEpoch, card_pending: true, pending_card: binding, card_safety_findings: [1] };
    const payload = { ...version.payload, stamp };
    const digest = researchDossierDigest(payload);
    Object.assign(job, {cardNumber: null, cardSha256: null, payloadSha256: digest, publicState: "held", holdReasons: ["safety_review_pending"]});
    const findPendingCard = vi.fn<NonNullable<DossierPublicationWorker["findPendingCard"]>>(async () => 83001);
    const bindPendingCard = vi.fn<NonNullable<DossierPublicationWorker["jobs"]["bindPendingCard"]>>(async () => true);
    const worker: DossierPublicationWorker = {
      ...deps, findPendingCard, jobs: { ...deps.jobs, bindPendingCard },
      store: { ...deps.store, readVersion: async () => ({ ...version, payload, payloadSha256: digest }) },
    };
    findPendingCard.mockRejectedValueOnce(new Error("unavailable")).mockResolvedValueOnce(undefined);
    expect(await runDossierPublicationJob(worker)).toBe("retry");
    expect(await runDossierPublicationJob(worker)).toBe("retry");
    expect(bindPendingCard).not.toHaveBeenCalled();
    deps.jobs.confirm.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await runDossierPublicationJob(worker)).toBe("retry");
    expect(bindPendingCard).not.toHaveBeenCalled();
    job.accepted = true;
    expect(await runDossierPublicationJob(worker)).toBe("held");
    job.accepted = false;
    for (const reason of ["owner_hold", "important_conflict", "privacy_reading_pending"]) {
      job.holdReasons = [reason, "safety_review_pending"];
      expect(await runDossierPublicationJob(worker)).toBe("held");
    }
    job.holdReasons = ["not_high_confidence"];
    expect(await runDossierPublicationJob(worker)).toBe("held");
    expect(bindPendingCard).not.toHaveBeenCalled();
    job.holdReasons = reasons;
    const next = { ...payload, stamp: { publication_epoch: job.publicationEpoch, card_safety_findings: [1],
      card_number: 83001, card_sha256: binding.cardSha256, card_record_sha256: binding.recordSha256 } };
    deps.jobs.finish.mockResolvedValueOnce(false);
    expect(await runDossierPublicationJob(worker)).toBe("changed");
    expect(bindPendingCard).toHaveBeenCalledExactlyOnceWith(job, binding.thread, 83001, next, researchDossierDigest(next));
    expect(findPendingCard).toHaveBeenLastCalledWith(binding);
    expect(deps.publish).not.toHaveBeenCalled();
    expect(deps.releaseCard).not.toHaveBeenCalled();
  });

  it("does not bind a legacy pending version or perform a late write after disabled recovery", async () => {
    const { deps, job, version } = scenario();
    const stamp = { publication_epoch: job.publicationEpoch, card_pending: true };
    const payload = {...version.payload, stamp};
    const findPendingCard = vi.fn<NonNullable<DossierPublicationWorker["findPendingCard"]>>(async () => {
      deps.enabled.mockReturnValue(false);
      return 83001;
    });
    const bindPendingCard = vi.fn<NonNullable<DossierPublicationWorker["jobs"]["bindPendingCard"]>>(async () => true);
    Object.assign(job, {cardNumber: null, cardSha256: null, publicState: "held", holdReasons: ["safety_review_pending"]});
    const worker: DossierPublicationWorker = {
      ...deps, findPendingCard, jobs: { ...deps.jobs, bindPendingCard },
      store: { ...deps.store, readVersion: async () => ({ ...version, payload, payloadSha256: job.payloadSha256 }) },
    };
    job.payloadSha256 = researchDossierDigest(payload);
    expect(await runDossierPublicationJob(worker)).toBe("repair");
    expect(findPendingCard).not.toHaveBeenCalled();
    Object.assign(stamp, { pending_card: {cardSha256: "a".repeat(64), recordSha256: "d".repeat(64),
      receiptSha256: "e".repeat(64), thread: "f".repeat(64)} });
    job.payloadSha256 = researchDossierDigest(payload);
    expect(await runDossierPublicationJob(worker)).toBe("changed");
    expect(bindPendingCard).not.toHaveBeenCalled();
    expect(deps.publish).not.toHaveBeenCalled();
  });

  it("keeps privacy and conflict checks queued without retrying a supervisor hold or a living-person claim", async () => {
    const { deps, job } = scenario();
    job.publicState = "held";
    for (const reason of ["names_living_people", "important_conflict", "owner_hold", "not_high_confidence"]) {
      job.holdReasons = [reason, "privacy_reading_pending"];
      expect(await runDossierPublicationJob(deps)).toBe("held");
    }
    expect(deps.publish).not.toHaveBeenCalled();
    job.holdReasons = ["privacy_reading_pending"];
    deps.publish.mockResolvedValueOnce({ status: "held", hold_reasons: ["privacy_reading_pending"] });
    expect(await runDossierPublicationJob(deps)).toBe("retry");
    expect(await runDossierPublicationJob(deps)).toBe("readback");
    expect(deps.verify).not.toHaveBeenCalled();
    expect(deps.releaseCard).not.toHaveBeenCalled();
  });

  it("does not treat the person's previous permission or version as permission now", async () => {
    const { deps, job, version } = scenario();
    deps.store.latestVersion.mockResolvedValueOnce({ versionId: "newer", versionNumber: 9 });
    expect(await runDossierPublicationJob(deps)).toBe("retry");
    deps.jobs.confirm.mockResolvedValueOnce(false);
    expect(await runDossierPublicationJob(deps)).toBe("retry");
    job.publicationEpoch = "changed";
    expect(await runDossierPublicationJob(deps)).toBe("repair");
    job.publicationEpoch = version.payload.stamp.publication_epoch;
    job.cardSha256 = "d".repeat(64);
    expect(await runDossierPublicationJob(deps)).toBe("repair");
    job.cardSha256 = version.payload.stamp.card_sha256;
    version.payload.topic.key = "replaced";
    expect(await runDossierPublicationJob(deps)).toBe("repair");
    expect(deps.verify).not.toHaveBeenCalled();
    expect(deps.releaseCard).not.toHaveBeenCalled();
  });

  it("requires public scope even when a personal record has a matching hash", async () => {
    const { deps, job, version } = scenario();
    job.publicState = undefined;
    version.payload.scope = "personal_only";
    job.payloadSha256 = version.payloadSha256 = researchDossierDigest(version.payload);
    expect(await runDossierPublicationJob(deps)).toBe("repair");
    expect(deps.publish).not.toHaveBeenCalled();
    expect(deps.verify).not.toHaveBeenCalled();
    expect(deps.releaseCard).not.toHaveBeenCalled();
  });

  it("requires signed-out verification and rechecks withdrawal before releasing the paired findings", async () => {
    const { deps } = scenario();
    deps.verify.mockResolvedValueOnce({ status: "missing" });
    expect(await runDossierPublicationJob(deps)).toBe("page_missing");
    deps.jobs.confirm.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await runDossierPublicationJob(deps)).toBe("card_pending");
    expect(deps.releaseCard).not.toHaveBeenCalled();
    deps.releaseCard.mockResolvedValueOnce(false);
    expect(await runDossierPublicationJob(deps)).toBe("card_pending");
    deps.jobs.finish.mockResolvedValueOnce(false);
    expect(await runDossierPublicationJob(deps)).toBe("changed");
    expect(deps.publish).not.toHaveBeenCalled();
  });

  it.each(["closed", "decided", "locked", "labelled"] as const)(
    "ends automatic release only after a decision or closure of the paired card (%s)", async condition => {
      const { deps, job } = scenario();
      const card = {
        number: job.cardNumber, state: condition === "closed" ? "closed" : "open",
        decisions: condition === "decided" ? [{ decision: "rejected" }] : [],
        labels: condition === "labelled" ? ["pending-review", "reviewed"] : ["pending-review"],
        locked: condition === "locked", record: { card_sha256: job.cardSha256 }, marks: {}, occurrences: [],
      };
      const publish = vi.fn();
      const review = new AtlasReview({
        inbox: { readCard: async () => ({ status: "found", card }) }, publications: { publish },
      } as never);
      deps.releaseCard.mockImplementation((work, version) => review.releasePairedCard(work, version.payload, true));
      const decided = condition === "closed" || condition === "decided";
      const stage = decided ? "card_reviewed" : "card_pending";
      expect(await runDossierPublicationJob(deps)).toBe(stage);
      expect(deps.jobs.finish).toHaveBeenCalledWith(job, stage);
      expect(deps.releaseCard).toHaveResolvedWith({ status: decided ? "reviewed" : "held" });
      expect(publish).not.toHaveBeenCalled();
      expect(deps.verifyFinding).not.toHaveBeenCalled();
      if (decided) expect(deps.onAlert).not.toHaveBeenCalled();
    });

  it("ends checks for withdrawn findings when a held dossier is shown again", async () => {
    const { deps, job, row } = scenario();
    expect(await runDossierPublicationJob(deps)).toBe("verified");
    job.publicState = "held";
    job.holdReasons = ["owner_hold"];
    expect(await runDossierPublicationJob(deps)).toBe("held");
    job.publicState = "shown";
    job.holdReasons = [];
    const withdrawn = { ...row, state: "withdrawn" as const, withdrawnBecause: "card_replaced" as const };
    deps.releaseCard.mockResolvedValue({ status: "published", findings: [withdrawn] });
    expect(await runDossierPublicationJob(deps)).toBe("card_withdrawn");
    expect(deps.jobs.finish).toHaveBeenLastCalledWith(job, "card_withdrawn");
    expect(deps.verify).toHaveBeenCalledTimes(2);
    expect(deps.verifyFinding).toHaveBeenCalledOnce();
    expect(deps.onAlert).not.toHaveBeenCalled();
    deps.releaseCard.mockResolvedValueOnce({ status: "published", findings: [withdrawn, { ...row, cardNumber: 9 }] });
    expect(await runDossierPublicationJob(deps)).toBe("card_pending");
    deps.jobs.finish.mockResolvedValueOnce(false);
    expect(await runDossierPublicationJob(deps)).toBe("changed");
  });

  it("does not alert again for a job that ended with withdrawn findings", async () => {
    vi.useFakeTimers();
    const { deps } = scenario();
    deps.jobs.claim.mockResolvedValue(null);
    const runner = startDossierPublicationJobs({ ...deps, jobs: { ...deps.jobs,
      summary: async () => [{ stage: "card_withdrawn", count: 1, oldestSeconds: 22000 }],
    } });
    await vi.advanceTimersByTimeAsync(1);
    runner.stop();
    expect(deps.onAlert).not.toHaveBeenCalled();
  });

  it("keeps showing disabled, empty releases, and held findings pending without announcing them as public", async () => {
    const { deps, row } = scenario();
    deps.releaseCard.mockResolvedValueOnce({ status: "pending" })
      .mockResolvedValueOnce({ status: "published", findings: [] })
      .mockResolvedValueOnce({ status: "held" })
      .mockResolvedValueOnce({ status: "published", findings: [{ ...row, state: "held" }] })
      .mockRejectedValueOnce(new Error("Synthetic confidential text"));
    for (const stage of ["card_pending", "card_pending", "card_held", "card_held", "card_pending"]) {
      expect(await runDossierPublicationJob(deps)).toBe("card_pending");
      expect(deps.onAlert).toHaveBeenLastCalledWith({ stage, count: 1, oldestSeconds: 0 });
    }
    expect(deps.verifyFinding).not.toHaveBeenCalled();
    expect(await runDossierPublicationJob(deps)).toBe("verified");
  });

  it("checks every paired finding by its own number and label after the dossier is anonymously searchable", async () => {
    const { deps, job, row } = scenario();
    const next = { ...row, publicationNumber: "P-9202", findingNumber: 2, state: "accepted" as const };
    deps.releaseCard.mockResolvedValue({ status: "published", findings: [row, next] });
    deps.verifyFinding.mockResolvedValueOnce({ status: "verified", url: "https://example.org/P-9201" })
      .mockResolvedValueOnce({ status: "missing" });
    expect(await runDossierPublicationJob(deps)).toBe("card_pending");
    expect(deps.verifyFinding).toHaveBeenNthCalledWith(2, expect.objectContaining({
      row: next, cardNumber: job.cardNumber, cardSha256: job.cardSha256, findingNumber: 2,
    }));
    expect(deps.onAlert).toHaveBeenCalledWith({ stage: "finding_missing", count: 1, oldestSeconds: 0 });
    deps.verifyFinding.mockRejectedValueOnce(new Error("Synthetic private text"));
    expect(await runDossierPublicationJob(deps)).toBe("card_pending");
    expect(deps.onAlert).toHaveBeenLastCalledWith({ stage: "finding_missing", count: 1, oldestSeconds: 0 });
    deps.verifyFinding.mockResolvedValueOnce({ status: "held" });
    expect(await runDossierPublicationJob(deps)).toBe("card_pending");
    expect(deps.onAlert).toHaveBeenLastCalledWith({ stage: "card_held", count: 1, oldestSeconds: 0 });
    deps.releaseCard.mockResolvedValueOnce({ status: "published", findings: [row], held: true });
    expect(await runDossierPublicationJob(deps)).toBe("card_pending");
    expect(deps.onAlert).toHaveBeenLastCalledWith({ stage: "card_held", count: 1, oldestSeconds: 0 });
    expect(await runDossierPublicationJob(deps)).toBe("verified");
    expect(deps.publish).not.toHaveBeenCalled();
  });

  it("rejects wrong cards, repeated findings and a revoked lease between anonymous reads", async () => {
    const { deps, row } = scenario();
    const next = { ...row, publicationNumber: "P-9202", findingNumber: 2 };
    for (const invalid of [
      [{ ...row, cardNumber: 9 }], [{ ...row, cardSha256: "c".repeat(64) }],
      [{ ...row, findingNumber: 0 }], [row, { ...next, findingNumber: 1 }], [row, { ...next, publicationNumber: row.publicationNumber }],
    ]) {
      deps.releaseCard.mockResolvedValueOnce({ status: "published", findings: invalid });
      expect(await runDossierPublicationJob(deps)).toBe("card_pending");
    }
    deps.verifyFinding.mockClear();
    deps.releaseCard.mockResolvedValueOnce({ status: "published", findings: [row, next] });
    deps.jobs.confirm.mockResolvedValueOnce(true).mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await runDossierPublicationJob(deps)).toBe("card_pending");
    expect(deps.verifyFinding).toHaveBeenCalledOnce();
  });

  it("never republishes a taken-down copy or accepts a missing paired digest", async () => {
    const { deps, job, version } = scenario();
    job.publicState = "taken_down";
    expect(await runDossierPublicationJob(deps)).toBe("held");
    expect(deps.publish).not.toHaveBeenCalled();
    job.publicState = "shown";
    job.cardSha256 = null;
    Reflect.deleteProperty(version.payload.stamp, "card_sha256");
    job.payloadSha256 = version.payloadSha256 = researchDossierDigest(version.payload);
    expect(await runDossierPublicationJob(deps)).toBe("repair");
    expect(deps.releaseCard).not.toHaveBeenCalled();
  });

  it("allows a later sweep after a hung adapter and rejects late readback from that batch", async () => {
    vi.useFakeTimers();
    const { deps, job } = scenario();
    let release!: (job: DossierPublicationJob) => void;
    deps.jobs.claim.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }))
      .mockResolvedValue(null);
    const runner = startDossierPublicationJobs(deps);
    await vi.advanceTimersByTimeAsync(270_001);
    runner.stop();
    release(job);
    await vi.advanceTimersByTimeAsync(1);
    expect(deps.jobs.claim.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(deps.onAlert).toHaveBeenCalledWith({ stage: "worker", count: 1, oldestSeconds: 0 });
    expect(deps.jobs.finish).not.toHaveBeenCalled();
    expect(deps.releaseCard).not.toHaveBeenCalled();
  });

  it("resumes on startup, logs counts without text, and stops polling on shutdown", async () => {
    vi.useFakeTimers();
    const { deps } = scenario();
    deps.jobs.claim.mockRejectedValueOnce(new Error("synthetic confidential text")).mockResolvedValue(null);
    const runner = startDossierPublicationJobs(deps, 1000);
    await vi.advanceTimersByTimeAsync(1100);
    runner.stop();
    await vi.advanceTimersByTimeAsync(4000);
    expect(deps.jobs.claim).toHaveBeenCalledTimes(2);
    recordMissingDossier(deps.onAlert);
    expect(deps.onAlert.mock.calls).toEqual([
      [{ stage: "worker", count: 1, oldestSeconds: 0 }],
      [{ stage: "page_missing", count: 2, oldestSeconds: 91 }],
      [{ stage: "missing_dossier", count: 1, oldestSeconds: 0 }],
    ]);
  });
});

import type {
  AtlasPublicationView,
  DossierPublicationJob,
  DossierPublicationJobs,
  DossierPublicationJobResult,
  DossierPublicationJobStage,
  ResearchDossierStore,
  ResearchDossierVersionRead,
} from "@askrigor/evidence-repository";
import { verifyPublicDossier, verifyPublicFinding } from "../atlas/dossier-discovery.js";
import { researchDossierDigest } from "./dossier.js";
import type { DossierPublication } from "./dossier-publication.js";
import type { PendingPairedCard } from "./service.js";
import { z } from "zod";

export type PairedCardRelease =
  | { status: "pending" | "held" | "reviewed" }
  | { status: "published"; findings: readonly AtlasPublicationView[]; held?: boolean };

export interface DossierPublicationAlert {
  stage: DossierPublicationJobStage | "worker" | "missing_dossier" | "card_held" | "finding_missing";
  count: number;
  oldestSeconds: number;
}

type Version = ResearchDossierVersionRead & { payload: Record<string, unknown> };
export interface DossierPublicationWorker {
  jobs: DossierPublicationJobs;
  store: Pick<ResearchDossierStore, "latestVersion" | "readVersion">;
  /** Checked before each external operation, including anonymous reads and card release. */
  enabled: () => boolean;
  blind?: boolean;
  publish(job: DossierPublicationJob, version: Version): Promise<DossierPublication>;
  origin?: string;
  verify?: typeof verifyPublicDossier;
  verifyFinding?: typeof verifyPublicFinding;
  /** Locate the exact already-committed checked card, never create a replacement from unverified contents. */
  findPendingCard?(binding: Omit<PendingPairedCard, "safety">): Promise<number | undefined>;
  /** The card writer also rechecks the account, current version and paired card digest in its write transaction. */
  releaseCard?(job: DossierPublicationJob, version: Version): Promise<PairedCardRelease | false>;
  onAlert?(summary: DossierPublicationAlert): void;
}

function report(summary: DossierPublicationAlert): void {
  console.warn(JSON.stringify({ event: "dossier_publication", ...summary }));
}

// An eligible finalization missing its evidence cannot create a private version or a retry record.
// Only its count reaches monitoring. Never emit the run identifier or the failed validation message.
export function recordMissingDossier(onAlert: (summary: DossierPublicationAlert) => void = report): void {
  onAlert({ stage: "missing_dossier", count: 1, oldestSeconds: 0 });
}

function retryable(holds: string[]): boolean {
  return holds.length > 0 &&
    holds.every((reason) => reason === "privacy_reading_pending" || reason === "conflict_check_pending");
}

function eligible(options: DossierPublicationWorker): boolean {
  return !options.blind && options.enabled();
}

// A held finding can change independently of its dossier. Keep this job on the card retry schedule
// and distinguish publication holds from failures to find the page without storing the finding text.
async function checkCard(options: DossierPublicationWorker, job: DossierPublicationJob, version: Version):
  Promise<DossierPublicationJobResult> {
  const { cardNumber, cardSha256 } = job;
  if (cardNumber === null) return "verified";
  if (!cardSha256 || !/^[a-f0-9]{64}$/u.test(cardSha256)) return "repair";
  const alert = (stage: "card_held" | "card_pending" | "finding_missing") => {
    if (eligible(options)) (options.onAlert ?? report)({ stage, count: 1, oldestSeconds: 0 });
    return "card_pending" as const;
  };
  if (!await options.jobs.confirm(job) || !eligible(options)) return "card_pending";
  const result = await options.releaseCard?.(job, version).catch(() => false as const);
  if (result && result.status === "reviewed") return "card_reviewed";
  if (!result || result.status !== "published") return alert(result && result.status === "held" ? "card_held" : "card_pending");
  let held = result.held === true;
  let withdrawn = false;
  const positions = new Set<number>();
  const publications = new Set<string>();
  for (const row of result.findings) {
    if (row.cardNumber !== cardNumber || row.cardSha256 !== cardSha256 ||
        !Number.isSafeInteger(row.findingNumber) || row.findingNumber < 1 ||
        positions.has(row.findingNumber) || publications.has(row.publicationNumber)) return alert("card_pending");
    positions.add(row.findingNumber);
    publications.add(row.publicationNumber);
    // The publisher has already restored any eligible correction. A withdrawal
    // left in its reply has no public page to recheck. Still validate the rest.
    if (row.state === "withdrawn") { withdrawn = true; continue; }
    if (row.state === "held") { held = true; continue; }
    if (row.state !== "unreviewed" && row.state !== "accepted" && row.state !== "edited") return alert("card_held");
    if (!await options.jobs.confirm(job) || !eligible(options)) return "card_pending";
    const page = await (options.verifyFinding ?? verifyPublicFinding)({
      origin: options.origin, row, cardNumber, cardSha256, findingNumber: row.findingNumber,
    }).catch(() => undefined);
    if (page?.status === "held") held = true;
    else if (page?.status !== "verified") return alert("finding_missing");
  }
  if (held) return alert("card_held");
  if (withdrawn) return "card_withdrawn";
  return result.findings.length ? "verified" : alert("card_pending");
}

async function attempt(options: DossierPublicationWorker, job: DossierPublicationJob): Promise<DossierPublicationJobResult> {
  const { jobs, store } = options;
  // Recheck the same private version after a restart, even if the current account looks eligible.
  const latest = await store.latestVersion(job.accountKey, job.dossierKey);
  if (latest?.versionId !== job.versionId || latest.versionNumber !== job.versionNumber) return "retry";
  const version = await store.readVersion(job.accountKey, job.versionId);
  if (!version?.payload || !eligible(options)) return "retry";
  const payload = version.payload;
  const stamp = payload.stamp as Record<string, unknown> | undefined;
  if (payload.scope !== "public" || version.dossierNumber !== job.dossierNumber || version.versionNumber !== job.versionNumber ||
      version.payloadSha256 !== job.payloadSha256 || researchDossierDigest(payload) !== job.payloadSha256 ||
      stamp?.publication_epoch !== job.publicationEpoch ||
      (stamp?.card_number ?? null) !== job.cardNumber || (stamp?.card_sha256 ?? null) !== job.cardSha256) return "repair";
  const checked = { ...version, payload };
  if (stamp.card_pending === true && job.cardNumber === null) {
    // Pending is a hold on *both* paths. Even if a foreground write produced a held copy, only recovery
    // of its exact card may clear the pending flag; safety/other review requirements remain unchanged.
    const hex = z.string().regex(/^[a-f0-9]{64}$/u);
    const parsed = z.object({ cardSha256: hex, recordSha256: hex, receiptSha256: hex, thread: hex }).strict()
      .safeParse(stamp.pending_card);
    if (!parsed.success || !options.findPendingCard || !jobs.bindPendingCard) return "repair";
    const recoverable = job.publicState === "held" && job.holdReasons.includes("safety_review_pending") &&
      job.holdReasons.every(reason => ["safety_review_pending", "not_high_confidence", "conflict_check_pending"].includes(reason));
    if (job.accepted || (job.publicState !== undefined && !recoverable)) return "held";
    if (!await jobs.confirm(job) || !eligible(options)) return "retry";
    const card = await options.findPendingCard(parsed.data);
    if (!Number.isSafeInteger(card) || card! <= 0 || !await jobs.confirm(job) || !eligible(options)) return "retry";
    const { card_pending: _pending, pending_card: _binding, ...nextStamp } = stamp;
    const nextPayload = { ...payload, stamp: { ...nextStamp, card_number: card, card_sha256: parsed.data.cardSha256,
      card_record_sha256: parsed.data.recordSha256 } };
    // Atomic successor creation invalidates this lease. The new job repeats all ordinary admission checks.
    await jobs.bindPendingCard(job, parsed.data.thread, card!, nextPayload, researchDossierDigest(nextPayload));
    return "retry";
  }
  if (job.publicState !== "shown") {
    if (job.publicState !== undefined &&
        (job.publicState !== "held" || !retryable(job.holdReasons))) return "held";
    if (!await jobs.confirm(job) || !eligible(options)) return "retry";
    const reply = await options.publish(job, checked);
    // The public write wakes a fresh lease carrying the *public* version, which can differ from the
    // private one after review. A successful write alone cannot authorize the associated findings.
    if (reply.status === "shown") return "readback";
    if (reply.status === "held") return retryable(reply.hold_reasons ?? []) ? "retry" : "held";
    return reply.status === "unconfirmed" ? "retry" : "repair";
  }

  if (!job.publicNumber || !job.publicVersion || !job.topicKey || (payload.topic as { key?: string })?.key !== job.topicKey ||
      !await jobs.confirm(job) || !eligible(options)) return "retry";
  const visible = await (options.verify ?? verifyPublicDossier)({
    origin: options.origin, publicNumber: job.publicNumber, versionNumber: job.publicVersion,
    topicKey: job.topicKey, accepted: job.accepted,
    ...(payload.research_report === undefined && payload.dataset_reports === undefined ? {} :
      { report: { research_report: payload.research_report, dataset_reports: payload.dataset_reports } }),
  });
  if (visible.status !== "verified") return "page_missing";
  return checkCard(options, job, checked);
}

/** One leased operation. If an acknowledgement is lost, recovery uses the original immutable version. */
export async function runDossierPublicationJob(options: DossierPublicationWorker):
  Promise<DossierPublicationJobResult | "idle" | "changed"> {
  if (!eligible(options)) return "idle";
  const job = await options.jobs.claim();
  if (!job || !eligible(options)) return "idle";
  let result: DossierPublicationJobResult;
  try {
    result = await attempt(options, job);
  } catch {
    result = "retry";
  }
  if (!eligible(options)) return "changed";
  // A concurrent correction, withdrawal, or our own successful write invalidates the old ticket.
  return await options.jobs.finish(job, result) ? result : "changed";
}

export function startDossierPublicationJobs(options: DossierPublicationWorker, intervalMs = 30_000): { stop(): void } {
  let running = false;
  let stopped = false;
  let nextReport = 0;
  const alert = options.onAlert ?? report;
  const guarded = { ...options, enabled: () => !stopped && eligible(options) };
  async function sweep() {
    if (running || !eligible(guarded)) return;
    running = true;
    let expired = false;
    const batch = { ...guarded, enabled: () => !expired && eligible(guarded) };
    // A stalled adapter must not disable the only poller. Abandon this batch before a five-minute
    // lease expires. A late response sees a disabled batch and cannot release a card or mark success.
    let deadline: NodeJS.Timeout | undefined;
    const work = async () => {
      // Bounded batches allow readback to follow publication even if the initial client has disappeared.
      for (let index = 0; index < 8; index += 1) {
        if (await runDossierPublicationJob(batch) === "idle") break;
      }
      if (eligible(batch) && Date.now() >= nextReport) {
        const summaries = await options.jobs.summary();
        if (!eligible(batch)) return;
        nextReport = Date.now() + 15 * 60_000;
        for (const { stage, count, oldestSeconds } of summaries) {
          if (stage === "verified" || stage === "card_reviewed" || stage === "card_withdrawn") continue;
          if (stage === "repair" || stage === "page_missing" || oldestSeconds >= 900) {
            alert({ stage, count, oldestSeconds });
          }
        }
      }
    };
    try {
      await Promise.race([work(), new Promise<never>((_, reject) => {
        deadline = setTimeout(() => { expired = true; reject(new Error("PUBLICATION_TIMEOUT")); }, 240_000);
        deadline.unref();
      })]);
    } catch {
      // Database errors can include source text. Report the failure category alone.
      alert({ stage: "worker", count: 1, oldestSeconds: 0 });
    } finally {
      if (deadline) clearTimeout(deadline);
      running = false;
    }
  }
  const timer = setInterval(() => { void sweep(); }, intervalMs);
  timer.unref();
  void sweep();
  return { stop() { stopped = true; clearInterval(timer); } };
}

import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import {
  AtlasFindingPromotionRunner,
  PostgresAtlasPromotionStore,
  PostgresEvidenceRepository,
  PostgresResearchContributionPromotionRunner,
  assertNoProhibitedPersistentKeys,
  researchFrontierContributionSchema,
  stableJson,
  type AtlasFindingPromotionFailure,
  type AtlasFindingPromotionResult,
  type ResearchContributionPromotionFailure,
} from "@askrigor/evidence-repository";
import { getProtocolManifest } from "@askrigor/protocol";
import { auditableDocumentIndexSchema } from "@askrigor/sources";
import { z } from "zod";

import { createValidatedStudyAuditContribution } from "./actions/study-audit-reuse.js";
import { studyMethodAuditReceiptSchema } from "./actions/study-method-audit.js";
import { devAccountKeysFromEnv } from "./config.js";
import { researchRecordGrouping } from "./research-record-capture.js";

const MAX_IMPORT_BYTES = 64 * 1_024 * 1_024;

export const validatedStudyAuditImportSchema = z.object({
  document_index: auditableDocumentIndexSchema,
  audit_receipt: studyMethodAuditReceiptSchema,
  analysis_started_at: z.iso.datetime({ offset: true }),
  analysis_completed_at: z.iso.datetime({ offset: true }),
  freshness: z.object({
    checked_at: z.iso.datetime({ offset: true }),
    next_due_at: z.iso.datetime({ offset: true }),
    receipt_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  }).strict(),
}).strict().superRefine((value, context) => {
  if (value.document_index.source.doi === undefined) {
    context.addIssue({ code: "custom", message: "a canonical DOI is required" });
  }
  if (Date.parse(value.analysis_started_at) > Date.parse(value.analysis_completed_at)) {
    context.addIssue({ code: "custom", message: "analysis completion precedes its start" });
  }
  if (Date.parse(value.freshness.checked_at) >= Date.parse(value.freshness.next_due_at)) {
    context.addIssue({ code: "custom", message: "freshness next-due time must be later" });
  }
});

export type ValidatedStudyAuditImport = z.output<typeof validatedStudyAuditImportSchema>;

export async function prepareValidatedStudyAuditImport(raw: unknown) {
  const input = validatedStudyAuditImportSchema.parse(raw);
  const protocolManifests = await Promise.all([
    getProtocolManifest("universal"),
    getProtocolManifest("hrp"),
  ]);
  const contribution = createValidatedStudyAuditContribution({
    index: input.document_index,
    auditReceipt: input.audit_receipt,
    protocolManifests,
    startedAt: input.analysis_started_at,
    completedAt: input.analysis_completed_at,
    freshness: {
      checkedAt: input.freshness.checked_at,
      nextDueAt: input.freshness.next_due_at,
      receiptSha256: input.freshness.receipt_sha256,
    },
  });
  assertNoProhibitedPersistentKeys(contribution);
  return contribution;
}

export async function prepareResearchFrontierImport(raw: unknown) {
  const contribution = researchFrontierContributionSchema.parse(raw);
  const current = await Promise.all([
    getProtocolManifest("universal"),
    getProtocolManifest("hrp"),
  ]);
  const expected = current
    .map(({ name, version, revisionDate, sha256 }) => ({ name, version, revisionDate, sha256 }))
    .sort((left, right) => left.sha256.localeCompare(right.sha256));
  const supplied = [...contribution.run.protocolManifests]
    .map(({ name, version, revisionDate, sha256 }) => ({ name, version, revisionDate, sha256 }))
    .sort((left, right) => left.sha256.localeCompare(right.sha256));
  if (stableJson(supplied) !== stableJson(expected)) {
    throw new Error("FRONTIER_PROTOCOL_MANIFEST_MISMATCH");
  }
  assertNoProhibitedPersistentKeys(contribution);
  return contribution;
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (
    command !== "migrate" && command !== "import-study-audit" &&
    command !== "import-frontier" && command !== "promote-accepted"
  ) {
    throw new Error(
      "usage: living-evidence-admin <migrate|import-study-audit|import-frontier|promote-accepted>",
    );
  }
  const config = adminConfig(process.env);
  const repository = new PostgresEvidenceRepository({
    ...config,
    ...(command === "migrate" && process.env.ASKRIGOR_DEV_ACCOUNT_KEYS !== undefined
      ? { devAccountReferences: devAccountKeysFromEnv(), groupHistoricalResearchCall: researchRecordGrouping } : {}),
  });
  try {
    if (command === "migrate") {
      await repository.migrate();
      writeReceipt({
        receipt_schema: "askrigor.living-evidence.admin-receipt.v1",
        operation: "migrate",
        status: "complete",
        schema: config.schema,
      });
      return;
    }
    if (command === "promote-accepted") {
      // The contribution queue first, as before; then the Atlas findings queue (Atlas phase 2), which runs even when
      // the first fails, so a stuck intent in one queue never holds the other back. Either failure fails the run.
      let contributionError: unknown;
      const runner = new PostgresResearchContributionPromotionRunner(
        config,
        repository,
      );
      try {
        // An intent that ends FAILED is named by its fixed code as it happens (owner answer 138b); the next one is
        // then tried in the same activation.
        const failureLine = ({ promotionId, proposalId, proposalKind, failureCode }: ResearchContributionPromotionFailure) => ({
          promotion_id: promotionId,
          proposal_id: proposalId,
          proposal_kind: proposalKind,
          failure_code: failureCode,
        });
        const run = await runner.promoteAccepted({
          onFailed: (failure) => writeReceipt({
            receipt_schema: "askrigor.living-evidence.admin-receipt.v1",
            operation: "promote-accepted",
            status: "intent_failed",
            schema: config.schema,
            ...failureLine(failure),
          }),
        });
        writeReceipt({
          receipt_schema: "askrigor.living-evidence.admin-receipt.v1",
          operation: "promote-accepted",
          status: "complete",
          schema: config.schema,
          result: run.result,
          failed: run.failed.map(failureLine),
        });
      } catch (error) {
        contributionError = error;
      } finally {
        await runner.close();
      }
      await promoteAtlasFindings(config);
      if (contributionError !== undefined) throw contributionError;
      return;
    }
    const raw = JSON.parse(await readBoundedStdin());
    if (command === "import-frontier") {
      const contribution = await prepareResearchFrontierImport(raw);
      const receipt = await repository.contributeFrontier(contribution);
      writeReceipt({
        receipt_schema: "askrigor.living-evidence.admin-receipt.v1",
        operation: "import-frontier",
        status: "complete",
        schema: config.schema,
        contribution: receipt,
        source_content_persisted: false,
        community_data_persisted: false,
      });
      return;
    }
    const contribution = await prepareValidatedStudyAuditImport(raw);
    const receipt = await repository.contribute(contribution);
    writeReceipt({
      receipt_schema: "askrigor.living-evidence.admin-receipt.v1",
      operation: "import-study-audit",
      status: "complete",
      schema: config.schema,
      contribution: receipt,
      source_content_persisted: false,
    });
  } finally {
    await repository.close();
  }
}

/**
 * Leave two minutes of the five-minute service activation for the current transaction, count and cleanup.
 * The monotonic process clock includes the contribution queue, not just the Atlas part of the activation.
 */
const ATLAS_PROMOTION_START_LIMIT_MS = 180_000;

/** Drain the owner's Atlas queue, oldest first, using one existing atomic runner pass per intent. */
export async function promoteAtlasFindings(config: ReturnType<typeof adminConfig>, runtime: {
  queue?: { runner: Pick<AtlasFindingPromotionRunner, "promoteNext" | "close">; countPending(): Promise<number> };
  now?: () => number;
  receipt?: typeof writeReceipt;
} = {}): Promise<void> {
  let queue = runtime.queue;
  if (queue === undefined) {
    const store = new PostgresAtlasPromotionStore(config);
    queue = { runner: new AtlasFindingPromotionRunner(store), countPending: () => store.countPending() };
  }
  const { runner } = queue;
  const now = runtime.now ?? (() => performance.now());
  const receipt = runtime.receipt ?? writeReceipt;
  const base = {
    receipt_schema: "askrigor.living-evidence.admin-receipt.v1",
    operation: "promote-accepted",
    queue: "atlas_findings",
    schema: config.schema,
  };
  const failureLine = ({ intentId, intentKind, publicNumber, failureCode }: AtlasFindingPromotionFailure) => ({
    intent_id: intentId,
    intent_kind: intentKind,
    public_number: publicNumber,
    failure_code: failureCode,
  });
  const seen = new Set<string>();
  let promoted = 0;
  let failed = 0;
  let result: Exclude<AtlasFindingPromotionResult, { status: "failed" | "promoted" }> |
    { status: "time_budget_reached" | "no_progress" | "error" } = { status: "time_budget_reached" };
  let failure: { error: unknown } | undefined;
  try {
    try {
      while (now() < ATLAS_PROMOTION_START_LIMIT_MS) {
        const pass = await runner.promoteNext();
        if (pass.status !== "promoted" && pass.status !== "failed") {
          result = pass;
          break;
        }
        const intentId = pass.status === "promoted" ? pass.receipt.intentId : pass.intentId;
        if (seen.has(intentId)) {
          result = { status: "no_progress" };
          break;
        }
        seen.add(intentId);
        if (pass.status === "failed") {
          failed += 1;
          receipt({ ...base, status: "intent_failed", ...failureLine(pass) });
        } else {
          promoted += 1;
          receipt({ ...base, status: "intent_promoted", result: pass });
        }
      }
    } catch (error) {
      // The runner has abandoned the interrupted pass, leaving the head pending; never skip it.
      failure = { error };
      result = { status: "error" };
    }
    let pending: number | null = null;
    try {
      pending = await queue.countPending();
    } catch (error) {
      // If the database is unavailable, do not manufacture a remaining count or hide the original error.
      failure ??= { error };
    }
    receipt({ ...base, status: failure === undefined ? "complete" : "failed", result, promoted, failed, pending });
    if (failure !== undefined) throw failure.error;
  } finally {
    await runner.close();
  }
}

function adminConfig(env: NodeJS.ProcessEnv) {
  const connectionString = env.ASKRIGOR_LIVING_EVIDENCE_WRITER_DATABASE_URL?.trim();
  const schema = env.ASKRIGOR_LIVING_EVIDENCE_SCHEMA?.trim() || "living_evidence";
  const sslMode = env.ASKRIGOR_LIVING_EVIDENCE_WRITER_SSLMODE?.trim() || "disable";
  if (
    connectionString === undefined || connectionString.length === 0 ||
    !/^[a-z][a-z0-9_]{0,62}$/u.test(schema) ||
    (sslMode !== "disable" && sslMode !== "require")
  ) {
    throw new Error("Living-evidence admin configuration unavailable");
  }
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("Living-evidence admin configuration unavailable");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("Living-evidence admin configuration unavailable");
  }
  return {
    connectionString,
    schema,
    ssl: sslMode === "require" ? { rejectUnauthorized: false } as const : false as const,
    connectionTimeoutMillis: 5_000,
    queryTimeoutMillis: 30_000,
    statementTimeoutMillis: 30_000,
  };
}

async function readBoundedStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buffer.byteLength;
    if (bytes > MAX_IMPORT_BYTES) throw new Error("Living-evidence import exceeds 64 MiB");
    chunks.push(buffer);
  }
  if (bytes === 0) throw new Error("Living-evidence import is empty");
  return Buffer.concat(chunks).toString("utf8");
}

function writeReceipt(value: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}

const invokedPath = process.argv[1] === undefined
  ? undefined
  : pathToFileURL(resolve(process.argv[1])).href;
if (invokedPath === import.meta.url) {
  main().catch((error: unknown) => {
    const code = error instanceof z.ZodError
      ? "IMPORT_VALIDATION_FAILED"
      : error instanceof SyntaxError
        ? "IMPORT_JSON_INVALID"
        : "ADMIN_OPERATION_FAILED";
    process.stderr.write(`${JSON.stringify({
      receipt_schema: "askrigor.living-evidence.admin-error.v1",
      status: "failed",
      code,
    })}\n`);
    process.exitCode = 1;
  });
}

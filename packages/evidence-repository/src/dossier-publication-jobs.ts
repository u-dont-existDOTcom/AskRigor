import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { assertSafeAtlasSchema } from "./atlas-findings.js";

// #477. Jobs contain routing metadata, never dossier text. No account or version identifier goes into status reports.
const stages = ["queued", "retry", "held", "repair", "readback", "page_missing",
  "card_pending", "card_reviewed", "card_withdrawn", "verified"] as const;
export type DossierPublicationJobStage = typeof stages[number];
export type DossierPublicationJobResult = Exclude<DossierPublicationJobStage, "queued">;
export interface DossierPublicationJobSummary {
  stage: DossierPublicationJobStage;
  count: number;
  oldestSeconds: number;
}
export interface DossierPublicationJob {
  lease: string;
  versionId: string;
  versionNumber: number;
  dossierNumber: string;
  dossierKey: string;
  payloadSha256: string;
  accountKey: string;
  noticeVersion: string | null;
  publicationEpoch: string;
  route: "owner" | "contributor";
  cardNumber: number | null;
  cardSha256: string | null;
  publicNumber?: string;
  publicVersion?: number;
  publicState?: "shown" | "held" | "superseded" | "taken_down" | "erased";
  holdReasons: string[];
  accepted: boolean;
  topicKey?: string;
}
export interface DossierPublicationJobs {
  claim(): Promise<DossierPublicationJob | null>;
  confirm(job: DossierPublicationJob): Promise<boolean>;
  finish(job: DossierPublicationJob, result: DossierPublicationJobResult): Promise<boolean>;
  summary(): Promise<DossierPublicationJobSummary[]>;
  bindPendingCard?(job: DossierPublicationJob, thread: string, card: number,
    payload: Record<string, unknown>, sha256: string): Promise<boolean>;
}

export class PostgresDossierPublicationJobs implements DossierPublicationJobs {
  private readonly schema: string;

  constructor(private readonly pool: Pool, schema: string) {
    this.schema = assertSafeAtlasSchema(schema);
  }

  async claim(): Promise<DossierPublicationJob | null> {
    const lease = randomUUID();
    const { rows: [row] } = await this.pool.query<{
      version_id: string; version_number: number; dossier_number: string; dossier_key: string;
      payload_sha256: string; account_key: string; notice_version: string | null; publication_epoch: string;
      route: DossierPublicationJob["route"]; card_number: number | null; card_sha256: string | null;
      public_number: string | null; public_version: number | null;
      public_state: DossierPublicationJob["publicState"] | null; hold_reasons: string[];
      accepted: boolean; topic_key: string | null;
    }>(`SELECT * FROM ${this.schema}.claim_dossier_publication_job($1::uuid)`, [lease]);
    if (!row) return null;
    return {
      lease, versionId: row.version_id, versionNumber: row.version_number, dossierNumber: row.dossier_number,
      dossierKey: row.dossier_key, payloadSha256: row.payload_sha256, accountKey: row.account_key,
      noticeVersion: row.notice_version, publicationEpoch: row.publication_epoch, route: row.route,
      cardNumber: row.card_number, cardSha256: row.card_sha256, accepted: row.accepted, holdReasons: row.hold_reasons,
      publicNumber: row.public_number ?? undefined, publicVersion: row.public_version ?? undefined,
      publicState: row.public_state ?? undefined, topicKey: row.topic_key ?? undefined,
    };
  }

  private async update(job: DossierPublicationJob, result: DossierPublicationJobResult | "confirm"): Promise<boolean> {
    const response = await this.pool.query<{ acknowledged: boolean }>(
      `SELECT ${this.schema}.finish_dossier_publication_job($1::uuid, $2::uuid, $3::text) AS acknowledged`,
      [job.versionId, job.lease, result]);
    return response.rows[0]?.acknowledged === true;
  }

  confirm(job: DossierPublicationJob): Promise<boolean> {
    return this.update(job, "confirm");
  }

  finish(job: DossierPublicationJob, result: DossierPublicationJobResult): Promise<boolean> {
    return this.update(job, result);
  }

  async bindPendingCard(job: DossierPublicationJob, thread: string, card: number,
    payload: Record<string, unknown>, sha256: string): Promise<boolean> {
    const result = await this.pool.query<{ bound: boolean }>(
      `SELECT ${this.schema}.bind_pending_dossier_card($1::uuid, $2::uuid, $3, $4, $5::jsonb, $6) AS bound`,
      [job.versionId, job.lease, thread, card, JSON.stringify(payload), sha256]);
    return result.rows[0]?.bound === true;
  }

  async summary(): Promise<DossierPublicationJobSummary[]> {
    const { rows } = await this.pool.query<{ stage: string; count: string; oldest_seconds: string }>(
      `SELECT stage, count, oldest_seconds FROM ${this.schema}.dossier_publication_job_status()`);
    return rows.map(({ stage, count, oldest_seconds }) => {
      const total = Number(count);
      const age = Number(oldest_seconds);
      if (!stages.some((name) => name === stage) || !Number.isSafeInteger(total) || !Number.isSafeInteger(age) ||
        total < 0 || age < 0) throw new Error("DOSSIER_PUBLICATION_COUNTS_INVALID");
      return { stage: stage as DossierPublicationJobStage, count: total, oldestSeconds: age };
    });
  }
}

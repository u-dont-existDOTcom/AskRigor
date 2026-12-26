import { atlasPool, assertSafeAtlasSchema, type PostgresAtlasStoreOptions } from "./atlas-findings.js";

export const RESEARCH_PROGRESS_STAGES = ["in_progress", "completed", "paused"] as const;
export type ResearchProgressStage = typeof RESEARCH_PROGRESS_STAGES[number];
export interface AtlasResearchProgress {
  id: string;
  stage: ResearchProgressStage;
  body: string;
  reference: string | null;
  updatedAt: string;
  owned: boolean;
  flags: number;
  reviewed: boolean;
}

export interface AtlasResearchRequestView {
  id: string;
  proposal: Record<string, unknown>;
  createdAt: string;
  reviewed: boolean;
  votes: number;
  voted: boolean;
  owned: boolean;
  progress: { inProgress: number; completed: number; paused: number };
  ownProgress: AtlasResearchProgress | null;
  updates: AtlasResearchProgress[];
  comments: Array<{ id: string; body: string; createdAt: string; owned: boolean; flags: number; reviewed: boolean }>;
}
export type AtlasResearchRequestOperation = "offer"|"submit"|"vote"|"unvote"|"comment"|"delete"|"flag"|"withdraw"|"forget"|"progress"|"delete_progress"|"flag_progress";
export interface AtlasResearchRequestWriteResult { ok: boolean; id?: string; duplicate?: boolean; waiting?: number; waitingKind?: "comment" | "progress"; }
export interface AtlasResearchRequestStore {
  hasStored(actor: string): Promise<boolean>;
  read(actor: string | null, target: string | null, category: string | null, newest: boolean, offset: number): Promise<AtlasResearchRequestView[]>;
  write(actor: string, operation: AtlasResearchRequestOperation, target: string | null, value?: Record<string, unknown>):
    Promise<AtlasResearchRequestWriteResult>;
}
export interface PendingResearchRequestText {
  kind: "proposal" | "comment" | "progress";
  request: string;
  id: string;
  copy: Record<string, unknown>;
  token: string;
  waitingSince: string;
}
export type PendingResearchRequestKind = PendingResearchRequestText["kind"];
export interface PendingResearchRequestQueue { total: number; filteredTotal: number; counts: Record<PendingResearchRequestKind, number>; rows: PendingResearchRequestText[]; }
export interface AtlasResearchRequestModeration {
  pending(kind?: PendingResearchRequestKind, offset?: number): Promise<PendingResearchRequestQueue>;
  approve(kind: PendingResearchRequestText["kind"], id: string, token: string): Promise<boolean>;
  moderate(target: string, comment: string | null): Promise<boolean>;
  moderateProgress(target: string, progress: string): Promise<boolean>;
}
export class PostgresAtlasResearchRequestStore implements AtlasResearchRequestStore, AtlasResearchRequestModeration {
  private readonly pool;
  private readonly schema;
  constructor(options: PostgresAtlasStoreOptions) {
    this.schema = assertSafeAtlasSchema(options.schema ?? "living_evidence");
    this.pool = atlasPool(options);
  }
  async read(actor: string | null, target: string | null, category: string | null, newest: boolean, offset: number) {
    const {rows} = await this.pool.query<{value: AtlasResearchRequestView[]}>(
      "SELECT " + this.schema + ".read_atlas_research_requests($1,$2,$3,$4,$5) AS value",[actor,target,category,newest,offset]);
    return rows[0]!.value;
  }
  async hasStored(actor: string): Promise<boolean> {
    const {rows} = await this.pool.query<{value: {ok: boolean; hasData?: boolean}}>(
      "SELECT " + this.schema + ".write_atlas_research_request($1,'has_data',NULL,'{}'::jsonb) AS value", [actor]);
    const result = rows[0]?.value;
    if (!result?.ok || typeof result.hasData !== "boolean") throw new Error("REQUEST_DATA_UNAVAILABLE");
    return result.hasData;
  }
  async write(actor: string, operation: AtlasResearchRequestOperation, target: string | null, value: Record<string, unknown> = {}) {
    const {rows} = await this.pool.query<{value: AtlasResearchRequestWriteResult}>(
      "SELECT " + this.schema + ".write_atlas_research_request($1,$2,$3,$4::jsonb) AS value",[actor,operation,target,JSON.stringify(value)]);
    return rows[0]!.value;
  }
  async pending(kind?: PendingResearchRequestKind, offset = 0) {
    const {rows} = await this.pool.query<{value: PendingResearchRequestQueue}>(
      "SELECT " + this.schema + ".pending_atlas_research_requests($1,$2) AS value", [kind ?? null, offset]);
    return rows[0]!.value;
  }
  async approve(kind: PendingResearchRequestText["kind"], id: string, token: string) {
    const {rows} = await this.pool.query<{value:boolean}>(
      "SELECT " + this.schema + ".approve_atlas_research_request($1,$2,$3) AS value",[kind,id,token]);
    return rows[0]!.value;
  }
  async moderateProgress(target: string, progress: string) {
    const {rows} = await this.pool.query<{value:boolean}>(
      "SELECT " + this.schema + ".moderate_atlas_research_request_progress($1,$2) AS value",[target,progress]);
    return rows[0]!.value;
  }
  async moderate(target: string, comment: string | null) {
    const {rows} = await this.pool.query<{value:boolean}>(
      "SELECT " + this.schema + ".moderate_atlas_research_request($1,$2) AS value",[target,comment]);
    return rows[0]!.value;
  }
}

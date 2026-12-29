import type { Pool } from "pg";
import { assertSafeAtlasSchema, atlasPool, type PostgresAtlasStoreOptions } from "./atlas-findings.js";

export interface AtlasClassificationWrite {
  cardNumber: number; cardSha256: string; findingNumber: number;
  places?: object; placeKeys?: string[]; topicTags?: object[];
  problems: string[]; declaredAt: string;
}
export interface AtlasClassificationReview {
  publication: string | null; findingNumber: number; places: unknown; topicTags: unknown;
  problems: string[]; declaredAt: string; cursorDigest: string;
}
export interface AtlasTagReadingInspection {
  findingNumber: number; publicationNumber: string | null; declared: unknown; reading: unknown; override: unknown;
}
export interface AtlasClassificationStore {
  inspectTagReadings?(input:{cardNumber?:number;cardSha256?:string;findingNumber?:number;atlasNumber?:string}): Promise<AtlasTagReadingInspection[]>;
  correctTags?(item: string, tags: object[], at: string): Promise<boolean>;
  save(declaration: AtlasClassificationWrite): Promise<void>;
  effective(): Promise<{itemNumber:string; placeKeys:string[] | null; cleared:boolean}[]>;
  inspect(since: string, before?: { at: string; digest: string; position: number }): Promise<AtlasClassificationReview[]>;
}
export class PostgresAtlasClassificationStore implements AtlasClassificationStore {
  private readonly schema: string;
  private readonly pool: Pool;
  constructor(options: PostgresAtlasStoreOptions) {
    this.schema = assertSafeAtlasSchema(options.schema ?? "living_evidence");
    this.pool = atlasPool(options);
  }
  async save(c: AtlasClassificationWrite): Promise<void> {
    await this.pool.query(`SELECT ${this.schema}.save_atlas_classification($1::integer,$2::text,$3::smallint,
      $4::jsonb,$5::text[],$6::jsonb,$7::jsonb,$8::timestamptz)`,
      [c.cardNumber,c.cardSha256,c.findingNumber,c.places === undefined ? null : JSON.stringify(c.places),
        c.placeKeys ?? null,c.topicTags === undefined ? null : JSON.stringify(c.topicTags),JSON.stringify(c.problems),c.declaredAt]);
  }
  async correctTags(item: string, tags: object[], at: string): Promise<boolean> {
    const {rows} = await this.pool.query(`SELECT ${this.schema}.correct_atlas_topic_tags($1,$2::jsonb,$3::timestamptz) AS changed`,
      [item, JSON.stringify(tags), at]);
    return rows[0]?.changed === true;
  }
  async inspectTagReadings(input: Parameters<NonNullable<AtlasClassificationStore["inspectTagReadings"]>>[0]): Promise<AtlasTagReadingInspection[]> {
    const {rows} = await this.pool.query(`SELECT * FROM ${this.schema}.inspect_atlas_tag_readings($1,$2,$3,$4)`,
      [input.cardNumber ?? null,input.cardSha256 ?? null,input.findingNumber ?? null,input.atlasNumber ?? null]);
    return rows.map(r=>({findingNumber:r.finding_number,publicationNumber:r.publication_number,
      declared:r.declared,reading:r.reading,override:r.reviewer_override}));
  }
  async close(): Promise<void> { await this.pool.end(); }
  async effective(): Promise<{itemNumber:string;placeKeys:string[] | null;cleared:boolean}[]> {
    const {rows} = await this.pool.query(`SELECT * FROM ${this.schema}.inspect_atlas_effective_places()`);
    return rows.map(r=>({itemNumber:r.item_number,placeKeys:r.place_keys,cleared:r.cleared}));
  }
  async inspect(since: string, before?: {at:string;digest:string;position:number}): Promise<AtlasClassificationReview[]> {
    const {rows} = await this.pool.query(`SELECT * FROM ${this.schema}.inspect_atlas_classifications(
      $1::timestamptz,$2::timestamptz,$3::text,$4::smallint,51)`,
      [since,before?.at ?? null,before?.digest ?? null,before?.position ?? null]);
    return rows.map(r=>({publication:r.publication_number,findingNumber:r.finding_number,
      places:r.places,topicTags:r.topic_tags,problems:r.problems,declaredAt:new Date(r.declared_at).toISOString(),
      cursorDigest:r.cursor_digest}));
  }
}

import { z } from "zod";
import type { Pool } from "pg";
import { assertSafeAtlasSchema, atlasPool, type PostgresAtlasStoreOptions } from "./atlas-findings.js";

export const ATLAS_TRADITION_GROUPS = ["useful", "correction", "untested"] as const;
export const traditionItemSchema = z.string().regex(/^P-[1-9][0-9]{3,}$/u);
const findingNumber = z.string().regex(/^F-[1-9][0-9]{3,}$/u);
export const traditionBindingSchema = z.string().regex(/^[a-f0-9]{64}$/u);
export const traditionLineSchema = (max: number) => z.string().min(1).refine(text =>
  text === text.trim() && Array.from(text).length <= max && !/[\r\n\u0000-\u001f\u007f\u2028\u2029\p{Cf}]/u.test(text),
  "Give one plain line within the character limit.");
export const storedTraditionLabelSchema = z.object({
  section: z.string().regex(/^[a-z][a-z0-9-]{0,59}$/u),
  tradition: traditionLineSchema(160),
  group: z.enum(ATLAS_TRADITION_GROUPS),
}).strict();
export type AtlasTraditionLabel = z.infer<typeof storedTraditionLabelSchema>;
export const storedTraditionSetSchema = z.object({
  item: traditionItemSchema,
  atlasNumber: findingNumber,
  version: z.number().int().positive(),
  publicationChangedAt: z.string().datetime(),
  binding: traditionBindingSchema,
  labels: z.array(storedTraditionLabelSchema).max(200).refine(labels =>
    new Set(labels.map(label => label.section)).size === labels.length),
}).strict();
export type AtlasTraditionSet = z.infer<typeof storedTraditionSetSchema>;
export const storedTraditionDisagreementSchema = z.object({
  tcmItem: traditionItemSchema, ccmItem: traditionItemSchema,
  tcmBinding: traditionBindingSchema, ccmBinding: traditionBindingSchema,
  line: traditionLineSchema(199),
}).strict();
export type AtlasTraditionDisagreement = z.infer<typeof storedTraditionDisagreementSchema>;
export const atlasTraditionStateSchema = z.object({
  revision: z.number().int().nonnegative(),
  sets: z.array(storedTraditionSetSchema),
  disagreements: z.array(storedTraditionDisagreementSchema),
}).strict();
export type AtlasTraditionState = z.infer<typeof atlasTraditionStateSchema>;
export interface AtlasTraditionEdit {
  revision: number;
  change?: AtlasTraditionSet;
  disagreements?: AtlasTraditionDisagreement[];
}
export interface AtlasTraditionStore {
  inspect(): Promise<AtlasTraditionState>;
  edit(input: AtlasTraditionEdit): Promise<boolean>;
}
const editSchema = z.object({
  revision: z.number().int().nonnegative(),
  change: storedTraditionSetSchema.optional(),
  disagreements: z.array(storedTraditionDisagreementSchema).max(200).refine(rows =>
    new Set(rows.map(row => row.tcmItem + ":" + row.ccmItem)).size === rows.length).optional(),
}).strict().refine(input => input.change !== undefined || input.disagreements !== undefined);
export class AtlasTraditionError extends Error {
  constructor() { super("ATLAS_TRADITION_INPUT_INVALID"); }
}
function checked(input: AtlasTraditionEdit) {
  if (!editSchema.safeParse(input).success) throw new AtlasTraditionError();
}
export class InMemoryAtlasTraditionStore implements AtlasTraditionStore {
  private state: AtlasTraditionState = { revision: 0, sets: [], disagreements: [] };
  async inspect(): Promise<AtlasTraditionState> { return structuredClone(this.state); }
  async edit(input: AtlasTraditionEdit): Promise<boolean> {
    checked(input);
    if (this.state.revision !== input.revision) return false;
    const change = input.change;
    if (change !== undefined && this.state.sets.some(row=>row.item===change.item && row.atlasNumber!==change.atlasNumber))
      throw new AtlasTraditionError();
    const sets = change === undefined ? this.state.sets :
      [...this.state.sets.filter(row => row.atlasNumber !== change.atlasNumber),
        ...(change.labels.length === 0 ? [] : [change])];
    this.state = structuredClone({ revision: input.revision + 1, sets,
      disagreements: input.disagreements ?? this.state.disagreements });
    return true;
  }
}
export class PostgresAtlasTraditionStore implements AtlasTraditionStore {
  readonly schema: string;
  private readonly pool: Pool;
  constructor(options: PostgresAtlasStoreOptions) {
    this.schema = assertSafeAtlasSchema(options.schema ?? "living_evidence");
    this.pool = atlasPool(options);
  }
  async inspect(): Promise<AtlasTraditionState> {
    const { rows } = await this.pool.query<{ state: unknown }>(
      `SELECT ${this.schema}.inspect_atlas_traditions() AS state`);
    return atlasTraditionStateSchema.parse(rows[0]?.state);
  }
  async edit(input: AtlasTraditionEdit): Promise<boolean> {
    checked(input);
    try {
      const { rows } = await this.pool.query<{ changed: boolean }>(
        `SELECT ${this.schema}.set_atlas_traditions($1::integer,$2::jsonb,$3::jsonb) AS changed`,
        [input.revision, input.change === undefined ? null : JSON.stringify(input.change),
          input.disagreements === undefined ? null : JSON.stringify(input.disagreements)]);
      return rows[0]?.changed === true;
    } catch (error) {
      if (error instanceof Error && error.message.includes("ATLAS_TRADITION_INPUT_INVALID")) throw new AtlasTraditionError();
      throw error;
    }
  }
  async close(): Promise<void> { await this.pool.end(); }
}
export const ATLAS_TRADITIONS_READ_SQL = `SELECT jsonb_build_object('revision', singleton.revision,
  'sets', coalesce((SELECT jsonb_agg(label_set ORDER BY atlas_number) FROM atlas_tradition_sets), '[]'::jsonb),
  'disagreements', singleton.disagreements) AS state FROM atlas_tradition_revision singleton WHERE singleton.id = 1`;

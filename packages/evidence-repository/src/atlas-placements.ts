import type { ReportReaderPlaces } from "./atlas-reader-place-keys.js";
import type { Pool } from "pg";

import { assertSafeAtlasSchema, atlasPool, type PostgresAtlasStoreOptions } from "./atlas-findings.js";

// Owner answer 229a (plan docs/superpowers/plans/2026-11-03-atlas-reports-health-tree.md, section 1): where each Atlas
// item sits in the categories, as migration 0025 stores it. The tree is the application's; a placement holds only its
// keys, which the review checks against the tree before it writes. Nothing here is about a person.

/** The most placements one call sets, as migration 0025 takes them. */
export const ATLAS_PLACEMENTS_PER_CALL = 200;

const ITEM_NUMBER = /^[PFR]-[1-9][0-9]{3,}$/u;
const KEY = /^[a-z][a-z0-9-]{0,59}$/u;

export interface AtlasPlaceKey {
  categoryKey: string;
  subcategoryKey: string;
}

export interface AtlasPlacement extends AtlasPlaceKey {
  /** A publication (P-), an accepted finding (F-) or a report (R-). */
  itemNumber: string;
  placedAt: string;
  alsoIn?: readonly AtlasPlaceKey[];
}

/** A change: both keys set an item's place, both null take it out of the tree. */
export interface AtlasPlacementChange {
  itemNumber: string;
  categoryKey: string | null;
  subcategoryKey: string | null;
  /** Omitted keeps existing secondary places. An empty array clears them. */
  alsoIn?: readonly AtlasPlaceKey[];
}

export class AtlasPlacementError extends Error {
  constructor() {
    super("ATLAS_PLACEMENT_INPUT_INVALID");
  }
}

/** The review role's two placement functions. */
export interface AtlasPlacementStore {
  /** How many placements it set or removed. */
  setPlacements(changes: readonly AtlasPlacementChange[], at: string): Promise<number>;
  listPlacements(): Promise<AtlasPlacement[]>;
}

const keyOf = ({ categoryKey, subcategoryKey }: AtlasPlaceKey) => categoryKey + "/" + subcategoryKey;

function validPlaces(change: AtlasPlacementChange): boolean {
  const { categoryKey, subcategoryKey, alsoIn } = change;
  if (categoryKey === null || subcategoryKey === null) {
    return categoryKey === null && subcategoryKey === null &&
      (alsoIn === undefined || (Array.isArray(alsoIn) && alsoIn.length === 0));
  }
  if (typeof categoryKey !== "string" || !KEY.test(categoryKey) ||
      typeof subcategoryKey !== "string" || !KEY.test(subcategoryKey)) return false;
  if (alsoIn === undefined) return true;
  return Array.isArray(alsoIn) && alsoIn.length <= 2 &&
    alsoIn.every((place) => place !== null && typeof place === "object" &&
      typeof place.categoryKey === "string" && KEY.test(place.categoryKey) &&
      typeof place.subcategoryKey === "string" && KEY.test(place.subcategoryKey) &&
      keyOf(place) !== keyOf({ categoryKey, subcategoryKey })) &&
    new Set(alsoIn.map(keyOf)).size === alsoIn.length;
}

function checkChanges(changes: readonly AtlasPlacementChange[], at: string): void {
  const valid = Array.isArray(changes) && changes.length >= 1 && changes.length <= ATLAS_PLACEMENTS_PER_CALL &&
    new Set(changes.map(({ itemNumber }) => itemNumber)).size === changes.length &&
    changes.every((change) => ITEM_NUMBER.test(change.itemNumber) && validPlaces(change)) &&
    Number.isFinite(Date.parse(at));
  if (!valid) throw new AtlasPlacementError();
}

const byItem = (left: AtlasPlacement, right: AtlasPlacement) =>
  left.itemNumber < right.itemNumber ? -1 : left.itemNumber > right.itemNumber ? 1 : 0;

/** Placements in memory, with the same home and secondary places as PostgreSQL. */
export class InMemoryAtlasPlacements implements AtlasPlacementStore {
  private readonly rows = new Map<string, AtlasPlacement>();
  private readonly reportReaderPlaces = new Map<string, ReportReaderPlaces>();

  /** The report verdict stores its reader places only after the legacy home was written. */
  setReportReaderPlaces(itemNumber: string, places: ReportReaderPlaces): void {
    if (this.rows.has(itemNumber)) this.reportReaderPlaces.set(itemNumber, {...places});
  }

  async listReaderPlacements(): Promise<Array<AtlasPlacement & {automatic?: boolean}>> {
    return (await this.listPlacements()).map(row => {
      const places = this.reportReaderPlaces.get(row.itemNumber);
      if (places === undefined) return row;
      const [home,...extra] = [places.problem,places.kind].filter((key): key is string => key !== null);
      return home === undefined ? row : {...row,categoryKey:"health",subcategoryKey:home,
        alsoIn:extra.map(subcategoryKey=>({categoryKey:"health",subcategoryKey})),automatic:true};
    });
  }

  async setPlacements(changes: readonly AtlasPlacementChange[], at: string): Promise<number> {
    checkChanges(changes, at);
    let changed = 0;
    for (const { itemNumber, categoryKey, subcategoryKey, alsoIn } of changes) {
      this.reportReaderPlaces.delete(itemNumber);
      if (categoryKey === null || subcategoryKey === null) {
        if (this.rows.delete(itemNumber)) changed += 1;
      } else {
        const retained = alsoIn ?? this.rows.get(itemNumber)?.alsoIn?.filter((place) =>
          keyOf(place) !== keyOf({ categoryKey, subcategoryKey })) ?? [];
        this.rows.set(itemNumber, { itemNumber, categoryKey, subcategoryKey, placedAt: new Date(at).toISOString(),
          ...(retained.length === 0 ? {} : { alsoIn: retained.map((place) => ({ ...place })) }) });
        changed += 1;
      }
    }
    return changed;
  }

  async listPlacements(): Promise<AtlasPlacement[]> {
    return [...this.rows.values()].map((row) => ({ ...row,
      ...(row.alsoIn === undefined ? {} : { alsoIn: row.alsoIn.map((place) => ({ ...place })) }),
    })).sort(byItem);
  }
}

interface PlacementRow {
  placement_item: string;
  placement_category: string;
  placement_subcategory: string;
  placement_placed_at: Date | string;
  placement_also_in: AtlasPlaceKey[];
}

const isoOf = (value: Date | string) => (value instanceof Date ? value : new Date(value)).toISOString();

/** The placements in PostgreSQL, through the review role's two functions. */
export class PostgresAtlasPlacementStore implements AtlasPlacementStore {
  readonly schema: string;
  private readonly pool: Pool;

  constructor(options: PostgresAtlasStoreOptions) {
    this.schema = assertSafeAtlasSchema(options.schema ?? "living_evidence");
    this.pool = atlasPool(options);
  }

  async setPlacements(changes: readonly AtlasPlacementChange[], at: string): Promise<number> {
    checkChanges(changes, at);
    try {
      const { rows } = await this.pool.query<{ changed: number }>(
        `SELECT ${this.schema}.set_atlas_placements_with_override($1::jsonb, $2::timestamptz) AS changed`,
        [JSON.stringify(changes.map(({ itemNumber, categoryKey, subcategoryKey, alsoIn }) => ({
          item: itemNumber, category: categoryKey, subcategory: subcategoryKey,
          ...(alsoIn === undefined ? {} : {
            also_in: alsoIn.map((place) => ({ category: place.categoryKey, subcategory: place.subcategoryKey })),
          }),
        }))), at]);
      return rows[0]!.changed;
    } catch (error) {
      if (error instanceof Error && error.message.includes("ATLAS_PLACEMENT_INPUT_INVALID")) throw new AtlasPlacementError();
      throw error;
    }
  }

  async listPlacements(): Promise<AtlasPlacement[]> {
    const { rows } = await this.pool.query<PlacementRow>(
      `SELECT placement_item, placement_category, placement_subcategory, placement_placed_at, placement_also_in
         FROM ${this.schema}.inspect_atlas_placements_with_also_in()`);
    return rows.map((row) => ({ itemNumber: row.placement_item, categoryKey: row.placement_category,
      subcategoryKey: row.placement_subcategory, placedAt: isoOf(row.placement_placed_at),
      ...(row.placement_also_in.length === 0 ? {} : { alsoIn: row.placement_also_in }) }));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/** The pages' read of the placements, in the reader's snapshot: the same rows, without the review's functions. */
export const ATLAS_PLACEMENTS_PAGE_SQL = (schema: string) =>
  `SELECT item_number, category_key, subcategory_key, placed_at FROM ${assertSafeAtlasSchema(schema)}.atlas_placements
    ORDER BY item_number`;

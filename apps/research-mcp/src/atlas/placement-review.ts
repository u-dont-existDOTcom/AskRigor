import {
  ATLAS_PLACEMENTS_PER_CALL,
  AtlasPlacementError,
  type AtlasPlacementStore,
  type AtlasPublicationStore,
} from "@askrigor/evidence-repository";
import { z } from "zod";

import { ATLAS_PLACE_KEYS, ATLAS_READER_PLACE_KEYS, atlasPlaceByKey, atlasPlaceOf } from "./health-tree.js";

/**
 * Where Atlas items sit in the categories (owner answer 229a, 3 Nov 2026: "All the health things should be in Health
 * category and whatever applicable subcategories"; plan docs/superpowers/plans/2026-11-03-atlas-reports-health-tree.md,
 * section 1), on review_research_contribution as runtime actions (owner answer 189a: the published tool list stays
 * stable). place_items sets an item's home and up to two additional places, or removes it with a null home.
 * list_unplaced lists the shown publications without a home. The owner's 229a decided the rule, so placing needs
 * no confirmation per item; it publishes nothing and hides nothing.
 */

export const ATLAS_PLACEMENT_ACTIONS = ["place_items", "list_unplaced"] as const;
export type AtlasPlacementAction = typeof ATLAS_PLACEMENT_ACTIONS[number];
export const ATLAS_PLACEMENT_OUTCOMES = ["items_placed", "unplaced_listed"] as const;
export type AtlasPlacementOutcome = typeof ATLAS_PLACEMENT_OUTCOMES[number];

/** How many unplaced publications one page of list_unplaced lists. */
export const UNPLACED_PER_PAGE = 50;
const INSPECT_PAGE = 100;

const ITEM = /^[PFR]-[1-9][0-9]{3,}$/u;
const placeKey = z.string().refine((key) => ATLAS_READER_PLACE_KEYS.includes(key), "Use a place key from list_unplaced.");

/** later_inputs.placements on place_items. */
export const placementsInputSchema = z.array(z.object({
  item: z.string().trim().toUpperCase().regex(ITEM)
    .describe("A publication (P-1003), an accepted finding (F-1007) or a report (R-1001)."),
  subcategory: placeKey.nullable()
    .describe("Its home key, such as mens-health or society-and-history. Null removes it from the tree."),
  also_in: z.array(placeKey).max(2).optional()
    .describe("Up to two other place keys. Omit to keep existing places or send [] to clear them."),
}).strict().refine(({ subcategory, also_in = [] }) =>
  (subcategory !== null || also_in.length === 0) &&
  new Set(also_in).size === also_in.length && !also_in.some((key) => key === subcategory),
{ path: ["also_in"], message: "Use distinct extra places and give the item a different home." }))
  .min(1).max(ATLAS_PLACEMENTS_PER_CALL);

export const atlasPlacementsSchema = z.object({
  changed: z.number().int().nonnegative().nullable(),
  subcategories: z.array(z.object({ key: z.string(), label: z.string() }).strict()),
  unplaced: z.array(z.object({
    publication: z.string().regex(/^P-[1-9][0-9]{3,}$/u),
    atlasNumber: z.string().regex(/^F-[1-9][0-9]{3,}$/u).nullable(),
    state: z.string(),
    claim: z.string().nullable().describe("The finding's claim, at most 200 characters of it."),
  }).strict()).max(UNPLACED_PER_PAGE),
  nextCursor: z.string().nullable(),
}).strict();
export type AtlasPlacements = z.infer<typeof atlasPlacementsSchema>;

export interface AtlasPlacementRequest {
  action: AtlasPlacementAction;
  placements?: z.infer<typeof placementsInputSchema>;
  cursor?: string;
}

export interface AtlasPlacementResult {
  ok: boolean;
  text: string;
  outcome?: AtlasPlacementOutcome;
  error?: { code: "invalid_request"; message: string };
  placements?: AtlasPlacements;
}

const clip = (text: string, length: number) => text.length <= length ? text : `${text.slice(0, length - 1).trimEnd()}…`;
const keysOf = (readerPages: boolean) => readerPages ? ATLAS_READER_PLACE_KEYS : ATLAS_PLACE_KEYS;
const subcategories = (readerPages: boolean) => keysOf(readerPages).map((key) => ({ key, label: atlasPlaceByKey(key, readerPages)!.label }));
const storageOf = (key: string, readerPages: boolean) => ({ categoryKey: atlasPlaceByKey(key, readerPages)!.categoryKey, subcategoryKey: key });
const labelOf = (key: string, readerPages: boolean) => {
  const place = atlasPlaceByKey(key, readerPages)!;
  return place.key === place.categoryKey ? place.label : `${place.categoryLabel} > ${place.label}`;
};

export class AtlasPlacementReview {
  constructor(private readonly deps: { placements: AtlasPlacementStore; publications?: AtlasPublicationStore;
    now: () => Date; readerPages?: boolean }) {}

  async run(request: AtlasPlacementRequest): Promise<AtlasPlacementResult> {
    return request.action === "place_items" ? await this.place(request.placements) : await this.unplaced(request.cursor);
  }

  private async place(placements: AtlasPlacementRequest["placements"]): Promise<AtlasPlacementResult> {
    const parsed = placementsInputSchema.safeParse(placements);
    const readerPages = this.deps.readerPages === true;
    const keys = keysOf(readerPages);
    if (!parsed.success || parsed.data.some(({ subcategory, also_in = [] }) =>
      (subcategory !== null && !keys.includes(subcategory)) || also_in.some((key) => !keys.includes(key)))) {
      return { ok: false, text: "place_items needs later_inputs.placements: 1 to 200 entries of {item, subcategory, " +
        "also_in?}. Use each item once, a home key or null, and up to two different extra keys.", error: { code: "invalid_request",
        message: "later_inputs.placements is missing or not valid." } };
    }
    let changed: number;
    try {
      changed = await this.deps.placements.setPlacements(parsed.data.map(({ item, subcategory, also_in }) => ({
        itemNumber: item,
        ...(subcategory === null ? { categoryKey: null, subcategoryKey: null } : storageOf(subcategory, readerPages)),
        ...(also_in === undefined ? {} : { alsoIn: also_in.map((key) => storageOf(key, readerPages)) }),
      })), this.deps.now().toISOString());
    } catch (error) {
      if (error instanceof AtlasPlacementError) {
        return { ok: false, text: "The placements were not valid; nothing was changed.",
          error: { code: "invalid_request", message: "later_inputs.placements is not valid." } };
      }
      throw error;
    }
    const lines = parsed.data.map(({ item, subcategory, also_in }) =>
      subcategory === null ? `${item}: out of the tree` : `${item}: ${labelOf(subcategory, readerPages)}` +
        (also_in === undefined || also_in.length === 0 ? "" : ` (also in ${also_in.map((key) => labelOf(key, readerPages)).join(", ")})`));
    return {
      ok: true,
      outcome: "items_placed",
      text: `${changed} placement(s) set or removed. ${lines.join("; ")}.`,
      placements: { changed, subcategories: subcategories(readerPages), unplaced: [], nextCursor: null },
    };
  }

  private async unplaced(cursor: string | undefined): Promise<AtlasPlacementResult> {
    const readerPages = this.deps.readerPages === true;
    const before = cursor === undefined ? undefined : /^u([1-9][0-9]{3,})$/u.exec(cursor)?.[1];
    if (cursor !== undefined && before === undefined) {
      return { ok: false, text: "That cursor is not one list_unplaced returned.",
        error: { code: "invalid_request", message: "cursor is not valid." } };
    }
    if (this.deps.publications === undefined) {
      return { ok: false, text: "list_unplaced needs the Atlas publications, which are not configured here.",
        error: { code: "invalid_request", message: "The publications are not configured." } };
    }
    // As on the pages, a placement counts only where it names a subcategory the tree has.
    const placed = new Set((await this.deps.placements.listPlacements())
      .filter(({ categoryKey, subcategoryKey }) => atlasPlaceOf(categoryKey, subcategoryKey, readerPages) !== undefined)
      .map(({ itemNumber }) => itemNumber));
    // A publication kept for AskRigor's research shows on no list, so it needs no place (owner answers 229a and 231a).
    const kept = new Set((await this.deps.publications.inspectKept()).map(({ publicationNumber }) => publicationNumber));
    const unplaced: AtlasPlacements["unplaced"] = [];
    let below = before === undefined ? undefined : Number(before);
    let nextCursor: string | null = null;
    for (;;) {
      const page = await this.deps.publications.inspect({ states: ["unreviewed", "accepted", "edited"],
        limit: INSPECT_PAGE, ...(below === undefined ? {} : { before: below }) });
      for (const view of page) {
        if ((view.state === "unreviewed" && view.published === null) || kept.has(view.publicationNumber)) continue;
        if (placed.has(view.publicationNumber) || (view.atlasNumber !== null && placed.has(view.atlasNumber))) continue;
        if (unplaced.length === UNPLACED_PER_PAGE) {
          nextCursor = `u${unplaced.at(-1)!.publication.slice(2)}`;
          break;
        }
        unplaced.push({ publication: view.publicationNumber, atlasNumber: view.atlasNumber, state: view.state,
          claim: view.published === null ? null : clip(view.published.claim, 200) });
      }
      if (nextCursor !== null || page.length < INSPECT_PAGE) break;
      below = Number(page.at(-1)!.publicationNumber.slice(2));
    }
    return {
      ok: true,
      outcome: "unplaced_listed",
      text: unplaced.length === 0 ? "Every shown publication sits in a subcategory."
        : `${unplaced.length} shown publication(s) sit in no subcategory yet${nextCursor === null ? "" : " (more with " +
          "the cursor)"}. Place them with place_items and later_inputs.placements: [{item, subcategory, also_in?}]. ` +
          "Use keys from placements.subcategories for the home and up to two other places.",
      placements: { changed: null, subcategories: subcategories(readerPages), unplaced, nextCursor },
    };
  }
}

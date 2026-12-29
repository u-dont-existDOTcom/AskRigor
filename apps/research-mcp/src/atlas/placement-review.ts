import { guidancePart } from "../tool-result.js";
import { atlasChanges } from "./change-signal.js";
import { tagsOf } from "./classification.js";
import type { AtlasClassificationStore } from "@askrigor/evidence-repository";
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

export const ATLAS_PLACEMENT_ACTIONS = ["place_items", "list_unplaced", "correct_tags"] as const;
export type AtlasPlacementAction = typeof ATLAS_PLACEMENT_ACTIONS[number];
export const ATLAS_PLACEMENT_OUTCOMES = ["items_placed", "unplaced_listed", "tags_corrected"] as const;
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
  declarations: z.array(z.object({ source: z.literal("AI declaration"), publication:z.string().nullable(),
    findingNumber:z.number(), places:z.unknown(), topicTags:z.unknown(), problems:z.array(z.string()),
    cutFields:z.array(z.string()).optional().describe("Paths whose displayed text is cut, not the full original."), declaredAt:z.string() }).strict()).optional(),
}).strict();
export type AtlasPlacements = z.infer<typeof atlasPlacementsSchema>;

export interface AtlasPlacementRequest {
  action: AtlasPlacementAction;
  placements?: z.infer<typeof placementsInputSchema>;
  cursor?: string;
  classificationSince?: string;
  tagCorrection?: { item: string; topic_tags: unknown };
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
    now: () => Date; readerPages?: boolean; classifications?: AtlasClassificationStore }) {}

  async run(request: AtlasPlacementRequest): Promise<AtlasPlacementResult> {
    if (request.action === "correct_tags") return await this.correctTags(request.tagCorrection);
    return request.action === "place_items" ? await this.place(request.placements)
      : request.classificationSince !== undefined ? await this.declarations(request.classificationSince,request.cursor)
      : await this.unplaced(request.cursor);
  }

  private async correctTags(input: AtlasPlacementRequest["tagCorrection"]): Promise<AtlasPlacementResult> {
    const invalid = (message: string): AtlasPlacementResult => ({ok:false, text:message,
      error:{code:"invalid_request",message}});
    if (!this.deps.readerPages || !this.deps.classifications?.correctTags)
      return invalid("Atlas tag review is not enabled.");
    const item = input?.item.trim().toUpperCase();
    if (!item || !/^[PF]-[1-9][0-9]{3,}$/u.test(item)) return invalid("Give one P or F number.");
    const problems: string[] = [];
    const tags = tagsOf(input?.topic_tags, problems);
    if (tags === undefined) return invalid("Give a valid tag list, or [] to clear the tags.");
    if (!await this.deps.classifications.correctTags(item,tags,this.deps.now().toISOString()))
      return invalid("No eligible publication for that finding.");
    atlasChanges.announce();
    return {ok:true,outcome:"tags_corrected",text:`Tags corrected for ${item}. ${guidancePart("On an eligible finding they go public without another reading; use no individual's name or accusation in any language.")} ` + guidancePart(problems.join("; "), problems.length ? "Tag adjustments: " + problems.join("; ") : "")};
  }

  private async declarations(since: string, cursor?: string): Promise<AtlasPlacementResult> {
    const store = this.deps.classifications;
    const invalid = (): AtlasPlacementResult => ({ok:false,text:"Use a valid UTC date and the declaration cursor returned by list_unplaced.",
      error:{code:"invalid_request",message:"Invalid classification date or cursor."}});
    if (!this.deps.readerPages || !store) return {ok:false,text:"AI declaration review is not enabled.",
      error:{code:"invalid_request",message:"AI declaration review is not enabled."}};
    const date = new Date(since + "T00:00:00.000Z");
    if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0,10) !== since) return invalid();
    let before: {at:string;digest:string;position:number} | undefined;
    if (cursor !== undefined) {
      try {
        if (!cursor.startsWith("d")) return invalid();
        const [from,at,digest,position] = JSON.parse(Buffer.from(cursor.slice(1),"base64url").toString("utf8"));
        if (from !== since || typeof at !== "string" || !Number.isFinite(Date.parse(at)) ||
            typeof digest !== "string" || !/^[a-f0-9]{64}$/u.test(digest) || !Number.isInteger(position) ||
            position < 1 || position > 5) return invalid();
        before = {at,digest,position};
      } catch { return invalid(); }
    }
    const rows = await store.inspect(date.toISOString(),before);
    const selected = rows.slice(0,50);
    const last = selected.at(-1);
    const nextCursor = rows.length > 50 && last ? "d" + Buffer.from(JSON.stringify(
      [since,last.declaredAt,last.cursorDigest,last.findingNumber])).toString("base64url") : null;
    const declarations = selected.map(({cursorDigest: _digest,...row}) => {
      const cutFields = row.problems.flatMap(problem => {
        const cut = /^(places\.(?:problem|kind|further)\.(?:reason|suggested_name)): cut to (?:150|40) characters$/u.exec(problem);
        return cut ? [cut[1]!] : [];
      });
      return {source:"AI declaration" as const,...row,...(cutFields.length ? {cutFields: [...new Set(cutFields)]} : {})};
    });
    return {ok:true,outcome:"unplaced_listed",
      text:`${declarations.length} AI declaration(s) since ${since}; ${guidancePart("places, reasons, suggestions, tags and other names are AI-written, not reviewer decisions.", "Places, reasons, suggestions, tags and other names are AI-written, not reviewer decisions.")} ` +
        (declarations.some(row => row.cutFields?.length)
          ? guidancePart("Every field listed in cutFields is cut: it shows only the beginning, not the whole original text. ") : "") +
        JSON.stringify(declarations) + (nextCursor ? " Next cursor: " + nextCursor : ""),
      placements:{changed:null,subcategories:subcategories(true),unplaced:[],nextCursor,declarations}};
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
    const cleared = new Set<string>();
    if (readerPages && this.deps.classifications) {
      for (const row of await this.deps.classifications.effective()) {
        if (row.cleared) cleared.add(row.itemNumber);
        else if (row.placeKeys?.some(key=>atlasPlaceByKey(key,true) !== undefined)) placed.add(row.itemNumber);
      }
    }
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
        if (!cleared.has(view.publicationNumber) && (placed.has(view.publicationNumber) ||
            (view.atlasNumber !== null && placed.has(view.atlasNumber)))) continue;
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
          "the cursor)"}. ${guidancePart("Place them with place_items and later_inputs.placements: [{item, subcategory, also_in?}]. " +
          "Use keys from placements.subcategories for the home and up to two other places.")}`,
      placements: { changed: null, subcategories: subcategories(readerPages), unplaced, nextCursor },
    };
  }
}

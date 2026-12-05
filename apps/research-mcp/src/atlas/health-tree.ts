/**
 * The Atlas's categories (owner answer 229a, 3 Nov 2026: "All the health things should be in Health category and
 * whatever applicable subcategories"; plan docs/superpowers/plans/2026-11-03-atlas-reports-health-tree.md, section 1).
 * Health holds every health item, each in one subcategory named as on the 30 Oct channel-registry list, so the Atlas,
 * the registry and the news check share one tree. Another field gets a category of its own when its first item
 * arrives. Where an item sits is data (a placement the review sets with place_items), not code.
 */

export interface AtlasSubcategory {
  /** The page's path segment, such as colds-flu-and-infections. */
  key: string;
  label: string;
  group?: "problem" | "kind";
}

export interface AtlasCategory {
  key: string;
  label: string;
  subcategories: readonly AtlasSubcategory[];
}

const subcategory = (key: string, label: string): AtlasSubcategory => Object.freeze({ key, label });

export const HEALTH: AtlasCategory = Object.freeze({
  key: "health",
  label: "Health",
  subcategories: Object.freeze([
    subcategory("colds-flu-and-infections", "Colds, flu and infections"),
    subcategory("dizziness-balance-and-ears", "Dizziness, balance and ears"),
    subcategory("neck-and-back-pain", "Neck and back pain"),
    subcategory("joints-muscles-and-pain", "Joints, muscles and pain"),
    subcategory("diet-and-weight", "Diet and weight"),
    subcategory("blood-sugar", "Blood sugar"),
    subcategory("heart-and-blood-pressure", "Heart and blood pressure"),
    subcategory("sleep", "Sleep"),
    subcategory("mental-health-and-stress", "Mental health and stress"),
    subcategory("gut-health", "Gut health"),
    subcategory("womens-health", "Women’s health"),
    subcategory("mens-health", "Men’s health"),
    subcategory("strength-and-fitness", "Strength and fitness"),
    subcategory("supplements", "Supplements"),
    subcategory("long-term-illnesses", "Long-term illnesses"),
    subcategory("skin-hair-and-nails", "Skin, hair and nails"),
    subcategory("eyes", "Eyes"),
    subcategory("brain-and-memory", "Brain and memory"),
    subcategory("bladder-and-kidneys", "Bladder and kidneys"),
    subcategory("hospital-care", "Hospital care"),
    subcategory("toxins-and-detox", "Toxins and detox"),
    subcategory("home-and-environment", "Home and environment"),
  ]),
});

export const CATEGORY_KEY = /^[a-z][a-z0-9-]{0,59}$/u;

export const healthPath = (subcategoryKey?: string) =>
  subcategoryKey === undefined ? "/atlas/health" : `/atlas/health/${subcategoryKey}`;

export function categoryOf(key: string): AtlasCategory | undefined {
  return ATLAS_CATEGORIES.find((category) => category.key === key);
}

export function subcategoryOf(categoryKey: string, subcategoryKey: string): AtlasSubcategory | undefined {
  return categoryOf(categoryKey)?.subcategories.find((entry) => entry.key === subcategoryKey);
}

const kind = (key: string, label: string): AtlasSubcategory => ({ key, label, group: "kind" });

/** Owner answer 453. The old list remains the view when reader pages are off. */
export const READER_HEALTH: AtlasCategory = {
  ...HEALTH,
  subcategories: [
    ...HEALTH.subcategories.filter(({ key }) => key !== "supplements" && key !== "toxins-and-detox")
      .map((entry): AtlasSubcategory => ({ ...entry, group: "problem" })),
    { key: "lungs-breathing-and-allergies", label: "Lungs, breathing and allergies", group: "problem" },
    { key: "cancer", label: "Cancer", group: "problem" },
    kind("vaccines", "Vaccines"),
    kind("supplements", "Supplements"),
    kind("medicines", "Medicines"),
    kind("herbs-and-plants", "Herbs and plants"),
    kind("food-and-diet", "Food and diet"),
    kind("practices-and-therapies", "Practices and therapies"),
    kind("tests-and-screening", "Tests and screening"),
    kind("toxins-and-detox", "Toxins and exposures"),
  ],
};

export const SOCIETY_AND_HISTORY: AtlasCategory = {
  key: "society-and-history", label: "Society and history", subcategories: [],
};
export const SOCIETY_AND_HISTORY_PATH = "/atlas/society-and-history";

export const ATLAS_CATEGORIES: readonly AtlasCategory[] = [READER_HEALTH, SOCIETY_AND_HISTORY];

export interface AtlasPlace extends AtlasSubcategory {
  categoryKey: string;
  categoryLabel: string;
  path: string;
}

/** A top-level category without subcategories uses its own key in both storage fields. */
export function atlasPlaceOf(categoryKey: string, subcategoryKey: string): AtlasPlace | undefined {
  const category = categoryOf(categoryKey);
  if (category === undefined) return undefined;
  const place = category.subcategories.length === 0 && category.key === subcategoryKey
    ? category : subcategoryOf(categoryKey, subcategoryKey);
  if (place === undefined) return undefined;
  return { key: place.key, label: place.label, categoryKey, categoryLabel: category.label,
    path: category === SOCIETY_AND_HISTORY ? SOCIETY_AND_HISTORY_PATH : healthPath(place.key) };
}

export const ATLAS_PLACE_KEYS = ATLAS_CATEGORIES.flatMap(({ key, subcategories }) =>
  subcategories.length === 0 ? [key] : subcategories.map((entry) => entry.key));

export function atlasPlaceByKey(key: string): AtlasPlace | undefined {
  for (const { key: categoryKey } of ATLAS_CATEGORIES) {
    const place = atlasPlaceOf(categoryKey, key);
    if (place !== undefined) return place;
  }
  return undefined;
}

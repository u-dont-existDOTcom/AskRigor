/** Exact storage validation shared by the two report/glance adapters (migration 0081).
 * The application validates the same groups against the live reader tree. */
export const READER_PROBLEM_KEYS = [
  "bladder-and-kidneys", "blood-sugar", "brain-and-memory", "cancer", "colds-flu-and-infections",
  "dizziness-balance-and-ears", "eyes", "gut-health", "heart-and-blood-pressure", "home-and-environment",
  "hospital-care", "joints-muscles-and-pain", "long-term-illnesses", "lungs-breathing-and-allergies", "mens-health",
  "mental-health-and-stress", "neck-and-back-pain", "skin-hair-and-nails", "sleep", "strength-and-fitness",
  "diet-and-weight", "womens-health",
] as const;
export const READER_KIND_KEYS = [
  "vaccines", "supplements", "medicines", "herbs-and-plants", "food-and-diet", "practices-and-therapies",
  "tests-and-screening", "toxins-and-detox",
] as const;
export const isReaderProblem = (key: unknown): key is string =>
  typeof key === "string" && (READER_PROBLEM_KEYS as readonly string[]).includes(key);
export const isReaderKind = (key: unknown): key is string =>
  typeof key === "string" && (READER_KIND_KEYS as readonly string[]).includes(key);
export const isLegacyHealthPlace = (key: unknown): key is string =>
  (isReaderProblem(key) && key !== "cancer" && key !== "lungs-breathing-and-allergies") ||
  key === "supplements" || key === "toxins-and-detox";
export interface ReportReaderPlaces { problem: string | null; kind: string | null }
export function validReportReaderPlaces(places: ReportReaderPlaces): boolean {
  return places !== null && typeof places === "object" &&
    (places.problem === null || isReaderProblem(places.problem)) &&
    (places.kind === null || isReaderKind(places.kind)) &&
    (places.problem !== null || places.kind !== null);
}

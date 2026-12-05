import { sha256, type AtlasPublishedFinding } from "@askrigor/evidence-repository";

export interface AtlasAutomaticShowingRequest {
  /** Binds the review to the exact fields this version would expose. */
  version: string;
  finding: AtlasPublishedFinding;
}

export type AtlasAutomaticShowingReview = (request: AtlasAutomaticShowingRequest) => {
  version: string;
  classification: "low_risk" | "identifiable_person" | "safety_claim" | "uncertain";
  requiredChecks: "passed" | "unverified" | "failed";
};

/** The reviewer must be injected by trusted code. There is no caller-supplied shortcut or live reviewer in this trial. */
export function canShowAutomatically(
  review: AtlasAutomaticShowingReview | undefined,
  cardSha256: string,
  findingNumber: number,
  finding: AtlasPublishedFinding,
): boolean {
  if (review === undefined) return false;
  const version = sha256(JSON.stringify(["atlas-automatic-showing.v1", cardSha256, findingNumber, finding]));
  try {
    const decision = review({ version, finding: structuredClone(finding) });
    return decision.version === version && decision.classification === "low_risk" && decision.requiredChecks === "passed";
  } catch {
    return false;
  }
}

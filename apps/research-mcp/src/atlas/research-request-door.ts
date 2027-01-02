import { createHash } from "node:crypto";
import { FINDINGS_SAVE_OFFER, FINDINGS_AND_MAP_SAVE_OFFER } from "../findings/card.js";
import { PostgresAtlasResearchRequestStore, type AtlasResearchRequestStore } from "@askrigor/evidence-repository";
import { researchContributorAccessConfigFromEnv, researchContributionReviewConfigFromEnv } from "../config.js";
import { researchReceiptSecretFromEnv } from "../research-receipts.js";
import { participantKeyFor, publicOriginFrom, secretFromBase64Url } from "./participation.js";
import { verifyResearchRequestSubmission, researchRequestTitleKey, researchRequestDigest, type ResearchRequestProposal, type ResearchRequestSubmit } from "./research-request-contract.js";

export interface AtlasResearchRequestDoor {
  enabled: boolean;
  readOnly?: boolean;
  store: AtlasResearchRequestStore;
  participantKeyFor(subject: string): string;
  publicOrigin: string;
  secret?: string;
}
export function atlasResearchRequestDoorFromEnv(env: NodeJS.ProcessEnv = process.env): AtlasResearchRequestDoor | undefined {
  try {
    const participantSecret = secretFromBase64Url(env.ASKRIGOR_ATLAS_PARTICIPANT_SECRET_BASE64URL);
    const sessionKey = secretFromBase64Url(env.ASKRIGOR_ATLAS_SESSION_KEY_BASE64URL);
    const publicOrigin = publicOriginFrom(env.ASKRIGOR_ATLAS_PUBLIC_ORIGIN);
    const access = researchContributorAccessConfigFromEnv(env);
    if (!participantSecret || !sessionKey || !publicOrigin || !access) return undefined;
    const settings = { publicOrigin, sessionKey, participantSecret, identitySecret: access.identitySecret };
    const secret = researchReceiptSecretFromEnv(env);
    return {
      enabled: env.ASKRIGOR_ATLAS_RESEARCH_REQUESTS_PLUGIN === "enabled" &&
        env.ASKRIGOR_ATLAS_RESEARCH_REQUESTS === "enabled" &&
        env.ASKRIGOR_ATLAS_PAGES === "enabled" && env.ASKRIGOR_ATLAS_PARTICIPATION === "enabled" && secret !== undefined &&
        researchContributionReviewConfigFromEnv(env) !== undefined,
      readOnly: env.ASKRIGOR_ATLAS_RESEARCH_REQUESTS_PLUGIN === "read-only" &&
        env.ASKRIGOR_ATLAS_RESEARCH_REQUESTS === "enabled" && env.ASKRIGOR_ATLAS_PAGES === "enabled",
      store: new PostgresAtlasResearchRequestStore({connectionString:access.connectionString,schema:access.schema,ssl:access.ssl}),
      participantKeyFor: subject => participantKeyFor(settings,subject),
      publicOrigin, ...(secret === undefined ? {} : {secret})
    };
  } catch { return undefined; }
}
export function atlasResearchRequestModerationFromEnv(env: NodeJS.ProcessEnv = process.env) {
  try {
    const review = researchContributionReviewConfigFromEnv(env);
    return review === undefined ? undefined : new PostgresAtlasResearchRequestStore({
      connectionString:review.connectionString,schema:review.schema,ssl:review.ssl
    });
  } catch { return undefined; }
}
export async function submitResearchRequest(door: AtlasResearchRequestDoor, subject: string, account: string,
  input: ResearchRequestSubmit, now = new Date()) {
  if (!door.enabled || !door.secret || !verifyResearchRequestSubmission(input,door.secret,account,now)) {
    return {ok:false as const};
  }
  return door.store.write(door.participantKeyFor(subject),"submit",null,{
    titleKey:researchRequestTitleKey(input.proposal.question),
    proposalKey:researchRequestDigest(input.proposal),
    // The verifier accepts whitespace and equivalent encodings of the MAC.
    // Consume the authenticated body once, regardless of that representation.
    receipt:createHash("sha256").update(input.finalizationReceipt.trim().split("~").slice(0,4).join("~")).digest("hex"),
    proposal: input.proposal,
  });
}

/** Reserve the single offer only after the final result is known. The ordinary check never depends on this store. */
export async function reserveResearchRequestOffer(door: AtlasResearchRequestDoor, subject: string, proposal: ResearchRequestProposal): Promise<boolean> {
  if (!door.enabled) return false;
  try {
    return (await door.store.write(door.participantKeyFor(subject), "offer", null, { titleKey: researchRequestTitleKey(proposal.question), proposalKey: researchRequestDigest(proposal) })).ok;
  } catch { return false; }
}

/** The existing findings-save offer is an exact server-produced caveat, not a judgment of the answer's language. */
export function findingsSaveOfferTakesPriority(caveats:readonly string[]): boolean {
  return caveats.some(c=>c.includes(FINDINGS_SAVE_OFFER)||c.includes(FINDINGS_AND_MAP_SAVE_OFFER));
}

/** A sharing offer added by the connector also takes priority, before any reservation. */
export async function settleResearchRequestOffer(
  door: AtlasResearchRequestDoor | undefined,
  subject: string | undefined,
  result: { research_request_offer?: { proposal: ResearchRequestProposal }; finalization_receipt?: string; share_offer?: unknown; caveats?: readonly string[] },
): Promise<void> {
  if (!result.research_request_offer) return;
  if (result.share_offer !== undefined || findingsSaveOfferTakesPriority(result.caveats??[]) || !door || !subject || !result.finalization_receipt ||
      !await reserveResearchRequestOffer(door, subject, result.research_request_offer.proposal)) {
    delete result.research_request_offer;
  }
}

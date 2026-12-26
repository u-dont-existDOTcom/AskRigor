import { guidancePart } from "../tool-result.js";
import { z } from "zod";
import { ATLAS_CLAIM_SOURCE_NAMES, type AtlasClaimSourceStore } from "@askrigor/evidence-repository";
import type { AtlasReviewResult } from "../findings/atlas-review.js";
import type { AtlasFindingModel } from "./page-data.js";
import { claimSourceLinkAllowed, claimSourceProblem } from "./person-claims.js";

export const ATLAS_CLAIM_SOURCE_ACTIONS = ["record_claim_source","remove_claim_source","list_claim_sources"] as const;
export type ClaimSourceAction = typeof ATLAS_CLAIM_SOURCE_ACTIONS[number];
const exact = (max: number) => z.string().min(1).max(max).refine(value=>value.trim().length > 0);
const linkSchema = z.object({ name:z.enum(ATLAS_CLAIM_SOURCE_NAMES),link:exact(2000) }).strict();
const detailSchema = z.object({place:exact(2000),words:exact(4000),part:exact(4000)}).strict();
const sourceSchema = linkSchema.extend(detailSchema.shape);
export const CLAIM_SOURCE_GUIDANCE = "Every claim in the sentence needs a source; otherwise leave the warning. " +
  "Never record an accusation of wrongdoing, whatever kind the reading gave it. These are the reviewer's judgments.";
export const claimSourcePageCursorSchema = z.object({
  mode:z.enum(["rows","details"]),viewSha256:z.string().regex(/^[a-f0-9]{64}$/u),
  offset:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),check:z.string().regex(/^[a-f0-9]{8}$/u),
}).strict();
export const claimSourceInputSchema = z.object({
  publicationNumber:exact(32).optional(),page:claimSourcePageCursorSchema.optional(),sentence:exact(4000).optional(),sentenceKey:z.string().regex(/^[a-f0-9]{64}$/u).optional(),
  sources:z.array(sourceSchema).min(1).max(4).optional(),
}).strict();
export type ClaimSourceInput = z.infer<typeof claimSourceInputSchema>;
const historySchema = z.object({
  recordNumber:z.number().int(),publicationNumber:z.string(),sentenceKey:z.string(),label:z.string(),claimKind:z.string(),
  foldedNames:z.array(z.string()),evidenceKey:z.string(),sources:z.array(linkSchema),recordedAt:z.string(),
  endedAt:z.string().nullable(),endReason:z.string().nullable(),details:z.array(detailSchema).nullable(),
  applies:z.boolean(),reason:z.string().nullable(),
}).strict();
export const claimSourceHistorySchema = z.array(historySchema);
export type ClaimSourceHistory = z.infer<typeof claimSourceHistorySchema>;
export const claimSourceRowsSchema = z.array(historySchema.pick({
  recordNumber:true,publicationNumber:true,sentenceKey:true,recordedAt:true,endedAt:true,applies:true,reason:true,
}).extend({sourceNames:z.array(z.enum(ATLAS_CLAIM_SOURCE_NAMES))}).strict());
export type ClaimSourceRows = z.infer<typeof claimSourceRowsSchema>;
export const claimSourcePageSchema = z.object({
  mode:z.enum(["rows","details"]),publicationNumber:exact(32).optional(),total:z.number().int().nonnegative(),viewSha256:z.string().regex(/^[a-f0-9]{64}$/u),
  start:z.number().int().nonnegative(),endExclusive:z.number().int().nonnegative(),totalUnits:z.number().int().nonnegative(),
  json:z.string().min(1).optional(),guidance:z.string(),
  next:claimSourcePageCursorSchema.optional(),
  nextCall:z.object({action:z.literal("list_claim_sources"),later_inputs:z.object({
    claimSource:z.object({publicationNumber:exact(32).optional(),page:claimSourcePageCursorSchema}).strict(),
  }).strict()}).strict().optional(),
}).strict();

export interface ClaimSourceReviewDependencies {
  store:AtlasClaimSourceStore;
  /** Always the pages' own reader, including the mark and a private view of eligibility. */
  load(publicationNumber:string):Promise<AtlasFindingModel|undefined>;
}
const refused = (reason: string): AtlasReviewResult => ({
  ok:false,text:`Nothing was recorded: ${reason}. ${guidancePart(CLAIM_SOURCE_GUIDANCE)}`,
  error:{code:"invalid_request",message:reason},
});
const P = /^P-[1-9][0-9]{3,}$/u;

export async function reviewClaimSource(deps: ClaimSourceReviewDependencies, action: ClaimSourceAction,
  input: ClaimSourceInput | undefined, now: Date): Promise<AtlasReviewResult> {
  if (action === "list_claim_sources") {
    if (input?.sentence !== undefined || input?.sentenceKey !== undefined || input?.sources !== undefined ||
        (input?.publicationNumber !== undefined && !P.test(input.publicationNumber))) {
      return refused("list_claim_sources takes only a P-number and/or its returned page marker");
    }
    const records = (await deps.store.listClaimSources()).filter(record =>
      input?.publicationNumber === undefined || record.publicationNumber === input.publicationNumber);
    const pages = new Map<string,AtlasFindingModel|undefined>();
    const results: ClaimSourceHistory = [];
    for (const record of records) {
      if (record.endedAt === null && !pages.has(record.publicationNumber)) {
        pages.set(record.publicationNumber,await deps.load(record.publicationNumber));
      }
      const model = pages.get(record.publicationNumber);
      const item = model?.finding.personClaims?.claimSourceReview?.find(s=>s.key===record.sentenceKey);
      const reason = claimSourceProblem(record,item);
      results.push({...record,applies:reason===null,reason});
    }
    // Keep applicable records first, temporarily inapplicable records next, and definitively ended ones last.
    const rank = (record: ClaimSourceHistory[number]) => record.applies ? 0 : record.endedAt === null ? 1 : 2;
    results.sort((a,b)=>rank(a)-rank(b)||a.recordNumber-b.recordNumber);
    const text = `${results.length} claim source records, active and ended. ${guidancePart(CLAIM_SOURCE_GUIDANCE)}`;
    if (input?.publicationNumber !== undefined) return {ok:true,text,claimSourceDetails:results};
    // The unfiltered view never returns the private words, locations, exact confirmed parts or links.
    const rows:ClaimSourceRows = results.map(({recordNumber,publicationNumber,sentenceKey,recordedAt,endedAt,applies,reason,sources}) =>
      ({recordNumber,publicationNumber,sentenceKey,recordedAt,endedAt,applies,reason,sourceNames:sources.map(s=>s.name)}));
    return {ok:true,text,claimSources:rows};
  }
  if (input?.publicationNumber === undefined || !P.test(input.publicationNumber)) return refused("a P-number is required");
  if (input.page !== undefined) return refused("page markers are only for list_claim_sources");
  if (action === "remove_claim_source") {
    if (input.sentenceKey === undefined || input.sentence !== undefined || input.sources !== undefined) {
      return refused("remove_claim_source needs the P-number and sentenceKey from list_claim_sources");
    }
    const removed = await deps.store.removeClaimSource(input.publicationNumber,input.sentenceKey,now.toISOString());
    return {ok:true,text:removed?"The source record is ended; the finding keeps its ordinary verdict and warning."
      :"No active source record to remove."};
  }
  if (input.sentence === undefined || input.sources === undefined || input.sentenceKey !== undefined) {
    return refused("record_claim_source needs the exact sentence and one to four sources");
  }
  const links = input.sources.map(({name,link})=>({name,link}));
  if (!links.every(claimSourceLinkAllowed)) return refused("source link or name not allowed (HTTPS, page guard, no YouTube)");
  if (!input.sources.every(({part})=>input.sentence!.includes(part))) return refused("each confirmed part must occur letter for letter in the sentence");
  const model = await deps.load(input.publicationNumber);
  const view = model?.finding.personClaims;
  if (view === undefined || view.state !== "read" || view.readingDigest === null) return refused("reading is not current or the page is not shown");
  const sentence = view.claimSourceReview?.find(s=>s.text===input.sentence);
  if (sentence === undefined) return refused("the exact sentence is not on the page");
  if (sentence.reason !== null) return refused(sentence.reason);
  if (sentence.label === null || sentence.kind === null) return refused("the sentence has no eligible reading");
  const result = await deps.store.recordClaimSource({publicationNumber:input.publicationNumber,sentenceKey:sentence.key,
    readingDigest:view.readingDigest,label:sentence.label,claimKind:sentence.kind,foldedNames:sentence.foldedNames,
    evidenceKey:sentence.evidenceKey,sources:links,recordedAt:now.toISOString(),
    details:input.sources.map(({place,words,part})=>({place,words,part}))});
  if (result !== "recorded" && result !== "unchanged") {
    const reasons:Record<string,string> = {stale_reading:"reading changed; read the page again",
      erased:"publication's texts were erased",unknown_publication:"publication not found",
      removed_or_disputed:"sentence is removed or disputed, including waiting reports"};
    return refused(reasons[result] ?? "the record was refused");
  }
  return {ok:true,text:`${result==="recorded"?"Source record saved":"Identical source record unchanged; its original date stays"}. ${guidancePart(CLAIM_SOURCE_GUIDANCE)}`};
}

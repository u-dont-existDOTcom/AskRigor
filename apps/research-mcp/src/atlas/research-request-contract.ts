import { createHash } from "node:crypto";
import { z } from "zod";
import { discoveryQueryDigest, plainAnswerAccountBinding, verifyResearchReceipt } from "../research-receipts.js";
import { reportTextProblem } from "./report-pages.js";
import { sourceIdentifierOf } from "./page-data.js";

export const REQUEST_CATEGORIES = {
  clinical: "Clinical research",
  neuroscience: "Neuroscience and psychology",
  nutrition: "Nutrition and metabolism",
  basic: "Basic and translational science",
  public_health: "Public health",
  methods: "Research methods",
  other: "Other research",
} as const;
export const requestCategorySchema = z.enum(["clinical", "neuroscience", "nutrition", "basic", "public_health", "methods", "other"]);
export type RequestCategory = z.infer<typeof requestCategorySchema>;
export const requestIdSchema = z.string().regex(/^RR-(?:0001|[1-9][0-9]{3,})$/u);
const text = (max: number) => z.string().trim().min(1).max(max);
const databaseSchema = z.enum(["pubmed", "europepmc", "openalex", "ctgov"]);
const querySchema = z.object({ database: databaseSchema, query: text(450), screened: z.number().int().nonnegative().max(10000) }).strict();
const studySchema = z.object({ id: text(160), difference: text(500) }).strict();
const proposalFields = {
  question: text(250),
  category: requestCategorySchema,
  importance: text(700),
  gap: text(900),
  design: text(1500),
  limitations: text(700),
  closest: z.array(studySchema).max(8),
  humanTrial: z.boolean(),
  registryReason: text(200).optional(),
};
export const researchRequestCandidateSchema = z.object({
  ...proposalFields,
  absenceQuote: text(3000),
  searches: z.array(querySchema).min(2).max(8),
  // These are semantic declarations by the researching AI, not server-measured outcomes.
  allRelevantScreened: z.literal(true),
  citationChainsChecked: z.literal(true),
  noDirectMatch: z.literal(true),
  noMaterialAccessGap: z.literal(true),
  publicOnly: z.literal(true),
}).strict();
export type ResearchRequestCandidate = z.infer<typeof researchRequestCandidateSchema>;
export const researchRequestProposalSchema = z.object({
  ...proposalFields,
  searches: z.array(querySchema.extend({ returned: z.number().int().nonnegative(), searchedOn: z.iso.date() }).strict()).min(2).max(8),
  checkedOn: z.iso.date(),
}).strict();
export type ResearchRequestProposal = z.infer<typeof researchRequestProposalSchema>;
export const researchRequestSubmitSchema = z.object({
  proposal: researchRequestProposalSchema,
  finalizationReceipt: z.string().min(1).max(32768),
  confirmed: z.literal(true),
}).strict();
export type ResearchRequestSubmit = z.infer<typeof researchRequestSubmitSchema>;
export const researchRequestOfferSchema = z.object({ proposal: researchRequestProposalSchema, instructions: z.string() }).strict();

export const RESEARCH_REQUEST_GUIDANCE = "Research requests: if your research exposes a worthwhile unanswered question, suggest a research request when warranted; if the person is interested, " +
  "check the exact missing comparison, alternate terms, PubMed or Europe PMC, OpenAlex, trial registries for human trials, and relevant citation chains. " +
  "Read/audit the closest relevant studies; do not propose a checked gap if an answering study was found or a material source is inaccessible. " +
  "With finalize_research, use later_inputs.researchRequest: {question, category (clinical, neuroscience, nutrition, basic, public_health, methods, other), " +
  "importance, gap, design, limitations, closest:[{id,difference}], humanTrial, registryReason (if not a human trial), absenceQuote (exact support_not_located sentence in the checked draft), " +
  "searches:[{database,query,screened}], allRelevantScreened:true, citationChainsChecked:true, noDirectMatch:true, noMaterialAccessGap:true, publicOnly:true}. " +
  "Only use completed focused searches with signed receipts and actual screened counts; include the exact alternate-name searches in name_forms. " +
  "Do not put personal details or a private story in the public proposal. The check does not prove no study exists anywhere. " +
  "AskRigor hosts ideas for independent researchers; it does not conduct the proposed research. Never publish without explicit permission for the exact public copy.";

export const RESEARCH_REQUEST_CONSENT = "Show the exact proposal, including its search scope, to the person. Explain that it will be public, " +
  "with anonymous proposal authorship, priority votes and comments; AskRigor keeps a private pseudonymous account key so they can withdraw it. " +
  "Only after the person explicitly agrees to this exact public copy, call manage_research_access action submit_research_request with " +
  "later_inputs.atlasResearchRequest:{proposal: the exact proposal returned here, finalizationReceipt: this check's finalization_receipt, confirmed:true}. " +
  "Do not submit on ordinary free-use agreement or infer consent. AskRigor does not conduct or fund the proposed study.";

type Receipt = { kind: string; claims: Record<string, string | string[]>; issuedAt: string };
type Evidence = {
  receipts: readonly Receipt[];
  gapQuotes: readonly string[];
  draft: string;
  registered: boolean;
  rejected: number;
  nameFormsSearched: number;
  nameFormQueries: readonly string[];
  audited: (id: string) => boolean;
  now: Date;
};

function privacyProblems(proposal: Pick<ResearchRequestCandidate, "question"|"importance"|"gap"|"design"|"limitations"|"registryReason"|"closest"|"searches">): string[] {
  const fields = [proposal.question, proposal.importance, proposal.gap, proposal.design, proposal.limitations,
    ...(proposal.registryReason ? [proposal.registryReason] : []), ...proposal.closest.map(s => s.difference),
    ...proposal.searches.map(s => s.query)];
  // Exact contact, link, text-direction and Atlas guards; the caller must still judge de-identification.
  return fields.some(field => reportTextProblem(field, "Proposal text") !== undefined)
    ? ["Public proposal text contains a refused contact, link, control character or private reference."] : [];
}

export function checkResearchRequest(candidate: ResearchRequestCandidate, e: Evidence):
  { ok: true; proposal: ResearchRequestProposal } | { ok: false; problems: string[] } {
  const problems = privacyProblems(candidate);
  if (!e.registered || e.rejected > 0) problems.push("Use this account's registered research and valid signed receipts.");
  if (!e.gapQuotes.includes(candidate.absenceQuote) || !e.draft.includes(candidate.absenceQuote)) {
    problems.push("Tie the proposal to the exact checked support_not_located sentence.");
  }
  if (e.nameFormsSearched < 1) problems.push("Search the key name's alternate terms and declare those searches.");
  if (!candidate.humanTrial && !candidate.registryReason) problems.push("Explain why trial-registry coverage is not applicable.");
  const seen = new Set<string>();
  const searches: ResearchRequestProposal["searches"] = [];
  for (const search of candidate.searches) {
    const q = discoveryQueryDigest([search.query]);
    const key = search.database + ":" + q;
    if (seen.has(key)) { problems.push("Do not count the same search twice."); continue; }
    seen.add(key);
    // An exhausted single-page focused search, not a later page falsely presented as the whole result.
    const signed = e.receipts.find(r => r.kind === "literature_search" && r.claims.src === search.database &&
      r.claims.q === q && r.claims.x === "1" && r.claims.pa !== "1" && r.claims.dr === undefined &&
      typeof r.claims.ret === "string" && /^\d+$/u.test(r.claims.ret) &&
      (r.claims.n === undefined || r.claims.n === r.claims.ret));
    const returned = Number(signed?.claims.ret);
    if (!signed || !Number.isSafeInteger(returned) || returned !== search.screened) {
      problems.push("Each declared focused search needs a matching complete search receipt and the number actually screened.");
      continue;
    }
    searches.push({ ...search, returned, searchedOn: new Date(signed.issuedAt).toISOString().slice(0,10) });
  }
  const databases = new Set(searches.map(s => s.database));
  if (!databases.has("openalex") || (!databases.has("pubmed") && !databases.has("europepmc"))) {
    problems.push("Use a biomedical literature index and the broader OpenAlex index.");
  }
  if (new Set(searches.map(s => discoveryQueryDigest([s.query]))).size < 2 ||
      !searches.some(s => e.nameFormQueries.some(q => discoveryQueryDigest([q]) === discoveryQueryDigest([s.query])))) {
    problems.push("Include distinct search formulations and a verified alternate-term search in the public scope.");
  }
  if (candidate.humanTrial && !databases.has("ctgov")) problems.push("Search trial registries for a proposed human trial.");
  if (candidate.closest.some(s => sourceIdentifierOf(s.id) === undefined || !e.audited(s.id))) {
    problems.push("Each cited nearest study must have a valid identifier and a verified full-text method audit.");
  }
  if (problems.length > 0) return { ok: false, problems };
  const { question, category, importance, gap, design, limitations, closest, humanTrial, registryReason } = candidate;
  return { ok: true, proposal: { question, category, importance, gap, design, limitations, closest, humanTrial,
    ...(registryReason ? { registryReason } : {}), searches, checkedOn: e.now.toISOString().slice(0,10) } };
}

/** Canonical field ordering through the same strict schema on both sides. */
export function researchRequestDigest(proposal: ResearchRequestProposal): string {
  return createHash("sha256").update(JSON.stringify(researchRequestProposalSchema.parse(proposal)), "utf8").digest("hex");
}
export function researchRequestTitleKey(question: string): string {
  return createHash("sha256").update(question.normalize("NFC").trim().toLowerCase().replace(/\s+/gu, " ")).digest("hex");
}
export function verifyResearchRequestSubmission(input: ResearchRequestSubmit, secret: string, account: string, now = new Date()): boolean {
  if (input.confirmed !== true || !researchRequestProposalSchema.safeParse(input.proposal).success || privacyProblems(input.proposal).length !== 0) return false;
  const receipt = verifyResearchReceipt(input.finalizationReceipt, { secret, now: () => now });
  return receipt.ok && receipt.kind === "finalization" &&
    (receipt.claims.status === "ready" || receipt.claims.status === "ready_with_limits") &&
    receipt.claims.rqa === plainAnswerAccountBinding(secret, account) &&
    receipt.claims.rqd === researchRequestDigest(input.proposal);
}

// A submitted link is always rebuilt from a supported public study identifier;
// it is a reference supplied by the reporter, not a verified study or identity.
export function researchProgressReference(raw: string): string | undefined {
  const id = sourceIdentifierOf(raw);
  if (!id || raw.length > 400 || /[\u0000-\u001f\u007f]/u.test(raw)) return undefined;
  return id.scheme === "pmid" ? "PMID:" + id.value : id.value;
}

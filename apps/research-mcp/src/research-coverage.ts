import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { discoveryQueryDigest, issueResearchReceipt, researchTargetDigest } from "./research-receipts.js";

const label = z.string().trim().min(1).max(180);
const taskNumber = z.number().int().positive();

export const researchCoverageTaskSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("historical_route"), target: label }).strict(),
  z.object({ kind: z.literal("regional_product"), target: label }).strict(),
  z.object({ kind: z.literal("principal_community"), target: label, why: label, exposure: label,
    route: label, duration: label, outcome: label }).strict(),
]);
export type ResearchCoverageTask = z.output<typeof researchCoverageTaskSchema>;

const plannedCoverage = z.object({ task: taskNumber, coverage: researchCoverageTaskSchema }).strict();
type CoverageRow = z.output<typeof plannedCoverage>;

const coverageSource = z.enum([
  "historical_terms", "primary_books", "citation_chains", "specialist_studies", "local_names",
  "maker", "studies", "trial_registrations", "official_records", "community",
]);

const sourceNames = {
  historical_terms: "older names and terms", primary_books: "primary books", citation_chains: "citation trails",
  specialist_studies: "specialist studies", local_names: "local names", maker: "maker records", studies: "study searches",
  trial_registrations: "trial registrations", official_records: "official records", community: "the principal community",
} satisfies Record<z.output<typeof coverageSource>, string>;
const sources = {
  historical_route: ["historical_terms", "primary_books", "citation_chains", "specialist_studies"],
  regional_product: ["local_names", "maker", "studies", "trial_registrations", "official_records"],
  principal_community: ["community"],
} as const satisfies Record<ResearchCoverageTask["kind"], readonly (keyof typeof sourceNames)[]>;

export const researchCoveragePlanSchema = z.object({
  rows: z.array(plannedCoverage).min(1).max(12),
  proof: z.string().regex(/^[a-f0-9]{64}$/u),
}).strict();
export type ResearchCoveragePlan = z.output<typeof researchCoveragePlanSchema>;

const coverageResultSchema = z.object({
  task: taskNumber,
  source: coverageSource,
  state: z.enum(["searched", "limited", "pending"]),
  query: z.string().trim().min(1).max(500).optional(),
  link: z.url({ protocol: /^https?$/u }).max(2_048).optional(),
  answer_quote: z.string().trim().min(1).max(700).optional(),
  reason: z.string().trim().min(1).max(400).optional(),
  matching_reports: z.number().int().nonnegative().optional(),
}).strict();
export const researchCoverageSchema = z.object({
  plan: researchCoveragePlanSchema,
  results: z.array(z.unknown()).max(60).default([]),
}).strict();

type CoverageDeclaration = z.output<typeof researchCoverageSchema>;
type CoverageResult = z.output<typeof coverageResultSchema>;
type SearchReceipt = { kind: string; claims: Readonly<Record<string, string | readonly string[] | undefined>> };
type CommunityKey = (name: string, platform: string) => string;
type ForumSearch = { community: string; platform: string; queries: readonly string[]; read: number; empty: boolean };

// Bind the declared scope to the account and target without storing the plan or conferring any evidence status.
function coverageProof(rows: readonly CoverageRow[], target: string, account: string, secret: string): string {
  return createHmac("sha256", secret).update("askrigor:research-coverage:v1\0")
    .update(JSON.stringify([researchTargetDigest(target), account, rows])).digest("hex");
}

export function planResearchCoverage(tasks: readonly { coverage?: ResearchCoverageTask | undefined }[],
  target: string, account: string, secret: string): ResearchCoveragePlan | undefined {
  const rows = tasks.flatMap(({ coverage }, index) => coverage === undefined ? [] : [{ task: index + 1, coverage }]);
  return rows.length === 0 ? undefined : { rows, proof: coverageProof(rows, target, account, secret) };
}

export function issueResearchCoverage(tasks: readonly { coverage?: ResearchCoverageTask | undefined }[],
  target: string, account: string, secret: string) {
  const plan = planResearchCoverage(tasks, target, account, secret);
  if (plan === undefined) return undefined;
  const receipt = issueResearchReceipt("research_coverage", {
    acct: account,
    target: researchTargetDigest(target),
    rows: createHash("sha256").update(JSON.stringify(plan.rows)).digest("hex"),
  }, { secret });
  return { coverage_plan: plan, coverage_receipt: receipt };
}

export const RESEARCH_COVERAGE_TASK_SHAPE =
  "coverage {kind: historical_route or regional_product, target} or {kind: principal_community, target, " +
  "why, exposure, route, duration, outcome}";

export const RESEARCH_COVERAGE_TASK_GUIDE =
  `Add a task with coverage {kind: historical_route, target: the exact route} when older terms, primary
books, citation trails and specialist studies could change the answer. Keep routes and populations distinct.
For a regional product, use coverage {kind: regional_product, target: the product or question} to check
local names, the maker, studies, trial registrations and official records. Distinguish measured outcomes,
dispensing and legal permission. Before sampling firsthand reports, use coverage {kind: principal_community,
target: the specialist community, why, exposure: the dose or exposure, route, duration, outcome}.
Say why the community matters and keep other exposures separate.`;

export const RESEARCH_COVERAGE_RESULT_GUIDE =
  "This plan records intended searches, not searches already done. Pass researchMenu.coverage_receipt unchanged with your other receipts in finalize_research. " +
  "Carry researchMenu.coverage_plan unchanged as later_inputs.research_coverage.plan. Give " +
  "research_coverage.results with task (the task number), source, state searched, limited or pending, and the actual query " +
  "and answer_quote for searched work. For an external search give link (the AI's declared source, not verified by AskRigor); " +
  "trial_registrations requires a matching ClinicalTrials.gov receipt even with a link. For incomplete work give reason. " +
  "Use historical_terms, primary_books, citation_chains and specialist_studies for a historical route, and local_names, maker, studies, trial_registrations and official_records for a regional product. Use " +
  "community for the principal specialist community and give matching_reports and the same query in community_searches. " +
  "Say what the sources establish and bound missing reports to the searches and material reached.";

function searchRecorded(row: CoverageResult, scope: ResearchCoverageTask,
  receipts: readonly SearchReceipt[], forums: readonly ForumSearch[], communityKey: CommunityKey): boolean {
  const { query } = row;
  if (query === undefined) return false;
  if (scope.kind === "principal_community") {
    if (row.matching_reports === undefined) return false;
    return forums.some((search) => communityKey(search.community, search.platform) === communityKey(scope.target, search.platform) &&
      search.queries.includes(query) && (search.read > 0 || (search.empty && row.matching_reports === 0)));
  }
  return (row.source !== "trial_registrations" && row.link !== undefined) ||
    receipts.some(({ kind, claims }) => kind === "literature_search" && claims.q === discoveryQueryDigest([query]) &&
      (row.source !== "trial_registrations" || claims.src === "ctgov"));
}

export function reviewResearchCoverage(input: CoverageDeclaration, context: {
  target: string; account: string; secret: string; receipts: readonly SearchReceipt[];
  forums: readonly ForumSearch[]; communityKey: CommunityKey; quoteShown: (quote: string) => boolean;
}): { notes: string[]; limits: string[] } {
  const { plan, results } = input;
  const expected = coverageProof(plan.rows, context.target, context.account, context.secret);
  if (plan.proof.length !== expected.length || !timingSafeEqual(Buffer.from(plan.proof), Buffer.from(expected))) {
    return { notes: ["Use the coverage_plan from plan_research for this question and account."],
      limits: ["The search coverage plan could not be matched to this research."] };
  }
  const notes: string[] = [];
  const limits: string[] = [];
  const byTask = new Map(plan.rows.map((row) => [row.task, row.coverage]));
  const bySource = new Map<string, CoverageResult[]>();
  const reportedSearches = new Set<string>();
  const searchIdentity = coverageResultSchema.pick({ task: true, source: true, state: true }).strip();
  for (const [index, value] of results.entries()) {
    // Even an invalid entry can report a search if its task, source and state identify one.
    const identity = searchIdentity.safeParse(value);
    if (identity.success && identity.data.state === "searched") {
      reportedSearches.add(`${identity.data.task}/${identity.data.source}`);
    }
    const checked = coverageResultSchema.safeParse(value);
    if (!checked.success) {
      // Name the schema fields, never their submitted values or an arbitrary non-field key.
      const fields = checked.error.issues.map((issue) => {
        if (issue.code === "unrecognized_keys") return "unrecognized field";
        const field = issue.path[0];
        return typeof field === "string" && Object.hasOwn(coverageResultSchema.shape, field) ? field : "entry";
      });
      notes.push(`The AI's entry for this search is incomplete or invalid (research_coverage.results[${index}]: ${[...new Set(fields)].join(", ")}).`);
      continue;
    }
    const row = checked.data;
    const scope = byTask.get(row.task);
    if (scope === undefined || !sources[scope.kind].some((source) => source === row.source)) {
      notes.push(`The search for ${sourceNames[row.source]} does not match a source planned for task ${row.task}.`);
      continue;
    }
    const key = `${row.task}/${row.source}`;
    const entries = bySource.get(key) ?? [];
    entries.push(row);
    bySource.set(key, entries);
  }
  for (const { task, coverage } of plan.rows) {
    for (const source of sources[coverage.kind]) {
      const entries = bySource.get(`${task}/${source}`) ?? [];
      const [entry] = entries;
      const name = source === "community" ? `the principal community (${coverage.target})` : sourceNames[source];
      if (entries.length > 1) notes.push(`Give one search entry for ${name} in task ${task}.`);
      // Duplicates are a declaration problem, not proof that a completed search is missing.
      const searched = entries.filter(candidate => candidate.state === "searched").map(candidate => ({
        search: searchRecorded(candidate, coverage, context.receipts, context.forums, context.communityKey),
        quote: candidate.answer_quote !== undefined && context.quoteShown(candidate.answer_quote),
      }));
      if (searched.some(candidate => candidate.search && candidate.quote)) continue;
      const hasSearch = searched.some(candidate => candidate.search);
      const hasQuote = searched.some(candidate => candidate.quote);
      const reported = reportedSearches.has(`${task}/${source}`);
      if (reported) {
        const repair = source !== "community" || (!hasSearch && !hasQuote)
          ? "give the matching search and the answer's own words on what it found"
          : hasSearch && hasQuote ? "give the matching search and answer words on the same entry"
          : hasSearch ? "give the answer's own words on what the matched search found"
          : "give the matching community identity, exact query, and matching_reports with a read or declared empty search";
        notes.push(`For ${name} in task ${task}, ${repair}.`);
      }
      if (entries.some((candidate) => candidate.state !== "searched" && candidate.reason === undefined)) {
        notes.push(`Give the reason the ${name} search was reported as incomplete in task ${task}.`);
      }
      const scope = source === "community" ? name :
        `${source === "maker" ? "the maker's records" : source === "studies" ? "studies" : name} for ${coverage.target}`;
      if (reported) {
        const mismatch = source !== "community" ? "match it to a search it saw or to words in the answer" :
          hasSearch && hasQuote ? "match the search and answer words on the same entry" :
          hasSearch ? "find the declared words in the answer" :
          hasQuote ? "match it to a search it saw" :
          "match it to a search it saw and couldn't find the declared words in the answer";
        limits.push(`A search of ${scope} was reported, but AskRigor couldn't ${mismatch}.`);
      } else {
        limits.push(`No completed search of ${scope} was reported.` +
          (entries.length === 1 && entry?.reason !== undefined ? ` Reported reason: ${entry.reason}` : ""));
      }
    }
  }
  return { notes, limits };
}

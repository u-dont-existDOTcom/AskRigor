import { guidanceText } from "./tool-result.js";
import type { ConnectorJsonSchema } from "./connector-input-schema.js";
import { permissiveConnectorInputSchema, strictConnectorInputSchema } from "./connector-input-schema.js";
import { candidateFullReferenceText } from "./tool-reference-catalog.js";
import type { RegisteredResearchOperation, ResearchOperationHandler } from "./research-operation.js";

// Short selection hints. Keep boundaries that matter BEFORE a first call here.
const hints: Record<string, string> = {
  get_protocol_manifest: "Protocol identity, hashes, versions and final check contract.",
  load_protocol: "Read canonical protocol pages. Start with section index for sections or core for essentials.",
  verify_protocol_integrity: "Verify protocol structure and optional SHA-256.",
  search_pubmed: "Search PubMed citations by page for PMIDs.",
  fetch_pubmed_record: "Read PubMed metadata by PMID.",
  search_europe_pmc: "Search Europe PMC by cursor. Section queries cover only its full texts.",
  acquire_open_full_text: "Acquire one paper by DOI, PMCID or PMID. Use DOI for public copy searches and candidate URLs or texts.",
  continue_open_full_text: "Read the next contiguous page of the acquired paper using document_handle.",
  validate_study_method_audit: "Validate a source-linked study audit on the exhausted handle, or reuse its advertised analysis version.",
  validate_review_method_audit: "Validate a source-linked review or guideline audit on the exhausted handle, including ancestry and bias.",
  search_clinical_trials: "Search ClinicalTrials.gov by page.",
  fetch_clinical_trial: "Read a ClinicalTrials.gov registration by NCT ID.",
  resolve_doi: "Resolve DOI or citation through Crossref.",
  check_retraction_status: "Check Crossref DOI updates. Silence does not establish validity.",
  search_youtube: "Search YouTube video metadata by page.",
  get_youtube_video: "Read YouTube metadata by ID or URL.",
  get_youtube_comments: "Read all accessible YouTube comments and by default replies.",
  search_youtube_comments: "Search YouTube comment threads by query and retrieve replies.",
  audit_youtube_community: "Discover ranked YouTube videos and audit comments and replies. Use the same research target.",
  survey_youtube_community: "Survey YouTube candidates and comment counts by page. Use the same research target.",
  audit_youtube_video_community: "Audit one video's comments and replies through the last page. Repeat product identity on continuation.",
  get_research_frontier: "Read a stored research plan by ID or topic key. Treat as planning metadata.",
  search_research_frontiers: "Search Atlas first with the same research_target. Keep atlas_lookup for finalize_research. Unchecked findings are leads.",
  manage_research_access: "Account mode, terms, preferences and run status; enrollment, existing entitlements and settings. Returns account state and available next steps.",
  submit_research_contribution: "Free contributor only. With consent propose a validated frontier or topic link for review. No private data, chat, uploads, source bodies or community data.",
  review_research_contribution: "Owner review only. Inspect exact proposal and hash before deciding with a reason. Dev enrollment grants no review rights.",
  review_evidence_gap_submissions: "Private cases:review only. Read deidentified prolactinoma reports as unverified, noncausal accounts.",
  assess_treatment_landscape_coverage: "Before broad deep treatment answers check program and video coverage with judgments and receipts. First passes stay provisional.",
  scout_gemini_youtube_candidates: "Ask Gemini to find videos for a population and goal. No names, places, personal details or treatment lists.",
  extract_youtube_video_claims: "Send Gemini only the supplied public video URL for timed claims. Verify independently. Resume with token alone.",
  finalize_research: "Check the exact draft before answering. Include receipts, atlas_lookup and atlas_reuse for every finding. Follow returned steps and limits.",
  submit_lesson_candidate: "Show one generalized lesson per incident and obtain explicit consent before sending. No identity, health story, quotes or chat.",
  save_research_findings: "Paid private only with user consent. Save exact checked card and receipt for owner review. No personal details, personal-only or corrected claims.",
  read_forum_thread: "Read a public forum page or Reddit discussion first. Respect refusals.",
  search_reddit_threads: "Find Reddit threads first with deidentified terms. Read with read_forum_thread.",
};

// Explicitly preserve what the caller must know before a currency check or consent-bearing call.
export const LEAN_KEEP_DESCRIPTIONS = [
  ["get_protocol_manifest", "tool_list_version"],
  ["manage_research_access", "agreement.noticeVersion"],
  ["manage_research_access", "tool_list_version"],
  ["submit_research_contribution", "privacyBoundary"],
  ["submit_research_contribution", "userConsent"],
  ["review_research_contribution", "confirm"],
  ["finalize_research", "tool_list_version"],
  ["submit_lesson_candidate", "consent_scope"],
  ["save_research_findings", "user_consent"],
] as const;

export function leanPublication(operation: RegisteredResearchOperation, execute: ResearchOperationHandler, plainReference = false) {
  const { name, publishedInputSchema } = operation;
  const config = operation.mcpConfig as { description: string };
  const description = hints[name];
  if (!description) throw new Error(`Missing lean hint for ${name}`);
  const reference = (path: string, original: string) => plainReference ? candidateFullReferenceText(path, original) : original;
  const guidance = [reference(name, config.description)];
  const schema = structuredClone(strictConnectorInputSchema(publishedInputSchema));
  function compact(node: ConnectorJsonSchema, path: string) {
    // Keep shape instructions for untyped inputs and the explicit currency/consent descriptions.
    const keep = LEAN_KEEP_DESCRIPTIONS.some(([tool, field]) => tool === name && field === path);
    if (node.description && node.type && !keep && node.description.length > 48) {
      guidance.push(`${path}: ${reference(`${name}.input.${path}`, node.description)}`);
      if (path === "later_inputs") node.description = "Only as directed by results or protocol.";
      else delete node.description;
    }
    for (const [key, child] of Object.entries(node.properties ?? {})) compact(child, path ? path + "." + key : key);
    if (node.items) compact(node.items, path + "[]");
    for (const child of [...node.anyOf ?? [], ...node.oneOf ?? []]) compact(child, path);
  }
  compact(schema, "");
  const text = [`Reference for ${name}`, ...guidance].join("\n");
  // Outside recording and text adaptation. Keep structured results, receipts and UI metadata intact.
  const withReference: ResearchOperationHandler = async (input, extra) => {
    const result = await execute(input, extra);
    return result.isError === true ? { ...result, content: [...result.content, guidanceText(text)] } : result;
  };
  return { config: { ...config, description, inputSchema: permissiveConnectorInputSchema(schema) }, withReference };
}

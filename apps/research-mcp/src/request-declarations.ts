// W130: store declaration JSON only. No request, Zod instance, callback, account, or service can enter this cache.
import type { ConnectorJsonSchema } from "./connector-input-schema.js";

const TOOLS = new Set([
  "get_protocol_manifest",
  "load_protocol",
  "verify_protocol_integrity",
  "search_pubmed",
  "fetch_pubmed_record",
  "search_europe_pmc",
  "search_clinical_trials",
  "fetch_clinical_trial",
  "resolve_doi",
  "check_retraction_status",
  "search_youtube",
  "get_youtube_video",
  "get_youtube_comments",
  "search_youtube_comments",
  "audit_youtube_community",
  "survey_youtube_community",
  "audit_youtube_video_community",
  "get_research_frontier",
  "search_research_frontiers",
  "manage_research_access",
  "submit_research_contribution",
  "review_research_contribution",
  "review_evidence_gap_submissions",
  "assess_treatment_landscape_coverage",
  "scout_gemini_youtube_candidates",
  "finalize_research",
  "submit_lesson_candidate",
  "save_research_findings",
  "acquire_open_full_text",
  "continue_open_full_text",
  "validate_study_method_audit",
  "validate_review_method_audit",
  "extract_youtube_video_claims",
]);
type Stage = "input-meta" | "input-json" | "output-json" | "connector-input";
type Catalog = "chatgpt" | "claude" | "lean" | "gemini" | "gemini-check";
type Slot = { readonly version: string | undefined; readonly values: Map<string, ConnectorJsonSchema> };
const catalogs = new Map<string, Slot>();

// Five public catalogs, two slots each (unversioned and current version), four stages per known tool.
// A different version for an occupied slot, unknown catalog/tool or stage follows the old path.
export const DECLARATION_CACHE_MAX = 5 * 2 * 4 * TOOLS.size;

export function freezeDeclaration<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) freezeDeclaration(child);
    Object.freeze(value);
  }
  return value;
}

export interface DeclarationScope {
  read(tool: string, stage: Stage, build: () => ConnectorJsonSchema): ConnectorJsonSchema;
}

export function declarationScope(surface: unknown, lean: unknown, geminiFinalCheck: unknown,
  version: string | undefined): DeclarationScope | undefined {
  if (version !== undefined && !/^[0-9a-f]{16}$/u.test(version)) return undefined;
  const catalog: Catalog | undefined = surface === "/mcp" && (geminiFinalCheck === undefined || geminiFinalCheck === false)
    ? lean === true ? "lean" : lean === undefined || lean === false ? "chatgpt" : undefined
    : surface === "/mcp/claude" && (lean === undefined || lean === false) && (geminiFinalCheck === undefined || geminiFinalCheck === false) ? "claude"
    : surface === "/mcp/gemini" && (lean === undefined || lean === false) && typeof geminiFinalCheck === "boolean"
      ? geminiFinalCheck ? "gemini-check" : "gemini" : undefined;
  if (catalog === undefined) return undefined;
  const key = catalog + (version === undefined ? ":unversioned" : ":versioned");
  let slot = catalogs.get(key);
  if (slot === undefined) {
    slot = { version, values: new Map() };
    catalogs.set(key, slot);
  }
  if (slot.version !== version) return undefined;
  const values = slot.values;
  return {
    read(tool, stage, build) {
      if (!TOOLS.has(tool) || !["input-meta", "input-json", "output-json", "connector-input"].includes(stage)) return build();
      const key = tool + ":" + stage;
      let value = values.get(key);
      if (value === undefined) {
        value = freezeDeclaration(structuredClone(build()));
        values.set(key, value);
      }
      // Metadata passed to Zod/SDK is request-local; they may write to their own copies.
      return structuredClone(value);
    }
  };
}

/** Test-only observations: the frozen JSON itself and the bounded count, never request inputs. */
export function declarationCacheSnapshot(): readonly ConnectorJsonSchema[] {
  return Object.freeze([...catalogs.values()].flatMap(slot => [...slot.values.values()]));
}

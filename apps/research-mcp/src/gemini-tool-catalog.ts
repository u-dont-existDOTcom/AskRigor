import { z } from "zod";

import { LATER_INPUTS_DESCRIPTION } from "./later-inputs.js";
import { GEMINI_FINAL_CHECK_TOOL } from "./gemini-final-check.js";
import { isGeminiRunTool } from "./gemini-run-receipts.js";
import { GEMINI_PUBLISHED_LATER_INPUTS } from "./gemini-published-inputs.js";

import { RESEARCH_OPERATIONS } from "./register-tools.js";
import { geminiToolListVersionDescription } from "./tool-list-currency.js";

const GEMINI_DESCRIPTION_MAX_CHARACTERS = 170;
// Leave room below the transport's 25,000-byte limit. With the final check on, owner answer 499a (11 Dec 2026) raised
// the budget from 24,500 to 24,700 bytes for the AI's note on six literature tools (GEMINI_NOTE_TOOLS). The catalog
// served with the switch unset keeps 24,500, so it stays as released: more room there would keep a later_inputs envelope
// it omits today. Why the margin below 25,000 was set at 500 bytes is not recorded.
const GEMINI_CATALOG_MAX_BYTES = 24_500;
const GEMINI_FINAL_CHECK_CATALOG_MAX_BYTES = 24_700;
const GEMINI_DESCRIPTION_MIN_CHARACTERS = 64;
const LESSON_TOOL = "submit_lesson_candidate";
const LESSON_DESCRIPTION = "Report an AskRigor bug, preference, or feature request. Show the de-identified report first " +
  "and submit only after the user agrees. Send one report per incident.";
const LESSON_FIELD_DESCRIPTIONS: Readonly<Record<string, string>> = {
  general_lesson: "When [situation], AskRigor should [behavior] because [reason].",
  expected_behavior: "Expected result at the first failing step.",
  synthetic_regression_example: "Invent a reproduction and its expected result.",
  consent_scope: 'Use "conversation" only with consent for the whole chat.',
  existing_rules: "Name exact current HRP or Universal rules and their status, or explain the missing rule in none.",
  observed_behavior: "First observed failing step, without personal details.",
  part_to_change: "Name the specific tool, protocol rule, or check.",
  related_issue: "Public AskRigor issue number, if the user filed one.",
  detailed_report: "Only if enabled in the account's AskRigor settings. Show it before asking for consent.",
  check_report_token: "Exact token from a stopped final check, after consent.",
  preventing_rule: "For a correction, the exact HRP or Universal rule shown to the user, or no_rule with missing_rule.",
  missing_rule: "With no_rule, give the one-line missing rule shown to the user."
};
const PRODUCT_IDENTITY_DESCRIPTIONS: Readonly<Record<string, string>> = {
  product_identity: "Match product in provider text.",
  names: "Label names, documented aliases/scripts.",
  maker_names: "Brands/makers distinguishing variants.",
  other_variant_names: "Sibling and other makers' variants."
};
const RUN_FIELD_DESCRIPTIONS: Readonly<Record<string, string>> = {
  query: "Search query.", date_range: "Inclusive publication dates.", page_size: "",
  cursor: "From prior result.", page_token: "From prior result.", document_handle: "From acquisition.",
  continuation_token: "From prior result.", video_id_or_url: "YouTube ID or URL.", pmid: "", nct_id: "",
};

// The longest schemas can leave routine bounds and format checks to the shared runtime validator.
// Keep array sizes when they specify a fixed count, and keep numeric ranges and defaults.
const TOOLS_WITH_COMPACT_FIELD_HINTS = new Set([
  "validate_study_method_audit", "validate_review_method_audit", LESSON_TOOL,
  "acquire_open_full_text", "get_research_frontier", "search_pubmed", "search_europe_pmc",
  "search_youtube", "search_youtube_comments", "audit_youtube_community",
  "survey_youtube_community", "audit_youtube_video_community"
]);

// Inputs that only bind research receipts for the full final check.
// A study audit's headline figures and its programs' routes are read only by
// finalize_research (owner questions 87 to 89). A dotted name is nested.
const FINALIZATION_ONLY_INPUTS: Readonly<Record<string, readonly string[]>> = {
  search_youtube: ["research_target"],
  validate_study_method_audit: [
    "audit.reported_figures",
    "audit.reported_figures_none_reason",
    "audit.intervention_program.route",
    "audit.comparator_program.route"
  ]
};

// The version tool's title and safe-to-repeat mark (bug report ARL-0131) wait for room in this catalog, which was
// 16 bytes under its budget when they were added to the other lists: Gemini keeps the read-only marks it had. Owner
// answer 499a spent the room it added on the AI's note and did not add these here.
const GEMINI_HELD_ANNOTATIONS: Readonly<Record<string, readonly string[]>> = {
  get_protocol_manifest: ["title", "idempotentHint"],
};

const GEMINI_FUNCTION_SCHEMA_KEYS = new Set([
  "type",
  "nullable",
  "required",
  "format",
  "description",
  "properties",
  "items",
  "enum",
  "anyOf",
  "$ref",
  "$defs"
]);

export function geminiCompatibleToolCatalog(finalCheck: boolean, version?: string) {
  const operations = RESEARCH_OPERATIONS
    .filter(({ name }) => ![
      "review_evidence_gap_submissions",
      "review_research_contribution",
      "search_research_frontiers",
      "manage_research_access",
      "submit_research_contribution",
      "save_research_findings",
      "assess_treatment_landscape_coverage",
      "scout_gemini_youtube_candidates",
      "extract_youtube_video_claims",
      "finalize_research",
      "read_forum_thread",
      "search_reddit_threads",
    ].includes(name));
  const fullTools = operations.map(({ name, description, publishedInputSchema, annotations }) => {
    const inputSchema = withoutInputs(geminiCompatibleInputSchema(name, publishedInputSchema, finalCheck), [
      ...(FINALIZATION_ONLY_INPUTS[name] ?? []), ...(finalCheck ? ["later_inputs"] : []),
      ...(name === "audit_youtube_video_community" ? ["comment_search_words"] : []),
    ]);
    if (finalCheck && isGeminiRunTool(name)) {
      inputSchema.properties = { ...(inputSchema.properties as Record<string, unknown>), run: { type: "string" } };
    }
    if (finalCheck && Object.hasOwn(GEMINI_PUBLISHED_LATER_INPUTS, name)) {
      inputSchema.properties = { ...(inputSchema.properties as Record<string, unknown>), ...GEMINI_PUBLISHED_LATER_INPUTS[name] };
    }
    const held = GEMINI_HELD_ANNOTATIONS[name] ?? [];
    return { name, description, inputSchema, annotations: held.length === 0 ? annotations
      : Object.fromEntries(Object.entries(annotations).filter(([key]) => !held.includes(key))) };
  });
  if (finalCheck) fullTools.push({
    name: "finalize_research", description: GEMINI_FINAL_CHECK_TOOL.description,
    inputSchema: geminiCompatibleInputSchema("finalize_research", GEMINI_FINAL_CHECK_TOOL.inputSchema, finalCheck),
    annotations: GEMINI_FINAL_CHECK_TOOL.annotations,
  });

  // Owner answer 189a permits Gemini-only envelope omissions if every envelope cannot fit. Preserve every
  // existing tool/input; at the minimum tool-description length, omit envelopes from the end of this fixed order.
  // The served-list fixture records the exact omissions, so a release cannot silently change them.
  const maxBytes = finalCheck ? GEMINI_FINAL_CHECK_CATALOG_MAX_BYTES : GEMINI_CATALOG_MAX_BYTES;
  while (Buffer.byteLength(JSON.stringify({ tools: compactTools(GEMINI_DESCRIPTION_MIN_CHARACTERS) }), "utf8") >= maxBytes) {
    const tool = fullTools.findLast(({ inputSchema }) =>
      Object.hasOwn(inputSchema.properties as Record<string, unknown>, "later_inputs"));
    if (tool === undefined) {
      const bytes = Buffer.byteLength(JSON.stringify({ tools: compactTools(GEMINI_DESCRIPTION_MIN_CHARACTERS) }), "utf8");
      throw new Error(`Gemini tool catalog is ${bytes} bytes at its minimum description length`);
    }
    tool.inputSchema = withoutInputs(tool.inputSchema, ["later_inputs"]);
  }

  // Input growth must not defeat the transport's total catalog budget.
  // Keep every tool and input; reduce description length only as needed.
  let descriptionLimit = GEMINI_DESCRIPTION_MAX_CHARACTERS;
  let tools = compactTools(descriptionLimit);
  while (Buffer.byteLength(JSON.stringify({ tools }), "utf8") >= maxBytes) {
    descriptionLimit -= 5;
    if (descriptionLimit < GEMINI_DESCRIPTION_MIN_CHARACTERS) {
      throw new Error("Gemini tool catalog exceeds its byte budget with complete inputs");
    }
    tools = compactTools(descriptionLimit);
  }

  // Compute and fit the canonical unversioned list exactly as before. Replace
  // only this field after compaction so the loaded value cannot be clipped,
  // cannot influence its own digest, and cannot lengthen other descriptions.
  if (version !== undefined) {
    const manifest = tools.find(({ name }) => name === "get_protocol_manifest");
    const field = (manifest?.inputSchema.properties as Record<string, Record<string, unknown>> | undefined)?.tool_list_version;
    if (field === undefined) throw new Error("Gemini tool catalog lacks its manifest version field");
    field.description = geminiToolListVersionDescription(version);
    if (Buffer.byteLength(JSON.stringify({ tools }), "utf8") >= maxBytes) {
      throw new Error("Gemini tool catalog exceeds its byte budget with the embedded version");
    }
  }
  return tools;

  function compactTools(maximumCharacters: number) {
    return fullTools.map((tool) => ({
      ...tool,
      description: finalCheck && tool.name === "audit_youtube_video_community" ? "Audit video comments."
        : tool.name === LESSON_TOOL ? LESSON_DESCRIPTION : tool.name === "finalize_research"
        ? tool.description : compactGeminiDescription(tool.description, maximumCharacters)
    }));
  }
}

function withoutInputs(
  schema: Record<string, unknown>,
  names: readonly string[]
): Record<string, unknown> {
  if (names.length === 0) return schema;
  const properties = { ...(schema.properties as Record<string, unknown> | undefined) };
  const own = names.filter((name) => !name.includes("."));
  for (const name of own) delete properties[name];
  // Nested names ("audit.reported_figures") are removed inside that input.
  const nested = new Map<string, string[]>();
  for (const name of names.filter((candidate) => candidate.includes("."))) {
    const [head, ...rest] = name.split(".");
    nested.set(head!, [...(nested.get(head!) ?? []), rest.join(".")]);
  }
  for (const [head, rest] of nested) {
    const child = properties[head];
    if (child !== null && typeof child === "object" && "properties" in child) {
      properties[head] = withoutInputs(child as Record<string, unknown>, rest);
    }
  }
  const required = Array.isArray(schema.required)
    ? schema.required.filter((name) => !own.includes(String(name)))
    : undefined;
  return { ...schema, properties, ...(required === undefined ? {} : { required }) };
}

function compactGeminiDescription(description: string, maximumCharacters: number): string {
  if (description.length <= maximumCharacters) return description;
  const prefix = description.slice(0, maximumCharacters - 1);
  const boundary = prefix.lastIndexOf(" ");
  return `${prefix.slice(0, Math.max(1, boundary)).replace(/[.;,:]+$/u, "")}.`;
}

function geminiCompatibleInputSchema(tool: string, inputSchema: unknown, finalCheck: boolean): Record<string, unknown> {
  const zodSchema = isZodSchema(inputSchema)
    ? inputSchema
    : z.object(inputSchema as z.ZodRawShape);
  const jsonSchema = z.toJSONSchema(zodSchema, { target: "draft-7" });
  const compactFieldHints = TOOLS_WITH_COMPACT_FIELD_HINTS.has(tool) || (finalCheck && isGeminiRunTool(tool)) ||
    tool === "finalize_research";
  return sanitizeSchema(jsonSchema);

  function sanitizeSchema(schema: Record<string, unknown>, field?: string, productIdentity = false): Record<string, unknown> {
    const sanitized: Record<string, unknown> = {};
    // Product names distinguish variants, so keep their exact bounds beside the fields.
    const keepFullHints = productIdentity || field === "product_identity";

    for (const [key, value] of Object.entries(schema)) {
      if (!GEMINI_FUNCTION_SCHEMA_KEYS.has(key)) continue;
      if (key === "properties" || key === "$defs") {
        sanitized[key] = sanitizeNamedSchemas(value, keepFullHints);
        continue;
      }
      if (key === "description" && typeof value === "string") {
        const description = describeField(value, field, keepFullHints);
        if (description !== "") sanitized.description = description;
        continue;
      }
      sanitized[key] = sanitizeSchemaValue(value, keepFullHints);
    }

    // Product names keep their count bounds beside the fields. With the slim final check on, their length bound
    // (1–500 characters) is left to the runtime check, for room in the catalog (owner answer 456 1a).
    const hints = constraintHints(schema, compactFieldHints && !keepFullHints, keepFullHints && finalCheck);
    if (hints.length > 0) {
      const description = typeof sanitized.description === "string" ? sanitized.description.trim() : "";
      sanitized.description = [description, ...hints].filter(Boolean).join(" ");
    }
    return sanitized;
  }

  function describeField(description: string, field: string | undefined, productIdentity: boolean): string {
    if (tool === LESSON_TOOL && field !== undefined) {
      // Preserve all listed categories and keep consent and diagnostic guidance readable.
      if (field === "category") return description;
      if (Object.hasOwn(LESSON_FIELD_DESCRIPTIONS, field)) return LESSON_FIELD_DESCRIPTIONS[field]!;
    }
    if (productIdentity && field !== undefined && Object.hasOwn(PRODUCT_IDENTITY_DESCRIPTIONS, field)) {
      return PRODUCT_IDENTITY_DESCRIPTIONS[field]!;
    }
    // Only this tool's slim catalog wording pays for its new words input; the complete bounds and instructions still run.
    if (finalCheck && tool === "audit_youtube_video_community" && field === "analysis_limit") return "Blind sample limit.";
    if (finalCheck && isGeminiRunTool(tool) && field !== undefined && Object.hasOwn(RUN_FIELD_DESCRIPTIONS, field)) {
      return RUN_FIELD_DESCRIPTIONS[field]!;
    }
    return compactGeminiDescription(description, finalCheck && isGeminiRunTool(tool) ? 42 : 50);
  }

  function sanitizeNamedSchemas(value: unknown, keepFullHints: boolean): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).map(([name, schema]) => [
        name,
        name === "later_inputs" ? { type: "object", description: LATER_INPUTS_DESCRIPTION } :
        typeof schema === "object" && schema !== null && !Array.isArray(schema)
          ? sanitizeSchema(schema as Record<string, unknown>, name, keepFullHints)
          : {}
      ])
    );
  }

  function sanitizeSchemaValue(value: unknown, keepFullHints: boolean): unknown {
    if (Array.isArray(value)) return value.map((entry) => sanitizeSchemaValue(entry, keepFullHints));
    if (typeof value === "object" && value !== null) {
      return sanitizeSchema(value as Record<string, unknown>, undefined, keepFullHints);
    }
    return value;
  }
}

function isZodSchema(value: unknown): value is z.ZodType {
  return typeof value === "object" && value !== null &&
    "safeParse" in value && typeof value.safeParse === "function";
}

function constraintHints(schema: Record<string, unknown>, compact: boolean, withoutLength = false): string[] {
  const hints: string[] = [];
  if ("default" in schema) {
    hints.push(`Default: ${JSON.stringify(schema.default)}.`);
  }
  if (typeof schema.minimum === "number" || typeof schema.maximum === "number") {
    hints.push(rangeHint("Range", schema.minimum, schema.maximum));
  }
  if (!compact && !withoutLength && (typeof schema.minLength === "number" || typeof schema.maxLength === "number")) {
    hints.push(rangeHint("Length", schema.minLength, schema.maxLength));
  }
  if ((!compact || schema.minItems === schema.maxItems) &&
      (typeof schema.minItems === "number" || typeof schema.maxItems === "number")) {
    hints.push(rangeHint("Items", schema.minItems, schema.maxItems));
  }
  if (!compact && typeof schema.pattern === "string") {
    hints.push(`Pattern: ${schema.pattern}.`);
  }
  return hints;
}

function rangeHint(label: string, minimum: unknown, maximum: unknown): string {
  if (typeof minimum === "number" && typeof maximum === "number") {
    return `${label}: ${minimum}–${maximum}.`;
  }
  if (typeof minimum === "number") {
    return `${label}: ≥${minimum}.`;
  }
  return `${label}: ≤${String(maximum)}.`;
}

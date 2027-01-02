import { z } from "zod";
import { FUNDING_STATUSES, fundingQuoteSchema, UNCLEAR_FUNDER_GUIDANCE } from "./study-funding.js";

export const KEY_SOURCE_STATUSES = ["validated", "lead_only"] as const;
export const TARGET_MATCHES = ["same", "different", "not_described"] as const;
export const READ_DEPTH_VALUES = [
  "atlas_checked", "full_text_audited", "full_text_read", "partial_text", "abstract_only", "conference_abstract",
  "secondary_only", "metadata_only", "inaccessible", "route_error"
] as const;
export const OTHER_ROUTE_VALUES = ["read", "unavailable", "cost", "none"] as const;

// Repeat the row's statuses and funding values beside the reading. The source_reading label
// is not always a read_depth (found_in_search, search_copy_read, search_copy_audited).
export const FUNDING_READING_POINTER = "Give later_inputs.key_sources rows with id, status (" + KEY_SOURCE_STATUSES.join("/") +
  "), read_depth, answer_marker and funding (" + FUNDING_STATUSES.join("/") +
  "; not_checked if unchecked). Top-level key_sources has no funding. See first menu for read_depth.";

// The real gate accepts both required status values for a forum receipt; use lead_only
// as a filling convention, not as a study lead. A last-page receipt need not prove the whole thread.
const FORUM_KEY_SOURCE_GUIDANCE = "Forum link: lead_only; full_text_read if receipts show whole thread, else partial_text; omit funding.";

// Put the complete declaration in the first research menu, before the first final check.
export const KEY_SOURCE_FIRST_CHECK_GUIDANCE = "Give the complete list in later_inputs.key_sources, not a funding-only patch. " +
  "Each row: {id (DOI/PMID/PMCID or read forum link), status (validated: audited/checked Atlas; lead_only: accepted lead), " +
  "read_depth (" + READ_DEPTH_VALUES.join("/") + "), answer_marker (exact visible label on link line, 3–80 chars), " +
  "reason, other_route (lead_only: " + OTHER_ROUTE_VALUES.join("/") + "), funding (" + FUNDING_STATUSES.join("/") +
  "), funding_quote (exact paper words if available)}. Match receipts; outside full reading: lead_only, other_route read. " +
  "Funding required for studies; paper_doesnt_say/no_stake_found only with full_text_read/full_text_audited. " +
  "not_checked if unchecked. Known ties take priority over funder_stake_unclear (named funder, stake unresolved); " +
  "state unresolved links beside sources. With named_target: target_components, target_dose_or_intensity, " +
  "target_frequency_and_duration, target_population, target_outcome, target_time_horizon (" + TARGET_MATCHES.join("/") + "). " + FORUM_KEY_SOURCE_GUIDANCE;

// Same fields and enum values, tighter wording for a client also receiving the full HRP core.
export const KEY_SOURCE_FIRST_CHECK_COMPACT = "Complete later_inputs.key_sources (not funding patch): {id DOI/PMID/PMCID/read forum link, " +
  "status " + KEY_SOURCE_STATUSES[0] + " (audited/checked Atlas)/" + KEY_SOURCE_STATUSES[1] + " (accepted lead), read_depth " +
  READ_DEPTH_VALUES.join("/") + ", answer_marker exact visible link label 3–80 chars, reason, other_route " +
  OTHER_ROUTE_VALUES.join("/") + " (lead_only), funding " + FUNDING_STATUSES.join("/") + ", funding_quote exact paper words if available}. " +
  "Match receipts; outside full read lead_only+other_route read. Studies need funding; no_stake_found/paper_doesnt_say only full read/audit; " +
  "not_checked if unchecked; known ties win, state unresolved named funder links. named_target: target_components,target_dose_or_intensity," +
  "target_frequency_and_duration,target_population,target_outcome,target_time_horizon (" + TARGET_MATCHES.join("/") + "). " + FORUM_KEY_SOURCE_GUIDANCE;

const keySourceSchema = z.object({
  id: z.string().trim().min(1).max(300)
    .describe("DOI, PMID or PMCID, or the link of a forum thread read here with read_forum_thread."),
  status: z.enum(KEY_SOURCE_STATUSES),
  read_depth: z.enum(READ_DEPTH_VALUES).optional()
    .describe("Records each source's required reading depth; atlas_checked cites a source as held by a checked Atlas finding used in atlas_reuse, without claiming a fresh reading or audit; full_text_audited needs a verified method audit, full_text_read a completed-reading or audit receipt. full_text_read can also be the caller's own declaration of an outside full reading for lead_only with other_route: read and an accepted lead. It earns no AskRigor full-text or audit credit."),
  answer_marker: z.string().trim().min(3).max(80).optional()
    .describe("Required with answer_draft: the visible label for this source, 3–80 characters, on the same line as its link."),
  reason: z.string().trim().min(1).max(1_000).optional(),
  // Owner answer 147a (2026-10-21, from UDA #411): AskRigor cannot see the app's other tools, so the model declares
  // whether a lead was read through one.
  other_route: z.enum(OTHER_ROUTE_VALUES).optional()
    .describe("For a lead_only study, as you know it (AskRigor cannot see this app's other tools): read, its text " +
      "was read through another full-text tool connected here; unavailable, one was tried without access; cost, " +
      "one was not used because it costs the user credits; none, no such tool is connected. A study read that way " +
      "is reported as read through another tool, not audited by AskRigor."),
  // AskRigor#359: with named_target, how this study matches each of its fields, as the model judges it.
  target_components: z.enum(TARGET_MATCHES).optional()
    .describe("With named_target: same when this study's components are named_target's, different when they differ, " +
      "not_described when this study or named_target does not describe them."),
  target_dose_or_intensity: z.enum(TARGET_MATCHES).optional()
    .describe("With named_target: as target_components, for the dose or intensity."),
  target_frequency_and_duration: z.enum(TARGET_MATCHES).optional()
    .describe("With named_target: as target_components, for the frequency and duration."),
  target_population: z.enum(TARGET_MATCHES).optional()
    .describe("With named_target: as target_components, for the population."),
  target_outcome: z.enum(TARGET_MATCHES).optional()
    .describe("With named_target: as target_components, for the outcome."),
  target_time_horizon: z.enum(TARGET_MATCHES).optional()
    .describe("With named_target: as target_components, for the time horizon.")
}).strict();

export const keySourcesSchema = z.array(keySourceSchema).max(60)
    .describe("Lists each study the conclusions depend on: validated after a full-text method audit or from a checked Atlas finding (read_depth atlas_checked), or lead_only " +
      "when the acquisition (or, for a PMID without a DOI, the PubMed record) receipt shows no open full text. " +
      "The audit's validation checks that its findings cite the document's own blocks and that every domain is " +
      "covered, not that each interpretation is right. " +
      "With answer_draft, each study has a visible link with its DOI, PMID or PMCID, or to a page AskRigor's receipts " +
      "tie to it: a copy read here, or the page resolve_doi found the DOI registered to. With named_target, each study " +
      "also says how it matches each of its fields (target_components to target_time_horizon).");

export const laterKeySourcesSchema = z.array(keySourceSchema.extend({
  funding: z.enum(FUNDING_STATUSES).optional()
    .describe("Required with every key source. paper_doesnt_say and no_stake_found require full_text_read or full_text_audited. " +
      UNCLEAR_FUNDER_GUIDANCE),
  funding_quote: fundingQuoteSchema.optional()
    .describe("The paper's funding words copied exactly when they are available."),
})).max(60).describe("The same key sources, with funding and any funding_quote. Give this list in later_inputs.");

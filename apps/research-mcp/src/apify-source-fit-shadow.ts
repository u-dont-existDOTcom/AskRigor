import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

/** Exact owner login, in addition to the handler's existing authenticated dev-account gate. No public mode. */
export function apifySourceFitEnabledFor(subject: string, env = process.env): boolean {
  return env.ASKRIGOR_APIFY_SOURCE_FIT_SHADOW === "dev" &&
    Boolean(subject) && subject === env.ASKRIGOR_OAUTH_ALLOWED_SUBJECT;
}

/** Reference text, not an instruction to the calling AI. Both forms describe the owner's optional trial. */
const SHADOW_CRITERIA =
  "The hypothetical fit concerns the exact subject, version or population, place and period. Useful evidence may concern residual exceptions, failures, actual practices or counterexamples rather than repetition. The judgment is retrospective, based only on evidence and searches from the ordinary completed research. This trial changes neither the search choices nor any required step. Official facts generally need official sources; adjacent products or generic reports are not exact evidence.";
const SHADOW_VERDICTS =
  "The owner's optional verdict uses the first established case in this order: " +
  "NO_GAIN — the ordinary research establishes that the additional source type would add nothing material to the exact question (including wrong scope or inability to answer it); " +
  "FREE_FIRST — a material gap remains and a specific, relevant, permitted free source is known but not yet resolved by ordinary research; " +
  "ACCESS_BARRED — a material gap remains, there is no known permitted free path still to resolve, and all identified relevant public-post routes are known to be forbidden by access or privacy rules (a login-only group counts as barred); " +
  "CONSIDER_CAPPED_SAMPLE — a material gap remains, ordinary research actually examined the relevant free options without resolving it, and there is a specific plausible exact public corpus with no known access or privacy bar and sufficient information to assess its public fit; separate prior permission, cost limit and access checks would still be required for any later sample; " +
  "CANNOT_TELL — the ordinary research leaves material value, source fit, free options or access uncertain so none of the preceding cases is established. A lack of a free search alone is not FREE_FIRST or NO_GAIN. " +
  "For this distinction, a specific usable free route to the missing evidence counts as a free source, but a body of public posts too large to read by ordinary means is the corpus under consideration, not an unresolved free source merely because its individual posts are free. " +
  "FREE_FIRST is not an instruction to search it now. A short reason and source type without private details accompanies the verdict. Reports may reveal experiences and hypotheses; anecdotes alone cannot establish incidence, verified facts, causality or treatment effects. The advisory authorizes no extra research, tool invocation, disclosure, permission request, spend or bypass of access refusals. The ordinary steps, including Forum Signal, remain unchanged. The owner's optional trial verdict belongs only in a separate note in the reply after the completed final check, outside the checked answer and without changing its required closing lines. It belongs in no tool input, including the answer_draft sent to finalize_research, later_inputs.research_note, findings cards, dossiers, lesson reports or any later call. The optional note begins with source-fit-r2: followed by the verdict and short reason; source-fit-r2: READ_DECLINED acknowledges reading without giving a verdict. No marker means an unconfirmed read, not a refusal.";


export const APIFY_SOURCE_FIT_SHADOW = [
  "Public-post source-fit advisory — reference for the owner's optional decision-only trial. The question after ordinary research is whether additional public platform-native reports could materially change a conclusion, qualification or decision, even if the baseline is adequate.",
  SHADOW_CRITERIA,
  SHADOW_VERDICTS,
].join("\n");

export const APIFY_SOURCE_FIT_SHADOW_PLAIN = [
  "Public-post source-fit advisory — the owner is testing whether public posts could add something important after the usual research, even if the answer is already adequate. This is optional and does not authorize any action.",
  SHADOW_CRITERIA,
  SHADOW_VERDICTS,
].join("\n");

// The runtime field is copied into text by resultForClient where needed. No separate
// duplicate text block, and no change to the published tool-list schema.
export const sourceFitAdvisorySchema = z.object({ reference: z.literal("source-fit-r2"), text: z.string() }).strict();
const advisory = Object.freeze({ reference: "source-fit-r2", text: APIFY_SOURCE_FIT_SHADOW });
const plainAdvisory = Object.freeze({ reference: "source-fit-r2", text: APIFY_SOURCE_FIT_SHADOW_PLAIN });

/** Do not displace, modify or truncate required output for this optional advisory. */
export function withApifySourceFitShadow(result: CallToolResult, enabled: boolean,
  fits: (candidate: CallToolResult) => boolean, plainGuidance = false): CallToolResult {
  const checked = result.structuredContent;
  if (!enabled || result.isError || checked === undefined ||
      (checked.status !== "ready" && checked.status !== "ready_with_limits") ||
      typeof checked.check_line !== "string" || checked.full_research_next !== undefined ||
      !Array.isArray(checked.next_steps) || checked.next_steps.length !== 0 ||
      Object.hasOwn(checked, "source_fit_advisory")) return result;
  const candidate: CallToolResult = { ...result, structuredContent: {
    ...result.structuredContent, source_fit_advisory: plainGuidance ? plainAdvisory : advisory,
  } };
  try { return fits(candidate) ? candidate : result; } catch { return result; }
}

/** Recheck after outer wrappers; only remove the static advisory we actually added. */
export function withoutOversizeApifySourceFitShadow(result: CallToolResult,
  fits: (candidate: CallToolResult) => boolean): CallToolResult {
  const value = result.structuredContent?.source_fit_advisory;
  if (value === undefined) return result;
  if (value !== advisory && value !== plainAdvisory) {
    // A wrapper may copy the result. Accept only an exact static field, not a
    // different reference, altered text or a field with additional properties.
    const parsed = sourceFitAdvisorySchema.safeParse(value);
    if (!parsed.success || (parsed.data.text !== advisory.text && parsed.data.text !== plainAdvisory.text)) return result;
  }
  try { if (fits(result)) return result; } catch { /* Omit the optional block. */ }
  const { source_fit_advisory: _advisory, ...structuredContent } = result.structuredContent!;
  return { ...result, structuredContent };
}
